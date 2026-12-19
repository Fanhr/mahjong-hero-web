import net from 'node:net';
import {
  CommonProto,
  decodeClientPacket,
  encodeServerPacket,
  LoginProto,
  MatchProto,
  MsgId,
  WireFrameStreamDecoder,
} from '@mahjong-web/shared';

function buildHeroConfigs(): LoginProto.HeroConfig[] {
  const { HeroConfig, HeroSkill, SkillTiming } = LoginProto;
  return [
    HeroConfig.create({
      heroId: 1,
      name: '小幺',
      title: '烈焰学院',
      hpMaxX10: 1000,
      apInit: 1,
      apMax: 5,
      passiveDesc: '无法吃牌；对手吃己方弃牌时+1AP；首回合触发定缺换三张',
      skills: [
        HeroSkill.create({ skillId: 1001, name: '挑食', desc: '无法吃牌，被吃+1AP', passive: true, timing: SkillTiming.TIMING_PASSIVE }),
        HeroSkill.create({ skillId: 1002, name: '定缺', desc: '首回合换三张并定缺一门', passive: true, timing: SkillTiming.TIMING_ROUND_START }),
        HeroSkill.create({ skillId: 1003, name: '雄辩', desc: '开杠时消耗1AP对全体对手造成6点伤害', apCost: 1, passive: false, timing: SkillTiming.TIMING_ON_KAN }),
      ],
    }),
    HeroConfig.create({
      heroId: 2,
      name: '汐金',
      title: '观澜学院',
      hpMaxX10: 1000,
      apInit: 1,
      apMax: 5,
      passiveDesc: '开局定金，持金仅可自摸，持金>2触发三金倒',
      skills: [
        HeroSkill.create({ skillId: 1101, name: '爱拼才会赢', desc: '定金与三金倒', passive: true, timing: SkillTiming.TIMING_ROUND_START }),
        HeroSkill.create({ skillId: 1102, name: '夺金', desc: '他人打出己方金时2AP置换', apCost: 2, passive: false, timing: SkillTiming.TIMING_MELD_WINDOW }),
        HeroSkill.create({ skillId: 1103, name: '炼金', desc: '每1AP将至多2张金幻化为任意牌', apCost: 1, passive: false, timing: SkillTiming.TIMING_SKILL_PHASE }),
      ],
    }),
    HeroConfig.create({
      heroId: 3,
      name: '咯哒',
      title: '山鸣学院',
      hpMaxX10: 1000,
      apInit: 1,
      apMax: 5,
      passiveDesc: '首张幺鸡触发冲锋鸡；摸到鸡/幺鸡+1AP且和牌每张+6伤',
      skills: [
        HeroSkill.create({ skillId: 1201, name: '冲锋鸡', desc: '本局首张幺鸡归属判定6伤', passive: true, timing: SkillTiming.TIMING_PASSIVE }),
        HeroSkill.create({ skillId: 1202, name: '翻鸡', desc: '和牌伤害后1AP随机定鸡(每局限5次)', apCost: 1, passive: false, timing: SkillTiming.TIMING_ON_WIN_DAMAGE }),
        HeroSkill.create({ skillId: 1203, name: '生蛋', desc: '摸鸡+1AP，和牌每张鸡+6伤', passive: true, timing: SkillTiming.TIMING_PASSIVE }),
      ],
    }),
    HeroConfig.create({
      heroId: 4,
      name: '澪',
      title: '静水学院',
      hpMaxX10: 1000,
      apInit: 1,
      apMax: 5,
      passiveDesc: '类振听无悔免疫伤害；副露和牌-6伤；可消耗6血立直',
      skills: [
        HeroSkill.create({ skillId: 1301, name: '无悔', desc: '对手弃牌区有同牌荣和己方时伤害归0', passive: true, timing: SkillTiming.TIMING_PASSIVE }),
        HeroSkill.create({ skillId: 1302, name: '清白', desc: '副露状态下和牌伤害-6', passive: true, timing: SkillTiming.TIMING_PASSIVE }),
        HeroSkill.create({ skillId: 1303, name: '立直', desc: '门清听牌付6HP锁手牌，攻+50%/防-50%', apCost: 0, passive: false, timing: SkillTiming.TIMING_SKILL_PHASE }),
      ],
    }),
    HeroConfig.create({
      heroId: 5,
      name: '爱麻鹅',
      title: '学院陪练',
      hpMaxX10: 1000,
      apInit: 1,
      apMax: 5,
      passiveDesc: '低番(<=3)和牌+6伤；他家副露可1AP瑞雪反打',
      skills: [
        HeroSkill.create({ skillId: 1401, name: '瑞雪', desc: '对手明副露时1AP对其造成3点伤害', apCost: 1, passive: false, timing: SkillTiming.TIMING_ON_ANY_MELD }),
        HeroSkill.create({ skillId: 1402, name: '稳重', desc: '普通番<=3和牌伤害+6', passive: true, timing: SkillTiming.TIMING_PASSIVE }),
        HeroSkill.create({ skillId: 1403, name: '回购', desc: '1AP从己方弃牌区换回1张牌', apCost: 1, passive: false, timing: SkillTiming.TIMING_SKILL_PHASE }),
      ],
    }),
  ];
}

