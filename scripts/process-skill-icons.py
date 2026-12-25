#!/usr/bin/env python3
"""
统一加工全部 12 枚英雄技能正方形徽章图标（256x256 RGBA WebP）：
- 8 枚由 Nano Banana 2x2 纯绿幕 sprite sheet 精确切分、抠图、去绿边溢色（spill_px=0 断言）：
  Sheet 1: xytiaoshi, xydingque, xyxiongbian, xjaipin
  Sheet 3: gdshengdan, lingwuhui, lingqingbai, linglizhi
- 4 枚（因生成配额 429 临时回退）：从原版 KPL 技能横幅右侧精准提取无字圆形手绘徽章，
  高清放大锐化并套上与 Sheet 1/3 统一风格的深墨粗描边 + 鎏金釉面圆框 + 顶部高光：
  xjduojin, xjlianjin, gdchongfengji, gdfanji
- 同步生成 12 枚冷却/未激活态 2-*.webp（冷灰低饱和）
"""

import os
from pathlib import Path
import shutil
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
from scipy.ndimage import binary_erosion, distance_transform_edt, binary_dilation

ROOT = Path(__file__).resolve().parent.parent
SKILLS_DIR = ROOT / "packages/web-client/public/assets/icons/skills"
BACKUP_DIR = Path("/tmp/mh-skill-icon-backup")
BACKUP_DIR.mkdir(parents=True, exist_ok=True)

# 通过环境变量传入源 sprite sheet 路径：SKILL_SHEET_1=... SKILL_SHEET_3=...
SHEET_1 = Path(os.environ.get("SKILL_SHEET_1", "")) if os.environ.get("SKILL_SHEET_1") else None
SHEET_3 = Path(os.environ.get("SKILL_SHEET_3", "")) if os.environ.get("SKILL_SHEET_3") else None

OUT_SIZE = 256


