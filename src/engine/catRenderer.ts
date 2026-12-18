import { PALETTE, paletteRgba } from "./palette";
import { getCatDimensions, getWeightTier } from "./physics";
import type { CatEntity, CatIdleBehavior, CoatStyle, WeightTier } from "./types";

export interface CatRenderOptions {
  time: number;
  showNameTag: boolean;
  justAteTimer?: number; // > 0 right after eating kibble/can -> happy ^ω^ expression!
}

const HERO_SCALE = 1.26;
const AMBIENT_SCALE = 0.96;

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
  headTilt: number;
  neckX: number;
  neckY: number;
  stride: number;
  gallopPhase: number;
  gallopHop: number;
  tuck: number;
  phaseOffset: number;
  breath: number;
  runSpeedNorm: number;
  earBackAngle: number;
  earFlattenY: number;
  bodyPitch: number;
  isIdle: boolean;
  isRun: boolean;
  isJump: boolean;
  isFall: boolean;
  isSlam: boolean;
  isAirTuck: boolean;
  isHappy: boolean;
  isPetted: boolean;
  isSwiping: boolean;
  swipeProgress: number;
  swipePower: number;
  isMeowing: boolean;
  meowTimer: number;
  idleBehavior: CatIdleBehavior;
  behaviorTime: number;
  isStanding: boolean;
  isSitting: boolean;
  isGrooming: boolean;
  isStretching: boolean;
  isSleeping: boolean;
  isTailChasing: boolean;
  isPacing: boolean;
  isCoopBoop: boolean;
  isCoopGroom: boolean;
  isAmbient: boolean;
}

interface FelinePawOptions {
  x: number;
  y: number;
  rot: number;
  pawW: number;
  pawH: number;
  pawFill: string;
  isFar: boolean;
  lifted?: boolean;
  tucked?: boolean;
  splayed?: boolean;
  clawExtend?: number;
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

function resolveIdleBehavior(cat: CatEntity): CatIdleBehavior {
  const raw = cat.idleBehavior ?? "none";
  if (cat.animState === "idle") {
    return raw;
  }
  if (cat.grounded && raw === "pace") {
    return "pace";
  }
  return "none";
}

function computePoseMetrics(
  cat: CatEntity,
  dims: { width: number; height: number },
  justAteTimer: number,
  worldTime: number,
  isAmbient = false,
): CatPoseMetrics {
  const weight = clamp(cat.weight, 0, 100);
  const chonk = weight / 100;
  const chonkCurve = chonk * chonk;
  const tier = getWeightTier(weight);
  const animTime = safeNum(cat.animTime, 0);
  const vx = safeNum(cat.vx, 0);

  const idleBehavior = resolveIdleBehavior(cat);
  const isSitting = idleBehavior === "sit";
  const isGrooming = idleBehavior === "groom";
  const isStretching = idleBehavior === "stretch";
  const isSleeping = idleBehavior === "sleep";
  const isTailChasing = idleBehavior === "tailchase";
  const isPacing = idleBehavior === "pace";
  const isCoopBoop = idleBehavior === "coop_boop";
  const isCoopGroom = idleBehavior === "coop_groom";

  const isIdle = cat.animState === "idle" && !isPacing;
  const isStanding =
    isIdle &&
    !isSitting &&
    !isGrooming &&
    !isStretching &&
    !isSleeping &&
    !isTailChasing &&
    !isCoopBoop &&
    !isCoopGroom;
  const isRun = cat.animState === "run" && !isPacing;
  const isJump = cat.animState === "jump";
  const isFall = cat.animState === "fall";
  const isSlam = cat.animState === "slam";
  const isAirTuck = isFall || isSlam;

  const pettedTimer = Math.max(0, safeNum(cat.pettedTimer, 0));
  const isPetted = pettedTimer > 0;
  const isHappy = justAteTimer > 0 || isPetted || isCoopBoop || isCoopGroom;

  const swipeTimer = Math.max(0, safeNum(cat.swipeTimer, 0));
  const isSwiping = swipeTimer > 0;
  const swipeProgress = isSwiping ? clamp(1 - swipeTimer / 0.24, 0, 1) : 0;
  const swipePower = clamp(safeNum(cat.swipePower, 1.5), 0.8, 3.5);

  const meowTimer = Math.max(0, safeNum(cat.meowTimer, 0));
  const isMeowing = meowTimer > 0;

  const phaseOffset = cat.id === "p2" ? 1.85 : 0;
  const idleTimer = Math.max(0, safeNum(cat.idleTimer, 0));
  const idleBehaviorTimer = Math.max(0, safeNum(cat.idleBehaviorTimer, 0));
  const behaviorTime = animTime + idleBehaviorTimer * 0.1 + (idleTimer > 0 ? 0 : 0) + phaseOffset;

  const gallopFreq = 13.5 - chonk * 2.8;
  const gallopPhase = animTime * gallopFreq + phaseOffset;
  const stride = isRun ? Math.sin(gallopPhase) : isPacing ? Math.sin(behaviorTime * 5.2) * 0.55 : 0;
  const runSpeedNorm = clamp(Math.abs(vx) / 320, 0, 1);

  let gallopHop = 0;
  if (isRun) {
    gallopHop =
      Math.max(0, Math.sin(gallopPhase * 2 - 0.5)) *
      (3.6 - chonk * 1.4) *
      Math.max(0.4, runSpeedNorm);
  } else if (isTailChasing) {
    gallopHop = Math.abs(Math.sin(behaviorTime * 7.6)) * (3.8 - chonk * 1.1);
  } else if (isPacing) {
    gallopHop = Math.abs(Math.sin(behaviorTime * 5.2)) * 1.05;
  }

  const tuck = isSlam ? 1 : isFall ? 0.62 : 0;
  const breathRate = isSleeping ? 1.45 : 2.6;
  const breathAmp = isSleeping ? 0.048 + chonk * 0.018 : 0.022 + chonk * 0.014;
  const breath = isIdle || isSleeping ? Math.sin(animTime * breathRate + phaseOffset) * breathAmp : 0;

  // Dynamic ear sweep-back while running / high speed / slam / wind / swipe
  const swipeImpulse = isSwiping ? Math.sin(swipeProgress * Math.PI) : 0;
  const burnPin = cat.burnTimer > 0 ? 0.14 : 0;
  let earBackAngle = 0;
  if (isSlam) {
    earBackAngle = -0.56;
  } else if (isRun || runSpeedNorm > 0.18) {
    earBackAngle = -(0.14 + runSpeedNorm * 0.44 + burnPin);
  } else if (isAirTuck) {
    earBackAngle = -0.22 * tuck;
  } else if (isSleeping) {
    earBackAngle = -0.14;
  } else if (isPetted) {
    earBackAngle = -0.18 + Math.sin(worldTime * 8) * 0.04;
  }
  if (isSwiping) {
    earBackAngle -= swipeImpulse * (0.22 + clamp((swipePower - 1) * 0.08, 0, 0.18));
  }

  const earFlattenY = clamp(
    1 -
      (isSlam ? 0.24 : 0) -
      runSpeedNorm * 0.15 -
      burnPin * 0.45 -
      swipeImpulse * 0.12 -
      (isPetted ? 0.08 : 0),
    0.66,
    1,
  );

  // Silhouette proportions morph smoothly across weight tiers and anatomical quadruped poses
  let poseStretchX = 1 + breath * 0.5;
  let poseStretchY = 1 - breath * 0.6;

  if (isRun) {
    poseStretchX = 1.18 - chonk * 0.05 + Math.abs(stride) * (0.08 - chonk * 0.025);
    poseStretchY = 0.84 + chonk * 0.08 - stride * (0.04 - chonk * 0.015);
  } else if (isJump) {
    poseStretchX = 1.18 - chonk * 0.06;
    poseStretchY = 0.85 + chonk * 0.05;
  } else if (isAirTuck) {
    poseStretchX = 0.88 - tuck * 0.07;
    poseStretchY = 1.08 + tuck * 0.08;
  } else if (isSleeping) {
    poseStretchX = 1.12 + breath * 0.9;
    poseStretchY = 0.78 - breath * 0.95;
  } else if (isSitting || isGrooming) {
    poseStretchX = 0.88 + chonk * 0.06;
    poseStretchY = 1.14 - chonk * 0.05 + breath * 0.55;
  } else if (isStretching) {
    poseStretchX = 1.26 - chonk * 0.05;
    poseStretchY = 0.84;
  } else if (isTailChasing) {
    const wiggle = Math.sin(behaviorTime * 7.6);
    poseStretchX = 0.98 + Math.abs(wiggle) * 0.06;
    poseStretchY = 0.98 - Math.abs(wiggle) * 0.04;
  } else if (isPacing) {
    poseStretchX = 1.13 - chonk * 0.04 + Math.abs(stride) * 0.03;
    poseStretchY = 0.86 + chonk * 0.09;
  } else if (isStanding || isCoopBoop || isCoopGroom) {
    // True side-profile feline standing proportions: torso longer than tall on Light/Normal, rounder on Heavy
    poseStretchX = 1.15 - chonk * 0.05 + breath * 0.45;
    poseStretchY = 0.83 + chonk * 0.14 - breath * 0.55;
  }

  const rx = dims.width * (0.45 + chonk * 0.1) * poseStretchX;
  const ry = dims.height * (0.34 + chonk * 0.18) * poseStretchY;

  // Natural quadruped leg height when standing/pacing/running (belly drops closer to ground as chonk increases)
  let groundClearance = isAirTuck ? 4.8 : Math.max(4.4, 11.8 - chonk * 7.2);
  if (isSleeping) {
    groundClearance = 0.6;
  } else if (isSitting || isGrooming) {
    groundClearance = 1.2;
  } else if (isStretching) {
    groundClearance = 4.4;
  }
  const bodyCy = -ry - groundClearance;

  // Unified head placement flowing directly from shoulders/neck
  const headR = 11.1 + chonk * 2.15;
  let headX =
    rx * (0.86 - chonk * 0.24 - tuck * 0.2) +
    (isRun ? stride * 1.9 : 0) +
    (isJump ? 3.2 : 0);
  let headY =
    bodyCy -
    ry * (0.72 - chonk * 0.32 - tuck * 0.28) +
    chonkCurve * 2.2 +
    (isRun ? -Math.max(0, stride) * 1.3 : 0) +
    (isIdle ? Math.sin(animTime * 2.4 + phaseOffset) * 0.55 : 0);

  // Subtle alert feline head micro-look while standing on all 4 paws
  const lookCycle = isStanding ? Math.sin(animTime * 0.85 + phaseOffset) : 0;
  let headTilt = isRun ? 0.07 * runSpeedNorm : isStanding ? lookCycle * 0.055 : 0;
  let bodyPitch = 0;

  if (isSitting) {
    headX = rx * (0.46 - chonk * 0.12);
    headY = bodyCy - ry * (0.76 - chonk * 0.14) + Math.sin(animTime * 2.4 + phaseOffset) * 0.45;
    headTilt = Math.sin(behaviorTime * 1.3) * 0.06;
  } else if (isGrooming) {
    const lickBob = Math.sin(behaviorTime * 6.8);
    headX = rx * (0.44 - chonk * 0.1) + lickBob * 1.1;
    headY = bodyCy - ry * (0.64 - chonk * 0.12) + Math.max(0, lickBob) * 2.6;
    headTilt = 0.22 + lickBob * 0.14;
  } else if (isStretching) {
    // Classic feline bow stretch: front low near paws, rump high!
    headX = rx * 0.84;
    headY = -headR * 0.92 - 2.2;
    headTilt = 0.2;
    bodyPitch = 0.18;
  } else if (isSleeping) {
    headX = rx * 0.52;
    headY = -headR * 0.88 - 0.5 + breath * 12;
    headTilt = 0.22;
  } else if (isTailChasing) {
    const turn = Math.sin(behaviorTime * 7.6);
    headX = rx * (0.34 - Math.abs(turn) * 0.14);
    headY = bodyCy - ry * 0.62 - Math.abs(turn) * 1.8;
    headTilt = -0.34 + turn * 0.2;
    bodyPitch = turn * 0.09;
  } else if (isPacing) {
    const sniffBob = Math.sin(behaviorTime * 6.2);
    headX = rx * 0.82;
    headY = bodyCy - ry * 0.16 + sniffBob * 1.25;
    headTilt = 0.2 + sniffBob * 0.06;
  } else if (isCoopBoop) {
    const boop = Math.sin(behaviorTime * 4.4);
    headX = rx * (0.74 - chonk * 0.18) + Math.max(0, boop) * 3.2;
    headY = bodyCy - ry * (0.42 - chonk * 0.18) + boop * 1.1;
    headTilt = 0.16 + boop * 0.09;
  } else if (isCoopGroom) {
    const lick = Math.sin(behaviorTime * 6.0);
    headX = rx * (0.7 - chonk * 0.18) + lick * 1.8;
    headY = bodyCy - ry * (0.46 - chonk * 0.18) + Math.max(0, lick) * 2.1;
    headTilt = 0.22 + lick * 0.12;
  }

  if (isSwiping) {
    headX += swipeImpulse * (2.6 + (swipePower - 1) * 0.9);
    headTilt += swipeImpulse * 0.08;
  }

  if (isPetted) {
    headY += 1.4;
    headTilt = -0.07 + Math.sin(worldTime * 5.5) * 0.05;
  }

  const neckX = headX - headR * (0.32 - chonk * 0.08);
  const neckY = headY + headR * (0.62 - chonk * 0.08);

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
    headTilt,
    neckX,
    neckY,
    stride,
    gallopPhase,
    gallopHop,
    tuck,
    phaseOffset,
    breath,
    runSpeedNorm,
    earBackAngle,
    earFlattenY,
    bodyPitch,
    isIdle,
    isRun,
    isJump,
    isFall,
    isSlam,
    isAirTuck,
    isHappy,
    isPetted,
    isSwiping,
    swipeProgress,
    swipePower,
    isMeowing,
    meowTimer,
    idleBehavior,
    behaviorTime,
    isStanding,
    isSitting,
    isGrooming,
    isStretching,
    isSleeping,
    isTailChasing,
    isPacing,
    isCoopBoop,
    isCoopGroom,
    isAmbient,
  };
}