/**
 * 协议级全真 Mock MahjongHero TCP 服务器（仅供 M0 本地无 C++/Redis 环境联调与自动化集成测试）
 * 严格遵循 [4B BE len][2B BE msgId][Proto3] 线缆格式与单调时钟 steady_clock 约定。
 */
export class MockMahjongTcpServer {
  private readonly server: net.Server;
  private readonly accounts = new Map<string, LoginProto.AccountInfo>();
  private readonly heroes = buildHeroConfigs();
  private readonly bootHrNs = process.hrtime.bigint();
  private readonly sockets = new Set<net.Socket>();

  constructor() {
    this.server = net.createServer((socket) => this.handleSocket(socket));
  }

  private monotonicNowMs(): bigint {
    // 模拟 C++ steady_clock（进程启动起单调毫秒，特意加上基准偏移以体现非 Unix Epoch）
    return 100_000n + (process.hrtime.bigint() - this.bootHrNs) / 1_000_000n;
  }

  async start(port = 0, host = '127.0.0.1'): Promise<{ host: string; port: number }> {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, host, () => {
        this.server.off('error', reject);
        const addr = this.server.address();
        if (!addr || typeof addr === 'string') {
          reject(new Error('Mock TCP server failed to bind'));
          return;
        }
        resolve({ host: addr.address, port: addr.port });
      });
    });
  }

  async stop(): Promise<void> {
    for (const s of this.sockets) {
      s.destroy();
    }
    this.sockets.clear();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private handleSocket(socket: net.Socket): void {
    socket.setNoDelay(true);
    this.sockets.add(socket);
    const decoder = new WireFrameStreamDecoder();

    socket.on('data', (chunk: Buffer) => {
      try {
        const frames = decoder.push(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
        for (const frame of frames) {
          this.handleFrame(socket, frame);
        }
      } catch {
        socket.destroy();
      }
    });

    socket.on('close', () => {
      this.sockets.delete(socket);
    });
  }

  private handleFrame(socket: net.Socket, rawFrame: Uint8Array): void {
    const packet = decodeClientPacket(rawFrame);

    switch (packet.msgId) {
      case MsgId.C_LOGIN_REQ: {
        const { account, isNewAccount } = packet.body;
        if (account === '__kick_test__') {
          const kick = encodeServerPacket({
            msgId: MsgId.S_KICK,
            body: LoginProto.KickNotify.create({
              reason: LoginProto.KickNotify_Reason.KICK_DUPLICATE_LOGIN,
              detail: 'Simulated duplicate login kick',
            }),
          });
          socket.end(kick);
          return;
        }

        const exists = this.accounts.has(account);
        if (isNewAccount && exists) {
          socket.write(
            encodeServerPacket({
              msgId: MsgId.S_LOGIN_RESP,
              body: LoginProto.LoginResp.create({
                code: CommonProto.ErrorCode.ERR_ACCOUNT_EXISTS,
              }),
            }),
          );
          return;
        }
        if (!isNewAccount && !exists) {
          socket.write(
            encodeServerPacket({
              msgId: MsgId.S_LOGIN_RESP,
              body: LoginProto.LoginResp.create({
                code: CommonProto.ErrorCode.ERR_ACCOUNT_NOT_FOUND,
              }),
            }),
          );
          return;
        }

        let info = this.accounts.get(account);
        if (!info) {
          info = LoginProto.AccountInfo.create({
            playerId: account,
            nickname: account,
            coins: 100n,
            lastHero: 3,
            rankScore: 0n,
            gamesPlayed: 0,
          });
          this.accounts.set(account, info);
        }

        socket.write(
          encodeServerPacket({
            msgId: MsgId.S_LOGIN_RESP,
            body: LoginProto.LoginResp.create({
              code: CommonProto.ErrorCode.ERR_OK,
              playerId: info.playerId,
              account: info,
              resumableRoomId: '',
              heroes: this.heroes,
            }),
          }),
        );
        return;
      }

      case MsgId.C_PING: {
        socket.write(
          encodeServerPacket({
            msgId: MsgId.S_PONG,
            body: LoginProto.Pong.create({
              clientTimeMs: packet.body.clientTimeMs,
              serverTimeMs: this.monotonicNowMs(),
            }),
          }),
        );
        return;
      }

      case MsgId.C_JOIN_MATCH_REQ: {
        socket.write(
          encodeServerPacket({
            msgId: MsgId.S_JOIN_MATCH_RESP,
            body: MatchProto.JoinMatchResp.create({
              code: CommonProto.ErrorCode.ERR_OK,
              queueSize: 1,
            }),
          }),
        );
        return;
      }

      case MsgId.C_CANCEL_MATCH_REQ: {
        socket.write(
          encodeServerPacket({
            msgId: MsgId.S_CANCEL_MATCH_RESP,
            body: MatchProto.CancelMatchResp.create({
              code: CommonProto.ErrorCode.ERR_OK,
            }),
          }),
        );
        return;
      }

      case MsgId.C_RESUME_GAME_REQ: {
        socket.write(
          encodeServerPacket({
            msgId: MsgId.S_RESUME_GAME_RESP,
            body: LoginProto.ResumeGameResp.create({
              code: CommonProto.ErrorCode.ERR_ROOM_NOT_FOUND,
              roomId: packet.body.roomId,
            }),
          }),
        );
        return;
      }

      default:
        return;
    }
  }
}
