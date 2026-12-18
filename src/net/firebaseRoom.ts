import { generateRoomCode } from "./protocol";
import type { CoopCatSnapshot, MultiplayerTransport, RoomSessionInfo } from "./transport";
import { readFirebaseEnvConfig, type FirebaseWebConfig } from "../save/firebaseSave";

/**
 * Firebase Online Co-op transport contract (Realtime Database / WebRTC signaling).
 * See docs/05-multiplayer-lan-firebase-playgames.md for full RTDB room schema & security rules.
 */
export class FirebaseRoomTransport implements MultiplayerTransport {
  public readonly kind = "firebase" as const;
  private readonly config: FirebaseWebConfig;

  constructor(config: FirebaseWebConfig = readFirebaseEnvConfig()) {
    this.config = config;
  }

  public isConfigured(): boolean {
    return Boolean(this.config.apiKey && this.config.databaseURL);
  }

  public async hostRoom(preferredCode?: string): Promise<RoomSessionInfo> {
    if (!this.isConfigured()) {
      throw new Error("Firebase Realtime Database yapılandırılmamış (.env).");
    }
    const code = (preferredCode?.trim().toUpperCase() || generateRoomCode()).slice(0, 8);
    return {
      roomCode: code,
      transport: this.kind,
      role: "host",
      connected: false,
      note: `Firebase oda sözleşmesi hazır (${code}). Faz 3'te canlı RTDB/WebRTC akışı bağlanacak.`,
    };
  }

  public async joinRoom(roomCode: string): Promise<RoomSessionInfo> {
    if (!this.isConfigured()) {
      throw new Error("Firebase Realtime Database yapılandırılmamış (.env).");
    }
    return {
      roomCode: roomCode.trim().toUpperCase(),
      transport: this.kind,
      role: "guest",
      connected: false,
      note: "Firebase oda katılım sözleşmesi hazır.",
    };
  }

  public sendSnapshot(_snapshot: CoopCatSnapshot): void {
    // Phase 3: emit over WebRTC DataChannel (signaled via Firebase RTDB)
  }

  public onRemoteSnapshot(_listener: (snapshot: CoopCatSnapshot) => void): void {
    // Phase 3: subscribe to peer snapshots
  }

  public disconnect(): void {
    // Phase 3: close peer connection & remove presence node
  }
}
