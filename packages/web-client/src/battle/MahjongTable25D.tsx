import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { formatX10, GameStateProto, windName } from '@mahjong-web/shared';
import { BACKGROUNDS, BATTLE_UI } from '../assets/assetMap.js';
import type { DiscardAnimEvent } from '../store/gameStore.js';
import {
  MahjongTable3DCanvas,
  type TableProjectionSnapshot,
} from './three/MahjongTable3DCanvas.js';
import { TileSprite } from './TileSprite.js';

export interface MahjongTable25DProps {
  stateSync: GameStateProto.StateSync;
  countdownSec: number | null;
  activeDiscardAnim?: DiscardAnimEvent | null;
}

/**
 * 复用原 KPL 3D 少女手模离线烘焙的 8 帧透明 WebP 序列帧：
 * - 零运行时负担，首次挂载预加载全部帧，还原《雀魂》质感瓷肌手部捏牌→放牌→收回动作
 */
let handFramesPreloaded = false;
function preloadDiscardHandFrames() {
  if (handFramesPreloaded || typeof Image === 'undefined') return;
  handFramesPreloaded = true;
  for (const url of BATTLE_UI.discardHandFrames) {
    const img = new Image();
    img.src = url;
  }
}

function BakedKplDiscardHand({ animId }: { animId: number }) {
  const [frameIdx, setFrameIdx] = useState(0);

  useEffect(() => {
    preloadDiscardHandFrames();
    setFrameIdx(0);
    const totalFrames = BATTLE_UI.discardHandFrames.length;
    const stepMs = 66;
    const id = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1 < totalFrames ? prev + 1 : prev));
    }, stepMs);
    return () => window.clearInterval(id);
  }, [animId]);

  const src = BATTLE_UI.discardHandFrames[frameIdx] ?? BATTLE_UI.discardHandFrames[3]!;
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className="block h-[210px] w-[168px] max-w-none object-contain drop-shadow-[0_14px_18px_rgba(0,0,0,0.65)]"
    />
  );
}

/**
 * 精准对齐 3D 桌面弃牌格的切牌手部掠影 + 拍桌涟漪层
 */
