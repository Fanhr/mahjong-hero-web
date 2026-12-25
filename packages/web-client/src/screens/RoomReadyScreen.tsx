import { motion } from 'framer-motion';
import { CheckCircle2, Clock, Sparkles, Swords } from 'lucide-react';
import { CommonProto } from '@mahjong-web/shared';
import { getHeroArt, P5_UI } from '../assets/assetMap.js';
import { MENU_STAGE_PROFILE } from '../layout/stageLayout.js';
import { StageViewport } from '../layout/StageViewport.js';
import {
  P5_PRIMARY_CTA,
  P5_SECONDARY_CTA,
} from '../styles/p5Theme.js';
import { useGameStore } from '../store/gameStore.js';

const SEAT_WINDS = ['東', '南', '西', '北'] as const;

export function RoomReadyScreen() {
  const {
    roomState,
    playerId,
    account,
    authProfile,
    seatNicknames,
    battlePreload,
    inOnboardingFlow,
    onboardingMode,
    sendReady,
    returnToLobby,
  } = useGameStore();

  const seats = roomState?.seats ?? [];
  const isMandatoryTutorial =
    roomState?.mode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL &&
    inOnboardingFlow &&
    onboardingMode === 'mandatory';
  const mySeat = seats.find((s) => s.playerId === playerId);
  const modeLabel =
    roomState?.mode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL
      ? '新手实战局'
      : roomState?.mode === CommonProto.MatchMode.MATCH_MODE_FRIEND
        ? '友人赛'
        : '正式血战局';
  const preloadPending = battlePreload.active && !battlePreload.ready;
  const preloadTotal = Math.max(1, battlePreload.total);
  const preloadPct =
    battlePreload.total <= 0
      ? 100
      : Math.min(100, Math.round((battlePreload.loaded / preloadTotal) * 100));

  return (
    <StageViewport
      profile={MENU_STAGE_PROFILE}
      stageClassName="bg-[#090609] text-white select-none"
    >
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#090609] px-10 py-6">
        {/* P5R 原版加载背景 + 红黑半调网点与斜切动感条带 */}
        <img
          src={P5_UI.loadingBg}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
        />
        <div
          aria-hidden="true"
          className="p5-halftone-crimson pointer-events-none absolute inset-0 opacity-70"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-[12%] top-[34%] h-[220px] w-[124%] -rotate-[5deg] border-y-4 border-white/85 bg-[#0c080c]/75"
        />

        {/* ============ 顶部 P5R 斜切标题带与操作按钮 ============ */}
        <header className="relative z-20 flex items-center justify-between gap-4">
          <div className="relative flex items-center gap-4">
            <div
              className="border-2 border-white bg-[#dc2626] px-6 py-2.5 shadow-[6px_6px_0_rgba(0,0,0,0.95)]"
              style={{ transform: 'skewX(-8deg)' }}
            >
              <div className="flex items-center gap-2.5" style={{ transform: 'skewX(8deg)' }}>
                <Swords className="h-6 w-6 text-amber-200" />
                <div>
                  <div className="text-[11px] font-black italic tracking-[0.22em] text-amber-200">
                    MATCH FOUND
                  </div>
                  <h2 className="text-2xl font-black italic leading-none tracking-wide text-white">
                    {modeLabel} · 集结完毕
                  </h2>
                </div>
              </div>
            </div>
            <span
              className="hidden border-2 border-white bg-white px-4 py-1 text-sm font-black italic text-[#0d0a0d] shadow-[4px_4px_0_#e11d48] sm:inline-block"
              style={{ transform: 'skewX(-8deg)' }}
            >
              <span className="inline-block" style={{ transform: 'skewX(8deg)' }}>
                四名雀士已入座
              </span>
            </span>
          </div>

          <div className="flex items-center gap-3.5">
            {!mySeat?.ready && (
              <button
                type="button"
                disabled={preloadPending}
                onClick={() => sendReady(true)}
                className={`inline-flex h-[50px] items-center justify-center px-8 text-base italic ${P5_PRIMARY_CTA}`}
                style={{ transform: 'skewX(-8deg)' }}
              >
                <span style={{ transform: 'skewX(8deg)' }}>
                  {preloadPending ? '资源准备中...' : '确认出战！'}
                </span>
              </button>
            )}
            {!isMandatoryTutorial && (
              <button
                type="button"
                onClick={returnToLobby}
                className={`inline-flex h-[50px] items-center justify-center px-6 text-sm italic ${P5_SECONDARY_CTA}`}
                style={{ transform: 'skewX(-8deg)' }}
              >
                <span style={{ transform: 'skewX(8deg)' }}>返回大厅</span>
              </button>
            )}
          </div>
        </header>

        {/* ============ 中央 4 名出战角色 P5R 锋锐平行四边形登场切入 ============ */}
        <main className="relative z-20 flex flex-1 items-center justify-center gap-5 py-4">
          {seats.map((seat, idx) => {
            const art = getHeroArt(seat.heroId);
            const isSelf = seat.playerId === playerId;
            const displayName =
              seatNicknames[seat.seat] ||
              (isSelf ? authProfile?.nickname || account?.nickname : '') ||
              seat.nickname ||
              seat.playerId;
            const windChar = SEAT_WINDS[seat.seat] ?? `${seat.seat + 1}`;

            return (
              <motion.div
                key={seat.seat}
                initial={{ opacity: 0, y: 40, x: -16 }}
                animate={{ opacity: 1, y: 0, x: 0 }}
                transition={{ delay: idx * 0.08, type: 'spring', stiffness: 320, damping: 24 }}
                className="relative h-[440px] w-[278px] shrink-0"
                style={{
                  filter: isSelf
                    ? 'drop-shadow(8px 8px 0 rgba(225,29,72,0.95)) drop-shadow(12px 12px 0 rgba(0,0,0,0.85))'
                    : 'drop-shadow(8px 8px 0 rgba(0,0,0,0.92))',
                }}
              >
                {/* 平行四边形角色主卡 */}
                <div
                  className="relative h-full w-full overflow-hidden border-2 border-white bg-[#140e14]"
                  style={{ transform: 'skewX(-4deg)' }}
                >
                  {/* 英雄色 + 漫画网点背景 */}
                  <div
                    className="absolute inset-0 opacity-85"
                    style={{
                      background: `radial-gradient(circle at 50% 35%, ${art.accentColor} 0%, #1a0d16 58%, #090609 100%)`,
                    }}
                  />
                  <div className="p5-halftone-dark absolute inset-0 opacity-90" />

                  {/* 巨大暗纹门风字背景 */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-2 top-3 font-serif text-[138px] font-black leading-none text-white/15 select-none"
                    style={{ transform: 'skewX(4deg)' }}
                  >
                    {windChar}
                  </span>

                  {/* 角色半身大立绘 */}
                  <img
                    src={art.portraitHalf}
                    alt={displayName}
                    draggable={false}
                    className="relative z-10 h-full w-full object-cover object-top drop-shadow-[0_12px_20px_rgba(0,0,0,0.85)]"
                    style={{ transform: 'skewX(4deg) translateY(1rem) scale(1.14)' }}
                  />

                  {/* 底部暗幕渐变保证昵称清晰 */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[40%] bg-gradient-to-t from-[#090609] via-[#090609]/85 to-transparent"
                  />
                </div>

                {/* 左上角倾斜门风徽章 */}
                <div
                  className={`absolute -left-2 -top-2 z-30 flex h-[54px] w-[54px] items-center justify-center border-2 border-white font-serif text-2xl font-black shadow-[4px_4px_0_rgba(0,0,0,0.95)] ${
                    isSelf ? 'bg-amber-400 text-[#090609]' : 'bg-[#0d0a0d] text-white'
                  }`}
                  style={{ transform: 'rotate(-8deg)' }}
                >
                  {windChar}
                </div>

                {/* 右上角 READY! / WAITING... 漫画盖章 */}
                <div className="absolute -right-2 top-5 z-30">
                  {seat.ready ? (
                    <motion.div
                      initial={{ scale: 1.45, rotate: -14, opacity: 0 }}
                      animate={{ scale: 1, rotate: 6, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                      className="flex items-center gap-1 border-2 border-white bg-[#dc2626] px-3.5 py-1 text-xs font-black italic tracking-wider text-white shadow-[4px_4px_0_rgba(0,0,0,0.95)]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-amber-200" />
                      READY!
                    </motion.div>
                  ) : (
                    <div
                      className="flex animate-pulse items-center gap-1 border-2 border-amber-300 bg-[#0d0a0d] px-3 py-1 text-xs font-black italic tracking-wider text-amber-300 shadow-[4px_4px_0_rgba(0,0,0,0.95)]"
                      style={{ transform: 'rotate(-4deg)' }}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      WAITING...
                    </div>
                  )}
                </div>

                {/* 底部黑白双层斜贴名牌 */}
                <div
                  className="absolute bottom-3 left-2 right-2 z-30 border-2 border-white bg-[#0d0a0d]/95 px-4 py-2.5 shadow-[5px_5px_0_rgba(0,0,0,0.95)]"
                  style={{ transform: 'skewX(-6deg)' }}
                >
                  <div style={{ transform: 'skewX(6deg)' }}>
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-lg font-black italic text-white">
                        {displayName}
                      </span>
                      {isSelf && (
                        <span className="shrink-0 bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-[#090609]">
                          YOU
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-xs font-bold text-rose-300">
                      {art.academyTag}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </main>

        {/* ============ 底部 P5R 斜纹动态进度条 + 爱麻鹅领跑 ============ */}
        <footer className="relative z-20 mx-auto w-full max-w-[960px]">
          {preloadPending ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm font-black italic">
                <span className="inline-flex items-center gap-2 bg-[#0d0a0d]/90 px-3 py-1 text-amber-200 border-l-4 border-[#dc2626]">
                  <Sparkles className="h-4 w-4 animate-pulse text-amber-300" />
                  {battlePreload.label || '正在载入牌面与角色语音...'}
                </span>
                <span className="bg-white px-3 py-0.5 font-mono text-sm font-black text-[#0d0a0d] shadow-[3px_3px_0_#e11d48]">
                  {preloadPct}% · {battlePreload.loaded}/{battlePreload.total}
                </span>
              </div>
              <div className="relative h-6 w-full border-2 border-white bg-[#0d0a0d] p-0.5 shadow-[6px_6px_0_rgba(0,0,0,0.95)]" style={{ transform: 'skewX(-12deg)' }}>
                <div
                  className="p5-stripes-animated relative h-full transition-[width] duration-150 ease-out"
                  style={{ width: `${Math.max(4, preloadPct)}%` }}
                >
                  <img
                    src={P5_UI.loadingMascot}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute -right-6 -top-8 h-11 w-11 animate-bounce object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]"
                    style={{ transform: 'skewX(12deg)' }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div
              className="flex items-center justify-center gap-2.5 border-2 border-white bg-[#0d0a0d]/95 px-6 py-2.5 text-sm font-black italic tracking-wide text-amber-200 shadow-[6px_6px_0_#dc2626]"
              style={{ transform: 'skewX(-8deg)' }}
            >
              <div className="flex items-center gap-2" style={{ transform: 'skewX(8deg)' }}>
                <img
                  src={P5_UI.loadingMascot}
                  alt=""
                  draggable={false}
                  className="h-7 w-7 object-contain"
                />
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <span>牌面、雀卡与角色语音已全部就绪 · 即将入桌开战</span>
              </div>
            </div>
          )}
        </footer>
      </div>
    </StageViewport>
  );
}
