import { describe, expect, it } from "vitest";
import {
  computeAwningBounceVelocity,
  computeJumpVelocity,
  computeWindEffectMultiplier,
  createCat,
  damageCat,
  getCoatSwipePower,
  getScoreMultiplier,
  getWeightTier,
  PHYSICS,
  stepCatPhysics,
  stepCounterweightLifts,
  stepPlatformTimers,
} from "../engine/physics";
import type {
  Collectible,
  Platform,
  PlayerInputState,
  SwipableObstacle,
  WindZone,
} from "../engine/types";

const IDLE_INPUT: PlayerInputState = {
  moveX: 0,
  jumpHeld: false,
  jumpPressed: false,
  burnPressed: false,
  slamHeld: false,
  pausePressed: false,
};

describe("weight-based cat physics", () => {
  it("maps weight percentages to light, normal, and heavy tiers with increasing score multipliers", () => {
    expect(getWeightTier(15)).toBe("light");
    expect(getWeightTier(42)).toBe("normal");
    expect(getWeightTier(78)).toBe("heavy");

    expect(getScoreMultiplier(15)).toBe(1);
    expect(getScoreMultiplier(42)).toBe(2);
    expect(getScoreMultiplier(78)).toBe(3);
  });

  it("reduces jump velocity significantly as weight increases", () => {
    const lightJump = computeJumpVelocity(10);
    const midJump = computeJumpVelocity(50);
    const heavyJump = computeJumpVelocity(95);
    expect(lightJump).toBeGreaterThan(midJump);
    expect(midJump).toBeGreaterThan(heavyJump);
    expect(lightJump - heavyJump).toBeGreaterThan(180);
  });

  it("increases weight when collecting kibble or cat cans and burns weight on dash", () => {
    const cat = createCat("p1", "Mino", 100, 300, 20);
    cat.grounded = true;
    const roof: Platform = { id: "r1", x: 0, y: 300, width: 500, height: 100, kind: "roof" };
    const can: Collectible = { id: "can1", x: 100, y: 285, kind: "can", collected: false, bobOffset: 0 };

    const ev1 = stepCatPhysics(cat, IDLE_INPUT, [roof], [can], 1 / 60);
    expect(ev1.collected).toHaveLength(1);
    expect(cat.weight).toBeGreaterThan(35);

    const beforeBurn = cat.weight;
    const ev2 = stepCatPhysics(
      cat,
      { ...IDLE_INPUT, moveX: 1, burnPressed: true },
      [roof],
      [],
      1 / 60,
    );
    expect(ev2.burnedWeight).toBe(true);
    expect(cat.weight).toBeLessThan(beforeBurn - PHYSICS.burnDashWeightCost + 0.5);
  });

  it("smashes fragile skylights when heavy, while light cats walk safely across", () => {
    const lightCat = createCat("p1", "Mino", 150, 295, 20);
    lightCat.vy = 200;
    const skylight1: Platform = { id: "frag1", x: 100, y: 300, width: 120, height: 20, kind: "fragile" };
    const lightEv = stepCatPhysics(lightCat, IDLE_INPUT, [skylight1], [], 1 / 20);
    expect(lightEv.brokePlatformIds).toHaveLength(0);
    expect(skylight1.broken).toBeFalsy();
    expect(lightCat.grounded).toBe(true);

    const heavyCat = createCat("p1", "Mino", 150, 295, 82);
    heavyCat.vy = 220;
    const skylight2: Platform = { id: "frag2", x: 100, y: 300, width: 120, height: 20, kind: "fragile" };
    const heavyEv = stepCatPhysics(heavyCat, IDLE_INPUT, [skylight2], [], 1 / 20);
    expect(heavyEv.brokePlatformIds).toEqual(["frag2"]);
    expect(skylight2.broken).toBe(true);
  });

  it("supports passing coat styles (tuxedo, calico-mono, tabby, van) when creating cats", () => {
    expect(createCat("p1", "Mino", 0, 0).coatStyle).toBe("tuxedo");
    expect(createCat("p2", "Sora", 0, 0).coatStyle).toBe("calico-mono");
    expect(createCat("p1", "Mino", 0, 0, 30, "tabby").coatStyle).toBe("tabby");
    expect(createCat("p2", "Sora", 0, 0, 30, "van").coatStyle).toBe("van");
  });

  it("scales wind zone push inversely with weight so heavy cats hold their ground in storms", () => {
    expect(computeWindEffectMultiplier(10)).toBeGreaterThan(computeWindEffectMultiplier(50));
    expect(computeWindEffectMultiplier(50)).toBeGreaterThan(computeWindEffectMultiplier(80));
    expect(computeWindEffectMultiplier(80)).toBeLessThan(0.15);

    const roof: Platform = { id: "wind-roof", x: 0, y: 300, width: 1200, height: 100, kind: "roof" };
    const storm: WindZone = { id: "storm-1", x: 0, y: 0, width: 1200, height: 320, forceX: 600, forceY: 0 };

    const lightCat = createCat("p1", "Mino", 200, 300, 18);
    lightCat.grounded = true;
    const normalCat = createCat("p1", "Mino", 200, 300, 50);
    normalCat.grounded = true;
    const heavyCat = createCat("p1", "Mino", 200, 300, 82);
    heavyCat.grounded = true;

    for (let i = 0; i < 30; i++) {
      stepCatPhysics(lightCat, IDLE_INPUT, [roof], [], 1 / 60, [storm]);
      stepCatPhysics(normalCat, IDLE_INPUT, [roof], [], 1 / 60, [storm]);
      stepCatPhysics(heavyCat, IDLE_INPUT, [roof], [], 1 / 60, [storm]);
    }

    const lightDrift = lightCat.x - 200;
    const normalDrift = normalCat.x - 200;
    const heavyDrift = heavyCat.x - 200;

    expect(lightDrift).toBeGreaterThan(40);
    expect(normalDrift).toBeGreaterThan(10);
    expect(lightDrift).toBeGreaterThan(normalDrift * 1.4);
    expect(heavyDrift).toBeCloseTo(0, 1);
  });

  it("lifts light cats in strong updraft wind zones while heavy cats stay planted", () => {
    const roof: Platform = { id: "updraft-roof", x: 0, y: 300, width: 600, height: 100, kind: "roof" };
    const updraft: WindZone = {
      id: "updraft-1",
      x: 50,
      y: 0,
      width: 500,
      height: 320,
      forceX: 0,
      forceY: -2200,
    };

    const lightCat = createCat("p1", "Mino", 200, 300, 15);
    lightCat.grounded = true;
    const heavyCat = createCat("p1", "Mino", 200, 300, 82);
    heavyCat.grounded = true;

    for (let i = 0; i < 20; i++) {
      stepCatPhysics(lightCat, IDLE_INPUT, [roof], [], 1 / 60, [updraft]);
      stepCatPhysics(heavyCat, IDLE_INPUT, [roof], [], 1 / 60, [updraft]);
    }

    expect(lightCat.grounded).toBe(false);
    expect(lightCat.y).toBeLessThan(280);
    expect(heavyCat.grounded).toBe(true);
    expect(heavyCat.y).toBe(300);
  });

  it("bounces light cats higher on awnings and gives heavy slam a super bounce", () => {
    expect(computeAwningBounceVelocity(15, false)).toBeGreaterThan(
      computeAwningBounceVelocity(85, false) + 250,
    );
    expect(computeAwningBounceVelocity(85, true)).toBeGreaterThan(
      computeAwningBounceVelocity(85, false) + 450,
    );

    const awning1: Platform = { id: "awn1", x: 100, y: 300, width: 140, height: 22, kind: "awning" };
    const lightCat = createCat("p1", "Mino", 170, 294, 16);
    lightCat.vy = 240;
    const lightEv = stepCatPhysics(lightCat, IDLE_INPUT, [awning1], [], 1 / 30);

    const awning2: Platform = { id: "awn2", x: 100, y: 300, width: 140, height: 22, kind: "awning" };
    const heavyCat = createCat("p1", "Mino", 170, 294, 86);
    heavyCat.vy = 240;
    const heavyEv = stepCatPhysics(heavyCat, IDLE_INPUT, [awning2], [], 1 / 30);

    const awning3: Platform = { id: "awn3", x: 100, y: 300, width: 140, height: 22, kind: "awning" };
    const slamCat = createCat("p1", "Mino", 170, 294, 86);
    slamCat.vy = PHYSICS.slamSpeed;
    slamCat.slamming = true;
    const slamEv = stepCatPhysics(slamCat, { ...IDLE_INPUT, slamHeld: true }, [awning3], [], 1 / 30);

    expect(lightEv.bouncedAwningId).toBe("awn1");
    expect(lightEv.superBounced).toBe(false);
    expect(lightCat.grounded).toBe(false);
    expect(lightCat.vy).toBeLessThan(-700);

    expect(heavyEv.bouncedAwningId).toBe("awn2");
    expect(heavyEv.superBounced).toBe(false);
    expect(heavyCat.vy).toBeLessThan(0);
    expect(Math.abs(lightCat.vy)).toBeGreaterThan(Math.abs(heavyCat.vy) + 220);

    expect(slamEv.bouncedAwningId).toBe("awn3");
    expect(slamEv.superBounced).toBe(true);
    expect(slamCat.slamming).toBe(false);
    expect(Math.abs(slamCat.vy)).toBeGreaterThan(Math.abs(heavyCat.vy) + 450);
    expect(awning3.bounceCompression).toBe(1);

    stepPlatformTimers([awning3], 0.5);
    expect(awning3.bounceCompression).toBe(0);
  });

  it("lowers counterweight lifts when weight meets triggerWeight (including 2-cat combined weight) and raises linked lifts proportionally", () => {
    const liftA: Platform = {
      id: "lift-a",
      x: 100,
      y: 400,
      width: 140,
      height: 20,
      kind: "lift",
      liftConfig: {
        restY: 400,
        loweredY: 500,
        triggerWeight: 65,
        linkedPlatformId: "lift-b",
      },
    };
    const liftB: Platform = {
      id: "lift-b",
      x: 340,
      y: 400,
      width: 140,
      height: 20,
      kind: "lift",
      liftConfig: {
        restY: 400,
        loweredY: 480,
        triggerWeight: 65,
      },
    };

    // Single light/normal cat (weight 35 < 65) does NOT trigger Lift A
    const p1 = createCat("p1", "Mino", 150, 400, 35);
    p1.grounded = true;
    stepCounterweightLifts([liftA, liftB], [p1], 0.5);
    expect(liftA.y).toBe(400);
    expect(liftB.y).toBe(400);

    // Adding a second cat on Lift A (35 + 35 = 70 >= 65) triggers Lift A to lower and Lift B to rise proportionally!
    const p2 = createCat("p2", "Sora", 190, 400, 35);
    p2.grounded = true;
    const riderOnB = createCat("p2", "Partner", 400, 400, 18);
    riderOnB.grounded = true;

    // Step halfway (~0.4s at 120 px/s -> 48px down on A, 48% of 80px = 38.4px up on B)
    stepCounterweightLifts([liftA, liftB], [p1, p2], 0.4);
    expect(liftA.y).toBeCloseTo(448, 1);
    expect(liftB.y).toBeCloseTo(361.6, 1);
    expect(p1.y).toBeCloseTo(448, 1);
    expect(p2.y).toBeCloseTo(448, 1);

    // Put a rider on Lift B and continue until Lift A bottoms out at loweredY (500)
    riderOnB.y = liftB.y;
    for (let i = 0; i < 60; i++) {
      stepCounterweightLifts([liftA, liftB], [p1, p2, riderOnB], 1 / 60);
    }
    expect(liftA.y).toBeCloseTo(500, 2);
    expect(liftB.y).toBeCloseTo(320, 2);
    expect(riderOnB.y).toBeCloseTo(320, 2);

    // Once cats step off Lift A, both lifts return smoothly to restY
    for (let i = 0; i < 90; i++) {
      stepCounterweightLifts([liftA, liftB], [riderOnB], 1 / 60);
    }
    expect(liftA.y).toBeCloseTo(400, 2);
    expect(liftB.y).toBeCloseTo(400, 2);
  });

  it("applies ledge corner-forgiveness when a jumping cat grazes the top lip of a roof", () => {
    const roof: Platform = { id: "ledge-roof", x: 200, y: 300, width: 220, height: 140, kind: "roof" };
    const cat = createCat("p1", "Mino", 184, 306, 20);
    cat.vx = 280;
    cat.vy = -25; // Near apex, feet 6px below roof top (within ledgeCornerForgiveness = 10px)

    stepCatPhysics(cat, { ...IDLE_INPUT, moveX: 1 }, [roof], [], 1 / 30);
    expect(cat.grounded).toBe(true);
    expect(cat.y).toBe(300);
  });

  it("initializes cats with 9 lives, respects invulnerability frames in damageCat, and signals gameOver at 0 lives", () => {
    const cat = createCat("p1", "Mino", 100, 300, 30);
    expect(cat.lives).toBe(9);
    expect(cat.maxLives).toBe(9);

    const firstHit = damageCat(cat, 1);
    expect(firstHit).toEqual({ damaged: true, gameOver: false });
    expect(cat.lives).toBe(8);
    expect(cat.invulnTimer).toBeCloseTo(PHYSICS.invulnDuration, 3);

    // Immediate second hit is ignored while i-frames are active
    const blockedHit = damageCat(cat, 1);
    expect(blockedHit).toEqual({ damaged: false, gameOver: false });
    expect(cat.lives).toBe(8);

    // Expire i-frames and deplete remaining lives
    cat.invulnTimer = 0;
    const lethalHit = damageCat(cat, 8);
    expect(lethalHit).toEqual({ damaged: true, gameOver: true });
    expect(cat.lives).toBe(0);
  });

  it("heals +1 life when a plump cat (weight >= 50) sheds 30 weight, while light cats shedding do NOT heal", () => {
    const roof: Platform = { id: "heal-roof", x: 0, y: 300, width: 2000, height: 100, kind: "roof" };

    // Plump cat missing 2 lives: shedding >= 30 weight via burn dashes restores +1 life
    const plumpCat = createCat("p1", "Mino", 100, 300, 88);
    plumpCat.grounded = true;
    plumpCat.lives = 7;

    let healedCount = 0;
    for (let burst = 0; burst < 3; burst++) {
      plumpCat.burnCooldown = 0;
      const ev = stepCatPhysics(
        plumpCat,
        { ...IDLE_INPUT, moveX: 1, burnPressed: true },
        [roof],
        [],
        1 / 60,
      );
      if (ev.healedLife) healedCount += 1;
    }

    expect(healedCount).toBe(1);
    expect(plumpCat.lives).toBe(8);
    expect(plumpCat.healFlashTimer).toBeGreaterThan(1.0);

    // Light cat (weight < 50) shedding weight does NOT accumulate healing
    const lightCat = createCat("p1", "Mino", 100, 300, 36);
    lightCat.grounded = true;
    lightCat.lives = 7;

    for (let burst = 0; burst < 3; burst++) {
      lightCat.burnCooldown = 0;
      const ev = stepCatPhysics(
        lightCat,
        { ...IDLE_INPUT, moveX: 1, burnPressed: true },
        [roof],
        [],
        1 / 60,
      );
      expect(ev.healedLife).toBe(false);
    }
    expect(lightCat.lives).toBe(7);
    expect(lightCat.fatBurnHealProgress).toBe(0);
  });

  it("orders breed paw-swipe power cleanly (tabby > calico-mono > tuxedo > van)", () => {
    const tabby = getCoatSwipePower("tabby");
    const calico = getCoatSwipePower("calico-mono");
    const tuxedo = getCoatSwipePower("tuxedo");
    const van = getCoatSwipePower("van");

    expect(tabby).toBeGreaterThan(calico);
    expect(calico).toBeGreaterThan(tuxedo);
    expect(tuxedo).toBeGreaterThan(van);
    expect(tabby).toBe(3.0);
    expect(van).toBe(1.0);
  });

  it("collides solidly with street/interior_floor platforms and blocks horizontal passage on unbroken obstacles", () => {
    const street: Platform = { id: "st1", x: 0, y: 550, width: 600, height: 80, kind: "street" };
    const interior: Platform = { id: "in1", x: 600, y: 550, width: 400, height: 40, kind: "interior_floor" };
    const crate: SwipableObstacle = {
      id: "obs-crate",
      x: 240,
      y: 490,
      width: 48,
      height: 60,
      kind: "crate",
      hp: 3,
      maxHp: 3,
      blocksPassage: true,
    };

    const cat = createCat("p1", "Mino", 190, 540, 22);
    cat.vy = 180;
    // Land cleanly on street
    stepCatPhysics(cat, IDLE_INPUT, [street, interior], [], 1 / 15, undefined, [crate]);
    expect(cat.grounded).toBe(true);
    expect(cat.y).toBe(550);

    // Run right into intact crate -> blocked before crate.x
    for (let i = 0; i < 40; i++) {
      stepCatPhysics(cat, { ...IDLE_INPUT, moveX: 1 }, [street, interior], [], 1 / 60, undefined, [crate]);
    }
    expect(cat.x).toBeLessThan(crate.x);

    // Once broken, cat runs freely past crate onto interior_floor
    crate.broken = true;
    for (let i = 0; i < 120; i++) {
      stepCatPhysics(cat, { ...IDLE_INPUT, moveX: 1 }, [street, interior], [], 1 / 60, undefined, [crate]);
    }
    expect(cat.x).toBeGreaterThan(crate.x + crate.width + 20);
    expect(cat.grounded).toBe(true);
  });

  it("allows agile (light/normal) cats to wall-slide and wall-kick off tall building sides, while heavy cats cannot", () => {
    const tallWall: Platform = { id: "tall-roof", x: 200, y: 120, width: 200, height: 340, kind: "roof" };

    // Light cat presses against left side of tall roof while falling -> wall-slides then kicks off!
    const agile = createCat("p1", "Mino", 174, 240, 22);
    agile.vx = 180;
    agile.vy = 260;
    const slideEv = stepCatPhysics(agile, { ...IDLE_INPUT, moveX: 1 }, [tallWall], [], 1 / 60);
    expect(slideEv.wallSliding).toBe(true);
    expect(agile.vy).toBeLessThanOrEqual(PHYSICS.wallSlideMaxSpeed + 1);
    expect(agile.wallSlideDir).toBe(1);

    const kickEv = stepCatPhysics(
      agile,
      { ...IDLE_INPUT, moveX: -1, jumpPressed: true, jumpHeld: true },
      [tallWall],
      [],
      1 / 60,
    );
    expect(kickEv.wallKicked).toBe(true);
    expect(kickEv.jumped).toBe(true);
    expect(agile.vx).toBeLessThan(-200);
    expect(agile.vy).toBeLessThan(-400);

    // Heavy cat (>= 68) cannot wall-slide or wall-kick
    const heavy = createCat("p1", "Chonk", 168, 240, 88);
    heavy.vx = 180;
    heavy.vy = 260;
    const heavySlide = stepCatPhysics(heavy, { ...IDLE_INPUT, moveX: 1 }, [tallWall], [], 1 / 60);
    expect(heavySlide.wallSliding).toBe(false);
    const heavyKick = stepCatPhysics(
      heavy,
      { ...IDLE_INPUT, moveX: -1, jumpPressed: true, jumpHeld: true },
      [tallWall],
      [],
      1 / 60,
    );
    expect(heavyKick.wallKicked).toBe(false);
  });
});
