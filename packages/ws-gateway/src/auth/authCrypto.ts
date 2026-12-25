import crypto from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SALT_BYTES = 16;

export interface AccessJwtPayload {
  sub: string; // immutable player_id
  typ: 'access';
  iat: number; // unix seconds
  exp: number; // unix seconds
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

/**
 * Node.js 原生 scrypt 密码哈希（零额外原生依赖）
 * 存储格式：scrypt$N$r$p$saltHex$hashHex
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_BYTES);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number.parseInt(parts[1]!, 10);
  const r = Number.parseInt(parts[2]!, 10);
  const p = Number.parseInt(parts[3]!, 10);
  const saltHex = parts[4]!;
  const expectedHex = parts[5]!;
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p)) return false;

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (salt.length < 8 || expected.length < 16) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, expected.length, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * 轻量 HS256 JWT（仅用于 15 分钟内存态 Access Token）
 */
export function signAccessJwt(playerId: string, secret: string, ttlSec = 900): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: AccessJwtPayload = {
    sub: playerId,
    typ: 'access',
    iat: nowSec,
    exp: nowSec + ttlSec,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', secret).update(signingInput).digest('base64url');
  return `${signingInput}.${sig}`;
}

export function verifyAccessJwt(token: string, secret: string): AccessJwtPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, sigB64] = parts as [string, string, string];

  let header: { alg?: string; typ?: string };
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as { alg?: string; typ?: string };
  } catch {
    return null;
  }
  if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;

  const signingInput = `${headerB64}.${bodyB64}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  let actualSig: Buffer;
  try {
    actualSig = base64UrlDecode(sigB64);
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  let payload: Partial<AccessJwtPayload>;
  try {
    payload = JSON.parse(base64UrlDecode(bodyB64).toString('utf8')) as Partial<AccessJwtPayload>;
  } catch {
    return null;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.typ !== 'access' ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec
  ) {
    return null;
  }
  return payload as AccessJwtPayload;
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function generatePlayerId(): string {
  const alphabet = '0123456789abcdefghjkmnpqrstvwxyz';
  const buf = crypto.randomBytes(12);
  let out = 'u_';
  for (let i = 0; i < buf.length; i++) {
    out += alphabet[buf[i]! % alphabet.length];
  }
  return out;
}

export function generateUuid(): string {
  return crypto.randomUUID();
}

export function generateDiscriminator(): string {
  const n = crypto.randomInt(0, 10000);
  return String(n).padStart(4, '0');
}

export const VANITY_UID_START = 1001;
export const VANITY_UID_END = 1100;

export function formatVanityUid(n: number): string {
  return String(n).padStart(6, '0');
}

export function isVanityUid(code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const n = Number(code);
  return n >= VANITY_UID_START && n <= VANITY_UID_END;
}

/**
 * 6 位纯数字学籍 UID（首位非零，范围 100000..999999；与 001001..001100 测试期靓号区间互不重叠）
 */
export function generateStudentCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

const GUEST_NICKNAMES = [
  '雀坛新生',
  '听牌学长',
  '摸鱼学员',
  '暗杠小将',
  '立直新星',
  '学院新人',
  '手气达人',
  '麻神见习',
  '杠上开花',
  '清一色控',
  '碰碰学妹',
  '门清大师',
];

export function generateGuestNickname(): string {
  return GUEST_NICKNAMES[crypto.randomInt(0, GUEST_NICKNAMES.length)]!;
}
