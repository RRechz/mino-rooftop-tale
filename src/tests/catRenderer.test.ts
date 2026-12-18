import { describe, expect, it } from "vitest";
import { drawHeroCat, drawOffscreenCatIndicators } from "../engine/catRenderer";
import { createCat } from "../engine/physics";
import type { CatAnimState, CatEntity, CoatStyle } from "../engine/types";

interface RecordedCall {
  method: string;
  args: unknown[];
}

interface MockCanvasResult {
  ctx: CanvasRenderingContext2D;
  calls: RecordedCall[];
  getSaveDepth: () => number;
  getMinSaveDepth: () => number;
  getNonFiniteCalls: () => RecordedCall[];
}

function createMockCanvas2D(): MockCanvasResult {
  const calls: RecordedCall[] = [];
  const nonFiniteCalls: RecordedCall[] = [];
  let saveDepth = 0;
  let minSaveDepth = 0;

  const record = (method: string, args: unknown[]) => {
    const entry = { method, args };
    calls.push(entry);
    for (const arg of args) {
      if (typeof arg === "number" && !Number.isFinite(arg)) {
        nonFiniteCalls.push(entry);
        break;
      }
    }
  };

  const mockGradient = {
    addColorStop: (offset: number, color: string) => {
      record("gradient.addColorStop", [offset, color]);
    },
  };

  const ctx = {
    fillStyle: "#111111",
    strokeStyle: "#111111",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    globalAlpha: 1,
    font: "10px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    lineDashOffset: 0,

    save: () => {
      saveDepth += 1;
      record("save", []);
    },
    restore: () => {
      saveDepth -= 1;
      if (saveDepth < minSaveDepth) minSaveDepth = saveDepth;
      record("restore", []);
    },
    translate: (x: number, y: number) => record("translate", [x, y]),
    scale: (x: number, y: number) => record("scale", [x, y]),
    rotate: (angle: number) => record("rotate", [angle]),
    beginPath: () => record("beginPath", []),
    closePath: () => record("closePath", []),
    moveTo: (x: number, y: number) => record("moveTo", [x, y]),
    lineTo: (x: number, y: number) => record("lineTo", [x, y]),
    quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) =>
      record("quadraticCurveTo", [cpx, cpy, x, y]),
    bezierCurveTo: (
      cp1x: number,
      cp1y: number,
      cp2x: number,
      cp2y: number,
      x: number,
      y: number,
    ) => record("bezierCurveTo", [cp1x, cp1y, cp2x, cp2y, x, y]),
    arc: (
      x: number,
      y: number,
      radius: number,
      startAngle: number,
      endAngle: number,
      counterclockwise?: boolean,
    ) => record("arc", [x, y, radius, startAngle, endAngle, counterclockwise]),
    ellipse: (
      x: number,
      y: number,
      radiusX: number,
      radiusY: number,
      rotation: number,
      startAngle: number,
      endAngle: number,
      counterclockwise?: boolean,
    ) =>
      record("ellipse", [
        x,
        y,
        radiusX,
        radiusY,
        rotation,
        startAngle,
        endAngle,
        counterclockwise,
      ]),
    roundRect: (x: number, y: number, w: number, h: number, radii?: number | number[]) =>
      record("roundRect", [x, y, w, h, radii]),
    rect: (x: number, y: number, w: number, h: number) => record("rect", [x, y, w, h]),
    fill: () => record("fill", []),
    stroke: () => record("stroke", []),
    clip: () => record("clip", []),
    setLineDash: (segments: number[]) => record("setLineDash", [segments]),
    fillText: (text: string, x: number, y: number) => record("fillText", [text, x, y]),
    measureText: (text: string) => ({ width: text.length * 7 }),
    createRadialGradient: (
      x0: number,
      y0: number,
      r0: number,
      x1: number,
      y1: number,
      r1: number,
    ) => {
      record("createRadialGradient", [x0, y0, r0, x1, y1, r1]);
      return mockGradient;
    },
  } as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    calls,
    getSaveDepth: () => saveDepth,
    getMinSaveDepth: () => minSaveDepth,
    getNonFiniteCalls: () => nonFiniteCalls,
  };
}

function makeCat(overrides: Partial<CatEntity> = {}): CatEntity {
  const base = createCat(
    overrides.id ?? "p1",
    overrides.name ?? "Mino",
    overrides.x ?? 240,
    overrides.y ?? 360,
    overrides.weight ?? 25,
    overrides.coatStyle,
  );
  return { ...base, ...overrides };
}

