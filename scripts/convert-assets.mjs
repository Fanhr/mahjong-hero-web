#!/usr/bin/env node
/**
 * convert-assets.mjs
 * 离线资产瘦身与转码管线（严格只读 KPL/Assets/，输出至 packages/web-client/public/assets/）。
 *
 * 转码策略（遵循 ADR-001 / ADR-002）：
 *  - 自动跳过 3D 资产（majiang/、Hand/）、40MB 字体（Fonts/）、Unity 粒子预制体（VFX/）及杂项截图
 *  - PNG -> WebP（按目录设定合理最大边长，通过 cwebp -resize 0 0 / sips + cwebp 无损比例缩放）
 *  - WAV -> M4A (AAC 96kbps，全平台 Chrome/Safari/Firefox 通用)
 *  - MP3 (BGM) -> M4A (AAC 128kbps)
 *  - Tutorial .mov & Character *-Win.mp4 -> H.264 MP4 (yuv420p + faststart，浏览器直接流式播放)
 *  - 产出 assets-manifest.json，含完整前后体积统计与 Web 相对路径索引
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const KPL_RESOURCES =
  process.env.KPL_RESOURCES_DIR || '/Users/fanhongrui/Projects/KPL/Assets/Resources';
const OUT_ROOT = path.join(ROOT, 'packages/web-client/public/assets');
const CONCURRENCY = Math.max(2, Math.min(6, os.cpus().length));
const INCLUDE_ALL_MEDIA = process.env.FULL_MEDIA !== '0';

if (!fs.existsSync(KPL_RESOURCES)) {
  console.error(`[convert-assets] 未找到 KPL Resources 目录: ${KPL_RESOURCES}`);
  process.exit(1);
}

/** 仅纳入 2.5D Web 端真正需要的目录，主动剔除 Fonts / majiang / Hand / VFX */
const IMAGE_JOBS_SPEC = [
  { relDir: 'Art/MahjongTiles2D', outSubdir: 'tiles', category: 'tiles', maxDim: 256, quality: 88 },
  { relDir: 'Art/skillcards', outSubdir: 'skillcards', category: 'skillcards', maxDim: 512, quality: 82 },
  { relDir: 'Art/Character', outSubdir: 'characters/portrait', category: 'characters', maxDim: 1024, quality: 82 },
  { relDir: 'Art/Characterstate', outSubdir: 'characters/state', category: 'characters', maxDim: 1024, quality: 82 },
  { relDir: 'Art/touxiang', outSubdir: 'characters/avatar', category: 'characters', maxDim: 256, quality: 85 },
  { relDir: 'Art/npc', outSubdir: 'characters/npc', category: 'characters', maxDim: 768, quality: 82 },
  { relDir: 'Art/LobbyCards', outSubdir: 'characters/lobby', category: 'characters', maxDim: 768, quality: 82 },
  { relDir: 'Art/statesicon', outSubdir: 'icons/states', category: 'icons', maxDim: 128, quality: 86 },
  { relDir: 'Art/skills', outSubdir: 'icons/skills', category: 'icons', maxDim: 256, quality: 85 },
  { relDir: 'Art/Feng text', outSubdir: 'icons/winds', category: 'icons', maxDim: 256, quality: 86 },
  { relDir: 'Art/pointer', outSubdir: 'icons/pointer', category: 'icons', maxDim: 256, quality: 85 },
  { relDir: 'Art/backgrounds', outSubdir: 'backgrounds', category: 'backgrounds', maxDim: 1600, quality: 80 },
  { relDir: 'Art/battleui', outSubdir: 'ui/battle', category: 'ui', maxDim: 1024, quality: 84 },
  { relDir: 'Art/BattleSceneUI', outSubdir: 'ui/scene', category: 'ui', maxDim: 1600, quality: 80 },
  { relDir: 'Art/Settle', outSubdir: 'ui/settle', category: 'ui', maxDim: 1280, quality: 80 },
  { relDir: 'Art/fuyeui', outSubdir: 'ui/lobby', category: 'ui', maxDim: 1280, quality: 82 },
];

const AUDIO_JOBS_SPEC = [
  { relDir: 'Audio/Sound', outSubdir: 'audio/sfx', bitrate: '96k' },
  { relDir: 'Audio/Characters', outSubdir: 'audio/characters', bitrate: '96k' },
  ...(INCLUDE_ALL_MEDIA
    ? [
        { relDir: 'Audio/Rookie Guide', outSubdir: 'audio/tutorial', bitrate: '80k' },
        { relDir: 'Audio/Musics', outSubdir: 'audio/bgm', bitrate: '128k' },
      ]
    : []),
];