/**
 * Traces the sculptural soft pear-shaped Muchineko body silhouette across all weights and idle poses:
 * - Light: sleek athletic arch flowing into shoulders.
 * - Normal: cohesive soft rounded pear curve.
 * - Heavy: plush pear-shaped chonky loaf with low cozy belly & plump haunch.
 * - Stretch: classic feline bow stretch (chest dipped low forward, rump raised high).
 * - Sleep: curled cozy catnap ball resting flush on ground.
 */
function traceCatBodyPath(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  bodyCy: number,
  chonk: number,
  tuck: number,
  pose?: CatPoseMetrics,
): void {
  if (pose?.isStretching) {
    // Classic feline bow stretch: rump high in back, dipped chest low in front!
    const rumpX = -rx * 0.88;
    const rumpTopY = bodyCy - ry * 1.24;
    const chestX = rx * 0.94;
    const chestY = -5.5;
    const bellyY = -2.2;

    ctx.moveTo(rumpX * 0.4, rumpTopY);
    ctx.bezierCurveTo(
      rx * 0.08,
      rumpTopY + ry * 0.55,
      rx * 0.52,
      bodyCy + ry * 0.25,
      chestX,
      chestY - 4.2,
    );
    ctx.quadraticCurveTo(chestX + 2.8, chestY + 1.8, rx * 0.48, bellyY);
    ctx.bezierCurveTo(
      -rx * 0.12,
      bellyY + 1.2,
      -rx * 0.64,
      bodyCy + ry * 0.62,
      rumpX,
      bodyCy - ry * 0.08,
    );
    ctx.bezierCurveTo(
      rumpX - rx * 0.16,
      rumpTopY + ry * 0.35,
      rumpX * 0.82,
      rumpTopY - ry * 0.05,
      rumpX * 0.4,
      rumpTopY,
    );
    ctx.closePath();
    return;
  }

  if (pose?.isSleeping) {
    // Cozy curled catnap ball resting flush on y = 0
    const topY = bodyCy - ry * 0.92;
    const botY = -0.8;
    const rightX = rx * 1.04;
    const leftX = -rx * 1.04;

    ctx.moveTo(0, topY);
    ctx.bezierCurveTo(rx * 0.68, topY, rightX, bodyCy - ry * 0.18, rightX, botY - ry * 0.34);
    ctx.quadraticCurveTo(rightX, botY, rx * 0.52, botY);
    ctx.lineTo(-rx * 0.52, botY);
    ctx.quadraticCurveTo(leftX, botY, leftX, botY - ry * 0.34);
    ctx.bezierCurveTo(leftX, bodyCy - ry * 0.18, -rx * 0.68, topY, 0, topY);
    ctx.closePath();
    return;
  }

  const isSeatedLoaf = Boolean(pose?.isSitting || pose?.isGrooming);
  const isQuadrupedProfile =
    Boolean(pose) && !isSeatedLoaf && !pose?.isAirTuck && !pose?.isSleeping && !pose?.isStretching;

  if (isQuadrupedProfile && pose) {
    // Anatomically grounded side-profile feline torso:
    // Distinct shoulder withers -> flexible slight spine dip (softening as chonk grows) ->
    // rounded haunch/pelvis -> curved feline chest -> athletic tucked waist (Light) to cozy low belly (Heavy).
    const athletic = clamp(1 - chonk * 1.15, 0, 1);
    const bellyDroop = chonk * chonk * ry * 0.32;
    const spineDip = athletic * ry * 0.16;
    const flankTuck = athletic * ry * 0.22;

    const backY = bodyCy - ry * 0.92;
    const withersX = rx * 0.44;
    const withersY = backY - ry * (0.08 + athletic * 0.06);
    const haunchX = -rx * 0.56;
    const haunchY = backY - ry * 0.06;

    const chestX = rx * (0.98 + chonk * 0.04);
    const chestY = bodyCy + ry * (0.04 + chonk * 0.14);
    const rumpX = -rx * (0.98 + chonk * 0.08);
    const rumpY = bodyCy + ry * (0.02 + chonk * 0.16);

    const chestBotY = bodyCy + ry * (0.88 + chonk * 0.16);
    const bellyBotY = bodyCy + ry * (0.94 - flankTuck / Math.max(1, ry)) + bellyDroop;
    const flankBotY = bodyCy + ry * (0.8 - athletic * 0.18 + chonk * 0.22);

    ctx.moveTo(0, backY + spineDip);
    // Flexible spine forward to shoulder blade (withers) -> curved chest
    ctx.bezierCurveTo(rx * 0.22, backY + spineDip * 0.2, withersX, withersY, rx * 0.72, backY + ry * 0.16);
    ctx.bezierCurveTo(chestX, bodyCy - ry * 0.44, chestX * 1.04, chestY + ry * 0.26, rx * 0.56, chestBotY);
    // Chest underside -> belly fullness (sleek athletic -> round chonk) -> hind flank
    ctx.bezierCurveTo(rx * 0.22, bellyBotY + ry * 0.08, -rx * 0.22, bellyBotY, -rx * 0.58, flankBotY);
    // Muscular hind haunch curving up into rump & pelvis
    ctx.bezierCurveTo(rumpX * 0.94, bodyCy + ry * 0.54, rumpX * 1.04, rumpY - ry * 0.36, haunchX, haunchY);
    ctx.bezierCurveTo(-rx * 0.28, backY - ry * 0.02, -rx * 0.12, backY + spineDip * 0.85, 0, backY + spineDip);
    ctx.closePath();
    return;
  }

  const pearBase = clamp(chonk * 0.92 + chonk * chonk * 0.28, 0, 1) * (1 - tuck * 0.34);
  const pear = isSeatedLoaf ? Math.max(0.68, pearBase) : pearBase;
  const sleekArch = isSeatedLoaf
    ? 0
    : clamp((0.42 - chonk) / 0.42, 0, 1) * (1 - tuck * 0.5);

  const topY = bodyCy - ry * (1 + sleekArch * 0.07 - tuck * 0.04);
  const botY = isSeatedLoaf ? -1.4 : bodyCy + ry * (1 + pear * 0.1 - sleekArch * 0.06);
  const rightX = rx * (1 + pear * 0.05);
  const leftX = -rx * (1 + pear * 0.16);
  const rightMidY = bodyCy + ry * (0.06 + pear * 0.24);
  const leftMidY = bodyCy + ry * (0.08 + pear * 0.28);

  // Tapered upper shoulders flow seamlessly into the neck/head for a unified Muchineko pear silhouette
  const topCtrlR = rx * (0.48 - pear * 0.18);
  const topCtrlL = rx * (0.52 - pear * 0.16);
  const botCtrlR = rx * (0.58 + pear * 0.18);
  const botCtrlL = rx * (0.6 + pear * 0.24);
  const upCtrlR = ry * (0.56 + pear * 0.12);
  const downCtrlR = ry * (0.5 - pear * 0.1);
  const upCtrlL = ry * (0.56 + pear * 0.15);
  const downCtrlL = ry * (0.5 - pear * 0.1);

  ctx.moveTo(0, topY);
  ctx.bezierCurveTo(topCtrlR, topY, rightX, rightMidY - upCtrlR, rightX, rightMidY);
  ctx.bezierCurveTo(rightX, rightMidY + downCtrlR, botCtrlR, botY, 0, botY);
  ctx.bezierCurveTo(-botCtrlL, botY, leftX, leftMidY + downCtrlL, leftX, leftMidY);
  ctx.bezierCurveTo(leftX, leftMidY - upCtrlL, -topCtrlL, topY, 0, topY);
  ctx.closePath();
}

