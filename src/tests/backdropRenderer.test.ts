import { describe, expect, it } from "vitest";
import {
  BackdropRenderer,
  resolveChapterBiome,
  type BackdropRenderParams,
  type ChapterBiome,
} from "../engine/backdropRenderer";
import { PALETTE } from "../engine/palette";
import type { Platform } from "../engine/types";

interface ArcCall {
  x: number;
  y: number;
  radius: number;
  startAngle: number;
  endAngle: number;
}

interface EllipseCall {
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
}

interface LinearGradientCall {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface MockCanvasTracker {
  ctx: CanvasRenderingContext2D;
  saveCount: number;
  restoreCount: number;
  minStackDepth: number;
  stackDepth: number;
  drawCalls: number;
  quadraticCurveCount: number;
  arcCalls: ArcCall[];
  ellipseCalls: EllipseCall[];
  linearGradients: LinearGradientCall[];
  colorsUsed: string[];
  nonFiniteArgs: Array<{ method: string; args: unknown[] }>;
}

const ALLOWED_HEX = new Set<string>(Object.values(PALETTE).map((c) => c.toUpperCase()));
const ALLOWED_RGB_PREFIXES = new Set<string>([
  "246, 244, 238", // cream
  "230, 225, 215", // mist
  "190, 187, 173", // taupe
  "119, 119, 119", // slate
  "51, 51, 51", // graphite
  "17, 17, 17", // ink
]);

function isStrictMonochromeColor(value: string): boolean {
  const trimmed = value.trim();
  if (ALLOWED_HEX.has(trimmed.toUpperCase())) {
    return true;
  }
  const rgbaMatch = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/i.exec(trimmed);
  if (rgbaMatch) {
    const key = `${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}`;
    const alpha = Number(rgbaMatch[4]);
    return ALLOWED_RGB_PREFIXES.has(key) && Number.isFinite(alpha) && alpha >= 0 && alpha <= 1;
  }
  return false;
}

function createMockCanvas2D(options?: { omitGradients?: boolean; omitPattern?: boolean }): MockCanvasTracker {
  const tracker: MockCanvasTracker = {
    ctx: null as unknown as CanvasRenderingContext2D,
    saveCount: 0,
    restoreCount: 0,
    minStackDepth: 0,
    stackDepth: 0,
    drawCalls: 0,
    quadraticCurveCount: 0,
    arcCalls: [],
    ellipseCalls: [],
    linearGradients: [],
    colorsUsed: [],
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

  const recordStyleColor = (style: unknown) => {
    if (typeof style === "string" && style.length > 0) {
      tracker.colorsUsed.push(style);
    }
  };

  const mockGradient = {
    addColorStop: (offset: number, color: string) => {
      checkNumericArgs("addColorStop", [offset]);
      recordStyleColor(color);
    },
  };

  let currentFillStyle: unknown = "";
  let currentStrokeStyle: unknown = "";

  const ctxObj: Record<string, unknown> = {
    get fillStyle() {
      return currentFillStyle;
    },
    set fillStyle(val: unknown) {
      currentFillStyle = val;
      recordStyleColor(val);
    },
    get strokeStyle() {
      return currentStrokeStyle;
    },
    set strokeStyle(val: unknown) {
      currentStrokeStyle = val;
      recordStyleColor(val);
    },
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
      tracker.quadraticCurveCount += 1;
    },
    arc: (...args: number[]) => {
      checkNumericArgs("arc", args);
      tracker.arcCalls.push({
        x: args[0],
        y: args[1],
        radius: args[2],
        startAngle: args[3],
        endAngle: args[4],
      });
    },
    ellipse: (...args: number[]) => {
      checkNumericArgs("ellipse", args);
      tracker.ellipseCalls.push({
        x: args[0],
        y: args[1],
        radiusX: args[2],
        radiusY: args[3],
      });
    },
  };

  if (!options?.omitGradients) {
    ctxObj.createLinearGradient = (...args: number[]) => {
      checkNumericArgs("createLinearGradient", args);
      tracker.linearGradients.push({
        x0: args[0],
        y0: args[1],
        x1: args[2],
        y1: args[3],
      });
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
  it("renders drawBackdrop, drawForegroundAtmosphere, and drawRooftopStoryProps cleanly with Istanbul landmarks across all 5 biomes", () => {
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
      expect(tracker.drawCalls).toBeGreaterThan(60);
      expect(tracker.nonFiniteArgs).toEqual([]);

      // Strictly 6-color warm monochrome palette check
      expect(tracker.colorsUsed.length).toBeGreaterThan(0);
      for (const color of tracker.colorsUsed) {
        expect(isStrictMonochromeColor(color), `Unexpected non-palette color: ${color}`).toBe(true);
      }
    }
  });

  it("uses stratified drifting contour fog with zero circular or elliptical fog blobs", () => {
    const renderer = new BackdropRenderer();

    for (const chapter of ALL_CHAPTERS) {
      const fgTracker = createMockCanvas2D();
      const bgTracker = createMockCanvas2D();
      const params: BackdropRenderParams = {
        chapterId: chapter.id,
        cameraX: 480,
        cameraY: 0,
        time: 8.2,
        vw: 1280,
        vh: 720,
        goalX: 3000,
      };

      renderer.drawForegroundAtmosphere(fgTracker.ctx, params);

      // Foreground atmosphere must draw ZERO ellipses and ZERO large circular fog blobs
      expect(fgTracker.ellipseCalls).toEqual([]);
      const largeFgFogCircles = fgTracker.arcCalls.filter((call) => call.radius > 5);
      expect(largeFgFogCircles).toEqual([]);

      // Foreground fog must actively use smooth quadratic curves and vertical linear gradients
      expect(fgTracker.quadraticCurveCount).toBeGreaterThan(20);
      const verticalFgGradients = fgTracker.linearGradients.filter(
        (g) => g.x0 === g.x1 && g.y1 > g.y0,
      );
      expect(verticalFgGradients.length).toBeGreaterThanOrEqual(3);

      // Backdrop clouds, valley fog, mid fog, chimney smoke, and alley steam must never draw wide elliptical blobs
      renderer.drawBackdrop(bgTracker.ctx, params);
      const largeBgEllipses = bgTracker.ellipseCalls.filter(
        (call) => call.radiusX > 12 || call.radiusY > 12,
      );
      expect(largeBgEllipses).toEqual([]);
      expect(bgTracker.quadraticCurveCount).toBeGreaterThan(40);
      const verticalBgGradients = bgTracker.linearGradients.filter(
        (g) => g.x0 === g.x1 && g.y1 > g.y0,
      );
      expect(verticalBgGradients.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("supports optional inInterior and streetLevel parameters while staying backward-compatible", () => {
    const renderer = new BackdropRenderer();

    const outdoorStorm = createMockCanvas2D();
    const indoorStorm = createMockCanvas2D();
    const baseParams: BackdropRenderParams = {
      chapterId: "ch4-antenna-ridge",
      cameraX: 520,
      cameraY: -20,
      time: 6.4,
      vw: 1280,
      vh: 720,
    };

    renderer.drawForegroundAtmosphere(outdoorStorm.ctx, baseParams);
    renderer.drawForegroundAtmosphere(indoorStorm.ctx, { ...baseParams, inInterior: true });

    // Indoor mode suppresses outdoor storm rain streaks in foreground atmosphere
    expect(indoorStorm.drawCalls).toBeLessThan(outdoorStorm.drawCalls);
    expect(indoorStorm.saveCount).toBe(indoorStorm.restoreCount);
    expect(indoorStorm.nonFiniteArgs).toEqual([]);

    // Street-level and interior modes render cleanly across all biomes
    for (const chapter of ALL_CHAPTERS) {
      const streetTracker = createMockCanvas2D();
      const interiorTracker = createMockCanvas2D();
      const p: BackdropRenderParams = {
        chapterId: chapter.id,
        cameraX: 300,
        cameraY: 15,
        time: 9.1,
        vw: 1280,
        vh: 720,
      };

      renderer.drawBackdrop(streetTracker.ctx, { ...p, streetLevel: true });
      renderer.drawForegroundAtmosphere(streetTracker.ctx, { ...p, streetLevel: true });
      expect(streetTracker.saveCount).toBe(streetTracker.restoreCount);
      expect(streetTracker.nonFiniteArgs).toEqual([]);

      renderer.drawBackdrop(interiorTracker.ctx, { ...p, inInterior: true });
      renderer.drawForegroundAtmosphere(interiorTracker.ctx, { ...p, inInterior: true });
      expect(interiorTracker.saveCount).toBe(interiorTracker.restoreCount);
      expect(interiorTracker.nonFiniteArgs).toEqual([]);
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
