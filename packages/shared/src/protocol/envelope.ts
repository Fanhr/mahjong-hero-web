import { ClientAction } from '../proto/game_action.js';
import { ServerMessage } from '../proto/game_state.js';
import {
  KickNotify,
  LoginReq,
  LoginResp,
  Ping,
  Pong,
  ResumeGameReq,
  ResumeGameResp,
} from '../proto/login.js';
import {
  CancelMatchReq,
  CancelMatchResp,
  JoinMatchReq,
  JoinMatchResp,
  MatchFoundNotify,
} from '../proto/match.js';
import { EmoteReq, GameStartNotify, ReadyReq, RoomStateNotify } from '../proto/room.js';
import { decodeSingleWireFrame, encodeWireFrame } from './frameCodec.js';
import { MsgId } from './messageIds.js';

export type ClientPacket =
  | { msgId: typeof MsgId.C_LOGIN_REQ; body: LoginReq }
  | { msgId: typeof MsgId.C_PING; body: Ping }
  | { msgId: typeof MsgId.C_JOIN_MATCH_REQ; body: JoinMatchReq }
  | { msgId: typeof MsgId.C_CANCEL_MATCH_REQ; body: CancelMatchReq }
  | { msgId: typeof MsgId.C_READY_REQ; body: ReadyReq }
  | { msgId: typeof MsgId.C_CLIENT_ACTION; body: ClientAction }
  | { msgId: typeof MsgId.C_RESUME_GAME_REQ; body: ResumeGameReq }
  | { msgId: typeof MsgId.C_EMOTE_REQ; body: EmoteReq };

export type ServerPacket =
  | { msgId: typeof MsgId.S_LOGIN_RESP; body: LoginResp }
  | { msgId: typeof MsgId.S_PONG; body: Pong }
  | { msgId: typeof MsgId.S_JOIN_MATCH_RESP; body: JoinMatchResp }
  | { msgId: typeof MsgId.S_CANCEL_MATCH_RESP; body: CancelMatchResp }
  | { msgId: typeof MsgId.S_MATCH_FOUND; body: MatchFoundNotify }
  | { msgId: typeof MsgId.S_ROOM_STATE; body: RoomStateNotify }
  | { msgId: typeof MsgId.S_GAME_START; body: GameStartNotify }
  | { msgId: typeof MsgId.S_SERVER_MESSAGE; body: ServerMessage }
  | { msgId: typeof MsgId.S_RESUME_GAME_RESP; body: ResumeGameResp }
  | { msgId: typeof MsgId.S_KICK; body: KickNotify };

export function encodeClientPacket(packet: ClientPacket): Uint8Array {
  switch (packet.msgId) {
    case MsgId.C_LOGIN_REQ:
      return encodeWireFrame(packet.msgId, LoginReq.encode(packet.body).finish());
    case MsgId.C_PING:
      return encodeWireFrame(packet.msgId, Ping.encode(packet.body).finish());
    case MsgId.C_JOIN_MATCH_REQ:
      return encodeWireFrame(packet.msgId, JoinMatchReq.encode(packet.body).finish());
    case MsgId.C_CANCEL_MATCH_REQ:
      return encodeWireFrame(packet.msgId, CancelMatchReq.encode(packet.body).finish());
    case MsgId.C_READY_REQ:
      return encodeWireFrame(packet.msgId, ReadyReq.encode(packet.body).finish());
    case MsgId.C_CLIENT_ACTION:
      return encodeWireFrame(packet.msgId, ClientAction.encode(packet.body).finish());
    case MsgId.C_RESUME_GAME_REQ:
      return encodeWireFrame(packet.msgId, ResumeGameReq.encode(packet.body).finish());
    case MsgId.C_EMOTE_REQ:
      return encodeWireFrame(packet.msgId, EmoteReq.encode(packet.body).finish());
  }
}

