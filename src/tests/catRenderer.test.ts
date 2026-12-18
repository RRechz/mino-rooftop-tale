import { describe, expect, it } from "vitest";
import { SoundEngine } from "../engine/audio";
import { drawAmbientCat, drawHeroCat, drawOffscreenCatIndicators } from "../engine/catRenderer";
import { PALETTE } from "../engine/palette";
import { createCat } from "../engine/physics";
import type { CatAnimState, CatEntity, CatIdleBehavior, CoatStyle } from "../engine/types";

interface RecordedCall {
  method: string;
  args: unknown[];
}

interface MockCanvasResult {
  ctx: CanvasRenderingContext2D;
  calls: RecordedCall[];
  colorsUsed: string[];
  maxLineWidth: () => number;
  getSaveDepth: () => number;
  getMinSaveDepth: () => number;
  getNonFiniteCalls: () => RecordedCall[];
}

const ALLOWED_HEX = new Set<string>(Object.values(PALETTE).map((c) => c.toUpperCase()));
const ALLOWED_RGB = new Set<string>([
  "246,244,238", // cream #F6F4EE
  "230,225,215", // mist #E6E1D7
  "190,187,173", // taupe #BEBBAD
  "119,119,119", // slate #777777
  "51,51,51",    // graphite #333333
  "17,17,17",    // ink #111111
]);

function isStrictPaletteColor(color: string): boolean {
  const trimmed = color.trim();
  if (ALLOWED_HEX.has(trimmed.toUpperCase())) return true;
  const rgbaMatch = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/.exec(trimmed);
  if (rgbaMatch) {
    const rgbKey = `${rgbaMatch[1]},${rgbaMatch[2]},${rgbaMatch[3]}`;
    const alpha = Number(rgbaMatch[4]);
    return ALLOWED_RGB.has(rgbKey) && Number.isFinite(alpha) && alpha >= 0 && alpha <= 1;
  }
  return false;
}

function createMockCanvas2D(): MockCanvasResult {
  const calls: RecordedCall[] = [];
  const nonFiniteCalls: RecordedCall[] = [];
  const colorsUsed: string[] = [];
  let saveDepth = 0;
  let minSaveDepth = 0;
  let fillStyleVal: string | CanvasGradient = PALETTE.ink;
  let strokeStyleVal: string | CanvasGradient = PALETTE.ink;
  let lineWidthVal = 1;
  let observedMaxLineWidth = 1;

  const record = (method: string, args: unknown[]) => {
    const entry = { method, args };
    calls.push(entry);
    for (const arg of args) {
      if (typeof arg === "number" && !Number.isFinite(arg)) {
        nonFiniteCalls.push(entry);
        break;
      }
    }
  };

  const trackColor = (val: string | CanvasGradient) => {
    if (typeof val === "string") {
      colorsUsed.push(val);
    }
  };

  const mockGradient = {
    addColorStop: (offset: number, color: string) => {
      colorsUsed.push(color);
      record("gradient.addColorStop", [offset, color]);
    },
  };

  const ctx = {
    get fillStyle() {
      return fillStyleVal;
    },
    set fillStyle(val: string | CanvasGradient) {
      fillStyleVal = val;
      trackColor(val);
    },
    get strokeStyle() {
      return strokeStyleVal;
    },
    set strokeStyle(val: string | CanvasGradient) {
      strokeStyleVal = val;
      trackColor(val);
    },
    get lineWidth() {
      return lineWidthVal;
    },
    set lineWidth(val: number) {
      lineWidthVal = val;
      if (Number.isFinite(val) && val > observedMaxLineWidth) {
        observedMaxLineWidth = val;
      }
    },
    lineCap: "butt",
    lineJoin: "miter",
    globalAlpha: 1,
    font: "10px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    lineDashOffset: 0,

    save: () => {
      saveDepth += 1;
      record("save", []);
    },
    restore: () => {
      saveDepth -= 1;
      if (saveDepth < minSaveDepth) minSaveDepth = saveDepth;
      record("restore", []);
    },
    translate: (x: number, y: number) => record("translate", [x, y]),
    scale: (x: number, y: number) => record("scale", [x, y]),
    rotate: (angle: number) => record("rotate", [angle]),
    beginPath: () => record("beginPath", []),
    closePath: () => record("closePath", []),
    moveTo: (x: number, y: number) => record("moveTo", [x, y]),
    lineTo: (x: number, y: number) => record("lineTo", [x, y]),
    quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) =>
      record("quadraticCurveTo", [cpx, cpy, x, y]),
    bezierCurveTo: (
      cp1x: number,
      cp1y: number,
      cp2x: number,
      cp2y: number,
      x: number,
      y: number,
    ) => record("bezierCurveTo", [cp1x, cp1y, cp2x, cp2y, x, y]),
    arc: (
      x: number,
      y: number,
      radius: number,
      startAngle: number,
      endAngle: number,
      counterclockwise?: boolean,
    ) => record("arc", [x, y, radius, startAngle, endAngle, counterclockwise]),
    ellipse: (
      x: number,
      y: number,
      radiusX: number,
      radiusY: number,
      rotation: number,
      startAngle: number,
      endAngle: number,
      counterclockwise?: boolean,
    ) =>
      record("ellipse", [
        x,
        y,
        radiusX,
        radiusY,
        rotation,
        startAngle,
        endAngle,
        counterclockwise,
      ]),
    roundRect: (x: number, y: number, w: number, h: number, radii?: number | number[]) =>
      record("roundRect", [x, y, w, h, radii]),
    rect: (x: number, y: number, w: number, h: number) => record("rect", [x, y, w, h]),
    fill: () => record("fill", []),
    stroke: () => record("stroke", []),
    clip: () => record("clip", []),
    setLineDash: (segments: number[]) => record("setLineDash", [segments]),
    fillText: (text: string, x: number, y: number) => record("fillText", [text, x, y]),
    measureText: (text: string) => ({ width: text.length * 7 }),
    createRadialGradient: (
      x0: number,
      y0: number,
      r0: number,
      x1: number,
      y1: number,
      r1: number,
    ) => {
      record("createRadialGradient", [x0, y0, r0, x1, y1, r1]);
      return mockGradient;
    },
  } as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    calls,
    colorsUsed,
    maxLineWidth: () => observedMaxLineWidth,
    getSaveDepth: () => saveDepth,
    getMinSaveDepth: () => minSaveDepth,
    getNonFiniteCalls: () => nonFiniteCalls,
  };
}

