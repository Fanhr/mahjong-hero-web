import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CommonProto, formatX10, GameStateProto, windName } from '@mahjong-web/shared';
import { BACKGROUNDS, BATTLE_UI } from '../assets/assetMap.js';
import type { DiscardAnimEvent } from '../store/gameStore.js';
import { calcMeldStripLayout, MELD_GAP_PX, MELD_SIDEWAYS_H, MELD_SIDEWAYS_W, MELD_UPRIGHT_H, MELD_UPRIGHT_W, type MeldRailSide } from './meldLayout.js';
import { calcDiscardGridCoord, calcRiverScale, layoutDiscardRiver } from './riverLayout.js';
import { TileSprite } from './TileSprite.js';

export interface MahjongTable25DProps {
  stateSync: GameStateProto.StateSync;
  countdownSec: number | null;
  activeDiscardAnim?: DiscardAnimEvent | null;
}

// 统一四家弃牌河的桌面物理牌体规格（size="river": 30x40px，抵消 WebP 7.8% / 3.9% 透明边），
// 使自家与三家对手的弃牌在同一 2.5D 桌面上完全等大，仅通过 rotateX(22deg) 透视产生自然近大远小。
const RIVER_PITCH_X = 25.8; // river (30px - 4.2px)
const RIVER_PITCH_Y = 37.4; // river (40px - 2.6px)
const RIVER_HALF_6 = (6 * RIVER_PITCH_X) / 2; // 77.4px

const SIDE_ROW_STEP = 37; // river 旋转 90° 后横向厚度
const SIDE_COL_STEP = 26; // river 旋转 90° 后纵向宽度
const SIDE_HALF_6 = (6 * SIDE_COL_STEP) / 2; // 78px

/**
 * 真实麻将牌桌风格 4 方位副露区（按来源座位横置被鸣张，锚定各家右手边绿呢内侧，自动等比缩放防越界）：
 * - 自家 bottom (0°): 右下角向左展开
 * - 下家 right (-90°): 右上角向下展开
 * - 对家 top (180°): 左上角向右展开
 * - 上家 left (+90°): 左下角向上展开
 */
