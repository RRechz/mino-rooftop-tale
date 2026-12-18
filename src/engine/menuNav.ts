import type { InputManager, MenuNavState } from "./input";

/**
 * Minimal structural interface satisfied by DOM HTMLElements (buttons, inputs, links)
 * as well as lightweight mocks in headless unit tests.
 */
export interface FocusableMenuItem {
  focus: (options?: FocusOptions) => void;
  click: () => void;
  disabled?: boolean;
  tagName?: string;
  classList?: {
    contains: (cls: string) => boolean;
    add: (cls: string) => void;
    remove: (cls: string) => void;
  };
  setAttribute?: (name: string, value: string) => void;
  removeAttribute?: (name: string) => void;
  closest?: (selector: string) => unknown;
}

export interface MenuFocusControllerOptions {
  /** Supplies the currently visible and enabled focusable items in navigation order. */
  getItems: () => FocusableMenuItem[];
  /** Invoked when Back (Gamepad B / Circle or Escape) is pressed. */
  onBack?: () => void;
  /** Invoked whenever the focused item changes. */
  onFocusChange?: (item: FocusableMenuItem, index: number) => void;
  /** Invoked when Confirm (Gamepad A / Cross or Enter) is pressed; defaults to item.click(). */
  onConfirm?: (item: FocusableMenuItem, index: number) => void;
  /** Optional predicate telling the controller whether the menu overlay is currently visible. */
  isActive?: () => boolean;
  /** CSS class applied to the active item for clear monochrome focus styling. */
  focusClass?: string;
  /** Whether directional navigation wraps from end to start (default: true). */
  wrap?: boolean;
  /** Column count for 2D grid navigation (> 1 enables row jumps on up/down). Default: 1. */
  columns?: number | (() => number);
}

export interface MenuContainerOptions {
  selector?: string;
  onBack?: () => void;
  onFocusChange?: (item: FocusableMenuItem, index: number) => void;
  onConfirm?: (item: FocusableMenuItem, index: number) => void;
  isActive?: () => boolean;
  focusClass?: string;
  wrap?: boolean;
  columns?: number | (() => number);
}

const DEFAULT_FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isElementVisible(el: FocusableMenuItem): boolean {
  if (el.disabled) return false;
  if (el.classList?.contains("hidden")) return false;
  if (typeof el.closest === "function" && el.closest(".hidden")) return false;
  if (typeof window !== "undefined" && typeof Element !== "undefined" && el instanceof Element) {
    try {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
    } catch {
      // Ignore environments without computed style support
    }
  }
  return true;
}

/**
 * Controller for Gamepad D-Pad / Stick + A/B and Keyboard arrow navigation
 * across title, pause, and online/co-op overlays on Web, Android, and Windows.
 */
export class MenuFocusController {
  private readonly getItems: () => FocusableMenuItem[];
  private readonly onBack?: () => void;
  private readonly onFocusChange?: (item: FocusableMenuItem, index: number) => void;
  private readonly onConfirm?: (item: FocusableMenuItem, index: number) => void;
  private readonly isActiveFn: () => boolean;
  private readonly focusClass: string;
  private readonly wrap: boolean;
  private readonly columnsOpt: number | (() => number);

  private focusedIndex = -1;
  private focusedItem: FocusableMenuItem | null = null;
  private rafId: number | null = null;
  private polledInput: InputManager | null = null;

  constructor(options: MenuFocusControllerOptions) {
    this.getItems = options.getItems;
    this.onBack = options.onBack;
    this.onFocusChange = options.onFocusChange;
    this.onConfirm = options.onConfirm;
    this.isActiveFn = options.isActive ?? (() => true);
    this.focusClass = options.focusClass ?? "gamepad-focus";
    this.wrap = options.wrap ?? true;
    this.columnsOpt = options.columns ?? 1;
  }

  /**
   * Builds a MenuFocusController backed by a DOM container (e.g. #overlay or #online-panel),
   * automatically skipping `.hidden` and disabled controls.
   */
  public static fromContainer(
    container: ParentNode & { classList?: { contains: (cls: string) => boolean } },
    options?: MenuContainerOptions,
  ): MenuFocusController {
    const selector = options?.selector ?? DEFAULT_FOCUSABLE_SELECTOR;
    const isActive =
      options?.isActive ?? (() => !container.classList?.contains("hidden"));

    return new MenuFocusController({
      getItems: () => {
        const nodes = Array.from(container.querySelectorAll<HTMLElement>(selector));
        return nodes.filter((el) => isElementVisible(el));
      },
      onBack: options?.onBack,
      onFocusChange: options?.onFocusChange,
      onConfirm: options?.onConfirm,
      isActive,
      focusClass: options?.focusClass,
      wrap: options?.wrap,
      columns: options?.columns,
    });
  }

