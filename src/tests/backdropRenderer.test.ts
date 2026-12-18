import { describe, expect, it } from "vitest";
import {
  BackdropRenderer,
  resolveChapterBiome,
  type BackdropRenderParams,
  type ChapterBiome,
} from "../engine/backdropRenderer";
import type { Platform } from "../engine/types";

interface MockCanvasTracker {
  ctx: CanvasRenderingContext2D;
  saveCount: number;
  restoreCount: number;
  minStackDepth: number;
  stackDepth: number;
  drawCalls: number;
  nonFiniteArgs: Array<{ method: string; args: unknown[] }>;
}

function createMockCanvas2D(options?: { omitGradients?: boolean; omitPattern?: boolean }): MockCanvasTracker {
  const tracker: MockCanvasTracker = {
    ctx: null as unknown as CanvasRenderingContext2D,
    saveCount: 0,
    restoreCount: 0,
    minStackDepth: 0,
    stackDepth: 0,
    drawCalls: 0,
    nonFiniteArgs: [],
  };

  const checkNumericArgs = (method: string, args: unknown[]) => {
    for (const arg of args) {
      if (typeof arg === "number" && !Number.isFinite(arg)) {
        tracker.nonFiniteArgs.push({ method, args });
        break;
      }
    }
  };

  const mockGradient = {
    addColorStop: (offset: number, _color: string) => {
      checkNumericArgs("addColorStop", [offset]);
    },
  };

  const ctxObj: Record<string, unknown> = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    globalAlpha: 1,
    save: () => {
      tracker.saveCount += 1;
      tracker.stackDepth += 1;
    },
    restore: () => {
      tracker.restoreCount += 1;
      tracker.stackDepth -= 1;
      if (tracker.stackDepth < tracker.minStackDepth) {
        tracker.minStackDepth = tracker.stackDepth;
      }
    },
    beginPath: () => {},
    closePath: () => {},
    fill: () => {
      tracker.drawCalls += 1;
    },
    stroke: () => {
      tracker.drawCalls += 1;
    },
    fillRect: (...args: number[]) => {
      checkNumericArgs("fillRect", args);
      tracker.drawCalls += 1;
    },
    strokeRect: (...args: number[]) => {
      checkNumericArgs("strokeRect", args);
      tracker.drawCalls += 1;
    },
    moveTo: (...args: number[]) => {
      checkNumericArgs("moveTo", args);
    },
    lineTo: (...args: number[]) => {
      checkNumericArgs("lineTo", args);
    },
    quadraticCurveTo: (...args: number[]) => {
      checkNumericArgs("quadraticCurveTo", args);
    },
    arc: (...args: number[]) => {
      checkNumericArgs("arc", args);
    },
    ellipse: (...args: number[]) => {
      checkNumericArgs("ellipse", args);
    },
  };

  if (!options?.omitGradients) {
    ctxObj.createLinearGradient = (...args: number[]) => {
      checkNumericArgs("createLinearGradient", args);
      return mockGradient;
    };
    ctxObj.createRadialGradient = (...args: number[]) => {
      checkNumericArgs("createRadialGradient", args);
      return mockGradient;
    };
  }

  if (!options?.omitPattern) {
    ctxObj.createPattern = () => ({}) as CanvasPattern;
  }

  tracker.ctx = ctxObj as unknown as CanvasRenderingContext2D;
  return tracker;
}

const ALL_CHAPTERS: readonly { id: string; expected: ChapterBiome }[] = [
  { id: "ch1-silent-rooftops", expected: "silent-rooftops" },
  { id: "ch2-rain-market", expected: "rain-market" },
  { id: "ch3-glass-greenhouse", expected: "glass-greenhouse" },
  { id: "ch4-antenna-ridge", expected: "antenna-ridge" },
  { id: "ch5-warm-window", expected: "warm-window" },
];

const SAMPLE_PLATFORMS: readonly Platform[] = [
  { id: "roof-wide", x: 120, y: 420, width: 320, height: 140, kind: "roof" },
  { id: "roof-tower", x: 520, y: 390, width: 240, height: 120, kind: "roof", hasWaterTower: true },
  { id: "ledge-a", x: 820, y: 360, width: 140, height: 36, kind: "ledge" },
  { id: "bridge-a", x: 1020, y: 380, width: 180, height: 18, kind: "bridge" },
  { id: "fragile-a", x: 1250, y: 380, width: 110, height: 18, kind: "fragile" },
];

