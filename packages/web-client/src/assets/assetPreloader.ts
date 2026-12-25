import { CommonProto } from '@mahjong-web/shared';
import {
  BACKGROUNDS,
  BATTLE_UI,
  DRAW_GAME_VIDEOS,
  getEmoteArt,
  getFlatTileArtByKind,
  getHandTileArtByKind,
  getHeroArt,
  getHeroSkillIcon,
  getHitCutInArt,
  getSkillCardIllustrationArt,
  getStatusIcon,
  getTileArtByKind,
  getTileBackArt,
  getWindIcon,
  LOBBY_UI,
  P5_UI,
  SKILL_CARD_TEMPLATES,
  type CutInEventKind,
} from './assetMap.js';
import {
  getCoreSfxUrls,
  getHeroAudioUrls,
  getPrimaryBgmUrls,
  getSecondaryBgmUrls,
  registerPreloadedAudioBufferResolver,
  registerPreloadedAudioResolver,
  sfx,
} from '../audio/sfxManager.js';
import { assetUrl } from '../config/env.js';
import { getOnboardingVoiceUrl, ONBOARDING_PAGES } from '../data/onboardingStory.js';

export interface PreloadProgress {
  loaded: number;
  total: number;
  ratio: number;
  done: boolean;
  timedOut: boolean;
}

export interface PreloadOptions {
  concurrency?: number;
  timeoutMs?: number;
  perFileTimeoutMs?: number;
  onProgress?: (progress: PreloadProgress) => void;
  loader?: (url: string) => Promise<void>;
}

const HERO_SKILL_IDS: Record<number, readonly number[]> = {
  1: [1001, 1002, 1003],
  2: [1101, 1102, 1103],
  3: [1201, 1202, 1203],
  4: [1301, 1302, 1303],
  5: [1401, 1402, 1403],
};

const ACTION_CUT_IN_KINDS: readonly CutInEventKind[] = ['chi', 'pon', 'kan', 'ron', 'tsumo'];

const STATUS_TYPES_TO_PRELOAD: readonly CommonProto.StatusType[] = [
  CommonProto.StatusType.STATUS_JINGU,
  CommonProto.StatusType.STATUS_KANGFEN,
  CommonProto.StatusType.STATUS_HUDUN,
  CommonProto.StatusType.STATUS_JINSHEN,
  CommonProto.StatusType.STATUS_YUSHENG,
  CommonProto.StatusType.STATUS_YISHANG,
  CommonProto.StatusType.STATUS_CHENGSHANG,
  CommonProto.StatusType.STATUS_SAFEBOX,
  CommonProto.StatusType.STATUS_BUDUI,
  CommonProto.StatusType.STATUS_DUIDE,
  CommonProto.StatusType.STATUS_RIICHI,
];

const WINDS_TO_PRELOAD: readonly CommonProto.Wind[] = [
  CommonProto.Wind.WIND_EAST,
  CommonProto.Wind.WIND_SOUTH,
  CommonProto.Wind.WIND_WEST,
  CommonProto.Wind.WIND_NORTH,
];

const IMAGE_EXT_RE = /\.(webp|png|jpe?g|gif|svg)(\?|#|$)/i;
const AUDIO_EXT_RE = /\.(m4a|mp3|ogg|wav)(\?|#|$)/i;
const MAX_WEB_AUDIO_BUFFER_BYTES = 512 * 1024;

const loadedUrls = new Set<string>();
const inflightPromises = new Map<string, Promise<void>>();
const retainedImages = new Map<string, HTMLImageElement>();
const preloadedAudioBlobs = new Map<string, string>();
const preloadedAudioBuffers = new Map<string, ArrayBuffer>();
const preloadedVideoBlobs = new Map<string, string>();
const inflightVideoPrefetch = new Set<string>();
let silentWarmupStarted = false;

function normalizeUrl(url: string): string {
  try {
    return encodeURI(decodeURI(url));
  } catch {
    return url;
  }
}

function dedupeUrls(urls: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    if (!raw) continue;
    const norm = normalizeUrl(raw);
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
  }
  return out;
}

export function getPreloadedAudioUrl(resolvedUrl: string): string | null {
  const direct = preloadedAudioBlobs.get(resolvedUrl);
  if (direct) return direct;
  const norm = normalizeUrl(resolvedUrl);
  return preloadedAudioBlobs.get(norm) ?? null;
}

export function getPreloadedAudioBuffer(resolvedUrl: string): ArrayBuffer | null {
  const direct = preloadedAudioBuffers.get(resolvedUrl);
  if (direct) return direct;
  const norm = normalizeUrl(resolvedUrl);
  return preloadedAudioBuffers.get(norm) ?? null;
}

export function getPreloadedVideoUrl(resolvedUrl: string): string | null {
  const direct = preloadedVideoBlobs.get(resolvedUrl);
  if (direct) return direct;
  const norm = normalizeUrl(resolvedUrl);
  return preloadedVideoBlobs.get(norm) ?? null;
}

function prefetchVideoUrls(rawUrls: readonly string[]): void {
  if (typeof fetch === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }
  const urls = rawUrls
    .map((u) => normalizeUrl(u))
    .filter((u) => !preloadedVideoBlobs.has(u) && !inflightVideoPrefetch.has(u));
  if (urls.length === 0) return;

  for (const u of urls) inflightVideoPrefetch.add(u);
  void (async () => {
    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const blob = await res.blob();
        if (!preloadedVideoBlobs.has(url)) {
          preloadedVideoBlobs.set(url, URL.createObjectURL(blob));
        }
      } catch {
        // 静默失败，播放时自动降级到原始 URL
      } finally {
        inflightVideoPrefetch.delete(url);
      }
    }
  })();
}

