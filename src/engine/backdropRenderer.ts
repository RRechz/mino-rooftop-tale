import { PALETTE, paletteRgba, type PaletteToken } from "./palette";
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
  /** Gently softens exterior sky/atmosphere when the scene is framed from an interior space. */
  inInterior?: boolean;
  /** Adjusts horizon sightlines slightly upward and enriches low street mist when at street level. */
  streetLevel?: boolean;
  /** Lightweight low-overdraw profile for mobile GPUs / Android WebView (preserves art style at 60 FPS). */
  mobilePerf?: boolean;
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

interface IstanbulSeagull {
  xFrac: number;
  yFrac: number;
  wingSpan: number;
  speedX: number;
  glideAmp: number;
  glideFreq: number;
  flapSpeed: number;
  phase: number;
  parallax: number;
}

interface StratifiedFogRibbonConfig {
  baseY: number;
  thickness: number;
  scrollX: number;
  time: number;
  driftSpeed: number;
  windShear: number;
  k1: number;
  k2: number;
  k3: number;
  s1: number;
  s2: number;
  s3: number;
  ampTop: number;
  ampBottom: number;
  phaseOffset: number;
  peakAlpha: number;
  bottomAlpha?: number;
  colorToken: PaletteToken;
  anchorToBottom?: boolean;
}

const HILL_SPAN = 1600;
const FAR_SPAN = 1440;
const MID_SPAN = 1480;
const NEAR_SPAN = 1420;
const MOSQUE_SPAN = 1860;
const BRIDGE_SPAN = 2040;
const GALATA_SPAN = 2120;
const STRAIT_LANDMARK_SPAN = 1780;

const FAR_BUILDINGS: readonly SkylineBuilding[] = [
  { x: 0, width: 118, height: 142, roofStyle: "gable", seed: 13, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 3 },
  { x: 132, width: 148, height: 184, roofStyle: "stepped", seed: 29, hasChimney: false, hasWaterTower: false, hasAntenna: true, windowCols: 3, windowRows: 4 },
  { x: 294, width: 108, height: 126, roofStyle: "mansard", seed: 43, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 2 },
  { x: 416, width: 172, height: 204, roofStyle: "spire", seed: 59, hasChimney: false, hasWaterTower: false, hasAntenna: true, windowCols: 3, windowRows: 4 },
  { x: 604, width: 134, height: 158, roofStyle: "dome", seed: 71, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 3 },
  { x: 754, width: 158, height: 190, roofStyle: "conservatory", seed: 83, hasChimney: false, hasWaterTower: false, hasAntenna: true, windowCols: 3, windowRows: 4 },
  { x: 928, width: 116, height: 132, roofStyle: "gable", seed: 97, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 3 },
  { x: 1060, width: 176, height: 174, roofStyle: "stepped", seed: 109, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 4 },
  { x: 1252, width: 152, height: 150, roofStyle: "mansard", seed: 127, hasChimney: true, hasWaterTower: false, hasAntenna: true, windowCols: 2, windowRows: 3 },
];

// Curated with scenic Bosphorus sightline terraces so the strait, Maiden's Tower,
// ferry, and Galata Tower breathe harmoniously between European-side rooftops.
const MID_BUILDINGS: readonly SkylineBuilding[] = [
  { x: 0, width: 148, height: 210, roofStyle: "gable", seed: 137, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 4 },
  { x: 170, width: 120, height: 248, roofStyle: "stepped", seed: 149, hasChimney: false, hasWaterTower: true, hasAntenna: false, windowCols: 2, windowRows: 5 },
  { x: 314, width: 162, height: 148, roofStyle: "dome", seed: 163, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 4, windowRows: 2 },
  // Scenic Bosphorus strait sightline gap between x=476 and x=612
  { x: 612, width: 138, height: 256, roofStyle: "spire", seed: 179, hasChimney: true, hasWaterTower: false, hasAntenna: true, windowCols: 3, windowRows: 5 },
  { x: 774, width: 156, height: 204, roofStyle: "conservatory", seed: 191, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 4 },
  { x: 954, width: 124, height: 236, roofStyle: "mansard", seed: 211, hasChimney: true, hasWaterTower: false, hasAntenna: true, windowCols: 2, windowRows: 4 },
  { x: 1102, width: 150, height: 154, roofStyle: "gable", seed: 223, hasChimney: false, hasWaterTower: true, hasAntenna: false, windowCols: 3, windowRows: 2 },
  { x: 1280, width: 132, height: 224, roofStyle: "stepped", seed: 239, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 4 },
];

