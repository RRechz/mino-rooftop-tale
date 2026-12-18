/**
 * Bridge contract for Google Play Games Services v2 on Android.
 * Supports both async JS bridges (Capacitor / Promise-based) and synchronous
 * Android WebView `@JavascriptInterface` bridges (`PlayGamesBridge.kt`), with
 * clean fallbacks on Web and Windows (Tauri / WebView2).
 */
export interface PlayGamesProfile {
  playerId: string;
  displayName: string;
  serverAuthCode?: string;
}

export interface NativePlayGamesBridge {
  isAvailable?(): boolean;
  signIn?(): Promise<PlayGamesProfile | null> | PlayGamesProfile | string | boolean | null | void;
  getPlayerInfoJson?(): string | null;
  getServerAuthCode?(): Promise<string | null> | string | null;
  inviteFriend?(roomCode: string): Promise<boolean> | boolean;
  shareInvite?(roomCode: string, url: string): Promise<boolean> | boolean | void;
  getPendingInviteRoomCode?(): string | null;
}

export interface ShareRoomInviteResult {
  shared: boolean;
  method: "play-games" | "web-share" | "clipboard" | "url-only";
  roomCode: string;
  inviteUrl: string;
  message: string;
}

declare global {
  interface Window {
    MinoPlayGamesBridge?: NativePlayGamesBridge;
  }
}

function getNativeBridge(): NativePlayGamesBridge | null {
  if (typeof window === "undefined") return null;
  return window.MinoPlayGamesBridge ?? null;
}

function parsePlayGamesProfile(raw: unknown): PlayGamesProfile | null {
  let candidate: unknown = raw;
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!trimmed || trimmed === "null") return null;
    try {
      candidate = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return null;
  }
  const obj = candidate as Record<string, unknown>;
  if (obj.signedIn === false) return null;

  const rawId = typeof obj.playerId === "string" ? obj.playerId : typeof obj.id === "string" ? obj.id : "";
  const playerId = rawId.trim();
  if (!playerId) return null;

  const rawName =
    typeof obj.displayName === "string"
      ? obj.displayName
      : typeof obj.name === "string"
        ? obj.name
        : "";
  const displayName = rawName.trim() || "Mino Player";

  const rawCode =
    typeof obj.serverAuthCode === "string"
      ? obj.serverAuthCode
      : typeof obj.authCode === "string"
        ? obj.authCode
        : "";
  const serverAuthCode = rawCode.trim() || undefined;

  return {
    playerId,
    displayName,
    ...(serverAuthCode ? { serverAuthCode } : {}),
  };
}

export function isPlayGamesBridgeAvailable(): boolean {
  const bridge = getNativeBridge();
  if (!bridge) return false;
  if (typeof bridge.isAvailable === "function") {
    try {
      return Boolean(bridge.isAvailable());
    } catch {
      return false;
    }
  }
  return true;
}

export function buildCoopInviteLink(roomCode: string): string {
  const clean = roomCode.trim().toUpperCase();
  return `https://mino.babelsoftware.app/join?room=${encodeURIComponent(clean)}`;
}

export function readInviteCodeFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const fromBridge = window.MinoPlayGamesBridge?.getPendingInviteRoomCode?.();
    if (fromBridge) {
      const normalized = fromBridge.trim().toUpperCase();
      if (/^[A-Z0-9]{4,8}$/.test(normalized)) return normalized;
    }
  } catch {
    // Ignore native bridge errors and fall back to URL query string
  }
  const params = new URLSearchParams(window.location.search);
  const code = params.get("room")?.trim().toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? code : null;
}

/**
 * Signs into Google Play Games Services v2 via `window.MinoPlayGamesBridge`.
 * Safely returns `null` on Web, Windows, or when Play Games is unavailable.
 */
