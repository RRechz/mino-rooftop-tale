/**
 * Real-sample Web Audio sound engine for MINO: Rooftop Tale.
 * Plays bundled, open-licensed real cat vocals (meows, purr, hiss), real dog barks,
 * and organic foley samples from `public/audio/` — 100% offline across Web, Android, and Windows.
 */

export type SampleKey =
  | "meow1"
  | "meow2"
  | "meow3"
  | "purr"
  | "hiss"
  | "dogBark1"
  | "dogBark2"
  | "step"
  | "jump"
  | "land"
  | "crunch"
  | "pickup"
  | "give"
  | "swipe"
  | "swipeHeavy"
  | "break"
  | "hit";

export const AUDIO_SAMPLE_MANIFEST: Readonly<Record<SampleKey, string>> = {
  meow1: "./audio/meow-1.wav",
  meow2: "./audio/meow-2.wav",
  meow3: "./audio/meow-3.wav",
  purr: "./audio/purr.wav",
  hiss: "./audio/hiss.wav",
  dogBark1: "./audio/dog-bark-1.wav",
  dogBark2: "./audio/dog-bark-2.wav",
  step: "./audio/step.mp3",
  jump: "./audio/jump.mp3",
  land: "./audio/land.mp3",
  crunch: "./audio/crunch.wav",
  pickup: "./audio/pickup.wav",
  give: "./audio/give.wav",
  swipe: "./audio/swipe.mp3",
  swipeHeavy: "./audio/swipe-heavy.mp3",
  break: "./audio/break.wav",
  hit: "./audio/hit.wav",
};

interface PlaySampleOptions {
  volume?: number;
  rate?: number;
  jitter?: number;
  pan?: number;
  delay?: number;
  offset?: number;
  maxDuration?: number;
  fadeIn?: number;
  fadeOut?: number;
  lowpassHz?: number;
}

interface AmbientRig {
  busGain: GainNode;
  breezeSource: AudioBufferSourceNode;
  breezeLfo: OscillatorNode;
  padLfo: OscillatorNode;
  padOscs: OscillatorNode[];
  chordTimer: ReturnType<typeof setInterval> | null;
}

const PENTATONIC_VOICINGS: readonly (readonly [number, number, number])[] = [
  [196.0, 261.63, 329.63], // G3 - C4 - E4
  [220.0, 293.66, 329.63], // A3 - D4 - E4
  [196.0, 246.94, 293.66], // G3 - B3 - D4
  [220.0, 261.63, 392.0],  // A3 - C4 - G4
];