const VIDEO_JOBS_SPEC = [
  { relDir: 'Video/Tutorial', outSubdir: 'video/tutorial', maxHeight: 720, crf: 25 },
  ...(INCLUDE_ALL_MEDIA ? [{ relDir: 'Video', outSubdir: 'video/win', maxHeight: 720, crf: 25, shallow: true }] : []),
];

function walkFiles(dir, exts, shallow = false) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name.endsWith('.meta')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!shallow) results.push(...walkFiles(full, exts, false));
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (exts.includes(ext)) results.push(full);
    }
  }
  return results.sort();
}

function sanitizeSegment(name) {
  return name.replace(/\s+/g, '_');
}

function sanitizeRelPath(relPath, newExt) {
  const parsed = path.parse(relPath);
  const dirs = parsed.dir ? parsed.dir.split(path.sep).map(sanitizeSegment) : [];
  const base = sanitizeSegment(parsed.name) + newExt;
  return path.join(...dirs, base);
}

async function getImageDimensions(filePath) {
  const { stdout } = await execFileAsync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', filePath]);
  const wMatch = stdout.match(/pixelWidth:\s*(\d+)/);
  const hMatch = stdout.match(/pixelHeight:\s*(\d+)/);
  return {
    width: wMatch ? Number(wMatch[1]) : 0,
    height: hMatch ? Number(hMatch[1]) : 0,
  };
}

async function convertImageToWebp(srcPath, dstPath, maxDim, quality) {
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  const { width, height } = await getImageDimensions(srcPath);
  const args = ['-quiet', '-q', String(quality), '-m', '4'];

  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      args.push('-resize', String(maxDim), '0');
    } else {
      args.push('-resize', '0', String(maxDim));
    }
  }
  args.push(srcPath, '-o', dstPath);
  await execFileAsync('cwebp', args);
}

async function convertAudioToM4a(srcPath, dstPath, bitrate) {
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  await execFileAsync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    srcPath,
    '-vn',
    '-c:a',
    'aac',
    '-b:a',
    bitrate,
    '-movflags',
    '+faststart',
    dstPath,
  ]);
}

async function convertVideoToMp4(srcPath, dstPath, maxHeight, crf) {
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  await execFileAsync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    srcPath,
    '-vf',
    `scale=-2:min(${maxHeight}\\,ih)`,
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    String(crf),
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    dstPath,
  ]);
}

