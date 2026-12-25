export interface CenterCompassSeatInfo {
  wind: string;
  hpText: string;
  isTurn: boolean;
  present: boolean;
}

export interface CenterCompassData {
  roundTitle: string;
  wallRemaining: number;
  countdownSec: number | null;
  self: CenterCompassSeatInfo;
  across: CenterCompassSeatInfo;
  left: CenterCompassSeatInfo;
  right: CenterCompassSeatInfo;
}

const SANS_FONT = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace';

function serializeSeat(seat: CenterCompassSeatInfo): string {
  return `${seat.present ? 1 : 0}:${seat.wind}:${seat.hpText}:${seat.isTurn ? 1 : 0}`;
}

export function buildCompassKey(data: CenterCompassData): string {
  return [
    data.roundTitle,
    data.wallRemaining,
    data.countdownSec ?? 'none',
    serializeSeat(data.self),
    serializeSeat(data.across),
    serializeSeat(data.left),
    serializeSeat(data.right),
  ].join('|');
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawFallbackBezel(ctx: CanvasRenderingContext2D, size: number, pad: number): void {
  const outer = ctx.createLinearGradient(0, 0, size, size);
  outer.addColorStop(0, '#c89e5a');
  outer.addColorStop(0.5, '#7e5a2c');
  outer.addColorStop(1, '#b68946');
  drawRoundedRectPath(ctx, size * 0.02, size * 0.02, size * 0.96, size * 0.96, size * 0.06);
  ctx.fillStyle = outer;
  ctx.fill();
  ctx.lineWidth = Math.max(2, size * 0.008);
  ctx.strokeStyle = '#3d2812';
  ctx.stroke();

  const innerSize = size - pad * 2;
  drawRoundedRectPath(ctx, pad, pad, innerSize, innerSize, size * 0.03);
  ctx.fillStyle = '#0e1312';
  ctx.fill();
}

function drawHorizontalSeatText(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  seat: CenterCompassSeatInfo,
  windFontPx: number,
  hpFontPx: number,
  gapPx: number,
): void {
  if (!seat.present) return;

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const windText = seat.wind;
  const hpText = seat.hpText;

  ctx.font = `900 ${windFontPx}px ${SANS_FONT}`;
  const windW = ctx.measureText(windText).width;
  ctx.font = `800 ${hpFontPx}px ${MONO_FONT}`;
  const hpW = hpText ? ctx.measureText(hpText).width : 0;

  const totalW = hpText ? windW + gapPx + hpW : windW;
  const startX = centerX - totalW / 2;

  if (seat.isTurn) {
    ctx.shadowColor = 'rgba(251, 191, 36, 0.85)';
    ctx.shadowBlur = 14;
  }

  ctx.font = `900 ${windFontPx}px ${SANS_FONT}`;
  ctx.fillStyle = seat.isTurn ? '#fde68a' : '#b8a27c';
  ctx.fillText(windText, startX, centerY);

  if (hpText) {
    ctx.font = `800 ${hpFontPx}px ${MONO_FONT}`;
    ctx.fillStyle = seat.isTurn ? '#fef3c7' : '#9c8a6c';
    ctx.fillText(hpText, startX + windW + gapPx, centerY + 1);
  }
  ctx.restore();
}

function drawSideSeatText(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  seat: CenterCompassSeatInfo,
): void {
  if (!seat.present) return;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (seat.isTurn) {
    ctx.shadowColor = 'rgba(251, 191, 36, 0.85)';
    ctx.shadowBlur = 14;
  }

  ctx.font = `900 36px ${SANS_FONT}`;
  ctx.fillStyle = seat.isTurn ? '#fde68a' : '#b8a27c';
  ctx.fillText(seat.wind, centerX, centerY - (seat.hpText ? 16 : 0));

  if (seat.hpText) {
    ctx.font = `800 24px ${MONO_FONT}`;
    ctx.fillStyle = seat.isTurn ? '#fef3c7' : '#9c8a6c';
    ctx.fillText(seat.hpText, centerX, centerY + 18);
  }
  ctx.restore();
}

/**
 * 将古铜黑曜石电子风盘绘制到离屏 Canvas，供 Three.js 作为 3D 桌面平面贴图渲染，
 * 从而使东南西北、血量、局次、余牌与倒计时天然贴合真实摄像机透视角度。
 */
export function drawCenterCompassCanvas(
  ctx: CanvasRenderingContext2D,
  size: number,
  data: CenterCompassData,
  bezelImg: HTMLImageElement | null,
): void {
  ctx.clearRect(0, 0, size, size);

  const pad = size * 0.172;
  const innerSize = size - pad * 2;
  const center = size / 2;

  if (bezelImg && bezelImg.complete && bezelImg.naturalWidth > 0) {
    ctx.drawImage(bezelImg, 0, 0, size, size);
  } else {
    drawFallbackBezel(ctx, size, pad);
  }

  // 内凹黑曜石微光泽屏幕底
  ctx.save();
  drawRoundedRectPath(ctx, pad, pad, innerSize, innerSize, 16);
  const bgGrad = ctx.createRadialGradient(center, center, innerSize * 0.08, center, center, innerSize * 0.68);
  bgGrad.addColorStop(0, 'rgba(20, 29, 27, 0.92)');
  bgGrad.addColorStop(0.65, 'rgba(11, 16, 15, 0.94)');
  bgGrad.addColorStop(1, 'rgba(6, 9, 9, 0.96)');
  ctx.fillStyle = bgGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(201, 155, 86, 0.28)';
  ctx.stroke();
  ctx.restore();

  const barThickness = 10;
  const hBarSpan = innerSize - 116;
  const hBarX = pad + 58;
  const vBarStart = pad + 78;
  const vBarSpan = size - pad - 78 - vBarStart;

  const drawLedBar = (x: number, y: number, w: number, h: number, active: boolean) => {
    ctx.save();
    drawRoundedRectPath(ctx, x, y, w, h, 5);
    if (active) {
      ctx.shadowColor = 'rgba(252, 211, 77, 0.95)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#fcd34d';
    } else {
      ctx.fillStyle = 'rgba(201, 155, 86, 0.24)';
    }
    ctx.fill();
    ctx.restore();
  };

  // 上方：对家方向灯 + 风位 + HP
  drawLedBar(hBarX, pad + 8, hBarSpan, barThickness, data.across.isTurn);
  drawHorizontalSeatText(ctx, center, pad + 54, data.across, 38, 28, 12);

  // 下方：自家方向灯 + 风位 + HP
  drawLedBar(hBarX, size - pad - 18, hBarSpan, barThickness, data.self.isTurn);
  drawHorizontalSeatText(ctx, center, size - pad - 52, data.self, 40, 28, 12);

  // 左侧：上家方向灯 + 风位 + HP
  drawLedBar(pad + 8, vBarStart, barThickness, vBarSpan, data.left.isTurn);
  drawSideSeatText(ctx, pad + 56, center, data.left);

  // 右侧：下家方向灯 + 风位 + HP
  drawLedBar(size - pad - 18, vBarStart, barThickness, vBarSpan, data.right.isTurn);
  drawSideSeatText(ctx, size - pad - 56, center, data.right);

  // 中央电子显示控制台（与四边风位严格留白）
  const consoleW = 240;
  const consoleH = data.countdownSec !== null ? 196 : 146;
  const consoleX = center - consoleW / 2;
  const consoleY = center - consoleH / 2;

  ctx.save();
  drawRoundedRectPath(ctx, consoleX, consoleY, consoleW, consoleH, 20);
  ctx.fillStyle = 'rgba(8, 12, 11, 0.72)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(201, 155, 86, 0.3)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 局次标题（如 东 1 局）
  const hasCountdown = data.countdownSec !== null;
  const titleY = hasCountdown ? center - 54 : center - 28;
  const wallY = hasCountdown ? center - 2 : center + 28;

  ctx.font = `900 40px ${SANS_FONT}`;
  ctx.fillStyle = '#f6d388';
  ctx.fillText(data.roundTitle, center, titleY);

  // 剩余牌数
  ctx.font = `800 36px ${MONO_FONT}`;
  ctx.fillStyle = '#6ee7b7';
  ctx.fillText(`余 ${data.wallRemaining}`, center, wallY);

  // 倒计时胶囊
  if (hasCountdown && data.countdownSec !== null) {
    const urgent = data.countdownSec <= 5;
    const pillW = 114;
    const pillH = 48;
    const pillX = center - pillW / 2;
    const pillY = center + 30;

    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 12);
    if (urgent) {
      ctx.fillStyle = '#e11d48';
      ctx.fill();
      ctx.font = `800 34px ${MONO_FONT}`;
      ctx.fillStyle = '#ffffff';
    } else {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#d4a55a';
      ctx.stroke();
      ctx.font = `800 34px ${MONO_FONT}`;
      ctx.fillStyle = '#fef3c7';
    }
    ctx.fillText(`${data.countdownSec}s`, center, pillY + pillH / 2 + 1);
  }
  ctx.restore();
}