function assertStrictMonochrome(mock: MockCanvasResult): void {
  expect(mock.colorsUsed.length).toBeGreaterThan(0);
  const invalid = mock.colorsUsed.filter((c) => !isStrictPaletteColor(c));
  expect(invalid).toEqual([]);
}

function makeCat(overrides: Partial<CatEntity> = {}): CatEntity {
  const base = createCat(
    overrides.id ?? "p1",
    overrides.name ?? "Mino",
    overrides.x ?? 240,
    overrides.y ?? 360,
    overrides.weight ?? 25,
    overrides.coatStyle,
  );
  return { ...base, ...overrides };
}

describe("catRenderer", () => {
  const coats: readonly CoatStyle[] = ["tuxedo", "calico-mono", "tabby", "van"];
  const states: readonly CatAnimState[] = ["idle", "run", "jump", "fall", "slam"];
  const weights: readonly number[] = [10, 52, 88]; // light, normal, heavy
  const idleBehaviors: readonly CatIdleBehavior[] = [
    "none",
    "sit",
    "groom",
    "stretch",
    "sleep",
    "tailchase",
    "pace",
    "coop_boop",
    "coop_groom",
  ];

  it("renders all 4 coat styles x 5 anim states x 3 weight tiers with balanced save/restore, zero NaN, and strict 6-color palette", () => {
    for (const coatStyle of coats) {
      for (const animState of states) {
        for (const weight of weights) {
          const mock = createMockCanvas2D();
          const cat = makeCat({
            coatStyle,
            animState,
            weight,
            vx: animState === "run" ? 320 : animState === "jump" ? 190 : 0,
            vy:
              animState === "jump"
                ? -420
                : animState === "fall"
                  ? 380
                  : animState === "slam"
                    ? 860
                    : 0,
            grounded: animState === "idle" || animState === "run",
            slamming: animState === "slam",
            animTime: 1.45,
          });

          expect(() =>
            drawHeroCat(mock.ctx, cat, {
              time: 2.35,
              showNameTag: false,
            }),
          ).not.toThrow();

          expect(mock.getSaveDepth()).toBe(0);
          expect(mock.getMinSaveDepth()).toBeGreaterThanOrEqual(0);
          expect(mock.getNonFiniteCalls()).toEqual([]);
          expect(mock.calls.length).toBeGreaterThan(25);
          assertStrictMonochrome(mock);
        }
      }
    }
  });

  it("sweeps ears backward smoothly when running at high vx compared to idle", () => {
    const mockIdle = createMockCanvas2D();
    const mockFastRun = createMockCanvas2D();

    const idleCat = makeCat({ animState: "idle", grounded: true, vx: 0, animTime: 1.0 });
    const fastRunCat = makeCat({ animState: "run", grounded: true, vx: 340, animTime: 1.0 });

    drawHeroCat(mockIdle.ctx, idleCat, { time: 1.0, showNameTag: false });
    drawHeroCat(mockFastRun.ctx, fastRunCat, { time: 1.0, showNameTag: false });

    expect(mockFastRun.getSaveDepth()).toBe(0);
    expect(mockFastRun.getNonFiniteCalls()).toEqual([]);
    assertStrictMonochrome(mockFastRun);

    const minRotIdle = Math.min(
      ...mockIdle.calls.filter((c) => c.method === "rotate").map((c) => Number(c.args[0])),
    );
    const minRotRun = Math.min(
      ...mockFastRun.calls.filter((c) => c.method === "rotate").map((c) => Number(c.args[0])),
    );
    // Running at high vx sweeps ears backward (more negative rotation angle)
    expect(minRotRun).toBeLessThan(minRotIdle - 0.25);
  });

  it("renders every CatIdleBehavior cleanly with zero NaN, balanced save/restore, and strict 6-color palette", () => {
    for (const idleBehavior of idleBehaviors) {
      for (const coatStyle of coats) {
        const mock = createMockCanvas2D();
        const cat = makeCat({
          coatStyle,
          animState: "idle",
          grounded: true,
          idleBehavior,
          idleTimer: 12.5,
          idleBehaviorTimer: 3.4,
          animTime: 4.2,
        });

        expect(() => drawHeroCat(mock.ctx, cat, { time: 5.1, showNameTag: false })).not.toThrow();
        expect(mock.getSaveDepth()).toBe(0);
        expect(mock.getMinSaveDepth()).toBeGreaterThanOrEqual(0);
        expect(mock.getNonFiniteCalls()).toEqual([]);
        assertStrictMonochrome(mock);

        if (idleBehavior === "sleep") {
          const texts = mock.calls
            .filter((c) => c.method === "fillText")
            .map((c) => String(c.args[0]));
          expect(texts).toContain("z");
          expect(texts).toContain("Z");
        }
      }
    }
  });

  it("renders paw/claw swipe slash arcs scaled by breed swipePower (Tabby powerhouse vs Van delicate)", () => {
    const mockTabby = createMockCanvas2D();
    const mockVan = createMockCanvas2D();

    const tabby = makeCat({
      coatStyle: "tabby",
      animState: "idle",
      grounded: true,
      swipeTimer: 0.14,
      swipePower: 3.0,
    });
    const van = makeCat({
      coatStyle: "van",
      animState: "idle",
      grounded: true,
      swipeTimer: 0.14,
      swipePower: 1.0,
    });

    drawHeroCat(mockTabby.ctx, tabby, { time: 2.0, showNameTag: false });
    drawHeroCat(mockVan.ctx, van, { time: 2.0, showNameTag: false });

    expect(mockTabby.getSaveDepth()).toBe(0);
    expect(mockVan.getSaveDepth()).toBe(0);
    expect(mockTabby.getNonFiniteCalls()).toEqual([]);
    expect(mockVan.getNonFiniteCalls()).toEqual([]);
    assertStrictMonochrome(mockTabby);
    assertStrictMonochrome(mockVan);

    // Tabby draws triple bold crescent arcs + inner cream gleams (more arc calls than Van's dainty arc)
    const tabbyArcs = mockTabby.calls.filter((c) => c.method === "arc").length;
    const vanArcs = mockVan.calls.filter((c) => c.method === "arc").length;
    expect(tabbyArcs).toBeGreaterThan(vanArcs);
  });

  it("renders meow ripples and upright floating speech tag (both custom text and default fallback)", () => {
    const mockCustom = createMockCanvas2D();
    const mockDefault = createMockCanvas2D();

    const catCustom = makeCat({
      facing: -1,
      meowTimer: 0.85,
      meowText: "miyaaav~",
      grounded: true,
    });
    const catDefault = makeCat({
      facing: 1,
      meowTimer: 0.72,
      meowText: undefined,
      grounded: true,
    });

    drawHeroCat(mockCustom.ctx, catCustom, { time: 1.5, showNameTag: false });
    drawHeroCat(mockDefault.ctx, catDefault, { time: 1.5, showNameTag: false });

    expect(mockCustom.getSaveDepth()).toBe(0);
    expect(mockDefault.getSaveDepth()).toBe(0);
    expect(mockCustom.getNonFiniteCalls()).toEqual([]);
    expect(mockDefault.getNonFiniteCalls()).toEqual([]);
    assertStrictMonochrome(mockCustom);
    assertStrictMonochrome(mockDefault);

    expect(mockCustom.calls.some((c) => c.method === "fillText" && c.args[0] === "miyaaav~")).toBe(
      true,
    );
    expect(mockDefault.calls.some((c) => c.method === "fillText" && c.args[0] === "miyav!")).toBe(
      true,
    );
  });

  it("renders pettedTimer, invulnTimer blink, and healFlashTimer (+1 CAN sparkle halo) cleanly", () => {
    const mock = createMockCanvas2D();
    const cat = makeCat({
      grounded: true,
      pettedTimer: 0.9,
      invulnTimer: 1.1,
      healFlashTimer: 0.85,
    });

    drawHeroCat(mock.ctx, cat, { time: 3.3, showNameTag: true });

    expect(mock.getSaveDepth()).toBe(0);
    expect(mock.getMinSaveDepth()).toBeGreaterThanOrEqual(0);
    expect(mock.getNonFiniteCalls()).toEqual([]);
    assertStrictMonochrome(mock);

    const texts = mock.calls.filter((c) => c.method === "fillText").map((c) => String(c.args[0]));
    expect(texts).toContain("+1 CAN");
    expect(texts).toContain("Mino");
  });

  it("drawAmbientCat renders neighborhood cats across coats, resting/active, facing, and meow speech", () => {
    for (const coatStyle of coats) {
      for (const resting of [false, true]) {
        for (const facing of [1, -1] as const) {
          const mock = createMockCanvas2D();
          const meowTimer = resting ? 0 : 0.75;
          const speechText = resting ? undefined : "Mrrp! Çatıdan git!";

          expect(() =>
            drawAmbientCat(
              mock.ctx,
              320,
              420,
              coatStyle,
              facing,
              2.6,
              meowTimer,
              resting,
              speechText,
            ),
          ).not.toThrow();

          expect(mock.getSaveDepth()).toBe(0);
          expect(mock.getMinSaveDepth()).toBeGreaterThanOrEqual(0);
          expect(mock.getNonFiniteCalls()).toEqual([]);
          assertStrictMonochrome(mock);

          if (!resting) {
            expect(
              mock.calls.some((c) => c.method === "fillText" && c.args[0] === speechText),
            ).toBe(true);
          }
        }
      }
    }
  });

  it("renders happy ^w^ expression when justAteTimer > 0 without errors or NaN", () => {
    const mock = createMockCanvas2D();
    const cat = makeCat({ id: "p1", weight: 62, animState: "idle", grounded: true });

    drawHeroCat(mock.ctx, cat, {
      time: 4.1,
      showNameTag: true,
      justAteTimer: 0.45,
    });

    expect(mock.getSaveDepth()).toBe(0);
    expect(mock.getNonFiniteCalls()).toEqual([]);
    assertStrictMonochrome(mock);
    expect(mock.calls.some((c) => c.method === "fillText" && c.args[0] === "Mino")).toBe(true);
  });

  it("renders burn zoomies aura & effort puffs when burnTimer > 0", () => {
    const mockNormal = createMockCanvas2D();
    const mockBurn = createMockCanvas2D();
    const normalCat = makeCat({ animState: "run", vx: 320, grounded: true, burnTimer: 0 });
    const burnCat = makeCat({ animState: "run", vx: 430, grounded: true, burnTimer: 0.16 });

    drawHeroCat(mockNormal.ctx, normalCat, { time: 1.2, showNameTag: false });
    drawHeroCat(mockBurn.ctx, burnCat, { time: 1.2, showNameTag: false });

    expect(mockBurn.getSaveDepth()).toBe(0);
    expect(mockBurn.getNonFiniteCalls()).toEqual([]);
    assertStrictMonochrome(mockBurn);
    expect(mockBurn.calls.some((c) => c.method === "createRadialGradient")).toBe(true);
    expect(mockNormal.calls.some((c) => c.method === "createRadialGradient")).toBe(false);
  });

  it("renders distinct accessories for p1 (Mino collar/bell) and p2 (Sora fluttering scarf)", () => {
    const mockP1 = createMockCanvas2D();
    const mockP2 = createMockCanvas2D();

    const mino = makeCat({
      id: "p1",
      name: "Mino",
      coatStyle: "tuxedo",
      animState: "run",
      vx: 260,
      grounded: true,
    });
    const sora = makeCat({
      id: "p2",
      name: "Sora",
      coatStyle: "tuxedo",
      animState: "run",
      vx: 260,
      grounded: true,
    });

    drawHeroCat(mockP1.ctx, mino, { time: 3.0, showNameTag: true });
    drawHeroCat(mockP2.ctx, sora, { time: 3.0, showNameTag: true });

    expect(mockP1.getSaveDepth()).toBe(0);
    expect(mockP2.getSaveDepth()).toBe(0);
    expect(mockP1.getNonFiniteCalls()).toEqual([]);
    expect(mockP2.getNonFiniteCalls()).toEqual([]);
    assertStrictMonochrome(mockP1);
    assertStrictMonochrome(mockP2);

    // Sora's 2 fluttering scarf ribbons issue extra quadraticCurveTo strokes compared to Mino's bell collar
    const p1QuadCount = mockP1.calls.filter((c) => c.method === "quadraticCurveTo").length;
    const p2QuadCount = mockP2.calls.filter((c) => c.method === "quadraticCurveTo").length;
    expect(p2QuadCount).toBeGreaterThan(p1QuadCount);
  });

  it("handles idle blinking, facing left (-1), and defensive non-finite inputs cleanly", () => {
    const mock = createMockCanvas2D();
    const cat = makeCat({
      facing: -1,
      animState: "idle",
      grounded: true,
      animTime: 3.75, // inside blink window
      squashX: Number.NaN,
      squashY: Number.POSITIVE_INFINITY,
      swipePower: Number.NaN,
    });

    drawHeroCat(mock.ctx, cat, { time: 5.0, showNameTag: false });

    expect(mock.getSaveDepth()).toBe(0);
    expect(mock.getNonFiniteCalls()).toEqual([]);
    assertStrictMonochrome(mock);
  });

  it("drawOffscreenCatIndicators renders pills only for offscreen/edge cats with balanced save/restore", () => {
    const mock = createMockCanvas2D();
    const onScreenMino = makeCat({ id: "p1", name: "Mino", x: 400, y: 300 });
    const offLeftSora = makeCat({ id: "p2", name: "Sora", x: -120, y: 260 });
    const offRightCat = makeCat({ id: "p2", name: "Neko", x: 1120, y: 520 });

    drawOffscreenCatIndicators(
      mock.ctx,
      [onScreenMino, offLeftSora, offRightCat],
      0,
      0,
      800,
      600,
      2.5,
    );

    expect(mock.getSaveDepth()).toBe(0);
    expect(mock.getMinSaveDepth()).toBeGreaterThanOrEqual(0);
    expect(mock.getNonFiniteCalls()).toEqual([]);
    assertStrictMonochrome(mock);

    const labels = mock.calls
      .filter((c) => c.method === "fillText")
      .map((c) => c.args[0]);
    expect(labels).toContain("SORA");
    expect(labels).toContain("NEKO");
    expect(labels).not.toContain("MINO");
  });
});

