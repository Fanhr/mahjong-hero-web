import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Clock,
  Crosshair,
  KeyRound,
  LogOut,
  MapPin,
  Megaphone,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Swords,
  UserCog,
  Wifi,
  WifiOff,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { CommonProto, formatX10 } from '@mahjong-web/shared';
import {
  BATTLE_UI,
  getHeroArt,
  getHeroSkillIcon,
  LOBBY_UI,
  type SkillCardSchoolKey,
} from '../assets/assetMap.js';
import { sfx } from '../audio/sfxManager.js';
import { resolveSchoolKey, SCHOOL_CARD_THEMES, SCHOOL_ORDER } from '../battle/skillCardTemplate.js';
import { SkillCardView } from '../battle/SkillCardView.js';
import { AccountModal } from '../components/AccountModal.js';
import { AnnouncementModal } from '../components/AnnouncementModal.js';
import { AudioControlButton } from '../components/AudioControlButton.js';
import { BattleRulesModal } from '../components/BattleRulesModal.js';
import { FriendInvitePopup } from '../components/FriendInvitePopup.js';
import { FriendRoomModal } from '../components/FriendRoomModal.js';
import { FriendsModal } from '../components/FriendsModal.js';
import { GlossaryTerm, GlossaryText } from '../components/GlossaryText.js';
import { MatchPrepOverlay } from '../components/MatchPrepOverlay.js';
import { PersonalProfileModal } from '../components/PersonalProfileModal.js';
import { PlayerAvatar } from '../components/PlayerAvatar.js';
import { IS_DEV_TOOLS_ENABLED } from '../config/env.js';
import { getHeroLore } from '../data/heroLore.js';
import { CARD_EXTRA_NOTES, CARD_SYSTEM_RULES, STATUS_CODEX_LIST } from '../data/rulesCodex.js';
import { MENU_STAGE_PROFILE } from '../layout/stageLayout.js';
import { StageViewport } from '../layout/StageViewport.js';
import {
  MENU_SCRIM_MODAL,
  P5_HEADER_STRIP,
  P5_PANEL_FRAME,
  P5_SECONDARY_CTA,
} from '../styles/p5Theme.js';
import { useGameStore } from '../store/gameStore.js';

type LobbyModal = null | 'profile' | 'archives' | 'cards' | 'rules' | 'account' | 'friends';

/**
 * 1:1 还原原 KPL 客户端 Persona 潮酷漫画风主大厅：
 * - 「开始游戏 · 段位赛」直连段位赛匹配（不再弹出其他模式）；「入学回顾」为新手教程专属入口；「友人赛」保留原版锁定状态
 * - 左右两侧全部 8 个漫画按钮按原图统一 0.60× 等比缩放，中文字号完全一致
 * - 档案牌、中央人物舞台与所有二级弹窗均采用严格固定标准尺寸，切换伙伴/标签页零抖动
 */
interface LobbyScreenProps {
  announcementOpen?: boolean;
  announcementUnread?: boolean;
  onOpenAnnouncement?: () => void;
  onCloseAnnouncement?: (suppressCurrentVersion: boolean) => void;
}

