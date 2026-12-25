import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  lookupGlossaryTerm,
  tokenizeGlossaryText,
  type GlossaryCategory,
  type GlossaryEntry,
} from '../data/glossary.js';

interface TooltipPayload {
  entry: GlossaryEntry;
  rect: DOMRect;
  anchor: HTMLElement;
}

interface GlossaryContextValue {
  show: (entry: GlossaryEntry, anchor: HTMLElement) => void;
  hide: (anchor?: HTMLElement) => void;
}

const GlossaryTooltipContext = createContext<GlossaryContextValue | null>(null);

const CATEGORY_BADGE_CLASS: Record<GlossaryCategory, string> = {
  基础牌理: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
  鸣牌与和牌: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
  学院机制: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  战斗状态: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
};

const DOTTED_TERM_BASE_CLASS =
  'border-b border-dashed border-amber-300/75 cursor-help hover:text-amber-200 hover:border-amber-200 transition-colors';

function clampTooltipPosition(
  anchorRect: DOMRect,
  tipWidth: number,
  tipHeight: number,
): { left: number; top: number } {
  const pad = 12;
  const gap = 8;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

  let left = anchorRect.left + anchorRect.width / 2 - tipWidth / 2;
  left = Math.max(pad, Math.min(vw - tipWidth - pad, left));

  const aboveTop = anchorRect.top - tipHeight - gap;
  const belowTop = anchorRect.bottom + gap;
  let top = aboveTop >= pad ? aboveTop : belowTop;
  if (top + tipHeight > vh - pad) {
    top = Math.max(pad, vh - tipHeight - pad);
  }
  return { left, top };
}

/**
 * 全局飞书式术语悬浮词典容器：
 * 整站仅维护一个共享 floating portal 浮层，自动避让视口边缘，
 * 滚动、点击、失焦、按 Escape 或鼠标移出时立即隐藏。
 */
export function GlobalGlossaryProvider({ children }: { children: ReactNode }) {
  const [tooltip, setTooltip] = useState<TooltipPayload | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: -9999, top: -9999 });

  const show = useCallback((entry: GlossaryEntry, anchor: HTMLElement) => {
    const rect = anchor.getBoundingClientRect();
    setTooltip({ entry, rect, anchor });
  }, []);

  const hide = useCallback((anchor?: HTMLElement) => {
    setTooltip((cur) => {
      if (!cur) return null;
      if (anchor && cur.anchor !== anchor) return cur;
      return null;
    });
  }, []);

  useLayoutEffect(() => {
    if (!tooltip) return;
    const el = tipRef.current;
    const w = el ? el.offsetWidth : 280;
    const h = el ? el.offsetHeight : 104;
    setCoords(clampTooltipPosition(tooltip.rect, w, h));
  }, [tooltip]);

  useEffect(() => {
    if (!tooltip) return;
    const dismiss = () => setTooltip(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('scroll', dismiss, { capture: true, passive: true });
    window.addEventListener('resize', dismiss);
    window.addEventListener('mousedown', dismiss, { capture: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', dismiss, { capture: true });
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('mousedown', dismiss, { capture: true });
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [tooltip]);

  const ctxValue = useMemo<GlossaryContextValue>(() => ({ show, hide }), [show, hide]);

  const portalNode =
    tooltip && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
            className="pointer-events-none fixed z-[130] w-[288px] max-w-[90vw] rounded-xl border border-amber-300/60 bg-[#0d0a0d]/95 p-3 text-left shadow-[0_14px_36px_rgba(0,0,0,0.9)] backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-black text-amber-200">{tooltip.entry.term}</span>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none ${CATEGORY_BADGE_CLASS[tooltip.entry.category]}`}
              >
                {tooltip.entry.category}
              </span>
            </div>
            <p className="mt-1.5 text-xs font-medium leading-relaxed text-slate-100">
              {tooltip.entry.brief}
            </p>
            {tooltip.entry.detail && (
              <p className="mt-1 border-t border-white/10 pt-1 text-[11px] leading-relaxed text-slate-300">
                {tooltip.entry.detail}
              </p>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <GlossaryTooltipContext.Provider value={ctxValue}>
      {children}
      {portalNode}
    </GlossaryTooltipContext.Provider>
  );
}

function InteractiveGlossarySpan({
  entry,
  className = '',
  children,
}: {
  entry: GlossaryEntry;
  className?: string;
  children: ReactNode;
}) {
  const ctx = useContext(GlossaryTooltipContext);
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = spanRef.current;
    return () => {
      if (el) ctx?.hide(el);
    };
  }, [ctx]);

  return (
    <span
      ref={spanRef}
      tabIndex={ctx ? 0 : undefined}
      onMouseEnter={ctx ? (e) => ctx.show(entry, e.currentTarget) : undefined}
      onMouseLeave={ctx ? (e) => ctx.hide(e.currentTarget) : undefined}
      onFocus={ctx ? (e) => ctx.show(entry, e.currentTarget) : undefined}
      onBlur={ctx ? (e) => ctx.hide(e.currentTarget) : undefined}
      className={className ? `${DOTTED_TERM_BASE_CLASS} ${className}` : DOTTED_TERM_BASE_CLASS}
    >
      {children}
    </span>
  );
}

export interface GlossaryTextProps {
  text: string;
  className?: string;
  excludeTerms?: string[];
}

export function GlossaryText({ text, className, excludeTerms }: GlossaryTextProps) {
  const excludeKey = excludeTerms ? excludeTerms.join('\u0000') : '';
  const tokens = useMemo(
    () =>
      tokenizeGlossaryText(
        text,
        excludeKey ? { excludeTerms: excludeKey.split('\u0000') } : undefined,
      ),
    [text, excludeKey],
  );

  const rendered = tokens.map((tok, idx) =>
    tok.entry ? (
      <InteractiveGlossarySpan key={`${tok.entry.id}-${idx}`} entry={tok.entry}>
        {tok.text}
      </InteractiveGlossarySpan>
    ) : (
      tok.text
    ),
  );

  if (className) {
    return <span className={className}>{rendered}</span>;
  }
  return <>{rendered}</>;
}

export interface GlossaryTermProps {
  term: string;
  children?: ReactNode;
  className?: string;
}

export function GlossaryTerm({ term, children, className }: GlossaryTermProps) {
  const entry = lookupGlossaryTerm(term);
  const content = children ?? term;
  if (!entry) {
    return className ? <span className={className}>{content}</span> : <>{content}</>;
  }
  return (
    <InteractiveGlossarySpan entry={entry} className={className}>
      {content}
    </InteractiveGlossarySpan>
  );
}
