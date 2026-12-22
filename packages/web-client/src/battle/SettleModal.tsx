import { useEffect, useMemo, useRef } from 'react';
import { Coins, RotateCcw, Trophy, Volume2 } from 'lucide-react';
import { CommonProto, formatX10, yakuName } from '@mahjong-web/shared';
import { BATTLE_UI, getHeroArt } from '../assets/assetMap.js';
import { sfx } from '../audio/sfxManager.js';
import { useGameStore } from '../store/gameStore.js';
import { organizeWinningHand } from './settleHand.js';
import { TileSprite } from './TileSprite.js';
import { TUTORIAL_SETTLE_TEXT, TUTORIAL_SETTLE_VOICE } from './tutorialGuide.js';

export function SettleModal() {
  const {
    settleDetail,
    gameOver,
    stateSync,
    seatNicknames,
    matchMode,
    activeWinVideo,
    settleBlockedByVideo,
    returnToLobby,
    joinMatch,
  } = useGameStore();

  const isVisible = Boolean((settleDetail || gameOver) && !activeWinVideo && !settleBlockedByVideo);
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

  const bestWin = settleDetail?.bestWinRecord;
  const organizedBestWin = useMemo(
    () => (bestWin?.hand ? organizeWinningHand(bestWin.hand) : null),
    [bestWin],
  );

  if (!isVisible) return null;

  const mySeat = settleDetail?.mySeat ?? stateSync?.self?.seat ?? 0;
  const isWinner = gameOver ? gameOver.winnerSeat === mySeat : false;
  const myHeroId = stateSync?.self?.heroId ?? 3;
  const myArt = getHeroArt(myHeroId);
  const myName = seatNicknames[mySeat] || `座位${mySeat}`;

  const rankedStats = [...(settleDetail?.stats ?? [])].sort((a, b) => b.settleOrder - a.settleOrder);
  const myRankRow = rankedStats.find((r) => r.seat === mySeat);
  const myRank = myRankRow ? Math.max(1, 5 - myRankRow.settleOrder) : null;

  const heroIdBySeat = (seat: number): number => {
    if (stateSync?.self?.seat === seat) return stateSync.self.heroId;
    return stateSync?.opponents.find((o) => o.seat === seat)?.heroId ?? 5;
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="flex max-h-[840px] w-[1440px] max-w-[94%] flex-1 overflow-hidden rounded-3xl border-2 border-amber-400/55 bg-slate-950/95 shadow-[0_28px_90px_rgba(0,0,0,0.95)] backdrop-blur-xl">
        {/* 左侧：大图角色立绘展示栏 */}
        <aside className="flex w-[340px] shrink-0 flex-col items-center justify-between border-r border-slate-800 bg-gradient-to-b from-emerald-950/60 via-slate-950 to-slate-950 p-5">
          <div className="w-full rounded-full border border-amber-400/40 bg-slate-900/80 px-4 py-1.5 text-center text-sm font-black tracking-wide text-amber-300">
            {myArt.academyTag}
          </div>

          <div className="flex h-[500px] w-full items-end justify-center overflow-hidden">
            <img
              src={isWinner ? myArt.portraitHalf : myArt.loseIllustration}
              alt="结算立绘"
              className="h-full w-full object-contain object-bottom drop-shadow-[0_18px_36px_rgba(0,0,0,0.9)]"
            />
          </div>

          <div className="w-full rounded-2xl border border-amber-400/35 bg-slate-900/85 px-4 py-3 text-center">
            <div className="truncate text-lg font-black text-white">{myName}</div>
            <div className={`mt-1 text-base font-black ${isWinner ? 'text-amber-300' : 'text-emerald-300'}`}>
              {isWinner ? '★ 麻神登顶 · 第 1 名' : myRank ? `本场第 ${myRank} 名` : '本场已结算'}
            </div>
          </div>
        </aside>

        {/* 右侧：宽幅标题栏 + 教官寄语 + 大字排行榜 + 最大伤害和牌 */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header Banner */}
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-800 bg-gradient-to-r from-emerald-950 via-slate-900 to-amber-950/60 px-7 py-5">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <Trophy className={`h-9 w-9 shrink-0 ${isWinner ? 'text-amber-400' : 'text-slate-400'}`} />
                <h2 className="truncate text-3xl font-black text-white">
                  {isWinner ? '胜利！麻神登顶！' : gameOver ? '对局结束' : '已被淘汰 · 本场战报'}
                </h2>
              </div>
              <p className="mt-1.5 text-base font-medium text-slate-200">
                {gameOver
                  ? `本场最终胜者：${seatNicknames[gameOver.winnerSeat] || `座位${gameOver.winnerSeat}`}`
                  : '本场战斗已结束，可查看当前战绩或直接开始新一局'}
              </p>
            </div>

            <div className="flex shrink-0 gap-3">
              <button
                onClick={() => joinMatch(matchMode, myHeroId)}
                className="inline-flex h-[52px] items-center gap-2 rounded-xl bg-emerald-600 px-7 text-lg font-black text-white shadow-lg transition hover:bg-emerald-500"
              >
                <RotateCcw className="h-5 w-5" />
                再来一局
              </button>
              <button
                onClick={returnToLobby}
                className="inline-flex h-[52px] items-center justify-center rounded-xl border border-slate-600 bg-slate-900 px-7 text-lg font-black text-slate-100 transition hover:bg-slate-800"
              >
                返回大厅
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {isTutorialMatch && (
              <div className="flex items-center gap-4 rounded-2xl border-2 border-amber-400/75 bg-amber-950/35 px-5 py-4 shadow-lg">
                <img
                  src={BATTLE_UI.npcTeaching}
                  alt="爱麻鹅教官"
                  className="h-20 w-20 shrink-0 rounded-xl border-2 border-amber-300/70 bg-slate-900 object-cover object-top"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-md bg-amber-400 px-2.5 py-0.5 text-xs font-black text-slate-950">
                      毕业寄语
                    </span>
                    <span className="text-base font-extrabold text-emerald-300">爱麻鹅教官</span>
                  </div>
                  <p className="text-base font-bold leading-relaxed text-amber-50">
                    “{TUTORIAL_SETTLE_TEXT}”
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => sfx.playTutorialVoice(TUTORIAL_SETTLE_VOICE)}
                  className="inline-flex h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-500/20 px-5 text-base font-bold text-amber-200 transition hover:bg-amber-500/30"
                >
                  <Volume2 className="h-4 w-4" />
                  重播
                </button>
              </div>
            )}

            {/* Ranking Table */}
            {rankedStats.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-lg font-black text-amber-300">战绩排行榜</h3>
                <div className="overflow-hidden rounded-2xl border border-slate-800">
                  <table className="w-full text-left">
                    <thead className="bg-slate-900 text-sm font-bold text-slate-300">
                      <tr>
                        <th className="px-4 py-3">名次</th>
                        <th className="px-4 py-3">玩家</th>
                        <th className="px-4 py-3 text-right">累计和牌伤害</th>
                        <th className="px-4 py-3 text-right">和牌次数</th>
                        <th className="px-4 py-3 text-right">雀币收益</th>
                        <th className="px-4 py-3 text-right">段位分</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 bg-slate-950 text-lg">
                      {rankedStats.map((row) => {
                        const rank = Math.max(1, 5 - row.settleOrder);
                        const isMe = row.seat === mySeat;
                        const art = getHeroArt(heroIdBySeat(row.seat));
                        return (
                          <tr key={row.seat} className={isMe ? 'bg-emerald-500/15' : ''}>
                            <td className="px-4 py-3 font-mono font-black text-amber-300">第 {rank} 名</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <img
                                  src={art.avatar}
                                  alt=""
                                  className="h-11 w-11 shrink-0 rounded-full border border-slate-700 object-cover"
                                />
                                <span className="font-bold text-white">
                                  {seatNicknames[row.seat] || `座位${row.seat}`}
                                  {isMe && <span className="ml-1.5 text-emerald-400">(你)</span>}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xl font-black text-rose-300">
                              {formatX10(row.dealtDamageTotalX10)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xl font-black text-slate-100">
                              {row.winCount}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xl font-black text-amber-300">
                              <span className="inline-flex items-center gap-1.5">
                                <Coins className="h-5 w-5" />+{row.totalCoinEarned.toString()}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xl font-black text-sky-300">
                              +{row.rankScore}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Best Win Hand（已按万/筒/条/字理牌，和牌张独立间隔高亮展示） */}
            {bestWin && organizedBestWin && (
              <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5 space-y-3.5 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black text-emerald-300">
                    你的最高伤害和牌（{bestWin.winType === CommonProto.WinType.WIN_TSUMO ? '自摸' : '荣和'} · 第{' '}
                    {bestWin.roundIndex} 局）
                  </h3>
                  <div className="font-mono text-base font-bold text-amber-300">
                    基础伤害 {formatX10(bestWin.dBaseX10)}
                    {bestWin.bonusBX10 > 0 ? ` · 额外加成 +${formatX10(bestWin.bonusBX10)}` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-end pt-4">
                  <div className="flex items-end">
                    {organizedBestWin.standingTiles.map((t) => (
                      <TileSprite
                        key={t.tileId}
                        tile={t}
                        size="lg"
                        compact
                      />
                    ))}
                  </div>
                  {organizedBestWin.winningTile && (
                    <div className="relative ml-4 flex items-end">
                      <span className="pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow">
                        和牌
                      </span>
                      <TileSprite
                        tile={organizedBestWin.winningTile}
                        size="lg"
                        compact
                        isLatest
                      />
                    </div>
                  )}
                  {organizedBestWin.melds.map(({ meld, tiles }, mi) => (
                    <div key={mi} className="ml-4 flex items-end rounded-lg bg-slate-950/90 p-1.5 ring-1 ring-slate-700/70">
                      {tiles.map((t, ti) => (
                        <TileSprite
                          key={`${t.tileId}-${ti}`}
                          tile={t}
                          size="md"
                          compact
                          faceDown={
                            meld.type === CommonProto.MeldType.MELD_KAN_CLOSED &&
                            (ti === 0 || ti === tiles.length - 1)
                          }
                        />
                      ))}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {bestWin.yakus.length === 0 ? (
                    <span className="rounded-lg bg-slate-800 px-3.5 py-1 text-sm font-bold text-slate-200">
                      基础和牌
                    </span>
                  ) : (
                    bestWin.yakus.map((y, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg border border-amber-400/45 bg-amber-500/15 px-3.5 py-1 text-sm font-bold text-amber-200"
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
    </div>
  );
}
