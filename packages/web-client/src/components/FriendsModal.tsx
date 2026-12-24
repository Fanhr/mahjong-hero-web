import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfxManager.js';
import {
  apiListFriends,
  apiRemoveFriend,
  apiRespondFriendRequest,
  apiSendFriendRequest,
  type FriendItem,
  type FriendRequestItem,
  type PlayerPresenceStatus,
} from '../net/socialClient.js';
import {
  MENU_SCRIM_MODAL,
  P5_HEADER_STRIP,
  P5_PANEL_FRAME,
  P5_PRIMARY_CTA,
  P5_SECONDARY_CTA,
} from '../styles/p5Theme.js';
import { useGameStore } from '../store/gameStore.js';

interface FriendsModalProps {
  onClose: () => void;
  onOpenFriendRoom?: () => void;
}

type FriendsTab = 'list' | 'requests';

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

function statusMeta(status: PlayerPresenceStatus, friendRoomCode: string | null): {
  label: string;
  dotClass: string;
  textClass: string;
  rank: number;
} {
  switch (status) {
    case 'online':
      return {
        label: '在线空闲',
        dotClass: 'bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.85)]',
        textClass: 'text-emerald-300',
        rank: 0,
      };
    case 'in_room':
      return {
        label: friendRoomCode ? `友人房中 · ${friendRoomCode}` : '友人房中',
        dotClass: 'bg-amber-400',
        textClass: 'text-amber-300',
        rank: 1,
      };
    case 'in_battle':
      return {
        label: '对局中',
        dotClass: 'bg-rose-500',
        textClass: 'text-rose-300',
        rank: 2,
      };
    default:
      return {
        label: '离线',
        dotClass: 'bg-zinc-500',
        textClass: 'text-slate-400',
        rank: 3,
      };
  }
}

function sortFriends(items: FriendItem[]): FriendItem[] {
  return [...items].sort((a, b) => {
    const ra = statusMeta(a.status, a.friendRoomCode).rank;
    const rb = statusMeta(b.status, b.friendRoomCode).rank;
    if (ra !== rb) return ra - rb;
    return a.displayName.localeCompare(b.displayName, 'zh-CN');
  });
}

/**
 * 好友系统弹窗（P5R 风格，纯好友关系与在线状态管理，无聊天功能）
 * - 支持通过纯数字学籍编号或 昵称#编号 添加好友
 * - 双标签页：好友列表 / 好友申请（含未读数量角标）
 */
