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

describe("structural integrity across all 5 handcrafted chapters", () => {
  const chapters: ChapterDefinition[] = ALL_CHAPTER_IDS.map((id) => getChapterById(id));

  it.each(chapters)("$id has unique IDs, valid checkpoints, story beats, spawns, goals, and lifts", (chapter) => {
    // Unique IDs across all entity collections
    const assertUnique = (ids: string[], label: string) => {
      expect(new Set(ids).size, `${chapter.id} duplicate ${label} ID`).toBe(ids.length);
    };
    assertUnique(chapter.platforms.map((p) => p.id), "platform");
    assertUnique(chapter.collectibles.map((c) => c.id), "collectible");
    assertUnique(chapter.checkpoints.map((cp) => cp.id), "checkpoint");
    assertUnique(chapter.storyBeats.map((b) => b.id), "storyBeat");
    assertUnique((chapter.windZones ?? []).map((w) => w.id), "windZone");

    // Checkpoints: at least 2, ordered left-to-right, resting on solid roofs with co-op respawn margin
    expect(chapter.checkpoints.length).toBeGreaterThanOrEqual(2);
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
    expect(chapter.goalX).toBeGreaterThan(chapter.spawnX + 3000);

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

    // Heavy Mino strides cleanly right through headwind corridor ch2-r4
    const heavyMino = createCat("p1", "Mino", 1760, 355, 76);
    heavyMino.grounded = true;
    for (let i = 0; i < 60; i++) {
      stepCatPhysics(heavyMino, { ...IDLE_INPUT, moveX: 1 }, ch2.platforms, [], 1 / 60, ch2.windZones);
    }
    expect(heavyMino.x).toBeGreaterThan(1980);

    // Light Mino catches updraft ch2-wind-up1 (holding jump for full thermal soar) and rises above ch2-r7 (y=265)
    const lightMino = createCat("p1", "Mino", 3220, 420, 20);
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
    expect(lightMino.y).toBeLessThan(265);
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
  });
});
