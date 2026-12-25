import { Megaphone, Sparkles } from 'lucide-react';
import { P5_UI } from '../assets/assetMap.js';
import { LATEST_ANNOUNCEMENT } from '../data/announcements.js';

interface PreloadOverlayProps {
  title?: string;
  label: string;
  loaded: number;
  total: number;
  showLatestUpdate?: boolean;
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
  showLatestUpdate,
}: PreloadOverlayProps) {
  const safeTotal = Math.max(1, total);
  const clampedLoaded = Math.max(0, Math.min(safeTotal, loaded));
  const pct = total <= 0 ? 100 : Math.round((clampedLoaded / safeTotal) * 100);
  const shouldShowUpdateCard =
    showLatestUpdate ?? title === '开战！麻神力攻学院';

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
              正在准备牌桌与角色语音...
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
          正在布置学院雀桌，即将入座
        </p>

        {shouldShowUpdateCard && (
          <div className="mt-5 border-2 border-white/30 bg-[#140e14]/90 px-4 py-3.5 shadow-[5px_5px_0_rgba(0,0,0,0.85)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 bg-[#dc2626] px-2 py-0.5 text-[11px] font-black italic text-white">
                <Megaphone className="h-3.5 w-3.5 text-amber-200" />
                近期更新
              </span>
              <span className="bg-amber-400 px-2 py-0.5 font-mono text-[11px] font-black text-[#0d0a0d]">
                {LATEST_ANNOUNCEMENT.version}
              </span>
              <span className="text-sm font-black text-white">
                {LATEST_ANNOUNCEMENT.title}
              </span>
              <span className="ml-auto font-mono text-[11px] font-bold text-slate-400">
                {LATEST_ANNOUNCEMENT.date}
              </span>
            </div>
            <ul className="mt-2.5 space-y-1.5 text-xs font-medium leading-relaxed text-slate-200">
              {LATEST_ANNOUNCEMENT.highlights.slice(0, 2).map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rotate-45 bg-amber-400" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
