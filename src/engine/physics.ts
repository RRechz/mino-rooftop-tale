import type {
  CatEntity,
  CoatStyle,
  Collectible,
  Platform,
  PlayerInputState,
  SwipableObstacle,
  WeightTier,
  WindZone,
} from "./types";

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
  coyoteDuration: 0.13,
  jumpBufferDuration: 0.14,
  ledgeCornerForgiveness: 10,
  passiveWeightDecayPerSec: 0.85,
  runWeightDecayPerSec: 1.8,
  burnDashWeightCost: 11,
  burnDashBoost: 430,
  burnDashDuration: 0.2,
  burnDashCooldown: 0.85,
  kibbleWeightGain: 5,
  canWeightGain: 18,
  heavyBreakThreshold: 68,
  awningBounceLight: 820,
  awningBounceHeavy: 390,
  awningSlamSuperBounce: 940,
  liftMoveSpeed: 120,
  liftReturnSpeed: 95,
  windHeavyGroundGrip: 140,
  windGroundVelocityScale: 0.55,
  windMaxGroundDrift: 420,
  windMaxUpdraftSpeed: 720,
  fallResetY: 980,
  maxLives: 9,
  fatBurnHealMinWeight: 50,
  fatBurnHealThreshold: 30,
  invulnDuration: 1.65,
  swipeDuration: 0.24,
  swipeCooldown: 0.42,
  meowDuration: 1.15,
  wallSlideMaxSpeed: 195,
  wallKickSpeedX: 325,
  wallCoyoteDuration: 0.14,
} as const;

/**
 * Breed-specific paw/claw swipe strength:
 * - Tabby (Tekir): powerhouse street cat (3.0)
 * - Calico-mono: sturdy rooftop scrappy (2.0)
 * - Tuxedo (Simokin): agile gentle breed (1.4)
 * - Van (Cins kedi): delicate aristocratic paw (1.0)
 */
export function getCoatSwipePower(coat: CoatStyle): number {
  switch (coat) {
    case "tabby":
      return 3.0;
    case "calico-mono":
      return 2.0;
    case "tuxedo":
      return 1.4;
    case "van":
      return 1.0;
  }
}

export function getCoatSwipeLabel(coat: CoatStyle): string {
  switch (coat) {
    case "tabby":
      return "Güçlü Tekir Pençesi";
    case "calico-mono":
      return "Çevik Sokak Patisi";
    case "tuxedo":
      return "Orta Pati";
    case "van":
      return "Zarif Cins Patisi";
  }
}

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

/**
 * Scales wind push/updraft inversely with cat weight:
 * - Light (0-34%): strong push / updraft (1.0 -> 0.80)
 * - Normal (35-67%): moderate drift (0.58 -> 0.28)
 * - Heavy (>=68%): resists wind strongly (0.12 -> 0.04)
 */
export function computeWindEffectMultiplier(weight: number): number {
  const w = clampWeight(weight);
  if (w < 35) {
    return 1.0 - (w / 35) * 0.2;
  }
  if (w < PHYSICS.heavyBreakThreshold) {
    const t = (w - 35) / (PHYSICS.heavyBreakThreshold - 35);
    return 0.58 - t * 0.3;
  }
  const t = (w - PHYSICS.heavyBreakThreshold) / (100 - PHYSICS.heavyBreakThreshold);
  return 0.12 - t * 0.08;
}

/**
 * Computes upward bounce velocity when landing on a market awning.
 * Lighter cats rebound high; heavy cats compress it for a modest hop,
 * unless they slam down to trigger a dramatic super bounce!
 */
export function computeAwningBounceVelocity(
  weight: number,
  slamming: boolean,
  bounceFactor = 1,
): number {
  const t = clampWeight(weight) / 100;
  const scale = Math.max(0.25, bounceFactor);
  if (slamming) {
    return (PHYSICS.awningSlamSuperBounce + t * 140) * scale;
  }
  const base =
    PHYSICS.awningBounceLight -
    (PHYSICS.awningBounceLight - PHYSICS.awningBounceHeavy) * Math.pow(t, 1.1);
  return base * scale;
}

