import { PALETTE } from "./palette";
import { getCatDimensions, getWeightTier } from "./physics";
import type { CatEntity, Checkpoint, Collectible, Particle, Platform } from "./types";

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
}

interface BuildingSilhouette {
  x: number;
  width: number;
  height: number;
  hasTower?: boolean;
  windows?: boolean;
}

const FAR_BUILDINGS: BuildingSilhouette[] = [
  { x: 0, width: 90, height: 180, hasTower: true },
  { x: 110, width: 130, height: 240 },
  { x: 260, width: 85, height: 150 },
  { x: 370, width: 155, height: 280, hasTower: true },
  { x: 550, width: 110, height: 195 },
  { x: 690, width: 140, height: 260 },
  { x: 860, width: 95, height: 165 },
  { x: 980, width: 160, height: 230, hasTower: true },
];

const MID_BUILDINGS: BuildingSilhouette[] = [
  { x: 0, width: 145, height: 210, windows: true },
  { x: 170, width: 110, height: 265, windows: true },
  { x: 310, width: 165, height: 185, windows: false },
  { x: 500, width: 130, height: 295, windows: true, hasTower: true },
  { x: 660, width: 150, height: 225, windows: true },
  { x: 840, width: 120, height: 250, windows: false },
  { x: 990, width: 150, height: 205, windows: true },
];

