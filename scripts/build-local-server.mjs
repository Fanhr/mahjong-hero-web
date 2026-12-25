#!/usr/bin/env node
/**
 * build-local-server.mjs
 * Out-of-source 编译真实的 MahjongHero C++17 权威服务端到 .tools/server-build/mahjong_hero_server。
 * - 严格只读权威服务端源码目录（默认 ../MahjongHero，可通过 MAHJONG_SERVER_DIR 覆盖）
 * - 自动下载 header-only standalone Asio 1.30.2 到 .tools/server-deps/
 * - 自动探测 protoc + libprotobuf 前缀（可通过 PROTOBUF_PREFIX 或 CONDA_PREFIX 覆盖）
 * - 无本地 Redis 时使用内置 no-op hiredis 头文件，服务端自动降级为内存账号库
 */
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const SERVER_SRC_ROOT = process.env.MAHJONG_SERVER_DIR || path.resolve(ROOT, '../MahjongHero');
const DEPS_DIR = path.join(ROOT, '.tools/server-deps');
const ASIO_INCLUDE = path.join(DEPS_DIR, 'asio-1.30.2/include');
const STUB_INCLUDE = path.join(ROOT, 'scripts/local-server-stubs');
const BUILD_DIR = path.join(ROOT, '.tools/server-build');
const GEN_DIR = path.join(BUILD_DIR, 'generated');
const PATCHED_SRC_DIR = path.join(BUILD_DIR, 'patched-src');
const OBJ_DIR = path.join(BUILD_DIR, 'obj');
const OUT_BIN = path.join(BUILD_DIR, 'mahjong_hero_server');

function detectProtobufPrefix() {
  const candidates = [
    process.env.PROTOBUF_PREFIX,
    process.env.CONDA_PREFIX,
    '/opt/homebrew',
    '/usr/local',
    path.join(os.homedir(), 'anaconda3'),
    path.join(os.homedir(), 'miniconda3'),
  ].filter(Boolean);
  for (const prefix of candidates) {
    if (fs.existsSync(path.join(prefix, 'bin/protoc'))) return prefix;
  }
  return '/usr/local';
}

const PROTOBUF_PREFIX = detectProtobufPrefix();
const PROTOC_BIN = path.join(PROTOBUF_PREFIX, 'bin/protoc');
const CLANGXX_BIN = fs.existsSync('/Library/Developer/CommandLineTools/usr/bin/clang++')
  ? '/Library/Developer/CommandLineTools/usr/bin/clang++'
  : 'clang++';
const MACOS_SDK = fs.existsSync('/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk')
  ? '/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk'
  : null;
const CONCURRENCY = Math.max(2, os.cpus().length);

function walkCpp(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkCpp(full, out);
    else if (entry.name.endsWith('.cpp')) out.push(full);
  }
  return out.sort();
}

async function ensureAsio() {
  if (fs.existsSync(path.join(ASIO_INCLUDE, 'asio.hpp'))) {
    console.log(`[build-server] 已复用本地 Asio: ${ASIO_INCLUDE}`);
    return;
  }
  fs.mkdirSync(DEPS_DIR, { recursive: true });
  const tgz = path.join(DEPS_DIR, 'asio-1.30.2.tar.gz');
  const urls = [
    'https://ghfast.top/https://github.com/chriskohlhoff/asio/archive/refs/tags/asio-1-30-2.tar.gz',
    'https://github.com/chriskohlhoff/asio/archive/refs/tags/asio-1-30-2.tar.gz',
  ];
  let downloaded = false;
  for (const url of urls) {
    try {
      console.log(`[build-server] 下载 standalone Asio: ${url}`);
      execFileSync('curl', ['-fsSL', '--connect-timeout', '15', '--max-time', '60', url, '-o', tgz], {
        stdio: 'inherit',
      });
      downloaded = true;
      break;
    } catch {
      console.warn(`[build-server] 下载失败，尝试备用源...`);
    }
  }
  if (!downloaded) {
    throw new Error('无法下载 standalone Asio 1.30.2');
  }
  execFileSync('tar', ['-xzf', tgz, '-C', DEPS_DIR]);
  const extracted = path.join(DEPS_DIR, 'asio-asio-1-30-2/asio');
  fs.renameSync(extracted, path.join(DEPS_DIR, 'asio-1.30.2'));
  fs.rmSync(path.join(DEPS_DIR, 'asio-asio-1-30-2'), { recursive: true, force: true });
  fs.rmSync(tgz, { force: true });
  console.log(`[build-server] standalone Asio 就绪: ${ASIO_INCLUDE}`);
}

async function runPool(tasks, concurrency) {
  let idx = 0;
  let done = 0;
  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= tasks.length) return;
      await tasks[i]();
      done++;
      process.stdout.write(`\r[build-server] 编译进度: ${done}/${tasks.length}`);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  process.stdout.write('\n');
}

