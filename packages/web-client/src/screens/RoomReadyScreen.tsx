import { CheckCircle2, Clock, Users } from 'lucide-react';
import { CommonProto } from '@mahjong-web/shared';
import { BACKGROUNDS, getHeroArt } from '../assets/assetMap.js';
import { useGameStore } from '../store/gameStore.js';

export function RoomReadyScreen() {
  const { roomState, matchFound, playerId, account, authProfile, seatNicknames, sendReady, returnToLobby } =
    useGameStore();

  const seats = roomState?.seats ?? [];
  const mySeat = seats.find((s) => s.playerId === playerId);
  const modeLabel =
    roomState?.mode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL ? '新手实战局' : '正式血战局';

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 p-4">
      <img
        src={BACKGROUNDS.room}
        alt="学院教室"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40"
      />
      <div className="pointer-events-none absolute inset-0 bg-slate-950/75" />

      <div className="relative z-10 w-full max-w-4xl rounded-2xl border border-emerald-500/30 bg-slate-950/85 p-6 shadow-2xl backdrop-blur-md space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-lg font-bold text-white">
                对局已匹配 · {modeLabel}
              </h2>
              <p className="text-xs text-slate-400">
                四名雀士已就位，准备开战
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!mySeat?.ready && (
              <button
                onClick={() => sendReady(true)}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-500"
              >
                点击准备
              </button>
            )}
            <button
              onClick={returnToLobby}
              className="rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:text-white"
            >
              返回大厅
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {seats.map((seat) => {
            const art = getHeroArt(seat.heroId);
            const isSelf = seat.playerId === playerId;
            return (
              <div
                key={seat.seat}
                className={`flex flex-col items-center rounded-2xl border p-4 text-center ${
                  isSelf
                    ? 'border-emerald-400/70 bg-emerald-500/15'
                    : 'border-slate-800 bg-slate-900/80'
                }`}
              >
                <div className="mb-2 text-xs font-bold text-slate-400">
                  {['东家', '南家', '西家', '北家'][seat.seat] ?? `${seat.seat + 1} 号位`}
                </div>
                <img
                  src={art.portraitCard}
                  alt={seat.nickname}
                  className="mb-3 h-32 w-24 rounded-xl border border-slate-700 object-cover"
                />
                <div className="text-sm font-bold text-white">
                  {seatNicknames[seat.seat] ||
                    (isSelf ? authProfile?.nickname || account?.nickname : '') ||
                    seat.nickname ||
                    seat.playerId}{' '}
                  {isSelf && <span className="text-emerald-400">(你)</span>}
                </div>
                <div className="mt-1 text-xs text-slate-400">{art.academyTag}</div>
                <div className="mt-3">
                  {seat.ready ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-medium text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      已准备
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-medium text-amber-300">
                      <Clock className="h-3.5 w-3.5" />
                      等待中
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