describe("SoundEngine feline & world procedural cues", () => {
  it("safely no-ops all new audio methods when AudioContext is unavailable", () => {
    const sound = new SoundEngine();
    expect(() => sound.playMeow(25, 0)).not.toThrow();
    expect(() => sound.playMeow(85, 2)).not.toThrow();
    expect(() => sound.playPurr()).not.toThrow();
    expect(() => sound.playSwipe(3.0)).not.toThrow();
    expect(() => sound.playSwipe(1.0)).not.toThrow();
    expect(() => sound.playDogBark()).not.toThrow();
    expect(() => sound.playHurt()).not.toThrow();
    expect(() => sound.playHealLife()).not.toThrow();
    expect(() => sound.playComfort()).not.toThrow();
  });

  it("preloads real audio samples and schedules valid AudioBufferSourceNodes for all cues", async () => {
    const scheduledParams: number[] = [];
    const fetchedUrls: string[] = [];
    let startedSources = 0;

    const makeParam = () => ({
      value: 1,
      setValueAtTime: (v: number, t: number) => {
        scheduledParams.push(v, t);
      },
      linearRampToValueAtTime: (v: number, t: number) => {
        scheduledParams.push(v, t);
      },
      exponentialRampToValueAtTime: (v: number, t: number) => {
        expect(v).toBeGreaterThan(0);
        scheduledParams.push(v, t);
      },
      cancelScheduledValues: () => {},
      setTargetAtTime: () => {},
    });

    const makeNode = () => ({
      connect: () => {},
      disconnect: () => {},
    });

    class FakeAudioContext {
      public currentTime = 1.0;
      public sampleRate = 44100;
      public state = "running";
      public destination = makeNode();
      public resume = () => Promise.resolve();
      public createGain = () => ({ ...makeNode(), gain: makeParam() });
      public createOscillator = () => ({
        ...makeNode(),
        type: "sine",
        frequency: makeParam(),
        detune: makeParam(),
        start: () => {},
        stop: () => {},
      });
      public createBiquadFilter = () => ({
        ...makeNode(),
        type: "lowpass",
        frequency: makeParam(),
        Q: makeParam(),
      });
      public createBuffer = (_channels: number, length: number, sampleRate: number) => ({
        duration: length / sampleRate,
        sampleRate,
        getChannelData: () => new Float32Array(length),
      });
      public decodeAudioData = async () => ({
        duration: 1.8,
        sampleRate: 44100,
        getChannelData: () => new Float32Array(44100),
      });
      public createBufferSource = () => ({
        ...makeNode(),
        buffer: null,
        loop: false,
        playbackRate: makeParam(),
        start: () => {
          startedSources++;
        },
        stop: () => {},
      });
      public createStereoPanner = () => ({
        ...makeNode(),
        pan: makeParam(),
      });
    }

    const prevWindow = (globalThis as Record<string, unknown>).window;
    const prevFetch = (globalThis as Record<string, unknown>).fetch;
    (globalThis as Record<string, unknown>).window = { AudioContext: FakeAudioContext };
    (globalThis as Record<string, unknown>).fetch = async (url: string) => {
      fetchedUrls.push(String(url));
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => new ArrayBuffer(16),
      };
    };

    try {
      const sound = new SoundEngine();
      sound.preload();
      await new Promise((r) => setTimeout(r, 15));

      expect(fetchedUrls.length).toBeGreaterThanOrEqual(17);
      expect(fetchedUrls.some((u) => u.includes("meow-1.ogg"))).toBe(true);
      expect(fetchedUrls.some((u) => u.includes("purr.ogg"))).toBe(true);
      expect(fetchedUrls.some((u) => u.includes("dog-bark-1.ogg"))).toBe(true);

      expect(() => {
        sound.playMeow(12, 0);
        sound.playPurr();
        sound.playSwipe(3.0);
        sound.playSwipe(1.5);
        sound.playSwipe(1.0);
        sound.playDogBark();
        sound.playHurt();
        sound.playHealLife();
        sound.playComfort();
        sound.playJump(24);
        sound.playLand(0.8, 78);
        sound.playStep(25);
        sound.playKibble();
        sound.playCan();
        sound.playBreak();
        sound.playBurn();
        sound.playCheckpoint();
      }).not.toThrow();

      expect(startedSources).toBeGreaterThanOrEqual(18);
      expect(scheduledParams.length).toBeGreaterThan(80);
      expect(scheduledParams.every((n) => Number.isFinite(n))).toBe(true);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
      if (prevFetch === undefined) {
        delete (globalThis as Record<string, unknown>).fetch;
      } else {
        (globalThis as Record<string, unknown>).fetch = prevFetch;
      }
    }
  });
});
