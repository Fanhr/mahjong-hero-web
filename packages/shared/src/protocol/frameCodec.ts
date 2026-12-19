import {
  FRAME_LENGTH_PREFIX_BYTES,
  FRAME_MSG_ID_BYTES,
  MAX_FRAME_BODY_LEN,
  MIN_FRAME_BODY_LEN,
} from './constants.js';

export interface DecodedWireFrame {
  msgId: number;
  payload: Uint8Array;
}

export class FrameCodecError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FrameCodecError';
  }
}

/**
 * 编码为线上二进制帧：[4B BE body_len][2B BE msg_id][payload]
 * body_len = 2 + payload.byteLength（不含 4B 长度头）
 */
export function encodeWireFrame(msgId: number, payload: Uint8Array): Uint8Array {
  if (!Number.isInteger(msgId) || msgId < 0 || msgId > 0xffff) {
    throw new FrameCodecError(`Invalid msgId: ${msgId}`);
  }
  const bodyLen = FRAME_MSG_ID_BYTES + payload.byteLength;
  if (bodyLen > MAX_FRAME_BODY_LEN) {
    throw new FrameCodecError(`Frame body too large: ${bodyLen} > ${MAX_FRAME_BODY_LEN}`);
  }

  const out = new Uint8Array(FRAME_LENGTH_PREFIX_BYTES + bodyLen);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  view.setUint32(0, bodyLen, false); // Big-Endian
  view.setUint16(FRAME_LENGTH_PREFIX_BYTES, msgId, false); // Big-Endian
  out.set(payload, FRAME_LENGTH_PREFIX_BYTES + FRAME_MSG_ID_BYTES);
  return out;
}

/**
 * 解码单个完整二进制帧（常用于 WS Binary Frame 校验与解包）
 */
export function decodeSingleWireFrame(frame: Uint8Array): DecodedWireFrame {
  if (frame.byteLength < FRAME_LENGTH_PREFIX_BYTES + MIN_FRAME_BODY_LEN) {
    throw new FrameCodecError(`Frame too short: ${frame.byteLength} bytes`);
  }
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  const bodyLen = view.getUint32(0, false);
  if (bodyLen < MIN_FRAME_BODY_LEN || bodyLen > MAX_FRAME_BODY_LEN) {
    throw new FrameCodecError(`Invalid bodyLen: ${bodyLen}`);
  }
  const expectedTotal = FRAME_LENGTH_PREFIX_BYTES + bodyLen;
  if (frame.byteLength !== expectedTotal) {
    throw new FrameCodecError(
      `Frame length mismatch: header declares ${expectedTotal} bytes, got ${frame.byteLength}`,
    );
  }
  const msgId = view.getUint16(FRAME_LENGTH_PREFIX_BYTES, false);
  const payload = frame.subarray(FRAME_LENGTH_PREFIX_BYTES + FRAME_MSG_ID_BYTES);
  return { msgId, payload };
}

/**
 * 流式 TCP 拆包器（供 WS↔TCP 网关从 TCP 字节流按 [4B len] 切出完整原始帧）
 * 每个产出 Uint8Array 均为完整线上帧（含 4B 头，可直接作为单条 WS Binary Frame 发送）
 */
export class WireFrameStreamDecoder {
  private buffer: Uint8Array = new Uint8Array(0);
  private readonly maxBodyLen: number;

  constructor(maxBodyLen = MAX_FRAME_BODY_LEN) {
    this.maxBodyLen = maxBodyLen;
  }

  /**
   * 写入一段 TCP 数据，返回零个或多个完整线上帧（保留 4B 长度头）
   */
  push(chunk: Uint8Array): Uint8Array[] {
    if (chunk.byteLength === 0) return [];

    // 拼接到内部缓冲
    if (this.buffer.byteLength === 0) {
      this.buffer = chunk;
    } else {
      const merged = new Uint8Array(this.buffer.byteLength + chunk.byteLength);
      merged.set(this.buffer, 0);
      merged.set(chunk, this.buffer.byteLength);
      this.buffer = merged;
    }

    const frames: Uint8Array[] = [];
    let offset = 0;

    while (this.buffer.byteLength - offset >= FRAME_LENGTH_PREFIX_BYTES) {
      const view = new DataView(
        this.buffer.buffer,
        this.buffer.byteOffset + offset,
        this.buffer.byteLength - offset,
      );
      const bodyLen = view.getUint32(0, false);
      if (bodyLen < MIN_FRAME_BODY_LEN || bodyLen > this.maxBodyLen) {
        throw new FrameCodecError(`Stream frame invalid bodyLen: ${bodyLen}`);
      }
      const totalLen = FRAME_LENGTH_PREFIX_BYTES + bodyLen;
      if (this.buffer.byteLength - offset < totalLen) {
        break; // 半包，等待下一次 TCP chunk
      }
      // 拷贝独立 slice，避免持有大缓冲引用
      frames.push(this.buffer.slice(offset, offset + totalLen));
      offset += totalLen;
    }

    if (offset > 0) {
      this.buffer = offset === this.buffer.byteLength ? new Uint8Array(0) : this.buffer.slice(offset);
    }

    return frames;
  }

  get pendingBytes(): number {
    return this.buffer.byteLength;
  }

  reset(): void {
    this.buffer = new Uint8Array(0);
  }
}
