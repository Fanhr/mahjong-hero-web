import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import {
  CommonProto,
  formatX10,
  GameActionProto,
  GameStateProto,
  LoginProto,
  MatchProto,
  meldTypeName,
  MsgId,
  RoomProto,
  type AssetsManifest,
  type ConfigSyncReport,
  type ServerCardRow,
  type ServerPacket,
} from '@mahjong-web/shared';
import type {
  CoinBurstVfxEvent,
  MeldBurstVfxEvent,
  SeatBubbleEvent,
  SkillImpactVfxEvent,
  SkillNoticePopupEvent,
} from '../battle/BattleVfxLayer.js';
import type { ActiveCutIn } from '../battle/CutInBanner.js';
import type { ActiveWinVideoEvent } from '../battle/FullScreenWinVideo.js';
import type { SeatHpPulse, WinDamageAnimEvent } from '../battle/WinDamageOverlay.js';
import { shouldPlayGreatWinVideo } from '../battle/winVideoRule.js';
import { getHeroWinVideoUrl, type CutInEventKind } from '../assets/assetMap.js';
import {
  areAssetsPreloaded,
  getBattleCommonPreloadUrls,
  getHeroBattlePreloadUrls,
  getHeroEmotePreloadUrls,
  getTutorialPreloadUrls,
  prefetchHeroWinVideos,
  preloadAssets,
} from '../assets/assetPreloader.js';
import {
  getCoreSfxUrls,
  getHeroAudioUrls,
  getPrimaryBattleBgmUrls,
  sfx,
} from '../audio/sfxManager.js';
import { assetUrl, CONFIGURED_WS_URL } from '../config/env.js';
import {
  isValidPlayableHeroId,
  loadSavedLobbyHeroId,
  saveLobbyHeroId,
} from '../data/heroLore.js';
import {
  apiCompleteOnboarding,
  apiGuestLogin,
  apiIssueWsTicket,
  apiLogin,
  apiLogout,
  apiMarkAvatarsSeen,
  apiRefresh,
  apiRegister,
  apiResolveNicknames,
  apiUpdateAvatar,
  apiUpdateNickname,
  apiUpgradeGuest,
  type AuthProfile,
} from '../net/authClient.js';
import {
  apiGetOnlineCount,
  apiSocialHeartbeat,
  type FriendInviteItem,
  type FriendRoomSnapshot,
  type SocialScreen,
} from '../net/socialClient.js';
import type { ClockSyncSnapshot } from '../net/ClockSync.js';
import { SessionClient, type FrameTraceEntry } from '../net/SessionClient.js';
import type { TransportState } from '../net/WsTransport.js';

export type AppScreen = 'login' | 'onboarding' | 'lobby' | 'room' | 'battle';

export interface BattleLogEntry {
  id: number;
  at: string;
  tone: 'info' | 'win' | 'damage' | 'skill' | 'meld' | 'warn';
  text: string;
}

export interface EmoteBubble {
  seat: number;
  emoteId: number;
  expiresAt: number;
}

export interface DiscardAnimEvent {
  id: number;
  seat: number;
  tile: CommonProto.Tile;
  discardIndex: number;
}

const SESSION_STORAGE_KEY = 'mahjong_web_session_v1';

interface SavedSession {
  wsUrl: string;
  account: string;
}

function loadSavedSession(): SavedSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if (typeof parsed.wsUrl === 'string' && typeof parsed.account === 'string' && parsed.account) {
      return { wsUrl: parsed.wsUrl, account: parsed.account };
    }
    return null;
  } catch {
    return null;
  }
}

function saveSession(wsUrl: string, account: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ wsUrl, account }));
  } catch {
    // ignore storage quota errors
  }
}

function clearSavedSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function friendlyErrorCode(code: CommonProto.ErrorCode): string {
  switch (code) {
    case CommonProto.ErrorCode.ERR_NOT_ENOUGH_AP:
      return '雀灵不足';
    case CommonProto.ErrorCode.ERR_SAFE_TILE_CONFLICT:
      return '目标手牌受保护，无法选中';
    case CommonProto.ErrorCode.ERR_SAFE_TILE_LIMIT:
      return '最多只能标记 4 张安全牌';
    case CommonProto.ErrorCode.ERR_SAFE_TILE_NOT_ALLOWED:
      return '当前无法调整安全牌';
    case CommonProto.ErrorCode.ERR_CONDITION_NOT_MET:
      return '暂不满足使用条件';
    case CommonProto.ErrorCode.ERR_NOT_YOUR_TURN:
      return '当前未轮到你行动';
    case CommonProto.ErrorCode.ERR_INVALID_PHASE:
    case CommonProto.ErrorCode.ERR_INVALID_ACTION:
      return '当前操作无效';
    case CommonProto.ErrorCode.ERR_WALL_NOT_ENOUGH:
      return '牌山余牌不足';
    case CommonProto.ErrorCode.ERR_TARGET_INVALID:
      return '请选择有效的目标';
    case CommonProto.ErrorCode.ERR_STATUS_NOT_FOUND:
      return '当前没有可移除的状态';
    case CommonProto.ErrorCode.ERR_HAND_LOCKED:
      return '手牌已锁定，暂不可操作';
    case CommonProto.ErrorCode.ERR_AUTH_FAILED:
      return '账号验证未通过，请重新登录';
    default:
      return '操作暂不可用';
  }
}

export function friendlyKickReason(reason: LoginProto.KickNotify_Reason): string {
  switch (reason) {
    case LoginProto.KickNotify_Reason.KICK_DUPLICATE_LOGIN:
      return '账号已在其他设备登录';
    case LoginProto.KickNotify_Reason.KICK_SERVER_SHUTDOWN:
      return '服务器正在维护';
    case LoginProto.KickNotify_Reason.KICK_HEARTBEAT_TIMEOUT:
      return '连接超时';
    case LoginProto.KickNotify_Reason.KICK_ROOM_DISSOLVED:
      return '对局已结束';
    default:
      return '连接已断开';
  }
}

function getDefaultWsUrl(): string {
  if (CONFIGURED_WS_URL) return CONFIGURED_WS_URL;
  const saved = loadSavedSession();
  if (saved?.wsUrl) return saved.wsUrl;
  if (typeof window === 'undefined') return 'ws://127.0.0.1:9528/ws';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  // Vite dev (5173) / preview (4173) 直连本机 9528 网关；生产经 Caddy 同源反代 /ws
  if (window.location.port === '5173' || window.location.port === '4173') {
    const host = window.location.hostname || '127.0.0.1';
    return `${proto}//${host}:9528/ws`;
  }
  return `${proto}//${window.location.host}/ws`;
}

export interface BattlePreloadState {
  active: boolean;
  ready: boolean;
  loaded: number;
  total: number;
  label: string;
}

export interface GameStoreState {
  // Navigation & dev drawer
  screen: AppScreen;
  devDrawerOpen: boolean;
  onboardingMode: 'mandatory' | 'review';
  onboardingPhase: 'intro' | 'graduation';
  inOnboardingFlow: boolean;

  // Connection & auth
  wsUrl: string;
  transportState: TransportState;
  clock: ClockSyncSnapshot;
  playerId: string | null;
  account: LoginProto.AccountInfo | null;
  accessToken: string | null;
  authProfile: AuthProfile | null;
  authBusy: boolean;
  heroes: LoginProto.HeroConfig[];
  resumableRoomId: string;
  lastError: string | null;
  lastKick: LoginProto.KickNotify | null;
  autoReconnecting: boolean;
  traces: FrameTraceEntry[];

  // Static config & asset manifest
  configReport: ConfigSyncReport | null;
  serverCards: ServerCardRow[];
  assetsManifest: AssetsManifest | null;

  // Lobby & Room state
  lobbyHeroId: number;
  selectedHeroId: number;
  matching: boolean;
  matchQueueSize: number;
  matchStartedAt: number | null;
  matchMode: CommonProto.MatchMode;
  matchFound: MatchProto.MatchFoundNotify | null;
  roomState: RoomProto.RoomStateNotify | null;
  seatNicknames: Record<number, string>;

  // Social & Friend Room state
  onlineCount: number | null;
  unseenAvatarCount: number;
  pendingFriendRequests: number;
  pendingFriendInvites: FriendInviteItem[];
  currentFriendRoom: FriendRoomSnapshot | null;
  friendRoomModalOpen: boolean;

  // Authoritative Battle state
  gameStart: RoomProto.GameStartNotify | null;
  stateSync: GameStateProto.StateSync | null;
  lastStateVersion: bigint;
  lastActionAck: GameStateProto.ActionAck | null;
  tributeReveal: GameStateProto.TributeRevealNotify | null;
  inspectResult: GameStateProto.InspectHandResult | null;
  settleDetail: GameStateProto.SettleDetail | null;
  gameOver: GameStateProto.GameOverEvent | null;
  bannerText: string | null;
  statusNotice: { id: number; title: string; subtitle: string; isSelf: boolean } | null;
  activeCutIns: ActiveCutIn[];
  activeDiscardAnim: DiscardAnimEvent | null;
  activeWinDamage: WinDamageAnimEvent | null;
  activeWinVideo: ActiveWinVideoEvent | null;
  settleBlockedByVideo: boolean;
  activeCoinBursts: CoinBurstVfxEvent[];
  activeSkillImpacts: SkillImpactVfxEvent[];
  activeMeldBursts: MeldBurstVfxEvent[];
  activeSkillNotice: SkillNoticePopupEvent | null;
  activeSeatBubbles: SeatBubbleEvent[];
  drawGameTransitionActive: boolean;
  drawGameVideoIndex: number;
  seatHpPulses: Record<number, SeatHpPulse>;
  lastDrawnTileId: number | null;
  battleLogs: BattleLogEntry[];
  emoteBubbles: EmoteBubble[];
  battlePreload: BattlePreloadState;

  // UI/System actions
  setScreen: (screen: AppScreen) => void;
  setDevDrawerOpen: (open: boolean) => void;
  setWsUrl: (url: string) => void;
  clearError: () => void;
  clearTraces: () => void;
  previewEndgameRiver: () => void;
  previewFullMelds: () => void;
  previewWinDamage: () => void;
  previewReserveSwap: () => void;
  previewGreatWinVideo: () => void;
  previewBattleVfx: () => void;
  completeWinVideo: (videoId: number) => void;
  setStaticData: (
    configReport: ConfigSyncReport | null,
    serverCards: ServerCardRow[],
    assetsManifest: AssetsManifest | null,
  ) => void;

  // Network & Auth actions
  connect: (ticket?: string) => Promise<boolean>;
  disconnect: () => void;
  loginWithAutoConnect: (account: string, isNewAccount: boolean) => Promise<void>;
  authGuestLogin: () => Promise<void>;
  authRegister: (username: string, password: string, nickname?: string) => Promise<void>;
  authLogin: (username: string, password: string) => Promise<void>;
  authUpgradeGuest: (username: string, password: string, nickname?: string) => Promise<string | null>;
  authUpdateNickname: (nickname: string) => Promise<string | null>;
  authUpdateAvatar: (avatarId: string) => Promise<string | null>;
  authMarkAvatarsSeen: (avatarIds?: string[]) => Promise<void>;
  resumeGame: (roomId?: string) => void;
  tryAutoReconnectOnBoot: () => Promise<void>;
  ping: () => void;
  remainingMs: (deadlineMs: bigint) => number | null;

  // Lobby & Room actions
  setLobbyHero: (heroId: number) => void;
  selectHero: (heroId: number) => void;
  joinMatch: (mode: CommonProto.MatchMode, heroId?: number, friendRoomCode?: string) => void;
  cancelMatch: () => void;
  sendReady: (ready?: boolean) => void;
  returnToLobby: () => void;
  abandonTutorialToLobby: () => void;
  startOnboardingReview: () => void;
  exitOnboardingReview: () => void;
  authCompleteOnboarding: () => Promise<void>;

