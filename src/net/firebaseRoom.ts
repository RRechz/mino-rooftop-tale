import {
  decodeCoopPacket,
  encodeCoopPacket,
  generateRoomCode,
  type CoopCatSnapshot,
  type CoopPacket,
} from "./protocol";
import type { MultiplayerTransport, RoomSessionInfo } from "./transport";
import {
  readFirebaseEnvConfig,
  type AuthTokenProvider,
  type FetchLike,
  type FirebaseWebConfig,
} from "../save/firebaseSave";

export interface FirebaseRoomOptions {
  fetchImpl?: FetchLike;
  authTokenProvider?: AuthTokenProvider | null;
  rtcPeerConnectionFactory?: (config: RTCConfiguration) => RTCPeerConnection;
  iceServers?: RTCIceServer[];
  pollIntervalMs?: number;
  handshakeTimeoutMs?: number;
  onStateChange?: (connected: boolean, note: string) => void;
}

interface SerializedSessionDescription {
  type: RTCSdpType;
  sdp: string;
}

interface RtdbRoomRecord {
  roomCode?: string;
  createdAt?: number;
  guestJoinedAt?: number;
  offer?: SerializedSessionDescription;
  answer?: SerializedSessionDescription;
  hostCandidates?: Record<string, RTCIceCandidateInit> | RTCIceCandidateInit[];
  guestCandidates?: Record<string, RTCIceCandidateInit> | RTCIceCandidateInit[];
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

const DATA_CHANNEL_LABEL = "mino-coop";

function serializeCandidate(candidate: RTCIceCandidate): RTCIceCandidateInit {
  if (typeof candidate.toJSON === "function") {
    return candidate.toJSON();
  }
  return {
    candidate: candidate.candidate,
    sdpMid: candidate.sdpMid,
    sdpMLineIndex: candidate.sdpMLineIndex,
    usernameFragment: candidate.usernameFragment,
  };
}

function extractCandidateEntries(
  raw: Record<string, RTCIceCandidateInit> | RTCIceCandidateInit[] | null | undefined,
): Array<[string, RTCIceCandidateInit]> {
  if (!raw || typeof raw !== "object") return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item, idx): [string, RTCIceCandidateInit] | null =>
        item && typeof item === "object" ? [String(idx), item] : null,
      )
      .filter((entry): entry is [string, RTCIceCandidateInit] => entry !== null);
  }
  return Object.entries(raw).filter(
    (entry): entry is [string, RTCIceCandidateInit] =>
      Boolean(entry[1] && typeof entry[1] === "object"),
  );
}

/**
 * Zero-cost online Co-op transport:
 * Uses Firebase Realtime Database REST API ONLY for initial WebRTC SDP + ICE signaling
 * (`{databaseURL}/rooms/{roomCode}.json`), then streams all 20 Hz snapshots and CoopPackets
 * directly peer-to-peer over an RTCDataChannel with zero ongoing Firebase writes.
 */
export class FirebaseRoomTransport implements MultiplayerTransport {
  public readonly kind = "firebase" as const;
  private readonly config: FirebaseWebConfig;
  private readonly fetchImpl: FetchLike | null;
  private readonly rtcFactory: ((config: RTCConfiguration) => RTCPeerConnection) | null;
  private readonly iceServers: RTCIceServer[];
  private readonly pollIntervalMs: number;
  private readonly handshakeTimeoutMs: number;
  private readonly onStateChangeCallback?: (connected: boolean, note: string) => void;

  private authTokenProvider: AuthTokenProvider | null;
  private peerConnection: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private snapshotListener: ((snapshot: CoopCatSnapshot) => void) | null = null;
  private packetListener: ((packet: CoopPacket) => void) | null = null;

  private role: "host" | "guest" | null = null;
  private roomCode: string | null = null;
  private sessionGeneration = 0;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private timeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private pollInFlight = false;
  private seenRemoteCandidateKeys = new Set<string>();
  private openWaiters: Array<{ resolve: () => void; reject: (err: Error) => void }> = [];

  constructor(
    config: FirebaseWebConfig = readFirebaseEnvConfig(),
    options?: FirebaseRoomOptions,
  ) {
    this.config = config;
    this.fetchImpl =
      options?.fetchImpl ??
      (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null);
    this.authTokenProvider = options?.authTokenProvider ?? null;
    this.rtcFactory = options?.rtcPeerConnectionFactory ?? null;
    this.iceServers = options?.iceServers ?? DEFAULT_ICE_SERVERS;
    this.pollIntervalMs = Math.max(25, options?.pollIntervalMs ?? 400);
    this.handshakeTimeoutMs = Math.max(50, options?.handshakeTimeoutMs ?? 45_000);
    this.onStateChangeCallback = options?.onStateChange;
  }

