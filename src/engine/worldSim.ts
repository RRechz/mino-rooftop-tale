import { damageCat, getCoatSwipePower, PHYSICS } from "./physics";
import type {
  CatEntity,
  CatIdleBehavior,
  CatNpc,
  Collectible,
  DogNpc,
  HumanNpc,
  NpcConversation,
  Platform,
  PlayerInputState,
  SwipableObstacle,
} from "./types";

export interface MeowedCatEvent {
  catId: "p1" | "p2";
  x: number;
  y: number;
  text: string;
  heavy: boolean;
}

export interface SwipedCatEvent {
  catId: "p1" | "p2";
  x: number;
  y: number;
  facing: 1 | -1;
  power: number;
}

export interface BrokenObstacleEvent {
  obstacle: SwipableObstacle;
  byCatId: "p1" | "p2";
  droppedKibble?: Collectible;
}

export interface RepelledDogEvent {
  dog: DogNpc;
  byCatId: "p1" | "p2";
  stunDuration: number;
}

export interface DogBitCatEvent {
  dog: DogNpc;
  cat: CatEntity;
  damaged: boolean;
  gameOver: boolean;
}

export interface ComfortedHumanEvent {
  human: HumanNpc;
  byCatId: "p1" | "p2";
  droppedKibble?: Collectible;
}

export interface NpcCatMeowEvent {
  catNpc: CatNpc;
  text: string;
}

export interface ActiveConversationLine {
  conversationId: string;
  speakerName: string;
  speakerId?: string;
  text: string;
  lineIndex: number;
  totalLines: number;
}

export interface LivingWorldEvents {
  meowedCats: MeowedCatEvent[];
  swipedCats: SwipedCatEvent[];
  hitObstacles: SwipableObstacle[];
  brokenObstacles: BrokenObstacleEvent[];
  repelledDogs: RepelledDogEvent[];
  dogBitCats: DogBitCatEvent[];
  dogBarkedIds: string[];
  comfortedHumans: ComfortedHumanEvent[];
  pettedCatIds: Array<"p1" | "p2">;
  npcCatMeowed: NpcCatMeowEvent[];
  spawnedCollectibles: Collectible[];
  activeConversation: ActiveConversationLine | null;
  captionHint: string | null;
  anyGameOver: boolean;
}

export interface StepLivingWorldParams {
  cats: CatEntity[];
  inputs: Partial<Record<"p1" | "p2", PlayerInputState>>;
  platforms: Platform[];
  obstacles?: SwipableObstacle[];
  humans?: HumanNpc[];
  conversations?: NpcConversation[];
  catNpcs?: CatNpc[];
  dogs?: DogNpc[];
  collectibles?: Collectible[];
  dt: number;
  time: number;
}

const EMPTY_INPUT: PlayerInputState = {
  moveX: 0,
  jumpHeld: false,
  jumpPressed: false,
  burnPressed: false,
  slamHeld: false,
  pausePressed: false,
  meowPressed: false,
  swipePressed: false,
};

const MEOW_PHRASES = ["miyav!", "mrrp!", "miyaaav~"] as const;
const NPC_CAT_REPLIES = [
  "Mrrp! Çatıdan git!",
  "Miyav~",
  "Prrr... hoş geldin!",
  "Mrrp! Aşağıda köpek var!",
] as const;

const AFK_STAND_DURATION = 4.6;
const AFK_CYCLE_SEGMENTS: ReadonlyArray<{ behavior: CatIdleBehavior; duration: number }> = [
  { behavior: "stretch", duration: 2.5 },
  { behavior: "none", duration: 2.2 },
  { behavior: "pace", duration: 3.4 },
  { behavior: "sit", duration: 3.0 },
  { behavior: "groom", duration: 2.8 },
  { behavior: "none", duration: 2.0 },
  { behavior: "tailchase", duration: 2.6 },
  { behavior: "sleep", duration: 4.5 },
];
const AFK_CYCLE_TOTAL = AFK_CYCLE_SEGMENTS.reduce((sum, s) => sum + s.duration, 0);

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function aabbOverlaps(
  ax1: number,
  ay1: number,
  ax2: number,
  ay2: number,
  bx1: number,
  by1: number,
  bx2: number,
  by2: number,
): boolean {
  return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
}

