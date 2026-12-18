import { afterEach, describe, expect, it, vi } from "vitest";
import { FirebaseRoomTransport } from "../net/firebaseRoom";
import { LanWebSocketTransport } from "../net/lanTransport";
import {
  buildCoopInviteLink,
  getPlayGamesAuthCode,
  isPlayGamesBridgeAvailable,
  shareRoomInvite,
  signInPlayGames,
  type NativePlayGamesBridge,
} from "../net/playGamesBridge";
import type { CoopCatSnapshot, CoopPacket } from "../net/protocol";
import { LocalSimulatedTransport } from "../net/transport";
import type { FetchLike } from "../save/firebaseSave";

interface LanRelayHandle {
  listen(port?: number, host?: string): Promise<{ port: number; host: string; lanAddresses: string[] }>;
  close(): Promise<void>;
  getStats(): { rooms: number; clients: number };
}

interface LanRelayModule {
  createLanRelayServer(options?: {
    maxPeersPerRoom?: number;
    maxPayloadBytes?: number;
    logger?: ((msg: string) => void) | null;
  }): LanRelayHandle;
  getLocalLanAddresses(): string[];
}

async function loadLanRelayModule(): Promise<LanRelayModule> {
  const modPath = "../../server/lan-relay.mjs";
  return (await import(/* @vite-ignore */ modPath)) as LanRelayModule;
}

function sampleSnapshot(overrides: Partial<CoopCatSnapshot> = {}): CoopCatSnapshot {
  return {
    playerId: "p1",
    x: 320,
    y: 410,
    vx: 150,
    vy: -40,
    weight: 38,
    facing: 1,
    animState: "run",
    timestamp: Date.now(),
    ...overrides,
  };
}

function waitForCondition(predicate: () => boolean, timeoutMs = 2500): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const interval = setInterval(() => {
      if (predicate()) {
        clearInterval(interval);
        resolve();
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(interval);
        reject(new Error("Timed out waiting for condition"));
      }
    }, 10);
  });
}

describe("LocalSimulatedTransport extended packets", () => {
  it("echoes snapshots and responds to ping with pong", async () => {
    const transport = new LocalSimulatedTransport();
    const receivedSnapshots: CoopCatSnapshot[] = [];
    const receivedPackets: CoopPacket[] = [];

    transport.onRemoteSnapshot((snap) => receivedSnapshots.push(snap));
    transport.onPacket((pkt) => receivedPackets.push(pkt));

    await transport.hostRoom("SIM123");
    transport.sendPacket({ type: "snapshot", payload: sampleSnapshot({ x: 200, facing: 1 }) });
    transport.sendPacket({ type: "ping", sentAt: 9999 });

    expect(receivedSnapshots).toHaveLength(1);
    expect(receivedSnapshots[0].playerId).toBe("p2");
    expect(receivedSnapshots[0].x).toBe(144);
    expect(receivedPackets).toContainEqual({ type: "pong", sentAt: 9999 });

    transport.disconnect();
  });
});