function DiscardHandOverlay({
  anim,
  relSeat,
  riverCount,
  projection,
}: {
  anim: DiscardAnimEvent;
  relSeat: 0 | 1 | 2 | 3;
  riverCount: number;
  projection: TableProjectionSnapshot | null;
}) {
  const pt = projection
    ? projection.projectRiverTile(relSeat, anim.discardIndex, riverCount)
    : relSeat === 0
      ? { xPct: 50, yPct: 64 }
      : relSeat === 2
        ? { xPct: 50, yPct: 34 }
        : relSeat === 3
          ? { xPct: 34, yPct: 48 }
          : { xPct: 66, yPct: 48 };

  const rotationDeg = relSeat === 0 ? 0 : relSeat === 1 ? -90 : relSeat === 2 ? 180 : 90;

  return (
    <div
      className="pointer-events-none absolute z-40"
      style={{
        left: `${pt.xPct.toFixed(2)}%`,
        top: `${pt.yPct.toFixed(2)}%`,
        transform: `translate(-50%, -50%) rotate(${rotationDeg}deg)`,
      }}
    >
      {/* 1) 落牌瞬间的翡翠金拍桌涟漪 */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <motion.div
          initial={{ scale: 0.35, opacity: 0 }}
          animate={{ scale: [0.35, 0.78, 1.95], opacity: [0, 0.92, 0] }}
          transition={{ duration: 0.54, times: [0, 0.38, 1], ease: 'easeOut' }}
          className="h-12 w-12 rounded-full border-2 border-amber-300/90 bg-emerald-300/20 shadow-[0_0_18px_rgba(251,191,36,0.75)]"
        />
      </div>

      {/* 2) 随手部下压落位的圆润瓷牌 */}
      <motion.div
        initial={{ y: 78, scale: 1.24, opacity: 0.96 }}
        animate={{ y: 0, scale: 0.95, opacity: [0.98, 1, 0] }}
        transition={{ duration: 0.28, times: [0, 0.8, 1], ease: [0.2, 0.9, 0.3, 1] }}
        className="relative flex items-center justify-center"
      >
        <TileSprite tile={anim.tile} size="river" variant="flat" compact={false} />
      </motion.div>

      {/* 3) 原版 KPL 3D 少女手模预烘焙 8 帧动画 */}
      <div className="absolute left-1/2 top-1/2 h-[210px] w-[168px] -translate-x-1/2 -translate-y-1/2">
        <motion.div
          initial={{ y: 142, x: -4, opacity: 0, scale: 0.94 }}
          animate={{
            y: [142, 80, 84, 146],
            x: [-4, -10, -8, -2],
            opacity: [0, 1, 1, 0],
            scale: [0.94, 1.02, 0.98, 0.92],
          }}
          transition={{
            duration: 0.56,
            times: [0, 0.34, 0.68, 1],
            ease: [0.22, 1, 0.36, 1],
          }}
          className="h-[210px] w-[168px]"
        >
          <BakedKplDiscardHand animId={anim.id} />
        </motion.div>
      </div>
    </div>
  );
}

/**
 * 《雀魂》风格实时 WebGL 3D 透视麻将桌容器：
 * - 主渲染引擎：Three.js 实时渲染圆润双色倒角 3D 牌体、柔影、四面红木实木边框、双层牌山、立牌手牌、弃牌河与副露区
 * - DOM 叠加层：根据真实相机投影精确对齐中央古铜电子风盘、淘汰状态胶囊与 8 帧少女切牌手模动画
 * - 兜底机制：若无 WebGL 环境（如受限 headless 浏览器），自动降级为静态高清概念桌面图
 */
export function MahjongTable25D({
  stateSync,
  countdownSec,
  activeDiscardAnim = null,
}: MahjongTable25DProps) {
  const [webglFailed, setWebglFailed] = useState(false);
  const [projection, setProjection] = useState<TableProjectionSnapshot | null>(null);

  const handleProjection = useCallback((proj: TableProjectionSnapshot) => {
    setProjection(proj);
  }, []);

  const handleWebGLFailed = useCallback(() => {
    setWebglFailed(true);
  }, []);

  const self = stateSync.self!;
  const selfSeat = self.seat;

  const oppByRel = (offset: 1 | 2 | 3) => {
    const seat = (selfSeat + offset) % 4;
    return stateSync.opponents.find((o) => o.seat === seat);
  };
  const rightOpp = oppByRel(1);
  const acrossOpp = oppByRel(2);
  const leftOpp = oppByRel(3);

  const curSeat = stateSync.currentSeat;
  const selfTurn = curSeat === selfSeat;
  const acrossTurn = acrossOpp ? curSeat === acrossOpp.seat : false;
  const leftTurn = leftOpp ? curSeat === leftOpp.seat : false;
  const rightTurn = rightOpp ? curSeat === rightOpp.seat : false;

  const animRelSeat =
    activeDiscardAnim !== null ? (((activeDiscardAnim.seat - selfSeat + 4) % 4) as 0 | 1 | 2 | 3) : null;
  const animRiverCount =
    animRelSeat === 0
      ? self.discardTiles.length
      : animRelSeat === 1
        ? (rightOpp?.discardTiles.length ?? 0)
        : animRelSeat === 2
          ? (acrossOpp?.discardTiles.length ?? 0)
          : animRelSeat === 3
            ? (leftOpp?.discardTiles.length ?? 0)
            : 0;

  const compassX = projection ? `${projection.centerWell.xPct.toFixed(2)}%` : '50%';
  const compassY = projection ? `${projection.centerWell.yPct.toFixed(2)}%` : '48%';
  const compassW = projection
    ? `${Math.max(10.5, Math.min(18, projection.centerWellWidthPct * 1.04)).toFixed(2)}%`
    : '14%';
  const compassH = projection
    ? `${Math.max(16, Math.min(26, projection.centerWellHeightPct * 1.12)).toFixed(2)}%`
    : '20%';

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* 1. 实时 WebGL 3D 麻将桌（Three.js 圆润双色倒角瓷牌 + 柔和阴影 + 3D 透视电子风盘） */}
      {!webglFailed ? (
        <MahjongTable3DCanvas
          stateSync={stateSync}
          countdownSec={countdownSec}
          onWebGLFailed={handleWebGLFailed}
          onProjectionReady={handleProjection}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <img
            src={BACKGROUNDS.tabletopConceptA}
            alt="麻将桌盘面"
            draggable={false}
            className="h-[88%] w-[82%] rounded-2xl object-cover shadow-[0_32px_64px_rgba(0,0,0,0.85)] ring-2 ring-[#c99b56]/45"
          />
        </div>
      )}

      {/* 2. 对手已淘汰标签（贴合 3D 桌面对应侧实木边） */}
      {acrossOpp?.eliminated && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25 bg-[#0d0a0c]/85 px-3 py-1 text-xs font-black tracking-wider text-slate-300 shadow"
          style={{
            left: `${(projection?.oppHandAnchor.top.xPct ?? 50).toFixed(2)}%`,
            top: `${(projection?.oppHandAnchor.top.yPct ?? 14).toFixed(2)}%`,
          }}
        >
          已淘汰
        </div>
      )}
      {leftOpp?.eliminated && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25 bg-[#0d0a0c]/85 px-3 py-1 text-xs font-black tracking-wider text-slate-300 shadow"
          style={{
            left: `${(projection?.oppHandAnchor.left.xPct ?? 18).toFixed(2)}%`,
            top: `${(projection?.oppHandAnchor.left.yPct ?? 48).toFixed(2)}%`,
          }}
        >
          已淘汰
        </div>
      )}
      {rightOpp?.eliminated && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25 bg-[#0d0a0c]/85 px-3 py-1 text-xs font-black tracking-wider text-slate-300 shadow"
          style={{
            left: `${(projection?.oppHandAnchor.right.xPct ?? 82).toFixed(2)}%`,
            top: `${(projection?.oppHandAnchor.right.yPct ?? 48).toFixed(2)}%`,
          }}
        >
          已淘汰
        </div>
      )}

      {/* 3. 非 WebGL 兜底模式下的古铜黑曜石电子风盘（WebGL 模式已直接作为 3D 桌面贴图渲染） */}
      {webglFailed && (
        <div
          className="pointer-events-none absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center"
          style={{
            left: compassX,
            top: compassY,
            width: compassW,
            height: compassH,
            minWidth: '124px',
            minHeight: '108px',
          }}
        >
          <img
            src={BATTLE_UI.compassBezel}
            alt=""
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_10px_22px_rgba(0,0,0,0.85)]"
          />
          <div className="relative z-10 flex h-[70%] w-[70%] flex-col items-center justify-center">
            {/* 顶部对家方向条 */}
            <div
              className={`absolute -top-0.5 left-1 right-1 flex items-center justify-center gap-1 border-b pb-0.5 text-[11px] font-black transition ${
                acrossTurn
                  ? 'border-amber-300 text-amber-200 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                  : 'border-[#c99b56]/25 text-[#a8926d]'
              }`}
            >
              <span>{acrossOpp ? windName(acrossOpp.seatWind) : ''}</span>
              <span className="font-mono text-[10px] opacity-90">
                {acrossOpp ? formatX10(acrossOpp.hpX10) : ''}
              </span>
            </div>

            {/* 底部自家方向条 */}
            <div
              className={`absolute -bottom-0.5 left-1 right-1 flex items-center justify-center gap-1 border-t pt-0.5 text-[11px] font-black transition ${
                selfTurn
                  ? 'border-amber-300 text-amber-200 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                  : 'border-[#c99b56]/25 text-[#a8926d]'
              }`}
            >
              <span>{windName(self.seatWind)}</span>
              <span className="font-mono text-[10px] opacity-90">{formatX10(self.hpX10)}</span>
            </div>

            {/* 左侧上家指示灯 */}
            <div
              className={`absolute -left-0.5 bottom-5 top-5 flex flex-col items-center justify-center border-r pr-0.5 text-[11px] font-black ${
                leftTurn ? 'border-amber-300 text-amber-200' : 'border-[#c99b56]/25 text-[#8f7b5b]'
              }`}
            >
              <span>{leftOpp ? windName(leftOpp.seatWind) : ''}</span>
            </div>

            {/* 右侧下家指示灯 */}
            <div
              className={`absolute -right-0.5 bottom-5 top-5 flex flex-col items-center justify-center border-l pl-0.5 text-[11px] font-black ${
                rightTurn ? 'border-amber-300 text-amber-200' : 'border-[#c99b56]/25 text-[#8f7b5b]'
              }`}
            >
              <span>{rightOpp ? windName(rightOpp.seatWind) : ''}</span>
            </div>

            {/* 中央数字：东 1 局 + 余牌 + 倒计时 */}
            <div className="flex flex-col items-center justify-center text-center leading-tight">
              <div className="text-xs font-black tracking-widest text-[#f6d388]">
                {windName(stateSync.prevalentWind)} {stateSync.roundInWind} 局
              </div>
              <div className="mt-0.5 font-mono text-[11px] font-bold text-emerald-300">
                余 {stateSync.wallRemaining}
              </div>
              {countdownSec !== null && (
                <div
                  className={`mt-0.5 rounded px-1.5 py-[1px] font-mono text-[11px] font-extrabold ${
                    countdownSec <= 5
                      ? 'animate-pulse bg-rose-600/85 text-white'
                      : 'bg-amber-500/25 text-amber-100 ring-1 ring-[#d4a55a]/45'
                  }`}
                >
                  {countdownSec}s
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. 精准对齐 3D 弃牌河目标格的切牌手部动画 */}
      <AnimatePresence>
        {activeDiscardAnim && animRelSeat !== null && (
          <DiscardHandOverlay
            key={activeDiscardAnim.id}
            anim={activeDiscardAnim}
            relSeat={animRelSeat}
            riverCount={animRiverCount}
            projection={projection}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
