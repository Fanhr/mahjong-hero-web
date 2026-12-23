import { useEffect, useRef, useState } from 'react';
import { Music, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { sfx, type AudioSnapshot } from '../audio/sfxManager.js';

const TRACK_TITLES: Record<string, string> = {
  'Lobby-1': '学院大厅 1',
  'Lobby-2': '学院大厅 2',
  'Lobby-3': '学院大厅 3',
  'Battle-1': '雀桌激战 1',
  'Battle-2': '雀桌激战 2',
  'Battle-3': '雀桌激战 3',
  'Battle-4': '雀桌激战 4',
};

function friendlyTrackName(rawName: string | null): string | null {
  if (!rawName) return null;
  return TRACK_TITLES[rawName] ?? '学院背景乐';
}

/**
 * 紧凑型音控组件：
 * - 单击图标展开浮层，独立调节 BGM 音量、角色语音/音效音量、一键静音与切歌
 * - 若浏览器首屏拦截自动播放，提示点按即可开启 BGM
 */
interface AudioControlButtonProps {
  size?: 'default' | 'compact';
  variant?: 'default' | 'battle';
}

export function AudioControlButton({ size = 'default', variant = 'default' }: AudioControlButtonProps) {
  const [snap, setSnap] = useState<AudioSnapshot>(() => sfx.getSnapshot());
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const trackLabel = friendlyTrackName(snap.currentTrackName);
  const isCompact = size === 'compact';
  const isBattle = variant === 'battle';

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
        title={snap.muted ? '声音已静音（点击调整）' : `音频设置${trackLabel ? ` · ${trackLabel}` : ''}`}
        className={`inline-flex items-center gap-1.5 rounded-full border leading-none backdrop-blur transition focus:outline-none focus-visible:ring-2 ${
          isBattle
            ? 'focus-visible:ring-[#e6be78]/70'
            : 'focus-visible:ring-emerald-400/70'
        } ${
          isCompact ? 'h-[32px] px-3 text-xs font-bold' : 'h-[44px] px-4 text-base font-bold'
        } ${
          isBattle
            ? open
              ? 'border-[#e6be78]/85 bg-[#2a1d11]/90 text-[#fff3d6] shadow-[0_0_14px_rgba(212,165,90,0.35),inset_0_1px_0_rgba(255,235,186,0.3)]'
              : 'border-[#c99b56]/50 bg-[#16100c]/85 text-[#f6e7cb] shadow-[0_4px_14px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,226,166,0.2)] hover:border-[#e6be78] hover:text-white'
            : open
              ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700/80 bg-slate-950/75 text-slate-300 hover:text-white'
        }`}
      >
        {snap.muted ? (
          <VolumeX className={`${isCompact ? 'h-3.5 w-3.5' : 'h-5 w-5'} shrink-0 text-stone-500`} />
        ) : (
          <Volume2
            className={`${isCompact ? 'h-3.5 w-3.5' : 'h-5 w-5'} shrink-0 ${
              isBattle ? 'text-[#e6be78]' : 'text-emerald-400'
            }`}
          />
        )}
        <span className={`inline font-bold opacity-95 ${isCompact ? 'text-xs' : 'text-sm'}`}>
          {snap.muted ? '静音' : '音效'}
        </span>
      </button>

      {open && (
        <div
          className={`absolute right-0 z-50 w-[310px] rounded-2xl border p-4 text-sm shadow-2xl backdrop-blur-md ${
            isBattle
              ? 'border-[#d4a55a]/60 bg-[#140e0b]/95 text-[#f6e7cb]'
              : 'border-amber-400/35 bg-slate-950/95 text-slate-200'
          } ${isCompact ? 'top-10' : 'top-12'}`}
        >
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
                  背景音乐{' '}
                  <span className="text-[10px] font-medium text-amber-300/90">
                    {trackLabel ?? '-'}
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
              点击页面任意位置即可开启背景音乐
            </div>
          )}
        </div>
      )}
    </div>
  );
}