describe("LAN Relay Server (server/lan-relay.mjs) + LanWebSocketTransport", () => {
  let activeRelay: LanRelayHandle | null = null;
  const openTransports: LanWebSocketTransport[] = [];

  afterEach(async () => {
    for (const t of openTransports.splice(0)) {
      t.disconnect();
    }
    if (activeRelay) {
      await activeRelay.close();
      activeRelay = null;
    }
  });

  it("relays snapshots and all CoopPacket types between two peers on an ephemeral port", async () => {
    const { createLanRelayServer } = await loadLanRelayModule();
    activeRelay = createLanRelayServer({ logger: null });
    const { port } = await activeRelay.listen(0, "127.0.0.1");
    const url = `ws://127.0.0.1:${port}`;

    const host = new LanWebSocketTransport(url, { reconnect: false });
    const guest = new LanWebSocketTransport(url, { reconnect: false });
    openTransports.push(host, guest);

    const guestSnapshots: CoopCatSnapshot[] = [];
    const guestPackets: CoopPacket[] = [];
    const hostPackets: CoopPacket[] = [];

    guest.onRemoteSnapshot((s) => guestSnapshots.push(s));
    guest.onPacket((p) => guestPackets.push(p));
    host.onPacket((p) => hostPackets.push(p));

    const hostInfo = await host.hostRoom("ROOF42");
    const guestInfo = await guest.joinRoom("ROOF42");
    expect(hostInfo.connected).toBe(true);
    expect(guestInfo.connected).toBe(true);
    expect(activeRelay.getStats()).toEqual({ rooms: 1, clients: 2 });

    // Host -> Guest packets
    const snap = sampleSnapshot({ x: 512, y: 280 });
    host.sendSnapshot(snap);
    host.sendPacket({ type: "fragile_break", platformId: "sky-7", by: "p1" });
    host.sendPacket({ type: "chapter_sync", chapterId: "ch1-silent-rooftops", checkpointId: "cp-2" });
    host.sendPacket({ type: "ping", sentAt: 123456 });

    // Guest -> Host packet
    guest.sendPacket({ type: "collect", itemId: "can-1", by: "p2" });
    guest.sendPacket({ type: "pong", sentAt: 123456 });

    await waitForCondition(() => guestPackets.length >= 4 && hostPackets.length >= 2);

    expect(guestSnapshots).toHaveLength(1);
    expect(guestSnapshots[0].x).toBe(512);
    expect(guestPackets).toContainEqual({ type: "fragile_break", platformId: "sky-7", by: "p1" });
    expect(guestPackets).toContainEqual({
      type: "chapter_sync",
      chapterId: "ch1-silent-rooftops",
      checkpointId: "cp-2",
    });
    expect(guestPackets).toContainEqual({ type: "ping", sentAt: 123456 });

    expect(hostPackets).toContainEqual({ type: "collect", itemId: "can-1", by: "p2" });
    expect(hostPackets).toContainEqual({ type: "pong", sentAt: 123456 });

    // Health endpoint reports active room and 2 clients
    const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean; rooms: number; clients: number };
    expect(healthJson).toMatchObject({ ok: true, rooms: 1, clients: 2 });
  });

  it("enforces room isolation and max 2 peers per room", async () => {
    const { createLanRelayServer } = await loadLanRelayModule();
    activeRelay = createLanRelayServer({ logger: null });
    const { port } = await activeRelay.listen(0, "127.0.0.1");
    const url = `ws://127.0.0.1:${port}`;

    const p1 = new LanWebSocketTransport(url, { reconnect: false });
    const p2 = new LanWebSocketTransport(url, { reconnect: false });
    const p3SameRoom = new LanWebSocketTransport(url, { reconnect: false, connectTimeoutMs: 1500 });
    const otherRoomPeer = new LanWebSocketTransport(url, { reconnect: false });
    openTransports.push(p1, p2, p3SameRoom, otherRoomPeer);

    const otherRoomPackets: CoopPacket[] = [];
    const p2Packets: CoopPacket[] = [];
    otherRoomPeer.onPacket((p) => otherRoomPackets.push(p));
    p2.onPacket((p) => p2Packets.push(p));

    await p1.hostRoom("ALPHA1");
    await p2.joinRoom("ALPHA1");
    await otherRoomPeer.hostRoom("BETA99");

    // 3rd peer joining ALPHA1 should be rejected with HTTP 409
    await expect(p3SameRoom.joinRoom("ALPHA1")).rejects.toThrow();

    // Packet sent in ALPHA1 arrives at p2, never at BETA99
    p1.sendPacket({ type: "collect", itemId: "kibble-9", by: "p1" });
    await waitForCondition(() => p2Packets.length === 1);
    expect(otherRoomPackets).toHaveLength(0);

    // Clean disconnect frees room slot
    p2.disconnect();
    await waitForCondition(() => activeRelay?.getStats().clients === 2);
  });

  it("automatically reconnects after an unexpected socket drop and resumes packet delivery", async () => {
    const { createLanRelayServer } = await loadLanRelayModule();
    activeRelay = createLanRelayServer({ logger: null });
    const { port } = await activeRelay.listen(0, "127.0.0.1");
    const url = `ws://127.0.0.1:${port}`;

    const hostSockets: WebSocket[] = [];
    const statusEvents: boolean[] = [];

    const host = new LanWebSocketTransport(url, {
      reconnect: true,
      reconnectBaseDelayMs: 60,
      maxReconnectAttempts: 3,
      webSocketFactory: (wsUrl) => {
        const ws = new WebSocket(wsUrl);
        hostSockets.push(ws);
        return ws;
      },
      onStatusChange: (connected) => statusEvents.push(connected),
    });
    const guest = new LanWebSocketTransport(url, { reconnect: false });
    openTransports.push(host, guest);

    const guestPackets: CoopPacket[] = [];
    guest.onPacket((p) => guestPackets.push(p));

    await host.hostRoom("RECON1");
    await guest.joinRoom("RECON1");
    expect(host.isConnected()).toBe(true);

    // Simulate an unexpected transport drop on host's underlying socket
    hostSockets[0]?.close();

    // Wait for reconnect to complete
    await waitForCondition(() => statusEvents.filter((s) => s === true).length >= 2 && host.isConnected());

    host.sendPacket({ type: "chapter_sync", chapterId: "ch1-silent-rooftops", checkpointId: "cp-1" });
    await waitForCondition(() => guestPackets.length === 1);
    expect(guestPackets[0]).toEqual({
      type: "chapter_sync",
      chapterId: "ch1-silent-rooftops",
      checkpointId: "cp-1",
    });
  });
});

