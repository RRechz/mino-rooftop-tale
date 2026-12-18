import type { CatEntity, Collectible, Platform, PlayerInputState, WeightTier } from "./types";

export const PHYSICS = {
  gravityBase: 1480,
  gravityHeavyBonus: 540,
  maxFallSpeed: 980,
  slamSpeed: 860,
  runSpeedLight: 345,
  runSpeedHeavy: 245,
  groundAccel: 2600,
  airAccel: 1700,
  groundFriction: 2200,
  jumpVelocityLight: 655,
  jumpVelocityHeavy: 415,
  jumpCutMultiplier: 0.48,
  coyoteDuration: 0.11,
  jumpBufferDuration: 0.12,
  passiveWeightDecayPerSec: 0.85,
  runWeightDecayPerSec: 1.8,
  burnDashWeightCost: 11,
  burnDashBoost: 430,
  burnDashDuration: 0.2,
  burnDashCooldown: 0.85,
  kibbleWeightGain: 5,
  canWeightGain: 18,
  heavyBreakThreshold: 68,
  fallResetY: 980,
} as const;

export function clampWeight(weight: number): number {
  return Math.max(0, Math.min(100, weight));
}

export function getWeightTier(weight: number): WeightTier {
  if (weight >= 70) return "heavy";
  if (weight >= 35) return "normal";
  return "light";
}

export function getWeightTierLabel(tier: WeightTier): string {
  switch (tier) {
    case "light":
      return "HAFİF";
    case "normal":
      return "NORMAL";
    case "heavy":
      return "AĞIR";
  }
}

export function getScoreMultiplier(weight: number): number {
  const tier = getWeightTier(weight);
  if (tier === "heavy") return 3;
  if (tier === "normal") return 2;
  return 1;
}

export function getCatDimensions(weight: number): { width: number; height: number } {
  const t = clampWeight(weight) / 100;
  return {
    width: 40 + t * 20, // 40px -> 60px
    height: 30 + t * 18, // 30px -> 48px
  };
}

export function computeJumpVelocity(weight: number): number {
  const t = clampWeight(weight) / 100;
  // Slightly curved so light feels crisp and heavy feels comedically chunky
  const eased = Math.pow(t, 1.15);
  return PHYSICS.jumpVelocityLight - (PHYSICS.jumpVelocityLight - PHYSICS.jumpVelocityHeavy) * eased;
}

export function computeRunSpeed(weight: number): number {
  const t = clampWeight(weight) / 100;
  return PHYSICS.runSpeedLight - (PHYSICS.runSpeedLight - PHYSICS.runSpeedHeavy) * t;
}

export function computeGravity(weight: number): number {
  const t = clampWeight(weight) / 100;
  return PHYSICS.gravityBase + PHYSICS.gravityHeavyBonus * t;
}

export interface StepCatEvents {
  jumped: boolean;
  landedImpact: number; // 0 if didn't land, otherwise impact intensity 0..1
  burnedWeight: boolean;
  brokePlatformIds: string[];
  collected: Collectible[];
  fellOut: boolean;
}

export function createCat(
  id: "p1" | "p2",
  name: string,
  x: number,
  y: number,
  weight = 22,
): CatEntity {
  return {
    id,
    name,
    coatStyle: id === "p1" ? "tuxedo" : "calico-mono",
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 1,
    weight: clampWeight(weight),
    grounded: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    burnCooldown: 0,
    burnTimer: 0,
    slamming: false,
    squashX: 1,
    squashY: 1,
    animTime: 0,
    animState: "idle",
  };
}

