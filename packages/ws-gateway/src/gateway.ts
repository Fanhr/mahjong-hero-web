import http from 'node:http';
import net from 'node:net';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import {
  CommonProto,
  decodeServerPacket,
  decodeSingleWireFrame,
  encodeClientPacket,
  encodeServerPacket,
  FrameCodecError,
  getMsgIdName,
  LoginProto,
  MsgId,
  WireFrameStreamDecoder,
} from '@mahjong-web/shared';
import { handleAuthHttpRequest } from './auth/authHttpHandler.js';
import { AuthService, type VerifiedWsTicket } from './auth/authService.js';
import type { GatewayConfig } from './config.js';
import { FriendRoomService } from './social/friendRoomService.js';
import { PresenceTracker } from './social/presenceTracker.js';
import { handleSocialHttpRequest } from './social/socialHttpHandler.js';
import { SocialService } from './social/socialService.js';

export interface GatewayStats {
  activeConnections: number;
  totalConnections: number;
  framesClientToServer: number;
  framesServerToClient: number;
  bytesClientToServer: number;
  bytesServerToClient: number;
  rejectedTickets: number;
  overwrittenLogins: number;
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
 * 零侵入 WebSocket <-> TCP 二进制帧透传网关（含 M3 账号系统 Phase 1 HTTP Auth 与 WS Ticket 防顶号覆写）。
 *
 * 每条 WS 连接 1:1 绑定一条到 MahjongHero C++ 服务端的 TCP 连接：
 * - AUTH_REQUIRED=1 时：WS 握手必须携带一次性 /api/auth/ws-ticket 票据；
 *   网关拦截 C_LOGIN_REQ 并强制覆写 account = verifiedPlayerId（自动维护 is_new_account 与自愈重试），
 *   C++ 引擎零改动即可彻底封堵公网撞号顶号漏洞！
 */
export class WsTcpGateway {
  private readonly config: GatewayConfig;
  private readonly httpServer: http.Server;
  private readonly wss: WebSocketServer;
  private readonly authService: AuthService | null;
  private readonly presenceTracker: PresenceTracker;
  private readonly socialService: SocialService | null;
  private readonly friendRoomService: FriendRoomService | null;
  private readonly startedAt = Date.now();
  private readonly activeSockets = new Set<{ ws: WebSocket; tcp: net.Socket }>();
  private readonly stats: GatewayStats = {
    activeConnections: 0,
    totalConnections: 0,
    framesClientToServer: 0,
    framesServerToClient: 0,
    bytesClientToServer: 0,
    bytesServerToClient: 0,
    rejectedTickets: 0,
    overwrittenLogins: 0,
  };
  private readonly roomMetaCache = new Map<
    string,
    { mode: CommonProto.MatchMode; heroes: Map<string, number>; updatedAtMs: number }
  >();
  private guestReclaimTimer: ReturnType<typeof setInterval> | null = null;
  private nextConnId = 1;

  constructor(config: GatewayConfig) {
    this.config = config;
    this.authService = config.authEnabled
      ? new AuthService({
          dbPath: config.authDbPath,
          jwtSecret: config.jwtSecret,
          accessTokenTtlSec: config.accessTokenTtlSec,
          refreshTokenTtlSec: config.refreshTokenTtlSec,
          wsTicketTtlSec: config.wsTicketTtlSec,
          rateLimitRelaxed: config.authRateLimitRelaxed,
        })
      : null;

    this.presenceTracker = new PresenceTracker();
    if (this.authService) {
      this.socialService = new SocialService(this.authService, this.presenceTracker);
      this.friendRoomService = new FriendRoomService(
        this.authService,
        this.presenceTracker,
        this.socialService,
      );
      this.socialService.setFriendRoomCodeResolver((playerId) =>
        this.friendRoomService!.getPlayerRoomCode(playerId),
      );
      this.guestReclaimTimer = setInterval(() => {
        try {
          this.authService?.reclaimInactiveGuests();
        } catch (err) {
          console.warn('[ws-gateway] guest UID reclaim failed:', err);
        }
      }, 6 * 60 * 60 * 1000);
      this.guestReclaimTimer.unref();
    } else {
      this.socialService = null;
      this.friendRoomService = null;
    }

    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: 4 * 1024 * 1024 + 8,
    });

