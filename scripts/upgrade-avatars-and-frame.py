#!/usr/bin/env python3
"""
统一升级 5 名英雄头像背景 + 重绘锋锐精良的 P5R × 方案 A 立体头像框：
- 头像（保留 100% 原角色面部与画风，仅抠出单调灰黑 #1c2128 平底并合成为学院主题 P5R 半调聚光背景）
- avatar-frame.webp (320x320 RGBA): 剔除旧版手绘锯齿白底框，重绘黑曜漆器 + 复古拉丝黄铜 + 猩红斜角卡扣框，
  提供宽敞透明内框（约 76% x 76%）与底部利落斜切名牌飘带
"""

from collections import deque
from pathlib import Path
import shutil
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

AVATAR_DIR = Path("/Users/fanhongrui/Projects/MahjongHero-Web/packages/web-client/public/assets/characters/avatar")
FRAME_PATH = Path("/Users/fanhongrui/Projects/MahjongHero-Web/packages/web-client/public/assets/ui/battle/avatar-frame.webp")
BACKUP_DIR = Path("/tmp/mh-avatar-backup")
BACKUP_DIR.mkdir(parents=True, exist_ok=True)


HERO_PALETTES = {
    "txxiaoyao.webp": {
        "bg_top": (132, 24, 34),
        "bg_bot": (32, 10, 16),
        "glow": (244, 63, 94),
        "ray": (251, 146, 60),
    },
    "txxijin.webp": {
        "bg_top": (20, 58, 118),
        "bg_bot": (10, 18, 38),
        "glow": (56, 189, 248),
        "ray": (251, 191, 36),
    },
    "txgeda.webp": {
        "bg_top": (146, 78, 18),
        "bg_bot": (32, 18, 8),
        "glow": (251, 191, 36),
        "ray": (225, 29, 72),
    },
    "txling.webp": {
        "bg_top": (18, 92, 74),
        "bg_bot": (9, 24, 22),
        "glow": (52, 211, 153),
        "ray": (167, 243, 208),
    },
    "txaimae.webp": {
        "bg_top": (76, 44, 126),
        "bg_bot": (18, 12, 34),
        "glow": (167, 139, 250),
        "ray": (251, 191, 36),
    },
}


def build_p5_studio_bg(size: int, palette: dict) -> Image.Image:
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    u = xx / size
    v = yy / size

    top = np.array(palette["bg_top"], dtype=np.float32)
    bot = np.array(palette["bg_bot"], dtype=np.float32)
    glow = np.array(palette["glow"], dtype=np.float32)
    ray = np.array(palette["ray"], dtype=np.float32)

    # 对角线明暗渐变
    t = np.clip(0.55 * v + 0.45 * (1.0 - u), 0.0, 1.0)[..., None]
    bg = top * (1.0 - t) + bot * t

    # 人物后方柔和聚光灯晕
    dist = np.sqrt((u - 0.50) ** 2 + (v - 0.44) ** 2)
    spot = np.exp(-dist * dist * 5.2)[..., None] * 0.45
    bg = bg + glow * spot

    # 倾斜漫画速度线条
    diag = (u * 0.78 + v * 0.62)
    stripe_mask = ((np.sin(diag * 44.0) > 0.78) & (u > 0.05) & (v < 0.92)).astype(np.float32)[..., None]
    bg = bg * (1.0 - stripe_mask * 0.14) + ray * (stripe_mask * 0.14)

    # P5 风格微弱半调圆点（主要落在角落边缘）
    cell = 10.0
    cx = (xx % cell) - cell * 0.5
    cy = (yy % cell) - cell * 0.5
    dot_r = np.sqrt(cx * cx + cy * cy)
    edge_strength = np.clip((dist - 0.25) / 0.55, 0.0, 1.0)
    dot_mask = (dot_r < (1.2 + 1.8 * edge_strength)).astype(np.float32)[..., None]
    bg = bg * (1.0 - dot_mask * 0.18 * edge_strength[..., None]) + np.array([12, 8, 12], dtype=np.float32) * (
        dot_mask * 0.18 * edge_strength[..., None]
    )

    # 四角轻柔暗角
    vignette = np.clip(1.0 - 0.36 * (dist / 0.78) ** 2, 0.60, 1.0)[..., None]
    bg = np.clip(bg * vignette, 0, 255).astype(np.uint8)
    return Image.fromarray(bg, mode="RGB").convert("RGBA")


