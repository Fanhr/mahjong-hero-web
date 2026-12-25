import { assetUrl } from '../config/env.js';

export type SfxKey =
  | 'tileDrop'
  | 'tileWash'
  | 'safeLock'
  | 'safeUnlock'
  | 'cardDrop'
  | 'cardWash'
  | 'button'
  | 'buttonAlt'
  | 'click'
  | 'diceRoll'
  | 'goldGet'
  | 'whoosh'
  | 'knock'
  | 'hitCharacter'
  | 'error';

export type BgmScene = 'none' | 'lobby' | 'battle';
export type HeroActionVoice = 'chi' | 'pon' | 'kan' | 'ron' | 'tsumo';

const SFX_URLS: Record<SfxKey, string> = {
  tileDrop: '/assets/audio/sfx/mahjong-drop.m4a',
  tileWash: '/assets/audio/sfx/mahjong-wash.m4a',
  safeLock: '/assets/audio/sfx/safe-mahjong-lock.m4a',
  safeUnlock: '/assets/audio/sfx/safe-mahjong-unlock.m4a',
  cardDrop: '/assets/audio/sfx/card-drop.m4a',
  cardWash: '/assets/audio/sfx/card-wash.m4a',
  button: '/assets/audio/sfx/button-click.m4a',
  buttonAlt: '/assets/audio/sfx/button-click2.m4a',
  click: '/assets/audio/sfx/bubble-click.m4a',
  diceRoll: '/assets/audio/sfx/dice-roll.m4a',
  goldGet: '/assets/audio/sfx/gold-get.m4a',
  whoosh: '/assets/audio/sfx/whoosh.m4a',
  knock: '/assets/audio/sfx/single-knock.m4a',
  hitCharacter: '/assets/audio/characters/Basic_Issue/Hit-Character.m4a',
  error: '/assets/audio/sfx/error.m4a',
};

const BGM_PLAYLISTS: Record<Exclude<BgmScene, 'none'>, string[]> = {
  lobby: [
    '/assets/audio/bgm/Lobby-1.m4a',
    '/assets/audio/bgm/Lobby-2.m4a',
    '/assets/audio/bgm/Lobby-3.m4a',
  ],
  battle: [
    '/assets/audio/bgm/Battle-1.m4a',
    '/assets/audio/bgm/Battle-2.m4a',
    '/assets/audio/bgm/Battle-3.m4a',
    '/assets/audio/bgm/Battle-4.m4a',
  ],
};

const HERO_VOICE_PREFIX: Record<number, string> = {
  1: 'XiaoYao',
  2: 'XiJin',
  3: 'GeDa',
  4: 'Mio',
  5: 'AiMaE',
};

const HERO_ACTION_SUFFIX: Record<HeroActionVoice, string> = {
  chi: 'Chi',
  pon: 'Peng',
  kan: 'Gang',
  ron: 'HuLa',
  tsumo: 'ZiMo',
};

/** 英雄专属和牌冲击特效音（对应五大学派/角色风格） */
const HERO_WIN_ELEMENT_SFX: Record<number, string> = {
  1: '/assets/audio/characters/Basic_Issue/Hu-Fire.m4a', // 小幺 · 烈焰学院
  2: '/assets/audio/characters/Basic_Issue/Hu-Flow.m4a', // 汐金 · 观澜学院
  3: '/assets/audio/characters/Basic_Issue/Hu-Canon.m4a', // 咯哒 · 山鸣学院
  4: '/assets/audio/characters/Basic_Issue/Hu-Electric.m4a', // 澪 · 静水/雷电
  5: '/assets/audio/characters/Basic_Issue/Hu-Basic-Sword.m4a', // 爱麻鹅 · 陪练
};

