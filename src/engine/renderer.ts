import { PALETTE, paletteRgba } from "./palette";
import { getCatDimensions, getWeightTier } from "./physics";
import type { CatEntity, Checkpoint, Collectible, Particle, Platform } from "./types";

export interface RenderWindZone {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  forceX: number;
  forceY: number;
}

export interface RenderWorldState {
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  time: number;
  cats: CatEntity[];
  platforms: Platform[];
  collectibles: Collectible[];
  checkpoints: Checkpoint[];
  particles: Particle[];
  goalX?: number;
  goalY?: number;
  windZones?: readonly RenderWindZone[];
}

type WindowRhythm = "none" | "grid" | "slit" | "framed";
type RoofAccent = "none" | "tower" | "antenna" | "stepped" | "chimney";

interface BuildingSilhouette {
  x: number;
  width: number;
  height: number;
  accent: RoofAccent;
  windowRhythm: WindowRhythm;
  seed: number;
}

interface DustMote {
  xFrac: number;
  yFrac: number;
  radius: number;
  speedX: number;
  bobAmp: number;
  bobFreq: number;
  phase: number;
  parallax: number;
  bright: boolean;
}

interface BreakVisualState {
  startTime: number;
  initialTimer: number;
  lastSeenTimer: number;
  externallyTicking: boolean;
}

const FAR_SPAN = 1320;
const MID_SPAN = 1280;
const NEAR_SPAN = 1360;

const FAR_BUILDINGS: readonly BuildingSilhouette[] = [
  { x: 0, width: 96, height: 215, accent: "tower", windowRhythm: "none", seed: 11 },
  { x: 114, width: 138, height: 285, accent: "stepped", windowRhythm: "slit", seed: 23 },
  { x: 268, width: 88, height: 175, accent: "antenna", windowRhythm: "none", seed: 37 },
  { x: 376, width: 162, height: 325, accent: "tower", windowRhythm: "slit", seed: 41 },
  { x: 558, width: 112, height: 220, accent: "none", windowRhythm: "none", seed: 53 },
  { x: 690, width: 148, height: 295, accent: "antenna", windowRhythm: "slit", seed: 67 },
  { x: 858, width: 102, height: 190, accent: "stepped", windowRhythm: "none", seed: 79 },
  { x: 980, width: 166, height: 265, accent: "tower", windowRhythm: "slit", seed: 89 },
  { x: 1168, width: 126, height: 230, accent: "chimney", windowRhythm: "none", seed: 97 },
];

const MID_BUILDINGS: readonly BuildingSilhouette[] = [
  { x: 0, width: 146, height: 215, accent: "chimney", windowRhythm: "grid", seed: 103 },
  { x: 168, width: 114, height: 270, accent: "antenna", windowRhythm: "slit", seed: 113 },
  { x: 304, width: 166, height: 185, accent: "stepped", windowRhythm: "framed", seed: 127 },
  { x: 494, width: 134, height: 292, accent: "tower", windowRhythm: "grid", seed: 137 },
  { x: 652, width: 152, height: 228, accent: "none", windowRhythm: "framed", seed: 149 },
  { x: 828, width: 122, height: 256, accent: "antenna", windowRhythm: "slit", seed: 163 },
  { x: 974, width: 154, height: 204, accent: "tower", windowRhythm: "grid", seed: 179 },
  { x: 1148, width: 112, height: 240, accent: "chimney", windowRhythm: "none", seed: 191 },
];

const NEAR_BG_BUILDINGS: readonly BuildingSilhouette[] = [
  { x: 16, width: 128, height: 126, accent: "chimney", windowRhythm: "framed", seed: 211 },
  { x: 196, width: 96, height: 156, accent: "antenna", windowRhythm: "slit", seed: 223 },
  { x: 364, width: 148, height: 114, accent: "none", windowRhythm: "grid", seed: 239 },
  { x: 568, width: 112, height: 164, accent: "tower", windowRhythm: "framed", seed: 251 },
  { x: 748, width: 138, height: 122, accent: "stepped", windowRhythm: "slit", seed: 269 },
  { x: 944, width: 104, height: 148, accent: "antenna", windowRhythm: "grid", seed: 281 },
  { x: 1112, width: 156, height: 118, accent: "chimney", windowRhythm: "framed", seed: 293 },
];

const DUST_MOTES: readonly DustMote[] = Array.from({ length: 30 }, (_, i) => {
  const h1 = fract(Math.sin((i + 1) * 127.1) * 43758.5453);
  const h2 = fract(Math.sin((i + 1) * 269.5) * 24634.6345);
  const h3 = fract(Math.sin((i + 1) * 419.2) * 19283.7465);
  return {
    xFrac: h1,
    yFrac: 0.08 + h2 * 0.78,
    radius: 1.1 + h3 * 2.1,
    speedX: 5 + h1 * 11,
    bobAmp: 6 + h2 * 14,
    bobFreq: 0.55 + h3 * 0.9,
    phase: h1 * Math.PI * 2,
    parallax: 0.14 + h3 * 0.34,
    bright: i % 3 === 0,
  };
});

