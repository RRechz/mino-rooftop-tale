import http from "node:http";
import crypto from "node:crypto";
import os from "node:os";

export const DEFAULT_PORT = 48910;
export const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

const OPCODE_CONTINUATION = 0x0;
const OPCODE_TEXT = 0x1;
const OPCODE_BINARY = 0x2;
const OPCODE_CLOSE = 0x8;
const OPCODE_PING = 0x9;
const OPCODE_PONG = 0xa;

const ROOM_CODE_PATTERN = /^[A-Z0-9_-]{2,16}$/;

/**
 * Encodes an unmasked server-to-client RFC 6455 WebSocket frame.
 * @param {number} opcode
 * @param {Buffer | string} payload
 * @returns {Buffer}
 */
export function encodeWsFrame(opcode, payload = Buffer.alloc(0)) {
  const data = typeof payload === "string" ? Buffer.from(payload, "utf8") : Buffer.from(payload);
  const len = data.length;

  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return Buffer.concat([header, data]);
}

/**
 * Builds an RFC 6455 close frame carrying an optional 2-byte status code and UTF-8 reason.
 * @param {number} code
 * @param {string} reason
 * @returns {Buffer}
 */
export function encodeCloseFrame(code = 1000, reason = "") {
  const reasonBuf = Buffer.from(reason, "utf8");
  const payload = Buffer.allocUnsafe(2 + reasonBuf.length);
  payload.writeUInt16BE(code, 0);
  reasonBuf.copy(payload, 2);
  return encodeWsFrame(OPCODE_CLOSE, payload);
}

/**
 * Lists non-internal IPv4 addresses on this machine so LAN peers on the same Wi-Fi
 * (Android, Web, Windows) know which address to enter.
 * @returns {string[]}
 */
export function getLocalLanAddresses() {
  const interfaces = os.networkInterfaces();
  const preferred = [];
  const fallback = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if ((info.family === "IPv4" || info.family === 4) && !info.internal && info.address) {
        if (info.address.startsWith("169.254.")) {
          fallback.push(info.address);
        } else {
          preferred.push(info.address);
        }
      }
    }
  }
  const list = preferred.length > 0 ? preferred : fallback;
  return Array.from(new Set(list));
}

function rejectUpgrade(socket, statusCode, statusText, body) {
  if (!socket.destroyed) {
    socket.write(
      `HTTP/1.1 ${statusCode} ${statusText}\r\n` +
        `Content-Type: text/plain; charset=utf-8\r\n` +
        `Content-Length: ${Buffer.byteLength(body)}\r\n` +
        `Connection: close\r\n\r\n` +
        body,
    );
    socket.destroy();
  }
}

/**
 * Creates a zero-dependency RFC 6455 LAN Co-op WebSocket relay server.
 * Groups peers by `?room=CODE` (max 2 peers per room by default) and relays text frames
 * between peers in the same room with minimal latency.
 *
 * @param {{ maxPeersPerRoom?: number; maxPayloadBytes?: number; logger?: ((msg: string) => void) | null }} [options]
 */
