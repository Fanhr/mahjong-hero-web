/**
 * 消息号路由表（与 MahjongHero/src/net/MessageId.h 严格 1:1 对齐）
 * 线上帧格式：[4B BE body_len (= 2 + payload.byteLength)] [2B BE msg_id] [Protobuf3 payload]
 */
export const MsgId = {
  UNKNOWN: 0x0000,

  // ---- 上行 C -> S (0x01xx) ----
  C_LOGIN_REQ: 0x0101,
  C_PING: 0x0102,
  C_JOIN_MATCH_REQ: 0x0103,
  C_CANCEL_MATCH_REQ: 0x0104,
  C_READY_REQ: 0x0105,
  C_CLIENT_ACTION: 0x0106,
  C_RESUME_GAME_REQ: 0x0107,
  C_EMOTE_REQ: 0x0108,

  // ---- 下行 S -> C (0x02xx) ----
  S_LOGIN_RESP: 0x0201,
  S_PONG: 0x0202,
  S_JOIN_MATCH_RESP: 0x0203,
  S_CANCEL_MATCH_RESP: 0x0204,
  S_MATCH_FOUND: 0x0205,
  S_ROOM_STATE: 0x0206,
  S_GAME_START: 0x0207,
  S_SERVER_MESSAGE: 0x0208,
  S_RESUME_GAME_RESP: 0x0209,
  S_KICK: 0x020a,
} as const;

export type MsgIdValue = (typeof MsgId)[keyof typeof MsgId];

const MSG_ID_NAMES: Record<number, string> = Object.fromEntries(
  Object.entries(MsgId).map(([name, value]) => [value, name]),
);

export function getMsgIdName(msgId: number): string {
  return MSG_ID_NAMES[msgId] ?? `UNKNOWN(0x${msgId.toString(16).padStart(4, '0')})`;
}

export function isClientMsgId(msgId: number): boolean {
  return msgId >= 0x0101 && msgId <= 0x0108;
}

export function isServerMsgId(msgId: number): boolean {
  return msgId >= 0x0201 && msgId <= 0x020a;
}
