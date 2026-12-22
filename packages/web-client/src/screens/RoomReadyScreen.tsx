import { CheckCircle2, Clock, Sparkles, Users } from 'lucide-react';
import { CommonProto } from '@mahjong-web/shared';
import { BACKGROUNDS, getHeroArt } from '../assets/assetMap.js';
import { MENU_STAGE_PROFILE } from '../layout/stageLayout.js';
import { StageViewport } from '../layout/StageViewport.js';
import { useGameStore } from '../store/gameStore.js';

export function RoomReadyScreen() {
  const {
    roomState,
    playerId,
    account,
    authProfile,
    seatNicknames,
    battlePreload,
    sendReady,
    returnToLobby,
  } = useGameStore();

  const seats = roomState?.seats ?? [];
  const mySeat = seats.find((s) => s.playerId === playerId);
  const modeLabel =
    roomState?.mode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL ? '新手实战局' : '正式血战局';
  const preloadPending = battlePreload.active && !battlePreload.ready;
  const preloadTotal = Math.max(1, battlePreload.total);
  const preloadPct = battlePreload.total <= 0 ? 100 : Math.min(100, Math.round((battlePreload.loaded / preloadTotal) * 100));

  return (
    <StageViewport
      profile={MENU_STAGE_PROFILE}
      stageClassName="bg-slate-950 text-slate-100 select-none"
    >
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-950 p-6">
      <img
        src={BACKGROUNDS.room}
        alt="学院教室"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40"
      />
      <div className="pointer-events-none absolute inset-0 bg-slate-950/75" />

      <div className="relative z-10 w-[1180px] rounded-3xl border-2 border-emerald-500/35 bg-slate-950/90 p-7 shadow-2xl backdrop-blur-md space-y-6">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-emerald-400" />
            <div>
              <h2 className="text-2xl font-black text-white">
                对局已匹配 · {modeLabel}
              </h2>
              <p className="text-sm text-slate-300">
                四名雀士已就位，准备开战
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!mySeat?.ready && (
              <button
                type="button"
                disabled={preloadPending}
                onClick={() => sendReady(true)}
                className="inline-flex h-[48px] items-center justify-center rounded-xl bg-emerald-600 px-7 text-base font-black text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {preloadPending ? '加载资源中...' : '点击准备'}
              </button>
            )}
            <button
              type="button"
              onClick={returnToLobby}
              className="inline-flex h-[48px] items-center justify-center rounded-xl border border-slate-600 px-7 text-base font-bold text-slate-200 hover:text-white"
            >
              返回大厅
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-5">
          {seats.map((seat) => {
            const art = getHeroArt(seat.heroId);
            const isSelf = seat.playerId === playerId;
            return (
              <div
                key={seat.seat}
                className={`flex flex-col items-center rounded-2xl border-2 p-5 text-center ${
                  isSelf
                    ? 'border-emerald-400/70 bg-emerald-500/15'
                    : 'border-slate-800 bg-slate-900/80'
                }`}
              >
                <div className="mb-2 text-sm font-bold text-slate-300">
                  {['东家', '南家', '西家', '北家'][seat.seat] ?? `${seat.seat + 1} 号位`}
                </div>
                <img
                  src={art.portraitCard}
                  alt={seat.nickname}
                  className="mb-3 h-44 w-32 rounded-xl border-2 border-slate-700 object-cover object-top shadow-lg"
                />
                <div className="text-base font-black text-white">
                  {seatNicknames[seat.seat] ||
                    (isSelf ? authProfile?.nickname || account?.nickname : '') ||
                    seat.nickname ||
                    seat.playerId}{' '}
                  {isSelf && <span className="text-emerald-400">(你)</span>}
                </div>
                <div className="mt-1 text-sm text-slate-300">{art.academyTag}</div>
                <div className="mt-3">
                  {seat.ready ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-4 py-1.5 text-sm font-bold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      已准备
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-4 py-1.5 text-sm font-bold text-amber-300">
                      <Clock className="h-4 w-4" />
                      等待中
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* 资源预加载进度条 */}
        {preloadPending ? (
          <div className="space-y-2 rounded-xl border border-amber-400/40 bg-slate-900/90 px-5 py-3.5">
            <div className="flex items-center justify-between text-sm font-bold">
              <span className="inline-flex items-center gap-1.5 text-amber-200">
                <Sparkles className="h-4 w-4 animate-pulse text-amber-300" />
                {battlePreload.label || '正在加载对局资源...'}
              </span>
              <span className="font-mono text-amber-300">
                {preloadPct}% · {battlePreload.loaded}/{battlePreload.total}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-950 p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-300 transition-[width] duration-150 ease-out"
                style={{ width: `${Math.max(4, preloadPct)}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-5 py-2.5 text-sm font-bold text-emerald-200">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            牌面、技能卡与角色语音已就绪，正在等待开局...
          </div>
        )}
      </div>
    </div>
    </StageViewport>
  );
}
