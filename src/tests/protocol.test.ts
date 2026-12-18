import { describe, expect, it } from "vitest";
import { decodeCoopPacket, encodeCoopPacket, generateRoomCode } from "../net/protocol";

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

  it("rejects malformed or invalid packets cleanly", () => {
    expect(decodeCoopPacket("not-json")).toBeNull();
    expect(decodeCoopPacket(JSON.stringify({ type: "snapshot", payload: { playerId: "p3" } }))).toBeNull();
    expect(decodeCoopPacket(JSON.stringify({ type: "unknown" }))).toBeNull();
  });

  it("generates readable 6-character room codes", () => {
    const code = generateRoomCode();
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
  });
});
