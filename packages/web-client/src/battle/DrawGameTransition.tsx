import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import { DRAW_GAME_VIDEOS } from '../assets/assetMap.js';
import { getPreloadedVideoUrl } from '../assets/assetPreloader.js';

interface DrawGameTransitionProps {
  active: boolean;
  videoIndex: number;
}

/**
 * 荒牌流局过渡动效（移植自 KPL DrawGameTransitionUI.cs）：
 * - 循环静音播放 4 部轻量流局过渡视频之一
 * - 视频异常或慢网加载时优雅降级为动态洗牌徽章
 */
export function DrawGameTransition({ active, videoIndex }: DrawGameTransitionProps) {
  const [videoError, setVideoError] = useState(false);
  const rawVideoSrc = DRAW_GAME_VIDEOS[Math.abs(videoIndex) % DRAW_GAME_VIDEOS.length] ?? DRAW_GAME_VIDEOS[0]!;
  const videoSrc = getPreloadedVideoUrl(rawVideoSrc) ?? rawVideoSrc;

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key={`draw-transition-${videoIndex}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="absolute inset-0 z-[68] flex items-center justify-center bg-black/80 p-6 backdrop-blur-md select-none"
        >
          <div className="relative flex w-[820px] max-w-[92%] flex-col items-center overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-slate-950/95 shadow-[0_28px_80px_rgba(0,0,0,0.95)] backdrop-blur-xl">
            <div className="relative flex h-[420px] w-full items-center justify-center bg-slate-950">
              {!videoError ? (
                <video
                  src={videoSrc}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="auto"
                  onError={() => setVideoError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-4 text-amber-300">
                  <RefreshCw className="h-16 w-16 animate-spin" />
                  <span className="text-xl font-black">正在重新洗牌...</span>
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
            </div>

            <div className="flex w-full items-center justify-between gap-4 border-t border-amber-400/30 bg-slate-950/95 px-7 py-4">
              <div>
                <h3 className="text-2xl font-black tracking-wide text-amber-300">
                  牌山摸空 · 荒牌流局
                </h3>
                <p className="mt-0.5 text-sm font-bold text-slate-200">
                  正在自动洗牌并轮转庄家进入下一局，当前血量将保留延续
                </p>
              </div>
              <RefreshCw className="h-7 w-7 shrink-0 animate-spin text-emerald-400" />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