export function stepCatPhysics(
  cat: CatEntity,
  input: PlayerInputState,
  platforms: Platform[],
  collectibles: Collectible[],
  dt: number,
): StepCatEvents {
  const events: StepCatEvents = {
    jumped: false,
    landedImpact: 0,
    burnedWeight: false,
    brokePlatformIds: [],
    collected: [],
    fellOut: false,
  };

  const prevGrounded = cat.grounded;
  const dims = getCatDimensions(cat.weight);
  const halfW = dims.width / 2;

  cat.animTime += dt;
  cat.burnCooldown = Math.max(0, cat.burnCooldown - dt);
  cat.burnTimer = Math.max(0, cat.burnTimer - dt);
  cat.jumpBufferTimer = Math.max(0, cat.jumpBufferTimer - dt);
  cat.coyoteTimer = cat.grounded ? PHYSICS.coyoteDuration : Math.max(0, cat.coyoteTimer - dt);

  if (input.jumpPressed) {
    cat.jumpBufferTimer = PHYSICS.jumpBufferDuration;
  }

  // Zoomies / Burn dash: spend a little energy to shed weight and burst forward
  if (input.burnPressed && cat.burnCooldown <= 0 && cat.weight >= 8) {
    cat.weight = clampWeight(cat.weight - PHYSICS.burnDashWeightCost);
    cat.burnCooldown = PHYSICS.burnDashCooldown;
    cat.burnTimer = PHYSICS.burnDashDuration;
    const dir = Math.abs(input.moveX) > 0.15 ? (Math.sign(input.moveX) as 1 | -1) : cat.facing;
    cat.facing = dir;
    cat.vx = dir * PHYSICS.burnDashBoost;
    if (!cat.grounded && cat.vy > 0) {
      cat.vy *= 0.45;
    }
    cat.squashX = 1.24;
    cat.squashY = 0.8;
    events.burnedWeight = true;
  }

  // Horizontal movement
  const maxSpeed = computeRunSpeed(cat.weight);
  const accel = cat.grounded ? PHYSICS.groundAccel : PHYSICS.airAccel;
  if (cat.burnTimer <= 0) {
    if (Math.abs(input.moveX) > 0.08) {
      const targetVx = input.moveX * maxSpeed;
      const delta = targetVx - cat.vx;
      const step = Math.sign(delta) * Math.min(Math.abs(delta), accel * dt);
      cat.vx += step;
      cat.facing = input.moveX > 0 ? 1 : -1;
    } else if (cat.grounded) {
      const friction = PHYSICS.groundFriction * dt;
      if (Math.abs(cat.vx) <= friction) {
        cat.vx = 0;
      } else {
        cat.vx -= Math.sign(cat.vx) * friction;
      }
    } else {
      cat.vx *= Math.max(0, 1 - 1.6 * dt);
    }
  }

  // Natural weight loss while moving actively
  const moveEffort = Math.min(1, Math.abs(cat.vx) / Math.max(1, maxSpeed));
  const decay =
    (PHYSICS.passiveWeightDecayPerSec + moveEffort * PHYSICS.runWeightDecayPerSec) * dt;
  cat.weight = clampWeight(cat.weight - decay);

  // Jump execution with coyote time & jump buffering
  if (cat.jumpBufferTimer > 0 && cat.coyoteTimer > 0) {
    cat.vy = -computeJumpVelocity(cat.weight);
    cat.grounded = false;
    cat.coyoteTimer = 0;
    cat.jumpBufferTimer = 0;
    cat.slamming = false;
    cat.squashX = 0.82;
    cat.squashY = 1.24;
    events.jumped = true;
  }

  // Variable jump height (short tap vs hold)
  if (!input.jumpHeld && cat.vy < -140) {
    cat.vy *= Math.pow(PHYSICS.jumpCutMultiplier, dt * 12);
  }

  // Mid-air heavy slam (down / S)
  if (!cat.grounded && input.slamHeld && cat.vy > -120) {
    cat.slamming = true;
    cat.vy = Math.max(cat.vy, PHYSICS.slamSpeed);
  }

  // Apply gravity
  const gravity = computeGravity(cat.weight);
  cat.vy = Math.min(PHYSICS.maxFallSpeed, cat.vy + gravity * dt);

  // Horizontal integration + solid wall collision
  const prevY = cat.y;
  cat.x += cat.vx * dt;
  for (const p of platforms) {
    if (p.broken || p.kind === "bridge") continue;
    const catTop = cat.y - dims.height;
    const catBottom = cat.y;
    const overlapsY = catBottom > p.y + 6 && catTop < p.y + p.height - 4;
    if (!overlapsY) continue;

    if (cat.vx > 0 && cat.x + halfW > p.x && cat.x - halfW < p.x) {
      cat.x = p.x - halfW;
      cat.vx = 0;
    } else if (cat.vx < 0 && cat.x - halfW < p.x + p.width && cat.x + halfW > p.x + p.width) {
      cat.x = p.x + p.width + halfW;
      cat.vx = 0;
    }
  }

  // Vertical integration + landing / skylight break
  cat.y += cat.vy * dt;
  cat.grounded = false;

  for (const p of platforms) {
    if (p.broken) continue;
    const overlapsX = cat.x + halfW - 4 > p.x && cat.x - halfW + 4 < p.x + p.width;
    if (!overlapsX) continue;

    const landingOnTop = cat.vy >= 0 && prevY <= p.y + 10 && cat.y >= p.y;
    if (landingOnTop) {
      const impactSpeed = cat.vy;
      const canBreakFragile =
        p.kind === "fragile" &&
        (cat.weight >= PHYSICS.heavyBreakThreshold || (cat.slamming && cat.weight >= 45));

      if (canBreakFragile) {
        p.broken = true;
        p.breakTimer = 0.6;
        events.brokePlatformIds.push(p.id);
        cat.vy = Math.max(220, impactSpeed * 0.45);
        cat.squashX = 1.32;
        cat.squashY = 0.72;
        continue;
      }

      cat.y = p.y;
      cat.vy = 0;
      cat.grounded = true;
      if (!prevGrounded) {
        const weightFactor = 0.35 + (cat.weight / 100) * 0.65;
        const speedFactor = Math.min(1, impactSpeed / 780);
        const impact = Math.min(1, weightFactor * speedFactor + (cat.slamming ? 0.35 : 0));
        events.landedImpact = impact;
        cat.squashX = 1 + impact * 0.32;
        cat.squashY = 1 - impact * 0.28;
      }
      cat.slamming = false;
    }
  }

  // Relax squash & stretch smoothly back toward 1
  const relax = Math.min(1, dt * 11);
  cat.squashX += (1 - cat.squashX) * relax;
  cat.squashY += (1 - cat.squashY) * relax;

  // Update visual animation state
  if (!cat.grounded) {
    cat.animState = cat.slamming ? "slam" : cat.vy < 0 ? "jump" : "fall";
  } else if (Math.abs(cat.vx) > 22) {
    cat.animState = "run";
  } else {
    cat.animState = "idle";
  }

  // Collectible pickups
  const centerY = cat.y - dims.height * 0.5;
  for (const item of collectibles) {
    if (item.collected) continue;
    const dx = cat.x - item.x;
    const dy = centerY - item.y;
    const pickupRadius = (item.kind === "can" ? 28 : 22) + halfW * 0.55;
    if (dx * dx + dy * dy <= pickupRadius * pickupRadius) {
      item.collected = true;
      const gain = item.kind === "can" ? PHYSICS.canWeightGain : PHYSICS.kibbleWeightGain;
      cat.weight = clampWeight(cat.weight + gain);
      cat.squashX = 1.18;
      cat.squashY = 0.88;
      events.collected.push(item);
    }
  }

  if (cat.y > PHYSICS.fallResetY) {
    events.fellOut = true;
  }

  return events;
}
