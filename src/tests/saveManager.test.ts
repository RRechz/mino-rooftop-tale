import { describe, expect, it, vi } from "vitest";
import {
  decodeSaveEnvelopeFromFirestore,
  encodeSaveEnvelopeToFirestore,
  FirebaseCloudSaveProvider,
  type FetchLike,
  type FirestoreDocument,
} from "../save/firebaseSave";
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

function makeJsonResponse(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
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

describe("FirebaseCloudSaveProvider Firestore REST API", () => {
  it("encodes and decodes SaveEnvelope with full round-trip fidelity (null, int, bool, array, map)", () => {
    const sample: SaveEnvelope = {
      schemaVersion: 1,
      revision: 9,
      updatedAt: 1734567890123,
      lastPlatform: "windows",
      state: {
        story: {
          chapterId: "ch2-dawn-chimneys",
          checkpointId: null,
          weight: 37,
          treats: 19,
          score: 1440,
          completedChapters: ["ch1-silent-rooftops"],
        },
        endlessBestScore: 2210,
        unlockedCoats: ["tuxedo", "calico"],
        selectedCoat: "calico",
        muted: true,
      },
    };

    const doc = encodeSaveEnvelopeToFirestore(sample);
    expect(doc.fields?.schemaVersion).toEqual({ integerValue: "1" });
    expect(doc.fields?.lastPlatform).toEqual({ stringValue: "windows" });
    const stateFields =
      doc.fields?.state && "mapValue" in doc.fields.state ? doc.fields.state.mapValue.fields : undefined;
    expect(stateFields?.muted).toEqual({ booleanValue: true });

    const storyFields =
      stateFields?.story && "mapValue" in stateFields.story ? stateFields.story.mapValue.fields : undefined;
    expect(storyFields?.checkpointId).toEqual({ nullValue: null });

    const roundTripped = decodeSaveEnvelopeFromFirestore(doc);
    expect(roundTripped).toEqual(sample);

    // Also verify empty arrayValue (Firestore omits `values` when empty)
    const emptyArraySample = createDefaultSaveEnvelope("web");
    const emptyDoc = encodeSaveEnvelopeToFirestore(emptyArraySample);
    expect(decodeSaveEnvelopeFromFirestore(emptyDoc)).toEqual(emptyArraySample);
  });

  it("reads/writes Firestore REST endpoint with Bearer token and handles 404 as null", async () => {
    let storedDoc: FirestoreDocument | null = null;
    const calls: Array<{ url: string; method: string; auth: string | null }> = [];

    const mockFetch: FetchLike = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const headers = new Headers(init?.headers);
      calls.push({ url, method, auth: headers.get("Authorization") });

      if (method === "GET") {
        if (!storedDoc) {
          return makeJsonResponse(404, { error: { status: "NOT_FOUND" } });
        }
        return makeJsonResponse(200, storedDoc);
      }

      if (method === "PATCH") {
        storedDoc = JSON.parse(String(init?.body)) as FirestoreDocument;
        return makeJsonResponse(200, storedDoc);
      }

      return makeJsonResponse(405, {});
    };

    const provider = new FirebaseCloudSaveProvider(
      { apiKey: "test-api-key", projectId: "mino-demo" },
      { fetchImpl: mockFetch },
    );
    provider.setAuthTokenProvider(async () => "firebase-id-token-123");

    // 1. Initial pull -> 404 returns null cleanly
    const initial = await provider.pull("user-42");
    expect(initial).toBeNull();
    expect(calls[0].url).toBe(
      "https://firestore.googleapis.com/v1/projects/mino-demo/databases/(default)/documents/users/user-42/saves/main?key=test-api-key",
    );
    expect(calls[0].auth).toBe("Bearer firebase-id-token-123");

    // 2. SaveManager pushes local save and pulls on another device
    const webMgr = new SaveManager(provider, { storage: memoryStorage(), platform: "web" });
    webMgr.updateState((s) => {
      s.story.checkpointId = "cp-3";
      s.story.weight = 62;
      s.unlockedCoats.push("tabby");
      return s;
    });
    expect(webMgr.hasPendingCloudSync()).toBe(true);

    const syncRes = await webMgr.syncWithCloud("user-42");
    expect(syncRes.synced).toBe(true);
    expect(syncRes.pendingSync).toBe(false);
    expect(webMgr.hasPendingCloudSync()).toBe(false);

    // 3. Another device pulls the persisted Firestore REST document
    const androidMgr = new SaveManager(provider, { storage: memoryStorage(), platform: "android" });
    const pullRes = await androidMgr.syncWithCloud("user-42");
    expect(pullRes.synced).toBe(true);
    expect(pullRes.envelope.state.story.checkpointId).toBe("cp-3");
    expect(pullRes.envelope.state.story.weight).toBe(62);
    expect(pullRes.envelope.state.unlockedCoats).toContain("tabby");
  });

  it("handles offline network failure gracefully and syncs pending dirty state once connectivity returns", async () => {
    let online = false;
    let storedDoc: FirestoreDocument | null = null;
    const pushSpy = vi.fn();

    const mockFetch: FetchLike = async (_input, init) => {
      if (!online) {
        throw new TypeError("Failed to fetch (offline)");
      }
      const method = init?.method ?? "GET";
      if (method === "GET") {
        return storedDoc ? makeJsonResponse(200, storedDoc) : makeJsonResponse(404, {});
      }
      if (method === "PATCH") {
        pushSpy();
        storedDoc = JSON.parse(String(init?.body)) as FirestoreDocument;
        return makeJsonResponse(200, storedDoc);
      }
      return makeJsonResponse(405, {});
    };

    const provider = new FirebaseCloudSaveProvider(
      { apiKey: "key", projectId: "mino-demo" },
      { fetchImpl: mockFetch },
    );
    const storage = memoryStorage();
    const mgr = new SaveManager(provider, { storage, platform: "android" });

    // Local play offline
    mgr.updateState((s) => {
      s.story.checkpointId = "cp-offline";
      s.endlessBestScore = 990;
      s.unlockedCoats.push("midnight");
      return s;
    });
    expect(mgr.hasPendingCloudSync()).toBe(true);

    // Sync while offline: never throws, keeps dirty flag true
    const offlineRes = await mgr.syncWithCloud("uid-offline");
    expect(offlineRes.synced).toBe(false);
    expect(offlineRes.pendingSync).toBe(true);
    expect(offlineRes.error).toBeTruthy();
    expect(mgr.hasPendingCloudSync()).toBe(true);

    // Even after reloading from localStorage, dirty flag persists
    const reloadedMgr = new SaveManager(provider, { storage, platform: "android" });
    expect(reloadedMgr.hasPendingCloudSync()).toBe(true);

    // Suppose cloud also had a newer revision from Web while Android was offline
    const cloudEnv = createDefaultSaveEnvelope("web");
    cloudEnv.revision = 5;
    cloudEnv.updatedAt = Date.now() + 5000;
    cloudEnv.state.story.checkpointId = "cp-web";
    cloudEnv.state.endlessBestScore = 600;
    cloudEnv.state.unlockedCoats = ["tuxedo", "calico"];
    storedDoc = encodeSaveEnvelopeToFirestore(cloudEnv);

    // Connectivity returns -> merges deterministically and pushes merged result!
    online = true;
    const onlineRes = await reloadedMgr.syncWithCloud("uid-offline");
    expect(onlineRes.synced).toBe(true);
    expect(onlineRes.pendingSync).toBe(false);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(onlineRes.envelope.state.story.checkpointId).toBe("cp-web");
    expect(onlineRes.envelope.state.endlessBestScore).toBe(990);
    expect(onlineRes.envelope.state.unlockedCoats).toEqual(
      expect.arrayContaining(["tuxedo", "midnight", "calico"]),
    );
  });

  it("validates and merges backup JSON via SaveManager.importJson()", () => {
    const mgr = new SaveManager(undefined, { storage: memoryStorage(), platform: "web" });
    mgr.updateState((s) => {
      s.endlessBestScore = 700;
      s.unlockedCoats = ["tuxedo", "tabby"];
      return s;
    });

    // Rejects invalid payloads without mutating state
    const badJson = mgr.importJson("{not valid");
    expect(badJson.ok).toBe(false);
    expect(badJson.error).toBeTruthy();

    const wrongVersion = mgr.importJson(JSON.stringify({ schemaVersion: 2, state: {} }));
    expect(wrongVersion.ok).toBe(false);
    expect(mgr.getEnvelope().state.endlessBestScore).toBe(700);

    // Merges valid exported envelope cleanly
    const backup = createDefaultSaveEnvelope("android");
    backup.revision = 8;
    backup.updatedAt = Date.now() + 10_000;
    backup.state.story.checkpointId = "cp-backup";
    backup.state.story.completedChapters = ["ch1-silent-rooftops"];
    backup.state.endlessBestScore = 450;
    backup.state.unlockedCoats = ["tuxedo", "calico"];

    const imported = mgr.importJson(JSON.stringify(backup));
    expect(imported.ok).toBe(true);
    expect(imported.envelope.revision).toBe(8);
    expect(imported.envelope.state.story.checkpointId).toBe("cp-backup");
    expect(imported.envelope.state.story.completedChapters).toContain("ch1-silent-rooftops");
    expect(imported.envelope.state.endlessBestScore).toBe(700);
    expect(imported.envelope.state.unlockedCoats).toEqual(
      expect.arrayContaining(["tuxedo", "tabby", "calico"]),
    );
    expect(mgr.hasPendingCloudSync()).toBe(true);
  });
});
