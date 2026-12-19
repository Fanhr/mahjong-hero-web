/**
 * 客户端 12 张配置表（KPL/Assets/Resources/ConfigTables/*.json）与服务端 cards.csv 统一类型定义
 */

export interface ConfigTableEnvelope<T> {
  table?: string;
  items: T[];
}

export interface ServerCardRow {
  id: number;
  name: string;
  category: string;
  effectDesc: string;
  /** 面向玩家的完整效果说明（来源于 Skill.json 并经核验），便于卡面渲染与后续独立维护 */
  fullEffectDesc?: string;
  apCost: number;
  minWall: number;
  effect: string;
  target: string;
  param: string;
  status: number;
  magnitude: number;
  duration: number;
  trigger: number;
  visibility: number;
  limitScope: number;
  maxSelection: number;
  refundApOnFailure: number;
}

export interface ConfigSyncReport {
  generatedAt: string;
  tables: Array<{
    name: string;
    recordCount: number;
    bytes: number;
  }>;
  serverCardCount: number;
  crossCheckWarnings: string[];
}

export interface AssetManifestEntry {
  id: string;
  category: 'tiles' | 'characters' | 'skillcards' | 'icons' | 'ui' | 'backgrounds' | 'audio' | 'video';
  sourceRelPath: string;
  webPath: string;
  sourceBytes: number;
  outputBytes: number;
  format: string;
}

export interface AssetsManifest {
  generatedAt: string;
  summary: {
    totalFiles: number;
    totalSourceBytes: number;
    totalOutputBytes: number;
    compressionRatioPct: number;
    byCategory: Record<string, { count: number; sourceBytes: number; outputBytes: number }>;
  };
  entries: AssetManifestEntry[];
}
