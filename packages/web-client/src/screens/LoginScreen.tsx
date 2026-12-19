import { useState } from 'react';
import { LogIn, Plug, ShieldAlert, Sparkles, UserPlus, Wrench } from 'lucide-react';
import { BACKGROUNDS, getHeroArt } from '../assets/assetMap.js';
import { useGameStore } from '../store/gameStore.js';

export function LoginScreen() {
  const {
    wsUrl,
    transportState,
    lastError,
    autoReconnecting,
    setWsUrl,
    setDevDrawerOpen,
    loginWithAutoConnect,
    clearError,
  } = useGameStore();

  const [account, setAccount] = useState('student_01');
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [showServerInput, setShowServerInput] = useState(false);

  const gedaArt = getHeroArt(3);
  const busy = transportState === 'connecting' || autoReconnecting;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    void loginWithAutoConnect(account, mode === 'register');
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-slate-950">
      {/* Reused KPL Academy School Gate Background */}
      <img
        src={BACKGROUNDS.login}
        alt="麻神力攻学院校门"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/35" />

      {/* Top right Dev button */}
      <button
        onClick={() => setDevDrawerOpen(true)}
        className="absolute right-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs text-slate-300 backdrop-blur hover:border-emerald-500/60 hover:text-white"
      >
        <Wrench className="h-3.5 w-3.5 text-emerald-400" />
        M0 诊断台
      </button>

      <div className="relative z-10 mx-4 grid w-full max-w-4xl items-center gap-6 md:grid-cols-12">
        {/* Left Character Showcase */}
        <div className="hidden md:col-span-6 md:flex md:flex-col md:items-center">
          <img
            src={gedaArt.portraitHalf}
            alt="咯哒立绘"
            className="max-h-[430px] w-auto object-contain drop-shadow-[0_18px_35px_rgba(0,0,0,0.75)]"
          />
          <div className="mt-2 rounded-full border border-amber-400/40 bg-slate-950/80 px-4 py-1 text-xs text-amber-300 backdrop-blur">
            开战！麻神力攻学院 · 2.5D Web 版
          </div>
        </div>

        {/* Right Login Form */}
        <div className="md:col-span-6">
          <div className="rounded-2xl border border-emerald-500/30 bg-slate-950/85 p-6 shadow-2xl backdrop-blur-md">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-wide text-white">开战！麻神力攻学院</h1>
                <p className="text-xs text-slate-400">4 人英雄技能 + 策略卡牌血战麻将</p>
              </div>
            </div>

            {autoReconnecting && (
              <div className="mb-4 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs text-sky-200">
                检测到上次会话，正在自动重连并恢复对局...
              </div>
            )}

            {/* Mode Switch */}
            <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${
                  mode === 'register'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="h-4 w-4" />
                新生入学（注册）
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${
                  mode === 'login'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LogIn className="h-4 w-4" />
                老生返校（登录）
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">学号 / 账号名</label>
                <input
                  type="text"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  placeholder="输入任意英文或中文学号"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowServerInput((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-emerald-300"
                >
                  <Plug className="h-3.5 w-3.5" />
                  网关地址：{wsUrl}（{showServerInput ? '收起' : '修改'}）
                </button>
                {showServerInput && (
                  <input
                    type="text"
                    value={wsUrl}
                    onChange={(e) => setWsUrl(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                )}
              </div>

              {lastError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{lastError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !account.trim()}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/60 transition hover:from-emerald-500 hover:to-teal-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy
                  ? '正在连接学院服务器...'
                  : mode === 'register'
                    ? '报到入学并进入大厅'
                    : '登录学院大厅'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
