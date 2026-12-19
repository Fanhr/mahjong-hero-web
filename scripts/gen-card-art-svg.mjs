#!/usr/bin/env node
/**
 * gen-card-art-svg.mjs
 * 生成 14 张 Persona 5 漫画波普风格（440x330，4:3 满幅无边框无文字）技能卡专属 SVG 插画
 * 与 Nano Banana 生成的 6 张 WebP（01..05, 15）共同构成 20 张视觉完全统一的牌面图形库。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../packages/web-client/public/assets/skillcards/art');
fs.mkdirSync(OUT_DIR, { recursive: true });

const W = 440;
const H = 330;

const PALETTES = {
  zhan: {
    bgCenter: '#ff526a',
    bgMid: '#dc2626',
    bgEdge: '#3b070c',
    rayLight: '#ff96a8',
    rayDark: '#7f1d1d',
    dot: '#450a0a',
    tileBack: '#b91c1c',
    tileSide: '#7f1d1d',
    accent: '#fecdd3',
    glow: '#fb7185',
    spark: '#fff1f2',
  },
  yu: {
    bgCenter: '#38bdf8',
    bgMid: '#2563eb',
    bgEdge: '#081533',
    rayLight: '#93c5fd',
    rayDark: '#1e3a8a',
    dot: '#172554',
    tileBack: '#1d4ed8',
    tileSide: '#1e3a8a',
    accent: '#bfdbfe',
    glow: '#38bdf8',
    spark: '#f0f9ff',
  },
  yun: {
    bgCenter: '#fde047',
    bgMid: '#d97706',
    bgEdge: '#3a1c04',
    rayLight: '#fef08a',
    rayDark: '#92400e',
    dot: '#451a03',
    tileBack: '#b45309',
    tileSide: '#78350f',
    accent: '#fef3c7',
    glow: '#fbbf24',
    spark: '#fffbeb',
  },
  sheng: {
    bgCenter: '#34d399',
    bgMid: '#059669',
    bgEdge: '#042216',
    rayLight: '#6ee7b7',
    rayDark: '#065f46',
    dot: '#022c22',
    tileBack: '#047857',
    tileSide: '#064e3b',
    accent: '#a7f3d0',
    glow: '#34d399',
    spark: '#ecfdf5',
  },
};

function makeSunburst(id, p, cx = 220, cy = 165, count = 16) {
  const rays = [];
  for (let i = 0; i < count; i++) {
    const a1 = ((i * 2) / count) * Math.PI;
    const a2 = ((i * 2 + 0.85) / count) * Math.PI;
    const r = 360;
    const x1 = (cx + Math.cos(a1) * r).toFixed(1);
    const y1 = (cy + Math.sin(a1) * r).toFixed(1);
    const x2 = (cx + Math.cos(a2) * r).toFixed(1);
    const y2 = (cy + Math.sin(a2) * r).toFixed(1);
    rays.push(`<polygon points="${cx},${cy} ${x1},${y1} ${x2},${y2}" fill="${i % 2 === 0 ? p.rayLight : p.rayDark}" opacity="${i % 2 === 0 ? '0.28' : '0.32'}"/>`);
  }
  return `
  <defs>
    <radialGradient id="bg-${id}" cx="${cx / W}" cy="${cy / H}" r="0.72">
      <stop offset="0%" stop-color="${p.bgCenter}"/>
      <stop offset="52%" stop-color="${p.bgMid}"/>
      <stop offset="100%" stop-color="${p.bgEdge}"/>
    </radialGradient>
    <pattern id="dots-${id}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(24)">
      <circle cx="4" cy="4" r="2.1" fill="${p.dot}" opacity="0.22"/>
    </pattern>
    <radialGradient id="vign-${id}" cx="0.5" cy="0.5" r="0.68">
      <stop offset="55%" stop-color="#000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0.48"/>
    </radialGradient>
    <filter id="glow-${id}" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="7" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <linearGradient id="ivory-${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="55%" stop-color="#f8f4e8"/>
      <stop offset="100%" stop-color="#e5dbc5"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg-${id})"/>
  <g>${rays.join('')}</g>
  <rect width="${W}" height="${H}" fill="url(#dots-${id})"/>
  <rect width="${W}" height="${H}" fill="url(#vign-${id})"/>`;
}

/** 3D 卡通粗描边空白麻将牌（严格无字） */
function drawTile(id, p, { x, y, w = 86, h = 114, rot = 0, depth = 16, dark = false, opacity = 1 }) {
  const rx = 12;
  const hw = w / 2;
  const hh = h / 2;
  const faceFill = dark ? '#1e293b' : `url(#ivory-${id})`;
  const bevelFill = dark ? '#334155' : '#dfd2b5';
  const backFill = dark ? '#0f172a' : p.tileBack;
  const shine = dark ? '#475569' : '#ffffff';
  return `
  <g transform="translate(${x} ${y}) rotate(${rot})" opacity="${opacity}">
    <!-- thick shadow -->
    <rect x="${-hw + 6}" y="${-hh + depth + 8}" width="${w}" height="${h}" rx="${rx}" fill="#07090f" opacity="0.45"/>
    <!-- colored back slab -->
    <rect x="${-hw}" y="${-hh + depth}" width="${w}" height="${h}" rx="${rx}" fill="${backFill}" stroke="#0b0e16" stroke-width="5" stroke-linejoin="round"/>
    <!-- ivory mid bevel -->
    <rect x="${-hw}" y="${-hh + depth * 0.45}" width="${w}" height="${h}" rx="${rx}" fill="${bevelFill}" stroke="#0b0e16" stroke-width="4.5" stroke-linejoin="round"/>
    <!-- smooth blank front face -->
    <rect x="${-hw}" y="${-hh}" width="${w}" height="${h}" rx="${rx}" fill="${faceFill}" stroke="#0b0e16" stroke-width="5" stroke-linejoin="round"/>
    <!-- crisp inner specular edge -->
    <path d="M ${-hw + 12} ${-hh + 10} L ${hw - 12} ${-hh + 10}" stroke="${shine}" stroke-width="5" stroke-linecap="round" opacity="${dark ? '0.25' : '0.88'}"/>
    <path d="M ${-hw + 12} ${-hh + 20} L ${-hw + 12} ${hh - 26}" stroke="${shine}" stroke-width="3.5" stroke-linecap="round" opacity="${dark ? '0.18' : '0.62'}"/>
    <rect x="${-hw + 12}" y="${-hh + 12}" width="${w - 24}" height="${h - 24}" rx="7" fill="none" stroke="${dark ? '#64748b' : '#d5c7a8'}" stroke-width="2" opacity="0.5"/>
  </g>`;
}

