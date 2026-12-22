import { Sparkles } from 'lucide-react';
import { BACKGROUNDS } from '../assets/assetMap.js';

interface PreloadOverlayProps {
  title?: string;
  label: string;
  loaded: number;
  total: number;
}

/**
 * 舞台内资源预加载进度遮罩：
 * - 使用 absolute inset-0 贴合当前 StageViewport 坐标，在 16:9~18:9 与移动端横屏下均等比清晰呈现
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
    <div className="absolute inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden bg-slate-950 text-slate-100 select-none">
      <img
        src={BACKGROUNDS.battle}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-[2px]"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(16,65,51,0.38) 0%, rgba(7,12,18,0.88) 70%, rgba(0,0,0,0.96) 100%)',
        }}
      />

      <div className="relative z-10 flex w-[700px] flex-col items-center gap-6 rounded-3xl border-2 border-amber-400/50 bg-slate-950/90 px-12 py-10 shadow-[0_24px_80px_rgba(0,0,0,0.9)] backdrop-blur-xl">
        <div className="flex items-center gap-3.5">
          <div className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-amber-500/20 p-2.5 text-amber-300 ring-1 ring-amber-400/50">
            <Sparkles className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-3xl font-black tracking-wide text-white">{title}</h2>
            <p className="text-sm font-medium text-emerald-300/90">正在为您准备清晰的牌面与语音资源</p>
          </div>
        </div>

        <div className="w-full space-y-2.5">
          <div className="flex items-center justify-between text-base font-bold">
            <span className="truncate text-amber-100">{label}</span>
            <span className="shrink-0 font-mono text-amber-300">
              {pct}%{total > 0 ? ` · ${clampedLoaded}/${total}` : ''}
            </span>
          </div>
          <div className="h-4 w-full overflow-hidden rounded-full border border-slate-700/90 bg-slate-900 p-0.5 shadow-inner">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-300 transition-[width] duration-150 ease-out shadow-[0_0_16px_rgba(52,211,153,0.65)]"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
        </div>

        <p className="text-sm text-slate-300">首次进入需要缓存关键图片与音效，之后开局将秒级进入牌桌</p>
      </div>
    </div>
  );
}
