import { describe, expect, it } from "vitest";
import { createCat } from "../engine/physics";
import type {
  CatNpc,
  Collectible,
  DogNpc,
  HumanNpc,
  NpcConversation,
  Platform,
  PlayerInputState,
  SwipableObstacle,
} from "../engine/types";
import { stepLivingWorld } from "../engine/worldSim";

const IDLE_INPUT: PlayerInputState = {
  moveX: 0,
  jumpHeld: false,
  jumpPressed: false,
  burnPressed: false,
  slamHeld: false,
  pausePressed: false,
  meowPressed: false,
  swipePressed: false,
};

const STREET: Platform = {
  id: "street-1",
  x: 0,
  y: 550,
  width: 1400,
  height: 80,
  kind: "street",
};

describe("living world simulation (worldSim)", () => {
  it("applies breed-scaled paw swipe damage: Tabby breaks 3-HP crate in 1 hit & stuns dogs harder than Van", () => {
    const tabby = createCat("p1", "Tekir", 200, 550, 25, "tabby");
    tabby.grounded = true;
    tabby.facing = 1;

    const crate1: SwipableObstacle = {
      id: "crate-1",
      x: 225,
      y: 500,
      width: 44,
      height: 50,
      kind: "crate",
      hp: 3,
      maxHp: 3,
      dropKibble: true,
    };
    const collectibles: Collectible[] = [];

    const tabbyEv = stepLivingWorld({
      cats: [tabby],
      inputs: { p1: { ...IDLE_INPUT, swipePressed: true } },
      platforms: [STREET],
      obstacles: [crate1],
      collectibles,
      dt: 1 / 60,
      time: 1,
    });

    expect(tabbyEv.brokenObstacles).toHaveLength(1);
    expect(crate1.broken).toBe(true);
    expect(crate1.hp).toBe(0);
    expect(collectibles).toHaveLength(1);

    // Van cat (power = 1.0) needs 3 separate swipes to break a 3-HP crate
    const van = createCat("p1", "Pamuk", 200, 550, 25, "van");
    van.grounded = true;
    van.facing = 1;
    const crate2: SwipableObstacle = {
      id: "crate-2",
      x: 225,
      y: 500,
      width: 44,
      height: 50,
      kind: "crate",
      hp: 3,
      maxHp: 3,
    };

    for (let hit = 1; hit <= 2; hit++) {
      van.swipeCooldown = 0;
      const ev = stepLivingWorld({
        cats: [van],
        inputs: { p1: { ...IDLE_INPUT, swipePressed: true } },
        platforms: [STREET],
        obstacles: [crate2],
        dt: 1 / 60,
        time: hit,
      });
      expect(ev.brokenObstacles).toHaveLength(0);
      expect(crate2.broken).toBeFalsy();
      expect(crate2.hp).toBe(3 - hit);
    }

    van.swipeCooldown = 0;
    const thirdEv = stepLivingWorld({
      cats: [van],
      inputs: { p1: { ...IDLE_INPUT, swipePressed: true } },
      platforms: [STREET],
      obstacles: [crate2],
      dt: 1 / 60,
      time: 3,
    });
    expect(thirdEv.brokenObstacles).toHaveLength(1);
    expect(crate2.broken).toBe(true);

    // Compare dog stun duration: Tabby > Van
    const dogA: DogNpc = {
      id: "dog-a",
      x: 240,
      y: 550,
      homeX: 240,
      patrolMinX: 100,
      patrolMaxX: 400,
      vx: 0,
      facing: -1,
      state: "chasing",
    };
    const dogB: DogNpc = { ...dogA, id: "dog-b" };

    tabby.swipeCooldown = 0;
    van.swipeCooldown = 0;
    const tabbyDogEv = stepLivingWorld({
      cats: [tabby],
      inputs: { p1: { ...IDLE_INPUT, swipePressed: true } },
      platforms: [STREET],
      dogs: [dogA],
      dt: 1 / 60,
      time: 4,
    });
    const vanDogEv = stepLivingWorld({
      cats: [van],
      inputs: { p1: { ...IDLE_INPUT, swipePressed: true } },
      platforms: [STREET],
      dogs: [dogB],
      dt: 1 / 60,
      time: 4,
    });

    expect(dogA.state).toBe("stunned");
    expect(dogB.state).toBe("stunned");
    expect(tabbyDogEv.repelledDogs[0].stunDuration).toBeGreaterThan(
      vanDogEv.repelledDogs[0].stunDuration,
    );
    expect(Math.abs(dogA.vx)).toBeGreaterThan(Math.abs(dogB.vx));
  });

  it("stays standing when first stopping, then progresses through the full AFK cycle without walking off edges", () => {
    const narrowRoof: Platform = {
      id: "narrow-roof",
      x: 100,
      y: 350,
      width: 110,
      height: 40,
      kind: "roof",
    };
    const cat = createCat("p1", "Mino", 155, 350, 22);
    cat.grounded = true;

    const seenBehaviors = new Set<string>();
    let t = 0;
    const dt = 0.1;

    // First 3 seconds of stopping: Mino stays standing on all 4 paws ("none"), NOT immediately sitting!
    for (let i = 0; i < 30; i++) {
      stepLivingWorld({
        cats: [cat],
        inputs: { p1: IDLE_INPUT },
        platforms: [narrowRoof],
        dt,
        time: t,
      });
      t += dt;
      expect(cat.idleBehavior).toBe("none");
    }

    for (let i = 0; i < 290; i++) {
      stepLivingWorld({
        cats: [cat],
        inputs: { p1: IDLE_INPUT },
        platforms: [narrowRoof],
        dt,
        time: t,
      });
      t += dt;
      seenBehaviors.add(cat.idleBehavior);
      // Cat must ALWAYS remain strictly inside safe bounds [x + 28, x + width - 28]
      expect(cat.x).toBeGreaterThanOrEqual(narrowRoof.x + 28 - 0.001);
      expect(cat.x).toBeLessThanOrEqual(narrowRoof.x + narrowRoof.width - 28 + 0.001);
    }

    expect(seenBehaviors.has("none")).toBe(true);
    expect(seenBehaviors.has("sit")).toBe(true);
    expect(seenBehaviors.has("groom")).toBe(true);
    expect(seenBehaviors.has("stretch")).toBe(true);
    expect(seenBehaviors.has("pace")).toBe(true);
    expect(seenBehaviors.has("tailchase")).toBe(true);
    expect(seenBehaviors.has("sleep")).toBe(true);

    // Any player input immediately resets idle state
    stepLivingWorld({
      cats: [cat],
      inputs: { p1: { ...IDLE_INPUT, moveX: 1 } },
      platforms: [narrowRoof],
      dt: 0.05,
      time: t,
    });
    expect(cat.idleTimer).toBe(0);
    expect(cat.idleBehavior).toBe("none");
  });

  it("triggers co-op Mino & Sora idle interaction (facing each other, alternating coop_boop and coop_groom)", () => {
    const mino = createCat("p1", "Mino", 300, 550, 24);
    const sora = createCat("p2", "Sora", 350, 550, 22);
    mino.grounded = true;
    sora.grounded = true;
    mino.facing = -1;
    sora.facing = 1;

    const seen = new Set<string>();
    for (let i = 0; i < 55; i++) {
      stepLivingWorld({
        cats: [mino, sora],
        inputs: { p1: IDLE_INPUT, p2: IDLE_INPUT },
        platforms: [STREET],
        dt: 0.1,
        time: i * 0.1,
      });
      if (mino.idleBehavior === "coop_boop" || mino.idleBehavior === "coop_groom") {
        seen.add(mino.idleBehavior);
        // Must face each other
        expect(mino.facing).toBe(1);
        expect(sora.facing).toBe(-1);
      }
    }

    expect(seen.has("coop_boop")).toBe(true);
    expect(seen.has("coop_groom")).toBe(true);
  });

  it("comforts a sad smoking human when Mino pauses nearby and spawns a bonus kibble treat", () => {
    const cat = createCat("p1", "Mino", 430, 550, 22);
    cat.grounded = true;

    const sadHuman: HumanNpc = {
      id: "sad-1",
      name: "Kemal",
      x: 470,
      y: 550,
      homeX: 470,
      facing: -1,
      mood: "sad",
      state: "smoking",
    };
    const collectibles: Collectible[] = [];

    let comfortedEvents = 0;
    for (let i = 0; i < 20; i++) {
      const ev = stepLivingWorld({
        cats: [cat],
        inputs: { p1: IDLE_INPUT },
        platforms: [STREET],
        humans: [sadHuman],
        collectibles,
        dt: 0.1,
        time: i * 0.1,
      });
      comfortedEvents += ev.comfortedHumans.length;
    }

    expect(sadHuman.comforted).toBe(true);
    expect(sadHuman.state).toBe("comforted");
    expect(sadHuman.speechText).toContain("Sağ ol");
    expect(comfortedEvents).toBe(1);
    expect(collectibles).toHaveLength(1);
    expect(cat.pettedTimer).toBeGreaterThan(0);
  });

  it("makes happy human chase Mino and crouch to pet when Mino stops", () => {
    const cat = createCat("p1", "Mino", 560, 550, 22);
    cat.grounded = true;

    const happyHuman: HumanNpc = {
      id: "happy-1",
      name: "Selin",
      x: 420,
      y: 550,
      homeX: 420,
      patrolMinX: 350,
      patrolMaxX: 650,
      facing: 1,
      mood: "happy",
      state: "idle",
    };

    // First step spots Mino -> enters chasing_pet
    stepLivingWorld({
      cats: [cat],
      inputs: { p1: IDLE_INPUT },
      platforms: [STREET],
      humans: [happyHuman],
      dt: 0.1,
      time: 0.1,
    });
    expect(happyHuman.state).toBe("chasing_pet");
    expect(happyHuman.speechText).toContain("Pisi pisi");

    // Mino stands still -> happy human catches up and starts petting!
    for (let i = 0; i < 20; i++) {
      stepLivingWorld({
        cats: [cat],
        inputs: { p1: IDLE_INPUT },
        platforms: [STREET],
        humans: [happyHuman],
        dt: 0.1,
        time: 0.2 + i * 0.1,
      });
    }

    expect(happyHuman.state).toBe("petting");
    expect(happyHuman.speechText).toContain("yumuşaksın");
    expect(cat.pettedTimer).toBeGreaterThan(0);
  });

  it("makes curious human notice and gently approach an AFK cat to pet them", () => {
    const cat = createCat("p1", "Mino", 480, 550, 22);
    cat.grounded = true;

    const curiousHuman: HumanNpc = {
      id: "curious-1",
      name: "Deniz",
      x: 340,
      y: 550,
      homeX: 340,
      patrolMinX: 280,
      patrolMaxX: 540,
      facing: 1,
      mood: "curious",
      state: "idle",
    };

    // Wait > 1.5s AFK -> human starts approaching
    for (let i = 0; i < 18; i++) {
      stepLivingWorld({
        cats: [cat],
        inputs: { p1: IDLE_INPUT },
        platforms: [STREET],
        humans: [curiousHuman],
        dt: 0.1,
        time: i * 0.1,
      });
    }
    expect(curiousHuman.state).toBe("approaching");

    // Continue waiting -> curious human arrives and pets Mino
    for (let i = 0; i < 25; i++) {
      stepLivingWorld({
        cats: [cat],
        inputs: { p1: IDLE_INPUT },
        platforms: [STREET],
        humans: [curiousHuman],
        dt: 0.1,
        time: 2 + i * 0.1,
      });
    }
    expect(curiousHuman.state).toBe("petting");
    expect(cat.pettedTimer).toBeGreaterThan(0);
  });

  it("chases Mino on the street, switches to barking_below when Mino escapes to a rooftop, and bites with i-frames", () => {
    const cat = createCat("p1", "Mino", 520, 550, 22);
    cat.grounded = true;

    const dog: DogNpc = {
      id: "dog-1",
      name: "Karabaş",
      x: 400,
      y: 550,
      homeX: 400,
      patrolMinX: 300,
      patrolMaxX: 600,
      vx: 0,
      facing: 1,
      state: "patrol",
    };

    // On street within 280px -> dog sprints toward Mino
    stepLivingWorld({
      cats: [cat],
      inputs: { p1: IDLE_INPUT },
      platforms: [STREET],
      dogs: [dog],
      dt: 0.1,
      time: 0.1,
    });
    expect(dog.state).toBe("chasing");
    expect(dog.x).toBeGreaterThan(400);

    // Escape onto rooftop above dog (cat.y < dog.y - 68) -> dog switches to barking_below!
    cat.y = 430;
    stepLivingWorld({
      cats: [cat],
      inputs: { p1: IDLE_INPUT },
      platforms: [STREET],
      dogs: [dog],
      dt: 0.1,
      time: 0.2,
    });
    expect(dog.state).toBe("barking_below");
    expect(dog.vx).toBe(0);
    expect(cat.lives).toBe(9);

    // Drop right next to dog on street -> dog chases & bites for 1 life + knockback + i-frames
    cat.y = 550;
    cat.x = dog.x + 16;
    const biteEv = stepLivingWorld({
      cats: [cat],
      inputs: { p1: IDLE_INPUT },
      platforms: [STREET],
      dogs: [dog],
      dt: 0.05,
      time: 0.3,
    });
    expect(biteEv.dogBitCats).toHaveLength(1);
    expect(cat.lives).toBe(8);
    expect(cat.invulnTimer).toBeGreaterThan(1.0);
    expect(cat.vy).toBeLessThan(0);
    expect(dog.state).toBe("alert");

    // Immediate next frame does NOT re-bite (dog alert cooldown + cat i-frames)
    const secondEv = stepLivingWorld({
      cats: [cat],
      inputs: { p1: IDLE_INPUT },
      platforms: [STREET],
      dogs: [dog],
      dt: 0.05,
      time: 0.35,
    });
    expect(secondEv.dogBitCats).toHaveLength(0);
    expect(cat.lives).toBe(8);
  });

  it("steps through multi-line crowd conversations while player pauses nearby and makes neighborhood cats meow back", () => {
    const cat = createCat("p1", "Mino", 500, 550, 22);
    cat.grounded = true;

    const speakerA: HumanNpc = {
      id: "h-a",
      name: "Ayşe",
      x: 490,
      y: 550,
      homeX: 490,
      facing: 1,
      mood: "chatting",
      state: "chatting",
    };
    const speakerB: HumanNpc = {
      id: "h-b",
      name: "Murat",
      x: 530,
      y: 550,
      homeX: 530,
      facing: -1,
      mood: "chatting",
      state: "chatting",
    };

    const conv: NpcConversation = {
      id: "conv-fog",
      triggerX: 510,
      triggerY: 550,
      radius: 140,
      lines: [
        { speakerName: "Ayşe", speakerId: "h-a", text: "Boğaz sisi üç gündür kalkmadı.", durationSec: 1.0 },
        { speakerName: "Murat", speakerId: "h-b", text: "Fenerci Usta hâlâ çatı katındaymış.", durationSec: 1.0 },
      ],
    };

    const neighborCat: CatNpc = {
      id: "npc-pamuk",
      name: "Pamuk",
      coatStyle: "van",
      x: 560,
      y: 550,
      facing: -1,
    };

    // Frame 1: cat meows -> neighbor cat replies, conversation line 0 active
    const ev1 = stepLivingWorld({
      cats: [cat],
      inputs: { p1: { ...IDLE_INPUT, meowPressed: true } },
      platforms: [STREET],
      humans: [speakerA, speakerB],
      conversations: [conv],
      catNpcs: [neighborCat],
      dt: 0.4,
      time: 0.4,
    });
    expect(ev1.meowedCats).toHaveLength(1);
    expect(ev1.npcCatMeowed).toHaveLength(1);
    expect(neighborCat.meowTimer).toBeGreaterThan(1.0);
    expect(ev1.activeConversation?.lineIndex).toBe(0);
    expect(speakerA.speechText).toBe("Boğaz sisi üç gündür kalkmadı.");

    // Advance past line 0 duration -> line 1 active on speakerB
    const ev2 = stepLivingWorld({
      cats: [cat],
      inputs: { p1: IDLE_INPUT },
      platforms: [STREET],
      humans: [speakerA, speakerB],
      conversations: [conv],
      catNpcs: [neighborCat],
      dt: 0.8,
      time: 1.2,
    });
    expect(ev2.activeConversation?.lineIndex).toBe(1);
    expect(speakerB.speechText).toBe("Fenerci Usta hâlâ çatı katındaymış.");

    // Advance past line 1 duration -> conversation completes cleanly
    const ev3 = stepLivingWorld({
      cats: [cat],
      inputs: { p1: IDLE_INPUT },
      platforms: [STREET],
      humans: [speakerA, speakerB],
      conversations: [conv],
      catNpcs: [neighborCat],
      dt: 1.0,
      time: 2.2,
    });
    expect(conv.completed).toBe(true);
    expect(ev3.activeConversation).toBeNull();
  });
});
