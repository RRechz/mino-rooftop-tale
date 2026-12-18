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
  | { type: "chapter_complete"; chapterId: string; score: number };

const VALID_ANIMS = new Set<CatAnimState>(["idle", "run", "jump", "fall", "slam"]);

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
        (s.playerId !== "p1" && s.playerId !== "p2") ||
        typeof s.x !== "number" ||
        typeof s.y !== "number" ||
        typeof s.vx !== "number" ||
        typeof s.vy !== "number" ||
        typeof s.weight !== "number" ||
        (s.facing !== 1 && s.facing !== -1) ||
        !s.animState ||
        !VALID_ANIMS.has(s.animState) ||
        typeof s.timestamp !== "number"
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
      if (typeof c.itemId !== "string" || (c.by !== "p1" && c.by !== "p2")) return null;
      return { type: "collect", itemId: c.itemId, by: c.by };
    }

    if (parsed.type === "checkpoint") {
      const cp = parsed as { checkpointId?: unknown; chapterId?: unknown };
      if (typeof cp.checkpointId !== "string" || typeof cp.chapterId !== "string") return null;
      return { type: "checkpoint", checkpointId: cp.checkpointId, chapterId: cp.chapterId };
    }

    if (parsed.type === "chapter_complete") {
      const cc = parsed as { chapterId?: unknown; score?: unknown };
      if (typeof cc.chapterId !== "string" || typeof cc.score !== "number") return null;
      return { type: "chapter_complete", chapterId: cc.chapterId, score: cc.score };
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
