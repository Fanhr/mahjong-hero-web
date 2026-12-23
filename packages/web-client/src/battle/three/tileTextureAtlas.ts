import * as THREE from 'three';
import { tileNameFromKind } from '@mahjong-web/shared';
import { getTileArtByKind } from '../../assets/assetMap.js';

const TEX_W = 256;
const TEX_H = 320;

const glyphTextureCache = new Map<number, THREE.CanvasTexture>();
const glyphPending = new Map<number, Promise<THREE.CanvasTexture>>();

function isPaperLikePixel(r: number, g: number, b: number, a: number): boolean {
  if (a < 28) return true;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC - minC;
  return minC > 192 && sat < 32;
}

/**
 * 从现有 KPL 牌面 WebP 提取纯透明底彩色墨迹图案：
 * - 仅从画布四边做外部泛洪（Exterior BFS Flood-Fill），完整保留图案内部白色高光/点纹（如一筒、一条内白点）
 * - 边缘做 2 档抗锯齿羽化，确保贴合 3D 象牙白瓷面时零白边、零灰框
 */
function stripTilePaperBackground(ctx: CanvasRenderingContext2D, kindIndex: number): void {
  const imgData = ctx.getImageData(0, 0, TEX_W, TEX_H);
  const data = imgData.data;
  const total = TEX_W * TEX_H;
  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x: number, y: number) => {
    const idx = y * TEX_W + x;
    if (visited[idx]) return;
    const p = idx * 4;
    if (isPaperLikePixel(data[p]!, data[p + 1]!, data[p + 2]!, data[p + 3]!)) {
      visited[idx] = 1;
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < TEX_W; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, TEX_H - 1);
  }
  for (let y = 0; y < TEX_H; y++) {
    tryEnqueue(0, y);
    tryEnqueue(TEX_W - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++]!;
    const x = idx % TEX_W;
    const y = (idx - x) / TEX_W;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x + 1 < TEX_W) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y + 1 < TEX_H) tryEnqueue(x, y + 1);
  }

  let opaqueInkCount = 0;
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (bgMask[i]) {
      data[p + 3] = 0;
      continue;
    }
    const r = data[p]!;
    const g = data[p + 1]!;
    const b = data[p + 2]!;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = maxC - minC;

    // 检查是否紧邻背景（做柔化抗锯齿）
    const x = i % TEX_W;
    const y = (i - x) / TEX_W;
    const nearBg =
      (x > 0 && bgMask[i - 1]) ||
      (x + 1 < TEX_W && bgMask[i + 1]) ||
      (y > 0 && bgMask[i - TEX_W]) ||
      (y + 1 < TEX_H && bgMask[i + TEX_W]);

    if (nearBg && luma > 168 && sat < 34) {
      const fade = Math.max(0, Math.min(1, (220 - luma) / 56));
      data[p + 3] = Math.round(data[p + 3]! * fade);
    }
    if (data[p + 3]! > 80) opaqueInkCount++;
  }

  ctx.putImageData(imgData, 0, 0);

  // 白板（白, kindIndex === 33 或画面几乎全白）补充柔和浅蓝灰立体凹框，提升象牙瓷面辨识度
  if (kindIndex === 33 || tileNameFromKind(kindIndex) === '白' || opaqueInkCount < 300) {
    ctx.save();
    ctx.strokeStyle = 'rgba(182, 198, 214, 0.72)';
    ctx.lineWidth = 10;
    roundRectPath(ctx, 42, 46, TEX_W - 84, TEX_H - 92, 22);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 4;
    roundRectPath(ctx, 47, 51, TEX_W - 94, TEX_H - 102, 18);
    ctx.stroke();
    ctx.restore();
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function createPlaceholderTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function getOrLoadTileGlyphTexture(
  kindIndex: number,
  maxAnisotropy: number,
  onReady?: () => void,
): THREE.CanvasTexture {
  const cached = glyphTextureCache.get(kindIndex);
  if (cached) return cached;

  const placeholder = createPlaceholderTexture(maxAnisotropy);
  glyphTextureCache.set(kindIndex, placeholder);

  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    return placeholder;
  }

  if (!glyphPending.has(kindIndex)) {
    const p = new Promise<THREE.CanvasTexture>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = TEX_W;
          canvas.height = TEX_H;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            // 裁切掉 KPL 原版牌面贴图四周的透明留白与 2D 边缘厚度，仅取中心字面区
            const sx = img.width * 0.12;
            const sy = img.height * 0.095;
            const sw = img.width * 0.76;
            const sh = img.height * 0.81;
            ctx.drawImage(img, sx, sy, sw, sh, 8, 8, TEX_W - 16, TEX_H - 16);
            stripTilePaperBackground(ctx, kindIndex);

            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = Math.min(8, maxAnisotropy);
            tex.generateMipmaps = true;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.needsUpdate = true;

            const old = glyphTextureCache.get(kindIndex);
            glyphTextureCache.set(kindIndex, tex);
            if (old && old !== tex) old.dispose();
            glyphPending.delete(kindIndex);
            onReady?.();
            resolve(tex);
            return;
          }
        } catch {
          // 降级保留透明占位，不崩溃
        }
        glyphPending.delete(kindIndex);
        resolve(placeholder);
      };
      img.onerror = () => {
        glyphPending.delete(kindIndex);
        resolve(placeholder);
      };
      img.src = getTileArtByKind(kindIndex);
    });
    glyphPending.set(kindIndex, p);
  }

  return placeholder;
}

export function disposeTileGlyphTextures(): void {
  for (const tex of glyphTextureCache.values()) {
    tex.dispose();
  }
  glyphTextureCache.clear();
  glyphPending.clear();
}
