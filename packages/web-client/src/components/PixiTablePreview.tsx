import { useEffect, useRef, useState } from 'react';
import { Application, Assets, Container, Graphics, Sprite, Text } from 'pixi.js';

const SAMPLE_HAND = [
  '一万', '二万', '三万',
  '二条', '三条', '四条',
  '五条', '六条', '七条',
  '八条', '八条', '八条',
  '一条', '中',
];

const SAMPLE_RIVER = ['东', '南', '西', '北', '九万', '一筒', '九筒', '白', '发'];

export function PixiTablePreview() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [safeIndices, setSafeIndices] = useState<number[]>([0, 1]);
  const [rendererType, setRendererType] = useState<string>('initializing...');

  const safeSetRef = useRef(new Set(safeIndices));
  const selectedRef = useRef<number | null>(selectedIndex);
  const syncVisualRef = useRef<(() => void) | null>(null);
  safeSetRef.current = new Set(safeIndices);
  selectedRef.current = selectedIndex;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    const app = new Application();
    const tileContainers: Array<{ box: Container; safeBadge: Graphics; baseY: number }> = [];

    const syncVisualState = () => {
      tileContainers.forEach((item, idx) => {
        const isSel = selectedRef.current === idx;
        item.box.y = isSel ? item.baseY - 14 : item.baseY;
        item.safeBadge.visible = safeSetRef.current.has(idx);
      });
    };

    syncVisualRef.current = syncVisualState;

    const run = async () => {
      const width = 920;
      const height = 460;
      await app.init({
        width,
        height,
        backgroundColor: 0x071f19,
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
      });

      if (disposed) {
        app.destroy(true);
        return;
      }

      app.canvas.style.width = '100%';
      app.canvas.style.height = 'auto';
      app.canvas.style.display = 'block';
      app.canvas.oncontextmenu = (e) => e.preventDefault();
      host.innerHTML = '';
      host.appendChild(app.canvas);

      setRendererType(app.renderer.type === 1 ? 'WebGL2' : app.renderer.type === 2 ? 'WebGPU' : 'Canvas');

      // 1. 2.5D 梯形牌桌底面
      const table = new Graphics();
      table
        .poly([120, 28, width - 120, 28, width - 36, height - 115, 36, height - 115])
        .fill({ color: 0x0f4737 })
        .stroke({ color: 0xd9a441, width: 3, alpha: 0.75 });
      table
        .poly([150, 48, width - 150, 48, width - 70, height - 135, 70, height - 135])
        .stroke({ color: 0x34d399, width: 1, alpha: 0.25 });
      app.stage.addChild(table);

      // 2. 中宫风盘
      const center = new Graphics();
      center
        .roundRect(width / 2 - 74, 130, 148, 86, 12)
        .fill({ color: 0x06251d, alpha: 0.92 })
        .stroke({ color: 0xd9a441, width: 2, alpha: 0.85 });
      app.stage.addChild(center);

      const windText = new Text({
        text: '东 1 局\n余牌 84 · 2.5D',
        style: {
          fill: 0xfde68a,
          fontSize: 16,
          fontWeight: '600',
          align: 'center',
          lineHeight: 24,
        },
      });
      windText.anchor.set(0.5);
      windText.position.set(width / 2, 173);
      app.stage.addChild(windText);

      // 预加载当前用到的 WebP 牌面贴图
      const uniqueNames = Array.from(new Set([...SAMPLE_HAND, ...SAMPLE_RIVER]));
      const textures = new Map<string, Awaited<ReturnType<typeof Assets.load>>>();
      await Promise.all(
        uniqueNames.map(async (name) => {
          const url = encodeURI(`/assets/tiles/${name}.webp`);
          try {
            const tex = await Assets.load(url);
            textures.set(name, tex);
          } catch {
            // 若资源尚未运行 convert:assets，降级为纯矢量牌面
          }
        }),
      );
      if (disposed) return;

      // 3. 2.5D 弃牌河示例
      const riverStartX = width / 2 - (SAMPLE_RIVER.length * 42) / 2;
      SAMPLE_RIVER.forEach((name, i) => {
        const card = new Container();
        card.position.set(riverStartX + i * 42, 236);

        const base = new Graphics();
        base
          .roundRect(0, 4, 36, 48, 5)
          .fill({ color: 0x0b2e24 })
          .roundRect(0, 0, 36, 46, 5)
          .fill({ color: 0xf8fafc })
          .stroke({ color: 0x94a3b8, width: 1 });
        card.addChild(base);

        const tex = textures.get(name);
        if (tex) {
          const sp = new Sprite(tex);
          sp.width = 34;
          sp.height = 44;
          sp.position.set(1, 1);
          card.addChild(sp);
        }
        app.stage.addChild(card);
      });

      // 4. 己方 14 张 2.5D 手牌（最后 1 张留摸牌间隙，支持左键选中 + 右键设安全牌）
      const tileW = 54;
      const tileH = 74;
      const gap = 3;
      const drawnGap = 16;
      const totalHandW = SAMPLE_HAND.length * (tileW + gap) + drawnGap;
      const startX = (width - totalHandW) / 2;
      const baseY = height - 92;

      SAMPLE_HAND.forEach((name, idx) => {
        const box = new Container();
        const extraX = idx === SAMPLE_HAND.length - 1 ? drawnGap : 0;
        box.position.set(startX + idx * (tileW + gap) + extraX, baseY);
        box.eventMode = 'static';
        box.cursor = 'pointer';

        // 2.5D 牌身厚度与阴影
        const body = new Graphics();
        body
          .roundRect(0, 6, tileW, tileH, 7)
          .fill({ color: 0x052e22, alpha: 0.7 })
          .roundRect(0, 0, tileW, tileH, 7)
          .fill({ color: 0xfffdf7 })
          .stroke({ color: 0xcbd5e1, width: 1.5 });
        box.addChild(body);

        const tex = textures.get(name);
        if (tex) {
          const sp = new Sprite(tex);
          sp.width = tileW - 4;
          sp.height = tileH - 4;
          sp.position.set(2, 2);
          box.addChild(sp);
        } else {
          const fallback = new Text({ text: name, style: { fill: 0x0f172a, fontSize: 16 } });
          fallback.anchor.set(0.5);
          fallback.position.set(tileW / 2, tileH / 2);
          box.addChild(fallback);
        }

        // 安全牌金盾角标
        const safeBadge = new Graphics();
        safeBadge.circle(tileW - 9, 10, 7).fill({ color: 0xf59e0b }).stroke({ color: 0xffffff, width: 1.5 });
        safeBadge.visible = safeSetRef.current.has(idx);
        box.addChild(safeBadge);

        box.on('pointerover', () => {
          if (selectedRef.current !== idx) box.y = baseY - 8;
        });
        box.on('pointerout', () => {
          if (selectedRef.current !== idx) box.y = baseY;
        });
        box.on('pointerdown', (ev) => {
          if (ev.button === 2) {
            setSafeIndices((prev) => {
              if (prev.includes(idx)) return prev.filter((x) => x !== idx);
              if (prev.length >= 4) return prev;
              return [...prev, idx];
            });
          } else {
            setSelectedIndex((prev) => (prev === idx ? null : idx));
          }
        });

        tileContainers.push({ box, safeBadge, baseY });
        app.stage.addChild(box);
      });

      syncVisualState();
    };

    void run();

    return () => {
      disposed = true;
      syncVisualRef.current = null;
      try {
        app.destroy(true, { children: true });
      } catch {
        // ignore double destroy on rapid unmount
      }
    };
  }, []);

  // 同步 React 状态 -> Pixi 容器（无须重建画布）
  useEffect(() => {
    syncVisualRef.current?.();
  }, [selectedIndex, safeIndices]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-emerald-300">
            PixiJS v8 ({rendererType})
          </span>
          <span>左键点击抬起选牌 · 右键标记安全牌（上限 4 张）</span>
        </div>
        <div className="font-mono text-amber-300">
          选中: {selectedIndex !== null ? SAMPLE_HAND[selectedIndex] : '无'} | 安全牌 ({safeIndices.length}/4):{' '}
          {safeIndices.map((i) => SAMPLE_HAND[i]).join(', ') || '无'}
        </div>
      </div>

      <div
        ref={hostRef}
        className="overflow-hidden rounded-xl border border-emerald-500/30 bg-[#071f19] shadow-2xl"
      />
    </div>
  );
}
