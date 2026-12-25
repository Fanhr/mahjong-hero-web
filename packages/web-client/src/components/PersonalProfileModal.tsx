import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Flame,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { CommonProto, formatX10, yakuName } from '@mahjong-web/shared';
import { getHeroArt } from '../assets/assetMap.js';
import { sfx } from '../audio/sfxManager.js';
import { TileSprite } from '../battle/TileSprite.js';
import { AVATAR_CATALOG, DEFAULT_UNLOCKED_AVATAR_IDS } from '../data/avatarCatalog.js';
import {
  apiGetPersonalProfile,
  type PersonalProfileResponse,
  type ProfileAvatarCatalogEntry,
  type ProfileTileSnapshot,
} from '../net/authClient.js';
import {
  MENU_SCRIM_MODAL,
  P5_HEADER_STRIP,
  P5_PANEL_FRAME,
  P5_SECONDARY_CTA,
} from '../styles/p5Theme.js';
import { useGameStore } from '../store/gameStore.js';
import { GlossaryTerm } from './GlossaryText.js';
import { PlayerAvatar } from './PlayerAvatar.js';

interface PersonalProfileModalProps {
  onClose: () => void;
  onOpenAccount: () => void;
}

type ProfileTab = 'overview' | 'avatar';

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

function formatDateLabel(ms: number): string {
  try {
    const d = new Date(ms);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${m}-${day} ${hh}:${mm}`;
  } catch {
    return '';
  }
}

function toProtoTile(t: ProfileTileSnapshot): CommonProto.Tile {
  return CommonProto.Tile.create({
    suit: t.suit as CommonProto.Suit,
    rank: t.rank,
    tileId: t.tileId,
  });
}

function buildFallbackCatalog(): ProfileAvatarCatalogEntry[] {
  return AVATAR_CATALOG.map((item) => ({
    id: item.id,
    category: item.category,
    heroId: item.heroId,
    ...(item.emoteIndex !== undefined ? { emoteIndex: item.emoteIndex } : {}),
    unlocked: DEFAULT_UNLOCKED_AVATAR_IDS.has(item.id),
    isNew: false,
  }));
}

/**
 * 个人主页弹窗（P5R 风格）：
 * - 战绩档案：昵称、6 位学籍 UID、段位分、惯用角色、段位赛场次、最近胜率、大牌番种
 * - 更换头像：纯图像网格选择，未解锁置灰（不泄露解锁条件），新解锁显示小红点
 */
export function PersonalProfileModal({ onClose, onOpenAccount }: PersonalProfileModalProps) {
  const {
    wsUrl,
    accessToken,
    authProfile,
    account,
    heroes,
    lobbyHeroId,
    unseenAvatarCount,
    authUpdateAvatar,
    authMarkAvatarsSeen,
  } = useGameStore();

  const [tab, setTab] = useState<ProfileTab>('overview');
  const [data, setData] = useState<PersonalProfileResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const [savingAvatarId, setSavingAvatarId] = useState<string | null>(null);
  const [avatarNotice, setAvatarNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [localNewIds, setLocalNewIds] = useState<Set<string>>(() => new Set());
  const visitedAvatarTabRef = useRef(false);

  const loadProfile = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setLoadError(null);
    try {
      const resp = await apiGetPersonalProfile(wsUrl, accessToken);
      setData(resp);
      setLocalNewIds(new Set(resp.avatars.newlyUnlockedIds ?? []));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '加载个人主页数据失败');
    } finally {
      setLoading(false);
    }
  }, [wsUrl, accessToken]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const flushSeenIfVisited = useCallback(() => {
    if (!visitedAvatarTabRef.current) return;
    if (localNewIds.size === 0 && unseenAvatarCount === 0) return;
    visitedAvatarTabRef.current = false;
    setLocalNewIds(new Set());
    void authMarkAvatarsSeen();
  }, [localNewIds.size, unseenAvatarCount, authMarkAvatarsSeen]);

  const handleSwitchTab = (next: ProfileTab) => {
    sfx.play('click', 0.65);
    if (tab === 'avatar' && next !== 'avatar') {
      flushSeenIfVisited();
    }
    if (next === 'avatar') {
      visitedAvatarTabRef.current = true;
    }
    setAvatarNotice(null);
    setTab(next);
  };

  const handleClose = () => {
    flushSeenIfVisited();
    onClose();
  };

  const heroName = (heroId: number): string => {
    const found = heroes.find((h) => h.heroId === heroId);
    if (found?.name) return found.name;
    const fallback: Record<number, string> = { 1: '小幺', 2: '汐金', 3: '咯哒', 4: '澪' };
    return fallback[heroId] ?? '学院雀士';
  };

  const displayNickname =
    data?.profile.nickname || authProfile?.nickname || account?.nickname || account?.playerId || '雀士';
  const displayUid = data?.profile.studentCode || authProfile?.studentCode || '';
  const isVanityUid = /^001(?:0\d{2}|100)$/.test(displayUid);
  const selectedAvatarId =
    authProfile?.avatarId || data?.avatars.selectedAvatarId || 'hero_3';
  const rankScoreNum = Number(account?.rankScore ?? 0n);

  const stats = data?.stats;
  const recordedMatches = stats?.rankedMatches ?? 0;
  const serverGamesPlayed = account?.gamesPlayed ?? 0;
  const displayMatches = Math.max(recordedMatches, serverGamesPlayed);
  const favoriteHeroId = stats?.favoriteHeroId ?? null;
  const favoriteUsage =
    favoriteHeroId !== null
      ? stats?.heroUsage.find((h) => h.heroId === favoriteHeroId) ?? null
      : null;

  const catalog = data?.avatars.catalog ?? buildFallbackCatalog();
  const sortedCatalog = [...catalog].sort((a, b) => {
    const rank = (entry: ProfileAvatarCatalogEntry) => {
      if (entry.category === 'hero') return 0;
      if (entry.unlocked) return 1;
      return 2;
    };
    return rank(a) - rank(b);
  });
  const hasNewAvatarDot = localNewIds.size > 0 || unseenAvatarCount > 0;

  const handleCopyUid = async () => {
    if (!displayUid) return;
    const ok = await copyText(displayUid);
    if (!ok) return;
    sfx.play('click', 0.7);
    setCopiedUid(true);
    window.setTimeout(() => setCopiedUid(false), 1600);
  };

  const handleSelectAvatar = async (entry: ProfileAvatarCatalogEntry) => {
    if (!entry.unlocked) {
      sfx.play('click', 0.5);
      setAvatarNotice({ tone: 'err', text: '暂未获得该头像' });
      return;
    }
    if (entry.id === selectedAvatarId || savingAvatarId) return;
    setSavingAvatarId(entry.id);
    setAvatarNotice(null);
    const err = await authUpdateAvatar(entry.id);
    setSavingAvatarId(null);
    if (err) {
      setAvatarNotice({ tone: 'err', text: err });
      return;
    }
    sfx.play('button', 0.75);
    setLocalNewIds((prev) => {
      if (!prev.has(entry.id)) return prev;
      const next = new Set(prev);
      next.delete(entry.id);
      return next;
    });
    setData((prev) =>
      prev
        ? {
            ...prev,
            profile: { ...prev.profile, avatarId: entry.id },
            avatars: {
              ...prev.avatars,
              selectedAvatarId: entry.id,
              newlyUnlockedIds: prev.avatars.newlyUnlockedIds.filter((id) => id !== entry.id),
            },
          }
        : prev,
    );
    setAvatarNotice({ tone: 'ok', text: '头像已更新' });
  };

  return (
    <div className={`${MENU_SCRIM_MODAL} z-50`}>
      <div
        className={`flex h-[640px] w-[920px] max-w-[95%] flex-col overflow-hidden ${P5_PANEL_FRAME}`}
      >
        {/* 顶部标题条 */}
        <div className={`flex shrink-0 items-center justify-between px-6 py-3.5 ${P5_HEADER_STRIP}`}>
          <div className="flex items-center gap-3">
            <User className="h-5 w-5 text-amber-200" />
            <span className="text-lg font-black italic tracking-wide text-white">个人主页</span>
            <span className="border-2 border-white/80 bg-[#0d0a0d] px-2.5 py-0.5 font-mono text-xs font-black text-rose-300">
              段位分 {rankScoreNum}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sfx.play('click', 0.7);
                flushSeenIfVisited();
                onOpenAccount();
              }}
              className={`inline-flex h-[36px] items-center gap-1.5 px-3.5 text-xs italic ${P5_SECONDARY_CTA}`}
              style={{ transform: 'skewX(-8deg)' }}
            >
              <span className="inline-flex items-center gap-1.5" style={{ transform: 'skewX(8deg)' }}>
                <UserCog className="h-3.5 w-3.5" />
                账号设置
              </span>
            </button>
            <button
              type="button"
              onClick={() => void loadProfile()}
              title="刷新"
              className="inline-flex h-10 w-10 items-center justify-center border-2 border-white/30 bg-black/30 text-slate-200 transition hover:border-white hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex h-10 w-10 items-center justify-center text-slate-200 transition hover:bg-black/40 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 个人信息名片栏 */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b-2 border-white/15 bg-[#150f15] px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleSwitchTab('avatar')}
              title="更换头像"
              className="group relative h-[78px] w-[78px] shrink-0 overflow-visible rounded-xl border-2 border-rose-400/90 shadow-[4px_4px_0_rgba(0,0,0,0.85)] transition hover:border-amber-300"
            >
              <PlayerAvatar
                avatarId={selectedAvatarId}
                fallbackHeroId={lobbyHeroId}
                alt={displayNickname}
                className="h-full w-full rounded-[10px]"
              />
              {hasNewAvatarDot && (
                <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full border-2 border-[#150f15] bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
              )}
              <span className="absolute inset-x-0 bottom-0 rounded-b-[10px] bg-black/75 py-0.5 text-center text-[10px] font-bold text-amber-200 opacity-90 transition group-hover:bg-rose-600/90 group-hover:text-white">
                换头像
              </span>
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="truncate text-2xl font-black tracking-wide text-white">
                  {displayNickname}
                </h2>
                {isVanityUid && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/75 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-black text-amber-200">
                    <Sparkles className="h-3 w-3" />
                    限定靓号
                  </span>
                )}
                {authProfile?.accountType === 'registered' && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    正式学籍
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs">
                <span className="text-slate-400">学籍 UID</span>
                <span className="font-mono text-base font-black tracking-widest text-amber-300">
                  {displayUid || '未分配'}
                </span>
                {displayUid && (
                  <button
                    type="button"
                    onClick={() => void handleCopyUid()}
                    className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/30"
                  >
                    {copiedUid ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-300" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        复制 UID
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 页签切换 */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSwitchTab('overview')}
              className={`inline-flex h-[40px] items-center gap-1.5 border-2 px-5 text-sm font-black italic transition ${
                tab === 'overview'
                  ? 'border-white bg-[#dc2626] text-white shadow-[4px_4px_0_rgba(0,0,0,0.9)]'
                  : 'border-white/30 bg-[#171117] text-slate-300 hover:border-white/70 hover:text-white'
              }`}
              style={{ transform: 'skewX(-8deg)' }}
            >
              <span className="inline-flex items-center gap-1.5" style={{ transform: 'skewX(8deg)' }}>
                <Trophy className="h-4 w-4" />
                战绩档案
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('avatar')}
              className={`relative inline-flex h-[40px] items-center gap-1.5 border-2 px-5 text-sm font-black italic transition ${
                tab === 'avatar'
                  ? 'border-white bg-[#dc2626] text-white shadow-[4px_4px_0_rgba(0,0,0,0.9)]'
                  : 'border-white/30 bg-[#171117] text-slate-300 hover:border-white/70 hover:text-white'
              }`}
              style={{ transform: 'skewX(-8deg)' }}
            >
              <span className="inline-flex items-center gap-1.5" style={{ transform: 'skewX(8deg)' }}>
                <Sparkles className="h-4 w-4" />
                更换头像
              </span>
              {hasNewAvatarDot && (
                <span className="absolute -right-1.5 -top-1.5 h-3.5 w-3.5 rounded-full border-2 border-[#0d0a0d] bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
              )}
            </button>
          </div>
        </div>

        {/* 内容主体 */}
        {!accessToken ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <User className="h-12 w-12 text-rose-400/70" />
            <p className="text-base font-black text-white">尚未登录</p>
            <p className="text-xs text-slate-400">登录后即可查看战绩与更换头像。</p>
          </div>
        ) : tab === 'overview' ? (
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
            {loadError && (
              <div className="rounded-lg border border-rose-400/70 bg-rose-950/60 px-4 py-2 text-xs font-bold text-rose-200">
                {loadError}
              </div>
            )}

            {/* 4 张核心战绩卡片 */}
            <div className="grid grid-cols-4 gap-3.5">
              {/* 惯用角色 */}
              <div className="flex flex-col justify-between rounded-xl border border-white/20 bg-zinc-900/80 p-3.5">
                <div className="text-xs font-bold text-slate-400">惯用角色</div>
                {favoriteHeroId !== null ? (
                  <div className="mt-2 flex items-center gap-2.5">
                    <img
                      src={getHeroArt(favoriteHeroId).avatar}
                      alt={heroName(favoriteHeroId)}
                      className="h-11 w-11 shrink-0 rounded-lg border border-rose-400/70 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-lg font-black text-white">
                        {heroName(favoriteHeroId)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        出战 {favoriteUsage?.matches ?? 0} 场 · 优胜 {favoriteUsage?.wins ?? 0}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2">
                    <div className="text-base font-black text-slate-300">暂无记录</div>
                    <div className="text-[11px] text-slate-500">完成段位赛后更新</div>
                  </div>
                )}
              </div>

              {/* 段位赛历史场次 */}
              <div className="flex flex-col justify-between rounded-xl border border-white/20 bg-zinc-900/80 p-3.5">
                <div className="text-xs font-bold text-slate-400">段位赛场次</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-mono text-3xl font-black text-amber-300">
                    {displayMatches}
                  </span>
                  <span className="text-xs font-bold text-slate-400">场</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  累计优胜 {stats?.rankedWins ?? 0} 场
                </div>
              </div>

              {/* 最近胜率 */}
              <div className="flex flex-col justify-between rounded-xl border border-white/20 bg-zinc-900/80 p-3.5">
                <div className="text-xs font-bold text-slate-400">
                  最近 {stats && stats.recentSampleSize > 0 ? stats.recentSampleSize : 20} 场胜率
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-mono text-3xl font-black text-emerald-300">
                    {stats && stats.recentSampleSize > 0 ? `${stats.recentWinRatePct}%` : '--'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {stats && stats.recentSampleSize > 0
                    ? `优胜 ${stats.recentWins} 场 · 前二率 ${stats.recentTop2RatePct}%`
                    : '完成段位赛后更新'}
                </div>
              </div>

              {/* 累计和牌 / 最高伤害 */}
              <div className="flex flex-col justify-between rounded-xl border border-white/20 bg-zinc-900/80 p-3.5">
                <div className="text-xs font-bold text-slate-400">累计和牌 / 单场最高输出</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-black text-rose-300">
                    {stats?.totalWinCount ?? 0}
                  </span>
                  <span className="text-xs font-bold text-slate-400">次</span>
                </div>
                <div className="inline-flex items-center gap-1 text-[11px] text-amber-200/90">
                  <Flame className="h-3 w-3 shrink-0 text-amber-400" />
                  最高伤害 {formatX10(stats?.maxDealtDamageX10 ?? 0)}
                </div>
              </div>
            </div>

            {/* 其他常玩角色 */}
            {stats && stats.heroUsage.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-zinc-900/50 px-4 py-2.5 text-xs">
                <span className="font-bold text-slate-400">出战角色</span>
                {stats.heroUsage.map((h) => (
                  <span
                    key={h.heroId}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-zinc-950/80 px-2.5 py-1 font-bold text-slate-200"
                  >
                    <img
                      src={getHeroArt(h.heroId).avatar}
                      alt={heroName(h.heroId)}
                      className="h-4 w-4 rounded-full object-cover"
                    />
                    {heroName(h.heroId)} · {h.matches}场
                  </span>
                ))}
              </div>
            )}

            {/* 最近胡过的大牌番种 */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-black tracking-wide text-amber-300">
                  <Trophy className="h-4 w-4" />
                  {data?.isFallbackHands ? '近期高光和牌' : '最近胡过的大牌番种'}
                </h3>
                <span className="text-[11px] text-slate-400">
                  {data?.recentBigHands.length ?? 0} 条记录
                </span>
              </div>

              {!data || data.recentBigHands.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/15 bg-zinc-950/60 py-10 text-center">
                  <Trophy className="h-9 w-9 text-zinc-600" />
                  <p className="text-sm font-bold text-slate-300">暂无大牌记录</p>
                  <p className="text-xs text-slate-500">
                    在段位赛中和出大牌后，这里将记录你的高光牌型与番种。
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.recentBigHands.map((rec) => {
                    const isYakuman = rec.yakumanCount > 0;
                    const winTypeLabel =
                      rec.winType === CommonProto.WinType.WIN_TSUMO ? '自摸' : '荣和';
                    const mainHand = rec.hand?.handTiles ?? [];
                    const melds = rec.hand?.melds ?? [];
                    const winTileId = rec.hand?.winningTile?.tileId ?? -1;

                    return (
                      <div
                        key={rec.id}
                        className={`rounded-xl border-2 p-3.5 ${
                          isYakuman
                            ? 'border-amber-300/75 bg-gradient-to-r from-amber-950/45 via-zinc-950/90 to-zinc-950/90'
                            : 'border-white/20 bg-zinc-900/75'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded px-2 py-0.5 text-xs font-black ${
                                isYakuman
                                  ? 'bg-gradient-to-r from-amber-400 to-rose-500 text-[#0d0a0d]'
                                  : 'bg-rose-600/85 text-white'
                              }`}
                            >
                              {isYakuman
                                ? rec.yakumanCount >= 2
                                  ? <GlossaryTerm term="双倍役满">{`${rec.yakumanCount}倍役满`}</GlossaryTerm>
                                  : <GlossaryTerm term="役满">役满</GlossaryTerm>
                                : `${rec.totalFan} 番`}
                            </span>
                            <span className="rounded border border-white/20 bg-zinc-950/80 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                              <GlossaryTerm term={winTypeLabel}>{winTypeLabel}</GlossaryTerm>
                            </span>
                            {rec.yakus.map((y, idx) => {
                              const label = y.name || yakuName(y.yakuId as CommonProto.YakuId);
                              return (
                                <span
                                  key={`${rec.id}-${y.yakuId}-${idx}`}
                                  className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                                    y.isYakuman
                                      ? 'border-amber-300/70 bg-amber-500/20 text-amber-200'
                                      : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                                  }`}
                                >
                                  <GlossaryTerm term={label}>{label}</GlossaryTerm>
                                  {!y.isYakuman && y.fan > 0 ? ` ${y.fan}番` : ''}
                                </span>
                              );
                            })}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-400">
                            <span className="font-bold text-amber-300">
                              输出 {formatX10(rec.dealtDamageX10)}
                            </span>
                            <span>{heroName(rec.heroId)}</span>
                            <span className="font-mono">{formatDateLabel(rec.createdAtMs)}</span>
                          </div>
                        </div>

                        {rec.hand && (mainHand.length > 0 || melds.length > 0) && (
                          <div className="mt-2.5 flex flex-wrap items-end gap-0.5 overflow-x-auto pb-0.5">
                            {mainHand.map((t, idx) => (
                              <TileSprite
                                key={`h-${rec.id}-${t.tileId}-${idx}`}
                                tile={toProtoTile(t)}
                                size="xs"
                                variant="flat"
                                isLatest={t.tileId === winTileId && winTileId >= 0}
                              />
                            ))}
                            {melds.map((m, mi) => (
                              <div
                                key={`m-${rec.id}-${mi}`}
                                className="ml-2 flex items-end gap-0.5"
                              >
                                {m.tiles.map((t, ti) => (
                                  <TileSprite
                                    key={`mt-${rec.id}-${mi}-${t.tileId}-${ti}`}
                                    tile={toProtoTile(t)}
                                    size="xs"
                                    variant="flat"
                                  />
                                ))}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* 纯图像头像网格（不显示表情编号、数量统计或解锁条件） */
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            {avatarNotice && (
              <div
                className={`mb-4 rounded-lg border px-4 py-2 text-xs font-bold ${
                  avatarNotice.tone === 'ok'
                    ? 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200'
                    : 'border-rose-400/70 bg-rose-950/60 text-rose-200'
                }`}
              >
                {avatarNotice.text}
              </div>
            )}

            <div className="grid grid-cols-6 gap-3.5">
              {sortedCatalog.map((entry) => {
                const isSelected = entry.id === selectedAvatarId;
                const isNew = entry.unlocked && (localNewIds.has(entry.id) || entry.isNew);
                const isSaving = savingAvatarId === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    disabled={Boolean(savingAvatarId)}
                    onClick={() => void handleSelectAvatar(entry)}
                    aria-label={entry.unlocked ? (isSelected ? '当前头像' : '选择头像') : '未获得头像'}
                    className={`group relative aspect-square overflow-visible rounded-xl border-2 transition ${
                      isSelected
                        ? 'border-amber-300 bg-amber-500/15 shadow-[0_0_18px_rgba(251,191,36,0.4)]'
                        : entry.unlocked
                          ? 'border-white/20 bg-zinc-900/80 hover:-translate-y-0.5 hover:border-rose-400/90'
                          : 'border-white/10 bg-zinc-950/80 opacity-75 hover:border-white/25'
                    }`}
                  >
                    <PlayerAvatar
                      avatarId={entry.id}
                      fallbackHeroId={entry.heroId}
                      alt=""
                      className="h-full w-full rounded-[10px]"
                      imgClassName={!entry.unlocked ? 'grayscale opacity-45' : ''}
                    />
                    {isNew && (
                      <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full border-2 border-[#0d0a0d] bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.95)]" />
                    )}
                    {isSelected && (
                      <span className="absolute bottom-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-white bg-amber-400 text-[#0d0a0d] shadow">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    )}
                    {isSaving && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-[10px] bg-black/50">
                        <RefreshCw className="h-5 w-5 animate-spin text-amber-300" />
                      </span>
                    )}
                    {!entry.unlocked && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-[10px] bg-black/50">
                        <Lock className="h-6 w-6 text-slate-300" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
