import { SoundEngine } from "./audio";
import { InputManager } from "./input";
import { PALETTE } from "./palette";
import {
  createCat,
  damageCat,
  getCoatSwipePower,
  getScoreMultiplier,
  PHYSICS,
  stepCatPhysics,
  stepCounterweightLifts,
  stepPlatformTimers,
} from "./physics";
import { GameRenderer } from "./renderer";
import type {
  CatEntity,
  CatNpc,
  ChapterDefinition,
  Checkpoint,
  CoatStyle,
  Collectible,
  DogNpc,
  FloatingCallout,
  GameMode,
  HumanNpc,
  InteriorZone,
  NpcConversation,
  Particle,
  Platform,
  RuntimeStats,
  StoryBeat,
  SwipableObstacle,
  WindZone,
} from "./types";
import { stepLivingWorld } from "./worldSim";
import { STORY_ARC, createChapter1, generateEndlessSegment } from "../story/chapters";
import { RemoteCatInterpolator, type CoopPacket } from "../net/protocol";
import type { CoopCatSnapshot, MultiplayerTransport } from "../net/transport";

export type ChapterLoader = (chapterId: string) => ChapterDefinition;

export interface MinoGameEngineOptions {
  chapterLoader?: ChapterLoader;
  coatStyle?: CoatStyle;
}

export interface StartGameOptions {
  coop?: boolean;
  chapterId?: string;
  coatStyle?: CoatStyle;
  chapterLoader?: ChapterLoader;
  resumeFrom?: {
    checkpointId: string | null;
    weight: number;
    treats: number;
    score: number;
  };
}

export interface LoreEntry {
  id: string;
  chapterId: string;
  title: string;
  text: string;
}

export interface GameHudUpdate {
  weight: number;
  treats: number;
  score: number;
  chapterLabel: string;
  coopActive: boolean;
  lives: number;
  maxLives: number;
  healProgress: number;
  coatStyle: CoatStyle;
  chapterProgress: number | null; // 0..100 in story mode, null in endless
  combo: number;
}

export interface GameCallbacks {
  onHudUpdate: (hud: GameHudUpdate) => void;
  onCaption: (text: string | null) => void;
  onPauseRequest: () => void;
  onCheckpointReached: (stats: RuntimeStats, cats: CatEntity[]) => void;
  onChapterCompleted: (stats: RuntimeStats) => void;
  onGameOver?: (stats: RuntimeStats) => void;
  onLoreDiscovered?: (entry: LoreEntry) => void;
}

const FIXED_DT = 1 / 120;

export class MinoGameEngine {
  private readonly renderer: GameRenderer;
  public readonly sound = new SoundEngine();
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private elapsed = 0;
  private running = false;
  private paused = false;

  private mode: GameMode = "story";
  private coopEnabled = false;
  private coopTransport: MultiplayerTransport | null = null;
  private readonly remoteInterpolator = new RemoteCatInterpolator();
  private netSyncAccum = 0;

  private chapterLoader: ChapterLoader;
  private activeCoatStyle: CoatStyle;
  private chapter: ChapterDefinition = createChapter1();
  private platforms: Platform[] = [];
  private windZones: WindZone[] = [];
  private interiors: InteriorZone[] = [];
  private obstacles: SwipableObstacle[] = [];
  private humans: HumanNpc[] = [];
  private conversations: NpcConversation[] = [];
  private catNpcs: CatNpc[] = [];
  private dogs: DogNpc[] = [];
  private collectibles: Collectible[] = [];
  private checkpoints: Checkpoint[] = [];
  private storyBeats: StoryBeat[] = [];
  private cats: CatEntity[] = [];
  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private stepTimers: Record<"p1" | "p2", number> = { p1: 0.08, p2: 0.08 };
  private justAteTimers: Record<"p1" | "p2", number> = { p1: 0, p2: 0 };
  private purrCooldown = 0;
  private hitStopTimer = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private lastConvCaptionKey = "";
  private lastHudKey = "";
  private gameOverTriggered = false;

  private cameraX = 0;
  private cameraY = 0;
  private shakeTimer = 0;
  private shakeMagnitude = 0;
  private captionTimer = 0;
  private endlessNextX = 0;
  private endlessSeed = 1;
  private goalReached = false;

  private stats: RuntimeStats = {
    treats: 0,
    cans: 0,
    score: 0,
    bestScore: 0,
    brokenSkylights: 0,
    chapterId: "ch1-silent-rooftops",
    checkpointId: null,
    lives: PHYSICS.maxLives,
    maxLives: PHYSICS.maxLives,
    healProgress: 0,
    comfortedHumans: 0,
    brokenObstacles: 0,
  };

  constructor(
    canvas: HTMLCanvasElement,
    private readonly input: InputManager,
    private readonly callbacks: GameCallbacks,
    options?: MinoGameEngineOptions,
  ) {
    this.chapterLoader = options?.chapterLoader ?? (() => createChapter1());
    this.activeCoatStyle = options?.coatStyle ?? "tuxedo";
    this.renderer = new GameRenderer(canvas);
    this.renderer.resize();
    window.addEventListener("resize", this.handleResize);
    // Render serene title backdrop immediately
    this.prepareWorld("story", false, undefined, this.activeCoatStyle);
    this.renderOnce();
  }

  public destroy(): void {
    this.stop();
    window.removeEventListener("resize", this.handleResize);
  }

  private handleResize = (): void => {
    this.renderer.resize();
    this.renderOnce();
  };

  public getStats(): RuntimeStats {
    return { ...this.stats };
  }

  public getCats(): CatEntity[] {
    return this.cats;
  }

  public getMode(): GameMode {
    return this.mode;
  }

  public getChapterId(): string {
    return this.mode === "story" ? this.chapter.id : "endless";
  }

  public getChapterDefinition(): ChapterDefinition {
    return this.chapter;
  }

