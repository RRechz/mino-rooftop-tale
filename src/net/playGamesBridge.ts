/**
 * Bridge contract for Google Play Games Services v2 on Android.
 * Allows Android native shell (Capacitor / Kotlin WebView) to expose Play Games sign-in,
 * server auth code (for Firebase Auth linking), and deep-link friend room invitations.
 */
export interface PlayGamesProfile {
  playerId: string;
  displayName: string;
  serverAuthCode?: string;
}

export interface NativePlayGamesBridge {
  signIn(): Promise<PlayGamesProfile | null>;
  inviteFriend(roomCode: string): Promise<boolean>;
  getPendingInviteRoomCode(): string | null;
}

declare global {
  interface Window {
    MinoPlayGamesBridge?: NativePlayGamesBridge;
  }
}

export function isPlayGamesBridgeAvailable(): boolean {
  return typeof window !== "undefined" && Boolean(window.MinoPlayGamesBridge);
}

export function buildCoopInviteLink(roomCode: string): string {
  const clean = roomCode.trim().toUpperCase();
  return `https://mino.babelsoftware.app/join?room=${encodeURIComponent(clean)}`;
}

export function readInviteCodeFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const fromBridge = window.MinoPlayGamesBridge?.getPendingInviteRoomCode?.();
  if (fromBridge) return fromBridge.trim().toUpperCase();
  const params = new URLSearchParams(window.location.search);
  const code = params.get("room")?.trim().toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? code : null;
}
