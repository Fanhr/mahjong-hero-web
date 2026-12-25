export const PASSWORD_MIN_LEN = 8;
export const PASSWORD_MAX_LEN = 24;
export const PASSWORD_HINT = '8~24 位，需同时包含字母和数字，支持常见符号（不含空格）';

const PASSWORD_ALLOWED_RE = /^[A-Za-z0-9!@#$%^&*()_+\-=.?~]+$/;
const PASSWORD_HAS_LETTER_RE = /[A-Za-z]/;
const PASSWORD_HAS_DIGIT_RE = /[0-9]/;
const WEAK_PASSWORD_BLOCKLIST = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'a1234567',
  'a12345678',
  'abc12345',
  'abc123456',
  'abcd1234',
  'qwerty12',
  'qwerty123',
  'password1',
  'password12',
  'password123',
  'admin123',
  'admin1234',
  'welcome1',
  'iloveyou1',
  'mahjong123',
]);

export function validateNewPassword(password: string, username?: string): string | null {
  if (password.length < PASSWORD_MIN_LEN || password.length > PASSWORD_MAX_LEN) {
    return `密码长度需为 ${PASSWORD_MIN_LEN}~${PASSWORD_MAX_LEN} 位`;
  }
  if (!PASSWORD_ALLOWED_RE.test(password)) {
    return '密码仅支持英文字母、数字与常见符号（不可包含空格或特殊引号）';
  }
  if (!PASSWORD_HAS_LETTER_RE.test(password) || !PASSWORD_HAS_DIGIT_RE.test(password)) {
    return '密码需同时包含字母和数字，不可使用纯数字或纯字母';
  }
  if (new Set(password).size < 4) {
    return '密码过于简单，请增加字符组合';
  }
  const lower = password.toLowerCase();
  if (username && username.trim() && lower === username.trim().toLowerCase()) {
    return '密码不能与用户名相同';
  }
  if (WEAK_PASSWORD_BLOCKLIST.has(lower)) {
    return '密码过于常见，请更换更安全的组合';
  }
  return null;
}
