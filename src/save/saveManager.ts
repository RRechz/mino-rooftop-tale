import {
  createDefaultSaveEnvelope,
  detectPlatform,
  type CloudSaveProvider,
  type PlatformId,
  type SaveEnvelope,
  type SaveState,
} from "./saveTypes";

const STORAGE_KEY = "mino.rooftop.save.v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Deterministically merges local and cloud save envelopes so switching between
 * Android, Web, and Windows resumes from the newest checkpoint while never
 * losing unlocked coats, completed chapters, or highest scores.
 */
export function mergeSaveEnvelopes(
  local: SaveEnvelope | null,
  remote: SaveEnvelope | null,
): SaveEnvelope {
  if (!local && !remote) return createDefaultSaveEnvelope();
  if (!local) return remote!;
  if (!remote) return local;

  const remoteWins =
    remote.revision > local.revision ||
    (remote.revision === local.revision && remote.updatedAt > local.updatedAt);

  const primary = remoteWins ? remote : local;
  const secondary = remoteWins ? local : remote;

  const completedSet = new Set([
    ...secondary.state.story.completedChapters,
    ...primary.state.story.completedChapters,
  ]);
  const coatSet = new Set([...secondary.state.unlockedCoats, ...primary.state.unlockedCoats]);

  return {
    schemaVersion: 1,
    revision: Math.max(local.revision, remote.revision),
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    lastPlatform: primary.lastPlatform,
    state: {
      ...primary.state,
      story: {
        ...primary.state.story,
        completedChapters: Array.from(completedSet),
      },
      endlessBestScore: Math.max(local.state.endlessBestScore, remote.state.endlessBestScore),
      unlockedCoats: Array.from(coatSet),
    },
  };
}

export class SaveManager {
  private envelope: SaveEnvelope;
  private readonly storage: StorageLike | null;
  private readonly platform: PlatformId;

  constructor(
    private readonly cloudProvider?: CloudSaveProvider,
    options?: { storage?: StorageLike | null; platform?: PlatformId },
  ) {
    this.storage =
      options && "storage" in options
        ? (options.storage ?? null)
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    this.platform = options?.platform ?? detectPlatform();
    this.envelope = this.loadLocal();
  }

  public getEnvelope(): SaveEnvelope {
    return this.envelope;
  }

  public hasResumableStory(): boolean {
    const { story } = this.envelope.state;
    return (
      this.envelope.revision > 0 &&
      (story.checkpointId !== null || story.treats > 0 || story.completedChapters.length > 0)
    );
  }

  public isCloudConfigured(): boolean {
    return Boolean(this.cloudProvider?.isConfigured());
  }

  public updateState(mutator: (draft: SaveState) => SaveState): SaveEnvelope {
    const nextState = mutator(structuredClone(this.envelope.state));
    this.envelope = {
      schemaVersion: 1,
      revision: this.envelope.revision + 1,
      updatedAt: Date.now(),
      lastPlatform: this.platform,
      state: nextState,
    };
    this.persistLocal();
    return this.envelope;
  }

  public async syncWithCloud(userId: string): Promise<{ synced: boolean; envelope: SaveEnvelope }> {
    if (!this.cloudProvider || !this.cloudProvider.isConfigured()) {
      return { synced: false, envelope: this.envelope };
    }
    const remote = await this.cloudProvider.pull(userId);
    const merged = mergeSaveEnvelopes(this.envelope, remote);
    this.envelope = merged;
    this.persistLocal();
    if (!remote || merged.revision > remote.revision || merged.updatedAt > remote.updatedAt) {
      await this.cloudProvider.push(userId, merged);
    }
    return { synced: true, envelope: this.envelope };
  }

  public reset(): SaveEnvelope {
    this.envelope = createDefaultSaveEnvelope(this.platform);
    this.storage?.removeItem(STORAGE_KEY);
    return this.envelope;
  }

  public exportJson(): string {
    return JSON.stringify(this.envelope, null, 2);
  }

  private loadLocal(): SaveEnvelope {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSaveEnvelope(this.platform);
      const parsed = JSON.parse(raw) as Partial<SaveEnvelope>;
      if (parsed.schemaVersion !== 1 || !parsed.state?.story) {
        return createDefaultSaveEnvelope(this.platform);
      }
      return parsed as SaveEnvelope;
    } catch {
      return createDefaultSaveEnvelope(this.platform);
    }
  }

  private persistLocal(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.envelope));
    } catch {
      // Ignore storage quota errors in restricted webviews
    }
  }
}