const NEAR_BUILDINGS: readonly SkylineBuilding[] = [
  { x: 14, width: 138, height: 128, roofStyle: "gable", seed: 251, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 2 },
  { x: 204, width: 108, height: 156, roofStyle: "stepped", seed: 263, hasChimney: false, hasWaterTower: true, hasAntenna: true, windowCols: 2, windowRows: 3 },
  { x: 372, width: 158, height: 114, roofStyle: "conservatory", seed: 277, hasChimney: false, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 2 },
  { x: 584, width: 124, height: 160, roofStyle: "dome", seed: 293, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 2, windowRows: 3 },
  { x: 766, width: 146, height: 124, roofStyle: "mansard", seed: 307, hasChimney: false, hasWaterTower: true, hasAntenna: false, windowCols: 3, windowRows: 2 },
  { x: 966, width: 118, height: 148, roofStyle: "spire", seed: 317, hasChimney: true, hasWaterTower: false, hasAntenna: true, windowCols: 2, windowRows: 3 },
  { x: 1142, width: 162, height: 118, roofStyle: "gable", seed: 331, hasChimney: true, hasWaterTower: false, hasAntenna: false, windowCols: 3, windowRows: 2 },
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

const ISTANBUL_SEAGULLS: readonly IstanbulSeagull[] = [
  { xFrac: 0.14, yFrac: 0.24, wingSpan: 14, speedX: 16, glideAmp: 7, glideFreq: 0.55, flapSpeed: 2.8, phase: 0.2, parallax: 0.09 },
  { xFrac: 0.22, yFrac: 0.29, wingSpan: 11.5, speedX: 13.5, glideAmp: 5.5, glideFreq: 0.62, flapSpeed: 3.1, phase: 1.4, parallax: 0.08 },
  { xFrac: 0.44, yFrac: 0.21, wingSpan: 13, speedX: 15, glideAmp: 6.5, glideFreq: 0.48, flapSpeed: 2.6, phase: 2.7, parallax: 0.1 },
  { xFrac: 0.56, yFrac: 0.34, wingSpan: 10.5, speedX: 12, glideAmp: 5, glideFreq: 0.7, flapSpeed: 3.3, phase: 3.9, parallax: 0.11 },
  { xFrac: 0.72, yFrac: 0.27, wingSpan: 12.5, speedX: 14.5, glideAmp: 6, glideFreq: 0.52, flapSpeed: 2.9, phase: 4.8, parallax: 0.09 },
  { xFrac: 0.85, yFrac: 0.32, wingSpan: 9.8, speedX: 11.5, glideAmp: 4.5, glideFreq: 0.66, flapSpeed: 3.4, phase: 5.6, parallax: 0.08 },
  { xFrac: 0.35, yFrac: 0.38, wingSpan: 9.2, speedX: 10.5, glideAmp: 4, glideFreq: 0.58, flapSpeed: 3.0, phase: 0.9, parallax: 0.12 },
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
  private mobilePerf = false;
  private skyGradCache: { key: string; grad: CanvasGradient } | null = null;
  private vignetteGradCache: { key: string; grad: CanvasGradient } | null = null;
  // Reusable typed arrays for zero-GC stratified fog ribbons
  private ribbonTopXs = new Float32Array(64);
  private ribbonTopYs = new Float32Array(64);
  private ribbonBotYs = new Float32Array(64);

  public drawBackdrop(ctx: CanvasRenderingContext2D, params: BackdropRenderParams): void {
    const vw = safeFinite(params.vw, 0);
    const vh = safeFinite(params.vh, 0);
    if (vw <= 0 || vh <= 0) {
      return;
    }

    this.mobilePerf = Boolean(params.mobilePerf);
    const cameraX = safeFinite(params.cameraX, 0);
    const rawCameraY = safeFinite(params.cameraY, 0);
    const streetLift = params.streetLevel ? vh * 0.045 : 0;
    const cameraY = rawCameraY - streetLift;
    const time = safeFinite(params.time, 0);
    const biome = resolveChapterBiome(params.chapterId);
    const inInterior = Boolean(params.inInterior);
    const streetLevel = Boolean(params.streetLevel);
    const waterY = vh * 0.62 - cameraY * 0.045;

    ctx.save();
    try {
      // 1. Sky canvas, celestial landmarks, stratified clouds & Distant Home Attic Beacon
      this.drawSkyAndCelestials(ctx, biome, cameraX, time, vw, vh, params.goalX);

      // 2. Gliding Istanbul Seagulls (Martılar) drifting calmly over the distant skyline & strait
      this.drawIstanbulSeagulls(ctx, biome, cameraX, time, vw, vh);

      // 3. Depth Layer 0: Far misty Bosphorus & Golden Horn hills (0.08x)
      this.drawFarMistyHills(ctx, biome, cameraX * 0.08, cameraY * 0.03, time, vw, vh, waterY);

      // 4. Historic Peninsula Mosques (Tarihi Yarımada Camileri) crowning the distant ridges
      this.drawHistoricPeninsulaMosques(ctx, biome, cameraX, time, vw, waterY);

      // 5. Boğaziçi Köprüsü (Bosphorus Suspension Bridge) spanning the misty strait
      this.drawBosphorusBridge(ctx, biome, cameraX, time, vw, vh, waterY);

      // 6. Depth Layer 1: Far shoreline skyline (0.15x, PALETTE.mist) sitting behind the strait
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
        waterY + 10,
      );

      // 7. Fog Depth Sheet 1: Far valley & shoreline stratified marine fog (zero circular blobs)
      this.drawFarValleyFog(ctx, biome, cameraX, time, vw, vh, waterY);

      // 8. Bosphorus Strait Water Sheen + Kız Kulesi (Maiden's Tower) + Şehir Hatları Vapur
      this.drawBosphorusStraitVista(ctx, biome, cameraX, time, vw, vh, waterY);

      // 9. Galata Kulesi (Galata Tower) rising gracefully above Beyoğlu rooftops
      this.drawGalataTower(ctx, biome, cameraX, cameraY, time, vw, vh);

      // Soft atmospheric horizon veil separating Far strait & Mid skyline
      this.drawAtmosphericVeil(ctx, biome, vw, vh, 0.56, 0.86);

      // 10. Depth Layer 2: Mid architectural skyline (0.32x, PALETTE.taupe)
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

      // 11. Fog Depth Sheet 2: Mid drifting stratified fog ribbons & vertical wavy alley steam
      this.drawMidBiomeAtmosphere(ctx, biome, cameraX, time, vw, vh, streetLevel);

      // 12. Depth Layer 3: Near-BG architectural silhouettes (0.52x, PALETTE.slate at subtle alpha)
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

      // 13. Drifting atmospheric dust / botanical pollen motes
      this.drawFloatingMotes(ctx, biome, cameraX, time, vw, vh);

      // 14. Interior awareness: softly calm exterior brightness when viewed from indoors
      if (inInterior) {
        ctx.fillStyle = paletteRgba("graphite", 0.16);
        ctx.fillRect(0, 0, vw, vh);
      }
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

    this.mobilePerf = Boolean(params.mobilePerf);
    const cameraX = safeFinite(params.cameraX, 0);
    const time = safeFinite(params.time, 0);
    const biome = resolveChapterBiome(params.chapterId);
    const inInterior = Boolean(params.inInterior);
    const streetLevel = Boolean(params.streetLevel);

    ctx.save();
    try {
      // 1. Fog Depth Sheet 3: Rising stratified abyss mist along bottom (zero circles/ellipses!)
      this.drawAbyssMist(ctx, biome, cameraX, time, vw, vh, inInterior ? 0.45 : streetLevel ? 1.12 : 1.0);

      // 2. Biome-specific foreground atmosphere overlay (softened/suppressed when indoors)
      if (!inInterior) {
        if (biome === "antenna-ridge") {
          this.drawRainStreaks(ctx, FG_RAIN_STREAKS, cameraX * 0.85, time, vw, vh, PALETTE.graphite, 1.0);
          if (!this.mobilePerf) {
            this.drawStratifiedFogRibbon(ctx, vw, vh, {
              baseY: vh * 0.8,
              thickness: vh * 0.13,
              scrollX: cameraX * 0.78,
              time,
              driftSpeed: 38,
              windShear: 0.34,
              k1: 0.0046,
              k2: 0.0112,
              k3: 0.021,
              s1: 0.9,
              s2: 1.5,
              s3: 0.7,
              ampTop: 14,
              ampBottom: 9,
              phaseOffset: 4.1,
              peakAlpha: 0.14,
              colorToken: "mist",
            });
          }
        } else if (biome === "warm-window") {
          this.drawDawnLightRays(ctx, time, vw, vh);
        } else if (biome === "rain-market") {
          this.drawCoastalForegroundMist(ctx, cameraX, time, vw, vh);
        } else if (biome === "glass-greenhouse") {
          this.drawGreenhouseForegroundPollen(ctx, cameraX, time, vw, vh);
        }
      }

      // Skip heavy fullscreen texture-pattern + radial-gradient overdraw on mobile GPUs
      if (!this.mobilePerf) {
        // 3. Cached subtle warm paper-grain texture
        const pattern = this.getOrCreatePaperPattern(ctx);
        if (pattern) {
          ctx.save();
          ctx.globalAlpha = biome === "antenna-ridge" ? 0.14 : 0.1;
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, vw, vh);
          ctx.restore();
        }

        // 4. Subtle Bauhaus edge vignette (cached per biome/viewport)
        const cx = vw * 0.5;
        const cy = vh * 0.5;
        const innerR = Math.min(vw, vh) * 0.36;
        const outerR = Math.hypot(cx, cy);
        if (outerR > innerR && typeof ctx.createRadialGradient === "function") {
          const baseVignette =
            biome === "antenna-ridge" ? 0.16 : biome === "warm-window" ? 0.06 : 0.1;
          const vignetteAlpha = inInterior ? baseVignette + 0.06 : baseVignette;
          const vKey = `${biome}:${Math.round(vw)}:${Math.round(vh)}:${inInterior ? 1 : 0}`;
          let grad: CanvasGradient;
          if (this.vignetteGradCache && this.vignetteGradCache.key === vKey) {
            grad = this.vignetteGradCache.grad;
          } else {
            grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
            grad.addColorStop(0, paletteRgba("graphite", 0));
            grad.addColorStop(0.75, paletteRgba("graphite", vignetteAlpha * 0.35));
            grad.addColorStop(1, paletteRgba("ink", vignetteAlpha));
            this.vignetteGradCache = { key: vKey, grad };
          }
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, vw, vh);
        }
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
  // REALISTIC STRATIFIED DRIFTING FOG ENGINE (ZERO CIRCULAR/ELLIPTICAL BLOBS)
  // =========================================================================

  /**
   * Renders a smooth, organic, multi-frequency undulating horizontal fog/mist/cloud ribbon
   * filled with a soft vertical linear gradient (transparent top -> gentle misty core ->
   * transparent or soft bottom). Never uses arc() or ellipse().
   */
  private drawStratifiedFogRibbon(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    cfg: StratifiedFogRibbonConfig,
  ): void {
    const step = this.mobilePerf
      ? Math.max(54, Math.min(96, vw / 10))
      : Math.max(24, Math.min(48, vw / 28));
    const samples = Math.max(4, Math.ceil((vw + step * 2) / step) + 1);
    const startX = -step;

    if (this.ribbonTopXs.length < samples) {
      const cap = Math.max(samples + 8, this.ribbonTopXs.length * 2);
      this.ribbonTopXs = new Float32Array(cap);
      this.ribbonTopYs = new Float32Array(cap);
      this.ribbonBotYs = new Float32Array(cap);
    }
    const topXs = this.ribbonTopXs;
    const topYs = this.ribbonTopYs;
    const botYs = this.ribbonBotYs;

    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    const driftTop = cfg.time * cfg.driftSpeed;
    const driftBot = cfg.time * cfg.driftSpeed * (1 - cfg.windShear);
    const halfThick = cfg.thickness * 0.5;

    for (let i = 0; i < samples; i++) {
      const x = startX + i * step;
      const wxTop = x + cfg.scrollX - driftTop;
      const waveTop =
        Math.sin(wxTop * cfg.k1 + cfg.time * cfg.s1 + cfg.phaseOffset) +
        0.5 * Math.sin(wxTop * cfg.k2 - cfg.time * cfg.s2 + cfg.phaseOffset * 1.7) +
        0.25 * Math.cos(wxTop * cfg.k3 + cfg.time * cfg.s3 + cfg.phaseOffset * 0.6);

      const ty = cfg.baseY - halfThick + waveTop * cfg.ampTop;
      topXs[i] = x;
      topYs[i] = ty;
      if (ty < minY) minY = ty;

      if (!cfg.anchorToBottom) {
        const wxBot = x + cfg.scrollX - driftBot;
        const waveBot =
          Math.sin(wxBot * cfg.k1 * 1.07 - cfg.time * cfg.s1 * 0.85 + cfg.phaseOffset + 1.9) +
          0.5 * Math.sin(wxBot * cfg.k2 * 0.92 + cfg.time * cfg.s2 * 1.1 + cfg.phaseOffset * 0.8) +
          0.25 * Math.cos(wxBot * cfg.k3 * 1.15 - cfg.time * cfg.s3 * 0.9 + cfg.phaseOffset * 2.1);
        const by = Math.max(ty + 6, cfg.baseY + halfThick + waveBot * cfg.ampBottom);
        botYs[i] = by;
        if (by > maxY) maxY = by;
      }
    }

    if (cfg.anchorToBottom) {
      maxY = vh;
    }

    if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY <= minY) {
      maxY = minY + Math.max(12, cfg.thickness);
    }

    // Subtle organic breathing modulation
    const breath = 0.88 + 0.12 * Math.sin(cfg.time * 0.42 + cfg.phaseOffset);
    const coreAlpha = Math.max(0, Math.min(1, cfg.peakAlpha * breath));

    if (typeof ctx.createLinearGradient === "function") {
      const grad = ctx.createLinearGradient(0, minY, 0, maxY);
      if (cfg.anchorToBottom) {
        const bottomAlpha = Math.max(0, Math.min(1, cfg.bottomAlpha ?? coreAlpha * 1.05));
        grad.addColorStop(0, paletteRgba(cfg.colorToken, 0));
        grad.addColorStop(0.32, paletteRgba(cfg.colorToken, coreAlpha * 0.52));
        grad.addColorStop(0.7, paletteRgba(cfg.colorToken, coreAlpha * 0.88));
        grad.addColorStop(1, paletteRgba(cfg.colorToken, bottomAlpha));
      } else {
        const bottomAlpha = Math.max(0, Math.min(1, cfg.bottomAlpha ?? 0));
        grad.addColorStop(0, paletteRgba(cfg.colorToken, 0));
        grad.addColorStop(0.36, paletteRgba(cfg.colorToken, coreAlpha * 0.78));
        grad.addColorStop(0.56, paletteRgba(cfg.colorToken, coreAlpha));
        grad.addColorStop(0.84, paletteRgba(cfg.colorToken, coreAlpha * 0.42));
        grad.addColorStop(1, paletteRgba(cfg.colorToken, bottomAlpha));
      }
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = paletteRgba(cfg.colorToken, coreAlpha * 0.55);
    }

    ctx.beginPath();
    ctx.moveTo(topXs[0], topYs[0]);
    for (let i = 1; i < samples - 1; i++) {
      const midX = (topXs[i] + topXs[i + 1]) * 0.5;
      const midY = (topYs[i] + topYs[i + 1]) * 0.5;
      ctx.quadraticCurveTo(topXs[i], topYs[i], midX, midY);
    }
    ctx.lineTo(topXs[samples - 1], topYs[samples - 1]);

    if (cfg.anchorToBottom) {
      ctx.lineTo(topXs[samples - 1], vh + 4);
      ctx.lineTo(topXs[0], vh + 4);
    } else {
      ctx.lineTo(topXs[samples - 1], botYs[samples - 1]);
      for (let i = samples - 2; i >= 1; i--) {
        const midX = (topXs[i] + topXs[i - 1]) * 0.5;
        const midY = (botYs[i] + botYs[i - 1]) * 0.5;
        ctx.quadraticCurveTo(topXs[i], botYs[i], midX, midY);
      }
      ctx.lineTo(topXs[0], botYs[0]);
    }
    ctx.closePath();
    ctx.fill();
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
    // Base sky gradient strictly from 6-color palette (cached per biome/height)
    if (typeof ctx.createLinearGradient === "function") {
      const skyKey = `${biome}:${Math.round(vh)}`;
      let skyGrad: CanvasGradient;
      if (this.skyGradCache && this.skyGradCache.key === skyKey) {
        skyGrad = this.skyGradCache.grad;
      } else {
        skyGrad = ctx.createLinearGradient(0, 0, 0, vh);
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
        this.skyGradCache = { key: skyKey, grad: skyGrad };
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

    // Soft drifting stratified twilight cloud ribbons (zero ellipses)
    this.drawCloudStrata(ctx, cameraX * 0.03, time, vw, vh, 3, "mist", 0.56, 0.14, 0.34);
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

    // Layered coastal overcast cloud strata (zero ellipses)
    this.drawCloudStrata(ctx, cameraX * 0.045, time, vw, vh, 4, "taupe", 0.22, 0.12, 0.38);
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

    this.drawCloudStrata(ctx, cameraX * 0.025, time, vw, vh, 3, "mist", 0.48, 0.15, 0.33);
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

    // Layered brooding stratified storm cloud sheets (completely organic, zero ellipses)
    const bandCount = 4;
    for (let i = 0; i < bandCount; i++) {
      this.drawStratifiedFogRibbon(ctx, vw, vh, {
        baseY: vh * (0.09 + i * 0.085),
        thickness: 34 + (i % 2) * 18,
        scrollX: cameraX * (0.04 + i * 0.015),
        time,
        driftSpeed: 18 + i * 7,
        windShear: 0.28 + i * 0.05,
        k1: 0.0036 + i * 0.0007,
        k2: 0.0088 + i * 0.0011,
        k3: 0.017 + i * 0.002,
        s1: 0.45 + i * 0.12,
        s2: 0.8 + i * 0.16,
        s3: 0.55,
        ampTop: 10 + i * 2.5,
        ampBottom: 12 + (i % 2) * 4,
        phaseOffset: i * 1.9 + 0.4,
        peakAlpha: i % 2 === 0 ? 0.2 : 0.32,
        colorToken: i % 2 === 0 ? "slate" : "taupe",
      });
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

    // Calm horizontal morning cloud strata (zero ellipses)
    this.drawCloudStrata(ctx, cameraX * 0.02, time, vw, vh, 3, "mist", 0.48, 0.13, 0.36);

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
    time: number,
    vw: number,
    vh: number,
    count: number,
    colorToken: PaletteToken,
    peakAlpha: number,
    minYFrac: number,
    maxYFrac: number,
  ): void {
    const effectiveCount = this.mobilePerf ? Math.min(count, 2) : count;
    for (let i = 0; i < effectiveCount; i++) {
      const frac = effectiveCount > 1 ? i / (effectiveCount - 1) : 0.5;
      const baseY = vh * (minYFrac + frac * (maxYFrac - minYFrac));
      this.drawStratifiedFogRibbon(ctx, vw, vh, {
        baseY,
        thickness: 22 + (i % 2) * 14,
        scrollX: scrollX * (0.8 + i * 0.2),
        time,
        driftSpeed: 6 + i * 2.8,
        windShear: 0.2 + i * 0.04,
        k1: 0.0028 + i * 0.0005,
        k2: 0.0072 + i * 0.001,
        k3: 0.0145,
        s1: 0.22 + i * 0.06,
        s2: 0.41 + i * 0.09,
        s3: 0.3,
        ampTop: 7 + (i % 2) * 3,
        ampBottom: 5 + (i % 2) * 2.5,
        phaseOffset: i * 2.35 + 0.7,
        peakAlpha: peakAlpha * (1 - frac * 0.18),
        colorToken,
      });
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
    const horizonY = vh * 0.64;
    const spireH = Math.min(vh * 0.32, 198) * (biome === "warm-window" ? 1.12 : 1.0);
    const spireTopY = horizonY - spireH;
    const spireW = 34;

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
  // ISTANBUL SCENIC LANDMARKS IN PARALLAX (6-COLOR WARM MONOCHROME)
  // =========================================================================

  /**
   * Minimal V-wing Istanbul Seagulls (Martılar) gliding serenely above the Bosphorus & rooftops.
   */
  private drawIstanbulSeagulls(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    const spanX = vw + 260;
    const windBoost = biome === "antenna-ridge" ? 1.8 : biome === "rain-market" ? 1.25 : 1.0;
    const gullColor =
      biome === "antenna-ridge"
        ? paletteRgba("graphite", 0.48)
        : biome === "warm-window"
          ? paletteRgba("slate", 0.5)
          : paletteRgba("slate", 0.42);

    ctx.strokeStyle = gullColor;
    ctx.lineCap = "round";

    for (const gull of ISTANBUL_SEAGULLS) {
      const gx =
        wrapMod(gull.xFrac * spanX + time * gull.speedX * windBoost - cameraX * gull.parallax, spanX) - 130;
      const gy =
        gull.yFrac * vh +
        Math.sin(time * gull.glideFreq + gull.phase) * gull.glideAmp +
        Math.cos(time * 0.35 + gull.phase) * 3;
      const flapCycle = Math.sin(time * gull.flapSpeed + gull.phase);
      // Graceful soaring pause at top of wingbeat like real Bosphorus gulls
      const wingLift = flapCycle > 0.25 ? -2.2 - flapCycle * 2.1 : flapCycle * 3.4;
      const hw = gull.wingSpan * 0.5;

      ctx.lineWidth = gull.wingSpan > 11.5 ? 1.45 : 1.15;
      ctx.beginPath();
      ctx.moveTo(gx - hw, gy + wingLift);
      ctx.quadraticCurveTo(gx - hw * 0.45, gy - 3.6, gx, gy);
      ctx.quadraticCurveTo(gx + hw * 0.45, gy - 3.6, gx + hw, gy + wingLift);
      ctx.stroke();
    }
  }

  /**
   * Historic Peninsula Mosques (Tarihi Yarımada Camileri):
   * Cascading main dome + flanking half-domes + slender pencil-thin minarets with şerefe balconies
   * silhouetted gracefully on the distant Golden Horn / Bosphorus hills.
   */
  private drawHistoricPeninsulaMosques(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    waterY: number,
  ): void {
    // Prominent in silent-rooftops, warm-window, and glass-greenhouse; soft far silhouette in rain-market
    if (biome === "antenna-ridge") {
      return;
    }

    const scrollX = cameraX * 0.1;
    const baseY = waterY - 22;
    const alpha =
      biome === "rain-market"
        ? 0.44
        : biome === "glass-greenhouse"
          ? 0.58
          : biome === "warm-window"
            ? 0.72
            : 0.66;
    const fillColor = paletteRgba("taupe", alpha);
    const rimColor = biome === "warm-window" ? paletteRgba("cream", 0.45) : paletteRgba("mist", 0.26);

    const startTile = Math.floor((scrollX - 320) / MOSQUE_SPAN);
    const endTile = Math.ceil((scrollX + vw + 320) / MOSQUE_SPAN);

    for (let tile = startTile; tile <= endTile; tile++) {
      const originX = tile * MOSQUE_SPAN - scrollX;

      // Primary Imperial Mosque Complex (Süleymaniye / Sultanahmet silhouette)
      const mx = originX + 520;
      if (mx > -260 && mx < vw + 260) {
        this.drawImperialMosqueSilhouette(ctx, mx, baseY, 1.0, fillColor, rimColor, biome, time);
      }

      // Secondary Hillside Mosque along the Golden Horn ridge
      const mx2 = originX + 1320;
      if (mx2 > -220 && mx2 < vw + 220) {
        this.drawImperialMosqueSilhouette(ctx, mx2, baseY + 12, 0.72, fillColor, rimColor, biome, time + 1.7);
      }
    }
  }

  private drawImperialMosqueSilhouette(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    scale: number,
    fillColor: string,
    rimColor: string,
    biome: ChapterBiome,
    time: number,
  ): void {
    const mainR = 36 * scale;
    const halfR = 22 * scale;
    const sideR = 13 * scale;
    const plinthW = 134 * scale;
    const plinthH = 26 * scale;
    const drumH = 11 * scale;
    const domeBaseY = baseY - plinthH - drumH;

    ctx.fillStyle = fillColor;

    // Terraced stone foundation & sanctuary walls
    ctx.fillRect(cx - plinthW * 0.5, baseY - plinthH, plinthW, plinthH + 34);
    // Raised central drum collar beneath the great dome
    ctx.fillRect(cx - mainR * 0.96, domeBaseY, mainR * 1.92, drumH + 2);

    // Outer flanking side domes
    ctx.beginPath();
    ctx.arc(cx - mainR - halfR * 0.95, baseY - plinthH + 2, sideR, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx + mainR + halfR * 0.95, baseY - plinthH + 2, sideR, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // Cascading flanking half-domes stepping down from the central dome
    ctx.beginPath();
    ctx.arc(cx - mainR * 0.92, domeBaseY + 6 * scale, halfR, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx + mainR * 0.92, domeBaseY + 6 * scale, halfR, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // Grand central hemispherical Ottoman dome
    ctx.beginPath();
    ctx.arc(cx, domeBaseY + 1, mainR, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // Delicate dawn/moonlight rim arc along dome crest
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, domeBaseY + 1, mainR, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Main dome alem finial needle
    ctx.strokeStyle = fillColor;
    ctx.lineWidth = Math.max(1.1, 1.5 * scale);
    ctx.beginPath();
    ctx.moveTo(cx, domeBaseY - mainR);
    ctx.lineTo(cx, domeBaseY - mainR - 13 * scale);
    ctx.stroke();

    // Tiny glowing clerestory drum window pinpricks
    if (biome === "silent-rooftops" || biome === "warm-window" || biome === "rain-market") {
      const shimmer = 0.5 + Math.sin(time * 0.7 + cx * 0.01) * 0.12;
      ctx.fillStyle = paletteRgba("cream", shimmer * 0.65);
      for (let w = -2; w <= 2; w++) {
        ctx.fillRect(cx + w * 11 * scale - 1.5 * scale, domeBaseY + 3 * scale, 3 * scale, 4.5 * scale);
      }
    }

    // Slender pencil-thin Ottoman minarets with şerefe (balconies)
    const minarets: ReadonlyArray<{ dx: number; h: number; balconies: number }> =
      scale >= 0.9
        ? [
            { dx: -plinthW * 0.56, h: 90 * scale, balconies: 2 },
            { dx: -plinthW * 0.36, h: 112 * scale, balconies: 3 },
            { dx: plinthW * 0.36, h: 112 * scale, balconies: 3 },
            { dx: plinthW * 0.56, h: 90 * scale, balconies: 2 },
          ]
        : [
            { dx: -plinthW * 0.48, h: 96 * scale, balconies: 2 },
            { dx: plinthW * 0.48, h: 96 * scale, balconies: 2 },
          ];

    for (const m of minarets) {
      const mx = cx + m.dx;
      const topY = baseY - plinthH - m.h;
      const baseHalf = 2.4 * scale;
      const topHalf = 1.45 * scale;
      const capH = 16 * scale;

      ctx.fillStyle = fillColor;
      // Tapered pencil shaft
      ctx.beginPath();
      ctx.moveTo(mx - baseHalf, baseY + 12);
      ctx.lineTo(mx - topHalf, topY + capH);
      ctx.lineTo(mx + topHalf, topY + capH);
      ctx.lineTo(mx + baseHalf, baseY + 12);
      ctx.closePath();
      ctx.fill();

      // Needle-sharp conical lead cap (külah)
      ctx.beginPath();
      ctx.moveTo(mx - topHalf * 1.15, topY + capH + 0.5);
      ctx.lineTo(mx, topY);
      ctx.lineTo(mx + topHalf * 1.15, topY + capH + 0.5);
      ctx.closePath();
      ctx.fill();

      // Finial needle tip
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(mx, topY);
      ctx.lineTo(mx, topY - 6 * scale);
      ctx.stroke();

      // Şerefe (projecting balcony collars)
      for (let b = 0; b < m.balconies; b++) {
        const by = topY + capH + (b + 0.6) * (15 * scale);
        const bw = (topHalf + 2.2 * scale) * 2;
        ctx.fillStyle = fillColor;
        ctx.fillRect(mx - bw * 0.5, by, bw, 2.3 * scale);

        // Subtle warm kandil balcony glow in dusk/dawn
        if (biome === "silent-rooftops" || biome === "warm-window") {
          ctx.fillStyle = paletteRgba("cream", 0.55);
          ctx.fillRect(mx - bw * 0.35, by - 1, bw * 0.7, 1.1);
        }
      }
    }
  }

  /**
   * Boğaziçi Köprüsü (Bosphorus Suspension Bridge):
   * Twin iconic A/H-frame steel towers, parabolic main suspension cables,
   * fine vertical suspender lines, and tiny distant moving commuter pinprick lights.
   */
  private drawBosphorusBridge(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
    waterY: number,
  ): void {
    // Featured prominently in antenna-ridge, rain-market, and warm-window
    if (biome !== "antenna-ridge" && biome !== "rain-market" && biome !== "warm-window") {
      return;
    }

    const scrollX = cameraX * 0.12;
    const deckY = waterY - 34;
    const towerH = Math.min(vh * 0.23, 152);
    const towerTopY = deckY - towerH + 34;
    const mainSpan = Math.min(vw * 0.38, 390);
    const sideSpan = mainSpan * 0.44;

    const structureColor =
      biome === "antenna-ridge"
        ? paletteRgba("slate", 0.54)
        : biome === "rain-market"
          ? paletteRgba("taupe", 0.62)
          : paletteRgba("taupe", 0.56);
    const cableColor =
      biome === "antenna-ridge"
        ? paletteRgba("slate", 0.46)
        : paletteRgba("taupe", 0.52);

    const startTile = Math.floor((scrollX - mainSpan - sideSpan) / BRIDGE_SPAN);
    const endTile = Math.ceil((scrollX + vw + mainSpan + sideSpan) / BRIDGE_SPAN);

    for (let tile = startTile; tile <= endTile; tile++) {
      const centerX = tile * BRIDGE_SPAN - scrollX + 760;
      const leftTowerX = centerX - mainSpan * 0.5;
      const rightTowerX = centerX + mainSpan * 0.5;
      const leftAnchorX = leftTowerX - sideSpan;
      const rightAnchorX = rightTowerX + sideSpan;

      if (rightAnchorX < -80 || leftAnchorX > vw + 80) {
        continue;
      }

      // Twin iconic H/A-frame towers
      this.drawBridgeTower(ctx, leftTowerX, waterY + 6, towerTopY, deckY, structureColor, biome, time, 0);
      this.drawBridgeTower(ctx, rightTowerX, waterY + 6, towerTopY, deckY, structureColor, biome, time, 1.4);

      // Horizontal bridge deck truss
      ctx.fillStyle = structureColor;
      ctx.fillRect(leftAnchorX, deckY, rightAnchorX - leftAnchorX, 4.2);
      ctx.strokeStyle = paletteRgba("cream", biome === "warm-window" ? 0.42 : 0.22);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(leftAnchorX, deckY);
      ctx.lineTo(rightAnchorX, deckY);
      ctx.stroke();

      // Main parabolic suspension cable across the central strait span
      const sagCtrlY = deckY + (deckY - towerTopY) * 0.84;
      ctx.strokeStyle = cableColor;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(leftTowerX, towerTopY + 4);
      ctx.quadraticCurveTo(centerX, sagCtrlY, rightTowerX, towerTopY + 4);
      ctx.stroke();

      // Side approach parabolic cables
      const leftSideCtrlX = (leftAnchorX + leftTowerX) * 0.5;
      const rightSideCtrlX = (rightTowerX + rightAnchorX) * 0.5;
      const sideCtrlY = deckY - 6;
      ctx.beginPath();
      ctx.moveTo(leftAnchorX, deckY + 2);
      ctx.quadraticCurveTo(leftSideCtrlX, sideCtrlY, leftTowerX, towerTopY + 4);
      ctx.moveTo(rightTowerX, towerTopY + 4);
      ctx.quadraticCurveTo(rightSideCtrlX, sideCtrlY, rightAnchorX, deckY + 2);
      ctx.stroke();

      // Fine vertical suspender cables from main parabolic cable to deck
      ctx.strokeStyle = paletteRgba(biome === "antenna-ridge" ? "slate" : "taupe", 0.34);
      ctx.lineWidth = 0.75;
      const mainSuspenders = 15;
      ctx.beginPath();
      for (let i = 1; i < mainSuspenders; i++) {
        const t = i / mainSuspenders;
        const inv = 1 - t;
        const sx = leftTowerX + mainSpan * t;
        const sy =
          inv * inv * (towerTopY + 4) +
          2 * inv * t * sagCtrlY +
          t * t * (towerTopY + 4);
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, deckY);
      }

      // Side span suspenders
      const sideSuspenders = 6;
      for (let i = 1; i < sideSuspenders; i++) {
        const t = i / sideSuspenders;
        const inv = 1 - t;
        const lx = inv * inv * leftAnchorX + 2 * inv * t * leftSideCtrlX + t * t * leftTowerX;
        const ly = inv * inv * (deckY + 2) + 2 * inv * t * sideCtrlY + t * t * (towerTopY + 4);
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, deckY);

        const rx = inv * inv * rightTowerX + 2 * inv * t * rightSideCtrlX + t * t * rightAnchorX;
        const ry = inv * inv * (towerTopY + 4) + 2 * inv * t * sideCtrlY + t * t * (deckY + 2);
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx, deckY);
      }
      ctx.stroke();

      // Subtle cable necklace pinprick lights in dusk/storm/dawn
      const bridgeLen = rightAnchorX - leftAnchorX;
      ctx.fillStyle = paletteRgba("cream", biome === "warm-window" ? 0.62 : 0.78);
      for (let i = 1; i < mainSuspenders; i += 2) {
        const t = i / mainSuspenders;
        const inv = 1 - t;
        const sx = leftTowerX + mainSpan * t;
        const sy =
          inv * inv * (towerTopY + 4) +
          2 * inv * t * sagCtrlY +
          t * t * (towerTopY + 4);
        ctx.fillRect(sx - 0.8, sy - 0.8, 1.6, 1.6);
      }

      // Tiny distant moving commuter lights gliding smoothly across the deck
      const carCount = 8;
      for (let c = 0; c < carCount; c++) {
        const dir = c % 2 === 0 ? 1 : -1;
        const speed = 22 + (c % 3) * 8;
        const rawPos = (c * (bridgeLen / carCount) + time * speed * dir);
        const cx = leftAnchorX + wrapMod(rawPos, bridgeLen);
        const cy = deckY - (dir > 0 ? 1.4 : 0.4);
        ctx.fillStyle = paletteRgba("cream", dir > 0 ? 0.84 : 0.56);
        ctx.fillRect(cx, cy, 2.6, 1.3);
      }
    }
  }

  private drawBridgeTower(
    ctx: CanvasRenderingContext2D,
    tx: number,
    baseY: number,
    topY: number,
    deckY: number,
    color: string,
    biome: ChapterBiome,
    time: number,
    phase: number,
  ): void {
    const baseHalf = 10.5;
    const topHalf = 6.2;
    const legW = 3.2;

    ctx.fillStyle = color;
    // Left tapered steel leg
    ctx.beginPath();
    ctx.moveTo(tx - baseHalf, baseY);
    ctx.lineTo(tx - topHalf, topY);
    ctx.lineTo(tx - topHalf + legW, topY);
    ctx.lineTo(tx - baseHalf + legW + 0.8, baseY);
    ctx.closePath();
    ctx.fill();

    // Right tapered steel leg
    ctx.beginPath();
    ctx.moveTo(tx + baseHalf, baseY);
    ctx.lineTo(tx + topHalf, topY);
    ctx.lineTo(tx + topHalf - legW, topY);
    ctx.lineTo(tx + baseHalf - legW - 0.8, baseY);
    ctx.closePath();
    ctx.fill();

    // 3 iconic horizontal portal cross-beams (crown, mid-upper, under-deck)
    const portalYs = [topY + 6, topY + (deckY - topY) * 0.48, deckY + 6];
    for (let i = 0; i < portalYs.length; i++) {
      const py = portalYs[i];
      const frac = Math.max(0, Math.min(1, (py - topY) / Math.max(1, baseY - topY)));
      const hw = topHalf + (baseHalf - topHalf) * frac;
      ctx.fillRect(tx - hw, py, hw * 2, i === 0 ? 3.4 : 2.8);
    }

    // Subtle aviation warning beacon pinprick on tower crown
    const blink = 0.45 + 0.55 * Math.sin(time * (biome === "antenna-ridge" ? 3.8 : 1.9) + phase);
    ctx.fillStyle = paletteRgba("cream", blink * 0.85);
    ctx.fillRect(tx - 1.2, topY - 3, 2.4, 2.4);
  }

  /**
   * Calm horizontal Bosphorus water sheen strip with Kız Kulesi (Maiden's Tower) on its islet
   * and a gliding Şehir Hatları Vapur (Bosphorus Ferry) trailing a thin horizontal wavy smoke wisp.
   */
  private drawBosphorusStraitVista(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
    waterY: number,
  ): void {
    const waterH = Math.max(54, vh * 0.16);

    // 1. Calm horizontal Bosphorus water sheen strip
    if (typeof ctx.createLinearGradient === "function") {
      const waterGrad = ctx.createLinearGradient(0, waterY, 0, waterY + waterH);
      if (biome === "antenna-ridge") {
        waterGrad.addColorStop(0, paletteRgba("taupe", 0.52));
        waterGrad.addColorStop(0.32, paletteRgba("mist", 0.48));
        waterGrad.addColorStop(0.75, paletteRgba("taupe", 0.34));
        waterGrad.addColorStop(1, paletteRgba("mist", 0));
      } else if (biome === "warm-window") {
        waterGrad.addColorStop(0, paletteRgba("cream", 0.74));
        waterGrad.addColorStop(0.36, paletteRgba("mist", 0.62));
        waterGrad.addColorStop(0.78, paletteRgba("taupe", 0.28));
        waterGrad.addColorStop(1, paletteRgba("cream", 0));
      } else {
        waterGrad.addColorStop(0, paletteRgba("mist", 0.68));
        waterGrad.addColorStop(0.32, paletteRgba("cream", 0.64));
        waterGrad.addColorStop(0.78, paletteRgba("mist", 0.34));
        waterGrad.addColorStop(1, paletteRgba("mist", 0));
      }
      ctx.fillStyle = waterGrad;
    } else {
      ctx.fillStyle = paletteRgba("mist", 0.48);
    }
    ctx.fillRect(0, waterY, vw, waterH);

    // Crisp calm horizon shoreline hairline
    ctx.strokeStyle = paletteRgba("taupe", biome === "antenna-ridge" ? 0.52 : 0.42);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, waterY + 0.5);
    ctx.lineTo(vw, waterY + 0.5);
    ctx.stroke();

    // Subtle animated horizontal moonlight/dawn shimmer ripples on the strait
    const rippleColor = biome === "antenna-ridge" ? paletteRgba("cream", 0.34) : paletteRgba("cream", 0.58);
    ctx.strokeStyle = rippleColor;
    ctx.lineWidth = 1;
    const rippleSpan = vw + 180;
    for (let i = 0; i < 14; i++) {
      const rx = wrapMod(i * 117 - cameraX * 0.13 + Math.sin(time * 0.6 + i) * 14, rippleSpan) - 90;
      const ry = waterY + 6 + (i % 6) * 7.5;
      const rw = 16 + (i % 4) * 14 + Math.sin(time * 1.4 + i * 1.3) * 5;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + rw, ry);
      ctx.stroke();
    }

    // 2. Kız Kulesi (Maiden's Tower) on its poetic tiny rocky islet
    const kizScroll = cameraX * 0.14;
    const startTile = Math.floor((kizScroll - 180) / STRAIT_LANDMARK_SPAN);
    const endTile = Math.ceil((kizScroll + vw + 180) / STRAIT_LANDMARK_SPAN);
    const isletY = waterY + 18;

    for (let tile = startTile; tile <= endTile; tile++) {
      const kx = tile * STRAIT_LANDMARK_SPAN - kizScroll + 535;
      if (kx < -120 || kx > vw + 120) continue;
      this.drawMaidensTower(ctx, kx, isletY, biome, time);
    }

    // 3. Şehir Hatları Vapur (Classic Istanbul Ferry) gliding slowly across the Bosphorus
    const vapurSpan = vw + 420;
    const vapurX = wrapMod(time * 14 - cameraX * 0.15 + vw * 0.42, vapurSpan) - 210;
    const vapurY = waterY + 33 + Math.sin(time * 1.1) * 0.8;
    this.drawBosphorusFerry(ctx, vapurX, vapurY, biome, time);
  }

  private drawMaidensTower(
    ctx: CanvasRenderingContext2D,
    x: number,
    waterlineY: number,
    biome: ChapterBiome,
    time: number,
  ): void {
    const bodyColor =
      biome === "antenna-ridge" ? paletteRgba("slate", 0.66) : paletteRgba("taupe", 0.86);
    const roofColor =
      biome === "antenna-ridge" ? paletteRgba("graphite", 0.56) : paletteRgba("slate", 0.64);

    // Low rocky islet sea-wall base
    ctx.fillStyle = roofColor;
    ctx.beginPath();
    ctx.moveTo(x - 27, waterlineY + 2);
    ctx.lineTo(x - 21, waterlineY - 4);
    ctx.lineTo(x + 21, waterlineY - 4);
    ctx.lineTo(x + 27, waterlineY + 2);
    ctx.closePath();
    ctx.fill();

    // Lower courtyard pavilion walls
    ctx.fillStyle = bodyColor;
    ctx.fillRect(x - 16, waterlineY - 14, 32, 10);

    // Iconic central tower shaft
    ctx.fillRect(x - 7.5, waterlineY - 40, 15, 28);

    // Subtle cornice / gallery balcony ring
    ctx.fillStyle = roofColor;
    ctx.fillRect(x - 9.5, waterlineY - 37, 19, 2.6);

    // Curved Ottoman cupola dome roof
    ctx.fillStyle = roofColor;
    ctx.beginPath();
    ctx.arc(x, waterlineY - 40, 7.2, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // Cupola spire finial
    ctx.strokeStyle = roofColor;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, waterlineY - 47);
    ctx.lineTo(x, waterlineY - 56);
    ctx.stroke();

    // Warm glowing tower lantern window
    const lanternGlow = 0.72 + Math.sin(time * 1.8 + x * 0.02) * 0.18;
    ctx.fillStyle = paletteRgba("cream", lanternGlow);
    ctx.fillRect(x - 2.2, waterlineY - 33, 4.4, 5.5);

    // Subtle vertical shimmering reflection in the Bosphorus water below
    ctx.strokeStyle = paletteRgba("cream", lanternGlow * 0.45);
    ctx.lineWidth = 1;
    for (let r = 0; r < 4; r++) {
      const ry = waterlineY + 5 + r * 3.8;
      const hw = 4.5 - r * 0.6 + Math.sin(time * 2.2 + r * 1.4) * 1.4;
      ctx.beginPath();
      ctx.moveTo(x - hw, ry);
      ctx.lineTo(x + hw, ry);
      ctx.stroke();
    }
  }

  private drawBosphorusFerry(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    biome: ChapterBiome,
    time: number,
  ): void {
    const hullColor =
      biome === "antenna-ridge" ? paletteRgba("graphite", 0.68) : paletteRgba("slate", 0.74);
    const cabinColor =
      biome === "antenna-ridge" ? paletteRgba("mist", 0.74) : paletteRgba("cream", 0.82);

    // Sleek dark hull moving right (+x)
    ctx.fillStyle = hullColor;
    ctx.beginPath();
    ctx.moveTo(x - 26, y - 3);
    ctx.lineTo(x + 28, y - 3);
    ctx.lineTo(x + 24, y + 2);
    ctx.lineTo(x - 23, y + 2);
    ctx.closePath();
    ctx.fill();

    // Classic Şehir Hatları white/cream upper passenger decks
    ctx.fillStyle = cabinColor;
    ctx.fillRect(x - 19, y - 8, 36, 5);
    ctx.fillRect(x - 12, y - 12, 23, 4);

    // Tiny warm-lit cabin porthole/window row
    ctx.fillStyle = paletteRgba("graphite", 0.45);
    for (let w = -15; w <= 13; w += 5.5) {
      ctx.fillRect(x + w, y - 6.8, 3, 2);
    }

    // Classic central slightly raked smokestack funnel
    ctx.fillStyle = hullColor;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 12);
    ctx.lineTo(x - 5, y - 20);
    ctx.lineTo(x + 1, y - 20);
    ctx.lineTo(x + 3, y - 12);
    ctx.closePath();
    ctx.fill();

    // Funnel stripe detail
    ctx.fillStyle = paletteRgba("cream", 0.75);
    ctx.fillRect(x - 4, y - 18, 5, 1.5);

    // Tiny bow mast
    ctx.strokeStyle = hullColor;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x + 18, y - 8);
    ctx.lineTo(x + 18, y - 15);
    ctx.stroke();

    // Subtle trailing horizontal wake shimmer on the water
    ctx.strokeStyle = paletteRgba("cream", 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 25, y + 1.5);
    ctx.lineTo(x - 58 - Math.sin(time * 2.1) * 4, y + 2.2);
    ctx.stroke();

    // Thin trailing horizontal wavy spline smoke wisp (ZERO circles!)
    this.drawHorizontalWispRibbon(ctx, x - 4, y - 20, 56, time, 0.34);
  }

  /**
   * Thin tapering horizontal wavy spline smoke wisp for the Bosphorus ferry (zero circles).
   */
  private drawHorizontalWispRibbon(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    length: number,
    time: number,
    alpha: number,
  ): void {
    const segments = 6;
    const topPts: Array<{ x: number; y: number }> = [];
    const botPts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const px = startX - t * length;
      const rise = t * 10 + Math.sin(t * 5.2 - time * 2.1) * (1.6 + t * 2.8);
      const py = startY - rise;
      const halfW = 1.2 + Math.sin(t * Math.PI) * 2.6;
      topPts.push({ x: px, y: py - halfW });
      botPts.push({ x: px, y: py + halfW });
    }

    if (typeof ctx.createLinearGradient === "function") {
      const grad = ctx.createLinearGradient(startX, startY, startX - length, startY - 10);
      grad.addColorStop(0, paletteRgba("cream", alpha * 0.75));
      grad.addColorStop(0.55, paletteRgba("mist", alpha * 0.55));
      grad.addColorStop(1, paletteRgba("mist", 0));
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = paletteRgba("cream", alpha * 0.45);
    }

    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y);
    for (let i = 1; i < segments; i++) {
      const mx = (topPts[i].x + topPts[i + 1].x) * 0.5;
      const my = (topPts[i].y + topPts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(topPts[i].x, topPts[i].y, mx, my);
    }
    ctx.lineTo(topPts[segments].x, topPts[segments].y);
    ctx.lineTo(botPts[segments].x, botPts[segments].y);
    for (let i = segments - 1; i >= 1; i--) {
      const mx = (botPts[i].x + botPts[i - 1].x) * 0.5;
      const my = (botPts[i].y + botPts[i - 1].y) * 0.5;
      ctx.quadraticCurveTo(botPts[i].x, botPts[i].y, mx, my);
    }
    ctx.lineTo(botPts[0].x, botPts[0].y);
    ctx.closePath();
    ctx.fill();
  }

  /**
   * Galata Kulesi (Galata Tower):
   * Distinct cylindrical stone shaft, corbeled arched observation gallery balcony,
   * steep conical spire roof + finial, and tiny warm-lit arched windows.
   */
  private drawGalataTower(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    cameraY: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    // Prominently featured in silent-rooftops & rain-market; softer distant echo in glass-greenhouse & warm-window
    if (biome === "antenna-ridge") {
      return;
    }

    const isProminent = biome === "silent-rooftops" || biome === "rain-market";
    const parallax = isProminent ? 0.21 : 0.14;
    const scale = isProminent ? 1.0 : 0.72;
    const scrollX = cameraX * parallax;
    const baseY = vh * (isProminent ? 0.86 : 0.72) - cameraY * (isProminent ? 0.08 : 0.05);

    const anchorOffset = biome === "rain-market" ? 780 : 420;
    const startTile = Math.floor((scrollX - 240) / GALATA_SPAN);
    const endTile = Math.ceil((scrollX + vw + 240) / GALATA_SPAN);

    for (let tile = startTile; tile <= endTile; tile++) {
      const gx = tile * GALATA_SPAN - scrollX + anchorOffset;
      if (gx < -140 || gx > vw + 140) continue;
      this.drawGalataTowerStructure(ctx, gx, baseY, scale, isProminent, biome, time);
    }
  }

  private drawGalataTowerStructure(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    scale: number,
    isProminent: boolean,
    biome: ChapterBiome,
    time: number,
  ): void {
    const shaftW = 40 * scale;
    const shaftH = 192 * scale;
    const shaftTopY = baseY - shaftH;
    const galleryH = 16 * scale;
    const drumH = 14 * scale;
    const coneH = 62 * scale;
    const coneTopY = shaftTopY - galleryH - drumH - coneH;

    const stoneFill = isProminent
      ? paletteRgba("taupe", biome === "rain-market" ? 0.92 : 0.96)
      : paletteRgba("taupe", 0.56);
    const shadowFill = isProminent ? paletteRgba("slate", 0.24) : paletteRgba("slate", 0.14);
    const roofFill = isProminent
      ? paletteRgba("slate", biome === "rain-market" ? 0.78 : 0.72)
      : paletteRgba("taupe", 0.74);

    // 1. Cylindrical stone shaft (very gentle classical taper)
    ctx.fillStyle = stoneFill;
    ctx.beginPath();
    ctx.moveTo(cx - shaftW * 0.54, baseY + 60);
    ctx.lineTo(cx - shaftW * 0.48, shaftTopY);
    ctx.lineTo(cx + shaftW * 0.48, shaftTopY);
    ctx.lineTo(cx + shaftW * 0.54, baseY + 60);
    ctx.closePath();
    ctx.fill();

    // Bauhaus cylindrical volume shading on right third + subtle highlight edge on left
    ctx.fillStyle = shadowFill;
    ctx.beginPath();
    ctx.moveTo(cx + shaftW * 0.14, baseY + 60);
    ctx.lineTo(cx + shaftW * 0.12, shaftTopY);
    ctx.lineTo(cx + shaftW * 0.48, shaftTopY);
    ctx.lineTo(cx + shaftW * 0.54, baseY + 60);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = paletteRgba("cream", isProminent ? 0.36 : 0.22);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - shaftW * 0.48, shaftTopY);
    ctx.lineTo(cx - shaftW * 0.52, baseY);
    ctx.stroke();

    // Horizontal stone masonry belt courses
    ctx.fillStyle = shadowFill;
    ctx.fillRect(cx - shaftW * 0.52, shaftTopY + shaftH * 0.28, shaftW * 1.04, 2.4 * scale);
    ctx.fillRect(cx - shaftW * 0.54, shaftTopY + shaftH * 0.62, shaftW * 1.08, 2.4 * scale);

    // 2. Corbeled observation gallery balcony
    const galleryW = shaftW + 13 * scale;
    const galleryTopY = shaftTopY - galleryH;
    // Projecting stone balcony floor & corbel brackets
    ctx.fillStyle = roofFill;
    ctx.fillRect(cx - galleryW * 0.5, shaftTopY - 3 * scale, galleryW, 4.5 * scale);
    for (let c = -3; c <= 3; c++) {
      ctx.fillRect(cx + c * (galleryW * 0.13) - 1.2 * scale, shaftTopY + 1.5 * scale, 2.4 * scale, 4 * scale);
    }

    // Arched gallery colonnade chamber
    ctx.fillStyle = stoneFill;
    ctx.fillRect(cx - shaftW * 0.49, galleryTopY, shaftW * 0.98, galleryH - 2 * scale);

    // Gallery outer balustrade railing
    ctx.strokeStyle = roofFill;
    ctx.lineWidth = Math.max(1, 1.3 * scale);
    ctx.strokeRect(cx - galleryW * 0.5, shaftTopY - 8.5 * scale, galleryW, 5.5 * scale);

    // Upper cylindrical drum beneath the conical spire
    const drumW = shaftW * 0.86;
    const drumTopY = galleryTopY - drumH;
    ctx.fillStyle = stoneFill;
    ctx.fillRect(cx - drumW * 0.5, drumTopY, drumW, drumH + 1);
    ctx.fillStyle = shadowFill;
    ctx.fillRect(cx + drumW * 0.1, drumTopY, drumW * 0.4, drumH + 1);

    // 3. Iconic steep conical spire roof + finial
    const eavesW = shaftW * 1.06;
    ctx.fillStyle = roofFill;
    ctx.beginPath();
    ctx.moveTo(cx - eavesW * 0.5, drumTopY + 1);
    ctx.lineTo(cx, coneTopY);
    ctx.lineTo(cx + eavesW * 0.5, drumTopY + 1);
    ctx.closePath();
    ctx.fill();

    // Subtle shadowed right cone facet
    ctx.fillStyle = paletteRgba("graphite", isProminent ? 0.18 : 0.1);
    ctx.beginPath();
    ctx.moveTo(cx + eavesW * 0.08, drumTopY + 1);
    ctx.lineTo(cx, coneTopY);
    ctx.lineTo(cx + eavesW * 0.5, drumTopY + 1);
    ctx.closePath();
    ctx.fill();

    // Finial spire needle + small orb finial
    ctx.strokeStyle = roofFill;
    ctx.lineWidth = Math.max(1.2, 1.8 * scale);
    ctx.beginPath();
    ctx.moveTo(cx, coneTopY);
    ctx.lineTo(cx, coneTopY - 22 * scale);
    ctx.stroke();

    ctx.fillStyle = roofFill;
    ctx.fillRect(cx - 2.2 * scale, coneTopY - 12 * scale, 4.4 * scale, 3 * scale);

    // 4. Tiny warm-lit arched observation gallery & shaft windows
    const warmPulse = 0.74 + Math.sin(time * 1.1 + cx * 0.01) * 0.14;
    ctx.fillStyle = paletteRgba("cream", isProminent ? warmPulse : warmPulse * 0.65);

    // Arched observation gallery openings
    for (let i = -2; i <= 2; i++) {
      const wx = cx + i * 7.2 * scale;
      const wy = galleryTopY + 4 * scale;
      const ww = 3.8 * scale;
      const wh = 6.5 * scale;
      ctx.beginPath();
      ctx.arc(wx, wy + ww * 0.5, ww * 0.5, Math.PI, Math.PI * 2);
      ctx.lineTo(wx + ww * 0.5, wy + wh);
      ctx.lineTo(wx - ww * 0.5, wy + wh);
      ctx.closePath();
      ctx.fill();
    }

    // Arched stone shaft windows in 3 vertical tiers
    const tierOffsets = [0.14, 0.42, 0.74];
    for (let tIdx = 0; tIdx < tierOffsets.length; tIdx++) {
      const wy = shaftTopY + shaftH * tierOffsets[tIdx];
      const cols = tIdx === 1 ? [-1, 0, 1] : [-0.65, 0.65];
      for (let cIdx = 0; cIdx < cols.length; cIdx++) {
        const wx = cx + cols[cIdx] * 10.5 * scale;
        const ww = 4.2 * scale;
        const wh = 8.5 * scale;
        const lit = (tIdx + cIdx) % 2 === 0;
        ctx.fillStyle = lit
          ? paletteRgba("cream", isProminent ? warmPulse * 0.92 : warmPulse * 0.55)
          : paletteRgba("graphite", isProminent ? 0.34 : 0.2);
        ctx.beginPath();
        ctx.arc(wx, wy + ww * 0.5, ww * 0.5, Math.PI, Math.PI * 2);
        ctx.lineTo(wx + ww * 0.5, wy + wh);
        ctx.lineTo(wx - ww * 0.5, wy + wh);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // =========================================================================
  // LAYER 0: FAR MISTY HILLS & FAR VALLEY STRATIFIED FOG (0.08x - 0.14x)
  // =========================================================================

  private drawFarMistyHills(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    scrollX: number,
    scrollY: number,
    _time: number,
    vw: number,
    vh: number,
    waterY: number,
  ): void {
    const baseY = waterY + 6 - scrollY * 0.25;
    const offset = wrapMod(scrollX, HILL_SPAN);

    ctx.fillStyle =
      biome === "antenna-ridge" ? paletteRgba("taupe", 0.44) : paletteRgba("mist", 0.8);

    ctx.beginPath();
    ctx.moveTo(0, Math.min(vh, waterY + 24));
    const step = 40;
    for (let sx = 0; sx <= vw + step; sx += step) {
      const wx = sx + offset;
      const ridge =
        Math.sin((wx / HILL_SPAN) * Math.PI * 2) * 32 +
        Math.sin((wx / HILL_SPAN) * Math.PI * 6 + 1.1) * 15 +
        Math.cos((wx / HILL_SPAN) * Math.PI * 10) * 6;
      ctx.lineTo(sx, baseY - 56 - ridge);
    }
    ctx.lineTo(vw + step, Math.min(vh, waterY + 24));
    ctx.closePath();
    ctx.fill();
  }

  /**
   * Fog Depth Sheet 1: Far valley & Bosphorus shoreline marine fog behind skyline (zero circles).
   */
  private drawFarValleyFog(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
    waterY: number,
  ): void {
    const peakAlpha =
      biome === "rain-market"
        ? 0.42
        : biome === "antenna-ridge"
          ? 0.3
          : biome === "warm-window"
            ? 0.36
            : 0.32;

    this.drawStratifiedFogRibbon(ctx, vw, vh, {
      baseY: waterY - 8,
      thickness: Math.max(46, vh * 0.11),
      scrollX: cameraX * 0.14,
      time,
      driftSpeed: biome === "antenna-ridge" ? 18 : 7,
      windShear: 0.22,
      k1: 0.0031,
      k2: 0.0079,
      k3: 0.0155,
      s1: 0.26,
      s2: 0.48,
      s3: 0.31,
      ampTop: 12,
      ampBottom: 7,
      phaseOffset: 0.8,
      peakAlpha,
      colorToken: biome === "antenna-ridge" ? "mist" : "cream",
    });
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
    const veilAlpha = biome === "rain-market" ? 0.34 : biome === "antenna-ridge" ? 0.2 : 0.24;
    grad.addColorStop(0, paletteRgba("cream", 0));
    grad.addColorStop(0.55, paletteRgba("cream", veilAlpha));
    grad.addColorStop(1, paletteRgba("mist", veilAlpha * 0.45));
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
    overrideBaseY?: number,
  ): void {
    const baseY =
      overrideBaseY !== undefined
        ? overrideBaseY
        : depth === "far"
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

        // Building main body (far layer terminates cleanly at the Bosphorus far shoreline)
        const bodyExtraH = depth === "far" ? 4 : 160;
        ctx.fillStyle = fillColor;
        ctx.fillRect(bx, by, b.width, b.height + bodyExtraH);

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

    // Chimney + subtle tapering wavy spline smoke ribbon (zero circles!)
    if (b.hasChimney && depth !== "far") {
      const cx = bx + b.width * 0.22;
      ctx.fillStyle = fillColor;
      ctx.fillRect(cx - 5, by - 18, 10, 18);
      ctx.fillRect(cx - 7, by - 21, 14, 3);

      if (biome === "warm-window" || biome === "silent-rooftops") {
        this.drawSmokeCurl(ctx, cx, by - 22, time, b.seed, depth === "mid" ? 0.26 : 0.34);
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

  /**
   * Subtle chimney smoke rendered as a thin tapering wavy spline ribbon (ZERO circles!).
   */
  private drawSmokeCurl(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    seed: number,
    maxAlpha: number,
    height = 42,
    maxHalfWidth = 3.8,
  ): void {
    const segments = 6;
    const leftPts: Array<{ x: number; y: number }> = [];
    const rightPts: Array<{ x: number; y: number }> = [];
    const windDrift = 9 + seededUnit(seed, 5) * 8;

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const py = y - u * height;
      const sway =
        Math.sin(u * 4.8 - time * 1.65 + seed * 0.7) * (2.2 + u * 5.2) +
        Math.cos(u * 2.6 - time * 0.95 + seed) * (1.1 + u * 2.2) +
        u * u * windDrift;
      const px = x + sway;
      // Narrow at chimney mouth -> gently swells mid-plume -> tapers to a fine wisp
      const halfW = 1.1 + Math.sin(u * Math.PI) * maxHalfWidth * (1 - u * 0.25);
      leftPts.push({ x: px - halfW, y: py });
      rightPts.push({ x: px + halfW, y: py });
    }

    if (typeof ctx.createLinearGradient === "function") {
      const grad = ctx.createLinearGradient(x, y, x, y - height);
      grad.addColorStop(0, paletteRgba("cream", maxAlpha * 0.35));
      grad.addColorStop(0.4, paletteRgba("cream", maxAlpha));
      grad.addColorStop(0.8, paletteRgba("mist", maxAlpha * 0.48));
      grad.addColorStop(1, paletteRgba("mist", 0));
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = paletteRgba("cream", maxAlpha * 0.6);
    }

    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i < segments; i++) {
      const mx = (leftPts[i].x + leftPts[i + 1].x) * 0.5;
      const my = (leftPts[i].y + leftPts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(leftPts[i].x, leftPts[i].y, mx, my);
    }
    ctx.lineTo(leftPts[segments].x, leftPts[segments].y);
    ctx.lineTo(rightPts[segments].x, rightPts[segments].y);
    for (let i = segments - 1; i >= 1; i--) {
      const mx = (rightPts[i].x + rightPts[i - 1].x) * 0.5;
      const my = (rightPts[i].y + rightPts[i - 1].y) * 0.5;
      ctx.quadraticCurveTo(rightPts[i].x, rightPts[i].y, mx, my);
    }
    ctx.lineTo(rightPts[0].x, rightPts[0].y);
    ctx.closePath();
    ctx.fill();
  }

  // =========================================================================
  // FOG DEPTH SHEET 2: MID-GROUND STRATIFIED RIBBONS & ALLEY STEAM
  // =========================================================================

  private drawMidBiomeAtmosphere(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
    streetLevel: boolean,
  ): void {
    // 1. Mid drifting wispy fog ribbons weaving organically between mid & near rooftops
    const baseAlpha =
      biome === "rain-market"
        ? 0.28
        : biome === "antenna-ridge"
          ? 0.22
          : biome === "glass-greenhouse"
            ? 0.22
            : 0.18;
    const streetBoost = streetLevel ? 1.25 : 1.0;

    this.drawStratifiedFogRibbon(ctx, vw, vh, {
      baseY: vh * 0.68,
      thickness: Math.max(44, vh * 0.1),
      scrollX: cameraX * 0.36,
      time,
      driftSpeed: biome === "antenna-ridge" ? 26 : 11,
      windShear: 0.28,
      k1: 0.0041,
      k2: 0.0096,
      k3: 0.0195,
      s1: 0.38,
      s2: 0.66,
      s3: 0.42,
      ampTop: 14,
      ampBottom: 9,
      phaseOffset: 2.2,
      peakAlpha: Math.min(0.48, baseAlpha * streetBoost),
      colorToken: biome === "antenna-ridge" ? "mist" : "cream",
    });

    if (!this.mobilePerf) {
      this.drawStratifiedFogRibbon(ctx, vw, vh, {
        baseY: vh * 0.78,
        thickness: Math.max(52, vh * 0.12),
        scrollX: cameraX * 0.44,
        time,
        driftSpeed: biome === "antenna-ridge" ? 32 : 14.5,
        windShear: -0.24,
        k1: 0.0034,
        k2: 0.0082,
        k3: 0.0172,
        s1: 0.32,
        s2: 0.58,
        s3: 0.36,
        ampTop: 11,
        ampBottom: 8,
        phaseOffset: 5.1,
        peakAlpha: Math.min(0.46, baseAlpha * 0.85 * streetBoost),
        colorToken: "mist",
      });
    }

    // 2. Rain-market: rising bakery / hamam steam ribbons drifting upward from alleys (zero circles!)
    if (biome === "rain-market") {
      const plumeCount = 5;
      const span = vw + 260;
      for (let i = 0; i < plumeCount; i++) {
        const px = wrapMod(i * 255 - cameraX * 0.38, span) - 130;
        const steamH = vh * (0.24 + (i % 3) * 0.045);
        this.drawSmokeCurl(ctx, px, vh * 0.96, time * 0.7 + i * 0.9, 501 + i * 37, 0.22, steamH, 10);
      }

      // Extra high drifting Bosphorus marine fog veil in rain-market
      this.drawStratifiedFogRibbon(ctx, vw, vh, {
        baseY: vh * 0.54,
        thickness: Math.max(36, vh * 0.085),
        scrollX: cameraX * 0.28,
        time,
        driftSpeed: 13,
        windShear: 0.32,
        k1: 0.0048,
        k2: 0.0108,
        k3: 0.021,
        s1: 0.35,
        s2: 0.61,
        s3: 0.39,
        ampTop: 12,
        ampBottom: 8,
        phaseOffset: 3.7,
        peakAlpha: 0.24,
        colorToken: "cream",
      });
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
    const stride = this.mobilePerf ? 2 : 1;

    // Batch bright and taupe motes into just 2 GPU fill() calls instead of 34!
    ctx.fillStyle = paletteRgba("cream", isGreenhouse ? 0.72 : 0.52);
    ctx.beginPath();
    for (let i = 0; i < FLOATING_MOTES.length; i += stride) {
      const mote = FLOATING_MOTES[i];
      if (!mote.bright && !isGreenhouse) continue;
      const mx =
        wrapMod(mote.xFrac * spanX + time * mote.speedX - cameraX * mote.parallax, spanX) - 40;
      const my = wrapMod(
        mote.yFrac * vh +
          (isGreenhouse ? time * mote.speedY : 0) +
          Math.sin(time * mote.bobFreq + mote.phase) * mote.bobAmp,
        vh,
      );
      const radius = isGreenhouse ? mote.radius * 1.3 : mote.radius;
      ctx.moveTo(mx + radius, my);
      ctx.arc(mx, my, radius, 0, Math.PI * 2);
    }
    ctx.fill();

    if (!isGreenhouse) {
      ctx.fillStyle = paletteRgba("taupe", 0.42);
      ctx.beginPath();
      for (let i = 0; i < FLOATING_MOTES.length; i += stride) {
        const mote = FLOATING_MOTES[i];
        if (mote.bright) continue;
        const mx =
          wrapMod(mote.xFrac * spanX + time * mote.speedX - cameraX * mote.parallax, spanX) - 40;
        const my = wrapMod(
          mote.yFrac * vh + Math.sin(time * mote.bobFreq + mote.phase) * mote.bobAmp,
          vh,
        );
        ctx.moveTo(mx + mote.radius, my);
        ctx.arc(mx, my, mote.radius, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  // =========================================================================
  // FOG DEPTH SHEET 3: FOREGROUND ATMOSPHERE (ZERO CIRCULAR/ELLIPTICAL FOG!)
  // =========================================================================

  private drawAbyssMist(
    ctx: CanvasRenderingContext2D,
    biome: ChapterBiome,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
    intensityScale: number,
  ): void {
    const mistTop = vh * 0.74;
    const mistH = vh - mistTop;

    // 1. Gentle vertical atmospheric base haze rising from the rooftop abyss
    if (typeof ctx.createLinearGradient === "function") {
      const grad = ctx.createLinearGradient(0, mistTop, 0, vh);
      const bottomAlpha =
        (biome === "rain-market" ? 0.78 : biome === "antenna-ridge" ? 0.54 : 0.64) * intensityScale;
      grad.addColorStop(0, paletteRgba("cream", 0));
      grad.addColorStop(0.58, paletteRgba("mist", Math.min(1, bottomAlpha * 0.46)));
      grad.addColorStop(1, paletteRgba("cream", Math.min(1, bottomAlpha)));
      ctx.fillStyle = grad;
      ctx.fillRect(0, mistTop, vw, mistH);
    }

    // 2. Stratified drifting low marine fog sheet anchored softly to bottom edge (zero ellipses!)
    const sheetAlpha =
      (biome === "rain-market" ? 0.48 : biome === "antenna-ridge" ? 0.34 : 0.4) * intensityScale;
    this.drawStratifiedFogRibbon(ctx, vw, vh, {
      baseY: vh * 0.89,
      thickness: Math.max(48, vh * 0.14),
      scrollX: cameraX * 0.62,
      time,
      driftSpeed: biome === "antenna-ridge" ? 30 : 13,
      windShear: 0.25,
      k1: 0.0044,
      k2: 0.0102,
      k3: 0.0192,
      s1: 0.48,
      s2: 0.76,
      s3: 0.52,
      ampTop: 15,
      ampBottom: 0,
      phaseOffset: 1.3,
      peakAlpha: Math.min(0.85, sheetAlpha),
      bottomAlpha: Math.min(0.9, sheetAlpha * 1.12),
      colorToken: "cream",
      anchorToBottom: true,
    });

    // 3. Upper counter-shearing wispy crest ribbon skimming the rooftop abyss (desktop detail)
    if (!this.mobilePerf) {
      this.drawStratifiedFogRibbon(ctx, vw, vh, {
        baseY: vh * 0.86,
        thickness: Math.max(36, vh * 0.095),
        scrollX: cameraX * 0.74,
        time,
        driftSpeed: biome === "antenna-ridge" ? 38 : 19,
        windShear: -0.32,
        k1: 0.0052,
        k2: 0.0124,
        k3: 0.023,
        s1: 0.55,
        s2: 0.88,
        s3: 0.62,
        ampTop: 11,
        ampBottom: 7,
        phaseOffset: 4.6,
        peakAlpha: Math.min(0.65, sheetAlpha * 0.68),
        colorToken: "mist",
      });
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
    ctx.lineWidth = 1.15;
    ctx.globalAlpha = Math.max(0, Math.min(1, 0.28 * alphaScale));

    // Batch all rain streaks into a single GPU stroke() draw call instead of 42 separate strokes!
    const step = this.mobilePerf ? 2 : 1;
    ctx.beginPath();
    for (let i = 0; i < streaks.length; i += step) {
      const s = streaks[i];
      const sx = wrapMod(s.xFrac * spanX - scrollX + time * s.speed * slantX, spanX) - 110;
      const sy = wrapMod(s.yFrac * spanY + time * s.speed, spanY) - 60;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + s.length * slantX, sy + s.length);
    }
    ctx.stroke();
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

  /**
   * Drifting Bosphorus coastal marine fog ribbons in rain-market foreground (zero ellipses!).
   */
  private drawCoastalForegroundMist(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    time: number,
    vw: number,
    vh: number,
  ): void {
    this.drawStratifiedFogRibbon(ctx, vw, vh, {
      baseY: vh * 0.42,
      thickness: Math.max(34, vh * 0.075),
      scrollX: cameraX * 0.72,
      time,
      driftSpeed: 24,
      windShear: 0.3,
      k1: 0.0049,
      k2: 0.0114,
      k3: 0.022,
      s1: 0.52,
      s2: 0.84,
      s3: 0.58,
      ampTop: 11,
      ampBottom: 8,
      phaseOffset: 2.9,
      peakAlpha: 0.14,
      colorToken: "cream",
    });

    this.drawStratifiedFogRibbon(ctx, vw, vh, {
      baseY: vh * 0.66,
      thickness: Math.max(40, vh * 0.09),
      scrollX: cameraX * 0.84,
      time,
      driftSpeed: 31,
      windShear: -0.26,
      k1: 0.0042,
      k2: 0.0098,
      k3: 0.0188,
      s1: 0.46,
      s2: 0.72,
      s3: 0.49,
      ampTop: 13,
      ampBottom: 9,
      phaseOffset: 5.8,
      peakAlpha: 0.16,
      colorToken: "mist",
    });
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
    this.drawSmokeCurl(ctx, x, y - 26, time, seed, 0.34, 46, 4.2);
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
