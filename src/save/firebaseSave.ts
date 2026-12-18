import type { CloudSaveProvider, SaveEnvelope } from "./saveTypes";

export interface FirebaseWebConfig {
  apiKey?: string;
  authDomain?: string;
  databaseURL?: string;
  projectId?: string;
  appId?: string;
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
 * Cloud Save adapter contract backed by Firebase Firestore REST API / SDK.
 * Remains gracefully inactive until Firebase credentials are supplied in .env.
 * See docs/04-cross-platform-save-sync.md for the exact Firestore document schema & security rules.
 */
export class FirebaseCloudSaveProvider implements CloudSaveProvider {
  public readonly name = "firebase-firestore";
  private readonly config: FirebaseWebConfig;

  constructor(config: FirebaseWebConfig = readFirebaseEnvConfig()) {
    this.config = config;
  }

  public isConfigured(): boolean {
    return Boolean(this.config.apiKey && this.config.projectId);
  }

  public async pull(_userId: string): Promise<SaveEnvelope | null> {
    if (!this.isConfigured()) return null;
    // Phase 2 wiring: authenticate via Firebase Auth (Google / Play Games token)
    // and read users/{uid}/saves/main from Firestore.
    return null;
  }

  public async push(_userId: string, _envelope: SaveEnvelope): Promise<void> {
    if (!this.isConfigured()) return;
    // Phase 2 wiring: transactional revision-checked write to users/{uid}/saves/main.
  }
}