describe("catRenderer", () => {
  const coats: readonly CoatStyle[] = ["tuxedo", "calico-mono", "tabby", "van"];
  const states: readonly CatAnimState[] = ["idle", "run", "jump", "fall", "slam"];
  const weights: readonly number[] = [10, 52, 88]; // light, normal, heavy

  it("renders all 4 coat styles x 5 anim states x 3 weight tiers with balanced save/restore and zero NaN", () => {
    for (const coatStyle of coats) {
      for (const animState of states) {
        for (const weight of weights) {
          const mock = createMockCanvas2D();
          const cat = makeCat({
            coatStyle,
            animState,
            weight,
            vx: animState === "run" ? 280 : animState === "jump" ? 190 : 0,
            vy: animState === "jump" ? -420 : animState === "fall" ? 380 : animState === "slam" ? 860 : 0,
            grounded: animState === "idle" || animState === "run",
            slamming: animState === "slam",
            animTime: 1.45,
          });

          expect(() =>
            drawHeroCat(mock.ctx, cat, {
              time: 2.35,
              showNameTag: false,
            }),
          ).not.toThrow();

          expect(mock.getSaveDepth()).toBe(0);
          expect(mock.getMinSaveDepth()).toBeGreaterThanOrEqual(0);
          expect(mock.getNonFiniteCalls()).toEqual([]);
          expect(mock.calls.length).toBeGreaterThan(25);
        }
      }
    }
  });

  it("renders happy ^w^ expression when justAteTimer > 0 without errors or NaN", () => {
    const mock = createMockCanvas2D();
    const cat = makeCat({ id: "p1", weight: 62, animState: "idle", grounded: true });

    drawHeroCat(mock.ctx, cat, {
      time: 4.1,
      showNameTag: true,
      justAteTimer: 0.45,
    });

    expect(mock.getSaveDepth()).toBe(0);
    expect(mock.getNonFiniteCalls()).toEqual([]);
    expect(mock.calls.some((c) => c.method === "fillText" && c.args[0] === "Mino")).toBe(true);
  });

  it("renders burn zoomies aura & effort puffs when burnTimer > 0", () => {
    const mockNormal = createMockCanvas2D();
    const mockBurn = createMockCanvas2D();
    const normalCat = makeCat({ animState: "run", vx: 320, grounded: true, burnTimer: 0 });
    const burnCat = makeCat({ animState: "run", vx: 430, grounded: true, burnTimer: 0.16 });

    drawHeroCat(mockNormal.ctx, normalCat, { time: 1.2, showNameTag: false });
    drawHeroCat(mockBurn.ctx, burnCat, { time: 1.2, showNameTag: false });

    expect(mockBurn.getSaveDepth()).toBe(0);
    expect(mockBurn.getNonFiniteCalls()).toEqual([]);
    expect(mockBurn.calls.some((c) => c.method === "createRadialGradient")).toBe(true);
    expect(mockNormal.calls.some((c) => c.method === "createRadialGradient")).toBe(false);
  });

  it("renders distinct accessories for p1 (Mino collar/bell) and p2 (Sora fluttering scarf)", () => {
    const mockP1 = createMockCanvas2D();
    const mockP2 = createMockCanvas2D();

    const mino = makeCat({
      id: "p1",
      name: "Mino",
      coatStyle: "tuxedo",
      animState: "run",
      vx: 260,
      grounded: true,
    });
    const sora = makeCat({
      id: "p2",
      name: "Sora",
      coatStyle: "tuxedo",
      animState: "run",
      vx: 260,
      grounded: true,
    });

    drawHeroCat(mockP1.ctx, mino, { time: 3.0, showNameTag: true });
    drawHeroCat(mockP2.ctx, sora, { time: 3.0, showNameTag: true });

    expect(mockP1.getSaveDepth()).toBe(0);
    expect(mockP2.getSaveDepth()).toBe(0);
    expect(mockP1.getNonFiniteCalls()).toEqual([]);
    expect(mockP2.getNonFiniteCalls()).toEqual([]);

    // Sora's 2 fluttering scarf ribbons issue extra quadraticCurveTo strokes compared to Mino's bell collar
    const p1QuadCount = mockP1.calls.filter((c) => c.method === "quadraticCurveTo").length;
    const p2QuadCount = mockP2.calls.filter((c) => c.method === "quadraticCurveTo").length;
    expect(p2QuadCount).toBeGreaterThan(p1QuadCount);
  });

  it("handles idle blinking, facing left (-1), and defensive non-finite inputs cleanly", () => {
    const mock = createMockCanvas2D();
    const cat = makeCat({
      facing: -1,
      animState: "idle",
      grounded: true,
      animTime: 3.75, // inside blink window
      squashX: Number.NaN,
      squashY: Number.POSITIVE_INFINITY,
    });

    drawHeroCat(mock.ctx, cat, { time: 5.0, showNameTag: false });

    expect(mock.getSaveDepth()).toBe(0);
    expect(mock.getNonFiniteCalls()).toEqual([]);
  });

  it("drawOffscreenCatIndicators renders pills only for offscreen/edge cats with balanced save/restore", () => {
    const mock = createMockCanvas2D();
    const onScreenMino = makeCat({ id: "p1", name: "Mino", x: 400, y: 300 });
    const offLeftSora = makeCat({ id: "p2", name: "Sora", x: -120, y: 260 });
    const offRightCat = makeCat({ id: "p2", name: "Neko", x: 1120, y: 520 });

    drawOffscreenCatIndicators(
      mock.ctx,
      [onScreenMino, offLeftSora, offRightCat],
      0,
      0,
      800,
      600,
      2.5,
    );

    expect(mock.getSaveDepth()).toBe(0);
    expect(mock.getMinSaveDepth()).toBeGreaterThanOrEqual(0);
    expect(mock.getNonFiniteCalls()).toEqual([]);

    const labels = mock.calls
      .filter((c) => c.method === "fillText")
      .map((c) => c.args[0]);
    expect(labels).toContain("SORA");
    expect(labels).toContain("NEKO");
    expect(labels).not.toContain("MINO");
  });
});
