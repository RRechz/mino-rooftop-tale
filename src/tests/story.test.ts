import { describe, expect, it } from "vitest";
import {
  createCat,
  PHYSICS,
  stepCatPhysics,
  stepCounterweightLifts,
} from "../engine/physics";
import type { ChapterDefinition, Platform, PlayerInputState } from "../engine/types";
import {
  ALL_CHAPTER_IDS,
  createChapter1,
  createChapter2,
  createChapter3,
  createChapter4,
  createChapter5,
  generateEndlessSegment,
  getChapterById,
  getNextChapterId,
  STORY_ARC,
} from "../story/chapters";

const IDLE_INPUT: PlayerInputState = {
  moveX: 0,
  jumpHeld: false,
  jumpPressed: false,
  burnPressed: false,
  slamHeld: false,
  pausePressed: false,
};

function findSupportingRoof(platforms: Platform[], x: number, y: number): Platform | undefined {
  return platforms.find(
    (p) =>
      p.kind === "roof" &&
      x >= p.x + 12 &&
      x <= p.x + p.width - 12 &&
      Math.abs(p.y - y) <= 2,
  );
}

function findSupportingSurface(platforms: Platform[], x: number, y: number): Platform | undefined {
  return platforms.find(
    (p) =>
      (p.kind === "roof" || p.kind === "street" || p.kind === "interior_floor") &&
      x >= p.x + 8 &&
      x <= p.x + p.width - 8 &&
      Math.abs(p.y - y) <= 2,
  );
}

function canTransitionBetween(a: Platform, b: Platform, chapter: ChapterDefinition): boolean {
  const horizGap = Math.max(0, b.x - (a.x + a.width), a.x - (b.x + b.width));
  const upwardStep = a.y - b.y; // > 0 means climbing up

  // Standard light cat jump (strict design rules: gap <= 185, upward step <= 100)
  if (horizGap <= 185 && upwardStep <= 100) {
    return true;
  }

  // Awning bounce gives tall vertical & wide horizontal launch
  if (a.kind === "awning" && horizGap <= 210 && upwardStep <= 220) {
    return true;
  }

  // Counterweight lift travel (paired lift B rises by loweredY - restY when lift A is weighted)
  if (a.kind === "lift" && a.liftConfig) {
    const travel = a.liftConfig.loweredY - a.liftConfig.restY;
    // Lift A lowers or Lift B rises up to restY - travel
    const bestTopY = Math.min(a.y, a.liftConfig.restY - travel);
    const liftUpward = bestTopY - b.y;
    if (horizGap <= 185 && liftUpward <= 105) {
      return true;
    }
  }

  // Warm steam / storm updraft wind zones lift light Mino upward across the gorge
  const updrafts = (chapter.windZones ?? []).filter((z) => z.forceY < -2000);
  for (const u of updrafts) {
    const nearA = a.x + a.width >= u.x - 100 && a.x <= u.x + u.width + 100;
    const nearB = b.x + b.width >= u.x - 120 && b.x <= u.x + u.width + 120;
    if (nearA && nearB && b.y >= u.y - 40 && horizGap <= 290) {
      return true;
    }
  }

  return false;
}

