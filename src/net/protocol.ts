import type { CatAnimState } from "../engine/types";

export interface CoopCatSnapshot {
  playerId: "p1" | "p2";
  x: number;
  y: number;
  vx: number;
  vy: number;
  weight: number;
  facing: 1 | -1;
  animState: CatAnimState;
  timestamp: number;
}

export type CoopPacket =
  | { type: "snapshot"; payload: CoopCatSnapshot }
  | { type: "collect"; itemId: string; by: "p1" | "p2" }
  | { type: "checkpoint"; checkpointId: string; chapterId: string }
  | { type: "chapter_complete"; chapterId: string; score: number }
  | { type: "fragile_break"; platformId: string; by: "p1" | "p2" }
  | { type: "chapter_sync"; chapterId: string; checkpointId: string | null }
  | { type: "ping"; sentAt: number }
  | { type: "pong"; sentAt: number };

const VALID_ANIMS = new Set<CatAnimState>(["idle", "run", "jump", "fall", "slam"]);

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPlayerId(value: unknown): value is "p1" | "p2" {
  return value === "p1" || value === "p2";
}

export function encodeCoopPacket(packet: CoopPacket): string {
  return JSON.stringify(packet);
}

export function decodeCoopPacket(raw: string): CoopPacket | null {
  try {
    const parsed = JSON.parse(raw) as Partial<CoopPacket>;
    if (!parsed || typeof parsed.type !== "string") return null;

    if (parsed.type === "snapshot") {
      const s = (parsed as { payload?: Partial<CoopCatSnapshot> }).payload;
      if (
        !s ||
        !isPlayerId(s.playerId) ||
        !isFiniteNumber(s.x) ||
        !isFiniteNumber(s.y) ||
        !isFiniteNumber(s.vx) ||
        !isFiniteNumber(s.vy) ||
        !isFiniteNumber(s.weight) ||
        (s.facing !== 1 && s.facing !== -1) ||
        !s.animState ||
        !VALID_ANIMS.has(s.animState) ||
        !isFiniteNumber(s.timestamp)
      ) {
        return null;
      }
      return {
        type: "snapshot",
        payload: {
          playerId: s.playerId,
          x: s.x,
          y: s.y,
          vx: s.vx,
          vy: s.vy,
          weight: Math.max(0, Math.min(100, s.weight)),
          facing: s.facing,
          animState: s.animState,
          timestamp: s.timestamp,
        },
      };
    }

    if (parsed.type === "collect") {
      const c = parsed as { itemId?: unknown; by?: unknown };
      if (typeof c.itemId !== "string" || c.itemId.length === 0 || !isPlayerId(c.by)) return null;
      return { type: "collect", itemId: c.itemId, by: c.by };
    }

    if (parsed.type === "checkpoint") {
      const cp = parsed as { checkpointId?: unknown; chapterId?: unknown };
      if (
        typeof cp.checkpointId !== "string" ||
        cp.checkpointId.length === 0 ||
        typeof cp.chapterId !== "string" ||
        cp.chapterId.length === 0
      ) {
        return null;
      }
      return { type: "checkpoint", checkpointId: cp.checkpointId, chapterId: cp.chapterId };
    }

    if (parsed.type === "chapter_complete") {
      const cc = parsed as { chapterId?: unknown; score?: unknown };
      if (
        typeof cc.chapterId !== "string" ||
        cc.chapterId.length === 0 ||
        !isFiniteNumber(cc.score)
      ) {
        return null;
      }
      return { type: "chapter_complete", chapterId: cc.chapterId, score: cc.score };
    }

    if (parsed.type === "fragile_break") {
      const fb = parsed as { platformId?: unknown; by?: unknown };
      if (typeof fb.platformId !== "string" || fb.platformId.length === 0 || !isPlayerId(fb.by)) {
        return null;
      }
      return { type: "fragile_break", platformId: fb.platformId, by: fb.by };
    }

    if (parsed.type === "chapter_sync") {
      const cs = parsed as { chapterId?: unknown; checkpointId?: unknown };
      if (
        typeof cs.chapterId !== "string" ||
        cs.chapterId.length === 0 ||
        (cs.checkpointId !== null && typeof cs.checkpointId !== "string")
      ) {
        return null;
      }
      return {
        type: "chapter_sync",
        chapterId: cs.chapterId,
        checkpointId: cs.checkpointId,
      };
    }

    if (parsed.type === "ping" || parsed.type === "pong") {
      const ping = parsed as { sentAt?: unknown };
      if (!isFiniteNumber(ping.sentAt)) return null;
      return { type: parsed.type, sentAt: ping.sentAt };
    }

    return null;
  } catch {
    return null;
  }
}

export function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export interface RemoteCatInterpolatorOptions {
  /** Jitter buffer render delay in ms (default 50ms = one 20 Hz snapshot interval). */
  interpolationDelayMs?: number;
  /** Maximum velocity dead-reckoning window in ms when packets stall (default 120ms). */
  maxExtrapolationMs?: number;
  /** Distance threshold in pixels above which the cat snaps immediately (default 220px). */
  teleportThresholdPx?: number;
  /** Maximum buffered snapshot history (default 10). */
  maxBufferSize?: number;
}

interface BufferedSnapshot {
  snapshot: CoopCatSnapshot;
  receivedAt: number;
}

