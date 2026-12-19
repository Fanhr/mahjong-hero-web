import http from 'node:http';
import net from 'node:net';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import {
  decodeSingleWireFrame,
  FrameCodecError,
  getMsgIdName,
  WireFrameStreamDecoder,
} from '@mahjong-web/shared';
import type { GatewayConfig } from './config.js';

export interface GatewayStats {
  activeConnections: number;
  totalConnections: number;
  framesClientToServer: number;
  framesServerToClient: number;
  bytesClientToServer: number;
  bytesServerToClient: number;
}

function rawDataToUint8Array(data: RawData): Uint8Array {
  if (Buffer.isBuffer(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (Array.isArray(data)) {
    const merged = Buffer.concat(data);
    return new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
  }
  return new Uint8Array(data);
}

/**
 * 零侵入 WebSocket <-> TCP 二进制帧透传网关。
 * 每条 WS 连接 1:1 绑定一条到 MahjongHero C++ 服务端的 TCP 连接：
 * - 上行：WS Binary Frame `[4B len][2B msgId][Proto3]` 校验后原样写入 TCP
 * - 下行：TCP 字节流经 WireFrameStreamDecoder 切出完整单帧，逐帧作为 WS Binary Frame 下推
 */
export class WsTcpGateway {
  private readonly config: GatewayConfig;
  private readonly httpServer: http.Server;
  private readonly wss: WebSocketServer;
  private readonly startedAt = Date.now();
  private readonly activeSockets = new Set<{ ws: WebSocket; tcp: net.Socket }>();
  private readonly stats: GatewayStats = {
    activeConnections: 0,
    totalConnections: 0,
    framesClientToServer: 0,
    framesServerToClient: 0,
    bytesClientToServer: 0,
    bytesServerToClient: 0,
  };
  private nextConnId = 1;

  constructor(config: GatewayConfig) {
    this.config = config;
    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: 4 * 1024 * 1024 + 8,
    });

    this.httpServer = http.createServer((req, res) => {
      this.handleHttpRequest(req, res);
    });

    this.httpServer.on('upgrade', (req, socket, head) => {
      this.handleUpgrade(req, socket, head);
    });
  }

  get address(): { host: string; port: number } | null {
    const addr = this.httpServer.address();
    if (!addr || typeof addr === 'string') return null;
    return { host: addr.address, port: addr.port };
  }

  getStats(): GatewayStats {
    return { ...this.stats };
  }

  async start(): Promise<{ host: string; port: number }> {
    return new Promise((resolve, reject) => {
      this.httpServer.once('error', reject);
      this.httpServer.listen(this.config.wsPort, this.config.wsHost, () => {
        this.httpServer.off('error', reject);
        const addr = this.address;
        if (!addr) {
          reject(new Error('Failed to obtain listening address'));
          return;
        }
        resolve(addr);
      });
    });
  }

  async stop(): Promise<void> {
    for (const pair of this.activeSockets) {
      pair.ws.close(1001, 'Gateway shutting down');
      pair.tcp.destroy();
    }
    this.activeSockets.clear();
    this.stats.activeConnections = 0;

    await new Promise<void>((resolve) => {
      this.wss.close(() => {
        this.httpServer.close(() => resolve());
      });
    });
  }

  private handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/healthz') {
      const payload = JSON.stringify({
        status: 'ok',
        wsPath: this.config.wsPath,
        tcpTarget: `${this.config.tcpHost}:${this.config.tcpPort}`,
        mockTcp: this.config.useMockTcp,
        uptimeMs: Date.now() - this.startedAt,
        stats: this.stats,
      });
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'access-control-allow-origin': '*',
      });
      res.end(payload);
      return;
    }

    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not Found. Connect via WebSocket at ' + this.config.wsPath);
  }

  private handleUpgrade(
    req: http.IncomingMessage,
    socket: import('node:stream').Duplex,
    head: Buffer,
  ): void {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname !== this.config.wsPath) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    if (this.config.allowedOrigins.length > 0) {
      const origin = req.headers.origin ?? '';
      if (!this.config.allowedOrigins.includes(origin)) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    if (this.stats.activeConnections >= this.config.maxConnections) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.onWebSocketConnected(ws, req);
    });
  }

  private onWebSocketConnected(ws: WebSocket, req: http.IncomingMessage): void {
    const connId = this.nextConnId++;
    const remoteIp = req.socket.remoteAddress ?? 'unknown';
    const tcp = net.createConnection({
      host: this.config.tcpHost,
      port: this.config.tcpPort,
    });
    tcp.setNoDelay(true);

    const pair = { ws, tcp };
    this.activeSockets.add(pair);
    this.stats.activeConnections = this.activeSockets.size;
    this.stats.totalConnections++;

    const decoder = new WireFrameStreamDecoder();
    const pendingBeforeConnect: Uint8Array[] = [];
    let pendingBytes = 0;
    let tcpConnected = false;
    let closed = false;

    const connectTimer = setTimeout(() => {
      if (!tcpConnected && !closed) {
        cleanup(1011, 'Upstream TCP connect timeout');
      }
    }, this.config.tcpConnectTimeoutMs);

    const cleanup = (wsCloseCode?: number, wsCloseReason?: string) => {
      if (closed) return;
      closed = true;
      clearTimeout(connectTimer);
      this.activeSockets.delete(pair);
      this.stats.activeConnections = this.activeSockets.size;

      if (!tcp.destroyed) {
        tcp.destroy();
      }
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        if (wsCloseCode !== undefined) {
          ws.close(wsCloseCode, wsCloseReason ?? '');
        } else {
          ws.close(1000);
        }
      }
    };

    tcp.on('connect', () => {
      tcpConnected = true;
      clearTimeout(connectTimer);
      for (const frame of pendingBeforeConnect) {
        tcp.write(frame);
      }
      pendingBeforeConnect.length = 0;
      pendingBytes = 0;
    });

    tcp.on('data', (chunk: Buffer) => {
      if (closed) return;
      try {
        const frames = decoder.push(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
        for (const frame of frames) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (ws.bufferedAmount > this.config.maxSendQueueBytes) {
            cleanup(1013, 'Client send queue overflow');
            return;
          }
          ws.send(frame, { binary: true });
          this.stats.framesServerToClient++;
          this.stats.bytesServerToClient += frame.byteLength;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[ws-gateway][conn#${connId}] TCP frame decode error: ${msg}`);
        cleanup(1011, 'Upstream malformed frame');
      }
    });

    tcp.on('end', () => {
      cleanup(1000, 'Upstream closed');
    });

    tcp.on('error', (err) => {
      if (!closed) {
        console.warn(`[ws-gateway][conn#${connId}] TCP error (${remoteIp}): ${err.message}`);
      }
      cleanup(1011, 'Upstream TCP error');
    });

    tcp.on('close', () => {
      cleanup(1000, 'Upstream closed');
    });

    ws.on('message', (data: RawData, isBinary: boolean) => {
      if (closed) return;
      if (!isBinary) {
        cleanup(1003, 'Only binary frames are supported');
        return;
      }

      const raw = rawDataToUint8Array(data);
      try {
        const { msgId } = decodeSingleWireFrame(raw);
        this.stats.framesClientToServer++;
        this.stats.bytesClientToServer += raw.byteLength;
        if (process.env.WS_DEBUG_FRAMES === '1') {
          console.log(`[ws-gateway][conn#${connId}] C->S ${getMsgIdName(msgId)} (${raw.byteLength}B)`);
        }
      } catch (err) {
        const reason = err instanceof FrameCodecError ? err.message : 'Invalid wire frame';
        cleanup(1002, reason.slice(0, 120));
        return;
      }

      if (!tcpConnected) {
        pendingBytes += raw.byteLength;
        if (pendingBytes > this.config.maxSendQueueBytes) {
          cleanup(1013, 'Pre-connect queue overflow');
          return;
        }
        pendingBeforeConnect.push(raw);
        return;
      }

      if (tcp.writableLength > this.config.maxSendQueueBytes) {
        cleanup(1013, 'Upstream backpressure overflow');
        return;
      }
      tcp.write(raw);
    });

    ws.on('close', () => {
      cleanup();
    });

    ws.on('error', (err) => {
      if (!closed) {
        console.warn(`[ws-gateway][conn#${connId}] WS error (${remoteIp}): ${err.message}`);
      }
      cleanup();
    });
  }
}
