import { CommonProto, GameStateProto, tileKindFromId } from '@mahjong-web/shared';

export interface TutorialStepGuide {
  /** 所属教学轮次 1..6 */
  roundLabel: string;
  /** 爱麻鹅教练简明口播提示 */
  coachText: string;
  /** 明确引导玩家进行的动作类型 */
  actionKind:
    | 'pick_card'
    | 'skip_draw_card'
    | 'cast_reserve_card'
    | 'end_skill_phase'
    | 'mark_safe_tiles'
    | 'discard_tile'
    | 'self_kan'
    | 'tribute_offer'
    | 'hero_skill_activate'
    | 'hero_skill_skip'
    | 'respond_ron'
    | 'tribute_decide_swap'
    | 'declare_tsumo';
  /** 允许的卡牌 ID（抽卡或施放备用卡） */
  targetCardId?: CommonProto.CardId;
  /** 技能弹窗内推荐勾选的手牌 tileId 列表（如 R1 我要重开选 1/4/7 万） */
  targetPayTileIds?: number[];
  /** 技能弹窗内推荐选择的目标座位（如 R5 早有防备对 A） */
  targetSeat?: number;
  /** 允许切出或上贡的目标 tileId（若精确 tileId 存在优先匹配，否则按 kind 兜底） */
  targetTileId?: number;
  targetTileKind?: number;
  /** 上贡决策阶段推荐接受的供牌 & 换出的手牌 */
  targetOfferTileId?: number;
  targetSwapOutTileId?: number;
}

/**
 * 1:1 对齐服务端 TutorialScriptGeda.cpp 的 6 轮咯哒新手实战强引导状态机：
 * 纯粹由权威 StateSync 推导当前应执行的引导步，断线重连/刷新页面也绝不会步序错位。
 */