describe("story arc registry and chapter progression", () => {
  it("marks all 5 chapters playable in STORY_ARC and matches ALL_CHAPTER_IDS order", () => {
    expect(STORY_ARC).toHaveLength(5);
    expect(STORY_ARC.map((c) => c.id)).toEqual([...ALL_CHAPTER_IDS]);
    expect(STORY_ARC.map((c) => c.index)).toEqual([1, 2, 3, 4, 5]);
    for (const overview of STORY_ARC) {
      expect(overview.playable).toBe(true);
      expect(overview.premise.trim().length).toBeGreaterThan(20);
    }
  });

  it("loads all 5 chapters via getChapterById, returns fresh instances, and falls back to Chapter 1", () => {
    const expectedCreators = [
      createChapter1,
      createChapter2,
      createChapter3,
      createChapter4,
      createChapter5,
    ];

    ALL_CHAPTER_IDS.forEach((id, idx) => {
      const ch = getChapterById(id);
      expect(ch.id).toBe(id);
      expect(ch.index).toBe(idx + 1);
      expect(ch.platforms.length).toBe(expectedCreators[idx]().platforms.length);
    });

    // Mutating one loaded chapter must not pollute subsequent loads
    const firstLoad = getChapterById("ch2-rain-market");
    firstLoad.collectibles[0].collected = true;
    const secondLoad = getChapterById("ch2-rain-market");
    expect(secondLoad.collectibles[0].collected).toBe(false);

    // Unknown IDs fall back gracefully to Chapter 1
    expect(getChapterById("unknown-chapter-id").id).toBe("ch1-silent-rooftops");
    expect(getChapterById("").id).toBe("ch1-silent-rooftops");
  });

  it("chains chapters 1 -> 2 -> 3 -> 4 -> 5 -> null via getNextChapterId", () => {
    expect(getNextChapterId("ch1-silent-rooftops")).toBe("ch2-rain-market");
    expect(getNextChapterId("ch2-rain-market")).toBe("ch3-glass-greenhouse");
    expect(getNextChapterId("ch3-glass-greenhouse")).toBe("ch4-antenna-ridge");
    expect(getNextChapterId("ch4-antenna-ridge")).toBe("ch5-warm-window");
    expect(getNextChapterId("ch5-warm-window")).toBeNull();
    expect(getNextChapterId("non-existent")).toBeNull();
  });
});