/** 英雄专属技能语音（1:1 对齐 KPL EventPerformer.cs 与 CharacterVoice 表） */
const HERO_SKILL_VOICE_URLS: Record<number, string> = {
  1001: '/assets/audio/characters/Skills/XiaoYao-TiaoShi.m4a',
  1002: '/assets/audio/characters/Skills/XiaoYao-DingQue.m4a',
  1003: '/assets/audio/characters/Skills/XiaoYao-XiongBian.m4a',
  1101: '/assets/audio/characters/Skills/XiJin-SanJinDao.m4a',
  1102: '/assets/audio/characters/Skills/XiJin-DuoJin.m4a',
  1103: '/assets/audio/characters/Skills/XiJin-LianJin.m4a',
  1201: '/assets/audio/characters/Skills/GeDa-ChongFengJi.m4a',
  1202: '/assets/audio/characters/Skills/GeDa-FanJi.m4a',
  1203: '/assets/audio/characters/Skills/GeDa-ShengDan.m4a',
  1301: '/assets/audio/characters/Skills/Mio-WuHui.m4a',
  1303: '/assets/audio/characters/Skills/Mio-Riichi.m4a',
  1401: '/assets/audio/characters/Skills/AiMaE-RuiXue.m4a',
  1402: '/assets/audio/characters/Skills/AiMaE-WenZhong.m4a',
  1403: '/assets/audio/characters/Skills/AiMaE-HuiGou.m4a',
};

const HERO_SKILL_IDS_BY_HERO: Record<number, readonly number[]> = {
  1: [1001, 1002, 1003],
  2: [1101, 1102, 1103],
  3: [1201, 1202, 1203],
  4: [1301, 1303],
  5: [1401, 1402, 1403],
};

let preloadedAudioResolver: ((resolvedUrl: string) => string | null) | null = null;
let preloadedAudioBufferResolver: ((resolvedUrl: string) => ArrayBuffer | null) | null = null;

/** 注册预加载音频 Blob URL 查找器（避免 sfxManager 与 assetPreloader 循环依赖） */
export function registerPreloadedAudioResolver(
  resolver: ((resolvedUrl: string) => string | null) | null,
): void {
  preloadedAudioResolver = resolver;
}

/** 注册预加载音频 ArrayBuffer 查找器（供 Web Audio 无延迟解码播放） */
export function registerPreloadedAudioBufferResolver(
  resolver: ((resolvedUrl: string) => ArrayBuffer | null) | null,
): void {
  preloadedAudioBufferResolver = resolver;
}

/** 导出核心首选 BGM（大厅首曲与轻体积对局前两曲） */
export function getPrimaryBgmUrls(): string[] {
  return [
    '/assets/audio/bgm/Lobby-1.m4a',
    '/assets/audio/bgm/Battle-1.m4a',
    '/assets/audio/bgm/Battle-2.m4a',
  ].map((u) => assetUrl(u));
}

/** 导出进入对局前必备的首选对局 BGM */
export function getPrimaryBattleBgmUrls(): string[] {
  return ['/assets/audio/bgm/Battle-1.m4a'].map((u) => assetUrl(u));
}

/** 导出其余次要 BGM（静默后台第四波缓存） */
export function getSecondaryBgmUrls(): string[] {
  return [
    '/assets/audio/bgm/Lobby-2.m4a',
    '/assets/audio/bgm/Lobby-3.m4a',
    '/assets/audio/bgm/Battle-3.m4a',
    '/assets/audio/bgm/Battle-4.m4a',
  ].map((u) => assetUrl(u));
}

/** 导出核心战斗/UI 音效的完整 URL 列表（供资产预加载器缓存） */
export function getCoreSfxUrls(): string[] {
  return Object.values(SFX_URLS).map((u) => assetUrl(u));
}

/** 导出指定英雄的动作语音、和牌元素音与专属技能语音 URL 列表（供预加载器缓存） */
export function getHeroAudioUrls(heroId: number): string[] {
  const prefix = HERO_VOICE_PREFIX[heroId] ?? 'AiMaE';
  const urls: string[] = [];
  for (const suffix of Object.values(HERO_ACTION_SUFFIX)) {
    urls.push(assetUrl(`/assets/audio/characters/Basic_Issue/${prefix}-${suffix}.m4a`));
  }
  const winSfx = HERO_WIN_ELEMENT_SFX[heroId] ?? HERO_WIN_ELEMENT_SFX[5]!;
  urls.push(assetUrl(winSfx));
  for (const skillId of HERO_SKILL_IDS_BY_HERO[heroId] ?? []) {
    const skillUrl = HERO_SKILL_VOICE_URLS[skillId];
    if (skillUrl) urls.push(assetUrl(skillUrl));
  }
  if (heroId === 3) {
    urls.push(assetUrl('/assets/audio/characters/Skills/GeDa-ChongFengJi-Fail.m4a'));
  }
  return Array.from(new Set(urls));
}