async function main() {
  const t0 = Date.now();
  await ensureAsio();

  fs.mkdirSync(GEN_DIR, { recursive: true });
  fs.mkdirSync(PATCHED_SRC_DIR, { recursive: true });
  fs.mkdirSync(OBJ_DIR, { recursive: true });

  // 在 out-of-source 临时目录覆写正式局默认血量为 75（保留教程局 100/36 剧本硬约束）
  const writePatchedFile = (relPath, replacer) => {
    const srcPath = path.join(SERVER_SRC_ROOT, 'src', relPath);
    const dstPath = path.join(PATCHED_SRC_DIR, relPath);
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    const orig = fs.readFileSync(srcPath, 'utf8');
    const next = replacer(orig);
    if (!fs.existsSync(dstPath) || fs.readFileSync(dstPath, 'utf8') !== next) {
      fs.writeFileSync(dstPath, next, 'utf8');
    }
    return dstPath;
  };
  const patchedRoomCpp = writePatchedFile('room/Room.cpp', (txt) =>
    txt.replace(
      /static constexpr int kDefaultHpMax\s*=\s*\d+;/,
      'static constexpr int kDefaultHpMax  = 75;',
    ),
  );
  writePatchedFile('skill/HeroRegistry.h', (txt) =>
    txt.replace(
      /int\s+hp_max_x10\s*=\s*1000;/,
      'int         hp_max_x10 = 750;  // 75.0',
    ),
  );
  writePatchedFile('game/GameInstance.h', (txt) =>
    txt
      .replace(/int\s+hp_max_x10\s*=\s*1000;/, 'int         hp_max_x10 = 750;  // 75.0')
      .replace(/int\s+hp_x10\s*=\s*1000;/, 'int         hp_x10     = 750;'),
  );

  // 1. 生成 C++ protobuf 代码到 out-of-source generated/
  const protoDir = path.join(SERVER_SRC_ROOT, 'proto');
  const protoFiles = fs
    .readdirSync(protoDir)
    .filter((f) => f.endsWith('.proto'))
    .sort();
  console.log(`[build-server] protoc 生成 C++ 协议 (${protoFiles.length} 个文件)...`);
  execFileSync(
    PROTOC_BIN,
    [`--proto_path=${protoDir}`, `--cpp_out=${GEN_DIR}`, ...protoFiles.map((f) => path.join(protoDir, f))],
    { stdio: 'inherit' },
  );

  // 2. 收集全部 .pb.cc 和 src/**/*.cpp
  const pbSrcs = protoFiles.map((f) => path.join(GEN_DIR, f.replace(/\.proto$/, '.pb.cc')));
  const appSrcs = walkCpp(path.join(SERVER_SRC_ROOT, 'src')).map((src) =>
    src.endsWith(path.join('src', 'room', 'Room.cpp')) ? patchedRoomCpp : src,
  );
  const allSrcs = [...pbSrcs, ...appSrcs];

  const cardsCsvPath = path.join(SERVER_SRC_ROOT, 'config/cards.csv');
  const sdkFlags = MACOS_SDK
    ? ['-isysroot', MACOS_SDK, '-stdlib=libc++', `-isystem`, path.join(MACOS_SDK, 'usr/include/c++/v1')]
    : [];
  const commonFlags = [
    ...sdkFlags,
    '-std=c++17',
    '-O2',
    '-DASIO_STANDALONE',
    `-DMH_CARD_CONFIG_PATH="${cardsCsvPath}"`,
    `-I${PATCHED_SRC_DIR}`,
    `-I${path.join(SERVER_SRC_ROOT, 'src')}`,
    `-I${GEN_DIR}`,
    `-I${ASIO_INCLUDE}`,
    `-I${STUB_INCLUDE}`,
    `-I${path.join(PROTOBUF_PREFIX, 'include')}`,
  ];

  const objs = [];
  const tasks = [];

  for (const src of allSrcs) {
    const isPb = src.endsWith('.pb.cc');
    const relName = isPb
      ? `pb_${path.basename(src)}.o`
      : path
          .relative(
            src.startsWith(PATCHED_SRC_DIR) ? PATCHED_SRC_DIR : path.join(SERVER_SRC_ROOT, 'src'),
            src,
          )
          .replace(/[\\/]/g, '_') + '.o';
    const objPath = path.join(OBJ_DIR, relName);
    objs.push(objPath);

    const srcMtime = fs.statSync(src).mtimeMs;
    if (fs.existsSync(objPath) && fs.statSync(objPath).mtimeMs >= srcMtime) {
      continue;
    }

    tasks.push(async () => {
      const args = [...commonFlags, ...(isPb ? ['-w'] : ['-Wall', '-Wno-unused-parameter']), '-c', src, '-o', objPath];
      await execFileAsync(CLANGXX_BIN, args, { maxBuffer: 8 * 1024 * 1024 });
    });
  }

  if (tasks.length > 0) {
    console.log(`[build-server] 并行编译 ${tasks.length} 个编译单元 (并发=${CONCURRENCY})...`);
    await runPool(tasks, CONCURRENCY);
  } else {
    console.log('[build-server] 目标文件均已是最新，直接链接...');
  }

  console.log('[build-server] 链接 mahjong_hero_server...');
  execFileSync(
    CLANGXX_BIN,
    [
      ...sdkFlags,
      '-std=c++17',
      '-O2',
      ...objs,
      `-L${path.join(PROTOBUF_PREFIX, 'lib')}`,
      `-Wl,-rpath,${path.join(PROTOBUF_PREFIX, 'lib')}`,
      '-lprotobuf',
      '-lpthread',
      '-o',
      OUT_BIN,
    ],
    { stdio: 'inherit' },
  );

  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[build-server] 成功！耗时 ${sec}s -> ${OUT_BIN}`);
}

main().catch((err) => {
  console.error('[build-server] 编译失败:', err.stderr || err);
  process.exit(1);
});