describe("resolveChapterBiome", () => {
  it("maps all 5 story chapter IDs to their dedicated biomes", () => {
    for (const entry of ALL_CHAPTERS) {
      expect(resolveChapterBiome(entry.id)).toBe(entry.expected);
    }
  });

  it("falls back to silent-rooftops for endless, undefined, empty, and unknown IDs", () => {
    expect(resolveChapterBiome("endless")).toBe("silent-rooftops");
    expect(resolveChapterBiome(undefined)).toBe("silent-rooftops");
    expect(resolveChapterBiome("")).toBe("silent-rooftops");
    expect(resolveChapterBiome("ch99-mystery-district")).toBe("silent-rooftops");
  });
});

describe("BackdropRenderer", () => {
  it("renders drawBackdrop, drawForegroundAtmosphere, and drawRooftopStoryProps cleanly across all 5 biomes", () => {
    const renderer = new BackdropRenderer();

    for (const chapter of ALL_CHAPTERS) {
      const tracker = createMockCanvas2D();
      const params: BackdropRenderParams = {
        chapterId: chapter.id,
        cameraX: 640,
        cameraY: -45,
        time: 12.75,
        vw: 1280,
        vh: 720,
        goalX: 3400,
      };

      expect(() => renderer.drawBackdrop(tracker.ctx, params)).not.toThrow();
      expect(() => renderer.drawForegroundAtmosphere(tracker.ctx, params)).not.toThrow();

      for (const platform of SAMPLE_PLATFORMS) {
        expect(() =>
          renderer.drawRooftopStoryProps(tracker.ctx, platform, chapter.id, params.time),
        ).not.toThrow();
      }

      expect(tracker.saveCount).toBeGreaterThan(0);
      expect(tracker.saveCount).toBe(tracker.restoreCount);
      expect(tracker.stackDepth).toBe(0);
      expect(tracker.minStackDepth).toBe(0);
      expect(tracker.drawCalls).toBeGreaterThan(20);
      expect(tracker.nonFiniteArgs).toEqual([]);
    }
  });

  it("handles headless environments without document, gradients, or createPattern safely", () => {
    expect(typeof document).toBe("undefined");
    const renderer = new BackdropRenderer();
    const tracker = createMockCanvas2D({ omitGradients: true, omitPattern: true });

    const params: BackdropRenderParams = {
      chapterId: "ch4-antenna-ridge",
      cameraX: -250,
      cameraY: 120,
      time: 4.5,
      vw: 960,
      vh: 540,
    };

    expect(() => renderer.drawBackdrop(tracker.ctx, params)).not.toThrow();
    expect(() => renderer.drawForegroundAtmosphere(tracker.ctx, params)).not.toThrow();
    expect(tracker.saveCount).toBe(tracker.restoreCount);
    expect(tracker.stackDepth).toBe(0);
    expect(tracker.nonFiniteArgs).toEqual([]);
  });

  it("guards against zero viewports, broken platforms, and non-finite inputs", () => {
    const renderer = new BackdropRenderer();
    const tracker = createMockCanvas2D();

    renderer.drawBackdrop(tracker.ctx, {
      chapterId: "ch1-silent-rooftops",
      cameraX: Number.NaN,
      cameraY: Number.POSITIVE_INFINITY,
      time: Number.NaN,
      vw: 0,
      vh: 0,
    });
    expect(tracker.drawCalls).toBe(0);

    renderer.drawBackdrop(tracker.ctx, {
      chapterId: "ch5-warm-window",
      cameraX: Number.NaN,
      cameraY: Number.NaN,
      time: Number.NaN,
      vw: 800,
      vh: 600,
      goalX: Number.NaN,
    });
    expect(tracker.nonFiniteArgs).toEqual([]);
    expect(tracker.saveCount).toBe(tracker.restoreCount);

    const brokenPlatform: Platform = {
      id: "broken-1",
      x: 100,
      y: 300,
      width: 200,
      height: 80,
      kind: "roof",
      broken: true,
    };
    const beforeCalls = tracker.drawCalls;
    renderer.drawRooftopStoryProps(tracker.ctx, brokenPlatform, "ch2-rain-market", 5);
    expect(tracker.drawCalls).toBe(beforeCalls);
  });
});