export async function signInPlayGames(): Promise<PlayGamesProfile | null> {
  const bridge = getNativeBridge();
  if (!bridge || !isPlayGamesBridgeAvailable()) {
    return null;
  }

  try {
    if (typeof bridge.signIn === "function") {
      const signInResult = await bridge.signIn();
      const parsedFromSignIn = parsePlayGamesProfile(signInResult);
      if (parsedFromSignIn) {
        return parsedFromSignIn;
      }
      if (signInResult === false) {
        return null;
      }
    }

    if (typeof bridge.getPlayerInfoJson === "function") {
      const infoJson = bridge.getPlayerInfoJson();
      return parsePlayGamesProfile(infoJson);
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Retrieves a Play Games v2 server auth code suitable for linking to Firebase Auth.
 * Safely returns `null` on platforms without Play Games sign-in.
 */
export async function getPlayGamesAuthCode(): Promise<string | null> {
  const bridge = getNativeBridge();
  if (!bridge || !isPlayGamesBridgeAvailable()) {
    return null;
  }

  try {
    if (typeof bridge.getServerAuthCode === "function") {
      const code = await bridge.getServerAuthCode();
      if (typeof code === "string" && code.trim().length > 0) {
        return code.trim();
      }
    }

    if (typeof bridge.getPlayerInfoJson === "function") {
      const cached = parsePlayGamesProfile(bridge.getPlayerInfoJson());
      if (cached?.serverAuthCode) {
        return cached.serverAuthCode;
      }
    }

    const profile = await signInPlayGames();
    return profile?.serverAuthCode ?? null;
  } catch {
    return null;
  }
}

/**
 * Shares a Co-op room invite link using the best available mechanism on the platform:
 * 1) Android `MinoPlayGamesBridge` (`shareInvite` / `inviteFriend`)
 * 2) Web Share API (`navigator.share`)
 * 3) Clipboard API (`navigator.clipboard.writeText`)
 * 4) Direct URL fallback (`url-only`) so the UI can display the link.
 */
export async function shareRoomInvite(roomCode: string): Promise<ShareRoomInviteResult> {
  const cleanCode = roomCode.trim().toUpperCase();
  const inviteUrl = buildCoopInviteLink(cleanCode);
  const shareText = `MINO: Rooftop Tale Co-op odasına katıl! Oda kodu: ${cleanCode}`;

  const bridge = getNativeBridge();
  if (bridge) {
    try {
      // Native Android share sheet (`shareInvite`) works even while Play Games App ID is placeholder.
      if (typeof bridge.shareInvite === "function") {
        const result = await bridge.shareInvite(cleanCode, inviteUrl);
        if (result !== false) {
          return {
            shared: true,
            method: "play-games",
            roomCode: cleanCode,
            inviteUrl,
            message: `Davet paylaşıldı (${cleanCode}).`,
          };
        }
      }
      if (isPlayGamesBridgeAvailable() && typeof bridge.inviteFriend === "function") {
        const invited = await bridge.inviteFriend(cleanCode);
        if (invited) {
          return {
            shared: true,
            method: "play-games",
            roomCode: cleanCode,
            inviteUrl,
            message: `Play Games arkadaşına davet gönderildi (${cleanCode}).`,
          };
        }
      }
    } catch {
      // Fall through to Web Share / Clipboard fallback
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: "MINO — Rooftop Tale Co-op",
        text: shareText,
        url: inviteUrl,
      });
      return {
        shared: true,
        method: "web-share",
        roomCode: cleanCode,
        inviteUrl,
        message: `Davet paylaşıldı (${cleanCode}).`,
      };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return {
          shared: false,
          method: "web-share",
          roomCode: cleanCode,
          inviteUrl,
          message: "Davet paylaşımı iptal edildi.",
        };
      }
      // Fall through to clipboard when Web Share is blocked/unsupported in context
    }
  }

  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      return {
        shared: true,
        method: "clipboard",
        roomCode: cleanCode,
        inviteUrl,
        message: `Davet linki panoya kopyalandı (${cleanCode}).`,
      };
    } catch {
      // Fall through to URL-only fallback
    }
  }

  return {
    shared: false,
    method: "url-only",
    roomCode: cleanCode,
    inviteUrl,
    message: `Davet bağlantısı hazır: ${inviteUrl}`,
  };
}