def upgrade_avatar(filename: str, palette: dict) -> None:
    orig_backup = BACKUP_DIR / filename
    src_path = AVATAR_DIR / filename
    if not orig_backup.exists():
        shutil.copy2(src_path, orig_backup)

    im = Image.open(orig_backup).convert("RGBA")
    w, h = im.size
    arr = np.array(im, dtype=np.int16)

    # 汐金深蓝黑发与背景相近，使用更紧致色差阈值保护发丝
    is_xijin = filename == "txxijin.webp"
    max_tol = 7 if is_xijin else 18
    sum_tol = 13 if is_xijin else 38
    bg_ref = np.array([28, 32, 37] if is_xijin else [29, 34, 41], dtype=np.int16)

    visited = np.zeros((h, w), dtype=bool)
    bg_mask = np.zeros((h, w), dtype=bool)
    q = deque()

    def is_bg_pixel(y: int, x: int) -> bool:
        d = np.abs(arr[y, x, :3] - bg_ref)
        return bool(np.max(d) <= max_tol and np.sum(d) <= sum_tol)

    for x in range(w):
        for y in (0, h - 1):
            if not visited[y, x] and is_bg_pixel(y, x):
                visited[y, x] = True
                bg_mask[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y, x] and is_bg_pixel(y, x):
                visited[y, x] = True
                bg_mask[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx]:
                if is_bg_pixel(ny, nx):
                    visited[ny, nx] = True
                    bg_mask[ny, nx] = True
                    q.append((ny, nx))

    fg_alpha = (~bg_mask).astype(np.float32) * 255.0
    alpha_img = Image.fromarray(fg_alpha.astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=0.85))
    fg_layer = im.copy()
    fg_layer.putalpha(alpha_img)
    fg_layer = ImageEnhance.Contrast(fg_layer).enhance(1.04)

    studio_bg = build_p5_studio_bg(w, palette)
    composed = Image.alpha_composite(studio_bg, fg_layer)
    composed.save(src_path, "WEBP", quality=92, method=6)
    bg_pct = 100.0 * float(np.mean(bg_mask))
    print(f"  [Avatar] {filename}: replaced {bg_pct:.1f}% flat bg -> P5R studio backdrop")


def render_sculpted_avatar_frame() -> None:
    if not (BACKUP_DIR / "avatar-frame.webp").exists():
        shutil.copy2(FRAME_PATH, BACKUP_DIR / "avatar-frame.webp")

    # 2x 超采样 640x640 绘制 razor-sharp 黑曜漆器 + 复古拉丝黄铜 + 猩红斜角头像框
    S = 640
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # 宽敞内框切角矩形（x: 56..584, y: 34..520 -> 528x486，占画面约 82% x 76%）
    cham = 34
    outer_pts = [
        (36 + cham, 14),
        (S - 36, 14),
        (S - 36, 540 - cham),
        (S - 36 - cham, 540),
        (36, 540),
        (36, 14 + cham),
    ]
    inner_pts = [
        (58 + 20, 36),
        (S - 58, 36),
        (S - 58, 518 - 20),
        (S - 58 - 20, 518),
        (58, 518),
        (58, 36 + 20),
    ]

    # 1. 硬漫画投影
    sh_pts = [(x + 8, y + 10) for (x, y) in outer_pts]
    d.polygon(sh_pts, fill=(0, 0, 0, 175))

    # 2. 猩红 P5R 偏移撞色背板（左上与右下探出锋利视觉层次）
    red_pts = [(x - 7, y - 5) for (x, y) in outer_pts[:3]] + [(x + 7, y + 5) for (x, y) in outer_pts[3:]]
    d.polygon(red_pts, fill=(225, 29, 72, 235))

    # 3. 外层黑曜漆器主体边框
    d.polygon(outer_pts, fill=(20, 14, 16, 255))

    # 4. 复古拉丝黄铜外描边
    d.polygon(outer_pts, outline=(218, 172, 92, 255), width=7)

    # 5. 内圈纤细金高光线
    d.polygon(inner_pts, outline=(255, 232, 172, 220), width=3)

    # 6. 四角雕塑感金属卡扣（强化方案 A 精致工艺）
    # 左上红金斜切角标
    d.polygon([(28, 62), (76, 8), (112, 8), (28, 102)], fill=(225, 29, 72, 255), outline=(255, 238, 195, 230))
    # 右上拉丝黄铜铆钉角
    d.polygon([(S - 96, 8), (S - 28, 8), (S - 28, 68), (S - 44, 68), (S - 44, 24), (S - 96, 24)], fill=(238, 196, 114, 255))
    # 右下暗红斜切饰片
    d.polygon([(S - 30, 480), (S - 84, 548), (S - 116, 548), (S - 30, 444)], fill=(190, 24, 56, 255))

    # 7. 挖空中央透明肖像窗口（让角色高清立绘清晰透出！）
    punch = Image.new("L", (S, S), 255)
    pd = ImageDraw.Draw(punch)
    pd.polygon(inner_pts, fill=0)
    alpha = np.array(im.split()[3], dtype=np.uint8)
    punch_arr = np.array(punch, dtype=np.uint8)
    im.putalpha(Image.fromarray(np.minimum(alpha, punch_arr), mode="L"))

    # 8. 底部锋利斜切黑曜金边名牌飘带（与下方角色名字精准对应）
    ribbon_sh = [(74, 520), (582, 502), (558, 608), (50, 622)]
    ribbon_outer = [(64, 512), (576, 492), (550, 596), (38, 614)]
    ribbon_inner = [(74, 522), (562, 503), (540, 586), (52, 602)]
    d = ImageDraw.Draw(im)
    d.polygon(ribbon_sh, fill=(0, 0, 0, 190))
    d.polygon(ribbon_outer, fill=(225, 29, 72, 255), outline=(255, 240, 200, 245))
    d.polygon(ribbon_inner, fill=(18, 12, 14, 255), outline=(218, 172, 92, 255))
    # 左侧金色竖 accent
    d.polygon([(66, 524), (86, 522), (66, 600), (48, 602)], fill=(238, 194, 108, 255))

    final = im.resize((320, 320), resample=Image.Resampling.LANCZOS)
    final.save(FRAME_PATH, "WEBP", quality=93, method=6)
    print(f"  [Frame] avatar-frame.webp: {FRAME_PATH.stat().st_size} bytes, size={final.size}")


def main():
    for fname, pal in HERO_PALETTES.items():
        upgrade_avatar(fname, pal)
    render_sculpted_avatar_frame()


if __name__ == "__main__":
    main()
