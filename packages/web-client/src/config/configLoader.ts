import type { AssetsManifest, ConfigSyncReport, ServerCardRow } from '@mahjong-web/shared';
import { assetUrl } from './env.js';

interface RawSkillJsonRow {
  m_Id: number;
  m_EffectDesc?: string;
}

/**
 * 规范化无持续时间文案（持续时间统一由卡面钟表 UI 徽章呈现，避免正文重复出现"X回合内 / 下回合开始前"）：
 * 同时保持与服务端 cards.csv 真实规则口径 100% 一致。
 */
const CARD_CLEAN_DESC: Record<number, string> = {
  1: '立即执行1次效果摸切。',
  2: '选择至多3张手牌，与牌山随机等量牌置换。',
  3: '指定1张已有手牌，召唤牌山同名牌并支付1张手牌置换；若牌山无同名牌，返还1点AP。',
  4: '指定至多2个牌种，用等量非安全手牌置换（优先牌山，其次他人手牌）；置换失败返还2点AP。',
  5: '指定1名角色，双方各选1张手牌互相交换。',
  6: '指定1名角色施加「禁锢」，跳过其下次摸切阶段。',
  7: '自身鸣牌（吃/碰/杠/和）造成的伤害 +30%。',
  8: '指定1名角色，查看其除安全牌外的所有手牌。',
  9: '选择并移除自身的1个负面状态。',
  10: '指定至多3张非安全手牌，不受置换与查看影响。',
  11: '指定1名角色，将自身所受伤害的 30% 转移给该角色。',
  12: '自身放炮（荣和）所受伤害 -50%。',
  13: '指定1种花色，若下次摸牌非该花色，则与牌山随机1张交换。',
  14: '指定1种花色，弃牌区每打出1张该花色牌，下回合额外获得1次摸切。',
  15: '从自身弃牌区选1张牌，与1张手牌置换。',
  16: '指定1名角色，豁免来自该角色的1次伤害。',
  17: '指定1种花色，弃牌区每打出1张该花色牌，下回合回复 3 点生命值。',
  18: '指定1种牌，弃牌区每打出1张同名牌，下回合回复 10 点生命值。',
  19: '全场每发生1次鸣牌，自身立即回复 10 点生命值。',
  20: '自身生命降至 1 点；获得 3 次伤害豁免，且造成伤害时回复伤害值 50% 的生命。',
};

/** 兜底去除未来新增卡牌文案中的持续时间措辞 */
export function stripDurationPhrases(desc: string): string {
  return desc
    .replace(/此后\s*\d+\s*回合内[，,、\s]*/g, '')
    .replace(/\d+\s*回合内[，,、\s]*/g, '')
    .replace(/下回合开始前[，,、\s]*/g, '')
    .replace(/持续[：:]\s*[^。，,]+[。，,]*/g, '')
    .replace(/即时生效[。，,]*/g, '')
    .trim();
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export interface BootstrapStaticData {
  configReport: ConfigSyncReport | null;
  serverCards: ServerCardRow[];
  assetsManifest: AssetsManifest | null;
}

export function mergeCardFullDescriptions(
  serverCards: ServerCardRow[],
  skillRows: RawSkillJsonRow[],
): ServerCardRow[] {
  const skillDescMap = new Map<number, string>();
  for (const row of skillRows) {
    if (typeof row?.m_Id === 'number' && typeof row.m_EffectDesc === 'string' && row.m_EffectDesc.trim()) {
      skillDescMap.set(row.m_Id, row.m_EffectDesc.trim());
    }
  }
  return serverCards.map((card) => {
    const cleanedFallback = stripDurationPhrases(skillDescMap.get(card.id) ?? card.effectDesc);
    return {
      ...card,
      fullEffectDesc: CARD_CLEAN_DESC[card.id] ?? cleanedFallback,
    };
  });
}

export async function loadBootstrapStaticData(): Promise<BootstrapStaticData> {
  const [configReport, serverCards, skillRows, assetsManifest] = await Promise.all([
    fetchJson<ConfigSyncReport>(assetUrl('/config/sync-report.json')),
    fetchJson<ServerCardRow[]>(assetUrl('/config/ServerCards.json')),
    fetchJson<RawSkillJsonRow[]>(assetUrl('/config/Skill.json')),
    fetchJson<AssetsManifest>(assetUrl('/assets/assets-manifest.json')),
  ]);

  return {
    configReport,
    serverCards: mergeCardFullDescriptions(serverCards ?? [], skillRows ?? []),
    assetsManifest,
  };
}