export interface StepCatEvents {
  jumped: boolean;
  wallKicked?: boolean;
  wallSliding?: boolean;
  landedImpact: number; // 0 if didn't land, otherwise impact intensity 0..1
  burnedWeight: boolean;
  brokePlatformIds: string[];
  collected: Collectible[];
  fellOut: boolean;
  bouncedAwningId: string | null;
  superBounced: boolean;
  inWindZone: boolean;
  healedLife: boolean;
}

/**
 * Deals damage to a cat's 9-lives pool, respecting temporary invulnerability frames.
 */
export function damageCat(
  cat: CatEntity,
  amount = 1,
): { damaged: boolean; gameOver: boolean } {
  if (amount <= 0 || cat.invulnTimer > 0) {
    return { damaged: false, gameOver: false };
  }
  cat.lives = Math.max(0, cat.lives - amount);
  cat.invulnTimer = PHYSICS.invulnDuration;
  return { damaged: true, gameOver: cat.lives <= 0 };
}

export function createCat(
  id: "p1" | "p2",
  name: string,
  x: number,
  y: number,
  weight = 22,
  coatStyle?: CoatStyle,
): CatEntity {
  const resolvedCoat: CoatStyle = coatStyle ?? (id === "p1" ? "tuxedo" : "calico-mono");
  return {
    id,
    name,
    coatStyle: resolvedCoat,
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
    lives: PHYSICS.maxLives,
    maxLives: PHYSICS.maxLives,
    fatBurnHealProgress: 0,
    invulnTimer: 0,
    healFlashTimer: 0,
    idleTimer: 0,
    idleBehavior: "none",
    idleBehaviorTimer: 0,
    afkHomeX: x,
    meowTimer: 0,
    meowText: undefined,
    swipeTimer: 0,
    swipeCooldown: 0,
    swipePower: getCoatSwipePower(resolvedCoat),
    pettedTimer: 0,
    wallSlideDir: 0,
    wallCoyoteTimer: 0,
  };
}