export function createLanRelayServer(options = {}) {
  const maxPeersPerRoom = options.maxPeersPerRoom ?? 2;
  const maxPayloadBytes = options.maxPayloadBytes ?? 64 * 1024;
  const log = options.logger === undefined ? null : options.logger;

  /** @type {Map<string, Set<{ id: string; room: string; role: string; socket: import("node:net").Socket; closed: boolean; lastAlive: number }>>} */
  const rooms = new Map();
  let nextPeerId = 1;

  function removePeer(peer) {
    if (peer.closed) return;
    peer.closed = true;
    const roomSet = rooms.get(peer.room);
    if (roomSet) {
      roomSet.delete(peer);
      if (roomSet.size === 0) {
        rooms.delete(peer.room);
      }
    }
    log?.(`[lan-relay] peer ${peer.id} left room ${peer.room}`);
  }

  function sendRaw(socket, frame) {
    if (!socket.destroyed && socket.writable) {
      try {
        socket.write(frame);
      } catch {
        // Socket closing mid-write; cleanup runs on close/error
      }
    }
  }

  function broadcastToOtherPeers(sender, textPayload) {
    const roomSet = rooms.get(sender.room);
    if (!roomSet || roomSet.size < 2) return;
    const frame = encodeWsFrame(OPCODE_TEXT, textPayload);
    for (const peer of roomSet) {
      if (peer !== sender && !peer.closed) {
        sendRaw(peer.socket, frame);
      }
    }
  }

  function closePeerWithCode(peer, code, reason = "") {
    if (!peer.closed) {
      sendRaw(peer.socket, encodeCloseFrame(code, reason));
    }
    removePeer(peer);
    if (!peer.socket.destroyed) {
      peer.socket.end();
    }
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/health") {
      let clients = 0;
      for (const set of rooms.values()) clients += set.size;
      const body = JSON.stringify({
        ok: true,
        service: "mino-lan-relay",
        rooms: rooms.size,
        clients,
      });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      });
      res.end(body);
      return;
    }

    res.writeHead(426, {
      "Content-Type": "text/plain; charset=utf-8",
      Upgrade: "websocket",
    });
    res.end("MINO LAN Relay expects a WebSocket connection (?room=CODE).\n");
  });

  server.on("upgrade", (req, socket, head) => {
    const upgradeHeader = String(req.headers.upgrade || "").toLowerCase();
    const connectionHeader = String(req.headers.connection || "").toLowerCase();
    const wsKey = req.headers["sec-websocket-key"];
    const wsVersion = req.headers["sec-websocket-version"];

    if (
      upgradeHeader !== "websocket" ||
      !connectionHeader.includes("upgrade") ||
      typeof wsKey !== "string" ||
      wsKey.trim().length === 0 ||
      (wsVersion && wsVersion !== "13")
    ) {
      rejectUpgrade(socket, 400, "Bad Request", "Invalid WebSocket upgrade headers.");
      return;
    }

    const url = new URL(req.url || "/", "http://localhost");
    const roomCode = (url.searchParams.get("room") || "").trim().toUpperCase();
    const role = (url.searchParams.get("role") || "peer").trim().toLowerCase();

    if (!ROOM_CODE_PATTERN.test(roomCode)) {
      rejectUpgrade(socket, 400, "Bad Request", "Missing or invalid ?room=CODE query parameter.");
      return;
    }

    let roomSet = rooms.get(roomCode);
    if (roomSet && roomSet.size >= maxPeersPerRoom) {
      rejectUpgrade(socket, 409, "Conflict", `Room ${roomCode} is full (max ${maxPeersPerRoom} peers).`);
      return;
    }

    const acceptKey = crypto
      .createHash("sha1")
      .update(wsKey.trim() + WS_GUID)
      .digest("base64");

    socket.setNoDelay(true);
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
        "Upgrade: websocket\r\n" +
        "Connection: Upgrade\r\n" +
        `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`,
    );

    if (!roomSet) {
      roomSet = new Set();
      rooms.set(roomCode, roomSet);
    }

    const peer = {
      id: `p${nextPeerId++}`,
      room: roomCode,
      role,
      socket,
      closed: false,
      lastAlive: Date.now(),
    };
    roomSet.add(peer);
    log?.(`[lan-relay] peer ${peer.id} (${role}) joined room ${roomCode} (${roomSet.size}/${maxPeersPerRoom})`);

    let recvBuffer = Buffer.alloc(0);
    /** @type {number | null} */
    let fragmentedOpcode = null;
    /** @type {Buffer[]} */
    let fragmentedChunks = [];
    let fragmentedLength = 0;

    function processIncomingBuffer() {
      while (recvBuffer.length >= 2 && !peer.closed) {
        const b0 = recvBuffer[0];
        const b1 = recvBuffer[1];
        const fin = (b0 & 0x80) !== 0;
        const rsv = b0 & 0x70;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;

        if (rsv !== 0) {
          closePeerWithCode(peer, 1002, "Unsupported reserved bits");
          return;
        }
        if (!masked) {
          // RFC 6455 §5.1: client-to-server frames MUST be masked
          closePeerWithCode(peer, 1002, "Client frames must be masked");
          return;
        }

        let offset = 2;
        if (payloadLen === 126) {
          if (recvBuffer.length < offset + 2) return;
          payloadLen = recvBuffer.readUInt16BE(offset);
          offset += 2;
        } else if (payloadLen === 127) {
          if (recvBuffer.length < offset + 8) return;
          const bigLen = recvBuffer.readBigUInt64BE(offset);
          if (bigLen > BigInt(maxPayloadBytes)) {
            closePeerWithCode(peer, 1009, "Payload too large");
            return;
          }
          payloadLen = Number(bigLen);
          offset += 8;
        }

        if (payloadLen > maxPayloadBytes) {
          closePeerWithCode(peer, 1009, "Payload too large");
          return;
        }

        const isControl = opcode >= 0x8;
        if (isControl && (!fin || payloadLen > 125)) {
          closePeerWithCode(peer, 1002, "Invalid control frame");
          return;
        }

        const frameLength = offset + 4 + payloadLen;
        if (recvBuffer.length < frameLength) {
          // Wait for more TCP bytes
          return;
        }

        const maskKey = recvBuffer.subarray(offset, offset + 4);
        const maskedPayload = recvBuffer.subarray(offset + 4, frameLength);
        const payload = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          payload[i] = maskedPayload[i] ^ maskKey[i & 3];
        }

        recvBuffer = recvBuffer.subarray(frameLength);
        peer.lastAlive = Date.now();

        if (opcode === OPCODE_PING) {
          sendRaw(socket, encodeWsFrame(OPCODE_PONG, payload));
          continue;
        }

        if (opcode === OPCODE_PONG) {
          continue;
        }

        if (opcode === OPCODE_CLOSE) {
          const closeCode = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
          closePeerWithCode(peer, closeCode);
          return;
        }

        if (opcode === OPCODE_TEXT || opcode === OPCODE_BINARY) {
          if (fragmentedOpcode !== null) {
            closePeerWithCode(peer, 1002, "Unexpected data frame during fragmentation");
            return;
          }
          if (fin) {
            if (opcode === OPCODE_TEXT) {
              broadcastToOtherPeers(peer, payload);
            }
          } else {
            fragmentedOpcode = opcode;
            fragmentedChunks = [payload];
            fragmentedLength = payload.length;
          }
          continue;
        }

        if (opcode === OPCODE_CONTINUATION) {
          if (fragmentedOpcode === null) {
            closePeerWithCode(peer, 1002, "Unexpected continuation frame");
            return;
          }
          fragmentedLength += payload.length;
          if (fragmentedLength > maxPayloadBytes) {
            closePeerWithCode(peer, 1009, "Fragmented message too large");
            return;
          }
          fragmentedChunks.push(payload);
          if (fin) {
            const fullPayload = Buffer.concat(fragmentedChunks, fragmentedLength);
            const completedOpcode = fragmentedOpcode;
            fragmentedOpcode = null;
            fragmentedChunks = [];
            fragmentedLength = 0;
            if (completedOpcode === OPCODE_TEXT) {
              broadcastToOtherPeers(peer, fullPayload);
            }
          }
          continue;
        }

        closePeerWithCode(peer, 1002, "Unsupported opcode");
        return;
      }
    }

    socket.on("data", (chunk) => {
      recvBuffer = recvBuffer.length === 0 ? chunk : Buffer.concat([recvBuffer, chunk]);
      processIncomingBuffer();
    });

    socket.on("close", () => removePeer(peer));
    socket.on("end", () => removePeer(peer));
    socket.on("error", () => removePeer(peer));

    if (head && head.length > 0) {
      recvBuffer = Buffer.from(head);
      processIncomingBuffer();
    }
  });

  function listen(port = DEFAULT_PORT, host = "0.0.0.0") {
    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, host, () => {
        server.off("error", reject);
        const addr = server.address();
        const boundPort = typeof addr === "object" && addr ? addr.port : port;
        resolve({
          port: boundPort,
          host,
          lanAddresses: getLocalLanAddresses(),
        });
      });
    });
  }

  function close() {
    return new Promise((resolve) => {
      for (const roomSet of rooms.values()) {
        for (const peer of Array.from(roomSet)) {
          closePeerWithCode(peer, 1001, "Server shutting down");
          peer.socket.destroy();
        }
      }
      rooms.clear();
      server.close(() => resolve());
    });
  }

  function getStats() {
    let clients = 0;
    for (const set of rooms.values()) clients += set.size;
    return { rooms: rooms.size, clients };
  }

  return { server, rooms, listen, close, getStats };
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    const selfPath = decodeURIComponent(new URL(import.meta.url).pathname)
      .replace(/^\/([A-Za-z]:)/, "$1")
      .replace(/\\/g, "/");
    const argPath = process.argv[1].replace(/\\/g, "/");
    return process.platform === "win32"
      ? selfPath.toLowerCase() === argPath.toLowerCase()
      : selfPath === argPath;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const port = Number.parseInt(process.env.PORT || "", 10) || DEFAULT_PORT;
  const relay = createLanRelayServer({
    logger: (msg) => console.log(msg),
  });

  relay
    .listen(port, "0.0.0.0")
    .then(({ port: boundPort, lanAddresses }) => {
      console.log("");
      console.log("MINO: Rooftop Tale - LAN Co-op Relay Server");
      console.log(`  Localhost : ws://127.0.0.1:${boundPort}`);
      if (lanAddresses.length > 0) {
        for (const ip of lanAddresses) {
          console.log(`  Wi-Fi LAN : ws://${ip}:${boundPort}`);
        }
      } else {
        console.log("  Wi-Fi LAN : (no active IPv4 LAN interface detected)");
      }
      console.log(`  Health    : http://127.0.0.1:${boundPort}/health`);
      console.log("  Protocol  : RFC 6455 WebSocket (?room=CODE, max 2 peers/room)");
      console.log("");
    })
    .catch((err) => {
      console.error("[lan-relay] Failed to start:", err);
      process.exitCode = 1;
    });

  const shutdown = () => {
    void relay.close().then(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
