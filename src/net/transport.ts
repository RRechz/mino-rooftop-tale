import { generateRoomCode, type CoopCatSnapshot, type CoopPacket } from "./protocol";

export type { CoopCatSnapshot, CoopPacket } from "./protocol";

export type TransportKind = "local-sim" | "lan" | "firebase";

export interface RoomSessionInfo {
  roomCode: string;
  transport: TransportKind;
  role: "host" | "guest";
  connected: boolean;
  note: string;
}

/**
 * Transport-agnostic Co-op contract so Story Mode & Endless Co-op run identically
 * over Local Wi-Fi LAN, Firebase Realtime/WebRTC, or local offline simulation.
 */
export interface MultiplayerTransport {
  readonly kind: TransportKind;
  hostRoom(preferredCode?: string): Promise<RoomSessionInfo>;
  joinRoom(roomCode: string): Promise<RoomSessionInfo>;
  sendSnapshot(snapshot: CoopCatSnapshot): void;
  onRemoteSnapshot(listener: (snapshot: CoopCatSnapshot) => void): void;
  sendPacket?(packet: CoopPacket): void;
  onPacket?(listener: (packet: CoopPacket) => void): void;
  disconnect(): void;
}

/**
 * Offline room mock that spawns a friendly companion echo (Sora) following behind Mino
 * so room creation and snapshot transport can be verified with zero external servers.
 */
export class LocalSimulatedTransport implements MultiplayerTransport {
  public readonly kind: TransportKind = "local-sim";
  private listener: ((snapshot: CoopCatSnapshot) => void) | null = null;
  private packetListener: ((packet: CoopPacket) => void) | null = null;
  private active = false;

  public async hostRoom(preferredCode?: string): Promise<RoomSessionInfo> {
    this.active = true;
    const code = (preferredCode?.trim().toUpperCase() || generateRoomCode()).slice(0, 8);
    return {
      roomCode: code,
      transport: this.kind,
      role: "host",
      connected: true,
      note: `Yerel test odası açıldı (${code}). Firebase / LAN yapılandırıldığında gerçek eşler bağlanır.`,
    };
  }

  public async joinRoom(roomCode: string): Promise<RoomSessionInfo> {
    this.active = true;
    const code = roomCode.trim().toUpperCase() || "MINO01";
    return {
      roomCode: code,
      transport: this.kind,
      role: "guest",
      connected: true,
      note: `Yerel test odasına katılındı (${code}).`,
    };
  }

  public sendSnapshot(snapshot: CoopCatSnapshot): void {
    if (!this.active) return;
    // Mirror a gentle companion cat slightly behind Player 1 for offline verification
    const echo: CoopCatSnapshot = {
      ...snapshot,
      playerId: "p2",
      x: snapshot.x - snapshot.facing * 56,
      y: snapshot.y,
    };
    this.listener?.(echo);
    this.packetListener?.({ type: "snapshot", payload: echo });
  }

  public onRemoteSnapshot(listener: (snapshot: CoopCatSnapshot) => void): void {
    this.listener = listener;
  }

  public sendPacket(packet: CoopPacket): void {
    if (!this.active) return;
    if (packet.type === "snapshot") {
      this.sendSnapshot(packet.payload);
      return;
    }
    if (packet.type === "ping") {
      this.packetListener?.({ type: "pong", sentAt: packet.sentAt });
    }
  }

  public onPacket(listener: (packet: CoopPacket) => void): void {
    this.packetListener = listener;
  }

  public disconnect(): void {
    this.active = false;
  }
}