describe("structural integrity and living-world richness across all 5 handcrafted chapters", () => {
  const chapters: ChapterDefinition[] = ALL_CHAPTER_IDS.map((id) => getChapterById(id));

  it.each(chapters)("$id has unique IDs, expanded length, checkpoints, interiors, streets, living NPCs, and valid geometry", (chapter) => {
    // Unique IDs across all entity collections
    const assertUnique = (ids: string[], label: string) => {
      expect(new Set(ids).size, `${chapter.id} duplicate ${label} ID`).toBe(ids.length);
    };
    assertUnique(chapter.platforms.map((p) => p.id), "platform");
    assertUnique(chapter.collectibles.map((c) => c.id), "collectible");
    assertUnique(chapter.checkpoints.map((cp) => cp.id), "checkpoint");
    assertUnique(chapter.storyBeats.map((b) => b.id), "storyBeat");
    assertUnique((chapter.windZones ?? []).map((w) => w.id), "windZone");
    assertUnique((chapter.interiors ?? []).map((z) => z.id), "interior");
    assertUnique((chapter.obstacles ?? []).map((o) => o.id), "obstacle");
    assertUnique((chapter.humans ?? []).map((h) => h.id), "human");
    assertUnique((chapter.conversations ?? []).map((c) => c.id), "conversation");
    assertUnique((chapter.catNpcs ?? []).map((c) => c.id), "catNpc");
    assertUnique((chapter.dogs ?? []).map((d) => d.id), "dog");

    // Expanded atmospheric journey length & checkpoints
    expect(chapter.goalX).toBeGreaterThanOrEqual(6000);
    expect(chapter.checkpoints.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < chapter.checkpoints.length; i++) {
      const cp = chapter.checkpoints[i];
      const roof = findSupportingRoof(chapter.platforms, cp.x, cp.y);
      expect(roof, `${chapter.id} checkpoint ${cp.id} must rest on a solid roof`).toBeDefined();
      expect(
        findSupportingRoof(chapter.platforms, cp.x + 24, cp.y),
        `${chapter.id} checkpoint ${cp.id} respawn offset must stay on roof`,
      ).toBeDefined();
      if (i > 0) {
        expect(cp.x).toBeGreaterThan(chapter.checkpoints[i - 1].x);
      }
    }

    // Story beats: 4..6 concise Stray-style captions ordered by triggerX
    expect(chapter.storyBeats.length).toBeGreaterThanOrEqual(4);
    expect(chapter.storyBeats.length).toBeLessThanOrEqual(6);
    for (let i = 0; i < chapter.storyBeats.length; i++) {
      const beat = chapter.storyBeats[i];
      expect(beat.text.trim().length).toBeGreaterThan(15);
      expect(beat.text.length).toBeLessThanOrEqual(130);
      expect(beat.durationSec).toBeGreaterThanOrEqual(4);
      if (i > 0) {
        expect(beat.triggerX).toBeGreaterThan(chapter.storyBeats[i - 1].triggerX);
      }
    }

    // Spawn (both 1P Mino & 2P Sora at spawnX - 52) and Goal sit on solid roofs
    expect(findSupportingRoof(chapter.platforms, chapter.spawnX, chapter.spawnY)).toBeDefined();
    expect(findSupportingRoof(chapter.platforms, chapter.spawnX - 52, chapter.spawnY)).toBeDefined();
    expect(findSupportingRoof(chapter.platforms, chapter.goalX, chapter.goalY)).toBeDefined();

    // Multi-layered environment requirements: roofs, streets, and interior floors
    const streets = chapter.platforms.filter((p) => p.kind === "street");
    const interiorFloors = chapter.platforms.filter((p) => p.kind === "interior_floor");
    expect(streets.length).toBeGreaterThanOrEqual(1);
    expect(interiorFloors.length).toBeGreaterThanOrEqual(1);
    for (const st of streets) {
      expect(st.y).toBeGreaterThanOrEqual(540);
      expect(st.y).toBeLessThanOrEqual(570);
    }

    // Living-world minimum richness requirements
    const interiors = chapter.interiors ?? [];
    const humans = chapter.humans ?? [];
    const conversations = chapter.conversations ?? [];
    const dogs = chapter.dogs ?? [];
    const obstacles = chapter.obstacles ?? [];
    const catNpcs = chapter.catNpcs ?? [];

    expect(interiors.length).toBeGreaterThanOrEqual(1);
    expect(humans.length).toBeGreaterThanOrEqual(4);
    expect(conversations.length).toBeGreaterThanOrEqual(2);
    expect(dogs.length).toBeGreaterThanOrEqual(1);
    expect(obstacles.length).toBeGreaterThanOrEqual(2);
    expect(catNpcs.length).toBeGreaterThanOrEqual(2);

    // Every chapter covers the full emotional palette of living Istanbul locals
    const moods = new Set(humans.map((h) => h.mood));
    expect(moods.has("angry")).toBe(true);
    expect(moods.has("sad")).toBe(true);
    expect(moods.has("happy")).toBe(true);
    expect(moods.has("curious")).toBe(true);
    expect(moods.has("chatting")).toBe(true);

    // Every InteriorZone aligns cleanly with an interior_floor platform
    for (const zone of interiors) {
      const floorY = zone.y + zone.height;
      const matchingFloor = interiorFloors.find(
        (fl) =>
          Math.abs(fl.y - floorY) <= 2 &&
          zone.x >= fl.x - 2 &&
          zone.x + zone.width <= fl.x + fl.width + 2,
      );
      expect(
        matchingFloor,
        `${chapter.id} interior ${zone.id} must align with an interior_floor platform`,
      ).toBeDefined();
    }

    // Every human stands on a solid surface with patrol bounds staying on that surface
    const humanIds = new Set(humans.map((h) => h.id));
    for (const h of humans) {
      const surface = findSupportingSurface(chapter.platforms, h.x, h.y);
      expect(surface, `${chapter.id} human ${h.id} must stand on a solid surface`).toBeDefined();
      if (h.patrolMinX !== undefined) {
        expect(h.patrolMinX).toBeGreaterThanOrEqual(surface!.x + 12);
      }
      if (h.patrolMaxX !== undefined) {
        expect(h.patrolMaxX).toBeLessThanOrEqual(surface!.x + surface!.width - 12);
      }
    }

    // Every conversation has >= 3 lines, valid timing, and valid speakerIds
    for (const conv of conversations) {
      expect(conv.lines.length).toBeGreaterThanOrEqual(3);
      expect(conv.radius).toBeGreaterThanOrEqual(140);
      for (const line of conv.lines) {
        expect(line.text.trim().length).toBeGreaterThan(10);
        expect(line.durationSec).toBeGreaterThanOrEqual(3.5);
        expect(line.durationSec).toBeLessThanOrEqual(5.0);
        if (line.speakerId) {
          expect(
            humanIds.has(line.speakerId),
            `${chapter.id} conversation ${conv.id} speakerId ${line.speakerId} not found`,
          ).toBe(true);
        }
      }
    }

    // Every neighborhood cat rests on a solid platform
    for (const cat of catNpcs) {
      expect(
        findSupportingSurface(chapter.platforms, cat.x, cat.y),
        `${chapter.id} catNpc ${cat.id} must rest on a solid surface`,
      ).toBeDefined();
    }

    // Every paw-swipeable obstacle sits cleanly on a solid surface with fair HP <= 3
    for (const obs of obstacles) {
      expect(obs.hp).toBeGreaterThanOrEqual(1);
      expect(obs.hp).toBeLessThanOrEqual(3);
      expect(obs.maxHp).toBe(obs.hp);
      const bottomY = obs.y + obs.height;
      const surface = findSupportingSurface(chapter.platforms, obs.x + obs.width * 0.5, bottomY);
      expect(
        surface,
        `${chapter.id} obstacle ${obs.id} must rest cleanly on a solid surface`,
      ).toBeDefined();
    }

    // Every street dog patrols safely within a street platform AND has an upper rooftop/awning escape path above!
    for (const dog of dogs) {
      const street = streets.find(
        (s) =>
          Math.abs(s.y - dog.y) <= 2 &&
          dog.x >= s.x + 20 &&
          dog.x <= s.x + s.width - 20,
      );
      expect(street, `${chapter.id} dog ${dog.id} must patrol on a street platform`).toBeDefined();
      expect(dog.patrolMinX).toBeGreaterThanOrEqual(street!.x + 80);
      expect(dog.patrolMaxX).toBeLessThanOrEqual(street!.x + street!.width - 80);

      const upperEscape = chapter.platforms.find(
        (p) =>
          p.y <= dog.y - 75 &&
          p.x + p.width >= dog.patrolMinX - 80 &&
          p.x <= dog.patrolMaxX + 80,
      );
      expect(
        upperEscape,
        `${chapter.id} dog ${dog.id} must have an optional rooftop/awning escape route above`,
      ).toBeDefined();
    }

    // Every platform stays comfortably inside vertical camera framing and above fallResetY
    const byId = new Map(chapter.platforms.map((p) => [p.id, p]));
    for (const p of chapter.platforms) {
      expect(p.width).toBeGreaterThan(0);
      expect(p.height).toBeGreaterThan(0);
      expect(p.y).toBeGreaterThanOrEqual(220);
      expect(p.y).toBeLessThan(PHYSICS.fallResetY - 350);

      if (p.kind === "lift") {
        expect(p.liftConfig, `${chapter.id} lift ${p.id} requires liftConfig`).toBeDefined();
        const cfg = p.liftConfig!;
        expect(cfg.loweredY).toBeGreaterThan(cfg.restY);
        expect(cfg.triggerWeight).toBeGreaterThan(0);
        if (cfg.linkedPlatformId) {
          const target = byId.get(cfg.linkedPlatformId);
          expect(target, `${chapter.id} lift ${p.id} linkedPlatformId not found`).toBeDefined();
          expect(target!.id).not.toBe(p.id);
          expect(target!.kind).toBe("lift");
        }
      }
    }

    // Solid floor platforms (roof / interior_floor / street) at the same Y must not overlap horizontally
    const solidSurfaces = chapter.platforms.filter(
      (p) => p.kind === "roof" || p.kind === "interior_floor" || p.kind === "street",
    );
    for (let i = 0; i < solidSurfaces.length; i++) {
      for (let j = i + 1; j < solidSurfaces.length; j++) {
        const a = solidSurfaces[i];
        const b = solidSurfaces[j];
        if (Math.abs(a.y - b.y) <= 10) {
          const overlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
          expect(
            overlap,
            `${chapter.id} solid surfaces ${a.id} and ${b.id} overlap by ${overlap}px`,
          ).toBeLessThanOrEqual(0);
        }
      }
    }

    // End-to-end graph reachability from Spawn roof to Goal roof (respecting jump/awning/lift/updraft rules)
    const startPlatform = findSupportingRoof(chapter.platforms, chapter.spawnX, chapter.spawnY)!;
    const goalPlatform = findSupportingRoof(chapter.platforms, chapter.goalX, chapter.goalY)!;
    const visited = new Set<string>([startPlatform.id]);
    const queue: Platform[] = [startPlatform];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur.id === goalPlatform.id) break;
      for (const next of chapter.platforms) {
        if (visited.has(next.id)) continue;
        if (canTransitionBetween(cur, next, chapter)) {
          visited.add(next.id);
          queue.push(next);
        }
      }
    }

    expect(
      visited.has(goalPlatform.id),
      `${chapter.id} goal platform ${goalPlatform.id} must be reachable from spawn ${startPlatform.id}`,
    ).toBe(true);

    // Zero-softlock guarantee: every street & interior_floor is reachable from spawn AND can climb back up to reach goal
    for (const keyPlatform of [...streets, ...interiorFloors]) {
      expect(
        visited.has(keyPlatform.id),
        `${chapter.id} ${keyPlatform.kind} ${keyPlatform.id} must be reachable from spawn`,
      ).toBe(true);

      const fromKey = new Set<string>([keyPlatform.id]);
      const q2: Platform[] = [keyPlatform];
      while (q2.length > 0) {
        const cur = q2.shift()!;
        if (cur.id === goalPlatform.id) break;
        for (const next of chapter.platforms) {
          if (fromKey.has(next.id)) continue;
          if (canTransitionBetween(cur, next, chapter)) {
            fromKey.add(next.id);
            q2.push(next);
          }
        }
      }
      expect(
        fromKey.has(goalPlatform.id),
        `${chapter.id} ${keyPlatform.kind} ${keyPlatform.id} must have a climb-out path to goal`,
      ).toBe(true);
    }
  });
});