  public getCoatStyle(): CoatStyle {
    return this.activeCoatStyle;
  }

  public setCoatStyle(coat: CoatStyle): void {
    this.activeCoatStyle = coat;
    const p1 = this.cats.find((c) => c.id === "p1");
    if (p1) {
      p1.coatStyle = coat;
      p1.swipePower = getCoatSwipePower(coat);
    }
    const p2 = this.cats.find((c) => c.id === "p2");
    if (p2) {
      const p2Coat = this.getPartnerCoat(coat);
      p2.coatStyle = p2Coat;
      p2.swipePower = getCoatSwipePower(p2Coat);
    }
    if (!this.running || this.paused) {
      this.renderOnce();
    }
  }

  public setChapterLoader(loader: ChapterLoader): void {
    this.chapterLoader = loader;
  }

  public getNextChapterLabel(): string | null {
    if (this.mode !== "story") return null;
    const idx = STORY_ARC.findIndex((c) => c.id === this.chapter.id);
    if (idx < 0 || idx + 1 >= STORY_ARC.length) return null;
    const next = STORY_ARC[idx + 1];
    return `${next.code} · ${next.title}`;
  }

  public previewChapter(chapterId: string): void {
    if (this.running) return;
    this.prepareWorld("story", false, undefined, this.activeCoatStyle, chapterId, true);
    this.renderOnce();
  }

