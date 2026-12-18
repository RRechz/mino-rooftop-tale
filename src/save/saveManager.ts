import {
  createDefaultSaveEnvelope,
  detectPlatform,
  normalizeSaveEnvelope,
  type CloudSaveProvider,
  type PlatformId,
  type SaveEnvelope,
  type SaveState,
} from "./saveTypes";

const STORAGE_KEY = "mino.rooftop.save.v1";
const DIRTY_STORAGE_KEY = "mino.rooftop.save.v1.pendingSync";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CloudSyncResult {
  synced: boolean;
  envelope: SaveEnvelope;
  pendingSync: boolean;
  error?: string;
}

export interface ImportJsonResult {
  ok: boolean;
  envelope: SaveEnvelope;
  error?: string;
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

function sameStringSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  if (setA.size !== new Set(b).size) return false;
  for (const item of b) {
    if (!setA.has(item)) return false;
  }
  return true;
}

function envelopesMatchContent(a: SaveEnvelope, b: SaveEnvelope): boolean {
  return (
    a.revision === b.revision &&
    a.updatedAt === b.updatedAt &&
    a.lastPlatform === b.lastPlatform &&
    a.state.endlessBestScore === b.state.endlessBestScore &&
    a.state.selectedCoat === b.state.selectedCoat &&
    a.state.muted === b.state.muted &&
    a.state.story.chapterId === b.state.story.chapterId &&
    a.state.story.checkpointId === b.state.story.checkpointId &&
    a.state.story.weight === b.state.story.weight &&
    a.state.story.treats === b.state.story.treats &&
    a.state.story.score === b.state.story.score &&
    sameStringSet(a.state.story.completedChapters, b.state.story.completedChapters) &&
    sameStringSet(a.state.unlockedCoats, b.state.unlockedCoats)
  );
}

export class SaveManager {
  private envelope: SaveEnvelope;
  private readonly storage: StorageLike | null;
  private readonly platform: PlatformId;
  private pendingCloudSync: boolean;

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
    this.pendingCloudSync = this.loadPendingFlag();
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

  public hasPendingCloudSync(): boolean {
    return this.pendingCloudSync;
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
    this.setPendingSync(true);
    this.persistLocal();
    return this.envelope;
  }

  public async syncWithCloud(userId: string): Promise<CloudSyncResult> {
    if (!this.cloudProvider || !this.cloudProvider.isConfigured()) {
      return {
        synced: false,
        envelope: this.envelope,
        pendingSync: this.pendingCloudSync,
      };
    }

    try {
      const remote = await this.cloudProvider.pull(userId);
      const merged = mergeSaveEnvelopes(this.envelope, remote);

      let envelopeToSave = merged;
      let needsPush = false;

      if (!remote) {
        // Only push initial save if local actually has progress or dirty changes
        needsPush = this.pendingCloudSync || this.envelope.revision > 0;
      } else if (!envelopesMatchContent(merged, remote)) {
        needsPush = true;
        // If merged gained local unlocks/best scores at the same revision as remote,
        // bump revision so Firestore monotonic revision checks accept the merged save
        // and other devices pick up the newly merged achievements.
        if (merged.revision <= remote.revision) {
          envelopeToSave = {
            ...merged,
            revision: remote.revision + 1,
            updatedAt: Math.max(Date.now(), remote.updatedAt + 1),
          };
        }
      } else if (merged.revision > remote.revision || merged.updatedAt > remote.updatedAt) {
        needsPush = true;
      }

      this.envelope = envelopeToSave;
      this.persistLocal();

      if (needsPush) {
        await this.cloudProvider.push(userId, envelopeToSave);
      }

      this.setPendingSync(false);
      return {
        synced: true,
        envelope: this.envelope,
        pendingSync: false,
      };
    } catch (err) {
      // Never crash local play on offline/network/auth failure — retain dirty flag so
      // next syncWithCloud(uid) retries safely once connectivity/auth returns.
      const message = err instanceof Error ? err.message : "Bulut senkronizasyonu başarısız oldu.";
      if (this.envelope.revision > 0) {
        this.setPendingSync(true);
      }
      return {
        synced: false,
        envelope: this.envelope,
        pendingSync: this.pendingCloudSync,
        error: message,
      };
    }
  }

  public reset(): SaveEnvelope {
    this.envelope = createDefaultSaveEnvelope(this.platform);
    this.setPendingSync(false);
    try {
      this.storage?.removeItem(STORAGE_KEY);
      this.storage?.removeItem(DIRTY_STORAGE_KEY);
    } catch {
      // Ignore restricted storage errors
    }
    return this.envelope;
  }

  public exportJson(): string {
    return JSON.stringify(this.envelope, null, 2);
  }

  /**
   * Validates an exported JSON save string and deterministically merges it
   * (or replaces if options.mode === "replace") without risking corrupt local state.
   */
  public importJson(
    raw: string,
    options?: { mode?: "merge" | "replace" },
  ): ImportJsonResult {
    if (typeof raw !== "string" || raw.trim().length === 0) {
      return {
        ok: false,
        envelope: this.envelope,
        error: "Boş kayıt verisi içe aktarılamaz.",
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        ok: false,
        envelope: this.envelope,
        error: "Kayıt JSON biçimi geçersiz.",
      };
    }

    const normalized = normalizeSaveEnvelope(parsed);
    if (!normalized) {
      return {
        ok: false,
        envelope: this.envelope,
        error: "Kayıt şeması uyumsuz veya eksik alan içeriyor (schemaVersion: 1 beklenir).",
      };
    }

    const mode = options?.mode ?? "merge";
    this.envelope =
      mode === "replace"
        ? normalized
        : mergeSaveEnvelopes(this.envelope, normalized);

    this.setPendingSync(true);
    this.persistLocal();

    return {
      ok: true,
      envelope: this.envelope,
    };
  }

  private loadLocal(): SaveEnvelope {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSaveEnvelope(this.platform);
      const parsed = JSON.parse(raw) as unknown;
      return normalizeSaveEnvelope(parsed) ?? createDefaultSaveEnvelope(this.platform);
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

  private loadPendingFlag(): boolean {
    try {
      return this.storage?.getItem(DIRTY_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  }

  private setPendingSync(pending: boolean): void {
    this.pendingCloudSync = pending;
    try {
      if (pending) {
        this.storage?.setItem(DIRTY_STORAGE_KEY, "1");
      } else {
        this.storage?.removeItem(DIRTY_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors in restricted webviews
    }
  }
}