/**
 * In-memory paired mock RTCPeerConnection + RTCDataChannel so WebRTC signaling
 * and P2P packet exchange through FirebaseRoomTransport can be verified deterministically.
 */
class MockDataChannel {
  public readyState: RTCDataChannelState = "connecting";
  public onopen: (() => void) | null = null;
  public onmessage: ((ev: { data: string }) => void) | null = null;
  public onclose: (() => void) | null = null;
  public onerror: (() => void) | null = null;
  public peer: MockDataChannel | null = null;

  constructor(public readonly label: string) {}

  public openWith(other: MockDataChannel): void {
    this.peer = other;
    other.peer = this;
    this.readyState = "open";
    other.readyState = "open";
    this.onopen?.();
    other.onopen?.();
  }

  public send(data: string): void {
    if (this.readyState !== "open") throw new Error("Channel not open");
    if (this.peer && this.peer.readyState === "open") {
      const target = this.peer;
      queueMicrotask(() => target.onmessage?.({ data }));
    }
  }

  public close(): void {
    if (this.readyState === "closed") return;
    this.readyState = "closed";
    this.onclose?.();
  }
}

function createLinkedMockRtcPair() {
  const peers: MockPeerConnection[] = [];

  class MockPeerConnection {
    public onicecandidate: ((ev: { candidate: RTCIceCandidate | null }) => void) | null = null;
    public ondatachannel: ((ev: { channel: MockDataChannel }) => void) | null = null;
    public localDescription: RTCSessionDescriptionInit | null = null;
    public remoteDescription: RTCSessionDescriptionInit | null = null;
    public addedCandidates: RTCIceCandidateInit[] = [];
    public localChannel: MockDataChannel | null = null;

    constructor() {
      peers.push(this);
    }

    public createDataChannel(label: string): MockDataChannel {
      this.localChannel = new MockDataChannel(label);
      return this.localChannel;
    }

    public async createOffer(): Promise<RTCSessionDescriptionInit> {
      return { type: "offer", sdp: "v=0\r\nmock-offer-sdp" };
    }

    public async createAnswer(): Promise<RTCSessionDescriptionInit> {
      return { type: "answer", sdp: "v=0\r\nmock-answer-sdp" };
    }

    public async setLocalDescription(desc: RTCSessionDescriptionInit): Promise<void> {
      this.localDescription = desc;
      queueMicrotask(() => {
        this.onicecandidate?.({
          candidate: {
            candidate: `candidate:1 1 udp 2122260223 192.168.1.${peers.length} 50000 typ host`,
            sdpMid: "0",
            sdpMLineIndex: 0,
            toJSON() {
              return {
                candidate: this.candidate,
                sdpMid: this.sdpMid,
                sdpMLineIndex: this.sdpMLineIndex,
              };
            },
          } as RTCIceCandidate,
        });
      });
    }

    public async setRemoteDescription(desc: RTCSessionDescriptionInit): Promise<void> {
      this.remoteDescription = desc;
      // When host applies guest's answer, open the linked P2P DataChannel pair
      if (desc.type === "answer" && peers.length === 2) {
        const [hostPc, guestPc] = peers;
        if (hostPc.localChannel) {
          const guestChannel = new MockDataChannel(hostPc.localChannel.label);
          guestPc.ondatachannel?.({ channel: guestChannel });
          hostPc.localChannel.openWith(guestChannel);
        }
      }
    }

    public async addIceCandidate(cand: RTCIceCandidateInit): Promise<void> {
      this.addedCandidates.push(cand);
    }

    public close(): void {
      this.localChannel?.close();
    }
  }

  return {
    factory: () => new MockPeerConnection() as unknown as RTCPeerConnection,
    peers,
  };
}

