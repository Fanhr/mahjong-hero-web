/**
 * 协议核心常量与定点数值工具（严格对齐 MahjongHero 服务端源码）
 */

/** 二进制帧头长度：4B 大端 body_len */
export const FRAME_LENGTH_PREFIX_BYTES = 4;
/** 消息号长度：2B 大端 msg_id */
export const FRAME_MSG_ID_BYTES = 2;
/** 最小合法 body_len（空 Protobuf 消息仅有 2B msg_id） */
export const MIN_FRAME_BODY_LEN = FRAME_MSG_ID_BYTES;
/** 最大合法 body_len（与服务端 MessageCodec::kMaxBodyLen = 4MB 对齐） */
export const MAX_FRAME_BODY_LEN = 4 * 1024 * 1024;

/**
 * 新手教程“无超时”哨兵值：INT64_MAX / 4 = 2,305,843,009,213,693,951n
 * 超过 JS Number.MAX_SAFE_INTEGER (9,007,199,254,740,991)，必须用 BigInt 判定！
 */
export const TUTORIAL_NO_DEADLINE_MS = 2305843009213693951n;

/** 凡是 deadline >= 1e15n（约 3.1 万年）一律视为无超时哨兵 */
export const NO_DEADLINE_THRESHOLD_MS = 1_000_000_000_000_000n;

/** 服务端心跳超时 30s，客户端推荐 8s 一次 Ping */
export const SERVER_HEARTBEAT_TIMEOUT_MS = 30_000;
export const CLIENT_HEARTBEAT_INTERVAL_MS = 8_000;

/** 缺省哨兵（服务端用 -1 表示缺省，0 是合法的 1万 第 0 张） */
export const INVALID_INDEX = -1;

export function isNoDeadline(deadlineMs: bigint): boolean {
  return deadlineMs <= 0n || deadlineMs >= NO_DEADLINE_THRESHOLD_MS;
}

/** 将服务端 ×10 整型血量/伤害格式化为展示字符串（如 876 -> "87.6", 300 -> "30"） */
export function formatX10(valX10: number): string {
  if (valX10 % 10 === 0) {
    return String(valX10 / 10);
  }
  return (valX10 / 10).toFixed(1);
}

/** 将千分比格式化为百分比字符串（如 300 -> "30%", 500 -> "50%"） */
export function formatPermille(permille: number): string {
  if (permille % 10 === 0) {
    return `${permille / 10}%`;
  }
  return `${(permille / 10).toFixed(1)}%`;
}