describe("chapter signature mechanics and thematic highlights", () => {
  it("Chapter 2 includes headwind, updraft wind zones, bouncy awnings, and a fragile skylight", () => {
    const ch2 = createChapter2();
    const winds = ch2.windZones ?? [];
    expect(winds.some((z) => z.forceX < -400)).toBe(true);
    expect(winds.some((z) => z.forceY < -2000)).toBe(true);
    expect(ch2.platforms.filter((p) => p.kind === "awning").length).toBeGreaterThanOrEqual(3);
    expect(ch2.platforms.some((p) => p.kind === "fragile")).toBe(true);
    expect(ch2.storyBeats.some((b) => b.text.includes("Sora"))).toBe(true);
  });

  it("Chapter 3 includes paired counterweight lifts, fragile glass roofs, and lantern sketch beat", () => {
    const ch3 = createChapter3();
    const pairedLifts = ch3.platforms.filter(
      (p) => p.kind === "lift" && Boolean(p.liftConfig?.linkedPlatformId),
    );
    expect(pairedLifts.length).toBeGreaterThanOrEqual(2);
    expect(ch3.platforms.filter((p) => p.kind === "fragile").length).toBeGreaterThanOrEqual(3);
    expect(ch3.storyBeats.some((b) => b.text.toLowerCase().includes("eskiz"))).toBe(true);
  });

  it("Chapter 4 combines storm wind zones, high antenna bridges, awnings, and fragile skylight", () => {
    const ch4 = createChapter4();
    const winds = ch4.windZones ?? [];
    expect(winds.some((z) => z.forceX < -500)).toBe(true);
    expect(winds.some((z) => z.forceY < -2000)).toBe(true);
    expect(ch4.platforms.filter((p) => p.kind === "bridge").length).toBeGreaterThanOrEqual(5);
    expect(ch4.platforms.filter((p) => p.kind === "awning").length).toBeGreaterThanOrEqual(3);
    expect(ch4.platforms.some((p) => p.kind === "fragile")).toBe(true);
  });

  it("Chapter 5 blends lifts, awnings, updraft, and places a poetic row of cans before the final leap home", () => {
    const ch5 = createChapter5();
    expect(ch5.platforms.some((p) => p.kind === "lift" && p.liftConfig?.linkedPlatformId)).toBe(true);
    expect(ch5.platforms.some((p) => p.kind === "awning")).toBe(true);
    expect(ch5.platforms.some((p) => p.kind === "fragile")).toBe(true);
    expect((ch5.windZones ?? []).some((z) => z.forceY < -2000)).toBe(true);

    const feastRoof = ch5.platforms.find((p) => p.id === "ch5-r7-feast");
    expect(feastRoof).toBeDefined();
    const feastCans = ch5.collectibles.filter(
      (c) =>
        c.kind === "can" &&
        c.x >= feastRoof!.x &&
        c.x <= feastRoof!.x + feastRoof!.width,
    );
    expect(feastCans.length).toBeGreaterThanOrEqual(4);
    expect(ch5.storyBeats.some((b) => b.text.includes("Yemek istiyorum"))).toBe(true);
    expect(ch5.storyBeats.some((b) => b.text.includes("Sora"))).toBe(true);
  });
});

