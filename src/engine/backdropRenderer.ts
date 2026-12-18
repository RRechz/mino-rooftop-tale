import { PALETTE, paletteRgba } from "./palette";
import type { Platform } from "./types";

export type ChapterBiome =
  | "silent-rooftops"
  | "rain-market"
  | "glass-greenhouse"
  | "antenna-ridge"
  | "warm-window";

export interface BackdropRenderParams {
  chapterId?: string;
  cameraX: number;
  cameraY: number;
  time: number;
  vw: number;
  vh: number;
  goalX?: number;
}

type RoofStyle = "gable" | "stepped" | "mansard" | "dome" | "conservatory" | "spire";

interface SkylineBuilding {
  x: number;
  width: number;
  height: number;
  roofStyle: RoofStyle;
  seed: number;
  hasChimney: boolean;
  hasWaterTower: boolean;
  hasAntenna: boolean;
  windowCols: number;
  windowRows: number;
}

interface FloatingMote {
  xFrac: number;
  yFrac: number;
  radius: number;
  speedX: number;
  speedY: number;
  bobAmp: number;
  bobFreq: number;
  phase: number;
  parallax: number;
  bright: boolean;
}

interface RainStreak {
  xFrac: number;
  yFrac: number;
  length: number;
  speed: number;
  width: number;
  alpha: number;
}

interface MorningBird {
  offsetX: number;
  offsetY: number;
  wingSpan: number;
  flapPhase: number;
  flapSpeed: number;
}

const HILL_SPAN = 1600;
const FAR_SPAN = 1440;
const MID_SPAN = 1360;
const NEAR_SPAN = 1420;

const FAR_BUILDINGS: readonly SkylineBuilding[] = [
  { x: 0, width: 118, height: 220, roofStyle: "gable", seed: 13, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 3 },
  { x: 132, width: 148, height: 295, roofStyle: "stepped", seed: 29, hasChimney: false, hasWaterTower: false, hasAntenna: true, windowCols: 3, windowRows: 4 },
  { x: 294, width: 108, height: 195, roofStyle: "mansard", seed: 43, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 2 },
  { x: 416, width: 172, height: 332, roofStyle: "spire", seed: 59, hasChimney: false, hasWaterTower: false, hasAntenna: true, windowCols: 3, windowRows: 5 },
  { x: 604, width: 134, height: 245, roofStyle: "dome", seed: 71, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 3 },
  { x: 754, width: 158, height: 304, roofStyle: "conservatory", seed: 83, hasChimney: false, hasWaterTower: false, hasAntenna: true, windowCols: 3, windowRows: 4 },
  { x: 928, width: 116, height: 205, roofStyle: "gable", seed: 97, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 3 },
  { x: 1060, width: 176, height: 278, roofStyle: "stepped", seed: 109, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 4 },
  { x: 1252, width: 152, height: 242, roofStyle: "mansard", seed: 127, hasChimney: true, hasWaterTower: false, hasAntenna: true, windowCols: 2, windowRows: 3 },
];

const MID_BUILDINGS: readonly SkylineBuilding[] = [
  { x: 0, width: 154, height: 224, roofStyle: "gable", seed: 137, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 4 },
  { x: 178, width: 124, height: 276, roofStyle: "stepped", seed: 149, hasChimney: false, hasWaterTower: true, hasAntenna: false, windowCols: 2, windowRows: 5 },
  { x: 326, width: 174, height: 196, roofStyle: "dome", seed: 163, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 4, windowRows: 3 },
  { x: 524, width: 142, height: 292, roofStyle: "spire", seed: 179, hasChimney: true, hasWaterTower: false, hasAntenna: true, windowCols: 3, windowRows: 5 },
  { x: 690, width: 164, height: 234, roofStyle: "conservatory", seed: 191, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 4 },
  { x: 878, width: 128, height: 262, roofStyle: "mansard", seed: 211, hasChimney: true, hasWaterTower: false, hasAntenna: true, windowCols: 2, windowRows: 4 },
  { x: 1030, width: 158, height: 210, roofStyle: "gable", seed: 223, hasChimney: false, hasWaterTower: true, hasAntenna: false, windowCols: 3, windowRows: 3 },
  { x: 1208, width: 130, height: 246, roofStyle: "stepped", seed: 239, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 4 },
];

const NEAR_BUILDINGS: readonly SkylineBuilding[] = [
  { x: 14, width: 138, height: 134, roofStyle: "gable", seed: 251, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 2 },
  { x: 204, width: 108, height: 166, roofStyle: "stepped", seed: 263, hasChimney: false, hasWaterTower: true, hasAntenna: true, windowCols: 2, windowRows: 3 },
  { x: 372, width: 158, height: 122, roofStyle: "conservatory", seed: 277, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 2 },
  { x: 584, width: 124, height: 172, roofStyle: "dome", seed: 293, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 3 },
  { x: 766, width: 146, height: 130, roofStyle: "mansard", seed: 307, hasChimney: false, hasWaterTower: true, hasAntenna: false, windowCols: 3, windowRows: 2 },
  { x: 966, width: 118, height: 156, roofStyle: "spire", seed: 317, hasChimney: true, hasWaterTower: false, hasAntenna: true, windowCols: 2, windowRows: 3 },
  { x: 1142, width: 162, height: 126, roofStyle: "gable", seed: 331, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 2 },
];

const FLOATING_MOTES: readonly FloatingMote[] = Array.from({ length: 34 }, (_, i) => {
  const h1 = fract(Math.sin((i + 1) * 127.1) * 43758.5453);
  const h2 = fract(Math.sin((i + 1) * 269.5) * 24634.6345);
  const h3 = fract(Math.sin((i + 1) * 419.2) * 19283.7465);
  return {
    xFrac: h1,
    yFrac: 0.08 + h2 * 0.78,
    radius: 1.1 + h3 * 2.2,
    speedX: 4 + h1 * 12,
    speedY: -2 - h2 * 6,
    bobAmp: 5 + h2 * 14,
    bobFreq: 0.5 + h3 * 0.9,
    phase: h1 * Math.PI * 2,
    parallax: 0.14 + h3 * 0.36,
    bright: i % 3 === 0,
  };
});

const BG_RAIN_STREAKS: readonly RainStreak[] = Array.from({ length: 42 }, (_, i) => {
  const h1 = fract(Math.sin((i + 7) * 91.7) * 31415.9265);
  const h2 = fract(Math.sin((i + 7) * 213.3) * 27182.8182);
  const h3 = fract(Math.sin((i + 7) * 347.9) * 16180.3398);
  return {
    xFrac: h1,
    yFrac: h2,
    length: 18 + h3 * 26,
    speed: 260 + h3 * 190,
    width: 0.8 + h3 * 0.6,
    alpha: 0.16 + h3 * 0.18,
  };
});

const FG_RAIN_STREAKS: readonly RainStreak[] = Array.from({ length: 34 }, (_, i) => {
  const h1 = fract(Math.sin((i + 31) * 141.3) * 43758.5453);
  const h2 = fract(Math.sin((i + 31) * 289.1) * 22578.1459);
  const h3 = fract(Math.sin((i + 31) * 401.7) * 18423.9137);
  return {
    xFrac: h1,
    yFrac: h2,
    length: 28 + h3 * 38,
    speed: 440 + h3 * 240,
    width: 1.0 + h3 * 0.8,
    alpha: 0.22 + h3 * 0.22,
  };
});

const MORNING_BIRDS: readonly MorningBird[] = [
  { offsetX: 0, offsetY: 0, wingSpan: 11, flapPhase: 0.0, flapSpeed: 4.4 },
  { offsetX: -24, offsetY: 11, wingSpan: 9.5, flapPhase: 0.9, flapSpeed: 4.7 },
  { offsetX: -46, offsetY: 22, wingSpan: 8.5, flapPhase: 1.8, flapSpeed: 4.3 },
  { offsetX: -22, offsetY: -12, wingSpan: 9.2, flapPhase: 2.3, flapSpeed: 4.6 },
  { offsetX: -48, offsetY: -22, wingSpan: 8.0, flapPhase: 3.1, flapSpeed: 4.5 },
  { offsetX: -72, offsetY: -31, wingSpan: 7.2, flapPhase: 3.9, flapSpeed: 4.8 },
];

