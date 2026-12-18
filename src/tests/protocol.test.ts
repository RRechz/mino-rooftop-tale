import { describe, expect, it } from "vitest";
import {
  decodeCoopPacket,
  encodeCoopPacket,
  generateRoomCode,
  RemoteCatInterpolator,
  type CoopCatSnapshot,
  type CoopPacket,
} from "../net/protocol";

function makeSnapshot(overrides: Partial<CoopCatSnapshot> = {}): CoopCatSnapshot {
  return {
    playerId: "p2",
    x: 100,
    y: 300,
    vx: 200,
    vy: 0,
    weight: 30,
    facing: 1,
    animState: "run",
    timestamp: 1000,
    ...overrides,
  };
}

describe("co-op protocol codec", () => {
  it("round-trips valid snapshot packets and clamps out-of-range weight", () => {
    const raw = encodeCoopPacket({
      type: "snapshot",
      payload: {
        playerId: "p2",
        x: 640,
        y: 320,
        vx: 140,
        vy: -220,
        weight: 142,
        facing: -1,
        animState: "jump",
        timestamp: 1797618600000,
      },
    });
    const decoded = decodeCoopPacket(raw);
    expect(decoded?.type).toBe("snapshot");
    if (decoded?.type === "snapshot") {
      expect(decoded.payload.weight).toBe(100);
      expect(decoded.payload.animState).toBe("jump");
      expect(decoded.payload.facing).toBe(-1);
    }
  });

  it("round-trips collect, checkpoint, chapter_complete, fragile_break, chapter_sync, ping, and pong packets", () => {
    const packets: CoopPacket[] = [
      { type: "collect", itemId: "kibble-4", by: "p1" },
      { type: "checkpoint", checkpointId: "cp-2", chapterId: "ch1-silent-rooftops" },
      { type: "chapter_complete", chapterId: "ch1-silent-rooftops", score: 1250 },
      { type: "fragile_break", platformId: "skylight-3", by: "p2" },
      { type: "chapter_sync", chapterId: "ch1-silent-rooftops", checkpointId: "cp-1" },
      { type: "chapter_sync", chapterId: "ch2-dawn-chimneys", checkpointId: null },
      { type: "ping", sentAt: 1734500000123 },
      { type: "pong", sentAt: 1734500000123 },
    ];

    for (const pkt of packets) {
      const encoded = encodeCoopPacket(pkt);
      const decoded = decodeCoopPacket(encoded);
      expect(decoded).toEqual(pkt);
    }
  });

  it("rejects malformed or invalid packets cleanly", () => {
    expect(decodeCoopPacket("not-json")).toBeNull();
    expect(decodeCoopPacket(JSON.stringify({ type: "snapshot", payload: { playerId: "p3" } }))).toBeNull();
    expect(decodeCoopPacket(JSON.stringify({ type: "unknown" }))).toBeNull();
    expect(decodeCoopPacket(JSON.stringify({ type: "fragile_break", platformId: "", by: "p1" }))).toBeNull();
    expect(decodeCoopPacket(JSON.stringify({ type: "fragile_break", platformId: "p1", by: "p9" }))).toBeNull();
    expect(decodeCoopPacket(JSON.stringify({ type: "chapter_sync", chapterId: "ch1", checkpointId: 42 }))).toBeNull();
    expect(decodeCoopPacket(JSON.stringify({ type: "ping", sentAt: "now" }))).toBeNull();
    expect(decodeCoopPacket(JSON.stringify({ type: "pong" }))).toBeNull();
  });

  it("generates readable 6-character room codes", () => {
    const code = generateRoomCode();
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
  });
});

describe("RemoteCatInterpolator (20 Hz -> 60 FPS)", () => {
  it("smoothly interpolates between buffered 20 Hz snapshots at intermediate 60 FPS timestamps", () => {
    const interp = new RemoteCatInterpolator({
      interpolationDelayMs: 50,
      maxExtrapolationMs: 120,
      teleportThresholdPx: 220,
    });

    expect(interp.sample(0)).toBeNull();

    interp.push(makeSnapshot({ x: 100, y: 300, weight: 20, timestamp: 1000 }), 0);
    interp.push(makeSnapshot({ x: 200, y: 340, weight: 40, timestamp: 1050 }), 50);

    // At now=50 -> renderTime=0 -> exact start snapshot
    const atStart = interp.sample(50);
    expect(atStart?.x).toBeCloseTo(100, 3);
    expect(atStart?.y).toBeCloseTo(300, 3);

    // At now=75 -> renderTime=25 -> exact midpoint
    const atMid = interp.sample(75);
    expect(atMid?.x).toBeCloseTo(150, 3);
    expect(atMid?.y).toBeCloseTo(320, 3);
    expect(atMid?.weight).toBeCloseTo(30, 3);

    // At now=100 -> renderTime=50 -> exact second snapshot
    const atEnd = interp.sample(100);
    expect(atEnd?.x).toBeCloseTo(200, 3);
    expect(atEnd?.y).toBeCloseTo(340, 3);
  });

  it("extrapolates velocity on packet stall and strictly caps dead-reckoning at 120ms", () => {
    const interp = new RemoteCatInterpolator({
      interpolationDelayMs: 50,
      maxExtrapolationMs: 120,
    });

    interp.push(makeSnapshot({ x: 100, y: 200, vx: 200, vy: -100, timestamp: 1000 }), 0);

    // renderTime = 100 - 50 = 50ms past snapshot -> +10px X, -5px Y
    const at50 = interp.sample(100);
    expect(at50?.x).toBeCloseTo(110, 3);
    expect(at50?.y).toBeCloseTo(195, 3);

    // renderTime = 170 - 50 = 120ms past snapshot -> +24px X, -12px Y (cap boundary)
    const atCap = interp.sample(170);
    expect(atCap?.x).toBeCloseTo(124, 3);
    expect(atCap?.y).toBeCloseTo(188, 3);

    // renderTime = 500 - 50 = 450ms past snapshot -> still clamped at 120ms!
    const wayPast = interp.sample(500);
    expect(wayPast?.x).toBeCloseTo(124, 3);
    expect(wayPast?.y).toBeCloseTo(188, 3);
  });

  it("snaps immediately on teleport jumps exceeding 220px without sliding across screen", () => {
    const interp = new RemoteCatInterpolator({
      interpolationDelayMs: 50,
      teleportThresholdPx: 220,
    });

    interp.push(makeSnapshot({ x: 100, y: 300, timestamp: 1000 }), 0);
    interp.push(makeSnapshot({ x: 140, y: 300, timestamp: 1050 }), 50);
    // Respawn / warp 460px away (> 220px)
    interp.push(makeSnapshot({ x: 600, y: 300, vx: 0, vy: 0, timestamp: 1100 }), 100);

    // Even immediately at now=100 (renderTime=50), cat snaps to new position
    const snapped = interp.sample(100);
    expect(snapped?.x).toBe(600);
    expect(snapped?.y).toBe(300);
  });

  it("ignores stale out-of-order snapshots and supports reset()", () => {
    const interp = new RemoteCatInterpolator({ interpolationDelayMs: 0 });
    interp.push(makeSnapshot({ x: 200, timestamp: 2000 }), 100);
    interp.push(makeSnapshot({ x: 120, timestamp: 1950 }), 120);

    expect(interp.getLatest()?.x).toBe(200);
    interp.reset();
    expect(interp.hasSnapshot()).toBe(false);
    expect(interp.sample(150)).toBeNull();
  });
});
