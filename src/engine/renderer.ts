import { BackdropRenderer } from "./backdropRenderer";
import { drawHeroCat, drawOffscreenCatIndicators } from "./catRenderer";
import { PALETTE, paletteRgba } from "./palette";
import type {
  CatEntity,
  CatNpc,
  Checkpoint,
  Collectible,
  DogNpc,
  FloatingCallout,
  HumanNpc,
  InteriorZone,
  NpcConversation,
  Particle,
  Platform,
  SwipableObstacle,
} from "./types";
import {
  drawInteriorZones,
  drawLivingEntities,
  drawObstacles,
  drawStreetAndInteriorPlatform,
} from "./worldRenderer";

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
  callouts?: readonly FloatingCallout[];
  goalX?: number;
  goalY?: number;
  windZones?: readonly RenderWindZone[];
  chapterId?: string;
  justAteTimers?: Readonly<Record<string, number>>;
  interiors?: readonly InteriorZone[];
  obstacles?: readonly SwipableObstacle[];
  humans?: readonly HumanNpc[];
  conversations?: readonly NpcConversation[];
  catNpcs?: readonly CatNpc[];
  dogs?: readonly DogNpc[];
  inInterior?: boolean;
  streetLevel?: boolean;
}

interface BreakVisualState {
  startTime: number;
  initialTimer: number;
  lastSeenTimer: number;
  externallyTicking: boolean;
}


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

function detectMobilePerfMode(): boolean {
  if (typeof window === "undefined") return false;
  const coarse =
    typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  const smallEdge = Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 540;
  const uaMobile =
    typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return coarse || smallEdge || uaMobile;
}