const MEOW_KEYS: readonly SampleKey[] = ["meow1", "meow2", "meow3"];
const DOG_BARK_KEYS: readonly SampleKey[] = ["dogBark1", "dogBark2"];

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private readonly buffers = new Map<SampleKey, AudioBuffer>();
  private readonly loading = new Map<SampleKey, Promise<AudioBuffer | null>>();
  private preloaded = false;
  private muted = false;
  private ambientEnabled = false;
  private ambientRig: AmbientRig | null = null;
  private stepPanSign = 1;
  private barkCycle = 0;
  private lastStepAt = -1;
  private lastMeowAt = -1;
  private lastBarkAt = -1;

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(this.muted ? 0 : 1, now + 0.08);
    }
    if (!this.muted && this.ambientEnabled && !this.ambientRig) {
      this.startAmbientRig();
    }
    return this.muted;
  }

  public isAmbientEnabled(): boolean {
    return this.ambientEnabled;
  }

  public toggleAmbient(): boolean {
    this.setAmbientEnabled(!this.ambientEnabled);
    return this.ambientEnabled;
  }

  public setAmbientEnabled(enabled: boolean): void {
    this.ambientEnabled = enabled;
    if (enabled) {
      if (!this.muted) {
        this.startAmbientRig();
      }
    } else {
      this.stopAmbientRig();
    }
  }

  /**
   * Unlocks Web Audio context and preloads all bundled real audio samples in background.
   * Safe to call multiple times (idempotent).
   */
  public preload(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.preloaded) return;
    this.preloaded = true;
    const keys = Object.keys(AUDIO_SAMPLE_MANIFEST) as SampleKey[];
    for (const key of keys) {
      void this.loadSample(ctx, key);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      this.ctx = ctx;

      // Clean warm studio master chain: masterGain -> 11.5kHz silky LP -> soft compressor -> destination
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.muted ? 0 : 1, ctx.currentTime);

      const warmth = ctx.createBiquadFilter();
      warmth.type = "lowpass";
      warmth.frequency.setValueAtTime(11500, ctx.currentTime);
      warmth.Q.setValueAtTime(0.55, ctx.currentTime);

      masterGain.connect(warmth);
      if (typeof ctx.createDynamicsCompressor === "function") {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-12, ctx.currentTime);
        comp.knee.setValueAtTime(14, ctx.currentTime);
        comp.ratio.setValueAtTime(3.2, ctx.currentTime);
        comp.attack.setValueAtTime(0.004, ctx.currentTime);
        comp.release.setValueAtTime(0.14, ctx.currentTime);
        warmth.connect(comp);
        comp.connect(ctx.destination);
      } else {
        warmth.connect(ctx.destination);
      }

      this.masterGain = masterGain;
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {
        // Autoplay policy may defer unlock until next user gesture
      });
    }

    if (!this.preloaded) {
      this.preloaded = true;
      const keys = Object.keys(AUDIO_SAMPLE_MANIFEST) as SampleKey[];
      for (const key of keys) {
        void this.loadSample(this.ctx, key);
      }
    }

    return this.ctx;
  }

  private loadSample(ctx: AudioContext, key: SampleKey): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(key);
    if (cached) return Promise.resolve(cached);

    const inflight = this.loading.get(key);
    if (inflight) return inflight;

    if (typeof fetch !== "function" || typeof ctx.decodeAudioData !== "function") {
      return Promise.resolve(null);
    }

    const url = AUDIO_SAMPLE_MANIFEST[key];
    const promise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((raw) => ctx.decodeAudioData(raw))
      .then((decoded) => {
        this.buffers.set(key, decoded);
        this.loading.delete(key);
        return decoded;
      })
      .catch(() => {
        this.loading.delete(key);
        return null;
      });

    this.loading.set(key, promise);
    return promise;
  }

  private connectToMaster(ctx: AudioContext, node: AudioNode, pan = 0): void {
    const target = this.masterGain ?? ctx.destination;
    if (pan !== 0 && typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      node.connect(panner);
      panner.connect(target);
      return;
    }
    node.connect(target);
  }

  /**
   * Plays a real recorded AudioBuffer sample with smooth fade-in/fade-out trimming,
   * pitch/rate scaling, subtle organic jitter, and stereo panning.
   * If the sample is still decoding on the very first tap, plays as soon as it finishes decoding.
   */
  private playSample(key: SampleKey, opts: PlaySampleOptions = {}): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;

    const existing = this.buffers.get(key);
    if (existing) {
      this.triggerBuffer(ctx, existing, opts);
      return;
    }

    // First-gesture race: decode and play promptly if still fast
    const requestedAt = Date.now();
    void this.loadSample(ctx, key).then((decoded) => {
      if (!decoded || this.muted) return;
      // Don't replay stale queued footsteps/swipes if network took > 450ms
      if (Date.now() - requestedAt > 450) return;
      this.triggerBuffer(ctx, decoded, opts);
    });
  }

  private triggerBuffer(ctx: AudioContext, buffer: AudioBuffer, opts: PlaySampleOptions): void {
    if (this.muted || buffer.duration <= 0) return;

    const jitter = opts.jitter ?? 0.035;
    const baseRate = Math.max(0.45, Math.min(2.2, opts.rate ?? 1));
    const rate = Math.max(0.45, Math.min(2.2, baseRate * (1 + (Math.random() - 0.5) * 2 * jitter)));

    const startTime = ctx.currentTime + Math.max(0, opts.delay ?? 0);
    const offset = Math.max(0, Math.min(buffer.duration * 0.7, opts.offset ?? 0));
    const availablePlayDur = Math.max(0.03, (buffer.duration - offset) / rate);
    const playDur =
      opts.maxDuration !== undefined
        ? Math.max(0.04, Math.min(availablePlayDur, opts.maxDuration))
        : availablePlayDur;

    const volume = Math.max(0.01, Math.min(1.4, opts.volume ?? 0.65));
    const fadeIn = Math.min(opts.fadeIn ?? 0.008, playDur * 0.35);
    const fadeOut = Math.min(opts.fadeOut ?? 0.045, playDur * 0.45);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(rate, startTime);

    const gain = ctx.createGain();
    if (fadeIn > 0.002) {
      gain.gain.setValueAtTime(0.0008, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + fadeIn);
    } else {
      gain.gain.setValueAtTime(volume, startTime);
    }

    const fadeStart = Math.max(startTime + fadeIn, startTime + playDur - fadeOut);
    gain.gain.setValueAtTime(volume, fadeStart);
    gain.gain.linearRampToValueAtTime(0.0008, startTime + playDur);

    let tailNode: AudioNode = src;
    if (opts.lowpassHz && opts.lowpassHz > 120) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(opts.lowpassHz, startTime);
      lp.Q.setValueAtTime(0.65, startTime);
      src.connect(lp);
      tailNode = lp;
    }

    tailNode.connect(gain);
    this.connectToMaster(ctx, gain, opts.pan ?? 0);

    try {
      src.start(startTime, offset, playDur * rate + 0.02);
      src.stop(startTime + playDur + 0.025);
    } catch {
      // Ignore scheduling errors if AudioContext closed mid-frame
    }
  }

  private getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.pinkNoiseBuffer && this.pinkNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.pinkNoiseBuffer;
    }
    const length = Math.max(1, Math.floor(ctx.sampleRate * 3.0));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
    this.pinkNoiseBuffer = buffer;
    return buffer;
  }

  // ---------------------------------------------------------------------------
  // Real Recorded Gameplay & Vocal SFX
  // ---------------------------------------------------------------------------

  public playJump(weight: number): void {
    const w = clamp01(weight / 100);
    this.playSample("jump", {
      volume: 0.42 + (1 - w) * 0.1,
      rate: 1.12 - w * 0.24,
      jitter: 0.04,
      maxDuration: 0.38,
      fadeOut: 0.05,
    });
  }

  public playLand(impact: number, weight = 25): void {
    const imp = clamp01(impact);
    const w = clamp01(weight / 100);
    const slam = imp >= 0.62;
    this.playSample("land", {
      volume: 0.28 + imp * 0.34 + w * 0.16,
      rate: (slam ? 0.88 : 1.08) - w * 0.22,
      jitter: 0.04,
      maxDuration: 0.34,
      fadeOut: 0.06,
      lowpassHz: slam ? 3200 : 5200,
    });

    if (slam || (imp >= 0.4 && w >= 0.68)) {
      this.playSample("hit", {
        volume: Math.min(0.62, 0.24 + imp * 0.34),
        rate: slam ? 0.82 : 0.96,
        jitter: 0.04,
        maxDuration: 0.32,
        fadeOut: 0.06,
        lowpassHz: 2400,
      });
    }
  }

  public playStep(weight = 24): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastStepAt < 0.095) return;
    this.lastStepAt = now;

    const w = clamp01(weight / 100);
    const pan = this.stepPanSign * 0.14;
    this.stepPanSign *= -1;

    this.playSample("step", {
      volume: 0.17 + w * 0.14,
      rate: 1.16 - w * 0.24,
      jitter: 0.06,
      pan,
      maxDuration: 0.14,
      fadeIn: 0.004,
      fadeOut: 0.035,
      lowpassHz: 4800 - w * 1200,
    });
  }

  public playKibble(combo = 1): void {
    const stepBoost = Math.min(0.28, Math.max(0, combo - 1) * 0.045);
    this.playSample("crunch", {
      volume: 0.54,
      rate: 1.02 + stepBoost,
      jitter: 0.05,
      pan: (Math.random() - 0.5) * 0.18,
      maxDuration: 0.34,
      fadeIn: 0.006,
      fadeOut: 0.065,
    });
  }

  public playCan(): void {
    this.playSample("pickup", {
      volume: 0.62,
      rate: 1.02,
      jitter: 0.03,
      maxDuration: 0.62,
      fadeOut: 0.08,
    });
    this.playSample("crunch", {
      volume: 0.26,
      rate: 0.96,
      delay: 0.045,
      offset: 0.03,
      maxDuration: 0.22,
      fadeOut: 0.05,
    });
  }

  public playBreak(): void {
    this.playSample("break", {
      volume: 0.64,
      rate: 1.0,
      jitter: 0.05,
      maxDuration: 0.82,
      fadeOut: 0.14,
    });
    this.playSample("hit", {
      volume: 0.36,
      rate: 0.92,
      jitter: 0.04,
      maxDuration: 0.3,
      fadeOut: 0.06,
      lowpassHz: 2600,
    });
  }

  public playBurn(): void {
    this.playSample("swipe", {
      volume: 0.46,
      rate: 1.24,
      jitter: 0.05,
      maxDuration: 0.28,
      fadeIn: 0.01,
      fadeOut: 0.06,
      lowpassHz: 4600,
    });
  }

  public playCheckpoint(): void {
    this.playSample("give", {
      volume: 0.58,
      rate: 1.04,
      jitter: 0.02,
      maxDuration: 0.92,
      fadeOut: 0.12,
    });
  }

  /**
   * Studio-mastered, game-SFX-focused cat meows (3 distinct stylized variants),
   * pitch-scaled naturally by cat weight.
   */
  public playMeow(weight = 25, variant = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastMeowAt < 0.22) return;
    this.lastMeowAt = now;

    const w = clamp01((Number.isFinite(weight) ? weight : 25) / 100);
    const v = Math.abs(Math.trunc(Number.isFinite(variant) ? variant : 0)) % MEOW_KEYS.length;
    const sampleKey = MEOW_KEYS[v];

    // Light agile cat = slightly higher bright meow; heavy chonk cat = deeper cozy meow
    const rate = 1.07 - w * 0.2;
    this.playSample(sampleKey, {
      volume: 0.72,
      rate,
      jitter: 0.035,
      pan: (Math.random() - 0.5) * 0.16,
      maxDuration: 0.65,
      fadeIn: 0.006,
      fadeOut: 0.04,
    });
  }

  /**
   * Clean studio-mastered cozy cat purr game SFX with warm fade-in and fade-out.
   */
  public playPurr(): void {
    this.playSample("purr", {
      volume: 0.74,
      rate: 1.0,
      jitter: 0.03,
      offset: 0,
      maxDuration: 1.35,
      fadeIn: 0.04,
      fadeOut: 0.14,
      lowpassHz: 2600,
    });
  }

  /**
   * Real paw/claw swish scaled by breed swipe power:
   * - Tabby/Tekir (power >= 2.2): stronger deeper slash (`swipe-heavy.mp3`)
   * - Van (power <= 1.1): light airy swish (`swipe.mp3`, higher rate & lighter volume)
   */
  public playSwipe(power = 1.5): void {
    const safePower = Math.max(0.8, Math.min(3.5, Number.isFinite(power) ? power : 1.5));
    const isStrong = safePower >= 2.2;
    const isDelicate = safePower <= 1.1;

    if (isStrong) {
      this.playSample("swipeHeavy", {
        volume: 0.68,
        rate: 0.96,
        jitter: 0.05,
        pan: (Math.random() - 0.5) * 0.16,
        maxDuration: 0.42,
        fadeOut: 0.06,
      });
    } else {
      this.playSample("swipe", {
        volume: isDelicate ? 0.42 : 0.56,
        rate: isDelicate ? 1.18 : 1.02,
        jitter: 0.05,
        pan: (Math.random() - 0.5) * 0.16,
        maxDuration: 0.34,
        fadeOut: 0.05,
      });
    }
  }

  /**
   * Real recorded dog barks alternating between crisp street bark & deeper labrador bark.
   */
  public playDogBark(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastBarkAt < 0.35) return;
    this.lastBarkAt = now;

    const key = DOG_BARK_KEYS[this.barkCycle % DOG_BARK_KEYS.length];
    this.barkCycle++;

    this.playSample(key, {
      volume: key === "dogBark1" ? 0.7 : 0.66,
      rate: 1.0,
      jitter: 0.06,
      pan: (Math.random() - 0.5) * 0.24,
      maxDuration: 0.78,
      fadeIn: 0.005,
      fadeOut: 0.04,
    });
  }

  /**
   * Crisp stylized game cat hiss + soft impact thud when taking damage / losing a life.
   */
  public playHurt(): void {
    this.playSample("hiss", {
      volume: 0.66,
      rate: 1.02,
      jitter: 0.04,
      maxDuration: 0.42,
      fadeIn: 0.005,
      fadeOut: 0.05,
    });
    this.playSample("hit", {
      volume: 0.44,
      rate: 0.9,
      jitter: 0.04,
      maxDuration: 0.28,
      fadeOut: 0.06,
      lowpassHz: 2400,
    });
  }

  /**
   * Bright rewarding chime when shedding plump weight restores +1 life.
   */
  public playHealLife(): void {
    this.playSample("pickup", {
      volume: 0.54,
      rate: 1.14,
      jitter: 0.02,
      pan: -0.12,
      maxDuration: 0.65,
      fadeOut: 0.09,
    });
    this.playSample("give", {
      volume: 0.52,
      rate: 1.18,
      jitter: 0.02,
      delay: 0.085,
      pan: 0.12,
      maxDuration: 0.85,
      fadeOut: 0.12,
    });
  }

  /**
   * Warm reward chime paired with real gentle cat purring when comforting a sad human.
   */
  public playComfort(): void {
    this.playSample("give", {
      volume: 0.48,
      rate: 0.94,
      jitter: 0.02,
      maxDuration: 0.95,
      fadeOut: 0.15,
    });
    this.playSample("purr", {
      volume: 0.58,
      rate: 1.0,
      jitter: 0.02,
      delay: 0.06,
      offset: 0.2,
      maxDuration: 1.2,
      fadeIn: 0.16,
      fadeOut: 0.3,
      lowpassHz: 3000,
    });
  }

  // ---------------------------------------------------------------------------
  // Subtle Optional Night-Breeze Rooftop Ambience
  // ---------------------------------------------------------------------------

  private startAmbientRig(): void {
    if (this.ambientRig) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const busGain = ctx.createGain();
    busGain.gain.setValueAtTime(0.0001, now);
    busGain.gain.linearRampToValueAtTime(1, now + 1.4);
    this.connectToMaster(ctx, busGain);

    // 1. Calming rooftop night-breeze (gently modulated pink noise)
    const breezeSource = ctx.createBufferSource();
    breezeSource.buffer = this.getPinkNoiseBuffer(ctx);
    breezeSource.loop = true;

    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = "bandpass";
    breezeFilter.frequency.setValueAtTime(340, now);
    breezeFilter.Q.setValueAtTime(0.85, now);

    const breezeLfo = ctx.createOscillator();
    const breezeLfoGain = ctx.createGain();
    breezeLfo.type = "sine";
    breezeLfo.frequency.setValueAtTime(0.09, now);
    breezeLfoGain.gain.setValueAtTime(115, now);
    breezeLfo.connect(breezeLfoGain);
    breezeLfoGain.connect(breezeFilter.frequency);

    const breezeGain = ctx.createGain();
    breezeGain.gain.setValueAtTime(0.026, now);

    breezeSource.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(busGain);

    breezeSource.start(now);
    breezeLfo.start(now);

    // 2. Super subtle warm pentatonic pad
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.setValueAtTime(640, now);
    padFilter.Q.setValueAtTime(0.7, now);

    const padLfo = ctx.createOscillator();
    const padLfoGain = ctx.createGain();
    padLfo.type = "sine";
    padLfo.frequency.setValueAtTime(0.07, now);
    padLfoGain.gain.setValueAtTime(130, now);
    padLfo.connect(padLfoGain);
    padLfoGain.connect(padFilter.frequency);

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.02, now);
    padFilter.connect(padGain);
    padGain.connect(busGain);

    const initialVoicing = PENTATONIC_VOICINGS[0];
    const padOscs: OscillatorNode[] = initialVoicing.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 1) * 4.5, now);
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(idx === 0 ? 0.5 : 0.28, now);
      osc.connect(voiceGain);
      voiceGain.connect(padFilter);
      osc.start(now);
      return osc;
    });
    padLfo.start(now);

    let chordIdx = 0;
    const chordTimer = setInterval(() => {
      if (!this.ctx || !this.ambientRig) return;
      chordIdx = (chordIdx + 1) % PENTATONIC_VOICINGS.length;
      const target = PENTATONIC_VOICINGS[chordIdx];
      const t = this.ctx.currentTime;
      padOscs.forEach((osc, i) => {
        osc.frequency.setTargetAtTime(target[i], t, 1.1);
      });
    }, 7500);

    this.ambientRig = {
      busGain,
      breezeSource,
      breezeLfo,
      padLfo,
      padOscs,
      chordTimer,
    };
  }

  private stopAmbientRig(): void {
    const rig = this.ambientRig;
    if (!rig) return;
    this.ambientRig = null;

    if (rig.chordTimer !== null) {
      clearInterval(rig.chordTimer);
    }

    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    rig.busGain.gain.cancelScheduledValues(now);
    rig.busGain.gain.setValueAtTime(rig.busGain.gain.value, now);
    rig.busGain.gain.linearRampToValueAtTime(0, now + 0.45);

    const stopAt = now + 0.5;
    rig.breezeSource.onended = () => {
      try {
        rig.busGain.disconnect();
      } catch {
        // Ignore already disconnected node
      }
    };
    try {
      rig.breezeSource.stop(stopAt);
      rig.breezeLfo.stop(stopAt);
      rig.padLfo.stop(stopAt);
      for (const osc of rig.padOscs) {
        osc.stop(stopAt);
      }
    } catch {
      // Ignore if context already closed or source already stopped
    }
  }
}
