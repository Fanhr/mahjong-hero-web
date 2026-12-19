import { useEffect, useRef, useState } from 'react';
import { Music, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { sfx, type AudioSnapshot } from '../audio/sfxManager.js';

/**
 * 紧凑型音控组件：
 * - 单击图标展开浮层，独立调节 BGM 音量、角色语音/音效音量、一键静音与切歌
 * - 若浏览器首屏拦截自动播放，提示点按即可开启 BGM
 */
export function AudioControlButton() {
  const [snap, setSnap] = useState<AudioSnapshot>(() => sfx.getSnapshot());
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => sfx.subscribe(() => setSnap(sfx.getSnapshot())), []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={snap.muted ? '声音已静音（点击调整）' : `音频设置 · ${snap.currentTrackName ?? 'BGM'}`}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs backdrop-blur transition ${
          open
            ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
            : 'border-slate-700/80 bg-slate-950/75 text-slate-300 hover:text-white'
        }`}
      >
        {snap.muted ? (
          <VolumeX className="h-3.5 w-3.5 text-slate-500" />
        ) : (
          <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
        )}
        <span className="hidden sm:inline font-mono text-[10px] opacity-85">
          {snap.muted ? '静音' : snap.currentTrackName ?? '音频'}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-9 z-50 w-60 rounded-2xl border border-amber-400/35 bg-slate-950/95 p-3 text-xs text-slate-200 shadow-2xl backdrop-blur-md">
          <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="flex items-center gap-1.5 font-bold text-white">
              <Music className="h-3.5 w-3.5 text-amber-300" />
              音频与语音
            </span>
            <button
              type="button"
              onClick={() => sfx.setMuted(!snap.muted)}
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                snap.muted
                  ? 'bg-rose-500/25 text-rose-200 hover:bg-rose-500/35'
                  : 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
              }`}
            >
              {snap.muted ? '取消静音' : '一键静音'}
            </button>
          </div>

          {/* BGM 音量 + 切歌 */}
          <div className="space-y-2.5">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-slate-300">
                  BGM{' '}
                  <span className="font-mono text-[10px] text-amber-300/90">
                    {snap.currentTrackName ?? '-'}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-slate-400">
                    {Math.round(snap.bgmVolume * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => sfx.nextBgmTrack()}
                    title="切换下一首 BGM"
                    className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 hover:text-amber-200"
                  >
                    <SkipForward className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(snap.bgmVolume * 100)}
                onChange={(e) => sfx.setBgmVolume(Number(e.target.value) / 100)}
                className="h-1.5 w-full cursor-pointer accent-amber-400"
              />
            </div>

            {/* 音效 / 角色语音音量 */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-slate-300">角色语音与音效</span>
                <span className="font-mono text-[10px] text-slate-400">
                  {Math.round(snap.sfxVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(snap.sfxVolume * 100)}
                onChange={(e) => sfx.setSfxVolume(Number(e.target.value) / 100)}
                className="h-1.5 w-full cursor-pointer accent-emerald-400"
              />
            </div>
          </div>

          {snap.autoplayBlocked && !snap.muted && (
            <div className="mt-2 rounded-lg bg-amber-500/15 px-2 py-1 text-[10px] text-amber-200">
              浏览器等待首次交互，点击任意按钮即可开始播放 BGM
            </div>
          )}
        </div>
      )}
    </div>
  );
}
