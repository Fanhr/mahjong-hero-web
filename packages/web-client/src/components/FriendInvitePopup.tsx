import { useEffect, useRef, useState } from 'react';
import { Clock, Swords, X } from 'lucide-react';
import { sfx } from '../audio/sfxManager.js';
import { apiRespondFriendInvite } from '../net/socialClient.js';
import { P5_PRIMARY_CTA, P5_SECONDARY_CTA } from '../styles/p5Theme.js';
import { useGameStore } from '../store/gameStore.js';
import { PlayerAvatar } from './PlayerAvatar.js';

/**
 * 友人赛邀请浮窗（非阻塞右上角 P5R 提醒卡）
 * - 仅在 lobby 且未匹配、未打开友人房面板时弹出
 * - 显示邀请人昵称、6 位房号及实时倒计时
 */
export function FriendInvitePopup() {
  const {
    screen,
    matching,
    friendRoomModalOpen,
    wsUrl,
    accessToken,
    selectedHeroId,
    lobbyHeroId,
    pendingFriendInvites,
    dismissLocalInvite,
    setCurrentFriendRoom,
    setFriendRoomModalOpen,
    syncSocialHeartbeat,
  } = useGameStore();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seenInviteIdsRef = useRef<Set<string>>(new Set());

  const visible = screen === 'lobby' && !matching && !friendRoomModalOpen;
  const activeInvite = visible
    ? pendingFriendInvites.find((inv) => inv.expiresAtMs > nowMs) ?? null
    : null;

  useEffect(() => {
    if (!visible || pendingFriendInvites.length === 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [visible, pendingFriendInvites.length]);

  // 新邀请到达时播放提示音
  useEffect(() => {
    if (!activeInvite) return;
    if (!seenInviteIdsRef.current.has(activeInvite.inviteId)) {
      seenInviteIdsRef.current.add(activeInvite.inviteId);
      setError(null);
      sfx.play('click', 0.8);
    }
  }, [activeInvite]);

  // 倒计时归零自动清理
  useEffect(() => {
    if (!visible) return;
    for (const inv of pendingFriendInvites) {
      if (inv.expiresAtMs <= nowMs) {
        dismissLocalInvite(inv.inviteId);
      }
    }
  }, [visible, pendingFriendInvites, nowMs, dismissLocalInvite]);

  if (!activeInvite || !accessToken) return null;

  const remainSec = Math.max(0, Math.ceil((activeInvite.expiresAtMs - nowMs) / 1000));
  const heroId =
    selectedHeroId >= 1 && selectedHeroId <= 4
      ? selectedHeroId
      : lobbyHeroId >= 1 && lobbyHeroId <= 4
        ? lobbyHeroId
        : 3;

  const handleRespond = async (accept: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRespondFriendInvite(
        wsUrl,
        accessToken,
        activeInvite.inviteId,
        accept,
        accept ? heroId : undefined,
      );
      dismissLocalInvite(activeInvite.inviteId);
      if (accept && res.room) {
        sfx.play('button', 0.9);
        setCurrentFriendRoom(res.room);
        setFriendRoomModalOpen(true);
      } else {
        sfx.play('click', 0.65);
      }
      void syncSocialHeartbeat();
    } catch (err) {
      setError(err instanceof Error ? err.message : accept ? '加入房间失败' : '拒绝邀请失败');
      if (!accept) {
        dismissLocalInvite(activeInvite.inviteId);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pointer-events-auto absolute right-7 top-[100px] z-[55] w-[368px] border-2 border-white bg-[#0d0a0d]/95 p-4 text-white shadow-[8px_8px_0_rgba(225,29,72,0.9),0_16px_40px_rgba(0,0,0,0.85)] backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1 border-2 border-white bg-[#dc2626] px-2.5 py-0.5 text-[11px] font-black italic text-amber-200"
            style={{ transform: 'skewX(-8deg)' }}
          >
            <span className="inline-flex items-center gap-1" style={{ transform: 'skewX(8deg)' }}>
              <Swords className="h-3 w-3" />
              友人赛邀请
            </span>
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {remainSec}s
          </span>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleRespond(false)}
          title="婉拒"
          className="inline-flex h-7 w-7 items-center justify-center text-slate-400 transition hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2.5 flex items-center gap-3">
        <PlayerAvatar
          avatarId={activeInvite.fromAvatarId}
          alt={activeInvite.fromNickname}
          className="h-12 w-12 shrink-0 rounded-lg border-2 border-amber-300/70"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-black text-white">
            {activeInvite.fromNickname}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-300">
            <span>邀请你加入房间</span>
            <span className="border border-amber-300/60 bg-amber-500/15 px-2 py-0.5 font-mono text-sm font-black tracking-[0.2em] text-amber-300">
              {activeInvite.roomCode}
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-2 border border-rose-400/70 bg-rose-950/60 px-2.5 py-1 text-xs font-bold text-rose-200">
          {error}
        </div>
      )}

      <div className="mt-3.5 flex items-center gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleRespond(true)}
          className={`inline-flex h-[40px] flex-1 items-center justify-center text-xs italic ${P5_PRIMARY_CTA}`}
          style={{ transform: 'skewX(-8deg)' }}
        >
          <span style={{ transform: 'skewX(8deg)' }}>
            {busy ? '进入中...' : '接受并进入友人房'}
          </span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleRespond(false)}
          className={`inline-flex h-[40px] items-center justify-center px-4 text-xs italic ${P5_SECONDARY_CTA}`}
          style={{ transform: 'skewX(-8deg)' }}
        >
          <span style={{ transform: 'skewX(8deg)' }}>婉拒</span>
        </button>
      </div>
    </div>
  );
}