export function decodeClientPacket(frame: Uint8Array): ClientPacket {
  const { msgId, payload } = decodeSingleWireFrame(frame);
  switch (msgId) {
    case MsgId.C_LOGIN_REQ:
      return { msgId, body: LoginReq.decode(payload) };
    case MsgId.C_PING:
      return { msgId, body: Ping.decode(payload) };
    case MsgId.C_JOIN_MATCH_REQ:
      return { msgId, body: JoinMatchReq.decode(payload) };
    case MsgId.C_CANCEL_MATCH_REQ:
      return { msgId, body: CancelMatchReq.decode(payload) };
    case MsgId.C_READY_REQ:
      return { msgId, body: ReadyReq.decode(payload) };
    case MsgId.C_CLIENT_ACTION:
      return { msgId, body: ClientAction.decode(payload) };
    case MsgId.C_RESUME_GAME_REQ:
      return { msgId, body: ResumeGameReq.decode(payload) };
    case MsgId.C_EMOTE_REQ:
      return { msgId, body: EmoteReq.decode(payload) };
    default:
      throw new Error(`Unknown client msgId: 0x${msgId.toString(16)}`);
  }
}

export function encodeServerPacket(packet: ServerPacket): Uint8Array {
  switch (packet.msgId) {
    case MsgId.S_LOGIN_RESP:
      return encodeWireFrame(packet.msgId, LoginResp.encode(packet.body).finish());
    case MsgId.S_PONG:
      return encodeWireFrame(packet.msgId, Pong.encode(packet.body).finish());
    case MsgId.S_JOIN_MATCH_RESP:
      return encodeWireFrame(packet.msgId, JoinMatchResp.encode(packet.body).finish());
    case MsgId.S_CANCEL_MATCH_RESP:
      return encodeWireFrame(packet.msgId, CancelMatchResp.encode(packet.body).finish());
    case MsgId.S_MATCH_FOUND:
      return encodeWireFrame(packet.msgId, MatchFoundNotify.encode(packet.body).finish());
    case MsgId.S_ROOM_STATE:
      return encodeWireFrame(packet.msgId, RoomStateNotify.encode(packet.body).finish());
    case MsgId.S_GAME_START:
      return encodeWireFrame(packet.msgId, GameStartNotify.encode(packet.body).finish());
    case MsgId.S_SERVER_MESSAGE:
      return encodeWireFrame(packet.msgId, ServerMessage.encode(packet.body).finish());
    case MsgId.S_RESUME_GAME_RESP:
      return encodeWireFrame(packet.msgId, ResumeGameResp.encode(packet.body).finish());
    case MsgId.S_KICK:
      return encodeWireFrame(packet.msgId, KickNotify.encode(packet.body).finish());
  }
}

export function decodeServerPacket(frame: Uint8Array): ServerPacket {
  const { msgId, payload } = decodeSingleWireFrame(frame);
  switch (msgId) {
    case MsgId.S_LOGIN_RESP:
      return { msgId, body: LoginResp.decode(payload) };
    case MsgId.S_PONG:
      return { msgId, body: Pong.decode(payload) };
    case MsgId.S_JOIN_MATCH_RESP:
      return { msgId, body: JoinMatchResp.decode(payload) };
    case MsgId.S_CANCEL_MATCH_RESP:
      return { msgId, body: CancelMatchResp.decode(payload) };
    case MsgId.S_MATCH_FOUND:
      return { msgId, body: MatchFoundNotify.decode(payload) };
    case MsgId.S_ROOM_STATE:
      return { msgId, body: RoomStateNotify.decode(payload) };
    case MsgId.S_GAME_START:
      return { msgId, body: GameStartNotify.decode(payload) };
    case MsgId.S_SERVER_MESSAGE:
      return { msgId, body: ServerMessage.decode(payload) };
    case MsgId.S_RESUME_GAME_RESP:
      return { msgId, body: ResumeGameResp.decode(payload) };
    case MsgId.S_KICK:
      return { msgId, body: KickNotify.decode(payload) };
    default:
      throw new Error(`Unknown server msgId: 0x${msgId.toString(16)}`);
  }
}
