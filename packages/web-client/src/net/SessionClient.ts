import {
  CLIENT_HEARTBEAT_INTERVAL_MS,
  CommonProto,
  decodeServerPacket,
  encodeClientPacket,
  GameActionProto,
  getMsgIdName,
  LoginProto,
  MatchProto,
  MsgId,
  RoomProto,
  type ClientPacket,
  type ServerPacket,
} from '@mahjong-web/shared';
import { ClockSync, type ClockSyncSnapshot } from './ClockSync.js';
import { WsTransport, type TransportState } from './WsTransport.js';

export interface FrameTraceEntry {
  id: number;
  at: string;
  dir: 'C->S' | 'S->C' | 'SYS';
  msgName: string;
  bytes: number;
  summary: string;
}

export interface SessionClientHooks {
  onTransportState?: (state: TransportState) => void;
  onPacket?: (packet: ServerPacket) => void;
  onClockSync?: (clock: ClockSyncSnapshot) => void;
  onTrace?: (entry: FrameTraceEntry) => void;
  onDisconnected?: (code: number, reason: string) => void;
}

/**
 * 强类型会话客户端：
 * - 统一收发 Proto3 二进制帧（登录/匹配/准备/局内 12 类动作/断线重连/表情）
 * - 维护客户端自增 Action seq
 * - 管理独立 Web Worker 8s 心跳（抗浏览器后台节流）与 visibilitychange 切回探活
 */
export class SessionClient {
  private readonly transport: WsTransport;
  private readonly clock = new ClockSync();
  private readonly hooks: SessionClientHooks;
  private heartbeatWorker: Worker | null = null;
  private visibilityBound = false;
  private traceSeq = 1;
  private actionSeq = 1n;

  constructor(hooks: SessionClientHooks = {}) {
    this.hooks = hooks;
    this.transport = new WsTransport({
      onStateChange: (state) => {
        this.hooks.onTransportState?.(state);
        if (state === 'connected') {
          this.startHeartbeat();
          this.ping();
        } else if (state === 'disconnected') {
          this.stopHeartbeat();
        }
      },
      onBinaryFrame: (frame) => this.handleIncomingFrame(frame),
      onClose: (code, reason) => {
        this.emitTrace('SYS', 'WS_CLOSE', 0, `code=${code} reason=${reason || '(none)'}`);
        this.hooks.onDisconnected?.(code, reason);
      },
      onError: (msg) => {
        this.emitTrace('SYS', 'WS_ERROR', 0, msg);
      },
    });
  }

  get clockSnapshot(): ClockSyncSnapshot {
    return this.clock.getSnapshot();
  }

  get isConnected(): boolean {
    return this.transport.currentState === 'connected';
  }

  remainingMs(deadlineMs: bigint): number | null {
    return this.clock.remainingMs(deadlineMs);
  }

  async connect(wsUrl: string): Promise<void> {
    this.clock.reset();
    this.emitTrace('SYS', 'WS_CONNECT', 0, `connecting to ${wsUrl}`);
    await this.transport.connect(wsUrl);
    this.emitTrace('SYS', 'WS_OPEN', 0, `connected to ${wsUrl}`);
  }

  disconnect(): void {
    this.stopHeartbeat();
    this.transport.disconnect();
  }

  sendPacket(packet: ClientPacket, summary = ''): void {
    const wire = encodeClientPacket(packet);
    this.transport.send(wire);
    this.emitTrace('C->S', getMsgIdName(packet.msgId), wire.byteLength, summary);
  }

  login(account: string, isNewAccount: boolean, token = ''): void {
    this.sendPacket(
      {
        msgId: MsgId.C_LOGIN_REQ,
        body: LoginProto.LoginReq.create({
          account,
          token,
          clientVer: 'web-2.5d-0.1.0',
          isNewAccount,
        }),
      },
      `account=${account} mode=${isNewAccount ? 'register' : 'login'}`,
    );
  }

  resumeGame(roomId: string): void {
    this.sendPacket(
      {
        msgId: MsgId.C_RESUME_GAME_REQ,
        body: LoginProto.ResumeGameReq.create({ roomId }),
      },
      `roomId=${roomId}`,
    );
  }

  ping(): void {
    if (!this.isConnected) return;
    const perfNow = BigInt(Math.round(performance.now()));
    this.sendPacket(
      {
        msgId: MsgId.C_PING,
        body: LoginProto.Ping.create({ clientTimeMs: perfNow }),
      },
      `clientTimeMs=${perfNow.toString()}`,
    );
  }

  joinMatch(heroId: number, mode: CommonProto.MatchMode, friendRoomCode = ''): void {
    this.sendPacket(
      {
        msgId: MsgId.C_JOIN_MATCH_REQ,
        body: MatchProto.JoinMatchReq.create({
          heroId,
          mode,
          friendRoomCode,
        }),
      },
      `heroId=${heroId} mode=${CommonProto.matchModeToJSON(mode)}`,
    );
  }

  cancelMatch(): void {
    this.sendPacket(
      {
        msgId: MsgId.C_CANCEL_MATCH_REQ,
        body: MatchProto.CancelMatchReq.create({}),
      },
      'cancel match',
    );
  }

  ready(isReady = true): void {
    this.sendPacket(
      {
        msgId: MsgId.C_READY_REQ,
        body: RoomProto.ReadyReq.create({ ready: isReady }),
      },
      `ready=${String(isReady)}`,
    );
  }

  sendEmote(emoteId: number): void {
    this.sendPacket(
      {
        msgId: MsgId.C_EMOTE_REQ,
        body: RoomProto.EmoteReq.create({ emoteId }),
      },
      `emoteId=${emoteId}`,
    );
  }