function fract(v: number): number {
  return v - Math.floor(v);
}

function safeFinite(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

function wrapMod(value: number, span: number): number {
  if (span <= 0) return 0;
  return ((value % span) + span) % span;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed: number, salt: number): number {
  return fract(Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453);
}

/**
 * Resolves a chapter identifier into one of the 5 bespoke chapter biomes.
 */
export function resolveChapterBiome(chapterId?: string): ChapterBiome {
  if (!chapterId) {
    return "silent-rooftops";
  }
  const normalized = chapterId.trim().toLowerCase();
  switch (normalized) {
    case "ch2-rain-market":
    case "rain-market":
      return "rain-market";
    case "ch3-glass-greenhouse":
    case "glass-greenhouse":
      return "glass-greenhouse";
    case "ch4-antenna-ridge":
    case "antenna-ridge":
      return "antenna-ridge";
    case "ch5-warm-window":
    case "warm-window":
      return "warm-window";
    case "ch1-silent-rooftops":
    case "silent-rooftops":
    case "endless":
    default:
      return "silent-rooftops";
  }
}

export class BackdropRenderer {
  private paperPattern: CanvasPattern | null | undefined = undefined;

  public drawBackdrop(ctx: CanvasRenderingContext2D, params: BackdropRenderParams): void {
    const vw = safeFinite(params.vw, 0);
    const vh = safeFinite(params.vh, 0);
    if (vw <= 0 || vh <= 0) {
      return;
    }

    const cameraX = safeFinite(params.cameraX, 0);
    const cameraY = safeFinite(params.cameraY, 0);
    const time = safeFinite(params.time, 0);
    const biome = resolveChapterBiome(params.chapterId);

    ctx.save();
    try {
      // 1. Sky canvas, celestial landmarks, clouds, and Distant Home Attic Beacon
      this.drawSkyAndCelestials(ctx, biome, cameraX, time, vw, vh, params.goalX);

      // 2. Depth Layer 0: Far misty hills / terraced spires (0.08x)
      this.drawFarMistyHills(ctx, biome, cameraX * 0.08, cameraY * 0.03, time, vw, vh);

      // 3. Depth Layer 1: Far architectural skyline (0.15x, PALETTE.mist)
      this.drawSkylineLayer(
        ctx,
        FAR_BUILDINGS,
        biome,
        "far",
        cameraX * 0.15,
        cameraY * 0.06,
        time,
        vw,
        vh,
        FAR_SPAN,
      );

      // Soft horizon mist veil separating Far and Mid layers
      this.drawAtmosphericVeil(ctx, biome, vw, vh, 0.56, 0.88);

      // 4. Depth Layer 2: Mid architectural skyline (0.32x, PALETTE.taupe)
      this.drawSkylineLayer(
        ctx,
        MID_BUILDINGS,
        biome,
        "mid",
        cameraX * 0.32,
        cameraY * 0.11,
        time,
        vw,
        vh,
        MID_SPAN,
      );

      // 5. Biome-specific mid-ground living atmosphere (steam plumes, fog ribbons, background rain)
      this.drawMidBiomeAtmosphere(ctx, biome, cameraX, time, vw, vh);

      // 6. Depth Layer 3: Near-BG architectural silhouettes (0.52x, PALETTE.slate at subtle alpha)
      this.drawSkylineLayer(
        ctx,
        NEAR_BUILDINGS,
        biome,
        "near",
        cameraX * 0.52,
        cameraY * 0.18,
        time,
        vw,
        vh,
        NEAR_SPAN,
      );

      // 7. Drifting atmospheric dust / botanical pollen motes
      this.drawFloatingMotes(ctx, biome, cameraX, time, vw, vh);
    } finally {
      ctx.restore();
    }
  }

  public drawForegroundAtmosphere(ctx: CanvasRenderingContext2D, params: BackdropRenderParams): void {
    const vw = safeFinite(params.vw, 0);
    const vh = safeFinite(params.vh, 0);
    if (vw <= 0 || vh <= 0) {
      return;
    }

    const cameraX = safeFinite(params.cameraX, 0);
    const time = safeFinite(params.time, 0);
    const biome = resolveChapterBiome(params.chapterId);

    ctx.save();
    try {
      // 1. Rising abyss mist along the bottom of the screen
      this.drawAbyssMist(ctx, biome, cameraX, time, vw, vh);

      // 2. Biome-specific foreground atmosphere overlay
      if (biome === "antenna-ridge") {
        this.drawRainStreaks(ctx, FG_RAIN_STREAKS, cameraX * 0.85, time, vw, vh, PALETTE.graphite, 1.0);
      } else if (biome === "warm-window") {
        this.drawDawnLightRays(ctx, time, vw, vh);
      } else if (biome === "rain-market") {
        this.drawCoastalForegroundMist(ctx, cameraX, time, vw, vh);
      } else if (biome === "glass-greenhouse") {
        this.drawGreenhouseForegroundPollen(ctx, cameraX, time, vw, vh);
      }

      // 3. Cached subtle warm paper-grain texture
      const pattern = this.getOrCreatePaperPattern(ctx);
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = biome === "antenna-ridge" ? 0.14 : 0.1;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }

      // 4. Subtle Bauhaus edge vignette
      const cx = vw * 0.5;
      const cy = vh * 0.5;
      const innerR = Math.min(vw, vh) * 0.36;
      const outerR = Math.hypot(cx, cy);
      if (outerR > innerR && typeof ctx.createRadialGradient === "function") {
        const vignetteAlpha =
          biome === "antenna-ridge" ? 0.16 : biome === "warm-window" ? 0.06 : 0.1;
        const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
        grad.addColorStop(0, paletteRgba("graphite", 0));
        grad.addColorStop(0.75, paletteRgba("graphite", vignetteAlpha * 0.35));
        grad.addColorStop(1, paletteRgba("ink", vignetteAlpha));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, vw, vh);
      }
    } finally {
      ctx.restore();
    }
  }

  public drawRooftopStoryProps(
    ctx: CanvasRenderingContext2D,
    platform: Platform,
    chapterId: string | undefined,
    time: number,
  ): void {
    if (platform.broken) {
      return;
    }
    const px = safeFinite(platform.x, 0);
    const py = safeFinite(platform.y, 0);
    const pw = safeFinite(platform.width, 0);
    const ph = safeFinite(platform.height, 0);
    const t = safeFinite(time, 0);

    if (pw < 24 || ph <= 0) {
      return;
    }

    const biome = resolveChapterBiome(chapterId);
    const seed = hashString(platform.id) ^ Math.imul(Math.round(px), 2654435761);

    ctx.save();
    try {
      // 1. Architectural cornice moldings & subtle facade brick/plaster accents
      if ((platform.kind === "roof" || platform.kind === "ledge") && ph >= 24) {
        this.drawPlatformCorniceAndFacade(ctx, px, py, pw, ph, biome, seed);
      }

      // 2. Sora's subtle monochrome paw-print trail near jump-off edges
      if ((platform.kind === "roof" || platform.kind === "bridge") && pw >= 110) {
        this.drawSoraPawTrail(ctx, px, py, pw, seed);
      }

      // 3. Handcrafted rooftop storytelling props (sitting cleanly on top surface)
      if (platform.kind === "roof" && pw >= 96) {
        this.drawRooftopSilhouettes(ctx, platform, px, py, pw, biome, seed, t);
      }

      // 4. Biome-flavored edge details (creeping vines, corner lanterns, terrace planters)
      if (platform.kind === "roof" || platform.kind === "ledge") {
        this.drawBiomeEdgeDetails(ctx, px, py, pw, ph, biome, seed, t);
      }
    } finally {
      ctx.restore();
    }
  }

  // =========================================================================
  // SKY, CELESTIALS & DISTANT HOME ATTIC BEACON
  // =========================================================================

  private drawSkyAndCelestials(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
    goalX?: number,
  ): void {
    // Base sky gradient strictly from 6-color palette
    if (typeof ctx.createLinearGradient === "function") {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, vh);
      if (biome === "antenna-ridge") {
        skyGrad.addColorStop(0, PALETTE.taupe);
        skyGrad.addColorStop(0.42, PALETTE.mist);
        skyGrad.addColorStop(1, PALETTE.cream);
      } else if (biome === "rain-market") {
        skyGrad.addColorStop(0, PALETTE.mist);
        skyGrad.addColorStop(0.55, PALETTE.cream);
        skyGrad.addColorStop(1, PALETTE.mist);
      } else if (biome === "warm-window") {
        skyGrad.addColorStop(0, PALETTE.mist);
        skyGrad.addColorStop(0.35, PALETTE.cream);
        skyGrad.addColorStop(1, PALETTE.cream);
      } else {
        skyGrad.addColorStop(0, PALETTE.cream);
        skyGrad.addColorStop(0.68, PALETTE.cream);
        skyGrad.addColorStop(1, PALETTE.mist);
      }
      ctx.fillStyle = skyGrad;
    } else {
      ctx.fillStyle = PALETTE.cream;
    }
    ctx.fillRect(0, 0, vw, vh);

    // Biome-specific celestial centerpiece
    if (biome === "warm-window") {
      this.drawDawnSunriseAndBirds(ctx, cameraX, time, vw, vh);
    } else if (biome === "antenna-ridge") {
      this.drawStormCloudBands(ctx, cameraX, time, vw, vh);
      this.drawRainStreaks(ctx, BG_RAIN_STREAKS, cameraX * 0.25, time, vw, vh, PALETTE.slate, 0.75);
    } else if (biome === "glass-greenhouse") {
      this.drawGreenhouseSunArcs(ctx, cameraX, time, vw, vh);
    } else if (biome === "rain-market") {
      this.drawCoastalMoonAndFog(ctx, cameraX, time, vw, vh);
    } else {
      this.drawSilentRooftopsMoonAndClouds(ctx, cameraX, time, vw, vh);
    }

    // Distant Home Attic Beacon (Journey mountain motif on far-right spire)
    this.drawHomeAtticBeacon(ctx, biome, cameraX, time, vw, vh, goalX);
  }

  private drawSilentRooftopsMoonAndClouds(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const moonX = vw * 0.78 - wrapMod(cameraX * 0.014, vw * 0.28);
    const moonY = vh * 0.2;
    const moonR = Math.min(vw, vh) * 0.055;

    // Concentric Bauhaus orbital halo rings
    ctx.strokeStyle = paletteRgba("taupe", 0.34);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 1.48, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = paletteRgba("taupe", 0.18);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 2.05, 0, Math.PI * 2);
    ctx.stroke();

    // Moon disc + crescent cutout
    ctx.fillStyle = PALETTE.mist;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(moonX - moonR * 0.26, moonY - moonR * 0.12, moonR * 0.78, 0, Math.PI * 2);
    ctx.fill();

    // Soft drifting twilight mist clouds
    this.drawCloudStrata(ctx, cameraX * 0.03, time * 5, vw, vh, 5, paletteRgba("mist", 0.78), 0.14, 0.36);
  }

  private drawCoastalMoonAndFog(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const moonX = vw * 0.26 - wrapMod(cameraX * 0.01, vw * 0.18);
    const moonY = vh * 0.19;
    const moonR = Math.min(vw, vh) * 0.048;

    ctx.fillStyle = paletteRgba("cream", 0.85);
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = paletteRgba("taupe", 0.3);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 1.65, 0, Math.PI * 2);
    ctx.stroke();

    // Layered coastal overcast cloud strata
    this.drawCloudStrata(ctx, cameraX * 0.045, time * 8, vw, vh, 6, paletteRgba("taupe", 0.24), 0.12, 0.38);
  }

  private drawGreenhouseSunArcs(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const sunX = vw * 0.72 - wrapMod(cameraX * 0.012, vw * 0.22);
    const sunY = vh * 0.22;
    const sunR = Math.min(vw, vh) * 0.06;

    if (typeof ctx.createRadialGradient === "function") {
      const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.4);
      glow.addColorStop(0, paletteRgba("cream", 0.95));
      glow.addColorStop(0.5, paletteRgba("mist", 0.42));
      glow.addColorStop(1, paletteRgba("mist", 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Geometric Bauhaus conservatory meridian arcs
    ctx.strokeStyle = paletteRgba("taupe", 0.32);
    ctx.lineWidth = 1.1;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * (1.2 + i * 0.65), Math.PI * 0.85, Math.PI * 2.15);
      ctx.stroke();
    }

    // Crisp sun disc
    ctx.fillStyle = PALETTE.mist;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 0.78, 0, Math.PI * 2);
    ctx.fill();

    this.drawCloudStrata(ctx, cameraX * 0.025, time * 4, vw, vh, 4, paletteRgba("mist", 0.65), 0.16, 0.34);
  }

  private drawStormCloudBands(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    // Subtle monochrome lightning sheet luminance pulse in high clouds
    const pulseWave = Math.sin(time * 0.9) * Math.sin(time * 3.7 + 1.3);
    if (pulseWave > 0.88) {
      const intensity = (pulseWave - 0.88) * 1.4;
      ctx.fillStyle = paletteRgba("cream", Math.min(0.22, intensity));
      ctx.fillRect(0, 0, vw, vh * 0.55);
    }

    // Layered brooding storm cloud bands
    const bandCount = 5;
    for (let i = 0; i < bandCount; i++) {
      const y = vh * (0.08 + i * 0.075);
      const bandH = 26 + (i % 3) * 14;
      const drift = wrapMod(cameraX * (0.04 + i * 0.015) + time * (16 + i * 6), vw + 380);
      ctx.fillStyle = i % 2 === 0 ? paletteRgba("slate", 0.16) : paletteRgba("taupe", 0.32);

      for (let k = -1; k <= 2; k++) {
        const bx = k * (vw * 0.52) - (drift % (vw * 0.52));
        const bw = 220 + ((i * 67 + k * 41) & 127);
        ctx.beginPath();
        ctx.ellipse(bx, y, bw * 0.55, bandH * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawDawnSunriseAndBirds(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const sunX = vw * 0.68 - wrapMod(cameraX * 0.008, vw * 0.14);
    const sunY = vh * 0.56;
    const maxR = Math.max(vw, vh) * 0.62;

    if (typeof ctx.createRadialGradient === "function") {
      const sunrise = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, maxR);
      sunrise.addColorStop(0, PALETTE.cream);
      sunrise.addColorStop(0.32, paletteRgba("cream", 0.88));
      sunrise.addColorStop(0.68, paletteRgba("mist", 0.36));
      sunrise.addColorStop(1, paletteRgba("mist", 0));
      ctx.fillStyle = sunrise;
      ctx.fillRect(0, 0, vw, vh);
    }

    // Rising Bauhaus sun halo rings
    ctx.strokeStyle = paletteRgba("taupe", 0.24);
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(sunX, sunY, 54 * i + Math.sin(time * 0.7 + i) * 3, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // Calm horizontal morning cloud strata
    this.drawCloudStrata(ctx, cameraX * 0.02, time * 3.5, vw, vh, 5, paletteRgba("mist", 0.6), 0.14, 0.4);

    // Small silhouettes of morning birds gliding gracefully in V-formation
    const flockSpan = vw + 320;
    const leaderX = wrapMod(time * 26 - cameraX * 0.05 + vw * 0.25, flockSpan) - 160;
    const leaderY = vh * 0.23 + Math.sin(time * 0.55) * 14;

    ctx.strokeStyle = paletteRgba("graphite", 0.62);
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    for (const bird of MORNING_BIRDS) {
      const bx = leaderX + bird.offsetX;
      const by = leaderY + bird.offsetY + Math.sin(time * 1.2 + bird.flapPhase) * 3;
      const flap = Math.sin(time * bird.flapSpeed + bird.flapPhase) * 4.2;
      const hw = bird.wingSpan * 0.5;
      ctx.beginPath();
      ctx.moveTo(bx - hw, by + flap);
      ctx.quadraticCurveTo(bx - hw * 0.45, by - 3.5, bx, by);
      ctx.quadraticCurveTo(bx + hw * 0.45, by - 3.5, bx + hw, by + flap);
      ctx.stroke();
    }
  }

  private drawCloudStrata(
    ctx: CanvasRenderingContext2D,
    scrollX: number,
    drift: number,
    vw: number,
    vh: number,
    count: number,
    color: string,
    minYFrac: number,
    maxYFrac: number,
  ): void {
    ctx.fillStyle = color;
    const span = vw + 340;
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      const cy = vh * (minYFrac + t * (maxYFrac - minYFrac));
      const cw = 130 + (i % 3) * 58;
      const ch = 12 + (i % 2) * 7;
      const cx = wrapMod(i * 270 - scrollX - drift * (0.7 + (i % 3) * 0.25), span) - 170;

      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, ch * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(cx + cw * 0.26, cy - ch * 0.35, cw * 0.3, ch * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawHomeAtticBeacon(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
    goalX?: number,
  ): void {
    // Horizon spire sits on the far-right horizon, drifting subtly closer as player approaches goalX
    const progress =
      typeof goalX === "number" && Number.isFinite(goalX) && goalX > 200
        ? Math.max(0, Math.min(1, cameraX / goalX))
        : 0.25;
    const beaconX = vw * (0.88 - progress * 0.08);
    const horizonY = vh * 0.68;
    const spireH = Math.min(vh * 0.34, 210) * (biome === "warm-window" ? 1.12 : 1.0);
    const spireTopY = horizonY - spireH;
    const spireW = 36;

    // Distant spire silhouette
    ctx.fillStyle = biome === "antenna-ridge" ? paletteRgba("slate", 0.52) : paletteRgba("taupe", 0.72);
    ctx.beginPath();
    ctx.moveTo(beaconX - spireW * 0.5, horizonY + 40);
    ctx.lineTo(beaconX - spireW * 0.42, spireTopY + 26);
    ctx.lineTo(beaconX, spireTopY);
    ctx.lineTo(beaconX + spireW * 0.42, spireTopY + 26);
    ctx.lineTo(beaconX + spireW * 0.5, horizonY + 40);
    ctx.closePath();
    ctx.fill();

    // Finial needle
    ctx.strokeStyle = paletteRgba("slate", 0.55);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(beaconX, spireTopY);
    ctx.lineTo(beaconX, spireTopY - 14);
    ctx.stroke();

    // Beacon pulse behavior per biome (nervous flicker in Ch4 storm!)
    let pulse = 0.78 + Math.sin(time * 2.1) * 0.22;
    if (biome === "antenna-ridge") {
      const jitter = Math.sin(time * 19.3) * Math.sin(time * 7.1 + 0.8);
      pulse = jitter > 0.35 ? 0.28 : 0.72 + Math.sin(time * 11.7) * 0.24;
    } else if (biome === "warm-window") {
      pulse = 0.9 + Math.sin(time * 1.6) * 0.1;
    }

    const winX = beaconX;
    const winY = spireTopY + 34;

    // Pulsing concentric light halo rings
    const haloScale = biome === "warm-window" ? 1.45 : 1.0;
    if (typeof ctx.createRadialGradient === "function") {
      const glowR = (28 + pulse * 16) * haloScale;
      const glow = ctx.createRadialGradient(winX, winY, 2, winX, winY, glowR);
      glow.addColorStop(0, paletteRgba("cream", 0.95 * pulse));
      glow.addColorStop(0.45, paletteRgba("cream", 0.35 * pulse));
      glow.addColorStop(1, paletteRgba("cream", 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(winX, winY, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = paletteRgba("cream", 0.5 * pulse);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(winX, winY, (12 + (time * 9) % 18) * haloScale, 0, Math.PI * 2);
    ctx.stroke();

    // Tiny framed attic window
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(winX - 4.5, winY - 5.5, 9, 11);
    ctx.fillStyle = paletteRgba("cream", Math.max(0.25, pulse));
    ctx.fillRect(winX - 3, winY - 4, 6, 8);
  }

  // =========================================================================
  // LAYER 0: FAR MISTY HILLS / SPIRES (0.08x)
  // =========================================================================

  private drawFarMistyHills(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    scrollX: number,
    scrollY: number,
    _time: number,
    vw: number,
    vh: number,
  ): void {
    const baseY = vh * 0.72 - scrollY * 0.4;
    const offset = wrapMod(scrollX, HILL_SPAN);

    ctx.fillStyle =
      biome === "antenna-ridge" ? paletteRgba("taupe", 0.42) : paletteRgba("mist", 0.78);

    ctx.beginPath();
    ctx.moveTo(0, vh);
    const step = 40;
    for (let sx = 0; sx <= vw + step; sx += step) {
      const wx = sx + offset;
      const ridge =
        Math.sin((wx / HILL_SPAN) * Math.PI * 2) * 34 +
        Math.sin((wx / HILL_SPAN) * Math.PI * 6 + 1.1) * 16 +
        Math.cos((wx / HILL_SPAN) * Math.PI * 10) * 7;
      ctx.lineTo(sx, baseY - 62 - ridge);
    }
    ctx.lineTo(vw + step, vh);
    ctx.closePath();
    ctx.fill();
  }

  private drawAtmosphericVeil(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    vw: number,
    vh: number,
    startFrac: number,
    endFrac: number,
  ): void {
    if (typeof ctx.createLinearGradient !== "function") {
      return;
    }
    const y0 = vh * startFrac;
    const y1 = vh * endFrac;
    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    const veilAlpha = biome === "rain-market" ? 0.44 : biome === "antenna-ridge" ? 0.24 : 0.32;
    grad.addColorStop(0, paletteRgba("cream", 0));
    grad.addColorStop(0.55, paletteRgba("cream", veilAlpha));
    grad.addColorStop(1, paletteRgba("mist", veilAlpha * 0.5));
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, vw, y1 - y0);
  }

  // =========================================================================
  // LAYERS 1–3: ARCHITECTURAL PARALLAX SKYLINES (0.15x, 0.32x, 0.52x)
  // =========================================================================

  private drawSkylineLayer(
    ctx: CanvasRenderingContext2D,
    buildings: readonly SkylineBuilding[],
    biome: ChapterBiome,
    depth: "far" | "mid" | "near",
    scrollX: number,
    scrollY: number,
    time: number,
    vw: number,
    vh: number,
    span: number,
  ): void {
    const baseY =
      depth === "far"
        ? vh * 0.86 - scrollY * 0.45
        : depth === "mid"
          ? vh * 0.92 - scrollY * 0.55
          : vh * 0.98 - scrollY * 0.62;

    const fillColor =
      depth === "far"
        ? PALETTE.mist
        : depth === "mid"
          ? PALETTE.taupe
          : paletteRgba("slate", biome === "antenna-ridge" ? 0.72 : 0.58);

    const startTile = Math.floor((scrollX - 240) / span);
    const endTile = Math.ceil((scrollX + vw + 240) / span);

    for (let tile = startTile; tile <= endTile; tile++) {
      const tileOrigin = tile * span - scrollX;

      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        const bx = tileOrigin + b.x;
        if (bx + b.width < -120 || bx > vw + 120) {
          continue;
        }
        const by = baseY - b.height;
        const effectiveStyle = this.resolveBiomeRoofStyle(b.roofStyle, biome, depth, i);

        // Building main body
        ctx.fillStyle = fillColor;
        ctx.fillRect(bx, by, b.width, b.height + 160);

        // Bespoke architectural roof silhouette
        this.drawBuildingRoof(ctx, bx, by, b.width, effectiveStyle, fillColor, biome, depth, time, b.seed);

        // Warm dawn rim-light along roof edges in Ch5
        if (biome === "warm-window" && depth !== "far") {
          ctx.strokeStyle = paletteRgba("cream", depth === "mid" ? 0.55 : 0.36);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + b.width, by);
          ctx.stroke();
        }

        // Rooftop architectural structures (water towers, chimneys, radio towers)
        this.drawBuildingRooftopExtras(ctx, bx, by, b, biome, depth, fillColor, time);

        // Warm-lit windows & balconies on mid and near layers
        if (depth !== "far") {
          this.drawBuildingWindows(ctx, bx, by, b, biome, depth, time);
        }

        // Span connections between adjacent mid-ground buildings (cables, laundry, lanterns, vines)
        if (depth === "mid" && i < buildings.length - 1) {
          const next = buildings[i + 1];
          const nx = tileOrigin + next.x;
          const ny = baseY - next.height;
          if (nx - (bx + b.width) > 8 && nx - (bx + b.width) < 90) {
            this.drawInterBuildingSpan(ctx, bx + b.width, by + 18, nx, ny + 18, biome, time, b.seed);
          }
        }
      }
    }
  }

  private resolveBiomeRoofStyle(
    baseStyle: RoofStyle,
    biome: ChapterBiome,
    depth: "far" | "mid" | "near",
    index: number,
  ): RoofStyle {
    if (biome === "rain-market" && (index % 2 === 0 || baseStyle === "mansard")) {
      return "dome";
    }
    if (biome === "glass-greenhouse" && (index % 2 === 0 || depth === "mid")) {
      return "conservatory";
    }
    if (biome === "antenna-ridge" && index % 3 === 0) {
      return "spire";
    }
    return baseStyle;
  }

  private drawBuildingRoof(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    style: RoofStyle,
    fillColor: string,
    biome: ChapterBiome,
    depth: "far" | "mid" | "near",
    time: number,
    seed: number,
  ): void {
    ctx.fillStyle = fillColor;
    switch (style) {
      case "gable": {
        const peak = 22 + (seed % 16);
        ctx.beginPath();
        ctx.moveTo(x - 4, y + 1);
        ctx.lineTo(x + w * 0.5, y - peak);
        ctx.lineTo(x + w + 4, y + 1);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "stepped": {
        ctx.fillRect(x + w * 0.14, y - 14, w * 0.72, 15);
        ctx.fillRect(x + w * 0.3, y - 26, w * 0.4, 13);
        break;
      }
      case "mansard": {
        ctx.beginPath();
        ctx.moveTo(x - 3, y + 1);
        ctx.lineTo(x + w * 0.12, y - 20);
        ctx.lineTo(x + w * 0.88, y - 20);
        ctx.lineTo(x + w + 3, y + 1);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "dome": {
        // Historic domed bazaar roof + sloped market eaves + finial
        const domeR = Math.min(w * 0.42, 46);
        const cx = x + w * 0.5;
        ctx.beginPath();
        ctx.arc(cx, y + 2, domeR, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();

        // Sloped bazaar eaves
        ctx.beginPath();
        ctx.moveTo(x - 10, y + 8);
        ctx.lineTo(x + 4, y - 2);
        ctx.lineTo(x + w - 4, y - 2);
        ctx.lineTo(x + w + 10, y + 8);
        ctx.closePath();
        ctx.fill();

        // Dome finial
        ctx.strokeStyle = fillColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, y - domeR + 2);
        ctx.lineTo(cx, y - domeR - 12);
        ctx.stroke();
        break;
      }
      case "conservatory": {
        // Arched Bauhaus/Victorian glass conservatory dome with delicate truss ribs
        const archR = Math.min(w * 0.46, 54);
        const cx = x + w * 0.5;
        const glassFill =
          depth === "far"
            ? paletteRgba("cream", 0.55)
            : depth === "mid"
              ? paletteRgba("mist", 0.7)
              : paletteRgba("taupe", 0.45);
        const ribStroke =
          depth === "far"
            ? paletteRgba("taupe", 0.55)
            : depth === "mid"
              ? paletteRgba("slate", 0.55)
              : paletteRgba("graphite", 0.55);

        ctx.fillStyle = glassFill;
        ctx.beginPath();
        ctx.arc(cx, y + 1, archR, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();

        // Potted tree silhouette behind frosted glass panels (mid & near)
        if (depth !== "far" && biome === "glass-greenhouse") {
          ctx.fillStyle = paletteRgba("slate", depth === "mid" ? 0.28 : 0.38);
          ctx.beginPath();
          ctx.arc(cx - archR * 0.2, y - archR * 0.28, archR * 0.26, 0, Math.PI * 2);
          ctx.arc(cx + archR * 0.16, y - archR * 0.2, archR * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }

        // Curved truss ribs & horizontal mullions
        ctx.strokeStyle = ribStroke;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(cx, y + 1, archR, Math.PI, Math.PI * 2);
        ctx.stroke();

        for (let r = -2; r <= 2; r++) {
          const rx = cx + r * (archR * 0.34);
          const dy = Math.sqrt(Math.max(0, archR * archR - (rx - cx) * (rx - cx)));
          ctx.beginPath();
          ctx.moveTo(rx, y + 1);
          ctx.lineTo(rx, y + 1 - dy);
          ctx.stroke();
        }

        // Hanging botanical ivy vines swaying gently from conservatory eaves
        if (biome === "glass-greenhouse" && depth !== "far") {
          this.drawHangingVines(ctx, x + 6, y + 2, w - 12, time, seed, depth === "mid" ? 0.45 : 0.62);
        }
        break;
      }
      case "spire": {
        ctx.beginPath();
        ctx.moveTo(x + w * 0.18, y + 1);
        ctx.lineTo(x + w * 0.5, y - 38);
        ctx.lineTo(x + w * 0.82, y + 1);
        ctx.closePath();
        ctx.fill();
        break;
      }
    }
  }

  private drawBuildingRooftopExtras(
    ctx: CanvasRenderingContext2D,
    bx: number,
    by: number,
    b: SkylineBuilding,
    biome: ChapterBiome,
    depth: "far" | "mid" | "near",
    fillColor: string,
    time: number,
  ): void {
    // Antenna-ridge: tall lattice radio/TV broadcast towers with pulsing concentric signal rings
    if (biome === "antenna-ridge" && (b.hasAntenna || b.roofStyle === "spire") && depth !== "far") {
      const towerX = bx + b.width * 0.5;
      const towerH = depth === "mid" ? 96 : 74;
      const baseHalf = depth === "mid" ? 13 : 10;
      const topY = by - towerH;

      ctx.strokeStyle = depth === "mid" ? paletteRgba("slate", 0.72) : paletteRgba("graphite", 0.75);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(towerX - baseHalf, by);
      ctx.lineTo(towerX - 2, topY);
      ctx.moveTo(towerX + baseHalf, by);
      ctx.lineTo(towerX + 2, topY);
      ctx.stroke();

      // X-brace lattice crossbars
      const segments = 5;
      ctx.lineWidth = 1;
      for (let s = 0; s < segments; s++) {
        const t0 = s / segments;
        const t1 = (s + 1) / segments;
        const y0 = by - t0 * towerH;
        const y1 = by - t1 * towerH;
        const hw0 = baseHalf * (1 - t0) + 2 * t0;
        const hw1 = baseHalf * (1 - t1) + 2 * t1;
        ctx.beginPath();
        ctx.moveTo(towerX - hw0, y0);
        ctx.lineTo(towerX + hw1, y1);
        ctx.moveTo(towerX + hw0, y0);
        ctx.lineTo(towerX - hw1, y1);
        ctx.stroke();
      }

      // Pulsing monochrome concentric signal rings at tower tip
      const ringPhase = (time * 0.9 + b.seed * 0.17) % 1;
      const ringR = 5 + ringPhase * 28;
      ctx.strokeStyle = paletteRgba("cream", (1 - ringPhase) * 0.7);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(towerX, topY, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath();
      ctx.arc(towerX, topY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Water tower silhouette
    if (b.hasWaterTower && depth !== "far") {
      const tx = bx + b.width * 0.68;
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx - 8, by);
      ctx.lineTo(tx - 5, by - 16);
      ctx.moveTo(tx + 8, by);
      ctx.lineTo(tx + 5, by - 16);
      ctx.stroke();

      ctx.fillStyle = fillColor;
      ctx.fillRect(tx - 11, by - 36, 22, 20);
      ctx.beginPath();
      ctx.moveTo(tx - 13, by - 36);
      ctx.lineTo(tx, by - 46);
      ctx.lineTo(tx + 13, by - 36);
      ctx.closePath();
      ctx.fill();
    }

    // Chimney + gentle morning/evening smoke curls
    if (b.hasChimney && depth !== "far") {
      const cx = bx + b.width * 0.22;
      ctx.fillStyle = fillColor;
      ctx.fillRect(cx - 5, by - 18, 10, 18);
      ctx.fillRect(cx - 7, by - 21, 14, 3);

      if (biome === "warm-window" || biome === "silent-rooftops") {
        this.drawSmokeCurl(ctx, cx, by - 23, time, b.seed, depth === "mid" ? 0.24 : 0.34);
      }
    }
  }

  private drawBuildingWindows(
    ctx: CanvasRenderingContext2D,
    bx: number,
    by: number,
    b: SkylineBuilding,
    biome: ChapterBiome,
    depth: "mid" | "near",
    time: number,
  ): void {
    const padX = 16;
    const padY = 20;
    const usableW = b.width - padX * 2;
    if (usableW < 20) return;

    const cols = Math.max(1, b.windowCols);
    const rows = Math.max(1, b.windowRows);
    const colStep = usableW / cols;
    const winW = Math.min(12, colStep * 0.48);
    const winH = depth === "mid" ? 13 : 11;
    const litChance =
      biome === "warm-window" ? 0.62 : biome === "silent-rooftops" ? 0.34 : biome === "rain-market" ? 0.42 : 0.25;

    for (let r = 0; r < rows; r++) {
      const wy = by + padY + r * 24;
      if (wy > by + b.height - 14) break;
      for (let c = 0; c < cols; c++) {
        const wx = bx + padX + c * colStep + (colStep - winW) * 0.5;
        const h = seededUnit(b.seed, r * 17 + c * 31);
        const isLit = h < litChance;
        if (isLit) {
          const glow = 0.62 + Math.sin(time * 0.8 + h * 12) * 0.12;
          ctx.fillStyle = paletteRgba("cream", depth === "mid" ? glow * 0.82 : glow * 0.65);
        } else {
          ctx.fillStyle =
            depth === "mid" ? paletteRgba("slate", 0.22) : paletteRgba("graphite", 0.24);
        }
        ctx.fillRect(wx, wy, winW, winH);
      }
    }
  }

  private drawInterBuildingSpan(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    biome: ChapterBiome,
    time: number,
    seed: number,
  ): void {
    const midX = (x1 + x2) * 0.5;
    const sag = 14 + (seed % 10) + Math.sin(time * 1.4 + seed) * 2.2;
    const midY = (y1 + y2) * 0.5 + sag;

    // Catenary telephone/power cable
    ctx.strokeStyle = paletteRgba("slate", 0.48);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(midX, midY, x2, y2);
    ctx.stroke();

    if (biome === "silent-rooftops") {
      // Secondary lower laundry line with tiny swaying monochrome shirts/towels
      const lMidY = midY + 12;
      ctx.strokeStyle = paletteRgba("slate", 0.38);
      ctx.beginPath();
      ctx.moveTo(x1, y1 + 10);
      ctx.quadraticCurveTo(midX, lMidY, x2, y2 + 10);
      ctx.stroke();

      const itemCount = 3;
      for (let k = 1; k <= itemCount; k++) {
        const t = k / (itemCount + 1);
        const inv = 1 - t;
        const px = inv * inv * x1 + 2 * inv * t * midX + t * t * x2;
        const py = inv * inv * (y1 + 10) + 2 * inv * t * lMidY + t * t * (y2 + 10);
        const sway = Math.sin(time * 2.4 + seed + k * 1.7) * 2.4;

        ctx.fillStyle = k % 2 === 0 ? PALETTE.cream : paletteRgba("mist", 0.9);
        ctx.beginPath();
        ctx.moveTo(px - 3.5, py);
        ctx.lineTo(px + 3.5, py);
        ctx.lineTo(px + 4.2 + sway, py + 8.5);
        ctx.lineTo(px - 3.2 + sway, py + 8.5);
        ctx.closePath();
        ctx.fill();
      }
    } else if (biome === "rain-market") {
      // Swaying paper lanterns strung on curved cable
      const lanternCount = 3;
      for (let k = 1; k <= lanternCount; k++) {
        const t = k / (lanternCount + 1);
        const inv = 1 - t;
        const px = inv * inv * x1 + 2 * inv * t * midX + t * t * x2;
        const py = inv * inv * y1 + 2 * inv * t * midY + t * t * y2;
        const sway = Math.sin(time * 2.1 + seed + k * 1.3) * 2.0;

        ctx.strokeStyle = paletteRgba("graphite", 0.45);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + sway, py + 5);
        ctx.stroke();

        // Lantern glow halo
        ctx.fillStyle = paletteRgba("cream", 0.36);
        ctx.beginPath();
        ctx.arc(px + sway, py + 9, 7.5, 0, Math.PI * 2);
        ctx.fill();

        // Lantern body
        ctx.fillStyle = PALETTE.cream;
        ctx.beginPath();
        ctx.ellipse(px + sway, py + 9, 3.6, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = paletteRgba("graphite", 0.55);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
  }

  private drawHangingVines(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    width: number,
    time: number,
    seed: number,
    alpha: number,
  ): void {
    const count = Math.max(2, Math.min(5, Math.floor(width / 28)));
    ctx.strokeStyle = paletteRgba("graphite", alpha);
    ctx.fillStyle = paletteRgba("slate", alpha * 0.9);
    ctx.lineWidth = 1.1;

    for (let i = 0; i < count; i++) {
      const vx = startX + ((i + 0.5) / count) * width;
      const len = 16 + seededUnit(seed, i * 19) * 22;
      const sway = Math.sin(time * 1.5 + seed + i * 1.1) * 4;

      ctx.beginPath();
      ctx.moveTo(vx, startY);
      ctx.quadraticCurveTo(vx + sway * 0.5, startY + len * 0.5, vx + sway, startY + len);
      ctx.stroke();

      // Tiny vine leaves
      for (let l = 1; l <= 3; l++) {
        const frac = l / 3.5;
        const lx = vx + sway * frac;
        const ly = startY + len * frac;
        ctx.beginPath();
        ctx.ellipse(lx + (l % 2 === 0 ? 3 : -3), ly, 2.8, 1.4, l % 2 === 0 ? 0.5 : -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawSmokeCurl(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    seed: number,
    maxAlpha: number,
  ): void {
    for (let p = 0; p < 4; p++) {
      const phase = (time * 0.35 + p * 0.25 + seededUnit(seed, 5)) % 1;
      const py = y - phase * 34;
      const px = x + Math.sin(phase * 5.2 + seed) * (4 + phase * 6);
      const r = 3 + phase * 6.5;
      const alpha = Math.sin(phase * Math.PI) * maxAlpha;
      ctx.fillStyle = paletteRgba("cream", alpha);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // =========================================================================
  // MID-GROUND BIOME ATMOSPHERE & FLOATING MOTES
  // =========================================================================

  private drawMidBiomeAtmosphere(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    if (biome === "rain-market") {
      // Rising bakery / bathhouse steam plumes drifting upward from alleys below
      const plumeCount = 6;
      const span = vw + 260;
      for (let i = 0; i < plumeCount; i++) {
        const px = wrapMod(i * 230 - cameraX * 0.38, span) - 130;
        for (let k = 0; k < 5; k++) {
          const life = (time * 0.22 + i * 0.19 + k * 0.2) % 1;
          const py = vh * 0.96 - life * vh * 0.36;
          const sway = Math.sin(life * 4.5 + i * 2.1) * (10 + life * 16);
          const radius = 14 + life * 30;
          const alpha = Math.sin(life * Math.PI) * 0.24;
          ctx.fillStyle = paletteRgba("cream", alpha);
          ctx.beginPath();
          ctx.arc(px + sway, py, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Drifting horizontal coastal fog ribbons
      for (let r = 0; r < 3; r++) {
        const ry = vh * (0.48 + r * 0.14);
        const rx = wrapMod(time * (14 + r * 5) - cameraX * (0.2 + r * 0.08), vw + 420) - 210;
        ctx.fillStyle = paletteRgba("cream", 0.26 - r * 0.04);
        ctx.beginPath();
        ctx.ellipse(rx, ry, 180 + r * 35, 11 + r * 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawFloatingMotes(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const isGreenhouse = biome === "glass-greenhouse";
    const spanX = vw + 80;

    for (const mote of FLOATING_MOTES) {
      const mx =
        wrapMod(mote.xFrac * spanX + time * mote.speedX - cameraX * mote.parallax, spanX) - 40;
      const my =
        wrapMod(
          mote.yFrac * vh +
            (isGreenhouse ? time * mote.speedY : 0) +
            Math.sin(time * mote.bobFreq + mote.phase) * mote.bobAmp,
          vh,
        );
      const radius = isGreenhouse ? mote.radius * 1.3 : mote.radius;

      if (mote.bright || isGreenhouse) {
        ctx.fillStyle = paletteRgba("cream", isGreenhouse ? 0.72 : 0.52);
      } else {
        ctx.fillStyle = paletteRgba("taupe", 0.42);
      }
      ctx.beginPath();
      ctx.arc(mx, my, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // =========================================================================
  // FOREGROUND ATMOSPHERE (ABYSS MIST, RAIN, DAWN RAYS, PAPER GRAIN)
  // =========================================================================

  private drawAbyssMist(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const mistTop = vh * 0.72;
    const mistH = vh - mistTop;

    if (typeof ctx.createLinearGradient === "function") {
      const grad = ctx.createLinearGradient(0, mistTop, 0, vh);
      const bottomAlpha = biome === "rain-market" ? 0.86 : biome === "antenna-ridge" ? 0.62 : 0.74;
      grad.addColorStop(0, paletteRgba("cream", 0));
      grad.addColorStop(0.55, paletteRgba("mist", bottomAlpha * 0.48));
      grad.addColorStop(1, paletteRgba("cream", bottomAlpha));
      ctx.fillStyle = grad;
      ctx.fillRect(0, mistTop, vw, mistH);
    }

    // Drifting low fog wisps across the rooftop abyss
    const wispSpan = vw + 360;
    for (let i = 0; i < 6; i++) {
      const wx =
        wrapMod(i * 250 - cameraX * 0.65 + time * (10 + (i % 3) * 5), wispSpan) - 180;
      const wy = vh * (0.86 + (i % 3) * 0.045) + Math.sin(time * 0.9 + i * 1.4) * 5;
      const rw = 120 + (i % 3) * 48;
      const rh = 18 + (i % 2) * 10;
      ctx.fillStyle = paletteRgba("cream", 0.24 + (i % 2) * 0.08);
      ctx.beginPath();
      ctx.ellipse(wx, wy, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawRainStreaks(
    ctx: CanvasRenderingContext2D,
    streaks: readonly RainStreak[],
    scrollX: number,
    time: number,
    vw: number,
    vh: number,
    colorToken: string,
    alphaScale: number,
  ): void {
    const slantX = -0.32;
    const spanX = vw + 220;
    const spanY = vh + 120;

    ctx.strokeStyle = colorToken;
    ctx.lineCap = "round";

    for (const s of streaks) {
      const sx = wrapMod(s.xFrac * spanX - scrollX + time * s.speed * slantX, spanX) - 110;
      const sy = wrapMod(s.yFrac * spanY + time * s.speed, spanY) - 60;
      ctx.globalAlpha = Math.max(0, Math.min(1, s.alpha * alphaScale));
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + s.length * slantX, sy + s.length);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawDawnLightRays(
    ctx: CanvasRenderingContext2D,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const originX = vw * 0.72;
    const originY = -40;
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(time * 0.45 + i * 1.3) * 26;
      const spread = vw * (0.16 + i * 0.18) + sway;
      const rayW = 70 + i * 24;
      ctx.fillStyle = paletteRgba("cream", 0.11 - i * 0.015);
      ctx.beginPath();
      ctx.moveTo(originX - 24, originY);
      ctx.lineTo(originX + 24, originY);
      ctx.lineTo(originX - spread + rayW, vh);
      ctx.lineTo(originX - spread - rayW, vh);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawCoastalForegroundMist(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const span = vw + 420;
    for (let i = 0; i < 3; i++) {
      const mx = wrapMod(i * 380 - cameraX * 0.75 + time * (22 + i * 7), span) - 210;
      const my = vh * (0.34 + i * 0.22);
      ctx.fillStyle = paletteRgba("cream", 0.14);
      ctx.beginPath();
      ctx.ellipse(mx, my, 175, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawGreenhouseForegroundPollen(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const spanX = vw + 120;
    for (let i = 0; i < 10; i++) {
      const px = wrapMod(i * 157 - cameraX * 0.72 + time * (12 + (i % 3) * 5), spanX) - 60;
      const py = wrapMod(i * 89 - time * (6 + (i % 2) * 4) + Math.sin(time + i) * 14, vh);
      ctx.fillStyle = paletteRgba("cream", 0.42);
      ctx.beginPath();
      ctx.arc(px, py, 2.2 + (i % 3) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private getOrCreatePaperPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    if (this.paperPattern !== undefined) {
      return this.paperPattern;
    }
    if (
      typeof document === "undefined" ||
      typeof document.createElement !== "function" ||
      typeof ctx.createPattern !== "function"
    ) {
      this.paperPattern = null;
      return null;
    }
    try {
      const tile = document.createElement("canvas");
      tile.width = 64;
      tile.height = 64;
      const tctx = typeof tile.getContext === "function" ? tile.getContext("2d") : null;
      if (!tctx) {
        this.paperPattern = null;
        return null;
      }
      for (let i = 0; i < 160; i++) {
        const x = Math.floor(seededUnit(i + 1, 11) * 64);
        const y = Math.floor(seededUnit(i + 1, 29) * 64);
        tctx.fillStyle = i % 2 === 0 ? paletteRgba("ink", 0.18) : paletteRgba("cream", 0.24);
        tctx.fillRect(x, y, 1, 1);
      }
      this.paperPattern = ctx.createPattern(tile, "repeat");
      return this.paperPattern;
    } catch {
      this.paperPattern = null;
      return null;
    }
  }

  // =========================================================================
  // FOREGROUND ROOFTOP STORYTELLING PROPS (WORLD SPACE)
  // =========================================================================

  private drawPlatformCorniceAndFacade(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    pw: number,
    ph: number,
    biome: ChapterBiome,
    seed: number,
  ): void {
    // Stepped Bauhaus cornice molding just beneath rooftop edge
    ctx.fillStyle = paletteRgba("cream", 0.2);
    ctx.fillRect(px + 2, py + 4, pw - 4, 2);
    ctx.fillStyle = paletteRgba("ink", 0.26);
    ctx.fillRect(px + 2, py + 7, pw - 4, 2);

    // Subtle facade brick / plaster horizontal course accents
    if (ph >= 48) {
      ctx.strokeStyle = paletteRgba("mist", 0.14);
      ctx.lineWidth = 1;
      const brickRows = Math.min(3, Math.floor((ph - 24) / 22));
      for (let r = 0; r < brickRows; r++) {
        const by = py + 22 + r * 22;
        const offset = (r % 2) * 18 + Math.floor(seededUnit(seed, r + 3) * 14);
        for (let bx = px + 14 + offset; bx < px + pw - 28; bx += 46) {
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + 16, by);
          ctx.stroke();
        }
      }
    }

    // Warm-window biome: subtle recessed illuminated attic transom along upper facade
    if (biome === "warm-window" && ph >= 52 && pw >= 140) {
      const tx = px + pw * 0.5 - 14;
      const ty = py + 16;
      ctx.fillStyle = paletteRgba("cream", 0.42);
      ctx.fillRect(tx, ty, 28, 7);
    }
  }

  private drawSoraPawTrail(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    pw: number,
    seed: number,
  ): void {
    // Delicate monochrome paw-print trail approaching the right jump-off edge
    const rightEdge = px + pw - 16;
    const count = pw >= 220 ? 4 : 3;
    const step = 14;
    const startX = rightEdge - (count - 1) * step;

    for (let i = 0; i < count; i++) {
      const cx = startX + i * step;
      const cy = py + 3.5 + ((i + seed) % 2 === 0 ? -0.8 : 0.8);
      const alpha = 0.22 + (i / count) * 0.18;
      ctx.fillStyle = paletteRgba("cream", alpha);
      // Main pad
      ctx.beginPath();
      ctx.arc(cx, cy, 1.7, 0, Math.PI * 2);
      ctx.fill();
      // Three tiny toe beans ahead of pad
      ctx.beginPath();
      ctx.arc(cx + 2.4, cy - 1.5, 0.85, 0, Math.PI * 2);
      ctx.arc(cx + 3.0, cy, 0.85, 0, Math.PI * 2);
      ctx.arc(cx + 2.4, cy + 1.5, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawRooftopSilhouettes(
    ctx: CanvasRenderingContext2D,
    platform: Platform,
    px: number,
    py: number,
    pw: number,
    biome: ChapterBiome,
    seed: number,
    time: number,
  ): void {
    // Keep props away from platform edges and away from existing water towers
    const margin = 24;
    const usable = pw - margin * 2;
    if (usable < 48) return;

    const slotCount = Math.min(3, Math.max(1, Math.floor(usable / 135)));
    for (let s = 0; s < slotCount; s++) {
      const frac = (s + 0.5) / slotCount;
      const x = px + margin + frac * usable + (seededUnit(seed, s * 13 + 7) - 0.5) * 26;

      // Avoid overlapping with renderer's water tower on the right side
      if (platform.hasWaterTower && x > px + pw - 96) {
        continue;
      }

      const propRoll = Math.floor(seededUnit(seed, s * 29 + 17) * 5);
      if (propRoll === 0) {
        this.drawAccessHatch(ctx, x, py);
      } else if (propRoll === 1) {
        this.drawChimneyStack(ctx, x, py, time, seed + s);
      } else if (propRoll === 2) {
        this.drawPottedPlant(ctx, x, py, biome, time, seed + s);
      } else if (propRoll === 3) {
        this.drawWoodenCrate(ctx, x, py);
      } else {
        this.drawVintageAerial(ctx, x, py, biome, time, seed + s);
      }
    }
  }

  private drawAccessHatch(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = paletteRgba("graphite", 0.72);
    ctx.beginPath();
    ctx.moveTo(x - 14, y);
    ctx.lineTo(x - 12, y - 9);
    ctx.lineTo(x + 12, y - 13);
    ctx.lineTo(x + 14, y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = paletteRgba("cream", 0.5);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - 13, y - 9);
    ctx.lineTo(x + 13, y - 13);
    ctx.stroke();
  }

  private drawChimneyStack(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    seed: number,
  ): void {
    ctx.fillStyle = paletteRgba("graphite", 0.78);
    ctx.fillRect(x - 7, y - 22, 14, 22);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(x - 9, y - 25, 18, 4);
    this.drawSmokeCurl(ctx, x, y - 27, time, seed, 0.32);
  }

  private drawPottedPlant(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    biome: ChapterBiome,
    time: number,
    seed: number,
  ): void {
    // Bauhaus terracotta-monochrome pot
    ctx.fillStyle = paletteRgba("slate", 0.85);
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x - 8, y - 10);
    ctx.lineTo(x + 8, y - 10);
    ctx.lineTo(x + 6, y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(x - 9, y - 12, 18, 2.5);

    // Swaying foliage
    const sway = Math.sin(time * 2.0 + seed) * 2;
    ctx.strokeStyle = paletteRgba("graphite", 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y - 12);
    ctx.quadraticCurveTo(x - 4 + sway, y - 20, x - 7 + sway, y - 24);
    ctx.moveTo(x, y - 12);
    ctx.quadraticCurveTo(x + 2 + sway, y - 22, x + 6 + sway, y - 26);
    ctx.moveTo(x, y - 12);
    ctx.quadraticCurveTo(x + sway * 0.6, y - 24, x + sway, y - 29);
    ctx.stroke();

    if (biome === "warm-window" || biome === "glass-greenhouse") {
      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath();
      ctx.arc(x + sway, y - 29, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawWoodenCrate(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = paletteRgba("taupe", 0.85);
    ctx.fillRect(x - 10, y - 16, 20, 16);
    ctx.strokeStyle = paletteRgba("graphite", 0.8);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - 10, y - 16, 20, 16);
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 16);
    ctx.lineTo(x + 10, y);
    ctx.stroke();
  }

  private drawVintageAerial(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    biome: ChapterBiome,
    time: number,
    seed: number,
  ): void {
    const mastH = biome === "antenna-ridge" ? 38 : 26;
    ctx.strokeStyle = paletteRgba("graphite", 0.82);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - mastH);
    ctx.moveTo(x - 9, y - mastH + 6);
    ctx.lineTo(x + 9, y - mastH + 3);
    ctx.moveTo(x - 6, y - mastH + 12);
    ctx.lineTo(x + 6, y - mastH + 10);
    ctx.stroke();

    if (biome === "antenna-ridge") {
      const pulse = 0.45 + Math.sin(time * 5.2 + seed) * 0.45;
      ctx.fillStyle = paletteRgba("cream", pulse);
      ctx.beginPath();
      ctx.arc(x, y - mastH, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBiomeEdgeDetails(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    pw: number,
    ph: number,
    biome: ChapterBiome,
    seed: number,
    time: number,
  ): void {
    if (biome === "rain-market" && pw >= 80) {
      // Curved iron corner bracket with swaying paper lantern
      const lx = px + 8;
      const sway = Math.sin(time * 2.2 + seed) * 1.8;
      ctx.strokeStyle = paletteRgba("graphite", 0.78);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(lx, py);
      ctx.lineTo(lx, py - 18);
      ctx.quadraticCurveTo(lx - 4, py - 24, lx - 10, py - 20);
      ctx.stroke();

      ctx.fillStyle = paletteRgba("cream", 0.36);
      ctx.beginPath();
      ctx.arc(lx - 10 + sway, py - 14, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath();
      ctx.ellipse(lx - 10 + sway, py - 14, 3.5, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = paletteRgba("graphite", 0.7);
      ctx.lineWidth = 0.9;
      ctx.stroke();
    } else if (biome === "glass-greenhouse" && ph >= 24 && pw >= 70) {
      // Creeping botanical vines cascading softly over the cornice
      this.drawHangingVines(ctx, px + 10, py + 5, Math.min(pw - 20, 120), time, seed, 0.52);
    } else if (biome === "warm-window" && pw >= 90) {
      // Cozy terrace flowerpot near left corner
      this.drawPottedPlant(ctx, px + 18, py, biome, time, seed + 41);
    }
  }
}
