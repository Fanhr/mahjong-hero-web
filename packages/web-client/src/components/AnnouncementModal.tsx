import { useEffect, useState } from 'react';
import { Calendar, Megaphone, Sparkles, X } from 'lucide-react';
import { sfx } from '../audio/sfxManager.js';
import {
  ANNOUNCEMENT_RELEASES,
  LATEST_ANNOUNCEMENT_VERSION,
} from '../data/announcements.js';
import {
  MENU_SCRIM_MODAL,
  P5_HEADER_STRIP,
  P5_PANEL_FRAME,
  P5_PRIMARY_CTA,
} from '../styles/p5Theme.js';
import { GlossaryText } from './GlossaryText.js';

interface AnnouncementModalProps {
  onClose: (suppressCurrentVersion: boolean) => void;
}

/**
 * 学院公告栏 / 近期版本更新记录弹窗（P5R 统一 2px 闭合白边与标准菜单蒙版）
 */
export function AnnouncementModal({ onClose }: AnnouncementModalProps) {
  const [selectedVersion, setSelectedVersion] = useState<string>(
    LATEST_ANNOUNCEMENT_VERSION,
  );
  const [suppressThisVersion, setSuppressThisVersion] = useState(true);

  const selected =
    ANNOUNCEMENT_RELEASES.find((r) => r.version === selectedVersion) ??
    ANNOUNCEMENT_RELEASES[0]!;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(suppressThisVersion);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, suppressThisVersion]);

  return (
    <div
      className={`${MENU_SCRIM_MODAL} z-[65]`}
      onClick={() => onClose(suppressThisVersion)}
    >
      <div
        className={`flex h-[620px] w-[980px] max-w-[92%] flex-col overflow-hidden ${P5_PANEL_FRAME}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div
          className={`flex shrink-0 items-center justify-between gap-3 px-6 py-3.5 ${P5_HEADER_STRIP}`}
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center border-2 border-white bg-[#0d0a0d] text-amber-300 shadow-[3px_3px_0_rgba(0,0,0,0.9)]">
              <Megaphone className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-lg font-black italic leading-none text-white">
                学院公告栏 · 近期版本更新记录
              </h3>
              <p className="mt-1 text-xs font-bold text-amber-200/95">
                麻神力攻学院最新动态与体验优化一览
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="关闭公告"
            onClick={() => {
              sfx.play('click', 0.65);
              onClose(suppressThisVersion);
            }}
            className="inline-flex h-10 w-10 items-center justify-center border-2 border-white/60 bg-[#120c12]/80 text-white transition hover:border-white hover:bg-white hover:text-[#0d0a0d]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 主体双栏 */}
        <div className="grid min-h-0 flex-1 grid-cols-12 gap-5 p-5">
          {/* 左栏：版本目录 */}
          <aside className="col-span-4 flex min-h-0 flex-col gap-2.5 overflow-y-auto pr-1">
            {ANNOUNCEMENT_RELEASES.map((rel) => {
              const active = rel.version === selected.version;
              return (
                <button
                  key={rel.version}
                  type="button"
                  onClick={() => {
                    sfx.play('click', 0.7);
                    setSelectedVersion(rel.version);
                  }}
                  className={`flex flex-col gap-1.5 border-2 p-3.5 text-left transition ${
                    active
                      ? 'border-white bg-gradient-to-r from-[#dc2626]/35 via-[#9f1239]/25 to-[#161016] shadow-[5px_5px_0_#e11d48]'
                      : 'border-white/25 bg-[#151015]/90 text-slate-300 hover:border-white/70 hover:bg-[#1e151d]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 font-mono text-xs font-black italic ${
                          active
                            ? 'bg-amber-400 text-[#0d0a0d]'
                            : 'bg-zinc-800 text-amber-200'
                        }`}
                      >
                        {rel.version}
                      </span>
                      {rel.badge && (
                        <span className="border border-white bg-[#dc2626] px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                          {rel.badge}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] font-bold text-slate-400">
                      {rel.date}
                    </span>
                  </div>
                  <div
                    className={`text-sm font-black leading-snug ${
                      active ? 'text-white' : 'text-slate-200'
                    }`}
                  >
                    {rel.title}
                  </div>
                </button>
              );
            })}
          </aside>

          {/* 右栏：选中版本详情 */}
          <section className="col-span-8 flex min-h-0 flex-col overflow-hidden border-2 border-white/30 bg-[#120d12]/90">
            <div className="shrink-0 border-b border-white/15 bg-gradient-to-r from-[#24131d] via-[#171017] to-[#120d12] px-6 py-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="inline-block border-2 border-white bg-[#dc2626] px-3 py-0.5 font-mono text-xs font-black italic text-amber-200 shadow-[3px_3px_0_#000]"
                  style={{ transform: 'skewX(-8deg)' }}
                >
                  <span
                    className="inline-block"
                    style={{ transform: 'skewX(8deg)' }}
                  >
                    {selected.version}
                  </span>
                </span>
                {selected.badge && (
                  <span
                    className="inline-block border-2 border-white bg-amber-400 px-2.5 py-0.5 text-xs font-black italic text-[#0d0a0d] shadow-[3px_3px_0_#000]"
                    style={{ transform: 'skewX(-8deg)' }}
                  >
                    <span
                      className="inline-block"
                      style={{ transform: 'skewX(8deg)' }}
                    >
                      {selected.badge}
                    </span>
                  </span>
                )}
                <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-xs font-bold text-slate-300">
                  <Calendar className="h-3.5 w-3.5 text-amber-300" />
                  {selected.date}
                </span>
              </div>

              <h4 className="mt-2.5 text-2xl font-black italic text-white">
                {selected.title}
              </h4>

              <div className="mt-2.5 flex items-start gap-2 border-l-4 border-amber-400 bg-amber-500/10 px-3.5 py-2 text-sm font-bold text-amber-100">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span><GlossaryText text={selected.summary} /></span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              <div className="mb-3 text-xs font-black tracking-[0.18em] text-rose-300">
                更新内容
              </div>
              <ul className="space-y-3">
                {selected.highlights.map((item, idx) => (
                  <li
                    key={`${selected.version}-${idx}`}
                    className="flex items-start gap-3 border border-white/15 bg-[#191219]/90 px-4 py-3 text-sm font-medium leading-relaxed text-slate-100"
                  >
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center bg-[#dc2626] font-mono text-xs font-black text-amber-200 shadow-[2px_2px_0_#000]">
                      {idx + 1}
                    </span>
                    <span><GlossaryText text={item} /></span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        {/* 底栏 */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t-2 border-white/20 bg-[#0b080b] px-6 py-3.5">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-200 select-none hover:text-white">
            <input
              type="checkbox"
              checked={suppressThisVersion}
              onChange={(e) => setSuppressThisVersion(e.target.checked)}
              className="h-4 w-4 accent-[#e11d48]"
            />
            <span>本版本（{LATEST_ANNOUNCEMENT_VERSION}）不再自动弹出</span>
          </label>

          <button
            type="button"
            onClick={() => {
              sfx.play('button', 0.8);
              onClose(suppressThisVersion);
            }}
            className={`inline-flex h-[44px] items-center justify-center px-8 text-sm italic ${P5_PRIMARY_CTA}`}
            style={{ transform: 'skewX(-8deg)' }}
          >
            <span style={{ transform: 'skewX(8deg)' }}>我知道了</span>
          </button>
        </div>
      </div>
    </div>
  );
}