export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly backdrop = new BackdropRenderer();
  private readonly breakVisuals = new Map<string, BreakVisualState>();
  private viewWidth = 1280;
  private viewHeight = 720;
  private mobilePerf = detectMobilePerfMode();

  constructor(private readonly canvas: HTMLCanvasElement) {
    // alpha: false eliminates full-screen canvas alpha-compositing on Android WebView Skia GPU!
    const ctx =
      canvas.getContext("2d", { alpha: false, desynchronized: true }) ??
      canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context could not be initialized.");
    }
    this.ctx = ctx;
  }

  public getViewportSize(): { width: number; height: number } {
    return { width: this.viewWidth, height: this.viewHeight };
  }

  public resize(): { width: number; height: number } {
    this.mobilePerf = detectMobilePerfMode();
    // Cap DPR to 1.25 on mobile (cuts GPU pixel fillrate by ~61% vs 2x while staying razor-sharp on phones!)
    const maxDpr = this.mobilePerf ? 1.25 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const width = window.innerWidth || 1280;
    const height = window.innerHeight || 720;
    this.viewWidth = width;
    this.viewHeight = height;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  public render(world: RenderWorldState): void {
    const ctx = this.ctx;
    const vw = this.viewWidth;
    const vh = this.viewHeight;

    // 1-3. Chapter-aware 4-depth Bauhaus backdrop, Istanbul landmarks & stratified fog
    this.backdrop.drawBackdrop(ctx, {
      chapterId: world.chapterId,
      cameraX: world.cameraX,
      cameraY: world.cameraY,
      time: world.time,
      vw,
      vh,
      goalX: world.goalX,
      inInterior: world.inInterior,
      streetLevel: world.streetLevel,
      mobilePerf: this.mobilePerf,
    });

    // 4. World-space camera transform
    ctx.save();
    const baseOffsetY = vh * 0.62 - 420;
    const worldOffsetX = Math.round(-world.cameraX + world.shakeX);
    const worldOffsetY = Math.round(-world.cameraY + baseOffsetY + world.shakeY);
    ctx.translate(worldOffsetX, worldOffsetY);

    // Building interior cutaway zones (rendered behind platforms & characters)
    if (world.interiors && world.interiors.length > 0) {
      drawInteriorZones(ctx, world.interiors, world.cameraX, vw, world.time);
    }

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
      if (p.kind === "roof") {
        this.backdrop.drawRooftopStoryProps(ctx, p, world.chapterId, world.time);
      }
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

    // Paw-swipeable obstacles (crates, boxes, shutters, grates)
    if (world.obstacles && world.obstacles.length > 0) {
      drawObstacles(ctx, world.obstacles, world.cameraX, vw, world.time);
    }

    // Living city inhabitants (humans + moods/speech, neighborhood cats, street dogs)
    if (
      (world.humans && world.humans.length > 0) ||
      (world.dogs && world.dogs.length > 0) ||
      (world.catNpcs && world.catNpcs.length > 0) ||
      (world.conversations && world.conversations.length > 0)
    ) {
      drawLivingEntities(ctx, {
        humans: world.humans,
        dogs: world.dogs,
        catNpcs: world.catNpcs,
        conversations: world.conversations,
        cameraX: world.cameraX,
        vw,
        time: world.time,
      });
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
      drawHeroCat(ctx, cat, {
        time: world.time,
        showNameTag: world.cats.length > 1,
        justAteTimer: world.justAteTimers?.[cat.id] ?? 0,
      });
    }

    // Crisp Bauhaus monochrome floating world callouts (+score, combo, +1 CAN, PATİ!)
    if (world.callouts && world.callouts.length > 0) {
      this.drawFloatingCallouts(world.callouts);
    }

    ctx.restore();

    // 5. Realistic stratified mist, cached paper grain, biome foreground weather & subtle vignette
    this.backdrop.drawForegroundAtmosphere(ctx, {
      chapterId: world.chapterId,
      cameraX: world.cameraX,
      cameraY: world.cameraY,
      time: world.time,
      vw,
      vh,
      goalX: world.goalX,
      inInterior: world.inInterior,
      streetLevel: world.streetLevel,
      mobilePerf: this.mobilePerf,
    });

    // 6. Clean minimalist monochrome edge indicator for near/off-screen partner cat in 2P co-op
    if (world.cats.length > 1) {
      drawOffscreenCatIndicators(ctx, world.cats, worldOffsetX, worldOffsetY, vw, vh, world.time);
    }
  }

  private drawFloatingCallouts(callouts: readonly FloatingCallout[]): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const c of callouts) {
      const progress = 1 - Math.max(0, Math.min(1, c.life / Math.max(0.01, c.maxLife)));
      const alpha = progress < 0.72 ? 1 : Math.max(0, (1 - progress) / 0.28);
      if (alpha <= 0.02) continue;
      ctx.globalAlpha = alpha;

      const isAccent = c.emphasis === "accent" || c.emphasis === "heal";
      ctx.font = isAccent
        ? '900 12px "Inter", system-ui, sans-serif'
        : '800 11px "Inter", system-ui, sans-serif';

      if (isAccent) {
        const textW = ctx.measureText(c.text).width;
        const padX = 7;
        const boxW = textW + padX * 2;
        const boxH = 19;
        ctx.fillStyle = c.emphasis === "heal" ? PALETTE.ink : PALETTE.cream;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        roundedRectPath(ctx, c.x - boxW * 0.5, c.y - boxH * 0.5, boxW, boxH, 9.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = c.emphasis === "heal" ? PALETTE.cream : PALETTE.ink;
        ctx.fillText(c.text, c.x, c.y + 0.5);
      } else {
        ctx.lineWidth = 3;
        ctx.strokeStyle = PALETTE.cream;
        ctx.strokeText(c.text, c.x, c.y);
        ctx.fillStyle = PALETTE.ink;
        ctx.fillText(c.text, c.x, c.y);
      }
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

    if (kind === "street" || kind === "interior_floor") {
      drawStreetAndInteriorPlatform(ctx, p, time);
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
      // Subtle soft halo behind kibble cluster (lightweight flat disc on mobilePerf)
      if (this.mobilePerf) {
        ctx.fillStyle = paletteRgba("cream", 0.34);
      } else {
        const halo = ctx.createRadialGradient(x, y, 2, x, y, 16);
        halo.addColorStop(0, paletteRgba("cream", 0.55));
        halo.addColorStop(1, paletteRgba("cream", 0));
        ctx.fillStyle = halo;
      }
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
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

}
