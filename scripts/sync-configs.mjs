#!/usr/bin/env node
/**
 * sync-configs.mjs
 * 只读读取：
 *   1. 客户端 ConfigTables/*.json（默认 ../KPL/Assets/Resources/ConfigTables，可用 KPL_CONFIG_DIR 覆盖）
 *   2. 服务端 cards.csv（默认 ../MahjongHero/config/cards.csv，可用 SERVER_CARDS_CSV 覆盖）
 * 同步输出到 packages/web-client/public/config/，并执行前后端卡牌字段交叉核验。
 *
 * 绝不修改源仓库任何文件。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const KPL_CONFIG_DIR =
  process.env.KPL_CONFIG_DIR || path.resolve(ROOT, '../KPL/Assets/Resources/ConfigTables');
const SERVER_CARDS_CSV =
  process.env.SERVER_CARDS_CSV || path.resolve(ROOT, '../MahjongHero/config/cards.csv');
const OUT_DIR = path.join(ROOT, 'packages/web-client/public/config');

if (!fs.existsSync(KPL_CONFIG_DIR)) {
  console.error(`[sync-configs] 未找到 KPL 配置表目录: ${KPL_CONFIG_DIR}`);
  process.exit(1);
}
if (!fs.existsSync(SERVER_CARDS_CSV)) {
  console.error(`[sync-configs] 未找到服务端 cards.csv: ${SERVER_CARDS_CSV}`);
  process.exit(1);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. 同步 12 张 KPL JSON 配置表
const jsonFiles = fs
  .readdirSync(KPL_CONFIG_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort();

const tables = [];
let clientSkillRows = [];

for (const file of jsonFiles) {
  const srcPath = path.join(KPL_CONFIG_DIR, file);
  const raw = fs.readFileSync(srcPath, 'utf-8');
  const parsed = JSON.parse(raw);
  const compact = JSON.stringify(parsed);
  const outPath = path.join(OUT_DIR, file);
  fs.writeFileSync(outPath, compact, 'utf-8');

  const count = Array.isArray(parsed) ? parsed.length : Object.keys(parsed).length;
  tables.push({
    name: file.replace(/\.json$/, ''),
    recordCount: count,
    bytes: Buffer.byteLength(compact, 'utf-8'),
  });

  if (file === 'Skill.json' && Array.isArray(parsed)) {
    clientSkillRows = parsed;
  }
}

// 2. 解析服务端 cards.csv（作为技能卡数值与可见性真源）
const csvRaw = fs.readFileSync(SERVER_CARDS_CSV, 'utf-8');
const serverCards = [];
for (const line of csvRaw.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const cols = trimmed.split(',');
  if (cols.length < 17) {
    throw new Error(`cards.csv 列数不足 17: ${trimmed}`);
  }
  serverCards.push({
    id: Number(cols[0]),
    name: cols[1],
    category: cols[2],
    effectDesc: cols[3],
    apCost: Number(cols[4]),
    minWall: Number(cols[5]),
    effect: cols[6],
    target: cols[7],
    param: cols[8],
    status: Number(cols[9]),
    magnitude: Number(cols[10]),
    duration: Number(cols[11]),
    trigger: Number(cols[12]),
    visibility: Number(cols[13]),
    limitScope: Number(cols[14]),
    maxSelection: Number(cols[15]),
    refundApOnFailure: Number(cols[16]),
  });
}

fs.writeFileSync(
  path.join(OUT_DIR, 'ServerCards.json'),
  JSON.stringify(serverCards, null, 2),
  'utf-8',
);

// 3. 交叉核验 KPL Skill.json vs 服务端 cards.csv（按 ADR-001 标注差异，提醒以服务端为准）
const crossCheckWarnings = [];
const clientSkillMap = new Map(clientSkillRows.map((row) => [Number(row.m_Id), row]));

for (const sc of serverCards) {
  const cc = clientSkillMap.get(sc.id);
  if (!cc) {
    crossCheckWarnings.push(`Card#${sc.id}(${sc.name}): 缺失于 KPL Skill.json`);
    continue;
  }
  const pairs = [
    ['name', sc.name, cc.m_Name],
    ['apCost', sc.apCost, Number(cc.m_ApCost)],
    ['minWall', sc.minWall, Number(cc.m_MinWall)],
    ['effect', sc.effect, cc.m_Effect],
    ['visibility', sc.visibility, Number(cc.m_Visibility)],
    ['duration', sc.duration, Number(cc.m_Duration)],
    ['magnitude', sc.magnitude, Number(cc.m_Magnitude)],
    ['maxSelection', sc.maxSelection, Number(cc.m_MaxSelection)],
    ['refundApOnFailure', sc.refundApOnFailure, Number(cc.m_RefundApOnFailure)],
  ];
  for (const [field, sVal, cVal] of pairs) {
    if (sVal !== cVal) {
      crossCheckWarnings.push(
        `Card#${sc.id}(${sc.name}).${field}: server=${String(sVal)} vs client=${String(cVal)} [按ADR-001以服务端为准]`,
      );
    }
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  tables,
  serverCardCount: serverCards.length,
  crossCheckWarnings,
};

fs.writeFileSync(
  path.join(OUT_DIR, 'sync-report.json'),
  JSON.stringify(report, null, 2),
  'utf-8',
);

const totalBytes = tables.reduce((acc, t) => acc + t.bytes, 0);
console.log(
  `[sync-configs] 已同步 ${tables.length} 张 KPL 配置表 (${(totalBytes / 1024).toFixed(1)} KB) + 服务端 ${serverCards.length} 张技能卡真源`,
);
if (crossCheckWarnings.length > 0) {
  console.log(`[sync-configs] 检出 ${crossCheckWarnings.length} 条前后端配置差异（已记录至 sync-report.json）:`);
  for (const w of crossCheckWarnings) {
    console.log(`  - ${w}`);
  }
}