describe("FirebaseRoomTransport (RTDB signaling + WebRTC P2P)", () => {
  it("throws graceful fallback error when Firebase or WebRTC is unavailable", async () => {
    const unconfigured = new FirebaseRoomTransport({});
    expect(unconfigured.isConfigured()).toBe(false);
    await expect(unconfigured.hostRoom()).rejects.toThrow(/yapılandırılmamış/i);

    const noRtc = new FirebaseRoomTransport(
      { apiKey: "k", databaseURL: "https://mino.firebaseio.com" },
      { fetchImpl: async () => new Response("null", { status: 200 }) },
    );
    // In Node test env RTCPeerConnection is absent unless injected
    if (typeof RTCPeerConnection === "undefined") {
      await expect(noRtc.hostRoom("TEST01")).rejects.toThrow(/WebRTC/i);
    }
  });

  it("completes RTDB SDP/ICE handshake, streams P2P with 0 ongoing Firebase writes, and DELETEs room on host disconnect", async () => {
    const rtdbRooms = new Map<string, Record<string, unknown>>();
    let requestCount = 0;
    let deletedRoomCode: string | null = null;
    let candidateSeq = 1;

    const mockFetch: FetchLike = async (input, init) => {
      requestCount++;
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const match = url.pathname.match(/^\/rooms\/([^/]+?)(?:\/([^/]+?))?\.json$/);
      if (!match) return new Response("null", { status: 404 });

      const roomCode = decodeURIComponent(match[1]);
      const subPath = match[2];

      if (method === "PUT" && !subPath) {
        rtdbRooms.set(roomCode, JSON.parse(String(init?.body)) as Record<string, unknown>);
        return new Response(String(init?.body), { status: 200 });
      }
      if (method === "GET") {
        const room = rtdbRooms.get(roomCode) ?? null;
        const val = subPath && room ? (room[subPath] ?? null) : room;
        return new Response(JSON.stringify(val), { status: 200 });
      }
      if (method === "PATCH" && !subPath) {
        const room = rtdbRooms.get(roomCode) ?? {};
        Object.assign(room, JSON.parse(String(init?.body)));
        rtdbRooms.set(roomCode, room);
        return new Response(JSON.stringify(room), { status: 200 });
      }
      if (method === "POST" && subPath) {
        const room = rtdbRooms.get(roomCode) ?? {};
        const bucket = (room[subPath] as Record<string, unknown> | undefined) ?? {};
        const key = `k${candidateSeq++}`;
        bucket[key] = JSON.parse(String(init?.body));
        room[subPath] = bucket;
        rtdbRooms.set(roomCode, room);
        return new Response(JSON.stringify({ name: key }), { status: 200 });
      }
      if (method === "DELETE" && !subPath) {
        deletedRoomCode = roomCode;
        rtdbRooms.delete(roomCode);
        return new Response("null", { status: 200 });
      }
      return new Response("null", { status: 400 });
    };

    const rtc = createLinkedMockRtcPair();
    const fbConfig = { apiKey: "api-key", databaseURL: "https://mino-test.firebaseio.com" };

    const host = new FirebaseRoomTransport(fbConfig, {
      fetchImpl: mockFetch,
      rtcPeerConnectionFactory: rtc.factory,
      pollIntervalMs: 25,
      handshakeTimeoutMs: 2000,
    });
    const guest = new FirebaseRoomTransport(fbConfig, {
      fetchImpl: mockFetch,
      rtcPeerConnectionFactory: rtc.factory,
      pollIntervalMs: 25,
      handshakeTimeoutMs: 2000,
    });

    const hostReceived: CoopPacket[] = [];
    const guestReceived: CoopPacket[] = [];
    host.onPacket((p) => hostReceived.push(p));
    guest.onPacket((p) => guestReceived.push(p));

    const hostSession = await host.hostRoom("P2P777");
    expect(hostSession.roomCode).toBe("P2P777");
    expect(rtdbRooms.has("P2P777")).toBe(true);

    const guestSession = await guest.joinRoom("P2P777");
    expect(guestSession.connected).toBe(true);
    await host.waitUntilConnected(2000);
    expect(host.isConnected()).toBe(true);

    // Record Firebase request count right after P2P channel opens
    const requestsAfterHandshake = requestCount;

    // Stream 10 snapshots + gameplay events P2P
    for (let i = 0; i < 10; i++) {
      host.sendSnapshot(sampleSnapshot({ x: 100 + i * 10 }));
    }
    guest.sendPacket({ type: "fragile_break", platformId: "glass-2", by: "p2" });

    await waitForCondition(() => guestReceived.length === 10 && hostReceived.length === 1);
    expect(hostReceived[0]).toEqual({ type: "fragile_break", platformId: "glass-2", by: "p2" });

    // Confirm ZERO additional Firebase RTDB writes/reads occurred during gameplay!
    expect(requestCount).toBe(requestsAfterHandshake);

    // Host disconnect triggers best-effort DELETE of the RTDB signaling room
    host.disconnect();
    guest.disconnect();
    await waitForCondition(() => deletedRoomCode === "P2P777");
    expect(rtdbRooms.has("P2P777")).toBe(false);
  });

  it("rejects cleanly on handshake timeout when DataChannel never opens", async () => {
    const mockFetch: FetchLike = async (_input, init) => {
      const method = init?.method ?? "GET";
      if (method === "GET") {
        return new Response(
          JSON.stringify({
            roomCode: "STALL1",
            offer: { type: "offer", sdp: "v=0\r\nmock" },
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    };

    const hangingRtcFactory = () =>
      ({
        onicecandidate: null,
        ondatachannel: null,
        createOffer: async () => ({ type: "offer", sdp: "v=0" }),
        createAnswer: async () => ({ type: "answer", sdp: "v=0" }),
        setLocalDescription: async () => {},
        setRemoteDescription: async () => {},
        addIceCandidate: async () => {},
        close: () => {},
      }) as unknown as RTCPeerConnection;

    const guest = new FirebaseRoomTransport(
      { apiKey: "k", databaseURL: "https://mino-test.firebaseio.com" },
      {
        fetchImpl: mockFetch,
        rtcPeerConnectionFactory: hangingRtcFactory,
        pollIntervalMs: 30,
        handshakeTimeoutMs: 90,
      },
    );

    await expect(guest.joinRoom("STALL1")).rejects.toThrow(/zaman aşımına/i);
    expect(guest.isConnected()).toBe(false);
  });
});

describe("Play Games v2 Bridge helpers & fallbacks", () => {
  const originalWindow = globalThis.window;
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, "window", { value: originalWindow, configurable: true, writable: true });
    Object.defineProperty(globalThis, "navigator", { value: originalNavigator, configurable: true, writable: true });
  });

  function setMockGlobals(bridge?: NativePlayGamesBridge, nav?: Record<string, unknown>) {
    Object.defineProperty(globalThis, "window", {
      value: { MinoPlayGamesBridge: bridge, location: { search: "" } },
      configurable: true,
      writable: true,
    });
    if (nav !== undefined) {
      Object.defineProperty(globalThis, "navigator", {
        value: nav,
        configurable: true,
        writable: true,
      });
    }
  }

  it("supports Android @JavascriptInterface Play Games bridge for signIn, authCode, and shareInvite", async () => {
    const shareInvite = vi.fn(() => true);
    setMockGlobals({
      isAvailable: () => true,
      signIn: () => true,
      getPlayerInfoJson: () =>
        JSON.stringify({
          playerId: "pgs-999",
          displayName: "MinoCat",
          serverAuthCode: "srv-auth-xyz",
        }),
      shareInvite,
    });

    expect(isPlayGamesBridgeAvailable()).toBe(true);
    const profile = await signInPlayGames();
    expect(profile).toEqual({
      playerId: "pgs-999",
      displayName: "MinoCat",
      serverAuthCode: "srv-auth-xyz",
    });
    expect(await getPlayGamesAuthCode()).toBe("srv-auth-xyz");

    const shareRes = await shareRoomInvite("cat888");
    expect(shareRes.shared).toBe(true);
    expect(shareRes.method).toBe("play-games");
    expect(shareRes.inviteUrl).toBe(buildCoopInviteLink("CAT888"));
    expect(shareInvite).toHaveBeenCalledWith("CAT888", "https://mino.babelsoftware.app/join?room=CAT888");
  });

  it("falls back cleanly to Web Share, Clipboard, and URL-only on Web/Windows", async () => {
    // 1. Web Share fallback
    const webShare = vi.fn(async () => undefined);
    setMockGlobals(undefined, { share: webShare });
    expect(isPlayGamesBridgeAvailable()).toBe(false);
    expect(await signInPlayGames()).toBeNull();
    expect(await getPlayGamesAuthCode()).toBeNull();

    const webRes = await shareRoomInvite("web123");
    expect(webRes.shared).toBe(true);
    expect(webRes.method).toBe("web-share");
    expect(webShare).toHaveBeenCalledTimes(1);

    // 2. Clipboard fallback (e.g. Windows desktop WebView2 without navigator.share)
    const writeText = vi.fn(async () => undefined);
    setMockGlobals(undefined, { clipboard: { writeText } });
    const clipRes = await shareRoomInvite("win456");
    expect(clipRes.shared).toBe(true);
    expect(clipRes.method).toBe("clipboard");
    expect(writeText).toHaveBeenCalledWith("https://mino.babelsoftware.app/join?room=WIN456");

    // 3. URL-only fallback when neither share nor clipboard is available
    setMockGlobals(undefined, {});
    const urlRes = await shareRoomInvite("raw789");
    expect(urlRes.shared).toBe(false);
    expect(urlRes.method).toBe("url-only");
    expect(urlRes.inviteUrl).toBe("https://mino.babelsoftware.app/join?room=RAW789");
  });
});
