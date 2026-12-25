#!/usr/bin/env node
/**
 * gen-proto.mjs
 * 只读读取权威服务端 proto 目录（默认 ../MahjongHero/proto，可用 MAHJONG_PROTO_DIR 覆盖），
 * 使用本机 protoc + ts-proto 生成强类型 TypeScript (ESM + BigInt int64) 协议代码。
 *
 * 绝不向源仓库写入任何文件。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SOURCE_PROTO_DIR = process.env.MAHJONG_PROTO_DIR || path.resolve(ROOT, '../MahjongHero/proto');
const OUT_DIR = path.join(ROOT, 'packages/shared/src/proto');
const PLUGIN_PATH = path.join(ROOT, 'node_modules/.bin/protoc-gen-ts_proto');

if (!fs.existsSync(SOURCE_PROTO_DIR)) {
  console.error(`[gen-proto] 源 proto 目录不存在: ${SOURCE_PROTO_DIR}`);
  process.exit(1);
}
if (!fs.existsSync(PLUGIN_PATH)) {
  console.error(`[gen-proto] 未找到 protoc-gen-ts_proto，请先在根目录执行 npm install`);
  process.exit(1);
}

const protoFiles = fs
  .readdirSync(SOURCE_PROTO_DIR)
  .filter((f) => f.endsWith('.proto'))
  .sort();

if (protoFiles.length === 0) {
  console.error(`[gen-proto] 未在 ${SOURCE_PROTO_DIR} 找到 .proto 文件`);
  process.exit(1);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const tsProtoOpts = [
  'forceLong=bigint',
  'esModuleInterop=true',
  'importSuffix=.js',
  'useExactTypes=false',
  'env=both',
  'stringEnums=false',
  'exportCommonSymbols=false',
].join(',');

const args = [
  `--plugin=protoc-gen-ts_proto=${PLUGIN_PATH}`,
  `--ts_proto_out=${OUT_DIR}`,
  `--ts_proto_opt=${tsProtoOpts}`,
  `-I${SOURCE_PROTO_DIR}`,
  ...protoFiles.map((f) => path.join(SOURCE_PROTO_DIR, f)),
];

console.log(`[gen-proto] 源目录: ${SOURCE_PROTO_DIR}`);
console.log(`[gen-proto] 输出目录: ${OUT_DIR}`);
console.log(`[gen-proto] 处理 ${protoFiles.length} 个 proto 文件: ${protoFiles.join(', ')}`);

execFileSync('protoc', args, { stdio: 'inherit' });

const generated = fs
  .readdirSync(OUT_DIR)
  .filter((f) => f.endsWith('.ts'))
  .sort();

console.log(`[gen-proto] 成功生成 ${generated.length} 个 TS 文件: ${generated.join(', ')}`);
