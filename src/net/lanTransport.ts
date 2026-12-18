import {
  decodeCoopPacket,
  encodeCoopPacket,
  generateRoomCode,
  type CoopCatSnapshot,
  type CoopPacket,
} from "./protocol";
import type { MultiplayerTransport, RoomSessionInfo } from "./transport";

export interface LanTransportOptions {
  webSocketFactory?: (url: string) => WebSocket;
  connectTimeoutMs?: number;
  reconnect?: boolean;
  maxReconnectAttempts?: number;
  reconnectBaseDelayMs?: number;
  onStatusChange?: (connected: boolean, note: string) => void;
}

const WS_OPEN_STATE = 1;

/**
 * Same Wi-Fi LAN Co-op transport over local WebSocket host/relay (`server/lan-relay.mjs`).
 * Designed so Windows, Web, or Android can connect over port 48910 via room code or LAN IP.
 */
export class LanWebSocketTransport implements MultiplayerTransport {
  public readonly kind = "lan" as const;
  private socket: WebSocket | null = null;
  private listener: ((snapshot: CoopCatSnapshot) => void) | null = null;
  private packetListener: ((packet: CoopPacket) => void) | null = null;

  private readonly wsFactory: (url: string) => WebSocket;
  private readonly connectTimeoutMs: number;
  private readonly reconnectEnabled: boolean;
  private readonly maxReconnectAttempts: number;
  private readonly reconnectBaseDelayMs: number;
  private readonly onStatusChange?: (connected: boolean, note: string) => void;

  private activeUrl: string | null = null;
  private activeRoomCode: string | null = null;
  private intentionalDisconnect = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly relayUrl: string,
    options?: LanTransportOptions,
  ) {
    this.wsFactory =
      options?.webSocketFactory ??
      ((url: string) => {
        if (typeof WebSocket === "undefined") {
          throw new Error("Bu ortamda WebSocket desteklenmiyor.");
        }
        return new WebSocket(url);
      });
    this.connectTimeoutMs = Math.max(200, options?.connectTimeoutMs ?? 5000);
    this.reconnectEnabled = options?.reconnect ?? true;
    this.maxReconnectAttempts = Math.max(0, options?.maxReconnectAttempts ?? 5);
    this.reconnectBaseDelayMs = Math.max(50, options?.reconnectBaseDelayMs ?? 500);
    this.onStatusChange = options?.onStatusChange;
  }

  public isConnected(): boolean {
    return this.socket?.readyState === WS_OPEN_STATE;
  }

  public async hostRoom(preferredCode?: string): Promise<RoomSessionInfo> {
    const code = (preferredCode?.trim().toUpperCase() || generateRoomCode()).slice(0, 8);
    const url = this.buildConnectionUrl(code, "host");
    await this.openSession(url, code);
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
    if (!code) {
      throw new Error("Geçerli bir LAN oda kodu girin.");
    }
    const url = this.buildConnectionUrl(code, "guest");
    await this.openSession(url, code);
    return {
      roomCode: code,
      transport: this.kind,
      role: "guest",
      connected: true,
      note: `LAN odasına bağlanıldı: ${code}`,
    };
  }

  public sendSnapshot(snapshot: CoopCatSnapshot): void {
    this.sendPacket({ type: "snapshot", payload: snapshot });
  }

  public sendPacket(packet: CoopPacket): void {
    if (this.socket && this.socket.readyState === WS_OPEN_STATE) {
      this.socket.send(encodeCoopPacket(packet));
    }
  }

  public onRemoteSnapshot(listener: (snapshot: CoopCatSnapshot) => void): void {
    this.listener = listener;
  }

  public onPacket(listener: (packet: CoopPacket) => void): void {
    this.packetListener = listener;
  }

  public disconnect(): void {
    this.intentionalDisconnect = true;
    this.activeUrl = null;
    this.activeRoomCode = null;
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
    this.closeActiveSocket();
  }

  private buildConnectionUrl(roomCode: string, role: "host" | "guest"): string {
    const cleanBase = this.relayUrl.trim();
    const sep = cleanBase.includes("?") ? "&" : "?";
    return `${cleanBase}${sep}room=${encodeURIComponent(roomCode)}&role=${role}`;
  }

  private async openSession(url: string, roomCode: string): Promise<void> {
    this.clearReconnectTimer();
    this.closeActiveSocket();
    this.intentionalDisconnect = false;
    this.reconnectAttempts = 0;
    this.activeUrl = url;
    this.activeRoomCode = roomCode;
    await this.connect(url);
  }

  private connect(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      let ws: WebSocket;
      try {
        ws = this.wsFactory(url);
      } catch (err) {
        reject(err instanceof Error ? err : new Error("LAN WebSocket başlatılamadı."));
        return;
      }

      this.socket = ws;
      let settled = false;

      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      };

      const timeoutId = setTimeout(() => {
        if (settled) return;
        this.detachSocketHandlers(ws);
        try {
          ws.close();
        } catch {
          // Ignore close error on timed-out socket
        }
        if (this.socket === ws) {
          this.socket = null;
        }
        finish(new Error("LAN WebSocket bağlantısı zaman aşımına uğradı."));
      }, this.connectTimeoutMs);

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.onStatusChange?.(true, `LAN bağlantısı aktif (${this.activeRoomCode ?? ""}).`);
        finish();
      };

      ws.onerror = () => {
        if (!settled) {
          this.detachSocketHandlers(ws);
          if (this.socket === ws) {
            this.socket = null;
          }
          finish(new Error("LAN WebSocket bağlantısı kurulamadı."));
        }
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        const packet = decodeCoopPacket(event.data);
        if (!packet) return;
        this.packetListener?.(packet);
        if (packet.type === "snapshot") {
          this.listener?.(packet.payload);
        }
      };

      ws.onclose = () => {
        if (this.socket === ws) {
          this.socket = null;
        }
        if (!settled) {
          finish(new Error("LAN WebSocket bağlantısı kapandı."));
          return;
        }
        if (!this.intentionalDisconnect && this.activeUrl) {
          this.onStatusChange?.(false, "LAN bağlantısı kesildi, yeniden bağlanılıyor...");
          this.scheduleReconnect();
        }
      };
    });
  }

  private scheduleReconnect(): void {
    if (!this.reconnectEnabled || this.intentionalDisconnect || !this.activeUrl) return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.onStatusChange?.(false, "LAN yeniden bağlanma denemeleri tükendi.");
      return;
    }

    this.clearReconnectTimer();
    const attempt = ++this.reconnectAttempts;
    const delayMs = Math.min(5000, this.reconnectBaseDelayMs * Math.pow(2, attempt - 1));
    const targetUrl = this.activeUrl;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.intentionalDisconnect || this.activeUrl !== targetUrl) return;
      void this.connect(targetUrl).catch(() => {
        if (!this.intentionalDisconnect && this.activeUrl === targetUrl) {
          this.scheduleReconnect();
        }
      });
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private detachSocketHandlers(ws: WebSocket): void {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
  }

  private closeActiveSocket(): void {
    if (!this.socket) return;
    const current = this.socket;
    this.socket = null;
    this.detachSocketHandlers(current);
    try {
      current.close();
    } catch {
      // Ignore already-closed WebSocket errors
    }
  }
}
