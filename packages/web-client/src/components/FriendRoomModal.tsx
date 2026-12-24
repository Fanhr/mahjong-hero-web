import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  LogOut,
  Plus,
  RefreshCw,
  Send,
  Swords,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { getHeroArt } from '../assets/assetMap.js';
import { sfx } from '../audio/sfxManager.js';
import {
  apiCreateFriendRoom,
  apiInviteFriendToRoom,
  apiJoinFriendRoom,
  apiKickFriendRoomMember,
  apiLeaveFriendRoom,
  apiListFriends,
  apiStartFriendRoom,
  apiUpdateFriendRoomMe,
  type FriendItem,
} from '../net/socialClient.js';
import {
  MENU_SCRIM_MODAL,
  P5_HEADER_STRIP,
  P5_PANEL_FRAME,
  P5_PRIMARY_CTA,
  P5_SECONDARY_CTA,
} from '../styles/p5Theme.js';
import { useGameStore } from '../store/gameStore.js';

interface FriendRoomModalProps {
  onClose: () => void;
  onOpenFriends: () => void;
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
 * 友人赛房间弹窗（P5R 风格，闭合 2px 白边）
 * - 未在房间：创建友人赛房间 / 输入 6 位房间号加入
 * - 在房间中：房号复制、4 席位卡片（含踢人与学院陪练补位）、英雄切换、在线好友邀请、准备/开始对局
 */
export function FriendRoomModal({ onClose, onOpenFriends }: FriendRoomModalProps) {
  const {
    wsUrl,
    accessToken,
    authProfile,
    playerId,
    heroes,
    lobbyHeroId,
    selectedHeroId,
    currentFriendRoom,
    setCurrentFriendRoom,
    syncSocialHeartbeat,
  } = useGameStore();

  const playableHeroes = heroes.filter((h) => h.heroId >= 1 && h.heroId <= 4);
  const selfId = authProfile?.playerId || playerId || '';
  const defaultHeroId =
    selectedHeroId >= 1 && selectedHeroId <= 4
      ? selectedHeroId
      : lobbyHeroId >= 1 && lobbyHeroId <= 4
        ? lobbyHeroId
        : 3;

  const [joinCode, setJoinCode] = useState('');
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [justInvitedIds, setJustInvitedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const hadRoomRef = useRef(Boolean(currentFriendRoom));
  const selfLeavingRef = useRef(false);

  // 检测是否被房主移出或房间失效
  useEffect(() => {
    if (currentFriendRoom) {
      hadRoomRef.current = true;
      selfLeavingRef.current = false;
      return;
    }
    if (hadRoomRef.current && !selfLeavingRef.current) {
      setNotice('你已离开房间或被房主移出');
    }
    hadRoomRef.current = false;
    setJustInvitedIds([]);
  }, [currentFriendRoom]);

  const loadFriends = useCallback(
    async (silent = false) => {
      if (!accessToken) return;
      if (!silent) setFriendsLoading(true);
      try {
        const res = await apiListFriends(wsUrl, accessToken);
        setFriends(res.friends ?? []);
      } catch {
        // 静默重试
      } finally {
        if (!silent) setFriendsLoading(false);
      }
    },
    [wsUrl, accessToken],
  );

  useEffect(() => {
    if (!currentFriendRoom || !accessToken) return;
    void loadFriends(false);
    const id = window.setInterval(() => {
      void loadFriends(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [currentFriendRoom?.code, accessToken, loadFriends]);

  const handleCopyCode = async () => {
    if (!currentFriendRoom) return;
    const ok = await copyText(currentFriendRoom.code);
    if (!ok) return;
    sfx.play('click', 0.65);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleCreateRoom = async () => {
    if (!accessToken) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiCreateFriendRoom(wsUrl, accessToken, defaultHeroId);
      sfx.play('button', 0.85);
      setCurrentFriendRoom(res.room);
      void syncSocialHeartbeat();
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建友人房失败');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    const clean = joinCode.replace(/\D/g, '');
    if (clean.length !== 6) {
      setError('请输入正确的 6 位数字房间号');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiJoinFriendRoom(wsUrl, accessToken, clean, defaultHeroId);
      sfx.play('button', 0.85);
      setJoinCode('');
      setCurrentFriendRoom(res.room);
      void syncSocialHeartbeat();
    } catch (err) {
      setError(err instanceof Error ? err.message : '加入友人房失败');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (!accessToken || !currentFriendRoom) return;
    setBusy(true);
    setError(null);
    selfLeavingRef.current = true;
    try {
      await apiLeaveFriendRoom(wsUrl, accessToken, currentFriendRoom.code);
      sfx.play('click', 0.75);
      setCurrentFriendRoom(null);
      void syncSocialHeartbeat();
    } catch (err) {
      selfLeavingRef.current = false;
      setError(err instanceof Error ? err.message : '离开房间失败');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateHero = async (heroId: number) => {
    if (!accessToken || !currentFriendRoom || currentFriendRoom.status === 'launching') return;
    setError(null);
    try {
      const res = await apiUpdateFriendRoomMe(wsUrl, accessToken, currentFriendRoom.code, {
        heroId,
      });
      sfx.play('click', 0.75);
      setCurrentFriendRoom(res.room);
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换出战角色失败');
    }
  };

  const handleToggleReady = async () => {
    if (!accessToken || !currentFriendRoom || currentFriendRoom.status === 'launching') return;
    const me = currentFriendRoom.members.find((m) => m.playerId === selfId);
    if (!me) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiUpdateFriendRoomMe(wsUrl, accessToken, currentFriendRoom.code, {
        ready: !me.ready,
      });
      sfx.play('click', 0.82);
      setCurrentFriendRoom(res.room);
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换准备状态失败');
    } finally {
      setBusy(false);
    }
  };

  const handleKickMember = async (targetPlayerId: string) => {
    if (!accessToken || !currentFriendRoom || currentFriendRoom.status === 'launching') return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiKickFriendRoomMember(
        wsUrl,
        accessToken,
        currentFriendRoom.code,
        targetPlayerId,
      );
      sfx.play('click', 0.75);
      setCurrentFriendRoom(res.room);
    } catch (err) {
      setError(err instanceof Error ? err.message : '移出玩家失败');
    } finally {
      setBusy(false);
    }
  };

  const handleInviteFriend = async (targetPlayerId: string) => {
    if (!accessToken || !currentFriendRoom || currentFriendRoom.status === 'launching') return;
    setError(null);
    setNotice(null);
    try {
      await apiInviteFriendToRoom(wsUrl, accessToken, currentFriendRoom.code, targetPlayerId);
      sfx.play('click', 0.8);
      setJustInvitedIds((prev) =>
        prev.includes(targetPlayerId) ? prev : [...prev, targetPlayerId],
      );
      setNotice('已发送友人赛邀请');
      void syncSocialHeartbeat();
    } catch (err) {
      setError(err instanceof Error ? err.message : '发送邀请失败');
    }
  };

  const handleStartRoom = async () => {
    if (!accessToken || !currentFriendRoom || currentFriendRoom.status === 'launching') return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiStartFriendRoom(wsUrl, accessToken, currentFriendRoom.code);
      sfx.play('button', 0.95);
      setCurrentFriendRoom(res.room);
    } catch (err) {
      setError(err instanceof Error ? err.message : '开始对局失败');
    } finally {
      setBusy(false);
    }
  };

  const meMember = currentFriendRoom?.members.find((m) => m.playerId === selfId) ?? null;
  const isHost = Boolean(currentFriendRoom && currentFriendRoom.hostPlayerId === selfId);
  const humanCount = currentFriendRoom?.members.length ?? 0;
  const botCount = Math.max(0, 4 - humanCount);
  const allOthersReady = Boolean(
    currentFriendRoom?.members.filter((m) => !m.isHost).every((m) => m.ready),
  );
  const isLaunching = currentFriendRoom?.status === 'launching';

  const memberIdSet = new Set(currentFriendRoom?.members.map((m) => m.playerId) ?? []);
  const invitedIdSet = new Set([
    ...(currentFriendRoom?.pendingInvitedIds ?? []),
    ...justInvitedIds,
  ]);

  return (
    <div className={`${MENU_SCRIM_MODAL} z-50`}>
      <div className={`flex h-[650px] w-[1060px] max-w-[96%] flex-col overflow-hidden ${P5_PANEL_FRAME}`}>
        {/* 顶部标题 strip */}
        <div className={`flex shrink-0 items-center justify-between px-6 py-3.5 ${P5_HEADER_STRIP}`}>
          <div className="flex flex-wrap items-center gap-3">
            <Swords className="h-5 w-5 text-amber-200" />
            <span className="text-lg font-black italic tracking-wide text-white">
              友人赛 · 私密牌桌
            </span>
            <span className="border-2 border-white/80 bg-[#0d0a0d] px-3 py-0.5 text-xs font-black text-amber-200">
              不计雀币与段位分 · 75 HP 血战
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center text-slate-200 transition hover:bg-black/40 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!accessToken || !authProfile ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <Swords className="h-12 w-12 text-rose-400/70" />
            <p className="text-base font-black text-white">请先登录账号以使用友人赛</p>
            <p className="text-xs text-slate-400">登录后可创建 6 位房号私密牌桌并邀请在线好友</p>
          </div>
        ) : !currentFriendRoom ? (
          /* ============ 未在房间：创建 / 加入 双卡片 ============ */
          <div className="flex flex-1 flex-col justify-center gap-5 p-8">
            {error && (
              <div className="border-2 border-rose-400/80 bg-rose-950/65 px-4 py-2.5 text-sm font-bold text-rose-200">
                {error}
              </div>
            )}
            {notice && (
              <div className="border-2 border-amber-400/80 bg-amber-950/60 px-4 py-2.5 text-sm font-bold text-amber-200">
                {notice}
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* 创建友人赛房间 */}
              <div className="flex flex-col justify-between border-2 border-white bg-[#171017] p-7 shadow-[8px_8px_0_rgba(0,0,0,0.9)]">
                <div>
                  <div
                    className="mb-4 inline-flex items-center gap-1.5 border-2 border-white bg-[#dc2626] px-3 py-0.5 text-xs font-black italic text-amber-200"
                    style={{ transform: 'skewX(-8deg)' }}
                  >
                    <span style={{ transform: 'skewX(8deg)' }}>CREATE ROOM</span>
                  </div>
                  <h3 className="text-2xl font-black italic text-white">创建友人赛房间</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                    生成专属 6 位数字房号，支持直接邀请在线好友入座。人数不足 4 人时，开局将由学院陪练自动补位。
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold text-amber-200">
                    <span className="border border-amber-400/50 bg-amber-500/15 px-2.5 py-1">
                      1~4 名真人玩家
                    </span>
                    <span className="border border-white/30 bg-zinc-900 px-2.5 py-1 text-slate-200">
                      不计雀币与段位分
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateRoom()}
                  className={`mt-7 inline-flex h-[52px] w-full items-center justify-center gap-2 text-base italic ${P5_PRIMARY_CTA}`}
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span className="inline-flex items-center gap-2" style={{ transform: 'skewX(8deg)' }}>
                    <Plus className="h-5 w-5" />
                    {busy ? '正在创建...' : '创建友人赛房间'}
                  </span>
                </button>
              </div>

              {/* 输入 6 位房间号加入 */}
              <form
                onSubmit={handleJoinRoom}
                className="flex flex-col justify-between border-2 border-white/80 bg-[#140e14] p-7 shadow-[8px_8px_0_rgba(0,0,0,0.9)]"
              >
                <div>
                  <div
                    className="mb-4 inline-flex items-center gap-1.5 border-2 border-white bg-zinc-900 px-3 py-0.5 text-xs font-black italic text-white"
                    style={{ transform: 'skewX(-8deg)' }}
                  >
                    <span style={{ transform: 'skewX(8deg)' }}>JOIN BY CODE</span>
                  </div>
                  <h3 className="text-2xl font-black italic text-white">输入 6 位房间号加入</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                    向房主索要 6 位数字房号，即可直接进入对方创建的友人赛房间。
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="mt-5 h-[56px] w-full border-2 border-white/50 bg-[#0d0a0d] text-center font-mono text-3xl font-black tracking-[0.35em] text-amber-300 placeholder-zinc-600 focus:border-amber-300 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || joinCode.length !== 6}
                  className={`mt-7 inline-flex h-[52px] w-full items-center justify-center gap-2 text-base italic disabled:opacity-45 ${P5_SECONDARY_CTA}`}
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span style={{ transform: 'skewX(8deg)' }}>
                    {busy ? '正在加入...' : '加入友人赛房间'}
                  </span>
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* ============ 已在房间：席位 + 英雄选择 + 好友邀请 ============ */
          <div className="flex min-h-0 flex-1 flex-col gap-3.5 p-5">
            {/* 房间顶部状态栏 */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-white/35 bg-[#171117] px-4 py-2.5 shadow-[4px_4px_0_rgba(0,0,0,0.85)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-black text-slate-400">房间号</span>
                <span className="font-mono text-2xl font-black tracking-[0.25em] text-amber-300">
                  {currentFriendRoom.code}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1 border-2 border-amber-300/70 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-200 transition hover:bg-amber-500/30"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      复制房号
                    </>
                  )}
                </button>
                <span className="text-xs font-bold text-slate-300">
                  （{humanCount} / 4 真人）
                </span>
              </div>

              <button
                type="button"
                disabled={busy || isLaunching}
                onClick={() => void handleLeaveRoom()}
                className="inline-flex h-[36px] items-center gap-1.5 border-2 border-rose-400/70 bg-rose-950/50 px-4 text-xs font-black text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-45"
              >
                <LogOut className="h-3.5 w-3.5" />
                离开房间
              </button>
            </div>

            {error && (
              <div className="border-2 border-rose-400/80 bg-rose-950/65 px-3.5 py-1.5 text-xs font-bold text-rose-200">
                {error}
              </div>
            )}
            {notice && !error && (
              <div className="border-2 border-emerald-400/70 bg-emerald-950/60 px-3.5 py-1.5 text-xs font-bold text-emerald-200">
                {notice}
              </div>
            )}

            {/* 主体：左 8 列席位+英雄选择 | 右 4 列邀请在线好友 */}
            <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
              {/* 左侧：4 席位网格 + 4 英雄紧凑选择条 */}
              <div className="col-span-8 flex min-h-0 flex-col gap-3">
                <div className="grid flex-1 grid-cols-2 gap-3">
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const member = currentFriendRoom.members[slotIdx] ?? null;
                    if (!member) {
                      return (
                        <div
                          key={`empty-${slotIdx}`}
                          className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-white/25 bg-[#120d12] p-4 text-center"
                        >
                          <span className="font-mono text-xs font-black text-zinc-500">
                            SEAT {slotIdx + 1}
                          </span>
                          <span className="text-base font-black text-slate-300">
                            学院陪练补位
                          </span>
                          <span className="text-xs text-slate-500">
                            开局时 AI 校友将自动入座
                          </span>
                        </div>
                      );
                    }

                    const heroObj = playableHeroes.find((h) => h.heroId === member.heroId);
                    const heroArt = getHeroArt(member.heroId);
                    const isSelf = member.playerId === selfId;

                    return (
                      <div
                        key={member.playerId}
                        className={`relative flex items-center gap-3.5 border-2 p-3.5 shadow-[5px_5px_0_rgba(0,0,0,0.85)] ${
                          isSelf
                            ? 'border-amber-300 bg-[#1d1218]'
                            : 'border-white/75 bg-[#150f15]'
                        }`}
                      >
                        <div
                          className="h-[78px] w-[78px] shrink-0 overflow-hidden border-2 bg-zinc-950"
                          style={{ borderColor: heroArt.accentColor }}
                        >
                          <img
                            src={heroArt.avatar}
                            alt={heroObj?.name ?? '角色'}
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {member.isHost && (
                              <span className="inline-flex items-center gap-1 bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-[#0d0a0d]">
                                <Crown className="h-3 w-3" />
                                房主
                              </span>
                            )}
                            {isSelf && (
                              <span className="bg-white px-1.5 py-0.5 text-[10px] font-black text-[#0d0a0d]">
                                我
                              </span>
                            )}
                            <span
                              className="px-1.5 py-0.5 text-[10px] font-black text-[#0d0a0d]"
                              style={{ backgroundColor: heroArt.accentColor }}
                            >
                              {heroObj?.name ?? `角色${member.heroId}`}
                            </span>
                          </div>

                          <div className="mt-1.5 truncate font-mono text-sm font-black text-white">
                            {member.displayName}
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-2">
                            {member.isHost ? (
                              <span className="text-xs font-bold text-amber-300">
                                房主就绪
                              </span>
                            ) : member.ready ? (
                              <span className="inline-flex items-center gap-1 border border-emerald-400/70 bg-emerald-500/20 px-2 py-0.5 text-xs font-black text-emerald-300">
                                <Check className="h-3 w-3" />
                                已准备
                              </span>
                            ) : (
                              <span className="border border-zinc-600 bg-zinc-900 px-2 py-0.5 text-xs font-bold text-slate-400">
                                未准备
                              </span>
                            )}

                            {isHost && !isSelf && !isLaunching && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleKickMember(member.playerId)}
                                className="inline-flex items-center gap-1 border border-rose-400/60 bg-rose-950/60 px-2 py-0.5 text-[11px] font-bold text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-45"
                              >
                                <UserMinus className="h-3 w-3" />
                                移出
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 紧凑 4 英雄选择条 */}
                <div className="flex shrink-0 items-center justify-between gap-3 border-2 border-white/30 bg-[#140e14] px-3.5 py-2.5">
                  <span className="shrink-0 text-xs font-black italic text-amber-200">
                    切换出战角色
                  </span>
                  <div className="grid flex-1 grid-cols-4 gap-2">
                    {playableHeroes.map((h) => {
                      const art = getHeroArt(h.heroId);
                      const active = meMember?.heroId === h.heroId;
                      return (
                        <button
                          key={h.heroId}
                          type="button"
                          disabled={isLaunching}
                          onClick={() => void handleUpdateHero(h.heroId)}
                          className={`flex items-center gap-2 border-2 px-2 py-1.5 transition disabled:opacity-45 ${
                            active
                              ? 'border-amber-300 bg-rose-600/35 text-white shadow-[3px_3px_0_rgba(0,0,0,0.85)]'
                              : 'border-white/25 bg-[#0d0a0d] text-slate-300 hover:border-white/70 hover:text-white'
                          }`}
                        >
                          <img
                            src={art.avatar}
                            alt={h.name}
                            className="h-7 w-7 shrink-0 rounded object-cover"
                          />
                          <span className="truncate text-xs font-black">{h.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 右侧：邀请在线好友 */}
              <aside className="col-span-4 flex min-h-0 flex-col border-2 border-white/35 bg-[#140e14]">
                <div className="flex shrink-0 items-center justify-between border-b-2 border-white/20 bg-[#1d1219] px-3.5 py-2.5">
                  <span className="flex items-center gap-1.5 text-sm font-black italic text-white">
                    <Users className="h-4 w-4 text-amber-300" />
                    邀请在线好友
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadFriends(false)}
                    title="刷新好友状态"
                    className="inline-flex h-7 w-7 items-center justify-center border border-white/30 text-slate-300 hover:border-white hover:text-white"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${friendsLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-3">
                  {friends.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                      <p className="text-xs leading-relaxed text-slate-400">
                        还没有好友，先添加好友即可在这里一键邀请入座
                      </p>
                      <button
                        type="button"
                        onClick={onOpenFriends}
                        className={`inline-flex h-[36px] items-center gap-1.5 px-4 text-xs italic ${P5_SECONDARY_CTA}`}
                        style={{ transform: 'skewX(-6deg)' }}
                      >
                        <span style={{ transform: 'skewX(6deg)' }}>打开好友列表</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {friends.map((f) => {
                        const inThisRoom = memberIdSet.has(f.playerId);
                        const alreadyInvited = invitedIdSet.has(f.playerId);
                        const canInvite =
                          f.status === 'online' && !inThisRoom && !alreadyInvited && !isLaunching;
                        const statusText = inThisRoom
                          ? '已在房内'
                          : alreadyInvited
                            ? '已邀请'
                            : f.status === 'in_battle'
                              ? '对局中'
                              : f.status === 'in_room'
                                ? '友人房中'
                                : f.status === 'offline'
                                  ? '离线'
                                  : '在线';
                        const dotClass =
                          f.status === 'online'
                            ? 'bg-emerald-400'
                            : f.status === 'in_room'
                              ? 'bg-amber-400'
                              : f.status === 'in_battle'
                                ? 'bg-rose-500'
                                : 'bg-zinc-500';

                        return (
                          <div
                            key={f.playerId}
                            className="flex items-center justify-between gap-2 border border-white/20 bg-[#0d0a0d] px-2.5 py-2"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`} />
                              <span className="truncate font-mono text-xs font-bold text-white">
                                {f.displayName}
                              </span>
                            </div>
                            {canInvite ? (
                              <button
                                type="button"
                                onClick={() => void handleInviteFriend(f.playerId)}
                                className="inline-flex shrink-0 items-center gap-1 border border-white bg-[#dc2626] px-2.5 py-1 text-[11px] font-black text-white transition hover:brightness-110"
                              >
                                <Send className="h-3 w-3" />
                                邀请
                              </button>
                            ) : (
                              <span
                                className={`shrink-0 text-[11px] font-bold ${
                                  inThisRoom
                                    ? 'text-emerald-300'
                                    : alreadyInvited
                                      ? 'text-amber-300'
                                      : f.status === 'in_battle'
                                        ? 'text-rose-300'
                                        : 'text-slate-400'
                                }`}
                              >
                                {statusText}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </aside>
            </div>

            {/* 底部主操作栏 */}
            <div className="flex shrink-0 items-center justify-between gap-4 border-t-2 border-white/20 pt-3">
              <div className="text-xs font-bold text-slate-300">
                {isLaunching
                  ? '全员已集结，正在进入友人赛准备室...'
                  : isHost
                    ? allOthersReady
                      ? '所有好友均已准备，可随时开始对局'
                      : '等待所有已入座好友点击准备'
                    : meMember?.ready
                      ? '你已准备，等待房主开始对局'
                      : '确认出战角色后点击准备'}
              </div>

              {isLaunching ? (
                <div className="border-2 border-amber-300 bg-amber-500/20 px-7 py-2.5 text-sm font-black italic text-amber-200 animate-pulse">
                  正在进入友人赛对局...
                </div>
              ) : isHost ? (
                <button
                  type="button"
                  disabled={busy || !allOthersReady}
                  onClick={() => void handleStartRoom()}
                  className={`inline-flex h-[48px] items-center gap-2 px-8 text-base italic ${P5_PRIMARY_CTA}`}
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span className="inline-flex items-center gap-2" style={{ transform: 'skewX(8deg)' }}>
                    <Swords className="h-5 w-5 text-amber-200" />
                    开始对局（{humanCount} 名好友 + {botCount} 名学院陪练）
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggleReady()}
                  className={`inline-flex h-[48px] items-center gap-2 px-10 text-base italic ${
                    meMember?.ready ? P5_SECONDARY_CTA : P5_PRIMARY_CTA
                  }`}
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span className="inline-flex items-center gap-1.5" style={{ transform: 'skewX(8deg)' }}>
                    {meMember?.ready ? (
                      '取消准备'
                    ) : (
                      <>
                        <Check className="h-5 w-5" />
                        准备
                      </>
                    )}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