/**
 * Smooth coat-matched neck/shoulder bridge so head and torso read as one unified organic silhouette.
 */
function drawNeckShoulderBridge(
  ctx: CanvasRenderingContext2D,
  coat: CoatStyle,
  pose: CatPoseMetrics,
): void {
  if (pose.isSleeping) return;

  const { headX, headY, headR, rx, ry, bodyCy } = pose;
  const shoulderTopX = rx * 0.24;
  const shoulderTopY = bodyCy - ry * 0.84;
  const chestFrontX = rx * 0.72;
  const chestFrontY = bodyCy + ry * 0.05;

  const bridgeFill = coat === "tuxedo" ? PALETTE.cream : getCoatBaseColor(coat);

  ctx.save();
  ctx.fillStyle = bridgeFill;
  ctx.beginPath();
  ctx.moveTo(shoulderTopX, shoulderTopY);
  ctx.quadraticCurveTo(
    (shoulderTopX + headX) * 0.5,
    Math.min(shoulderTopY, headY) - 1.5,
    headX - headR * 0.12,
    headY - headR * 0.22,
  );
  ctx.lineTo(headX + headR * 0.34, headY + headR * 0.65);
  ctx.quadraticCurveTo(
    (chestFrontX + headX) * 0.5 + 2,
    (chestFrontY + headY) * 0.5 + 3,
    chestFrontX,
    chestFrontY,
  );
  ctx.closePath();
  ctx.fill();

  // Subtle dorsal dark neck contour for tuxedo/tabby continuity
  if (coat === "tuxedo" || coat === "tabby") {
    ctx.fillStyle = coat === "tuxedo" ? PALETTE.ink : PALETTE.taupe;
    ctx.beginPath();
    ctx.moveTo(shoulderTopX, shoulderTopY);
    ctx.quadraticCurveTo(
      (shoulderTopX + headX) * 0.5,
      Math.min(shoulderTopY, headY) - 1.2,
      headX - headR * 0.16,
      headY - headR * 0.18,
    );
    ctx.lineTo(headX - headR * 0.42, headY + headR * 0.34);
    ctx.lineTo(shoulderTopX - 2, shoulderTopY + 6);
    ctx.closePath();
    ctx.fill();
  }

  // Smooth nape ink flow line connecting back of head into upper spine
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.05;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(shoulderTopX, shoulderTopY);
  ctx.quadraticCurveTo(
    (shoulderTopX + headX) * 0.46,
    Math.min(shoulderTopY, headY) - 1.2,
    headX - headR * 0.42,
    headY - headR * 0.12,
  );
  ctx.stroke();

  ctx.restore();
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  grounded: boolean,
  vy: number,
  dims: { width: number; height: number },
  chonk: number,
  scale: number,
  extraWidthScale = 1,
): void {
  const airFactor = grounded ? 1 : clamp(1 - Math.abs(safeNum(vy)) / 920, 0.35, 0.72);
  const shadowRx = dims.width * scale * (0.44 + chonk * 0.12) * airFactor * extraWidthScale;
  const shadowRy = (3.4 + chonk * 1.9) * airFactor;

  ctx.save();
  ctx.fillStyle = paletteRgba("ink", grounded ? 0.17 + chonk * 0.08 : 0.09);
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
 * Responds to movement, weight, and every idle/co-op behavior!
 */
function drawCatTail(
  ctx: CanvasRenderingContext2D,
  coatStyle: CoatStyle,
  vxRaw: number,
  vyRaw: number,
  animTimeRaw: number,
  pose: CatPoseMetrics,
): void {
  const { rx, ry, bodyCy, chonk, phaseOffset, tuck, gallopPhase, behaviorTime } = pose;
  const animTime = safeNum(animTimeRaw, 0);
  const vx = safeNum(vxRaw, 0);
  const vy = safeNum(vyRaw, 0);
  const velDrag = clamp(Math.abs(vx) / 340, 0, 1);
  const vyFactor = clamp(vy / 520, -1, 1);

  let p0x = -rx * (0.8 + chonk * 0.05);
  let p0y = bodyCy + ry * (0.04 + chonk * 0.14);

  let p1x: number;
  let p1y: number;
  let p2x: number;
  let p2y: number;
  let p3x: number;
  let p3y: number;

  if (pose.isSleeping) {
    // Curled cozily around the catnap ball resting along ground
    p0x = -rx * 0.86;
    p0y = -4.2;
    const breatheShift = pose.breath * 10;
    p1x = -rx * 1.14;
    p1y = -1.8 + breatheShift;
    p2x = -rx * 0.56;
    p2y = 0.6;
    p3x = rx * 0.34;
    p3y = -1.6 + Math.sin(animTime * 1.2 + phaseOffset) * 0.5;
  } else if (pose.isStretching) {
    // High upright curling happy stretch hook!
    p0x = -rx * 0.84;
    p0y = bodyCy - ry * 0.52;
    const sway = Math.sin(behaviorTime * 2.8) * 2.5;
    p1x = p0x - rx * 0.28;
    p1y = p0y - 14;
    p2x = p0x - rx * 0.12 + sway;
    p2y = p0y - 28;
    p3x = p0x + rx * 0.24 + sway * 1.3;
    p3y = p0y - 24;
  } else if (pose.isTailChasing) {
    // Lively whipping curly loop that the cat wiggles back to watch!
    const whip = Math.sin(behaviorTime * 10.5);
    const whipCos = Math.cos(behaviorTime * 10.5);
    p1x = p0x - rx * 0.58;
    p1y = p0y - 10 + whip * 6;
    p2x = p0x - rx * (0.36 - whipCos * 0.34);
    p2y = p0y - 26 + whip * 7;
    p3x = p0x + rx * (0.14 + whipCos * 0.26);
    p3y = p0y - 18 - whip * 8;
  } else if (pose.isSitting || pose.isGrooming) {
    // Graceful curled floor-sweeping tail tip slowly twitching
    p0x = -rx * 0.82;
    p0y = -5.5;
    const slowCurl = Math.sin(behaviorTime * 1.8) * 3.8;
    p1x = p0x - rx * 0.52;
    p1y = -2.8;
    p2x = p0x - rx * 0.68 + slowCurl * 0.4;
    p2y = -14 + slowCurl * 0.3;
    p3x = p0x - rx * 0.22 + slowCurl;
    p3y = -17.5 - Math.abs(slowCurl) * 0.2;
  } else if (pose.isAirTuck) {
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
  } else if (pose.isPacing) {
    // Curious gently bobbing walking tail
    const sway = Math.sin(behaviorTime * 4.5) * 3.6;
    p1x = p0x - rx * 0.48;
    p1y = p0y - 6;
    p2x = p0x - rx * 0.68;
    p2y = p0y - 19 + sway * 0.4;
    p3x = p0x - rx * 0.34 + sway;
    p3y = p0y - 24 + sway * 0.3;
  } else {
    // Idle / Co-op / Petted: upright question-mark S-curve with gentle sway + periodic tip flick
    const happyBoost = pose.isPetted || pose.isCoopBoop || pose.isCoopGroom ? 1.55 : 1;
    const slowSway = Math.sin(animTime * 2.1 * happyBoost + phaseOffset) * 4.4;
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
    const taper = 1 - t * 0.38 + Math.sin(t * Math.PI) * 0.16;
    const r = tipHalfW + (baseHalfW - tipHalfW) * Math.max(0, taper);
    spinePts.push({ x: pt.x, y: pt.y, nx, ny, r });
    leftPts.push({ x: pt.x + nx * r, y: pt.y + ny * r });
    rightPts.push({ x: pt.x - nx * r, y: pt.y - ny * r });
  }

  const tailFill =
    coatStyle === "tuxedo"
      ? PALETTE.ink
      : coatStyle === "van"
        ? PALETTE.graphite
        : coatStyle === "tabby"
          ? PALETTE.taupe
          : PALETTE.mist;

  const traceTailOutline = () => {
    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i <= steps; i++) {
      ctx.lineTo(leftPts[i].x, leftPts[i].y);
    }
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

  if (coatStyle === "tuxedo") {
    const tip = spinePts[steps];
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, tip.r * 1.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (coatStyle === "tabby") {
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
  } else if (coatStyle === "van") {
    const mid = spinePts[6];
    ctx.strokeStyle = paletteRgba("mist", 0.5);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(mid.x - mid.nx * (mid.r + 1), mid.y - mid.ny * (mid.r + 1));
    ctx.lineTo(mid.x + mid.nx * (mid.r + 1), mid.y + mid.ny * (mid.r + 1));
    ctx.stroke();
  } else if (coatStyle === "calico-mono") {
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
 * Real sculpted feline paw (NOT a plain oval!):
 * - Curved ankle/wrist notch entering a sculpted arched instep & forward toe bulge
 * - 2 crisp subtle toe-cleft ink lines separating 3 distinct cat toes
 * - Soft metacarpal pad + 3 tiny taupe toe-bean pads visible when lifted/leaping/running/grooming
 * - Optional extended claws during paw swipe!
 */
function drawFelinePaw(ctx: CanvasRenderingContext2D, opts: FelinePawOptions): void {
  const {
    x,
    y,
    rot,
    pawW,
    pawH,
    pawFill,
    isFar,
    lifted = false,
    tucked = false,
    splayed = false,
    clawExtend = 0,
  } = opts;

  const w = pawW * (splayed ? 1.15 : 1);
  const h = pawH * (tucked ? 0.96 : 1.04);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  // Extended subtle monochrome claws during active paw swipe!
  if (clawExtend > 0.08 && !isFar) {
    const ext = clamp(clawExtend, 0, 1);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.35;
    ctx.lineCap = "round";
    for (let i = -1; i <= 1; i++) {
      const cy = i * h * 0.42;
      const sx = w * 0.84;
      const ex = w * (0.95 + ext * 0.85);
      ctx.beginPath();
      ctx.moveTo(sx, cy);
      ctx.quadraticCurveTo((sx + ex) * 0.55, cy - 1.1 * ext, ex, cy + 1.1 * ext);
      ctx.stroke();
    }
  }

  // Sculpted feline paw outline (curved wrist/ankle -> arched top -> rounded toe knuckle -> cushioned sole)
  ctx.fillStyle = pawFill;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = isFar ? 1.55 : 1.85;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  if (tucked) {
    // Neat tucked feline paw with visible wrist contour and flat resting sole
    ctx.moveTo(-w * 0.78, -h * 0.82);
    ctx.quadraticCurveTo(-w * 0.12, -h * 0.96, w * 0.46, -h * 0.62);
    ctx.bezierCurveTo(w * 1.06, -h * 0.34, w * 1.14, h * 0.52, w * 0.68, h * 0.82);
    ctx.lineTo(-w * 0.62, h * 0.84);
    ctx.bezierCurveTo(-w * 1.0, h * 0.68, -w * 1.02, -h * 0.25, -w * 0.78, -h * 0.82);
  } else {
    // Expressive reaching / stepping feline paw with sculpted heel notch & forward toes
    ctx.moveTo(-w * 0.84, -h * 0.58);
    ctx.quadraticCurveTo(-w * 0.14, -h * 0.98, w * 0.46, -h * 0.7);
    ctx.bezierCurveTo(w * 1.08, -h * 0.48, w * 1.16, h * 0.44, w * 0.66, h * 0.82);
    ctx.quadraticCurveTo(0, h * 0.96, -w * 0.66, h * 0.74);
    ctx.bezierCurveTo(-w * 1.04, h * 0.54, -w * 1.02, -h * 0.18, -w * 0.84, -h * 0.58);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle curved wrist/ankle cuff accent on tucked/idle near paws
  if (tucked && !isFar) {
    ctx.strokeStyle = paletteRgba("ink", 0.28);
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(-w * 0.64, -h * 0.66);
    ctx.quadraticCurveTo(-w * 0.22, -h * 0.34, -w * 0.48, h * 0.18);
    ctx.stroke();
  }

  // Soft underside paw-pad & toe-bean silhouette when lifted / leaping / running / grooming
  if (lifted) {
    ctx.fillStyle = PALETTE.taupe;
    // Soft metacarpal cushion pad
    ctx.beginPath();
    ctx.ellipse(-w * 0.12, h * 0.24, w * 0.3, h * 0.34, -0.1, 0, Math.PI * 2);
    ctx.fill();
    // 3 tiny feline toe-bean pads
    ctx.beginPath();
    ctx.arc(w * 0.32, -h * 0.26, Math.max(0.65, w * 0.13), 0, Math.PI * 2);
    ctx.arc(w * 0.48, h * 0.08, Math.max(0.65, w * 0.13), 0, Math.PI * 2);
    ctx.arc(w * 0.3, h * 0.42, Math.max(0.62, w * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }

  // 2 subtle crisp toe-cleft ink lines (defining 3 distinct feline toes!)
  ctx.strokeStyle = paletteRgba("ink", isFar ? 0.45 : 0.72);
  ctx.lineWidth = isFar ? 0.9 : 1.08;
  ctx.beginPath();
  // Upper toe cleft
  ctx.moveTo(w * 0.44, -h * 0.08);
  ctx.quadraticCurveTo(w * 0.72, -h * 0.02, w * 0.94, h * 0.1);
  // Lower toe cleft
  ctx.moveTo(w * 0.34, h * 0.32);
  ctx.quadraticCurveTo(w * 0.64, h * 0.4, w * 0.84, h * 0.52);
  ctx.stroke();

  ctx.restore();
}

/**
 * Articulated feline limbs with natural bent joints (elbow/hock) and real sculpted cat paws.
 */
function drawCatLimbs(
  ctx: CanvasRenderingContext2D,
  coatStyle: CoatStyle,
  pose: CatPoseMetrics,
  side: "far" | "near",
): void {
  const { rx, ry, bodyCy, chonk, gallopPhase, tuck, behaviorTime } = pose;
  const isFar = side === "far";

  const legFill = isFar
    ? coatStyle === "tuxedo"
      ? PALETTE.graphite
      : PALETTE.taupe
    : coatStyle === "tuxedo"
      ? PALETTE.ink
      : getCoatBaseColor(coatStyle);

  const pawFill = isFar
    ? coatStyle === "calico-mono" || coatStyle === "tabby"
      ? PALETTE.taupe
      : PALETTE.mist
    : PALETTE.cream;

  const pawW = 5.6 - chonk * 0.3;
  const pawH = 3.55 + (1 - chonk) * 0.42;
  const phaseShift = isFar ? 0.62 : 0;
  const sideOffsetX = isFar ? 3.2 : -1.2;

  // Sleeping catnap: paws tucked softly right under chin
  if (pose.isSleeping) {
    if (isFar) return;
    drawFelinePaw(ctx, {
      x: rx * 0.72,
      y: -pawH * 0.72,
      rot: 0.08,
      pawW: pawW * 0.92,
      pawH: pawH * 0.82,
      pawFill,
      isFar: false,
      tucked: true,
    });
    return;
  }

  let backX = -rx * (0.44 - chonk * 0.06) + sideOffsetX;
  let backY = -pawH * 0.82;
  let backRot = 0;

  let frontX = rx * (0.42 - chonk * 0.06) + sideOffsetX;
  let frontY = -pawH * 0.82;
  let frontRot = 0;

  let backLifted = false;
  let frontLifted = false;
  let frontTucked = false;
  let backTucked = false;
  let frontSplayed = false;
  let frontClawExtend = 0;

  if (pose.isRun) {
    const s = Math.sin(gallopPhase + phaseShift);
    const liftBack = Math.max(0, -s);
    const liftFront = Math.max(0, s);
    const reach = 10.6 - chonk * 3.4;

    backX = -rx * 0.44 - s * reach + sideOffsetX * 0.6;
    backY = -pawH * 0.82 - liftBack * (6.6 - chonk * 2.0);
    backRot = s * 0.56;
    backLifted = liftBack > 0.28;

    frontX = rx * 0.44 + s * reach + sideOffsetX * 0.6;
    frontY = -pawH * 0.82 - liftFront * (7.2 - chonk * 2.0);
    frontRot = -s * 0.58;
    frontLifted = liftFront > 0.25;
  } else if (pose.isJump) {
    // Expressive reaching forepaws + pushing-off hind paws showing feline toe-bean undersides!
    backX = -rx * 0.7 + sideOffsetX * 0.7;
    backY = bodyCy + ry * 0.94 + (isFar ? -1.4 : 1.4);
    backRot = 0.62;
    backLifted = true;

    frontX = rx * 0.76 + sideOffsetX * 0.6;
    frontY = bodyCy + ry * 0.36 + (isFar ? -2.2 : 1.4);
    frontRot = -0.64;
    frontLifted = true;
  } else if (pose.isAirTuck) {
    backX = -rx * (0.32 - tuck * 0.07) + sideOffsetX * 0.5;
    backY = bodyCy + ry * (0.96 - tuck * 0.05);
    backRot = -0.26;
    backTucked = true;

    frontX = rx * (0.32 - tuck * 0.07) + sideOffsetX * 0.5;
    frontY = bodyCy + ry * (0.96 - tuck * 0.05);
    frontRot = 0.26;
    frontTucked = true;
  } else if (pose.isStretching) {
    // Bow stretch: front paws extended far forward low along y = 0, hind paws planted tall under high rump
    backX = -rx * 0.72 + sideOffsetX * 0.5;
    backY = -pawH * 0.82;
    backRot = 0.05;

    frontX = rx * 1.24 + sideOffsetX * 0.45;
    frontY = -pawH * 0.75;
    frontRot = -0.06;
    frontSplayed = true;
  } else if (pose.isGrooming) {
    // Seated neat hind paw + raised articulated near front paw rhythmically wiping cheek!
    backX = -rx * 0.36 + sideOffsetX * 0.45;
    backY = -pawH * 0.82;
    backTucked = true;

    if (!isFar) {
      const wipe = Math.sin(behaviorTime * 6.8);
      const wipeCos = Math.cos(behaviorTime * 6.8);
      frontX = pose.headX + pose.headR * 0.36 + wipeCos * 2.2;
      frontY = pose.headY + pose.headR * 0.26 + wipe * 3.2;
      frontRot = -1.25 + wipe * 0.26;
      frontLifted = true;
    } else {
      frontX = rx * 0.46;
      frontY = -pawH * 0.82;
      frontTucked = true;
    }
  } else if (pose.isSitting) {
    // Neat seated loaf: haunch tucked, twin front paws placed neatly together at ground
    backX = -rx * 0.38 + sideOffsetX * 0.45;
    backY = -pawH * 0.82;
    backTucked = true;

    frontX = rx * 0.44 + (isFar ? 4.0 : 0.6);
    frontY = -pawH * 0.82;
    frontTucked = true;
  } else if (pose.isPacing) {
    // Smooth curious walking gait
    const s = Math.sin(behaviorTime * 5.2 + phaseShift);
    const reach = 6.2 - chonk * 1.4;
    backX = -rx * 0.42 - s * reach + sideOffsetX * 0.5;
    backY = -pawH * 0.82 - Math.max(0, -s) * 2.8;
    backRot = s * 0.28;
    backLifted = -s > 0.45;

    frontX = rx * 0.44 + s * reach + sideOffsetX * 0.5;
    frontY = -pawH * 0.82 - Math.max(0, s) * 3.0;
    frontRot = -s * 0.3;
    frontLifted = s > 0.45;
  } else if (pose.isTailChasing) {
    const hop = Math.sin(behaviorTime * 7.6 + phaseShift);
    backX = -rx * 0.42 + hop * 4.5 + sideOffsetX * 0.5;
    backY = -pawH * 0.82 - Math.max(0, hop) * 3.5;
    backRot = -hop * 0.35;
    backLifted = hop > 0.3;

    frontX = rx * 0.4 - hop * 4.2 + sideOffsetX * 0.5;
    frontY = -pawH * 0.82 - Math.max(0, -hop) * 3.5;
    frontRot = hop * 0.35;
    frontLifted = -hop > 0.3;
  } else if (pose.isCoopGroom && !isFar) {
    // Affectionate co-op groom: gently lifted front paw leaning toward friend
    const wave = Math.sin(behaviorTime * 6.0);
    frontX = rx * 0.78 + wave * 2.4;
    frontY = bodyCy + ry * 0.1 + Math.abs(wave) * 2.2;
    frontRot = -0.78 + wave * 0.22;
    frontLifted = true;
    backTucked = true;
  } else {
    // Natural 4-paw standing pose (default when stopped!):
    // All 4 distinct feline legs & sculpted paws planted firmly with readable far/near stagger!
    const stanceFront = rx * (0.52 - chonk * 0.08);
    const stanceBack = -rx * (0.54 - chonk * 0.08);
    const weightShift = Math.sin(pose.behaviorTime * 1.15) * 0.55;
    backX = stanceBack + (isFar ? 5.2 : -1.4) + weightShift * 0.3;
    frontX = stanceFront + (isFar ? 4.4 : -1.2) - weightShift * 0.3;
    backY = -pawH * 0.78;
    frontY = -pawH * 0.78;
    backTucked = false;
    frontTucked = false;
  }

  // Active Paw / Claw Swipe overrides near front paw into a crisp forward slashing arc!
  if (pose.isSwiping && !isFar) {
    const p = pose.swipeProgress;
    const slashArc = Math.sin(p * Math.PI);
    const sweepReach = 12 + pose.swipePower * 4.8;
    frontX = rx * 0.68 + slashArc * sweepReach;
    frontY = bodyCy - ry * 0.22 + (p - 0.35) * 16;
    frontRot = -0.95 + p * 1.45;
    frontLifted = true;
    frontTucked = false;
    frontClawExtend = slashArc * clamp(pose.swipePower / 2.2, 0.35, 1);
  }

  const hipX = -rx * (pose.isStretching ? 0.74 : 0.52) + sideOffsetX * 0.5;
  const hipY = pose.isStretching ? bodyCy - ry * 0.2 : bodyCy + ry * 0.32;
  const shoulderX = rx * (pose.isStretching ? 0.72 : 0.5) + sideOffsetX * 0.5;
  const shoulderY = pose.isStretching ? -6.5 : bodyCy + ry * 0.34;

  const drawArticulatedLimb = (
    anchorX: number,
    anchorY: number,
    px: number,
    py: number,
    rot: number,
    isFront: boolean,
    lifted: boolean,
    tucked: boolean,
    splayed: boolean,
    clawExtend: number,
  ) => {
    ctx.save();
    const dist = Math.hypot(px - anchorX, py - anchorY);
    if (dist > 3.6 && !pose.isAirTuck) {
      const ankleX = px - Math.cos(rot) * 1.8;
      const ankleY = py - Math.sin(rot) * 1.2;

      if (!isFront && !tucked) {
        // Genuine feline digitigrade hind leg (Z-bend: hip -> thigh -> backward-angled hock/heel -> shin -> paw!)
        const hockX = (anchorX + ankleX) * 0.5 - (pose.isJump ? 4.8 : 4.4);
        const hockY = (anchorY + ankleY) * 0.54 + 0.8;

        // Upper muscular thigh contour
        ctx.fillStyle = legFill;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = isFar ? 1.5 : 1.75;
        ctx.beginPath();
        ctx.ellipse(
          (anchorX + hockX) * 0.5 + 1.4,
          (anchorY + hockY) * 0.5 - 0.5,
          4.2 + chonk * 1.2,
          Math.max(3.6, dist * 0.28),
          0.32,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.stroke();

        // Tapered hock-to-paw digitigrade lower leg
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = (isFar ? 5.6 : 6.3) - chonk * 0.55;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(anchorX, anchorY);
        ctx.lineTo(hockX, hockY);
        ctx.lineTo(ankleX, ankleY);
        ctx.stroke();

        ctx.strokeStyle = legFill;
        ctx.lineWidth = (isFar ? 3.1 : 3.65) - chonk * 0.35;
        ctx.beginPath();
        ctx.moveTo(anchorX, anchorY);
        ctx.lineTo(hockX, hockY);
        ctx.lineTo(ankleX, ankleY);
        ctx.stroke();
      } else {
        // Graceful feline foreleg: shoulder -> subtle backward elbow bend -> slender vertical shin -> wrist
        const midX = (anchorX + ankleX) * 0.5 + (isFront ? -2.3 : -3.4);
        const midY = (anchorY + ankleY) * 0.5 + (isFront ? 1.2 : 1.0);

        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = (isFar ? 5.8 : 6.4) - chonk * 0.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(anchorX, anchorY);
        ctx.quadraticCurveTo(midX, midY, ankleX, ankleY);
        ctx.stroke();

        ctx.strokeStyle = legFill;
        ctx.lineWidth = (isFar ? 3.2 : 3.7) - chonk * 0.38;
        ctx.beginPath();
        ctx.moveTo(anchorX, anchorY);
        ctx.quadraticCurveTo(midX, midY, ankleX, ankleY);
        ctx.stroke();
      }
    }

    drawFelinePaw(ctx, {
      x: px,
      y: py,
      rot,
      pawW,
      pawH,
      pawFill,
      isFar,
      lifted,
      tucked,
      splayed,
      clawExtend,
    });
    ctx.restore();
  };

  drawArticulatedLimb(
    hipX,
    hipY,
    backX,
    backY,
    backRot,
    false,
    backLifted,
    backTucked,
    false,
    0,
  );
  drawArticulatedLimb(
    shoulderX,
    shoulderY,
    frontX,
    frontY,
    frontRot,
    true,
    frontLifted,
    frontTucked,
    frontSplayed,
    frontClawExtend,
  );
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
    ctx.fillStyle = paletteRgba("mist", 0.42);
    ctx.beginPath();
    ctx.ellipse(-rx * 0.14, bodyCy - ry * 0.72, rx * 0.48, ry * 0.26, -0.1, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (coat === "tabby") {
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

    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.ellipse(rx * 0.08, bodyCy + ry * 0.84, rx * 0.74, ry * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (coat === "calico-mono") {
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

function drawBodyCelShading(
  ctx: CanvasRenderingContext2D,
  coat: CoatStyle,
  rx: number,
  ry: number,
  bodyCy: number,
  chonk: number,
): void {
  const shadowColor =
    coat === "calico-mono" || coat === "tabby"
      ? paletteRgba("taupe", 0.55)
      : paletteRgba("mist", 0.82);

  ctx.fillStyle = shadowColor;
  ctx.beginPath();
  ctx.ellipse(-rx * 0.18, bodyCy + ry * 0.88, rx * 0.92, ry * 0.42, -0.06, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = paletteRgba("taupe", coat === "van" ? 0.34 : 0.42);
  ctx.beginPath();
  ctx.ellipse(-rx * 0.64, bodyCy + ry * 0.58, rx * 0.4, ry * 0.46, -0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = paletteRgba("cream", coat === "tuxedo" ? 0.26 : 0.45);
  ctx.lineWidth = 1.6 + chonk * 0.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(0, bodyCy - ry * 0.12, rx * 0.74, ry * 0.78, 0, Math.PI * 1.15, Math.PI * 1.72);
  ctx.stroke();
}

function drawChestFurTuft(
  ctx: CanvasRenderingContext2D,
  coat: CoatStyle,
  pose: CatPoseMetrics,
): void {
  if (pose.isSleeping || pose.isStretching) return;
  const { rx, ry, bodyCy, chonk } = pose;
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

    ctx.strokeStyle = paletteRgba("cream", 0.38);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(collarStartX + 1.5, collarStartY - 0.6);
    ctx.quadraticCurveTo(collarCtrlX, collarCtrlY - 0.9, collarEndX - 1.5, collarEndY - 0.5);
    ctx.stroke();

    const speedSwing = clamp(-Math.abs(vx) / 260, -1, 0) * 3.4;
    const gallopBob = pose.isRun ? Math.sin(gallopPhase * 2) * 1.4 : Math.sin(worldTime * 3.2) * 0.45;
    const bellX = neckX + headR * 0.34 + speedSwing * 0.55;
    const bellY = neckY + headR * 0.36 + gallopBob + clamp(vy / 900, -1.2, 1.2);
    const bellR = 3.25;

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(neckX + headR * 0.32, neckY + headR * 0.18);
    ctx.lineTo(bellX, bellY - bellR + 0.5);
    ctx.stroke();

    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(bellX, bellY, bellR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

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

  ctx.strokeStyle = PALETTE.graphite;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(neckX + headR * 0.08, neckY + headR * 0.06);
  ctx.lineTo(neckX + headR * 0.18, neckY + headR * 0.3);
  ctx.stroke();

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
  flattenY = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(1, clamp(flattenY, 0.62, 1.05));

  const ew = headR * 0.48;
  const eh = headR * 0.74;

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
    ctx.fillStyle = PALETTE.graphite;
    ctx.beginPath();
    ctx.ellipse(-headR * 0.36, -headR * 0.72, headR * 0.48, headR * 0.42, -0.2, 0, Math.PI * 2);
    ctx.ellipse(headR * 0.34, -headR * 0.74, headR * 0.4, headR * 0.36, 0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (coat === "tabby") {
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

  ctx.fillStyle = PALETTE.taupe;
  ctx.beginPath();
  ctx.arc(0.7, 0.4, 0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Sound-ripple arcs radiating from the cat's mouth during meow!
 */
function drawMeowMouthRipples(
  ctx: CanvasRenderingContext2D,
  headR: number,
  meowTimer: number,
  worldTime: number,
): void {
  const norm = clamp(meowTimer / 1.15, 0, 1);
  const pulse = fract(worldTime * 3.4);
  const mouthX = headR * 0.96;
  const mouthY = headR * 0.32;

  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 2; i++) {
    const p = fract(pulse + i * 0.5);
    const radius = 4.5 + p * 9.5;
    const alpha = (1 - p) * Math.min(1, norm * 1.5) * 0.78;
    ctx.strokeStyle = paletteRgba(i === 0 ? "ink" : "slate", alpha);
    ctx.lineWidth = 1.35 - p * 0.45;
    ctx.beginPath();
    ctx.arc(mouthX, mouthY, radius, -0.48, 0.48);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Curved Bauhaus monochrome claw slash arcs scaled dynamically by cat.swipePower:
 * - Tabby / Tekir (>= 2.5): bold wide triple parallel crescent claw slash arcs + sparks
 * - Calico / Tuxedo (1.2..2.4): crisp medium triple crescent arcs
 * - Van (~1.0): delicate dainty paw-tap arc + cute twinkle glint
 */
function drawSwipeSlashArcs(ctx: CanvasRenderingContext2D, pose: CatPoseMetrics): void {
  const p = pose.swipeProgress;
  const vis = Math.sin(clamp(p, 0, 1) * Math.PI);
  if (vis <= 0.02) return;

  const power = pose.swipePower;
  const isPowerSlash = power >= 2.5;
  const isDelicateVan = power <= 1.15;
  const powerNorm = clamp((power - 1.0) / 2.0, 0, 1);

  const cx = pose.rx * 0.76 + p * (8 + powerNorm * 10);
  const cy = pose.bodyCy + pose.ry * 0.02;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (isDelicateVan) {
    // Dainty aristocratic Van paw-tap arc + subtle twin companions & tiny twinkle
    const baseR = 14 + p * 4;
    const startA = -0.82 + p * 0.16;
    const endA = 0.56 + p * 0.18;

    ctx.strokeStyle = paletteRgba("graphite", vis * 0.85);
    ctx.lineWidth = 1.55;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = paletteRgba("slate", vis * 0.55);
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.arc(cx - 2.5, cy - 1.2, baseR - 3.4, startA + 0.14, endA - 0.14);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx + 2.2, cy + 1.2, baseR + 2.8, startA + 0.22, endA - 0.2);
    ctx.stroke();

    // Tiny monochrome 4-point tap twinkle
    const sx = cx + Math.cos(0.1) * (baseR + 4.5);
    const sy = cy + Math.sin(0.1) * (baseR + 4.5);
    const sr = 3.2 * vis;
    ctx.fillStyle = paletteRgba("ink", vis * 0.8);
    ctx.beginPath();
    ctx.moveTo(sx, sy - sr);
    ctx.lineTo(sx + sr * 0.28, sy - sr * 0.28);
    ctx.lineTo(sx + sr, sy);
    ctx.lineTo(sx + sr * 0.28, sy + sr * 0.28);
    ctx.lineTo(sx, sy + sr);
    ctx.lineTo(sx - sr * 0.28, sy + sr * 0.28);
    ctx.lineTo(sx - sr, sy);
    ctx.lineTo(sx - sr * 0.28, sy - sr * 0.28);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    return;
  }

  // 3 crisp parallel crescent claw arcs!
  const baseRadius = 18 + powerNorm * 14 + p * (4 + powerNorm * 5);
  const arcSpanStart = -(0.96 + powerNorm * 0.26) + p * 0.18;
  const arcSpanEnd = 0.68 + powerNorm * 0.26 + p * 0.18;
  const spacing = 4.2 + powerNorm * 2.4;

  const offsets = [-1, 0, 1];
  for (let i = 0; i < offsets.length; i++) {
    const off = offsets[i];
    const r = baseRadius + off * spacing;
    const isCenter = off === 0;
    const inset = isCenter ? 0 : 0.12;
    const a0 = arcSpanStart + inset;
    const a1 = arcSpanEnd - inset * 0.8;
    const strokeW = (isCenter ? 2.4 : 1.75) + powerNorm * (isCenter ? 1.7 : 1.15);

    // Bold ink outer claw arc
    ctx.strokeStyle = paletteRgba(isCenter || isPowerSlash ? "ink" : "graphite", vis * (isCenter ? 0.96 : 0.82));
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.arc(cx, cy + off * 1.4, r, a0, a1);
    ctx.stroke();

    // Crisp cream inner gleam edge on Tabby/Tekir bold slashes
    if (isPowerSlash) {
      ctx.strokeStyle = paletteRgba("cream", vis * (isCenter ? 0.86 : 0.62));
      ctx.lineWidth = Math.max(0.9, strokeW * 0.34);
      ctx.beginPath();
      ctx.arc(cx - 1.2, cy + off * 1.4, Math.max(2, r - strokeW * 0.45), a0 + 0.08, a1 - 0.08);
      ctx.stroke();
    }
  }

  // Extra kinetic slash flicks for powerhouse Tabby/Tekir
  if (isPowerSlash) {
    ctx.strokeStyle = paletteRgba("ink", vis * 0.85);
    ctx.lineWidth = 1.65;
    for (let i = 0; i < 2; i++) {
      const ang = -0.35 + i * 0.72;
      const r0 = baseRadius + spacing + 3;
      const r1 = r0 + 8.5 * vis;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawCatHead(
  ctx: CanvasRenderingContext2D,
  coatStyle: CoatStyle,
  animTimeRaw: number,
  pose: CatPoseMetrics,
  worldTime: number,
): void {
  const {
    headX,
    headY,
    headR,
    headTilt,
    chonk,
    tier,
    phaseOffset,
    isIdle,
    isRun,
    isSlam,
    isHappy,
    isSleeping,
    isGrooming,
    isStretching,
    isPetted,
    isMeowing,
    meowTimer,
    earBackAngle,
    earFlattenY,
  } = pose;
  const animTime = safeNum(animTimeRaw, 0);
  const isHeavyExertion = tier === "heavy" && (isRun || pose.isJump || pose.isFall);
  const isHeavyAirSurprised = tier === "heavy" && (pose.isJump || pose.isFall) && !isHappy;

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(headTilt);

  // Periodic ear twitch when idle/sitting; smooth aerodynamic sweep-back when running/slamming/swiping
  const earCycle = (animTime + phaseOffset * 1.3) % 4.5;
  const earFlick =
    (isIdle || pose.isSitting) && !isSleeping && earCycle < 0.22
      ? Math.sin((earCycle / 0.22) * Math.PI) * 0.28
      : 0;

  const leftEarColor = coatStyle === "tuxedo" ? PALETTE.ink : PALETTE.graphite;
  const rightEarColor = coatStyle === "calico-mono" ? PALETTE.taupe : leftEarColor;

  // Back ear & front ear with dynamic earBackAngle sweep-back!
  drawCatEar(
    ctx,
    -headR * 0.52,
    -headR * 0.62,
    -0.22 + earBackAngle,
    leftEarColor,
    headR,
    earFlattenY,
  );
  drawCatEar(
    ctx,
    headR * 0.42,
    -headR * 0.64,
    0.18 + earBackAngle * 0.92 + earFlick,
    rightEarColor,
    headR,
    earFlattenY,
  );

  // Sculpted head base with plump cheeks when normal/heavy
  const cheekSwell = chonk * 2.3;
  const headRx = headR + cheekSwell * 0.58;
  const headRy = headR * (0.95 - chonk * 0.04);
  const headBase = getCoatBaseColor(coatStyle);

  ctx.fillStyle = headBase;
  ctx.beginPath();
  ctx.ellipse(0, 0.5, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Clipped head coat markings + soft lower-chin cel-shading
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0.5, Math.max(1, headRx - 0.8), Math.max(1, headRy - 0.8), 0, 0, Math.PI * 2);
  ctx.clip();
  drawHeadCoatMarkings(ctx, coatStyle, headR);

  ctx.fillStyle = paletteRgba(coatStyle === "tabby" ? "taupe" : "mist", 0.62);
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
    (isIdle || pose.isSitting) &&
    !isHappy &&
    !isSleeping &&
    (blinkCycle > 3.68 ||
      (Math.floor((animTime + phaseOffset) / 3.85) % 3 === 1 &&
        blinkCycle > 3.42 &&
        blinkCycle < 3.54));

  const eyeY = 0.4;
  const leftEyeX = headR * 0.3;
  const rightEyeX = headR * 0.74;

  if (isSleeping) {
    // Cozy sleeping closed 'u u' eyelids
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.85;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY + 0.2, 2.55, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightEyeX, eyeY + 0.2, 2.25, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
  } else if (isHappy || isStretching || isGrooming) {
    // Blissful '^ ^' curved smiling eyes (after eating, petted, stretching, grooming, co-op nuzzle!)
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
    // Charismatic ink eyes with crisp #F6F4EE specular catchlight dots
    const eyeR = pose.isJump || pose.isTailChasing ? 2.68 : 2.45;
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.arc(rightEyeX, eyeY, eyeR * 0.88, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(leftEyeX + 0.78, eyeY - 0.82, 0.88, 0, Math.PI * 2);
    ctx.arc(rightEyeX + 0.65, eyeY - 0.76, 0.76, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(leftEyeX - 0.75, eyeY + 0.82, 0.42, 0, Math.PI * 2);
    ctx.arc(rightEyeX - 0.62, eyeY + 0.75, 0.36, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = paletteRgba("ink", 0.35);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY + 0.5, eyeR + 0.8, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  // Cute tiny inverted-triangle nose + expressive snout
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

  if (isMeowing && meowTimer > 0.62) {
    // Expressive open calling meow mouth!
    ctx.fillStyle = PALETTE.graphite;
    ctx.beginPath();
    ctx.ellipse(snoutX, snoutY + 1.65, 1.9, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.taupe;
    ctx.beginPath();
    ctx.ellipse(snoutX, snoutY + 2.55, 1.15, 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (isHappy || isPetted) {
    // Blissful open-w (ω) delighted smile!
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
  } else if (isGrooming) {
    // Tiny cute monochrome taupe tongue-lick peek!
    ctx.fillStyle = PALETTE.taupe;
    ctx.beginPath();
    ctx.ellipse(snoutX + 0.6, snoutY + 2.1, 1.45, 1.8, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isHeavyAirSurprised) {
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
  if (tier === "heavy" || chonk > 0.5 || isHappy || isPetted) {
    const puffAlpha = isHappy || isPetted ? 0.85 : tier === "heavy" ? 0.9 : (chonk - 0.5) * 1.8;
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

  // Delicate crisp hairline whiskers
  ctx.strokeStyle = paletteRgba("ink", 0.72);
  ctx.lineWidth = 1;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(headR * 0.02, snoutY - 1.1);
  ctx.lineTo(-headR * 0.44, snoutY - 2.6);
  ctx.moveTo(headR * 0.0, snoutY + 0.4);
  ctx.lineTo(-headR * 0.48, snoutY + 0.5);
  ctx.moveTo(headR * 0.02, snoutY + 1.8);
  ctx.lineTo(-headR * 0.4, snoutY + 3.2);
  ctx.moveTo(headR * 0.96, snoutY - 0.6);
  ctx.lineTo(headR * 1.32, snoutY - 1.8);
  ctx.moveTo(headR * 0.94, snoutY + 1.4);
  ctx.lineTo(headR * 1.28, snoutY + 2.5);
  ctx.stroke();

  // Curious sniff marks when pacing
  if (pose.isPacing) {
    const sniffAlpha = 0.42 + Math.sin(pose.behaviorTime * 7) * 0.25;
    ctx.strokeStyle = paletteRgba("slate", clamp(sniffAlpha, 0.15, 0.75));
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.arc(snoutX + 7.5, snoutY + 1.2, 2.2, -0.7, 0.7);
    ctx.stroke();
  }

  // Sound-ripple arcs near mouth while meowing
  if (isMeowing) {
    drawMeowMouthRipples(ctx, headR, meowTimer, worldTime);
  }

  // Comical monochrome pulsing sweat drop when heavy & exerting
  if (isHeavyExertion) {
    drawHeavySweatDrop(ctx, headR, worldTime);
  }

  ctx.restore();
}

function drawMonochromeHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number,
): void {
  const a = clamp(alpha, 0, 1);
  if (a <= 0.02) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = paletteRgba("ink", a * 0.92);
  ctx.strokeStyle = paletteRgba("cream", a * 0.92);
  ctx.lineWidth = 1.2;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, size * 0.42);
  ctx.bezierCurveTo(-size * 0.95, -size * 0.12, -size * 0.62, -size * 0.95, 0, -size * 0.32);
  ctx.bezierCurveTo(size * 0.62, -size * 0.95, size * 0.95, -size * 0.12, 0, size * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawPurrWaves(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  worldTime: number,
  alpha: number,
): void {
  const a = clamp(alpha, 0, 1);
  if (a <= 0.02) return;

  ctx.save();
  ctx.strokeStyle = paletteRgba("graphite", a * 0.78);
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  for (const dir of [-1, 1]) {
    const phase = Math.sin(worldTime * 7.5 + dir) * 1.4;
    const bx = cx + dir * 22;
    const by = cy + phase;
    ctx.beginPath();
    ctx.moveTo(bx - 4, by);
    ctx.quadraticCurveTo(bx - 1.5, by - 3.2, bx, by);
    ctx.quadraticCurveTo(bx + 1.5, by + 3.2, bx + 4, by);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * World-aligned floating speech tag (never mirrored when facing left!).
 */
function drawMeowSpeechTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  anchorY: number,
  meowTimer: number,
): void {
  const safeTimer = Math.max(0, safeNum(meowTimer, 0));
  if (safeTimer <= 0) return;

  const progress = clamp(1 - safeTimer / 1.15, 0, 1);
  const fadeIn = clamp(progress / 0.14, 0, 1);
  const fadeOut = clamp(safeTimer / 0.28, 0, 1);
  const alpha = Math.min(fadeIn, fadeOut);
  if (alpha <= 0.02) return;

  const label = (text || "miyav!").trim() || "miyav!";
  const floatY = anchorY - progress * 11;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = "700 10.5px Inter, system-ui, sans-serif";
  const measured =
    typeof ctx.measureText === "function" ? ctx.measureText(label).width : label.length * 6.2;
  const textW = Number.isFinite(measured) ? measured : label.length * 6.2;
  const pillW = Math.max(38, textW + 14);
  const pillH = 19;
  const px = anchorX - pillW * 0.5;
  const py = floatY - pillH;

  // Soft ink offset shadow
  ctx.fillStyle = paletteRgba("ink", 0.14);
  ctx.beginPath();
  roundedRectPath(ctx, px + 1, py + 1.5, pillW, pillH, 9.5);
  ctx.fill();

  // Warm cream pill with crisp ink outline
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.55;
  ctx.beginPath();
  roundedRectPath(ctx, px, py, pillW, pillH, 9.5);
  ctx.fill();
  ctx.stroke();

  // Tiny downward speech tail pointer
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.moveTo(anchorX - 3.5, py + pillH - 1);
  ctx.lineTo(anchorX, py + pillH + 3.8);
  ctx.lineTo(anchorX + 3.5, py + pillH - 1);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(anchorX - 3.5, py + pillH - 0.5);
  ctx.lineTo(anchorX, py + pillH + 3.8);
  ctx.lineTo(anchorX + 3.5, py + pillH - 0.5);
  ctx.stroke();

  // Speech text
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, anchorX, py + pillH * 0.5 + 0.5);

  ctx.restore();
}

/**
 * Floating monochrome marks for sleep ('z Z z'), co-op affection, petting hearts, and +1 CAN heal halo!
 */
function drawWorldAlignedMoodOverlays(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  dims: { width: number; height: number },
  pose: CatPoseMetrics,
  facing: 1 | -1,
  worldTime: number,
): void {
  const topY = -dims.height * HERO_SCALE - 6 - pose.gallopHop * HERO_SCALE;
  const headWorldX = facing * pose.headX * HERO_SCALE;
  const headWorldY = pose.headY * HERO_SCALE - pose.gallopHop * HERO_SCALE;

  // 1. Sleeping minimalist monochrome "z Z z" letters floating upward
  if (pose.isSleeping) {
    const letters = ["z", "Z", "z"];
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < letters.length; i++) {
      const p = fract(worldTime * 0.42 + i * 0.33);
      const zx = headWorldX + facing * (8 + p * 14) + Math.sin(worldTime * 2.2 + i * 1.9) * 3.5;
      const zy = headWorldY - 10 - p * 28;
      const alpha = Math.sin(p * Math.PI) * 0.88;
      const fontSize = i === 1 ? 12 : 9.5;
      ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = paletteRgba(i === 1 ? "ink" : "graphite", alpha);
      ctx.fillText(letters[i], zx, zy);
    }
    ctx.restore();
  }

  // 2. Co-op affectionate boop / groom: warm monochrome heart + purr wave marks (~)
  if (pose.isCoopBoop || pose.isCoopGroom) {
    const p = fract(worldTime * 0.72);
    const heartY = topY - 8 - p * 16;
    const heartX = headWorldX * 0.5 + Math.sin(worldTime * 3.5) * 3;
    drawMonochromeHeart(ctx, heartX, heartY, 5.6, Math.sin(p * Math.PI));
    drawPurrWaves(ctx, headWorldX * 0.4, headWorldY - 6, worldTime, 0.8);
  }

  // 3. Petted blissful heart + gentle purr waves
  if (pose.isPetted) {
    const petNorm = clamp(safeNum(cat.pettedTimer, 0) / 1.2, 0, 1);
    const p = fract(worldTime * 1.15);
    const heartX = headWorldX * 0.35 + Math.sin(worldTime * 5) * 4.5;
    const heartY = topY - 10 - p * 20;
    drawMonochromeHeart(
      ctx,
      heartX,
      heartY,
      6.2,
      Math.sin(p * Math.PI) * Math.min(1, petNorm * 2.2),
    );
    drawPurrWaves(ctx, headWorldX * 0.45, headWorldY - 2, worldTime, Math.min(1, petNorm * 2));
  }

  // 4. Heal flash (+1 CAN + crisp monochrome sparkle halo ring!)
  const healTimer = Math.max(0, safeNum(cat.healFlashTimer, 0));
  if (healTimer > 0) {
    const p = clamp(1 - healTimer / 1.4, 0, 1);
    const alpha = Math.sin(clamp(p, 0, 1) * Math.PI);
    const centerY = -dims.height * HERO_SCALE * 0.52;
    const haloR = dims.width * HERO_SCALE * (0.48 + p * 0.42);

    ctx.save();
    // Expanding monochrome sparkle halo ring
    ctx.strokeStyle = paletteRgba("ink", alpha * 0.78);
    ctx.lineWidth = 2.0;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, centerY, haloR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = paletteRgba("cream", alpha * 0.88);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, centerY, Math.max(2, haloR - 3), 0, Math.PI * 2);
    ctx.stroke();

    // 4 crisp 4-point monochrome diamond sparkles
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + p * 1.4;
      const sx = Math.cos(ang) * (haloR + 3);
      const sy = centerY + Math.sin(ang) * (haloR + 3);
      const sr = 4.2 * alpha;
      ctx.fillStyle = paletteRgba(i % 2 === 0 ? "ink" : "cream", alpha);
      ctx.strokeStyle = paletteRgba("ink", alpha * 0.85);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.lineTo(sx + sr * 0.32, sy - sr * 0.32);
      ctx.lineTo(sx + sr, sy);
      ctx.lineTo(sx + sr * 0.32, sy + sr * 0.32);
      ctx.lineTo(sx, sy + sr);
      ctx.lineTo(sx - sr * 0.32, sy + sr * 0.32);
      ctx.lineTo(sx - sr, sy);
      ctx.lineTo(sx - sr * 0.32, sy - sr * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Crisp ascending "+1 CAN" badge
    const badgeY = topY - 12 - p * 22;
    const badgeW = 54;
    const badgeH = 18;
    ctx.globalAlpha *= clamp(alpha * 1.35, 0, 1);
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    roundedRectPath(ctx, -badgeW * 0.5, badgeY - badgeH * 0.5, badgeW, badgeH, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.ink;
    ctx.font = "800 10px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("+1 CAN", 0, badgeY + 0.5);
    ctx.restore();
  }

  // 5. Floating meow speech tag
  if (pose.isMeowing) {
    drawMeowSpeechTag(
      ctx,
      cat.meowText || "miyav!",
      headWorldX + facing * 8,
      topY - 6,
      pose.meowTimer,
    );
  }
}

export function drawHeroCat(
  ctx: CanvasRenderingContext2D,
  cat: CatEntity,
  options: CatRenderOptions,
): void {
  const time = safeNum(options.time, 0);
  const justAteTimer = safeNum(options.justAteTimer ?? 0, 0);
  const dims = getCatDimensions(cat.weight);
  const pose = computePoseMetrics(cat, dims, justAteTimer, time, false);
  const x = safeNum(cat.x, 0);
  const y = safeNum(cat.y, 0);
  const squashX = clamp(safeNum(cat.squashX, 1), 0.5, 1.6);
  const squashY = clamp(safeNum(cat.squashY, 1), 0.5, 1.6);
  const facing: 1 | -1 = cat.facing === -1 ? -1 : 1;

  ctx.save();
  ctx.translate(x, y);

  // 1. Weight-scaled soft ground shadow anchored right at feet (y = 0)
  drawGroundShadow(
    ctx,
    cat.grounded,
    cat.vy,
    dims,
    pose.chonk,
    HERO_SCALE,
    pose.isStretching ? 1.24 : pose.isSleeping ? 1.12 : 1,
  );

  // 2. Bauhaus motion lines (behind cat)
  drawCatMotionLines(ctx, cat, dims, pose.chonk);

  // 3. Burn zoomies aura & trailing effort puffs
  if (cat.burnTimer > 0) {
    drawBurnAuraAndPuffs(ctx, cat, dims, time);
  }

  // 4. Hero-scaled local character transform anchored cleanly at feet (y = 0)
  ctx.save();

  // Subtle translucent invulnerability blink feedback without breaking ink aesthetic
  const invulnTimer = Math.max(0, safeNum(cat.invulnTimer, 0));
  if (invulnTimer > 0) {
    const blinkAlpha = 0.66 + Math.sin(time * 26) * 0.28;
    ctx.globalAlpha *= clamp(blinkAlpha, 0.36, 0.96);
  }

  // Gentle purr micro-vibration when petted
  const purrDx = pose.isPetted ? Math.sin(time * 44) * 0.48 : 0;
  const purrDy = pose.isPetted ? Math.cos(time * 38) * 0.32 : 0;

  const tilt = pose.isJump
    ? -0.11
    : pose.isSlam
      ? 0.08
      : pose.isFall
        ? 0.06
        : pose.isRun
          ? 0.045 + pose.stride * 0.03
          : pose.bodyPitch;

  ctx.translate(purrDx, -pose.gallopHop * HERO_SCALE + purrDy);
  ctx.scale(facing * HERO_SCALE * squashX, HERO_SCALE * squashY);
  ctx.rotate(tilt);

  // 5. Lush multi-segment tapered tail (behind body)
  drawCatTail(ctx, cat.coatStyle, cat.vx, cat.vy, cat.animTime, pose);

  // 6. Far-side articulated limbs & real feline paws
  drawCatLimbs(ctx, cat.coatStyle, pose, "far");

  // 7. Sculptural unified pear-shaped body silhouette + clipped coat markings + monochrome cel-shading
  const baseFill = getCoatBaseColor(cat.coatStyle);
  ctx.fillStyle = baseFill;
  ctx.beginPath();
  traceCatBodyPath(ctx, pose.rx, pose.ry, pose.bodyCy, pose.chonk, pose.tuck, pose);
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
    pose,
  );
  ctx.clip();
  drawBodyCoatMarkings(ctx, cat.coatStyle, pose.rx, pose.ry, pose.bodyCy, pose.chonk);
  drawBodyCelShading(ctx, cat.coatStyle, pose.rx, pose.ry, pose.bodyCy, pose.chonk);
  ctx.restore();

  // Crisp outer ink body contour
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.25;
  ctx.beginPath();
  traceCatBodyPath(ctx, pose.rx, pose.ry, pose.bodyCy, pose.chonk, pose.tuck, pose);
  ctx.stroke();

  // Smooth unified neck/shoulder bridge connecting torso cleanly into head
  drawNeckShoulderBridge(ctx, cat.coatStyle, pose);

  // Subtle hand-inked chest fluff tuft
  drawChestFurTuft(ctx, cat.coatStyle, pose);

  // 8. Near-side articulated limbs & real feline paws
  drawCatLimbs(ctx, cat.coatStyle, pose, "near");

  // 9. Distinct character neck accessory (Mino bell collar / Sora fluttering scarf)
  drawCharacterAccessory(ctx, cat, pose, time);

  // 10. Expressive illustrated head & dynamic ear sweep-back
  drawCatHead(ctx, cat.coatStyle, cat.animTime, pose, time);

  // 11. Paw / Claw Swipe curved Bauhaus monochrome slash arcs
  if (pose.isSwiping) {
    drawSwipeSlashArcs(ctx, pose);
  }

  ctx.restore(); // end hero-scaled character transform

  // 12. World-aligned floating overlays (sleep Zzz, co-op hearts, petted hearts, +1 CAN halo, meow speech tag)
  drawWorldAlignedMoodOverlays(ctx, cat, dims, pose, facing, time);

  // 13. Co-op name badge cleanly above scaled hero cat
  if (options.showNameTag) {
    const labelY = -dims.height * HERO_SCALE - 18 - pose.gallopHop * HERO_SCALE;
    ctx.fillStyle = PALETTE.ink;
    ctx.font = "700 10px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(cat.name, 0, labelY);
  }

  ctx.restore();
}

/**
 * Reusable helper to render neighborhood CatNpc cats with the exact same authentic feline paw,
 * ear, tapered tail, coat marking, and meow visual language as the hero cats!
 */
export function drawAmbientCat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  coatStyle: CoatStyle,
  facing: 1 | -1,
  time: number,
  meowTimer = 0,
  resting = false,
  speechText?: string,
): void {
  const safeX = safeNum(x, 0);
  const safeY = safeNum(y, 0);
  const safeTime = safeNum(time, 0);
  const safeMeow = Math.max(0, safeNum(meowTimer, 0));
  const safeFacing: 1 | -1 = facing === -1 ? -1 : 1;

  const syntheticCat: CatEntity = {
    id: "p1",
    name: "",
    coatStyle,
    x: safeX,
    y: safeY,
    vx: 0,
    vy: 0,
    facing: safeFacing,
    weight: resting ? 42 : 30,
    grounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    burnCooldown: 0,
    burnTimer: 0,
    slamming: false,
    squashX: 1,
    squashY: 1,
    animTime: safeTime,
    animState: "idle",
    lives: 9,
    maxLives: 9,
    fatBurnHealProgress: 0,
    invulnTimer: 0,
    healFlashTimer: 0,
    idleTimer: 6,
    idleBehavior: resting ? "sleep" : "sit",
    idleBehaviorTimer: safeTime,
    afkHomeX: safeX,
    meowTimer: safeMeow,
    meowText: speechText,
    swipeTimer: 0,
    swipeCooldown: 0,
    swipePower: 1.5,
    pettedTimer: 0,
  };

  const dims = getCatDimensions(syntheticCat.weight);
  const pose = computePoseMetrics(syntheticCat, dims, 0, safeTime, true);

  ctx.save();
  ctx.translate(safeX, safeY);

  // Soft ground shadow
  drawGroundShadow(ctx, true, 0, dims, pose.chonk, AMBIENT_SCALE, resting ? 1.12 : 0.96);

  // Character body in local facing coordinates
  ctx.save();
  ctx.scale(safeFacing * AMBIENT_SCALE, AMBIENT_SCALE);

  drawCatTail(ctx, coatStyle, 0, 0, safeTime, pose);
  drawCatLimbs(ctx, coatStyle, pose, "far");

  const baseFill = getCoatBaseColor(coatStyle);
  ctx.fillStyle = baseFill;
  ctx.beginPath();
  traceCatBodyPath(ctx, pose.rx, pose.ry, pose.bodyCy, pose.chonk, pose.tuck, pose);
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
    pose,
  );
  ctx.clip();
  drawBodyCoatMarkings(ctx, coatStyle, pose.rx, pose.ry, pose.bodyCy, pose.chonk);
  drawBodyCelShading(ctx, coatStyle, pose.rx, pose.ry, pose.bodyCy, pose.chonk);
  ctx.restore();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  traceCatBodyPath(ctx, pose.rx, pose.ry, pose.bodyCy, pose.chonk, pose.tuck, pose);
  ctx.stroke();

  drawNeckShoulderBridge(ctx, coatStyle, pose);
  drawChestFurTuft(ctx, coatStyle, pose);
  drawCatLimbs(ctx, coatStyle, pose, "near");
  drawCatHead(ctx, coatStyle, safeTime, pose, safeTime);

  ctx.restore();

  // Gentle floating 'z' if deeply resting & not currently meowing
  const headWorldX = safeFacing * pose.headX * AMBIENT_SCALE;
  const headWorldY = pose.headY * AMBIENT_SCALE;
  if (resting && safeMeow <= 0) {
    const p = fract(safeTime * 0.38);
    const alpha = Math.sin(p * Math.PI) * 0.72;
    ctx.font = "700 9.5px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = paletteRgba("graphite", alpha);
    ctx.fillText("z", headWorldX + safeFacing * (7 + p * 9), headWorldY - 8 - p * 18);
  }

  // Upright meow speech tag
  if (safeMeow > 0) {
    drawMeowSpeechTag(
      ctx,
      speechText || "miyav~",
      headWorldX + safeFacing * 6,
      -dims.height * AMBIENT_SCALE - 10,
      safeMeow,
    );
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
    const measured =
      typeof ctx.measureText === "function" ? ctx.measureText(label).width : label.length * 7;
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

    // Tiny character dot inside icon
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