describe("physics simulation sanity and reachability checks", () => {
  it("spawns both 1P Mino and 2P Sora safely onto solid ground across all 5 chapters", () => {
    for (const id of ALL_CHAPTER_IDS) {
      const ch = getChapterById(id);
      const mino = createCat("p1", "Mino", ch.spawnX, ch.spawnY - 8, 24);
      const sora = createCat("p2", "Sora", ch.spawnX - 52, ch.spawnY - 8, 24);

      for (let i = 0; i < 60; i++) {
        const ev1 = stepCatPhysics(mino, IDLE_INPUT, ch.platforms, ch.collectibles, 1 / 60, ch.windZones);
        const ev2 = stepCatPhysics(sora, IDLE_INPUT, ch.platforms, ch.collectibles, 1 / 60, ch.windZones);
        expect(ev1.fellOut, `${id} Mino fell out on spawn`).toBe(false);
        expect(ev2.fellOut, `${id} Sora fell out on spawn`).toBe(false);
      }

      expect(mino.grounded, `${id} Mino should stand grounded on start roof`).toBe(true);
      expect(sora.grounded, `${id} Sora should stand grounded on start roof`).toBe(true);
      expect(mino.y).toBe(ch.spawnY);
      expect(sora.y).toBe(ch.spawnY);
    }
  });

  it("Chapter 2 headwind rewards heavy Mino (>=68%) while updraft lifts light Mino", () => {
    const ch2 = createChapter2();
    const headwindRoof = ch2.platforms.find((p) => p.id === "ch2-r4")!;
    const updraftZone = (ch2.windZones ?? []).find((w) => w.id === "ch2-wind-up1")!;
    const highOverpass = ch2.platforms.find((p) => p.id === "ch2-r7")!;

    // Heavy Mino strides cleanly right through headwind corridor ch2-r4
    const startX = headwindRoof.x + 40;
    const heavyMino = createCat("p1", "Mino", startX, headwindRoof.y, 76);
    heavyMino.grounded = true;
    for (let i = 0; i < 60; i++) {
      stepCatPhysics(heavyMino, { ...IDLE_INPUT, moveX: 1 }, ch2.platforms, [], 1 / 60, ch2.windZones);
    }
    expect(heavyMino.x).toBeGreaterThan(startX + 220);

    // Light Mino catches updraft ch2-wind-up1 (holding jump for full thermal soar) and rises above ch2-r7 (y=265)
    const lightMino = createCat("p1", "Mino", updraftZone.x + 95, 420, 20);
    for (let i = 0; i < 45; i++) {
      stepCatPhysics(
        lightMino,
        { ...IDLE_INPUT, moveX: 0.35, jumpHeld: true },
        ch2.platforms,
        [],
        1 / 60,
        ch2.windZones,
      );
    }
    expect(lightMino.y).toBeLessThan(highOverpass.y);
  });

  it("Chapter 3 & Chapter 5 paired counterweight lifts are solvable by 1P solo players via real physics simulation", () => {
    const verifySoloLiftPair = (
      chapter: ChapterDefinition,
      liftAId: string,
      liftBId: string,
      targetRoofId: string,
    ) => {
      const liftA = chapter.platforms.find((p) => p.id === liftAId)!;
      const liftB = chapter.platforms.find((p) => p.id === liftBId)!;
      const targetRoof = chapter.platforms.find((p) => p.id === targetRoofId)!;

      // Start heavy Mino centered on Lift A
      const mino = createCat("p1", "Mino", liftA.x + liftA.width * 0.5, liftA.y, 64);
      mino.grounded = true;
      const dt = 1 / 120;

      // Phase 1: Stand on Lift A until it lowers and raises Lift B
      for (let i = 0; i < 160; i++) {
        stepCatPhysics(mino, IDLE_INPUT, chapter.platforms, [], dt);
        stepCounterweightLifts(chapter.platforms, [mino], dt);
      }
      expect(liftA.y).toBeCloseTo(liftA.liftConfig!.loweredY, 1);
      expect(liftB.y).toBeLessThan(liftB.liftConfig!.restY - 130);

      // Phase 2: Burn once to lighten up, run right and jump onto rising Lift B, then onto upper roof
      let jumpedToB = false;
      let burnedOnce = false;
      let landedOnB = false;
      let jumpedToTarget = false;
      let landedOnTarget = false;

      let peakAfterJump = 999;
      let jumpFromBInfo = "";
      for (let i = 0; i < 300; i++) {
        const input: PlayerInputState = { ...IDLE_INPUT, moveX: 1, jumpHeld: true };
        if (!burnedOnce) {
          input.burnPressed = true;
          burnedOnce = true;
        }
        if (!jumpedToB && mino.x >= liftA.x + liftA.width - 28 && mino.grounded) {
          input.jumpPressed = true;
          jumpedToB = true;
        }
        if (
          jumpedToB &&
          !landedOnB &&
          mino.grounded &&
          mino.x >= liftB.x &&
          mino.x <= liftB.x + liftB.width
        ) {
          landedOnB = true;
        }
        if (landedOnB && !jumpedToTarget && mino.grounded && mino.x >= liftB.x + liftB.width * 0.45) {
          input.jumpPressed = true;
          jumpedToTarget = true;
          jumpFromBInfo = `i=${i} x=${mino.x.toFixed(1)} y=${mino.y.toFixed(1)} liftBy=${liftB.y.toFixed(1)} w=${mino.weight.toFixed(1)}`;
        }

        stepCatPhysics(mino, input, chapter.platforms, [], dt);
        stepCounterweightLifts(chapter.platforms, [mino], dt);
        if (jumpedToTarget) peakAfterJump = Math.min(peakAfterJump, mino.y);

        if (
          mino.grounded &&
          mino.x >= targetRoof.x &&
          mino.x <= targetRoof.x + targetRoof.width &&
          Math.abs(mino.y - targetRoof.y) <= 2
        ) {
          landedOnTarget = true;
          break;
        }
      }

      expect(landedOnB, `${liftAId} -> ${liftBId} solo should land on rising Lift B`).toBe(true);
      expect(
        landedOnTarget,
        `${liftBId} -> ${targetRoofId} solo should reach upper deck (${jumpFromBInfo} peakY=${peakAfterJump.toFixed(1)} endX=${mino.x.toFixed(1)} endY=${mino.y.toFixed(1)} targetY=${targetRoof.y})`,
      ).toBe(true);
    };

    verifySoloLiftPair(createChapter3(), "ch3-lift-1a", "ch3-lift-1b", "ch3-r3");
    verifySoloLiftPair(createChapter3(), "ch3-lift-2a", "ch3-lift-2b", "ch3-r5");
    verifySoloLiftPair(createChapter5(), "ch5-lift-a", "ch5-lift-b", "ch5-r3");
  });

  it("Chapter 3 counterweight lift shines in 2P Co-op: heavy Mino holds Lift 1A while light Sora crosses Lift 1B", () => {
    const ch3 = createChapter3();
    const liftA = ch3.platforms.find((p) => p.id === "ch3-lift-1a")!;
    const liftB = ch3.platforms.find((p) => p.id === "ch3-lift-1b")!;
    const targetRoof = ch3.platforms.find((p) => p.id === "ch3-r3")!;

    const mino = createCat("p1", "Mino", liftA.x + liftA.width * 0.5, liftA.y, 70);
    mino.grounded = true;
    const sora = createCat("p2", "Sora", liftB.x + liftB.width * 0.5, liftB.y, 22);
    sora.grounded = true;

    const dt = 1 / 120;
    for (let i = 0; i < 160; i++) {
      stepCatPhysics(mino, IDLE_INPUT, ch3.platforms, [], dt);
      stepCatPhysics(sora, IDLE_INPUT, ch3.platforms, [], dt);
      stepCounterweightLifts(ch3.platforms, [mino, sora], dt);
    }

    // Sora rides Lift 1B smoothly up to y=315, just 15px below targetRoof (y=300)
    expect(liftB.y).toBeCloseTo(315, 1);
    expect(sora.y).toBeCloseTo(315, 1);

    let soraReached = false;
    let jumped = false;
    for (let i = 0; i < 120; i++) {
      const soraIn: PlayerInputState = {
        ...IDLE_INPUT,
        moveX: 1,
        jumpHeld: true,
        jumpPressed: !jumped && sora.x >= liftB.x + liftB.width - 28,
      };
      if (soraIn.jumpPressed) jumped = true;
      stepCatPhysics(mino, IDLE_INPUT, ch3.platforms, [], dt);
      stepCatPhysics(sora, soraIn, ch3.platforms, [], dt);
      stepCounterweightLifts(ch3.platforms, [mino, sora], dt);

      if (
        sora.grounded &&
        sora.x >= targetRoof.x &&
        sora.x <= targetRoof.x + targetRoof.width &&
        Math.abs(sora.y - targetRoof.y) <= 2
      ) {
        soraReached = true;
        break;
      }
    }
    expect(soraReached).toBe(true);
  });

  it("Chapter 5 final leap home succeeds when light and fails when stuffed heavy from the feast", () => {
    const simulateFinalLeap = (startWeight: number): boolean => {
      const ch5 = createChapter5();
      const feastRoof = ch5.platforms.find((p) => p.id === "ch5-r7-feast")!;
      const goalRoof = ch5.platforms.find((p) => p.id === "ch5-r8-goal")!;

      const mino = createCat("p1", "Mino", feastRoof.x + feastRoof.width - 95, feastRoof.y, startWeight);
      mino.grounded = true;
      const dt = 1 / 120;
      let jumped = false;

      for (let i = 0; i < 220; i++) {
        const nearEdge = mino.x >= feastRoof.x + feastRoof.width - 14;
        const input: PlayerInputState = {
          ...IDLE_INPUT,
          moveX: 1,
          jumpHeld: true,
          jumpPressed: !jumped && nearEdge,
        };
        if (input.jumpPressed) jumped = true;
        stepCatPhysics(mino, input, ch5.platforms, [], dt, ch5.windZones);

        if (
          mino.grounded &&
          mino.x >= goalRoof.x &&
          mino.x <= goalRoof.x + goalRoof.width &&
          Math.abs(mino.y - goalRoof.y) <= 2
        ) {
          return true;
        }
      }
      return false;
    };

    expect(simulateFinalLeap(24)).toBe(true);
    expect(simulateFinalLeap(95)).toBe(false);
  });

  it("generateEndlessSegment stays fair across multiple segments and includes awnings & fragile decks", () => {
    let cursor = 340;
    let seed = 1;
    const allPlatforms: Platform[] = [];
    const seenIds = new Set<string>();

    for (let s = 0; s < 5; s++) {
      const seg = generateEndlessSegment(cursor, seed);
      for (const p of seg.platforms) {
        expect(seenIds.has(p.id)).toBe(false);
        seenIds.add(p.id);
        allPlatforms.push(p);
      }
      expect(seg.nextX).toBeGreaterThan(cursor + 1200);
      cursor = seg.nextX;
      seed += 6;
    }

    expect(allPlatforms.some((p) => p.kind === "awning")).toBe(true);
    expect(allPlatforms.some((p) => p.kind === "fragile")).toBe(true);

    // Check roof-to-roof upward jumps never exceed comfortable light reach (<= 75px)
    const roofs = allPlatforms.filter((p) => p.kind === "roof");
    for (let i = 1; i < roofs.length; i++) {
      const upwardStep = roofs[i - 1].y - roofs[i].y;
      expect(upwardStep).toBeLessThanOrEqual(75);
    }

    // Verify enriched Endless Mode spawns swipable obstacles, friendly rooftop cats, and terrace dogs
    let totalObstacles = 0;
    let totalCats = 0;
    let totalDogs = 0;
    let c2 = 340;
    let s2 = 1;
    for (let i = 0; i < 10; i++) {
      const seg = generateEndlessSegment(c2, s2);
      totalObstacles += seg.obstacles.length;
      totalCats += seg.catNpcs.length;
      totalDogs += seg.dogs.length;
      c2 = seg.nextX;
      s2 += 6;
    }
    expect(totalObstacles).toBeGreaterThan(0);
    expect(totalCats).toBeGreaterThan(0);
    expect(totalDogs).toBeGreaterThan(0);
  });
});