/**
 * 进入对局后低并发静默后台缓存本局英雄大招视频（不阻塞开局倒计时）。
 * 若尚未下载完，播放器将直接流式播放 faststart 原始 MP4。
 */
export function prefetchHeroWinVideos(heroIds: readonly number[]): void {
  const uniqueIds = Array.from(new Set(heroIds.filter((id) => id >= 1 && id <= 4)));
  const urls = uniqueIds.map((id) => {
    const name = id === 1 ? 'xiaoyao' : id === 2 ? 'xijin' : id === 3 ? 'geda' : 'ling';
    return assetUrl(`/assets/videos/${name}-win.mp4`);
  });
  prefetchVideoUrls(urls);
}

/** 低并发静默后台缓存荒牌流局过渡视频 */
export function prefetchDrawGameVideos(): void {
  prefetchVideoUrls(DRAW_GAME_VIDEOS);
}

registerPreloadedAudioResolver(getPreloadedAudioUrl);
registerPreloadedAudioBufferResolver(getPreloadedAudioBuffer);

/** 登录 / 大厅 / 匹配房间核心贴图（含伙伴档案 12 枚激活态技能图标，点开即刻渲染） */
export function getLobbyPreloadUrls(): string[] {
  const urls: string[] = [
    BACKGROUNDS.login,
    BACKGROUNDS.lobby,
    BACKGROUNDS.room,
    ...Object.values(LOBBY_UI),
    ...Object.values(P5_UI),
    BATTLE_UI.quebi,
  ];
  for (const heroId of [1, 2, 3, 4]) {
    const art = getHeroArt(heroId);
    urls.push(art.avatar, art.portraitHalf, art.portraitCard);
    for (const skillId of HERO_SKILL_IDS[heroId] ?? []) {
      const activeIcon = getHeroSkillIcon(skillId, true);
      if (activeIcon) urls.push(activeIcon);
    }
  }
  return dedupeUrls(urls);
}

/** 大厅次级图鉴资产：暗态技能图标、教官立绘、34 张麻将牌面、雀卡模板与插画 */
export function getLobbySecondaryPreloadUrls(): string[] {
  const urls: string[] = [
    getTileBackArt(),
    BATTLE_UI.tileFlatShell,
    BATTLE_UI.tileFlatBackShell,
    ...Object.values(SKILL_CARD_TEMPLATES),
  ];
  for (const heroId of [1, 2, 3, 4]) {
    for (const skillId of HERO_SKILL_IDS[heroId] ?? []) {
      const inactiveIcon = getHeroSkillIcon(skillId, false);
      if (inactiveIcon) urls.push(inactiveIcon);
    }
  }
  const npcArt = getHeroArt(5);
  urls.push(npcArt.avatar, npcArt.portraitHalf);
  for (const skillId of HERO_SKILL_IDS[5] ?? []) {
    const activeIcon = getHeroSkillIcon(skillId, true);
    const inactiveIcon = getHeroSkillIcon(skillId, false);
    if (activeIcon) urls.push(activeIcon);
    if (inactiveIcon) urls.push(inactiveIcon);
  }
  for (let kind = 0; kind < 34; kind++) {
    urls.push(getTileArtByKind(kind), getFlatTileArtByKind(kind));
  }
  for (let cardId = 1; cardId <= 20; cardId++) {
    urls.push(getSkillCardIllustrationArt(cardId));
  }
  return dedupeUrls(urls);
}