export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D;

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

    // 1. Warm cream paper sky
    ctx.fillStyle = PALETTE.cream;
    ctx.fillRect(0, 0, vw, vh);

    // 2. Parallax far & mid monochrome skyline
    this.drawSkyline(FAR_BUILDINGS, world.cameraX * 0.14, vw, vh, PALETTE.mist, 1180, false);
    this.drawSkyline(MID_BUILDINGS, world.cameraX * 0.34, vw, vh, PALETTE.taupe, 1180, true);

    // 3. World-space camera transform
    ctx.save();
    const baseOffsetY = vh * 0.62 - 420;
    ctx.translate(
      Math.round(-world.cameraX + world.shakeX),
      Math.round(-world.cameraY + baseOffsetY + world.shakeY),
    );

    // Platforms / rooftops
    for (const p of world.platforms) {
      if (p.broken) continue;
      if (p.x + p.width < world.cameraX - 180 || p.x > world.cameraX + vw + 180) continue;
      this.drawPlatform(p);
    }

    // Checkpoints (warm rooftop lanterns)
    for (const cp of world.checkpoints) {
      this.drawCheckpoint(cp, world.time);
    }

    // Story chapter goal (Lit Attic Window)
    if (world.goalX !== undefined && world.goalY !== undefined) {
      this.drawGoalWindow(world.goalX, world.goalY, world.time);
    }

    // Collectibles (kibble & cat cans)
    for (const item of world.collectibles) {
      if (item.collected) continue;
      if (item.x < world.cameraX - 80 || item.x > world.cameraX + vw + 80) continue;
      this.drawCollectible(item, world.time);
    }

    // Particles
    for (const pt of world.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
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
      this.drawCat(cat, world.cats.length > 1);
    }

    ctx.restore();
  }

  private drawSkyline(
    buildings: BuildingSilhouette[],
    scrollX: number,
    vw: number,
    vh: number,
    color: string,
    span: number,
    drawWindows: boolean,
  ): void {
    const ctx = this.ctx;
    const offset = ((scrollX % span) + span) % span;
    const startTile = -span;
    const endTile = vw + span;

    for (let tile = startTile; tile <= endTile; tile += span) {
      for (const b of buildings) {
        const bx = tile + b.x - offset;
        if (bx + b.width < -20 || bx > vw + 20) continue;
        const by = vh - b.height;
        ctx.fillStyle = color;
        ctx.fillRect(bx, by, b.width, b.height);

        if (b.hasTower) {
          const tx = bx + b.width * 0.52;
          ctx.fillRect(tx - 16, by - 36, 32, 24);
          ctx.fillRect(tx - 11, by - 12, 4, 12);
          ctx.fillRect(tx + 7, by - 12, 4, 12);
          ctx.beginPath();
          ctx.moveTo(tx - 19, by - 36);
          ctx.lineTo(tx, by - 50);
          ctx.lineTo(tx + 19, by - 36);
          ctx.closePath();
          ctx.fill();
        }

        if (drawWindows && b.windows) {
          ctx.fillStyle = PALETTE.cream;
          const cols = Math.max(2, Math.floor((b.width - 24) / 22));
          const rows = Math.max(2, Math.floor((b.height - 50) / 28));
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              ctx.fillRect(bx + 14 + c * 20, by + 18 + r * 24, 10, 14);
            }
          }
        }
      }
    }
  }

  private drawPlatform(p: Platform): void {
    const ctx = this.ctx;
    if (p.kind === "fragile") {
      // Cracked skylight / fragile wooden grate (breakable when Heavy!)
      ctx.fillStyle = PALETTE.slate;
      ctx.fillRect(p.x, p.y, p.width, p.height);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x + 1, p.y + 1, p.width - 2, p.height - 2);
      // Diagonal crack lines indicating heavy cat can smash through
      ctx.beginPath();
      ctx.moveTo(p.x + p.width * 0.25, p.y);
      ctx.lineTo(p.x + p.width * 0.38, p.y + p.height * 0.55);
      ctx.lineTo(p.x + p.width * 0.3, p.y + p.height);
      ctx.moveTo(p.x + p.width * 0.68, p.y);
      ctx.lineTo(p.x + p.width * 0.58, p.y + p.height * 0.6);
      ctx.lineTo(p.x + p.width * 0.72, p.y + p.height);
      ctx.stroke();
      return;
    }

    if (p.kind === "bridge") {
      // Thin metal catwalk / pipe ledge
      ctx.fillStyle = PALETTE.graphite;
      ctx.fillRect(p.x, p.y, p.width, p.height);
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(p.x, p.y, p.width, 4);
      return;
    }

    // Main architectural rooftop block
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(p.x, p.y, p.width, p.height);

    // Top ink cornice lip
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(p.x - 4, p.y, p.width + 8, 10);

    // Optional rooftop safety railing (matches concept sheet!)
    if (p.hasRailing) {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + 8, p.y - 16);
      ctx.lineTo(p.x + p.width - 8, p.y - 16);
      for (let rx = p.x + 12; rx < p.x + p.width - 8; rx += 26) {
        ctx.moveTo(rx, p.y - 16);
        ctx.lineTo(rx, p.y);
      }
      ctx.stroke();
    }

    // Optional vertical signage panel (like the concept sheet billboard, original text)
    if (p.signText) {
      const sw = 34;
      const sh = 112;
      const sx = p.x + 22;
      const sy = p.y - sh;
      ctx.fillStyle = PALETTE.cream;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = "700 13px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const chars = p.signText.split("");
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, sx + sw / 2, sy + 20 + idx * 19);
      });
    }

    // Minimalist building facade windows
    const cols = p.windowCols ?? Math.min(6, Math.max(2, Math.floor((p.width - 40) / 36)));
    const rows = p.windowRows ?? 4;
    ctx.fillStyle = PALETTE.mist;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = p.x + 22 + c * 32;
        const wy = p.y + 28 + r * 36;
        if (wx + 18 < p.x + p.width - 14 && wy + 22 < p.y + p.height - 10) {
          ctx.fillRect(wx, wy, 16, 20);
        }
      }
    }
  }

  private drawCollectible(item: Collectible, time: number): void {
    const ctx = this.ctx;
    const bob = Math.sin(time * 3.4 + item.bobOffset) * 3.5;
    const x = item.x;
    const y = item.y + bob;

    if (item.kind === "kibble") {
      // 3 tiny rounded kibble nuggets (exact visual nod to the sheet)
      ctx.fillStyle = PALETTE.graphite;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      const offsets = [
        [-6, 3],
        [6, 3],
        [0, -4],
      ];
      for (const [ox, oy] of offsets) {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      return;
    }

    // Cat Can (ねこ缶 inspired minimalist tin with tiny cat emblem + gleam strokes)
    ctx.save();
    ctx.translate(x, y);

    // Subtle gleam rays above can
    ctx.strokeStyle = PALETTE.slate;
    ctx.lineWidth = 1.5;
    const gleam = 0.7 + 0.3 * Math.sin(time * 5 + item.bobOffset);
    ctx.globalAlpha = gleam;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(0, -18);
    ctx.moveTo(-11, -21);
    ctx.lineTo(-7, -16);
    ctx.moveTo(11, -21);
    ctx.lineTo(7, -16);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Can body
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-16, -12, 32, 24, 5);
    ctx.fill();
    ctx.stroke();

    // Rim ellipse
    ctx.fillStyle = PALETTE.mist;
    ctx.beginPath();
    ctx.ellipse(0, -10, 15, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Label band + tiny cat face silhouette
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(-15, -3, 30, 12);
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(0, 3.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // tiny ears
    ctx.beginPath();
    ctx.moveTo(-4, 1);
    ctx.lineTo(-4.5, -2.5);
    ctx.lineTo(-1, 0);
    ctx.moveTo(4, 1);
    ctx.lineTo(4.5, -2.5);
    ctx.lineTo(1, 0);
    ctx.fill();

    ctx.restore();
  }

  private drawCheckpoint(cp: Checkpoint, time: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cp.x, cp.y);

    // Slim rooftop lamp post
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -64);
    ctx.lineTo(14, -64);
    ctx.stroke();

    // Lantern glow when activated
    if (cp.activated) {
      const pulse = 18 + Math.sin(time * 4) * 3;
      ctx.fillStyle = "rgba(17, 17, 17, 0.08)";
      ctx.beginPath();
      ctx.arc(14, -56, pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = cp.activated ? PALETTE.cream : PALETTE.taupe;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(8, -62, 12, 14, 4);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawGoalWindow(x: number, y: number, time: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);

    // Attic shelter silhouette
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(-48, -96, 96, 96);
    ctx.beginPath();
    ctx.moveTo(-56, -96);
    ctx.lineTo(0, -132);
    ctx.lineTo(56, -96);
    ctx.closePath();
    ctx.fill();

    // Soft glowing warm cream window (Home beacon)
    const glow = 0.88 + 0.12 * Math.sin(time * 3);
    ctx.globalAlpha = glow;
    ctx.fillStyle = PALETTE.cream;
    ctx.fillRect(-20, -76, 40, 44);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(0, -32);
    ctx.moveTo(-20, -54);
    ctx.lineTo(20, -54);
    ctx.stroke();

    // Subtle label above roof
    ctx.fillStyle = PALETTE.graphite;
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EV · BÖLÜM SONU", 0, -142);

    ctx.restore();
  }

  private drawCat(cat: CatEntity, showNameTag: boolean): void {
    const ctx = this.ctx;
    const dims = getCatDimensions(cat.weight);
    const tier = getWeightTier(cat.weight);
    const chonk = cat.weight / 100;

    ctx.save();
    ctx.translate(cat.x, cat.y);

    // Soft ground shadow
    if (cat.grounded) {
      ctx.fillStyle = "rgba(17, 17, 17, 0.18)";
      ctx.beginPath();
      ctx.ellipse(0, 1, dims.width * 0.48, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Motion lines (exact nod to the concept sheet: jump trail / fall speed lines!)
    if (cat.animState === "jump" || cat.burnTimer > 0) {
      ctx.strokeStyle = PALETTE.slate;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-cat.facing * (dims.width * 0.62), -dims.height * 0.2);
      ctx.lineTo(-cat.facing * (dims.width * 0.92), -dims.height * 0.05);
      ctx.moveTo(-cat.facing * (dims.width * 0.56), -dims.height * 0.45);
      ctx.lineTo(-cat.facing * (dims.width * 0.85), -dims.height * 0.34);
      ctx.stroke();
    } else if (cat.animState === "fall" || cat.animState === "slam") {
      ctx.strokeStyle = PALETTE.slate;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, -dims.height - 16);
      ctx.lineTo(-10, -dims.height - 4);
      ctx.moveTo(6, -dims.height - 20);
      ctx.lineTo(6, -dims.height - 6);
      ctx.stroke();
    }

    // Apply facing + squash & stretch anchored at feet
    ctx.scale(cat.facing * cat.squashX, cat.squashY);

    // Slight body tilt when jumping/falling
    let tilt = 0;
    if (cat.animState === "jump") tilt = -0.18;
    else if (cat.animState === "fall") tilt = 0.14;
    else if (cat.animState === "slam") tilt = 0.25;
    else if (cat.animState === "run") tilt = Math.sin(cat.animTime * 16) * 0.04;
    ctx.rotate(tilt);

    const rx = dims.width * 0.5;
    const ry = dims.height * (0.46 + chonk * 0.08);
    const bodyCy = -ry - 3;

    // Tail
    const tailWave = Math.sin(cat.animTime * (cat.animState === "run" ? 14 : 4)) * 5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-rx * 0.78, bodyCy);
    ctx.quadraticCurveTo(-rx * 1.18, bodyCy - 10 + tailWave, -rx * 1.05, bodyCy - 20 + tailWave);
    ctx.stroke();

    // Animated little paws
    const stride = cat.animState === "run" ? Math.sin(cat.animTime * 18) * 6 : 0;
    const airTuck = cat.grounded ? 0 : -4;
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    const paws = [
      [-rx * 0.45 - stride, -3 + airTuck],
      [rx * 0.42 + stride, -3 + airTuck],
    ];
    for (const [px, py] of paws) {
      ctx.beginPath();
      ctx.ellipse(px, py, 6, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Main plump body (smoothly morphs from slim to super-round heavy cat!)
    ctx.fillStyle = cat.coatStyle === "tuxedo" ? PALETTE.cream : PALETTE.mist;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, bodyCy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Characteristic ink back patch (clipped cleanly inside body)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, bodyCy, rx - 1, ry - 1, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = cat.coatStyle === "tuxedo" ? PALETTE.ink : PALETTE.graphite;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.35, bodyCy - ry * 0.35, rx * 0.52, ry * 0.56, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Head (nestles adorably into chonky shoulders as weight rises!)
    const headX = rx * (0.64 - chonk * 0.16);
    const headY = bodyCy - ry * (0.36 - chonk * 0.12);
    const headR = 12.5 + chonk * 1.5;

    // Ears
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.moveTo(headX - 8, headY - headR * 0.65);
    ctx.lineTo(headX - 10, headY - headR * 1.45);
    ctx.lineTo(headX - 1, headY - headR * 0.9);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(headX + 2, headY - headR * 0.85);
    ctx.lineTo(headX + 8, headY - headR * 1.48);
    ctx.lineTo(headX + 10, headY - headR * 0.6);
    ctx.closePath();
    ctx.fill();

    // Head circle
    ctx.fillStyle = cat.coatStyle === "tuxedo" ? PALETTE.cream : PALETTE.mist;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Forehead tuxedo cap
    ctx.save();
    ctx.beginPath();
    ctx.arc(headX, headY, headR - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = cat.coatStyle === "tuxedo" ? PALETTE.ink : PALETTE.graphite;
    ctx.beginPath();
    ctx.ellipse(headX - 1, headY - headR * 0.55, headR * 0.9, headR * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Minimalist eyes + tiny mouth
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(headX + 4.5, headY + 0.5, 1.8, 0, Math.PI * 2);
    ctx.arc(headX + 9.5, headY + 0.5, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Tiny cute 'w' snout
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(headX + 5.5, headY + 4.5);
    ctx.lineTo(headX + 7, headY + 5.8);
    ctx.lineTo(headX + 8.5, headY + 4.5);
    ctx.stroke();

    // Heavy tier chubby cheek puff cue
    if (tier === "heavy") {
      ctx.fillStyle = PALETTE.taupe;
      ctx.beginPath();
      ctx.arc(headX + 1.5, headY + 5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Co-op name badge above cat when 2 cats are active
    if (showNameTag) {
      ctx.fillStyle = PALETTE.ink;
      ctx.font = "700 10px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(cat.name, cat.x, cat.y - dims.height - 14);
    }
  }
}