export function resolveTutorialGuide(
  stateSync: GameStateProto.StateSync | null,
  matchMode: CommonProto.MatchMode,
): TutorialStepGuide | null {
  if (matchMode !== CommonProto.MatchMode.MATCH_MODE_TUTORIAL || !stateSync?.self || !stateSync.pending) {
    return null;
  }

  const self = stateSync.self;
  const pending = stateSync.pending;
  const pk = pending.kind;
  const PK = GameStateProto.PendingAction_Kind;

  if (pk === PK.PENDING_NONE) return null;

  const discards = self.discardTiles.length;
  const melds = self.melds.length;
  const hasCard = (cid: CommonProto.CardId) => self.holdCards.includes(cid);
  const hasTile = (tid: number) => self.handTiles.some((t) => t.tileId === tid);
  const hasKind = (k: number) => self.handTiles.some((t) => tileKindFromId(t.tileId) === k);

  // ---------------- R1 (discards = 0) ----------------
  if (discards === 0) {
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        roundLabel: '第 1 轮 · 雀卡换牌',
        coachText: '起手三张万牌较散，点击收入【我要重开】来换掉它们吧！',
        actionKind: 'pick_card',
        targetCardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI,
      };
    }
    if (pk === PK.PENDING_SKILL) {
      if (hasCard(CommonProto.CardId.CARD_WOYAO_CHONGKAI) && self.ap >= 2) {
        return {
          roundLabel: '第 1 轮 · 施放雀卡',
          coachText: '点击右下角备用区的【我要重开】，勾选 一万、四万、七万 换三张新牌！',
          actionKind: 'cast_reserve_card',
          targetCardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI,
          targetPayTileIds: [0, 12, 24],
        };
      }
      return {
        roundLabel: '第 1 轮 · 进入摸牌',
        coachText: '换牌成功！手牌已接近条子清一色，点击【结束技能阶段】去摸牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        roundLabel: '第 1 轮 · 咯哒冲锋鸡',
        coachText: '摸到幺鸡触发【生蛋】回 1 AP！现在打出最右侧【一条】体验【冲锋鸡】全场爆伤！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(75) ? 75 : undefined,
        targetTileKind: 18,
      };
    }
  }

  // ---------------- R2 (discards = 1) ----------------
  if (discards === 1) {
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        roundLabel: '第 2 轮 · 积蓄 AP',
        coachText: '本轮先保留 AP 节奏，点击右上【跳过抽卡】直接进入下一阶段。',
        actionKind: 'skip_draw_card',
      };
    }
    if (pk === PK.PENDING_SKILL) {
      return {
        roundLabel: '第 2 轮 · 进入摸牌',
        coachText: '点击【结束技能阶段】摸入新牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        roundLabel: '第 2 轮 · 整理听牌',
        coachText: '打出孤张【西】，让条子牌型进一步成型！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(116) ? 116 : undefined,
        targetTileKind: 29,
      };
    }
  }

  // ---------------- R3 (discards = 2 -> 安全牌教学 & 切四条) ----------------
  if (discards === 2) {
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        roundLabel: '第 3 轮 · 备用雀卡',
        coachText: '点击收入【我要验牌】放入备用区。',
        actionKind: 'pick_card',
        targetCardId: CommonProto.CardId.CARD_WOYAO_YANPAI,
      };
    }
    if (pk === PK.PENDING_SKILL) {
      return {
        roundLabel: '第 3 轮 · 进入安全牌教学',
        coachText: '点击【结束技能阶段】进入摸牌与安全牌标记教学。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      if (pending.canSetSafeTiles && self.safeTileIds.length < 4) {
        return {
          roundLabel: '第 3 轮 · 安全牌教学',
          coachText: `请先点击手牌标记满 4 张安全牌（${self.safeTileIds.length}/4），保护关键牌不被对手偷换或验牌！`,
          actionKind: 'mark_safe_tiles',
        };
      }
      return {
        roundLabel: '第 3 轮 · 听牌切出',
        coachText: '安全牌已设满 4/4！现在切出【四条】进入听牌状态！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(85) ? 85 : undefined,
        targetTileKind: 21,
      };
    }
  }

  // ---------------- R3 后续响应 & R4 (discards = 3) ----------------
  if (discards === 3) {
    if (pk === PK.PENDING_TRIBUTE_OFFER) {
      return {
        roundLabel: '第 3 轮 · 上贡教学',
        coachText: '爱麻鹅 A 自摸了！请点击手牌中的【红中】作为上贡牌交出。',
        actionKind: 'tribute_offer',
        targetTileId: hasTile(124) ? 124 : undefined,
        targetTileKind: 31,
      };
    }
    if (pk === PK.PENDING_HERO_SKILL_WINDOW) {
      const hasEastJi = stateSync.specialTiles.some(
        (mk) =>
          mk.markType === CommonProto.SpecialMarkType.MARK_JI &&
          mk.kindIndex === 27 &&
          (mk.applySeats.length === 0 || mk.applySeats.includes(self.seat)),
      );
      if (!hasEastJi && self.ap >= 1) {
        return {
          roundLabel: '第 3 轮 · 咯哒翻鸡',
          coachText: '对手和牌后触发窗口！点击发动咯哒技能【翻鸡】，追加全场鸡牌增伤！',
          actionKind: 'hero_skill_activate',
        };
      }
      return {
        roundLabel: '第 3 轮 · 保留 AP',
        coachText: '爱麻鹅 C 已被淘汰！本次点击【跳过】保留 AP 供下轮防御使用。',
        actionKind: 'hero_skill_skip',
      };
    }
    if (pk === PK.PENDING_RESPOND_MELD && pending.meldOptions?.canRon) {
      return {
        roundLabel: '第 3 轮 · 荣和淘汰',
        coachText: '爱麻鹅 C 点炮啦！立刻点击【荣和】一举淘汰爱麻鹅 C！',
        actionKind: 'respond_ron',
      };
    }
    if (pk === PK.PENDING_TRIBUTE_DECIDE) {
      return {
        roundLabel: '第 3 轮 · 接受上贡换牌',
        coachText: '选中爱麻鹅 C 上贡的【一条】与自己的【红中】，点击【确认交换】凑齐清一色！',
        actionKind: 'tribute_decide_swap',
        targetOfferTileId: 74,
        targetSwapOutTileId: hasTile(125) ? 125 : hasTile(124) ? 124 : undefined,
      };
    }

    // 进入 R4
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        roundLabel: '第 4 轮 · 备战防御卡',
        coachText: '点击收入防御神卡【早有防备】（金身免伤），下回合用来挡下爱麻鹅 A 的荣和！',
        actionKind: 'pick_card',
        targetCardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI,
      };
    }
    if (pk === PK.PENDING_SKILL) {
      return {
        roundLabel: '第 4 轮 · 进入摸牌',
        coachText: '先将【早有防备】留到下回合发动，点击【结束技能阶段】摸牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      if (melds === 0 && (pending.selfKanOptions?.length ?? 0) > 0) {
        return {
          roundLabel: '第 4 轮 · 暗杠补牌',
          coachText: '摸到第四张八条！点击【暗杠 · 八条】杠尾补牌并提升和牌番数！',
          actionKind: 'self_kan',
        };
      }
      if (hasKind(31)) {
        return {
          roundLabel: '第 4 轮 · 听牌五条',
          coachText: '暗杠补牌完成！切出最后一张孤张【红中】，全条子清一色正式听牌！',
          actionKind: 'discard_tile',
          targetTileId: hasTile(124) ? 124 : hasTile(125) ? 125 : undefined,
          targetTileKind: 31,
        };
      }
    }
  }

  // ---------------- R5 (discards = 4) ----------------
  if (discards === 4) {
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        roundLabel: '第 5 轮 · 准备金身',
        coachText: '备用区已有【早有防备】，点击【跳过抽卡】直接进入技能阶段！',
        actionKind: 'skip_draw_card',
      };
    }
    if (pk === PK.PENDING_SKILL) {
      if (hasCard(CommonProto.CardId.CARD_ZAOYOU_FANGBEI) && self.ap >= 1) {
        return {
          roundLabel: '第 5 轮 · 施放早有防备',
          coachText: '爱麻鹅 A 已听牌！点击备用区的【早有防备】并指定【爱麻鹅 A】开启金身免伤！',
          actionKind: 'cast_reserve_card',
          targetCardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI,
          targetSeat: 1,
        };
      }
      return {
        roundLabel: '第 5 轮 · 进入摸牌',
        coachText: '金身护体已生效！点击【结束技能阶段】去摸牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        roundLabel: '第 5 轮 · 金身抗荣和',
        coachText: '放心切出刚摸入的【九条】，看看金身如何零伤化解爱麻鹅 A 的荣和！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(106) ? 106 : undefined,
        targetTileKind: 26,
      };
    }
  }

  // ---------------- R5 上贡 & R6 决胜自摸 (discards >= 5) ----------------
  if (discards >= 5) {
    if (pk === PK.PENDING_TRIBUTE_OFFER) {
      return {
        roundLabel: '第 5 轮 · 上贡七条',
        coachText: '金身完美挡下伤害！点击交出【七条】完成上贡，下回合迎来清一色大结局！',
        actionKind: 'tribute_offer',
        targetTileId: hasTile(96) ? 96 : undefined,
        targetTileKind: 24,
      };
    }
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        roundLabel: '第 6 轮 · 决胜回合',
        coachText: '最后一轮决胜时刻！点击【跳过抽卡】直接摸牌！',
        actionKind: 'skip_draw_card',
      };
    }
    if (pk === PK.PENDING_SKILL) {
      return {
        roundLabel: '第 6 轮 · 命运一摸',
        coachText: '点击【结束技能阶段】，迎接清一色绝杀自摸！',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DRAW_TILE) {
      return {
        roundLabel: '第 6 轮 · 清一色双杀',
        coachText: '五条到手！点击【自摸】发动清一色门清自摸一举双杀夺冠！',
        actionKind: 'declare_tsumo',
      };
    }
  }

  return null;
}

export function isTargetTile(tile: CommonProto.Tile, guide: TutorialStepGuide | null): boolean {
  if (!guide) return false;
  if (guide.targetTileId !== undefined) return tile.tileId === guide.targetTileId;
  if (guide.targetTileKind !== undefined) return tileKindFromId(tile.tileId) === guide.targetTileKind;
  return false;
}