/** 指定出战英雄的局内表情包贴图（每名英雄 9 枚） */
export function getHeroEmotePreloadUrls(heroIds: readonly number[]): string[] {
  const urls: string[] = [];
  const validIds = Array.from(new Set(heroIds.filter((id) => id >= 1 && id <= 4)));
  for (const heroId of validIds) {
    for (let emoteId = 1; emoteId <= 9; emoteId++) {
      urls.push(getEmoteArt(heroId, emoteId));
    }
  }
  return dedupeUrls(urls);
}

/** 入学剧情漫画全部背景图、角色立绘与实景演示核心贴图 */
export function getOnboardingStoryPreloadUrls(): string[] {
  const urls: string[] = [
    BACKGROUNDS.tabletopConceptA,
    BATTLE_UI.compassBezel,
    BATTLE_UI.apFlame,
    BATTLE_UI.avatarFrame,
    BATTLE_UI.hpBlood,
    BATTLE_UI.npcTeaching,
  ];
  for (const page of ONBOARDING_PAGES) {
    urls.push(assetUrl(page.backgroundPath));
    if (page.portraitPath) {
      urls.push(assetUrl(page.portraitPath));
    }
  }
  for (const heroId of [3, 5]) {
    const art = getHeroArt(heroId);
    urls.push(art.avatar, art.portraitHalf);
    for (const kind of ['chi', 'pon', 'kan'] as const) {
      const cutIn = getHitCutInArt(heroId, kind);
      if (cutIn) urls.push(cutIn);
    }
  }
  return dedupeUrls(urls);
}

/** 入学剧情漫画 44 条 .m4a 角色语音 */
export function getOnboardingStoryVoiceUrls(): string[] {
  const urls: string[] = [];
  for (const page of ONBOARDING_PAGES) {
    const voiceUrl = getOnboardingVoiceUrl(page);
    if (voiceUrl) urls.push(voiceUrl);
  }
  return dedupeUrls(urls);
}

/**
 * 首屏就绪后分 4 波低并发静默后台预热全部关键图标、BGM、语音、牌面、表情与视频，
 * 保证玩家点击图鉴、查看入学剧情、进入对局或触发 NPC 语音时几乎零感知等待。
 */
export function startSilentBackgroundWarmup(): void {
  if (silentWarmupStarted) return;
  silentWarmupStarted = true;
  void (async () => {
    try {
      // Wave 1: 大厅次级图鉴（规则手册牌面、雀卡插画、暗态技能图标与教官头像）
      await preloadAssets(getLobbySecondaryPreloadUrls(), { concurrency: 3 });

      // Wave 2: 首选 BGM + 核心音效 + 全角色/NPC 语音，并触发 Web Audio 预解码
      const allHeroAudio = [1, 2, 3, 4, 5].flatMap((id) => getHeroAudioUrls(id));
      const coreSfx = getCoreSfxUrls();
      await preloadAssets([...getPrimaryBgmUrls(), ...coreSfx, ...allHeroAudio], { concurrency: 3 });
      sfx.warmDecodeAudioUrls([...coreSfx, ...allHeroAudio]);

      // Wave 3: 全部对局通用素材 + 入学剧情图片 + 5 名英雄立绘/切入图 + 表情包
      await preloadAssets(
        [
          ...getBattleCommonPreloadUrls(),
          ...getOnboardingStoryPreloadUrls(),
          ...getHeroBattlePreloadUrls([1, 2, 3, 4, 5]),
          ...getHeroEmotePreloadUrls([1, 2, 3, 4]),
        ],
        { concurrency: 3 },
      );

      // Wave 4: 其余 BGM + 入学剧情语音预解码 + 全屏大招与流局视频后台缓存
      const storyVoices = getOnboardingStoryVoiceUrls();
      await preloadAssets([...getSecondaryBgmUrls(), ...storyVoices], { concurrency: 2 });
      sfx.warmDecodeAudioUrls(storyVoices);
      prefetchHeroWinVideos([1, 2, 3, 4]);
      prefetchDrawGameVideos();
    } catch {
      // 静默预热失败不影响正常游玩，按需播放/加载兜底
    }
  })();
}