const MUTE_KEY = 'mh_web_sfx_muted';
const BGM_VOL_KEY = 'mh_web_bgm_vol';
const SFX_VOL_KEY = 'mh_web_sfx_vol';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function loadSavedNumber(key: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? clamp01(n) : fallback;
  } catch {
    return fallback;
  }
}

/** Fisher-Yates 洗牌队列：复刻 KPL AudioManager.BgmPlaylist，保证不重复连播并优先选择已缓存曲目 */
export class ShufflePlaylist {
  private bag: string[] = [];
  private cursor = 0;
  private lastUrl: string | null = null;

  constructor(private readonly tracks: readonly string[]) {}

  next(isPreferred?: (url: string) => boolean): string | null {
    if (this.tracks.length === 0) return null;
    if (this.cursor >= this.bag.length) {
      this.bag = [...this.tracks];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j]!, this.bag[i]!];
      }
      if (this.bag.length > 1 && this.bag[0] === this.lastUrl) {
        const swap = 1 + Math.floor(Math.random() * (this.bag.length - 1));
        [this.bag[0], this.bag[swap]] = [this.bag[swap]!, this.bag[0]!];
      }
      this.cursor = 0;
    }
    if (isPreferred && !isPreferred(this.bag[this.cursor]!)) {
      for (let k = this.cursor + 1; k < this.bag.length; k++) {
        const candidate = this.bag[k]!;
        if (isPreferred(candidate) && (this.bag.length <= 1 || candidate !== this.lastUrl)) {
          [this.bag[this.cursor], this.bag[k]] = [this.bag[k]!, this.bag[this.cursor]!];
          break;
        }
      }
    }
    this.lastUrl = this.bag[this.cursor++] ?? null;
    return this.lastUrl;
  }
}

export interface AudioSnapshot {
  muted: boolean;
  bgmVolume: number;
  sfxVolume: number;
  bgmScene: BgmScene;
  currentTrackName: string | null;
  autoplayBlocked: boolean;
}

class AudioManager {
  private muted = false;
  private bgmVolume = 0.34;
  private sfxVolume = 0.72;
  private bgmDucked = false;
  private bgmScene: BgmScene = 'none';
  private activeBgm: HTMLAudioElement | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private bgmFadeOutTimer: ReturnType<typeof setInterval> | null = null;
  private bgmSwitchSeq = 0;
  private currentTrackUrl: string | null = null;
  private autoplayBlocked = false;
  private globalUnlockInstalled = false;
  private audioCtx: AudioContext | null = null;
  private activeTutorialVoice: HTMLAudioElement | null = null;
  private activeTutorialBufferSource: AudioBufferSourceNode | null = null;
  private pendingAutoplayTutorialVoice: { seq: number; url: string; volumeScale: number } | null = null;
  private tutorialVoiceSeq = 0;
  private readonly decodedBuffers = new Map<string, AudioBuffer>();
  private readonly decodingInFlight = new Map<string, Promise<AudioBuffer | null>>();
  private readonly pendingWarmDecodeUrls = new Set<string>();
  private readonly activeBufferSources = new Set<AudioBufferSourceNode>();
  private readonly activeSfxAudios = new Set<HTMLAudioElement>();
  private readonly listeners = new Set<() => void>();

  private readonly playlists: Record<Exclude<BgmScene, 'none'>, ShufflePlaylist> = {
    lobby: new ShufflePlaylist(BGM_PLAYLISTS.lobby),
    battle: new ShufflePlaylist(BGM_PLAYLISTS.battle),
  };

