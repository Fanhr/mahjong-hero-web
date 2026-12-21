import { useEffect, useRef } from 'react';
import { Coins, RotateCcw, Trophy, Volume2 } from 'lucide-react';
import { CommonProto, formatX10, yakuName } from '@mahjong-web/shared';
import { BATTLE_UI, getHeroArt } from '../assets/assetMap.js';
import { sfx } from '../audio/sfxManager.js';
import { useGameStore } from '../store/gameStore.js';
import { TileSprite } from './TileSprite.js';
import { TUTORIAL_SETTLE_TEXT, TUTORIAL_SETTLE_VOICE } from './tutorialGuide.js';

export function SettleModal() {
  const { settleDetail, gameOver, stateSync, seatNicknames, matchMode, returnToLobby, joinMatch } =
    useGameStore();

  const isVisible = Boolean(settleDetail || gameOver);
  const isTutorialMatch = matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL;
  const playedTutorialVoiceRef = useRef(false);

  useEffect(() => {
    if (!isVisible) {
      playedTutorialVoiceRef.current = false;
      return;
    }
    if (isTutorialMatch && !playedTutorialVoiceRef.current) {
      playedTutorialVoiceRef.current = true;
      sfx.playTutorialVoice(TUTORIAL_SETTLE_VOICE);
    }
  }, [isVisible, isTutorialMatch]);

  if (!settleDetail && !gameOver) return null;

  const mySeat = settleDetail?.mySeat ?? stateSync?.self?.seat ?? 0;
  const isWinner = gameOver ? gameOver.winnerSeat === mySeat : false;
  const myHeroId = stateSync?.self?.heroId ?? 3;
  const myArt = getHeroArt(myHeroId);

  const rankedStats = [...(settleDetail?.stats ?? [])].sort((a, b) => b.settleOrder - a.settleOrder);
  const bestWin = settleDetail?.bestWinRecord;

  const heroIdBySeat = (seat: number): number => {
    if (stateSync?.self?.seat === seat) return stateSync.self.heroId;
    return stateSync?.opponents.find((o) => o.seat === seat)?.heroId ?? 5;
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="flex max-h-[820px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-400/50 bg-slate-950 shadow-2xl">
        {/* Banner */}
        <div className="relative flex items-center justify-between overflow-hidden border-b border-slate-800 bg-gradient-to-r from-emerald-950 via-slate-900 to-amber-950/60 px-6 py-4">
          <div className="flex items-center gap-4">
            <img
              src={isWinner ? myArt.portraitHalf : myArt.loseIllustration}
              alt="结算立绘"
              className="h-20 w-20 rounded-xl border border-amber-400/40 object-cover object-top"
            />
            <div>
              <div className="flex items-center gap-2">
                <Trophy className={`h-6 w-6 ${isWinner ? 'text-amber-400' : 'text-slate-400'}`} />
                <h2 className="text-2xl font-extrabold text-white">
                  {isWinner ? '胜利！麻神登顶！' : gameOver ? '对局结束' : '已被淘汰 · 本场战报'}
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                {gameOver
                  ? `本场最终胜者：${seatNicknames[gameOver.winnerSeat] || `座位${gameOver.winnerSeat}`}`
                  : '本场战斗已结束，可查看当前战绩或直接开始新一局'}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => joinMatch(matchMode, myHeroId)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <RotateCcw className="h-4 w-4" />
              再来一局
            </button>
            <button
              onClick={returnToLobby}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs text-slate-200 hover:bg-slate-800"
            >
              返回大厅
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {isTutorialMatch && (
            <div className="flex items-center gap-3.5 rounded-2xl border-2 border-amber-400/75 bg-amber-950/35 px-4 py-3 shadow-lg">
              <img
                src={BATTLE_UI.npcTeaching}
                alt="爱麻鹅教官"
                className="h-14 w-14 shrink-0 rounded-xl border border-amber-300/70 bg-slate-900 object-cover object-top"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                    毕业寄语
                  </span>
                  <span className="text-xs font-bold text-emerald-300">爱麻鹅教官</span>
                </div>
                <p className="text-xs font-semibold leading-relaxed text-amber-50">
                  “{TUTORIAL_SETTLE_TEXT}”
                </p>
              </div>
              <button
                type="button"
                onClick={() => sfx.playTutorialVoice(TUTORIAL_SETTLE_VOICE)}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-amber-300/60 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/30"
              >
                <Volume2 className="h-3.5 w-3.5" />
                重播
              </button>
            </div>
          )}

          {/* Ranking Table */}
          {rankedStats.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-amber-300">战绩排行榜</h3>
              <div className="overflow-hidden rounded-xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-slate-400">
                    <tr>
                      <th className="px-3 py-2">名次</th>
                      <th className="px-3 py-2">玩家</th>
                      <th className="px-3 py-2 text-right">累计和牌伤害</th>
                      <th className="px-3 py-2 text-right">和牌次数</th>
                      <th className="px-3 py-2 text-right">雀币收益</th>
                      <th className="px-3 py-2 text-right">段位分</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-950">
                    {rankedStats.map((row) => {
                      const rank = Math.max(1, 5 - row.settleOrder);
                      const isMe = row.seat === mySeat;
                      const art = getHeroArt(heroIdBySeat(row.seat));
                      return (
                        <tr key={row.seat} className={isMe ? 'bg-emerald-500/15' : ''}>
                          <td className="px-3 py-2.5 font-mono font-bold text-amber-300">第 {rank} 名</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <img src={art.avatar} alt="" className="h-7 w-7 rounded-full object-cover" />
                              <span className="font-semibold text-white">
                                {seatNicknames[row.seat] || `座位${row.seat}`}
                                {isMe && <span className="ml-1 text-emerald-400">(你)</span>}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-rose-300">
                            {formatX10(row.dealtDamageTotalX10)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-slate-200">{row.winCount}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-amber-300">
                            <span className="inline-flex items-center gap-1">
                              <Coins className="h-3 w-3" />+{row.totalCoinEarned.toString()}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-sky-300">+{row.rankScore}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Best Win Hand */}
          {bestWin && bestWin.hand && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-emerald-300">
                  你的最高伤害和牌（{bestWin.winType === CommonProto.WinType.WIN_TSUMO ? '自摸' : '荣和'} · 第{' '}
                  {bestWin.roundIndex} 局）
                </h3>
                <div className="font-mono text-xs text-amber-300">
                  基础伤害 {formatX10(bestWin.dBaseX10)}
                  {bestWin.bonusBX10 > 0 ? ` · 额外加成 +${formatX10(bestWin.bonusBX10)}` : ''}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {bestWin.hand.handTiles.map((t) => (
                  <TileSprite
                    key={t.tileId}
                    tile={t}
                    size="sm"
                    isLatest={t.tileId === bestWin.hand?.winningTileId}
                  />
                ))}
                {bestWin.hand.melds.map((m, mi) => (
                  <div key={mi} className="ml-2 flex gap-0.5 rounded bg-slate-950/80 p-1">
                    {m.tiles.map((t) => (
                      <TileSprite key={t.tileId} tile={t} size="xs" />
                    ))}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {bestWin.yakus.length === 0 ? (
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">基础和牌</span>
                ) : (
                  bestWin.yakus.map((y, idx) => (
                    <span
                      key={idx}
                      className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200"
                    >
                      {yakuName(y.yaku)} ({y.fan}番)
                    </span>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
