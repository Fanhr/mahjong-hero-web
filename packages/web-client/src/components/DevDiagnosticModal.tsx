import { useState } from 'react';
import { Activity, Database, Layers, X } from 'lucide-react';
import { isNoDeadline, TUTORIAL_NO_DEADLINE_MS } from '@mahjong-web/shared';
import { PixiTablePreview } from './PixiTablePreview.js';
import { useGameStore } from '../store/gameStore.js';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function DevDiagnosticModal() {
  const {
    devDrawerOpen,
    setDevDrawerOpen,
    clock,
    traces,
    clearTraces,
    ping,
    previewEndgameRiver,
    previewFullMelds,
    previewWinDamage,
    previewReserveSwap,
    previewGreatWinVideo,
    previewBattleVfx,
    stateSync,
    transportState,
    configReport,
    assetsManifest,
  } = useGameStore();

  const [tab, setTab] = useState<'trace' | 'pixi' | 'assets'>('trace');

  if (!devDrawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-white">M0 / M1 协议与资产诊断台</span>
            <div className="flex gap-1">
              {[
                { id: 'trace' as const, label: '二进制帧流水', icon: Activity },
                { id: 'pixi' as const, label: 'PixiJS 2.5D 画布', icon: Layers },
                { id: 'assets' as const, label: '资产与配置报告', icon: Database },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs ${
                    tab === id
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => setDevDrawerOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'trace' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-mono text-slate-300">
                  状态: {transportState} | RTT: {clock.rttMs}ms | ServerOffset: {clock.serverOffsetMs.toString()}ms |
                  kTutorialNoDeadline: {String(isNoDeadline(TUTORIAL_NO_DEADLINE_MS))}
                </div>
                <div className="flex gap-2">
                  <button
                    disabled={transportState !== 'connected'}
                    onClick={ping}
                    className="rounded bg-sky-600 px-2.5 py-1 text-white disabled:opacity-40"
                  >
                    手动 Ping
                  </button>
                  {stateSync && (
                    <>
                      <button
                        onClick={previewEndgameRiver}
                        className="rounded bg-amber-600 px-2.5 py-1 text-white hover:bg-amber-500"
                      >
                        模拟2人淘汰长牌河 (32张)
                      </button>
                      <button
                        onClick={previewFullMelds}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-white hover:bg-emerald-500"
                      >
                        模拟四家副露
                      </button>
                      <button
                        onClick={previewWinDamage}
                        className="rounded bg-rose-600 px-2.5 py-1 text-white hover:bg-rose-500"
                      >
                        模拟和牌伤害演出
                      </button>
                      <button
                        onClick={previewReserveSwap}
                        className="rounded bg-purple-600 px-2.5 py-1 text-white hover:bg-purple-500"
                      >
                        模拟满槽换卡
                      </button>
                      <button
                        onClick={previewGreatWinVideo}
                        className="rounded bg-amber-600 px-2.5 py-1 text-white hover:bg-amber-500"
                      >
                        预览高伤大招视频
                      </button>
                      <button
                        onClick={previewBattleVfx}
                        className="rounded bg-teal-600 px-2.5 py-1 text-white hover:bg-teal-500"
                      >
                        预览金币/技能/荒牌 VFX
                      </button>
                    </>
                  )}
                  <button
                    onClick={clearTraces}
                    className="rounded border border-slate-700 px-2.5 py-1 text-slate-300"
                  >
                    清空
                  </button>
                </div>
              </div>

              <div className="max-h-[60vh] overflow-y-auto rounded-lg bg-slate-900 p-2 font-mono text-xs space-y-1">
                {traces.map((t) => (
                  <div key={t.id} className="flex items-baseline gap-2 border-b border-slate-800/70 py-1">
                    <span className="text-slate-500">{t.at}</span>
                    <span
                      className={`w-10 shrink-0 font-semibold ${
                        t.dir === 'C->S'
                          ? 'text-emerald-400'
                          : t.dir === 'S->C'
                            ? 'text-sky-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {t.dir}
                    </span>
                    <span className="w-36 shrink-0 text-white">{t.msgName}</span>
                    <span className="w-12 shrink-0 text-right text-slate-500">{t.bytes > 0 ? `${t.bytes}B` : ''}</span>
                    <span className="truncate text-slate-300">{t.summary}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'pixi' && <PixiTablePreview />}

          {tab === 'assets' && (
            <div className="space-y-4 text-xs">
              {assetsManifest && (
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                  <div className="font-semibold text-emerald-300">
                    资产瘦身总览：{assetsManifest.summary.totalFiles} 文件 ·{' '}
                    {formatBytes(assetsManifest.summary.totalSourceBytes)} →{' '}
                    {formatBytes(assetsManifest.summary.totalOutputBytes)}（瘦身{' '}
                    {assetsManifest.summary.compressionRatioPct}%）
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-4">
                    {Object.entries(assetsManifest.summary.byCategory).map(([cat, s]) => (
                      <div key={cat} className="rounded bg-slate-950 p-2 font-mono">
                        <div className="text-emerald-300">{cat}</div>
                        <div className="text-slate-400">
                          {s.count} · {formatBytes(s.outputBytes)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {configReport && (
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
                  <div className="font-semibold text-white">
                    配置表：{configReport.tables.length} 张 KPL JSON + {configReport.serverCardCount} 张服务端真源
                  </div>
                  {configReport.crossCheckWarnings.map((w, i) => (
                    <div key={i} className="font-mono text-amber-300">
                      • {w}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