function star4(cx, cy, r, fill, stroke = '#0b0e16') {
  const ir = r * 0.34;
  return `<polygon points="${cx},${cy - r} ${cx + ir},${cy - ir} ${cx + r},${cy} ${cx + ir},${cy + ir} ${cx},${cy + r} ${cx - ir},${cy + ir} ${cx - r},${cy} ${cx - ir},${cy - ir}" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>`;
}

function wrapSvg(id, p, inner, opts = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
${makeSunburst(id, p, opts.cx, opts.cy, opts.rays)}
${inner}
</svg>\n`;
}

const cards = {
  // 06 你先别急（战）：麻将牌被炽红铁链与重锁封禁
  '06': () => {
    const p = PALETTES.zhan;
    return wrapSvg('06', p, `
      <circle cx="220" cy="164" r="118" fill="none" stroke="${p.accent}" stroke-width="6" stroke-dasharray="22 12" opacity="0.5"/>
      <circle cx="220" cy="164" r="96" fill="none" stroke="#fff" stroke-width="3" opacity="0.45"/>
      ${drawTile('06', p, { x: 220, y: 158, w: 108, h: 142, rot: -4, depth: 18 })}
      <!-- heavy diagonal chains -->
      <g stroke="#0b0e16" stroke-width="4.5" stroke-linejoin="round">
        <path d="M 54 68 L 386 264" stroke="#0b0e16" stroke-width="24" stroke-linecap="round"/>
        <path d="M 54 68 L 386 264" stroke="#94a3b8" stroke-width="14" stroke-linecap="round" stroke-dasharray="26 12"/>
        <path d="M 54 68 L 386 264" stroke="#f8fafc" stroke-width="4" stroke-linecap="round" stroke-dasharray="26 12" opacity="0.7"/>
        <path d="M 386 68 L 54 264" stroke="#0b0e16" stroke-width="24" stroke-linecap="round"/>
        <path d="M 386 68 L 54 264" stroke="#64748b" stroke-width="14" stroke-linecap="round" stroke-dasharray="26 12"/>
        <path d="M 386 68 L 54 264" stroke="#e2e8f0" stroke-width="4" stroke-linecap="round" stroke-dasharray="26 12" opacity="0.65"/>
      </g>
      <!-- glowing crimson comic padlock -->
      <g transform="translate(220 176)" filter="url(#glow-06)">
        <path d="M -24 -10 L -24 -36 A 24 24 0 0 1 24 -36 L 24 -10" fill="none" stroke="#0b0e16" stroke-width="16" stroke-linecap="round"/>
        <path d="M -24 -10 L -24 -36 A 24 24 0 0 1 24 -36 L 24 -10" fill="none" stroke="#e2e8f0" stroke-width="8" stroke-linecap="round"/>
        <rect x="-38" y="-12" width="76" height="62" rx="12" fill="#dc2626" stroke="#0b0e16" stroke-width="5.5"/>
        <rect x="-30" y="-4" width="60" height="46" rx="7" fill="#ef4444" stroke="#fecdd3" stroke-width="2" opacity="0.85"/>
        <circle cx="0" cy="14" r="9" fill="#0b0e16"/>
        <polygon points="-5,18 5,18 8,34 -8,34" fill="#0b0e16"/>
      </g>
      ${star4(92, 62, 16, p.spark)}
      ${star4(348, 256, 18, p.accent)}
      ${star4(356, 78, 12, '#fff')}
    `);
  },

  // 07 有感觉了（战）：三张白牌燃起炽烈烈焰冲击
  '07': () => {
    const p = PALETTES.zhan;
    return wrapSvg('07', p, `
      <g filter="url(#glow-07)">
        <path d="M 80 280 C 62 195, 118 118, 152 135 C 148 80, 212 24, 224 14 C 242 58, 286 76, 276 132 C 316 98, 372 162, 360 278 C 320 318, 128 320, 80 280 Z"
          fill="#f97316" stroke="#0b0e16" stroke-width="6" stroke-linejoin="round"/>
        <path d="M 118 282 C 110 218, 156 154, 178 168 C 180 120, 218 68, 226 62 C 240 100, 266 118, 258 162 C 288 140, 326 196, 316 282 Z"
          fill="#facc15" stroke="#dc2626" stroke-width="4" stroke-linejoin="round"/>
      </g>
      ${drawTile('07', p, { x: 132, y: 186, w: 78, h: 104, rot: -18, depth: 14 })}
      ${drawTile('07', p, { x: 308, y: 186, w: 78, h: 104, rot: 18, depth: 14 })}
      ${drawTile('07', p, { x: 220, y: 162, w: 92, h: 122, rot: -2, depth: 16 })}
      <!-- foreground flame tongues -->
      <path d="M 84 310 C 98 258, 134 246, 154 274 C 176 232, 206 236, 218 268 C 238 228, 272 238, 284 272 C 308 242, 344 256, 358 310 Z"
        fill="#ef4444" stroke="#0b0e16" stroke-width="5" stroke-linejoin="round"/>
      <path d="M 118 310 C 138 274, 168 272, 186 294 C 208 260, 236 262, 252 292 C 276 266, 308 274, 324 310 Z"
        fill="#fde047" opacity="0.9"/>
      ${star4(92, 92, 17, '#fef08a')}
      ${star4(348, 86, 19, '#ffffff')}
      ${star4(220, 44, 14, '#fef08a')}
      ${star4(372, 216, 11, '#fed7aa')}
      ${star4(66, 212, 12, '#fff')}
    `);
  },

  // 08 我要验牌（战）：赤红 X 光放大扫描仪透视暗影牌
  '08': () => {
    const p = PALETTES.zhan;
    return wrapSvg('08', p, `
      <!-- three shadowed opponent tiles -->
      ${drawTile('08', p, { x: 112, y: 170, w: 80, h: 108, rot: -10, depth: 14, dark: true })}
      ${drawTile('08', p, { x: 214, y: 158, w: 84, h: 114, rot: 2, depth: 14, dark: true })}
      ${drawTile('08', p, { x: 318, y: 172, w: 80, h: 108, rot: 12, depth: 14, dark: true })}
      <!-- horizontal crimson scan beams -->
      <rect x="0" y="130" width="440" height="7" fill="#fb7185" opacity="0.72"/>
      <rect x="0" y="156" width="440" height="4" fill="#fff" opacity="0.88"/>
      <rect x="0" y="180" width="440" height="6" fill="#f43f5e" opacity="0.65"/>
      <!-- magnifying X-ray lens revealing glowing central tile -->
      <g transform="translate(216 156)" filter="url(#glow-08)">
        <line x1="60" y1="62" x2="132" y2="142" stroke="#0b0e16" stroke-width="28" stroke-linecap="round"/>
        <line x1="60" y1="62" x2="132" y2="142" stroke="#475569" stroke-width="17" stroke-linecap="round"/>
        <line x1="66" y1="68" x2="124" y2="132" stroke="#fb7185" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
        <circle cx="0" cy="0" r="88" fill="#1e060a" stroke="#0b0e16" stroke-width="12"/>
        <circle cx="0" cy="0" r="82" fill="rgba(251,113,133,0.18)" stroke="#f43f5e" stroke-width="8"/>
        <circle cx="0" cy="0" r="72" fill="rgba(255,255,255,0.16)" stroke="#fecdd3" stroke-width="3"/>
        <clipPath id="lens-08"><circle cx="0" cy="0" r="70"/></clipPath>
        <g clip-path="url(#lens-08)">
          ${drawTile('08', p, { x: 0, y: 2, w: 84, h: 112, rot: 2, depth: 14 })}
          <line x1="-80" y1="-22" x2="80" y2="-22" stroke="#fb7185" stroke-width="4" opacity="0.8"/>
          <line x1="-80" y1="0" x2="80" y2="0" stroke="#ffffff" stroke-width="3" opacity="0.9"/>
          <line x1="-80" y1="22" x2="80" y2="22" stroke="#fb7185" stroke-width="4" opacity="0.8"/>
          <path d="M -52 -42 A 64 64 0 0 1 18 -64" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity="0.5"/>
        </g>
      </g>
      <!-- corner viewfinder brackets -->
      <g fill="none" stroke="#fecdd3" stroke-width="5" stroke-linecap="round" opacity="0.85">
        <path d="M 36 68 L 36 38 L 66 38"/>
        <path d="M 404 68 L 404 38 L 374 38"/>
        <path d="M 36 262 L 36 292 L 66 292"/>
        <path d="M 404 262 L 404 292 L 374 292"/>
      </g>
      ${star4(92, 62, 13, '#fff')}
      ${star4(356, 74, 15, p.accent)}
    `);
  },

  // 09 不吃压力（御）：钴蓝净化光波震碎乌云与暗链
  '09': () => {
    const p = PALETTES.yu;
    return wrapSvg('09', p, `
      <!-- shattered dark pressure clouds flying outward -->
      <g fill="#1e293b" stroke="#0b0e16" stroke-width="4.5" stroke-linejoin="round" opacity="0.85">
        <polygon points="34,42 128,28 112,86 48,108"/>
        <polygon points="316,24 410,50 388,116 322,82"/>
        <polygon points="24,226 102,210 116,282 34,296"/>
        <polygon points="326,220 416,204 402,292 318,274"/>
      </g>
      <!-- concentric cobalt purification shockwave -->
      <circle cx="220" cy="166" r="126" fill="none" stroke="#bae6fd" stroke-width="5" opacity="0.65"/>
      <circle cx="220" cy="166" r="98" fill="rgba(56,189,248,0.22)" stroke="#e0f2fe" stroke-width="8" filter="url(#glow-09)"/>
      ${drawTile('09', p, { x: 220, y: 164, w: 94, h: 126, rot: 0, depth: 16 })}
      <!-- flying bright cyan crystal shards -->
      <g fill="#e0f2fe" stroke="#0b0e16" stroke-width="3.5" stroke-linejoin="round">
        <polygon points="102,126 138,104 128,142"/>
        <polygon points="338,124 306,96 314,138"/>
        <polygon points="116,216 148,196 136,238"/>
        <polygon points="332,208 296,192 308,236"/>
      </g>
      <!-- lightning halo cracks -->
      <path d="M 142 74 L 160 100 L 146 108 L 168 134" fill="none" stroke="#e0f2fe" stroke-width="5" stroke-linecap="round"/>
      <path d="M 304 68 L 284 96 L 298 106 L 272 134" fill="none" stroke="#e0f2fe" stroke-width="5" stroke-linecap="round"/>
      ${star4(220, 48, 20, '#fff')}
      ${star4(76, 166, 15, '#bae6fd')}
      ${star4(366, 166, 15, '#bae6fd')}
    `);
  },

  // 10 私人保镖（御）：三张牌置于六边形科技能量穹顶保险库内
  '10': () => {
    const p = PALETTES.yu;
    return wrapSvg('10', p, `
      ${drawTile('10', p, { x: 152, y: 186, w: 72, h: 98, rot: -14, depth: 13 })}
      ${drawTile('10', p, { x: 288, y: 186, w: 72, h: 98, rot: 14, depth: 13 })}
      ${drawTile('10', p, { x: 220, y: 170, w: 80, h: 108, rot: 0, depth: 14 })}
      <!-- translucent hex energy dome -->
      <g filter="url(#glow-10)">
        <polygon points="220,30 342,96 342,232 220,298 98,232 98,96"
          fill="rgba(56,189,248,0.22)" stroke="#0b0e16" stroke-width="11" stroke-linejoin="round"/>
        <polygon points="220,30 342,96 342,232 220,298 98,232 98,96"
          fill="none" stroke="#7dd3fc" stroke-width="5.5" stroke-linejoin="round"/>
        <polygon points="220,56 318,109 318,218 220,272 122,218 122,109"
          fill="none" stroke="#e0f2fe" stroke-width="2.5" stroke-dasharray="14 8" opacity="0.85"/>
      </g>
      <!-- hex ribs -->
      <g stroke="#bae6fd" stroke-width="2.5" opacity="0.45">
        <line x1="220" y1="30" x2="220" y2="298"/>
        <line x1="98" y1="96" x2="342" y2="232"/>
        <line x1="342" y1="96" x2="98" y2="232"/>
      </g>
      <!-- top & side shield crest emblems -->
      <g transform="translate(220 48)">
        <path d="M -22 -14 L 22 -14 L 20 8 L 0 24 L -20 8 Z" fill="#1d4ed8" stroke="#0b0e16" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M -12 -6 L 12 -6 L 11 6 L 0 15 L -11 6 Z" fill="#7dd3fc"/>
      </g>
      ${star4(72, 108, 15, '#e0f2fe')}
      ${star4(368, 118, 16, '#fff')}
      ${star4(364, 246, 12, '#7dd3fc')}
    `);
  },

  // 11 跟你爆了（御）：高压闪电链捆绑双牌与卡通爆裂引信球
  '11': () => {
    const p = PALETTES.yu;
    return wrapSvg('11', p, `
      ${drawTile('11', p, { x: 102, y: 168, w: 84, h: 112, rot: -15, depth: 15 })}
      ${drawTile('11', p, { x: 338, y: 168, w: 84, h: 112, rot: 15, depth: 15 })}
      <!-- crackling high-voltage tether -->
      <g filter="url(#glow-11)">
        <path d="M 136 164 L 166 132 L 184 186 L 220 148 L 254 192 L 278 134 L 306 168"
          fill="none" stroke="#0b0e16" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 136 164 L 166 132 L 184 186 L 220 148 L 254 192 L 278 134 L 306 168"
          fill="none" stroke="#38bdf8" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 136 164 L 166 132 L 184 186 L 220 148 L 254 192 L 278 134 L 306 168"
          fill="none" stroke="#f0f9ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <!-- central playful comic bomb orb -->
      <g transform="translate(220 176)" filter="url(#glow-11)">
        <path d="M 6 -38 Q 22 -66 44 -58" fill="none" stroke="#0b0e16" stroke-width="10" stroke-linecap="round"/>
        <path d="M 6 -38 Q 22 -66 44 -58" fill="none" stroke="#fde68a" stroke-width="4" stroke-linecap="round"/>
        <circle cx="0" cy="0" r="38" fill="#0f172a" stroke="#0b0e16" stroke-width="6"/>
        <circle cx="0" cy="0" r="31" fill="#1e3a8a" stroke="#7dd3fc" stroke-width="3.5"/>
        <path d="M -16 -12 A 22 22 0 0 1 6 -22" fill="none" stroke="#e0f2fe" stroke-width="6" stroke-linecap="round" opacity="0.8"/>
        <rect x="-12" y="-44" width="24" height="12" rx="4" fill="#64748b" stroke="#0b0e16" stroke-width="4"/>
        ${star4(46, -60, 18, '#fef08a', '#0b0e16')}
      </g>
      ${star4(178, 86, 13, '#bae6fd')}
      ${star4(266, 258, 15, '#e0f2fe')}
    `);
  },

  // 12 向我开炮（御）：巨型六角机甲防暴盾反弹火炮
  '12': () => {
    const p = PALETTES.yu;
    return wrapSvg('12', p, `
      <!-- incoming comic cannonball blast from top-right -->
      <g filter="url(#glow-12)">
        <path d="M 430 42 L 296 138 L 320 156 L 430 88 Z" fill="#fb923c" opacity="0.85"/>
        <path d="M 430 56 L 306 142 L 316 150 L 430 74 Z" fill="#fef08a"/>
      </g>
      <!-- massive tilted cobalt mecha shield -->
      <g transform="translate(178 168) rotate(-14)" filter="url(#glow-12)">
        <path d="M -86 -108 L 86 -108 L 96 18 L 0 124 L -96 18 Z"
          fill="#0b0e16"/>
        <path d="M -78 -100 L 78 -100 L 86 14 L 0 112 L -86 14 Z"
          fill="#1d4ed8" stroke="#93c5fd" stroke-width="5" stroke-linejoin="round"/>
        <path d="M -58 -80 L 58 -80 L 64 8 L 0 82 L -64 8 Z"
          fill="#0ea5e9" stroke="#e0f2fe" stroke-width="3.5" stroke-linejoin="round" opacity="0.85"/>
        <polygon points="0,-58 34,-38 34,2 0,24 -34,2 -34,-38" fill="#0c4a6e" stroke="#e0f2fe" stroke-width="4" stroke-linejoin="round"/>
        <polygon points="0,-42 20,-30 20,-4 0,8 -20,-4 -20,-30" fill="#bae6fd"/>
      </g>
      <!-- cannonball & deflection impact rings -->
      <g transform="translate(274 146)" filter="url(#glow-12)">
        <ellipse cx="0" cy="0" rx="22" ry="52" transform="rotate(-20)" fill="none" stroke="#e0f2fe" stroke-width="6"/>
        <ellipse cx="6" cy="4" rx="14" ry="34" transform="rotate(-20)" fill="#bae6fd" opacity="0.85"/>
        <circle cx="30" cy="-22" r="24" fill="#1e293b" stroke="#0b0e16" stroke-width="5"/>
        <path d="M 18 -34 A 16 16 0 0 1 40 -26" fill="none" stroke="#fb923c" stroke-width="5" stroke-linecap="round"/>
      </g>
      ${star4(264, 72, 18, '#fef08a')}
      ${star4(328, 224, 16, '#bae6fd')}
      ${star4(66, 98, 12, '#fff')}
    `);
  },

  // 13 不对不对（运）：金色命运轮盘 + 粗黑金交叉挡板弹飞牌
  '13': () => {
    const p = PALETTES.yun;
    return wrapSvg('13', p, `
      <!-- swirling destiny vortex ring -->
      <circle cx="290" cy="176" r="96" fill="rgba(253,224,71,0.18)" stroke="#fde047" stroke-width="7" stroke-dasharray="30 14"/>
      <circle cx="290" cy="176" r="68" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="18 12" opacity="0.8"/>
      <!-- bouncing tile -->
      ${drawTile('13', p, { x: 298, y: 170, w: 86, h: 114, rot: 22, depth: 15 })}
      <!-- curved deflection arc -->
      <path d="M 164 156 Q 214 78 278 108" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="12 10"/>
      <!-- bold geometric golden-black X bumper (no font glyphs) -->
      <g transform="translate(128 168) rotate(-8)" filter="url(#glow-13)">
        <polygon points="-46,-68 0,-22 46,-68 68,-46 22,0 68,46 46,68 0,22 -46,68 -68,46 -22,0 -68,-46"
          fill="#0b0e16" stroke="#fde047" stroke-width="7" stroke-linejoin="round"/>
        <polygon points="-38,-56 0,-16 38,-56 56,-38 16,0 56,38 38,56 0,16 -38,56 -56,38 -16,0 -56,-38"
          fill="#f59e0b"/>
      </g>
      ${star4(222, 66, 17, '#fff')}
      ${star4(372, 92, 16, '#fef08a')}
      ${star4(206, 266, 14, '#fef3c7')}
    `);
  },

  // 14 对的对的（运）：金色大奖瀑流与发光对勾光环
  '14': () => {
    const p = PALETTES.yun;
    return wrapSvg('14', p, `
      <!-- glowing golden concentric jackpot rings -->
      <circle cx="220" cy="166" r="126" fill="none" stroke="#fef08a" stroke-width="6" opacity="0.55"/>
      <circle cx="220" cy="166" r="96" fill="rgba(254,240,138,0.22)" stroke="#ffffff" stroke-width="5" filter="url(#glow-14)"/>
      <!-- joyful cascading blank tiles -->
      ${drawTile('14', p, { x: 108, y: 196, w: 72, h: 96, rot: -24, depth: 12 })}
      ${drawTile('14', p, { x: 332, y: 196, w: 72, h: 96, rot: 24, depth: 12 })}
      ${drawTile('14', p, { x: 158, y: 124, w: 66, h: 88, rot: -10, depth: 11 })}
      ${drawTile('14', p, { x: 282, y: 124, w: 66, h: 88, rot: 10, depth: 11 })}
      ${drawTile('14', p, { x: 220, y: 186, w: 92, h: 122, rot: 0, depth: 16 })}
      <!-- radiant geometric victory checkmark crest (no font) -->
      <g transform="translate(220 96)" filter="url(#glow-14)">
        <circle cx="0" cy="0" r="40" fill="#0b0e16" stroke="#fef08a" stroke-width="6"/>
        <circle cx="0" cy="0" r="32" fill="#d97706"/>
        <polyline points="-17,2 -5,15 19,-13" fill="none" stroke="#ffffff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      ${star4(74, 92, 19, '#fff')}
      ${star4(366, 94, 18, '#fef08a')}
      ${star4(66, 260, 14, '#fef3c7')}
      ${star4(374, 258, 15, '#fff')}
    `);
  },

  // 16 早有防备（运）：金色神圣光环伞盾从容弹开暗雷
  '16': () => {
    const p = PALETTES.yun;
    return wrapSvg('16', p, `
      <!-- dramatic dark lightning bolt deflected off golden dome -->
      <g>
        <polygon points="168,-4 218,-4 188,62 224,62 190,118 156,74 184,74" fill="#0f172a" stroke="#fde047" stroke-width="3.5" stroke-linejoin="round"/>
        <polygon points="274,0 248,54 274,56 232,114 236,72 214,68" fill="#1e293b" stroke="#fef08a" stroke-width="3" stroke-linejoin="round" opacity="0.9"/>
      </g>
      <!-- radiant golden umbrella/halo barrier -->
      <g transform="translate(220 144)" filter="url(#glow-16)">
        <path d="M -132 16 A 132 82 0 0 1 132 16 Z" fill="rgba(254,240,138,0.28)" stroke="#0b0e16" stroke-width="9" stroke-linejoin="round"/>
        <path d="M -132 16 A 132 82 0 0 1 132 16" fill="none" stroke="#fef08a" stroke-width="6" stroke-linecap="round"/>
        <path d="M -100 10 A 100 58 0 0 1 100 10" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.8"/>
      </g>
      <!-- calm protected ivory tile -->
      ${drawTile('16', p, { x: 220, y: 212, w: 88, h: 118, rot: 0, depth: 15 })}
      <!-- impact ring on apex -->
      <ellipse cx="220" cy="80" rx="46" ry="12" fill="none" stroke="#ffffff" stroke-width="5" filter="url(#glow-16)"/>
      ${star4(110, 88, 16, '#fff')}
      ${star4(330, 84, 17, '#fef08a')}
      ${star4(92, 232, 13, '#fef3c7')}
      ${star4(352, 236, 13, '#fff')}
    `);
  },

  // 17 光合作用（生）：暖光束洒下绿莹露珠，空白牌萌发嫩绿新芽
  '17': () => {
    const p = PALETTES.sheng;
    return wrapSvg('17', p, `
      <!-- diagonal golden-mint sunbeam -->
      <polygon points="36,0 182,0 330,330 140,330" fill="#d9f99d" opacity="0.18"/>
      <polygon points="84,0 146,0 264,330 188,330" fill="#ffffff" opacity="0.12"/>
      <!-- sprouting emerald leaves rising from tile -->
      <g transform="translate(220 124)" filter="url(#glow-17)">
        <path d="M 0 38 C 0 8, -12 -18, -44 -34 C -84 -52, -92 -10, -56 12 C -32 28, -10 30, 0 38 Z"
          fill="#22c55e" stroke="#0b0e16" stroke-width="5" stroke-linejoin="round"/>
        <path d="M 0 38 C 0 8, 14 -24, 52 -42 C 92 -60, 102 -12, 62 14 C 34 32, 10 32, 0 38 Z"
          fill="#4ade80" stroke="#0b0e16" stroke-width="5" stroke-linejoin="round"/>
        <path d="M 0 38 C -4 4, -22 -16, -54 -22" fill="none" stroke="#ecfdf5" stroke-width="3" stroke-linecap="round" opacity="0.75"/>
        <path d="M 0 38 C 4 2, 26 -20, 62 -26" fill="none" stroke="#ecfdf5" stroke-width="3" stroke-linecap="round" opacity="0.75"/>
      </g>
      ${drawTile('17', p, { x: 220, y: 204, w: 94, h: 124, rot: 0, depth: 16 })}
      <!-- luminous healing dew orbs -->
      <circle cx="110" cy="112" r="14" fill="#a7f3d0" stroke="#0b0e16" stroke-width="3.5"/>
      <circle cx="332" cy="128" r="11" fill="#d9f99d" stroke="#0b0e16" stroke-width="3"/>
      <circle cx="136" cy="242" r="9" fill="#6ee7b7" stroke="#0b0e16" stroke-width="3"/>
      <circle cx="316" cy="238" r="13" fill="#a7f3d0" stroke="#0b0e16" stroke-width="3.5"/>
      ${star4(76, 68, 16, '#fef9c3')}
      ${star4(358, 76, 15, '#ecfdf5')}
      ${star4(220, 44, 14, '#fef08a')}
    `);
  },

  // 18 生生不息（生）：发光翠绿无限藤蔓环与双牌循环
  '18': () => {
    const p = PALETTES.sheng;
    return wrapSvg('18', p, `
      <!-- glowing emerald infinity Möbius vine loop -->
      <g filter="url(#glow-18)">
        <path d="M 220 166 C 176 86, 54 88, 54 166 C 54 244, 176 246, 220 166 C 264 86, 386 88, 386 166 C 386 244, 264 246, 220 166 Z"
          fill="none" stroke="#0b0e16" stroke-width="26" stroke-linejoin="round"/>
        <path d="M 220 166 C 176 86, 54 88, 54 166 C 54 244, 176 246, 220 166 C 264 86, 386 88, 386 166 C 386 244, 264 246, 220 166 Z"
          fill="none" stroke="#10b981" stroke-width="14" stroke-linejoin="round"/>
        <path d="M 220 166 C 176 86, 54 88, 54 166 C 54 244, 176 246, 220 166 C 264 86, 386 88, 386 166 C 386 244, 264 246, 220 166 Z"
          fill="none" stroke="#a7f3d0" stroke-width="4.5" stroke-dasharray="22 14" stroke-linejoin="round"/>
      </g>
      <!-- twin orbiting blank tiles -->
      ${drawTile('18', p, { x: 126, y: 166, w: 72, h: 96, rot: -10, depth: 12 })}
      ${drawTile('18', p, { x: 314, y: 166, w: 72, h: 96, rot: 10, depth: 12 })}
      <!-- blooming vitality flowers along the loop -->
      <g transform="translate(220 166)">
        <circle cx="0" cy="-16" r="10" fill="#ecfdf5" stroke="#0b0e16" stroke-width="3"/>
        <circle cx="14" cy="-5" r="10" fill="#6ee7b7" stroke="#0b0e16" stroke-width="3"/>
        <circle cx="9" cy="12" r="10" fill="#ecfdf5" stroke="#0b0e16" stroke-width="3"/>
        <circle cx="-9" cy="12" r="10" fill="#6ee7b7" stroke="#0b0e16" stroke-width="3"/>
        <circle cx="-14" cy="-5" r="10" fill="#ecfdf5" stroke="#0b0e16" stroke-width="3"/>
        <circle cx="0" cy="0" r="9" fill="#fde047" stroke="#0b0e16" stroke-width="3"/>
      </g>
      ${star4(220, 62, 16, '#ecfdf5')}
      ${star4(220, 272, 16, '#a7f3d0')}
      ${star4(58, 74, 12, '#fff')}
      ${star4(382, 74, 12, '#fff')}
    `);
  },

  // 19 休养生息（生）：翠竹环绕的温暖温泉茶歇圣地
  '19': () => {
    const p = PALETTES.sheng;
    return wrapSvg('19', p, `
      <!-- stylized bamboo leaves left & right -->
      <g fill="#059669" stroke="#0b0e16" stroke-width="4.5" stroke-linejoin="round">
        <path d="M 18 140 Q 86 98 118 146 Q 76 164 18 140 Z"/>
        <path d="M 42 74 Q 108 66 122 114 Q 82 116 42 74 Z"/>
        <path d="M 422 138 Q 354 96 322 144 Q 364 162 422 138 Z"/>
        <path d="M 398 72 Q 332 64 318 112 Q 358 114 398 72 Z"/>
      </g>
      <!-- floating healing mist curls -->
      <g fill="none" stroke="#ecfdf5" stroke-width="6" stroke-linecap="round" opacity="0.65">
        <path d="M 146 118 Q 132 86 154 62 Q 170 44 156 26"/>
        <path d="M 220 100 Q 204 72 224 46"/>
        <path d="M 294 118 Q 308 86 286 62 Q 270 44 284 26"/>
      </g>
      <!-- peaceful cradling tile -->
      ${drawTile('19', p, { x: 220, y: 152, w: 84, h: 112, rot: 0, depth: 14 })}
      <!-- sanctuary jade bowl -->
      <g filter="url(#glow-19)">
        <path d="M 110 212 C 118 286, 322 286, 330 212 Z" fill="#047857" stroke="#0b0e16" stroke-width="6" stroke-linejoin="round"/>
        <ellipse cx="220" cy="212" rx="110" ry="22" fill="#6ee7b7" stroke="#0b0e16" stroke-width="5"/>
        <ellipse cx="220" cy="212" rx="88" ry="13" fill="#ecfdf5" opacity="0.6"/>
        <path d="M 148 242 C 176 262, 264 262, 292 242" fill="none" stroke="#a7f3d0" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
      </g>
      ${star4(98, 178, 14, '#ecfdf5')}
      ${star4(344, 174, 14, '#fef9c3')}
      ${star4(220, 46, 15, '#fff')}
    `);
  },

  // 20 向死而生（生）：翠玉凤凰浴火重生 + 三枚翡翠护盾球
  '20': () => {
    const p = PALETTES.sheng;
    return wrapSvg('20', p, `
      <!-- dark bottom embers -->
      <path d="M 0 278 Q 110 248 220 274 Q 330 248 440 278 L 440 330 L 0 330 Z" fill="#022c22"/>
      <!-- dramatic stylized emerald phoenix wings -->
      <g filter="url(#glow-20)">
        <path d="M 218 176 C 174 114, 96 58, 22 44 C 52 88, 66 106, 98 118 C 52 122, 34 134, 48 158 C 86 156, 118 164, 144 182 C 102 188, 86 206, 102 224 C 146 218, 186 208, 218 176 Z"
          fill="#10b981" stroke="#0b0e16" stroke-width="5.5" stroke-linejoin="round"/>
        <path d="M 222 176 C 266 114, 344 58, 418 44 C 388 88, 374 106, 342 118 C 388 122, 406 134, 392 158 C 354 156, 322 164, 296 182 C 338 188, 354 206, 338 224 C 294 218, 254 208, 222 176 Z"
          fill="#34d399" stroke="#0b0e16" stroke-width="5.5" stroke-linejoin="round"/>
        <path d="M 220 40 L 182 122 L 220 100 L 258 122 Z" fill="#a7f3d0" stroke="#0b0e16" stroke-width="4.5" stroke-linejoin="round"/>
      </g>
      <!-- glowing reborn central blank tile -->
      ${drawTile('20', p, { x: 220, y: 176, w: 92, h: 122, rot: 0, depth: 16 })}
      <!-- three floating jade shield orbs (representing 3x immunity) -->
      <g filter="url(#glow-20)">
        <circle cx="108" cy="244" r="19" fill="#059669" stroke="#0b0e16" stroke-width="4.5"/>
        <circle cx="108" cy="244" r="11" fill="#ecfdf5" opacity="0.9"/>
        <circle cx="220" cy="274" r="21" fill="#10b981" stroke="#0b0e16" stroke-width="4.5"/>
        <circle cx="220" cy="274" r="12" fill="#fef08a" opacity="0.95"/>
        <circle cx="332" cy="244" r="19" fill="#059669" stroke="#0b0e16" stroke-width="4.5"/>
        <circle cx="332" cy="244" r="11" fill="#ecfdf5" opacity="0.9"/>
      </g>
      ${star4(220, 26, 18, '#fef08a')}
      ${star4(134, 62, 14, '#ecfdf5')}
      ${star4(306, 62, 14, '#ecfdf5')}
    `);
  },
};

for (const [id, builder] of Object.entries(cards)) {
  const outPath = path.join(OUT_DIR, `card-${id}.svg`);
  fs.writeFileSync(outPath, builder(), 'utf-8');
  console.log(`[gen-card-art-svg] wrote ${path.basename(outPath)}`);
}
