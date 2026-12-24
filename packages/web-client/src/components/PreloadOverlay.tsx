import { Sparkles } from 'lucide-react';
import { P5_UI } from '../assets/assetMap.js';

interface PreloadOverlayProps {
  title?: string;
  label: string;
  loaded: number;
  total: number;
}

/**
 * Persona 5 Royal (P5R) 风格资源预加载舞台：
 * - 复用原 KPL 客户端 P5R 漫画加载底图（p5-loading-bg.webp）与领跑爱麻鹅（p5-loading-mascot.webp）
 * - 斜切高对比黑白红面板 + 动态红金斜纹进度条
 */
export function PreloadOverlay({
  title = '开战！麻神力攻学院',
  label,
  loaded,
  total,
}: PreloadOverlayProps) {
  const safeTotal = Math.max(1, total);
  const clampedLoaded = Math.max(0, Math.min(safeTotal, loaded));
  const pct = total <= 0 ? 100 : Math.round((clampedLoaded / safeTotal) * 100);

  return (
    <div className="absolute inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden bg-[#090609] text-white select-none">
      <img
        src={P5_UI.loadingBg}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-95"
      />
      <div
        aria-hidden="true"
        className="p5-halftone-crimson pointer-events-none absolute inset-0 opacity-65"
      />

      <div className="relative z-10 w-[760px] max-w-[90%] border-2 border-white/95 bg-[#0d0a0d]/95 px-12 py-9 shadow-[12px_12px_0_rgba(0,0,0,0.92),0_0_40px_rgba(225,29,72,0.3)] backdrop-blur-md">
        <div
          className="absolute -left-3 -top-5 border-2 border-white bg-[#dc2626] px-5 py-1 text-xs font-black italic tracking-[0.22em] text-amber-200 shadow-[4px_4px_0_rgba(0,0,0,0.95)]"
          style={{ transform: 'skewX(-8deg)' }}
        >
          <span className="inline-block" style={{ transform: 'skewX(8deg)' }}>
            NOW LOADING...
          </span>
        </div>

        <div className="mb-6 flex items-center gap-4">
          <div className="flex h-[56px] w-[56px] shrink-0 items-center justify-center border-2 border-white bg-[#dc2626]/90 text-amber-200 shadow-[4px_4px_0_rgba(0,0,0,0.9)]">
            <Sparkles className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-3xl font-black italic tracking-wide text-white">{title}</h2>
            <p className="mt-0.5 text-sm font-bold text-rose-300">
              正在为您缓存高清牌面、技能雀卡与角色语音
            </p>
          </div>
        </div>

        <div className="w-full space-y-2.5">
          <div className="flex items-center justify-between text-sm font-black italic">
            <span className="truncate text-amber-100">{label}</span>
            <span className="shrink-0 bg-white px-3 py-0.5 font-mono text-sm font-black text-[#0d0a0d] shadow-[3px_3px_0_#e11d48]">
              {pct}%{total > 0 ? ` · ${clampedLoaded}/${total}` : ''}
            </span>
          </div>
          <div
            className="relative h-6 w-full border-2 border-white bg-[#171117] p-0.5 shadow-[5px_5px_0_rgba(0,0,0,0.95)]"
            style={{ transform: 'skewX(-12deg)' }}
          >
            <div
              className="p5-stripes-animated relative h-full transition-[width] duration-150 ease-out"
              style={{ width: `${Math.max(4, pct)}%` }}
            >
              <img
                src={P5_UI.loadingMascot}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute -right-6 -top-8 h-11 w-11 animate-bounce object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]"
                style={{ transform: 'skewX(12deg)' }}
              />
            </div>
          </div>
        </div>

        <p className="mt-5 text-center text-xs font-bold text-slate-300">
          首次进入需缓存关键美术与音效，之后开局将秒级直达雀桌
        </p>
      </div>
    </div>
  );
}
