import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ChevronRight,
  Loader2,
  RefreshCcw,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { getHeroArt, getHeroSkillIcon, LOBBY_UI } from '../assets/assetMap.js';
import { getOnboardingStoryPreloadUrls, preloadAssets } from '../assets/assetPreloader.js';
import { sfx } from '../audio/sfxManager.js';
import { OnboardingVisualStage } from '../components/OnboardingTableDemo.js';
import { assetUrl } from '../config/env.js';
import {
  HERO_SHOWCASE_DATA,
  ONBOARDING_PAGES,
  getInitialOnboardingPageId,
  getNextOnboardingPageId,
  getOnboardingChapterLabel,
  getOnboardingPage,
  getOnboardingProgressPct,
  getOnboardingVoiceUrl,
  type OnboardingChoice,
  type OnboardingMode,
} from '../data/onboardingStory.js';
import { StageViewport } from '../layout/StageViewport.js';
import { MENU_STAGE_PROFILE } from '../layout/stageLayout.js';
import { P5_PRIMARY_CTA, P5_SECONDARY_CTA } from '../styles/p5Theme.js';

export interface OnboardingStoryScreenProps {
  mode: OnboardingMode;
  initialPhase: 'intro' | 'graduation';
  currentNickname?: string;
  renderText?: (text: string) => ReactNode;
  onSubmitNickname: (nickname: string) => Promise<string | null>;
  onLaunchTutorialBattle: () => void;
  onCompleteOnboarding: () => Promise<void>;
  onExitReview?: () => void;
}

const FALLBACK_SKILL_ICONS = [Swords, Shield, RefreshCcw] as const;

function validateLocalNickname(raw: string): { trimmed: string; error: string | null } {
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 16) {
    return { trimmed, error: '请输入 2 到 16 个字符的昵称。' };
  }
  if (/\s/.test(trimmed)) {
    return { trimmed, error: '昵称中不能包含空格。' };
  }
  return { trimmed, error: null };
}

