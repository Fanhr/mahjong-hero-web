import { useState } from 'react';
import {
  Eye,
  EyeOff,
  LogIn,
  Plug,
  ShieldAlert,
  Sparkles,
  UserPlus,
  Wrench,
  Zap,
} from 'lucide-react';
import { BACKGROUNDS, getHeroArt } from '../assets/assetMap.js';
import { IS_DEV_TOOLS_ENABLED } from '../config/env.js';
import { MENU_STAGE_PROFILE } from '../layout/stageLayout.js';
import { StageViewport } from '../layout/StageViewport.js';
import { useGameStore } from '../store/gameStore.js';

export function LoginScreen() {
  const {
    wsUrl,
    transportState,
    authBusy,
    lastError,
    autoReconnecting,
    setWsUrl,
    setDevDrawerOpen,
    authGuestLogin,
    authLogin,
    authRegister,
    loginWithAutoConnect,
    clearError,
  } = useGameStore();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [legacyAccount, setLegacyAccount] = useState('student_01');

  const gedaArt = getHeroArt(3);
  const busy = authBusy || transportState === 'connecting' || autoReconnecting;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    if (mode === 'register') {
      void authRegister(username, password, nickname);
    } else {
      void authLogin(username, password);
    }
  };

  return (
    <StageViewport
      profile={MENU_STAGE_PROFILE}
      stageClassName="bg-slate-950 text-slate-100 select-none"
    >
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-950">
      {/* Reused KPL Academy School Gate Background */}
      <img
        src={BACKGROUNDS.login}
        alt="麻神力攻学院校门"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/35" />

      {/* Top right Dev button */}
      {IS_DEV_TOOLS_ENABLED && (
        <button
          onClick={() => setDevDrawerOpen(true)}
          className="absolute right-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs text-slate-300 backdrop-blur hover:border-emerald-500/60 hover:text-white"
        >
          <Wrench className="h-3.5 w-3.5 text-emerald-400" />
          诊断台
        </button>
      )}

      <div className="relative z-10 mx-auto grid w-[1140px] grid-cols-12 items-center gap-8">
        {/* Left Character Showcase */}
        <div className="col-span-6 flex flex-col items-center">
          <img
            src={gedaArt.portraitHalf}
            alt="咯哒立绘"
            className="max-h-[540px] w-auto object-contain drop-shadow-[0_18px_35px_rgba(0,0,0,0.75)]"
          />
          <div className="mt-2 rounded-full border border-amber-400/40 bg-slate-950/80 px-5 py-1.5 text-sm font-bold text-amber-300 backdrop-blur">
            开战！麻神力攻学院 · 麻神竞技场
          </div>
        </div>

        {/* Right Login Card */}
        <div className="col-span-6">
          <div className="rounded-3xl border border-emerald-500/30 bg-slate-950/90 p-7 shadow-2xl backdrop-blur-xl">
            <div className="mb-4 flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-wide text-white">开战！麻神力攻学院</h1>
                <p className="text-sm text-slate-300">4 人英雄技能 + 策略卡牌血战麻将</p>
              </div>
            </div>

            {autoReconnecting && (
              <div className="mb-4 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2.5 text-sm text-sky-200">
                正在为你自动登录...
              </div>
            )}

            {/* Primary Hero CTA: Guest Instant Play */}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                clearError();
                void authGuestLogin();
              }}
              className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 py-3.5 text-base font-black text-white shadow-lg shadow-rose-950/60 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Zap className="h-4 w-4 fill-white" />
              {busy ? '正在进入学院...' : '快速体验（免注册立即开玩）'}
            </button>

            <div className="mb-3 flex items-center gap-3 text-xs text-slate-400">
              <div className="h-px flex-1 bg-slate-800" />
              <span>或使用正式账号</span>
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            {/* Mode Switch */}
            <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  clearError();
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold transition ${
                  mode === 'login'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LogIn className="h-3.5 w-3.5" />
                账号登录
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  clearError();
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold transition ${
                  mode === 'register'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                注册正式账号
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-200">用户名</label>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="3~24 位字母、数字、下划线或点号"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-base text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-200">密码</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? '请设置 8~64 位密码' : '请输入密码'}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 pr-11 text-base text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-200">
                    展示昵称（可选）
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="对外显示，2~16 字符，之后可随时修改"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-base text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}

              {lastError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{lastError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !username.trim() || !password}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 py-3.5 text-base font-bold text-white shadow-lg shadow-emerald-950/60 transition hover:from-emerald-500 hover:to-teal-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? '正在验证...' : mode === 'register' ? '注册并进入大厅' : '登录学院大厅'}
              </button>
            </form>

            {/* Collapsible Server & Dev Legacy Entry (仅开发环境展示) */}
            {IS_DEV_TOOLS_ENABLED && (
              <div className="mt-4 border-t border-slate-800/80 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-emerald-300"
                >
                  <Plug className="h-3.5 w-3.5" />
                  高级设置 / 网关：{wsUrl}（{showAdvanced ? '收起' : '展开'}）
                </button>
                {showAdvanced && (
                  <div className="mt-2.5 space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <input
                      type="text"
                      value={wsUrl}
                      onChange={(e) => setWsUrl(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={legacyAccount}
                        onChange={(e) => setLegacyAccount(e.target.value)}
                        placeholder="本地免鉴权调试账号"
                        className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busy || !legacyAccount.trim()}
                        onClick={() => void loginWithAutoConnect(legacyAccount, true)}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500 hover:text-white disabled:opacity-50"
                      >
                        旧直连注册
                      </button>
                      <button
                        type="button"
                        disabled={busy || !legacyAccount.trim()}
                        onClick={() => void loginWithAutoConnect(legacyAccount, false)}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500 hover:text-white disabled:opacity-50"
                      >
                        登录
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
    </StageViewport>
  );
}
