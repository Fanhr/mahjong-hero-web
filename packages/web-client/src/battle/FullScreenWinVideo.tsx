import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { FastForward, Volume2 } from 'lucide-react';
import { getPreloadedVideoUrl } from '../assets/assetPreloader.js';
import { sfx } from '../audio/sfxManager.js';

export interface ActiveWinVideoEvent {
  id: number;
  heroId: number;
  videoUrl: string;
  reason: 'great_win' | 'first_place';
}

interface FullScreenWinVideoProps {
  video: ActiveWinVideoEvent;
  onComplete: (videoId: number) => void;
}

/**
 * 全屏高伤大招 / 第一名胜利视频播放层（移植自 KPL VideoManager.cs）：
 * - 优先使用后台预热的 Blob URL，未缓存完时直接流式播放 H.264 faststart MP4
 * - 播放期间自动压低 BGM，结束后恢复
 * - 若移动端策略阻止带声自动播放，自动静音重试并弹出轻量「点击开启声音」提示
 * - 内置 7500ms 安全看门狗兜底，绝不阻塞伤害结算或结算弹窗
 */
export function FullScreenWinVideo({ video, onComplete }: FullScreenWinVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const completedRef = useRef(false);
  const [showSkip, setShowSkip] = useState(false);
  const [needsUnmuteTap, setNeedsUnmuteTap] = useState(false);
  const resolvedSrc = getPreloadedVideoUrl(video.videoUrl) ?? video.videoUrl;

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    sfx.setBgmDuck(false);
    onComplete(video.id);
  };

  useEffect(() => {
    completedRef.current = false;
    setShowSkip(false);
    setNeedsUnmuteTap(false);
    sfx.setBgmDuck(true);

    const skipTimer = window.setTimeout(() => setShowSkip(true), 600);
    const watchdogTimer = window.setTimeout(() => finish(), 7500);

    const el = videoRef.current;
    if (el) {
      const snap = sfx.getSnapshot();
      el.currentTime = 0;
      el.volume = Math.max(0, Math.min(1, snap.sfxVolume));
      el.muted = snap.muted;
      void el.play().catch(() => {
        if (completedRef.current) return;
        // 移动端自动播放拦截：降级为静音重播并提示点击开声
        el.muted = true;
        setNeedsUnmuteTap(!snap.muted);
        void el.play().catch(() => {
          finish();
        });
      });
    }

    return () => {
      window.clearTimeout(skipTimer);
      window.clearTimeout(watchdogTimer);
      sfx.setBgmDuck(false);
      if (el) {
        try {
          el.pause();
        } catch {
          // ignore
        }
      }
    };
  }, [video.id, resolvedSrc]);

  const handleUnmute = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = false;
    el.volume = Math.max(0.2, Math.min(1, sfx.getSnapshot().sfxVolume));
    setNeedsUnmuteTap(false);
    void el.play().catch(() => {});
  };

  return (
    <motion.div
      key={`win-video-${video.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="absolute inset-0 z-[75] overflow-hidden bg-black select-none"
    >
      <video
        ref={videoRef}
        src={resolvedSrc}
        playsInline
        preload="auto"
        onEnded={finish}
        onError={finish}
        className="h-full w-full object-cover"
      />

      {/* 右下角：静音提示（仅被拦截时）+ 跳过动画按钮 */}
      <div className="absolute bottom-7 right-8 flex items-center gap-3">
        {needsUnmuteTap && (
          <button
            type="button"
            onClick={handleUnmute}
            className="inline-flex h-[48px] items-center gap-2 rounded-full border border-amber-300/80 bg-amber-500/90 px-5 text-base font-black text-slate-950 shadow-lg transition hover:brightness-110"
          >
            <Volume2 className="h-5 w-5" />
            点击开启声音
          </button>
        )}
        {showSkip && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={finish}
            className="inline-flex h-[48px] items-center gap-2 rounded-full border border-slate-400/70 bg-slate-950/90 px-6 text-base font-black text-slate-100 shadow-lg backdrop-blur-md transition hover:border-amber-300 hover:text-amber-200"
          >
            <FastForward className="h-5 w-5" />
            跳过动画
          </motion.button>
        )}
      </div>
    </motion.div>
  );
}
