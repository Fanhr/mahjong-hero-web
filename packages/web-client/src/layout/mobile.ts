/**
 * 移动端环境探测与「横屏 + 全屏」辅助：
 * - Android Chrome 等：requestFullscreen 之后可调用 screen.orientation.lock('landscape')
 * - iPhone Safari 不支持网页全屏 API：只能提示「添加到主屏幕」后以独立窗口横屏全屏运行
 */

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
};

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches === true ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && !window.matchMedia?.('(pointer: fine)').matches)
  );
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && navigator.maxTouchPoints > 1);
}

/** 以「添加到主屏幕」/ PWA 独立窗口模式运行（已处于全屏体验） */
export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    window.matchMedia?.('(display-mode: fullscreen)').matches === true
  );
}

/** 手机级小屏设备（短边 < 700px），平板不强制横屏遮罩 */
export function isPhoneSizedScreen(): boolean {
  if (typeof window === 'undefined') return false;
  const shortSide = Math.min(window.screen?.width ?? window.innerWidth, window.screen?.height ?? window.innerHeight);
  return shortSide < 700;
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * 进入全屏并尝试锁定横屏。必须在用户手势（点击 / 触摸抬起）回调中调用。
 * 返回是否成功进入全屏（横屏锁定失败不影响返回值：部分浏览器仅支持全屏）。
 */
export async function enterLandscapeFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  try {
    if (!isFullscreenActive()) {
      const root = document.documentElement as FullscreenElement;
      if (root.requestFullscreen) {
        await root.requestFullscreen({ navigationUI: 'hide' });
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
      } else {
        return false;
      }
    }
  } catch {
    return false;
  }
  try {
    const orientation = window.screen?.orientation as LockableOrientation | undefined;
    await orientation?.lock?.('landscape');
  } catch {
    // 横屏锁定不被支持（如桌面浏览器 / 部分 WebView），忽略即可
  }
  return true;
}

export async function exitFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDocument;
  try {
    if (doc.exitFullscreen) await doc.exitFullscreen();
    else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
  } catch {
    // ignore
  }
}
