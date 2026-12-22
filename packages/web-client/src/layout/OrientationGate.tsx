import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Maximize, Smartphone, X } from 'lucide-react';
import {
  enterLandscapeFullscreen,
  isFullscreenActive,
  isFullscreenSupported,
  isIOS,
  isPhoneSizedScreen,
  isStandaloneDisplay,
  isTouchDevice,
} from './mobile.js';

const AUTO_FULLSCREEN_FLAG = 'mh_auto_fullscreen_tried';

function usePortrait(): boolean {
  const [portrait, setPortrait] = useState(
    () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth,
  );
  useEffect(() => {
    const update = () => setPortrait(window.innerHeight > window.innerWidth);
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return portrait;
}

function useFullscreenState(): boolean {
  const [active, setActive] = useState(() => isFullscreenActive());
  useEffect(() => {
    const update = () => setActive(isFullscreenActive());
    document.addEventListener('fullscreenchange', update);
    document.addEventListener('webkitfullscreenchange', update);
    return () => {
      document.removeEventListener('fullscreenchange', update);
      document.removeEventListener('webkitfullscreenchange', update);
    };
  }, []);
  return active;
}

/**
 * 移动端体验守卫：
 * 1. 手机竖屏时展示「请横屏游玩」遮罩（支持全屏的设备提供一键「全屏 + 横屏锁定」按钮；iPhone 提示添加到主屏幕）
 * 2. 触屏设备横屏后，首次触摸自动尝试进入全屏并锁定横屏；若被系统退出，则在顶部提供「全屏」小按钮
 */
export function OrientationGate() {
  const portrait = usePortrait();
  const fullscreen = useFullscreenState();
  const [touch] = useState(() => isTouchDevice());
  const [phone] = useState(() => isPhoneSizedScreen());
  const [standalone] = useState(() => isStandaloneDisplay());
  const [fsSupported] = useState(() => isFullscreenSupported());
  const [ios] = useState(() => isIOS());
  const [showPill, setShowPill] = useState(false);

  const canFullscreen = touch && fsSupported && !standalone;

  const requestFullscreen = useCallback(async () => {
    await enterLandscapeFullscreen();
  }, []);

  // 首次触摸自动尝试全屏 + 横屏锁定（浏览器要求必须由用户手势触发）
  useEffect(() => {
    if (!canFullscreen || fullscreen) return;
    let tried = false;
    try {
      tried = window.sessionStorage.getItem(AUTO_FULLSCREEN_FLAG) === '1';
    } catch {
      tried = false;
    }
    if (tried) return;
    const onFirstTouch = () => {
      try {
        window.sessionStorage.setItem(AUTO_FULLSCREEN_FLAG, '1');
      } catch {
        // ignore
      }
      void requestFullscreen();
    };
    window.addEventListener('pointerup', onFirstTouch, { once: true, capture: true });
    return () => window.removeEventListener('pointerup', onFirstTouch, true);
  }, [canFullscreen, fullscreen, requestFullscreen]);

  // 未处于全屏时，横屏下短暂展示「全屏」入口
  useEffect(() => {
    if (!canFullscreen || fullscreen || portrait) {
      setShowPill(false);
      return;
    }
    setShowPill(true);
    const id = window.setTimeout(() => setShowPill(false), 9000);
    return () => window.clearTimeout(id);
  }, [canFullscreen, fullscreen, portrait]);

  if (touch && phone && portrait) {
    return (
      <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-5 bg-slate-950 px-8 text-center">
        <motion.div
          animate={{ rotate: [0, -90, -90, 0] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', times: [0, 0.35, 0.75, 1] }}
          className="flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-amber-400/70 bg-amber-500/10 text-amber-300"
        >
          <Smartphone className="h-14 w-14" />
        </motion.div>
        <div className="space-y-1.5">
          <div className="text-xl font-black tracking-wide text-white">请横屏游玩</div>
          <p className="text-sm leading-relaxed text-slate-300">
            《开战！麻神力攻学院》需要横屏才能完整展示牌桌，
            <br />
            请将手机旋转为横向，并关闭系统的「竖排方向锁定」。
          </p>
        </div>
        {canFullscreen && (
          <button
            type="button"
            onClick={() => void requestFullscreen()}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-6 py-2.5 text-sm font-black text-white shadow-lg"
          >
            <Maximize className="h-4 w-4" />
            全屏并锁定横屏
          </button>
        )}
        {ios && !standalone && (
          <p className="max-w-xs text-xs leading-relaxed text-slate-400">
            iPhone 提示：点击 Safari 底部「分享」→「添加到主屏幕」，再从主屏幕图标打开，即可获得无地址栏的横屏全屏体验。
          </p>
        )}
      </div>
    );
  }

  if (showPill) {
    return (
      <div className="fixed left-1/2 top-1.5 z-[150] inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-amber-300/60 bg-slate-950/85 px-2.5 py-1 text-xs font-bold text-amber-200 shadow-lg backdrop-blur">
        <button
          type="button"
          onClick={() => void requestFullscreen()}
          className="inline-flex items-center gap-1.5 px-1 hover:text-amber-100"
        >
          <Maximize className="h-3.5 w-3.5" />
          全屏游玩
        </button>
        <button
          type="button"
          aria-label="关闭全屏提示"
          onClick={() => setShowPill(false)}
          className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  }

  return null;
}