function HeroShowcaseCard({
  heroId,
  renderText,
}: {
  heroId: 3 | 5;
  renderText?: (text: string) => ReactNode;
}) {
  const info = HERO_SHOWCASE_DATA[heroId];
  const art = getHeroArt(heroId);

  return (
    <div className="relative mx-auto flex h-[395px] w-full max-w-[1080px] items-stretch gap-5 px-4">
      {/* 左侧角色半身立绘与难度徽章 */}
      <motion.div
        initial={{ opacity: 0, x: -24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="relative flex w-[320px] shrink-0 flex-col items-center justify-end"
      >
        <div
          className="pointer-events-none absolute inset-x-4 bottom-6 top-8 -skew-x-6 border-2 border-white/80 bg-[#0d0a0d]/85 shadow-[8px_8px_0_rgba(0,0,0,0.9)]"
          style={{
            backgroundImage: `radial-gradient(circle at 50% 35%, ${info.accentHex}44, transparent 70%)`,
          }}
        />
        <img
          src={art.portraitHalf}
          alt={info.name}
          className="relative z-10 h-[365px] w-full object-contain object-bottom drop-shadow-[0_14px_26px_rgba(0,0,0,0.85)]"
          draggable={false}
        />
        <div className="absolute bottom-2 left-2 z-20 -skew-x-12 border-2 border-white bg-[#e11d48] px-4 py-1.5 shadow-[5px_5px_0_rgba(0,0,0,0.95)]">
          <div className="flex skew-x-12 items-center gap-2 text-sm font-black tracking-wide text-white">
            <span>{info.name}</span>
            <span className="text-white/60">|</span>
            <span>难度</span>
            <span className="flex items-center gap-0.5 text-amber-300">
              {Array.from({ length: info.difficulty }).map((_, idx) => (
                <Star key={idx} className="h-4 w-4 fill-amber-300 text-amber-300" />
              ))}
            </span>
          </div>
        </div>
      </motion.div>

      {/* 右侧三项原生 P5R 技能情报面板 */}
      <motion.div
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="relative flex min-w-0 flex-1 flex-col justify-between overflow-hidden border-2 border-white/90 bg-[#0d0a0d]/95 p-5 shadow-[8px_8px_0_rgba(225,29,72,0.9)]"
      >
        <div className="p5-halftone-dark pointer-events-none absolute inset-0 opacity-80" />
        <div className="relative z-10 mb-2 flex items-center justify-between border-b-2 border-white/25 pb-2">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-block h-3.5 w-3.5 rotate-45 border border-white"
              style={{ backgroundColor: info.accentHex }}
            />
            <span className="text-lg font-black tracking-wider text-white">{info.name} · 技能情报</span>
          </div>
          <span className="border border-white/40 bg-white/10 px-2.5 py-0.5 text-xs font-bold tracking-wider text-amber-200">
            {info.academyLabel}
          </span>
        </div>

        <div className="relative z-10 flex flex-1 flex-col justify-center gap-3">
          {info.skills.map((skill, idx) => {
            const iconUrl = getHeroSkillIcon(skill.skillId, true);
            const FallbackIcon = FALLBACK_SKILL_ICONS[idx % FALLBACK_SKILL_ICONS.length]!;
            return (
              <div
                key={skill.skillId}
                className="flex items-start gap-3 border-l-4 border-[#e11d48] bg-white/10 px-3.5 py-2.5"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden border-2 border-white/80 bg-[#1a131a] shadow-[3px_3px_0_rgba(0,0,0,0.9)]">
                  {iconUrl ? (
                    <img
                      src={iconUrl}
                      alt={skill.name}
                      className="h-full w-full object-cover"
                      draggable={false}
                    />
                  ) : (
                    <FallbackIcon className="h-6 w-6 text-amber-300" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-0.5 flex flex-wrap items-center gap-2">
                    <span className="text-base font-black text-white">【{skill.name}】</span>
                    <span className="border border-amber-300/60 bg-amber-400/15 px-2 py-0.5 text-xs font-bold text-amber-200">
                      {skill.tag}
                    </span>
                  </div>
                  <div className="space-y-0.5 text-[13px] leading-snug text-white/90">
                    {skill.effects.map((line, lineIdx) => (
                      <p key={lineIdx} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rotate-45 bg-[#fb7185]" />
                        <span>{renderText ? renderText(line) : line}</span>
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}

export function OnboardingStoryScreen({
  mode,
  initialPhase,
  currentNickname = '',
  renderText,
  onSubmitNickname,
  onLaunchTutorialBattle,
  onCompleteOnboarding,
  onExitReview,
}: OnboardingStoryScreenProps) {
  const [pageId, setPageId] = useState<number>(() => getInitialOnboardingPageId(initialPhase));
  const [nicknameInput, setNicknameInput] = useState<string>(currentNickname);
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [isSubmittingNickname, setIsSubmittingNickname] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => sfx.isMuted);
  const completeGuardRef = useRef(false);
  const nicknameDirtyRef = useRef(false);
  const nicknameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPageId(getInitialOnboardingPageId(initialPhase));
  }, [initialPhase]);

  useEffect(() => {
    if (currentNickname && !nicknameDirtyRef.current) {
      setNicknameInput(currentNickname);
    }
  }, [currentNickname]);

  useEffect(() => {
    return sfx.subscribe(() => {
      setIsMuted(sfx.getSnapshot().muted);
    });
  }, []);

  const page = useMemo(
    () => getOnboardingPage(pageId) ?? ONBOARDING_PAGES[0]!,
    [pageId],
  );
  const voiceUrl = useMemo(() => getOnboardingVoiceUrl(page), [page]);
  const progressPct = useMemo(() => getOnboardingProgressPct(page.id), [page.id]);
  const chapterLabel = getOnboardingChapterLabel(page.flow);
  const isAdvanceableByTap = page.kind === 'dialogue' || page.kind === 'hero_showcase';

  // 进入入学剧情后低并发静默预热全篇背景与立绘，避免切换章节出现黑屏/闪烁
  useEffect(() => {
    void preloadAssets(getOnboardingStoryPreloadUrls(), { concurrency: 4 });
  }, []);

  // 滚动预加载当前页往后 4 页的背景、立绘与语音，并提前解码为 Web Audio Buffer
  useEffect(() => {
    const lookaheadMedia: string[] = [];
    const lookaheadVoices: string[] = [];
    for (let offset = 0; offset <= 4; offset++) {
      const target = getOnboardingPage(page.id + offset);
      if (!target) continue;
      lookaheadMedia.push(assetUrl(target.backgroundPath));
      if (target.portraitPath) {
        lookaheadMedia.push(assetUrl(target.portraitPath));
      }
      const targetVoice = getOnboardingVoiceUrl(target);
      if (targetVoice) {
        lookaheadMedia.push(targetVoice);
        lookaheadVoices.push(targetVoice);
      }
    }
    if (lookaheadMedia.length === 0) return;
    void preloadAssets(lookaheadMedia, { concurrency: 3 }).then(() => {
      if (lookaheadVoices.length > 0) {
        sfx.warmDecodeAudioUrls(lookaheadVoices);
      }
    });
  }, [page.id]);

  // 页面切换时播放当前页语音，离页/卸载立即停止配音
  useEffect(() => {
    if (page.kind === 'nickname_input') {
      setNicknameError(null);
      const focusTimer = window.setTimeout(() => {
        nicknameInputRef.current?.focus();
      }, 120);
      return () => {
        window.clearTimeout(focusTimer);
        sfx.stopTutorialVoice();
      };
    }
    if (voiceUrl) {
      sfx.playTutorialVoice(voiceUrl);
    } else {
      sfx.stopTutorialVoice();
    }
    return () => {
      sfx.stopTutorialVoice();
    };
  }, [page.id, page.kind, voiceUrl]);

  const handleAdvance = useCallback(() => {
    if (!isAdvanceableByTap) return;
    const nextId = getNextOnboardingPageId(page.id, { mode });
    if (nextId !== null) {
      sfx.play('click', 0.8);
      setPageId(nextId);
    }
  }, [isAdvanceableByTap, mode, page.id]);

  const handleChoice = useCallback(
    (choice: OnboardingChoice) => {
      const nextId = getNextOnboardingPageId(page.id, { mode, choice });
      if (nextId !== null) {
        sfx.play('button', 0.9);
        setPageId(nextId);
      }
    },
    [mode, page.id],
  );

  const handleNicknameSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (isSubmittingNickname) return;
      const { trimmed, error } = validateLocalNickname(nicknameInput);
      if (error) {
        sfx.play('error', 0.8);
        setNicknameError(error);
        return;
      }
      setNicknameError(null);
      setIsSubmittingNickname(true);
      try {
        const serverError = await onSubmitNickname(trimmed);
        if (serverError) {
          sfx.play('error', 0.8);
          setNicknameError(serverError);
          return;
        }
        sfx.play('button', 0.95);
        const nextId = getNextOnboardingPageId(page.id, { mode });
        if (nextId !== null) {
          setPageId(nextId);
        }
      } catch {
        sfx.play('error', 0.8);
        setNicknameError('网络开小差了，请再试一次。');
      } finally {
        setIsSubmittingNickname(false);
      }
    },
    [isSubmittingNickname, mode, nicknameInput, onSubmitNickname, page.id],
  );

  const handleComplete = useCallback(async () => {
    if (completeGuardRef.current || isCompleting) return;
    completeGuardRef.current = true;
    setIsCompleting(true);
    sfx.stopTutorialVoice();
    sfx.play('button', 1);
    try {
      await onCompleteOnboarding();
    } catch {
      sfx.play('error', 0.8);
    } finally {
      completeGuardRef.current = false;
      setIsCompleting(false);
    }
  }, [isCompleting, onCompleteOnboarding]);

  const handleLaunchBattle = useCallback(() => {
    sfx.stopTutorialVoice();
    sfx.play('button', 1);
    onLaunchTutorialBattle();
  }, [onLaunchTutorialBattle]);

  const handleExitReview = useCallback(() => {
    if (mode !== 'review' || !onExitReview) return;
    sfx.stopTutorialVoice();
    sfx.play('buttonAlt', 0.9);
    onExitReview();
  }, [mode, onExitReview]);

  const handleReplayVoice = useCallback(() => {
    if (!voiceUrl) return;
    if (sfx.isMuted) {
      sfx.setMuted(false);
    }
    sfx.playTutorialVoice(voiceUrl);
  }, [voiceUrl]);

  const handleToggleMute = useCallback(() => {
    sfx.setMuted(!sfx.isMuted);
  }, []);

  // 键盘 Space / Enter 推进普通对话（输入框聚焦时忽略）
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.isComposing) return;
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (!isAdvanceableByTap) return;
      if (ev.code === 'Space' || ev.key === 'Enter') {
        ev.preventDefault();
        handleAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAdvance, isAdvanceableByTap]);

  const bgUrl = assetUrl(page.backgroundPath);
  const portraitUrl = page.portraitPath ? assetUrl(page.portraitPath) : null;
  const visualScene = page.visualScene ?? null;
  const isFullStageVisual = visualScene === 'hero_obtained';
  const isGraduation = page.flow === 'graduation';
  const renderedDialog = renderText ? renderText(page.dialogText) : page.dialogText;

  return (
    <StageViewport
      profile={MENU_STAGE_PROFILE}
      backdrop={
        <img
          src={bgUrl}
          alt=""
          aria-hidden="true"
          className="h-full w-full scale-105 object-cover opacity-30 blur-md"
          draggable={false}
        />
      }
      stageClassName="bg-[#0d0a0d] text-white"
    >
      {/* 背景插画平滑过渡 */}
      <AnimatePresence mode="wait">
        <motion.div
          key={page.backgroundPath}
          initial={{ opacity: 0.45, scale: 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0.4 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="pointer-events-none absolute inset-0"
        >
          <img
            src={bgUrl}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/25 to-black/80" />
        </motion.div>
      </AnimatePresence>

      {/* P5R 对角线网点装饰 */}
      <div className="p5-halftone-crimson pointer-events-none absolute inset-0 opacity-25" />

      {/* 主三段式舞台布局 */}
      <div className="relative z-10 flex h-full w-full flex-col justify-between">
        {/* 顶部进度条 */}
        <header className="flex items-center justify-between gap-4 px-7 pt-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="-skew-x-12 border-2 border-white bg-[#e11d48] px-4 py-1 shadow-[4px_4px_0_rgba(0,0,0,0.9)]">
              <span className="inline-block skew-x-12 whitespace-nowrap text-sm font-black tracking-wider text-white">
                {chapterLabel}
              </span>
            </div>
            <div className="w-56 overflow-hidden border-2 border-white/80 bg-[#0d0a0d]/85 p-0.5 shadow-[3px_3px_0_rgba(0,0,0,0.9)]">
              <motion.div
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className="h-2.5 bg-gradient-to-r from-[#e11d48] via-[#fb7185] to-[#f59e0b]"
              />
            </div>
            <span className="whitespace-nowrap text-xs font-black tracking-widest text-white/85">
              {page.id} / {ONBOARDING_PAGES.length}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {voiceUrl && (
              <button
                type="button"
                onClick={handleReplayVoice}
                aria-label="重播当前语音"
                title="重播当前语音"
                className="flex h-9 items-center gap-1.5 border-2 border-white/80 bg-[#0d0a0d]/90 px-3 text-xs font-black text-white shadow-[3px_3px_0_rgba(0,0,0,0.9)] transition hover:bg-white hover:text-[#0d0a0d]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重播</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? '取消静音' : '静音'}
              title={isMuted ? '取消静音' : '静音'}
              className="flex h-9 w-9 items-center justify-center border-2 border-white/80 bg-[#0d0a0d]/90 text-white shadow-[3px_3px_0_rgba(0,0,0,0.9)] transition hover:bg-white hover:text-[#0d0a0d]"
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {mode === 'review' && (
              <>
                <button
                  type="button"
                  onClick={handleLaunchBattle}
                  className="ml-1 flex h-9 items-center gap-1.5 border-2 border-amber-300 bg-[#e11d48] px-3.5 text-xs font-black text-white shadow-[3px_3px_0_rgba(0,0,0,0.9)] transition hover:brightness-110"
                >
                  <Swords className="h-3.5 w-3.5" />
                  <span>直达实战教学</span>
                </button>
                {onExitReview && (
                  <button
                    type="button"
                    onClick={handleExitReview}
                    className="flex h-9 items-center gap-1 border-2 border-white/85 bg-[#120d12]/95 px-3 text-xs font-black text-white shadow-[3px_3px_0_rgba(0,0,0,0.9)] transition hover:bg-white hover:text-[#120d12]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>返回大厅</span>
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {/* 中央演出区 */}
        <main className="relative flex min-h-0 flex-1 items-center justify-center px-8 py-2">
          <AnimatePresence mode="wait">
            {page.showcaseHeroId ? (
              <motion.div
                key={`showcase-${page.id}`}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.25 }}
                className="flex w-full items-center justify-center"
              >
                <HeroShowcaseCard heroId={page.showcaseHeroId} renderText={renderText} />
              </motion.div>
            ) : visualScene ? (
              <motion.div
                key={`visual-${page.id}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.24 }}
                className="relative flex h-full w-full max-w-[1160px] items-center justify-center gap-6"
              >
                {!isFullStageVisual && portraitUrl && (
                  <motion.img
                    key={portraitUrl}
                    src={portraitUrl}
                    alt={page.speakerName ?? '爱麻鹅'}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25 }}
                    className="h-[340px] w-[240px] shrink-0 self-end object-contain object-bottom drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)]"
                    draggable={false}
                  />
                )}

                <div className="flex min-w-0 flex-1 items-center justify-center">
                  <OnboardingVisualStage scene={visualScene} />
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`portrait-${page.id}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
                className="relative flex h-full w-full items-end justify-center"
              >
                {isGraduation && (
                  <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2">
                    <div className="-skew-x-12 border-2 border-amber-200 bg-gradient-to-r from-[#dc2626] via-[#e11d48] to-[#f59e0b] px-7 py-2 shadow-[6px_6px_0_rgba(0,0,0,0.95)]">
                      <div className="flex skew-x-12 items-center gap-2 text-lg font-black tracking-widest text-white">
                        <Sparkles className="h-5 w-5 text-amber-200" />
                        <span>新人小课堂毕业</span>
                        <Sparkles className="h-5 w-5 text-amber-200" />
                      </div>
                    </div>
                  </div>
                )}

                {page.kind === 'graduation_end' ? (
                  <div className="flex items-end justify-center">
                    <img
                      src={LOBBY_UI.mascotAimae}
                      alt="爱麻鹅"
                      className="-mr-10 mb-3 h-[230px] w-[200px] object-contain object-bottom drop-shadow-[0_14px_26px_rgba(0,0,0,0.85)]"
                      draggable={false}
                    />
                    <img
                      src={getHeroArt(3).portraitHalf}
                      alt="咯哒"
                      className="h-[390px] w-auto object-contain object-bottom drop-shadow-[0_16px_32px_rgba(0,0,0,0.85)]"
                      draggable={false}
                    />
                  </div>
                ) : portraitUrl ? (
                  <img
                    src={portraitUrl}
                    alt={page.speakerName ?? '引导员'}
                    className={`object-contain object-bottom drop-shadow-[0_14px_30px_rgba(0,0,0,0.85)] ${
                      page.id === 40 ? 'h-[405px]' : 'h-[385px]'
                    }`}
                    draggable={false}
                  />
                ) : (
                  <div className="mb-10 flex flex-col items-center">
                    <div className="-skew-x-12 border-2 border-white bg-[#0d0a0d]/85 px-8 py-2.5 shadow-[6px_6px_0_rgba(225,29,72,0.9)]">
                      <span className="inline-block skew-x-12 text-xl font-black tracking-[0.2em] text-white">
                        麻神力攻学院 · 入学物语
                      </span>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* 底部 P5R 漫画对话框 */}
        <footer className="relative px-9 pb-5 pt-2">
          <div className="relative mx-auto max-w-[1160px]">
            {/* 说话人铭牌 */}
            {page.speakerName && (
              <div className="absolute -top-5 left-6 z-20 -skew-x-12 border-2 border-white bg-gradient-to-r from-[#dc2626] to-[#be123c] px-6 py-1 shadow-[4px_4px_0_rgba(0,0,0,0.95)]">
                <span className="inline-block skew-x-12 text-base font-black tracking-widest text-white">
                  {page.speakerName}
                </span>
              </div>
            )}

            <div
              role={isAdvanceableByTap ? 'button' : undefined}
              tabIndex={isAdvanceableByTap ? 0 : undefined}
              onClick={isAdvanceableByTap ? handleAdvance : undefined}
              onKeyDown={
                isAdvanceableByTap
                  ? (ev) => {
                      if (ev.key === 'Enter' || ev.code === 'Space') {
                        ev.preventDefault();
                        ev.stopPropagation();
                        handleAdvance();
                      }
                    }
                  : undefined
              }
              className={`relative min-h-[164px] border-[3px] border-white bg-[#0d0a0d]/95 px-8 pb-5 pt-7 shadow-[8px_8px_0_rgba(225,29,72,0.9)] backdrop-blur-md ${
                isAdvanceableByTap ? 'cursor-pointer select-none transition hover:border-amber-200' : ''
              }`}
            >
              <div className="p5-halftone-dark pointer-events-none absolute inset-0 opacity-70" />
              <div className="relative z-10 flex h-full flex-col justify-between gap-3">
                <p className="text-[20px] font-bold leading-[1.6] tracking-wide text-white">
                  {renderedDialog}
                </p>

                {/* 分支 / 输入 / 行动按钮区 */}
                {page.kind === 'nickname_input' && (
                  <form
                    onSubmit={handleNicknameSubmit}
                    onClick={(ev) => ev.stopPropagation()}
                    className="flex flex-wrap items-center gap-3 pt-1"
                  >
                    <input
                      ref={nicknameInputRef}
                      type="text"
                      value={nicknameInput}
                      onChange={(ev) => {
                        nicknameDirtyRef.current = true;
                        setNicknameInput(ev.target.value);
                        if (nicknameError) setNicknameError(null);
                      }}
                      maxLength={16}
                      placeholder="请输入 2~16 个字符的新生昵称"
                      disabled={isSubmittingNickname}
                      className="h-11 w-80 border-2 border-white/90 bg-black/80 px-4 text-base font-bold text-white placeholder-white/40 outline-none focus:border-amber-300"
                    />
                    <button
                      type="submit"
                      disabled={isSubmittingNickname}
                      className={`${P5_PRIMARY_CTA} flex h-11 items-center gap-2 px-6 text-base`}
                    >
                      {isSubmittingNickname ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>登记中…</span>
                        </>
                      ) : (
                        <span>这就是我的名字！</span>
                      )}
                    </button>
                    {nicknameError && (
                      <span className="text-sm font-bold text-rose-400">{nicknameError}</span>
                    )}
                  </form>
                )}

                {page.kind === 'experience_choice' && (
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <button
                      type="button"
                      onClick={() => handleChoice('beginner')}
                      className={`${P5_PRIMARY_CTA} h-12 px-7 text-base`}
                    >
                      没打过麻将，从零学起
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChoice('experienced')}
                      className={`${P5_SECONDARY_CTA} h-12 px-7 text-base`}
                    >
                      我会打麻将，直接了解学院玩法
                    </button>
                  </div>
                )}

                {page.kind === 'traditional_summary' && (
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <button
                      type="button"
                      onClick={() => handleChoice('review_traditional')}
                      className={`${P5_SECONDARY_CTA} h-12 px-7 text-base`}
                    >
                      再温习一遍传统规则
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChoice('continue')}
                      className={`${P5_PRIMARY_CTA} h-12 px-7 text-base`}
                    >
                      继续学习学院玩法
                    </button>
                  </div>
                )}

                {page.kind === 'battle_start' && (
                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleLaunchBattle}
                      className={`${P5_PRIMARY_CTA} flex h-12 items-center gap-2 px-8 text-base`}
                    >
                      <Swords className="h-5 w-5" />
                      <span>进入新生实战教学</span>
                    </button>
                  </div>
                )}

                {page.kind === 'graduation_end' && (
                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="button"
                      disabled={isCompleting}
                      onClick={() => {
                        void handleComplete();
                      }}
                      className={`${P5_PRIMARY_CTA} flex h-12 items-center gap-2 px-8 text-base`}
                    >
                      {isCompleting ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span>入学办理中…</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-5 w-5" />
                          <span>踏入麻神力攻学院</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {isAdvanceableByTap && (
                  <div className="flex items-center justify-end">
                    <motion.span
                      animate={{ x: [0, 5, 0], opacity: [0.7, 1, 0.7] }}
                      transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                      className="flex items-center gap-1 text-sm font-black tracking-wider text-amber-300"
                    >
                      <span>点击或按空格继续</span>
                      <ChevronRight className="h-4 w-4" />
                    </motion.span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </footer>
      </div>
    </StageViewport>
  );
}