/** 所有对局共用的牌面、桌布、UI 边框、技能卡底图/插画、状态图标与基础音效 */
export function getBattleCommonPreloadUrls(): string[] {
  const urls: string[] = [
    BACKGROUNDS.battle,
    BACKGROUNDS.battleClubroom,
    BACKGROUNDS.tabletop25d,
    BACKGROUNDS.tabletopConceptA,
    BATTLE_UI.avatarFrame,
    BATTLE_UI.compassBezel,
    BATTLE_UI.cornerSlash,
    BATTLE_UI.tileHandShell,
    BATTLE_UI.tileHandBackShell,
    BATTLE_UI.tileFlatShell,
    BATTLE_UI.tileFlatBackShell,
    BATTLE_UI.hpFrame,
    BATTLE_UI.hpBlood,
    BATTLE_UI.apFlame,
    BATTLE_UI.quebi,
    BATTLE_UI.outStamp,
    BATTLE_UI.emoteBubble,
    BATTLE_UI.tutorialHand,
    BATTLE_UI.npcTeaching,
    ...BATTLE_UI.discardHandFrames,
    getTileBackArt(),
    ...Object.values(SKILL_CARD_TEMPLATES),
    ...getCoreSfxUrls(),
  ];
  for (let kind = 0; kind < 34; kind++) {
    urls.push(getTileArtByKind(kind), getHandTileArtByKind(kind), getFlatTileArtByKind(kind));
  }
  for (let cardId = 1; cardId <= 20; cardId++) {
    urls.push(getSkillCardIllustrationArt(cardId));
  }
  for (const wind of WINDS_TO_PRELOAD) {
    urls.push(getWindIcon(wind));
  }
  for (const st of STATUS_TYPES_TO_PRELOAD) {
    urls.push(getStatusIcon(st));
  }
  urls.push(
    getStatusIcon(CommonProto.StatusType.STATUS_QUE_SUIT, CommonProto.Suit.SUIT_WAN),
    getStatusIcon(CommonProto.StatusType.STATUS_QUE_SUIT, CommonProto.Suit.SUIT_TONG),
    getStatusIcon(CommonProto.StatusType.STATUS_QUE_SUIT, CommonProto.Suit.SUIT_TIAO),
  );
  return dedupeUrls(urls);
}

/** 指定出战英雄的头像、立绘、技能图标、切入图与角色语音 */
export function getHeroBattlePreloadUrls(heroIds: readonly number[]): string[] {
  const urls: string[] = [];
  const validIds = Array.from(new Set(heroIds.filter((id) => id >= 1 && id <= 5)));
  for (const heroId of validIds) {
    const art = getHeroArt(heroId);
    urls.push(art.avatar, art.avatarDead, art.portraitHalf, art.loseIllustration);
    for (const kind of ACTION_CUT_IN_KINDS) {
      const cutIn = getHitCutInArt(heroId, kind);
      if (cutIn) urls.push(cutIn);
    }
    for (const skillId of HERO_SKILL_IDS[heroId] ?? []) {
      const activeIcon = getHeroSkillIcon(skillId, true);
      const inactiveIcon = getHeroSkillIcon(skillId, false);
      if (activeIcon) urls.push(activeIcon);
      if (inactiveIcon) urls.push(inactiveIcon);
      const skillCutIn = getHitCutInArt(heroId, 'skill', skillId);
      if (skillCutIn) urls.push(skillCutIn);
    }
    urls.push(...getHeroAudioUrls(heroId));
  }
  return dedupeUrls(urls);
}

/** 新手实战教程所需的教官贴图与咯哒/爱麻鹅资产（实战局改为纯文字指引，不预加载对局语音） */
export function getTutorialPreloadUrls(): string[] {
  return dedupeUrls([
    BATTLE_UI.npcTeaching,
    ...getHeroBattlePreloadUrls([3, 5]),
  ]);
}

/** 检查指定 URL 集合是否已全部预加载完成 */
export function areAssetsPreloaded(urls: readonly string[]): boolean {
  const unique = dedupeUrls(urls);
  return unique.every((u) => loadedUrls.has(u));
}

function loadImage(url: string, perFileTimeoutMs: number): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve();
  return new Promise<void>((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      resolve();
    };
    const timer =
      perFileTimeoutMs > 0
        ? setTimeout(() => {
            finish();
          }, perFileTimeoutMs)
        : null;
    img.decoding = 'async';
    img.onload = () => {
      retainedImages.set(url, img);
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(finish);
      } else {
        finish();
      }
    };
    img.onerror = () => {
      finish();
    };
    img.src = url;
  });
}