export function FriendsModal({ onClose, onOpenFriendRoom }: FriendsModalProps) {
  const { wsUrl, accessToken, authProfile, syncSocialHeartbeat } = useGameStore();

  const [tab, setTab] = useState<FriendsTab>('list');
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<FriendRequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequestItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | 'display' | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!accessToken) return;
      if (!silent) setLoading(true);
      try {
        const res = await apiListFriends(wsUrl, accessToken);
        setFriends(sortFriends(res.friends ?? []));
        setIncoming(res.incomingRequests ?? []);
        setOutgoing(res.outgoingRequests ?? []);
      } catch (err) {
        if (!silent) {
          setFeedback({
            tone: 'err',
            text: err instanceof Error ? err.message : '读取好友列表失败',
          });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [wsUrl, accessToken],
  );

  useEffect(() => {
    void loadData(false);
    const id = window.setInterval(() => {
      void loadData(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [loadData]);

  const handleCopy = async (key: 'code' | 'display', value: string) => {
    const ok = await copyText(value);
    if (!ok) return;
    sfx.play('click', 0.65);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((cur) => (cur === key ? null : cur));
    }, 1600);
  };

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setFeedback({ tone: 'err', text: '请输入 6 位学籍编号或 昵称#编号' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiSendFriendRequest(wsUrl, accessToken, trimmed);
      sfx.play('click', 0.8);
      setQuery('');
      setFeedback({ tone: 'ok', text: res.message || '好友申请已发送' });
      await loadData(true);
      void syncSocialHeartbeat();
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : '发送好友申请失败',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespondRequest = async (requestId: number, accept: boolean) => {
    if (!accessToken) return;
    setBusyId(`req-${requestId}`);
    setFeedback(null);
    try {
      await apiRespondFriendRequest(wsUrl, accessToken, requestId, accept);
      sfx.play('click', 0.78);
      setFeedback({
        tone: 'ok',
        text: accept ? '已同意好友申请' : '已拒绝该好友申请',
      });
      await loadData(true);
      void syncSocialHeartbeat();
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : '处理好友申请失败',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveFriend = async (playerId: string) => {
    if (!accessToken) return;
    setBusyId(`del-${playerId}`);
    setFeedback(null);
    try {
      await apiRemoveFriend(wsUrl, accessToken, playerId);
      sfx.play('click', 0.7);
      setConfirmRemoveId(null);
      setFeedback({ tone: 'ok', text: '已解除好友关系' });
      await loadData(true);
      void syncSocialHeartbeat();
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : '删除好友失败',
      });
    } finally {
      setBusyId(null);
    }
  };

  const myStudentCode = authProfile?.studentCode || authProfile?.playerId || '';
  const myDisplayName = authProfile?.displayName || '';
  const onlineIdleCount = friends.filter((f) => f.status === 'online').length;

  return (
    <div className={`${MENU_SCRIM_MODAL} z-50`}>
      <div className={`flex h-[640px] w-[900px] max-w-[95%] flex-col overflow-hidden ${P5_PANEL_FRAME}`}>
        {/* 顶部标题条 */}
        <div className={`flex shrink-0 items-center justify-between px-6 py-3.5 ${P5_HEADER_STRIP}`}>
          <div className="flex items-center gap-3">
            <Users className="h-5 w-5 text-amber-200" />
            <span className="text-lg font-black italic tracking-wide text-white">
              学院好友
            </span>
            <span className="border-2 border-white/80 bg-[#0d0a0d] px-2.5 py-0.5 text-xs font-black text-emerald-300">
              在线 {onlineIdleCount} / {friends.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onOpenFriendRoom && (
              <button
                type="button"
                onClick={() => {
                  sfx.play('click', 0.75);
                  onOpenFriendRoom();
                }}
                className={`inline-flex h-[36px] items-center px-4 text-xs italic ${P5_SECONDARY_CTA}`}
                style={{ transform: 'skewX(-8deg)' }}
              >
                <span style={{ transform: 'skewX(8deg)' }}>前往友人赛</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadData(false)}
              title="刷新列表"
              className="inline-flex h-10 w-10 items-center justify-center border-2 border-white/30 bg-black/30 text-slate-200 transition hover:border-white hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center text-slate-200 transition hover:bg-black/40 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {!accessToken || !authProfile ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <Users className="h-12 w-12 text-rose-400/70" />
            <p className="text-base font-black text-white">请先登录账号以使用好友功能</p>
            <p className="text-xs text-slate-400">快速体验或正式账号登录后即可获得专属 6 位学籍编号</p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4 p-5">
            {/* 自身学籍编号与昵称一键复制栏 */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-white/30 bg-[#171117] px-4 py-3 shadow-[4px_4px_0_rgba(0,0,0,0.85)]">
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-400">我的学籍编号</span>
                  <span className="font-mono text-lg font-black tracking-widest text-amber-300">
                    {myStudentCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('code', myStudentCode)}
                    className="inline-flex items-center gap-1 border-2 border-amber-300/70 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/30"
                  >
                    {copiedKey === 'code' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        复制编号
                      </>
                    )}
                  </button>
                </div>
                <div className="h-4 w-px bg-zinc-700" />
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-400">完整名片</span>
                  <span className="font-mono text-sm font-bold text-white">{myDisplayName}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('display', myDisplayName)}
                    className="inline-flex items-center gap-1 border-2 border-white/40 bg-zinc-900 px-2.5 py-0.5 text-xs font-bold text-slate-200 transition hover:border-white hover:text-white"
                  >
                    {copiedKey === 'display' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        复制名片
                      </>
                    )}
                  </button>
                </div>
              </div>
              <span className="text-xs text-slate-400">把编号发给好友，即可互加好友组队开桌</span>
            </div>

            {/* 添加好友表单 */}
            <form
              onSubmit={handleSendRequest}
              className="flex flex-wrap items-center gap-2.5"
            >
              <div className="relative flex-1 min-w-[260px]">
                <UserPlus className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="输入 6 位学籍编号（如 528419）或 昵称#编号"
                  className="h-[44px] w-full border-2 border-white/40 bg-[#140e14] pl-10 pr-4 text-sm font-medium text-white placeholder-slate-500 transition focus:border-amber-300 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex h-[44px] items-center gap-2 px-6 text-sm italic ${P5_PRIMARY_CTA}`}
                style={{ transform: 'skewX(-8deg)' }}
              >
                <span className="inline-flex items-center gap-1.5" style={{ transform: 'skewX(8deg)' }}>
                  <UserPlus className="h-4 w-4" />
                  {submitting ? '发送中...' : '发送申请'}
                </span>
              </button>
            </form>

            {feedback && (
              <div
                className={`border-2 px-3.5 py-2 text-xs font-bold ${
                  feedback.tone === 'ok'
                    ? 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200'
                    : 'border-rose-400/70 bg-rose-950/60 text-rose-200'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* 双标签切换 */}
            <div className="flex items-center gap-3 border-b-2 border-white/20 pb-2.5">
              <button
                type="button"
                onClick={() => {
                  sfx.play('click', 0.65);
                  setTab('list');
                }}
                className={`inline-flex h-[40px] items-center gap-2 border-2 px-5 text-sm font-black italic transition ${
                  tab === 'list'
                    ? 'border-white bg-[#dc2626] text-white shadow-[4px_4px_0_rgba(0,0,0,0.9)]'
                    : 'border-white/30 bg-[#171117] text-slate-300 hover:border-white/70 hover:text-white'
                }`}
                style={{ transform: 'skewX(-8deg)' }}
              >
                <span style={{ transform: 'skewX(8deg)' }}>好友列表（{friends.length}）</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.play('click', 0.65);
                  setTab('requests');
                }}
                className={`relative inline-flex h-[40px] items-center gap-2 border-2 px-5 text-sm font-black italic transition ${
                  tab === 'requests'
                    ? 'border-white bg-[#dc2626] text-white shadow-[4px_4px_0_rgba(0,0,0,0.9)]'
                    : 'border-white/30 bg-[#171117] text-slate-300 hover:border-white/70 hover:text-white'
                }`}
                style={{ transform: 'skewX(-8deg)' }}
              >
                <span className="inline-flex items-center gap-2" style={{ transform: 'skewX(8deg)' }}>
                  <span>好友申请</span>
                  {incoming.length > 0 && (
                    <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[11px] font-black leading-none text-[#0d0a0d] shadow">
                      {incoming.length}
                    </span>
                  )}
                </span>
              </button>
            </div>

            {/* 内容列表区 */}
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {tab === 'list' ? (
                friends.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                    <Users className="h-10 w-10 text-zinc-600" />
                    <p className="text-sm font-bold text-slate-300">暂无好友</p>
                    <p className="text-xs text-slate-500">
                      在上方输入好友的 6 位学籍编号或 昵称#编号 发起申请吧
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {friends.map((f) => {
                      const meta = statusMeta(f.status, f.friendRoomCode);
                      const isConfirming = confirmRemoveId === f.playerId;
                      return (
                        <div
                          key={f.playerId}
                          className="flex items-center justify-between gap-4 border-2 border-white/25 bg-[#161016] px-4 py-3 transition hover:border-white/60"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className={`h-3 w-3 shrink-0 rounded-full ${meta.dotClass}`} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-mono text-base font-black text-white">
                                  {f.displayName}
                                </span>
                                <span className="shrink-0 font-mono text-xs text-slate-500">
                                  #{f.studentCode}
                                </span>
                              </div>
                              <div className={`text-xs font-bold ${meta.textClass}`}>
                                {meta.label}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {isConfirming ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === `del-${f.playerId}`}
                                  onClick={() => void handleRemoveFriend(f.playerId)}
                                  className="border-2 border-white bg-rose-600 px-3 py-1 text-xs font-black text-white hover:bg-rose-500 disabled:opacity-50"
                                >
                                  确认删除
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveId(null)}
                                  className="border-2 border-white/35 bg-zinc-900 px-3 py-1 text-xs font-bold text-slate-300 hover:border-white hover:text-white"
                                >
                                  取消
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(f.playerId)}
                                title="删除好友"
                                className="inline-flex h-8 items-center gap-1 border-2 border-white/25 bg-zinc-900 px-2.5 text-xs font-bold text-slate-300 transition hover:border-rose-400 hover:text-rose-200"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                删除
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                <div className="space-y-5">
                  {/* 收到的申请 */}
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-black tracking-wider text-amber-300">
                      <span>收到的申请（{incoming.length}）</span>
                    </div>
                    {incoming.length === 0 ? (
                      <div className="border-2 border-dashed border-white/15 bg-[#120d12] px-4 py-5 text-center text-xs text-slate-400">
                        暂无待处理的好友申请
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {incoming.map((req) => (
                          <div
                            key={req.id}
                            className="flex items-center justify-between gap-4 border-2 border-amber-300/60 bg-[#1a1216] px-4 py-3 shadow-[4px_4px_0_rgba(0,0,0,0.85)]"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-mono text-base font-black text-white">
                                {req.fromDisplayName}
                              </div>
                              <div className="text-xs text-amber-200/80">
                                学籍编号 {req.fromStudentCode} · 请求加你为好友
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                disabled={busyId === `req-${req.id}`}
                                onClick={() => void handleRespondRequest(req.id, true)}
                                className="inline-flex h-9 items-center gap-1 border-2 border-white bg-emerald-600 px-4 text-xs font-black text-white transition hover:bg-emerald-500 disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                同意
                              </button>
                              <button
                                type="button"
                                disabled={busyId === `req-${req.id}`}
                                onClick={() => void handleRespondRequest(req.id, false)}
                                className="inline-flex h-9 items-center gap-1 border-2 border-white/40 bg-zinc-900 px-4 text-xs font-bold text-slate-200 transition hover:border-rose-400 hover:text-rose-200 disabled:opacity-50"
                              >
                                <X className="h-3.5 w-3.5" />
                                拒绝
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 已发出的申请 */}
                  {outgoing.length > 0 && (
                    <div>
                      <div className="mb-2 text-xs font-black tracking-wider text-slate-400">
                        已发出的申请（{outgoing.length}）
                      </div>
                      <div className="space-y-2">
                        {outgoing.map((req) => (
                          <div
                            key={req.id}
                            className="flex items-center justify-between gap-4 border-2 border-white/20 bg-[#140f14] px-4 py-2.5 text-sm"
                          >
                            <span className="truncate font-mono font-bold text-slate-200">
                              {req.toDisplayName}
                            </span>
                            <span className="shrink-0 text-xs font-bold text-amber-300">
                              等待对方回应
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