  private readonly gestureUnlockHandler = (): void => {
    const ctx = this.ensureAudioContext();
    if (ctx && ctx.state === 'running') {
      this.flushPendingWarmDecodes();
    } else if (ctx) {
      void ctx
        .resume()
        .then(() => {
          this.flushPendingWarmDecodes();
          this.maybeRemoveGlobalGestureUnlock();
        })
        .catch(() => {
          // ignore
        });
    }
    if (this.autoplayBlocked && !this.muted && this.bgmScene !== 'none') {
      this.resumeActiveBgm();
    }
    if (this.pendingAutoplayTutorialVoice && !this.muted) {
      const pending = this.pendingAutoplayTutorialVoice;
      this.pendingAutoplayTutorialVoice = null;
      if (pending.seq === this.tutorialVoiceSeq) {
        this.playTutorialVoice(pending.url, pending.volumeScale);
      }
    }
    this.maybeRemoveGlobalGestureUnlock();
  };

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = window.localStorage.getItem(MUTE_KEY) === '1';
      } catch {
        this.muted = false;
      }
      this.bgmVolume = loadSavedNumber(BGM_VOL_KEY, 0.34);
      this.sfxVolume = loadSavedNumber(SFX_VOL_KEY, 0.72);
      this.installGlobalGestureUnlock();
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  getSnapshot(): AudioSnapshot {
    const trackName = this.currentTrackUrl
      ? this.currentTrackUrl.split('/').pop()?.replace(/\.m4a$/i, '') ?? null
      : null;
    return {
      muted: this.muted,
      bgmVolume: this.bgmVolume,
      sfxVolume: this.sfxVolume,
      bgmScene: this.bgmScene,
      currentTrackName: trackName,
      autoplayBlocked: this.autoplayBlocked,
    };
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  private installGlobalGestureUnlock(): void {
    if (this.globalUnlockInstalled || typeof window === 'undefined') return;
    this.globalUnlockInstalled = true;
    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('pointerdown', this.gestureUnlockHandler, opts);
    window.addEventListener('touchstart', this.gestureUnlockHandler, opts);
    window.addEventListener('keydown', this.gestureUnlockHandler, opts);
  }

  private maybeRemoveGlobalGestureUnlock(): void {
    if (!this.globalUnlockInstalled || typeof window === 'undefined') return;
    const ctxReady = !this.audioCtx || this.audioCtx.state === 'running';
    if (ctxReady && !this.autoplayBlocked && !this.pendingAutoplayTutorialVoice) {
      this.globalUnlockInstalled = false;
      window.removeEventListener('pointerdown', this.gestureUnlockHandler, true);
      window.removeEventListener('touchstart', this.gestureUnlockHandler, true);
      window.removeEventListener('keydown', this.gestureUnlockHandler, true);
    }
  }

  private ensureGestureUnlock(): void {
    this.installGlobalGestureUnlock();
  }

  private ensureBgmElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.activeBgm) {
      const el = new Audio();
      el.preload = 'auto';
      this.activeBgm = el;
    }
    return this.activeBgm;
  }

  private clearBgmTimers(): void {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.bgmFadeOutTimer) {
      clearInterval(this.bgmFadeOutTimer);
      this.bgmFadeOutTimer = null;
    }
  }

  private effectiveBgmVolume(): number {
    return this.bgmDucked ? clamp01(this.bgmVolume * 0.15) : this.bgmVolume;
  }

  /** 全屏大招/胜利视频播放期间压低 BGM，避免音轨抢戏 */
  setBgmDuck(ducked: boolean): void {
    this.bgmDucked = ducked;
    if (this.activeBgm && !this.muted) {
      this.activeBgm.volume = this.effectiveBgmVolume();
    }
  }

  private resumeActiveBgm(): void {
    if (this.muted || this.bgmScene === 'none') return;
    if (this.activeBgm && this.currentTrackUrl && this.activeBgm.src) {
      this.activeBgm.volume = this.effectiveBgmVolume();
      void this.activeBgm
        .play()
        .then(() => {
          this.autoplayBlocked = false;
          this.maybeRemoveGlobalGestureUnlock();
          this.emit();
        })
        .catch(() => {
          this.autoplayBlocked = true;
          this.installGlobalGestureUnlock();
          this.emit();
        });
    } else {
      this.startNextTrack(this.bgmScene, 350);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // ignore
      }
    }
    if (muted) {
      this.stopAllSfx();
    }
    if (this.activeBgm) {
      if (muted) {
        this.clearBgmTimers();
        this.activeBgm.pause();
      } else if (this.bgmScene !== 'none') {
        this.resumeActiveBgm();
      }
    } else if (!muted && this.bgmScene !== 'none') {
      this.startNextTrack(this.bgmScene, 350);
    }
    this.emit();
  }

  setBgmVolume(vol: number): void {
    this.bgmVolume = clamp01(vol);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(BGM_VOL_KEY, String(this.bgmVolume));
      } catch {
        // ignore
      }
    }
    if (this.activeBgm && !this.muted) {
      this.activeBgm.volume = this.effectiveBgmVolume();
    }
    this.emit();
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = clamp01(vol);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SFX_VOL_KEY, String(this.sfxVolume));
      } catch {
        // ignore
      }
    }
    this.emit();
  }

  /** 切换场景 BGM（同一场景不重头打断；复用常驻音频元素以保留移动端手势解锁） */
  setBgmScene(scene: BgmScene): void {
    if (scene === this.bgmScene) {
      if (this.autoplayBlocked && !this.muted && scene !== 'none') {
        this.ensureGestureUnlock();
      }
      return;
    }
    this.bgmScene = scene;
    if (scene === 'none') {
      const seq = ++this.bgmSwitchSeq;
      this.clearBgmTimers();
      this.currentTrackUrl = null;
      const bgm = this.activeBgm;
      if (bgm && !bgm.paused) {
        const startVol = bgm.volume;
        const steps = 6;
        let step = 0;
        this.bgmFadeOutTimer = setInterval(() => {
          if (seq !== this.bgmSwitchSeq) {
            if (this.bgmFadeOutTimer) clearInterval(this.bgmFadeOutTimer);
            this.bgmFadeOutTimer = null;
            return;
          }
          step++;
          try {
            bgm.volume = clamp01(startVol * Math.max(0, 1 - step / steps));
          } catch {
            // ignore
          }
          if (step >= steps) {
            if (this.bgmFadeOutTimer) clearInterval(this.bgmFadeOutTimer);
            this.bgmFadeOutTimer = null;
            try {
              bgm.pause();
            } catch {
              // ignore
            }
          }
        }, 40);
      }
      this.emit();
      return;
    }
    this.startNextTrack(scene, 450);
  }

  /** 手动切到当前场景洗牌队列的下一首 BGM */
  nextBgmTrack(): void {
    if (this.bgmScene === 'none') return;
    this.startNextTrack(this.bgmScene, 350);
  }

  private startNextTrack(scene: Exclude<BgmScene, 'none'>, fadeDurationMs: number): void {
    const url = this.playlists[scene].next((u) => Boolean(preloadedAudioResolver?.(assetUrl(u))));
    if (!url) return;
    const bgm = this.ensureBgmElement();
    if (!bgm) return;

    const seq = ++this.bgmSwitchSeq;
    this.clearBgmTimers();

    const resolved = assetUrl(url);
    const src = preloadedAudioResolver?.(resolved) ?? encodeURI(resolved);
    this.currentTrackUrl = url;
    this.emit();

    const beginPlayback = () => {
      if (seq !== this.bgmSwitchSeq || this.bgmScene !== scene) return;
      bgm.onended = () => {
        if (this.activeBgm === bgm && this.bgmScene === scene && seq === this.bgmSwitchSeq) {
          this.startNextTrack(scene, 250);
        }
      };
      bgm.src = src;
      try {
        bgm.currentTime = 0;
      } catch {
        // ignore
      }
      bgm.volume = 0;

      if (this.muted) {
        bgm.pause();
        return;
      }

      void bgm
        .play()
        .then(() => {
          if (seq !== this.bgmSwitchSeq || this.muted) return;
          this.autoplayBlocked = false;
          this.maybeRemoveGlobalGestureUnlock();
          this.emit();
          const steps = Math.max(1, Math.round(fadeDurationMs / 35));
          let step = 0;
          this.fadeTimer = setInterval(() => {
            step++;
            if (seq !== this.bgmSwitchSeq || this.activeBgm !== bgm || this.muted) {
              if (this.fadeTimer) clearInterval(this.fadeTimer);
              this.fadeTimer = null;
              return;
            }
            bgm.volume = clamp01(this.effectiveBgmVolume() * Math.min(1, step / steps));
            if (step >= steps) {
              if (this.fadeTimer) clearInterval(this.fadeTimer);
              this.fadeTimer = null;
            }
          }, 35);
        })
        .catch(() => {
          if (seq !== this.bgmSwitchSeq) return;
          // 浏览器首次手势前阻止自动播放：记录状态并在首个点击/触摸/按键后无缝续播
          this.autoplayBlocked = true;
          this.installGlobalGestureUnlock();
          this.emit();
        });
    };

    if (!bgm.paused && bgm.currentSrc && bgm.volume > 0.01) {
      const startVol = bgm.volume;
      const steps = 4;
      let step = 0;
      this.bgmFadeOutTimer = setInterval(() => {
        if (seq !== this.bgmSwitchSeq) {
          if (this.bgmFadeOutTimer) clearInterval(this.bgmFadeOutTimer);
          this.bgmFadeOutTimer = null;
          return;
        }
        step++;
        try {
          bgm.volume = clamp01(startVol * Math.max(0, 1 - step / steps));
        } catch {
          // ignore
        }
        if (step >= steps) {
          if (this.bgmFadeOutTimer) clearInterval(this.bgmFadeOutTimer);
          this.bgmFadeOutTimer = null;
          try {
            bgm.pause();
          } catch {
            // ignore
          }
          beginPlayback();
        }
      }, 40);
    } else {
      beginPlayback();
    }
  }

  private normalizeAudioKey(resolvedUrl: string): string {
    try {
      return encodeURI(decodeURI(resolvedUrl));
    } catch {
      return resolvedUrl;
    }
  }

  /** 将已预加载的短音频提前解码为 AudioBuffer，实现 0ms 延迟与移动端 WebSocket 零拦截播放 */
  warmDecodeAudioUrls(urls: readonly string[]): void {
    for (const raw of urls) {
      const key = this.normalizeAudioKey(assetUrl(raw));
      if (this.decodedBuffers.has(key) || this.decodingInFlight.has(key)) continue;
      if (!this.audioCtx || this.audioCtx.state !== 'running') {
        this.pendingWarmDecodeUrls.add(key);
        continue;
      }
      void this.decodeUrlToBuffer(key);
    }
  }

  private flushPendingWarmDecodes(): void {
    if (!this.audioCtx || this.audioCtx.state !== 'running') return;
    if (this.pendingWarmDecodeUrls.size === 0) return;
    const batch = Array.from(this.pendingWarmDecodeUrls);
    this.pendingWarmDecodeUrls.clear();
    let cursor = 0;
    const workers = Array.from({ length: Math.min(4, batch.length) }, async () => {
      while (cursor < batch.length) {
        const key = batch[cursor++]!;
        await this.decodeUrlToBuffer(key);
      }
    });
    void Promise.all(workers);
  }

  private async decodeUrlToBuffer(key: string): Promise<AudioBuffer | null> {
    const cached = this.decodedBuffers.get(key);
    if (cached) return cached;
    const inflight = this.decodingInFlight.get(key);
    if (inflight) return inflight;
    const ctx = this.audioCtx;
    if (!ctx || ctx.state !== 'running') return null;
    const ab = preloadedAudioBufferResolver?.(key);
    if (!ab) return null;

    const promise = ctx
      .decodeAudioData(ab.slice(0))
      .then((buf) => {
        this.decodedBuffers.set(key, buf);
        return buf;
      })
      .catch(() => null)
      .finally(() => {
        this.decodingInFlight.delete(key);
      });
    this.decodingInFlight.set(key, promise);
    return promise;
  }

  private playWebAudioBuffer(buffer: AudioBuffer, volumeScale: number, isTutorial: boolean): boolean {
    const ctx = this.audioCtx;
    if (!ctx || ctx.state !== 'running') return false;
    try {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = clamp01(this.sfxVolume * volumeScale);
      source.connect(gain);
      gain.connect(ctx.destination);
      if (isTutorial) {
        this.activeTutorialBufferSource = source;
      } else {
        this.activeBufferSources.add(source);
      }
      source.onended = () => {
        if (isTutorial) {
          if (this.activeTutorialBufferSource === source) {
            this.activeTutorialBufferSource = null;
          }
        } else {
          this.activeBufferSources.delete(source);
        }
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
      source.start(0);
      return true;
    } catch {
      return false;
    }
  }

  private playHtmlAudioSfx(resolved: string, volumeScale: number): void {
    if (typeof Audio === 'undefined') return;
    try {
      const src = preloadedAudioResolver?.(resolved) ?? encodeURI(resolved);
      const audio = new Audio(src);
      audio.volume = clamp01(this.sfxVolume * volumeScale);
      const cleanup = () => {
        this.activeSfxAudios.delete(audio);
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      this.activeSfxAudios.add(audio);
      void audio.play().catch(() => {
        cleanup();
      });
    } catch {
      // Ignore in non-DOM test environments
    }
  }

  playUrl(url: string, volumeScale = 1): void {
    if (this.muted) return;
    const resolved = assetUrl(url);
    const key = this.normalizeAudioKey(resolved);

    if (this.audioCtx?.state === 'running') {
      const cached = this.decodedBuffers.get(key);
      if (cached && this.playWebAudioBuffer(cached, volumeScale, false)) {
        return;
      }
      if (preloadedAudioBufferResolver?.(key)) {
        void this.decodeUrlToBuffer(key).then((buf) => {
          if (this.muted) return;
          if (buf && this.playWebAudioBuffer(buf, volumeScale, false)) {
            return;
          }
          this.playHtmlAudioSfx(resolved, volumeScale);
        });
        return;
      }
    }

    this.playHtmlAudioSfx(resolved, volumeScale);
  }

  /** 立即停止当前播放的新手教官配音 */
  stopTutorialVoice(): void {
    this.tutorialVoiceSeq++;
    this.pendingAutoplayTutorialVoice = null;
    const bufSource = this.activeTutorialBufferSource;
    if (bufSource) {
      this.activeTutorialBufferSource = null;
      try {
        bufSource.onended = null;
        bufSource.stop();
        bufSource.disconnect();
      } catch {
        // ignore
      }
    }
    const audio = this.activeTutorialVoice;
    if (!audio) return;
    this.activeTutorialVoice = null;
    try {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.currentTime = 0;
      audio.src = '';
    } catch {
      // ignore
    }
  }

  /** 播放新手教官原版配音（自动打断上一句，避免多段配音重叠） */
  playTutorialVoice(url: string, volumeScale = 1.05): void {
    this.stopTutorialVoice();
    if (this.muted) return;
    const seq = this.tutorialVoiceSeq;
    const resolved = assetUrl(url);
    const key = this.normalizeAudioKey(resolved);

    const playHtmlFallback = () => {
      if (seq !== this.tutorialVoiceSeq || this.muted || typeof Audio === 'undefined') return;
      try {
        const src = preloadedAudioResolver?.(resolved) ?? encodeURI(resolved);
        const audio = new Audio(src);
        audio.volume = clamp01(this.sfxVolume * volumeScale);
        const cleanup = () => {
          if (this.activeTutorialVoice === audio) {
            this.activeTutorialVoice = null;
          }
        };
        audio.onended = cleanup;
        audio.onerror = cleanup;
        this.activeTutorialVoice = audio;
        void audio
          .play()
          .then(() => {
            if (seq !== this.tutorialVoiceSeq || this.muted) {
              try {
                audio.pause();
                audio.currentTime = 0;
                audio.src = '';
              } catch {
                // ignore
              }
              cleanup();
            }
          })
          .catch(() => {
            cleanup();
            if (seq === this.tutorialVoiceSeq && !this.muted) {
              this.pendingAutoplayTutorialVoice = { seq, url, volumeScale };
              this.installGlobalGestureUnlock();
            }
          });
      } catch {
        // Ignore in non-DOM test environments
      }
    };

    if (this.audioCtx?.state === 'running') {
      const cached = this.decodedBuffers.get(key);
      if (cached && this.playWebAudioBuffer(cached, volumeScale, true)) {
        return;
      }
      if (preloadedAudioBufferResolver?.(key)) {
        void this.decodeUrlToBuffer(key).then((buf) => {
          if (seq !== this.tutorialVoiceSeq || this.muted) return;
          if (buf && this.playWebAudioBuffer(buf, volumeScale, true)) {
            return;
          }
          playHtmlFallback();
        });
        return;
      }
    }

    playHtmlFallback();
  }

  /** 立即停止所有进行中的一次性音效/角色语音/新手配音（退出对局、断线或重开新局时调用） */
  stopAllSfx(): void {
    this.stopTutorialVoice();
    for (const source of this.activeBufferSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeBufferSources.clear();
    for (const audio of this.activeSfxAudios) {
      try {
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.currentTime = 0;
        audio.src = '';
      } catch {
        // ignore
      }
    }
    this.activeSfxAudios.clear();
  }

  play(key: SfxKey, volumeScale = 1): void {
    this.playUrl(SFX_URLS[key], volumeScale);
  }

  /** 播放角色专属吃/碰/杠/荣和/自摸语音 */
  playHeroActionVoice(heroId: number, action: HeroActionVoice, volumeScale = 1.05): void {
    const prefix = HERO_VOICE_PREFIX[heroId] ?? 'AiMaE';
    const suffix = HERO_ACTION_SUFFIX[action];
    this.playUrl(`/assets/audio/characters/Basic_Issue/${prefix}-${suffix}.m4a`, volumeScale);
  }

  /** 播放角色专属和牌元素冲击音效（烈焰/观澜/炮击/雷电/剑气） */
  playHeroWinSfx(heroId: number, volumeScale = 0.85): void {
    const url = HERO_WIN_ELEMENT_SFX[heroId] ?? HERO_WIN_ELEMENT_SFX[5]!;
    this.playUrl(url, volumeScale);
  }

  /** 播放角色专属技能触发语音（精准区分咯哒冲锋鸡成功与反噬） */
  playHeroSkillVoice(heroSkillId: number, opts?: { isFail?: boolean }): boolean {
    if (heroSkillId === 1201 && opts?.isFail) {
      this.playUrl('/assets/audio/characters/Skills/GeDa-ChongFengJi-Fail.m4a', 1.08);
      return true;
    }
    const url = HERO_SKILL_VOICE_URLS[heroSkillId];
    if (!url) return false;
    this.playUrl(url, 1.08);
    return true;
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.audioCtx) {
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {
        // Ignore gesture block
      });
    }
    return this.audioCtx;
  }

  /**
   * 和牌伤害命中音效：
   * 叠加原生 Hit-Character.m4a 击打声与 Web Audio 低频冲击震荡 + 瞬态爆裂音，
   * 按伤害量级（重击 >= 10.0）与是否击杀（KO）增强低音下潜与尾音力度。
   */
  playWinDamageImpact(opts: { damageX10: number; isKo: boolean }): void {
    if (this.muted) return;
    const heavy = opts.damageX10 >= 100 || opts.isKo;
    this.play('hitCharacter', heavy ? 1.1 : 0.92);

    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const masterGain = clamp01(this.sfxVolume * (opts.isKo ? 0.58 : heavy ? 0.45 : 0.34));

      // 1) 低频重击下潜（Sub-bass thump）
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = opts.isKo ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(opts.isKo ? 135 : heavy ? 155 : 180, now);
      osc.frequency.exponentialRampToValueAtTime(opts.isKo ? 28 : 42, now + (opts.isKo ? 0.46 : 0.28));
      oscGain.gain.setValueAtTime(0.001, now);
      oscGain.gain.linearRampToValueAtTime(masterGain, now + 0.012);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + (opts.isKo ? 0.52 : 0.32));

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(opts.isKo ? 640 : 480, now);
      lowpass.frequency.exponentialRampToValueAtTime(90, now + 0.35);

      osc.connect(lowpass);
      lowpass.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (opts.isKo ? 0.55 : 0.35));

      // 2) 短促爆裂噪音瞬态（Impact crack）
      const duration = opts.isKo ? 0.24 : 0.14;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(opts.isKo ? 1400 : 1800, now);
      bandpass.Q.value = 0.85;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(masterGain * (opts.isKo ? 0.72 : 0.45), now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + duration);
    } catch {
      // Ignore audio synth errors in restricted browsers
    }
  }

  /** 回血轻盈晶莹泛音音效（光合作用 / 休养生息 / 生生不息等） */
  playHealSfx(): void {
    if (this.muted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5
      const vol = clamp01(this.sfxVolume * 0.18);
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + i * 0.06;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(vol, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    } catch {
      // Ignore
    }
  }
}

export const sfx = new AudioManager();
