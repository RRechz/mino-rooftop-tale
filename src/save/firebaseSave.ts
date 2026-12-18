import { normalizeSaveEnvelope, type CloudSaveProvider, type SaveEnvelope } from "./saveTypes";

export interface FirebaseWebConfig {
  apiKey?: string;
  authDomain?: string;
  databaseURL?: string;
  projectId?: string;
  appId?: string;
}

export type AuthTokenProvider = () => Promise<string | null> | string | null;

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface FirebaseCloudSaveOptions {
  fetchImpl?: FetchLike;
  authTokenProvider?: AuthTokenProvider | null;
  timeoutMs?: number;
}

export type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

export class CloudSaveError extends Error {
  constructor(
    message: string,
    public readonly code: "network" | "auth" | "http" | "invalid-response" | "unconfigured",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "CloudSaveError";
  }
}

export function readFirebaseEnvConfig(): FirebaseWebConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  return {
    apiKey: env.VITE_FIREBASE_API_KEY?.trim() || undefined,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || undefined,
    databaseURL: env.VITE_FIREBASE_DATABASE_URL?.trim() || undefined,
    projectId: env.VITE_FIREBASE_PROJECT_ID?.trim() || undefined,
    appId: env.VITE_FIREBASE_APP_ID?.trim() || undefined,
  };
}

/**
 * Encodes an arbitrary JSON-compatible JS value into Firestore REST v1 Value format.
 */
export function toFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (typeof value === "boolean") {
    return { booleanValue: value };
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return { integerValue: "0" };
    }
    if (Number.isInteger(value) && Number.isSafeInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }
  if (typeof value === "string") {
    return { stringValue: value };
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof value === "object") {
    const fields: Record<string, FirestoreValue> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry !== undefined) {
        fields[key] = toFirestoreValue(entry);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

/**
 * Decodes a Firestore REST v1 Value back into a plain JS value.
 */
export function fromFirestoreValue(value: FirestoreValue | undefined): unknown {
  if (!value || typeof value !== "object") return null;
  if ("nullValue" in value) return null;
  if ("booleanValue" in value) return Boolean(value.booleanValue);
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("stringValue" in value) return String(value.stringValue);
  if ("arrayValue" in value) {
    const values = value.arrayValue?.values ?? [];
    return values.map((entry) => fromFirestoreValue(entry));
  }
  if ("mapValue" in value) {
    const fields = value.mapValue?.fields ?? {};
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(fields)) {
      out[key] = fromFirestoreValue(entry);
    }
    return out;
  }
  return null;
}

export function encodeSaveEnvelopeToFirestore(envelope: SaveEnvelope): FirestoreDocument {
  const encoded = toFirestoreValue(envelope);
  if ("mapValue" in encoded) {
    return { fields: encoded.mapValue.fields ?? {} };
  }
  return { fields: {} };
}

export function decodeSaveEnvelopeFromFirestore(doc: FirestoreDocument | null | undefined): SaveEnvelope | null {
  if (!doc || typeof doc !== "object" || !doc.fields) return null;
  const plain = fromFirestoreValue({ mapValue: { fields: doc.fields } });
  return normalizeSaveEnvelope(plain);
}

/**
 * Zero-dependency Firebase Firestore REST API client for cross-platform Cloud Save
 * (Web, Android WebView, and Windows WebView2).
 * Reads/writes `users/{uid}/saves/main` under `(default)` database.
 */
export class FirebaseCloudSaveProvider implements CloudSaveProvider {
  public readonly name = "firebase-firestore";
  private readonly config: FirebaseWebConfig;
  private readonly fetchImpl: FetchLike | null;
  private readonly timeoutMs: number;
  private authTokenProvider: AuthTokenProvider | null;

  constructor(
    config: FirebaseWebConfig = readFirebaseEnvConfig(),
    options?: FirebaseCloudSaveOptions,
  ) {
    this.config = config;
    this.fetchImpl =
      options?.fetchImpl ?? (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null);
    this.authTokenProvider = options?.authTokenProvider ?? null;
    this.timeoutMs = options?.timeoutMs ?? 8000;
  }

