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

export function detectPlatform(): PlatformId {
  if (typeof window === "undefined") return "web";
  const win = window as unknown as {
    MinoAndroidBridge?: unknown;
    __TAURI__?: unknown;
    Capacitor?: { getPlatform?: () => string };
  };
  if (win.MinoAndroidBridge || win.Capacitor?.getPlatform?.() === "android") {
    return "android";
  }
  if (win.__TAURI__ || navigator.userAgent.includes("Electron")) {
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
