import { decodeCoopPacket, encodeCoopPacket, generateRoomCode } from "./protocol";
import type { CoopCatSnapshot, MultiplayerTransport, RoomSessionInfo } from "./transport";

/**
 * Same Wi-Fi LAN Co-op transport over local WebSocket host/relay.
 * Designed so Windows or Android can host a local room on port 48910 and peers join via room code or IP.
 */
export class LanWebSocketTransport implements MultiplayerTransport {
  public readonly kind = "lan" as const;
  private socket: WebSocket | null = null;
  private listener: ((snapshot: CoopCatSnapshot) => void) | null = null;

  constructor(private readonly relayUrl: string) {}

  public async hostRoom(preferredCode?: string): Promise<RoomSessionInfo> {
    const code = (preferredCode?.trim().toUpperCase() || generateRoomCode()).slice(0, 8);
    await this.connect(`${this.relayUrl}?room=${encodeURIComponent(code)}&role=host`);
    return {
      roomCode: code,
      transport: this.kind,
      role: "host",
      connected: true,
      note: `LAN odası kuruldu: ${code}`,
    };
  }

  public async joinRoom(roomCode: string): Promise<RoomSessionInfo> {
    const code = roomCode.trim().toUpperCase();
    await this.connect(`${this.relayUrl}?room=${encodeURIComponent(code)}&role=guest`);
    return {
      roomCode: code,
      transport: this.kind,
      role: "guest",
      connected: true,
      note: `LAN odasına bağlanıldı: ${code}`,
    };
  }

  private connect(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.socket = ws;
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error("LAN WebSocket bağlantısı kurulamadı."));
      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        const packet = decodeCoopPacket(event.data);
        if (packet?.type === "snapshot") {
          this.listener?.(packet.payload);
        }
      };
    });
  }

  public sendSnapshot(snapshot: CoopCatSnapshot): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(encodeCoopPacket({ type: "snapshot", payload: snapshot }));
    }
  }

  public onRemoteSnapshot(listener: (snapshot: CoopCatSnapshot) => void): void {
    this.listener = listener;
  }

  public disconnect(): void {
    this.socket?.close();
    this.socket = null;
  }
}
