export type WeightTier = "light" | "normal" | "heavy";

export type CatAnimState = "idle" | "run" | "jump" | "fall" | "slam";

export type CoatStyle = "tuxedo" | "calico-mono" | "tabby" | "van";

export type GameMode = "story" | "endless";

export type PlatformKind = "roof" | "fragile" | "bridge" | "ledge" | "awning" | "lift";

export type CollectibleKind = "kibble" | "can";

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
}

export interface PlayerInputState {
  moveX: number; // -1..1
  jumpHeld: boolean;
  jumpPressed: boolean;
  burnPressed: boolean;
  slamHeld: boolean;
  pausePressed: boolean;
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
}

export interface RuntimeStats {
  treats: number;
  cans: number;
  score: number;
  bestScore: number;
  brokenSkylights: number;
  chapterId: string;
  checkpointId: string | null;
}
