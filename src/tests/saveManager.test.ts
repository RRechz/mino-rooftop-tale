import { describe, expect, it } from "vitest";
import { mergeSaveEnvelopes, SaveManager, type StorageLike } from "../save/saveManager";
import { createDefaultSaveEnvelope, type CloudSaveProvider, type SaveEnvelope } from "../save/saveTypes";

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe("cross-platform save & cloud resume", () => {
  it("merges Android, Web, and Windows progress without losing unlocks or best scores", () => {
    const androidSave = createDefaultSaveEnvelope("android");
    androidSave.revision = 4;
    androidSave.updatedAt = 1000;
    androidSave.state.story.checkpointId = "cp-1";
    androidSave.state.story.weight = 48;
    androidSave.state.endlessBestScore = 820;
    androidSave.state.unlockedCoats = ["tuxedo", "tabby"];

    const webSave = createDefaultSaveEnvelope("web");
    webSave.revision = 6;
    webSave.updatedAt = 2000;
    webSave.state.story.checkpointId = "cp-2";
    webSave.state.story.weight = 65;
    webSave.state.story.completedChapters = ["ch1-silent-rooftops"];
    webSave.state.endlessBestScore = 510;
    webSave.state.unlockedCoats = ["tuxedo", "calico"];

    const merged = mergeSaveEnvelopes(androidSave, webSave);
    expect(merged.revision).toBe(6);
    expect(merged.lastPlatform).toBe("web");
    expect(merged.state.story.checkpointId).toBe("cp-2");
    expect(merged.state.story.completedChapters).toContain("ch1-silent-rooftops");
    expect(merged.state.endlessBestScore).toBe(820);
    expect(merged.state.unlockedCoats).toEqual(expect.arrayContaining(["tuxedo", "tabby", "calico"]));
  });

  it("resumes on Windows after closing on Android through CloudSaveProvider", async () => {
    let cloudStore: SaveEnvelope | null = null;
    const mockCloud: CloudSaveProvider = {
      name: "mock-firebase",
      isConfigured: () => true,
      pull: async () => cloudStore,
      push: async (_uid, env) => {
        cloudStore = structuredClone(env);
      },
    };

    // 1. Play on Android and sync
    const androidMgr = new SaveManager(mockCloud, { storage: memoryStorage(), platform: "android" });
    androidMgr.updateState((s) => {
      s.story.checkpointId = "cp-2";
      s.story.weight = 54;
      s.story.treats = 14;
      s.story.score = 420;
      return s;
    });
    await androidMgr.syncWithCloud("uid-burak");

    // 2. Open fresh on Windows and sync
    const windowsMgr = new SaveManager(mockCloud, { storage: memoryStorage(), platform: "windows" });
    const res = await windowsMgr.syncWithCloud("uid-burak");
    expect(res.synced).toBe(true);
    expect(res.envelope.state.story.checkpointId).toBe("cp-2");
    expect(res.envelope.state.story.weight).toBe(54);
    expect(res.envelope.state.story.treats).toBe(14);
    expect(windowsMgr.hasResumableStory()).toBe(true);
  });
});
