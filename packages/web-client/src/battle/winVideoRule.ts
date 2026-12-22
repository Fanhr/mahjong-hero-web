import { CommonProto } from '@mahjong-web/shared';
import { getHeroWinVideoUrl } from '../assets/assetMap.js';

export interface WinVideoDamageSample {
  damageX10: number;
  baseAfterSplitX10?: number;
}

export interface GreatWinVideoDecision {
  play: boolean;
  videoUrl: string | null;
  reconstructedBaseX10: number;
  maxTargetDamageX10: number;
}

/**
 * 与 C++ 服务端 hero_reveal_delay_ms = 5000ms 及 KPL GreatWinHan = 4 对齐：
 * - total_han = 4 时 baseDamageX10 = 60 * (1 + 4) = 300（30.0 点）
 * - 单目标实际伤害 >= 30.0（skills/riichi/chicken 叠加大爆发）同样触发高伤全屏大招视频
 */
export const GREAT_WIN_BASE_THRESHOLD_X10 = 300;
export const GREAT_WIN_DAMAGE_THRESHOLD_X10 = 300;

export function shouldPlayGreatWinVideo(params: {
  winnerHeroId: number;
  winType: CommonProto.WinType;
  damages: readonly WinVideoDamageSample[];
}): GreatWinVideoDecision {
  const videoUrl = getHeroWinVideoUrl(params.winnerHeroId);
  if (!videoUrl) {
    return {
      play: false,
      videoUrl: null,
      reconstructedBaseX10: 0,
      maxTargetDamageX10: 0,
    };
  }

  const maxTargetDamageX10 = params.damages.reduce(
    (max, d) => Math.max(max, d.damageX10 ?? 0),
    0,
  );
  const firstBase = params.damages[0]?.baseAfterSplitX10 ?? 0;
  const isTsumo = params.winType === CommonProto.WinType.WIN_TSUMO;
  const n = params.damages.length;
  const reconstructedBaseX10 =
    firstBase > 0
      ? isTsumo && n > 0
        ? Math.round((firstBase * 2 * n) / 3)
        : firstBase
      : 0;

  const play =
    reconstructedBaseX10 >= GREAT_WIN_BASE_THRESHOLD_X10 ||
    maxTargetDamageX10 >= GREAT_WIN_DAMAGE_THRESHOLD_X10;

  return {
    play,
    videoUrl,
    reconstructedBaseX10,
    maxTargetDamageX10,
  };
}