async function loadAudioBlob(url: string, perFileTimeoutMs: number): Promise<void> {
  if (typeof fetch === 'undefined') return;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && perFileTimeoutMs > 0
      ? setTimeout(() => {
          controller.abort();
        }, perFileTimeoutMs)
      : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return;
    const ab = await res.arrayBuffer();
    if (ab.byteLength > 0 && ab.byteLength <= MAX_WEB_AUDIO_BUFFER_BYTES && !preloadedAudioBuffers.has(url)) {
      preloadedAudioBuffers.set(url, ab);
    }
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const prev = preloadedAudioBlobs.get(url);
      if (!prev) {
        const contentType = res.headers.get('content-type') || 'audio/mp4';
        const blob = new Blob([ab], { type: contentType });
        preloadedAudioBlobs.set(url, URL.createObjectURL(blob));
      }
    }
  } catch {
    // 单个音频预加载失败时降级到原始 URL 在线播放，不阻塞流程
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

async function defaultAssetLoader(url: string, perFileTimeoutMs: number): Promise<void> {
  if (AUDIO_EXT_RE.test(url)) {
    await loadAudioBlob(url, perFileTimeoutMs);
    return;
  }
  if (IMAGE_EXT_RE.test(url)) {
    await loadImage(url, perFileTimeoutMs);
    return;
  }
  if (typeof fetch !== 'undefined') {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer =
      controller && perFileTimeoutMs > 0 ? setTimeout(() => controller.abort(), perFileTimeoutMs) : null;
    try {
      await fetch(url, controller ? { signal: controller.signal } : undefined);
    } catch {
      // ignore
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }
}

/**
 * 并发预加载资源并实时回调进度（去重、内存缓存、单文件失败不阻塞、整体支持超时兜底）
 */
export async function preloadAssets(
  urls: readonly string[],
  options: PreloadOptions = {},
): Promise<PreloadProgress> {
  const unique = dedupeUrls(urls);
  const total = unique.length;
  const onProgress = options.onProgress;

  if (total === 0) {
    const empty: PreloadProgress = { loaded: 0, total: 0, ratio: 1, done: true, timedOut: false };
    onProgress?.(empty);
    return empty;
  }

  const concurrency = Math.max(1, options.concurrency ?? 8);
  const perFileTimeoutMs = options.perFileTimeoutMs ?? 10000;
  const timeoutMs = options.timeoutMs ?? 0;
  const loader = options.loader ?? ((u: string) => defaultAssetLoader(u, perFileTimeoutMs));

  let loaded = 0;
  const pending: string[] = [];
  for (const u of unique) {
    if (loadedUrls.has(u)) {
      loaded++;
    } else {
      pending.push(u);
    }
  }

  const emit = (done: boolean, timedOut: boolean): PreloadProgress => {
    const p: PreloadProgress = {
      loaded,
      total,
      ratio: Math.min(1, loaded / total),
      done,
      timedOut,
    };
    onProgress?.(p);
    return p;
  };

  if (pending.length === 0) {
    return emit(true, false);
  }

  emit(false, false);

  let cursor = 0;
  let resolvedByTimeout = false;

  const loadOne = (url: string): Promise<void> => {
    if (loadedUrls.has(url)) return Promise.resolve();
    const existing = inflightPromises.get(url);
    if (existing) return existing;
    const promise = Promise.resolve()
      .then(() => loader(url))
      .catch(() => {
        // 单项加载异常吞掉，保证其余资源正常就绪
      })
      .finally(() => {
        loadedUrls.add(url);
        inflightPromises.delete(url);
      });
    inflightPromises.set(url, promise);
    return promise;
  };

  const workers = Array.from({ length: Math.min(concurrency, pending.length) }, async () => {
    while (cursor < pending.length) {
      const url = pending[cursor++]!;
      await loadOne(url);
      loaded = Math.min(total, loaded + 1);
      if (!resolvedByTimeout) {
        emit(false, false);
      }
    }
  });

  const allDonePromise = Promise.all(workers).then(() => false);

  if (timeoutMs > 0) {
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<boolean>((resolve) => {
      timeoutHandle = setTimeout(() => resolve(true), timeoutMs);
    });
    const timedOut = await Promise.race([allDonePromise, timeoutPromise]);
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
    resolvedByTimeout = timedOut;
    return emit(true, timedOut);
  }

  await allDonePromise;
  return emit(true, false);
}

/** 仅供单元测试清理内存缓存状态 */
export function resetPreloadCacheForTest(): void {
  loadedUrls.clear();
  inflightPromises.clear();
  retainedImages.clear();
  for (const blobUrl of preloadedAudioBlobs.values()) {
    try {
      URL.revokeObjectURL(blobUrl);
    } catch {
      // ignore
    }
  }
  preloadedAudioBlobs.clear();
  preloadedAudioBuffers.clear();
  for (const blobUrl of preloadedVideoBlobs.values()) {
    try {
      URL.revokeObjectURL(blobUrl);
    } catch {
      // ignore
    }
  }
  preloadedVideoBlobs.clear();
  inflightVideoPrefetch.clear();
  silentWarmupStarted = false;
}
