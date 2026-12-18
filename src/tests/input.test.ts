import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyGamepadDeadzone,
  GAMEPAD_DEADZONE,
  InputManager,
  triggerInputRumble,
} from "../engine/input";
import { MenuFocusController, type FocusableMenuItem } from "../engine/menuNav";

interface MockGamepadOptions {
  axes?: number[];
  pressedButtons?: number[];
  buttonValues?: Record<number, number>;
  vibrationActuator?: {
    playEffect?: (
      type: "dual-rumble",
      params: {
        startDelay?: number;
        duration: number;
        weakMagnitude: number;
        strongMagnitude: number;
      },
    ) => Promise<string> | void;
  } | null;
}

function createMockGamepad(opts: MockGamepadOptions = {}): Gamepad {
  const pressedSet = new Set(opts.pressedButtons ?? []);
  const values = opts.buttonValues ?? {};
  const buttons = Array.from({ length: 16 }, (_, idx) => ({
    pressed: pressedSet.has(idx),
    touched: pressedSet.has(idx),
    value: values[idx] ?? (pressedSet.has(idx) ? 1 : 0),
  }));

  return {
    axes: opts.axes ?? [0, 0, 0, 0],
    buttons,
    connected: true,
    id: "Mock Standard Gamepad",
    index: 0,
    mapping: "standard",
    timestamp: 0,
    hapticActuators: [],
    vibrationActuator: opts.vibrationActuator,
  } as unknown as Gamepad;
}

