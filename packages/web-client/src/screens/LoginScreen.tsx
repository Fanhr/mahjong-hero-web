import { useState } from 'react';
import {
  ChevronRight,
  Eye,
  EyeOff,
  LogIn,
  Megaphone,
  Plug,
  ShieldAlert,
  UserPlus,
  Wrench,
  Zap,
} from 'lucide-react';
import { BACKGROUNDS, getHeroArt } from '../assets/assetMap.js';
import { AnnouncementModal } from '../components/AnnouncementModal.js';
import { IS_DEV_TOOLS_ENABLED } from '../config/env.js';
import { LATEST_ANNOUNCEMENT } from '../data/announcements.js';
import { getHeroLore } from '../data/heroLore.js';
import { PASSWORD_MAX_LEN, PASSWORD_MIN_LEN, validateNewPassword } from '../net/passwordPolicy.js';
import { MENU_STAGE_PROFILE } from '../layout/stageLayout.js';
import { StageViewport } from '../layout/StageViewport.js';
import {
  P5_PRIMARY_CTA,
  P5_SECONDARY_CTA,
} from '../styles/p5Theme.js';
import { useGameStore } from '../store/gameStore.js';

const SPOTLIGHT_HEROES = [
  { id: 3, name: '咯哒', tag: getHeroLore(3).academyTag, accent: '#f59e0b' },
  { id: 1, name: '小幺', tag: getHeroLore(1).academyTag, accent: '#ef4444' },
  { id: 2, name: '汐金', tag: getHeroLore(2).academyTag, accent: '#38bdf8' },
  { id: 4, name: '澪', tag: getHeroLore(4).academyTag, accent: '#34d399' },
] as const;

interface LoginScreenProps {
  announcementOpen?: boolean;
  announcementUnread?: boolean;
  onOpenAnnouncement?: () => void;
  onCloseAnnouncement?: (suppressCurrentVersion: boolean) => void;
}

