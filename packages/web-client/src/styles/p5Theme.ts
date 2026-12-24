/**
 * Persona 5 Royal (P5R) 统一视觉令牌
 * 用于登录、加载、段位匹配、备战集结及大厅功能弹窗，打造高对比红/黑/白锋锐漫画感。
 * 所有 Tailwind 透明度后缀严格使用 5 的倍数。
 */

export const P5_PANEL_FRAME =
  'border-2 border-white/90 bg-[#0d0a0d]/95 text-white shadow-[10px_10px_0_rgba(0,0,0,0.92),0_0_36px_rgba(225,29,72,0.28)] backdrop-blur-xl';

export const P5_HEADER_STRIP =
  'p5-halftone-crimson border-b-2 border-white/85 bg-gradient-to-r from-[#b91c1c] via-[#9f1239] to-[#110c11]';

export const P5_PRIMARY_CTA =
  'border-2 border-white bg-gradient-to-r from-[#dc2626] via-[#e11d48] to-[#f59e0b] text-white font-black tracking-wide shadow-[5px_5px_0_rgba(0,0,0,0.95)] transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45';

export const P5_SECONDARY_CTA =
  'border-2 border-white/85 bg-[#120d12] text-white font-black tracking-wide shadow-[4px_4px_0_rgba(225,29,72,0.85)] transition hover:-translate-y-0.5 hover:bg-white hover:text-[#120d12] active:translate-y-0';

export const MENU_SCRIM_MODAL =
  'absolute inset-0 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm';

/** @deprecated 切边 clipPath 会裁断 CSS border-2；请改用 skewX + border-2 + overflow-hidden */
export const P5_CLIP_RIBBON = 'polygon(0 0, 100% 0, 96% 100%, 2% 100%)';
/** @deprecated 切边 clipPath 会裁断 CSS border-2；请改用 skewX + border-2 + overflow-hidden */
export const P5_CLIP_CARD_SLANT = 'polygon(6% 0, 100% 0, 94% 100%, 0 100%)';
/** @deprecated 切边 clipPath 会裁断 CSS border-2；请改用 skewX + border-2 + overflow-hidden */
export const P5_CLIP_TAG = 'polygon(8% 0, 100% 0, 92% 100%, 0 100%)';