function findSupportingPlatform(cat: CatEntity, platforms: Platform[]): Platform | null {
  let best: Platform | null = null;
  let bestDist = Infinity;
  for (const p of platforms) {
    if (p.broken) continue;
    if (Math.abs(cat.y - p.y) > 10) continue;
    if (cat.x >= p.x - 6 && cat.x <= p.x + p.width + 6) {
      const dist = Math.abs(cat.y - p.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = p;
      }
    }
  }
  return best;
}

function findNearestCat(
  cats: CatEntity[],
  x: number,
  y: number,
  maxAbsDy: number,
): { cat: CatEntity; dx: number; dy: number; absDx: number; absDy: number } | null {
  let best: { cat: CatEntity; dx: number; dy: number; absDx: number; absDy: number } | null = null;
  for (const cat of cats) {
    const dx = cat.x - x;
    const dy = cat.y - y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    if (absDy > maxAbsDy) continue;
    if (!best || absDx < best.absDx) {
      best = { cat, dx, dy, absDx, absDy };
    }
  }
  return best;
}

function createBonusKibble(id: string, x: number, y: number): Collectible {
  return {
    id,
    x,
    y,
    kind: "kibble",
    collected: false,
    bobOffset: 0,
  };
}

function resolveAfkCycleBehavior(idleTimer: number): {
  behavior: CatIdleBehavior;
  behaviorTimer: number;
} {
  // Cats naturally stay standing on all 4 paws when pausing; they only occasionally sit/stretch/groom after long AFK.
  if (idleTimer <= AFK_STAND_DURATION) {
    return { behavior: "none", behaviorTimer: idleTimer };
  }
  let elapsed = (idleTimer - AFK_STAND_DURATION) % AFK_CYCLE_TOTAL;
  for (const seg of AFK_CYCLE_SEGMENTS) {
    if (elapsed < seg.duration) {
      return { behavior: seg.behavior, behaviorTimer: elapsed };
    }
    elapsed -= seg.duration;
  }
  return { behavior: "none", behaviorTimer: 0 };
}

/**
 * Pure simulation step for the living Istanbul world:
 * - Cat meow & breed-powered paw swipe (crates + dogs)
 * - Autonomous fluid idle/AFK behavior & 2P co-op cat interaction
 * - Human NPC mood AI (angry, sad/smoking, happy chaser, curious, chatting)
 * - Overheard multi-line crowd conversations
 * - Friendly neighborhood cats meowing back
 * - Street dogs with patrol, chase, rooftop escape barking_below, bite damage & swipe stun
 */