  public getFocusedIndex(): number {
    return this.focusedIndex;
  }

  public getFocusedItem(): FocusableMenuItem | null {
    return this.focusedItem;
  }

  public reset(): void {
    this.clearItemHighlight(this.focusedItem);
    this.focusedItem = null;
    this.focusedIndex = -1;
  }

  public focusIndex(index: number): boolean {
    const items = this.getVisibleItems();
    if (items.length === 0) {
      this.reset();
      return false;
    }
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    this.applyFocus(items[clamped], clamped);
    return true;
  }

  /**
   * Applies one frame of edge-triggered MenuNavState (typically from InputManager.sampleMenuNav()).
   * Returns true if a navigation, confirm, or back action was handled.
   */
  public update(nav: MenuNavState): boolean {
    if (!this.isActiveFn()) {
      if (this.focusedItem !== null) {
        this.reset();
      }
      return false;
    }

    if (nav.back) {
      this.onBack?.();
      return true;
    }

    const items = this.getVisibleItems();
    if (items.length === 0) {
      this.reset();
      return false;
    }

    // Re-sync focus index if the visible item list changed (e.g. opening/closing a sub-panel)
    if (this.focusedItem) {
      const existingIdx = items.indexOf(this.focusedItem);
      if (existingIdx >= 0) {
        this.focusedIndex = existingIdx;
      } else {
        this.clearItemHighlight(this.focusedItem);
        this.focusedItem = null;
        this.focusedIndex = -1;
      }
    }

    const cols = Math.max(
      1,
      Math.floor(typeof this.columnsOpt === "function" ? this.columnsOpt() : this.columnsOpt),
    );

    let delta = 0;
    if (cols > 1) {
      if (nav.right) delta = 1;
      else if (nav.left) delta = -1;
      else if (nav.down) delta = cols;
      else if (nav.up) delta = -cols;
    } else {
      if (nav.down || nav.right) delta = 1;
      else if (nav.up || nav.left) delta = -1;
    }

    if (delta !== 0) {
      let nextIdx: number;
      if (this.focusedIndex < 0) {
        nextIdx = delta > 0 ? 0 : items.length - 1;
      } else {
        nextIdx = this.focusedIndex + delta;
        if (this.wrap) {
          nextIdx = ((nextIdx % items.length) + items.length) % items.length;
        } else {
          nextIdx = Math.max(0, Math.min(items.length - 1, nextIdx));
        }
      }
      this.applyFocus(items[nextIdx], nextIdx);
      return true;
    }

    if (nav.confirm) {
      if (this.focusedIndex < 0) {
        this.applyFocus(items[0], 0);
      }
      const target = this.focusedItem;
      if (!target) return false;

      if (this.onConfirm) {
        this.onConfirm(target, this.focusedIndex);
      } else if (target.tagName?.toUpperCase() === "INPUT") {
        try {
          target.focus();
        } catch {
          // Ignore focus errors in restricted environments
        }
      } else {
        target.click();
      }
      return true;
    }

    return false;
  }

  /**
   * Starts a lightweight requestAnimationFrame polling loop for Gamepad & keyboard
   * menu navigation (ideal for overlays when the game simulation loop is paused/idle).
   */
  public startPolling(input: InputManager): void {
    this.stopPolling();
    this.polledInput = input;
    if (typeof requestAnimationFrame !== "function") return;
    const tick = (): void => {
      if (!this.polledInput) return;
      this.update(this.polledInput.sampleMenuNav());
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stopPolling(): void {
    this.polledInput = null;
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public destroy(): void {
    this.stopPolling();
    this.reset();
  }

  private getVisibleItems(): FocusableMenuItem[] {
    return this.getItems().filter((item) => isElementVisible(item));
  }

  private clearItemHighlight(item: FocusableMenuItem | null): void {
    if (!item) return;
    item.classList?.remove(this.focusClass);
    item.removeAttribute?.("data-gamepad-focus");
  }

  private applyFocus(item: FocusableMenuItem, index: number): void {
    const changed = this.focusedItem !== item || this.focusedIndex !== index;
    if (this.focusedItem && this.focusedItem !== item) {
      this.clearItemHighlight(this.focusedItem);
    }
    this.focusedItem = item;
    this.focusedIndex = index;
    item.classList?.add(this.focusClass);
    item.setAttribute?.("data-gamepad-focus", "true");
    try {
      item.focus({ preventScroll: false });
    } catch {
      try {
        item.focus();
      } catch {
        // Ignore focus errors in non-DOM environments
      }
    }
    if (changed) {
      this.onFocusChange?.(item, index);
    }
  }
}
