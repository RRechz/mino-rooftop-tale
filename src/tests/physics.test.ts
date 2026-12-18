import { describe, expect, it } from "vitest";
import {
  computeJumpVelocity,
  createCat,
  getScoreMultiplier,
  getWeightTier,
  PHYSICS,
  stepCatPhysics,
} from "../engine/physics";
import type { Collectible, Platform, PlayerInputState } from "../engine/types";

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
});
