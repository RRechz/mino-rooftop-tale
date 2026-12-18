export type WeightTier = "light" | "normal" | "heavy";

export type CatAnimState = "idle" | "run" | "jump" | "fall" | "slam";

export type CatIdleBehavior =
  | "none"
  | "sit"
  | "groom"
  | "stretch"
  | "sleep"
  | "tailchase"
  | "pace"
  | "coop_boop"
  | "coop_groom";

export type CoatStyle = "tuxedo" | "calico-mono" | "tabby" | "van";

export type GameMode = "story" | "endless";

export type PlatformKind =
  | "roof"
  | "fragile"
  | "bridge"
  | "ledge"
  | "awning"
  | "lift"
  | "street"
  | "interior_floor";

export type CollectibleKind = "kibble" | "can";

export type InteriorTheme =
  | "apartment"
  | "bakery"
  | "stairwell"
  | "greenhouse"
  | "workshop"
  | "teahouse";

export interface InteriorZone {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  theme: InteriorTheme;
  label?: string;
  hasLamp?: boolean;
  hasBookshelf?: boolean;
  hasWindow?: boolean;
}

export type SwipableObstacleKind = "crate" | "box" | "shutter" | "grate" | "trashbin";

export interface SwipableObstacle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: SwipableObstacleKind;
  hp: number;
  maxHp: number;
  broken?: boolean;
  hitTimer?: number;
  blocksPassage?: boolean;
  dropKibble?: boolean;
}

export type HumanMood = "angry" | "sad" | "happy" | "curious" | "chatting";

export type HumanState =
  | "idle"
  | "steaming"
  | "smoking"
  | "chasing_pet"
  | "approaching"
  | "petting"
  | "comforted"
  | "chatting"
  | "tired";

export interface HumanNpc {
  id: string;
  name?: string;
  x: number;
  y: number;
  homeX: number;
  patrolMinX?: number;
  patrolMaxX?: number;
  facing: 1 | -1;
  mood: HumanMood;
  state: HumanState;
  stateTimer?: number;
  comforted?: boolean;
  comfortProgress?: number;
  speechText?: string;
  speechTimer?: number;
  rewardDropped?: boolean;
  seated?: boolean;
}

export interface NpcConversationLine {
  speakerName: string;
  speakerId?: string;
  text: string;
  durationSec: number;
}

export interface NpcConversation {
  id: string;
  triggerX: number;
  triggerY?: number;
  radius: number;
  lines: NpcConversationLine[];
  currentIndex?: number;
  lineTimer?: number;
  active?: boolean;
  completed?: boolean;
}

export interface CatNpc {
  id: string;
  name: string;
  coatStyle: CoatStyle;
  x: number;
  y: number;
  facing: 1 | -1;
  meowTimer?: number;
  speechText?: string;
  animTime?: number;
  resting?: boolean;
}

export type DogState =
  | "sleeping"
  | "patrol"
  | "alert"
  | "chasing"
  | "barking_below"
  | "stunned";

export interface DogNpc {
  id: string;
  name?: string;
  x: number;
  y: number;
  homeX: number;
  patrolMinX: number;
  patrolMaxX: number;
  vx: number;
  facing: 1 | -1;
  state: DogState;
  stateTimer?: number;
  barkTimer?: number;
  stunnedTimer?: number;
}

export interface LiftConfig {
  restY: number;
  loweredY: number;
  triggerWeight: number;
  linkedPlatformId?: string;
  currentOffset?: number;
}

export interface WindZone {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  forceX: number;
  forceY: number;
}

export interface Platform {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: PlatformKind;
  broken?: boolean;
  breakTimer?: number;
  hasRailing?: boolean;
  signText?: string;
  hasWaterTower?: boolean;
  windowRows?: number;
  windowCols?: number;
  liftConfig?: LiftConfig;
  bounceFactor?: number;
  bounceCompression?: number;
}

export interface Collectible {
  id: string;
  x: number;
  y: number;
  kind: CollectibleKind;
  collected: boolean;
  bobOffset: number;
}

export interface Checkpoint {
  id: string;
  x: number;
  y: number;
  activated: boolean;
  label: string;
}

export interface StoryBeat {
  id: string;
  triggerX: number;
  text: string;
  durationSec: number;
  triggered: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  life: number;
  maxLife: number;
  emphasis?: "normal" | "accent" | "heal";
}

export interface CatEntity {
  id: "p1" | "p2";
  name: string;
  coatStyle: CoatStyle;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  weight: number; // 0..100
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  burnCooldown: number;
  burnTimer: number;
  slamming: boolean;
  squashX: number;
  squashY: number;
  animTime: number;
  animState: CatAnimState;
  // 9 Lives & plump weight-loss healing
  lives: number;
  maxLives: number;
  fatBurnHealProgress: number; // 0..30 plump weight shed converts to +1 life
  invulnTimer: number;
  healFlashTimer: number;
  // Expressive idle / AFK & co-op social behaviors
  idleTimer: number;
  idleBehavior: CatIdleBehavior;
  idleBehaviorTimer: number;
  afkHomeX: number;
  // Meow, paw swipe & petting states
  meowTimer: number;
  meowText?: string;
  swipeTimer: number;
  swipeCooldown: number;
  swipePower: number;
  pettedTimer: number;
  // Agile wall-slide & wall-kick (light/normal weight cats)
  wallSlideDir?: -1 | 0 | 1;
  wallCoyoteTimer?: number;
}

export interface PlayerInputState {
  moveX: number; // -1..1
  jumpHeld: boolean;
  jumpPressed: boolean;
  burnPressed: boolean;
  slamHeld: boolean;
  pausePressed: boolean;
  meowPressed?: boolean;
  swipePressed?: boolean;
}

export interface ChapterDefinition {
  id: string;
  index: number;
  code: string;
  title: string;
  subtitle: string;
  spawnX: number;
  spawnY: number;
  goalX: number;
  goalY: number;
  platforms: Platform[];
  collectibles: Collectible[];
  checkpoints: Checkpoint[];
  storyBeats: StoryBeat[];
  windZones?: WindZone[];
  interiors?: InteriorZone[];
  obstacles?: SwipableObstacle[];
  humans?: HumanNpc[];
  conversations?: NpcConversation[];
  catNpcs?: CatNpc[];
  dogs?: DogNpc[];
}

export interface RuntimeStats {
  treats: number;
  cans: number;
  score: number;
  bestScore: number;
  brokenSkylights: number;
  chapterId: string;
  checkpointId: string | null;
  lives?: number;
  maxLives?: number;
  healProgress?: number;
  comfortedHumans?: number;
  brokenObstacles?: number;
}
