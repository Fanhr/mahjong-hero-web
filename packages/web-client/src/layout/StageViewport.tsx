import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  BATTLE_STAGE_PROFILE,
  calcStageLayout,
  type StageLayout,
  type StageProfile,
} from './stageLayout.js';

const StageLayoutContext = createContext<StageLayout>({
  width: BATTLE_STAGE_PROFILE.minWidth,
  height: BATTLE_STAGE_PROFILE.designHeight,
  scale: 1,
});

/** 读取当前舞台的逻辑尺寸与缩放系数（子组件可据此做宽度弹性排版） */
export function useStageLayout(): StageLayout {
  return useContext(StageLayoutContext);
}

interface StageViewportProps {
  profile: StageProfile;
  /** 铺满整个视口（含黑边区域）的背景层 */
  backdrop?: ReactNode;
  stageClassName?: string;
  children: ReactNode;
}

/**
 * 弹性比例舞台容器：
 * - 以安全区（刘海 / 圆角）内的可用区域为准测量，宽度在设备 16:9~18:9 范围内自适应
 * - 舞台内所有子元素使用固定高度设计坐标，整体等比缩放并居中，超出范围保留黑边
 */
export function StageViewport({ profile, backdrop, stageClassName = '', children }: StageViewportProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>(() => ({
    w: typeof window === 'undefined' ? profile.minWidth : window.innerWidth,
    h: typeof window === 'undefined' ? profile.designHeight : window.innerHeight,
  }));

  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setSize((prev) =>
        Math.abs(prev.w - rect.width) < 0.5 && Math.abs(prev.h - rect.height) < 0.5
          ? prev
          : { w: rect.width, h: rect.height },
      );
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, []);

  const layout = useMemo(() => calcStageLayout(size.w, size.h, profile), [size.w, size.h, profile]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      {backdrop && <div className="pointer-events-none absolute inset-0">{backdrop}</div>}
      <div
        ref={areaRef}
        className="absolute"
        style={{
          top: 'env(safe-area-inset-top, 0px)',
          right: 'env(safe-area-inset-right, 0px)',
          bottom: 'env(safe-area-inset-bottom, 0px)',
          left: 'env(safe-area-inset-left, 0px)',
        }}
      >
        <StageLayoutContext.Provider value={layout}>
          <div
            className={`absolute left-1/2 top-1/2 overflow-hidden ${stageClassName}`}
            style={{
              width: `${layout.width}px`,
              height: `${layout.height}px`,
              transform: `translate(-50%, -50%) scale(${layout.scale})`,
              transformOrigin: 'center center',
            }}
          >
            {children}
          </div>
        </StageLayoutContext.Provider>
      </div>
    </div>
  );
}