function createMockButton(label: string, options?: { disabled?: boolean; hidden?: boolean; tagName?: string }) {
  const classes = new Set<string>(options?.hidden ? ["hidden"] : []);
  const attrs = new Map<string, string>();
  let focusCount = 0;
  let clickCount = 0;

  const item: FocusableMenuItem & {
    label: string;
    getFocusCount: () => number;
    getClickCount: () => number;
    hasClass: (cls: string) => boolean;
    getAttr: (name: string) => string | undefined;
  } = {
    label,
    disabled: options?.disabled ?? false,
    tagName: options?.tagName ?? "BUTTON",
    focus: () => {
      focusCount += 1;
    },
    click: () => {
      clickCount += 1;
    },
    classList: {
      contains: (cls: string) => classes.has(cls),
      add: (cls: string) => {
        classes.add(cls);
      },
      remove: (cls: string) => {
        classes.delete(cls);
      },
    },
    setAttribute: (name: string, value: string) => {
      attrs.set(name, value);
    },
    removeAttribute: (name: string) => {
      attrs.delete(name);
    },
    getFocusCount: () => focusCount,
    getClickCount: () => clickCount,
    hasClass: (cls: string) => classes.has(cls),
    getAttr: (name: string) => attrs.get(name),
  };

  return item;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("gamepad input, haptics, and menu navigation", () => {
  it("applies analog stick deadzone cleanly and ramps smoothly to full deflection", () => {
    expect(applyGamepadDeadzone(0)).toBe(0);
    expect(applyGamepadDeadzone(0.15)).toBe(0);
    expect(applyGamepadDeadzone(-GAMEPAD_DEADZONE)).toBe(0);

    const mid = applyGamepadDeadzone(0.61);
    expect(mid).toBeGreaterThan(0.45);
    expect(mid).toBeLessThan(0.55);

    expect(applyGamepadDeadzone(1)).toBe(1);
    expect(applyGamepadDeadzone(-1)).toBe(-1);
  });

  it("maps Gamepad 0 & 1 axes, D-pad, action buttons, and touch slam correctly", () => {
    let pads: Array<Gamepad | null> = [
      createMockGamepad({ axes: [0.1, 0], pressedButtons: [0, 1] }),
      createMockGamepad({ axes: [-1, 0], pressedButtons: [13] }),
    ];

    const onGamepadChange = vi.fn();
    const input = new InputManager({
      onGamepadChange,
      getGamepads: () => pads,
    });

    // Frame 1: axis within deadzone -> 0; A (0) & B (1) edge-triggered
    const p1Frame1 = input.sample("p1", true);
    expect(p1Frame1.moveX).toBe(0);
    expect(p1Frame1.jumpHeld).toBe(true);
    expect(p1Frame1.jumpPressed).toBe(true);
    expect(p1Frame1.burnPressed).toBe(true);
    expect(onGamepadChange).toHaveBeenCalledWith(2);

    // Frame 2: holding A/B does NOT re-trigger pressed flags; D-pad right overrides stick
    pads = [
      createMockGamepad({ axes: [-0.9, 0], pressedButtons: [0, 1, 15], buttonValues: { 7: 0.8 } }),
      createMockGamepad({ axes: [-1, 0], pressedButtons: [13] }),
    ];
    const p1Frame2 = input.sample("p1", true);
    expect(p1Frame2.moveX).toBe(1);
    expect(p1Frame2.jumpHeld).toBe(true);
    expect(p1Frame2.jumpPressed).toBe(false);
    expect(p1Frame2.burnPressed).toBe(false);
    expect(p1Frame2.slamHeld).toBe(true);

    // Player 2 reads Gamepad 1 independently
    const p2Frame = input.sample("p2", true);
    expect(p2Frame.moveX).toBe(-1);
    expect(p2Frame.slamHeld).toBe(true);

    // Touch slam activates slamHeld on P1 even without gamepad input
    pads = [];
    input.setTouchButton("slam", true);
    const p1Touch = input.sample("p1", false);
    expect(p1Touch.slamHeld).toBe(true);
    input.setTouchButton("slam", false);
    expect(input.sample("p1", false).slamHeld).toBe(false);
  });

  it("maps meow and paw swipe across keyboard (P1 & P2), W3C gamepad (X/Y/B/RB), and touch actions", () => {
    const listeners = new Map<string, Set<(e: unknown) => void>>();
    vi.stubGlobal("window", {
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)?.add(fn);
      },
      removeEventListener: (type: string, fn: (e: unknown) => void) => {
        listeners.get(type)?.delete(fn);
      },
    });

    const emitKey = (type: "keydown" | "keyup", code: string) => {
      const evt = { code, target: null, preventDefault: vi.fn() };
      for (const fn of listeners.get(type) ?? []) {
        fn(evt);
      }
    };

    let pads: Array<Gamepad | null> = [];
    const input = new InputManager({ getGamepads: () => pads });

    // P1 keyboard meow (KeyM) and swipe (KeyF, plus KeyX in 1P)
    emitKey("keydown", "KeyM");
    emitKey("keydown", "KeyF");
    const p1Key1 = input.sample("p1", true);
    expect(p1Key1.meowPressed).toBe(true);
    expect(p1Key1.swipePressed).toBe(true);
    // Edge-triggered: holding does not re-fire
    const p1Key2 = input.sample("p1", true);
    expect(p1Key2.meowPressed).toBe(false);
    expect(p1Key2.swipePressed).toBe(false);
    emitKey("keyup", "KeyM");
    emitKey("keyup", "KeyF");
    input.sample("p1", true);

    // 1P KeyX triggers swipe, 2P ignores KeyX for P1
    emitKey("keydown", "KeyX");
    expect(input.sample("p1", false).swipePressed).toBe(true);
    emitKey("keyup", "KeyX");
    input.sample("p1", false);

    // P2 local keyboard meow (KeyN/KeyO/Numpad3) and swipe (KeyH/Enter/Numpad2) without clashing with jump
    emitKey("keydown", "KeyN");
    emitKey("keydown", "Enter");
    const p2Key = input.sample("p2", true);
    expect(p2Key.meowPressed).toBe(true);
    expect(p2Key.swipePressed).toBe(true);
    expect(p2Key.jumpHeld).toBe(false);
    emitKey("keyup", "KeyN");
    emitKey("keyup", "Enter");
    input.sample("p2", true);

    // W3C Gamepad bindings: X(2) = swipe, Y(3) = meow, RB(5) = burn, A(0) = jump
    pads = [createMockGamepad({ pressedButtons: [2, 3, 5] })];
    const gpFrame = input.sample("p1", false);
    expect(gpFrame.swipePressed).toBe(true);
    expect(gpFrame.meowPressed).toBe(true);
    expect(gpFrame.burnPressed).toBe(true);
    expect(gpFrame.jumpPressed).toBe(false);

    // Release gamepad, test touch setTouchAction for meow & swipe
    pads = [];
    input.sample("p1", false);
    input.setTouchAction("meow", true);
    input.setTouchAction("swipe", true);
    const touchFrame = input.sample("p1", false);
    expect(touchFrame.meowPressed).toBe(true);
    expect(touchFrame.swipePressed).toBe(true);
    input.setTouchAction("meow", false);
    input.setTouchAction("swipe", false);
    const touchReleased = input.sample("p1", false);
    expect(touchReleased.meowPressed).toBe(false);
    expect(touchReleased.swipePressed).toBe(false);

    input.destroy();
  });

  it("emits edge-triggered sampleMenuNav events from Gamepad 0 D-pad, stick, A, and B", () => {
    let pads: Array<Gamepad | null> = [
      createMockGamepad({ axes: [0, 0.8], pressedButtons: [0] }),
    ];
    const input = new InputManager({ getGamepads: () => pads });

    // Frame 1: down (stick) + confirm (A) fire once
    const nav1 = input.sampleMenuNav();
    expect(nav1).toEqual({
      up: false,
      down: true,
      left: false,
      right: false,
      confirm: true,
      back: false,
    });

    // Frame 2: holding same inputs does NOT re-fire
    const nav2 = input.sampleMenuNav();
    expect(nav2).toEqual({
      up: false,
      down: false,
      left: false,
      right: false,
      confirm: false,
      back: false,
    });

    // Frame 3: release, then press D-pad up (12) + B (1)
    pads = [createMockGamepad()];
    input.sampleMenuNav();

    pads = [createMockGamepad({ pressedButtons: [12, 1] })];
    const nav3 = input.sampleMenuNav();
    expect(nav3.up).toBe(true);
    expect(nav3.back).toBe(true);
    expect(nav3.down).toBe(false);
    expect(nav3.confirm).toBe(false);
  });

  it("emits edge-triggered sampleMenuNav events from keyboard arrows, Enter, and Escape", () => {
    const listeners = new Map<string, Set<(e: unknown) => void>>();
    vi.stubGlobal("window", {
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)?.add(fn);
      },
      removeEventListener: (type: string, fn: (e: unknown) => void) => {
        listeners.get(type)?.delete(fn);
      },
    });

    const emitKey = (type: "keydown" | "keyup", code: string) => {
      const evt = { code, target: null, preventDefault: vi.fn() };
      for (const fn of listeners.get(type) ?? []) {
        fn(evt);
      }
    };

    const input = new InputManager({ getGamepads: () => [] });

    emitKey("keydown", "ArrowDown");
    emitKey("keydown", "Enter");
    expect(input.sampleMenuNav()).toMatchObject({ down: true, confirm: true, back: false });
    expect(input.sampleMenuNav()).toMatchObject({ down: false, confirm: false, back: false });

    emitKey("keyup", "ArrowDown");
    emitKey("keyup", "Enter");
    emitKey("keydown", "Escape");
    expect(input.sampleMenuNav()).toMatchObject({ back: true, down: false, confirm: false });

    input.destroy();
  });

  it("safely triggers dual-rumble and gracefully falls back when vibrationActuator is absent or throws", () => {
    const playEffect = vi.fn().mockResolvedValue("complete");
    const padWithRumble = createMockGamepad({ vibrationActuator: { playEffect } });
    const padWithoutActuator = createMockGamepad({ vibrationActuator: undefined });

    vi.stubGlobal("navigator", {
      getGamepads: () => [padWithRumble, padWithoutActuator],
    });

    // P1 succeeds and clamps values cleanly
    const ok = triggerInputRumble("p1", 1.4, 0.35, 120);
    expect(ok).toBe(true);
    expect(playEffect).toHaveBeenCalledWith("dual-rumble", {
      startDelay: 0,
      duration: 120,
      strongMagnitude: 1,
      weakMagnitude: 0.35,
    });

    // P2 has no vibrationActuator -> safe false, no throw
    expect(triggerInputRumble("p2", 0.5, 0.5, 100)).toBe(false);

    // Throwing actuator -> safe false, no throw
    const throwingPad = createMockGamepad({
      vibrationActuator: {
        playEffect: () => {
          throw new Error("WebView haptics unsupported");
        },
      },
    });
    expect(triggerInputRumble("p1", 0.6, 0.3, 90, () => [throwingPad])).toBe(false);

    // Rejected promise actuator -> swallowed safely without unhandled rejection
    const rejectingPad = createMockGamepad({
      vibrationActuator: {
        playEffect: () => Promise.reject(new Error("not allowed")),
      },
    });
    expect(triggerInputRumble("p1", 0.5, 0.2, 80, () => [rejectingPad])).toBe(true);

    // Missing navigator.getGamepads -> safe false
    vi.stubGlobal("navigator", {});
    expect(triggerInputRumble("p1", 0.5, 0.5, 100)).toBe(false);
  });

  it("navigates overlays cleanly with MenuFocusController (wrap, skip hidden/disabled, confirm, back)", () => {
    const btnStory = createMockButton("story");
    const btnHidden = createMockButton("hidden", { hidden: true });
    const btnDisabled = createMockButton("disabled", { disabled: true });
    const inputCode = createMockButton("code", { tagName: "INPUT" });
    const btnOnline = createMockButton("online");
    const onBack = vi.fn();

    const emptyNav = {
      up: false,
      down: false,
      left: false,
      right: false,
      confirm: false,
      back: false,
    };

    const nav = new MenuFocusController({
      getItems: () => [btnStory, btnHidden, btnDisabled, inputCode, btnOnline],
      onBack,
    });

    // Down selects first visible item (btnStory)
    expect(nav.update({ ...emptyNav, down: true })).toBe(true);
    expect(nav.getFocusedItem()).toBe(btnStory);
    expect(btnStory.hasClass("gamepad-focus")).toBe(true);
    expect(btnStory.getAttr("data-gamepad-focus")).toBe("true");

    // Down skips hidden & disabled -> lands on inputCode
    nav.update({ ...emptyNav, down: true });
    expect(nav.getFocusedItem()).toBe(inputCode);
    expect(btnStory.hasClass("gamepad-focus")).toBe(false);

    // Confirm on INPUT focuses without clicking
    const prevFocus = inputCode.getFocusCount();
    nav.update({ ...emptyNav, confirm: true });
    expect(inputCode.getFocusCount()).toBeGreaterThan(prevFocus);
    expect(inputCode.getClickCount()).toBe(0);

    // Down -> btnOnline, confirm -> clicks btnOnline
    nav.update({ ...emptyNav, down: true });
    expect(nav.getFocusedItem()).toBe(btnOnline);
    nav.update({ ...emptyNav, confirm: true });
    expect(btnOnline.getClickCount()).toBe(1);

    // Wrap around from last item back to first item
    nav.update({ ...emptyNav, down: true });
    expect(nav.getFocusedItem()).toBe(btnStory);

    // Back triggers onBack callback
    nav.update({ ...emptyNav, back: true });
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
