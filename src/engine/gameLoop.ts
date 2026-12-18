import { SoundEngine } from "./audio";
import { InputManager } from "./input";
import { PALETTE } from "./palette";
import {
  createCat,
  getScoreMultiplier,
  PHYSICS,
  stepCatPhysics,
  stepCounterweightLifts,
  stepPlatformTimers,
} from "./physics";
import { GameRenderer } from "./renderer";
import type {
  CatEntity,
  ChapterDefinition,
  Checkpoint,
  CoatStyle,
  Collectible,
  GameMode,
  Particle,
  Platform,
  RuntimeStats,
  StoryBeat,
  WindZone,
} from "./types";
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

export interface GameHudUpdate {
  weight: number;
  treats: number;
  score: number;
  chapterLabel: string;
  coopActive: boolean;
}

export interface GameCallbacks {
  onHudUpdate: (hud: GameHudUpdate) => void;
  onCaption: (text: string | null) => void;
  onPauseRequest: () => void;
  onCheckpointReached: (stats: RuntimeStats, cats: CatEntity[]) => void;
  onChapterCompleted: (stats: RuntimeStats) => void;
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
  private collectibles: Collectible[] = [];
  private checkpoints: Checkpoint[] = [];
  private storyBeats: StoryBeat[] = [];
  private cats: CatEntity[] = [];
  private particles: Particle[] = [];
  private stepTimers: Record<"p1" | "p2", number> = { p1: 0.08, p2: 0.08 };
  private justAteTimers: Record<"p1" | "p2", number> = { p1: 0, p2: 0 };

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
    }
    const p2 = this.cats.find((c) => c.id === "p2");
    if (p2) {
      p2.coatStyle = coat === "calico-mono" ? "tuxedo" : "calico-mono";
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
    this.pushHud();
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
    this.particles = [];
    this.captionTimer = 0;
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
      };
      this.cameraX = Math.max(-120, spawnX - window.innerWidth * 0.28);
      this.cameraY = 0;

      if (this.coopTransport && !suppressChapterSyncBroadcast) {
        this.sendChapterSync();
      }
    } else {
      // Endless rooftops
      this.platforms = [
        { id: "end-start", x: -120, y: 410, width: 460, height: 480, kind: "roof", hasRailing: true, signText: "MINO" },
      ];
      this.windZones = [];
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
      };
      this.cameraX = -90;
      this.cameraY = 0;
    }
  }

  private extendEndlessWorld(): void {
    const seg = generateEndlessSegment(this.endlessNextX, this.endlessSeed);
    this.platforms.push(...seg.platforms);
    this.collectibles.push(...seg.collectibles);
    this.endlessNextX = seg.nextX;
    this.endlessSeed += 6;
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
        while (this.accumulator >= FIXED_DT) {
          const p1In = firstStep
            ? p1Peek
            : { ...p1Peek, jumpPressed: false, burnPressed: false, pausePressed: false };
          const p2In = p2Peek
            ? firstStep
              ? p2Peek
              : { ...p2Peek, jumpPressed: false, burnPressed: false, pausePressed: false }
            : null;
          this.stepSimulation(p1In, p2In, FIXED_DT);
          this.accumulator -= FIXED_DT;
          firstStep = false;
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
      );

      if (ev.jumped) {
        this.sound.playJump(cat.weight);
        this.spawnBurst(cat.x, cat.y, 5, PALETTE.taupe, 90);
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
        this.stats.brokenSkylights += ev.brokePlatformIds.length;
        this.stats.score += 75 * ev.brokePlatformIds.length;
        this.stats.bestScore = Math.max(this.stats.bestScore, this.stats.score);
        this.sound.playBreak();
        this.triggerShake(0.24, 9);
        this.spawnBurst(cat.x, cat.y, 14, PALETTE.ink, 210);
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
        this.stats.treats += 1;
        this.justAteTimers[cat.id] = Math.max(
          this.justAteTimers[cat.id],
          item.kind === "can" ? 1.1 : 0.65,
        );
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
        this.coopTransport?.sendPacket?.({
          type: "collect",
          itemId: item.id,
          by: cat.id,
        });
      }

      if (ev.fellOut) {
        this.respawnCat(cat);
      }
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

    // Update particles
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

    // Smooth camera follow (centers nicely for 1P or 2P co-op)
    const vw = window.innerWidth;
    const focusX =
      this.cats.length > 1
        ? (this.cats[0].x + this.cats[1].x) * 0.5
        : (this.cats[0]?.x ?? 0);
    const targetCamX = focusX - vw * 0.34;
    this.cameraX += (targetCamX - this.cameraX) * Math.min(1, dt * 6.5);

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

  private pushHud(): void {
    const p1 = this.cats[0];
    if (!p1) return;
    this.callbacks.onHudUpdate({
      weight: Math.round(p1.weight),
      treats: this.stats.treats,
      score: this.stats.score,
      chapterLabel: this.mode === "story" ? this.chapter.code : "SONSUZ ÇATILAR",
      coopActive: this.coopEnabled,
    });
  }

  private renderOnce(): void {
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeMagnitude : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeMagnitude : 0;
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
      goalX: this.mode === "story" ? this.chapter.goalX : undefined,
      goalY: this.mode === "story" ? this.chapter.goalY : undefined,
      windZones: this.windZones,
      chapterId: this.mode === "story" ? this.chapter.id : "endless",
      justAteTimers: this.justAteTimers,
    });
  }
}