  public isConfigured(): boolean {
    return Boolean(this.config.apiKey && this.config.projectId);
  }

  public setAuthTokenProvider(provider: AuthTokenProvider | null): void {
    this.authTokenProvider = provider;
  }

  public buildDocumentUrl(userId: string): string {
    const projectId = this.config.projectId?.trim() ?? "";
    const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(userId)}/saves/main`;
    return this.config.apiKey ? `${base}?key=${encodeURIComponent(this.config.apiKey)}` : base;
  }

  public async pull(userId: string): Promise<SaveEnvelope | null> {
    if (!this.isConfigured()) return null;
    const cleanUid = userId.trim();
    if (!cleanUid) return null;
    if (!this.fetchImpl) {
      throw new CloudSaveError("Bu ortamda fetch API bulunamadı.", "network");
    }

    const headers = await this.buildHeaders();
    const res = await this.executeFetch(this.buildDocumentUrl(cleanUid), {
      method: "GET",
      headers,
    });

    if (res.status === 404) {
      return null;
    }
    if (res.status === 401 || res.status === 403) {
      throw new CloudSaveError(`Bulut kayıt yetkilendirme hatası (HTTP ${res.status}).`, "auth", res.status);
    }
    if (!res.ok) {
      throw new CloudSaveError(`Bulut kayıt okunamadı (HTTP ${res.status}).`, "http", res.status);
    }

    let doc: FirestoreDocument;
    try {
      doc = (await res.json()) as FirestoreDocument;
    } catch {
      throw new CloudSaveError("Firestore yanıtı geçerli JSON değil.", "invalid-response", res.status);
    }

    const decoded = decodeSaveEnvelopeFromFirestore(doc);
    if (!decoded) {
      throw new CloudSaveError("Firestore belgesi geçerli SaveEnvelope biçiminde değil.", "invalid-response");
    }
    return decoded;
  }

  public async push(userId: string, envelope: SaveEnvelope): Promise<void> {
    if (!this.isConfigured()) return;
    const cleanUid = userId.trim();
    if (!cleanUid) return;
    if (!this.fetchImpl) {
      throw new CloudSaveError("Bu ortamda fetch API bulunamadı.", "network");
    }

    const headers = await this.buildHeaders({ "Content-Type": "application/json" });
    const body = JSON.stringify(encodeSaveEnvelopeToFirestore(envelope));
    const res = await this.executeFetch(this.buildDocumentUrl(cleanUid), {
      method: "PATCH",
      headers,
      body,
    });

    if (res.status === 401 || res.status === 403) {
      throw new CloudSaveError(`Bulut kayıt yazma yetkisi reddedildi (HTTP ${res.status}).`, "auth", res.status);
    }
    if (!res.ok) {
      throw new CloudSaveError(`Bulut kayıt yazılamadı (HTTP ${res.status}).`, "http", res.status);
    }
  }

  private async buildHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...extra,
    };
    if (this.authTokenProvider) {
      try {
        const token = await this.authTokenProvider();
        if (token && token.trim().length > 0) {
          headers.Authorization = `Bearer ${token.trim()}`;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Kimlik doğrulama belirteci alınamadı.";
        throw new CloudSaveError(msg, "auth");
      }
    }
    return headers;
  }

  private async executeFetch(url: string, init: RequestInit): Promise<Response> {
    if (!this.fetchImpl) {
      throw new CloudSaveError("fetch API kullanılamıyor.", "network");
    }
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer =
      controller && this.timeoutMs > 0
        ? setTimeout(() => controller.abort(), this.timeoutMs)
        : null;
    try {
      return await this.fetchImpl(url, {
        ...init,
        signal: controller?.signal,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ağ bağlantısı başarısız.";
      throw new CloudSaveError(`Bulut kayıt ağ hatası: ${msg}`, "network");
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }
}