export function LoginScreen({
  announcementOpen = false,
  announcementUnread = false,
  onOpenAnnouncement,
  onCloseAnnouncement,
}: LoginScreenProps) {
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
  const [spotlightId, setSpotlightId] = useState<number>(3);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [legacyAccount, setLegacyAccount] = useState('student_01');
  const [formError, setFormError] = useState<string | null>(null);

  const spotlightMeta =
    SPOTLIGHT_HEROES.find((h) => h.id === spotlightId) ?? SPOTLIGHT_HEROES[0];
  const heroArt = getHeroArt(spotlightMeta.id);
  const busy = authBusy || transportState === 'connecting' || autoReconnecting;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setFormError(null);
    if (mode === 'register') {
      const pwdErr = validateNewPassword(password, username);
      if (pwdErr) {
        setFormError(pwdErr);
        return;
      }
      void authRegister(username, password, nickname);
    } else {
      void authLogin(username, password);
    }
  };

  return (
    <StageViewport
      profile={MENU_STAGE_PROFILE}
      stageClassName="bg-[#080608] text-white select-none"
    >
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#080608]">
        {/* 1. 底层校门风景灰度半调融合 */}
        <img
          src={BACKGROUNDS.login}
          alt="麻神力攻学院校门"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-25 grayscale contrast-125"
        />

        {/* 2. P5R 标志性斜切猩红大幕 */}
        <div
          aria-hidden="true"
          className="p5-halftone-crimson pointer-events-none absolute inset-0"
          style={{
            clipPath: 'polygon(0 0, 62% 0, 42% 100%, 0 100%)',
            background: 'linear-gradient(145deg, #d81030 0%, #991b1b 58%, #3b0812 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-[51%] w-[10px] -skew-x-[12deg] bg-white shadow-[0_0_24px_rgba(255,255,255,0.65)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-[14%] h-[22px] w-[72%] -rotate-12 bg-black/80"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 bottom-[12%] h-[16px] w-[60%] -rotate-12 bg-white/90"
        />
        <div
          aria-hidden="true"
          className="p5-halftone-dark pointer-events-none absolute inset-0 opacity-65"
        />

        {/* 3. 右上角学院公告入口 & 诊断台（仅开发环境） */}
        <div className="absolute right-5 top-4 z-30 flex items-center gap-2.5">
          {onOpenAnnouncement && (
            <button
              type="button"
              onClick={onOpenAnnouncement}
              className="relative inline-flex items-center gap-1.5 border-2 border-white bg-[#110c11] px-3.5 py-1.5 text-xs font-black italic text-white shadow-[4px_4px_0_#e11d48] transition hover:bg-white hover:text-[#110c11]"
              style={{ transform: 'skewX(-8deg)' }}
            >
              <span
                className="inline-flex items-center gap-1.5"
                style={{ transform: 'skewX(8deg)' }}
              >
                <Megaphone className="h-3.5 w-3.5 text-amber-300" />
                学院公告 · {LATEST_ANNOUNCEMENT.version}
              </span>
              {announcementUnread && (
                <span className="absolute -right-2 -top-2.5 animate-pulse border border-white bg-[#dc2626] px-1.5 py-0.5 text-[9px] font-black leading-none text-amber-200 shadow-[2px_2px_0_#000]">
                  NEW
                </span>
              )}
            </button>
          )}
          {IS_DEV_TOOLS_ENABLED && (
            <button
              onClick={() => setDevDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 border-2 border-white bg-[#110c11] px-3 py-1.5 text-xs font-black italic text-white shadow-[4px_4px_0_#e11d48] transition hover:bg-white hover:text-[#110c11]"
              style={{ transform: 'skewX(-8deg)' }}
            >
              <span
                className="inline-flex items-center gap-1.5"
                style={{ transform: 'skewX(8deg)' }}
              >
                <Wrench className="h-3.5 w-3.5" />
                诊断台
              </span>
            </button>
          )}
        </div>

        {/* 4. 主舞台：左侧学院主角漫画焦点 + 右侧 P5R 登录面板 */}
        <div className="relative z-10 mx-auto grid w-[1180px] grid-cols-12 items-center gap-6 px-6">
          {/* 左侧：P5R 错位大标题 + 可切换主角立体立绘 */}
          <div className="relative col-span-6 flex flex-col items-start">
            {/* 倾斜报头式游戏主标题 */}
            <div className="relative z-20 mb-2 -rotate-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="inline-block border-2 border-white bg-[#0a070a] px-3.5 py-0.5 text-sm font-black italic tracking-[0.18em] text-amber-300 shadow-[4px_4px_0_#e11d48]"
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span className="inline-block" style={{ transform: 'skewX(8deg)' }}>
                    开战！
                  </span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 border-2 border-white px-3 py-0.5 text-xs font-black italic tracking-wider shadow-[3px_3px_0_#000] ${
                    transportState === 'connected'
                      ? 'bg-white text-[#0a070a]'
                      : 'bg-[#1a131a] text-amber-200'
                  }`}
                  style={{ transform: 'skewX(-10deg)' }}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      transportState === 'connected'
                        ? 'bg-[#e11d48]'
                        : 'bg-amber-400 animate-pulse'
                    }`}
                  />
                  学院通道已就绪
                </span>
              </div>

              <h1
                className="mt-1.5 text-[46px] font-black italic leading-none tracking-tight text-white"
                style={{
                  textShadow: '4px 4px 0 #080608, 7px 7px 0 #e11d48',
                }}
              >
                麻神力攻学院
              </h1>
              <div
                className="mt-2 inline-block border-2 border-white bg-[#0a070a] px-4 py-1 text-xs font-black italic tracking-[0.16em] text-white shadow-[4px_4px_0_rgba(0,0,0,0.95)]"
                style={{ transform: 'skewX(-8deg)' }}
              >
                <span className="inline-block" style={{ transform: 'skewX(8deg)' }}>
                  以牌为刃 · 4人英雄技能血战麻将
                </span>
              </div>
            </div>

            {/* 角色立绘突破式漫画框 */}
            <div className="relative mt-1 flex h-[430px] w-full items-end justify-center">
              <div
                aria-hidden="true"
                className="absolute bottom-4 left-8 right-10 top-10 -rotate-2 border-[3px] border-white bg-[#0b070a]/90 shadow-[12px_12px_0_#000]"
              >
                <div
                  className="h-full w-full opacity-35"
                  style={{
                    background: `radial-gradient(circle at 50% 40%, ${spotlightMeta.accent} 0%, transparent 72%)`,
                  }}
                />
              </div>

              <img
                key={spotlightMeta.id}
                src={heroArt.portraitHalf}
                alt={`${spotlightMeta.name}立绘`}
                draggable={false}
                className="relative z-10 max-h-[445px] w-auto object-contain drop-shadow-[10px_14px_0_rgba(0,0,0,0.92)] transition-transform duration-200"
              />

              {/* 角色斜切名签 */}
              <div
                className="absolute bottom-2 left-4 z-20 border-2 border-white bg-[#0a070a] px-4 py-1.5 shadow-[5px_5px_0_#e11d48]"
                style={{ transform: 'skewX(-10deg)' }}
              >
                <div style={{ transform: 'skewX(10deg)' }}>
                  <div className="text-lg font-black italic leading-tight text-white">
                    {spotlightMeta.name}
                  </div>
                  <div className="text-[11px] font-bold" style={{ color: spotlightMeta.accent }}>
                    {spotlightMeta.tag}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 位学院代表快速切换头像签 */}
            <div className="relative z-20 mt-3 flex items-center gap-2.5 pl-4">
              {SPOTLIGHT_HEROES.map((h) => {
                const active = h.id === spotlightId;
                const a = getHeroArt(h.id);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setSpotlightId(h.id)}
                    aria-label={`预览角色 ${h.name}`}
                    className={`flex items-center gap-2 border-2 px-2 py-1 transition ${
                      active
                        ? 'scale-105 border-white bg-white text-[#0a070a] shadow-[4px_4px_0_#000]'
                        : 'border-white/55 bg-[#0f0a0e]/90 text-white hover:border-white'
                    }`}
                    style={{ transform: 'skewX(-10deg)' }}
                  >
                    <img
                      src={a.avatar}
                      alt={h.name}
                      className="h-9 w-9 border border-black object-cover object-top"
                      style={{ transform: 'skewX(10deg)' }}
                    />
                    <span
                      className="pr-1 text-xs font-black italic"
                      style={{ transform: 'skewX(10deg)' }}
                    >
                      {h.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 右侧：纯正 P5R 高对比红黑白通行面板 */}
          <div className="col-span-6 pl-4">
            <div className="relative -rotate-[0.5deg] border-[3px] border-white bg-[#0d090c]/95 p-7 shadow-[12px_12px_0_#e11d48]">
              {/* 左上角斜贴红白印章 */}
              <div
                aria-hidden="true"
                className="absolute -left-3 -top-4 border-2 border-white bg-[#dc2626] px-4 py-1 text-xs font-black italic tracking-[0.22em] text-amber-200 shadow-[4px_4px_0_#000]"
                style={{ transform: 'skewX(-10deg)' }}
              >
                <span style={{ transform: 'skewX(10deg)', display: 'inline-block' }}>
                  ACADEMY ENTRY
                </span>
              </div>

              {autoReconnecting && (
                <div className="mb-4 border-2 border-amber-300 bg-[#1f1608] px-4 py-2 text-sm font-black italic text-amber-200 shadow-[4px_4px_0_#000]">
                  正在为你自动接入学院...
                </div>
              )}

              {/* 主入口：游客免注册极速开玩 */}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  clearError();
                  void authGuestLogin();
                }}
                className={`mb-5 mt-1 flex w-full items-center justify-center gap-2 py-3.5 text-lg italic ${P5_PRIMARY_CTA}`}
                style={{ transform: 'skewX(-6deg)' }}
              >
                <span
                  className="inline-flex items-center gap-2"
                  style={{ transform: 'skewX(6deg)' }}
                >
                  <Zap className="h-5 w-5 fill-white" />
                  {busy ? '正在进入学院...' : '快速体验 · 立即开战'}
                </span>
              </button>

              <div className="mb-4 flex items-center gap-3 text-xs font-black italic tracking-[0.18em] text-white/65">
                <div className="h-[2px] flex-1 bg-white/25" />
                <span>OR · 正式学生证</span>
                <div className="h-[2px] flex-1 bg-white/25" />
              </div>

              {/* P5R 平行四边形切换页签 */}
              <div className="mb-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setFormError(null);
                    clearError();
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 border-2 py-2.5 text-sm font-black italic tracking-wider transition ${
                    mode === 'login'
                      ? 'border-white bg-white text-[#0a070a] shadow-[4px_4px_0_#e11d48]'
                      : 'border-white/50 bg-[#151015] text-white/80 hover:border-white hover:text-white'
                  }`}
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span
                    className="inline-flex items-center gap-1.5"
                    style={{ transform: 'skewX(8deg)' }}
                  >
                    <LogIn className="h-4 w-4" />
                    账号登录
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setFormError(null);
                    clearError();
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 border-2 py-2.5 text-sm font-black italic tracking-wider transition ${
                    mode === 'register'
                      ? 'border-white bg-white text-[#0a070a] shadow-[4px_4px_0_#e11d48]'
                      : 'border-white/50 bg-[#151015] text-white/80 hover:border-white hover:text-white'
                  }`}
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span
                    className="inline-flex items-center gap-1.5"
                    style={{ transform: 'skewX(8deg)' }}
                  >
                    <UserPlus className="h-4 w-4" />
                    注册正式账号
                  </span>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    className="mb-1.5 inline-block bg-[#dc2626] px-2.5 py-0.5 text-xs font-black italic tracking-wider text-white"
                    style={{ transform: 'skewX(-8deg)' }}
                  >
                    <span style={{ transform: 'skewX(8deg)', display: 'inline-block' }}>
                      用户名
                    </span>
                  </label>
                  <input
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="3~24 位字母、数字、下划线或点号"
                    className="w-full rounded-none border-2 border-white/80 bg-black px-3.5 py-2.5 text-base font-bold text-white placeholder-white/35 transition focus:border-amber-400 focus:shadow-[4px_4px_0_#e11d48] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    className="mb-1.5 inline-block bg-[#dc2626] px-2.5 py-0.5 text-xs font-black italic tracking-wider text-white"
                    style={{ transform: 'skewX(-8deg)' }}
                  >
                    <span style={{ transform: 'skewX(8deg)', display: 'inline-block' }}>
                      密码
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      required
                      minLength={mode === 'register' ? PASSWORD_MIN_LEN : 1}
                      maxLength={mode === 'register' ? PASSWORD_MAX_LEN : 64}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder={mode === 'register' ? '8~24 位，需同时包含字母和数字' : '请输入密码'}
                      className="w-full rounded-none border-2 border-white/80 bg-black px-3.5 py-2.5 pr-11 text-base font-bold text-white placeholder-white/35 transition focus:border-amber-400 focus:shadow-[4px_4px_0_#e11d48] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/65 hover:text-amber-300"
                      aria-label={showPassword ? '隐藏密码' : '显示密码'}
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <div>
                    <label
                      className="mb-1.5 inline-block bg-white px-2.5 py-0.5 text-xs font-black italic tracking-wider text-[#0a070a]"
                      style={{ transform: 'skewX(-8deg)' }}
                    >
                      <span style={{ transform: 'skewX(8deg)', display: 'inline-block' }}>
                        展示昵称（可选）
                      </span>
                    </label>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="对外显示，2~16 字符，之后可随时修改"
                      className="w-full rounded-none border-2 border-white/80 bg-black px-3.5 py-2.5 text-base font-bold text-white placeholder-white/35 transition focus:border-amber-400 focus:shadow-[4px_4px_0_#e11d48] focus:outline-none"
                    />
                  </div>
                )}

                {(formError || lastError) && (
                  <div className="flex items-start gap-2 border-2 border-[#f43f5e] bg-[#2a0810] p-3 text-sm font-bold text-rose-100 shadow-[4px_4px_0_#000]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    <span>{formError || lastError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || !username.trim() || !password}
                  className={`w-full py-3.5 text-base italic ${P5_SECONDARY_CTA} disabled:cursor-not-allowed disabled:opacity-45`}
                  style={{ transform: 'skewX(-6deg)' }}
                >
                  <span style={{ transform: 'skewX(6deg)', display: 'inline-block' }}>
                    {busy ? '正在验证...' : mode === 'register' ? '注册并进入学院大厅' : '凭学生证登录大厅'}
                  </span>
                </button>
              </form>

              {/* 高级设置 / 本地直连调试入口（仅开发环境可见） */}
              {IS_DEV_TOOLS_ENABLED && (
                <div className="mt-4 border-t border-white/15 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-white/55 hover:text-amber-300"
                  >
                    <Plug className="h-3.5 w-3.5" />
                    高级设置 / 网关：{wsUrl}（{showAdvanced ? '收起' : '展开'}）
                  </button>
                  {showAdvanced && (
                    <div className="mt-2.5 space-y-2 border-2 border-white/30 bg-black p-3">
                      <input
                        type="text"
                        value={wsUrl}
                        onChange={(e) => setWsUrl(e.target.value)}
                        className="w-full rounded-none border border-white/40 bg-[#120d12] px-3 py-1.5 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={legacyAccount}
                          onChange={(e) => setLegacyAccount(e.target.value)}
                          placeholder="本地免鉴权调试账号"
                          className="flex-1 rounded-none border border-white/40 bg-[#120d12] px-2.5 py-1 text-xs text-white focus:border-amber-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={busy || !legacyAccount.trim()}
                          onClick={() => void loginWithAutoConnect(legacyAccount, true)}
                          className="border border-white/60 bg-[#1f161f] px-2.5 py-1 text-[11px] font-bold text-white hover:border-amber-400 disabled:opacity-50"
                        >
                          旧直连注册
                        </button>
                        <button
                          type="button"
                          disabled={busy || !legacyAccount.trim()}
                          onClick={() => void loginWithAutoConnect(legacyAccount, false)}
                          className="border border-white/60 bg-[#1f161f] px-2.5 py-1 text-[11px] font-bold text-white hover:border-amber-400 disabled:opacity-50"
                        >
                          登录
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 紧凑最新更新公告栏摘要条 */}
            {onOpenAnnouncement && (
              <button
                type="button"
                onClick={onOpenAnnouncement}
                className="mt-3.5 flex w-full items-center gap-2.5 border-2 border-white/80 bg-[#0d090c]/95 px-4 py-2 text-left text-xs font-bold text-white shadow-[6px_6px_0_rgba(0,0,0,0.9)] transition hover:-translate-y-0.5 hover:border-amber-300"
              >
                <span className="inline-flex shrink-0 items-center gap-1 bg-[#dc2626] px-2 py-0.5 text-[11px] font-black italic text-amber-200">
                  <Megaphone className="h-3 w-3" />
                  {LATEST_ANNOUNCEMENT.badge ?? '更新'}
                </span>
                <span className="shrink-0 font-mono text-[11px] font-black text-amber-300">
                  {LATEST_ANNOUNCEMENT.version}
                </span>
                <span className="min-w-0 flex-1 truncate font-black text-slate-100">
                  {LATEST_ANNOUNCEMENT.title}
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 font-black italic text-rose-300">
                  查看全部
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>
            )}
          </div>
        </div>

        {/* 5. 学院公告弹窗 */}
        {announcementOpen && onCloseAnnouncement && (
          <AnnouncementModal onClose={onCloseAnnouncement} />
        )}
      </div>
    </StageViewport>
  );
}