/**
 * Buffers and smooths 20 Hz remote CoopCatSnapshot updates into silky 60 FPS positions
 * with velocity extrapolation capped at 120ms and instant snap-on-teleport (>220px).
 */
export class RemoteCatInterpolator {
  private readonly interpolationDelayMs: number;
  private readonly maxExtrapolationMs: number;
  private readonly teleportThresholdPx: number;
  private readonly maxBufferSize: number;
  private buffer: BufferedSnapshot[] = [];

  constructor(options?: RemoteCatInterpolatorOptions) {
    this.interpolationDelayMs = Math.max(0, options?.interpolationDelayMs ?? 50);
    this.maxExtrapolationMs = Math.max(0, options?.maxExtrapolationMs ?? 120);
    this.teleportThresholdPx = Math.max(1, options?.teleportThresholdPx ?? 220);
    this.maxBufferSize = Math.max(2, options?.maxBufferSize ?? 10);
  }

  public push(snapshot: CoopCatSnapshot, receivedAtMs: number = Date.now()): void {
    const clean: CoopCatSnapshot = {
      ...snapshot,
      weight: Math.max(0, Math.min(100, snapshot.weight)),
    };

    const latest = this.buffer[this.buffer.length - 1];
    if (latest) {
      // Ignore stale out-of-order snapshots (unless clock jumped back dramatically on reconnect)
      const remoteDelta = clean.timestamp - latest.snapshot.timestamp;
      if (remoteDelta < 0 && remoteDelta > -5000) {
        return;
      }

      const dist = Math.hypot(clean.x - latest.snapshot.x, clean.y - latest.snapshot.y);
      if (dist > this.teleportThresholdPx) {
        // Snap immediately on respawn / chapter warp so the cat never slides across rooftops
        this.buffer = [{ snapshot: clean, receivedAt: receivedAtMs }];
        return;
      }

      if (receivedAtMs <= latest.receivedAt) {
        // Same-millisecond burst: replace newest sample cleanly to avoid zero-span intervals
        this.buffer[this.buffer.length - 1] = {
          snapshot: clean,
          receivedAt: latest.receivedAt,
        };
        return;
      }
    }

    this.buffer.push({ snapshot: clean, receivedAt: receivedAtMs });
    if (this.buffer.length > this.maxBufferSize) {
      this.buffer.splice(0, this.buffer.length - this.maxBufferSize);
    }
  }

  public sample(nowMs: number = Date.now()): CoopCatSnapshot | null {
    if (this.buffer.length === 0) return null;

    const renderTime = nowMs - this.interpolationDelayMs;
    const oldest = this.buffer[0];
    const newest = this.buffer[this.buffer.length - 1];

    // Before first renderable point: return earliest known snapshot without backward extrapolation
    if (renderTime <= oldest.receivedAt) {
      return { ...oldest.snapshot };
    }

    // Past newest snapshot: extrapolate along velocity, strictly capped at maxExtrapolationMs
    if (renderTime >= newest.receivedAt) {
      const extraMs = Math.min(this.maxExtrapolationMs, renderTime - newest.receivedAt);
      const dtSec = extraMs / 1000;
      return {
        ...newest.snapshot,
        x: newest.snapshot.x + newest.snapshot.vx * dtSec,
        y: newest.snapshot.y + newest.snapshot.vy * dtSec,
      };
    }

    // Find the straddling pair [a, b] where a.receivedAt <= renderTime <= b.receivedAt
    let idx = 0;
    while (idx + 1 < this.buffer.length && this.buffer[idx + 1].receivedAt < renderTime) {
      idx++;
    }

    // Drop stale snapshots strictly before our active pair
    if (idx > 0) {
      this.buffer.splice(0, idx);
    }

    const a = this.buffer[0];
    const b = this.buffer[1];
    if (!b) return { ...a.snapshot };

    const dist = Math.hypot(b.snapshot.x - a.snapshot.x, b.snapshot.y - a.snapshot.y);
    if (dist > this.teleportThresholdPx) {
      return { ...b.snapshot };
    }

    const span = b.receivedAt - a.receivedAt;
    const t = span > 0 ? Math.max(0, Math.min(1, (renderTime - a.receivedAt) / span)) : 1;
    const base = t >= 0.5 ? b.snapshot : a.snapshot;

    return {
      playerId: base.playerId,
      x: a.snapshot.x + (b.snapshot.x - a.snapshot.x) * t,
      y: a.snapshot.y + (b.snapshot.y - a.snapshot.y) * t,
      vx: a.snapshot.vx + (b.snapshot.vx - a.snapshot.vx) * t,
      vy: a.snapshot.vy + (b.snapshot.vy - a.snapshot.vy) * t,
      weight: a.snapshot.weight + (b.snapshot.weight - a.snapshot.weight) * t,
      facing: base.facing,
      animState: base.animState,
      timestamp: Math.round(a.snapshot.timestamp + (b.snapshot.timestamp - a.snapshot.timestamp) * t),
    };
  }

  public getLatest(): CoopCatSnapshot | null {
    const newest = this.buffer[this.buffer.length - 1];
    return newest ? { ...newest.snapshot } : null;
  }

  public hasSnapshot(): boolean {
    return this.buffer.length > 0;
  }

  public reset(): void {
    this.buffer = [];
  }
}