export function stepLivingWorld(params: StepLivingWorldParams): LivingWorldEvents {
  const {
    cats,
    inputs,
    platforms,
    obstacles = [],
    humans = [],
    conversations = [],
    catNpcs = [],
    dogs = [],
    collectibles,
    dt,
    time,
  } = params;

  const events: LivingWorldEvents = {
    meowedCats: [],
    swipedCats: [],
    hitObstacles: [],
    brokenObstacles: [],
    repelledDogs: [],
    dogBitCats: [],
    dogBarkedIds: [],
    comfortedHumans: [],
    pettedCatIds: [],
    npcCatMeowed: [],
    spawnedCollectibles: [],
    activeConversation: null,
    captionHint: null,
    anyGameOver: false,
  };

  if (dt <= 0) {
    return events;
  }

  // Decay obstacle hit timers
  for (const obs of obstacles) {
    if (obs.hitTimer !== undefined && obs.hitTimer > 0) {
      obs.hitTimer = Math.max(0, obs.hitTimer - dt);
    }
  }

  const meowedCatIds = new Set<"p1" | "p2">();

  // ---------------------------------------------------------------------------
  // 1. Cat Meow & Paw Swipe Triggering
  // ---------------------------------------------------------------------------
  for (const cat of cats) {
    const input = inputs[cat.id] ?? EMPTY_INPUT;

    // Meow action
    if (input.meowPressed && cat.meowTimer <= 0.15) {
      cat.meowTimer = PHYSICS.meowDuration;
      const heavy = cat.weight >= PHYSICS.heavyBreakThreshold;
      const phraseIndex = Math.abs(Math.floor(time * 7 + cat.x * 0.13)) % MEOW_PHRASES.length;
      const text = heavy ? "mroow..." : MEOW_PHRASES[phraseIndex];
      cat.meowText = text;
      meowedCatIds.add(cat.id);
      events.meowedCats.push({
        catId: cat.id,
        x: cat.x,
        y: cat.y,
        text,
        heavy,
      });
    }

    // Paw Swipe action (breed-powered!)
    if (input.swipePressed && cat.swipeCooldown <= 0) {
      const power = getCoatSwipePower(cat.coatStyle);
      cat.swipePower = power;
      cat.swipeTimer = PHYSICS.swipeDuration;
      cat.swipeCooldown = PHYSICS.swipeCooldown;

      events.swipedCats.push({
        catId: cat.id,
        x: cat.x,
        y: cat.y,
        facing: cat.facing,
        power,
      });

      const reach = 36 + power * 10;
      const boxLeft = cat.facing === 1 ? cat.x - 10 : cat.x - reach;
      const boxRight = cat.facing === 1 ? cat.x + reach : cat.x + 10;
      const boxTop = cat.y - 52;
      const boxBottom = cat.y + 8;

      // Hit swipable obstacles
      for (const obs of obstacles) {
        if (obs.broken) continue;
        if (
          aabbOverlaps(
            boxLeft,
            boxTop,
            boxRight,
            boxBottom,
            obs.x,
            obs.y,
            obs.x + obs.width,
            obs.y + obs.height,
          )
        ) {
          obs.hp = Math.max(0, obs.hp - power);
          obs.hitTimer = 0.22;
          events.hitObstacles.push(obs);

          if (obs.hp <= 0) {
            obs.broken = true;
            let droppedKibble: Collectible | undefined;
            if (obs.dropKibble) {
              droppedKibble = createBonusKibble(
                `kibble-obs-${obs.id}`,
                obs.x + obs.width * 0.5,
                obs.y + obs.height - 16,
              );
              events.spawnedCollectibles.push(droppedKibble);
              collectibles?.push(droppedKibble);
            }
            events.brokenObstacles.push({
              obstacle: obs,
              byCatId: cat.id,
              droppedKibble,
            });
          }
        }
      }

      // Stun / repel street dogs within paw reach
      for (const dog of dogs) {
        const dogLeft = dog.x - 24;
        const dogRight = dog.x + 24;
        const dogTop = dog.y - 36;
        const dogBottom = dog.y + 4;
        if (aabbOverlaps(boxLeft, boxTop, boxRight, boxBottom, dogLeft, dogTop, dogRight, dogBottom)) {
          const stunDuration = 1.6 + power * 0.65;
          dog.state = "stunned";
          dog.stunnedTimer = stunDuration;
          dog.vx = cat.facing * (140 + power * 65);
          dog.facing = (cat.facing === 1 ? -1 : 1) as 1 | -1;
          events.repelledDogs.push({
            dog,
            byCatId: cat.id,
            stunDuration,
          });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Fluid Idle / AFK Autonomous Behavior + 2P Co-op Cat Interaction
  // ---------------------------------------------------------------------------
  const idleCats: CatEntity[] = [];
  for (const cat of cats) {
    const input = inputs[cat.id] ?? EMPTY_INPUT;
    const isInputIdle =
      Math.abs(input.moveX) < 0.08 &&
      !input.jumpPressed &&
      !input.burnPressed &&
      !input.swipePressed;

    if (cat.grounded && isInputIdle) {
      if (cat.idleTimer <= 0) {
        cat.afkHomeX = cat.x;
      }
      cat.idleTimer += dt;
      idleCats.push(cat);
    } else {
      cat.idleTimer = 0;
      cat.idleBehavior = "none";
      cat.idleBehaviorTimer = 0;
      cat.afkHomeX = cat.x;
    }
  }

  // Check co-op pair interaction first
  const coopInteracting = new Set<string>();
  if (cats.length >= 2) {
    const c0 = cats[0];
    const c1 = cats[1];
    const bothIdle =
      c0.grounded &&
      c1.grounded &&
      c0.idleTimer > 1.2 &&
      c1.idleTimer > 1.2 &&
      Math.abs(c0.x - c1.x) <= 78 &&
      Math.abs(c0.y - c1.y) <= 28;

    if (bothIdle) {
      coopInteracting.add(c0.id);
      coopInteracting.add(c1.id);
      if (c0.x <= c1.x) {
        c0.facing = 1;
        c1.facing = -1;
      } else {
        c0.facing = -1;
        c1.facing = 1;
      }
      const sharedIdle = Math.min(c0.idleTimer, c1.idleTimer) - 1.2;
      const phaseDuration = 2.6;
      const phaseIdx = Math.floor(sharedIdle / phaseDuration) % 2;
      const phaseTime = sharedIdle % phaseDuration;
      const behavior: CatIdleBehavior = phaseIdx === 0 ? "coop_boop" : "coop_groom";
      c0.idleBehavior = behavior;
      c1.idleBehavior = behavior;
      c0.idleBehaviorTimer = phaseTime;
      c1.idleBehaviorTimer = phaseTime;
    }
  }

  // Single-cat AFK progression & safe pacing
  for (const cat of idleCats) {
    if (coopInteracting.has(cat.id)) continue;
    const { behavior, behaviorTimer } = resolveAfkCycleBehavior(cat.idleTimer);
    cat.idleBehavior = behavior;
    cat.idleBehaviorTimer = behaviorTimer;

    if (behavior === "pace") {
      const support = findSupportingPlatform(cat, platforms);
      if (support) {
        const edgeMargin = 28;
        const platMinX = support.x + edgeMargin;
        const platMaxX = support.x + support.width - edgeMargin;
        if (platMaxX > platMinX + 4) {
          let safeMinX = Math.max(platMinX, cat.afkHomeX - 68);
          let safeMaxX = Math.min(platMaxX, cat.afkHomeX + 68);

          // Stop short of any intact blocking obstacle on the same surface
          for (const obs of obstacles) {
            if (obs.broken || obs.blocksPassage === false) continue;
            if (cat.y <= obs.y + 4 || cat.y - 36 >= obs.y + obs.height) continue;
            if (obs.x >= cat.x && obs.x - 24 < safeMaxX) {
              safeMaxX = Math.max(safeMinX, obs.x - 24);
            } else if (obs.x + obs.width <= cat.x && obs.x + obs.width + 24 > safeMinX) {
              safeMinX = Math.min(safeMaxX, obs.x + obs.width + 24);
            }
          }

          if (safeMaxX > safeMinX + 2) {
            const paceSpeed = 46;
            let nextX = cat.x + cat.facing * paceSpeed * dt;
            if (nextX >= safeMaxX) {
              nextX = safeMaxX;
              cat.facing = -1;
            } else if (nextX <= safeMinX) {
              nextX = safeMinX;
              cat.facing = 1;
            }
            cat.x = nextX;
          }
        } else {
          // Narrow platform: clamp safely inside bounds and stay put
          cat.x = Math.max(support.x + 8, Math.min(support.x + support.width - 8, cat.x));
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Human NPC AI & Moods
  // ---------------------------------------------------------------------------
  const humansById = new Map<string, HumanNpc>();
  for (const human of humans) {
    humansById.set(human.id, human);

    if (human.speechTimer !== undefined && human.speechTimer > 0) {
      human.speechTimer = Math.max(0, human.speechTimer - dt);
      if (human.speechTimer <= 0) {
        human.speechText = undefined;
      }
    }
    if (human.stateTimer !== undefined && human.stateTimer > 0) {
      human.stateTimer = Math.max(0, human.stateTimer - dt);
    }

    const patrolMinX = human.patrolMinX ?? human.homeX - 160;
    const patrolMaxX = human.patrolMaxX ?? human.homeX + 160;

    switch (human.mood) {
      case "angry": {
        const near = findNearestCat(cats, human.x, human.y, 56);
        if (near && near.absDx <= 140 && meowedCatIds.has(near.cat.id)) {
          human.comfortProgress = (human.comfortProgress ?? 0) + 1;
          human.facing = near.dx >= 0 ? 1 : -1;
          if (human.comfortProgress >= 2) {
            human.comforted = true;
            human.state = "comforted";
            human.speechText = "Eh, tatlısın da...";
            human.speechTimer = 2.8;
          }
        } else if (
          near &&
          near.absDx < 58 &&
          !human.comforted &&
          (human.speechTimer ?? 0) <= 0
        ) {
          human.facing = near.dx >= 0 ? 1 : -1;
          human.state = "steaming";
          human.speechText = "Hışt! Çekil bakayım!";
          human.speechTimer = 2.2;
        }
        if (!human.comforted) {
          human.state = "steaming";
        }
        break;
      }

      case "sad": {
        if (human.comforted) {
          human.state = "comforted";
          break;
        }
        const near = findNearestCat(cats, human.x, human.y, 56);
        const catCloseOrMeowing =
          near !== null &&
          (near.absDx <= 70 || (near.absDx <= 120 && near.cat.meowTimer > 0));

        if (catCloseOrMeowing && near) {
          human.state = "petting";
          human.facing = near.dx >= 0 ? 1 : -1;
          near.cat.pettedTimer = Math.max(near.cat.pettedTimer, 1.4);
          if (!events.pettedCatIds.includes(near.cat.id)) {
            events.pettedCatIds.push(near.cat.id);
          }
          human.comfortProgress = (human.comfortProgress ?? 0) + dt;
          if (human.comfortProgress >= 1.4) {
            human.comforted = true;
            human.state = "comforted";
            human.speechText = "Sağ ol küçük dost... biraz olsun hafifledim.";
            human.speechTimer = 4.2;

            let droppedKibble: Collectible | undefined;
            if (!human.rewardDropped) {
              human.rewardDropped = true;
              droppedKibble = createBonusKibble(
                `kibble-human-${human.id}`,
                human.x + human.facing * 26,
                human.y - 16,
              );
              events.spawnedCollectibles.push(droppedKibble);
              collectibles?.push(droppedKibble);
            }
            events.comfortedHumans.push({
              human,
              byCatId: near.cat.id,
              droppedKibble,
            });
          }
        } else {
          human.state = "smoking";
        }
        break;
      }

      case "happy": {
        const near = findNearestCat(cats, human.x, human.y, 48);
        if (human.state === "tired") {
          if ((human.stateTimer ?? 0) <= 0) {
            human.state = "idle";
          }
        } else if (human.state === "petting") {
          if (near && near.absDx <= 56 && (human.stateTimer ?? 0) > 0) {
            near.cat.pettedTimer = Math.max(near.cat.pettedTimer, 1.5);
          } else {
            human.state = "idle";
          }
        } else if (human.state === "chasing_pet") {
          if (near && near.absDx < 36) {
            human.state = "petting";
            human.stateTimer = 1.8;
            human.facing = near.dx >= 0 ? 1 : -1;
            near.cat.pettedTimer = Math.max(near.cat.pettedTimer, 1.5);
            human.speechText = "Ay ne yumuşaksın!";
            human.speechTimer = 2.6;
            if (!events.pettedCatIds.includes(near.cat.id)) {
              events.pettedCatIds.push(near.cat.id);
            }
          } else if (!near || near.absDx > 290 || (human.stateTimer ?? 0) <= 0) {
            human.state = "tired";
            human.stateTimer = 2.5;
            human.speechText = "Puf... ne hızlıymış!";
            human.speechTimer = 2.4;
          } else {
            const dir: 1 | -1 = near.dx >= 0 ? 1 : -1;
            human.facing = dir;
            const chaseSpeed = 148;
            human.x = Math.max(patrolMinX, Math.min(patrolMaxX, human.x + dir * chaseSpeed * dt));
          }
        } else if (near && near.absDx <= 220) {
          human.state = "chasing_pet";
          human.stateTimer = 4.0;
          human.facing = near.dx >= 0 ? 1 : -1;
          human.speechText = "Pisi pisi! Gel buraya!";
          human.speechTimer = 2.4;
        }
        break;
      }

      case "curious": {
        const near = findNearestCat(cats, human.x, human.y, 48);
        if (human.state === "petting") {
          if (near && near.absDx <= 56 && (human.stateTimer ?? 0) > 0) {
            near.cat.pettedTimer = Math.max(near.cat.pettedTimer, 1.5);
          } else {
            human.state = "idle";
          }
        } else if (human.state === "approaching") {
          if (!near || near.absDx > 260 || near.cat.idleTimer <= 0.2) {
            human.state = "idle";
          } else if (near.absDx < 38) {
            human.state = "petting";
            human.stateTimer = 2.0;
            human.facing = near.dx >= 0 ? 1 : -1;
            near.cat.pettedTimer = Math.max(near.cat.pettedTimer, 1.5);
            human.speechText = "Ne tatlı kedisin...";
            human.speechTimer = 2.4;
            if (!events.pettedCatIds.includes(near.cat.id)) {
              events.pettedCatIds.push(near.cat.id);
            }
          } else {
            const dir: 1 | -1 = near.dx >= 0 ? 1 : -1;
            human.facing = dir;
            const walkSpeed = 82;
            human.x = Math.max(patrolMinX, Math.min(patrolMaxX, human.x + dir * walkSpeed * dt));
          }
        } else if (near && near.absDx <= 230 && near.cat.idleTimer > 1.5) {
          human.state = "approaching";
          human.facing = near.dx >= 0 ? 1 : -1;
          human.speechText = "Aaa kedi!";
          human.speechTimer = 2.0;
        }
        break;
      }

      case "chatting": {
        human.state = "chatting";
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Human Crowd Conversations (Overheard Backstory)
  // ---------------------------------------------------------------------------
  for (const conv of conversations) {
    if (conv.lines.length === 0 || conv.completed) continue;

    const catInRange = cats.some((cat) => {
      if (conv.triggerY !== undefined) {
        return Math.hypot(cat.x - conv.triggerX, cat.y - conv.triggerY) <= conv.radius;
      }
      return Math.abs(cat.x - conv.triggerX) <= conv.radius;
    });

    if (!catInRange) {
      conv.active = false;
      continue;
    }

    if (!conv.active) {
      conv.active = true;
      conv.currentIndex = conv.currentIndex ?? 0;
      conv.lineTimer = conv.lineTimer ?? 0;
    }

    let idx = conv.currentIndex ?? 0;
    let timer = (conv.lineTimer ?? 0) + dt;

    while (idx < conv.lines.length && timer >= conv.lines[idx].durationSec) {
      timer -= conv.lines[idx].durationSec;
      idx += 1;
    }

    if (idx >= conv.lines.length) {
      conv.currentIndex = conv.lines.length;
      conv.lineTimer = 0;
      conv.active = false;
      conv.completed = true;
      continue;
    }

    conv.currentIndex = idx;
    conv.lineTimer = timer;

    const line = conv.lines[idx];
    if (line.speakerId) {
      const speaker = humansById.get(line.speakerId);
      if (speaker) {
        speaker.speechText = line.text;
        speaker.speechTimer = Math.max(0.25, line.durationSec - timer);
      }
    }

    if (!events.activeConversation) {
      events.activeConversation = {
        conversationId: conv.id,
        speakerName: line.speakerName,
        speakerId: line.speakerId,
        text: line.text,
        lineIndex: idx,
        totalLines: conv.lines.length,
      };
      events.captionHint = `${line.speakerName}: "${line.text}"`;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Neighborhood Cats
  // ---------------------------------------------------------------------------
  for (const npc of catNpcs) {
    npc.animTime = (npc.animTime ?? 0) + dt;
    if (npc.meowTimer !== undefined && npc.meowTimer > 0) {
      npc.meowTimer = Math.max(0, npc.meowTimer - dt);
      if (npc.meowTimer <= 0) {
        npc.speechText = undefined;
      }
    }

    for (const meowEv of events.meowedCats) {
      if (Math.hypot(meowEv.x - npc.x, meowEv.y - npc.y) <= 200) {
        npc.facing = meowEv.x >= npc.x ? 1 : -1;
        npc.meowTimer = 1.3;
        const idx = (hashId(npc.id) + Math.floor(time)) % NPC_CAT_REPLIES.length;
        const reply = NPC_CAT_REPLIES[idx];
        npc.speechText = reply;
        events.npcCatMeowed.push({ catNpc: npc, text: reply });
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Street Dogs (Patrol, Chase, Rooftop Escape barking_below, Bite, Stun)
  // ---------------------------------------------------------------------------
  for (const dog of dogs) {
    if (dog.barkTimer !== undefined && dog.barkTimer > 0) {
      dog.barkTimer = Math.max(0, dog.barkTimer - dt);
    }
    if (dog.stateTimer !== undefined && dog.stateTimer > 0) {
      dog.stateTimer = Math.max(0, dog.stateTimer - dt);
    }

    const chaseMinX = dog.patrolMinX - 80;
    const chaseMaxX = dog.patrolMaxX + 80;

    // Stunned by cat paw swipe
    if (dog.state === "stunned" || (dog.stunnedTimer ?? 0) > 0) {
      dog.stunnedTimer = Math.max(0, (dog.stunnedTimer ?? 0) - dt);
      dog.x = Math.max(chaseMinX, Math.min(chaseMaxX, dog.x + dog.vx * dt));
      dog.vx *= Math.max(0, 1 - 6.5 * dt);
      if (dog.stunnedTimer <= 0) {
        dog.state = "patrol";
        dog.vx = 0;
      }
      continue;
    }

    // Brief post-bite alert cooldown to prevent stun-lock
    if (dog.state === "alert" && (dog.stateTimer ?? 0) > 0) {
      dog.vx = 0;
      continue;
    }

    // Check for street-level cat within chase range (280px horizontally, <55px vertically)
    const streetTarget = findNearestCat(cats, dog.x, dog.y, 54.99);
    if (streetTarget && streetTarget.absDx <= 280) {
      const wasChasing = dog.state === "chasing";
      dog.state = "chasing";
      if (!wasChasing || (dog.barkTimer ?? 0) <= 0) {
        dog.barkTimer = 0.85;
        events.dogBarkedIds.push(dog.id);
      }

      const dir: 1 | -1 = streetTarget.dx >= 0 ? 1 : -1;
      dog.facing = dir;
      dog.vx = dir * 235;
      dog.x = Math.max(chaseMinX, Math.min(chaseMaxX, dog.x + dog.vx * dt));

      // Check bite collision
      for (const cat of cats) {
        if (Math.abs(cat.x - dog.x) <= 28 && Math.abs(cat.y - dog.y) <= 34) {
          const result = damageCat(cat, 1);
          if (result.damaged) {
            cat.vy = -280;
            cat.vx = dog.facing * 220;
            cat.grounded = false;
            dog.state = "alert";
            dog.stateTimer = 0.9;
            dog.vx = 0;
            if (result.gameOver) {
              events.anyGameOver = true;
            }
            events.dogBitCats.push({
              dog,
              cat,
              damaged: true,
              gameOver: result.gameOver,
            });
            break;
          }
        }
      }
      continue;
    }

    // Check Optional Rooftop Escape: cat safely elevated above the dog (<190px horizontally, >68px above)
    let roofCat: CatEntity | null = null;
    let bestRoofDx = Infinity;
    for (const cat of cats) {
      const absDx = Math.abs(cat.x - dog.x);
      if (absDx < 190 && cat.y < dog.y - 68 && absDx < bestRoofDx) {
        bestRoofDx = absDx;
        roofCat = cat;
      }
    }

    if (roofCat) {
      const wasBarking = dog.state === "barking_below";
      dog.state = "barking_below";
      dog.facing = roofCat.x >= dog.x ? 1 : -1;
      dog.vx = 0;
      if (!wasBarking || (dog.barkTimer ?? 0) <= 0) {
        dog.barkTimer = 1.0;
        events.dogBarkedIds.push(dog.id);
      }
      continue;
    }

    // Default patrol between [patrolMinX, patrolMaxX]
    dog.state = "patrol";
    if (dog.patrolMaxX > dog.patrolMinX + 4) {
      const patrolSpeed = 72;
      dog.vx = dog.facing * patrolSpeed;
      dog.x += dog.vx * dt;
      if (dog.x >= dog.patrolMaxX) {
        dog.x = dog.patrolMaxX;
        dog.facing = -1;
      } else if (dog.x <= dog.patrolMinX) {
        dog.x = dog.patrolMinX;
        dog.facing = 1;
      }
    } else {
      dog.vx = 0;
    }
  }

  return events;
}
