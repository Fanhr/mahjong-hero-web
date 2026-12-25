import { useState } from 'react';
import { Check, CheckCircle2, Copy, KeyRound, ShieldCheck, UserCog, X } from 'lucide-react';
import { PASSWORD_MAX_LEN, PASSWORD_MIN_LEN, validateNewPassword } from '../net/passwordPolicy.js';
import { MENU_SCRIM_MODAL } from '../styles/p5Theme.js';
import { useGameStore } from '../store/gameStore.js';
import { PlayerAvatar } from './PlayerAvatar.js';

interface AccountModalProps {
  onClose: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * 账号中心弹窗：
 * - 游客账号：原地升级绑定用户名+密码（保留原 player_id 下的全部雀币与段位分）
 * - 正式账号：展示账号档案并支持修改独立展示昵称
 */
export function AccountModal({ onClose }: AccountModalProps) {
  const { authProfile, authUpgradeGuest, authUpdateNickname } = useGameStore();
  const isGuest = authProfile?.accountType === 'guest';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nickname, setNickname] = useState(authProfile?.nickname ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | null>(null);

  if (!authProfile) {
    return (
      <div className={`${MENU_SCRIM_MODAL} z-50`}>
        <div className="w-[420px] rounded-2xl border-2 border-zinc-700 bg-zinc-950 p-6 text-slate-200 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-black text-white">
              <UserCog className="h-5 w-5 text-amber-300" />
              临时体验模式
            </h3>
            <button onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-zinc-800 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            请使用快速体验或正式账号登录后管理个人资料。
          </p>
        </div>
      </div>
    );
  }

  const displayStudentCode = authProfile.studentCode || authProfile.playerId;
  const isVanityUid = /^001(?:0\d{2}|100)$/.test(displayStudentCode);

  const handleCopy = async (key: 'code', value: string) => {
    const ok = await copyText(value);
    if (!ok) return;
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((cur) => (cur === key ? null : cur));
    }, 1600);
  };

  const handleUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }
    const pwdErr = validateNewPassword(password, username);
    if (pwdErr) {
      setError(pwdErr);
      return;
    }
    setBusy(true);
    const err = await authUpgradeGuest(username, password, nickname);
    setBusy(false);
    if (err) {
      setError(err);
    } else {
      setPassword('');
      setConfirmPassword('');
      setSuccess('升级成功！已保留全部雀币与段位分，下次可在任意设备用账号密码登录。');
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    const err = await authUpdateNickname(nickname);
    setBusy(false);
    if (err) {
      setError(err);
    } else {
      setSuccess('昵称已更新！');
    }
  };

  return (
    <div className={`${MENU_SCRIM_MODAL} z-50`}>
      <div className="flex max-h-[660px] w-[580px] flex-col overflow-hidden border-2 border-white bg-[#0d0a0d]/95 shadow-[10px_10px_0_rgba(0,0,0,0.9)] backdrop-blur-xl">
        <div className="p5-halftone-crimson flex shrink-0 items-center justify-between border-b-2 border-white/85 bg-gradient-to-r from-[#b91c1c] via-[#9f1239] to-[#110c11] px-6 py-4">
          <div className="flex items-center gap-2 text-lg font-black italic text-white">
            {isGuest ? <KeyRound className="h-5 w-5 text-amber-300" /> : <ShieldCheck className="h-5 w-5 text-emerald-400" />}
            {isGuest ? '升级绑定正式账号' : '账号安全与资料'}
          </div>
          <button onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:bg-black/40 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 px-4 py-3.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">当前昵称</span>
              <div className="flex items-center gap-2">
                <PlayerAvatar
                  avatarId={authProfile.avatarId}
                  alt={authProfile.nickname}
                  className="h-9 w-9 shrink-0 rounded-lg border border-rose-400/70"
                />
                <span className="font-bold text-white">{authProfile.nickname}</span>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-slate-400">学籍 UID</span>
              <div className="flex items-center gap-2">
                {isVanityUid && (
                  <span className="rounded-full border border-amber-300/70 bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    限定靓号
                  </span>
                )}
                <span className="font-mono text-base font-black tracking-widest text-amber-300">
                  {displayStudentCode}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy('code', displayStudentCode)}
                  title="复制 6 位学籍 UID"
                  className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200 transition hover:border-amber-300 hover:bg-amber-500/25"
                >
                  {copiedKey === 'code' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      复制 UID
                    </>
                  )}
                </button>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-slate-400">账号状态</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  isGuest ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {isGuest ? '游客体验（绑定正式账号后可跨设备保留进度）' : `正式账号（${authProfile.username}）`}
              </span>
            </div>
          </div>

          {isGuest ? (
            <form onSubmit={handleUpgrade} className="space-y-3">
              <p className="rounded-xl border border-amber-500/30 bg-amber-950/70 px-4 py-2.5 text-sm leading-relaxed text-amber-200 backdrop-blur-sm">
                绑定账号后将完整保留当前雀币与段位进度，可在任意设备登录。
              </p>
              <div>
                <label className="mb-1 block text-sm text-slate-200">用户名（3~24 位字母/数字/_/.）</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="例如 mahjong_master"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-base text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm text-slate-200">设置密码（8~24 位，含字母与数字）</label>
                <input
                  type="password"
                  required
                  minLength={PASSWORD_MIN_LEN}
                  maxLength={PASSWORD_MAX_LEN}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="8~24 位，需同时包含字母和数字"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-base text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm text-slate-200">确认密码</label>
                <input
                  type="password"
                  required
                  minLength={PASSWORD_MIN_LEN}
                  maxLength={PASSWORD_MAX_LEN}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="再次输入密码"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-base text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm text-slate-200">展示昵称（2~16 字符）</label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="对外显示的昵称"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-base text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {error && <div className="rounded-lg bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</div>}
              {success && (
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-2 text-sm text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{success}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="h-[48px] w-full rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-base font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
              >
                {busy ? '正在绑定...' : '确认绑定并升级为正式账号'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRename} className="space-y-3">
              <div>
                <label className="mb-1 block text-sm text-slate-200">修改展示昵称（2~16 字符）</label>
                <input
                  type="text"
                  required
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-base text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
              {error && <div className="rounded-lg bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</div>}
              {success && (
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-2 text-sm text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{success}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="h-[48px] w-full rounded-xl bg-emerald-600 text-base font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {busy ? '保存中...' : '保存昵称'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