function TableMeldZone({
  melds,
  ownerSeat,
  side,
}: {
  melds: CommonProto.Meld[];
  ownerSeat: number;
  side: MeldRailSide;
}) {
  if (melds.length === 0) return null;
  const layout = calcMeldStripLayout(melds, ownerSeat, side);
  const isVertical = side === 'left' || side === 'right';

  const containerClass =
    side === 'bottom'
      ? 'flex-row-reverse items-end'
      : side === 'top'
        ? 'flex-row items-start'
        : side === 'right'
          ? 'flex-col items-end'
          : 'flex-col-reverse items-start';

  const meldFlexClass =
    side === 'bottom'
      ? 'flex-row items-end'
      : side === 'top'
        ? 'flex-row-reverse items-start'
        : side === 'right'
          ? 'flex-col items-end'
          : 'flex-col-reverse items-start';

  const transformOrigin =
    side === 'bottom'
      ? '100% 100%'
      : side === 'top'
        ? '0% 0%'
        : side === 'right'
          ? '100% 0%'
          : '0% 100%';

  const tileRotationClass = (sideways: boolean): string => {
    if (side === 'bottom') return sideways ? '-rotate-90' : '';
    if (side === 'top') return sideways ? 'rotate-90' : 'rotate-180';
    if (side === 'right') return sideways ? 'rotate-180' : '-rotate-90';
    // left (+90°)
    return sideways ? 'rotate-0' : 'rotate-90';
  };

  return (
    <div
      className={`pointer-events-none flex ${containerClass}`}
      style={{
        gap: `${MELD_GAP_PX}px`,
        transform: layout.scale < 1 ? `scale(${layout.scale.toFixed(3)})` : undefined,
        transformOrigin,
        transformStyle: 'preserve-3d',
      }}
    >
      {layout.melds.map((m, mi) => (
        <div
          key={mi}
          style={{ transformStyle: 'preserve-3d' }}
          className={`flex ${meldFlexClass} rounded-[4px] bg-black/30 p-[2px] shadow-[0_3px_8px_rgba(0,0,0,0.45)] ring-1 ring-[#d4a55a]/35`}
        >
          {m.tiles.map((mt, ti) => {
            const boxW = isVertical
              ? mt.sideways
                ? MELD_SIDEWAYS_H
                : MELD_UPRIGHT_H
              : mt.sideways
                ? MELD_SIDEWAYS_W
                : MELD_UPRIGHT_W;
            const boxH = isVertical
              ? mt.sideways
                ? MELD_SIDEWAYS_W
                : MELD_UPRIGHT_W
              : mt.sideways
                ? MELD_SIDEWAYS_H
                : MELD_UPRIGHT_H;
            return (
              <div
                key={`${mt.tile.tileId}-${ti}`}
                className="flex shrink-0 items-center justify-center overflow-visible"
                style={{ width: `${boxW}px`, height: `${boxH}px`, transformStyle: 'preserve-3d' }}
              >
                <div className={tileRotationClass(mt.sideways)} style={{ transformStyle: 'preserve-3d' }}>
                  <TileSprite
                    tile={mt.tile}
                    faceDown={mt.faceDown}
                    size="xs"
                    variant="flat"
                    extruded3d
                    compact={false}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** 渲染真实 CSS 3D 立牌棱柱（双层翡翠玉背+象牙白瓷面，自带顶盖、四面立壁与桌面阴影） */
function OpponentHandWall({
  count,
  side,
  eliminated = false,
}: {
  count: number;
  side: 'top' | 'left' | 'right';
  eliminated?: boolean;
}) {
  if (eliminated) {
    return (
      <div className="rounded-full border border-slate-500/60 bg-slate-950/80 px-3 py-1 text-[11px] font-black tracking-wider text-slate-300 shadow">
        已淘汰
      </div>
    );
  }
  const clamped = Math.max(0, Math.min(14, count));
  const H = 22;

  if (side === 'left' || side === 'right') {
    const isLeft = side === 'left';
    return (
      <div className="flex flex-col items-center gap-[1px]" style={{ transformStyle: 'preserve-3d' }}>
        {Array.from({ length: clamped }).map((_, i) => (
          <div
            key={i}
            className="relative h-[22px] w-[16px] shrink-0"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {/* 桌面投影 */}
            <span
              aria-hidden
              className="absolute inset-0 bg-black/55 blur-[2px]"
              style={{ transform: `translate3d(${isLeft ? -3 : 3}px, 3px, 0px)` }}
            />
            {/* 立牌顶盖（外侧翡翠玉 + 内侧象牙白） */}
            <span
              aria-hidden
              className="absolute inset-0 rounded-[2px]"
              style={{
                transform: `translateZ(${H}px)`,
                background: isLeft
                  ? 'linear-gradient(90deg, #ede5d3 0%, #d8ccb2 42%, #3ca082 46%, #1f644f 100%)'
                  : 'linear-gradient(270deg, #ede5d3 0%, #d8ccb2 42%, #3ca082 46%, #1f644f 100%)',
                boxShadow: 'inset 0 0 0 0.8px rgba(10,32,25,0.5), inset 0 1px 0 rgba(255,255,255,0.45)',
              }}
            />
            {/* 朝向桌面内侧的翡翠玉背立壁 */}
            <span
              aria-hidden
              className="absolute inset-y-0"
              style={
                isLeft
                  ? {
                      right: 0,
                      width: `${H}px`,
                      transformOrigin: 'right center',
                      transform: 'rotateY(90deg)',
                      background: 'linear-gradient(270deg, #134033 0%, #2b8368 68%, #47ac8e 100%)',
                      borderTop: '1px solid rgba(255,255,255,0.16)',
                      borderBottom: '1px solid rgba(0,0,0,0.45)',
                    }
                  : {
                      left: 0,
                      width: `${H}px`,
                      transformOrigin: 'left center',
                      transform: 'rotateY(-90deg)',
                      background: 'linear-gradient(90deg, #134033 0%, #2b8368 68%, #47ac8e 100%)',
                      borderTop: '1px solid rgba(255,255,255,0.16)',
                      borderBottom: '1px solid rgba(0,0,0,0.45)',
                    }
              }
            />
            {/* 底部南向侧壁（朝向镜头下方） */}
            <span
              aria-hidden
              className="absolute inset-x-0 bottom-0"
              style={{
                height: `${H}px`,
                transformOrigin: 'bottom center',
                transform: 'rotateX(-90deg)',
                background: isLeft
                  ? 'linear-gradient(90deg, #d7cbb0 0%, #bfb195 42%, #236e58 46%, #144335 100%)'
                  : 'linear-gradient(270deg, #d7cbb0 0%, #bfb195 42%, #236e58 46%, #144335 100%)',
              }}
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-[1px]" style={{ transformStyle: 'preserve-3d' }}>
      {Array.from({ length: clamped }).map((_, i) => (
        <div
          key={i}
          className="relative h-[16px] w-[24px] shrink-0"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* 桌面投影 */}
          <span
            aria-hidden
            className="absolute inset-0 bg-black/55 blur-[2px]"
            style={{ transform: 'translate3d(0px, 4px, 0px)' }}
          />
          {/* 顶盖（外远象牙白 + 近镜翡翠玉） */}
          <span
            aria-hidden
            className="absolute inset-0 rounded-[2px]"
            style={{
              transform: `translateZ(${H}px)`,
              background:
                'linear-gradient(180deg, #f3ecdc 0%, #d8ccb2 42%, #3ca082 46%, #1d614d 100%)',
              boxShadow: 'inset 0 0 0 0.8px rgba(10,32,25,0.5), inset 0 1px 0 rgba(255,255,255,0.5)',
            }}
          />
          {/* 面向镜头的翡翠玉背立壁 */}
          <span
            aria-hidden
            className="absolute inset-x-0 bottom-0"
            style={{
              height: `${H}px`,
              transformOrigin: 'bottom center',
              transform: 'rotateX(-90deg)',
              background: 'linear-gradient(180deg, #43a688 0%, #24725a 55%, #123b2f 100%)',
              borderLeft: '1px solid rgba(255,255,255,0.16)',
              borderRight: '1px solid rgba(0,0,0,0.45)',
            }}
          />
        </div>
      ))}
    </div>
  );
}

/**
 * 四面双层 3D 牌山（根据 wallRemaining 动态消减，增强真实牌桌前坐席的立体层次感）
 */
function TableTileWalls3D({ wallRemaining }: { wallRemaining: number }) {
  const maxStacks = 44; // top 12 + bottom 12 + left 10 + right 10
  const totalStacks = Math.max(0, Math.min(maxStacks, Math.ceil(wallRemaining / 2)));
  const topStacks = Math.min(12, Math.max(0, totalStacks - 32));
  const leftStacks = Math.min(10, Math.max(0, totalStacks - 22));
  const rightStacks = Math.min(10, Math.max(0, totalStacks - 12));
  const bottomStacks = Math.min(12, Math.max(0, totalStacks));
  const WALL_H = 14;
  const WALL_THICK = 22;

  const renderHWall = (stacks: number, className: string) => {
    if (stacks <= 0) return null;
    const len = stacks * 24;
    return (
      <div
        className={`pointer-events-none absolute z-[6] ${className}`}
        style={{ width: `${len}px`, height: `${WALL_THICK}px`, transformStyle: 'preserve-3d' }}
      >
        <span
          aria-hidden
          className="absolute inset-0 bg-black/55 blur-[2.5px]"
          style={{ transform: 'translate3d(2px, 4px, 0px)' }}
        />
        <span
          aria-hidden
          className="mh-tile-wall-top-h absolute inset-0 rounded-[2px] ring-1 ring-[#0d2e24]/60"
          style={{ transform: `translateZ(${WALL_H}px)` }}
        />
        <span
          aria-hidden
          className="mh-tile-wall-side-h absolute inset-x-0 bottom-0"
          style={{
            height: `${WALL_H}px`,
            transformOrigin: 'bottom center',
            transform: 'rotateX(-90deg)',
          }}
        />
      </div>
    );
  };

  const renderVWall = (stacks: number, side: 'left' | 'right', className: string) => {
    if (stacks <= 0) return null;
    const len = stacks * 24;
    return (
      <div
        className={`pointer-events-none absolute z-[6] ${className}`}
        style={{ width: `${WALL_THICK}px`, height: `${len}px`, transformStyle: 'preserve-3d' }}
      >
        <span
          aria-hidden
          className="absolute inset-0 bg-black/55 blur-[2.5px]"
          style={{ transform: `translate3d(${side === 'left' ? -2 : 2}px, 3px, 0px)` }}
        />
        <span
          aria-hidden
          className="mh-tile-wall-top-v absolute inset-0 rounded-[2px] ring-1 ring-[#0d2e24]/60"
          style={{ transform: `translateZ(${WALL_H}px)` }}
        />
        <span
          aria-hidden
          className="mh-tile-wall-side-v absolute inset-y-0"
          style={
            side === 'left'
              ? {
                  right: 0,
                  width: `${WALL_H}px`,
                  transformOrigin: 'right center',
                  transform: 'rotateY(90deg)',
                }
              : {
                  left: 0,
                  width: `${WALL_H}px`,
                  transformOrigin: 'left center',
                  transform: 'rotateY(-90deg)',
                }
          }
        />
        <span
          aria-hidden
          className="mh-tile-wall-side-h absolute inset-x-0 bottom-0"
          style={{
            height: `${WALL_H}px`,
            transformOrigin: 'bottom center',
            transform: 'rotateX(-90deg)',
          }}
        />
      </div>
    );
  };

  return (
    <>
      {renderHWall(topStacks, 'top-[13.5%] left-1/2 -translate-x-1/2')}
      {renderHWall(bottomStacks, 'bottom-[13.5%] left-1/2 -translate-x-1/2')}
      {renderVWall(leftStacks, 'left', 'left-[12.6%] top-1/2 -translate-y-1/2')}
      {renderVWall(rightStacks, 'right', 'right-[12.6%] top-1/2 -translate-y-1/2')}
    </>
  );
}

/**
 * 复用原 KPL 3D 少女手模（shou.fbx + Majiang_Hand_Girl_Hand_001_Low.png）离线烘焙的 8 帧透明 WebP 序列帧：
 * - 零运行时 3D 负担（8 帧合计仅 36 KB），原生还原《雀魂》质感瓷肌手部捏牌→放牌→收回动作
 * - 首次挂载预加载全部帧，播放过程零闪屏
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
      className="block h-[220px] w-[176px] max-w-none object-contain drop-shadow-[0_14px_18px_rgba(0,0,0,0.62)]"
    />
  );
}

/**
 * 2.5D 切牌手部掠影 + 牌面落桌 + 桌面拍击涟漪：
 * 复刻原 KPL DiscardHandAnimation.cs 的节奏（0~210ms 手挟牌落位拍桌，210~420ms 手部收回），
 * 按相对座次（自家/下家/对家/上家）自动旋转并精准对齐到 6→12 牌河目标格。
 */
function DiscardHandOverlay({
  anim,
  relSeat,
  riverCount,
}: {
  anim: DiscardAnimEvent;
  relSeat: 0 | 1 | 2 | 3;
  riverCount: number;
}) {
  const { row, col } = calcDiscardGridCoord(anim.discardIndex);
  const scale = calcRiverScale(riverCount);

  let anchorStyle: React.CSSProperties;
  let rotationDeg = 0;

  if (relSeat === 0) {
    const dx = (-RIVER_HALF_6 + (col + 0.5) * RIVER_PITCH_X) * scale;
    const dy = (row + 0.5) * RIVER_PITCH_Y * scale;
    anchorStyle = { left: `calc(50% + ${dx.toFixed(1)}px)`, top: `calc(63.5% + ${dy.toFixed(1)}px)` };
    rotationDeg = 0;
  } else if (relSeat === 2) {
    const dx = (RIVER_HALF_6 - (col + 0.5) * RIVER_PITCH_X) * scale;
    const dy = (row + 0.5) * RIVER_PITCH_Y * scale;
    anchorStyle = { left: `calc(50% + ${dx.toFixed(1)}px)`, bottom: `calc(63.5% + ${dy.toFixed(1)}px)` };
    rotationDeg = 180;
  } else if (relSeat === 3) {
    const dx = (row + 0.5) * SIDE_ROW_STEP * scale;
    const dy = (-SIDE_HALF_6 + (col + 0.5) * SIDE_COL_STEP) * scale;
    anchorStyle = { right: `calc(61.5% + ${dx.toFixed(1)}px)`, top: `calc(50% + ${dy.toFixed(1)}px)` };
    rotationDeg = 90;
  } else {
    const dx = (row + 0.5) * SIDE_ROW_STEP * scale;
    const dy = (-SIDE_HALF_6 + (col + 0.5) * SIDE_COL_STEP) * scale;
    anchorStyle = { left: `calc(61.5% + ${dx.toFixed(1)}px)`, bottom: `calc(50% + ${dy.toFixed(1)}px)` };
    rotationDeg = -90;
  }

  return (
    <div
      className="pointer-events-none absolute z-40"
      style={{
        ...anchorStyle,
        transform: `translate(-50%, -50%) rotate(${rotationDeg}deg) translateZ(18px)`,
      }}
    >
      {/* 1) 落牌瞬间的翡翠金拍桌涟漪（外层纯定位居中，内层 motion 专司缩放，避免覆盖 translate） */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <motion.div
          initial={{ scale: 0.35, opacity: 0 }}
          animate={{ scale: [0.35, 0.75, 1.95], opacity: [0, 0.92, 0] }}
          transition={{ duration: 0.54, times: [0, 0.38, 1], ease: 'easeOut' }}
          className="h-12 w-12 rounded-full border-2 border-amber-300/90 bg-emerald-300/20 shadow-[0_0_18px_rgba(251,191,36,0.75)]"
        />
      </div>

      {/* 2) 随手部下压落位的实体麻将牌 */}
      <motion.div
        initial={{ y: 82, scale: 1.28 * scale, opacity: 0.96 }}
        animate={{ y: 0, scale: scale, opacity: [0.98, 1, 0] }}
        transition={{ duration: 0.28, times: [0, 0.8, 1], ease: [0.2, 0.9, 0.3, 1] }}
        className="relative flex items-center justify-center"
      >
        <TileSprite tile={anim.tile} size="river" variant="flat" compact={false} />
      </motion.div>

      {/* 3) 原版 KPL 3D 少女手模预烘焙 8 帧动画：捏牌伸入 -> 拍桌释放 -> 流畅收回 */}
      <div className="absolute left-1/2 top-1/2 h-[220px] w-[176px] -translate-x-1/2 -translate-y-1/2">
        <motion.div
          initial={{ y: 146, x: -4, opacity: 0, scale: 0.94 }}
          animate={{
            y: [146, 84, 88, 150],
            x: [-4, -10, -8, -2],
            opacity: [0, 1, 1, 0],
            scale: [0.94, 1.02, 0.98, 0.92],
          }}
          transition={{
            duration: 0.56,
            times: [0, 0.34, 0.68, 1],
            ease: [0.22, 1, 0.36, 1],
          }}
          className="h-[220px] w-[176px]"
        >
          <BakedKplDiscardHand animId={anim.id} />
        </motion.div>
      </div>
    </div>
  );
}

/**
 * 《雀魂》风格 2.5D 透视麻将桌：
 * - 复用原工程实木边框翡翠桌布贴图 (mahjong-table-25d.webp) 并施加 2.5D 透视倾角
 * - 正中电子风盘实时高亮当前轮转方向、圈风局数、牌山余张与倒计时
 * - 四家弃牌河 1:1 复刻原 KPL 6→12 列扩展约束 + 残局超长自适应缩放，四向卍字型永不越界碰撞
 * - 切牌触发 2.5D 手部掠影与拍桌涟漪动效
 */
export function MahjongTable25D({ stateSync, countdownSec, activeDiscardAnim = null }: MahjongTable25DProps) {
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

  const selfTiles = self.discardTiles;
  const acrossTiles = acrossOpp?.discardTiles ?? [];
  const leftTiles = leftOpp?.discardTiles ?? [];
  const rightTiles = rightOpp?.discardTiles ?? [];

  const selfRows = layoutDiscardRiver(selfTiles);
  const acrossRows = layoutDiscardRiver(acrossTiles);
  const leftRows = layoutDiscardRiver(leftTiles);
  const rightRows = layoutDiscardRiver(rightTiles);

  const selfScale = calcRiverScale(selfTiles.length);
  const acrossScale = calcRiverScale(acrossTiles.length);
  const leftScale = calcRiverScale(leftTiles.length);
  const rightScale = calcRiverScale(rightTiles.length);

  const animRelSeat =
    activeDiscardAnim !== null ? (((activeDiscardAnim.seat - selfSeat + 4) % 4) as 0 | 1 | 2 | 3) : null;
  const animRiverCount =
    animRelSeat === 0
      ? selfTiles.length
      : animRelSeat === 1
        ? rightTiles.length
        : animRelSeat === 2
          ? acrossTiles.length
          : animRelSeat === 3
            ? leftTiles.length
            : 0;

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-visible"
      style={{ perspective: '1080px' }}
    >
      {/* 3D 倾斜实木翡翠麻将桌盘面（加深倾角至 25° + 前沿实体红木桌裙厚度） */}
      <div
        className="relative h-[590px] w-[820px] shrink-0 rounded-2xl shadow-[0_42px_84px_rgba(0,0,0,0.92),0_0_0_2px_rgba(201,155,86,0.35)]"
        style={{
          transform: 'rotateX(25deg) scale(1.09) translateY(-18px)',
          transformStyle: 'preserve-3d',
        }}
      >
        {/* 实体红木桌前沿厚度侧裙（rotateX(-90deg) 向桌面下方延伸 28px） */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-[8px] top-full h-[28px] rounded-b-lg"
          style={{
            transformOrigin: 'top center',
            transform: 'rotateX(-90deg)',
            background:
              'linear-gradient(180deg, #5d331d 0%, #3d1f11 45%, #231109 86%, #c99b56 88%, #8b6530 100%)',
            boxShadow: '0 24px 48px rgba(0,0,0,0.92)',
          }}
        />
        {/* 方案 A 俯视实木翡翠竹影牌桌贴图 */}
        <img
          src={BACKGROUNDS.tabletopConceptA}
          alt="麻将桌盘面"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full rounded-2xl object-cover"
        />
        {/* 柔和中央暖光灯晕与内沿压暗 */}
        <div
          className="pointer-events-none absolute inset-0 rounded-2xl"
          style={{
            background:
              'radial-gradient(ellipse at 50% 44%, rgba(255,232,175,0.12) 0%, rgba(16,65,51,0.04) 44%, rgba(5,14,11,0.42) 100%)',
          }}
        />

        {/* 四面双层 3D 牌山 */}
        <TableTileWalls3D wallRemaining={stateSync.wallRemaining} />

        {/* ============ 1. 对家（上）立牌背 & 右手侧（左上角）副露区 ============ */}
        {acrossOpp && (
          <>
            <div
              style={{ transformStyle: 'preserve-3d' }}
              className={`absolute top-[3.5%] z-10 transition-all duration-200 ${
                acrossOpp.melds.length > 0 ? 'right-[12%]' : 'left-1/2 -translate-x-1/2'
              }`}
            >
              <OpponentHandWall count={acrossOpp.handCount} side="top" eliminated={acrossOpp.eliminated} />
            </div>
            {acrossOpp.melds.length > 0 && (
              <div className="absolute left-[12%] top-[3.5%] z-10" style={{ transformStyle: 'preserve-3d' }}>
                <TableMeldZone melds={acrossOpp.melds} ownerSeat={acrossOpp.seat} side="top" />
              </div>
            )}
          </>
        )}

        {/* ============ 2. 上家（左）立牌背 & 右手侧（左下角）副露区 ============ */}
        {leftOpp && (
          <>
            <div
              style={{ transformStyle: 'preserve-3d' }}
              className={`absolute left-[4.5%] z-10 transition-all duration-200 ${
                leftOpp.melds.length > 0 ? 'top-[12%]' : 'top-1/2 -translate-y-1/2'
              }`}
            >
              <OpponentHandWall count={leftOpp.handCount} side="left" eliminated={leftOpp.eliminated} />
            </div>
            {leftOpp.melds.length > 0 && (
              <div className="absolute bottom-[11%] left-[4.5%] z-10" style={{ transformStyle: 'preserve-3d' }}>
                <TableMeldZone melds={leftOpp.melds} ownerSeat={leftOpp.seat} side="left" />
              </div>
            )}
          </>
        )}

        {/* ============ 3. 下家（右）立牌背 & 右手侧（右上角）副露区 ============ */}
        {rightOpp && (
          <>
            <div
              style={{ transformStyle: 'preserve-3d' }}
              className={`absolute right-[4.5%] z-10 transition-all duration-200 ${
                rightOpp.melds.length > 0 ? 'bottom-[12%]' : 'top-1/2 -translate-y-1/2'
              }`}
            >
              <OpponentHandWall count={rightOpp.handCount} side="right" eliminated={rightOpp.eliminated} />
            </div>
            {rightOpp.melds.length > 0 && (
              <div className="absolute right-[4.5%] top-[11%] z-10" style={{ transformStyle: 'preserve-3d' }}>
                <TableMeldZone melds={rightOpp.melds} ownerSeat={rightOpp.seat} side="right" />
              </div>
            )}
          </>
        )}

        {/* ============ 4. 对家弃牌河（180°，统一 river 牌体规格，1–2行6列，第3行起12列共右锚点向左延伸） ============ */}
        <div
          className="absolute bottom-[63.5%] z-10 flex flex-col-reverse items-end"
          style={{
            right: `calc(50% - ${RIVER_HALF_6}px)`,
            transform: `scale(${acrossScale})`,
            transformOrigin: `calc(100% - ${RIVER_HALF_6}px) 100%`,
            transformStyle: 'preserve-3d',
          }}
        >
          {acrossRows.map((row) => (
            <div key={row.rowIndex} className="flex flex-row-reverse" style={{ transformStyle: 'preserve-3d' }}>
              {row.tiles.map(({ tile, flatIndex }) => {
                const isLast = flatIndex === acrossTiles.length - 1 && acrossTurn;
                return (
                  <div key={`${tile.tileId}-${flatIndex}`} className="rotate-180" style={{ transformStyle: 'preserve-3d' }}>
                    <TileSprite tile={tile} size="river" variant="flat" extruded3d isLatest={Boolean(isLast)} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* ============ 5. 上家弃牌河（90°顺时针，统一 river 牌体规格，1–2行6列，第3行起12列共上锚点向下延伸） ============ */}
        <div
          className="absolute right-[61.5%] z-10 flex flex-row-reverse items-start"
          style={{
            top: `calc(50% - ${SIDE_HALF_6}px)`,
            transform: `scale(${leftScale})`,
            transformOrigin: `100% ${SIDE_HALF_6}px`,
            transformStyle: 'preserve-3d',
          }}
        >
          {leftRows.map((row) => (
            <div key={row.rowIndex} className="flex flex-col" style={{ transformStyle: 'preserve-3d' }}>
              {row.tiles.map(({ tile, flatIndex }) => {
                const isLast = flatIndex === leftTiles.length - 1 && leftTurn;
                return (
                  <div
                    key={`${tile.tileId}-${flatIndex}`}
                    className="flex h-[26px] w-[37px] items-center justify-center"
                    style={{ transformStyle: 'preserve-3d' }}
                  >
                    <div className="rotate-90" style={{ transformStyle: 'preserve-3d' }}>
                      <TileSprite
                        tile={tile}
                        size="river"
                        variant="flat"
                        extruded3d
                        compact={false}
                        isLatest={Boolean(isLast)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* ============ 6. 下家弃牌河（-90°逆时针，统一 river 牌体规格，1–2行6列，第3行起12列共下锚点向上延伸） ============ */}
        <div
          className="absolute left-[61.5%] z-10 flex flex-row items-end"
          style={{
            bottom: `calc(50% - ${SIDE_HALF_6}px)`,
            transform: `scale(${rightScale})`,
            transformOrigin: `0% calc(100% - ${SIDE_HALF_6}px)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {rightRows.map((row) => (
            <div key={row.rowIndex} className="flex flex-col-reverse" style={{ transformStyle: 'preserve-3d' }}>
              {row.tiles.map(({ tile, flatIndex }) => {
                const isLast = flatIndex === rightTiles.length - 1 && rightTurn;
                return (
                  <div
                    key={`${tile.tileId}-${flatIndex}`}
                    className="flex h-[26px] w-[37px] items-center justify-center"
                    style={{ transformStyle: 'preserve-3d' }}
                  >
                    <div className="-rotate-90" style={{ transformStyle: 'preserve-3d' }}>
                      <TileSprite
                        tile={tile}
                        size="river"
                        variant="flat"
                        extruded3d
                        compact={false}
                        isLatest={Boolean(isLast)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* ============ 7. 自家弃牌河（0°，统一 river 牌体规格，1–2行6列，第3行起12列共左锚点向右延伸） ============ */}
        <div
          className="absolute top-[63.5%] z-10 flex flex-col items-start"
          style={{
            left: `calc(50% - ${RIVER_HALF_6}px)`,
            transform: `scale(${selfScale})`,
            transformOrigin: `${RIVER_HALF_6}px 0px`,
            transformStyle: 'preserve-3d',
          }}
        >
          {selfRows.map((row) => (
            <div key={row.rowIndex} className="flex" style={{ transformStyle: 'preserve-3d' }}>
              {row.tiles.map(({ tile, flatIndex }) => {
                const isLast = flatIndex === selfTiles.length - 1 && selfTurn;
                return (
                  <TileSprite
                    key={`${tile.tileId}-${flatIndex}`}
                    tile={tile}
                    size="river"
                    variant="flat"
                    extruded3d
                    isLatest={isLast}
                  />
                );
              })}
            </div>
          ))}
        </div>

        {/* ============ 8. 自家副露（绿呢内侧右下角，向左展开，严守 12% 角落安全边距） ============ */}
        {self.melds.length > 0 && (
          <div className="absolute bottom-[3.5%] right-[12%] z-10" style={{ transformStyle: 'preserve-3d' }}>
            <TableMeldZone melds={self.melds} ownerSeat={self.seat} side="bottom" />
          </div>
        )}

        {/* ============ 9. 正中古铜黑曜石电子风盘（方案 A 抠图铜角外框 + 3D 微微凸起） ============ */}
        <div
          style={{ transform: 'translate(-50%, -50%) translateZ(6px)' }}
          className="absolute left-1/2 top-1/2 z-20 flex h-[25%] w-[21%] min-h-[132px] min-w-[136px] flex-col items-center justify-center"
        >
          <img
            src={BATTLE_UI.compassBezel}
            alt=""
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_10px_22px_rgba(0,0,0,0.85)]"
          />
          <div className="relative z-10 flex h-[68%] w-[68%] flex-col items-center justify-center">
            {/* 顶部对家方向条 + 门风/血量 */}
            <div
              className={`absolute -top-0.5 left-1 right-1 flex items-center justify-center gap-1 border-b pb-0.5 text-[10px] font-black transition ${
                acrossTurn
                  ? 'border-amber-300 text-amber-200 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                  : 'border-[#c99b56]/25 text-[#a8926d]'
              }`}
            >
              <span>{acrossOpp ? windName(acrossOpp.seatWind) : ''}</span>
              <span className="font-mono text-[9px] opacity-90">
                {acrossOpp ? formatX10(acrossOpp.hpX10) : ''}
              </span>
            </div>

            {/* 底部自家方向条 + 门风/血量 */}
            <div
              className={`absolute -bottom-0.5 left-1 right-1 flex items-center justify-center gap-1 border-t pt-0.5 text-[10px] font-black transition ${
                selfTurn
                  ? 'border-amber-300 text-amber-200 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                  : 'border-[#c99b56]/25 text-[#a8926d]'
              }`}
            >
              <span>{windName(self.seatWind)}</span>
              <span className="font-mono text-[9px] opacity-90">{formatX10(self.hpX10)}</span>
            </div>

            {/* 左侧上家指示灯 */}
            <div
              className={`absolute -left-0.5 bottom-5 top-5 flex flex-col items-center justify-center border-r pr-0.5 text-[10px] font-black ${
                leftTurn ? 'border-amber-300 text-amber-200' : 'border-[#c99b56]/25 text-[#8f7b5b]'
              }`}
            >
              <span>{leftOpp ? windName(leftOpp.seatWind) : ''}</span>
            </div>

            {/* 右侧下家指示灯 */}
            <div
              className={`absolute -right-0.5 bottom-5 top-5 flex flex-col items-center justify-center border-l pl-0.5 text-[10px] font-black ${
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

        {/* ============ 10. 2.5D 切牌手部掠影与落牌拍桌涟漪层 ============ */}
        <AnimatePresence>
          {activeDiscardAnim && animRelSeat !== null && (
            <DiscardHandOverlay
              key={activeDiscardAnim.id}
              anim={activeDiscardAnim}
              relSeat={animRelSeat}
              riverCount={animRiverCount}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