    this.httpServer = http.createServer((req, res) => {
      void this.handleHttpRequest(req, res);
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

  getAuthService(): AuthService | null {
    return this.authService;
  }

  getPresenceTracker(): PresenceTracker {
    return this.presenceTracker;
  }

  getSocialService(): SocialService | null {
    return this.socialService;
  }

  getFriendRoomService(): FriendRoomService | null {
    return this.friendRoomService;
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
    if (this.guestReclaimTimer) {
      clearInterval(this.guestReclaimTimer);
      this.guestReclaimTimer = null;
    }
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
    this.authService?.close();
  }

  private async handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (this.authService) {
      const handled = await handleAuthHttpRequest(req, res, url, this.authService, {
        allowedOrigins: this.config.allowedOrigins,
        cookieSecureMode: this.config.cookieSecureMode,
        cookieSameSite: this.config.cookieSameSite,
        refreshTokenTtlSec: this.config.refreshTokenTtlSec,
      });
      if (handled) return;

      if (this.socialService && this.friendRoomService) {
        const socialHandled = await handleSocialHttpRequest(
          req,
          res,
          url,
          {
            auth: this.authService,
            presence: this.presenceTracker,
            social: this.socialService,
            friendRooms: this.friendRoomService,
          },
          { allowedOrigins: this.config.allowedOrigins },
        );
        if (socialHandled) return;
      }
    }

    if (url.pathname === '/healthz') {
      const payload = JSON.stringify({
        status: 'ok',
        wsPath: this.config.wsPath,
        tcpTarget: `${this.config.tcpHost}:${this.config.tcpPort}`,
        mockTcp: this.config.useMockTcp,
        authEnabled: Boolean(this.authService),
        authRequired: this.config.authRequired,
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

    let verifiedAuth: VerifiedWsTicket | null = null;
    const ticket = url.searchParams.get('ticket');
    if (this.authService && (this.config.authRequired || ticket)) {
      verifiedAuth = this.authService.consumeWsTicket(ticket);
      if (!verifiedAuth) {
        this.stats.rejectedTickets++;
        socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.onWebSocketConnected(ws, req, verifiedAuth);
    });
  }

  private onWebSocketConnected(
    ws: WebSocket,
    req: http.IncomingMessage,
    verifiedAuth: VerifiedWsTicket | null,
  ): void {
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
    this.presenceTracker.onConnectionOpen(connId, verifiedAuth?.playerId ?? null);

    const decoder = new WireFrameStreamDecoder();
    const pendingBeforeConnect: Uint8Array[] = [];
    let pendingBytes = 0;
    let tcpConnected = false;
    let closed = false;
    let lastClientVer = 'web-0.3.0';
    let loginHealAttempted = false;
    let activeIsNewAccount = false;
    let activeRoomId: string | null = null;
    let activeMatchMode: CommonProto.MatchMode = CommonProto.MatchMode.MATCH_MODE_NORMAL;
    let activeHeroId = 3;

    const recordRoomMeta = (
      roomId: string,
      mode?: CommonProto.MatchMode,
      heroEntries?: ReadonlyArray<{ playerId: string; heroId: number }>,
    ) => {
      if (!roomId) return;
      const nowMs = Date.now();
      if (this.roomMetaCache.size > 2000) {
        const cutoff = nowMs - 3 * 60 * 60 * 1000;
        for (const [k, v] of this.roomMetaCache) {
          if (v.updatedAtMs < cutoff) this.roomMetaCache.delete(k);
        }
      }
      const existing = this.roomMetaCache.get(roomId) ?? {
        mode: mode ?? CommonProto.MatchMode.MATCH_MODE_NORMAL,
        heroes: new Map<string, number>(),
        updatedAtMs: nowMs,
      };
      if (mode !== undefined && mode !== CommonProto.MatchMode.MATCH_MODE_UNKNOWN) {
        existing.mode = mode;
      }
      if (heroEntries) {
        for (const entry of heroEntries) {
          if (entry.playerId && entry.heroId > 0) {
            existing.heroes.set(entry.playerId, entry.heroId);
          }
        }
      }
      existing.updatedAtMs = nowMs;
      this.roomMetaCache.set(roomId, existing);
    };

    const writeToTcp = (frame: Uint8Array): boolean => {
      if (!tcpConnected) {
        pendingBytes += frame.byteLength;
        if (pendingBytes > this.config.maxSendQueueBytes) {
          cleanup(1013, 'Pre-connect queue overflow');
          return false;
        }
        pendingBeforeConnect.push(frame);
        return true;
      }
      if (tcp.writableLength > this.config.maxSendQueueBytes) {
        cleanup(1013, 'Upstream backpressure overflow');
        return false;
      }
      tcp.write(frame);
      return true;
    };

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
      this.presenceTracker.onConnectionClose(connId);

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

          let outFrame = frame;
          if (this.authService) {
            const decodedHeader = decodeSingleWireFrame(frame);
            if (verifiedAuth && decodedHeader.msgId === MsgId.S_LOGIN_RESP) {
              const packet = decodeServerPacket(frame);
              if (packet.msgId === MsgId.S_LOGIN_RESP) {
                const resp = packet.body;
                // 自动自愈：应对 Redis 清空/内存降级重启后 SQLite cpp_provisioned 与 C++ 不一致
                if (
                  !loginHealAttempted &&
                  resp.code === CommonProto.ErrorCode.ERR_ACCOUNT_NOT_FOUND &&
                  !activeIsNewAccount
                ) {
                  loginHealAttempted = true;
                  activeIsNewAccount = true;
                  this.authService.markCppProvisioned(verifiedAuth.playerId, false);
                  writeToTcp(
                    encodeClientPacket({
                      msgId: MsgId.C_LOGIN_REQ,
                      body: LoginProto.LoginReq.create({
                        account: verifiedAuth.playerId,
                        token: '',
                        clientVer: lastClientVer,
                        isNewAccount: true,
                      }),
                    }),
                  );
                  continue;
                }
                if (
                  !loginHealAttempted &&
                  resp.code === CommonProto.ErrorCode.ERR_ACCOUNT_EXISTS &&
                  activeIsNewAccount
                ) {
                  loginHealAttempted = true;
                  activeIsNewAccount = false;
                  this.authService.markCppProvisioned(verifiedAuth.playerId, true);
                  writeToTcp(
                    encodeClientPacket({
                      msgId: MsgId.C_LOGIN_REQ,
                      body: LoginProto.LoginReq.create({
                        account: verifiedAuth.playerId,
                        token: '',
                        clientVer: lastClientVer,
                        isNewAccount: false,
                      }),
                    }),
                  );
                  continue;
                }

                if (resp.code === CommonProto.ErrorCode.ERR_OK) {
                  this.authService.markCppProvisioned(verifiedAuth.playerId, true);
                  this.presenceTracker.onConnectionAuth(connId, verifiedAuth.playerId);
                  // 用 Auth 库中最新的独立展示昵称覆写下行 AccountInfo.nickname（C++ 零改动即可支持改名）
                  try {
                    const latest = this.authService.getProfile(verifiedAuth.playerId);
                    if (resp.account) {
                      resp.account.nickname = latest.nickname;
                    }
                    outFrame = encodeServerPacket({ msgId: MsgId.S_LOGIN_RESP, body: resp });
                  } catch {
                    // ignore profile sync failure
                  }
                }
              }
            } else if (decodedHeader.msgId === MsgId.S_MATCH_FOUND) {
              if (verifiedAuth) {
                this.friendRoomService?.clearPlayerRoomOnMatchStart(verifiedAuth.playerId);
                this.presenceTracker.setScreen(verifiedAuth.playerId, 'battle');
              }
              try {
                const packet = decodeServerPacket(frame);
                if (packet.msgId === MsgId.S_MATCH_FOUND) {
                  let changed = false;
                  for (const p of packet.body.players) {
                    const nick = this.authService.resolveNickname(p.playerId);
                    if (nick && nick !== p.nickname) {
                      p.nickname = nick;
                      changed = true;
                    }
                  }
                  if (changed) {
                    outFrame = encodeServerPacket({ msgId: MsgId.S_MATCH_FOUND, body: packet.body });
                  }
                }
              } catch {
                // ignore nickname rewrite failure
              }
            } else if (decodedHeader.msgId === MsgId.S_GAME_START) {
              try {
                const packet = decodeServerPacket(frame);
                if (packet.msgId === MsgId.S_GAME_START) {
                  activeRoomId = packet.body.roomId || activeRoomId;
                  recordRoomMeta(packet.body.roomId, undefined, packet.body.players);
                  const cached = this.roomMetaCache.get(packet.body.roomId);
                  if (cached) activeMatchMode = cached.mode;
                  if (verifiedAuth) {
                    const selfInit = packet.body.players.find(
                      (p) => p.playerId === verifiedAuth.playerId,
                    );
                    if (selfInit && selfInit.heroId > 0) activeHeroId = selfInit.heroId;
                  }
                }
              } catch {
                // ignore game start meta parse failure
              }
              if (verifiedAuth) {
                this.friendRoomService?.clearPlayerRoomOnMatchStart(verifiedAuth.playerId);
                this.presenceTracker.setScreen(verifiedAuth.playerId, 'battle');
              }
            } else if (verifiedAuth && decodedHeader.msgId === MsgId.S_SERVER_MESSAGE) {
              try {
                const packet = decodeServerPacket(frame);
                if (packet.msgId === MsgId.S_SERVER_MESSAGE) {
                  if (packet.body.stateSync) {
                    if (packet.body.stateSync.roomId) {
                      activeRoomId = packet.body.stateSync.roomId;
                      const cached = this.roomMetaCache.get(packet.body.stateSync.roomId);
                      if (cached) {
                        activeMatchMode = cached.mode;
                        const cachedHero = cached.heroes.get(verifiedAuth.playerId);
                        if (cachedHero && cachedHero > 0) activeHeroId = cachedHero;
                      }
                    }
                    const syncHeroId = packet.body.stateSync.self?.heroId;
                    if (syncHeroId && syncHeroId > 0) {
                      activeHeroId = syncHeroId;
                    }
                  }
                  if (packet.body.settleDetail) {
                    try {
                      const cachedMeta = activeRoomId
                        ? this.roomMetaCache.get(activeRoomId)
                        : undefined;
                      this.authService.recordMatchSettlement({
                        playerId: verifiedAuth.playerId,
                        roomId: activeRoomId || `match_${Date.now()}_${verifiedAuth.playerId}`,
                        matchMode: cachedMeta?.mode ?? activeMatchMode,
                        heroId: cachedMeta?.heroes.get(verifiedAuth.playerId) ?? activeHeroId,
                        settleDetail: packet.body.settleDetail,
                      });
                    } catch (recordErr) {
                      console.warn('[ws-gateway] failed to record match settlement:', recordErr);
                    }
                  }
                  if (packet.body.gameOver) {
                    this.presenceTracker.setScreen(verifiedAuth.playerId, 'lobby');
                  }
                }
              } catch {
                // ignore presence state parse failure
              }
            } else if (decodedHeader.msgId === MsgId.S_ROOM_STATE) {
              try {
                const packet = decodeServerPacket(frame);
                if (packet.msgId === MsgId.S_ROOM_STATE) {
                  activeRoomId = packet.body.roomId || activeRoomId;
                  if (packet.body.mode !== CommonProto.MatchMode.MATCH_MODE_UNKNOWN) {
                    activeMatchMode = packet.body.mode;
                  }
                  recordRoomMeta(packet.body.roomId, packet.body.mode, packet.body.seats);
                  if (verifiedAuth) {
                    const selfSeat = packet.body.seats.find(
                      (s) => s.playerId === verifiedAuth.playerId,
                    );
                    if (selfSeat && selfSeat.heroId > 0) activeHeroId = selfSeat.heroId;
                  }
                  let changed = false;
                  for (const seat of packet.body.seats) {
                    const nick = this.authService.resolveNickname(seat.playerId);
                    if (nick && nick !== seat.nickname) {
                      seat.nickname = nick;
                      changed = true;
                    }
                  }
                  if (changed) {
                    outFrame = encodeServerPacket({ msgId: MsgId.S_ROOM_STATE, body: packet.body });
                  }
                }
              } catch {
                // ignore nickname rewrite failure
              }
            }
          }

          if (ws.bufferedAmount > this.config.maxSendQueueBytes) {
            cleanup(1013, 'Client send queue overflow');
            return;
          }
          ws.send(outFrame, { binary: true });
          this.stats.framesServerToClient++;
          this.stats.bytesServerToClient += outFrame.byteLength;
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
      let forwardFrame = raw;
      try {
        const { msgId, payload } = decodeSingleWireFrame(raw);
        // 安全核心：若该连接通过了 WS Ticket 认证，拦截并强制覆写 C_LOGIN_REQ.account
        if (verifiedAuth && msgId === MsgId.C_LOGIN_REQ) {
          const reqMsg = LoginProto.LoginReq.decode(payload);
          lastClientVer = reqMsg.clientVer || lastClientVer;
          loginHealAttempted = false;
          // 每次登录重查最新 cpp_provisioned，防止重连错判
          const fresh = this.authService?.getProfile(verifiedAuth.playerId);
          activeIsNewAccount = !(fresh?.cppProvisioned ?? verifiedAuth.cppProvisioned);
          forwardFrame = encodeClientPacket({
            msgId: MsgId.C_LOGIN_REQ,
            body: LoginProto.LoginReq.create({
              account: verifiedAuth.playerId,
              token: '',
              clientVer: lastClientVer,
              isNewAccount: activeIsNewAccount,
            }),
          });
          this.stats.overwrittenLogins++;
        } else if (this.config.authRequired && !verifiedAuth && msgId === MsgId.C_LOGIN_REQ) {
          cleanup(1008, 'Authentication required');
          return;
        }

        this.stats.framesClientToServer++;
        this.stats.bytesClientToServer += forwardFrame.byteLength;
        if (process.env.WS_DEBUG_FRAMES === '1') {
          console.log(`[ws-gateway][conn#${connId}] C->S ${getMsgIdName(msgId)} (${forwardFrame.byteLength}B)`);
        }
      } catch (err) {
        const reason = err instanceof FrameCodecError ? err.message : 'Invalid wire frame';
        cleanup(1002, reason.slice(0, 120));
        return;
      }

      writeToTcp(forwardFrame);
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
