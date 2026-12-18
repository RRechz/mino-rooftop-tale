import { PALETTE, paletteRgba } from "./palette";
import { getCatDimensions, getWeightTier } from "./physics";
import type { CatEntity, CoatStyle, WeightTier } from "./types";

export interface CatRenderOptions {
  time: number;
  showNameTag: boolean;
  justAteTimer?: number; // > 0 right after eating kibble/can -> happy ^ω^ expression!
}

const HERO_SCALE = 1.26;

interface CatPoseMetrics {
  chonk: number;
  chonkCurve: number;
  tier: WeightTier;
  rx: number;
  ry: number;
  bodyCy: number;
  headX: number;
  headY: number;
  headR: number;
  neckX: number;
  neckY: number;
  stride: number;
  gallopPhase: number;
  gallopHop: number;
  tuck: number;
  phaseOffset: number;
  breath: number;
  isIdle: boolean;
  isRun: boolean;
  isJump: boolean;
  isFall: boolean;
  isSlam: boolean;
  isAirTuck: boolean;
  isHappy: boolean;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function safeNum(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function fract(v: number): number {
  return v - Math.floor(v);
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

function getCoatBaseColor(coat: CoatStyle): string {
  switch (coat) {
    case "calico-mono":
    case "tabby":
      return PALETTE.mist;
    case "van":
    case "tuxedo":
      return PALETTE.cream;
  }
}

function evalCubicPoint(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
  t: number,
): { x: number; y: number; tx: number; ty: number } {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  const x = uu * u * p0x + 3 * uu * t * p1x + 3 * u * tt * p2x + tt * t * p3x;
  const y = uu * u * p0y + 3 * uu * t * p1y + 3 * u * tt * p2y + tt * t * p3y;

  const dx =
    3 * uu * (p1x - p0x) + 6 * u * t * (p2x - p1x) + 3 * tt * (p3x - p2x);
  const dy =
    3 * uu * (p1y - p0y) + 6 * u * t * (p2y - p1y) + 3 * tt * (p3y - p2y);
  const len = Math.hypot(dx, dy) || 1;
  return { x, y, tx: dx / len, ty: dy / len };
}

function computePoseMetrics(
  cat: CatEntity,
  dims: { width: number; height: number },
  justAteTimer: number,
): CatPoseMetrics {
  const weight = clamp(cat.weight, 0, 100);
  const chonk = weight / 100;
  const chonkCurve = chonk * chonk;
  const tier = getWeightTier(weight);
  const animTime = safeNum(cat.animTime, 0);
  const vx = safeNum(cat.vx, 0);

  const isIdle = cat.animState === "idle";
  const isRun = cat.animState === "run";
  const isJump = cat.animState === "jump";
  const isFall = cat.animState === "fall";
  const isSlam = cat.animState === "slam";
  const isAirTuck = isFall || isSlam;
  const isHappy = justAteTimer > 0;

  const phaseOffset = cat.id === "p2" ? 1.85 : 0;
  const gallopFreq = 13.5 - chonk * 2.8;
  const gallopPhase = animTime * gallopFreq + phaseOffset;
  const stride = isRun ? Math.sin(gallopPhase) : 0;
  const speedRatio = clamp(Math.abs(vx) / 310, 0, 1.2);
  const gallopHop = isRun ? Math.max(0, Math.sin(gallopPhase * 2 - 0.5)) * (3.6 - chonk * 1.4) * Math.max(0.4, speedRatio) : 0;
  const tuck = isSlam ? 1 : isFall ? 0.62 : 0;
  const breath = isIdle ? Math.sin(animTime * 2.6 + phaseOffset) * (0.022 + chonk * 0.014) : 0;

  // Dramatic silhouette morph:
  // Light: sleek athletic arch; Normal: cozy curved back; Heavy: pear-shaped chonky loaf
  const poseStretchX = isRun
    ? 1.07 + Math.abs(stride) * (0.065 - chonk * 0.02)
    : isJump
      ? 1.1 - chonk * 0.05
      : isAirTuck
        ? 0.88 - tuck * 0.07
        : 1 + breath * 0.6;
  const poseStretchY = isRun
    ? 0.92 - stride * (0.04 - chonk * 0.015)
    : isJump
      ? 0.9 + chonk * 0.02
      : isAirTuck
        ? 1.08 + tuck * 0.08
        : 1 - breath * 0.7;

  const rx = dims.width * (0.45 + chonk * 0.1) * poseStretchX;
  const ry = dims.height * (0.33 + chonk * 0.19) * poseStretchY;

  // Ground clearance: higher athletic belly when light, cozy low loaf when heavy
  const groundClearance = isAirTuck ? 4.8 : Math.max(2.2, 6.8 - chonk * 4.5);
  const bodyCy = -ry - groundClearance;

  // Head placement: proud & elevated on sleek neck when light; nestled adorably into shoulders when heavy
  const headR = 11.4 + chonk * 2.3;
  const headX =
    rx * (0.78 - chonk * 0.28 - tuck * 0.17) +
    (isRun ? stride * 1.7 : 0) +
    (isJump ? 2.6 : 0);
  const headY =
    bodyCy -
    ry * (0.52 - chonk * 0.3 - tuck * 0.2) +
    chonkCurve * 2.6 +
    (isRun ? -Math.max(0, stride) * 1.3 : 0) +
    (isIdle ? Math.sin(animTime * 2.6 + phaseOffset) * 0.6 : 0);

  const neckX = headX - headR * (0.34 - chonk * 0.08);
  const neckY = headY + headR * (0.64 - chonk * 0.08);

  return {
    chonk,
    chonkCurve,
    tier,
    rx,
    ry,
    bodyCy,
    headX,
    headY,
    headR,
    neckX,
    neckY,
    stride,
    gallopPhase,
    gallopHop,
    tuck,
    phaseOffset,
    breath,
    isIdle,
    isRun,
    isJump,
    isFall,
    isSlam,
    isAirTuck,
    isHappy,
  };
}

/**
 * Traces the sculptural body silhouette:
 * - Light: sleek athletic arched spine with graceful tapered waist.
 * - Normal: soft rounded back and cozy tummy.
 * - Heavy: iconic Muchineko pear-shaped chonky loaf with low plush belly & plump haunch.
 */
function traceCatBodyPath(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  bodyCy: number,
  chonk: number,
  tuck: number,
): void {
  const pear = clamp(chonk * 0.92 + chonk * chonk * 0.28, 0, 1) * (1 - tuck * 0.34);
  const sleekArch = clamp((0.4 - chonk) / 0.4, 0, 1) * (1 - tuck * 0.5);

  const topY = bodyCy - ry * (1 + sleekArch * 0.07 - tuck * 0.04);
  const botY = bodyCy + ry * (1 + pear * 0.1 - sleekArch * 0.06);
  const rightX = rx * (1 + pear * 0.06);
  const leftX = -rx * (1 + pear * 0.14);
  const rightMidY = bodyCy + ry * (0.04 + pear * 0.24);
  const leftMidY = bodyCy + ry * (0.06 + pear * 0.28);

  const topCtrlR = rx * (0.54 - pear * 0.17);
  const topCtrlL = rx * (0.56 - pear * 0.16);
  const botCtrlR = rx * (0.55 + pear * 0.17);
  const botCtrlL = rx * (0.56 + pear * 0.23);
  const upCtrlR = ry * (0.54 + pear * 0.12);
  const downCtrlR = ry * (0.5 - pear * 0.1);
  const upCtrlL = ry * (0.55 + pear * 0.15);
  const downCtrlL = ry * (0.5 - pear * 0.1);

  ctx.moveTo(0, topY);
  ctx.bezierCurveTo(topCtrlR, topY, rightX, rightMidY - upCtrlR, rightX, rightMidY);
  ctx.bezierCurveTo(rightX, rightMidY + downCtrlR, botCtrlR, botY, 0, botY);
  ctx.bezierCurveTo(-botCtrlL, botY, leftX, leftMidY + downCtrlL, leftX, leftMidY);
  ctx.bezierCurveTo(leftX, leftMidY - upCtrlL, -topCtrlL, topY, 0, topY);
  ctx.closePath();
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  dims: { width: number; height: number },
  chonk: number,
): void {
  const airFactor = cat.grounded ? 1 : clamp(1 - Math.abs(safeNum(cat.vy)) / 920, 0.35, 0.72);
  const shadowRx = dims.width * HERO_SCALE * (0.44 + chonk * 0.12) * airFactor;
  const shadowRy = (3.4 + chonk * 1.9) * airFactor;

  ctx.save();
  ctx.fillStyle = paletteRgba("ink", cat.grounded ? 0.17 + chonk * 0.08 : 0.09);
  ctx.beginPath();
  ctx.ellipse(0, 0.8, shadowRx, shadowRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCatMotionLines(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  dims: { width: number; height: number },
  chonk: number,
): void {
  const w = dims.width * HERO_SCALE;
  const h = dims.height * HERO_SCALE;
  const animTime = safeNum(cat.animTime, 0);
  const vx = safeNum(cat.vx, 0);
  const vy = safeNum(cat.vy, 0);

  ctx.save();
  ctx.lineCap = "round";

  if (cat.animState === "run") {
    const speedFactor = clamp(Math.abs(vx) / 260, 0, 1);
    if (speedFactor > 0.22 || cat.burnTimer > 0) {
      const backDir = -cat.facing;
      const cycle = fract(animTime * 9.5);
      const lines: readonly [number, number, number][] = [
        [-h * 0.78, 20, 0],
        [-h * 0.48, 30, 0.34],
        [-h * 0.18, 17, 0.67],
      ];
      for (let i = 0; i < lines.length; i++) {
        const [ly, baseLen, phase] = lines[i];
        const p = fract(cycle + phase);
        const startX = backDir * (w * 0.54 + p * 14);
        const len = baseLen * (0.65 + speedFactor * 0.5) * (cat.burnTimer > 0 ? 1.38 : 1);
        ctx.strokeStyle = i === 1 && cat.burnTimer > 0 ? PALETTE.ink : PALETTE.slate;
        ctx.globalAlpha = (1 - p * 0.55) * (0.45 + speedFactor * 0.45);
        ctx.lineWidth = i === 1 ? 2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(startX, ly);
        ctx.lineTo(startX + backDir * len, ly);
        ctx.stroke();
      }
    }
  } else if (cat.animState === "jump") {
    const backDir = -cat.facing;
    ctx.strokeStyle = PALETTE.slate;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -animTime * 50;

    ctx.beginPath();
    ctx.moveTo(backDir * (w * 0.44), -h * 0.16);
    ctx.quadraticCurveTo(backDir * (w * 0.74), h * 0.08, backDir * (w * 0.94), h * 0.42);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.graphite;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(backDir * (w * 0.28), -h * 0.02);
    ctx.quadraticCurveTo(backDir * (w * 0.54), h * 0.18, backDir * (w * 0.7), h * 0.46);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (cat.animState === "fall" || cat.animState === "slam") {
    const isSlam = cat.animState === "slam";
    const lineCount = isSlam ? 5 : 3;
    const spreadX = w * (isSlam ? 0.5 : 0.36);

    for (let i = 0; i < lineCount; i++) {
      const frac = i / Math.max(1, lineCount - 1) - 0.5;
      const lx = frac * spreadX * 2;
      const p = fract(animTime * (isSlam ? 11.5 : 6.5) + i * 0.27);
      const topOffset = h + 10 + (1 - p) * (isSlam ? 28 : 16);
      const len = (isSlam ? 24 : 14) + (i % 2) * 5;

      ctx.strokeStyle = isSlam && i % 2 === 0 ? PALETTE.ink : PALETTE.slate;
      ctx.globalAlpha = 0.42 + (1 - p) * 0.52;
      ctx.lineWidth = isSlam ? 2.1 : 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, -topOffset);
      ctx.lineTo(lx, -topOffset - len);
      ctx.stroke();
    }

    if (isSlam || (chonk >= 0.7 && vy > 340)) {
      ctx.strokeStyle = isSlam ? PALETTE.ink : PALETTE.slate;
      ctx.globalAlpha = isSlam ? 0.78 : 0.48;
      ctx.lineWidth = isSlam ? 2.1 : 1.4;
      ctx.beginPath();
      ctx.arc(0, -h * 0.34, w * 0.56, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawBurnAuraAndPuffs(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  dims: { width: number; height: number },
  worldTime: number,
): void {
  const norm = clamp(cat.burnTimer / 0.2, 0, 1);
  const w = dims.width * HERO_SCALE;
  const h = dims.height * HERO_SCALE;
  const backDir = -cat.facing;

  ctx.save();
  // Kinetic Bauhaus echo ring
  ctx.strokeStyle = paletteRgba("ink", norm * 0.48);
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.ellipse(
    backDir * (1 - norm) * 16,
    -h * 0.5,
    w * (0.55 + (1 - norm) * 0.24),
    h * (0.5 + (1 - norm) * 0.16),
    0,
    0,
    Math.PI * 2,
  );
  ctx.stroke();

  // Warm cream radial aura
  const auraGrad = ctx.createRadialGradient(0, -h * 0.5, 4, 0, -h * 0.5, w * 0.85);
  auraGrad.addColorStop(0, paletteRgba("cream", norm * 0.58));
  auraGrad.addColorStop(1, paletteRgba("cream", 0));
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(0, -h * 0.5, w * 0.85, 0, Math.PI * 2);
  ctx.fill();

  // Trailing zoomies effort puff clouds
  for (let i = 0; i < 3; i++) {
    const p = fract(1 - norm + i * 0.28);
    const px = backDir * (w * 0.45 + p * 38);
    const py = -h * (0.28 + i * 0.22) + Math.sin(worldTime * 18 + i * 2) * 3.2;
    const pr = 4 + p * 5.2;
    ctx.fillStyle = paletteRgba("cream", (1 - p) * norm * 0.88);
    ctx.strokeStyle = paletteRgba("slate", (1 - p) * norm * 0.88);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Lush multi-segment tapered Bézier tail with 3 dynamic control points (p0 -> p1 -> p2 -> p3).
 * Drawn as a filled tapered plush polygon with crisp ink contour and coat-specific markings.
 */
function drawCatTail(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  pose: CatPoseMetrics,
): void {
  const { rx, ry, bodyCy, chonk, phaseOffset, tuck, gallopPhase } = pose;
  const animTime = safeNum(cat.animTime, 0);
  const vx = safeNum(cat.vx, 0);
  const vy = safeNum(cat.vy, 0);
  const velDrag = clamp(Math.abs(vx) / 340, 0, 1);
  const vyFactor = clamp(vy / 520, -1, 1);

  const p0x = -rx * (0.8 + chonk * 0.05);
  const p0y = bodyCy + ry * (0.04 + chonk * 0.14);

  let p1x: number;
  let p1y: number;
  let p2x: number;
  let p2y: number;
  let p3x: number;
  let p3y: number;

  if (pose.isAirTuck) {
    // Tucked snugly around cannonball haunch
    p1x = p0x - rx * (0.48 - tuck * 0.15);
    p1y = p0y + ry * 0.18;
    p2x = p0x - rx * (0.36 - tuck * 0.16);
    p2y = p0y + ry * (0.72 - tuck * 0.06);
    p3x = p0x + rx * (0.16 + tuck * 0.14);
    p3y = p0y + ry * (0.64 - tuck * 0.06);
  } else if (pose.isRun) {
    // Perky S-curve streaming behind with lively gallop wave
    const waveA = Math.sin(gallopPhase - 0.7) * (5.2 - chonk * 1.4);
    const waveB = Math.sin(gallopPhase - 1.7) * (6.8 - chonk * 1.6);
    p1x = p0x - rx * (0.44 + velDrag * 0.14);
    p1y = p0y - 4 + waveA * 0.55;
    p2x = p0x - rx * (0.86 + velDrag * 0.18);
    p2y = p0y - 12 - waveB * 0.4;
    p3x = p0x - rx * (1.16 + velDrag * 0.18);
    p3y = p0y - 6 + waveB;
  } else if (pose.isJump) {
    // Swept aerodynamic S-trail reacting to upward/forward velocity
    const wave = Math.sin(animTime * 9 + phaseOffset) * 3.2;
    p1x = p0x - rx * 0.42;
    p1y = p0y + 4 + vyFactor * 4 + wave * 0.5;
    p2x = p0x - rx * 0.78;
    p2y = p0y + 14 + vyFactor * 6 - wave * 0.6;
    p3x = p0x - rx * 1.04;
    p3y = p0y + 22 + vyFactor * 4 + wave;
  } else {
    // Idle: graceful upright question-mark S-curve with gentle sway + playful periodic tip flick
    const slowSway = Math.sin(animTime * 2.0 + phaseOffset) * 4.4;
    const flickCycle = (animTime + phaseOffset * 0.7) % 3.2;
    const tipFlick =
      flickCycle < 0.36
        ? Math.sin((flickCycle / 0.36) * Math.PI * 2) * (1 - flickCycle / 0.36) * 8.5
        : 0;
    p1x = p0x - rx * 0.54 + slowSway * 0.25;
    p1y = p0y - 5;
    p2x = p0x - rx * 0.62 + slowSway * 0.65;
    p2y = p0y - (21 - chonk * 3);
    p3x = p0x - rx * 0.18 + slowSway + tipFlick;
    p3y = p0y - (27 - chonk * 4.2) + Math.abs(tipFlick) * 0.22;
  }

  // Sample tapered plush outline along the cubic Bézier
  const steps = 12;
  const baseHalfW = 3.4 + chonk * 0.85;
  const tipHalfW = 2.05 + chonk * 0.35;
  const leftPts: Array<{ x: number; y: number }> = [];
  const rightPts: Array<{ x: number; y: number }> = [];
  const spinePts: Array<{ x: number; y: number; nx: number; ny: number; r: number }> = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = evalCubicPoint(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, t);
    const nx = -pt.ty;
    const ny = pt.tx;
    // Fluffy taper: thick base -> gently plush mid -> rounded tip
    const taper = 1 - t * 0.38 + Math.sin(t * Math.PI) * 0.16;
    const r = tipHalfW + (baseHalfW - tipHalfW) * Math.max(0, taper);
    spinePts.push({ x: pt.x, y: pt.y, nx, ny, r });
    leftPts.push({ x: pt.x + nx * r, y: pt.y + ny * r });
    rightPts.push({ x: pt.x - nx * r, y: pt.y - ny * r });
  }

  const tailFill =
    cat.coatStyle === "tuxedo"
      ? PALETTE.ink
      : cat.coatStyle === "van"
        ? PALETTE.graphite
        : cat.coatStyle === "tabby"
          ? PALETTE.taupe
          : PALETTE.mist;

  const traceTailOutline = () => {
    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i <= steps; i++) {
      ctx.lineTo(leftPts[i].x, leftPts[i].y);
    }
    // Rounded fluffy tip cap
    const end = spinePts[steps];
    const tipAngle = Math.atan2(end.ny, end.nx);
    ctx.arc(end.x, end.y, end.r, tipAngle, tipAngle + Math.PI, true);
    for (let i = steps - 1; i >= 0; i--) {
      ctx.lineTo(rightPts[i].x, rightPts[i].y);
    }
    ctx.closePath();
  };

  ctx.save();
  ctx.fillStyle = tailFill;
  traceTailOutline();
  ctx.fill();

  // Clipped coat markings inside the tapered tail
  ctx.save();
  traceTailOutline();
  ctx.clip();

  if (cat.coatStyle === "tuxedo") {
    // Classic white-tipped tuxedo tail!
    const tip = spinePts[steps];
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, tip.r * 1.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (cat.coatStyle === "tabby") {
    // Crisp dark ink mackerel rings along the tail
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    for (const idx of [3, 6, 9]) {
      const s = spinePts[idx];
      ctx.beginPath();
      ctx.moveTo(s.x - s.nx * (s.r + 1.5), s.y - s.ny * (s.r + 1.5));
      ctx.lineTo(s.x + s.nx * (s.r + 1.5), s.y + s.ny * (s.r + 1.5));
      ctx.stroke();
    }
    const tip = spinePts[steps];
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, tip.r * 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (cat.coatStyle === "van") {
    // Signature dark graphite/ink fluffy Van tail with soft subtle mist ring
    const mid = spinePts[6];
    ctx.strokeStyle = paletteRgba("mist", 0.5);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(mid.x - mid.nx * (mid.r + 1), mid.y - mid.ny * (mid.r + 1));
    ctx.lineTo(mid.x + mid.nx * (mid.r + 1), mid.y + mid.ny * (mid.r + 1));
    ctx.stroke();
  } else if (cat.coatStyle === "calico-mono") {
    // Artistic graphite & taupe calico patches on tail
    const sA = spinePts[4];
    const sB = spinePts[9];
    ctx.fillStyle = PALETTE.graphite;
    ctx.beginPath();
    ctx.arc(sA.x, sA.y, sA.r * 1.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.taupe;
    ctx.beginPath();
    ctx.arc(sB.x, sB.y, sB.r * 1.65, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle underside cel-shading along tail
  ctx.strokeStyle = paletteRgba("ink", 0.16);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rightPts[0].x, rightPts[0].y);
  for (let i = 1; i <= steps; i++) {
    ctx.lineTo(rightPts[i].x, rightPts[i].y);
  }
  ctx.stroke();
  ctx.restore();

  // Crisp outer ink contour
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = "round";
  traceTailOutline();
  ctx.stroke();
  ctx.restore();
}

/**
 * Articulated limbs & paws with subtle leg stems, tuxedo white mittens, and cute #BEBBAD toe-bean pads
 * visible on lifted paws during jumps!
 */
function drawCatLimbs(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  pose: CatPoseMetrics,
  side: "far" | "near",
): void {
  const { rx, ry, bodyCy, chonk, gallopPhase, tuck } = pose;
  const isFar = side === "far";

  const legFill = isFar
    ? cat.coatStyle === "tuxedo"
      ? PALETTE.graphite
      : PALETTE.taupe
    : cat.coatStyle === "tuxedo"
      ? PALETTE.ink
      : getCoatBaseColor(cat.coatStyle);

  const pawFill = isFar
    ? cat.coatStyle === "calico-mono" || cat.coatStyle === "tabby"
      ? PALETTE.taupe
      : PALETTE.mist
    : PALETTE.cream;

  const pawW = 5.5 - chonk * 0.35;
  const pawH = 3.4 + (1 - chonk) * 0.45;
  const phaseShift = isFar ? 0.58 : 0;
  const sideOffsetX = isFar ? 3.2 : -1.2;

  // Anchored cleanly at y = 0 when idle/standing (bottom of paw touches y = 0!)
  let backX = -rx * (0.44 - chonk * 0.06) + sideOffsetX;
  let backY = -pawH;
  let backRot = 0;

  let frontX = rx * (0.42 - chonk * 0.06) + sideOffsetX;
  let frontY = -pawH;
  let frontRot = 0;

  let showBackBeans = false;
  let showFrontBeans = false;

  if (pose.isRun) {
    const s = Math.sin(gallopPhase + phaseShift);
    const liftBack = Math.max(0, -s);
    const liftFront = Math.max(0, s);
    const reach = 10.2 - chonk * 3.6;

    backX = -rx * 0.44 - s * reach + sideOffsetX * 0.6;
    backY = -pawH - liftBack * (6.2 - chonk * 2.1);
    backRot = s * 0.52;

    frontX = rx * 0.44 + s * reach + sideOffsetX * 0.6;
    frontY = -pawH - liftFront * (6.8 - chonk * 2.1);
    frontRot = -s * 0.55;
  } else if (pose.isJump) {
    // Stretched superman leap — lifted paws show adorable #BEBBAD toe-bean pads!
    backX = -rx * 0.68 + sideOffsetX * 0.7;
    backY = bodyCy + ry * 0.94 + (isFar ? -1.4 : 1.4);
    backRot = 0.58;
    showBackBeans = !isFar;

    frontX = rx * 0.72 + sideOffsetX * 0.6;
    frontY = bodyCy + ry * 0.42 + (isFar ? -2.2 : 1.4);
    frontRot = -0.62;
    showFrontBeans = !isFar;
  } else if (pose.isAirTuck) {
    // Tucked snugly underneath round cannonball loaf
    backX = -rx * (0.32 - tuck * 0.07) + sideOffsetX * 0.5;
    backY = bodyCy + ry * (0.96 - tuck * 0.05);
    backRot = -0.26;

    frontX = rx * (0.32 - tuck * 0.07) + sideOffsetX * 0.5;
    frontY = bodyCy + ry * (0.96 - tuck * 0.05);
    frontRot = 0.26;
  } else if (chonk > 0.65) {
    // Heavy loaf: stubby neat paws tucked close under plush belly, still grounded at y = 0
    backX = -rx * 0.35 + sideOffsetX * 0.5;
    frontX = rx * 0.34 + sideOffsetX * 0.5;
    backY = -pawH;
    frontY = -pawH;
  }

  const hipX = -rx * 0.42 + sideOffsetX * 0.5;
  const hipY = bodyCy + ry * 0.48;
  const shoulderX = rx * 0.42 + sideOffsetX * 0.5;
  const shoulderY = bodyCy + ry * 0.44;

  const drawLimb = (
    anchorX: number,
    anchorY: number,
    px: number,
    py: number,
    rot: number,
    showBeans: boolean,
  ) => {
    ctx.save();
    // Subtle articulated leg stem connecting torso to paw (skip when heavily loafed & tucked)
    const dist = Math.hypot(px - anchorX, py - anchorY);
    if (dist > 4.5 && !pose.isAirTuck) {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = (isFar ? 6.2 : 6.8) - chonk * 0.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.strokeStyle = legFill;
      ctx.lineWidth = (isFar ? 3.4 : 3.9) - chonk * 0.5;
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(px, py);
      ctx.stroke();
    }

    // Rounded paw mitten
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.fillStyle = pawFill;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = isFar ? 1.65 : 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 0, pawW, pawH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (showBeans) {
      // Adorable #BEBBAD (PALETTE.taupe) paw pad beans on lifted jump paws!
      ctx.fillStyle = PALETTE.taupe;
      // Main metacarpal pad
      ctx.beginPath();
      ctx.ellipse(-0.4, 0.7, 1.5, 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      // Three tiny toe beans
      ctx.beginPath();
      ctx.arc(1.7, -1.0, 0.72, 0, Math.PI * 2);
      ctx.arc(2.4, 0.25, 0.72, 0, Math.PI * 2);
      ctx.arc(1.5, 1.45, 0.68, 0, Math.PI * 2);
      ctx.fill();
    } else if (!isFar) {
      // Crisp tiny toe-line notch on grounded/running near paws
      ctx.strokeStyle = paletteRgba("ink", 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pawW * 0.42, 0.2);
      ctx.lineTo(pawW * 0.76, 0.8);
      ctx.stroke();
    }

    ctx.restore();
  };

  drawLimb(hipX, hipY, backX, backY, backRot, showBackBeans);
  drawLimb(shoulderX, shoulderY, frontX, frontY, frontRot, showFrontBeans);
}

function drawBodyCoatMarkings(
  ctx: CanvasRenderingContext2D,
  coat: CoatStyle,
  rx: number,
  ry: number,
  bodyCy: number,
  chonk: number,
): void {
  if (coat === "van") {
    // Pure cream fluffy coat with just a delicate warm mist upper shadow
    ctx.fillStyle = paletteRgba("mist", 0.42);
    ctx.beginPath();
    ctx.ellipse(-rx * 0.14, bodyCy - ry * 0.72, rx * 0.48, ry * 0.26, -0.1, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (coat === "tabby") {
    // Warm mist/taupe dorsal mantle + crisp ink mackerel stripes
    ctx.fillStyle = PALETTE.taupe;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.08, bodyCy - ry * 0.44, rx * 0.9, ry * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.7 + chonk * 1.0;
    ctx.lineCap = "round";
    for (let i = -2; i <= 1; i++) {
      const sx = i * rx * 0.31;
      ctx.beginPath();
      ctx.moveTo(sx, bodyCy - ry * 1.06);
      ctx.quadraticCurveTo(sx - rx * 0.14, bodyCy - ry * 0.22, sx - rx * 0.03, bodyCy + ry * 0.3);
      ctx.stroke();
    }

    // Soft cream tummy crescent
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.ellipse(rx * 0.08, bodyCy + ry * 0.84, rx * 0.74, ry * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (coat === "calico-mono") {
    // Warm mist base with artistic graphite, taupe & ink organic patches + cream belly
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.ellipse(rx * 0.14, bodyCy + ry * 0.66, rx * 0.82, ry * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.taupe;
    ctx.beginPath();
    ctx.ellipse(rx * 0.16, bodyCy - ry * 0.4, rx * 0.54, ry * 0.48, 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.graphite;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.52, bodyCy - ry * 0.18, rx * 0.5, ry * 0.58, -0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.14, bodyCy - ry * 0.66, rx * 0.28, ry * 0.28, -0.1, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Tuxedo: bold ink dorsal saddle & plump haunch patch over crisp cream chest/belly
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.ellipse(-rx * 0.26, bodyCy - ry * 0.36, rx * 0.74, ry * 0.62, -0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(-rx * 0.72, bodyCy + ry * 0.1, rx * 0.38, ry * 0.45, -0.1, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Clipped cel-shading inside the body silhouette:
 * - Warm underside crescent shadow along lower belly & hind leg
 * - Soft upper-spine cream rim highlight for Japanese Bauhaus ink volume
 */
function drawBodyCelShading(
  ctx: CanvasRenderingContext2D,
  coat: CoatStyle,
  rx: number,
  ry: number,
  bodyCy: number,
  chonk: number,
): void {
  // Underside crescent cel-shadow (mist/taupe) along lower belly and hind haunch
  const shadowColor =
    coat === "calico-mono" || coat === "tabby"
      ? paletteRgba("taupe", 0.55)
      : paletteRgba("mist", 0.82);

  ctx.fillStyle = shadowColor;
  ctx.beginPath();
  ctx.ellipse(-rx * 0.18, bodyCy + ry * 0.88, rx * 0.92, ry * 0.42, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // Deeper subtle hind-leg shadow crescent
  ctx.fillStyle = paletteRgba("taupe", coat === "van" ? 0.34 : 0.42);
  ctx.beginPath();
  ctx.ellipse(-rx * 0.64, bodyCy + ry * 0.58, rx * 0.4, ry * 0.46, -0.22, 0, Math.PI * 2);
  ctx.fill();

  // Subtle top-back rim light for crisp illustrated contrast (especially over dark tuxedo saddle)
  ctx.strokeStyle = paletteRgba("cream", coat === "tuxedo" ? 0.26 : 0.45);
  ctx.lineWidth = 1.6 + chonk * 0.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(0, bodyCy - ry * 0.12, rx * 0.74, ry * 0.78, 0, Math.PI * 1.15, Math.PI * 1.72);
  ctx.stroke();
}

/**
 * Hand-inked chest fluff tuft on the front contour of the body.
 */
function drawChestFurTuft(
  ctx: CanvasRenderingContext2D,
  coat: CoatStyle,
  rx: number,
  ry: number,
  bodyCy: number,
  chonk: number,
): void {
  const tuftX = rx * (0.94 + chonk * 0.04);
  const tuftY = bodyCy + ry * (0.14 + chonk * 0.14);
  const fill = coat === "tabby" ? PALETTE.mist : PALETTE.cream;

  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.65;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(tuftX - 2.2, tuftY - 3.2);
  ctx.lineTo(tuftX + 2.6, tuftY - 0.8);
  ctx.lineTo(tuftX - 0.3, tuftY + 1.1);
  ctx.lineTo(tuftX + 2.0, tuftY + 3.0);
  ctx.lineTo(tuftX - 2.6, tuftY + 3.8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Distinct Character Accessories:
 * - Mino (p1): Crisp ink collar (#111111) with a tiny cream-and-ink round bell tag that bobs with movement!
 * - Sora (p2): Warm taupe/graphite fluttering neck scarf with 2 short trailing ribbon tails waving behind velocity!
 */
function drawCharacterAccessory(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  pose: CatPoseMetrics,
  worldTime: number,
): void {
  const { neckX, neckY, headR, chonk, gallopPhase } = pose;
  const vx = safeNum(cat.vx, 0);
  const vy = safeNum(cat.vy, 0);

  ctx.save();

  if (cat.id === "p1") {
    // MINO: Crisp ink collar + bobbing cream-and-ink round bell tag
    const collarStartX = neckX - headR * 0.56;
    const collarStartY = neckY - headR * 0.16;
    const collarEndX = neckX + headR * 0.68;
    const collarEndY = neckY + headR * 0.06;
    const collarCtrlX = neckX + headR * 0.06;
    const collarCtrlY = neckY + headR * 0.34;

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.1 + chonk * 0.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(collarStartX, collarStartY);
    ctx.quadraticCurveTo(collarCtrlX, collarCtrlY, collarEndX, collarEndY);
    ctx.stroke();

    // Subtle cream highlight thread along upper collar edge
    ctx.strokeStyle = paletteRgba("cream", 0.38);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(collarStartX + 1.5, collarStartY - 0.6);
    ctx.quadraticCurveTo(collarCtrlX, collarCtrlY - 0.9, collarEndX - 1.5, collarEndY - 0.5);
    ctx.stroke();

    // Dynamic bell swing & bob reacting to speed + stride
    const speedSwing = clamp(-Math.abs(vx) / 260, -1, 0) * 3.4;
    const gallopBob = pose.isRun ? Math.sin(gallopPhase * 2) * 1.4 : Math.sin(worldTime * 3.2) * 0.45;
    const bellX = neckX + headR * 0.34 + speedSwing * 0.55;
    const bellY = neckY + headR * 0.36 + gallopBob + clamp(vy / 900, -1.2, 1.2);
    const bellR = 3.25;

    // Tiny ring connector
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(neckX + headR * 0.32, neckY + headR * 0.18);
    ctx.lineTo(bellX, bellY - bellR + 0.5);
    ctx.stroke();

    // Cream bell sphere with crisp ink outline
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(bellX, bellY, bellR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Classic bell horizontal slit + keyhole dot
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(bellX - bellR * 0.68, bellY + 0.35);
    ctx.lineTo(bellX + bellR * 0.68, bellY + 0.35);
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(bellX, bellY + 1.35, 0.72, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return;
  }

  // SORA (p2): Minimalist warm-taupe/graphite fluttering neck scarf with 2 short trailing ribbon tails
  const speedNorm = clamp(Math.abs(vx) / 260, 0, 1.3);
  const vyTilt = clamp(vy / 500, -1, 1);
  const flutterFreq = 6.5 + speedNorm * 8.5;
  const wave1 = Math.sin(worldTime * flutterFreq) * (2.2 + speedNorm * 2.4);
  const wave2 = Math.sin(worldTime * flutterFreq - 1.25) * (2.6 + speedNorm * 2.8);

  const knotX = neckX - headR * 0.42;
  const knotY = neckY - headR * 0.02;

  const tailLen1 = 11.5 + speedNorm * 7.5;
  const tailLen2 = 8.8 + speedNorm * 5.8;

  // Back ribbon tail (graphite)
  ctx.fillStyle = PALETTE.graphite;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.45;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(knotX, knotY - 1.2);
  ctx.quadraticCurveTo(
    knotX - tailLen2 * 0.55,
    knotY + 3.2 - vyTilt * 3 + wave2 * 0.5,
    knotX - tailLen2,
    knotY + 6.4 - vyTilt * 4.5 + wave2,
  );
  ctx.lineTo(knotX - tailLen2 + 1.8, knotY + 9.2 - vyTilt * 4.5 + wave2);
  ctx.quadraticCurveTo(
    knotX - tailLen2 * 0.48,
    knotY + 6.2 - vyTilt * 2.5 + wave2 * 0.45,
    knotX + 1.2,
    knotY + 2.2,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Front fluttering ribbon tail (warm taupe)
  ctx.fillStyle = PALETTE.taupe;
  ctx.beginPath();
  ctx.moveTo(knotX, knotY - 1.8);
  ctx.quadraticCurveTo(
    knotX - tailLen1 * 0.52,
    knotY - 1.2 - vyTilt * 4 + wave1 * 0.55,
    knotX - tailLen1,
    knotY + 1.6 - vyTilt * 6 + wave1,
  );
  ctx.lineTo(knotX - tailLen1 + 1.5, knotY + 5.1 - vyTilt * 6 + wave1);
  ctx.quadraticCurveTo(
    knotX - tailLen1 * 0.48,
    knotY + 2.4 - vyTilt * 3.5 + wave1 * 0.45,
    knotX + 1.5,
    knotY + 1.8,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Snug neck scarf wrap band
  const wrapStartX = neckX - headR * 0.56;
  const wrapStartY = neckY - headR * 0.14;
  const wrapEndX = neckX + headR * 0.66;
  const wrapEndY = neckY + headR * 0.08;
  const wrapCtrlX = neckX + headR * 0.08;
  const wrapCtrlY = neckY + headR * 0.36;

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 6.2 + chonk * 0.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(wrapStartX, wrapStartY);
  ctx.quadraticCurveTo(wrapCtrlX, wrapCtrlY, wrapEndX, wrapEndY);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.taupe;
  ctx.lineWidth = 3.6 + chonk * 0.4;
  ctx.beginPath();
  ctx.moveTo(wrapStartX, wrapStartY);
  ctx.quadraticCurveTo(wrapCtrlX, wrapCtrlY, wrapEndX, wrapEndY);
  ctx.stroke();

  // Minimalist graphite accent stripe on scarf wrap
  ctx.strokeStyle = PALETTE.graphite;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(neckX + headR * 0.08, neckY + headR * 0.06);
  ctx.lineTo(neckX + headR * 0.18, neckY + headR * 0.3);
  ctx.stroke();

  // Neat scarf knot dot
  ctx.fillStyle = PALETTE.graphite;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(knotX + 0.6, knotY + 0.4, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawCatEar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: string,
  headR: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const ew = headR * 0.48;
  const eh = headR * 0.72;

  ctx.fillStyle = color;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.85;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-ew * 0.58, 2);
  ctx.quadraticCurveTo(-ew * 0.25, -eh * 0.55, 0, -eh);
  ctx.quadraticCurveTo(ew * 0.28, -eh * 0.52, ew * 0.62, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner ear notch
  ctx.fillStyle = color === PALETTE.ink ? PALETTE.taupe : PALETTE.cream;
  ctx.beginPath();
  ctx.moveTo(-ew * 0.22, 0.5);
  ctx.lineTo(0, -eh * 0.52);
  ctx.lineTo(ew * 0.24, 0.5);
  ctx.closePath();
  ctx.fill();

  // Delicate hand-inked ear-tip fur tuft
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.15;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -eh);
  ctx.lineTo(ew * 0.08, -eh - 1.9);
  ctx.stroke();

  ctx.restore();
}

function drawHeadCoatMarkings(
  ctx: CanvasRenderingContext2D,
  coat: CoatStyle,
  headR: number,
): void {
  if (coat === "van") {
    // Signature ink/graphite ear-crown twin patches
    ctx.fillStyle = PALETTE.graphite;
    ctx.beginPath();
    ctx.ellipse(-headR * 0.36, -headR * 0.72, headR * 0.48, headR * 0.42, -0.2, 0, Math.PI * 2);
    ctx.ellipse(headR * 0.34, -headR * 0.74, headR * 0.4, headR * 0.36, 0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (coat === "tabby") {
    // Soft taupe crown + iconic crisp ink forehead "M" mark
    ctx.fillStyle = PALETTE.taupe;
    ctx.beginPath();
    ctx.ellipse(0, -headR * 0.68, headR * 0.96, headR * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.55;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(headR * 0.16, -headR * 0.44);
    ctx.lineTo(headR * 0.24, -headR * 0.8);
    ctx.lineTo(headR * 0.42, -headR * 0.55);
    ctx.lineTo(headR * 0.6, -headR * 0.8);
    ctx.lineTo(headR * 0.66, -headR * 0.44);
    ctx.stroke();
    return;
  }

  if (coat === "calico-mono") {
    // Asymmetric Japanese monochrome calico forehead patches
    ctx.fillStyle = PALETTE.graphite;
    ctx.beginPath();
    ctx.ellipse(-headR * 0.34, -headR * 0.45, headR * 0.7, headR * 0.62, -0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.taupe;
    ctx.beginPath();
    ctx.ellipse(headR * 0.52, -headR * 0.58, headR * 0.52, headR * 0.48, 0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Tuxedo: bold ink cap with classic crisp cream V forehead blaze
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.ellipse(-headR * 0.1, -headR * 0.56, headR * 0.98, headR * 0.66, -0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.moveTo(headR * 0.36, -headR * 0.02);
  ctx.lineTo(headR * 0.54, -headR * 0.4);
  ctx.lineTo(headR * 0.74, -headR * 0.02);
  ctx.closePath();
  ctx.fill();
}

/**
 * Tiny comical monochrome sweat drop pulsing near the temple when heavy & running/jumping/falling!
 */
function drawHeavySweatDrop(
  ctx: CanvasRenderingContext2D,
  headR: number,
  time: number,
): void {
  const pulse = 0.88 + Math.sin(time * 11) * 0.14;
  const dropX = -headR * 0.36;
  const dropY = -headR * 0.34 + Math.sin(time * 5.5) * 1.1;

  ctx.save();
  ctx.translate(dropX, dropY);
  ctx.rotate(-0.18);
  ctx.scale(pulse, pulse);

  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.3;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, -4.2);
  ctx.quadraticCurveTo(3.1, 0.2, 0, 2.8);
  ctx.quadraticCurveTo(-3.1, 0.2, 0, -4.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tiny glint inside sweat drop
  ctx.fillStyle = PALETTE.taupe;
  ctx.beginPath();
  ctx.arc(0.7, 0.4, 0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCatHead(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  pose: CatPoseMetrics,
  worldTime: number,
): void {
  const { headX, headY, headR, chonk, tier, phaseOffset, isIdle, isRun, isSlam, isHappy, tuck } = pose;
  const animTime = safeNum(cat.animTime, 0);
  const isHeavyExertion = tier === "heavy" && (isRun || pose.isJump || pose.isFall);
  const isHeavyAirSurprised = tier === "heavy" && (pose.isJump || pose.isFall) && !isHappy;

  ctx.save();
  ctx.translate(headX, headY);

  // Subtle periodic ear twitch when idle; flattened back when slamming
  const earCycle = (animTime + phaseOffset * 1.3) % 4.5;
  const earFlick =
    isIdle && earCycle < 0.22 ? Math.sin((earCycle / 0.22) * Math.PI) * 0.28 : 0;
  const earSweep = isSlam ? -0.34 : isRun ? -0.14 : -tuck * 0.12;

  const leftEarColor = cat.coatStyle === "tuxedo" ? PALETTE.ink : PALETTE.graphite;
  const rightEarColor = cat.coatStyle === "calico-mono" ? PALETTE.taupe : leftEarColor;

  // Back ear & front ear
  drawCatEar(ctx, -headR * 0.52, -headR * 0.62, -0.22 + earSweep, leftEarColor, headR);
  drawCatEar(ctx, headR * 0.42, -headR * 0.64, 0.18 + earSweep + earFlick, rightEarColor, headR);

  // Sculpted head base with plump cheeks when normal/heavy
  const cheekSwell = chonk * 2.3;
  const headRx = headR + cheekSwell * 0.58;
  const headRy = headR * (0.95 - chonk * 0.04);
  const headBase = getCoatBaseColor(cat.coatStyle);

  ctx.fillStyle = headBase;
  ctx.beginPath();
  ctx.ellipse(0, 0.5, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Clipped head coat markings + soft lower-chin cel-shading
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0.5, Math.max(1, headRx - 0.8), Math.max(1, headRy - 0.8), 0, 0, Math.PI * 2);
  ctx.clip();
  drawHeadCoatMarkings(ctx, cat.coatStyle, headR);

  // Soft lower-chin cel-shadow
  ctx.fillStyle = paletteRgba(cat.coatStyle === "tabby" ? "taupe" : "mist", 0.62);
  ctx.beginPath();
  ctx.ellipse(-headR * 0.1, headR * 0.86, headRx * 0.92, headRy * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp outer head contour
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.15;
  ctx.beginPath();
  ctx.ellipse(0, 0.5, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle hand-inked cheek fur tuft on outer back cheek
  ctx.fillStyle = headBase;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-headRx + 0.8, headRy * 0.08);
  ctx.lineTo(-headRx - 2.4, headRy * 0.24);
  ctx.lineTo(-headRx + 0.6, headRy * 0.36);
  ctx.fill();
  ctx.stroke();

  // Expressive Illustrated Eyes
  const blinkCycle = (animTime + phaseOffset) % 3.85;
  const isBlinking =
    isIdle &&
    !isHappy &&
    (blinkCycle > 3.68 ||
      (Math.floor((animTime + phaseOffset) / 3.85) % 3 === 1 &&
        blinkCycle > 3.42 &&
        blinkCycle < 3.54));

  const eyeY = 0.4;
  const leftEyeX = headR * 0.3;
  const rightEyeX = headR * 0.74;

  if (isHappy) {
    // Delighted happy '^ ^' curved smiling eyes right after eating kibble/can!
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY + 1.3, 2.75, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightEyeX, eyeY + 1.3, 2.45, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  } else if (isSlam) {
    // Determined '> <' squeezed slam eyes
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.85;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 2.6, eyeY - 2.0);
    ctx.lineTo(leftEyeX + 1.6, eyeY + 0.1);
    ctx.lineTo(leftEyeX - 2.6, eyeY + 2.2);

    ctx.moveTo(rightEyeX + 2.1, eyeY - 2.0);
    ctx.lineTo(rightEyeX - 1.4, eyeY + 0.1);
    ctx.lineTo(rightEyeX + 2.1, eyeY + 2.2);
    ctx.stroke();
  } else if (isBlinking) {
    // Serene closed curved eyelids
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.75;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY + 0.2, 2.45, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightEyeX, eyeY + 0.2, 2.15, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (isHeavyAirSurprised) {
    // Surprised wide round eyes when heavy & jumping/falling!
    const outerR = 3.05;
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY, outerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightEyeX, eyeY, outerR * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(leftEyeX + 0.35, eyeY, 1.55, 0, Math.PI * 2);
    ctx.arc(rightEyeX + 0.3, eyeY, 1.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(leftEyeX + 0.85, eyeY - 0.65, 0.55, 0, Math.PI * 2);
    ctx.arc(rightEyeX + 0.72, eyeY - 0.6, 0.48, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Larger charismatic ink eyes with crisp #F6F4EE specular catchlight dots + subtle lower eyelid curve
    const eyeR = pose.isJump ? 2.65 : 2.45;
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.arc(rightEyeX, eyeY, eyeR * 0.88, 0, Math.PI * 2);
    ctx.fill();

    // Primary crisp #F6F4EE specular catchlight
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(leftEyeX + 0.78, eyeY - 0.82, 0.88, 0, Math.PI * 2);
    ctx.arc(rightEyeX + 0.65, eyeY - 0.76, 0.76, 0, Math.PI * 2);
    ctx.fill();

    // Tiny secondary lower-left sparkle dot
    ctx.beginPath();
    ctx.arc(leftEyeX - 0.75, eyeY + 0.82, 0.42, 0, Math.PI * 2);
    ctx.arc(rightEyeX - 0.62, eyeY + 0.75, 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Subtle lower eyelid curve
    ctx.strokeStyle = paletteRgba("ink", 0.35);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY + 0.5, eyeR + 0.8, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  // Cute tiny inverted-triangle nose + expressive 'w' / happy open-w snout
  const snoutX = headR * 0.54;
  const snoutY = headR * 0.36;
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.moveTo(snoutX - 1.35, snoutY - 1.9);
  ctx.lineTo(snoutX + 1.35, snoutY - 1.9);
  ctx.lineTo(snoutX, snoutY - 0.35);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (isHappy) {
    // Happy open-w (ω) delighted smile!
    ctx.fillStyle = PALETTE.taupe;
    ctx.beginPath();
    ctx.moveTo(snoutX - 2.4, snoutY + 0.3);
    ctx.quadraticCurveTo(snoutX, snoutY + 4.3, snoutX + 2.4, snoutY + 0.3);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(snoutX - 2.6, snoutY + 0.2);
    ctx.quadraticCurveTo(snoutX - 1.25, snoutY + 2.2, snoutX, snoutY + 0.65);
    ctx.quadraticCurveTo(snoutX + 1.25, snoutY + 2.2, snoutX + 2.6, snoutY + 0.2);
    ctx.stroke();
  } else if (isHeavyAirSurprised) {
    // Tiny cute surprised 'o' mouth
    ctx.fillStyle = PALETTE.taupe;
    ctx.beginPath();
    ctx.ellipse(snoutX, snoutY + 1.6, 1.5, 1.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Classic crisp 'w' cat snout
    ctx.beginPath();
    ctx.moveTo(snoutX - 2.4, snoutY + 0.35);
    ctx.quadraticCurveTo(snoutX - 1.15, snoutY + 2.2, snoutX, snoutY + 0.75);
    ctx.quadraticCurveTo(snoutX + 1.15, snoutY + 2.2, snoutX + 2.35, snoutY + 0.35);
    ctx.stroke();
  }

  // Plump heavy cheek puffs / happy blush oval
  if (tier === "heavy" || chonk > 0.5 || isHappy) {
    const puffAlpha = isHappy ? 0.85 : tier === "heavy" ? 0.9 : (chonk - 0.5) * 1.8;
    const puffR = 2.1 + chonk * 1.45;
    ctx.fillStyle = paletteRgba("taupe", clamp(puffAlpha, 0, 0.95));
    ctx.beginPath();
    ctx.ellipse(headR * 0.04, headR * 0.38, puffR * 1.2, puffR * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    if (tier === "heavy") {
      ctx.strokeStyle = paletteRgba("ink", 0.34);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(headR * 0.03, headR * 0.39, puffR * 1.18, 0.35, 2.45);
      ctx.stroke();
    }
  }

  // Delicate crisp hairline whiskers (3 strokes on near cheek, 2 on far front edge)
  ctx.strokeStyle = paletteRgba("ink", 0.72);
  ctx.lineWidth = 1;
  ctx.lineCap = "round";
  ctx.beginPath();
  // Near cheek (3 whiskers)
  ctx.moveTo(headR * 0.02, snoutY - 1.1);
  ctx.lineTo(-headR * 0.44, snoutY - 2.6);
  ctx.moveTo(headR * 0.0, snoutY + 0.4);
  ctx.lineTo(-headR * 0.48, snoutY + 0.5);
  ctx.moveTo(headR * 0.02, snoutY + 1.8);
  ctx.lineTo(-headR * 0.4, snoutY + 3.2);
  // Far front cheek (2 whiskers)
  ctx.moveTo(headR * 0.96, snoutY - 0.6);
  ctx.lineTo(headR * 1.32, snoutY - 1.8);
  ctx.moveTo(headR * 0.94, snoutY + 1.4);
  ctx.lineTo(headR * 1.28, snoutY + 2.5);
  ctx.stroke();

  // Comical monochrome pulsing sweat drop when heavy & running/jumping/falling!
  if (isHeavyExertion) {
    drawHeavySweatDrop(ctx, headR, worldTime);
  }

  ctx.restore();
}

export function drawHeroCat(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  options: CatRenderOptions,
): void {
  const time = safeNum(options.time, 0);
  const justAteTimer = safeNum(options.justAteTimer ?? 0, 0);
  const dims = getCatDimensions(cat.weight);
  const pose = computePoseMetrics(cat, dims, justAteTimer);
  const x = safeNum(cat.x, 0);
  const y = safeNum(cat.y, 0);
  const squashX = clamp(safeNum(cat.squashX, 1), 0.5, 1.6);
  const squashY = clamp(safeNum(cat.squashY, 1), 0.5, 1.6);
  const facing = cat.facing === -1 ? -1 : 1;

  ctx.save();
  ctx.translate(x, y);

  // 1. Weight-scaled soft ground shadow anchored right at feet (y = 0)
  drawGroundShadow(ctx, cat, dims, pose.chonk);

  // 2. Bauhaus motion lines (behind cat)
  drawCatMotionLines(ctx, cat, dims, pose.chonk);

  // 3. Burn zoomies aura & trailing effort puffs
  if (cat.burnTimer > 0) {
    drawBurnAuraAndPuffs(ctx, cat, dims, time);
  }

  // 4. Hero-scaled local character transform anchored cleanly at feet (y = 0)
  ctx.save();
  const tilt = pose.isJump
    ? -0.11
    : pose.isSlam
      ? 0.08
      : pose.isFall
        ? 0.06
        : pose.isRun
          ? 0.045 + pose.stride * 0.03
          : 0;

  ctx.translate(0, -pose.gallopHop * HERO_SCALE);
  ctx.scale(facing * HERO_SCALE * squashX, HERO_SCALE * squashY);
  ctx.rotate(tilt);

  // 5. Lush multi-segment tapered tail (behind body)
  drawCatTail(ctx, cat, pose);

  // 6. Far-side articulated limbs & paws
  drawCatLimbs(ctx, cat, pose, "far");

  // 7. Sculptural body silhouette + clipped coat markings + monochrome cel-shading
  const baseFill = getCoatBaseColor(cat.coatStyle);
  ctx.fillStyle = baseFill;
  ctx.beginPath();
  traceCatBodyPath(ctx, pose.rx, pose.ry, pose.bodyCy, pose.chonk, pose.tuck);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  traceCatBodyPath(
    ctx,
    Math.max(1, pose.rx - 0.8),
    Math.max(1, pose.ry - 0.8),
    pose.bodyCy,
    pose.chonk,
    pose.tuck,
  );
  ctx.clip();
  drawBodyCoatMarkings(ctx, cat.coatStyle, pose.rx, pose.ry, pose.bodyCy, pose.chonk);
  drawBodyCelShading(ctx, cat.coatStyle, pose.rx, pose.ry, pose.bodyCy, pose.chonk);
  ctx.restore();

  // Crisp outer ink body contour
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.25;
  ctx.beginPath();
  traceCatBodyPath(ctx, pose.rx, pose.ry, pose.bodyCy, pose.chonk, pose.tuck);
  ctx.stroke();

  // Subtle hand-inked chest fluff tuft
  drawChestFurTuft(ctx, cat.coatStyle, pose.rx, pose.ry, pose.bodyCy, pose.chonk);

  // 8. Near-side articulated limbs & paws (with toe beans on lifted jump paws!)
  drawCatLimbs(ctx, cat, pose, "near");

  // 9. Distinct character neck accessory (Mino bell collar / Sora fluttering scarf)
  drawCharacterAccessory(ctx, cat, pose, time);

  // 10. Expressive illustrated head & dynamic emotions
  drawCatHead(ctx, cat, pose, time);

  ctx.restore(); // end hero-scaled character transform

  // 11. Co-op name badge cleanly above scaled hero cat
  if (options.showNameTag) {
    const labelY = -dims.height * HERO_SCALE - 18 - pose.gallopHop * HERO_SCALE;
    ctx.fillStyle = PALETTE.ink;
    ctx.font = "700 10px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(cat.name, 0, labelY);
  }

  ctx.restore();
}

export function drawOffscreenCatIndicators(
  ctx: CanvasRenderingContext2D,
  cats: readonly CatEntity[],
  worldOffsetX: number,
  worldOffsetY: number,
  vw: number,
  vh: number,
  time: number,
): void {
  const safeVw = Math.max(120, safeNum(vw, 800));
  const safeVh = Math.max(120, safeNum(vh, 600));
  const safeTime = safeNum(time, 0);
  const edgeTriggerX = 36;
  const edgeTriggerTop = 64;
  const edgeTriggerBottom = 32;

  for (const cat of cats) {
    const dims = getCatDimensions(cat.weight);
    const sx = safeNum(cat.x, 0) + safeNum(worldOffsetX, 0);
    const sy = safeNum(cat.y, 0) - dims.height * HERO_SCALE * 0.5 + safeNum(worldOffsetY, 0);

    const isNearOrOff =
      sx < edgeTriggerX ||
      sx > safeVw - edgeTriggerX ||
      sy < edgeTriggerTop ||
      sy > safeVh - edgeTriggerBottom;
    if (!isNearOrOff) continue;

    const padX = 54;
    const minY = 82;
    const maxY = Math.max(minY + 10, safeVh - 42);
    const ix = clamp(sx, padX, Math.max(padX, safeVw - padX));
    const iy = clamp(sy, minY, maxY);
    const dx = sx - ix;
    const dy = sy - iy;
    const dist = Math.hypot(dx, dy);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const pulse = dist > 40 ? 1 + Math.sin(safeTime * 5.2) * 0.05 : 1;

    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(pulse, pulse);

    ctx.font = "800 11px Inter, system-ui, sans-serif";
    const label = (cat.name || (cat.id === "p1" ? "MINO" : "SORA")).toUpperCase();
    const measured = typeof ctx.measureText === "function" ? ctx.measureText(label).width : label.length * 7;
    const textW = Number.isFinite(measured) ? measured : label.length * 7;
    const pillW = Math.max(60, textW + 28);
    const pillH = 26;

    // Subtle warm paper drop shadow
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
    const iconX = -pillW * 0.5 + 13;
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(iconX, 1, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(iconX - 4, -1);
    ctx.lineTo(iconX - 4.4, -5.4);
    ctx.lineTo(iconX - 1, -2.6);
    ctx.moveTo(iconX + 4, -1);
    ctx.lineTo(iconX + 4.4, -5.4);
    ctx.lineTo(iconX + 1, -2.6);
    ctx.fill();

    // Tiny character dot inside icon (cream bell glint for Mino, taupe scarf dot for Sora)
    ctx.fillStyle = cat.id === "p1" ? PALETTE.cream : PALETTE.taupe;
    ctx.beginPath();
    ctx.arc(iconX, 1.4, 1.2, 0, Math.PI * 2);
    ctx.fill();

    // Cat name text
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, iconX + 8.5, 0.5);

    // Crisp monochrome directional edge arrow pointing toward the off-screen cat
    const arrowDist =
      Math.abs(Math.cos(angle)) * (pillW * 0.5 + 9) +
      Math.abs(Math.sin(angle)) * (pillH * 0.5 + 9);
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