function fract(v: number): number {
  return v - Math.floor(v);
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly breakVisuals = new Map<string, BreakVisualState>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context could not be initialized.");
    }
    this.ctx = ctx;
  }

  public resize(): { width: number; height: number } {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  public render(world: RenderWorldState): void {
    const ctx = this.ctx;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // 1. Warm cream paper sky with subtle atmospheric depth band
    ctx.fillStyle = PALETTE.cream;
    ctx.fillRect(0, 0, vw, vh);
    this.drawSkyBackdrop(world.cameraX, world.time, vw, vh);

    // 2. Three-layer monochrome Bauhaus parallax skyline (FAR -> MID -> NEAR-BG)
    this.drawSkylineLayer(
      FAR_BUILDINGS,
      world.cameraX * 0.11,
      world.cameraY * 0.05,
      vw,
      vh,
      PALETTE.mist,
      FAR_SPAN,
      "far",
      world.time,
    );
    this.drawSkylineLayer(
      MID_BUILDINGS,
      world.cameraX * 0.27,
      world.cameraY * 0.11,
      vw,
      vh,
      PALETTE.taupe,
      MID_SPAN,
      "mid",
      world.time,
    );
    this.drawSkylineLayer(
      NEAR_BG_BUILDINGS,
      world.cameraX * 0.48,
      world.cameraY * 0.18,
      vw,
      vh,
      PALETTE.slate,
      NEAR_SPAN,
      "near",
      world.time,
    );

    // 3. Background drifting warm paper dust motes
    this.drawDustMotes(world.cameraX, world.time, vw, vh);

    // 4. World-space camera transform
    ctx.save();
    const baseOffsetY = vh * 0.62 - 420;
    const worldOffsetX = Math.round(-world.cameraX + world.shakeX);
    const worldOffsetY = Math.round(-world.cameraY + baseOffsetY + world.shakeY);
    ctx.translate(worldOffsetX, worldOffsetY);

    // Optional wind zones (graceful monochrome gust ribbons if provided)
    if (world.windZones && world.windZones.length > 0) {
      for (const wz of world.windZones) {
        if (wz.x + wz.width < world.cameraX - 140 || wz.x > world.cameraX + vw + 140) continue;
        this.drawWindZone(wz, world.time);
      }
    }

    // Platforms / rooftops (including crumbling glass fade/crack animations)
    for (const p of world.platforms) {
      if (!p.broken && this.breakVisuals.has(p.id)) {
        this.breakVisuals.delete(p.id);
      }
      if (p.x + p.width < world.cameraX - 200 || p.x > world.cameraX + vw + 200) continue;
      if (p.broken) {
        this.drawBrokenPlatform(p, world.time);
        continue;
      }
      this.drawPlatform(p, world.time);
    }

    // Checkpoints (warm rooftop lanterns with concentric glow halos)
    for (const cp of world.checkpoints) {
      if (cp.x < world.cameraX - 120 || cp.x > world.cameraX + vw + 120) continue;
      this.drawCheckpoint(cp, world.time);
    }

    // Story chapter goal (Lit Attic Window)
    if (world.goalX !== undefined && world.goalY !== undefined) {
      this.drawGoalWindow(world.goalX, world.goalY, world.time);
    }

    // Collectibles (kibble & cat cans)
    for (const item of world.collectibles) {
      if (item.collected) continue;
      if (item.x < world.cameraX - 90 || item.x > world.cameraX + vw + 90) continue;
      this.drawCollectible(item, world.time);
    }

    // Particles
    for (const pt of world.particles) {
      const alpha = Math.max(0, Math.min(1, pt.life / Math.max(0.001, pt.maxLife)));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Cats (P2 behind P1 so Mino stays crisp)
    const orderedCats = [...world.cats].sort((a, b) => (a.id === "p2" ? -1 : b.id === "p2" ? 1 : 0));
    for (const cat of orderedCats) {
      this.drawCat(cat, world.cats.length > 1, world.time);
    }

    ctx.restore();

    // 5. Subtle warm monochrome paper edge vignette
    this.drawEdgeVignette(vw, vh);

    // 6. Clean minimalist monochrome edge indicator for near/off-screen partner cat in 2P co-op
    if (world.cats.length > 1) {
      this.drawOffscreenCatIndicators(world.cats, worldOffsetX, worldOffsetY, vw, vh, world.time);
    }
  }

  private drawSkyBackdrop(cameraX: number, time: number, vw: number, vh: number): void {
    const ctx = this.ctx;

    // Gentle paper tone horizon band near lower half
    const horizonGrad = ctx.createLinearGradient(0, vh * 0.25, 0, vh);
    horizonGrad.addColorStop(0, paletteRgba("cream", 0));
    horizonGrad.addColorStop(0.72, paletteRgba("mist", 0.28));
    horizonGrad.addColorStop(1, paletteRgba("taupe", 0.22));
    ctx.fillStyle = horizonGrad;
    ctx.fillRect(0, vh * 0.25, vw, vh * 0.75);

    // Serene minimalist pale paper moon disc drifting smoothly at ultra-slow parallax
    const moonTrack = vw + 240;
    const moonOffset = (((cameraX * 0.018 + vw * 0.24 + 120) % moonTrack) + moonTrack) % moonTrack;
    const moonX = vw + 120 - moonOffset;
    const moonY = Math.max(76, vh * 0.19);
    const moonR = Math.min(34, Math.max(22, vw * 0.024));
    const haloPulse = 1 + Math.sin(time * 0.9) * 0.03;

    ctx.save();
    ctx.fillStyle = paletteRgba("mist", 0.55);
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 1.48 * haloPulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = paletteRgba("taupe", 0.65);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle monochrome crescent shadow cutout
    ctx.fillStyle = paletteRgba("mist", 0.72);
    ctx.beginPath();
    ctx.arc(moonX + moonR * 0.34, moonY - moonR * 0.12, moonR * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSkylineLayer(
    buildings: readonly BuildingSilhouette[],
    scrollX: number,
    scrollY: number,
    vw: number,
    vh: number,
    color: string,
    span: number,
    layer: "far" | "mid" | "near",
    time: number,
  ): void {
    const ctx = this.ctx;
    const offset = ((scrollX % span) + span) % span;
    const startTile = -span;
    const endTile = vw + span;
    const verticalShift = Math.max(-40, Math.min(40, -scrollY));
    const heightScale = Math.max(0.75, Math.min(1.15, vh / 720));

    ctx.save();
    if (layer === "near") {
      // Keep NEAR-BG subtle so foreground graphite rooftops & cats stay crisp
      ctx.globalAlpha = 0.34;
    }

    for (let tile = startTile; tile <= endTile; tile += span) {
      for (const b of buildings) {
        const bx = tile + b.x - offset;
        if (bx + b.width < -40 || bx > vw + 40) continue;

        const bh = Math.round(b.height * heightScale);
        const by = vh - bh + verticalShift;

        ctx.fillStyle = color;
        ctx.fillRect(bx, by, b.width, bh + 60);

        // Stepped penthouse crown
        if (b.accent === "stepped") {
          const pw = Math.round(b.width * 0.56);
          const ph = 18;
          ctx.fillRect(bx + (b.width - pw) * 0.5, by - ph, pw, ph);
          ctx.fillRect(bx + (b.width - pw * 0.55) * 0.5, by - ph - 10, pw * 0.55, 10);
        } else if (b.accent === "tower") {
          this.drawSkylineWaterTower(bx + b.width * 0.52, by, layer === "far" ? 0.85 : 1, color);
        } else if (b.accent === "antenna") {
          this.drawSkylineAntenna(bx + b.width * 0.62, by, layer === "far" ? 42 : 54, color, time, b.seed);
        } else if (b.accent === "chimney") {
          ctx.fillRect(bx + b.width * 0.22, by - 22, 12, 22);
          ctx.fillRect(bx + b.width * 0.22 - 2, by - 25, 16, 4);
        }

        // Architectural window rhythms
        if (b.windowRhythm !== "none") {
          this.drawSkylineWindows(bx, by, b.width, bh, b.windowRhythm, layer, b.seed);
        }
      }
    }

    ctx.restore();
  }

  private drawSkylineWaterTower(cx: number, roofY: number, scale: number, color: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, roofY);
    ctx.scale(scale, scale);

    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;

    // Legs + cross-bracing
    ctx.fillRect(-13, -15, 3.5, 15);
    ctx.fillRect(9.5, -15, 3.5, 15);
    ctx.beginPath();
    ctx.moveTo(-11, -14);
    ctx.lineTo(11, -2);
    ctx.moveTo(11, -14);
    ctx.lineTo(-11, -2);
    ctx.stroke();

    // Tank drum + conical cap + finial
    ctx.fillRect(-17, -40, 34, 25);
    ctx.beginPath();
    ctx.moveTo(-20, -40);
    ctx.lineTo(0, -54);
    ctx.lineTo(20, -40);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-1, -60, 2, 7);

    ctx.restore();
  }

  private drawSkylineAntenna(
    cx: number,
    roofY: number,
    height: number,
    color: string,
    time: number,
    seed: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;

    // Tapered mast base
    ctx.fillRect(cx - 5, roofY - 8, 10, 8);
    ctx.beginPath();
    ctx.moveTo(cx, roofY - 8);
    ctx.lineTo(cx, roofY - height);
    // Horizontal dipole crossbars
    ctx.moveTo(cx - 10, roofY - height * 0.62);
    ctx.lineTo(cx + 10, roofY - height * 0.62);
    ctx.moveTo(cx - 7, roofY - height * 0.82);
    ctx.lineTo(cx + 7, roofY - height * 0.82);
    ctx.stroke();

    // Subtle pulsing minimalist signal ring at antenna tip
    const pulse = 0.35 + 0.35 * Math.sin(time * 2.1 + seed);
    ctx.beginPath();
    ctx.arc(cx, roofY - height, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = paletteRgba("slate", pulse * 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, roofY - height, 4.5 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawSkylineWindows(
    bx: number,
    by: number,
    bw: number,
    bh: number,
    rhythm: WindowRhythm,
    layer: "far" | "mid" | "near",
    seed: number,
  ): void {
    const ctx = this.ctx;
    const paneColor = layer === "far" ? PALETTE.cream : layer === "mid" ? PALETTE.cream : PALETTE.mist;
    const frameColor = layer === "mid" ? paletteRgba("slate", 0.32) : paletteRgba("ink", 0.3);

    if (rhythm === "slit") {
      ctx.fillStyle = paneColor;
      const cols = Math.max(2, Math.floor((bw - 26) / 18));
      const startX = bx + (bw - (cols - 1) * 18 - 4) * 0.5;
      const rows = Math.max(2, Math.floor((bh - 42) / 36));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if ((seed + r * 5 + c * 3) % 7 === 0) continue;
          ctx.fillRect(startX + c * 18, by + 18 + r * 34, 4, 22);
        }
      }
      return;
    }

    if (rhythm === "grid") {
      const cols = Math.max(2, Math.floor((bw - 24) / 21));
      const rows = Math.max(2, Math.floor((bh - 42) / 24));
      const startX = bx + (bw - (cols - 1) * 20 - 10) * 0.5;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const skip = (seed + r * 7 + c * 11) % 6 === 0;
          ctx.fillStyle = skip ? frameColor : paneColor;
          ctx.fillRect(startX + c * 20, by + 16 + r * 22, 10, 12);
        }
      }
      return;
    }

    // "framed": Bauhaus dark-framed architectural window bays
    const bays = Math.max(2, Math.floor((bw - 28) / 30));
    const bayW = 20;
    const gap = Math.max(8, Math.floor((bw - 24 - bays * bayW) / Math.max(1, bays - 1)));
    const startX = bx + 12;
    const rows = Math.max(2, Math.floor((bh - 36) / 28));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < bays; c++) {
        const wx = startX + c * (bayW + gap);
        const wy = by + 16 + r * 26;
        if (wx + bayW > bx + bw - 8) continue;
        ctx.fillStyle = frameColor;
        ctx.fillRect(wx, wy, bayW, 16);
        ctx.fillStyle = paneColor;
        ctx.fillRect(wx + 2, wy + 2, bayW - 4, 11);
      }
    }
  }

  private drawDustMotes(cameraX: number, time: number, vw: number, vh: number): void {
    const ctx = this.ctx;
    ctx.save();
    for (const m of DUST_MOTES) {
      const spanX = vw + 120;
      const rawX = m.xFrac * spanX + time * m.speedX - cameraX * m.parallax;
      const x = (((rawX % spanX) + spanX) % spanX) - 60;
      const y = m.yFrac * vh + Math.sin(time * m.bobFreq + m.phase) * m.bobAmp;
      const twinkle = 0.3 + 0.45 * (0.5 + 0.5 * Math.sin(time * (m.bobFreq * 1.4) + m.phase));

      ctx.fillStyle = m.bright
        ? paletteRgba("cream", twinkle * 0.72)
        : paletteRgba("taupe", twinkle * 0.52);
      ctx.beginPath();
      ctx.arc(x, y, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWindZone(wz: RenderWindZone, time: number): void {
    const ctx = this.ctx;
    const dirX = wz.forceX === 0 && wz.forceY === 0 ? 1 : wz.forceX;
    const dirY = wz.forceY;
    const mag = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / mag;
    const ny = dirY / mag;

    ctx.save();
    ctx.beginPath();
    ctx.rect(wz.x, wz.y, wz.width, wz.height);
    ctx.clip();

    // Very soft atmospheric tint
    ctx.fillStyle = paletteRgba("mist", 0.18);
    ctx.fillRect(wz.x, wz.y, wz.width, wz.height);

    // Minimalist flowing monochrome wind ribbons
    const streamCount = Math.max(4, Math.min(12, Math.floor((wz.width + wz.height) / 95)));
    ctx.strokeStyle = paletteRgba("slate", 0.45);
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";

    for (let i = 0; i < streamCount; i++) {
      const t = fract(time * 0.75 + i * 0.27);
      const lane = (i + 0.5) / streamCount;
      const baseX = wz.x + (Math.abs(nx) >= Math.abs(ny) ? t * (wz.width + 90) - 45 : lane * wz.width);
      const baseY = wz.y + (Math.abs(ny) > Math.abs(nx) ? (1 - t) * (wz.height + 90) - 45 : lane * wz.height);
      const len = 32 + (i % 3) * 14;
      const sway = Math.sin(time * 4 + i * 1.7) * 5;

      ctx.globalAlpha = Math.sin(t * Math.PI) * 0.7;
      ctx.beginPath();
      ctx.moveTo(baseX - nx * len * 0.5, baseY - ny * len * 0.5);
      ctx.quadraticCurveTo(
        baseX - ny * sway,
        baseY + nx * sway,
        baseX + nx * len * 0.5,
        baseY + ny * len * 0.5,
      );
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBrokenPlatform(p: Platform, time: number): void {
    const rawTimer = p.breakTimer ?? 0;
    if (rawTimer <= 0) {
      // Leave tiny subtle broken frame stubs on outer edges so gap reads clearly
      if (p.kind === "fragile") {
        this.drawBrokenSkylightStubs(p);
      }
      return;
    }

    let state = this.breakVisuals.get(p.id);
    if (!state) {
      state = {
        startTime: time,
        initialTimer: rawTimer,
        lastSeenTimer: rawTimer,
        externallyTicking: false,
      };
      this.breakVisuals.set(p.id, state);
    } else if (Math.abs(rawTimer - state.lastSeenTimer) > 0.0001) {
      state.externallyTicking = true;
      state.lastSeenTimer = rawTimer;
    }

    const duration = Math.max(0.25, state.initialTimer);
    const progress = state.externallyTicking
      ? 1 - Math.max(0, Math.min(1, rawTimer / duration))
      : Math.max(0, Math.min(1, (time - state.startTime) / duration));

    this.drawBrokenSkylightStubs(p);
    if (progress >= 1) return;

    const ctx = this.ctx;
    const alpha = Math.max(0, 1 - progress * progress);
    const shardCount = Math.max(4, Math.min(8, Math.floor(p.width / 22)));
    const shardW = p.width / shardCount;
    const seed = hashString(p.id);

    ctx.save();
    for (let i = 0; i < shardCount; i++) {
      const h = ((seed >> (i % 16)) & 0xff) / 255;
      const spread = (i / Math.max(1, shardCount - 1) - 0.5) * 2;
      const cx = p.x + (i + 0.5) * shardW + spread * progress * 24;
      const cy = p.y + p.height * 0.5 + progress * progress * (88 + h * 54);
      const rot = spread * progress * (1.2 + h * 1.1);
      const sw = shardW * (0.72 + h * 0.25);
      const sh = p.height * (0.7 + (1 - h) * 0.35);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;

      // Translucent crumbling glass shard polygon
      ctx.fillStyle = i % 2 === 0 ? PALETTE.mist : PALETTE.taupe;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-sw * 0.5, -sh * 0.45);
      ctx.lineTo(sw * 0.48, -sh * 0.35);
      ctx.lineTo(sw * 0.36, sh * 0.5);
      ctx.lineTo(-sw * 0.42, sh * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner crack glint
      ctx.strokeStyle = PALETTE.cream;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-sw * 0.25, -sh * 0.2);
      ctx.lineTo(sw * 0.2, sh * 0.18);
      ctx.stroke();
      ctx.restore();
    }

    // Crisp fading crack flash along original seam
    if (progress < 0.38) {
      ctx.globalAlpha = (1 - progress / 0.38) * 0.65;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + 8, p.y + p.height * 0.5);
      ctx.lineTo(p.x + p.width * 0.35, p.y + 3);
      ctx.lineTo(p.x + p.width * 0.64, p.y + p.height - 3);
      ctx.lineTo(p.x + p.width - 8, p.y + p.height * 0.4);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBrokenSkylightStubs(p: Platform): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = PALETTE.graphite;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    // Left jagged stub
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 12, p.y);
    ctx.lineTo(p.x + 7, p.y + p.height * 0.55);
    ctx.lineTo(p.x + 10, p.y + p.height);
    ctx.lineTo(p.x, p.y + p.height);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right jagged stub
    ctx.beginPath();
    ctx.moveTo(p.x + p.width, p.y);
    ctx.lineTo(p.x + p.width - 12, p.y);
    ctx.lineTo(p.x + p.width - 6, p.y + p.height * 0.48);
    ctx.lineTo(p.x + p.width - 11, p.y + p.height);
    ctx.lineTo(p.x + p.width, p.y + p.height);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawPlatform(p: Platform, time: number): void {
    const ctx = this.ctx;
    const kind = p.kind as string;

    if (kind === "fragile") {
      this.drawFragileSkylight(p, time);
      return;
    }

    if (kind === "bridge") {
      this.drawCatwalkBridge(p);
      return;
    }

    if (kind === "ledge") {
      this.drawCantileverLedge(p);
      return;
    }

    // Future-compatible mechanics-gamepad kinds (zero conflict with current types.ts)
    if (kind === "awning") {
      this.drawMarketAwning(p);
      return;
    }

    if (kind === "lift") {
      this.drawCounterweightLift(p);
      return;
    }

    // Main architectural rooftop block
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(p.x, p.y, p.width, p.height);

    // Subtle side edge highlight & architectural trim bands
    ctx.fillStyle = paletteRgba("ink", 0.24);
    ctx.fillRect(p.x, p.y + 10, p.width, 6);
    ctx.fillStyle = paletteRgba("slate", 0.25);
    ctx.fillRect(p.x + 4, p.y + 10, 2, p.height - 10);
    ctx.fillRect(p.x + p.width - 6, p.y + 10, 2, p.height - 10);

    // Top ink cornice lip with crisp double-step profile
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(p.x - 5, p.y, p.width + 10, 9);
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(p.x - 2, p.y + 9, p.width + 4, 3);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x - 5, p.y + 9);
    ctx.lineTo(p.x + p.width + 5, p.y + 9);
    ctx.stroke();

    // Deterministic rooftop architectural props (AC units / vents / chimneys)
    this.drawRooftopDetails(p, time);

    // Optional foreground rooftop water tower (uses existing Platform.hasWaterTower field!)
    if (p.hasWaterTower) {
      this.drawForegroundWaterTower(p.x + p.width - 56, p.y);
    }

    // Optional rooftop safety railing (crisp Bauhaus double-rail + stanchions)
    if (p.hasRailing) {
      ctx.save();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + 8, p.y - 17);
      ctx.lineTo(p.x + p.width - 8, p.y - 17);
      ctx.stroke();

      // Secondary slim mid-rail
      ctx.strokeStyle = paletteRgba("ink", 0.62);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x + 8, p.y - 9);
      ctx.lineTo(p.x + p.width - 8, p.y - 9);
      ctx.stroke();

      // Vertical posts + baseplates
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let rx = p.x + 12; rx < p.x + p.width - 8; rx += 26) {
        ctx.moveTo(rx, p.y - 17);
        ctx.lineTo(rx, p.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Optional vertical signage panel (concept-sheet billboard with steel brackets)
    if (p.signText) {
      const sw = 36;
      const sh = Math.max(96, 28 + p.signText.length * 19);
      const sx = p.x + 22;
      const sy = p.y - sh;

      ctx.save();
      // Mounting steel legs
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx + 6, p.y);
      ctx.lineTo(sx + 6, sy + sh - 2);
      ctx.moveTo(sx + sw - 6, p.y);
      ctx.lineTo(sx + sw - 6, sy + sh - 2);
      // Diagonal wind brace
      ctx.lineWidth = 1.6;
      ctx.moveTo(sx + sw, sy + sh * 0.55);
      ctx.lineTo(sx + sw + 14, p.y);
      ctx.stroke();

      // Billboard body
      ctx.fillStyle = PALETTE.cream;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeRect(sx, sy, sw, sh);

      // Subtle inner Bauhaus hairline frame
      ctx.strokeStyle = PALETTE.taupe;
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 3.5, sy + 3.5, sw - 7, sh - 7);

      ctx.fillStyle = PALETTE.ink;
      ctx.font = "800 13px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const chars = p.signText.split("");
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, sx + sw / 2, sy + 20 + idx * 19);
      });
      ctx.restore();
    }

    // Minimalist building facade windows with subtle sill & cozy occasional warm-lit panes
    const hash = hashString(`${p.id}:${Math.round(p.x)}`);
    const cols = p.windowCols ?? Math.min(6, Math.max(2, Math.floor((p.width - 40) / 36)));
    const rows = p.windowRows ?? 4;
    const strideX = Math.min(34, Math.max(26, Math.floor((p.width - 36) / Math.max(1, cols))));
    const startX = p.x + Math.floor((p.width - ((cols - 1) * strideX + 16)) * 0.5);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = startX + c * strideX;
        const wy = p.y + 28 + r * 36;
        if (wx + 16 > p.x + p.width - 12 || wy + 20 > p.y + p.height - 10) continue;

        const wHash = (hash + r * 31 + c * 17) % 13;
        const isWarmLit = wHash === 0 || wHash === 5;
        const isDimmed = wHash === 2 || wHash === 9;

        // Recessed frame
        ctx.fillStyle = PALETTE.ink;
        ctx.fillRect(wx - 1, wy - 1, 18, 22);

        // Glass pane
        ctx.fillStyle = isWarmLit ? PALETTE.cream : isDimmed ? PALETTE.slate : PALETTE.mist;
        ctx.fillRect(wx, wy, 16, 20);

        // Minimalist window mullion crossbar
        ctx.fillStyle = paletteRgba("graphite", 0.55);
        ctx.fillRect(wx, wy + 9, 16, 1.5);

        // Tiny architectural window sill
        ctx.fillStyle = PALETTE.ink;
        ctx.fillRect(wx - 2.5, wy + 20, 21, 2.5);
      }
    }
  }

  private drawFragileSkylight(p: Platform, time: number): void {
    const ctx = this.ctx;
    ctx.save();

    // Base translucent monochrome skylight glass
    ctx.fillStyle = PALETTE.mist;
    ctx.fillRect(p.x, p.y, p.width, p.height);

    // Recessed slate glass tint
    ctx.fillStyle = paletteRgba("slate", 0.42);
    ctx.fillRect(p.x + 2, p.y + 2, p.width - 4, p.height - 4);

    // Subtle animated diagonal glass shimmer
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x + 2, p.y + 2, p.width - 4, p.height - 4);
    ctx.clip();

    const sweep = fract(time * 0.38 + p.x * 0.002);
    const shimmerX = p.x - 40 + sweep * (p.width + 80);
    const shimmerGrad = ctx.createLinearGradient(shimmerX - 24, p.y, shimmerX + 24, p.y + p.height);
    shimmerGrad.addColorStop(0, paletteRgba("cream", 0));
    shimmerGrad.addColorStop(0.5, paletteRgba("cream", 0.62));
    shimmerGrad.addColorStop(1, paletteRgba("cream", 0));
    ctx.fillStyle = shimmerGrad;
    ctx.beginPath();
    ctx.moveTo(shimmerX - 18, p.y);
    ctx.lineTo(shimmerX + 12, p.y);
    ctx.lineTo(shimmerX - 4, p.y + p.height);
    ctx.lineTo(shimmerX - 34, p.y + p.height);
    ctx.closePath();
    ctx.fill();

    // Static diagonal Bauhaus glass reflection ticks
    ctx.strokeStyle = paletteRgba("cream", 0.55);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x + 14, p.y + p.height - 3);
    ctx.lineTo(p.x + 24, p.y + 3);
    ctx.moveTo(p.x + p.width - 28, p.y + p.height - 3);
    ctx.lineTo(p.x + p.width - 18, p.y + 3);
    ctx.stroke();
    ctx.restore();

    // Iron skylight muntin frame
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 1, p.y + 1, p.width - 2, p.height - 2);
    ctx.strokeStyle = paletteRgba("ink", 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(p.x + p.width * 0.5, p.y + 1);
    ctx.lineTo(p.x + p.width * 0.5, p.y + p.height - 1);
    ctx.stroke();

    // Crisp branching crack veins indicating heavy cat can smash through
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(p.x + p.width * 0.24, p.y + 1);
    ctx.lineTo(p.x + p.width * 0.36, p.y + p.height * 0.52);
    ctx.lineTo(p.x + p.width * 0.29, p.y + p.height - 1);
    ctx.moveTo(p.x + p.width * 0.36, p.y + p.height * 0.52);
    ctx.lineTo(p.x + p.width * 0.46, p.y + p.height * 0.68);

    ctx.moveTo(p.x + p.width * 0.68, p.y + 1);
    ctx.lineTo(p.x + p.width * 0.59, p.y + p.height * 0.58);
    ctx.lineTo(p.x + p.width * 0.73, p.y + p.height - 1);
    ctx.moveTo(p.x + p.width * 0.59, p.y + p.height * 0.58);
    ctx.lineTo(p.x + p.width * 0.52, p.y + p.height * 0.36);
    ctx.stroke();

    ctx.restore();
  }

  private drawCatwalkBridge(p: Platform): void {
    const ctx = this.ctx;
    ctx.save();

    // Main girder body
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(p.x, p.y, p.width, p.height);

    // Top deck lip & bottom flange
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(p.x - 2, p.y, p.width + 4, 4);
    ctx.fillRect(p.x, p.y + p.height - 3, p.width, 3);

    // Bauhaus diagonal truss cutouts inside catwalk
    if (p.height >= 12) {
      ctx.strokeStyle = PALETTE.mist;
      ctx.lineWidth = 1.4;
      const step = 18;
      ctx.beginPath();
      for (let x = p.x + 6; x < p.x + p.width - step; x += step) {
        ctx.moveTo(x, p.y + p.height - 4);
        ctx.lineTo(x + step * 0.5, p.y + 5);
        ctx.lineTo(x + step, p.y + p.height - 4);
      }
      ctx.stroke();
    }

    // End mounting bolts
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(p.x - 3, p.y + 2, 4, p.height);
    ctx.fillRect(p.x + p.width - 1, p.y + 2, 4, p.height);

    ctx.restore();
  }

  private drawCantileverLedge(p: Platform): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(p.x, p.y, p.width, p.height);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(p.x - 2, p.y, p.width + 4, 5);
    // Underside support brackets
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + 10, p.y + p.height);
    ctx.lineTo(p.x + 10, p.y + p.height + 12);
    ctx.lineTo(p.x + 24, p.y + p.height);
    ctx.moveTo(p.x + p.width - 10, p.y + p.height);
    ctx.lineTo(p.x + p.width - 10, p.y + p.height + 12);
    ctx.lineTo(p.x + p.width - 24, p.y + p.height);
    ctx.stroke();
    ctx.restore();
  }

  private drawMarketAwning(p: Platform): void {
    const ctx = this.ctx;
    ctx.save();
    const stripeW = 18;
    const count = Math.max(2, Math.ceil(p.width / stripeW));
    const actualW = p.width / count;

    for (let i = 0; i < count; i++) {
      const sx = p.x + i * actualW;
      ctx.fillStyle = i % 2 === 0 ? PALETTE.cream : PALETTE.graphite;
      ctx.fillRect(sx, p.y, actualW + 0.5, p.height * 0.72);
      // Scalloped hem
      ctx.beginPath();
      ctx.arc(sx + actualW * 0.5, p.y + p.height * 0.72, actualW * 0.5, 0, Math.PI);
      ctx.fill();
    }

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.width, p.height * 0.72);
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const sx = p.x + i * actualW;
      ctx.arc(sx + actualW * 0.5, p.y + p.height * 0.72, actualW * 0.5, 0, Math.PI);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawCounterweightLift(p: Platform): void {
    const ctx = this.ctx;
    ctx.save();

    // Vertical counterweight cables rising upward
    ctx.strokeStyle = paletteRgba("ink", 0.55);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(p.x + 12, p.y);
    ctx.lineTo(p.x + 12, p.y - 180);
    ctx.moveTo(p.x + p.width - 12, p.y);
    ctx.lineTo(p.x + p.width - 12, p.y - 180);
    ctx.stroke();

    // Lift iron deck
    ctx.fillStyle = PALETTE.mist;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.fillRect(p.x, p.y, p.width, p.height);
    ctx.strokeRect(p.x, p.y, p.width, p.height);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(p.x - 3, p.y, p.width + 6, 5);

    // Center pulley rivet & weight emblem
    ctx.fillStyle = PALETTE.graphite;
    ctx.beginPath();
    ctx.arc(p.x + 12, p.y + p.height * 0.5, 3.5, 0, Math.PI * 2);
    ctx.arc(p.x + p.width - 12, p.y + p.height * 0.5, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawRooftopDetails(p: Platform, time: number): void {
    if (p.width < 190) return;
    const ctx = this.ctx;
    const h = hashString(`${p.id}:${Math.round(p.x)}`);

    // Keep clear of vertical sign (x + 22..72) and foreground water tower (right end)
    const leftMin = p.signText ? p.x + 86 : p.x + 26;
    const rightMax = p.hasWaterTower ? p.x + p.width - 96 : p.x + p.width - 34;
    if (rightMax - leftMin < 70) return;

    // 1. Subtle AC condenser unit with louvers & fan grill
    if (h % 3 !== 0) {
      const acW = 34;
      const acH = 22;
      const acX = h % 2 === 0 ? rightMax - acW : leftMin + 8;
      const acY = p.y - acH;

      ctx.save();
      ctx.fillStyle = PALETTE.mist;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.fillRect(acX, acY, acW, acH);
      ctx.strokeRect(acX, acY, acW, acH);

      // Tiny rubber feet
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(acX + 3, p.y - 2, 5, 2);
      ctx.fillRect(acX + acW - 8, p.y - 2, 5, 2);

      // Circular fan grill on left half
      ctx.strokeStyle = PALETTE.graphite;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(acX + 11, acY + 11, 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(acX + 6, acY + 11);
      ctx.lineTo(acX + 16, acY + 11);
      ctx.moveTo(acX + 11, acY + 6);
      ctx.lineTo(acX + 11, acY + 16);
      ctx.stroke();

      // Horizontal vent louvers on right half
      ctx.beginPath();
      for (let ly = acY + 5; ly <= acY + 17; ly += 4) {
        ctx.moveTo(acX + 21, ly);
        ctx.lineTo(acX + acW - 4, ly);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Chimney pipe or boxy rooftop air vent (with gentle warm mist wisp!)
    if (p.width >= 250 && (h >> 3) % 3 !== 2) {
      const useChimney = (h >> 5) % 2 === 0;
      const propX = h % 2 === 0 ? leftMin + 12 : rightMax - 28;

      ctx.save();
      if (useChimney) {
        // Slim architectural chimney pipe + cap
        ctx.fillStyle = PALETTE.graphite;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.5;
        ctx.fillRect(propX, p.y - 26, 10, 26);
        ctx.strokeRect(propX, p.y - 26, 10, 26);
        ctx.fillStyle = PALETTE.ink;
        ctx.fillRect(propX - 3, p.y - 29, 16, 3.5);

        // Delicate drifting pale smoke/steam puff wisps
        for (let s = 0; s < 2; s++) {
          const cycle = fract(time * 0.28 + s * 0.5 + (h % 17) * 0.1);
          const sx = propX + 5 + Math.sin(cycle * 5 + s) * 6 + cycle * 12;
          const sy = p.y - 33 - cycle * 26;
          const sr = 2.5 + cycle * 4.5;
          ctx.fillStyle = paletteRgba("taupe", (1 - cycle) * 0.34);
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Minimalist gooseneck rooftop vent hood
        ctx.fillStyle = PALETTE.taupe;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.fillRect(propX, p.y - 16, 14, 16);
        ctx.strokeRect(propX, p.y - 16, 14, 16);
        ctx.fillStyle = PALETTE.graphite;
        ctx.beginPath();
        ctx.moveTo(propX - 3, p.y - 16);
        ctx.lineTo(propX + 7, p.y - 23);
        ctx.lineTo(propX + 17, p.y - 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawForegroundWaterTower(cx: number, roofY: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, roofY);

    // Steel trestle legs
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-13, -24);
    ctx.moveTo(16, 0);
    ctx.lineTo(13, -24);
    ctx.lineWidth = 1.4;
    ctx.moveTo(-15, -4);
    ctx.lineTo(14, -20);
    ctx.moveTo(15, -4);
    ctx.lineTo(-14, -20);
    ctx.stroke();

    // Wooden barrel tank with crisp stave bands
    ctx.fillStyle = PALETTE.taupe;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.fillRect(-20, -56, 40, 32);
    ctx.strokeRect(-20, -56, 40, 32);

    ctx.strokeStyle = PALETTE.graphite;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-20, -45);
    ctx.lineTo(20, -45);
    ctx.moveTo(-20, -34);
    ctx.lineTo(20, -34);
    ctx.stroke();

    // Conical roof
    ctx.fillStyle = PALETTE.graphite;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, -56);
    ctx.lineTo(0, -74);
    ctx.lineTo(24, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawCollectible(item: Collectible, time: number): void {
    const ctx = this.ctx;
    const bob = Math.sin(time * 3.4 + item.bobOffset) * 3.5;
    const x = item.x;
    const y = item.y + bob;

    if (item.kind === "kibble") {
      ctx.save();
      // Subtle soft halo behind kibble cluster
      const halo = ctx.createRadialGradient(x, y, 2, x, y, 16);
      halo.addColorStop(0, paletteRgba("cream", 0.55));
      halo.addColorStop(1, paletteRgba("cream", 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fill();

      // 3 sculpted crunchy kibble nuggets with ink outline & tiny cream highlight
      const offsets: readonly [number, number, string][] = [
        [-6, 3.2, PALETTE.graphite],
        [6, 3.2, PALETTE.graphite],
        [0, -4.2, PALETTE.slate],
      ];
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.7;
      for (const [ox, oy, fill] of offsets) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 4.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Specular highlight dot
        ctx.fillStyle = PALETTE.cream;
        ctx.beginPath();
        ctx.arc(x + ox - 1.4, y + oy - 1.4, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Periodic tiny 4-point gleam star
      const sparkle = 0.5 + 0.5 * Math.sin(time * 4.5 + item.bobOffset * 2);
      if (sparkle > 0.65) {
        const s = (sparkle - 0.65) * 11;
        this.drawFourPointStar(x + 9, y - 9, s, PALETTE.ink);
      }
      ctx.restore();
      return;
    }

    // Cat Can (vintage minimalist tin with gleam halo, pull-tab rim, cat emblem & sparkles)
    ctx.save();
    ctx.translate(x, y);

    // Warm layered radial gleam halo behind tin
    const pulse = 0.86 + 0.14 * Math.sin(time * 3.8 + item.bobOffset);
    const halo = ctx.createRadialGradient(0, 0, 5, 0, 0, 32 * pulse);
    halo.addColorStop(0, paletteRgba("cream", 0.85));
    halo.addColorStop(0.55, paletteRgba("mist", 0.35));
    halo.addColorStop(1, paletteRgba("cream", 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 32 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Animated gleam rays above can
    ctx.strokeStyle = PALETTE.slate;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    const gleam = 0.58 + 0.42 * Math.sin(time * 5.2 + item.bobOffset);
    ctx.globalAlpha = gleam;
    ctx.beginPath();
    ctx.moveTo(0, -27);
    ctx.lineTo(0, -20);
    ctx.moveTo(-12.5, -23.5);
    ctx.lineTo(-8, -17.5);
    ctx.moveTo(12.5, -23.5);
    ctx.lineTo(8, -17.5);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Can body
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    roundedRectPath(ctx, -16, -12, 32, 24, 5);
    ctx.fill();
    ctx.stroke();

    // Top tin rim ellipse + pull-tab ring detail
    ctx.fillStyle = PALETTE.mist;
    ctx.beginPath();
    ctx.ellipse(0, -10.5, 15, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = PALETTE.graphite;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(4, -10.5, 3.8, 1.8, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Dark label band + crisp cat head emblem
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(-15, -3, 30, 12);
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(0, 3.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Tiny ears on emblem
    ctx.beginPath();
    ctx.moveTo(-4, 1);
    ctx.lineTo(-4.6, -2.6);
    ctx.lineTo(-1, 0);
    ctx.moveTo(4, 1);
    ctx.lineTo(4.6, -2.6);
    ctx.lineTo(1, 0);
    ctx.fill();

    // Tiny emblem eyes
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(-1.5, 3.3, 0.75, 0, Math.PI * 2);
    ctx.arc(1.5, 3.3, 0.75, 0, Math.PI * 2);
    ctx.fill();

    // Twinkling Bauhaus 4-point star next to tin
    const starScale = 3.2 + 1.8 * Math.sin(time * 4.8 + item.bobOffset);
    this.drawFourPointStar(18, -14, starScale, PALETTE.ink);
    this.drawFourPointStar(-19, 8, starScale * 0.65, PALETTE.slate);

    ctx.restore();
  }

  private drawFourPointStar(x: number, y: number, r: number, color: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawCheckpoint(cp: Checkpoint, time: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cp.x, cp.y);

    // Base plinth
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(-5, -5, 10, 5);

    // Architectural gooseneck lamp post with scroll bracket
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -64);
    ctx.quadraticCurveTo(0, -72, 10, -72);
    ctx.lineTo(15, -72);
    ctx.lineTo(15, -65);
    ctx.stroke();

    // Delicate decorative diagonal brace
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -56);
    ctx.quadraticCurveTo(8, -58, 10, -71);
    ctx.stroke();

    const lx = 15;
    const ly = -56;

    // Rich concentric monochrome lantern glow halo when activated
    if (cp.activated) {
      const pulse = 1 + Math.sin(time * 3.4) * 0.08;
      const outerR = 44 * pulse;
      const glowGrad = ctx.createRadialGradient(lx, ly, 4, lx, ly, outerR);
      glowGrad.addColorStop(0, paletteRgba("cream", 0.92));
      glowGrad.addColorStop(0.38, paletteRgba("mist", 0.45));
      glowGrad.addColorStop(0.75, paletteRgba("taupe", 0.16));
      glowGrad.addColorStop(1, paletteRgba("ink", 0));
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(lx, ly, outerR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp thin Bauhaus halo rings
      ctx.strokeStyle = paletteRgba("ink", 0.14);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(lx, ly, 19 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = paletteRgba("slate", 0.18);
      ctx.beginPath();
      ctx.arc(lx, ly, 30 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny orbiting warm lantern motes
      for (let i = 0; i < 3; i++) {
        const a = time * (1.2 + i * 0.3) + i * 2.1;
        const r = 16 + i * 4.5;
        ctx.fillStyle = i === 0 ? PALETTE.cream : paletteRgba("graphite", 0.55);
        ctx.beginPath();
        ctx.arc(lx + Math.cos(a) * r, ly + Math.sin(a) * (r * 0.65), 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Lantern housing + pitched cap
    ctx.fillStyle = cp.activated ? PALETTE.cream : PALETTE.taupe;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    roundedRectPath(ctx, lx - 6.5, ly - 7, 13, 15, 3.5);
    ctx.fill();
    ctx.stroke();

    // Pitched hood & finial
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.moveTo(lx - 9, ly - 6.5);
    ctx.lineTo(lx, ly - 13);
    ctx.lineTo(lx + 9, ly - 6.5);
    ctx.closePath();
    ctx.fill();

    // Inner glowing filament when lit
    if (cp.activated) {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 4);
      ctx.lineTo(lx, ly + 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawGoalWindow(x: number, y: number, time: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);

    // Wide serene home beacon glow radiating behind & around the dormer window
    const pulse = 1 + Math.sin(time * 2.4) * 0.06;
    const beaconGrad = ctx.createRadialGradient(0, -54, 14, 0, -54, 118 * pulse);
    beaconGrad.addColorStop(0, paletteRgba("cream", 0.92));
    beaconGrad.addColorStop(0.5, paletteRgba("mist", 0.35));
    beaconGrad.addColorStop(1, paletteRgba("cream", 0));
    ctx.fillStyle = beaconGrad;
    ctx.beginPath();
    ctx.arc(0, -54, 118 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Attic shelter silhouette with subtle gable trim
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(-50, -96, 100, 96);
    ctx.beginPath();
    ctx.moveTo(-60, -94);
    ctx.lineTo(0, -136);
    ctx.lineTo(60, -94);
    ctx.closePath();
    ctx.fill();

    // Subtle roof ridge highlight & chimney accent
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(26, -124, 12, 22);
    ctx.strokeStyle = PALETTE.mist;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-54, -95);
    ctx.lineTo(0, -131);
    ctx.lineTo(54, -95);
    ctx.stroke();

    // Soft glowing warm cream window (Home beacon)
    const glow = 0.9 + 0.1 * Math.sin(time * 3);
    ctx.globalAlpha = glow;
    ctx.fillStyle = PALETTE.cream;
    ctx.fillRect(-21, -78, 42, 46);
    ctx.globalAlpha = 1;

    // Warm light pool cast on the rooftop below the window
    ctx.fillStyle = paletteRgba("cream", 0.25);
    ctx.beginPath();
    ctx.moveTo(-21, -32);
    ctx.lineTo(21, -32);
    ctx.lineTo(38, 0);
    ctx.lineTo(-38, 0);
    ctx.closePath();
    ctx.fill();

    // Window sash & sill
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -78);
    ctx.lineTo(0, -32);
    ctx.moveTo(-21, -55);
    ctx.lineTo(21, -55);
    ctx.stroke();
    ctx.fillStyle = PALETTE.mist;
    ctx.fillRect(-25, -32, 50, 4);

    // Subtle label pill above roof
    ctx.fillStyle = PALETTE.graphite;
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EV · BÖLÜM SONU", 0, -146);

    ctx.restore();
  }

  private drawCat(cat: CatEntity, showNameTag: boolean, worldTime: number): void {
    const ctx = this.ctx;
    const dims = getCatDimensions(cat.weight);
    const tier = getWeightTier(cat.weight);
    const chonk = Math.max(0, Math.min(1, cat.weight / 100));
    const chonkCurve = chonk * chonk;
    const phaseOffset = cat.id === "p1" ? 0 : 1.73;

    const isIdle = cat.animState === "idle";
    const isRun = cat.animState === "run";
    const isJump = cat.animState === "jump";
    const isFall = cat.animState === "fall";
    const isSlam = cat.animState === "slam";
    const isAirTuck = isFall || isSlam;

    // Gallop & idle rhythm parameters
    const gallopFreq = 15.5 - chonk * 3.8;
    const gallopPhase = cat.animTime * gallopFreq;
    const stride = isRun ? Math.sin(gallopPhase) : 0;
    const gallopHop = isRun ? Math.max(0, Math.sin(gallopPhase + 0.4)) * (5.2 - chonk * 2.4) : 0;

    // Idle gentle breathing pulse
    const breathWave = isIdle ? Math.sin(cat.animTime * (2.5 - chonk * 0.55) + phaseOffset) : 0;
    const breathScaleX = 1 + breathWave * (0.022 + chonk * 0.018);
    const breathScaleY = 1 - breathWave * (0.016 + chonk * 0.014);

    // Tuck factor for fall/slam cannonball pose
    const tuck = isSlam ? 1 : isFall ? Math.min(0.76, Math.max(0.28, cat.vy / 580)) : 0;

    ctx.save();
    ctx.translate(cat.x, cat.y);

    // 1. Ground contact shadow (wider & deeper when heavy, shrinks lightly during gallop hop)
    if (cat.grounded) {
      const hopShrink = 1 - gallopHop * 0.035;
      ctx.fillStyle = paletteRgba("ink", 0.16 + chonk * 0.1);
      ctx.beginPath();
      ctx.ellipse(0, 1, dims.width * (0.46 + chonk * 0.08) * hopShrink, 4.2 + chonk * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Burn-dash weight aura & effort puffs (world-oriented)
    if (cat.burnTimer > 0) {
      this.drawBurnAuraAndPuffs(cat, dims, worldTime);
    }

    // 3. Per-animState Bauhaus motion lines (world-oriented so they stay crisp & directional!)
    this.drawCatMotionLines(cat, dims, chonk);

    // 4. Local cat transform anchored at feet (local +X = facing forward, -Y = up)
    ctx.save();
    ctx.translate(0, -gallopHop);
    ctx.scale(cat.facing * cat.squashX * breathScaleX, cat.squashY * breathScaleY);

    let tilt = 0;
    if (isJump) {
      const vyNorm = Math.max(-1, Math.min(0, cat.vy / 650));
      tilt = -0.25 * (0.45 - vyNorm * 0.55) * (1 - chonk * 0.22);
    } else if (isSlam) {
      tilt = 0.22;
    } else if (isFall) {
      tilt = 0.12 + tuck * 0.06;
    } else if (isRun) {
      tilt = -stride * (0.08 - chonk * 0.025) + 0.035;
    }
    ctx.rotate(tilt);

    // Sculptural torso dimensions morphing dramatically from sleek Light -> plump Normal -> pear Heavy loaf
    const poseStretchX = isRun
      ? 1.09 + stride * (0.07 - chonk * 0.02)
      : isJump
        ? 1.07 - chonk * 0.03
        : isAirTuck
          ? 0.87 - tuck * 0.07
          : 1;
    const poseStretchY = isRun
      ? 0.92 - stride * (0.045 - chonk * 0.015)
      : isJump
        ? 0.91 + chonk * 0.02
        : isAirTuck
          ? 1.07 + tuck * 0.08
          : 1;

    const rx = dims.width * (0.47 + chonk * 0.085) * poseStretchX;
    const ry = dims.height * (0.35 + chonk * 0.175) * poseStretchY;
    const groundClearance = isAirTuck ? 5 : 6.5 - chonk * 4.2;
    const bodyCy = -ry - groundClearance;

    const coat = cat.coatStyle as string;
    const baseFill = this.getCoatBaseColor(coat);

    // 5. Tail (behind body) — state-specific kinematics + idle tip flick
    this.drawCatTail(cat, rx, ry, bodyCy, chonk, coat, phaseOffset, tuck, gallopPhase);

    // 6. Far-side paws (drawn behind torso for crisp 2D depth)
    this.drawCatPaws(cat, rx, ry, bodyCy, chonk, coat, stride, gallopPhase, tuck, "far");

    // 7. Sculptural pear-shaped body silhouette + clipped coat markings
    ctx.fillStyle = baseFill;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    this.traceCatBodyPath(ctx, rx, ry, bodyCy, chonk, tuck);
    ctx.fill();

    // Clipped coat markings inside exact pear silhouette
    ctx.save();
    ctx.beginPath();
    this.traceCatBodyPath(ctx, rx - 0.8, ry - 0.8, bodyCy, chonk, tuck);
    ctx.clip();
    this.drawBodyCoatMarkings(coat, rx, ry, bodyCy, chonk);

    // Subtle warm belly underside highlight on chonky loaf
    if (chonk > 0.35) {
      ctx.fillStyle = paletteRgba("cream", 0.38 * chonk);
      ctx.beginPath();
      ctx.ellipse(rx * 0.08, bodyCy + ry * 0.78, rx * 0.65, ry * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp outer ink body contour
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.35;
    ctx.beginPath();
    this.traceCatBodyPath(ctx, rx, ry, bodyCy, chonk, tuck);
    ctx.stroke();

    // 8. Near-side paws (drawn in front of lower belly)
    this.drawCatPaws(cat, rx, ry, bodyCy, chonk, coat, stride, gallopPhase, tuck, "near");

    // 9. Head (proud & nimble when Light; nestled deeply into chubby pear shoulders when Heavy!)
    const headR = 11.8 + chonk * 2.4;
    const headX =
      rx * (0.76 - chonk * 0.27 - tuck * 0.16) +
      (isRun ? stride * 1.8 : 0) +
      (isJump ? 2.2 : 0);
    const headY =
      bodyCy -
      ry * (0.48 - chonk * 0.27 - tuck * 0.2) +
      chonkCurve * 2.2 +
      (isRun ? -Math.max(0, stride) * 1.4 : 0);

    this.drawCatHead(cat, headX, headY, headR, chonk, tier, coat, phaseOffset, isIdle, isRun, isSlam, tuck);

    ctx.restore(); // end local cat transform

    // Co-op name badge above cat when 2 cats are active
    if (showNameTag) {
      ctx.fillStyle = PALETTE.ink;
      ctx.font = "700 10px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(cat.name, 0, -dims.height - 16 - gallopHop);
    }

    ctx.restore();
  }

  private traceCatBodyPath(
    ctx: CanvasRenderingContext2D,
    rx: number,
    ry: number,
    bodyCy: number,
    chonk: number,
    tuck: number,
  ): void {
    // Pear morph peaks when heavy (plump low belly & haunch, snug tapered upper shoulders)
    const pear = Math.max(0, Math.min(1, chonk * 0.92 + chonk * chonk * 0.25)) * (1 - tuck * 0.35);

    const topY = bodyCy - ry * (1 - tuck * 0.04);
    const botY = bodyCy + ry * (1 + pear * 0.08);
    const rightX = rx * (1 + pear * 0.05);
    const leftX = -rx * (1 + pear * 0.11);
    const rightMidY = bodyCy + ry * (0.04 + pear * 0.22);
    const leftMidY = bodyCy + ry * (0.06 + pear * 0.26);

    const topCtrlR = rx * (0.54 - pear * 0.16);
    const topCtrlL = rx * (0.54 - pear * 0.15);
    const botCtrlR = rx * (0.55 + pear * 0.16);
    const botCtrlL = rx * (0.55 + pear * 0.22);
    const upCtrlR = ry * (0.54 + pear * 0.12);
    const downCtrlR = ry * (0.52 - pear * 0.1);
    const upCtrlL = ry * (0.54 + pear * 0.14);
    const downCtrlL = ry * (0.52 - pear * 0.1);

    ctx.moveTo(0, topY);
    ctx.bezierCurveTo(topCtrlR, topY, rightX, rightMidY - upCtrlR, rightX, rightMidY);
    ctx.bezierCurveTo(rightX, rightMidY + downCtrlR, botCtrlR, botY, 0, botY);
    ctx.bezierCurveTo(-botCtrlL, botY, leftX, leftMidY + downCtrlL, leftX, leftMidY);
    ctx.bezierCurveTo(leftX, leftMidY - upCtrlL, -topCtrlL, topY, 0, topY);
    ctx.closePath();
  }

  private getCoatBaseColor(coat: string): string {
    switch (coat) {
      case "calico-mono":
      case "calico":
      case "tabby":
        return PALETTE.mist;
      case "van":
      case "tuxedo":
      default:
        return PALETTE.cream;
    }
  }

  private drawBodyCoatMarkings(
    coat: string,
    rx: number,
    ry: number,
    bodyCy: number,
    chonk: number,
  ): void {
    const ctx = this.ctx;

    if (coat === "van") {
      // Turkish Van: iconic snow-cream plush body with just a tiny soft upper saddle shadow
      ctx.fillStyle = paletteRgba("mist", 0.45);
      ctx.beginPath();
      ctx.ellipse(-rx * 0.15, bodyCy - ry * 0.72, rx * 0.5, ry * 0.28, -0.1, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (coat === "tabby") {
      // Mackerel tabby: soft taupe spine shade + clean curved graphite stripes
      ctx.fillStyle = PALETTE.taupe;
      ctx.beginPath();
      ctx.ellipse(-rx * 0.08, bodyCy - ry * 0.45, rx * 0.88, ry * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = PALETTE.graphite;
      ctx.lineWidth = 3 + chonk * 1.1;
      ctx.lineCap = "round";
      for (let i = -2; i <= 1; i++) {
        const sx = i * rx * 0.32;
        ctx.beginPath();
        ctx.moveTo(sx, bodyCy - ry * 1.05);
        ctx.quadraticCurveTo(sx - rx * 0.14, bodyCy - ry * 0.25, sx - rx * 0.04, bodyCy + ry * 0.28);
        ctx.stroke();
      }
      // Cream tummy crescent
      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath();
      ctx.ellipse(rx * 0.05, bodyCy + ry * 0.85, rx * 0.74, ry * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (coat === "calico-mono" || coat === "calico") {
      // Sora's monochrome Japanese calico: warm taupe & bold graphite patches + cream belly
      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath();
      ctx.ellipse(rx * 0.12, bodyCy + ry * 0.65, rx * 0.82, ry * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.taupe;
      ctx.beginPath();
      ctx.ellipse(rx * 0.15, bodyCy - ry * 0.42, rx * 0.54, ry * 0.48, 0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.graphite;
      ctx.beginPath();
      ctx.ellipse(-rx * 0.52, bodyCy - ry * 0.2, rx * 0.48, ry * 0.58, -0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.ellipse(-rx * 0.12, bodyCy - ry * 0.65, rx * 0.26, ry * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Default: Mino's iconic Bauhaus Tuxedo coat (crisp ink mantle over warm cream chest & belly)
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.28, bodyCy - ry * 0.36, rx * 0.72, ry * 0.62, -0.18, 0, Math.PI * 2);
    ctx.fill();

    // Small ink haunch patch balancing heavy pear loaf silhouette
    ctx.beginPath();
    ctx.ellipse(-rx * 0.72, bodyCy + ry * 0.08, rx * 0.36, ry * 0.44, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawCatTail(
    cat: CatEntity,
    rx: number,
    ry: number,
    bodyCy: number,
    chonk: number,
    coat: string,
    phaseOffset: number,
    tuck: number,
    gallopPhase: number,
  ): void {
    const ctx = this.ctx;
    const baseX = -rx * (0.82 + chonk * 0.05);
    const baseY = bodyCy + ry * (0.04 + chonk * 0.12);

    let cpX: number;
    let cpY: number;
    let tipX: number;
    let tipY: number;

    if (cat.animState === "fall" || cat.animState === "slam") {
      // Curled tightly around the tucked cannonball haunch
      cpX = baseX - rx * (0.45 - tuck * 0.18);
      cpY = baseY + ry * 0.42;
      tipX = baseX + rx * (0.14 + tuck * 0.15);
      tipY = baseY + ry * (0.68 - tuck * 0.08);
    } else if (cat.animState === "run") {
      // Streaming horizontally behind with lively gallop wave
      const wave = Math.sin(gallopPhase - 0.8) * (5.5 - chonk * 1.5);
      cpX = baseX - rx * 0.62;
      cpY = baseY - 6 + wave * 0.5;
      tipX = baseX - rx * 1.06;
      tipY = baseY - 9 + wave;
    } else if (cat.animState === "jump") {
      // Graceful S-curve sweeping down-back along the jump arc
      const wave = Math.sin(cat.animTime * 9 + phaseOffset) * 3;
      cpX = baseX - rx * 0.56;
      cpY = baseY + 6 + wave;
      tipX = baseX - rx * 0.92;
      tipY = baseY + 18 - wave * 0.6;
    } else {
      // Idle: cozy upright question-mark tail with slow sway + periodic crisp tip flick
      const slowSway = Math.sin(cat.animTime * 2.1 + phaseOffset) * 4.5;
      const flickCycle = (cat.animTime + phaseOffset * 0.7) % 3.1;
      const tipFlick =
        flickCycle < 0.36
          ? Math.sin((flickCycle / 0.36) * Math.PI * 2) * (1 - flickCycle / 0.36) * 8.5
          : 0;
      cpX = baseX - rx * 0.55 + slowSway * 0.35;
      cpY = baseY - 12;
      tipX = baseX - rx * 0.24 + slowSway + tipFlick;
      tipY = baseY - (25 - chonk * 4) + Math.abs(tipFlick) * 0.25;
    }

    const tailColor =
      coat === "calico-mono" || coat === "calico" || coat === "tabby" || coat === "van"
        ? PALETTE.graphite
        : PALETTE.ink;

    ctx.save();
    ctx.lineCap = "round";

    // Crisp outer ink border for non-ink coats so tail always pops cleanly
    if (tailColor !== PALETTE.ink) {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 7.4 + chonk * 1.2;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.quadraticCurveTo(cpX, cpY, tipX, tipY);
      ctx.stroke();
    }

    ctx.strokeStyle = tailColor;
    ctx.lineWidth = 5.2 + chonk * 1.1;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(cpX, cpY, tipX, tipY);
    ctx.stroke();

    // Subtle coat detail on tail tip / rings
    if (coat === "tuxedo") {
      ctx.fillStyle = PALETTE.cream;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (coat === "tabby" || coat === "van") {
      // Delicate lighter tail ring halfway down
      const midX = 0.25 * baseX + 0.5 * cpX + 0.25 * tipX;
      const midY = 0.25 * baseY + 0.5 * cpY + 0.25 * tipY;
      ctx.fillStyle = PALETTE.mist;
      ctx.beginPath();
      ctx.arc(midX, midY, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCatPaws(
    cat: CatEntity,
    rx: number,
    ry: number,
    bodyCy: number,
    chonk: number,
    coat: string,
    stride: number,
    gallopPhase: number,
    tuck: number,
    side: "far" | "near",
  ): void {
    const ctx = this.ctx;
    const isFar = side === "far";
    const pawFill = isFar
      ? coat === "calico-mono" || coat === "calico" || coat === "tabby"
        ? PALETTE.taupe
        : PALETTE.mist
      : PALETTE.cream;
    const pawW = 5.8 - chonk * 0.4;
    const pawH = 3.7 + (1 - chonk) * 0.6;
    const phaseShift = isFar ? 0.55 : 0;
    const sideOffsetX = isFar ? 3.5 : -1.5;

    let backX = -rx * (0.46 - chonk * 0.06) + sideOffsetX;
    let backY = -pawH + 0.5;
    let backRot = 0;

    let frontX = rx * (0.44 - chonk * 0.06) + sideOffsetX;
    let frontY = -pawH + 0.5;
    let frontRot = 0;

    if (cat.animState === "run") {
      const s = Math.sin(gallopPhase + phaseShift);
      const lift = Math.max(0, s);
      const reach = 10.5 - chonk * 3.8;
      backX = -rx * 0.45 - s * reach + sideOffsetX * 0.6;
      backY = -pawH - lift * (6.5 - chonk * 2.2);
      backRot = s * 0.48;

      frontX = rx * 0.45 + s * reach + sideOffsetX * 0.6;
      frontY = -pawH - lift * (7.2 - chonk * 2.2);
      frontRot = -s * 0.52;
    } else if (cat.animState === "jump") {
      // Cute stubby front paws reaching forward-upward, hind paws dangling back-downward
      backX = -rx * 0.62 + sideOffsetX * 0.7;
      backY = bodyCy + ry * 0.88 + (isFar ? -1.5 : 1.5);
      backRot = 0.48;

      frontX = rx * 0.68 + sideOffsetX * 0.6;
      frontY = bodyCy + ry * 0.48 + (isFar ? -2.5 : 1.5);
      frontRot = -0.52;
    } else if (cat.animState === "fall" || cat.animState === "slam") {
      // Tucked tightly underneath round cannonball loaf
      backX = -rx * (0.34 - tuck * 0.08) + sideOffsetX * 0.5;
      backY = bodyCy + ry * (0.94 - tuck * 0.06);
      backRot = -0.25;

      frontX = rx * (0.34 - tuck * 0.08) + sideOffsetX * 0.5;
      frontY = bodyCy + ry * (0.94 - tuck * 0.06);
      frontRot = 0.25;
    } else if (stride === 0 && chonk > 0.65) {
      // Heavy loaf: stubby little paws tucked snugly under the big pear belly
      backX = -rx * 0.36 + sideOffsetX * 0.5;
      frontX = rx * 0.34 + sideOffsetX * 0.5;
      backY = -3.2;
      frontY = -3.2;
    }

    ctx.save();
    ctx.fillStyle = pawFill;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = isFar ? 1.7 : 2;

    const drawOnePaw = (px: number, py: number, rot: number) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, pawW, pawH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    drawOnePaw(backX, backY, backRot);
    drawOnePaw(frontX, frontY, frontRot);
    ctx.restore();
  }

  private drawCatHead(
    cat: CatEntity,
    headX: number,
    headY: number,
    headR: number,
    chonk: number,
    tier: "light" | "normal" | "heavy",
    coat: string,
    phaseOffset: number,
    isIdle: boolean,
    isRun: boolean,
    isSlam: boolean,
    tuck: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(headX, headY);

    // Subtle periodic ear flick when idle
    const earCycle = (cat.animTime + phaseOffset * 1.3) % 4.6;
    const earFlick =
      isIdle && earCycle < 0.22 ? Math.sin((earCycle / 0.22) * Math.PI) * 0.26 : 0;
    const earSweep = isSlam ? -0.24 : isRun ? -0.14 : -tuck * 0.12;

    const leftEarColor = coat === "tuxedo" ? PALETTE.ink : PALETTE.graphite;
    const rightEarColor =
      coat === "calico-mono" || coat === "calico" ? PALETTE.taupe : leftEarColor;

    // Back ear
    this.drawCatEar(-headR * 0.54, -headR * 0.62, -0.22 + earSweep, leftEarColor, headR);
    // Front ear (receives periodic idle ear flick)
    this.drawCatEar(headR * 0.42, -headR * 0.64, 0.18 + earSweep + earFlick, rightEarColor, headR);

    // Subtle chubby cheek outline fullness when normal/heavy
    const cheekSwell = chonk * 2.2;
    const headBase = this.getCoatBaseColor(coat);

    ctx.fillStyle = headBase;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, headR + cheekSwell * 0.55, headR * (0.96 - chonk * 0.04), 0, 0, Math.PI * 2);
    ctx.fill();

    // Clipped head coat markings
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0.5, headR + cheekSwell * 0.55 - 0.8, headR * (0.96 - chonk * 0.04) - 0.8, 0, 0, Math.PI * 2);
    ctx.clip();
    this.drawHeadCoatMarkings(coat, headR);
    ctx.restore();

    // Crisp outer head stroke
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, headR + cheekSwell * 0.55, headR * (0.96 - chonk * 0.04), 0, 0, Math.PI * 2);
    ctx.stroke();

    // Eyes (periodic blinking derived from cat.animTime during idle; squeezed focused eyes on slam)
    const blinkCycle = (cat.animTime + phaseOffset) % 3.9;
    const isBlinking =
      isIdle &&
      (blinkCycle > 3.74 || (Math.floor((cat.animTime + phaseOffset) / 3.9) % 3 === 1 && blinkCycle > 3.46 && blinkCycle < 3.58));

    const eyeY = 0.6;
    const leftEyeX = headR * 0.34;
    const rightEyeX = headR * 0.74;

    if (isSlam) {
      // Determined squeezed-shut '> <' slam eyes
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(leftEyeX - 2.2, eyeY - 1.8);
      ctx.lineTo(leftEyeX + 1.4, eyeY + 0.2);
      ctx.lineTo(leftEyeX - 2.2, eyeY + 2.2);

      ctx.moveTo(rightEyeX + 1.8, eyeY - 1.8);
      ctx.lineTo(rightEyeX - 1.2, eyeY + 0.2);
      ctx.lineTo(rightEyeX + 1.8, eyeY + 2.2);
      ctx.stroke();
    } else if (isBlinking) {
      // Serene closed curved blink eyelids
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY + 0.3, 2.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightEyeX, eyeY + 0.3, 1.9, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      // Crisp bright Bauhaus eyes with subtle specular cream glint
      const eyeR = cat.animState === "jump" ? 2.05 : 1.85;
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY, eyeR, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY, eyeR * 0.88, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath();
      ctx.arc(leftEyeX + 0.55, eyeY - 0.65, 0.62, 0, Math.PI * 2);
      ctx.arc(rightEyeX + 0.45, eyeY - 0.6, 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tiny cute nose dot + 'w' cat snout
    const snoutX = headR * 0.55;
    const snoutY = headR * 0.34;
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(snoutX, snoutY - 1.3, 1.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.35;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(snoutX - 2.3, snoutY + 0.3);
    ctx.quadraticCurveTo(snoutX - 1.1, snoutY + 2.1, snoutX, snoutY + 0.7);
    ctx.quadraticCurveTo(snoutX + 1.1, snoutY + 2.1, snoutX + 2.2, snoutY + 0.3);
    ctx.stroke();

    // Heavy / plump cheek puffs
    if (tier === "heavy" || chonk > 0.52) {
      const puffAlpha = tier === "heavy" ? 0.92 : (chonk - 0.52) * 2.2;
      const puffR = 2.1 + chonk * 1.4;
      ctx.fillStyle = paletteRgba("taupe", puffAlpha);
      ctx.beginPath();
      ctx.ellipse(headR * 0.08, headR * 0.36, puffR * 1.18, puffR * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();

      if (tier === "heavy") {
        // Extra cute puffed outer cheek highlight
        ctx.strokeStyle = paletteRgba("ink", 0.32);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(headR * 0.06, headR * 0.38, puffR * 1.15, 0.4, 2.5);
        ctx.stroke();
      }
    }

    // Minimalist hairline whiskers
    ctx.strokeStyle = paletteRgba("ink", 0.68);
    ctx.lineWidth = 1;
    ctx.beginPath();
    // Near cheek whiskers
    ctx.moveTo(headR * 0.05, snoutY - 0.5);
    ctx.lineTo(-headR * 0.36, snoutY - 1.8);
    ctx.moveTo(headR * 0.04, snoutY + 1.4);
    ctx.lineTo(-headR * 0.34, snoutY + 2.6);
    // Front edge subtle whiskers
    ctx.moveTo(headR * 0.96, snoutY - 0.5);
    ctx.lineTo(headR * 1.28, snoutY - 1.6);
    ctx.moveTo(headR * 0.94, snoutY + 1.4);
    ctx.lineTo(headR * 1.24, snoutY + 2.4);
    ctx.stroke();

    ctx.restore();
  }

  private drawCatEar(x: number, y: number, angle: number, color: string, headR: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const ew = headR * 0.46;
    const eh = headR * 0.68;

    ctx.fillStyle = color;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-ew * 0.58, 2);
    ctx.lineTo(0, -eh);
    ctx.lineTo(ew * 0.62, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner ear notch
    ctx.fillStyle = color === PALETTE.ink ? PALETTE.taupe : PALETTE.cream;
    ctx.beginPath();
    ctx.moveTo(-ew * 0.22, 0.5);
    ctx.lineTo(0, -eh * 0.52);
    ctx.lineTo(ew * 0.25, 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawHeadCoatMarkings(coat: string, headR: number): void {
    const ctx = this.ctx;

    if (coat === "van") {
      // Turkish Van: distinct ear-crown twin markings only at top of head
      ctx.fillStyle = PALETTE.graphite;
      ctx.beginPath();
      ctx.ellipse(-headR * 0.36, -headR * 0.72, headR * 0.46, headR * 0.42, -0.2, 0, Math.PI * 2);
      ctx.ellipse(headR * 0.32, -headR * 0.74, headR * 0.38, headR * 0.36, 0.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (coat === "tabby") {
      // Soft crown cap + iconic tiny tabby 'M' forehead stripes
      ctx.fillStyle = PALETTE.taupe;
      ctx.beginPath();
      ctx.ellipse(0, -headR * 0.68, headR * 0.95, headR * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = PALETTE.graphite;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(headR * 0.14, -headR * 0.85);
      ctx.lineTo(headR * 0.28, -headR * 0.34);
      ctx.moveTo(headR * 0.42, -headR * 0.85);
      ctx.lineTo(headR * 0.48, -headR * 0.34);
      ctx.moveTo(headR * 0.68, -headR * 0.8);
      ctx.lineTo(headR * 0.64, -headR * 0.38);
      ctx.stroke();
      return;
    }

    if (coat === "calico-mono" || coat === "calico") {
      // Asymmetric Japanese calico forehead patches (graphite left, taupe right)
      ctx.fillStyle = PALETTE.graphite;
      ctx.beginPath();
      ctx.ellipse(-headR * 0.35, -headR * 0.45, headR * 0.68, headR * 0.62, -0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.taupe;
      ctx.beginPath();
      ctx.ellipse(headR * 0.52, -headR * 0.58, headR * 0.52, headR * 0.48, 0.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Tuxedo cap with classic crisp V forehead blaze
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.ellipse(-headR * 0.1, -headR * 0.56, headR * 0.98, headR * 0.66, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Small cream forehead blaze notch above nose bridge
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.moveTo(headR * 0.38, -headR * 0.02);
    ctx.lineTo(headR * 0.54, -headR * 0.36);
    ctx.lineTo(headR * 0.72, -headR * 0.02);
    ctx.closePath();
    ctx.fill();
  }

  private drawCatMotionLines(
    cat: CatEntity,
    dims: { width: number; height: number },
    chonk: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = "round";

    if (cat.animState === "run") {
      // Horizontal Bauhaus speed lines trailing behind galloping cat
      const speedFactor = Math.min(1, Math.abs(cat.vx) / 260);
      if (speedFactor > 0.25 || cat.burnTimer > 0) {
        const backDir = -cat.facing;
        const cycle = fract(cat.animTime * 9.5);
        const lines: readonly [number, number, number][] = [
          [-dims.height * 0.76, 18, 0],
          [-dims.height * 0.46, 26, 0.35],
          [-dims.height * 0.18, 15, 0.68],
        ];
        for (let i = 0; i < lines.length; i++) {
          const [ly, baseLen, phase] = lines[i];
          const p = fract(cycle + phase);
          const startX = backDir * (dims.width * 0.56 + p * 12);
          const len = baseLen * (0.65 + speedFactor * 0.5) * (cat.burnTimer > 0 ? 1.35 : 1);
          ctx.strokeStyle = i === 1 && cat.burnTimer > 0 ? PALETTE.ink : PALETTE.slate;
          ctx.globalAlpha = (1 - p * 0.55) * (0.45 + speedFactor * 0.45);
          ctx.lineWidth = i === 1 ? 1.9 : 1.4;
          ctx.beginPath();
          ctx.moveTo(startX, ly);
          ctx.lineTo(startX + backDir * len, ly);
          ctx.stroke();
        }
      }
    } else if (cat.animState === "jump") {
      // Curved Bauhaus jump-arc motion dashes trailing behind rear feet
      const backDir = -cat.facing;
      ctx.strokeStyle = PALETTE.slate;
      ctx.lineWidth = 1.7;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -cat.animTime * 48;

      // Primary arc
      ctx.beginPath();
      ctx.moveTo(backDir * (dims.width * 0.46), -dims.height * 0.16);
      ctx.quadraticCurveTo(
        backDir * (dims.width * 0.76),
        dims.height * 0.08,
        backDir * (dims.width * 0.96),
        dims.height * 0.44,
      );
      ctx.stroke();

      // Secondary parallel inner arc
      ctx.strokeStyle = PALETTE.graphite;
      ctx.globalAlpha = 0.62;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(backDir * (dims.width * 0.3), -dims.height * 0.02);
      ctx.quadraticCurveTo(
        backDir * (dims.width * 0.56),
        dims.height * 0.18,
        backDir * (dims.width * 0.72),
        dims.height * 0.48,
      );
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (cat.animState === "fall" || cat.animState === "slam") {
      // Crisp vertical fall lines above the tucked cannonball cat
      const isSlam = cat.animState === "slam";
      const lineCount = isSlam ? 5 : 3;
      const spreadX = dims.width * (isSlam ? 0.52 : 0.38);

      for (let i = 0; i < lineCount; i++) {
        const frac = i / (lineCount - 1) - 0.5;
        const lx = frac * spreadX * 2;
        const p = fract(cat.animTime * (isSlam ? 11 : 6.5) + i * 0.27);
        const topOffset = dims.height + 8 + (1 - p) * (isSlam ? 26 : 16);
        const len = (isSlam ? 22 : 13) + (i % 2) * 5;

        ctx.strokeStyle = isSlam && i % 2 === 0 ? PALETTE.ink : PALETTE.slate;
        ctx.globalAlpha = 0.4 + (1 - p) * 0.55;
        ctx.lineWidth = isSlam ? 2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(lx, -topOffset);
        ctx.lineTo(lx, -topOffset - len);
        ctx.stroke();
      }

      // Downward impact pressure arc under cannonball during slam (or heavy drop)
      if (isSlam || (chonk >= 0.7 && cat.vy > 360)) {
        ctx.strokeStyle = isSlam ? PALETTE.ink : PALETTE.slate;
        ctx.globalAlpha = isSlam ? 0.75 : 0.45;
        ctx.lineWidth = isSlam ? 2 : 1.4;
        ctx.beginPath();
        ctx.arc(0, -dims.height * 0.35, dims.width * 0.58, 0.22 * Math.PI, 0.78 * Math.PI);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawBurnAuraAndPuffs(
    cat: CatEntity,
    dims: { width: number; height: number },
    worldTime: number,
  ): void {
    const ctx = this.ctx;
    const norm = Math.max(0, Math.min(1, cat.burnTimer / 0.2));
    const backDir = -cat.facing;

    ctx.save();
    // Kinetic Bauhaus aura echo ring around cat
    ctx.strokeStyle = paletteRgba("ink", norm * 0.45);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(
      backDir * (1 - norm) * 14,
      -dims.height * 0.5,
      dims.width * (0.56 + (1 - norm) * 0.22),
      dims.height * (0.52 + (1 - norm) * 0.14),
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();

    // Subtle glowing weight-shed cream aura
    const auraGrad = ctx.createRadialGradient(
      0,
      -dims.height * 0.5,
      4,
      0,
      -dims.height * 0.5,
      dims.width * 0.85,
    );
    auraGrad.addColorStop(0, paletteRgba("cream", norm * 0.55));
    auraGrad.addColorStop(1, paletteRgba("cream", 0));
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, -dims.height * 0.5, dims.width * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Stylized trailing effort puff clouds
    for (let i = 0; i < 3; i++) {
      const p = fract(1 - norm + i * 0.28);
      const px = backDir * (dims.width * 0.45 + p * 34);
      const py = -dims.height * (0.28 + i * 0.22) + Math.sin(worldTime * 18 + i * 2) * 3;
      const pr = 3.5 + p * 5;
      ctx.fillStyle = paletteRgba("cream", (1 - p) * norm * 0.85);
      ctx.strokeStyle = paletteRgba("slate", (1 - p) * norm * 0.85);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawEdgeVignette(vw: number, vh: number): void {
    const ctx = this.ctx;
    const cx = vw * 0.5;
    const cy = vh * 0.5;
    const innerR = Math.min(vw, vh) * 0.36;
    const outerR = Math.hypot(cx, cy) * 1.04;

    const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    grad.addColorStop(0, paletteRgba("ink", 0));
    grad.addColorStop(0.76, paletteRgba("ink", 0.02));
    grad.addColorStop(1, paletteRgba("ink", 0.12));

    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }

  private drawOffscreenCatIndicators(
    cats: readonly CatEntity[],
    worldOffsetX: number,
    worldOffsetY: number,
    vw: number,
    vh: number,
    time: number,
  ): void {
    const ctx = this.ctx;
    const edgeTriggerX = 36;
    const edgeTriggerTop = 64;
    const edgeTriggerBottom = 32;

    for (const cat of cats) {
      const dims = getCatDimensions(cat.weight);
      const sx = cat.x + worldOffsetX;
      const sy = cat.y - dims.height * 0.5 + worldOffsetY;

      const isNearOrOff =
        sx < edgeTriggerX ||
        sx > vw - edgeTriggerX ||
        sy < edgeTriggerTop ||
        sy > vh - edgeTriggerBottom;
      if (!isNearOrOff) continue;

      const padX = 54;
      const minY = 82; // stay cleanly beneath top HUD bar
      const maxY = Math.max(minY + 10, vh - 42);
      const ix = Math.max(padX, Math.min(vw - padX, sx));
      const iy = Math.max(minY, Math.min(maxY, sy));
      const angle = Math.atan2(sy - iy, sx - ix);
      const dist = Math.hypot(sx - ix, sy - iy);
      const pulse = dist > 40 ? 1 + Math.sin(time * 5.2) * 0.05 : 1;

      ctx.save();
      ctx.translate(ix, iy);
      ctx.scale(pulse, pulse);

      // Pill badge dimensions
      ctx.font = "800 11px Inter, system-ui, sans-serif";
      const label = cat.name.toUpperCase();
      const textW = ctx.measureText(label).width;
      const pillW = Math.max(58, textW + 26);
      const pillH = 26;

      // Subtle paper drop shadow
      ctx.fillStyle = paletteRgba("ink", 0.14);
      ctx.beginPath();
      roundedRectPath(ctx, -pillW * 0.5, -pillH * 0.5 + 2, pillW, pillH, 13);
      ctx.fill();

      // Pill surface
      ctx.fillStyle = PALETTE.cream;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      roundedRectPath(ctx, -pillW * 0.5, -pillH * 0.5, pillW, pillH, 13);
      ctx.fill();
      ctx.stroke();

      // Minimalist cat-ear emblem on left side of pill
      const iconX = -pillW * 0.5 + 12;
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(iconX, 1, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(iconX - 4, -1);
      ctx.lineTo(iconX - 4.4, -5.2);
      ctx.lineTo(iconX - 1, -2.6);
      ctx.moveTo(iconX + 4, -1);
      ctx.lineTo(iconX + 4.4, -5.2);
      ctx.lineTo(iconX + 1, -2.6);
      ctx.fill();

      // Cat name text
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, iconX + 8, 0.5);

      // Crisp monochrome directional edge arrow pointing straight toward the partner cat
      const arrowDist = Math.abs(Math.cos(angle)) * (pillW * 0.5 + 9) + Math.abs(Math.sin(angle)) * (pillH * 0.5 + 9);
      const ax = Math.cos(angle) * Math.min(pillW * 0.5 + 12, arrowDist);
      const ay = Math.sin(angle) * Math.min(pillH * 0.5 + 12, arrowDist);

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(angle);
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.lineTo(-4.5, -5.2);
      ctx.lineTo(-2.2, 0);
      ctx.lineTo(-4.5, 5.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }
  }
}