  // Social & Friend Room actions
  syncSocialHeartbeat: () => Promise<void>;
  setFriendRoomModalOpen: (open: boolean) => void;
  setCurrentFriendRoom: (room: FriendRoomSnapshot | null) => void;
  dismissLocalInvite: (inviteId: string) => void;

  // 12 In-Game ClientAction senders
  chooseDrawCard: (chosen: CommonProto.CardId, replaceTarget?: CommonProto.CardId) => void;
  redrawCard: () => void;
  playSkillCard: (cardId: CommonProto.CardId, params?: Partial<GameActionProto.SkillParams>) => void;
  playHeroSkill: (heroSkillId: number, params?: Partial<GameActionProto.SkillParams>) => void;
  endSkillPhase: (opts?: { silent?: boolean; autoSkipNotice?: string }) => void;
  declareTsumo: (declare: boolean) => void;
  setSafeTiles: (safeTileIds: number[]) => void;
  discardTile: (tileId: number) => void;
  respondMeld: (type: GameActionProto.RespondMeldAction_RespondType, useTileIds?: number[]) => void;
  selfKan: (kanType: CommonProto.MeldType, tileIds: number[]) => void;
  tributeOffer: (tileId: number) => void;
  tributeDecide: (swap: boolean, offeredTileId?: number, myTileId?: number) => void;
  skillTargetResponse: (payload: Partial<GameActionProto.SkillTargetResponseAction>) => void;
  sendEmote: (emoteId: number) => void;
  dismissInspectResult: () => void;
}

let clientSingleton: SessionClient | null = null;
let battleLogSeq = 1;
let statusNoticeSeq = 1;
let statusNoticeTimer: ReturnType<typeof setTimeout> | null = null;
let cutInSeq = 1;
let cutInTimer: ReturnType<typeof setTimeout> | null = null;
let discardAnimSeq = 1;
let discardAnimTimer: ReturnType<typeof setTimeout> | null = null;
let winDamageSeq = 1;
let winDamageTimer: ReturnType<typeof setTimeout> | null = null;
let winDamageImpactTimers: Array<ReturnType<typeof setTimeout>> = [];
let winVideoSeq = 1;
let winVideoStartTimer: ReturnType<typeof setTimeout> | null = null;
let settleUnblockTimer: ReturnType<typeof setTimeout> | null = null;
let pendingAfterWinVideo: (() => void) | null = null;
let lastGreatWinAt = 0;
let vfxSeq = 1;
let skillNoticeTimer: ReturnType<typeof setTimeout> | null = null;
let drawTransitionTimer: ReturnType<typeof setTimeout> | null = null;
const vfxCleanupTimers = new Set<ReturnType<typeof setTimeout>>();
let battleSfxTimers = new Set<ReturnType<typeof setTimeout>>();
let battlePreloadSeq = 0;
let leftBattleToLobby = false;
const attemptedNicknameLookupIds = new Set<string>();
let hpPulseSeq = 1;
const recentWinDamageAt = new Map<number, number>();

function isRawPlayerId(value?: string | null): boolean {
  return Boolean(value && /^u_[a-z0-9]+$/i.test(value.trim()));
}
let pendingLoginAccount = '';
let triedAutoRegisterFallback = false;
let pendingMatchAfterLogin: { heroId: number; mode: CommonProto.MatchMode; friendRoomCode?: string } | null = null;
let lastLaunchedFriendToken = '';
const dismissedInviteIds = new Set<string>();

function nowClockStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
    d.getSeconds(),
  ).padStart(2, '0')}`;
}

export const useGameStore = create<GameStoreState>()(
  subscribeWithSelector((set, get) => {
    const pushLog = (tone: BattleLogEntry['tone'], text: string, showBanner = false) => {
      const entry: BattleLogEntry = {
        id: battleLogSeq++,
        at: nowClockStr(),
        tone,
        text,
      };
      set((s) => ({
        battleLogs: [entry, ...s.battleLogs].slice(0, 100),
        bannerText: showBanner ? text : s.bannerText,
      }));
    };

    const ensureClient = (): SessionClient => {
      if (clientSingleton) return clientSingleton;
      clientSingleton = new SessionClient({
        onTransportState: (transportState) => set({ transportState }),
        onClockSync: (clock) => set({ clock }),
        onTrace: (entry) =>
          set((s) => ({
            traces: [entry, ...s.traces].slice(0, 120),
          })),
        onDisconnected: () => {
          set({ transportState: 'disconnected', matching: false, matchStartedAt: null });
        },
        onPacket: (packet: ServerPacket) => {
          handleServerPacket(packet);
        },
      });
      return clientSingleton;
    };

    const startBattlePreload = (
      heroIds: number[],
      isTutorial: boolean,
      opts: { sendReadyRoomId?: string; timeoutMs: number },
    ) => {
      const targetHeroes = Array.from(
        new Set([...(heroIds.length > 0 ? heroIds : [1, 2, 3, 4]), 5]),
      );
      const urls = [
        ...getBattleCommonPreloadUrls(),
        ...getHeroBattlePreloadUrls(targetHeroes),
        ...getPrimaryBattleBgmUrls(),
        ...getHeroEmotePreloadUrls(targetHeroes),
        ...(isTutorial ? getTutorialPreloadUrls() : []),
      ];
      const warmBattleAudio = () => {
        sfx.warmDecodeAudioUrls([
          ...getCoreSfxUrls(),
          ...targetHeroes.flatMap((id) => getHeroAudioUrls(id)),
        ]);
      };
      if (areAssetsPreloaded(urls)) {
        battlePreloadSeq++;
        warmBattleAudio();
        set({
          battlePreload: {
            active: false,
            ready: true,
            loaded: urls.length,
            total: urls.length,
            label: '资源已就绪',
          },
        });
        if (opts.sendReadyRoomId) {
          ensureClient().ready(true);
        }
        return;
      }

      const seq = ++battlePreloadSeq;
      const label = isTutorial
        ? '正在加载对局牌面与雀卡素材...'
        : '正在加载对局牌面与角色语音...';
      set({
        battlePreload: {
          active: true,
          ready: false,
          loaded: 0,
          total: urls.length,
          label,
        },
      });
      void preloadAssets(urls, {
        concurrency: 8,
        timeoutMs: opts.timeoutMs,
        onProgress: (p) => {
          if (seq !== battlePreloadSeq) return;
          set({
            battlePreload: {
              active: !p.done,
              ready: p.done,
              loaded: p.loaded,
              total: p.total,
              label: p.done ? '资源已就绪' : label,
            },
          });
        },
      }).then((p) => {
        if (seq !== battlePreloadSeq) return;
        warmBattleAudio();
        set({
          battlePreload: {
            active: false,
            ready: true,
            loaded: p.loaded,
            total: p.total,
            label: '资源已就绪',
          },
        });
        if (
          opts.sendReadyRoomId &&
          get().screen === 'room' &&
          (get().matchFound?.roomId === opts.sendReadyRoomId ||
            get().roomState?.roomId === opts.sendReadyRoomId)
        ) {
          ensureClient().ready(true);
        }
      });
    };

    const handleServerPacket = (packet: ServerPacket) => {
      switch (packet.msgId) {
        case MsgId.S_LOGIN_RESP: {
          const resp = packet.body;
          if (resp.code === CommonProto.ErrorCode.ERR_OK) {
            triedAutoRegisterFallback = false;
            const acct = resp.account ?? null;
            const preferredHero = acct && acct.lastHero >= 1 && acct.lastHero <= 4 ? acct.lastHero : 3;
            const savedLobbyHero = loadSavedLobbyHeroId();
            saveSession(get().wsUrl, pendingLoginAccount || resp.playerId);
            const queuedMatch = pendingMatchAfterLogin;
            pendingMatchAfterLogin = null;
            const authProf = get().authProfile;
            const gamesPlayed = acct?.gamesPlayed ?? 0;
            const needsMandatoryOnboarding = Boolean(
              !resp.resumableRoomId &&
                !queuedMatch &&
                authProf &&
                authProf.onboardingCompleted === false &&
                gamesPlayed === 0,
            );
            const shouldAutoCompleteLegacy = Boolean(
              authProf && authProf.onboardingCompleted === false && gamesPlayed > 0,
            );
            set({
              playerId: resp.playerId,
              account: acct,
              heroes: resp.heroes,
              lobbyHeroId: savedLobbyHero ?? preferredHero,
              selectedHeroId: queuedMatch ? queuedMatch.heroId : preferredHero,
              resumableRoomId: resp.resumableRoomId,
              lastError: null,
              autoReconnecting: false,
              onboardingMode: needsMandatoryOnboarding ? 'mandatory' : get().onboardingMode,
              onboardingPhase: needsMandatoryOnboarding ? 'intro' : get().onboardingPhase,
              inOnboardingFlow: needsMandatoryOnboarding,
              screen: resp.resumableRoomId
                ? get().screen
                : needsMandatoryOnboarding
                  ? 'onboarding'
                  : 'lobby',
            });
            if (shouldAutoCompleteLegacy) {
              const token = get().accessToken;
              if (token) {
                void apiCompleteOnboarding(get().wsUrl, token)
                  .then(({ profile }) => set({ authProfile: profile }))
                  .catch(() => {});
              }
            }
            // 若服务端提示有可恢复对局，自动拉回战局（覆盖 F5 刷新无缝重连！）
            if (resp.resumableRoomId) {
              pushLog('info', '正在为你重返对局...', true);
              ensureClient().resumeGame(resp.resumableRoomId);
            } else if (queuedMatch) {
              ensureClient().joinMatch(
                queuedMatch.heroId,
                queuedMatch.mode,
                queuedMatch.friendRoomCode ?? '',
              );
            }
          } else if (
            resp.code === CommonProto.ErrorCode.ERR_AUTH_FAILED &&
            (get().autoReconnecting || pendingMatchAfterLogin !== null) &&
            pendingLoginAccount &&
            !triedAutoRegisterFallback
          ) {
            // 本地内存服重启后旧临时账号失效：自动无缝重新注册并继续进入大厅/匹配
            triedAutoRegisterFallback = true;
            ensureClient().login(pendingLoginAccount, true);
          } else {
            pendingMatchAfterLogin = null;
            triedAutoRegisterFallback = false;
            set({
              lastError: `登录失败：${friendlyErrorCode(resp.code)}`,
              autoReconnecting: false,
              matching: false,
              matchStartedAt: null,
            });
          }
          break;
        }

        case MsgId.S_RESUME_GAME_RESP: {
          const resp = packet.body;
          if (resp.code === CommonProto.ErrorCode.ERR_OK) {
            leftBattleToLobby = false;
            startBattlePreload(
              [1, 2, 3, 4, 5],
              get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
              { timeoutMs: 8000 },
            );
            prefetchHeroWinVideos([1, 2, 3, 4]);
            set({
              resumableRoomId: '',
              screen: 'battle',
              lastError: null,
            });
            pushLog('info', '已回到牌桌', true);
          } else {
            set({
              resumableRoomId: '',
              screen: 'lobby',
              lastError: '重返对局失败，已返回大厅',
            });
          }
          break;
        }

        case MsgId.S_KICK: {
          const kick = packet.body;
          if (kick.reason === LoginProto.KickNotify_Reason.KICK_ROOM_DISSOLVED) {
            set({
              roomState: null,
              matchFound: null,
              matching: false,
              screen: 'lobby',
              lastError: `对局已结束：${kick.detail || '玩家超时未准备'}`,
            });
          } else {
            clearSavedSession();
            set({
              lastKick: kick,
              screen: 'login',
              matching: false,
              lastError: kick.detail
                ? `${friendlyKickReason(kick.reason)}：${kick.detail}`
                : friendlyKickReason(kick.reason),
            });
          }
          break;
        }

        case MsgId.S_JOIN_MATCH_RESP: {
          const resp = packet.body;
          if (resp.code === CommonProto.ErrorCode.ERR_OK) {
            set({
              matching: true,
              matchQueueSize: resp.queueSize,
              matchStartedAt: get().matchStartedAt ?? Date.now(),
              lastError: null,
            });
          } else {
            set({
              matching: false,
              matchStartedAt: null,
              lastError: '匹配失败，请稍后重试',
            });
          }
          break;
        }

        case MsgId.S_CANCEL_MATCH_RESP: {
          set({ matching: false, matchQueueSize: 0, matchStartedAt: null });
          break;
        }

        case MsgId.S_MATCH_FOUND: {
          const mf = packet.body;
          leftBattleToLobby = false;
          const selfId = get().authProfile?.playerId || get().playerId;
          const selfNick = getSelfDisplayNickname();
          const names: Record<number, string> = {};
          for (const p of mf.players) {
            const rawNick = p.nickname || '';
            if (p.playerId === selfId && selfNick && (!rawNick || isRawPlayerId(rawNick))) {
              names[p.seat] = selfNick;
            } else {
              names[p.seat] = rawNick || p.playerId;
            }
          }
          set({
            matching: false,
            matchStartedAt: null,
            matchFound: mf,
            seatNicknames: names,
            friendRoomModalOpen: false,
            currentFriendRoom: null,
            screen: 'room',
            lastError: null,
          });
          // 先预加载本局核心牌面、技能卡、角色立绘与语音，就绪后再发送准备（教程局无超时上限，完整等待）
          const heroIds = mf.players.map((p) => p.heroId).filter((id) => id > 0);
          const isTutorial = get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL;
          startBattlePreload(heroIds, isTutorial, {
            sendReadyRoomId: mf.roomId,
            timeoutMs: isTutorial ? 15000 : 6500,
          });
          break;
        }

        case MsgId.S_ROOM_STATE: {
          const rs = packet.body;
          const selfId = get().authProfile?.playerId || get().playerId;
          const selfNick = getSelfDisplayNickname();
          const names: Record<number, string> = { ...get().seatNicknames };
          for (const seat of rs.seats) {
            const rawNick = seat.nickname || '';
            if (seat.playerId === selfId && selfNick && (!rawNick || isRawPlayerId(rawNick))) {
              names[seat.seat] = selfNick;
            } else if (rawNick && !isRawPlayerId(rawNick)) {
              names[seat.seat] = rawNick;
            } else if (!names[seat.seat] || isRawPlayerId(names[seat.seat])) {
              names[seat.seat] = rawNick || seat.playerId;
            }
          }
          set({
            roomState: rs,
            matchMode: rs.mode,
            seatNicknames: names,
            screen: get().screen === 'battle' ? 'battle' : 'room',
          });
          break;
        }

        case MsgId.S_GAME_START: {
          const gs = packet.body;
          leftBattleToLobby = false;
          clearAllBattleTimersAndAudio();
          set({
            gameStart: gs,
            stateSync: null,
            lastStateVersion: -1n,
            lastActionAck: null,
            tributeReveal: null,
            inspectResult: null,
            settleDetail: null,
            gameOver: null,
            statusNotice: null,
            activeCutIns: [],
            activeDiscardAnim: null,
            activeWinDamage: null,
            activeWinVideo: null,
            settleBlockedByVideo: false,
            activeCoinBursts: [],
            activeSkillImpacts: [],
            activeMeldBursts: [],
            activeSkillNotice: null,
            activeSeatBubbles: [],
            drawGameTransitionActive: false,
            seatHpPulses: {},
            lastDrawnTileId: null,
            battleLogs: [],
            bannerText: `第 ${gs.roundIndex} 局开始！`,
            screen: 'battle',
          });
          const roomHeroIds = (get().roomState?.seats ?? [])
            .map((seat) => seat.heroId)
            .filter((id) => id > 0);
          prefetchHeroWinVideos(roomHeroIds.length > 0 ? roomHeroIds : [1, 2, 3, 4]);
          if (!get().battlePreload.active && !areAssetsPreloaded(getBattleCommonPreloadUrls())) {
            startBattlePreload(
              roomHeroIds.length > 0 ? roomHeroIds : [1, 2, 3, 4, 5],
              get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
              { timeoutMs: 8000 },
            );
          }
          if (get().battlePreload.ready) {
            sfx.play('tileWash', 0.85);
            scheduleBattleSfx(() => sfx.play('diceRoll', 0.78), 260);
          }
          pushLog('info', '对局开始！', true);
          break;
        }

        case MsgId.S_SERVER_MESSAGE: {
          handleBattleServerMessage(packet.body);
          break;
        }

        default:
          break;
      }
    };

    const getSelfDisplayNickname = (): string => {
      const s = get();
      const cand = s.authProfile?.nickname || s.account?.nickname || '';
      return cand && !isRawPlayerId(cand) ? cand : '';
    };

    const isBattleScreenActive = (): boolean => get().screen === 'battle' && !leftBattleToLobby;

    const scheduleBattleSfx = (fn: () => void, delayMs: number) => {
      if (!isBattleScreenActive()) return;
      const id = setTimeout(() => {
        battleSfxTimers.delete(id);
        if (isBattleScreenActive()) fn();
      }, delayMs);
      battleSfxTimers.add(id);
    };

    const clearAllBattleTimersAndAudio = () => {
      cutInQueue.length = 0;
      cutInGroupKind = null;
      if (cutInTimer) {
        clearTimeout(cutInTimer);
        cutInTimer = null;
      }
      if (discardAnimTimer) {
        clearTimeout(discardAnimTimer);
        discardAnimTimer = null;
      }
      if (winDamageTimer) {
        clearTimeout(winDamageTimer);
        winDamageTimer = null;
      }
      if (winVideoStartTimer) {
        clearTimeout(winVideoStartTimer);
        winVideoStartTimer = null;
      }
      if (settleUnblockTimer) {
        clearTimeout(settleUnblockTimer);
        settleUnblockTimer = null;
      }
      if (skillNoticeTimer) {
        clearTimeout(skillNoticeTimer);
        skillNoticeTimer = null;
      }
      if (drawTransitionTimer) {
        clearTimeout(drawTransitionTimer);
        drawTransitionTimer = null;
      }
      for (const t of vfxCleanupTimers) clearTimeout(t);
      vfxCleanupTimers.clear();
      pendingAfterWinVideo = null;
      lastGreatWinAt = 0;
      for (const t of winDamageImpactTimers) clearTimeout(t);
      winDamageImpactTimers = [];
      for (const t of battleSfxTimers) clearTimeout(t);
      battleSfxTimers.clear();
      recentWinDamageAt.clear();
      sfx.setBgmDuck(false);
      sfx.stopAllSfx();
      set({
        activeWinVideo: null,
        settleBlockedByVideo: false,
        activeCoinBursts: [],
        activeSkillImpacts: [],
        activeMeldBursts: [],
        activeSkillNotice: null,
        activeSeatBubbles: [],
        drawGameTransitionActive: false,
      });
    };

    const scheduleVfxCleanup = (fn: () => void, delayMs: number) => {
      const id = setTimeout(() => {
        vfxCleanupTimers.delete(id);
        fn();
      }, delayMs);
      vfxCleanupTimers.add(id);
    };

    const pushCoinBurstVfx = (seat: number, amount: bigint) => {
      if (amount <= 0n) return;
      const ev: CoinBurstVfxEvent = { id: vfxSeq++, seat, amount, createdAt: Date.now() };
      set((s) => ({ activeCoinBursts: [...s.activeCoinBursts.slice(-4), ev] }));
      scheduleVfxCleanup(() => {
        set((s) => ({ activeCoinBursts: s.activeCoinBursts.filter((x) => x.id !== ev.id) }));
      }, 1750);
    };

    const pushSkillImpactVfx = (actorSeat: number, actorHeroId: number, targetSeats: number[]) => {
      if (targetSeats.length === 0) return;
      const ev: SkillImpactVfxEvent = {
        id: vfxSeq++,
        actorSeat,
        actorHeroId,
        targetSeats: Array.from(new Set(targetSeats)),
        createdAt: Date.now(),
      };
      set((s) => ({ activeSkillImpacts: [...s.activeSkillImpacts.slice(-3), ev] }));
      scheduleVfxCleanup(() => {
        set((s) => ({ activeSkillImpacts: s.activeSkillImpacts.filter((x) => x.id !== ev.id) }));
      }, 1150);
    };

    const pushMeldBurstVfx = (seat: number, heroId: number, meldLabel: string) => {
      const ev: MeldBurstVfxEvent = { id: vfxSeq++, seat, heroId, meldLabel, createdAt: Date.now() };
      set((s) => ({ activeMeldBursts: [...s.activeMeldBursts.slice(-3), ev] }));
      scheduleVfxCleanup(() => {
        set((s) => ({ activeMeldBursts: s.activeMeldBursts.filter((x) => x.id !== ev.id) }));
      }, 900);
    };

    const pushSeatBubble = (seat: number, text: string) => {
      const id = vfxSeq++;
      const expiresAt = Date.now() + 2600;
      set((s) => ({
        activeSeatBubbles: [
          ...s.activeSeatBubbles.filter((b) => b.seat !== seat && b.expiresAt > Date.now()),
          { id, seat, text, expiresAt },
        ],
      }));
      scheduleVfxCleanup(() => {
        set((s) => ({ activeSeatBubbles: s.activeSeatBubbles.filter((b) => b.id !== id) }));
      }, 2700);
    };

    const pushSkillNotice = (
      actorSeat: number,
      actorHeroId: number,
      message: string,
      tone: 'targeted' | 'observer',
    ) => {
      if (skillNoticeTimer) clearTimeout(skillNoticeTimer);
      const ev: SkillNoticePopupEvent = { id: vfxSeq++, actorSeat, actorHeroId, message, tone, createdAt: Date.now() };
      set({ activeSkillNotice: ev });
      skillNoticeTimer = setTimeout(() => {
        set((s) => (s.activeSkillNotice?.id === ev.id ? { activeSkillNotice: null } : {}));
        skillNoticeTimer = null;
      }, 3000);
    };

    const openDrawGameTransition = () => {
      if (drawTransitionTimer) clearTimeout(drawTransitionTimer);
      const videoIndex = Math.floor(Math.random() * 4);
      set({ drawGameTransitionActive: true, drawGameVideoIndex: videoIndex });
      drawTransitionTimer = setTimeout(() => {
        set({ drawGameTransitionActive: false });
        drawTransitionTimer = null;
      }, 6500);
    };

    const closeDrawGameTransition = () => {
      if (drawTransitionTimer) {
        clearTimeout(drawTransitionTimer);
        drawTransitionTimer = null;
      }
      if (get().drawGameTransitionActive) {
        set({ drawGameTransitionActive: false });
      }
    };

    const resolveSeatNicknamesForSync = (next: GameStateProto.StateSync): { names: Record<number, string>; changed: boolean } => {
      const cur = get().seatNicknames;
      const names: Record<number, string> = { ...cur };
      let changed = false;

      const selfNick = getSelfDisplayNickname();
      if (next.self && selfNick && names[next.self.seat] !== selfNick) {
        names[next.self.seat] = selfNick;
        changed = true;
      }

      const missingIds: string[] = [];
      for (const opp of next.opponents) {
        const existing = names[opp.seat];
        if (isRawPlayerId(opp.playerId) && (!existing || isRawPlayerId(existing))) {
          if (!attemptedNicknameLookupIds.has(opp.playerId)) {
            attemptedNicknameLookupIds.add(opp.playerId);
            missingIds.push(opp.playerId);
          }
        }
      }

      if (missingIds.length > 0) {
        const wsUrl = get().wsUrl;
        void apiResolveNicknames(wsUrl, missingIds).then((resolved) => {
          if (Object.keys(resolved).length === 0) return;
          set((s) => {
            const updated: Record<number, string> = { ...s.seatNicknames };
            let dirty = false;
            for (const opp of s.stateSync?.opponents ?? []) {
              const nick = resolved[opp.playerId];
              if (nick && updated[opp.seat] !== nick) {
                updated[opp.seat] = nick;
                dirty = true;
              }
            }
            for (const seat of s.roomState?.seats ?? []) {
              const nick = resolved[seat.playerId];
              if (nick && updated[seat.seat] !== nick) {
                updated[seat.seat] = nick;
                dirty = true;
              }
            }
            return dirty ? { seatNicknames: updated } : {};
          });
        });
      }

      return { names, changed };
    };

    const seatLabel = (seat: number): string => {
      const s = get();
      const nick = s.seatNicknames[seat];
      const selfSeat = s.stateSync?.self?.seat;
      if (seat === selfSeat) return nick ? `${nick}(你)` : `座位${seat}(你)`;
      return nick || `座位${seat}`;
    };

    const heroIdForSeat = (seat: number): number => {
      const s = get();
      if (s.stateSync?.self?.seat === seat && s.stateSync.self.heroId > 0) {
        return s.stateSync.self.heroId;
      }
      const opp = s.stateSync?.opponents.find((o) => o.seat === seat);
      if (opp && opp.heroId > 0) return opp.heroId;
      const rs = s.roomState?.seats.find((x) => x.seat === seat);
      if (rs && rs.heroId > 0) return rs.heroId;
      if (s.stateSync?.self?.seat === seat) return s.selectedHeroId || 3;
      return 5;
    };

    // 切入队列：同一瞬间的一炮多响（多个荣和）并发同屏展示（自家居主位）；
    // 其余后续演出（例如别人和牌或技能反应）排入队列依次播完，绝不覆盖刚刚触发的英雄立绘！
    const cutInQueue: ActiveCutIn[] = [];
    let cutInGroupKind: CutInEventKind | null = null;
    let cutInGroupStartedAt = 0;

    const flushNextCutInQueue = () => {
      if (cutInQueue.length === 0) {
        cutInGroupKind = null;
        set({ activeCutIns: [] });
        return;
      }
      const nextItem = cutInQueue.shift()!;
      const batch: ActiveCutIn[] = [nextItem];
      // 若队列里还有连续的同类型荣和（一炮多响），打包同屏展示
      while (
        nextItem.kind === 'ron' &&
        cutInQueue.length > 0 &&
        cutInQueue[0]!.kind === 'ron' &&
        !batch.some((b) => b.seat === cutInQueue[0]!.seat)
      ) {
        batch.push(cutInQueue.shift()!);
      }
      cutInGroupKind = nextItem.kind;
      cutInGroupStartedAt = Date.now();
      set({ activeCutIns: batch });
      const duration = nextItem.kind === 'ron' || nextItem.kind === 'tsumo' ? 2200 : 1650;
      if (cutInTimer) clearTimeout(cutInTimer);
      cutInTimer = setTimeout(flushNextCutInQueue, duration);
    };

    const triggerCutIn = (seat: number, kind: CutInEventKind, label: string, heroSkillId?: number) => {
      const selfSeat = get().stateSync?.self?.seat;
      const next: ActiveCutIn = {
        id: cutInSeq++,
        seat,
        heroId: heroIdForSeat(seat),
        isSelf: selfSeat !== undefined && seat === selfSeat,
        kind,
        heroSkillId,
        label,
        actorName: seatLabel(seat),
      };

      const current = get().activeCutIns;
      const now = Date.now();

      // 1) 正在播荣和且 450ms 内又来另一家荣和 -> 一炮多响并发同屏展示（绝不覆盖自家立绘！）
      if (
        current.length > 0 &&
        kind === 'ron' &&
        cutInGroupKind === 'ron' &&
        now - cutInGroupStartedAt <= 450 &&
        !current.some((c) => c.seat === seat)
      ) {
        set({ activeCutIns: [...current, next] });
        if (cutInTimer) clearTimeout(cutInTimer);
        cutInTimer = setTimeout(flushNextCutInQueue, 2400);
        return;
      }

      // 2) 当前无播报 -> 立即播放
      if (current.length === 0) {
        cutInGroupKind = kind;
        cutInGroupStartedAt = now;
        set({ activeCutIns: [next] });
        const duration = kind === 'ron' || kind === 'tsumo' ? 2200 : 1650;
        if (cutInTimer) clearTimeout(cutInTimer);
        cutInTimer = setTimeout(flushNextCutInQueue, duration);
        return;
      }

      // 3) 当前正在播放其他英雄切入 -> 排队顺延播放（最多保留 3 条防积压）
      if (cutInQueue.length < 3) {
        cutInQueue.push(next);
      }
    };

    const pushSeatHpPulse = (seat: number, deltaX10: number, isKo = false) => {
      if (deltaX10 === 0) return;
      const pulse: SeatHpPulse = {
        id: hpPulseSeq++,
        seat,
        deltaX10,
        isKo,
        createdAt: Date.now(),
      };
      set((s) => ({
        seatHpPulses: {
          ...s.seatHpPulses,
          [seat]: pulse,
        },
      }));
      window.setTimeout(() => {
        set((s) => {
          if (s.seatHpPulses[seat]?.id !== pulse.id) return {};
          const next = { ...s.seatHpPulses };
          delete next[seat];
          return { seatHpPulses: next };
        });
      }, 1700);
    };

    const launchWinDamageChoreography = (
      winnerSeat: number,
      winnerHeroId: number,
      winType: CommonProto.WinType,
      damages: Array<{ targetSeat: number; damageX10: number; hpAfterX10: number; baseAfterSplitX10?: number }>,
      coinReward: bigint,
      opts?: { skipGreatVideo?: boolean },
    ) => {
      const isTsumo = winType === CommonProto.WinType.WIN_TSUMO;
      const wType = isTsumo ? '自摸' : '荣和';
      const now = Date.now();
      const targets = damages
        .filter((d) => d.damageX10 > 0)
        .map((d) => ({
          seat: d.targetSeat,
          damageX10: d.damageX10,
          hpAfterX10: d.hpAfterX10,
          isKo: d.hpAfterX10 <= 0,
        }));

      for (const t of targets) {
        recentWinDamageAt.set(t.seat, now);
      }

      if (winDamageTimer) clearTimeout(winDamageTimer);
      if (winVideoStartTimer) {
        clearTimeout(winVideoStartTimer);
        winVideoStartTimer = null;
      }
      for (const t of winDamageImpactTimers) clearTimeout(t);
      winDamageImpactTimers = [];

      const runDamageOverlay = () => {
        const animEvent: WinDamageAnimEvent = {
          id: winDamageSeq++,
          winnerSeat,
          winnerHeroId,
          winType,
          targets,
          coinReward,
          createdAt: Date.now(),
        };
        set({ activeWinDamage: animEvent });

        // t=280ms: 英雄专属元素蓄力/发射冲击音（烈焰/观澜/炮击/雷电/剑气）
        scheduleBattleSfx(() => {
          sfx.playHeroWinSfx(winnerHeroId, 0.95);
        }, 280);

        // t=740ms (+110ms stagger per target): 命中爆裂音 + 各受害者 SeatCard 受击抖动与掉血反馈
        targets.forEach((t, idx) => {
          const delayMs = 740 + idx * 110;
          scheduleBattleSfx(() => {
            sfx.playWinDamageImpact({ damageX10: t.damageX10, isKo: t.isKo });
          }, delayMs);
          winDamageImpactTimers.push(
            setTimeout(() => {
              if (!isBattleScreenActive()) return;
              pushSeatHpPulse(t.seat, -t.damageX10, t.isKo);
            }, delayMs),
          );
        });

        // t=1180ms: 雀币到账音效 + 金币爆裂特效
        scheduleBattleSfx(() => {
          sfx.play('goldGet', 0.8);
          if (coinReward > 0n) pushCoinBurstVfx(winnerSeat, coinReward);
        }, 1180);

        winDamageTimer = setTimeout(() => {
          set((s) => (s.activeWinDamage?.id === animEvent.id ? { activeWinDamage: null } : {}));
        }, 2550);
      };

      // t=0ms: 英雄胡牌语音 + 立绘切入
      if (isBattleScreenActive()) {
        sfx.playHeroActionVoice(winnerHeroId, isTsumo ? 'tsumo' : 'ron');
      }
      triggerCutIn(winnerSeat, isTsumo ? 'tsumo' : 'ron', `${wType}和牌！`);

      const videoDecision = opts?.skipGreatVideo
        ? { play: false, videoUrl: null, reconstructedBaseX10: 0, maxTargetDamageX10: 0 }
        : shouldPlayGreatWinVideo({
            winnerHeroId,
            winType,
            damages,
          });

      if (videoDecision.play && videoDecision.videoUrl && isBattleScreenActive()) {
        lastGreatWinAt = Date.now();
        pendingAfterWinVideo = runDamageOverlay;
        const videoEvent: ActiveWinVideoEvent = {
          id: winVideoSeq++,
          heroId: winnerHeroId,
          videoUrl: videoDecision.videoUrl,
          reason: 'great_win',
        };
        winVideoStartTimer = setTimeout(() => {
          winVideoStartTimer = null;
          if (!isBattleScreenActive()) return;
          set({ activeWinVideo: videoEvent });
        }, 320);
        return;
      }

      runDamageOverlay();
    };

    const triggerDiscardAnim = (seat: number, tile: CommonProto.Tile, discardIndex: number, isOpponent: boolean) => {
      if (discardAnimTimer) clearTimeout(discardAnimTimer);
      const next: DiscardAnimEvent = {
        id: discardAnimSeq++,
        seat,
        tile,
        discardIndex,
      };
      if (isOpponent) {
        // 对手切牌落地拍桌声（与原 DiscardHandAnimation.cs 第 10 帧落牌音效口径一致）
        scheduleBattleSfx(() => sfx.play('tileDrop', 0.85), 140);
      }
      set({ activeDiscardAnim: next });
      discardAnimTimer = setTimeout(() => {
        set((s) => (s.activeDiscardAnim?.id === next.id ? { activeDiscardAnim: null } : {}));
      }, 580);
    };

    const handleBattleServerMessage = (msg: GameStateProto.ServerMessage) => {
      if (!isBattleScreenActive()) {
        // 玩家已退出对局回到大厅：严禁播放局内音效或把页面强拉回战局，仅静默同步雀币与清理可恢复房号
        if (msg.coinReward) {
          const cr = msg.coinReward;
          if (cr.balance > 0n && get().account) {
            set((s) => ({
              account: s.account ? { ...s.account, coins: cr.balance } : null,
            }));
          }
        }
        if (msg.gameOver && get().resumableRoomId) {
          set({ resumableRoomId: '' });
        }
        return;
      }

      if (msg.stateSync) {
        const next = msg.stateSync;
        const prevSync = get().stateSync;
        const prevVer = get().lastStateVersion;
        // 严格版本单调前进 + 全量替换（proto3 零值不上线，严禁浅合并）
        if (next.stateVersion >= prevVer) {
          const pendingKind = next.pending?.kind ?? GameStateProto.PendingAction_Kind.PENDING_NONE;

          // 1) 精准识别刚摸入的那张牌（用于手牌最右侧物理分离空隙）
          let nextLastDrawn = get().lastDrawnTileId;
          const nextHand = next.self?.handTiles ?? [];
          if (nextHand.length % 3 !== 2) {
            nextLastDrawn = null;
          } else {
            const prevHand = prevSync?.self?.handTiles ?? [];
            const prevIds = new Set(prevHand.map((t) => t.tileId));
            const added = nextHand.filter((t) => !prevIds.has(t.tileId));
            if (added.length === 1) {
              nextLastDrawn = added[0]!.tileId;
            } else if (nextLastDrawn === null || !nextHand.some((t) => t.tileId === nextLastDrawn)) {
              nextLastDrawn = nextHand[nextHand.length - 1]?.tileId ?? null;
            }
          }

          // 2) 检测本帧哪家新增了弃牌 -> 触发 2.5D 切牌手部掠影与飞入落桌动效
          if (prevSync && prevSync.roundIndex === next.roundIndex) {
            const selfPrevLen = prevSync.self?.discardTiles.length ?? 0;
            const selfNextLen = next.self?.discardTiles.length ?? 0;
            if (next.self && selfNextLen === selfPrevLen + 1) {
              const t = next.self.discardTiles[selfNextLen - 1]!;
              triggerDiscardAnim(next.self.seat, t, selfNextLen - 1, false);
            } else {
              for (const opp of next.opponents) {
                const prevOpp = prevSync.opponents.find((o) => o.seat === opp.seat);
                const prevLen = prevOpp?.discardTiles.length ?? 0;
                if (opp.discardTiles.length === prevLen + 1) {
                  const t = opp.discardTiles[opp.discardTiles.length - 1]!;
                  triggerDiscardAnim(opp.seat, t, opp.discardTiles.length - 1, true);
                  break;
                }
              }
            }
          }

          const nickPatch = resolveSeatNicknamesForSync(next);
          if (prevSync && next.roundIndex > prevSync.roundIndex) {
            closeDrawGameTransition();
          }
          const inferredTutorial =
            get().matchMode !== CommonProto.MatchMode.MATCH_MODE_TUTORIAL &&
            next.self?.hpMaxX10 === 1000 &&
            next.opponents.length === 3 &&
            next.opponents.every((o) => o.hpMaxX10 === 360);
          set({
            stateSync: next,
            lastStateVersion: next.stateVersion,
            lastDrawnTileId: nextLastDrawn,
            screen: 'battle',
            ...(inferredTutorial ? { matchMode: CommonProto.MatchMode.MATCH_MODE_TUTORIAL } : {}),
            ...(nickPatch.changed ? { seatNicknames: nickPatch.names } : {}),
            // 离开上贡决策阶段后自动清掉上贡揭示缓存
            tributeReveal:
              pendingKind === GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_DECIDE
                ? get().tributeReveal
                : null,
          });
        }
        return;
      }

      if (msg.actionAck) {
        const ack = msg.actionAck;
        set({ lastActionAck: ack });
        if (ack.code !== CommonProto.ErrorCode.ERR_OK) {
          sfx.play('error');
          const curSync = get().stateSync;
          const isSafeGateReject =
            ack.code === CommonProto.ErrorCode.ERR_CONDITION_NOT_MET &&
            curSync?.pending?.kind === GameStateProto.PendingAction_Kind.PENDING_DISCARD &&
            Boolean(curSync.pending.canSetSafeTiles) &&
            (curSync.self?.safeTileIds.length ?? 0) < 4;
          const friendlyReason = (() => {
            if (isSafeGateReject) {
              return '请先标记满 4 张安全牌后再切牌（点击「安全牌」或右键手牌）';
            }
            if (ack.detail) return ack.detail;
            switch (ack.code) {
              case CommonProto.ErrorCode.ERR_NOT_ENOUGH_AP:
                return '雀灵不足，无法施放';
              default:
                return friendlyErrorCode(ack.code);
            }
          })();
          pushLog('warn', friendlyReason, true);
        }
        return;
      }

      if (msg.winEvent) {
        const w = msg.winEvent;
        const isTsumo = w.winType === CommonProto.WinType.WIN_TSUMO;
        const wType = isTsumo ? '自摸' : '荣和';
        const winnerHeroId = heroIdForSeat(w.winnerSeat);
        launchWinDamageChoreography(w.winnerSeat, winnerHeroId, w.winType, w.damages, w.coinReward);
        const dmgText = w.damages
          .map((d) => `${seatLabel(d.targetSeat)} -${formatX10(d.damageX10)}`)
          .join(' / ');
        pushLog('win', `🎉 ${seatLabel(w.winnerSeat)} ${wType}！伤害：${dmgText}（+${w.coinReward.toString()} 雀币）`, true);
        return;
      }

      if (msg.meldEvent) {
        const m = msg.meldEvent;
        const mType = m.meld?.type ?? CommonProto.MeldType.MELD_UNKNOWN;
        const cutKind: CutInEventKind =
          mType === CommonProto.MeldType.MELD_CHI
            ? 'chi'
            : mType === CommonProto.MeldType.MELD_PON
              ? 'pon'
              : 'kan';
        sfx.play('knock', 0.85);
        const meldHeroId = heroIdForSeat(m.seat);
        sfx.playHeroActionVoice(meldHeroId, cutKind);
        triggerCutIn(m.seat, cutKind, meldTypeName(mType));
        pushMeldBurstVfx(m.seat, meldHeroId, meldTypeName(mType));
        pushLog('meld', `${seatLabel(m.seat)} 触发【${meldTypeName(mType)}】`, true);
        return;
      }

      if (msg.cardActivated) {
        const c = msg.cardActivated;
        const selfSeat = get().stateSync?.self?.seat;
        let actorSeat = c.seat;
        let targetSeats = [...c.targetSeats];
        // 对齐 KPL EventPerformer.cs: 生效类状态由 sourceSeat 施加
        if (c.appliedStatuses.length > 0) {
          const srcSeat = c.appliedStatuses[0]!.sourceSeat;
          if (srcSeat >= 0 && srcSeat !== c.seat) {
            actorSeat = srcSeat;
            if (targetSeats.length === 0) targetSeats = [c.seat];
          }
        }
        const actorHeroId = heroIdForSeat(actorSeat);
        const shortTitle = c.effectDesc.split(/[：:]/)[0] || (c.heroSkillId > 0 ? '英雄技能' : '技能雀卡');

        if (c.heroSkillId > 0) {
          const isFail = c.heroSkillId === 1201 && c.targetSeats.includes(c.seat);
          const playedVoice = sfx.playHeroSkillVoice(c.heroSkillId, { isFail });
          sfx.play('whoosh', playedVoice ? 0.45 : 0.85);
          triggerCutIn(c.seat, 'skill', shortTitle, c.heroSkillId);
        } else {
          sfx.play('whoosh', 0.85);
          if (c.cardId === CommonProto.CardId.CARD_NI_XIAN_BIEJI) {
            const isSkipTrigger = c.effectDesc.includes('跳过');
            const targetSeat = isSkipTrigger ? c.seat : c.targetSeats[0];
            const targetIsSelf = selfSeat !== undefined && targetSeat === selfSeat;
            const title = isSkipTrigger
              ? targetIsSelf
                ? '【禁锢】跳过本回合摸牌与切牌'
                : `${seatLabel(c.seat)} 被【禁锢】跳过摸切`
              : targetIsSelf
                ? '你已被施加【禁锢】'
                : `${seatLabel(c.seat)} 对 ${targetSeat !== undefined ? seatLabel(targetSeat) : '对手'} 施加【禁锢】`;
            const subtitle = isSkipTrigger
              ? '来源：你先别急（技能阶段未解除）'
              : '你先别急：下回合将跳过摸牌和切牌';
            if (statusNoticeTimer) clearTimeout(statusNoticeTimer);
            set({
              statusNotice: {
                id: statusNoticeSeq++,
                title,
                subtitle,
                isSelf: targetIsSelf,
              },
            });
            statusNoticeTimer = setTimeout(() => set({ statusNotice: null }), 3400);
          }
        }

        // KPL 技能定向元素光束 / 冲击环（含冲锋鸡反噬自己）
        if (targetSeats.length > 0) {
          pushSkillImpactVfx(actorSeat, actorHeroId, targetSeats);
        }

        // KPL 名牌短气泡 + 他人施法顶部毛玻璃播报弹窗
        pushSeatBubble(
          actorSeat,
          actorSeat === selfSeat ? `发动了「${shortTitle}」` : `使用了「${shortTitle}」`,
        );
        if (actorSeat !== selfSeat) {
          const actorName = seatLabel(actorSeat);
          if (selfSeat !== undefined && targetSeats.includes(selfSeat)) {
            pushSkillNotice(actorSeat, actorHeroId, `哎呀，你被 ${actorName} 使用了「${shortTitle}」`, 'targeted');
          } else if (targetSeats.length > 0) {
            const targetNames = targetSeats.map((s) => seatLabel(s)).join('、');
            pushSkillNotice(
              actorSeat,
              actorHeroId,
              `${actorName} 对 ${targetNames} 使用了「${shortTitle}」`,
              'observer',
            );
          } else {
            pushSkillNotice(actorSeat, actorHeroId, `${actorName} 发动了「${shortTitle}」`, 'observer');
          }
        }

        pushLog('skill', `✨ ${seatLabel(actorSeat)} 触发效果：${c.effectDesc}`, true);
        return;
      }

      if (msg.hpChange) {
        const h = msg.hpChange;
        const lastWinAt = recentWinDamageAt.get(h.seat) ?? 0;
        const suppressedByWinAnim = h.deltaX10 < 0 && Date.now() - lastWinAt < 750;
        if (!suppressedByWinAnim) {
          if (h.deltaX10 < 0) {
            sfx.play('hitCharacter', 0.9);
            pushSeatHpPulse(h.seat, h.deltaX10, h.hpAfterX10 <= 0);
          } else if (h.deltaX10 > 0) {
            sfx.playHealSfx();
            pushSeatHpPulse(h.seat, h.deltaX10, false);
          }
        }
        const sign = h.deltaX10 >= 0 ? '+' : '';
        pushLog(
          h.deltaX10 < 0 ? 'damage' : 'info',
          `${seatLabel(h.seat)} HP ${sign}${formatX10(h.deltaX10)}（余 ${formatX10(h.hpAfterX10)}）`,
          h.deltaX10 !== 0,
        );
        return;
      }

      if (msg.tributeReveal) {
        set({ tributeReveal: msg.tributeReveal });
        pushLog('info', `收到 ${msg.tributeReveal.offers.length} 张上贡牌，请决定是否交换`, true);
        return;
      }

      if (msg.tributeEvent) {
        const t = msg.tributeEvent;
        pushLog(
          'info',
          t.swapped
            ? `${seatLabel(t.winnerSeat)} 与 ${seatLabel(t.swapWithSeat)} 完成了上贡换牌`
            : `${seatLabel(t.winnerSeat)} 放弃了上贡换牌`,
        );
        return;
      }

      if (msg.inspectResult) {
        set({ inspectResult: msg.inspectResult });
        pushLog('skill', `验牌成功：查看了 ${seatLabel(msg.inspectResult.targetSeat)} 的 ${msg.inspectResult.tiles.length} 张非安全手牌`, true);
        return;
      }

      if (msg.eliminate) {
        pushLog('damage', `💀 ${seatLabel(msg.eliminate.seat)} 已出局！`, true);
        return;
      }

      if (msg.newRound) {
        closeDrawGameTransition();
        sfx.play('tileWash', 0.82);
        scheduleBattleSfx(() => sfx.play('diceRoll', 0.78), 240);
        pushLog('info', `进入第 ${msg.newRound.roundIndex} 局（余 ${msg.newRound.aliveSeats.length} 名存活者）`, true);
        return;
      }

      if (msg.drawGameNotify) {
        openDrawGameTransition();
        pushLog('warn', '牌山已摸空，本局荒牌！', true);
        return;
      }

      if (msg.drawGame) {
        if (msg.drawGame.liujuManguanSeats.length > 0) {
          pushLog(
            'win',
            `流局满贯：${msg.drawGame.liujuManguanSeats.map((s) => seatLabel(s)).join(', ')}`,
            true,
          );
        }
        return;
      }

      if (msg.timeout) {
        pushLog('warn', `⏱ ${seatLabel(msg.timeout.seat)} 超时：${msg.timeout.autoActionDesc}`);
        return;
      }

      if (msg.coinReward) {
        const cr = msg.coinReward;
        const selfSeat = get().stateSync?.self?.seat;
        if (cr.amount > 0n) {
          pushCoinBurstVfx(cr.seat, cr.amount);
        }
        if (cr.seat === selfSeat && cr.balance > 0n && get().account) {
          set((s) => ({
            account: s.account ? { ...s.account, coins: cr.balance } : null,
          }));
        }
        return;
      }

      if (msg.emoteEvent) {
        const ev = msg.emoteEvent;
        sfx.play('click', 0.85);
        const expiresAt = Date.now() + 3200;
        set((s) => ({
          emoteBubbles: [
            ...s.emoteBubbles.filter((b) => b.seat !== ev.fromSeat && b.expiresAt > Date.now()),
            { seat: ev.fromSeat, emoteId: ev.emoteId, expiresAt },
          ],
        }));
        setTimeout(() => {
          const now = Date.now();
          set((s) => ({
            emoteBubbles: s.emoteBubbles.filter((b) => b.expiresAt > now),
          }));
        }, 3300);
        return;
      }

      if (msg.settleDetail) {
        const detail = msg.settleDetail;
        const myRow = detail.stats.find((r) => r.seat === detail.mySeat);
        const isFirstPlace = myRow?.settleOrder === 4;
        const myHeroId = heroIdForSeat(detail.mySeat);
        const firstPlaceVideoUrl = isFirstPlace ? getHeroWinVideoUrl(myHeroId) : null;
        const currentVideo = get().activeWinVideo;

        if (currentVideo || winVideoStartTimer) {
          // 正在等待/播放大招高伤视频：先拦住结算窗，播完不重复连播第一名视频
          set({ settleDetail: detail, settleBlockedByVideo: true });
        } else if (firstPlaceVideoUrl && Date.now() - lastGreatWinAt > 8000 && isBattleScreenActive()) {
          set({
            settleDetail: detail,
            settleBlockedByVideo: true,
            activeWinVideo: {
              id: winVideoSeq++,
              heroId: myHeroId,
              videoUrl: firstPlaceVideoUrl,
              reason: 'first_place',
            },
          });
        } else {
          set({ settleDetail: detail });
        }
        pushLog('win', '本场对局已结算', true);
        return;
      }

      if (msg.gameOver) {
        set({ gameOver: msg.gameOver });
        pushLog('win', `🏆 对局结束！胜者：${seatLabel(msg.gameOver.winnerSeat)}`, true);
        return;
      }
    };

    const maybeLaunchFriendRoom = (room: FriendRoomSnapshot | null) => {
      if (!room || room.status !== 'launching' || !room.launchToken) return;
      if (room.launchToken === lastLaunchedFriendToken) return;
      if (get().screen !== 'lobby') return;
      lastLaunchedFriendToken = room.launchToken;
      const selfId = get().authProfile?.playerId || get().playerId;
      const me = room.members.find((m) => m.playerId === selfId);
      const myHeroId =
        me && me.heroId >= 1 && me.heroId <= 4 ? me.heroId : get().selectedHeroId;
      get().selectHero(myHeroId);
      get().joinMatch(CommonProto.MatchMode.MATCH_MODE_FRIEND, myHeroId, room.launchToken);
    };

    return {
      screen: 'login',
      devDrawerOpen: false,
      onboardingMode: 'mandatory',
      onboardingPhase: 'intro',
      inOnboardingFlow: false,

      wsUrl: getDefaultWsUrl(),
      transportState: 'disconnected',
      clock: {
        synced: false,
        rttMs: 0,
        serverOffsetMs: 0n,
        lastPongServerMs: 0n,
        sampleCount: 0,
      },
      playerId: null,
      account: null,
      accessToken: null,
      authProfile: null,
      authBusy: false,
      heroes: [],
      resumableRoomId: '',
      lastError: null,
      lastKick: null,
      autoReconnecting: false,
      traces: [],

      configReport: null,
      serverCards: [],
      assetsManifest: null,

      lobbyHeroId: loadSavedLobbyHeroId() ?? 3,
      selectedHeroId: 3,
      matching: false,
      matchQueueSize: 0,
      matchStartedAt: null,
      matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
      matchFound: null,
      roomState: null,
      seatNicknames: {},

      onlineCount: null,
      unseenAvatarCount: 0,
      pendingFriendRequests: 0,
      pendingFriendInvites: [],
      currentFriendRoom: null,
      friendRoomModalOpen: false,

      gameStart: null,
      stateSync: null,
      lastStateVersion: -1n,
      lastActionAck: null,
      tributeReveal: null,
      inspectResult: null,
      settleDetail: null,
      gameOver: null,
      bannerText: null,
      statusNotice: null,
      activeCutIns: [],
      activeDiscardAnim: null,
      activeWinDamage: null,
      activeWinVideo: null,
      settleBlockedByVideo: false,
      activeCoinBursts: [],
      activeSkillImpacts: [],
      activeMeldBursts: [],
      activeSkillNotice: null,
      activeSeatBubbles: [],
      drawGameTransitionActive: false,
      drawGameVideoIndex: 0,
      seatHpPulses: {},
      lastDrawnTileId: null,
      battleLogs: [],
      emoteBubbles: [],
      battlePreload: { active: false, ready: true, loaded: 0, total: 0, label: '' },

      setScreen: (screen) => set({ screen }),
      setDevDrawerOpen: (devDrawerOpen) => set({ devDrawerOpen }),
      setWsUrl: (wsUrl) => set({ wsUrl }),
      clearError: () => set({ lastError: null }),
      clearTraces: () => set({ traces: [] }),
      previewEndgameRiver: () => {
        const cur = get().stateSync;
        if (!cur || !cur.self) return;
        const makeTiles = (count: number, offset: number): CommonProto.Tile[] =>
          Array.from({ length: count }, (_, i) => {
            const tileId = (offset + i * 3) % 136;
            const kind = Math.floor(tileId / 4);
            const suit =
              kind < 9
                ? CommonProto.Suit.SUIT_WAN
                : kind < 18
                  ? CommonProto.Suit.SUIT_TONG
                  : kind < 27
                    ? CommonProto.Suit.SUIT_TIAO
                    : CommonProto.Suit.SUIT_HONOR;
            const rank = kind < 27 ? (kind % 9) + 1 : kind - 27 + 1;
            return CommonProto.Tile.create({ tileId, suit, rank });
          });
        const selfSeat = cur.self.seat;
        const nextOpps = cur.opponents.map((opp) => {
          const rel = (opp.seat - selfSeat + 4) % 4;
          if (rel === 2) {
            // 对家存活：30 张弃牌（6 + 6 + 12 + 6）
            return { ...opp, eliminated: false, discardTiles: makeTiles(30, 17) };
          }
          // 上家/下家已淘汰：停留在 6 张弃牌
          return { ...opp, eliminated: true, handCount: 0, hpX10: 0, discardTiles: makeTiles(6, rel * 11) };
        });
        const nextSelfDiscards = makeTiles(32, 3); // 自家存活：32 张弃牌（6 + 6 + 12 + 8）
        const cloned: GameStateProto.StateSync = {
          ...cur,
          wallRemaining: 14,
          self: { ...cur.self, discardTiles: nextSelfDiscards },
          opponents: nextOpps,
        };
        set({ stateSync: cloned, devDrawerOpen: false });
        triggerDiscardAnim(selfSeat, nextSelfDiscards[nextSelfDiscards.length - 1]!, nextSelfDiscards.length - 1, false);
      },
      previewFullMelds: () => {
        const cur = get().stateSync;
        if (!cur || !cur.self) return;
        const selfSeat = cur.self.seat;
        const makeTile = (tileId: number): CommonProto.Tile => {
          const kind = Math.floor(tileId / 4);
          const suit =
            kind < 9
              ? CommonProto.Suit.SUIT_WAN
              : kind < 18
                ? CommonProto.Suit.SUIT_TONG
                : kind < 27
                  ? CommonProto.Suit.SUIT_TIAO
                  : CommonProto.Suit.SUIT_HONOR;
          const rank = kind < 27 ? (kind % 9) + 1 : kind - 27 + 1;
          return CommonProto.Tile.create({ tileId, suit, rank });
        };
        const sampleMeldsFor = (ownerSeat: number, count: number): CommonProto.Meld[] => {
          const list: CommonProto.Meld[] = [
            CommonProto.Meld.create({
              type: CommonProto.MeldType.MELD_CHI,
              fromSeat: (ownerSeat + 3) % 4,
              claimedTileId: 4,
              tiles: [makeTile(0), makeTile(4), makeTile(8)],
            }),
            CommonProto.Meld.create({
              type: CommonProto.MeldType.MELD_PON,
              fromSeat: (ownerSeat + 2) % 4,
              claimedTileId: 109,
              tiles: [makeTile(108), makeTile(109), makeTile(110)],
            }),
            CommonProto.Meld.create({
              type: CommonProto.MeldType.MELD_KAN_CLOSED,
              fromSeat: ownerSeat,
              claimedTileId: -1,
              tiles: [makeTile(124), makeTile(125), makeTile(126), makeTile(127)],
            }),
            CommonProto.Meld.create({
              type: CommonProto.MeldType.MELD_KAN_OPEN,
              fromSeat: (ownerSeat + 1) % 4,
              claimedTileId: 43,
              tiles: [makeTile(40), makeTile(41), makeTile(42), makeTile(43)],
            }),
          ];
          return list.slice(0, count);
        };
        const nextOpps = cur.opponents.map((opp) => {
          const rel = (opp.seat - selfSeat + 4) % 4;
          const meldCount = rel === 2 ? 3 : 4;
          return {
            ...opp,
            eliminated: false,
            handCount: Math.max(1, 13 - meldCount * 3),
            melds: sampleMeldsFor(opp.seat, meldCount),
          };
        });
        set({
          stateSync: {
            ...cur,
            self: {
              ...cur.self,
              melds: sampleMeldsFor(selfSeat, 4),
            },
            opponents: nextOpps,
          },
          devDrawerOpen: false,
        });
      },
      previewWinDamage: () => {
        const cur = get().stateSync;
        if (!cur || !cur.self) return;
        const selfSeat = cur.self.seat;
        const winnerHeroId = heroIdForSeat(selfSeat);
        const targets = cur.opponents.slice(0, 3).map((opp, idx) => ({
          targetSeat: opp.seat,
          damageX10: idx === 0 ? 125 : idx === 1 ? 85 : 150,
          hpAfterX10: idx === 2 ? 0 : Math.max(20, opp.hpX10 - (idx === 0 ? 125 : 85)),
        }));
        set({ devDrawerOpen: false });
        launchWinDamageChoreography(selfSeat, winnerHeroId, CommonProto.WinType.WIN_TSUMO, targets, 360n);
      },
      previewReserveSwap: () => {
        const cur = get().stateSync;
        if (!cur || !cur.self) return;
        const basePending = cur.pending ?? GameStateProto.PendingAction.create({});
        set({
          stateSync: {
            ...cur,
            self: {
              ...cur.self,
              holdCards: [
                CommonProto.CardId.CARD_WOYAO_CHONGKAI,
                CommonProto.CardId.CARD_YOUGANJUE_LE,
                CommonProto.CardId.CARD_XIANGWO_KAIPAO,
              ],
            },
            pending: {
              ...basePending,
              kind: GameStateProto.PendingAction_Kind.PENDING_DRAW_CARD,
              drawCandidates: [
                CommonProto.CardId.CARD_NALAI_BANI,
                CommonProto.CardId.CARD_GUANGHE_ZUOYONG,
                CommonProto.CardId.CARD_XIANGSI_ERSHENG,
              ],
            },
          },
          devDrawerOpen: false,
        });
      },
      previewGreatWinVideo: () => {
        const cur = get().stateSync;
        if (!cur || !cur.self) return;
        const selfSeat = cur.self.seat;
        const heroId = heroIdForSeat(selfSeat);
        const targetHero = heroId >= 1 && heroId <= 4 ? heroId : 3;
        const targets = cur.opponents.slice(0, 3).map((opp) => ({
          targetSeat: opp.seat,
          damageX10: 360,
          hpAfterX10: 0,
          baseAfterSplitX10: 180,
        }));
        set({ devDrawerOpen: false });
        launchWinDamageChoreography(selfSeat, targetHero, CommonProto.WinType.WIN_TSUMO, targets, 108n);
      },
      previewBattleVfx: () => {
        const cur = get().stateSync;
        if (!cur || !cur.self) return;
        const selfSeat = cur.self.seat;
        const heroId = heroIdForSeat(selfSeat);
        const opps = cur.opponents.map((o) => o.seat);
        set({ devDrawerOpen: false });
        pushCoinBurstVfx(selfSeat, 128n);
        pushMeldBurstVfx(selfSeat, heroId, '杠');
        if (opps.length > 0) {
          pushSkillImpactVfx(selfSeat, heroId, opps);
          const actorSeat = opps[0]!;
          pushSeatBubble(actorSeat, '使用了「冲锋鸡」');
          pushSkillNotice(actorSeat, heroIdForSeat(actorSeat), '哎呀，你被 对手 使用了「冲锋鸡」', 'targeted');
        }
        openDrawGameTransition();
      },
      completeWinVideo: (videoId) => {
        const cur = get().activeWinVideo;
        if (cur && cur.id !== videoId) return;
        const reason = cur?.reason;
        const afterFn = pendingAfterWinVideo;
        pendingAfterWinVideo = null;
        sfx.setBgmDuck(false);
        set({ activeWinVideo: null });
        if (afterFn) afterFn();
        if (get().settleBlockedByVideo) {
          if (settleUnblockTimer) clearTimeout(settleUnblockTimer);
          const waitMs = reason === 'great_win' ? 650 : 150;
          settleUnblockTimer = setTimeout(() => {
            settleUnblockTimer = null;
            set({ settleBlockedByVideo: false });
          }, waitMs);
        }
      },
      setStaticData: (configReport, serverCards, assetsManifest) =>
        set({ configReport, serverCards, assetsManifest }),

      connect: async (ticket) => {
        set({ lastError: null, lastKick: null });
        const client = ensureClient();
        try {
          let targetUrl = get().wsUrl;
          let useTicket = ticket;
          const token = get().accessToken;
          if (!useTicket && token) {
            const t = await apiIssueWsTicket(targetUrl, token);
            useTicket = t.ticket;
          }
          if (useTicket) {
            const u = new URL(targetUrl);
            u.searchParams.set('ticket', useTicket);
            targetUrl = u.toString();
          }
          await client.connect(targetUrl);
          return true;
        } catch (err) {
          set({ lastError: err instanceof Error ? err.message : String(err) });
          return false;
        }
      },

      disconnect: () => {
        const hadAuth = Boolean(get().accessToken || get().authProfile);
        const wsUrl = get().wsUrl;
        battlePreloadSeq++;
        clearAllBattleTimersAndAudio();
        leftBattleToLobby = true;
        lastLaunchedFriendToken = '';
        dismissedInviteIds.clear();
        clearSavedSession();
        if (hadAuth) {
          void apiLogout(wsUrl).catch(() => {});
        }
        ensureClient().disconnect();
        set({
          playerId: null,
          account: null,
          accessToken: null,
          authProfile: null,
          authBusy: false,
          matching: false,
          roomState: null,
          inOnboardingFlow: false,
          onboardingPhase: 'intro',
          onboardingMode: 'mandatory',
          unseenAvatarCount: 0,
          pendingFriendRequests: 0,
          pendingFriendInvites: [],
          currentFriendRoom: null,
          friendRoomModalOpen: false,
          stateSync: null,
          settleDetail: null,
          gameOver: null,
          activeCutIns: [],
          activeDiscardAnim: null,
          activeWinDamage: null,
          activeWinVideo: null,
          settleBlockedByVideo: false,
          activeCoinBursts: [],
          activeSkillImpacts: [],
          activeMeldBursts: [],
          activeSkillNotice: null,
          activeSeatBubbles: [],
          drawGameTransitionActive: false,
          seatHpPulses: {},
          battlePreload: { active: false, ready: true, loaded: 0, total: 0, label: '' },
          screen: 'login',
        });
      },

      loginWithAutoConnect: async (account, isNewAccount) => {
        const trimmed = account.trim();
        if (!trimmed) {
          set({ lastError: '请输入账号名' });
          return;
        }
        pendingLoginAccount = trimmed;
        const client = ensureClient();
        if (!client.isConnected) {
          const ok = await get().connect();
          if (!ok) return;
        }
        client.login(trimmed, isNewAccount);
      },

      authGuestLogin: async () => {
        set({ authBusy: true, lastError: null });
        try {
          const wsUrl = get().wsUrl;
          const res = await apiGuestLogin(wsUrl);
          set({
            accessToken: res.accessToken,
            authProfile: res.profile,
            unseenAvatarCount: res.profile.unseenAvatarCount ?? 0,
          });
          pendingLoginAccount = res.profile.playerId;
          const ok = await get().connect();
          if (!ok) return;
          ensureClient().login(res.profile.playerId, !res.profile.cppProvisioned);
        } catch (err) {
          set({ lastError: err instanceof Error ? err.message : String(err) });
        } finally {
          set({ authBusy: false });
        }
      },

      authRegister: async (username, password, nickname) => {
        set({ authBusy: true, lastError: null });
        try {
          const wsUrl = get().wsUrl;
          const res = await apiRegister(wsUrl, username, password, nickname);
          set({
            accessToken: res.accessToken,
            authProfile: res.profile,
            unseenAvatarCount: res.profile.unseenAvatarCount ?? 0,
          });
          pendingLoginAccount = res.profile.playerId;
          const ok = await get().connect();
          if (!ok) return;
          ensureClient().login(res.profile.playerId, !res.profile.cppProvisioned);
        } catch (err) {
          set({ lastError: err instanceof Error ? err.message : String(err) });
        } finally {
          set({ authBusy: false });
        }
      },

      authLogin: async (username, password) => {
        set({ authBusy: true, lastError: null });
        try {
          const wsUrl = get().wsUrl;
          const res = await apiLogin(wsUrl, username, password);
          set({
            accessToken: res.accessToken,
            authProfile: res.profile,
            unseenAvatarCount: res.profile.unseenAvatarCount ?? 0,
          });
          pendingLoginAccount = res.profile.playerId;
          const ok = await get().connect();
          if (!ok) return;
          ensureClient().login(res.profile.playerId, !res.profile.cppProvisioned);
        } catch (err) {
          set({ lastError: err instanceof Error ? err.message : String(err) });
        } finally {
          set({ authBusy: false });
        }
      },

      authUpgradeGuest: async (username, password, nickname) => {
        const token = get().accessToken;
        if (!token) return '登录态已失效，请重新登录';
        try {
          const { profile } = await apiUpgradeGuest(get().wsUrl, token, username, password, nickname);
          set((s) => {
            const selfSeat = s.stateSync?.self?.seat;
            return {
              authProfile: profile,
              account: s.account ? { ...s.account, nickname: profile.nickname } : s.account,
              seatNicknames:
                selfSeat !== undefined
                  ? { ...s.seatNicknames, [selfSeat]: profile.nickname }
                  : s.seatNicknames,
            };
          });
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : String(err);
        }
      },

      authUpdateNickname: async (nickname) => {
        const token = get().accessToken;
        if (!token) return '登录态已失效，请重新登录';
        try {
          const { profile } = await apiUpdateNickname(get().wsUrl, token, nickname);
          set((s) => {
            const selfSeat = s.stateSync?.self?.seat;
            return {
              authProfile: profile,
              account: s.account ? { ...s.account, nickname: profile.nickname } : s.account,
              seatNicknames:
                selfSeat !== undefined
                  ? { ...s.seatNicknames, [selfSeat]: profile.nickname }
                  : s.seatNicknames,
            };
          });
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : String(err);
        }
      },

      authUpdateAvatar: async (avatarId) => {
        const token = get().accessToken;
        if (!token) return '登录态已失效，请重新登录';
        try {
          const { profile } = await apiUpdateAvatar(get().wsUrl, token, avatarId);
          set({
            authProfile: profile,
            unseenAvatarCount: profile.unseenAvatarCount ?? 0,
          });
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : String(err);
        }
      },

      authMarkAvatarsSeen: async (avatarIds) => {
        const token = get().accessToken;
        if (!token) return;
        try {
          const res = await apiMarkAvatarsSeen(get().wsUrl, token, avatarIds);
          set((s) => ({
            unseenAvatarCount: res.unseenAvatarCount,
            authProfile: s.authProfile
              ? { ...s.authProfile, unseenAvatarCount: res.unseenAvatarCount }
              : s.authProfile,
          }));
        } catch {
          // non-fatal; retry on next profile view
        }
      },

      resumeGame: (roomId) => {
        const target = roomId ?? get().resumableRoomId;
        if (!target) return;
        ensureClient().resumeGame(target);
      },

      tryAutoReconnectOnBoot: async () => {
        const wsUrl = get().wsUrl;
        set({ autoReconnecting: true });

        // 1) 优先通过 HttpOnly Refresh Cookie 静默恢复 M3 账号会话
        try {
          const refreshed = await apiRefresh(wsUrl);
          set({
            accessToken: refreshed.accessToken,
            authProfile: refreshed.profile,
            unseenAvatarCount: refreshed.profile.unseenAvatarCount ?? 0,
          });
          pendingLoginAccount = refreshed.profile.playerId;
          const ok = await get().connect();
          if (!ok) {
            set({ autoReconnecting: false });
            return;
          }
          ensureClient().login(refreshed.profile.playerId, !refreshed.profile.cppProvisioned);
          return;
        } catch {
          // 无有效 Cookie 或处于无 Auth 开发模式 -> 尝试旧版 sessionStorage 兜底
        }

        const saved = loadSavedSession();
        if (!saved) {
          set({ autoReconnecting: false });
          return;
        }
        set({ wsUrl: saved.wsUrl });
        pendingLoginAccount = saved.account;
        const ok = await get().connect();
        if (!ok) {
          set({ autoReconnecting: false });
          return;
        }
        // 老生登录恢复会话；若该账号在内存服里存在且有进行中房间，LoginResp 会带 resumableRoomId 并自动恢复！
        ensureClient().login(saved.account, false);
      },

      ping: () => ensureClient().ping(),
      remainingMs: (deadlineMs) => ensureClient().remainingMs(deadlineMs),

      setLobbyHero: (heroId) => {
        if (!isValidPlayableHeroId(heroId)) return;
        saveLobbyHeroId(heroId);
        set({ lobbyHeroId: heroId });
      },

      selectHero: (selectedHeroId) => set({ selectedHeroId }),

      syncSocialHeartbeat: async () => {
        const snap = get();
        const wsUrl = snap.wsUrl;
        const token = snap.accessToken;
        if (!token) {
          try {
            const res = await apiGetOnlineCount(wsUrl);
            if (get().accessToken !== null) return;
            set({ onlineCount: res.onlineCount });
          } catch {
            // 静默重试，不打扰玩家
          }
          return;
        }

        const socialScreen: SocialScreen =
          snap.screen === 'battle' ? 'battle' : snap.screen === 'room' ? 'room' : 'lobby';
        try {
          const res = await apiSocialHeartbeat(wsUrl, token, socialScreen);
          if (get().accessToken !== token) return;
          const now = Date.now();
          const filteredInvites = (res.pendingInvites ?? []).filter(
            (inv) => !dismissedInviteIds.has(inv.inviteId) && inv.expiresAtMs > now,
          );
          const room = res.currentFriendRoom ?? null;
          set({
            onlineCount: res.onlineCount,
            unseenAvatarCount: res.unseenAvatarCount ?? 0,
            pendingFriendRequests: res.pendingFriendRequests,
            pendingFriendInvites: filteredInvites,
            currentFriendRoom: room,
          });
          maybeLaunchFriendRoom(room);
        } catch {
          // 静默重试，不打扰玩家
        }
      },

      setFriendRoomModalOpen: (friendRoomModalOpen) => set({ friendRoomModalOpen }),

      setCurrentFriendRoom: (room) => {
        set({ currentFriendRoom: room });
        maybeLaunchFriendRoom(room);
      },

      dismissLocalInvite: (inviteId) => {
        dismissedInviteIds.add(inviteId);
        set((s) => ({
          pendingFriendInvites: s.pendingFriendInvites.filter((inv) => inv.inviteId !== inviteId),
        }));
      },

      joinMatch: (mode, heroId, friendRoomCode) => {
        const hid = heroId ?? get().selectedHeroId;
        const isQueued = mode === CommonProto.MatchMode.MATCH_MODE_NORMAL;
        clearAllBattleTimersAndAudio();
        leftBattleToLobby = false;
        set({
          matchMode: mode,
          lastError: null,
          stateSync: null,
          settleDetail: null,
          gameOver: null,
          activeCutIns: [],
          activeDiscardAnim: null,
          activeWinDamage: null,
          activeWinVideo: null,
          settleBlockedByVideo: false,
          activeCoinBursts: [],
          activeSkillImpacts: [],
          activeMeldBursts: [],
          activeSkillNotice: null,
          activeSeatBubbles: [],
          drawGameTransitionActive: false,
          seatHpPulses: {},
          matching: isQueued,
          matchQueueSize: isQueued ? 1 : 0,
          matchStartedAt: isQueued ? Date.now() : null,
        });

        // 若在大厅停留期间服务端重启或断线，点击开始游戏时自动无缝重连并续发匹配请求
        if (get().transportState !== 'connected') {
          const loginId = get().account?.playerId || pendingLoginAccount || loadSavedSession()?.account || '';
          if (!loginId) {
            set({
              matching: false,
              matchStartedAt: null,
              screen: 'login',
              lastError: '与服务器连接已断开，请重新登录',
            });
            return;
          }
          pendingLoginAccount = loginId;
          pendingMatchAfterLogin = { heroId: hid, mode, friendRoomCode };
          triedAutoRegisterFallback = false;
          void get()
            .connect()
            .then((ok) => {
              if (!ok) {
                pendingMatchAfterLogin = null;
                set({
                  matching: false,
                  matchStartedAt: null,
                  lastError: '暂时无法连接到游戏服务器，请稍后再试',
                });
                return;
              }
              ensureClient().login(loginId, false);
            });
          return;
        }

        ensureClient().joinMatch(hid, mode, friendRoomCode ?? '');
      },

      cancelMatch: () => {
        pendingMatchAfterLogin = null;
        if (get().transportState === 'connected') {
          ensureClient().cancelMatch();
        }
        set({ matching: false, matchQueueSize: 0, matchStartedAt: null });
      },
      sendReady: (ready = true) => ensureClient().ready(ready),

      returnToLobby: () => {
        const st = get();
        const wasEliminatedOrEnded = Boolean(st.stateSync?.self?.eliminated || st.settleDetail || st.gameOver);
        const activeRoomId = st.stateSync?.roomId || st.gameStart?.roomId || st.roomState?.roomId || '';
        const shouldShowGraduation =
          st.matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL &&
          st.inOnboardingFlow &&
          wasEliminatedOrEnded;
        battlePreloadSeq++;
        clearAllBattleTimersAndAudio();
        leftBattleToLobby = true;
        set({
          screen: shouldShowGraduation ? 'onboarding' : 'lobby',
          onboardingPhase: shouldShowGraduation ? 'graduation' : 'intro',
          inOnboardingFlow: shouldShowGraduation ? st.inOnboardingFlow : false,
          resumableRoomId: !wasEliminatedOrEnded && activeRoomId ? activeRoomId : '',
          matching: false,
          matchFound: null,
          roomState: null,
          gameStart: null,
          stateSync: null,
          lastStateVersion: -1n,
          tributeReveal: null,
          inspectResult: null,
          settleDetail: null,
          gameOver: null,
          bannerText: null,
          activeCutIns: [],
          activeDiscardAnim: null,
          activeWinDamage: null,
          activeWinVideo: null,
          settleBlockedByVideo: false,
          activeCoinBursts: [],
          activeSkillImpacts: [],
          activeMeldBursts: [],
          activeSkillNotice: null,
          activeSeatBubbles: [],
          drawGameTransitionActive: false,
          seatHpPulses: {},
          lastDrawnTileId: null,
          battlePreload: { active: false, ready: true, loaded: 0, total: 0, label: '' },
        });
      },

      abandonTutorialToLobby: () => {
        // 退出新手教程局并解散服务端房间：断开当前连接使单人新手房触发 all human players offline -> room destroyed，
        // 随后无缝自动重连回学院大厅，确保无残余房间或重连弹窗。
        const loginId = get().account?.playerId || pendingLoginAccount || loadSavedSession()?.account || '';
        const keepHero = get().selectedHeroId;
        get().returnToLobby();
        set({ resumableRoomId: '', lastError: null, inOnboardingFlow: false, screen: 'lobby' });
        ensureClient().disconnect();
        if (!loginId) return;
        pendingLoginAccount = loginId;
        triedAutoRegisterFallback = false;
        window.setTimeout(() => {
          void get()
            .connect()
            .then((ok) => {
              if (!ok) return;
              set({ selectedHeroId: keepHero });
              ensureClient().login(loginId, false);
            });
        }, 220);
      },

      startOnboardingReview: () => {
        sfx.stopTutorialVoice();
        set({
          screen: 'onboarding',
          onboardingMode: 'review',
          onboardingPhase: 'intro',
          inOnboardingFlow: true,
        });
      },

      exitOnboardingReview: () => {
        sfx.stopTutorialVoice();
        set({
          screen: 'lobby',
          onboardingPhase: 'intro',
          inOnboardingFlow: false,
        });
      },

      authCompleteOnboarding: async () => {
        sfx.stopTutorialVoice();
        const token = get().accessToken;
        if (token) {
          try {
            const { profile } = await apiCompleteOnboarding(get().wsUrl, token);
            set({ authProfile: profile });
          } catch {
            // keep local transition smooth even if network blips
          }
        }
        set({
          screen: 'lobby',
          onboardingPhase: 'intro',
          onboardingMode: 'review',
          inOnboardingFlow: false,
        });
      },

      // ---- 12 类局内动作 ----
      chooseDrawCard: (chosen, replaceTarget = CommonProto.CardId.CARD_NONE) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        sfx.play(chosen === CommonProto.CardId.CARD_NONE ? 'button' : 'cardDrop');
        ensureClient().sendClientAction(
          {
            chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({
              chosen,
              replaceTarget,
            }),
          },
          `ChooseDrawCard chosen=${chosen} replace=${replaceTarget}`,
        );
      },

      redrawCard: () => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        sfx.play('cardWash');
        ensureClient().sendClientAction(
          { redrawCard: GameActionProto.RedrawCardAction.create({}) },
          'RedrawCard',
        );
      },

      playSkillCard: (cardId, params) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        sfx.play('cardWash');
        ensureClient().sendClientAction(
          {
            playSkill: GameActionProto.PlaySkillAction.create({
              cardId,
              params: params ? GameActionProto.SkillParams.create(params) : undefined,
            }),
          },
          `PlaySkillCard card=${cardId}`,
        );
      },

      playHeroSkill: (heroSkillId, params) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        sfx.play('whoosh');
        ensureClient().sendClientAction(
          {
            playSkill: GameActionProto.PlaySkillAction.create({
              heroSkillId,
              params: params ? GameActionProto.SkillParams.create(params) : undefined,
            }),
          },
          `PlayHeroSkill skill=${heroSkillId}`,
        );
      },

      endSkillPhase: (opts) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        if (!opts?.silent) {
          sfx.play('button');
        }
        if (opts?.autoSkipNotice) {
          pushLog('info', opts.autoSkipNotice, true);
        }
        ensureClient().sendClientAction(
          { endSkillPhase: GameActionProto.EndSkillPhaseAction.create({}) },
          'EndSkillPhase',
        );
      },

      declareTsumo: (declare) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        sfx.play(declare ? 'goldGet' : 'button');
        ensureClient().sendClientAction(
          { declareTsumo: GameActionProto.DeclareTsumoAction.create({ declare }) },
          `DeclareTsumo declare=${String(declare)}`,
        );
      },

      setSafeTiles: (safeTileIds) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        const prevCount = get().stateSync?.self?.safeTileIds.length ?? 0;
        sfx.play(safeTileIds.length < prevCount ? 'safeUnlock' : 'safeLock');
        ensureClient().sendClientAction(
          { setSafeTiles: GameActionProto.SetSafeTilesAction.create({ safeTileIds }) },
          `SetSafeTiles [${safeTileIds.join(',')}]`,
        );
      },

      discardTile: (tileId) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        sfx.play('tileDrop');
        ensureClient().sendClientAction(
          { discard: GameActionProto.DiscardAction.create({ tileId }) },
          `Discard tileId=${tileId}`,
        );
      },

      respondMeld: (type, useTileIds = []) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        ensureClient().sendClientAction(
          {
            respondMeld: GameActionProto.RespondMeldAction.create({
              type,
              useTileIds,
            }),
          },
          `RespondMeld type=${type} tiles=[${useTileIds.join(',')}]`,
        );
      },

      selfKan: (kanType, tileIds) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        ensureClient().sendClientAction(
          {
            selfKan: GameActionProto.SelfKanAction.create({
              kanType,
              tileIds,
            }),
          },
          `SelfKan type=${kanType} tiles=[${tileIds.join(',')}]`,
        );
      },

      tributeOffer: (tileId) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        ensureClient().sendClientAction(
          { tributeOffer: GameActionProto.TributeOfferAction.create({ tileId }) },
          `TributeOffer tileId=${tileId}`,
        );
      },

      tributeDecide: (swap, offeredTileId = -1, myTileId = -1) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        ensureClient().sendClientAction(
          {
            tributeDecide: GameActionProto.TributeDecideAction.create({
              swap,
              offeredTileId,
              myTileId,
            }),
          },
          `TributeDecide swap=${String(swap)} offered=${offeredTileId} mine=${myTileId}`,
        );
      },

      skillTargetResponse: (payload) => {
        if (get().matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) sfx.stopTutorialVoice();
        ensureClient().sendClientAction(
          {
            skillTargetResponse: GameActionProto.SkillTargetResponseAction.create({
              chosenTileIds: payload.chosenTileIds ?? [],
              chosenSuit: payload.chosenSuit ?? CommonProto.Suit.SUIT_UNKNOWN,
              chosenKindIndex: payload.chosenKindIndex ?? -1,
              chosenTargetSeat: payload.chosenTargetSeat ?? -1,
            }),
          },
          `SkillTargetResponse`,
        );
      },

      sendEmote: (emoteId) => {
        ensureClient().sendEmote(emoteId);
        // 服务端 C_EMOTE 仅向其他三家广播（不回传发送者本人），因此本地立即回显自家表情气泡并定时回收
        const selfSeat = get().stateSync?.self?.seat;
        if (selfSeat !== undefined) {
          sfx.play('click', 0.85);
          const expiresAt = Date.now() + 3200;
          set((s) => ({
            emoteBubbles: [
              ...s.emoteBubbles.filter((b) => b.seat !== selfSeat && b.expiresAt > Date.now()),
              { seat: selfSeat, emoteId, expiresAt },
            ],
          }));
          setTimeout(() => {
            const now = Date.now();
            set((s) => ({
              emoteBubbles: s.emoteBubbles.filter((b) => b.expiresAt > now),
            }));
          }, 3300);
        }
      },
      dismissInspectResult: () => set({ inspectResult: null }),
    };
  }),
);
