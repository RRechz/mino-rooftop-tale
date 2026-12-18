import type { PlayerInputState } from "./types";

export const GAMEPAD_DEADZONE = 0.22;
export const MENU_STICK_THRESHOLD = 0.55;

export interface TouchState {
  left: boolean;
  right: boolean;
  jump: boolean;
  burn: boolean;
  slam: boolean;
  meow: boolean;
  swipe: boolean;
}

export type VirtualTouchState = TouchState;

export interface MenuNavState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  confirm: boolean;
  back: boolean;
}

interface GamepadDualRumbleActuator {
  playEffect?: (
    type: "dual-rumble",
    params: {
      startDelay?: number;
      duration: number;
      weakMagnitude: number;
      strongMagnitude: number;
    },
  ) => Promise<string> | void;
}

type GamepadWithHaptics = Gamepad & {
  vibrationActuator?: GamepadDualRumbleActuator | null;
};

export type GamepadProvider = () => ArrayLike<Gamepad | null>;

function readConnectedGamepads(provider?: GamepadProvider): Gamepad[] {
  try {
    const raw = provider
      ? provider()
      : typeof navigator !== "undefined" && typeof navigator.getGamepads === "function"
        ? navigator.getGamepads()
        : null;
    if (!raw) return [];
    const result: Gamepad[] = [];
    for (let i = 0; i < raw.length; i++) {
      const pad = raw[i];
      if (pad) result.push(pad);
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Applies a smooth linear deadzone to an analog stick axis so values inside
 * the deadzone return 0 and values outside ramp smoothly from 0..1.
 */
export function applyGamepadDeadzone(axis: number, deadzone = GAMEPAD_DEADZONE): number {
  const abs = Math.abs(axis);
  if (abs <= deadzone) return 0;
  const scaled = Math.min(1, (abs - deadzone) / (1 - deadzone));
  return Math.sign(axis) * scaled;
}

/**
 * Safely triggers dual-rumble haptic feedback on a player's gamepad across
 * Web browsers, Android WebView, and Windows WebView2/Electron.
 * Returns true if the vibration actuator was invoked, false otherwise.
 */
export function triggerInputRumble(
  player: "p1" | "p2",
  strong: number,
  weak: number,
  durationMs: number,
  getGamepadsProvider?: GamepadProvider,
): boolean {
  const strongMagnitude = Math.max(0, Math.min(1, strong));
  const weakMagnitude = Math.max(0, Math.min(1, weak));
  const duration = Math.max(0, Math.min(2000, Math.round(durationMs)));
  if (duration <= 0 || (strongMagnitude <= 0 && weakMagnitude <= 0)) {
    return false;
  }

  const pads = readConnectedGamepads(getGamepadsProvider);
  const pad = pads[player === "p1" ? 0 : 1] as GamepadWithHaptics | undefined;
  const actuator = pad?.vibrationActuator;
  if (!actuator || typeof actuator.playEffect !== "function") {
    return false;
  }

  try {
    const maybePromise = actuator.playEffect("dual-rumble", {
      startDelay: 0,
      duration,
      strongMagnitude,
      weakMagnitude,
    });
    if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === "function") {
      (maybePromise as Promise<unknown>).catch(() => {
        // Ignore browser/WebView haptic rejections (e.g. unfocused tab or unsupported motor)
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Unified input layer supporting Keyboard, Touch, and W3C Gamepad API
 * across Web, Android WebView, and Windows WebView2/Electron.
 */
export class InputManager {
  private readonly keysDown = new Set<string>();
  private readonly prevJump = { p1: false, p2: false };
  private readonly prevBurn = { p1: false, p2: false };
  private readonly prevMeow = { p1: false, p2: false };
  private readonly prevSwipe = { p1: false, p2: false };
  private prevPause = false;
  private readonly prevMenuNav: MenuNavState = {
    up: false,
    down: false,
    left: false,
    right: false,
    confirm: false,
    back: false,
  };
  private readonly touch: TouchState = {
    left: false,
    right: false,
    jump: false,
    burn: false,
    slam: false,
    meow: false,
    swipe: false,
  };
  private connectedGamepads = 0;
  private onGamepadChange?: (count: number) => void;
  private onTouchDetected?: () => void;
  private getGamepadsProvider?: GamepadProvider;
  private touchDetected = false;

  constructor(callbacks?: {
    onGamepadChange?: (count: number) => void;
    onTouchDetected?: () => void;
    getGamepads?: GamepadProvider;
  }) {
    this.onGamepadChange = callbacks?.onGamepadChange;
    this.onTouchDetected = callbacks?.onTouchDetected;
    this.getGamepadsProvider = callbacks?.getGamepads;
    if (typeof window !== "undefined") {
      window.addEventListener("keydown", this.handleKeyDown, { passive: false });
      window.addEventListener("keyup", this.handleKeyUp);
      window.addEventListener("blur", this.handleBlur);
      window.addEventListener("gamepadconnected", this.refreshGamepads);
      window.addEventListener("gamepaddisconnected", this.refreshGamepads);
      window.addEventListener("touchstart", this.handleFirstTouch, { passive: true, once: true });
      this.refreshGamepads();
    }
  }

  public destroy(): void {
    if (typeof window === "undefined") return;
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleBlur);
    window.removeEventListener("gamepadconnected", this.refreshGamepads);
    window.removeEventListener("gamepaddisconnected", this.refreshGamepads);
    window.removeEventListener("touchstart", this.handleFirstTouch);
  }

  public getConnectedGamepadCount(): number {
    return this.connectedGamepads;
  }

  public setTouchButton(button: keyof TouchState, pressed: boolean): void {
    this.touch[button] = pressed;
  }

  public setTouchAction(action: keyof TouchState, pressed: boolean): void {
    this.touch[action] = pressed;
  }

  public triggerInputRumble(
    player: "p1" | "p2",
    strong: number,
    weak: number,
    durationMs: number,
  ): boolean {
    return triggerInputRumble(player, strong, weak, durationMs, this.getGamepadsProvider);
  }

  private handleFirstTouch = (): void => {
    if (!this.touchDetected) {
      this.touchDetected = true;
      this.onTouchDetected?.();
    }
  };

  private handleBlur = (): void => {
    this.keysDown.clear();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      const target = e.target as HTMLElement | null;
      if (!target || (target.tagName !== "INPUT" && target.tagName !== "TEXTAREA")) {
        e.preventDefault();
      }
    }
    this.keysDown.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private pollGamepads(): Gamepad[] {
    const pads = readConnectedGamepads(this.getGamepadsProvider);
    if (pads.length !== this.connectedGamepads) {
      this.connectedGamepads = pads.length;
      this.onGamepadChange?.(this.connectedGamepads);
    }
    return pads;
  }

  private refreshGamepads = (): void => {
    const pads = readConnectedGamepads(this.getGamepadsProvider);
    this.connectedGamepads = pads.length;
    this.onGamepadChange?.(this.connectedGamepads);
  };

  private readGamepad(index: number): {
    moveX: number;
    jump: boolean;
    burn: boolean;
    slam: boolean;
    pause: boolean;
    meow: boolean;
    swipe: boolean;
  } {
    const empty = {
      moveX: 0,
      jump: false,
      burn: false,
      slam: false,
      pause: false,
      meow: false,
      swipe: false,
    };
    const pads = this.pollGamepads();
    const pad = pads[index];
    if (!pad) return empty;

    let moveX = applyGamepadDeadzone(pad.axes[0] ?? 0);
    // Standard W3C D-Pad: 14 = Left, 15 = Right, 13 = Down
    if (pad.buttons[14]?.pressed) moveX = -1;
    if (pad.buttons[15]?.pressed) moveX = 1;

    const axisY = pad.axes[1] ?? 0;
    // Standard W3C buttons: 0 = A/Cross (Jump), 1 = B/Circle (Burn), 2 = X/Square (Swipe),
    // 3 = Y/Triangle (Meow), 5 = RB/R1 (Burn), 7 = RT/R2 (Slam), 9 = Start (Pause)
    const jump = Boolean(pad.buttons[0]?.pressed || pad.buttons[12]?.pressed);
    const burn = Boolean(pad.buttons[1]?.pressed || pad.buttons[5]?.pressed);
    const swipe = Boolean(pad.buttons[2]?.pressed);
    const meow = Boolean(pad.buttons[3]?.pressed);
    const slam = Boolean(
      pad.buttons[13]?.pressed || axisY > 0.65 || (pad.buttons[7]?.value ?? 0) > 0.5,
    );
    const pause = Boolean(pad.buttons[9]?.pressed);

    return { moveX, jump, burn, slam, pause, meow, swipe };
  }

  /**
   * Returns edge-triggered menu navigation events from Gamepad 0
   * (D-pad / left stick / A / B) and keyboard (arrows / Enter / Escape).
   */
  public sampleMenuNav(): MenuNavState {
    const pads = this.pollGamepads();
    const pad = pads[0];

    const axisX = pad?.axes[0] ?? 0;
    const axisY = pad?.axes[1] ?? 0;

    const held: MenuNavState = {
      up: Boolean(
        pad?.buttons[12]?.pressed || axisY < -MENU_STICK_THRESHOLD || this.keysDown.has("ArrowUp"),
      ),
      down: Boolean(
        pad?.buttons[13]?.pressed || axisY > MENU_STICK_THRESHOLD || this.keysDown.has("ArrowDown"),
      ),
      left: Boolean(
        pad?.buttons[14]?.pressed || axisX < -MENU_STICK_THRESHOLD || this.keysDown.has("ArrowLeft"),
      ),
      right: Boolean(
        pad?.buttons[15]?.pressed || axisX > MENU_STICK_THRESHOLD || this.keysDown.has("ArrowRight"),
      ),
      confirm: Boolean(pad?.buttons[0]?.pressed || this.keysDown.has("Enter")),
      back: Boolean(pad?.buttons[1]?.pressed || this.keysDown.has("Escape")),
    };

    const result: MenuNavState = {
      up: held.up && !this.prevMenuNav.up,
      down: held.down && !this.prevMenuNav.down,
      left: held.left && !this.prevMenuNav.left,
      right: held.right && !this.prevMenuNav.right,
      confirm: held.confirm && !this.prevMenuNav.confirm,
      back: held.back && !this.prevMenuNav.back,
    };

    this.prevMenuNav.up = held.up;
    this.prevMenuNav.down = held.down;
    this.prevMenuNav.left = held.left;
    this.prevMenuNav.right = held.right;
    this.prevMenuNav.confirm = held.confirm;
    this.prevMenuNav.back = held.back;

    return result;
  }

  public sample(player: "p1" | "p2", coopLocalKeyboard: boolean): PlayerInputState {
    const gp = this.readGamepad(player === "p1" ? 0 : 1);

    let moveX = gp.moveX;
    let jumpHeld = gp.jump;
    let burnHeld = gp.burn;
    let slamHeld = gp.slam;
    let pauseHeld = gp.pause;
    let meowHeld = gp.meow;
    let swipeHeld = gp.swipe;

    if (player === "p1") {
      const left =
        this.keysDown.has("KeyA") ||
        (!coopLocalKeyboard && this.keysDown.has("ArrowLeft")) ||
        this.touch.left;
      const right =
        this.keysDown.has("KeyD") ||
        (!coopLocalKeyboard && this.keysDown.has("ArrowRight")) ||
        this.touch.right;
      if (left !== right) moveX = right ? 1 : -1;

      jumpHeld =
        jumpHeld ||
        this.keysDown.has("Space") ||
        this.keysDown.has("KeyW") ||
        (!coopLocalKeyboard && this.keysDown.has("ArrowUp")) ||
        this.touch.jump;
      burnHeld =
        burnHeld ||
        this.keysDown.has("ShiftLeft") ||
        this.keysDown.has("KeyE") ||
        this.touch.burn;
      slamHeld =
        slamHeld ||
        this.keysDown.has("KeyS") ||
        (!coopLocalKeyboard && this.keysDown.has("ArrowDown")) ||
        this.touch.slam;
      meowHeld =
        meowHeld ||
        this.keysDown.has("KeyM") ||
        this.keysDown.has("KeyQ") ||
        this.touch.meow;
      swipeHeld =
        swipeHeld ||
        this.keysDown.has("KeyF") ||
        this.keysDown.has("KeyJ") ||
        (!coopLocalKeyboard && this.keysDown.has("KeyX")) ||
        this.touch.swipe;
      pauseHeld = pauseHeld || this.keysDown.has("Escape") || this.keysDown.has("KeyP");
    } else {
      const left = this.keysDown.has("ArrowLeft");
      const right = this.keysDown.has("ArrowRight");
      if (left !== right) moveX = right ? 1 : -1;

      jumpHeld = jumpHeld || this.keysDown.has("ArrowUp") || this.keysDown.has("Numpad0");
      burnHeld = burnHeld || this.keysDown.has("ShiftRight") || this.keysDown.has("Slash");
      slamHeld = slamHeld || this.keysDown.has("ArrowDown");
      meowHeld =
        meowHeld ||
        this.keysDown.has("KeyN") ||
        this.keysDown.has("KeyO") ||
        this.keysDown.has("Numpad3");
      swipeHeld =
        swipeHeld ||
        this.keysDown.has("KeyH") ||
        this.keysDown.has("Enter") ||
        this.keysDown.has("Numpad2");
    }

    const jumpPressed = jumpHeld && !this.prevJump[player];
    const burnPressed = burnHeld && !this.prevBurn[player];
    const meowPressed = meowHeld && !this.prevMeow[player];
    const swipePressed = swipeHeld && !this.prevSwipe[player];
    this.prevJump[player] = jumpHeld;
    this.prevBurn[player] = burnHeld;
    this.prevMeow[player] = meowHeld;
    this.prevSwipe[player] = swipeHeld;

    let pausePressed = false;
    if (player === "p1") {
      pausePressed = pauseHeld && !this.prevPause;
      this.prevPause = pauseHeld;
    }

    return {
      moveX,
      jumpHeld,
      jumpPressed,
      burnPressed,
      slamHeld,
      pausePressed,
      meowPressed,
      swipePressed,
    };
  }
}
