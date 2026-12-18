/**
 * Zero-dependency Web Audio synthesizer for warm, cozy foley sounds and subtle rooftop ambience.
 * Works offline on Web, Android WebView, and Windows WebView2/Tauri.
 */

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

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private ambientEnabled = false;
  private ambientRig: AmbientRig | null = null;
  private stepPanSign = 1;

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

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      this.ctx = ctx;

      // Warm master chain: masterGain -> gentle low-pass warmth -> optional soft compressor -> destination
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.muted ? 0 : 1, ctx.currentTime);

      const warmth = ctx.createBiquadFilter();
      warmth.type = "lowpass";
      warmth.frequency.setValueAtTime(4600, ctx.currentTime);
      warmth.Q.setValueAtTime(0.65, ctx.currentTime);

      masterGain.connect(warmth);
      if (typeof ctx.createDynamicsCompressor === "function") {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-14, ctx.currentTime);
        comp.knee.setValueAtTime(16, ctx.currentTime);
        comp.ratio.setValueAtTime(4, ctx.currentTime);
        comp.attack.setValueAtTime(0.005, ctx.currentTime);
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
    return this.ctx;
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

  private getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.whiteNoiseBuffer && this.whiteNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.whiteNoiseBuffer;
    }
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = buffer;
    return buffer;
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
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
      b6 = white * 0.115926;
    }
    // Gentle loop crossfade at ends for seamless night-breeze looping
    const fadeLen = Math.min(Math.floor(ctx.sampleRate * 0.15), Math.floor(length / 4));
    for (let i = 0; i < fadeLen; i++) {
      const t = i / fadeLen;
      const tailIdx = length - fadeLen + i;
      data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
    }
    this.pinkNoiseBuffer = buffer;
    return buffer;
  }

  public playJump(weight: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const w = clamp01(weight / 100);
    const pitchScale = 1.18 - w * 0.48;

    // Warm primary leap voice (filtered triangle)
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(215 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime((460 - w * 110) * pitchScale, now + 0.11 + w * 0.02);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1900 - w * 850, now);
    filter.Q.setValueAtTime(1.1, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.115, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.145 + w * 0.025);

    osc.connect(filter);
    filter.connect(gain);
    this.connectToMaster(ctx, gain, (Math.random() - 0.5) * 0.12);
    osc.start(now);
    osc.stop(now + 0.18);

    // Subtle plump sub-spring body (warmer & stronger as weight increases)
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(118 * pitchScale, now);
    sub.frequency.exponentialRampToValueAtTime(180 * pitchScale, now + 0.09);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.032 + w * 0.048, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    sub.connect(subGain);
    this.connectToMaster(ctx, subGain);
    sub.start(now);
    sub.stop(now + 0.14);

    // Subtle airy puff for nimble light leaps
    if (w < 0.7) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.getWhiteNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(950, now);
      bp.frequency.exponentialRampToValueAtTime(1900, now + 0.06);
      bp.Q.setValueAtTime(1.6, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.022 * (1 - w), now + 0.01);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      noise.connect(bp);
      bp.connect(nGain);
      this.connectToMaster(ctx, nGain);
      noise.start(now);
      noise.stop(now + 0.07);
    }
  }

  public playLand(impact: number, weight: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const w = clamp01(weight / 100);
    const imp = clamp01(impact);

    // Core weight-scaled thud body
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const baseFreq = 142 - w * 70;
    const endFreq = 46 - w * 16;
    const dur = 0.115 + w * 0.085;

    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(26, endFreq), now + dur);

    lp.type = "lowpass";
    lp.frequency.setValueAtTime(520 - w * 180, now);

    const vol = Math.min(0.28, 0.055 + imp * (0.14 + w * 0.09));
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.02);

    osc.connect(lp);
    lp.connect(gain);
    this.connectToMaster(ctx, gain);
    osc.start(now);
    osc.stop(now + dur + 0.03);

    // Tactile rooftop paw-pad tap (filtered noise transient)
    const tap = ctx.createBufferSource();
    tap.buffer = this.getPinkNoiseBuffer(ctx);
    const tapFilter = ctx.createBiquadFilter();
    tapFilter.type = "bandpass";
    tapFilter.frequency.setValueAtTime(560 - w * 240, now);
    tapFilter.Q.setValueAtTime(1.2, now);
    const tapGain = ctx.createGain();
    tapGain.gain.setValueAtTime(0.001, now);
    tapGain.gain.linearRampToValueAtTime(0.045 + imp * 0.075, now + 0.005);
    tapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055 + w * 0.025);
    tap.connect(tapFilter);
    tapFilter.connect(tapGain);
    this.connectToMaster(ctx, tapGain);
    tap.start(now, Math.random() * 1.5);
    tap.stop(now + 0.09);

    // Extra deep rooftop structural resonance for heavy landings
    if (w >= 0.58 || imp >= 0.45) {
      const sub = ctx.createOscillator();
      const subLp = ctx.createBiquadFilter();
      const subGain = ctx.createGain();
      sub.type = "triangle";
      sub.frequency.setValueAtTime(84 - w * 26, now);
      sub.frequency.exponentialRampToValueAtTime(32, now + 0.16);
      subLp.type = "lowpass";
      subLp.frequency.setValueAtTime(210, now);
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(Math.min(0.18, 0.05 + imp * w * 0.15), now + 0.008);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      sub.connect(subLp);
      subLp.connect(subGain);
      this.connectToMaster(ctx, subGain);
      sub.start(now);
      sub.stop(now + 0.19);
    }
  }

  public playStep(weight: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const w = clamp01(weight / 100);
    const jitter = 0.94 + Math.random() * 0.12;
    this.stepPanSign = -this.stepPanSign;
    const pan = this.stepPanSign * 0.11;

    // Gentle rooftop pad brush
    const noise = ctx.createBufferSource();
    noise.buffer = this.getWhiteNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime((760 - w * 320) * jitter, now);
    bp.Q.setValueAtTime(1.6, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.02 + w * 0.024, now + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    noise.connect(bp);
    bp.connect(nGain);
    this.connectToMaster(ctx, nGain, pan);
    noise.start(now, Math.random() * 0.5);
    noise.stop(now + 0.032);

    // Soft warm paw thump (more noticeable as cat gets plumper)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime((155 - w * 65) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, (68 - w * 24) * jitter), now + 0.036);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.015 + w * 0.034, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

    osc.connect(gain);
    this.connectToMaster(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.046);
  }

  public playKibble(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pan = (Math.random() - 0.5) * 0.24;

    // Cozy tactile double-crunch noise bursts
    const crunches: readonly [number, number, number][] = [
      [0, 2150, 0.052],
      [0.027, 2750, 0.04],
    ];
    for (const [offset, freq, vol] of crunches) {
      const t = now + offset;
      const src = ctx.createBufferSource();
      src.buffer = this.getWhiteNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(freq * (0.94 + Math.random() * 0.12), t);
      bp.Q.setValueAtTime(2.4, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.024);
      src.connect(bp);
      bp.connect(g);
      this.connectToMaster(ctx, g, pan);
      src.start(t, Math.random() * 0.6);
      src.stop(t + 0.028);
    }

    // Warm marimba-like pickup pop
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(530, now);
    osc.frequency.exponentialRampToValueAtTime(790, now + 0.065);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(2400, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.088);

    osc.connect(lp);
    lp.connect(gain);
    this.connectToMaster(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playCan(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Subtle crisp pull-tab pop transient
    const pop = ctx.createBufferSource();
    pop.buffer = this.getWhiteNoiseBuffer(ctx);
    const popBp = ctx.createBiquadFilter();
    popBp.type = "bandpass";
    popBp.frequency.setValueAtTime(3100, now);
    popBp.Q.setValueAtTime(3.0, now);
    const popGain = ctx.createGain();
    popGain.gain.setValueAtTime(0.001, now);
    popGain.gain.linearRampToValueAtTime(0.036, now + 0.003);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
    pop.connect(popBp);
    popBp.connect(popGain);
    this.connectToMaster(ctx, popGain);
    pop.start(now, Math.random() * 0.4);
    pop.stop(now + 0.022);

    // Warm chime chord (A major + octave sparkle) with gentle stereo spread
    const notes: readonly [number, number][] = [
      [440.0, -0.22],
      [554.37, 0.2],
      [659.25, -0.14],
      [880.0, 0.16],
    ];
    notes.forEach(([freq, pan], i) => {
      const t = now + i * 0.052;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2600, t);
      lp.frequency.exponentialRampToValueAtTime(1100, t + 0.3);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.095, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      // Delicate sine harmonic bloom
      const harm = ctx.createOscillator();
      const harmGain = ctx.createGain();
      harm.type = "sine";
      harm.frequency.setValueAtTime(freq * 2, t);
      harmGain.gain.setValueAtTime(0.001, t);
      harmGain.gain.linearRampToValueAtTime(0.022, t + 0.012);
      harmGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

      osc.connect(gain);
      harm.connect(harmGain);
      gain.connect(lp);
      harmGain.connect(lp);
      this.connectToMaster(ctx, lp, pan);

      osc.start(t);
      osc.stop(t + 0.34);
      harm.start(t);
      harm.stop(t + 0.22);
    });
  }

  public playBreak(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Structural frame crack (warm low-passed sawtooth drop)
    const crack = ctx.createOscillator();
    const crackLp = ctx.createBiquadFilter();
    const crackGain = ctx.createGain();
    crack.type = "sawtooth";
    crack.frequency.setValueAtTime(170, now);
    crack.frequency.exponentialRampToValueAtTime(44, now + 0.16);
    crackLp.type = "lowpass";
    crackLp.frequency.setValueAtTime(560, now);
    crackLp.frequency.exponentialRampToValueAtTime(140, now + 0.16);
    crackGain.gain.setValueAtTime(0.001, now);
    crackGain.gain.linearRampToValueAtTime(0.145, now + 0.006);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    crack.connect(crackLp);
    crackLp.connect(crackGain);
    this.connectToMaster(ctx, crackGain);
    crack.start(now);
    crack.stop(now + 0.19);

    // 2. Skylight glass burst (bandpass noise)
    const burst = ctx.createBufferSource();
    burst.buffer = this.getWhiteNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1900, now);
    bp.frequency.exponentialRampToValueAtTime(850, now + 0.16);
    bp.Q.setValueAtTime(0.9, now);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(0.11, now + 0.005);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    burst.connect(bp);
    bp.connect(bGain);
    this.connectToMaster(ctx, bGain);
    burst.start(now, Math.random() * 0.3);
    burst.stop(now + 0.19);

    // 3. Staggered crystalline glass shard tinkles
    const shards: readonly [number, number, number][] = [
      [0.015, 1760, -0.32],
      [0.042, 2349, 0.28],
      [0.068, 2793, -0.18],
      [0.095, 3136, 0.34],
    ];
    for (const [offset, freq, pan] of shards) {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * (0.95 + Math.random() * 0.1), t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.036, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      this.connectToMaster(ctx, g, pan);
      osc.start(t);
      osc.stop(t + 0.095);
    }
  }

  public playBurn(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Airy zoomies breeze whoosh
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.getPinkNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(480, now);
    bp.frequency.exponentialRampToValueAtTime(1950, now + 0.09);
    bp.frequency.exponentialRampToValueAtTime(760, now + 0.17);
    bp.Q.setValueAtTime(1.5, now);
    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.095, now + 0.025);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.175);
    whoosh.connect(bp);
    bp.connect(wGain);
    this.connectToMaster(ctx, wGain);
    whoosh.start(now, Math.random() * 1.4);
    whoosh.stop(now + 0.185);

    // Brisk warm rising fifth dyad
    const dyad: readonly [number, number, number][] = [
      [330, 620, -0.14],
      [495, 880, 0.14],
    ];
    for (const [f0, f1, pan] of dyad) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.125);
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1850, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(lp);
      lp.connect(g);
      this.connectToMaster(ctx, g, pan);
      osc.start(now);
      osc.stop(now + 0.16);
    }
  }

  public playCheckpoint(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm rooftop lantern chime chord (G major pentatonic bloom)
    const notes: readonly [number, number][] = [
      [392.0, -0.2],
      [493.88, 0.2],
      [587.33, -0.12],
      [783.99, 0.14],
    ];
    notes.forEach(([freq, pan], i) => {
      const t = now + i * 0.078;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2200, t);
      lp.frequency.exponentialRampToValueAtTime(920, t + 0.48);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.088, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

      // Gentle warm fifth/octave triangle glow
      const glow = ctx.createOscillator();
      const glowGain = ctx.createGain();
      glow.type = "triangle";
      glow.frequency.setValueAtTime(freq * 2, t);
      glowGain.gain.setValueAtTime(0.001, t);
      glowGain.gain.linearRampToValueAtTime(0.016, t + 0.02);
      glowGain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

      osc.connect(gain);
      glow.connect(glowGain);
      gain.connect(lp);
      glowGain.connect(lp);
      this.connectToMaster(ctx, lp, pan);

      osc.start(t);
      osc.stop(t + 0.52);
      glow.start(t);
      glow.stop(t + 0.32);
    });
  }

  /**
   * Expressive formant-filtered feline meow ("mi-yaa-v"):
   * Sawtooth + warm triangle routed through two resonant bandpass formant filters
   * sweeping ~750Hz -> 1200Hz -> 600Hz, pitch scaled inversely with cat weight.
   */
  public playMeow(weight = 25, variant = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const w = clamp01((Number.isFinite(weight) ? weight : 25) / 100);
    const v = Math.abs(Math.trunc(Number.isFinite(variant) ? variant : 0)) % 3;

    // Weight-scaled fundamental pitch: light cat = bright higher meow, heavy chonk = deeper cozy meow
    const basePitch = (560 - w * 245) * (v === 1 ? 1.12 : v === 2 ? 0.94 : 1.0);
    const dur = (v === 1 ? 0.28 : v === 2 ? 0.44 : 0.36) + w * 0.05;
    const peakT = now + dur * (v === 1 ? 0.48 : 0.36);
    const endT = now + dur;
    const pan = (Math.random() - 0.5) * 0.16;

    // Carrier oscillators: rich harmonic sawtooth + warm triangle body
    const saw = ctx.createOscillator();
    const tri = ctx.createOscillator();
    saw.type = "sawtooth";
    tri.type = "triangle";

    const fStart = Math.max(120, basePitch * (v === 1 ? 0.86 : 0.92));
    const fPeak = Math.max(140, basePitch * (v === 1 ? 1.32 : 1.24));
    const fEnd = Math.max(110, basePitch * (v === 1 ? 1.14 : 0.74));

    saw.frequency.setValueAtTime(fStart, now);
    saw.frequency.exponentialRampToValueAtTime(fPeak, peakT);
    saw.frequency.exponentialRampToValueAtTime(fEnd, endT);

    tri.frequency.setValueAtTime(fStart * 0.996, now);
    tri.frequency.exponentialRampToValueAtTime(fPeak * 1.003, peakT);
    tri.frequency.exponentialRampToValueAtTime(fEnd * 0.997, endT);

    // Subtle organic vocal vibrato LFO
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.type = "sine";
    vib.frequency.setValueAtTime(6.2 + (1 - w) * 1.6, now);
    vibGain.gain.setValueAtTime(basePitch * 0.018, now);
    vib.connect(vibGain);
    vibGain.connect(saw.frequency);
    vibGain.connect(tri.frequency);

    const mix = ctx.createGain();
    const sawGain = ctx.createGain();
    const triGain = ctx.createGain();
    sawGain.gain.setValueAtTime(0.62, now);
    triGain.gain.setValueAtTime(0.48, now);
    saw.connect(sawGain);
    tri.connect(triGain);
    sawGain.connect(mix);
    triGain.connect(mix);

    // Dual parallel resonant bandpass formant filters: "mi" (750) -> "yaa" (1200) -> "v" (600)
    const fScale = 1.08 - w * 0.24;
    const formant1 = ctx.createBiquadFilter();
    formant1.type = "bandpass";
    formant1.Q.setValueAtTime(4.2, now);
    formant1.frequency.setValueAtTime(Math.max(200, 750 * fScale), now);
    formant1.frequency.exponentialRampToValueAtTime(Math.max(260, 1200 * fScale), peakT);
    formant1.frequency.exponentialRampToValueAtTime(Math.max(180, 600 * fScale), endT);

    const formant2 = ctx.createBiquadFilter();
    formant2.type = "bandpass";
    formant2.Q.setValueAtTime(5.0, now);
    formant2.frequency.setValueAtTime(Math.max(400, 2150 * fScale), now);
    formant2.frequency.exponentialRampToValueAtTime(Math.max(360, 1780 * fScale), peakT);
    formant2.frequency.exponentialRampToValueAtTime(Math.max(300, 1180 * fScale), endT);

    const f1Gain = ctx.createGain();
    const f2Gain = ctx.createGain();
    f1Gain.gain.setValueAtTime(0.88, now);
    f2Gain.gain.setValueAtTime(0.42, now);

    // Soft attack & warm tail envelope
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0008, now);
    env.gain.linearRampToValueAtTime(0.145, now + 0.038);
    env.gain.linearRampToValueAtTime(0.115, peakT + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0008, endT + 0.03);

    mix.connect(formant1);
    mix.connect(formant2);
    formant1.connect(f1Gain);
    formant2.connect(f2Gain);
    f1Gain.connect(env);
    f2Gain.connect(env);
    this.connectToMaster(ctx, env, pan);

    saw.start(now);
    tri.start(now);
    vib.start(now);
    saw.stop(endT + 0.04);
    tri.stop(endT + 0.04);
    vib.stop(endT + 0.04);
  }

  /**
   * Soft rhythmic low-frequency feline purr hum (~28Hz AM on a warm filtered tone).
   */
  public playPurr(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.64;

    const carrier = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    carrier.type = "sine";
    overtone.type = "triangle";
    carrier.frequency.setValueAtTime(54, now);
    carrier.frequency.linearRampToValueAtTime(50, now + dur);
    overtone.frequency.setValueAtTime(108, now);
    overtone.frequency.linearRampToValueAtTime(100, now + dur);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.32, now);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(240, now);
    lp.Q.setValueAtTime(1.1, now);

    // ~28Hz amplitude modulation motor for authentic cat purr rumble
    const amGain = ctx.createGain();
    amGain.gain.setValueAtTime(0.55, now);

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(28, now);
    lfoDepth.gain.setValueAtTime(0.42, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(amGain.gain);

    // Subtle soft breathing pink-noise texture
    const breath = ctx.createBufferSource();
    breath.buffer = this.getPinkNoiseBuffer(ctx);
    const breathLp = ctx.createBiquadFilter();
    breathLp.type = "bandpass";
    breathLp.frequency.setValueAtTime(160, now);
    breathLp.Q.setValueAtTime(1.4, now);
    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.025, now);
    breath.connect(breathLp);
    breathLp.connect(breathGain);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0008, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.14);
    env.gain.linearRampToValueAtTime(0.085, now + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    carrier.connect(lp);
    overtone.connect(overGain);
    overGain.connect(lp);
    lp.connect(amGain);
    breathGain.connect(amGain);
    amGain.connect(env);
    this.connectToMaster(ctx, env);

    carrier.start(now);
    overtone.start(now);
    lfo.start(now);
    breath.start(now, Math.random() * 1.2);

    const stopAt = now + dur + 0.03;
    carrier.stop(stopAt);
    overtone.stop(stopAt);
    lfo.stop(stopAt);
    breath.stop(stopAt);
  }

  /**
   * Crisp paw whoosh + claw snap scaled by breed swipe power:
   * - Tabby/Tekir (power >= 2.5): deeper sharper slash punch + crisp claw snap
   * - Van (power <= 1.1): light delicate aristocratic swish
   */
  public playSwipe(power = 1.5): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const safePower = Math.max(0.8, Math.min(3.5, Number.isFinite(power) ? power : 1.5));
    const p = clamp01((safePower - 1.0) / 2.0);
    const isStrong = safePower >= 2.5;
    const isDelicate = safePower <= 1.1;

    // 1. Airy paw whoosh noise sweep
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.getWhiteNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(isDelicate ? 2450 : 2100 - p * 450, now);
    bp.frequency.exponentialRampToValueAtTime(isDelicate ? 820 : 520 - p * 160, now + 0.11 + p * 0.05);
    bp.Q.setValueAtTime(isDelicate ? 2.1 : 1.25, now);

    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(isDelicate ? 0.048 : 0.085 + p * 0.075, now + 0.012);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12 + p * 0.05);

    whoosh.connect(bp);
    bp.connect(wGain);
    this.connectToMaster(ctx, wGain, (Math.random() - 0.5) * 0.16);
    whoosh.start(now, Math.random() * 0.5);
    whoosh.stop(now + 0.19);

    // 2. Crisp claw snap / soft paw pat transient
    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    if (isDelicate) {
      // Soft dainty pat pop
      snap.type = "sine";
      snap.frequency.setValueAtTime(420, now + 0.01);
      snap.frequency.exponentialRampToValueAtTime(240, now + 0.065);
      snapGain.gain.setValueAtTime(0.001, now + 0.01);
      snapGain.gain.linearRampToValueAtTime(0.036, now + 0.018);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      snap.connect(snapGain);
      this.connectToMaster(ctx, snapGain);
      snap.start(now + 0.01);
      snap.stop(now + 0.08);
    } else {
      // Sharp claw slash punch (extra strong for Tabby/Tekir!)
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(isStrong ? 2200 : 1400, now);
      lp.frequency.exponentialRampToValueAtTime(320, now + 0.11);

      snap.type = isStrong ? "sawtooth" : "triangle";
      snap.frequency.setValueAtTime(isStrong ? 440 : 340, now);
      snap.frequency.exponentialRampToValueAtTime(isStrong ? 88 : 120, now + 0.1);
      snapGain.gain.setValueAtTime(0.001, now);
      snapGain.gain.linearRampToValueAtTime(isStrong ? 0.15 : 0.085, now + 0.008);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      snap.connect(lp);
      lp.connect(snapGain);
      this.connectToMaster(ctx, snapGain);
      snap.start(now);
      snap.stop(now + 0.13);

      // Extra crisp high claw-glint transient for powerhouse Tabby
      if (isStrong) {
        const glint = ctx.createBufferSource();
        glint.buffer = this.getWhiteNoiseBuffer(ctx);
        const glintBp = ctx.createBiquadFilter();
        glintBp.type = "bandpass";
        glintBp.frequency.setValueAtTime(3200, now + 0.012);
        glintBp.Q.setValueAtTime(3.2, now + 0.012);
        const glintGain = ctx.createGain();
        glintGain.gain.setValueAtTime(0.001, now + 0.012);
        glintGain.gain.linearRampToValueAtTime(0.075, now + 0.018);
        glintGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        glint.connect(glintBp);
        glintBp.connect(glintGain);
        this.connectToMaster(ctx, glintGain);
        glint.start(now + 0.012, Math.random() * 0.4);
        glint.stop(now + 0.07);
      }
    }
  }

  /**
   * Punchy double-transient canine bark ("HAV!") using pitch-dropped triangle + bandpass noise burst.
   */
  public playDogBark(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Two crisp tightly spaced bark bursts ("HAV-hav!")
    const bursts: readonly [number, number, number, number][] = [
      [0, 1.0, 0.135, 0.17],
      [0.125, 1.08, 0.11, 0.115],
    ];

    for (const [offset, pitchMult, dur, vol] of bursts) {
      const t = now + offset;
      const tri = ctx.createOscillator();
      const saw = ctx.createOscillator();
      tri.type = "triangle";
      saw.type = "sawtooth";

      tri.frequency.setValueAtTime(240 * pitchMult, t);
      tri.frequency.exponentialRampToValueAtTime(315 * pitchMult, t + 0.022);
      tri.frequency.exponentialRampToValueAtTime(112 * pitchMult, t + dur);

      saw.frequency.setValueAtTime(195 * pitchMult, t);
      saw.frequency.exponentialRampToValueAtTime(98 * pitchMult, t + dur);

      const vocalBp = ctx.createBiquadFilter();
      vocalBp.type = "bandpass";
      vocalBp.frequency.setValueAtTime(760 * pitchMult, t);
      vocalBp.frequency.exponentialRampToValueAtTime(420 * pitchMult, t + dur);
      vocalBp.Q.setValueAtTime(1.8, t);

      const sawMix = ctx.createGain();
      sawMix.gain.setValueAtTime(0.4, t);

      const vGain = ctx.createGain();
      vGain.gain.setValueAtTime(0.001, t);
      vGain.gain.linearRampToValueAtTime(vol, t + 0.01);
      vGain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.015);

      tri.connect(vocalBp);
      saw.connect(sawMix);
      sawMix.connect(vocalBp);
      vocalBp.connect(vGain);
      this.connectToMaster(ctx, vGain, (Math.random() - 0.5) * 0.2);

      tri.start(t);
      saw.start(t);
      tri.stop(t + dur + 0.025);
      saw.stop(t + dur + 0.025);

      // Canine throat rasp bandpass noise burst
      const noise = ctx.createBufferSource();
      noise.buffer = this.getWhiteNoiseBuffer(ctx);
      const nBp = ctx.createBiquadFilter();
      nBp.type = "bandpass";
      nBp.frequency.setValueAtTime(1050 * pitchMult, t);
      nBp.frequency.exponentialRampToValueAtTime(460, t + dur * 0.8);
      nBp.Q.setValueAtTime(1.7, t);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, t);
      nGain.gain.linearRampToValueAtTime(vol * 0.55, t + 0.008);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.85);

      noise.connect(nBp);
      nBp.connect(nGain);
      this.connectToMaster(ctx, nGain);
      noise.start(t, Math.random() * 0.4);
      noise.stop(t + dur);
    }
  }

  /**
   * Short descending cat yelp + impact thump when losing a life.
   */
  public playHurt(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Expressive descending feline yelp
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.19);

    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1350, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.19);
    bp.Q.setValueAtTime(2.8, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.145, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    osc.connect(bp);
    bp.connect(gain);
    this.connectToMaster(ctx, gain);
    osc.start(now);
    osc.stop(now + 0.22);

    // 2. Brief low impact thump
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(150, now);
    thump.frequency.exponentialRampToValueAtTime(52, now + 0.12);
    tGain.gain.setValueAtTime(0.001, now);
    tGain.gain.linearRampToValueAtTime(0.14, now + 0.008);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    thump.connect(tGain);
    this.connectToMaster(ctx, tGain);
    thump.start(now);
    thump.stop(now + 0.15);
  }

  /**
   * Warm gentle ascending chime when shedding plump weight restores +1 life.
   */
  public playHealLife(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes: readonly [number, number][] = [
      [523.25, -0.18], // C5
      [659.25, 0.16],  // E5
      [783.99, -0.12], // G5
      [1046.5, 0.14],  // C6
    ];

    notes.forEach(([freq, pan], i) => {
      const t = now + i * 0.068;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2800, t);
      lp.frequency.exponentialRampToValueAtTime(1050, t + 0.46);

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.095, t + 0.016);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = "triangle";
      shimmer.frequency.setValueAtTime(freq * 2, t);
      sGain.gain.setValueAtTime(0.001, t);
      sGain.gain.linearRampToValueAtTime(0.02, t + 0.018);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(g);
      shimmer.connect(sGain);
      g.connect(lp);
      sGain.connect(lp);
      this.connectToMaster(ctx, lp, pan);

      osc.start(t);
      osc.stop(t + 0.5);
      shimmer.start(t);
      shimmer.stop(t + 0.3);
    });
  }

  /**
   * Soft cozy warm harmonic chord when comforting a sad human.
   */
  public playComfort(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm Fmaj9 lullaby chord strummed gently
    const voicing: readonly [number, number][] = [
      [349.23, -0.22], // F4
      [440.0, 0.18],   // A4
      [523.25, -0.14], // C5
      [659.25, 0.16],  // E5
      [783.99, 0.0],   // G5
    ];

    voicing.forEach(([freq, pan], i) => {
      const t = now + i * 0.042;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1950, t);
      lp.frequency.exponentialRampToValueAtTime(760, t + 0.7);

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i % 2 === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(0.062, t + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.72);

      osc.connect(g);
      g.connect(lp);
      this.connectToMaster(ctx, lp, pan);

      osc.start(t);
      osc.stop(t + 0.75);
    });
  }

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

    // 2. Super subtle warm pentatonic synth pad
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
    padGain.gain.setValueAtTime(0.022, now);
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

    // Slow dreamy pentatonic voicing drift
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