  public isCoopEnabled(): boolean {
    return this.coopEnabled;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setBestScore(bestScore: number): void {
    this.stats.bestScore = Math.max(this.stats.bestScore, bestScore);
  }

  public attachTransport(transport: MultiplayerTransport | null): void {
    this.coopTransport = transport;
    this.remoteInterpolator.reset();
    if (transport) {
      transport.onRemoteSnapshot((snapshot) => this.handleRemoteSnapshot(snapshot));
      transport.onPacket?.((packet) => this.handleRemotePacket(packet));
    }
  }

  public sendChapterSync(): void {
    if (!this.coopTransport || this.mode !== "story") return;
    this.coopTransport.sendPacket?.({
      type: "chapter_sync",
      chapterId: this.chapter.id,
      checkpointId: this.stats.checkpointId,
    });
  }

  public startNew(mode: GameMode, options?: StartGameOptions): void {
    if (options?.chapterLoader) {
      this.chapterLoader = options.chapterLoader;
    }
    if (options?.coatStyle) {
      this.activeCoatStyle = options.coatStyle;
    }
    this.prepareWorld(
      mode,
      Boolean(options?.coop),
      options?.resumeFrom,
      this.activeCoatStyle,
      options?.chapterId,
      false,
    );
    this.running = true;
    this.paused = false;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this.lastHudKey = "";
    this.pushHud(true);
    if (this.rafId === null) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastTimestamp = performance.now();
    }
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loadChapterSafe(chapterId: string): ChapterDefinition {
    try {
      const loaded = this.chapterLoader(chapterId);
      if (loaded && Array.isArray(loaded.platforms) && loaded.platforms.length > 0) {
        return loaded;
      }
    } catch {
      // Fall back to Chapter 1 if custom loader fails
    }
    return createChapter1();
  }

  private getPartnerCoat(primaryCoat: CoatStyle): CoatStyle {
    return primaryCoat === "calico-mono" ? "tuxedo" : "calico-mono";
  }

  private prepareWorld(
    mode: GameMode,
    coop: boolean,
    resumeFrom?: {
      checkpointId: string | null;
      weight: number;
      treats: number;
      score: number;
    },
    coatStyle?: CoatStyle,
    chapterId?: string,
    suppressChapterSyncBroadcast = false,
  ): void {
    this.mode = mode;
    this.coopEnabled = coop;
    this.goalReached = false;
    this.gameOverTriggered = false;
    this.particles = [];
    this.callouts = [];
    this.hitStopTimer = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.captionTimer = 0;
    this.purrCooldown = 0;
    this.lastConvCaptionKey = "";
    this.stepTimers = { p1: 0.08, p2: 0.08 };
    this.remoteInterpolator.reset();
    this.callbacks.onCaption(null);

    const p1Coat = coatStyle ?? this.activeCoatStyle;
    const p2Coat = this.getPartnerCoat(p1Coat);

    if (mode === "story") {
      const targetChapterId = chapterId ?? STORY_ARC[0]?.id ?? "ch1-silent-rooftops";
      this.chapter = this.loadChapterSafe(targetChapterId);
      this.platforms = this.chapter.platforms.map((p) => ({
        ...p,
        liftConfig: p.liftConfig ? { ...p.liftConfig } : undefined,
      }));
      this.windZones = (this.chapter.windZones ?? []).map((z) => ({ ...z }));
      this.interiors = (this.chapter.interiors ?? []).map((z) => ({ ...z }));
      this.obstacles = (this.chapter.obstacles ?? []).map((o) => ({ ...o }));
      this.humans = (this.chapter.humans ?? []).map((h) => ({ ...h }));
      this.conversations = (this.chapter.conversations ?? []).map((c) => ({
        ...c,
        lines: c.lines.map((l) => ({ ...l })),
      }));
      this.catNpcs = (this.chapter.catNpcs ?? []).map((c) => ({ ...c }));
      this.dogs = (this.chapter.dogs ?? []).map((d) => ({ ...d }));
      this.collectibles = this.chapter.collectibles.map((c) => ({ ...c }));
      this.checkpoints = this.chapter.checkpoints.map((cp) => ({ ...cp }));
      this.storyBeats = this.chapter.storyBeats.map((b) => ({ ...b }));

      let spawnX = this.chapter.spawnX;
      let spawnY = this.chapter.spawnY;
      if (resumeFrom?.checkpointId) {
        const cp = this.checkpoints.find((c) => c.id === resumeFrom.checkpointId);
        if (cp) {
          cp.activated = true;
          spawnX = cp.x + 24;
          spawnY = cp.y;
          // Mark earlier story beats as already seen
          for (const b of this.storyBeats) {
            if (b.triggerX < spawnX - 100) b.triggered = true;
          }
        }
      }

      const startWeight = resumeFrom?.weight ?? 24;
      this.cats = [createCat("p1", "Mino", spawnX, spawnY, startWeight, p1Coat)];
      if (coop) {
        this.cats.push(createCat("p2", "Sora", spawnX - 52, spawnY, startWeight, p2Coat));
      }

      this.stats = {
        treats: resumeFrom?.treats ?? 0,
        cans: 0,
        score: resumeFrom?.score ?? 0,
        bestScore: this.stats.bestScore,
        brokenSkylights: 0,
        chapterId: this.chapter.id,
        checkpointId: resumeFrom?.checkpointId ?? null,
        lives: PHYSICS.maxLives,
        maxLives: PHYSICS.maxLives,
        healProgress: 0,
        comfortedHumans: 0,
        brokenObstacles: 0,
      };
      this.cameraX = Math.max(-120, spawnX - window.innerWidth * 0.28);
      this.cameraY = Math.max(-160, Math.min(180, spawnY - 410));

      if (this.coopTransport && !suppressChapterSyncBroadcast) {
        this.sendChapterSync();
      }
    } else {
      // Endless rooftops
      this.platforms = [
        { id: "end-start", x: -120, y: 410, width: 460, height: 480, kind: "roof", hasRailing: true, signText: "MINO" },
      ];
      this.windZones = [];
      this.interiors = [];
      this.obstacles = [];
      this.humans = [];
      this.conversations = [];
      this.catNpcs = [];
      this.dogs = [];
      this.collectibles = [
        { id: "end-init-1", x: 180, y: 365, kind: "kibble", collected: false, bobOffset: 0.2 },
        { id: "end-init-2", x: 250, y: 365, kind: "kibble", collected: false, bobOffset: 0.8 },
      ];
      this.checkpoints = [];
      this.storyBeats = [];
      this.endlessNextX = 340;
      this.endlessSeed = 1;
      this.extendEndlessWorld();

      this.cats = [createCat("p1", "Mino", 50, 410, 22, p1Coat)];
      if (coop) {
        this.cats.push(createCat("p2", "Sora", -4, 410, 22, p2Coat));
      }
      this.stats = {
        treats: 0,
        cans: 0,
        score: 0,
        bestScore: this.stats.bestScore,
        brokenSkylights: 0,
        chapterId: "endless",
        checkpointId: null,
        lives: PHYSICS.maxLives,
        maxLives: PHYSICS.maxLives,
        healProgress: 0,
        comfortedHumans: 0,
        brokenObstacles: 0,
      };
      this.cameraX = -90;
      this.cameraY = 0;
    }
  }

  private extendEndlessWorld(): void {
    const seg = generateEndlessSegment(this.endlessNextX, this.endlessSeed);
    this.platforms.push(...seg.platforms);
    this.collectibles.push(...seg.collectibles);
    this.obstacles.push(...seg.obstacles);
    this.catNpcs.push(...seg.catNpcs);
    this.dogs.push(...seg.dogs);
    this.endlessNextX = seg.nextX;
    this.endlessSeed += 6;

    // Prune far-offscreen entities behind camera so Endless Mode stays 60 FPS indefinitely
    const pruneX = this.cameraX - 950;
    if (pruneX > 200) {
      this.platforms = this.platforms.filter((p) => p.x + p.width > pruneX);
      this.collectibles = this.collectibles.filter((c) => !c.collected && c.x > pruneX);
      this.obstacles = this.obstacles.filter((o) => !o.broken && o.x + o.width > pruneX);
      this.catNpcs = this.catNpcs.filter((c) => c.x > pruneX);
      this.dogs = this.dogs.filter((d) => d.patrolMaxX > pruneX);
    }
  }

  private loop = (timestamp: number): void => {
    const rawDt = Math.min(0.05, Math.max(0, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;

    if (this.running) {
      const p1Peek = this.input.sample("p1", this.coopEnabled && !this.coopTransport);
      if (p1Peek.pausePressed) {
        this.callbacks.onPauseRequest();
      }

      if (!this.paused) {
        const p2Peek =
          this.coopEnabled && !this.coopTransport ? this.input.sample("p2", true) : null;
        this.accumulator += rawDt;
        let firstStep = true;
        let stepsRun = 0;
        while (this.accumulator >= FIXED_DT && stepsRun < 2) {
          const p1In = firstStep
            ? p1Peek
            : {
                ...p1Peek,
                jumpPressed: false,
                burnPressed: false,
                pausePressed: false,
                meowPressed: false,
                swipePressed: false,
              };
          const p2In = p2Peek
            ? firstStep
              ? p2Peek
              : {
                  ...p2Peek,
                  jumpPressed: false,
                  burnPressed: false,
                  pausePressed: false,
                  meowPressed: false,
                  swipePressed: false,
                }
            : null;
          this.stepSimulation(p1In, p2In, FIXED_DT);
          this.accumulator -= FIXED_DT;
          firstStep = false;
          stepsRun++;
        }
        if (this.accumulator > FIXED_DT) {
          this.accumulator = 0;
        }
        // Sample remote partner once at exact frame render time for silky 60/120 FPS motion
        this.applyInterpolatedRemoteCat(Date.now(), 0);
        this.pushHud();
      }

      this.renderOnce();
    }

    if (this.running) {
      this.rafId = requestAnimationFrame(this.loop);
    } else {
      this.rafId = null;
    }
  };

  private stepSimulation(
    p1Input: ReturnType<InputManager["sample"]>,
    p2Input: ReturnType<InputManager["sample"]> | null,
    dt: number,
  ): void {
    this.elapsed += dt;

    if (this.captionTimer > 0) {
      this.captionTimer -= dt;
      if (this.captionTimer <= 0) {
        this.callbacks.onCaption(null);
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.purrCooldown > 0) {
      this.purrCooldown = Math.max(0, this.purrCooldown - dt);
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.comboCount = 0;
      }
    }

    // Crisp tactile hit-stop (35-50ms) on heavy impacts — keeps particles/callouts alive while pausing physics!
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.updateCallouts(dt);
      return;
    }

    for (const cat of this.cats) {
      const input = cat.id === "p1" ? p1Input : p2Input;
      if (!input) continue;

      const ev = stepCatPhysics(
        cat,
        input,
        this.platforms,
        this.collectibles,
        dt,
        this.windZones,
        this.obstacles,
      );

      if (ev.healedLife) {
        this.sound.playHealLife();
        this.spawnBurst(cat.x, cat.y - 24, 14, PALETTE.ink, 155);
        this.spawnCallout(cat.x, cat.y - 52, "+1 CAN ♥", "heal");
        this.captionTimer = Math.max(this.captionTimer, 2.8);
        this.callbacks.onCaption("Şişmanken zayıfladın — +1 can yenilendi!");
      }

      if (ev.wallKicked) {
        this.sound.playJump(Math.max(0, cat.weight - 14));
        this.spawnBurst(cat.x - cat.facing * 14, cat.y - 14, 7, PALETTE.taupe, 130);
        this.spawnCallout(cat.x, cat.y - 44, "TIRMAN!", "normal");
      } else if (ev.jumped) {
        this.sound.playJump(cat.weight);
        this.spawnBurst(cat.x, cat.y, 5, PALETTE.taupe, 90);
      }
      if (ev.wallSliding && this.particles.length < 110 && Math.random() < dt * 16) {
        this.particles.push({
          x: cat.x + (cat.wallSlideDir ?? 1) * 14,
          y: cat.y - 12 - Math.random() * 14,
          vx: -(cat.wallSlideDir ?? 1) * (15 + Math.random() * 25),
          vy: -30 - Math.random() * 25,
          radius: 1.8,
          life: 0.22,
          maxLife: 0.22,
          color: PALETTE.taupe,
        });
      }
      if (ev.bouncedAwningId) {
        this.sound.playJump(ev.superBounced ? 0 : Math.max(0, cat.weight - 30));
        this.spawnBurst(
          cat.x,
          cat.y,
          ev.superBounced ? 12 : 7,
          PALETTE.taupe,
          ev.superBounced ? 190 : 120,
        );
        if (ev.superBounced) {
          const streak = this.bumpCombo();
          const bonus = 30 * streak;
          this.stats.score += bonus;
          this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
          this.spawnCallout(cat.x, cat.y - 46, `SÜPER ZIPLA! +${bonus}`, "accent");
          this.triggerShake(0.18, 6.5);
          this.input.triggerInputRumble(cat.id, 0.55, 0.35, 130);
        } else {
          this.input.triggerInputRumble(cat.id, 0.14, 0.28, 70);
        }
      }
      if (ev.burnedWeight) {
        this.sound.playBurn();
        this.spawnBurst(cat.x, cat.y - 12, 8, PALETTE.slate, 150);
        this.input.triggerInputRumble(cat.id, 0.18, 0.42, 95);
      }
      if (ev.landedImpact > 0.12) {
        this.sound.playLand(ev.landedImpact, cat.weight);
        this.stepTimers[cat.id] = Math.max(this.stepTimers[cat.id], 0.18);
        this.spawnBurst(cat.x, cat.y, Math.round(4 + ev.landedImpact * 8), PALETTE.graphite, 130);
        if (ev.landedImpact > 0.45) {
          this.triggerShake(0.16, ev.landedImpact * 7);
        }
        if (ev.landedImpact > 0.32 || cat.weight >= PHYSICS.heavyBreakThreshold) {
          const weightScale = 0.35 + (cat.weight / 100) * 0.65;
          const strong = Math.min(0.85, ev.landedImpact * weightScale * 0.85);
          const weak = Math.min(0.55, ev.landedImpact * 0.45);
          const durationMs = Math.round(65 + ev.landedImpact * 95);
          this.input.triggerInputRumble(cat.id, strong, weak, durationMs);
        }
      }

      // Grounded running paw-step cadence (~0.24s nimble taps .. ~0.34s heavy thuds)
      if (cat.grounded && Math.abs(cat.vx) > 45) {
        this.stepTimers[cat.id] -= dt;
        if (this.stepTimers[cat.id] <= 0) {
          this.sound.playStep(cat.weight);
          const weightT = Math.max(0, Math.min(1, cat.weight / 100));
          const speedNorm = Math.max(
            0,
            Math.min(1, (Math.abs(cat.vx) - 45) / Math.max(1, PHYSICS.runSpeedLight - 45)),
          );
          this.stepTimers[cat.id] = 0.24 + weightT * 0.06 + (1 - speedNorm) * 0.04;
        }
      } else {
        this.stepTimers[cat.id] = Math.min(this.stepTimers[cat.id], 0.08);
      }

      if (ev.brokePlatformIds.length > 0) {
        const streak = this.bumpCombo();
        const pts = 75 * ev.brokePlatformIds.length * streak;
        this.stats.brokenSkylights += ev.brokePlatformIds.length;
        this.stats.score += pts;
        this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
        this.sound.playBreak();
        this.triggerHitStop(0.042);
        this.triggerShake(0.24, 9);
        this.spawnBurst(cat.x, cat.y, 14, PALETTE.ink, 210);
        this.spawnCallout(cat.x, cat.y - 42, `CAM KIRILDI! +${pts}`, "accent");
        this.input.triggerInputRumble(cat.id, 0.78, 0.55, 175);
        for (const platformId of ev.brokePlatformIds) {
          this.coopTransport?.sendPacket?.({
            type: "fragile_break",
            platformId,
            by: cat.id,
          });
        }
      }
      if (ev.inWindZone && this.particles.length < 120 && Math.random() < dt * 10) {
        const activeZone = this.windZones.find(
          (z) =>
            cat.x >= z.x && cat.x <= z.x + z.width && cat.y >= z.y && cat.y - 30 <= z.y + z.height,
        );
        this.particles.push({
          x: cat.x + (Math.random() - 0.5) * 70,
          y: cat.y - 8 - Math.random() * 44,
          vx: (activeZone?.forceX ?? 0) * 0.25,
          vy: (activeZone?.forceY ?? 0) * 0.15 - 30,
          radius: 1.8,
          life: 0.28,
          maxLife: 0.28,
          color: PALETTE.taupe,
        });
      }
      if (this.justAteTimers[cat.id] > 0) {
        this.justAteTimers[cat.id] = Math.max(0, this.justAteTimers[cat.id] - dt);
      }

      for (const item of ev.collected) {
        const mult = getScoreMultiplier(cat.weight);
        const streak = this.bumpCombo();
        this.stats.treats += 1;
        this.justAteTimers[cat.id] = Math.max(
          this.justAteTimers[cat.id],
          item.kind === "can" ? 1.1 : 0.65,
        );
        if (item.kind === "can") {
          const pts = 50 * mult + (streak > 1 ? 15 * streak : 0);
          this.stats.cans += 1;
          this.stats.score += pts;
          this.sound.playCan();
          this.spawnBurst(item.x, item.y, 12, PALETTE.ink, 170);
          this.spawnCallout(
            item.x,
            item.y - 22,
            streak > 1 ? `+${pts} ×${streak}` : `+${pts}`,
            "accent",
          );
        } else {
          const pts = 10 * mult + (streak > 1 ? 5 * (streak - 1) : 0);
          this.stats.score += pts;
          this.sound.playKibble(this.comboCount);
          this.spawnBurst(item.x, item.y, 6, PALETTE.graphite, 110);
          this.spawnCallout(
            item.x,
            item.y - 18,
            this.comboCount >= 3 ? `+${pts} · ×${streak}` : `+${pts}`,
            this.comboCount >= 3 ? "accent" : "normal",
          );
        }
        this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
        this.coopTransport?.sendPacket?.({
          type: "collect",
          itemId: item.id,
          by: cat.id,
        });
      }

      if (ev.fellOut) {
        const hit = damageCat(cat, 1);
        this.sound.playHurt();
        this.input.triggerInputRumble(cat.id, 0.72, 0.48, 160);
        if (hit.gameOver && !this.gameOverTriggered) {
          this.triggerGameOver();
          return;
        }
        this.respawnCat(cat);
      }
    }

    // Living city AI: meow, breed paw-swipe vs obstacles/dogs, AFK/co-op animations, human moods & conversations
    const livingEvents = stepLivingWorld({
      cats: this.cats,
      inputs: {
        p1: p1Input,
        ...(p2Input ? { p2: p2Input } : {}),
      },
      platforms: this.platforms,
      obstacles: this.obstacles,
      humans: this.humans,
      conversations: this.conversations,
      catNpcs: this.catNpcs,
      dogs: this.dogs,
      collectibles: this.collectibles,
      dt,
      time: this.elapsed,
    });

    for (const m of livingEvents.meowedCats) {
      const cat = this.cats.find((c) => c.id === m.catId);
      this.sound.playMeow(cat?.weight ?? 24, m.catId === "p2" ? 1 : 0);
    }
    for (const sw of livingEvents.swipedCats) {
      this.sound.playSwipe(sw.power);
      this.spawnBurst(sw.x + sw.facing * 24, sw.y - 18, sw.power >= 2.5 ? 9 : 4, PALETTE.ink, 130);
      this.input.triggerInputRumble(sw.catId, sw.power >= 2.5 ? 0.36 : 0.14, 0.22, 65);
    }
    for (const obs of livingEvents.hitObstacles) {
      this.spawnBurst(obs.x + obs.width * 0.5, obs.y + obs.height * 0.5, 6, PALETTE.graphite, 125);
    }
    for (const br of livingEvents.brokenObstacles) {
      const streak = this.bumpCombo();
      const pts = 40 * streak;
      this.sound.playBreak();
      this.triggerHitStop(0.036);
      this.triggerShake(0.18, 6);
      this.spawnBurst(
        br.obstacle.x + br.obstacle.width * 0.5,
        br.obstacle.y + br.obstacle.height * 0.5,
        14,
        PALETTE.ink,
        195,
      );
      this.spawnCallout(
        br.obstacle.x + br.obstacle.width * 0.5,
        br.obstacle.y - 12,
        `KIRILDI! +${pts}`,
        "accent",
      );
      this.stats.score += pts;
      this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
      this.stats.brokenObstacles = (this.stats.brokenObstacles ?? 0) + 1;
    }
    for (const rep of livingEvents.repelledDogs) {
      const streak = this.bumpCombo();
      const pts = 35 * streak;
      this.sound.playDogBark();
      this.triggerHitStop(0.038);
      this.spawnBurst(rep.dog.x, rep.dog.y - 20, 10, PALETTE.ink, 175);
      this.spawnCallout(rep.dog.x, rep.dog.y - 44, `PATİ! +${pts}`, "accent");
      this.stats.score += pts;
      this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
    }
    if (livingEvents.dogBarkedIds.length > 0) {
      this.sound.playDogBark();
    }
    for (const bite of livingEvents.dogBitCats) {
      if (!bite.damaged) continue;
      this.sound.playHurt();
      this.triggerHitStop(0.05);
      this.triggerShake(0.24, 8.5);
      this.spawnBurst(bite.cat.x, bite.cat.y - 16, 12, PALETTE.ink, 180);
      this.spawnCallout(bite.cat.x, bite.cat.y - 46, "-1 CAN", "heal");
      this.input.triggerInputRumble(bite.cat.id, 0.85, 0.6, 190);
      if (bite.gameOver && !this.gameOverTriggered) {
        this.triggerGameOver();
        return;
      }
    }
    for (const comf of livingEvents.comfortedHumans) {
      this.sound.playComfort();
      this.spawnBurst(comf.human.x, comf.human.y - 42, 10, PALETTE.taupe, 110);
      this.spawnCallout(comf.human.x, comf.human.y - 68, "♥ MORAL +80", "heal");
      this.stats.score += 80;
      this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
      this.stats.comfortedHumans = (this.stats.comfortedHumans ?? 0) + 1;
      this.captionTimer = Math.max(this.captionTimer, 3.4);
      this.callbacks.onCaption("Üzgün birine eşlik ettin — içi biraz olsun ısındı.");
    }
    if (livingEvents.pettedCatIds.length > 0 && this.purrCooldown <= 0) {
      this.sound.playPurr();
      this.purrCooldown = 1.65;
    }
    for (const npcMeow of livingEvents.npcCatMeowed) {
      this.sound.playMeow(20, 2);
      this.spawnBurst(npcMeow.catNpc.x, npcMeow.catNpc.y - 20, 4, PALETTE.taupe, 65);
    }
    if (livingEvents.activeConversation) {
      const conv = livingEvents.activeConversation;
      const key = `${conv.conversationId}:${conv.lineIndex}`;
      if (key !== this.lastConvCaptionKey && this.captionTimer <= 0.15) {
        this.lastConvCaptionKey = key;
        this.captionTimer = 3.2;
        const formatted = `${conv.speakerName}: "${conv.text}"`;
        this.callbacks.onCaption(formatted);
        this.callbacks.onLoreDiscovered?.({
          id: `conv:${key}`,
          chapterId: this.chapter.id,
          title: `${this.chapter.code} · Mahalle Sohbeti`,
          text: formatted,
        });
      }
    } else if (livingEvents.captionHint && this.captionTimer <= 0.15) {
      this.captionTimer = 2.6;
      this.callbacks.onCaption(livingEvents.captionHint);
    }
    if (livingEvents.anyGameOver && !this.gameOverTriggered) {
      this.triggerGameOver();
      return;
    }

    // Advance interpolated remote partner position before counterweight lift evaluation
    this.applyInterpolatedRemoteCat(Date.now(), dt);

    // Step weight-activated counterweight lifts and transient platform timers
    stepCounterweightLifts(this.platforms, this.cats, dt);
    stepPlatformTimers(this.platforms, dt);

    // Story mode checkpoints, environmental beats & chapter goal
    const leadCat = this.cats[0];
    const localCats = this.coopTransport ? this.cats.slice(0, 1) : this.cats;
    if (this.mode === "story" && leadCat) {
      for (const cp of this.checkpoints) {
        if (cp.activated) continue;
        const reached = localCats.some(
          (c) => Math.abs(c.x - cp.x) < 48 && Math.abs(c.y - cp.y) < 70,
        );
        if (reached) {
          cp.activated = true;
          this.stats.checkpointId = cp.id;
          this.sound.playCheckpoint();
          this.spawnBurst(cp.x + 14, cp.y - 56, 10, PALETTE.ink, 120);
          this.spawnCallout(cp.x + 14, cp.y - 76, "FENER YAKILDI", "heal");
          this.coopTransport?.sendPacket?.({
            type: "checkpoint",
            checkpointId: cp.id,
            chapterId: this.chapter.id,
          });
          this.callbacks.onCheckpointReached(this.getStats(), this.cats);
        }
      }

      for (const beat of this.storyBeats) {
        if (!beat.triggered && localCats.some((c) => c.x >= beat.triggerX)) {
          beat.triggered = true;
          this.captionTimer = beat.durationSec;
          this.callbacks.onCaption(beat.text);
          this.callbacks.onLoreDiscovered?.({
            id: `beat:${this.chapter.id}:${beat.id}`,
            chapterId: this.chapter.id,
            title: `${this.chapter.code} · ${this.chapter.title}`,
            text: beat.text,
          });
        }
      }

      if (
        !this.goalReached &&
        localCats.some(
          (c) => c.x >= this.chapter.goalX - 55 && Math.abs(c.y - this.chapter.goalY) < 90,
        )
      ) {
        this.goalReached = true;
        this.stats.score += 250;
        this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
        this.sound.playCheckpoint();
        this.paused = true;
        this.coopTransport?.sendPacket?.({
          type: "chapter_complete",
          chapterId: this.chapter.id,
          score: this.stats.score,
        });
        this.callbacks.onChapterCompleted(this.getStats());
      }
    } else if (this.mode === "endless" && leadCat) {
      if (leadCat.x + 1400 > this.endlessNextX) {
        this.extendEndlessWorld();
      }
      // Distance points in endless mode
      const distScore = Math.max(0, Math.floor(leadCat.x / 18));
      if (distScore > this.stats.score) {
        this.stats.score = distScore;
        this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
      }
    }

    // Update particles & floating world callouts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 420 * dt;
    }
    this.updateCallouts(dt);

    // Smooth horizontal + vertical camera follow (frames rooftops, interiors & Istanbul streets cleanly)
    const vw = this.renderer.getViewportSize().width;
    const focusX =
      this.cats.length > 1
        ? (this.cats[0].x + this.cats[1].x) * 0.5
        : (this.cats[0]?.x ?? 0);
    const focusY =
      this.cats.length > 1
        ? (this.cats[0].y + this.cats[1].y) * 0.5
        : (this.cats[0]?.y ?? 410);
    const targetCamX = focusX - vw * 0.34;
    const targetCamY = Math.max(-160, Math.min(180, focusY - 410));
    this.cameraX += (targetCamX - this.cameraX) * Math.min(1, dt * 6.5);
    this.cameraY += (targetCamY - this.cameraY) * Math.min(1, dt * 5.2);

    // Keep stats synced with lead cat's 9 lives & weight-loss healing progress
    if (leadCat) {
      this.stats.lives = leadCat.lives;
      this.stats.maxLives = leadCat.maxLives;
      this.stats.healProgress = Math.round(leadCat.fatBurnHealProgress);
    }

    // Broadcast co-op snapshot at ~20 Hz when online/LAN transport is active
    if (this.coopTransport && leadCat) {
      this.netSyncAccum += dt;
      if (this.netSyncAccum >= 0.05) {
        this.netSyncAccum = 0;
        this.coopTransport.sendSnapshot({
          playerId: leadCat.id,
          x: leadCat.x,
          y: leadCat.y,
          vx: leadCat.vx,
          vy: leadCat.vy,
          weight: leadCat.weight,
          facing: leadCat.facing,
          animState: leadCat.animState,
          timestamp: Date.now(),
        });
      }
    }
  }

  private handleRemoteSnapshot(snapshot: CoopCatSnapshot): void {
    this.remoteInterpolator.push(snapshot, Date.now());
    let guest = this.cats.find((c) => c.id === "p2");
    if (!guest) {
      const p1Coat = this.cats[0]?.coatStyle ?? this.activeCoatStyle;
      guest = createCat(
        "p2",
        "Sora",
        snapshot.x,
        snapshot.y,
        snapshot.weight,
        this.getPartnerCoat(p1Coat),
      );
      this.cats.push(guest);
      this.coopEnabled = true;
    }
  }

  private applyInterpolatedRemoteCat(nowMs: number, animDt: number): void {
    if (!this.coopTransport) return;
    const sampled = this.remoteInterpolator.sample(nowMs);
    if (!sampled) return;

    let guest = this.cats.find((c) => c.id === "p2");
    if (!guest) {
      const p1Coat = this.cats[0]?.coatStyle ?? this.activeCoatStyle;
      guest = createCat(
        "p2",
        "Sora",
        sampled.x,
        sampled.y,
        sampled.weight,
        this.getPartnerCoat(p1Coat),
      );
      this.cats.push(guest);
      this.coopEnabled = true;
    }

    guest.x = sampled.x;
    guest.y = sampled.y;
    guest.vx = sampled.vx;
    guest.vy = sampled.vy;
    guest.weight = sampled.weight;
    guest.facing = sampled.facing;
    guest.animState = sampled.animState;
    guest.slamming = sampled.animState === "slam";
    guest.grounded =
      Math.abs(sampled.vy) < 15 &&
      sampled.animState !== "jump" &&
      sampled.animState !== "fall" &&
      sampled.animState !== "slam";
    if (animDt > 0) {
      guest.animTime += animDt;
    }
  }

  private handleRemotePacket(packet: CoopPacket): void {
    switch (packet.type) {
      case "snapshot":
        // Handled via onRemoteSnapshot to avoid duplicate interpolation buffer pushes
        break;

      case "collect": {
        const item = this.collectibles.find((c) => c.id === packet.itemId);
        if (!item || item.collected) break;
        item.collected = true;
        const guest = this.cats.find((c) => c.id === "p2");
        const mult = getScoreMultiplier(guest?.weight ?? 24);
        this.stats.treats += 1;
        if (item.kind === "can") {
          this.stats.cans += 1;
          this.stats.score += 50 * mult;
          this.sound.playCan();
          this.spawnBurst(item.x, item.y, 12, PALETTE.ink, 170);
        } else {
          this.stats.score += 10 * mult;
          this.sound.playKibble();
          this.spawnBurst(item.x, item.y, 6, PALETTE.graphite, 110);
        }
        this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
        break;
      }

      case "fragile_break": {
        const plat = this.platforms.find((p) => p.id === packet.platformId);
        if (!plat || plat.broken) break;
        plat.broken = true;
        plat.breakTimer = 0.6;
        this.stats.brokenSkylights += 1;
        this.stats.score += 75;
        this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
        this.sound.playBreak();
        this.triggerShake(0.18, 6);
        this.spawnBurst(plat.x + plat.width * 0.5, plat.y, 12, PALETTE.ink, 190);
        break;
      }

      case "checkpoint": {
        if (this.mode !== "story" || packet.chapterId !== this.chapter.id) break;
        const cp = this.checkpoints.find((c) => c.id === packet.checkpointId);
        if (!cp || cp.activated) break;
        cp.activated = true;
        this.stats.checkpointId = cp.id;
        this.sound.playCheckpoint();
        this.spawnBurst(cp.x + 14, cp.y - 56, 10, PALETTE.ink, 120);
        this.callbacks.onCheckpointReached(this.getStats(), this.cats);
        break;
      }

      case "chapter_sync": {
        if (this.mode !== "story") break;
        if (this.chapter.id !== packet.chapterId) {
          const candidate = this.loadChapterSafe(packet.chapterId);
          if (candidate.id === packet.chapterId) {
            this.prepareWorld(
              "story",
              true,
              packet.checkpointId
                ? {
                    checkpointId: packet.checkpointId,
                    weight: Math.round(this.cats[0]?.weight ?? 24),
                    treats: this.stats.treats,
                    score: this.stats.score,
                  }
                : undefined,
              this.activeCoatStyle,
              packet.chapterId,
              true,
            );
            this.pushHud();
            this.renderOnce();
          }
          break;
        }
        if (packet.checkpointId) {
          const cp = this.checkpoints.find((c) => c.id === packet.checkpointId);
          if (cp && !cp.activated) {
            cp.activated = true;
            this.stats.checkpointId = cp.id;
          }
        }
        break;
      }

      case "chapter_complete": {
        if (this.mode !== "story" || packet.chapterId !== this.chapter.id || this.goalReached) {
          break;
        }
        this.goalReached = true;
        this.stats.score = Math.max(this.stats.score, packet.score);
        this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
        this.sound.playCheckpoint();
        this.paused = true;
        this.callbacks.onChapterCompleted(this.getStats());
        break;
      }

      case "ping": {
        this.coopTransport?.sendPacket?.({ type: "pong", sentAt: packet.sentAt });
        break;
      }

      case "pong":
        break;
    }
  }

  private triggerGameOver(): void {
    this.gameOverTriggered = true;
    this.paused = true;
    const p1 = this.cats[0];
    if (p1) {
      this.stats.lives = p1.lives;
      this.stats.maxLives = p1.maxLives;
      this.stats.healProgress = Math.round(p1.fatBurnHealProgress);
    }
    this.pushHud(true);
    if (this.callbacks.onGameOver) {
      this.callbacks.onGameOver(this.getStats());
    } else {
      // Fallback: restore 9 lives and respawn at active checkpoint
      for (const cat of this.cats) {
        cat.lives = cat.maxLives;
        cat.fatBurnHealProgress = 0;
        this.respawnCat(cat);
      }
      this.gameOverTriggered = false;
      this.paused = false;
    }
  }

  private respawnCat(cat: CatEntity): void {
    if (this.mode === "story") {
      const activeCp = [...this.checkpoints].reverse().find((c) => c.activated);
      cat.x = activeCp ? activeCp.x + 24 : this.chapter.spawnX;
      cat.y = activeCp ? activeCp.y - 10 : this.chapter.spawnY - 10;
    } else {
      const safe = this.platforms.find((p) => p.x + p.width > this.cameraX + 120) ?? this.platforms[0];
      cat.x = safe.x + 48;
      cat.y = safe.y - 12;
      this.stats.score = Math.max(0, this.stats.score - 25);
    }
    cat.vx = 0;
    cat.vy = 0;
    cat.weight = Math.min(cat.weight, 32); // Give player a nimble recovery
    cat.slamming = false;
    this.triggerShake(0.2, 6);
  }

  private triggerShake(duration: number, magnitude: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
  }

  private triggerHitStop(duration: number): void {
    this.hitStopTimer = Math.max(this.hitStopTimer, Math.min(0.06, duration));
  }

  private bumpCombo(): number {
    this.comboCount = Math.min(20, this.comboCount + 1);
    this.comboTimer = 3.2;
    if (this.comboCount >= 7) return 4;
    if (this.comboCount >= 4) return 3;
    if (this.comboCount >= 2) return 2;
    return 1;
  }

  private spawnCallout(
    x: number,
    y: number,
    text: string,
    emphasis: FloatingCallout["emphasis"] = "normal",
  ): void {
    if (this.callouts.length >= 14) {
      this.callouts.shift();
    }
    this.callouts.push({
      x,
      y,
      vy: emphasis === "normal" ? -42 : -52,
      text,
      life: emphasis === "normal" ? 0.78 : 1.05,
      maxLife: emphasis === "normal" ? 0.78 : 1.05,
      emphasis,
    });
  }

  private updateCallouts(dt: number): void {
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= Math.max(0.7, 1 - dt * 2.4);
    }
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.65);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 60,
        radius: 2 + Math.random() * 2.8,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        color,
      });
    }
  }

  private pushHud(force = false): void {
    const p1 = this.cats[0];
    if (!p1) return;
    const weight = Math.round(p1.weight);
    const chapterLabel = this.mode === "story" ? this.chapter.code : "SONSUZ ÇATILAR";
    const healProgress = Math.min(
      100,
      Math.round((p1.fatBurnHealProgress / PHYSICS.fatBurnHealThreshold) * 100),
    );
    const chapterProgress =
      this.mode === "story"
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round(
                ((p1.x - this.chapter.spawnX) /
                  Math.max(1, this.chapter.goalX - this.chapter.spawnX)) *
                  100,
              ),
            ),
          )
        : null;
    const combo = this.comboCount >= 2 ? this.comboCount : 0;
    const key = `${weight}|${this.stats.treats}|${this.stats.score}|${chapterLabel}|${this.coopEnabled ? 1 : 0}|${p1.lives}|${p1.maxLives}|${healProgress}|${p1.coatStyle}|${chapterProgress ?? -1}|${combo}`;
    if (!force && key === this.lastHudKey) return;
    this.lastHudKey = key;
    this.callbacks.onHudUpdate({
      weight,
      treats: this.stats.treats,
      score: this.stats.score,
      chapterLabel,
      coopActive: this.coopEnabled,
      lives: p1.lives,
      maxLives: p1.maxLives,
      healProgress,
      coatStyle: p1.coatStyle,
      chapterProgress,
      combo,
    });
  }

  private renderOnce(): void {
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeMagnitude : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeMagnitude : 0;
    const p1 = this.cats[0];
    const inInterior = Boolean(
      p1 &&
        this.interiors.some(
          (z) =>
            p1.x >= z.x &&
            p1.x <= z.x + z.width &&
            p1.y - 16 >= z.y &&
            p1.y - 16 <= z.y + z.height,
        ),
    );
    const streetLevel = Boolean(p1 && p1.y >= 490);

    this.renderer.render({
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      shakeX,
      shakeY,
      time: this.elapsed,
      cats: this.cats,
      platforms: this.platforms,
      collectibles: this.collectibles,
      checkpoints: this.checkpoints,
      particles: this.particles,
      callouts: this.callouts,
      goalX: this.mode === "story" ? this.chapter.goalX : undefined,
      goalY: this.mode === "story" ? this.chapter.goalY : undefined,
      windZones: this.windZones,
      chapterId: this.mode === "story" ? this.chapter.id : "endless",
      justAteTimers: this.justAteTimers,
      interiors: this.interiors,
      obstacles: this.obstacles,
      humans: this.humans,
      conversations: this.conversations,
      catNpcs: this.catNpcs,
      dogs: this.dogs,
      inInterior,
      streetLevel,
    });
  }
}