  public isConfigured(): boolean {
    return Boolean(this.config.apiKey && this.config.databaseURL);
  }

  public isConnected(): boolean {
    return this.dataChannel?.readyState === "open";
  }

  public setAuthTokenProvider(provider: AuthTokenProvider | null): void {
    this.authTokenProvider = provider;
  }

  public waitUntilConnected(timeoutMs: number = this.handshakeTimeoutMs): Promise<void> {
    if (this.isConnected()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const waiter = {
        resolve: () => {
          clearTimeout(timer);
          resolve();
        },
        reject: (err: Error) => {
          clearTimeout(timer);
          reject(err);
        },
      };
      const timer = setTimeout(() => {
        const idx = this.openWaiters.indexOf(waiter);
        if (idx >= 0) this.openWaiters.splice(idx, 1);
        reject(new Error("Firebase WebRTC P2P bağlantısı zaman aşımına uğradı."));
      }, timeoutMs);
      this.openWaiters.push(waiter);
    });
  }

  public async hostRoom(preferredCode?: string): Promise<RoomSessionInfo> {
    if (!this.isConfigured()) {
      throw new Error("Firebase Realtime Database yapılandırılmamış (.env).");
    }

    this.teardown(false);
    const code = (preferredCode?.trim().toUpperCase() || generateRoomCode()).slice(0, 8);
    const pc = this.createPeerConnection();
    const gen = ++this.sessionGeneration;

    this.peerConnection = pc;
    this.role = "host";
    this.roomCode = code;
    this.seenRemoteCandidateKeys.clear();

    const dc = pc.createDataChannel(DATA_CHANNEL_LABEL, { ordered: true });
    this.attachDataChannel(dc, gen);

    let roomPublished = false;
    const queuedCandidates: RTCIceCandidateInit[] = [];

    pc.onicecandidate = (event) => {
      if (gen !== this.sessionGeneration || !event.candidate || this.isConnected()) return;
      const serialized = serializeCandidate(event.candidate);
      if (!roomPublished) {
        queuedCandidates.push(serialized);
        return;
      }
      void this.rtdbRequest("POST", code, "hostCandidates", serialized).catch(() => {
        // Ignore transient trickle failures during signaling
      });
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const initialCandidates: Record<string, RTCIceCandidateInit> = {};
      queuedCandidates.forEach((cand, idx) => {
        initialCandidates[`c${idx}`] = cand;
      });
      queuedCandidates.length = 0;

      const roomPayload: RtdbRoomRecord = {
        roomCode: code,
        createdAt: Date.now(),
        offer: {
          type: offer.type,
          sdp: offer.sdp ?? "",
        },
        hostCandidates: initialCandidates,
      };

      await this.rtdbRequest("PUT", code, "", roomPayload);
      roomPublished = true;

      // Flush any candidates captured while the initial PUT was in flight
      for (const cand of queuedCandidates.splice(0)) {
        void this.rtdbRequest("POST", code, "hostCandidates", cand).catch(() => {});
      }
    } catch (err) {
      this.teardown(false);
      const reason = err instanceof Error ? err.message : "Oda oluşturulamadı.";
      throw new Error(`Firebase odası açılamadı (${code}): ${reason}`);
    }

    this.startHostSignalingPoll(code, pc, gen);

    const connected = this.isConnected();
    return {
      roomCode: code,
      transport: this.kind,
      role: "host",
      connected,
      note: connected
        ? `Firebase WebRTC P2P bağlandı (${code}).`
        : `Firebase odası açıldı (${code}). Eş bekleniyor...`,
    };
  }

  public async joinRoom(roomCode: string): Promise<RoomSessionInfo> {
    if (!this.isConfigured()) {
      throw new Error("Firebase Realtime Database yapılandırılmamış (.env).");
    }

    const code = roomCode.trim().toUpperCase();
    if (!code) {
      throw new Error("Geçerli bir oda kodu girin.");
    }

    this.teardown(false);
    const pc = this.createPeerConnection();
    const gen = ++this.sessionGeneration;

    this.peerConnection = pc;
    this.role = "guest";
    this.roomCode = code;
    this.seenRemoteCandidateKeys.clear();

    pc.ondatachannel = (event) => {
      if (gen !== this.sessionGeneration) return;
      this.attachDataChannel(event.channel, gen);
    };

    pc.onicecandidate = (event) => {
      if (gen !== this.sessionGeneration || !event.candidate || this.isConnected()) return;
      const serialized = serializeCandidate(event.candidate);
      void this.rtdbRequest("POST", code, "guestCandidates", serialized).catch(() => {});
    };

    try {
      const room = await this.rtdbRequest<RtdbRoomRecord | null>("GET", code, "");
      if (!room || !room.offer || !room.offer.sdp) {
        throw new Error(`Oda bulunamadı (${code}). Host'un odayı açtığından emin olun.`);
      }

      await pc.setRemoteDescription(room.offer);
      await this.applyRemoteCandidates(pc, room.hostCandidates);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await this.rtdbRequest("PATCH", code, "", {
        answer: {
          type: answer.type,
          sdp: answer.sdp ?? "",
        },
        guestJoinedAt: Date.now(),
      });

      this.startGuestCandidatePoll(code, pc, gen);
      if (!this.isConnected()) {
        await this.waitUntilConnected(this.handshakeTimeoutMs);
      }
    } catch (err) {
      this.teardown(false);
      if (err instanceof Error) throw err;
      throw new Error(`Firebase odasına bağlanılamadı (${code}).`);
    }

    return {
      roomCode: code,
      transport: this.kind,
      role: "guest",
      connected: true,
      note: `Firebase WebRTC P2P odasına bağlanıldı (${code}).`,
    };
  }

  public sendSnapshot(snapshot: CoopCatSnapshot): void {
    this.sendPacket({ type: "snapshot", payload: snapshot });
  }

  public sendPacket(packet: CoopPacket): void {
    if (this.dataChannel?.readyState === "open") {
      this.dataChannel.send(encodeCoopPacket(packet));
    }
  }

  public onRemoteSnapshot(listener: (snapshot: CoopCatSnapshot) => void): void {
    this.snapshotListener = listener;
  }

  public onPacket(listener: (packet: CoopPacket) => void): void {
    this.packetListener = listener;
  }

  public disconnect(): void {
    this.teardown(true);
  }

  private createPeerConnection(): RTCPeerConnection {
    const rtcConfig: RTCConfiguration = { iceServers: this.iceServers };
    if (this.rtcFactory) {
      return this.rtcFactory(rtcConfig);
    }
    if (typeof RTCPeerConnection === "undefined") {
      throw new Error(
        "Bu tarayıcı/ortam WebRTC (RTCPeerConnection) desteklemiyor. LAN veya yerel Co-op kullanın.",
      );
    }
    return new RTCPeerConnection(rtcConfig);
  }

  private attachDataChannel(channel: RTCDataChannel, gen: number): void {
    this.dataChannel = channel;

    const handleOpen = () => {
      if (gen !== this.sessionGeneration) return;
      // P2P channel is live: stop all Firebase RTDB signaling timers for ₺0 ongoing cost!
      this.clearSignalingTimers();
      this.flushOpenWaiters();
      this.onStateChangeCallback?.(true, `WebRTC P2P bağlantısı kuruldu (${this.roomCode ?? ""}).`);
    };

    channel.onopen = handleOpen;

    channel.onmessage = (event) => {
      if (gen !== this.sessionGeneration) return;
      if (typeof event.data !== "string") return;
      const packet = decodeCoopPacket(event.data);
      if (!packet) return;
      this.packetListener?.(packet);
      if (packet.type === "snapshot") {
        this.snapshotListener?.(packet.payload);
      }
    };

    channel.onclose = () => {
      if (gen !== this.sessionGeneration) return;
      this.onStateChangeCallback?.(false, "WebRTC P2P bağlantısı kapandı.");
    };

    channel.onerror = () => {
      if (gen !== this.sessionGeneration) return;
      this.onStateChangeCallback?.(false, "WebRTC P2P veri kanalı hatası.");
    };

    if (channel.readyState === "open") {
      handleOpen();
    }
  }

  private startHostSignalingPoll(code: string, pc: RTCPeerConnection, gen: number): void {
    let remoteDescriptionApplied = false;

    const pollOnce = async () => {
      if (gen !== this.sessionGeneration || this.isConnected() || this.pollInFlight) return;
      this.pollInFlight = true;
      try {
        const room = await this.rtdbRequest<RtdbRoomRecord | null>("GET", code, "");
        if (gen !== this.sessionGeneration || this.isConnected() || !room) return;

        if (!remoteDescriptionApplied && room.answer && room.answer.sdp) {
          await pc.setRemoteDescription(room.answer);
          remoteDescriptionApplied = true;
        }
        if (remoteDescriptionApplied) {
          await this.applyRemoteCandidates(pc, room.guestCandidates);
        }
      } catch {
        // Keep polling until handshakeTimeoutMs expires or peer connects
      } finally {
        this.pollInFlight = false;
      }
    };

    this.pollTimer = setInterval(() => {
      void pollOnce();
    }, this.pollIntervalMs);

    this.timeoutTimer = setTimeout(() => {
      if (gen !== this.sessionGeneration || this.isConnected()) return;
      this.clearSignalingTimers();
      const timeoutErr = new Error(
        `Firebase WebRTC el sıkışması zaman aşımına uğradı (${code}).`,
      );
      this.rejectOpenWaiters(timeoutErr);
      this.onStateChangeCallback?.(false, timeoutErr.message);
    }, this.handshakeTimeoutMs);
  }

  private startGuestCandidatePoll(code: string, pc: RTCPeerConnection, gen: number): void {
    const pollOnce = async () => {
      if (gen !== this.sessionGeneration || this.isConnected() || this.pollInFlight) return;
      this.pollInFlight = true;
      try {
        const candidates = await this.rtdbRequest<
          Record<string, RTCIceCandidateInit> | RTCIceCandidateInit[] | null
        >("GET", code, "hostCandidates");
        if (gen !== this.sessionGeneration || this.isConnected()) return;
        await this.applyRemoteCandidates(pc, candidates);
      } catch {
        // Retry until DataChannel opens or join handshake times out
      } finally {
        this.pollInFlight = false;
      }
    };

    this.pollTimer = setInterval(() => {
      void pollOnce();
    }, this.pollIntervalMs);
  }

  private async applyRemoteCandidates(
    pc: RTCPeerConnection,
    raw: Record<string, RTCIceCandidateInit> | RTCIceCandidateInit[] | null | undefined,
  ): Promise<void> {
    const entries = extractCandidateEntries(raw);
    for (const [key, candidate] of entries) {
      if (this.seenRemoteCandidateKeys.has(key)) continue;
      this.seenRemoteCandidateKeys.add(key);
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore malformed or duplicate ICE candidates
      }
    }
  }

  private async buildRtdbUrl(roomCode: string, subPath: string): Promise<string> {
    const base = (this.config.databaseURL ?? "").trim().replace(/\/+$/, "");
    const cleanSub = subPath ? `/${subPath.replace(/^\/+/, "")}` : "";
    let url = `${base}/rooms/${encodeURIComponent(roomCode)}${cleanSub}.json`;
    if (this.authTokenProvider) {
      try {
        const token = await this.authTokenProvider();
        if (token && token.trim().length > 0) {
          url += `?auth=${encodeURIComponent(token.trim())}`;
        }
      } catch {
        // Proceed without auth param if optional token provider fails
      }
    }
    return url;
  }

  private async rtdbRequest<T = unknown>(
    method: "GET" | "PUT" | "PATCH" | "POST" | "DELETE",
    roomCode: string,
    subPath: string,
    body?: unknown,
  ): Promise<T> {
    if (!this.fetchImpl) {
      throw new Error("Bu ortamda fetch API kullanılamıyor.");
    }
    const url = await this.buildRtdbUrl(roomCode, subPath);
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const res = await this.fetchImpl(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      throw new Error(`Firebase RTDB isteği başarısız (HTTP ${res.status}).`);
    }
    if (res.status === 204 || method === "DELETE") {
      return null as T;
    }
    const text = await res.text();
    if (!text) return null as T;
    return JSON.parse(text) as T;
  }

  private clearSignalingTimers(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.timeoutTimer !== null) {
      clearTimeout(this.timeoutTimer);
      this.timeoutTimer = null;
    }
    this.pollInFlight = false;
  }

  private flushOpenWaiters(): void {
    const waiters = this.openWaiters.splice(0);
    for (const waiter of waiters) {
      waiter.resolve();
    }
  }

  private rejectOpenWaiters(err: Error): void {
    const waiters = this.openWaiters.splice(0);
    for (const waiter of waiters) {
      waiter.reject(err);
    }
  }

  private teardown(deleteRemoteRoom: boolean): void {
    this.sessionGeneration++;
    this.clearSignalingTimers();
    this.rejectOpenWaiters(new Error("Bağlantı kapatıldı."));

    const codeToDelete = deleteRemoteRoom && this.role === "host" ? this.roomCode : null;

    if (this.dataChannel) {
      this.dataChannel.onopen = null;
      this.dataChannel.onmessage = null;
      this.dataChannel.onclose = null;
      this.dataChannel.onerror = null;
      try {
        this.dataChannel.close();
      } catch {
        // Ignore already-closed channel errors
      }
      this.dataChannel = null;
    }

    if (this.peerConnection) {
      this.peerConnection.onicecandidate = null;
      this.peerConnection.ondatachannel = null;
      try {
        this.peerConnection.close();
      } catch {
        // Ignore already-closed peer connection errors
      }
      this.peerConnection = null;
    }

    this.role = null;
    this.roomCode = null;
    this.seenRemoteCandidateKeys.clear();

    if (codeToDelete && this.isConfigured() && this.fetchImpl) {
      void this.rtdbRequest("DELETE", codeToDelete, "").catch(() => {
        // Best-effort room cleanup on host disconnect
      });
    }
  }
}
