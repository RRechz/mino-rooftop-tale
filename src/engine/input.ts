import type { PlayerInputState } from "./types";

const DEADZONE = 0.22;

interface TouchState {
  left: boolean;
  right: boolean;
  jump: boolean;
  burn: boolean;
}

/**
 * Unified input layer supporting Keyboard, Touch, and W3C Gamepad API
 * across Web, Android WebView, and Windows WebView2/Electron.
 */
export class InputManager {
  private readonly keysDown = new Set<string>();
  private readonly prevJump = { p1: false, p2: false };
  private readonly prevBurn = { p1: false, p2: false };
  private prevPause = false;
  private readonly touch: TouchState = { left: false, right: false, jump: false, burn: false };
  private connectedGamepads = 0;
  private onGamepadChange?: (count: number) => void;
  private onTouchDetected?: () => void;
  private touchDetected = false;

  constructor(callbacks?: {
    onGamepadChange?: (count: number) => void;
    onTouchDetected?: () => void;
  }) {
    this.onGamepadChange = callbacks?.onGamepadChange;
    this.onTouchDetected = callbacks?.onTouchDetected;
    if (typeof window !== "undefined") {
      window.addEventListener("keydown", this.handleKeyDown, { passive: false });
      window.addEventListener("keyup", this.handleKeyUp);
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
    window.removeEventListener("gamepadconnected", this.refreshGamepads);
    window.removeEventListener("gamepaddisconnected", this.refreshGamepads);
  }

  public getConnectedGamepadCount(): number {
    return this.connectedGamepads;
  }

  public setTouchButton(button: keyof TouchState, pressed: boolean): void {
    this.touch[button] = pressed;
  }

  private handleFirstTouch = (): void => {
    if (!this.touchDetected) {
      this.touchDetected = true;
      this.onTouchDetected?.();
    }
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

  private refreshGamepads = (): void => {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return;
    const pads = Array.from(navigator.getGamepads()).filter((g): g is Gamepad => g !== null);
    this.connectedGamepads = pads.length;
    this.onGamepadChange?.(this.connectedGamepads);
  };

  private readGamepad(index: number): {
    moveX: number;
    jump: boolean;
    burn: boolean;
    slam: boolean;
    pause: boolean;
  } {
    const empty = { moveX: 0, jump: false, burn: false, slam: false, pause: false };
    if (typeof navigator === "undefined" || !navigator.getGamepads) return empty;
    const pads = Array.from(navigator.getGamepads()).filter((g): g is Gamepad => g !== null);
    if (pads.length !== this.connectedGamepads) {
      this.connectedGamepads = pads.length;
      this.onGamepadChange?.(this.connectedGamepads);
    }
    const pad = pads[index];
    if (!pad) return empty;

    let moveX = 0;
    const axisX = pad.axes[0] ?? 0;
    if (Math.abs(axisX) > DEADZONE) {
      moveX = Math.max(-1, Math.min(1, axisX));
    }
    // Standard W3C D-Pad: 14 = Left, 15 = Right, 13 = Down
    if (pad.buttons[14]?.pressed) moveX = -1;
    if (pad.buttons[15]?.pressed) moveX = 1;

    const axisY = pad.axes[1] ?? 0;
    // Standard W3C buttons: 0 = A/Cross, 1 = B/Circle, 2 = X/Square, 7 = RT/R2, 9 = Start
    const jump = Boolean(pad.buttons[0]?.pressed || pad.buttons[12]?.pressed);
    const burn = Boolean(pad.buttons[1]?.pressed || pad.buttons[2]?.pressed || pad.buttons[5]?.pressed);
    const slam = Boolean(pad.buttons[13]?.pressed || axisY > 0.65 || (pad.buttons[7]?.value ?? 0) > 0.5);
    const pause = Boolean(pad.buttons[9]?.pressed);

    return { moveX, jump, burn, slam, pause };
  }

  public sample(player: "p1" | "p2", coopLocalKeyboard: boolean): PlayerInputState {
    const gp = this.readGamepad(player === "p1" ? 0 : 1);

    let moveX = gp.moveX;
    let jumpHeld = gp.jump;
    let burnHeld = gp.burn;
    let slamHeld = gp.slam;
    let pauseHeld = gp.pause;

    if (player === "p1") {
      const left =
        this.keysDown.has("KeyA") || (!coopLocalKeyboard && this.keysDown.has("ArrowLeft")) || this.touch.left;
      const right =
        this.keysDown.has("KeyD") || (!coopLocalKeyboard && this.keysDown.has("ArrowRight")) || this.touch.right;
      if (left !== right) moveX = right ? 1 : -1;

      jumpHeld =
        jumpHeld ||
        this.keysDown.has("Space") ||
        this.keysDown.has("KeyW") ||
        (!coopLocalKeyboard && this.keysDown.has("ArrowUp")) ||
        this.touch.jump;
      burnHeld = burnHeld || this.keysDown.has("ShiftLeft") || this.keysDown.has("KeyE") || this.touch.burn;
      slamHeld =
        slamHeld ||
        this.keysDown.has("KeyS") ||
        (!coopLocalKeyboard && this.keysDown.has("ArrowDown"));
      pauseHeld = pauseHeld || this.keysDown.has("Escape") || this.keysDown.has("KeyP");
    } else {
      const left = this.keysDown.has("ArrowLeft");
      const right = this.keysDown.has("ArrowRight");
      if (left !== right) moveX = right ? 1 : -1;

      jumpHeld = jumpHeld || this.keysDown.has("ArrowUp") || this.keysDown.has("Enter");
      burnHeld = burnHeld || this.keysDown.has("ShiftRight") || this.keysDown.has("Slash");
      slamHeld = slamHeld || this.keysDown.has("ArrowDown");
    }

    const jumpPressed = jumpHeld && !this.prevJump[player];
    const burnPressed = burnHeld && !this.prevBurn[player];
    this.prevJump[player] = jumpHeld;
    this.prevBurn[player] = burnHeld;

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
    };
  }
}
