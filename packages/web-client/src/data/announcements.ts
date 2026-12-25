export interface AnnouncementRelease {
  version: string;
  date: string;
  title: string;
  badge?: string;
  summary: string;
  highlights: readonly string[];
}

export const ANNOUNCEMENT_RELEASES: readonly AnnouncementRelease[] = [
  {
    version: 'v0.7.0',
    date: '2026-12-26',
    title: '个人主页、自定义头像与入学引导焕新',
    badge: '最新',
    summary: '个人战绩档案、术语词典与全新学院入学指引全面上线，开局体验更清晰顺滑！',
    highlights: [
      '全新「个人主页」与自定义头像系统：可查看段位战绩、近局胜率、惯用伙伴与历史大牌记录；初始开放 12 款可选头像，随对局成长陆续解锁更多头像并带新解锁红点提示。',
      '全新「学院入学剧情」与新手实战升级：新增漫画式入学指南与实景牌桌演示，新手对局同步接入右下角「雀卡商店」并强化逐步防误触保护，体验更流畅。',
      '全站「专业术语悬停词典」与详尽「战斗规则手册」上线：番种、雀卡、状态与核心规则随手可查，悬停即可查看释义。',
      '账号密码安全升级与局内视觉细节打磨：优化牌桌中央指南针透视、结算副露与手牌对齐整理、高伤奥义全屏演出与友人赛入口视觉。',
    ],
  },
  {
    version: 'v0.6.5',
    date: '2026-12-24',
    title: '好友系统与友人赛正式开放',
    summary: '学院社交与自定义开黑全面上线，邀上伙伴随时开桌！',
    highlights: [
      '开放「好友」系统：支持通过 6 位纯数字学籍 UID 添加好友，收到好友申请时大厅入口会亮起醒目提示。',
      '开放「友人赛」房间：支持 6 位房间号建房与入房、一键邀请在线好友（非对局状态自动弹出邀请通知），空位可由学院陪练自动补齐开战。',
      '大厅右上角新增当前在线人数显示；取消昵称后的 # 编号，个人学籍 UID 支持一键复制（早期注册玩家可获 001001~001100 纪念靓号）。',
      '优化「定缺」与「验牌」遮罩视野：操作时不再遮挡底部手牌，定缺按钮同步标出各花色当前张数与推荐项。',
      '统一界面白色描边与弹窗遮罩透明度，整体观感更利落通透。',
    ],
  },
  {
    version: 'v0.6.4',
    date: '2026-12-24',
    title: '出战角色预选、角色物语与快捷技能交互',
    summary: '段位赛选人流程升级，四位伙伴的世界观故事正式收录图鉴。',
    highlights: [
      '新增段位赛「出战角色预选」界面，开战前可直观查看角色定位、难度与技能并锁定出战；主页底部更清爽，看板娘可在「伙伴档案」中自由切换。',
      '「伙伴档案」新增四位学院伙伴的架空角色物语与出身地介绍。',
      '对局中雀灵（AP）不足以发动任意卡牌或技能时，自动弹出提示并跳过技能阶段进入摸牌；英雄主动技按钮统一收口至右下角与吃/碰/杠同区呈现。',
    ],
  },
  {
    version: 'v0.6.2',
    date: '2026-12-24',
    title: '立体翡翠牌桌与温润手牌焕新',
    summary: '雀桌光影、手牌雕刻质感与角色视觉系统全面打磨升级。',
    highlights: [
      '全面升级立体实木翡翠牌桌与立体麻将牌，手牌刻字与牌身光影融为一体，对手立牌呈现清晰玉绿牌背。',
      '焕新登录页、匹配集结页、角色头像框与 12 枚英雄技能徽章，技能立绘切入更干脆利落。',
    ],
  },
  {
    version: 'v0.4.0',
    date: '2026-12-23',
    title: '常驻雀卡商店与 75 血量血战规则',
    summary: '正式局选卡节奏更自由，对局氛围与结算演出全面进化。',
    highlights: [
      '正式局「雀卡商店」常驻右下角，支持在对手回合随时开关、拖拽直接收入或替换备用卡，并附带 5 秒限时撤回与拖回反悔机制。',
      '统一 75 点血量规则，新增学院部室牌桌氛围与高伤大招全屏演出。',
    ],
  },
];

export const LATEST_ANNOUNCEMENT: AnnouncementRelease = ANNOUNCEMENT_RELEASES[0]!;
export const LATEST_ANNOUNCEMENT_VERSION: string = LATEST_ANNOUNCEMENT.version;
export const ANNOUNCEMENT_SEEN_KEY = 'mahjong_web_seen_announcement_ver_v1';

export function getSeenAnnouncementVersion(
  storage?: Pick<Storage, 'getItem'> | null,
): string | null {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return null;
  try {
    const val = target.getItem(ANNOUNCEMENT_SEEN_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function hasUnreadAnnouncement(
  storage?: Pick<Storage, 'getItem'> | null,
): boolean {
  return getSeenAnnouncementVersion(storage) !== LATEST_ANNOUNCEMENT_VERSION;
}

export function markAnnouncementSeen(
  version: string = LATEST_ANNOUNCEMENT_VERSION,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  if (!version.trim()) return;
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return;
  try {
    target.setItem(ANNOUNCEMENT_SEEN_KEY, version.trim());
  } catch {
    // ignore storage quota errors
  }
}