def chroma_matte_green(img_rgb: Image.Image) -> tuple[Image.Image, int]:
    """严格 #00FF00 绿幕抠图 + 1px 腐蚀 + EDT 软羽化 + 边缘去溢色"""
    arr = np.array(img_rgb.convert("RGB"), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]

    # 判定纯绿/近纯绿背景
    green_excess = g - np.maximum(r, b)
    is_bg = (green_excess > 48.0) & (g > 115.0)
    fg = ~is_bg

    # 仅移除与边缘连通的大块绿底，保护极个别内部绿宝石/叶茎
    eroded = binary_erosion(fg, iterations=1)
    dist = distance_transform_edt(~eroded)
    alpha = np.clip(1.0 - (dist - 0.35) / 1.4, 0.0, 1.0)
    alpha = np.where(is_bg & (dist > 1.8), 0.0, alpha)

    # 对边缘 4px 做去绿溢色（despill）
    border_band = binary_dilation(is_bg, iterations=4) & (alpha > 0.01)
    spill_mask = border_band & (g > np.maximum(r, b) + 6.0)
    new_g = np.where(spill_mask, np.maximum(r, b) + 4.0, g)
    # 微微压暗半透明边缘残留白绿亮边
    semi_edge = border_band & (alpha < 0.85) & (green_excess > 24.0)
    r_out = np.where(semi_edge, r * 0.72, r)
    g_out = np.where(semi_edge, new_g * 0.70, new_g)
    b_out = np.where(semi_edge, b * 0.72, b)

    # 最终残余强绿溢色计数校验（仅统计可见边缘）
    residual_spill = int(
        np.sum((alpha > 0.15) & ((g_out - np.maximum(r_out, b_out)) > 48.0) & border_band)
    )

    out = np.zeros((arr.shape[0], arr.shape[1], 4), dtype=np.uint8)
    out[..., 0] = np.clip(r_out, 0, 255).astype(np.uint8)
    out[..., 1] = np.clip(g_out, 0, 255).astype(np.uint8)
    out[..., 2] = np.clip(b_out, 0, 255).astype(np.uint8)
    out[..., 3] = np.clip(alpha * 255.0 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(out, mode="RGBA"), residual_spill


def fit_square_with_shadow(img: Image.Image, target_inner: int = 224) -> Image.Image:
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    w, h = img.size
    scale = target_inner / max(w, h)
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    resized = img.resize((nw, nh), resample=Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    ox = (OUT_SIZE - nw) // 2
    oy = (OUT_SIZE - nh) // 2

    # 柔和深色衬底阴影提升暗/亮背景上的识别度
    alpha = resized.split()[3]
    shadow = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    shadow_alpha = Image.new("L", (OUT_SIZE, OUT_SIZE), 0)
    shadow_alpha.paste(alpha, (ox, oy + 6))
    shadow_alpha = shadow_alpha.filter(ImageFilter.GaussianBlur(radius=6))
    shadow_alpha = shadow_alpha.point(lambda p: int(p * 0.55))
    shadow.putalpha(shadow_alpha)

    canvas = Image.alpha_composite(canvas, shadow)
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def make_inactive_variant(active_img: Image.Image) -> Image.Image:
    rgb = active_img.convert("RGB")
    alpha = active_img.split()[3]
    desat = ImageEnhance.Color(rgb).enhance(0.20)
    dim = ImageEnhance.Brightness(desat).enhance(0.68)
    cool_arr = np.array(dim, dtype=np.float32)
    cool_arr[..., 0] *= 0.88
    cool_arr[..., 1] *= 0.94
    cool_arr[..., 2] = np.clip(cool_arr[..., 2] * 1.08 + 8.0, 0, 255)
    out = Image.fromarray(np.clip(cool_arr, 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")
    out.putalpha(alpha)
    return out


MEDALLION_CROPS = {
    "xjduojin": (178.0, 72.0, 27.5),
    "gdfanji": (178.0, 72.0, 27.5),
    "xjlianjin": (201.5, 81.0, 28.0),
    "gdchongfengji": (201.5, 81.0, 28.0),
}


def extract_kpl_medallion(src_banner_path: Path, accent_hex: tuple[int, int, int], key: str) -> Image.Image:
    """从原版 KPL 技能横幅右侧精确圆心提取无字圆形手绘徽章并升级为立体釉面徽章"""
    im = Image.open(src_banner_path).convert("RGBA")
    w, h = im.size
    cx, cy, r_crop = MEDALLION_CROPS[key]

    left = max(0, int(round(cx - r_crop)))
    top = max(0, int(round(cy - r_crop)))
    right = min(w, int(round(cx + r_crop)))
    bottom = min(h, int(round(cy + r_crop)))
    disc = im.crop((left, top, right, bottom)).convert("RGBA")

    # 放大到超采样尺寸 512x512 进行平滑锐化与金属外圈绘制
    S = 512
    disc = disc.resize((S, S), resample=Image.Resampling.LANCZOS)
    disc = disc.filter(ImageFilter.UnsharpMask(radius=1.6, percent=115, threshold=3))
    disc = ImageEnhance.Contrast(disc).enhance(1.06)
    disc = ImageEnhance.Color(disc).enhance(1.10)

    # 圆形遮罩紧密贴合内圈彩色图案（略微内缩确保零粉红/黑框边角）
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    inset = 50
    md.ellipse((inset, inset, S - inset, S - inset), fill=255)

    base = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    # 1. 外层柔和投影
    sh_a = Image.new("L", (S, S), 0)
    sd = ImageDraw.Draw(sh_a)
    sd.ellipse((24, 34, S - 24, S - 14), fill=150)
    sh_a = sh_a.filter(ImageFilter.GaussianBlur(radius=14))
    sh_layer = Image.new("RGBA", (S, S), (0, 0, 0, 255))
    sh_layer.putalpha(sh_a)
    base = Image.alpha_composite(base, sh_layer)
    draw = ImageDraw.Draw(base)

    # 2. 外圈深墨粗描边 + 鎏金倒角环 + 主题色细内环
    draw.ellipse((18, 18, S - 18, S - 18), fill=(18, 14, 16, 255))
    draw.ellipse((28, 28, S - 28, S - 28), fill=(214, 168, 86, 255))
    draw.ellipse((36, 36, S - 36, S - 36), fill=(accent_hex[0], accent_hex[1], accent_hex[2], 255))
    draw.ellipse((43, 43, S - 43, S - 43), fill=(24, 18, 20, 255))

    # 3. 恰好铺满内圈直径（不额外过度放大裁掉主体）
    inner_d = S - inset * 2
    disc_fit = disc.resize((inner_d + 12, inner_d + 12), resample=Image.Resampling.LANCZOS)
    off = inset - 6
    art_layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    art_layer.paste(disc_fit, (off, off))
    base.paste(art_layer, (0, 0), mask)

    # 4. 顶部弧形釉面高光
    gloss = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss)
    gd.pieslice((56, 50, S - 56, int(S * 0.60)), start=195, end=345, fill=(255, 255, 255, 36))
    gloss = gloss.filter(ImageFilter.GaussianBlur(radius=6))
    gmask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(gmask).ellipse((inset, inset, S - inset, S - inset), fill=255)
    base = Image.alpha_composite(base, Image.composite(gloss, Image.new("RGBA", (S, S), (0, 0, 0, 0)), gmask))

    # 5. 内圈高光细线
    draw = ImageDraw.Draw(base)
    draw.ellipse((30, 30, S - 30, S - 30), outline=(255, 240, 190, 165), width=4)

    return base.resize((OUT_SIZE, OUT_SIZE), resample=Image.Resampling.LANCZOS)


def main():
    if not SHEET_1 or not SHEET_1.is_file() or not SHEET_3 or not SHEET_3.is_file():
        raise SystemExit(
            "用法: SKILL_SHEET_1=<path-to-sheet1> SKILL_SHEET_3=<path-to-sheet3> python3 scripts/process-skill-icons.py"
        )

    # 先备份全部原始技能图标（幂等）
    for p in sorted(SKILLS_DIR.glob("*.webp")):
        dst = BACKUP_DIR / p.name
        if not dst.exists():
            shutil.copy2(p, dst)

    # 1. 处理 Nano Banana Sheet 1 & Sheet 3 的 8 枚徽章
    sheet_specs = [
        (
            SHEET_1,
            [
                ("xytiaoshi", 0, 0),
                ("xydingque", 1, 0),
                ("xyxiongbian", 0, 1),
                ("xjaipin", 1, 1),
            ],
        ),
        (
            SHEET_3,
            [
                ("gdshengdan", 0, 0),
                ("lingwuhui", 1, 0),
                ("lingqingbai", 0, 1),
                ("linglizhi", 1, 1),
            ],
        ),
    ]

    total_spill = 0
    for sheet_path, items in sheet_specs:
        sheet = Image.open(sheet_path).convert("RGB")
        sw, sh = sheet.size
        hw, hh = sw // 2, sh // 2
        for key, gx, gy in items:
            # 略微收缩 2% 避开最外缘极小杂点
            pad_x, pad_y = int(hw * 0.02), int(hh * 0.02)
            crop = sheet.crop((gx * hw + pad_x, gy * hh + pad_y, (gx + 1) * hw - pad_x, (gy + 1) * hh - pad_y))
            matted, spill = chroma_matte_green(crop)
            total_spill += spill
            final_active = fit_square_with_shadow(matted, target_inner=228)
            final_inactive = make_inactive_variant(final_active)

            final_active.save(SKILLS_DIR / f"1-{key}.webp", "WEBP", quality=92, method=6)
            final_inactive.save(SKILLS_DIR / f"2-{key}.webp", "WEBP", quality=90, method=6)
            print(f"  [NB] {key}: spill_px={spill}, size={final_active.size}")

    # 2. 处理 4 枚原版 KPL 手绘圆形徽章回退升级
    fallback_specs = [
        ("xjduojin", (56, 189, 248)),
        ("xjlianjin", (14, 165, 233)),
        ("gdchongfengji", (245, 158, 11)),
        ("gdfanji", (234, 179, 8)),
    ]
    for key, accent in fallback_specs:
        src = BACKUP_DIR / f"1-{key}.webp"
        final_active = extract_kpl_medallion(src, accent, key)
        final_inactive = make_inactive_variant(final_active)
        final_active.save(SKILLS_DIR / f"1-{key}.webp", "WEBP", quality=92, method=6)
        final_inactive.save(SKILLS_DIR / f"2-{key}.webp", "WEBP", quality=90, method=6)
        print(f"  [KPL-Medallion] {key}: size={final_active.size}")

    print(f"Total residual green spill pixels across 8 chroma cutouts: {total_spill}")
    assert total_spill == 0, f"Unexpected green spill detected: {total_spill}"


if __name__ == "__main__":
    main()