async function runPool(tasks, concurrency) {
  const results = new Array(tasks.length);
  let cursor = 0;
  let completed = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= tasks.length) return;
      results[idx] = await tasks[idx]();
      completed++;
      if (completed % 25 === 0 || completed === tasks.length) {
        process.stdout.write(`\r[convert-assets] 进度: ${completed}/${tasks.length}`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  process.stdout.write('\n');
  return results;
}

async function main() {
  const startedAt = Date.now();
  fs.rmSync(OUT_ROOT, { recursive: true, force: true });
  fs.mkdirSync(OUT_ROOT, { recursive: true });

  const tasks = [];

  // 1. 收集图片任务
  for (const spec of IMAGE_JOBS_SPEC) {
    const srcBase = path.join(KPL_RESOURCES, spec.relDir);
    const files = walkFiles(srcBase, ['.png', '.jpg', '.jpeg']);
    for (const srcPath of files) {
      const relInside = path.relative(srcBase, srcPath);
      const outRel = path.join(spec.outSubdir, sanitizeRelPath(relInside, '.webp'));
      const dstPath = path.join(OUT_ROOT, outRel);
      const sourceRelPath = path.relative(KPL_RESOURCES, srcPath).split(path.sep).join('/');
      const webPath = '/assets/' + outRel.split(path.sep).join('/');

      tasks.push(async () => {
        const sourceBytes = fs.statSync(srcPath).size;
        await convertImageToWebp(srcPath, dstPath, spec.maxDim, spec.quality);
        const outputBytes = fs.statSync(dstPath).size;
        return {
          id: outRel.replace(/\.webp$/, '').split(path.sep).join('/'),
          category: spec.category,
          sourceRelPath,
          webPath,
          sourceBytes,
          outputBytes,
          format: 'webp',
        };
      });
    }
  }

  // 1.5 同步原 3D 麻将桌实木翡翠盘面贴图供 2.5D 透视牌桌复用
  const tableSrc = path.resolve(KPL_RESOURCES, '../Art/majiang/Textures/majiangzhuo.png');
  if (fs.existsSync(tableSrc)) {
    const outRel = 'backgrounds/mahjong-table-25d.webp';
    const dstPath = path.join(OUT_ROOT, outRel);
    tasks.push(async () => {
      const sourceBytes = fs.statSync(tableSrc).size;
      await convertImageToWebp(tableSrc, dstPath, 1600, 86);
      const outputBytes = fs.statSync(dstPath).size;
      return {
        id: 'backgrounds/mahjong-table-25d',
        category: 'backgrounds',
        sourceRelPath: '../Art/majiang/Textures/majiangzhuo.png',
        webPath: '/assets/backgrounds/mahjong-table-25d.webp',
        sourceBytes,
        outputBytes,
        format: 'webp',
      };
    });
  }

  // 2. 收集音频任务
  for (const spec of AUDIO_JOBS_SPEC) {
    const srcBase = path.join(KPL_RESOURCES, spec.relDir);
    const files = walkFiles(srcBase, ['.wav', '.mp3', '.ogg']);
    for (const srcPath of files) {
      const relInside = path.relative(srcBase, srcPath);
      const outRel = path.join(spec.outSubdir, sanitizeRelPath(relInside, '.m4a'));
      const dstPath = path.join(OUT_ROOT, outRel);
      const sourceRelPath = path.relative(KPL_RESOURCES, srcPath).split(path.sep).join('/');
      const webPath = '/assets/' + outRel.split(path.sep).join('/');

      tasks.push(async () => {
        const sourceBytes = fs.statSync(srcPath).size;
        await convertAudioToM4a(srcPath, dstPath, spec.bitrate);
        const outputBytes = fs.statSync(dstPath).size;
        return {
          id: outRel.replace(/\.m4a$/, '').split(path.sep).join('/'),
          category: 'audio',
          sourceRelPath,
          webPath,
          sourceBytes,
          outputBytes,
          format: 'm4a',
        };
      });
    }
  }

  // 3. 收集视频任务
  for (const spec of VIDEO_JOBS_SPEC) {
    const srcBase = path.join(KPL_RESOURCES, spec.relDir);
    const files = walkFiles(srcBase, ['.mov', '.mp4'], Boolean(spec.shallow));
    for (const srcPath of files) {
      const relInside = path.relative(srcBase, srcPath);
      const outRel = path.join(spec.outSubdir, sanitizeRelPath(relInside, '.mp4'));
      const dstPath = path.join(OUT_ROOT, outRel);
      const sourceRelPath = path.relative(KPL_RESOURCES, srcPath).split(path.sep).join('/');
      const webPath = '/assets/' + outRel.split(path.sep).join('/');

      tasks.push(async () => {
        const sourceBytes = fs.statSync(srcPath).size;
        await convertVideoToMp4(srcPath, dstPath, spec.maxHeight, spec.crf);
        const outputBytes = fs.statSync(dstPath).size;
        return {
          id: outRel.replace(/\.mp4$/, '').split(path.sep).join('/'),
          category: 'video',
          sourceRelPath,
          webPath,
          sourceBytes,
          outputBytes,
          format: 'mp4',
        };
      });
    }
  }

  console.log(`[convert-assets] 开始离线转码 ${tasks.length} 个核心资产（并发度=${CONCURRENCY}）...`);
  const entries = await runPool(tasks, CONCURRENCY);
  entries.sort((a, b) => a.id.localeCompare(b.id));

  let totalSourceBytes = 0;
  let totalOutputBytes = 0;
  const byCategory = {};
  for (const e of entries) {
    totalSourceBytes += e.sourceBytes;
    totalOutputBytes += e.outputBytes;
    if (!byCategory[e.category]) {
      byCategory[e.category] = { count: 0, sourceBytes: 0, outputBytes: 0 };
    }
    byCategory[e.category].count++;
    byCategory[e.category].sourceBytes += e.sourceBytes;
    byCategory[e.category].outputBytes += e.outputBytes;
  }

  const ratioPct =
    totalSourceBytes > 0 ? Number(((1 - totalOutputBytes / totalSourceBytes) * 100).toFixed(1)) : 0;

  const manifest = {
    generatedAt: new Date().toISOString(),
    summary: {
      totalFiles: entries.length,
      totalSourceBytes,
      totalOutputBytes,
      compressionRatioPct: ratioPct,
      byCategory,
    },
    entries,
  };

  fs.writeFileSync(
    path.join(OUT_ROOT, 'assets-manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf-8',
  );

  const mb = (b) => `${(b / (1024 * 1024)).toFixed(2)} MB`;
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `[convert-assets] 完成！耗时 ${elapsedSec}s | ${entries.length} 个文件 | ${mb(totalSourceBytes)} -> ${mb(totalOutputBytes)}（瘦身 ${ratioPct}%）`,
  );
  for (const [cat, stat] of Object.entries(byCategory)) {
    console.log(`  - ${cat.padEnd(12)} ${String(stat.count).padStart(3)} files | ${mb(stat.sourceBytes)} -> ${mb(stat.outputBytes)}`);
  }
}

main().catch((err) => {
  console.error('[convert-assets] 失败:', err);
  process.exit(1);
});