export function LobbyScreen({
  announcementOpen = false,
  announcementUnread = false,
  onOpenAnnouncement,
  onCloseAnnouncement,
}: LobbyScreenProps) {
  const {
    account,
    authProfile,
    heroes,
    serverCards,
    lobbyHeroId,
    selectedHeroId,
    matching,
    matchQueueSize,
    matchStartedAt,
    transportState,
    clock,
    resumableRoomId,
    lastError,
    onlineCount,
    unseenAvatarCount,
    pendingFriendRequests,
    currentFriendRoom,
    friendRoomModalOpen,
    setLobbyHero,
    selectHero,
    joinMatch,
    cancelMatch,
    resumeGame,
    disconnect,
    setDevDrawerOpen,
    setFriendRoomModalOpen,
    startOnboardingReview,
  } = useGameStore();

  const [activeModal, setActiveModal] = useState<LobbyModal>(null);
  const [matchPrepOpen, setMatchPrepOpen] = useState(false);
  const [codexHeroId, setCodexHeroId] = useState<number>(lobbyHeroId);
  const [codexCardsTab, setCodexCardsTab] = useState<'gallery' | 'rules'>('gallery');
  const [codexSchoolFilter, setCodexSchoolFilter] = useState<'all' | SkillCardSchoolKey>('all');
  const [zoomedCodexCardId, setZoomedCodexCardId] = useState<number | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [matchElapsedSec, setMatchElapsedSec] = useState(0);

  const playableHeroes = heroes.filter((h) => h.heroId >= 1 && h.heroId <= 4);
  const lobbyHero =
    playableHeroes.find((h) => h.heroId === lobbyHeroId) ?? playableHeroes[0] ?? heroes[0];
  const lobbyHeroArt = getHeroArt(lobbyHero?.heroId ?? 3);
  const lobbyHeroLore = getHeroLore(lobbyHero?.heroId ?? 3);

  const matchingHero =
    playableHeroes.find((h) => h.heroId === selectedHeroId) ?? playableHeroes[0] ?? heroes[0];
  const matchingHeroArt = getHeroArt(matchingHero?.heroId ?? 3);

  const openArchivesModal = () => {
    setCodexHeroId(lobbyHero?.heroId ?? lobbyHeroId);
    setActiveModal('archives');
  };

  // 实时刷新段位赛匹配等待秒数（提示 15 秒未满 4 人自动由 AI 校友补位开局）
  useEffect(() => {
    if (!matching || !matchStartedAt) {
      setMatchElapsedSec(0);
      return;
    }
    const tick = () => setMatchElapsedSec(Math.max(0, Math.floor((Date.now() - matchStartedAt) / 1000)));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [matching, matchStartedAt]);

  const showToast = (msg: string) => {
    setToastText(msg);
    window.setTimeout(() => {
      setToastText((cur) => (cur === msg ? null : cur));
    }, 2200);
  };

  const showComingSoon = (name: string) => {
    sfx.play('button', 0.7);
    showToast(`【${name}】暂未开放，敬请期待！`);
  };

  const rankScoreNum = Number(account?.rankScore ?? 0n);
  const rankProgressPct = Math.min(100, Math.max(8, (rankScoreNum % 1000) / 10));
  const aiFillRemain = Math.max(0, 15 - matchElapsedSec);

  return (
    <StageViewport
      profile={MENU_STAGE_PROFILE}
      stageClassName="bg-[#0c080c] text-slate-100 select-none"
    >
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#0c080c] text-slate-100 select-none">
      {/* 原 KPL 客户端暗红漫画网点背景 + Màhjong 涂鸦 */}
      <img
        src={LOBBY_UI.bg}
        alt="麻神力攻学院大厅背景"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 60% 48%, rgba(255,255,255,0) 25%, rgba(6,4,10,0.45) 100%)',
        }}
      />

      {/* ============ 中央角色主舞台（固定容器尺寸，切换英雄零位移抖动） ============ */}
      <div className="pointer-events-none absolute inset-0 z-10 flex items-end justify-center overflow-hidden">
        <img
          src={LOBBY_UI.mascotAimae}
          alt="爱麻鹅"
          draggable={false}
          className="relative -mr-12 mb-3 block h-[240px] w-[210px] shrink-0 object-contain object-bottom drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)]"
        />

        <div className="relative flex h-[610px] w-[580px] shrink-0 items-end justify-center">
          <AnimatePresence mode="wait">
            <motion.img
              key={lobbyHero?.heroId ?? 3}
              src={lobbyHeroArt.portraitHalf}
              alt={lobbyHero?.name ?? '看板娘'}
              draggable={false}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.2 }}
              className="h-full w-full object-contain object-bottom drop-shadow-[0_18px_36px_rgba(0,0,0,0.85)]"
            />
          </AnimatePresence>
        </div>
      </div>

      {/* ============ 顶部固定尺寸玩家档案牌 & 右上资源栏 ============ */}
      <header className="relative z-30 flex items-start justify-between gap-3 px-7 pt-3.5">
        {/* 左上：严格固定宽高的斜切玩家个人名片 */}
        <div
          onClick={() => {
            sfx.play('click', 0.7);
            setActiveModal('profile');
          }}
          title="打开个人主页"
          className="group relative h-[92px] w-[340px] shrink-0 cursor-pointer transition hover:-translate-y-0.5"
          style={{ filter: 'drop-shadow(6px 6px 0 rgba(0,0,0,0.85))' }}
        >
          <div
            className="flex h-full w-full items-center gap-3.5 bg-zinc-950/90 px-3.5 py-2 backdrop-blur-md"
            style={{ clipPath: 'polygon(0 0, 100% 0, 95% 100%, 0 100%)' }}
          >
            <div className="relative h-[72px] w-[72px] shrink-0">
              <PlayerAvatar
                avatarId={authProfile?.avatarId}
                fallbackHeroId={lobbyHero?.heroId ?? 3}
                alt={account?.nickname || '玩家头像'}
                className="h-full w-full rounded-lg border-2 border-rose-400/80"
              />
              {unseenAvatarCount > 0 && (
                <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full border-2 border-[#0c080c] bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
              )}
            </div>
            <div className="min-w-0 flex-1 pr-3">
              <div className="flex items-center gap-2">
                <span className="truncate text-base font-black tracking-wide text-white">
                  {account?.nickname || account?.playerId}
                </span>
                {authProfile?.studentCode && (
                  <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-black text-amber-200">
                    UID {authProfile.studentCode}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center justify-between text-sm text-slate-200">
                <span className="truncate">个人主页</span>
                <span className="shrink-0 font-mono font-bold text-rose-400">
                  {rankScoreNum}/1000
                </span>
              </div>
              <div className="mt-1 h-2.5 w-full overflow-hidden bg-zinc-800">
                <div
                  className="h-full bg-gradient-to-r from-rose-600 to-pink-400 transition-all"
                  style={{ width: `${rankProgressPct}%` }}
                />
              </div>
            </div>
          </div>
          <svg
            viewBox="0 0 340 92"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full text-rose-500 transition-colors group-hover:text-amber-400"
          >
            <polygon
              points="1,1 338,1 322,91 1,91"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        {/* 右上：雀币、在线状态、RTT、音控、诊断、退出 */}
        <div className="flex shrink-0 items-center gap-2.5 border-2 border-rose-500/75 bg-zinc-950/90 px-4 py-2 shadow-[5px_5px_0_rgba(0,0,0,0.85)] backdrop-blur-md">
          <div className="flex items-center gap-1.5 border-r border-zinc-700/80 pr-2.5">
            <img src={BATTLE_UI.quebi} alt="雀币" className="h-7 w-7 object-contain" />
            <span className="font-mono text-base font-black text-amber-300">
              {account?.coins.toString() ?? '0'}
            </span>
          </div>

          <span
            className={`inline-flex h-[32px] items-center gap-1.5 rounded-full border px-3 font-mono text-xs font-bold leading-none ${
              transportState === 'connected'
                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                : 'border-rose-500/45 bg-rose-500/20 text-rose-300'
            }`}
          >
            {transportState === 'connected' ? (
              <>
                <Wifi className="h-3.5 w-3.5 shrink-0" />
                {onlineCount !== null ? `在线 · ${onlineCount} 人` : '在线'}
                {IS_DEV_TOOLS_ENABLED && clock.synced ? ` · ${clock.rttMs}ms` : ''}
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                连接中断
              </>
            )}
          </span>

          <AudioControlButton size="compact" />

          {onOpenAnnouncement && (
            <button
              type="button"
              onClick={onOpenAnnouncement}
              className="relative inline-flex h-[32px] items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3 text-xs font-bold leading-none text-slate-300 transition hover:border-amber-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
            >
              <Megaphone className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              公告
              {announcementUnread && (
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500 ring-2 ring-zinc-950" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveModal('account')}
            className={`inline-flex h-[32px] items-center gap-1.5 rounded-full border px-3 text-xs font-bold leading-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
              authProfile?.accountType === 'guest'
                ? 'border-amber-400/80 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                : 'border-zinc-700 bg-zinc-900 text-slate-300 hover:border-emerald-400 hover:text-white'
            }`}
          >
            {authProfile?.accountType === 'guest' ? (
              <>
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                绑定账号
              </>
            ) : (
              <>
                <UserCog className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                账号
              </>
            )}
          </button>

          {IS_DEV_TOOLS_ENABLED && (
            <button
              type="button"
              onClick={() => setDevDrawerOpen(true)}
              className="inline-flex h-[32px] items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3 text-xs font-bold leading-none text-slate-300 transition hover:border-emerald-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
            >
              <Wrench className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              诊断
            </button>
          )}

          <button
            type="button"
            onClick={disconnect}
            className="inline-flex h-[32px] items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3 text-xs font-bold leading-none text-slate-300 transition hover:border-rose-500 hover:text-rose-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            退出
          </button>
        </div>
      </header>

      {/* 重返未结束对局条 / 错误提示 / Toast（绝对定位不挤压主布局） */}
      <div className="pointer-events-none absolute inset-x-0 top-[92px] z-30 flex flex-col items-center gap-2 px-4">
        {resumableRoomId && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-full border-2 border-amber-400 bg-zinc-950/95 px-5 py-1.5 shadow-[0_0_24px_rgba(251,191,36,0.45)]">
            <span className="text-xs font-bold text-amber-200">
              你有一场尚未结束的对局
            </span>
            <button
              type="button"
              onClick={() => resumeGame(resumableRoomId)}
              className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-0.5 text-xs font-black text-slate-950 hover:bg-amber-300"
            >
              <RotateCcw className="h-3 w-3" />
              立即重返
            </button>
          </div>
        )}
        {lastError && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-rose-500/70 bg-rose-950/90 px-4 py-1 text-xs font-bold text-rose-200 shadow-lg backdrop-blur-md">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>{lastError}</span>
          </div>
        )}
        {toastText && (
          <div className="rounded-full border border-rose-400/70 bg-zinc-950/90 px-4 py-1 text-xs font-bold text-rose-200 shadow-xl backdrop-blur-md">
            {toastText}
          </div>
        )}
      </div>

      {/* ============ 中部左右漫画功能按钮列（严格按原图 0.60× 等比缩放，左右中文字体像素完全一致！） ============ */}
      <main className="relative z-20 flex flex-1 items-center justify-between px-7 pb-1">
        {/* 左侧主功能条：原图尺寸 324×119 / 317×97 / 330×96 / 343×112 -> 统一 ×0.60 */}
        <nav className="flex flex-col items-start gap-2.5">
          <button
            type="button"
            disabled={matching}
            onClick={() => {
              sfx.play('button', 0.9);
              startOnboardingReview();
            }}
            title="重温学院入学剧情与新手实战教学"
            className="group relative transition duration-150 hover:translate-x-2 hover:scale-[1.03] disabled:opacity-50"
          >
            <img
              src={LOBBY_UI.btnTutorial}
              alt="入学回顾（新手教程）"
              draggable={false}
              style={{ height: '71px', width: '194px' }}
              className="object-contain drop-shadow-[4px_6px_0_rgba(0,0,0,0.8)]"
            />
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('button', 0.8);
              setActiveModal('rules');
            }}
            className="transition duration-150 hover:translate-x-2 hover:scale-[1.03]"
          >
            <img
              src={LOBBY_UI.btnRules}
              alt="战斗规则"
              draggable={false}
              style={{ height: '58px', width: '190px' }}
              className="object-contain drop-shadow-[4px_6px_0_rgba(0,0,0,0.8)]"
            />
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('button', 0.8);
              openArchivesModal();
            }}
            className="transition duration-150 hover:translate-x-2 hover:scale-[1.03]"
          >
            <img
              src={LOBBY_UI.btnArchives}
              alt="伙伴档案"
              draggable={false}
              style={{ height: '58px', width: '198px' }}
              className="object-contain drop-shadow-[4px_6px_0_rgba(0,0,0,0.8)]"
            />
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('button', 0.8);
              setActiveModal('cards');
            }}
            className="transition duration-150 hover:translate-x-2 hover:scale-[1.03]"
          >
            <img
              src={LOBBY_UI.btnCards}
              alt="雀卡档案"
              draggable={false}
              style={{ height: '67px', width: '206px' }}
              className="object-contain drop-shadow-[4px_6px_0_rgba(0,0,0,0.8)]"
            />
          </button>
        </nav>

        {/* 右侧学院菜单：原图尺寸 255×127 / 242×123 / 248×117 / 249×115 -> 同样统一 ×0.60，字号与左侧 1:1 完全对齐 */}
        <nav className="flex flex-col items-end gap-2.5">
          {[
            { src: LOBBY_UI.btnShop, label: '商城', w: 153, h: 76 },
            { src: LOBBY_UI.btnBag, label: '背包', w: 145, h: 74 },
            { src: LOBBY_UI.btnFriends, label: '好友', w: 149, h: 70 },
            { src: LOBBY_UI.btnEvents, label: '活动', w: 149, h: 69 },
          ].map((item) => {
            const isFriends = item.label === '好友';
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  if (isFriends) {
                    sfx.play('button', 0.8);
                    setActiveModal('friends');
                  } else {
                    showComingSoon(item.label);
                  }
                }}
                className="relative transition duration-150 hover:-translate-x-2 hover:scale-[1.03]"
              >
                <img
                  src={item.src}
                  alt={item.label}
                  draggable={false}
                  style={{ height: `${item.h}px`, width: `${item.w}px` }}
                  className="object-contain drop-shadow-[4px_6px_0_rgba(0,0,0,0.8)]"
                />
                {isFriends && pendingFriendRequests > 0 && (
                  <span className="pointer-events-none absolute -right-1 -top-1 inline-flex min-w-[24px] items-center justify-center rounded-full border-2 border-white bg-gradient-to-r from-[#dc2626] to-amber-400 px-1.5 py-0.5 font-mono text-xs font-black leading-none text-white shadow-[0_0_16px_rgba(245,158,11,0.85)] animate-pulse">
                    {pendingFriendRequests > 99 ? '99+' : pendingFriendRequests}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </main>

      {/* ============ 底部：左下友人赛 | 中央留白完整展示看板娘 | 右下开始游戏·段位赛 ============ */}
      <footer className="relative z-20 flex items-end justify-between gap-4 px-7 pb-4">
        {/* 左下：友人赛 */}
        <button
          type="button"
          onClick={() => {
            sfx.play('button', 0.9);
            setFriendRoomModalOpen(true);
          }}
          className="relative transition duration-150 hover:scale-[1.03] active:scale-95"
        >
          <img
            src={LOBBY_UI.btnFriend}
            alt="友人赛"
            draggable={false}
            className="h-[104px] w-auto object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.85)]"
          />
          {currentFriendRoom && (
            <span
              className="pointer-events-none absolute -top-2 right-2 border-2 border-white bg-gradient-to-r from-[#dc2626] to-amber-400 px-3 py-0.5 text-xs font-black italic text-[#0d0a0d] shadow-[4px_4px_0_rgba(0,0,0,0.9)] animate-pulse"
              style={{ transform: 'skewX(-8deg)' }}
            >
              <span style={{ transform: 'skewX(8deg)' }}>
                房间中 · {currentFriendRoom.code}
              </span>
            </span>
          )}
        </button>

        {/* 右下：原版「开始游戏 · 段位赛」——进入出战角色预选界面！ */}
        <button
          type="button"
          disabled={matching}
          onClick={() => {
            sfx.play('button', 0.95);
            setMatchPrepOpen(true);
          }}
          className="group relative transition duration-150 hover:scale-105 active:scale-95 disabled:opacity-50"
        >
          <img
            src={LOBBY_UI.btnStart}
            alt="开始游戏 段位赛"
            draggable={false}
            className="h-[126px] w-auto object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.9)]"
          />
        </button>
      </footer>

      {/* ============ 段位赛出战角色预选界面（主流 PVP × P5R） ============ */}
      {matchPrepOpen && (
        <MatchPrepOverlay
          heroes={heroes}
          initialHeroId={selectedHeroId}
          disabled={matching}
          onConfirmMatch={(heroId) => {
            selectHero(heroId);
            joinMatch(CommonProto.MatchMode.MATCH_MODE_NORMAL, heroId);
          }}
          onClose={() => setMatchPrepOpen(false)}
        />
      )}

      {/* ============ 段位赛匹配中浮层（P5R 横贯斜切战备条 + 英雄半身突破） ============ */}
      {matching && (
        <div className={`${MENU_SCRIM_MODAL} z-50 overflow-hidden`}>
          <div className="p5-halftone-crimson pointer-events-none absolute inset-0 opacity-60" />

          {/* 背景斜切动感红黑宽带 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-[10%] top-1/2 h-[280px] w-[120%] -translate-y-1/2 -rotate-[4deg] border-y-4 border-white/90 bg-[#0d0a0d]/95 shadow-[0_24px_70px_rgba(0,0,0,0.95)]"
          />

          <div className="relative z-10 flex w-[920px] max-w-[95%] items-center gap-8 px-6 py-4">
            {/* 左侧突破框线的出战英雄半身大立绘 */}
            <div className="relative h-[300px] w-[260px] shrink-0">
              <div
                aria-hidden="true"
                className="absolute inset-x-2 bottom-2 top-8 border-2 border-white bg-gradient-to-br from-[#dc2626] via-[#881337] to-[#0d0a0d] shadow-[8px_8px_0_rgba(0,0,0,0.95)]"
                style={{ transform: 'skewX(-6deg)' }}
              />
              <img
                src={matchingHeroArt.portraitHalf}
                alt={matchingHero?.name ?? '出战伙伴'}
                draggable={false}
                className="relative z-10 h-full w-full -translate-y-3 object-contain object-bottom drop-shadow-[0_14px_24px_rgba(0,0,0,0.9)]"
              />
              <div
                className="absolute -bottom-1 left-4 z-20 border-2 border-white bg-amber-400 px-3.5 py-0.5 text-xs font-black italic text-[#0d0a0d] shadow-[3px_3px_0_rgba(0,0,0,0.95)]"
                style={{ transform: 'skewX(-8deg)' }}
              >
                <span className="inline-block" style={{ transform: 'skewX(8deg)' }}>
                  {matchingHero?.name}
                </span>
              </div>
            </div>

            {/* 右侧高对比 P5R 匹配信息与 4 席位进度块 */}
            <div className="flex flex-1 flex-col gap-4">
              <div>
                <div
                  className="mb-2 inline-flex items-center gap-1.5 border-2 border-white bg-[#dc2626] px-3.5 py-0.5 text-xs font-black italic tracking-[0.2em] text-amber-200 shadow-[3px_3px_0_rgba(0,0,0,0.95)]"
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span className="inline-flex items-center gap-1.5" style={{ transform: 'skewX(8deg)' }}>
                    <Swords className="h-3.5 w-3.5 animate-pulse" />
                    RANKED MATCH
                  </span>
                </div>
                <h3 className="text-4xl font-black italic tracking-wide text-white drop-shadow-[4px_4px_0_#dc2626]">
                  MATCHING...
                </h3>
                <p className="mt-1 text-base font-black text-rose-200">
                  正在搜寻同台雀士（{matchQueueSize} / 4）
                </p>
              </div>

              {/* 4 个倾斜平行四边形入座灯槽 */}
              <div className="flex items-center gap-3">
                {[0, 1, 2, 3].map((slotIdx) => {
                  const filled = slotIdx < matchQueueSize;
                  return (
                    <div
                      key={slotIdx}
                      className={`flex h-[38px] w-[72px] items-center justify-center border-2 font-mono text-sm font-black italic transition-all ${
                        filled
                          ? 'border-white bg-gradient-to-r from-[#dc2626] to-amber-400 text-[#0d0a0d] shadow-[4px_4px_0_rgba(0,0,0,0.95)]'
                          : 'border-white/40 bg-[#1a131a] text-white/40'
                      }`}
                      style={{ transform: 'skewX(-14deg)' }}
                    >
                      <span style={{ transform: 'skewX(14deg)' }}>P{slotIdx + 1}</span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span
                  className="inline-flex items-center gap-2 border border-amber-300/70 bg-[#171117] px-4 py-1.5 font-mono text-sm font-bold text-amber-200 shadow-[4px_4px_0_rgba(0,0,0,0.9)]"
                  style={{ transform: 'skewX(-6deg)' }}
                >
                  <Clock className="h-4 w-4 text-amber-300" />
                  <span style={{ transform: 'skewX(6deg)' }}>
                    已等待 {matchElapsedSec}s ·{' '}
                    {aiFillRemain > 0
                      ? `${aiFillRemain} 秒后陪练补位开局`
                      : '学院陪练正在入座开桌...'}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={cancelMatch}
                  className={`inline-flex h-[46px] items-center gap-1.5 px-7 text-sm italic ${P5_SECONDARY_CTA}`}
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span className="inline-flex items-center gap-1.5" style={{ transform: 'skewX(8deg)' }}>
                    <X className="h-4 w-4" />
                    取消匹配
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============ 伙伴档案 / 角色图鉴弹窗（P5R 黑白红锋锐画框 + 世界观物语 + 看板娘切换） ============ */}
      {activeModal === 'archives' && (() => {
        const codexHero =
          playableHeroes.find((h) => h.heroId === codexHeroId) ?? lobbyHero ?? heroes[0];
        const viewId = codexHero?.heroId ?? 3;
        const viewArt = getHeroArt(viewId);
        const viewLore = getHeroLore(viewId);
        const isCurrentLobbyHero = viewId === (lobbyHero?.heroId ?? lobbyHeroId);

        return (
          <div className={`${MENU_SCRIM_MODAL} z-50`}>
            <div className={`flex h-[660px] w-[1140px] flex-col overflow-hidden ${P5_PANEL_FRAME}`}>
              <div className={`flex shrink-0 items-center justify-between px-6 py-3.5 ${P5_HEADER_STRIP}`}>
                <span className="flex items-center gap-2 text-lg font-black italic text-white">
                  <Sparkles className="h-5 w-5 text-amber-200" />
                  伙伴档案 · 角色图鉴
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-zinc-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-12 gap-6 p-5">
                {/* 左侧固定尺寸立绘与 4 英雄浏览栏 */}
                <div className="col-span-5 flex flex-col justify-between">
                  <div className="relative flex h-[400px] w-full items-end justify-center overflow-hidden rounded-2xl border border-zinc-800/80 bg-gradient-to-b from-rose-950/35 to-zinc-900/70 p-2">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-4 top-2 font-serif text-[128px] font-black leading-none text-white/10 select-none"
                    >
                      {viewLore.watermarkChar}
                    </span>
                    <img
                      src={viewArt.portraitHalf}
                      alt={codexHero?.name ?? viewLore.name}
                      className="relative z-10 h-full w-full object-contain object-bottom drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)]"
                    />
                  </div>
                  <div className="grid h-[108px] w-full grid-cols-4 gap-2.5 pt-3">
                    {playableHeroes.map((h) => {
                      const art = getHeroArt(h.heroId);
                      const isViewing = h.heroId === viewId;
                      const isLobby = h.heroId === (lobbyHero?.heroId ?? lobbyHeroId);
                      return (
                        <button
                          key={h.heroId}
                          type="button"
                          onClick={() => {
                            sfx.play('click', 0.75);
                            setCodexHeroId(h.heroId);
                          }}
                          className={`relative flex h-full flex-col items-center justify-center gap-1 rounded-xl border-2 p-1.5 transition ${
                            isViewing
                              ? 'border-amber-400 bg-rose-500/20 text-white'
                              : 'border-zinc-800 bg-zinc-900/90 text-slate-300 hover:border-rose-500/60'
                          }`}
                        >
                          {isLobby && (
                            <span className="absolute -right-1 -top-1.5 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black leading-none text-[#0d0a0d] shadow">
                              看板
                            </span>
                          )}
                          <img
                            src={art.avatar}
                            alt={h.name}
                            className="h-14 w-14 shrink-0 rounded-full object-cover"
                          />
                          <span className="text-sm font-black">{h.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 右侧角色详情：标题 + 看板娘切换 + 世界观物语 + 技能列表 */}
                <div className="col-span-7 flex min-h-0 flex-col">
                  <div className="shrink-0 space-y-2 border-b border-zinc-800 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h4 className="text-3xl font-black text-white">{codexHero?.name ?? viewLore.name}</h4>
                        <span className="rounded-full border border-rose-500/50 bg-rose-500/15 px-3 py-0.5 text-xs font-bold text-rose-300">
                          {viewLore.academyTag}
                        </span>
                        <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                          {viewLore.archetype}
                        </span>
                      </div>

                      {isCurrentLobbyHero ? (
                        <span className="inline-flex h-[38px] items-center gap-1.5 rounded-full border-2 border-amber-300/80 bg-gradient-to-r from-rose-600/40 to-amber-500/30 px-4 text-xs font-black text-amber-200">
                          <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                          当前大厅看板娘
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            sfx.play('click', 0.8);
                            setLobbyHero(viewId);
                            showToast(`已将【${codexHero?.name ?? viewLore.name}】设为大厅看板娘`);
                          }}
                          className={`inline-flex h-[38px] items-center gap-1.5 px-4 text-xs italic ${P5_SECONDARY_CTA}`}
                          style={{ transform: 'skewX(-6deg)' }}
                        >
                          <span className="inline-flex items-center gap-1" style={{ transform: 'skewX(6deg)' }}>
                            <Star className="h-3.5 w-3.5 text-amber-300" />
                            设为大厅看板娘
                          </span>
                        </button>
                      )}
                    </div>

                    {codexHero && (
                      <div className="flex flex-wrap items-center gap-3 font-mono text-xs font-bold text-amber-300">
                        <span>基础血量 {formatX10(codexHero.hpMaxX10)}</span>
                        <span>·</span>
                        <span>
                          初始<GlossaryTerm term="雀灵">雀灵</GlossaryTerm> {codexHero.apInit} · 上限 {codexHero.apMax}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-sans text-slate-300">
                          难度
                          <span className="inline-flex items-center gap-0.5">
                            {Array.from({ length: 4 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`h-3 w-3 ${
                                  i < viewLore.difficulty
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-zinc-700'
                                }`}
                              />
                            ))}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1">
                    {/* 架空世界观角色物语 */}
                    <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-rose-950/35 via-zinc-900/95 to-zinc-950/95 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black tracking-wide text-amber-300">
                          <Sparkles className="h-3.5 w-3.5" />
                          角色物语
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-950/90 px-2.5 py-0.5 text-xs font-bold text-rose-200">
                          <MapPin className="h-3 w-3 text-rose-400" />
                          出身地：{viewLore.homeland}
                        </span>
                      </div>
                      <p className="mt-2 border-l-2 border-amber-400/70 pl-3 text-sm font-bold italic text-amber-100">
                        {viewLore.quote}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-slate-200">
                        {viewLore.story}
                      </p>
                    </div>

                    {/* 专属技能列表 */}
                    {codexHero?.skills.map((sk) => {
                      const iconUrl = getHeroSkillIcon(sk.skillId, true);
                      const skillBadge = sk.passive
                        ? '被动'
                        : sk.skillId === 1303
                          ? '主动 · 6 HP'
                          : sk.apCost > 0
                            ? `主动 · ${sk.apCost} AP`
                            : '主动';
                      return (
                        <div
                          key={sk.skillId}
                          className="flex min-h-[96px] items-start gap-3.5 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3.5"
                        >
                          {iconUrl && (
                            <img
                              src={iconUrl}
                              alt={sk.name}
                              className="h-14 w-14 shrink-0 rounded-xl border-2 border-[#d4a55a]/55 bg-[#0f0b0e] object-contain p-1 shadow-[3px_3px_0_rgba(0,0,0,0.85)]"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-base font-black text-white">{sk.name}</span>
                              <span
                                className={`rounded px-2 py-0.5 text-xs font-bold ${
                                  sk.passive
                                    ? 'bg-zinc-800 text-slate-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {skillBadge}
                              </span>
                            </div>
                            <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                              <GlossaryText text={sk.desc} excludeTerms={[sk.name]} />
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============ 雀卡档案弹窗（图鉴 + 详尽规则与词条双标签页） ============ */}
      {activeModal === 'cards' && (() => {
        const filteredCards =
          codexSchoolFilter === 'all'
            ? serverCards
            : serverCards.filter((c) => resolveSchoolKey(c.category, c.id) === codexSchoolFilter);
        const zoomedCard =
          zoomedCodexCardId !== null ? serverCards.find((c) => c.id === zoomedCodexCardId) ?? null : null;
        const zoomedNote = zoomedCard ? CARD_EXTRA_NOTES[zoomedCard.id] : undefined;
        const zoomedSchoolTheme = zoomedCard
          ? SCHOOL_CARD_THEMES[resolveSchoolKey(zoomedCard.category, zoomedCard.id)]
          : null;

        return (
          <div className={`${MENU_SCRIM_MODAL} z-50`}>
            <div className={`flex h-[660px] w-[1180px] max-w-[96%] flex-col overflow-hidden ${P5_PANEL_FRAME}`}>
              {/* 顶部标题 + 图例 */}
              <div className={`flex shrink-0 flex-wrap items-center justify-between gap-2 px-6 py-3.5 ${P5_HEADER_STRIP}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-lg font-black italic text-white">
                    雀卡档案（共 {serverCards.length} 张）
                  </span>
                  <div className="flex items-center gap-1.5 rounded-full border border-white/30 bg-black/40 p-1">
                    <button
                      type="button"
                      onClick={() => setCodexCardsTab('gallery')}
                      className={`rounded-full px-3.5 py-1 text-xs font-black transition ${
                        codexCardsTab === 'gallery'
                          ? 'bg-amber-400 text-[#0d0a0d]'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      全 20 张雀卡图鉴
                    </button>
                    <button
                      type="button"
                      onClick={() => setCodexCardsTab('rules')}
                      className={`rounded-full px-3.5 py-1 text-xs font-black transition ${
                        codexCardsTab === 'rules'
                          ? 'bg-amber-400 text-[#0d0a0d]'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      雀卡规则与词条详解
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setZoomedCodexCardId(null);
                    setActiveModal(null);
                  }}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-black/40 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {codexCardsTab === 'gallery' ? (
                <>
                  {/* 流派筛选栏 + 图例 */}
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950/80 px-5 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCodexSchoolFilter('all')}
                        className={`rounded-full border px-4 py-1.5 text-sm font-black transition ${
                          codexSchoolFilter === 'all'
                            ? 'border-amber-300 bg-amber-500/20 text-amber-100'
                            : 'border-zinc-700 bg-zinc-900 text-slate-400 hover:border-zinc-500 hover:text-white'
                        }`}
                      >
                        全部 ({serverCards.length})
                      </button>
                      {SCHOOL_ORDER.map((schoolKey) => {
                        const theme = SCHOOL_CARD_THEMES[schoolKey];
                        const count = serverCards.filter((c) => resolveSchoolKey(c.category, c.id) === schoolKey).length;
                        const active = codexSchoolFilter === schoolKey;
                        return (
                          <button
                            key={schoolKey}
                            type="button"
                            onClick={() => setCodexSchoolFilter(schoolKey)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-black transition ${
                              active
                                ? theme.chipActiveClass
                                : 'border-zinc-700 bg-zinc-900 text-slate-400 hover:border-zinc-500 hover:text-white'
                            }`}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: theme.accentColor }}
                            />
                            {theme.label} ({count})
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 rounded-full border border-zinc-700/80 bg-zinc-900/90 px-3 py-1 text-[11px] font-bold text-slate-200">
                      <span className="inline-flex items-center gap-1">
                        <Crosshair className="h-3 w-3 text-rose-300" />
                        AP 消耗
                      </span>
                      <span className="text-zinc-600">|</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-amber-300" />
                        <Zap className="h-3 w-3 fill-amber-300 text-amber-300" /> 即时
                      </span>
                      <span className="text-zinc-600">|</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-sky-300" /> N 持续回合
                      </span>
                      <span className="text-zinc-600">|</span>
                      <span className="text-slate-400">点击卡牌查看详情</span>
                    </div>
                  </div>

                  {/* 统一规范卡面网格 */}
                  <div className="grid flex-1 grid-cols-4 place-items-center content-start gap-4 overflow-y-auto p-5">
                    {filteredCards.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          sfx.play('click', 0.65);
                          setZoomedCodexCardId(c.id);
                        }}
                        className="rounded-[12px] transition-transform duration-200 hover:-translate-y-1.5 hover:scale-[1.03] focus:outline-none"
                      >
                        <SkillCardView card={c} cardId={c.id} size="md" />
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex-1 space-y-5 overflow-y-auto p-5">
                  <div className="grid grid-cols-3 gap-3.5">
                    {CARD_SYSTEM_RULES.map((rule) => (
                      <div
                        key={rule.title}
                        className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-4 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-white">{rule.title}</span>
                          <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                            {rule.badge}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-300">
                          <GlossaryText text={rule.desc} />
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-4 space-y-2.5">
                    <h4 className="text-sm font-black text-amber-300">五大流派定位</h4>
                    <div className="grid grid-cols-5 gap-3 text-xs">
                      {[
                        { name: '谋系', color: 'text-violet-300', desc: '换牌、重开、控牌山，主动重塑手牌结构。' },
                        { name: '战系', color: 'text-rose-300', desc: '禁锢、验牌、增伤，强力打压对手节奏。' },
                        { name: '御系', color: 'text-sky-300', desc: '净化、保镖、护盾与移伤，稳健化解危机。' },
                        { name: '运系', color: 'text-amber-300', desc: '金身免伤、弃牌回购与额外摸切，抢占先机。' },
                        { name: '生系', color: 'text-emerald-300', desc: '多维度回血、愈生与绝境翻盘，拉满续航。' },
                      ].map((cat) => (
                        <div key={cat.name} className="rounded-xl border border-zinc-700/80 bg-zinc-950/90 p-3">
                          <div className={`font-black ${cat.color}`}>{cat.name}</div>
                          <p className="mt-1 leading-relaxed text-slate-300">
                            <GlossaryText text={cat.desc} />
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-emerald-300">关联状态词条速查</h4>
                      <span className="text-xs text-slate-400">红色标记为负面状态</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      {STATUS_CODEX_LIST.map((st) => (
                        <div
                          key={st.name}
                          className={`rounded-xl border p-2.5 text-xs ${
                            st.isPurifiableNegative
                              ? 'border-rose-400/50 bg-rose-950/30'
                              : 'border-zinc-700/80 bg-zinc-950/90'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-black text-white">
                              <GlossaryTerm term={st.name}>{st.name}</GlossaryTerm>
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                st.isPurifiableNegative
                                  ? 'bg-rose-500/25 text-rose-200'
                                  : st.visibilityNote === '暗置'
                                    ? 'bg-amber-500/20 text-amber-200'
                                    : 'bg-sky-500/20 text-sky-200'
                              }`}
                            >
                              {st.isPurifiableNegative ? '负面' : st.visibilityNote}
                            </span>
                          </div>
                          <p className="mt-1 leading-relaxed text-slate-300">
                            <GlossaryText text={st.desc} excludeTerms={[st.name]} />
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 点击放大检视浮层（双栏卡面 + 完整数值与实战提示） */}
            {zoomedCard && (
              <div
                className="absolute inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
                onClick={() => setZoomedCodexCardId(null)}
              >
                <div
                  className="relative flex w-[720px] max-w-[95%] items-stretch gap-6 rounded-2xl border-2 border-amber-300/75 bg-slate-950/95 p-6 shadow-[0_28px_80px_rgba(0,0,0,0.95)]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setZoomedCodexCardId(null)}
                    className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>

                  <div className="flex shrink-0 items-center justify-center">
                    <SkillCardView card={zoomedCard} cardId={zoomedCard.id} size="lg" />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between pr-6">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-2xl font-black text-white">{zoomedCard.name}</h4>
                        {zoomedSchoolTheme && (
                          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-black ${zoomedSchoolTheme.chipActiveClass}`}>
                            {zoomedSchoolTheme.label}系
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2">
                          <div className="text-slate-400">
                            <GlossaryTerm term="雀灵">雀灵</GlossaryTerm>消耗
                          </div>
                          <div className="mt-0.5 font-mono text-sm font-black text-amber-300">
                            {zoomedCard.apCost} <GlossaryTerm term="AP">AP</GlossaryTerm>
                          </div>
                        </div>
                        <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2">
                          <div className="text-slate-400">施放时机</div>
                          <div className="mt-0.5 text-sm font-black text-white">
                            <GlossaryTerm term="技能阶段">技能阶段</GlossaryTerm>
                          </div>
                        </div>
                        <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2">
                          <div className="text-slate-400">持续时间</div>
                          <div className="mt-0.5 text-sm font-black text-emerald-300">
                            {zoomedCard.duration > 0 ? (
                              `持续 ${zoomedCard.duration} 回合`
                            ) : zoomedCard.trigger === 5 ? (
                              <GlossaryText text="下次摸牌触发" />
                            ) : (
                              '即时生效'
                            )}
                          </div>
                        </div>
                        <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2">
                          <div className="text-slate-400">可见性</div>
                          <div
                            className={`mt-0.5 text-sm font-black ${
                              zoomedNote?.visibility === '暗置触发'
                                ? 'text-amber-200'
                                : 'text-sky-200'
                            }`}
                          >
                            <GlossaryText text={zoomedNote?.visibility ?? '公开生效'} />
                          </div>
                        </div>
                        <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2">
                          <div className="text-slate-400">
                            <GlossaryTerm term="牌山">牌山</GlossaryTerm>前提
                          </div>
                          <div className="mt-0.5 text-sm font-black text-slate-100">
                            {zoomedCard.minWall > 0 ? (
                              <GlossaryText text={`牌山 ≥ ${zoomedCard.minWall}`} />
                            ) : (
                              <GlossaryText text="无牌山限制" />
                            )}
                          </div>
                        </div>
                        <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2">
                          <div className="text-slate-400">冷却周期</div>
                          <div className="mt-0.5 text-sm font-black text-slate-100">
                            用后冷却 3 轮归还卡池
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-3 text-xs leading-relaxed text-slate-200">
                        <div className="mb-1 font-black text-amber-200">效果说明</div>
                        <GlossaryText text={zoomedCard.fullEffectDesc ?? zoomedCard.effectDesc} />
                      </div>

                      {zoomedNote && (
                        <div className="rounded-xl border border-amber-400/35 bg-amber-950/30 p-3 text-xs leading-relaxed text-amber-100">
                          <span className="font-black text-amber-300">实战提示：</span>
                          <GlossaryText text={zoomedNote.tip} />
                        </div>
                      )}
                    </div>

                    <div className="pt-3 text-right text-[11px] text-slate-400">
                      点击外部空白处关闭详情
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ============ 个人主页弹窗（战绩、大牌番种与自定义头像） ============ */}
      {activeModal === 'profile' && (
        <PersonalProfileModal
          onClose={() => setActiveModal(null)}
          onOpenAccount={() => setActiveModal('account')}
        />
      )}

      {/* ============ 战斗规则弹窗（玩家视角交互手册，严格固定 880×620px） ============ */}
      {activeModal === 'rules' && <BattleRulesModal onClose={() => setActiveModal(null)} />}

      {/* ============ 账号中心弹窗（游客升级绑定 / 改昵称） ============ */}
      {activeModal === 'account' && <AccountModal onClose={() => setActiveModal(null)} />}

      {/* ============ 好友弹窗（纯好友关系与在线状态，无聊天） ============ */}
      {activeModal === 'friends' && (
        <FriendsModal
          onClose={() => setActiveModal(null)}
          onOpenFriendRoom={() => {
            setActiveModal(null);
            setFriendRoomModalOpen(true);
          }}
        />
      )}

      {/* ============ 友人赛房间弹窗 ============ */}
      {friendRoomModalOpen && (
        <FriendRoomModal
          onClose={() => setFriendRoomModalOpen(false)}
          onOpenFriends={() => {
            setFriendRoomModalOpen(false);
            setActiveModal('friends');
          }}
        />
      )}

      {/* ============ 友人赛邀请浮窗 ============ */}
      <FriendInvitePopup />

      {/* ============ 学院公告弹窗 ============ */}
      {announcementOpen && onCloseAnnouncement && (
        <AnnouncementModal onClose={onCloseAnnouncement} />
      )}
    </div>
    </StageViewport>
  );
}
