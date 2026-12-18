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
