export type PlatformId = "web" | "android" | "windows";

export interface StoryProgress {
  chapterId: string;
  checkpointId: string | null;
  weight: number;
  treats: number;
  score: number;
  completedChapters: string[];
}

export interface SaveState {
  story: StoryProgress;
  endlessBestScore: number;
  unlockedCoats: string[];
  selectedCoat: string;
  muted: boolean;
}

/**
 * Cross-platform save envelope designed for Android -> Web -> Windows seamless resume.
 */
export interface SaveEnvelope {
  schemaVersion: 1;
  revision: number;
  updatedAt: number;
  lastPlatform: PlatformId;
  state: SaveState;
}

export interface CloudSaveProvider {
  readonly name: string;
  isConfigured(): boolean;
  pull(userId: string): Promise<SaveEnvelope | null>;
  push(userId: string, envelope: SaveEnvelope): Promise<void>;
}

const VALID_PLATFORMS = new Set<PlatformId>(["web", "android", "windows"]);

export function detectPlatform(): PlatformId {
  if (typeof window === "undefined") return "web";
  const win = window as unknown as {
    MinoAndroidBridge?: unknown;
    MinoPlayGamesBridge?: unknown;
    __TAURI__?: unknown;
    __TAURI_INTERNALS__?: unknown;
    Capacitor?: { getPlatform?: () => string };
  };
  if (
    win.MinoAndroidBridge ||
    win.MinoPlayGamesBridge ||
    win.Capacitor?.getPlatform?.() === "android"
  ) {
    return "android";
  }
  if (win.__TAURI__ || win.__TAURI_INTERNALS__ || navigator.userAgent.includes("Electron")) {
    return "windows";
  }
  return "web";
}

export function createDefaultSaveEnvelope(platform: PlatformId = detectPlatform()): SaveEnvelope {
  return {
    schemaVersion: 1,
    revision: 0,
    updatedAt: 0,
    lastPlatform: platform,
    state: {
      story: {
        chapterId: "ch1-silent-rooftops",
        checkpointId: null,
        weight: 24,
        treats: 0,
        score: 0,
        completedChapters: [],
      },
      endlessBestScore: 0,
      unlockedCoats: ["tuxedo"],
      selectedCoat: "tuxedo",
      muted: false,
    },
  };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Validates and normalizes an untrusted JSON/Firestore object into a clean SaveEnvelope.
 * Returns null if the payload is structurally invalid or uses an unsupported schemaVersion.
 */
export function normalizeSaveEnvelope(raw: unknown): SaveEnvelope | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (obj.schemaVersion !== 1) return null;
  if (!isNonNegativeFinite(obj.revision) || !Number.isInteger(obj.revision)) return null;
  if (!isNonNegativeFinite(obj.updatedAt)) return null;
  if (typeof obj.lastPlatform !== "string" || !VALID_PLATFORMS.has(obj.lastPlatform as PlatformId)) {
    return null;
  }

  if (!obj.state || typeof obj.state !== "object" || Array.isArray(obj.state)) return null;
  const state = obj.state as Record<string, unknown>;
  if (!state.story || typeof state.story !== "object" || Array.isArray(state.story)) return null;
  const story = state.story as Record<string, unknown>;

  if (typeof story.chapterId !== "string" || story.chapterId.trim().length === 0) return null;
  if (story.checkpointId !== null && typeof story.checkpointId !== "string") return null;
  if (typeof story.weight !== "number" || !Number.isFinite(story.weight)) return null;
  if (!isNonNegativeFinite(story.treats)) return null;
  if (!isNonNegativeFinite(story.score)) return null;
  if (!isStringArray(story.completedChapters)) return null;

  if (!isNonNegativeFinite(state.endlessBestScore)) return null;
  if (!isStringArray(state.unlockedCoats)) return null;
  if (typeof state.selectedCoat !== "string" || state.selectedCoat.trim().length === 0) return null;
  if (typeof state.muted !== "boolean") return null;

  const unlockedCoats = Array.from(
    new Set(state.unlockedCoats.length > 0 ? state.unlockedCoats : ["tuxedo"]),
  );

  return {
    schemaVersion: 1,
    revision: obj.revision,
    updatedAt: Math.floor(obj.updatedAt),
    lastPlatform: obj.lastPlatform as PlatformId,
    state: {
      story: {
        chapterId: story.chapterId.trim(),
        checkpointId: story.checkpointId,
        weight: Math.max(0, Math.min(100, story.weight)),
        treats: Math.floor(story.treats),
        score: Math.floor(story.score),
        completedChapters: Array.from(new Set(story.completedChapters)),
      },
      endlessBestScore: Math.floor(state.endlessBestScore),
      unlockedCoats,
      selectedCoat: state.selectedCoat.trim(),
      muted: state.muted,
    },
  };
}