  sendClientAction(partial: Omit<Partial<GameActionProto.ClientAction>, 'seq'>, summary: string): bigint {
    const seq = this.actionSeq++;
    const body = GameActionProto.ClientAction.create({
      ...partial,
      seq,
    });
    this.sendPacket(
      {
        msgId: MsgId.C_CLIENT_ACTION,
        body,
      },
      `seq=${seq.toString()} ${summary}`,
    );
    return seq;
  }

  private handleIncomingFrame(frame: Uint8Array): void {
    try {
      const packet = decodeServerPacket(frame);
      let summary = '';

      switch (packet.msgId) {
        case MsgId.S_PONG: {
          const snap = this.clock.recordPong(packet.body.clientTimeMs, packet.body.serverTimeMs);
          this.hooks.onClockSync?.(snap);
          summary = `serverMs=${packet.body.serverTimeMs.toString()} rtt=${snap.rttMs}ms offset=${snap.serverOffsetMs.toString()}ms`;
          break;
        }
        case MsgId.S_LOGIN_RESP:
          summary = `code=${CommonProto.errorCodeToJSON(packet.body.code)} player=${packet.body.playerId} resumable=${packet.body.resumableRoomId || '-'} heroes=${packet.body.heroes.length}`;
          break;
        case MsgId.S_RESUME_GAME_RESP:
          summary = `code=${CommonProto.errorCodeToJSON(packet.body.code)} room=${packet.body.roomId}`;
          break;
        case MsgId.S_KICK:
          summary = `reason=${LoginProto.kickNotify_ReasonToJSON(packet.body.reason)} detail=${packet.body.detail}`;
          break;
        case MsgId.S_JOIN_MATCH_RESP:
          summary = `code=${CommonProto.errorCodeToJSON(packet.body.code)} queue=${packet.body.queueSize}`;
          break;
        case MsgId.S_MATCH_FOUND:
          summary = `room=${packet.body.roomId} seat=${packet.body.seat} players=${packet.body.players.length}`;
          break;
        case MsgId.S_ROOM_STATE:
          summary = `room=${packet.body.roomId} seats=${packet.body.seats.length}`;
          break;
        case MsgId.S_GAME_START:
          summary = `room=${packet.body.roomId} round=${packet.body.roundIndex} dealer=${packet.body.dealerSeat}`;
          break;
        case MsgId.S_SERVER_MESSAGE: {
          const m = packet.body;
          if (m.stateSync) {
            summary = `StateSync v=${m.stateSync.stateVersion.toString()} phase=${CommonProto.phaseTypeToJSON(m.stateSync.phase)} cur=${m.stateSync.currentSeat} pending=${m.stateSync.pending?.kind ?? 0} wall=${m.stateSync.wallRemaining}`;
          } else if (m.actionAck) {
            summary = `Ack seq=${m.actionAck.seq.toString()} code=${CommonProto.errorCodeToJSON(m.actionAck.code)} ${m.actionAck.detail}`;
          } else if (m.winEvent) {
            summary = `WinEvent winner=${m.winEvent.winnerSeat} type=${m.winEvent.winType}`;
          } else if (m.meldEvent) {
            summary = `MeldEvent seat=${m.meldEvent.seat} type=${m.meldEvent.meld?.type}`;
          } else if (m.cardActivated) {
            summary = `CardActivated seat=${m.cardActivated.seat} ${m.cardActivated.effectDesc}`;
          } else if (m.hpChange) {
            summary = `HpChange seat=${m.hpChange.seat} delta=${m.hpChange.deltaX10}`;
          } else if (m.tributeReveal) {
            summary = `TributeReveal offers=${m.tributeReveal.offers.length}`;
          } else if (m.settleDetail) {
            summary = `SettleDetail stats=${m.settleDetail.stats.length}`;
          } else if (m.gameOver) {
            summary = `GameOver winner=${m.gameOver.winnerSeat}`;
          } else {
            summary = 'ServerMessage event';
          }
          break;
        }
        default:
          summary = '';
      }

      this.emitTrace('S->C', getMsgIdName(packet.msgId), frame.byteLength, summary);
      this.hooks.onPacket?.(packet);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emitTrace('SYS', 'DECODE_ERR', frame.byteLength, msg);
    }
  }

  private readonly onVisibilityChange = () => {
    if (document.visibilityState === 'visible' && this.isConnected) {
      this.emitTrace('SYS', 'TAB_VISIBLE', 0, 'foreground resume -> sending immediate Ping');
      this.ping();
    }
  };

  private startHeartbeat(): void {
    this.stopHeartbeat();
    if (typeof Worker !== 'undefined') {
      const worker = new Worker(new URL('./heartbeatWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = () => {
        if (this.isConnected) this.ping();
      };
      worker.postMessage({ cmd: 'start', intervalMs: CLIENT_HEARTBEAT_INTERVAL_MS });
      this.heartbeatWorker = worker;
    }
    if (typeof document !== 'undefined' && !this.visibilityBound) {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.visibilityBound = true;
    }
  }

  private stopHeartbeat(): void {
    if (this.heartbeatWorker) {
      this.heartbeatWorker.postMessage({ cmd: 'stop' });
      this.heartbeatWorker.terminate();
      this.heartbeatWorker = null;
    }
    if (typeof document !== 'undefined' && this.visibilityBound) {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.visibilityBound = false;
    }
  }

  private emitTrace(dir: FrameTraceEntry['dir'], msgName: string, bytes: number, summary: string): void {
    const now = new Date();
    const at = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(
      now.getSeconds(),
    ).padStart(2, '0')}.${String(now.getMilliseconds()).padStart(3, '0')}`;
    this.hooks.onTrace?.({
      id: this.traceSeq++,
      at,
      dir,
      msgName,
      bytes,
      summary,
    });
  }
}