export function stepCatPhysics(
  cat: CatEntity,
  input: PlayerInputState,
  platforms: Platform[],
  collectibles: Collectible[],
  dt: number,
  windZones?: WindZone[],
  obstacles?: SwipableObstacle[],
): StepCatEvents {
  const events: StepCatEvents = {
    jumped: false,
    wallKicked: false,
    wallSliding: false,
    landedImpact: 0,
    burnedWeight: false,
    brokePlatformIds: [],
    collected: [],
    fellOut: false,
    bouncedAwningId: null,
    superBounced: false,
    inWindZone: false,
    healedLife: false,
  };

  const prevGrounded = cat.grounded;
  const dims = getCatDimensions(cat.weight);
  const halfW = dims.width / 2;

  cat.animTime += dt;
  cat.burnCooldown = Math.max(0, cat.burnCooldown - dt);
  cat.burnTimer = Math.max(0, cat.burnTimer - dt);
  cat.jumpBufferTimer = Math.max(0, cat.jumpBufferTimer - dt);
  cat.coyoteTimer = cat.grounded ? PHYSICS.coyoteDuration : Math.max(0, cat.coyoteTimer - dt);
  cat.wallCoyoteTimer = Math.max(0, (cat.wallCoyoteTimer ?? 0) - dt);
  if (cat.grounded || cat.wallCoyoteTimer <= 0) {
    cat.wallSlideDir = 0;
  }
  cat.invulnTimer = Math.max(0, cat.invulnTimer - dt);
  cat.healFlashTimer = Math.max(0, cat.healFlashTimer - dt);
  cat.meowTimer = Math.max(0, cat.meowTimer - dt);
  if (cat.meowTimer <= 0) {
    cat.meowText = undefined;
  }
  cat.swipeTimer = Math.max(0, cat.swipeTimer - dt);
  cat.swipeCooldown = Math.max(0, cat.swipeCooldown - dt);
  cat.pettedTimer = Math.max(0, cat.pettedTimer - dt);

  if (input.jumpPressed) {
    cat.jumpBufferTimer = PHYSICS.jumpBufferDuration;
  }

  // Sample overlapping wind zones for this cat
  let windAccX = 0;
  let windAccY = 0;
  if (windZones && windZones.length > 0) {
    const catLeft = cat.x - halfW;
    const catRight = cat.x + halfW;
    const catTop = cat.y - dims.height;
    const catBottom = cat.y;
    for (const zone of windZones) {
      if (
        catRight > zone.x &&
        catLeft < zone.x + zone.width &&
        catBottom > zone.y &&
        catTop < zone.y + zone.height
      ) {
        windAccX += zone.forceX;
        windAccY += zone.forceY;
        events.inWindZone = true;
      }
    }
  }
  const windMult = events.inWindZone ? computeWindEffectMultiplier(cat.weight) : 0;
  const effWindX = windAccX * windMult;
  const effWindY = windAccY * windMult;

  let windGroundVx = 0;
  if (events.inWindZone && Math.abs(effWindX) > 0.01) {
    if (cat.weight >= PHYSICS.heavyBreakThreshold) {
      const excess = Math.max(0, Math.abs(effWindX) - PHYSICS.windHeavyGroundGrip);
      windGroundVx =
        Math.sign(effWindX) *
        Math.min(PHYSICS.windMaxGroundDrift, excess * PHYSICS.windGroundVelocityScale);
    } else {
      windGroundVx = Math.max(
        -PHYSICS.windMaxGroundDrift,
        Math.min(PHYSICS.windMaxGroundDrift, effWindX * PHYSICS.windGroundVelocityScale),
      );
    }
  }

  // Track weight before burn dash & natural weight decay for plump weight-loss healing
  const weightBefore = cat.weight;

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
      const targetVx = cat.grounded ? input.moveX * maxSpeed + windGroundVx : input.moveX * maxSpeed;
      const delta = targetVx - cat.vx;
      const step = Math.sign(delta) * Math.min(Math.abs(delta), accel * dt);
      cat.vx += step;
      if (!cat.grounded && Math.abs(effWindX) > 0.01) {
        cat.vx = Math.max(-640, Math.min(640, cat.vx + effWindX * dt));
      }
      cat.facing = input.moveX > 0 ? 1 : -1;
    } else if (cat.grounded) {
      if (Math.abs(windGroundVx) > 0.01) {
        const delta = windGroundVx - cat.vx;
        const rate =
          Math.sign(delta) === Math.sign(windGroundVx)
            ? Math.abs(effWindX)
            : PHYSICS.groundFriction;
        const step = Math.sign(delta) * Math.min(Math.abs(delta), rate * dt);
        cat.vx += step;
      } else {
        const friction = PHYSICS.groundFriction * dt;
        if (Math.abs(cat.vx) <= friction) {
          cat.vx = 0;
        } else {
          cat.vx -= Math.sign(cat.vx) * friction;
        }
      }
    } else {
      cat.vx *= Math.max(0, 1 - 1.6 * dt);
      if (Math.abs(effWindX) > 0.01) {
        cat.vx = Math.max(-640, Math.min(640, cat.vx + effWindX * dt));
      }
    }
  }

  // Natural weight loss while moving actively
  const moveEffort = Math.min(1, Math.abs(cat.vx) / Math.max(1, maxSpeed));
  const decay =
    (PHYSICS.passiveWeightDecayPerSec + moveEffort * PHYSICS.runWeightDecayPerSec) * dt;
  cat.weight = clampWeight(cat.weight - decay);

  // Plump Weight-Loss -> Life Healing:
  // Shedding weight while plump (>= fatBurnHealMinWeight) gradually restores missing lives!
  if (
    weightBefore >= PHYSICS.fatBurnHealMinWeight &&
    cat.weight < weightBefore &&
    cat.lives < cat.maxLives
  ) {
    const lost = weightBefore - cat.weight;
    cat.fatBurnHealProgress += lost;
    while (
      cat.fatBurnHealProgress >= PHYSICS.fatBurnHealThreshold &&
      cat.lives < cat.maxLives
    ) {
      cat.lives = Math.min(cat.maxLives, cat.lives + 1);
      cat.fatBurnHealProgress -= PHYSICS.fatBurnHealThreshold;
      cat.healFlashTimer = 1.4;
      events.healedLife = true;
    }
    if (cat.lives >= cat.maxLives) {
      cat.fatBurnHealProgress = 0;
    }
  }

  // Jump execution with coyote time, jump buffering & agile wall-kick
  if (cat.jumpBufferTimer > 0 && cat.coyoteTimer > 0) {
    cat.vy = -computeJumpVelocity(cat.weight);
    cat.grounded = false;
    cat.coyoteTimer = 0;
    cat.jumpBufferTimer = 0;
    cat.wallCoyoteTimer = 0;
    cat.wallSlideDir = 0;
    cat.slamming = false;
    cat.squashX = 0.82;
    cat.squashY = 1.24;
    events.jumped = true;
  } else if (
    cat.jumpBufferTimer > 0 &&
    !cat.grounded &&
    (cat.wallCoyoteTimer ?? 0) > 0 &&
    (cat.wallSlideDir ?? 0) !== 0 &&
    cat.weight < PHYSICS.heavyBreakThreshold
  ) {
    const pushDir = -(cat.wallSlideDir as 1 | -1) as 1 | -1;
    cat.vx = pushDir * PHYSICS.wallKickSpeedX;
    cat.vy = -computeJumpVelocity(cat.weight) * 0.94;
    cat.facing = pushDir;
    cat.jumpBufferTimer = 0;
    cat.wallCoyoteTimer = 0;
    cat.wallSlideDir = 0;
    cat.slamming = false;
    cat.squashX = 0.78;
    cat.squashY = 1.28;
    events.jumped = true;
    events.wallKicked = true;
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

  // Apply gravity + vertical wind (updrafts / downdrafts)
  const gravity = computeGravity(cat.weight);
  const netVerticalAccel = gravity + effWindY;
  if (cat.grounded && netVerticalAccel < 0) {
    cat.grounded = false;
    cat.coyoteTimer = 0;
  }
  let nextVy = cat.vy + netVerticalAccel * dt;
  if (netVerticalAccel < 0 && nextVy < -PHYSICS.windMaxUpdraftSpeed) {
    nextVy = Math.min(cat.vy, -PHYSICS.windMaxUpdraftSpeed);
  }
  cat.vy = Math.min(PHYSICS.maxFallSpeed, nextVy);

  // Horizontal integration + solid wall collision (with ledge corner-forgiveness & agile wall-slide)
  const prevX = cat.x;
  const prevY = cat.y;
  const forgiveness = PHYSICS.ledgeCornerForgiveness;
  let wallTouchDir: -1 | 0 | 1 = 0;
  cat.x += cat.vx * dt;
  for (const p of platforms) {
    if (p.broken || p.kind === "bridge" || p.kind === "awning" || p.kind === "lift") continue;
    const catTop = cat.y - dims.height;
    const catBottom = cat.y;
    const overlapsY = catBottom > p.y + forgiveness && catTop < p.y + p.height - 4;
    if (!overlapsY) continue;

    if (cat.vx > 0 && cat.x + halfW > p.x && cat.x - halfW < p.x) {
      cat.x = p.x - halfW;
      cat.vx = 0;
      if (!cat.grounded && p.height >= 48) {
        wallTouchDir = 1;
      }
    } else if (cat.vx < 0 && cat.x - halfW < p.x + p.width && cat.x + halfW > p.x + p.width) {
      cat.x = p.x + p.width + halfW;
      cat.vx = 0;
      if (!cat.grounded && p.height >= 48) {
        wallTouchDir = -1;
      }
    } else if (!cat.grounded && p.height >= 48 && Math.abs(input.moveX) > 0.15) {
      // Also detect pressing directly into a wall while already flush against it
      if (input.moveX > 0 && Math.abs(cat.x + halfW - p.x) <= 2.5) {
        wallTouchDir = 1;
      } else if (input.moveX < 0 && Math.abs(cat.x - halfW - (p.x + p.width)) <= 2.5) {
        wallTouchDir = -1;
      }
    }
  }

  // Agile cats (light/normal) briefly grip tall walls with their claws for a wall-slide & wall-kick!
  if (wallTouchDir !== 0 && !cat.grounded && cat.weight < PHYSICS.heavyBreakThreshold) {
    cat.wallSlideDir = wallTouchDir;
    cat.wallCoyoteTimer = PHYSICS.wallCoyoteDuration;
    if (cat.vy > 0 && !input.slamHeld) {
      cat.vy = Math.min(cat.vy, PHYSICS.wallSlideMaxSpeed);
      events.wallSliding = true;
    }
  }

  // Unbroken blocking obstacles act as horizontal barriers until swiped away
  if (obstacles && obstacles.length > 0) {
    const catTop = cat.y - dims.height;
    const catBottom = cat.y;
    for (const obs of obstacles) {
      if (obs.broken || obs.blocksPassage === false) continue;
      const overlapsY = catBottom > obs.y + forgiveness && catTop < obs.y + obs.height - 4;
      if (!overlapsY) continue;

      if (
        cat.vx > 0 &&
        cat.x + halfW > obs.x &&
        prevX - halfW < obs.x + obs.width * 0.5
      ) {
        cat.x = obs.x - halfW;
        cat.vx = 0;
      } else if (
        cat.vx < 0 &&
        cat.x - halfW < obs.x + obs.width &&
        prevX + halfW > obs.x + obs.width * 0.5
      ) {
        cat.x = obs.x + obs.width + halfW;
        cat.vx = 0;
      }
    }
  }

  // Vertical integration + landing / skylight break / awning bounce
  cat.y += cat.vy * dt;
  cat.grounded = false;

  for (const p of platforms) {
    if (p.broken) continue;
    const overlapsX = cat.x + halfW - 4 > p.x && cat.x - halfW + 4 < p.x + p.width;
    if (!overlapsX) continue;

    const landingOnTop = cat.vy >= 0 && prevY <= p.y + forgiveness && cat.y >= p.y;
    const cornerStepUp =
      !landingOnTop &&
      cat.vy < 0 &&
      cat.vy >= -90 &&
      (p.kind === "roof" ||
        p.kind === "ledge" ||
        p.kind === "street" ||
        p.kind === "interior_floor") &&
      cat.y > p.y &&
      cat.y <= p.y + forgiveness &&
      Math.abs(cat.vx) > 20;

    if (landingOnTop || cornerStepUp) {
      const impactSpeed = Math.max(0, cat.vy);

      if (p.kind === "awning") {
        const wasSlamming = cat.slamming;
        const bounceVel = computeAwningBounceVelocity(
          cat.weight,
          wasSlamming,
          p.bounceFactor ?? 1,
        );
        cat.y = p.y;
        cat.vy = -bounceVel;
        cat.grounded = false;
        cat.coyoteTimer = 0;
        cat.jumpBufferTimer = 0;
        cat.slamming = false;
        cat.squashX = wasSlamming ? 0.68 : 0.78;
        cat.squashY = wasSlamming ? 1.38 : 1.26;
        p.bounceCompression = wasSlamming
          ? 1
          : Math.min(1, 0.35 + (clampWeight(cat.weight) / 100) * 0.65);
        events.bouncedAwningId = p.id;
        events.superBounced = wasSlamming;
        break;
      }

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

  // Allow landing on top of solid unbroken obstacles (e.g. stacked crates)
  if (obstacles && obstacles.length > 0 && !cat.grounded && cat.vy >= 0) {
    for (const obs of obstacles) {
      if (obs.broken || obs.blocksPassage === false) continue;
      const overlapsX = cat.x + halfW - 4 > obs.x && cat.x - halfW + 4 < obs.x + obs.width;
      if (!overlapsX) continue;
      if (prevY <= obs.y + forgiveness && cat.y >= obs.y) {
        cat.y = obs.y;
        cat.vy = 0;
        cat.grounded = true;
        cat.slamming = false;
        break;
      }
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

function findCatsOnLiftMap(platforms: Platform[], cats: CatEntity[]): Map<string, CatEntity[]> {
  const map = new Map<string, CatEntity[]>();
  const lifts = platforms.filter((p) => !p.broken && p.kind === "lift");
  for (const lift of lifts) {
    map.set(lift.id, []);
  }

  for (const cat of cats) {
    if (cat.vy < -20) continue;
    if (!cat.grounded && cat.vy > 40) continue;
    const dims = getCatDimensions(cat.weight);
    const halfW = dims.width / 2;
    let bestLift: Platform | null = null;
    let bestDist = Infinity;
    for (const lift of lifts) {
      const overlapsX = cat.x + halfW - 4 > lift.x && cat.x - halfW + 4 < lift.x + lift.width;
      const nearTop = Math.abs(cat.y - lift.y) <= 10;
      if (overlapsX && nearTop) {
        const dist = Math.abs(cat.x - (lift.x + lift.width * 0.5));
        if (dist < bestDist) {
          bestDist = dist;
          bestLift = lift;
        }
      }
    }
    if (bestLift) {
      map.get(bestLift.id)?.push(cat);
    }
  }

  return map;
}

function applyLiftOffset(
  platform: Platform,
  nextOffset: number,
  riders: CatEntity[],
  allCats: CatEntity[],
): void {
  const cfg = platform.liftConfig;
  if (!cfg) return;
  const oldY = platform.y;
  cfg.currentOffset = nextOffset;
  const newY = cfg.restY + nextOffset;
  const deltaY = newY - oldY;
  platform.y = newY;

  if (Math.abs(deltaY) < 1e-6) return;

  const moved = new Set<CatEntity>();
  for (const rider of riders) {
    rider.y += deltaY;
    moved.add(rider);
  }

  // If the lift rose upward into a falling/hovering cat, scoop it smoothly onto the deck
  if (deltaY < 0) {
    for (const cat of allCats) {
      if (moved.has(cat) || cat.vy < 0) continue;
      const dims = getCatDimensions(cat.weight);
      const halfW = dims.width / 2;
      const overlapsX =
        cat.x + halfW - 4 > platform.x && cat.x - halfW + 4 < platform.x + platform.width;
      if (overlapsX && cat.y >= newY && cat.y <= oldY + 8) {
        cat.y = newY;
        cat.vy = 0;
        cat.grounded = true;
      }
    }
  }
}

/**
 * Steps weight-activated counterweight lift platforms and paired seesaw lifts.
 * Supports 1P heavy-cat puzzles and 2P Co-op combined-weight / linked counterweight puzzles.
 */
export function stepCounterweightLifts(
  platforms: Platform[],
  cats: CatEntity[],
  dt: number,
): void {
  if (dt <= 0) return;

  const byId = new Map<string, Platform>();
  const lifts: Platform[] = [];
  for (const p of platforms) {
    byId.set(p.id, p);
    if (!p.broken && p.kind === "lift" && p.liftConfig) {
      if (p.liftConfig.currentOffset === undefined) {
        p.liftConfig.currentOffset = p.y - p.liftConfig.restY;
      }
      lifts.push(p);
    }
  }
  if (lifts.length === 0) return;

  const ridersByLift = findCatsOnLiftMap(platforms, cats);
  const weightOn = (id: string): number =>
    (ridersByLift.get(id) ?? []).reduce((sum, c) => sum + c.weight, 0);

  const processed = new Set<string>();

  // Process linked pairs first so platform array order does not matter
  for (const primary of lifts) {
    if (processed.has(primary.id)) continue;
    const cfgA = primary.liftConfig;
    if (!cfgA?.linkedPlatformId) continue;

    const paired = byId.get(cfgA.linkedPlatformId);
    if (!paired || paired.id === primary.id || paired.broken || processed.has(paired.id)) {
      continue;
    }

    const travelA = cfgA.loweredY - cfgA.restY;
    if (Math.abs(travelA) < 0.001) continue;

    if (!paired.liftConfig) {
      paired.liftConfig = {
        restY: paired.y,
        loweredY: paired.y + travelA,
        triggerWeight: cfgA.triggerWeight,
        currentOffset: 0,
      };
    } else if (paired.liftConfig.currentOffset === undefined) {
      paired.liftConfig.currentOffset = paired.y - paired.liftConfig.restY;
    }

    const cfgB = paired.liftConfig;
    const travelB =
      Math.abs(cfgB.loweredY - cfgB.restY) > 0.001 ? cfgB.loweredY - cfgB.restY : travelA;

    const wA = weightOn(primary.id);
    const wB = weightOn(paired.id);
    const mutual = cfgB.linkedPlatformId === primary.id;

    let targetOffsetA = 0;
    if (mutual) {
      if (wA >= cfgA.triggerWeight && wA > wB) {
        targetOffsetA = travelA;
      } else if (wB >= cfgB.triggerWeight && wB > wA) {
        targetOffsetA = -travelA;
      }
    } else {
      if (wA >= cfgA.triggerWeight) {
        targetOffsetA = travelA;
      } else if (wB > 0 && cfgB.triggerWeight > 0 && wB >= cfgB.triggerWeight) {
        targetOffsetA = -travelA;
      }
    }

    const curA = cfgA.currentOffset ?? 0;
    const speed = targetOffsetA === 0 ? PHYSICS.liftReturnSpeed : PHYSICS.liftMoveSpeed;
    const diffA = targetOffsetA - curA;
    const nextOffsetA = curA + Math.sign(diffA) * Math.min(Math.abs(diffA), speed * dt);

    const ratio = nextOffsetA / travelA;
    const nextOffsetB = -ratio * travelB;

    applyLiftOffset(primary, nextOffsetA, ridersByLift.get(primary.id) ?? [], cats);
    applyLiftOffset(paired, nextOffsetB, ridersByLift.get(paired.id) ?? [], cats);

    processed.add(primary.id);
    processed.add(paired.id);
  }

  // Process standalone lifts
  for (const lift of lifts) {
    if (processed.has(lift.id)) continue;
    const cfg = lift.liftConfig;
    if (!cfg) continue;

    const w = weightOn(lift.id);
    const travel = cfg.loweredY - cfg.restY;
    const targetOffset = w >= cfg.triggerWeight ? travel : 0;
    const cur = cfg.currentOffset ?? 0;
    const speed = targetOffset === 0 ? PHYSICS.liftReturnSpeed : PHYSICS.liftMoveSpeed;
    const diff = targetOffset - cur;
    const nextOffset = cur + Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);

    applyLiftOffset(lift, nextOffset, ridersByLift.get(lift.id) ?? [], cats);
    processed.add(lift.id);
  }
}

/**
 * Decays transient platform visual timers (fragile skylight breakTimer & awning bounceCompression).
 */
export function stepPlatformTimers(platforms: Platform[], dt: number): void {
  if (dt <= 0) return;
  for (const p of platforms) {
    if (p.breakTimer !== undefined && p.breakTimer > 0) {
      p.breakTimer = Math.max(0, p.breakTimer - dt);
    }
    if (p.bounceCompression !== undefined && p.bounceCompression > 0) {
      p.bounceCompression = Math.max(0, p.bounceCompression - dt * 4);
    }
  }
}
