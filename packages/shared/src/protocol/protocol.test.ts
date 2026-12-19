import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CommonProto,
  decodeClientPacket,
  decodeServerPacket,
  decodeSingleWireFrame,
  encodeClientPacket,
  encodeServerPacket,
  encodeWireFrame,
  formatPermille,
  formatX10,
  FrameCodecError,
  GameStateProto,
  isNoDeadline,
  LoginProto,
  MsgId,
  TUTORIAL_NO_DEADLINE_MS,
  WireFrameStreamDecoder,
} from '../index.js';

describe('WireFrame Codec & Stream Deframer', () => {
  it('encodes and decodes big-endian [4B len][2B msgId][payload] matching C++ MessageCodec', () => {
    const payload = new Uint8Array([0x0a, 0x04, 0x74, 0x65, 0x73, 0x74]);
    const wire = encodeWireFrame(MsgId.C_LOGIN_REQ, payload);

    assert.equal(wire.byteLength, 12);
    assert.deepEqual(Array.from(wire.subarray(0, 6)), [0, 0, 0, 8, 0x01, 0x01]);

    const decoded = decodeSingleWireFrame(wire);
    assert.equal(decoded.msgId, MsgId.C_LOGIN_REQ);
    assert.deepEqual(Array.from(decoded.payload), Array.from(payload));
  });

  it('handles fragmented TCP chunks and coalesced multi-frame chunks', () => {
    const f1 = encodeClientPacket({
      msgId: MsgId.C_PING,
      body: LoginProto.Ping.create({ clientTimeMs: 123456n }),
    });
    const f2 = encodeClientPacket({
      msgId: MsgId.C_LOGIN_REQ,
      body: LoginProto.LoginReq.create({
        account: 'student_01',
        token: '',
        clientVer: 'web-0.1.0',
        isNewAccount: true,
      }),
    });

    const combined = new Uint8Array(f1.byteLength + f2.byteLength);
    combined.set(f1, 0);
    combined.set(f2, f1.byteLength);

    const decoder = new WireFrameStreamDecoder();
    const out: Uint8Array[] = [];
    for (let i = 0; i < combined.byteLength; i++) {
      out.push(...decoder.push(combined.subarray(i, i + 1)));
    }

    assert.equal(out.length, 2);
    assert.equal(decoder.pendingBytes, 0);

    const p1 = decodeClientPacket(out[0]!);
    assert.equal(p1.msgId, MsgId.C_PING);
    if (p1.msgId === MsgId.C_PING) {
      assert.equal(p1.body.clientTimeMs, 123456n);
    }

    const p2 = decodeClientPacket(out[1]!);
    assert.equal(p2.msgId, MsgId.C_LOGIN_REQ);
    if (p2.msgId === MsgId.C_LOGIN_REQ) {
      assert.equal(p2.body.account, 'student_01');
      assert.equal(p2.body.isNewAccount, true);
    }
  });

  it('rejects malformed frames', () => {
    const badLen = new Uint8Array([0, 0, 0, 1, 0x01]);
    assert.throws(() => decodeSingleWireFrame(badLen), FrameCodecError);

    const truncated = new Uint8Array([0, 0, 0, 10, 0x01, 0x01, 0x00]);
    assert.throws(() => decodeSingleWireFrame(truncated), FrameCodecError);
  });
});

describe('Proto3 BigInt int64 & Tutorial Sentinel Fidelity', () => {
  it('preserves kTutorialNoDeadline (INT64_MAX/4 > Number.MAX_SAFE_INTEGER) losslessly', () => {
    const msg = GameStateProto.ServerMessage.create({
      stateSync: GameStateProto.StateSync.create({
        roomId: 'tut-room-1',
        stateVersion: 7n,
        pending: GameStateProto.PendingAction.create({
          kind: GameStateProto.PendingAction_Kind.PENDING_DISCARD,
          baseDeadlineMs: TUTORIAL_NO_DEADLINE_MS,
          deadlineMs: TUTORIAL_NO_DEADLINE_MS,
        }),
      }),
    });

    const wire = encodeServerPacket({ msgId: MsgId.S_SERVER_MESSAGE, body: msg });
    const decoded = decodeServerPacket(wire);
    assert.equal(decoded.msgId, MsgId.S_SERVER_MESSAGE);
    if (decoded.msgId === MsgId.S_SERVER_MESSAGE) {
      assert.equal(decoded.body.stateSync?.stateVersion, 7n);
      const deadline = decoded.body.stateSync?.pending?.deadlineMs ?? 0n;
      assert.equal(deadline, TUTORIAL_NO_DEADLINE_MS);
      assert.equal(isNoDeadline(deadline), true);
      assert.equal(isNoDeadline(18000n), false);
    }
  });

  it('encodes and decodes LoginResp with HeroConfig and fixed-point helpers', () => {
    const wire = encodeServerPacket({
      msgId: MsgId.S_LOGIN_RESP,
      body: LoginProto.LoginResp.create({
        code: CommonProto.ErrorCode.ERR_OK,
        playerId: 'p_geda',
        account: LoginProto.AccountInfo.create({
          playerId: 'p_geda',
          nickname: '咯哒新生',
          coins: 1200n,
          rankScore: 35n,
        }),
        heroes: [
          LoginProto.HeroConfig.create({
            heroId: 3,
            name: '咯哒',
            title: '山鸣学院',
            hpMaxX10: 1000,
            apInit: 1,
            apMax: 5,
          }),
        ],
      }),
    });

    const decoded = decodeServerPacket(wire);
    assert.equal(decoded.msgId, MsgId.S_LOGIN_RESP);
    if (decoded.msgId === MsgId.S_LOGIN_RESP) {
      assert.equal(decoded.body.code, CommonProto.ErrorCode.ERR_OK);
      assert.equal(decoded.body.account?.coins, 1200n);
      assert.equal(decoded.body.heroes[0]?.name, '咯哒');
    }

    assert.equal(formatX10(300), '30');
    assert.equal(formatX10(876), '87.6');
    assert.equal(formatPermille(500), '50%');
    assert.equal(formatPermille(125), '12.5%');
  });
});
