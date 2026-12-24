#!/usr/bin/env python3
"""
离线正交光线步进（Orthographic SDF Raymarching）一体化烘焙《雀魂》级 3D 物理雕刻麻将牌：
- 一次性缓存 3D 几何法线与阴影缓冲（hand / flat 两套视角）
- 对全部 34 张牌面做四边外部 BFS 泛洪去底（保留内部白点纹），并直接烘焙进 3D 瓷面反照率与雕刻凹凸法线（Bump Map）
- 彻底消除 DOM 双图叠加 / CSS 混合模式隔离导致的「白底贴纸分层感」
- 输出：
  - public/assets/tiles/hand/<name>.webp (200x280, 34 张 POV 直立手牌)
  - public/assets/tiles/flat/<name>.webp (200x256, 34 张平放瓷牌)
  - public/assets/ui/battle/tile-{hand,hand-back,flat,flat-back}-shell.webp (牌背/空白壳体)
"""

from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import binary_dilation, gaussian_filter

ROOT = Path("/Users/fanhongrui/Projects/MahjongHero-Web/packages/web-client/public/assets")
TILES_DIR = ROOT / "tiles"
HAND_OUT_DIR = TILES_DIR / "hand"
FLAT_OUT_DIR = TILES_DIR / "flat"
SHELL_OUT_DIR = ROOT / "ui" / "battle"

HAND_OUT_DIR.mkdir(parents=True, exist_ok=True)
FLAT_OUT_DIR.mkdir(parents=True, exist_ok=True)
SHELL_OUT_DIR.mkdir(parents=True, exist_ok=True)


def normalize(v: np.ndarray) -> np.ndarray:
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-8)


def sd_round_box(p: np.ndarray, b: np.ndarray, r: float) -> np.ndarray:
    q = np.abs(p) - b + r
    outside = np.linalg.norm(np.maximum(q, 0.0), axis=-1)
    inside = np.minimum(np.maximum(q[..., 0], np.maximum(q[..., 1], q[..., 2])), 0.0)
    return outside + inside - r


def extract_clean_glyph(tile_path: Path, is_white_dragon: bool) -> tuple[np.ndarray, np.ndarray]:
    """
    从原版 KPL 牌面 WebP 提取纯透明底彩色墨迹图案 + 雕刻深度图 (0..1)。
    仅从四边做外部泛洪去除牌体白底，100% 保留图案内部白色细节（如一条/一筒内白点）。
    返回值：(rgba_float [H,W,4], depth_float [H,W])
    """
    GW, GH = 256, 320
    if is_white_dragon:
        # 白板：直接在高度图上雕刻精致柔和的圆角凹框
        alpha_img = Image.new("L", (GW, GH), 0)
        d = ImageDraw.Draw(alpha_img)
        d.rounded_rectangle((36, 40, GW - 36, GH - 40), radius=24, outline=200, width=10)
        depth_arr = np.array(alpha_img, dtype=np.float32) / 255.0
        rgba = np.zeros((GH, GW, 4), dtype=np.float32)
        rgba[..., 0] = 0.68
        rgba[..., 1] = 0.75
        rgba[..., 2] = 0.82
        rgba[..., 3] = depth_arr * 0.58
        return rgba, depth_arr

    im = Image.open(tile_path).convert("RGBA")
    w, h = im.size
    # 裁切掉 KPL 原版牌面贴图四周透明边与 2D 边框厚度
    crop = im.crop((int(w * 0.12), int(h * 0.10), int(w * 0.88), int(h * 0.90)))
    canvas = Image.new("RGBA", (GW, GH), (0, 0, 0, 0))
    crop_r = crop.resize((GW - 24, GH - 24), resample=Image.Resampling.LANCZOS)
    canvas.paste(crop_r, (12, 12))

    arr = np.array(canvas, dtype=np.float32)
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    sat = max_c - min_c

    is_paper = (a < 28.0) | ((min_c > 190.0) & (sat < 34.0))
    vis = np.zeros((GH, GW), dtype=bool)
    q = deque()

    for x in range(GW):
        for y in (0, GH - 1):
            if is_paper[y, x] and not vis[y, x]:
                vis[y, x] = True
                q.append((y, x))
    for y in range(GH):
        for x in (0, GW - 1):
            if is_paper[y, x] and not vis[y, x]:
                vis[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and not vis[cy - 1, cx] and is_paper[cy - 1, cx]:
            vis[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < GH and not vis[cy + 1, cx] and is_paper[cy + 1, cx]:
            vis[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and not vis[cy, cx - 1] and is_paper[cy, cx - 1]:
            vis[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < GW and not vis[cy, cx + 1] and is_paper[cy, cx + 1]:
            vis[cy, cx + 1] = True
            q.append((cy, cx + 1))

    alpha = np.where(vis, 0.0, a / 255.0)
    luma = 0.299 * r + 0.587 * g + 0.114 * b

    # 紧邻背景的浅灰抗锯齿过渡像素做柔和羽化，杜绝白边毛刺
    near_bg = binary_dilation(vis, iterations=1) & (~vis)
    soft_mask = near_bg & (luma > 164.0) & (sat < 38.0)
    fade = np.clip((218.0 - luma) / 56.0, 0.0, 1.0)
    alpha = np.where(soft_mask, alpha * fade, alpha)

    # 略微柔化内部极亮白点向象牙白瓷底靠拢，避免刺眼 #FFFFFF 跳出感
    rgb = np.stack([r, g, b], axis=-1) / 255.0
    rgb = np.clip(rgb, 0.0, 1.0)
    # 略微提升墨迹饱和度与深邃度，与温润象牙瓷面形成高级雕刻对比
    rgb = np.where((rgb > 0.90) & (sat[..., None] < 24.0), rgb * np.array([0.97, 0.96, 0.93]), rgb)

    rgba = np.zeros((GH, GW, 4), dtype=np.float32)
    rgba[..., :3] = rgb
    rgba[..., 3] = np.clip(alpha, 0.0, 1.0)

    depth_arr = np.clip(gaussian_filter(alpha, sigma=0.85), 0.0, 1.0)
    return rgba, depth_arr


def raymarch_tile_ortho(
    out_w: int,
    out_h: int,
    box_half: np.ndarray,
    bevel_r: float,
    elev_deg: float,
    ortho_half_w: float,
    ortho_half_h: float,
    y_center_shift: float = 0.0,
) -> dict:
    """一次性执行 2x SSAA 正交光线步进，缓存几何命中掩码、3D 坐标、法线、视线与底影"""
    ss = 2
    W, H = out_w * ss, out_h * ss

    u = (np.linspace(0, W - 1, W) + 0.5) / W * 2.0 - 1.0
    v = 1.0 - (np.linspace(0, H - 1, H) + 0.5) / H * 2.0
    uu, vv = np.meshgrid(u, v)

    elev = np.deg2rad(elev_deg)
    cam_dir = normalize(np.array([0.0, np.sin(elev), np.cos(elev)], dtype=np.float32))
    forward = -cam_dir
    right = np.array([1.0, 0.0, 0.0], dtype=np.float32)
    up = np.cross(right, forward)

    ro = (
        cam_dir * 4.5
        + np.array([0.0, y_center_shift, 0.0], dtype=np.float32)
        + uu[..., None] * ortho_half_w * right
        + vv[..., None] * ortho_half_h * up
    )
    rd = np.broadcast_to(forward, ro.shape).copy()

    def sdf(p: np.ndarray) -> np.ndarray:
        return sd_round_box(p, box_half, bevel_r)

    t = np.zeros((H, W), dtype=np.float32)
    hit = np.zeros((H, W), dtype=bool)
    for _ in range(56):
        p = ro + rd * t[..., None]
        d = sdf(p)
        just_hit = (~hit) & (d < 0.0008)
        hit |= just_hit
        step = np.where(hit, 0.0, np.maximum(d * 0.92, 0.0008))
        t += step
        if np.all(hit | (t > 9.0)):
            break

    # 柔和接触阴影（仅贴底边缘，左右边保持干净透明）
    sx = np.maximum(np.abs(uu) - 0.84, 0.0)
    sy = np.maximum(np.abs(vv + 0.88) - 0.03, 0.0)
    shadow_d = np.sqrt(sx * sx * 1.4 + sy * sy * 8.0)
    shadow_a = np.clip(1.0 - shadow_d / 0.34, 0.0, 1.0) ** 2.2 * 0.34

    hp = ro[hit] + rd[hit] * t[hit][..., None]
    eps = 0.0014
    nx = sdf(hp + np.array([eps, 0.0, 0.0])) - sdf(hp - np.array([eps, 0.0, 0.0]))
    ny = sdf(hp + np.array([0.0, eps, 0.0])) - sdf(hp - np.array([0.0, eps, 0.0]))
    nz = sdf(hp + np.array([0.0, 0.0, eps])) - sdf(hp - np.array([0.0, 0.0, eps]))
    n = normalize(np.stack([nx, ny, nz], axis=-1))

    return {
        "out_w": out_w,
        "out_h": out_h,
        "W": W,
        "H": H,
        "box_half": box_half,
        "hit": hit,
        "hp": hp,
        "n": n,
        "rd": rd[hit],
        "shadow_a": shadow_a,
    }


def shade_cached_tile(
    geom: dict,
    seam_frac: float,
    is_back: bool = False,
    glyph_rgba: np.ndarray | None = None,
    glyph_depth: np.ndarray | None = None,
    glyph_inset_x: float = 0.82,
    glyph_inset_y: float = 0.80,
    bump_strength: float = 0.34,
) -> Image.Image:
    W, H = geom["W"], geom["H"]
    hit = geom["hit"]
    hp = geom["hp"]
    n = geom["n"].copy()
    v_dir = -geom["rd"]
    box_half = geom["box_half"]

    hz = float(box_half[2])
    seam_z = hz * seam_frac
    blend = np.clip((hp[:, 2] - (seam_z - 0.016)) / 0.032, 0.0, 1.0)

    # 《雀魂》明亮温润奶油象牙白瓷 + 清润翡翠玉背
    ivory_face = np.array([0.992, 0.980, 0.948], dtype=np.float32)
    ivory_side = np.array([0.935, 0.905, 0.842], dtype=np.float32)
    jade_seam = np.array([0.165, 0.565, 0.425], dtype=np.float32)
    jade_deep = np.array([0.095, 0.405, 0.305], dtype=np.float32)

    t_ivory = np.clip((hp[:, 2] - seam_z) / np.maximum(hz - seam_z, 1e-4), 0.0, 1.0)[..., None]
    c_ivory = ivory_side * (1.0 - t_ivory) + ivory_face * t_ivory

    t_jade = np.clip((seam_z - hp[:, 2]) / np.maximum(hz + seam_z, 1e-4), 0.0, 1.0)[..., None]
    c_jade = jade_seam * (1.0 - t_jade) + jade_deep * t_jade

    if is_back:
        albedo = c_jade * blend[..., None] + c_ivory * (1.0 - blend[..., None])
    else:
        albedo = c_jade * (1.0 - blend[..., None]) + c_ivory * blend[..., None]

    # 若传入图案，则直接根据 3D 命中点的正面局部坐标 (hp.x, hp.y) 将墨迹物理雕刻进瓷面
    ink_mask = np.zeros(len(hp), dtype=np.float32)
    if (not is_back) and glyph_rgba is not None and glyph_depth is not None:
        GH, GW = glyph_rgba.shape[:2]
        hx = float(box_half[0]) * glyph_inset_x
        hy = float(box_half[1]) * glyph_inset_y

        # 仅映射在朝向镜头的正面平整象牙白平面上 (n.z > 0.85)
        front_mask = (hp[:, 2] > hz * 0.55) & (n[:, 2] > 0.72) & (np.abs(hp[:, 0]) <= hx) & (np.abs(hp[:, 1]) <= hy)
        if np.any(front_mask):
            u_tex = (hp[front_mask, 0] / hx * 0.5 + 0.5) * (GW - 1)
            v_tex = (0.5 - hp[front_mask, 1] / hy * 0.5) * (GH - 1)

            # 双线性插值采样颜色与雕刻深度（保证边缘丝滑无锯齿）
            x0 = np.clip(np.floor(u_tex).astype(np.int32), 0, GW - 2)
            y0 = np.clip(np.floor(v_tex).astype(np.int32), 0, GH - 2)
            fx = (u_tex - x0)[..., None]
            fy = (v_tex - y0)[..., None]

            c00 = glyph_rgba[y0, x0]
            c10 = glyph_rgba[y0, x0 + 1]
            c01 = glyph_rgba[y0 + 1, x0]
            c11 = glyph_rgba[y0 + 1, x0 + 1]
            sampled_rgba = (
                c00 * (1 - fx) * (1 - fy)
                + c10 * fx * (1 - fy)
                + c01 * (1 - fx) * fy
                + c11 * fx * fy
            )

            # 雕刻凹凸法线梯度 (中心差分)：凹陷处上沿背光微暗、下沿受光微亮
            d_dx = (glyph_depth[y0, np.minimum(x0 + 1, GW - 1)] - glyph_depth[y0, np.maximum(x0 - 1, 0)]) * 0.5
            d_dy = (glyph_depth[np.minimum(y0 + 1, GH - 1), x0] - glyph_depth[np.maximum(y0 - 1, 0), x0]) * 0.5
            nf = n[front_mask].copy()
            nf[:, 0] += d_dx * bump_strength
            nf[:, 1] -= d_dy * bump_strength
            n[front_mask] = normalize(nf)

            ga = sampled_rgba[:, 3:4]
            # 将墨迹轻微融入瓷面底色，并随凹陷深度叠加极柔和的腔体 AO
            cavity_ao = 1.0 - 0.08 * ga
            albedo[front_mask] = (albedo[front_mask] * (1.0 - ga) + sampled_rgba[:, :3] * ga) * cavity_ao
            ink_mask[front_mask] = sampled_rgba[:, 3]

    # 统一三点摄影棚打光 + 清漆高光（瓷面与雕刻墨迹共享完全一致的光照环境与色调！）
    l_key = normalize(np.array([-0.28, 0.66, 0.70], dtype=np.float32))
    l_fill = normalize(np.array([0.45, 0.32, 0.83], dtype=np.float32))

    ndotl_k = np.clip(np.sum(n * l_key, axis=-1), 0.0, 1.0)[..., None]
    ndotl_f = np.clip(np.sum(n * l_fill, axis=-1), 0.0, 1.0)[..., None]
    hemi = (0.5 + 0.5 * np.clip(n[:, 1], -1.0, 1.0))[..., None]
    front_lift = np.clip(n[:, 2], 0.0, 1.0)[..., None]

    light = 0.62 + 0.12 * hemi + 0.22 * ndotl_k + 0.08 * ndotl_f
    side_shade = 1.0 - 0.16 * (1.0 - front_lift) * np.clip(-n[:, 1] * 0.45 + 0.55, 0.0, 1.0)[..., None]
    color = albedo * light * side_shade

    # 清漆釉面高光（凹刻墨迹处略减高光，体现烤漆填色质感）
    h_key = normalize(l_key + v_dir)
    gloss_factor = (1.0 - 0.42 * ink_mask)[..., None]
    spec_broad = (np.clip(np.sum(n * h_key, axis=-1), 0.0, 1.0) ** 28)[..., None] * 0.10 * gloss_factor
    spec_sharp = (np.clip(np.sum(n * h_key, axis=-1), 0.0, 1.0) ** 88)[..., None] * 0.30 * gloss_factor
    color = np.clip(color + spec_broad + spec_sharp, 0.0, 1.0)

    rgba = np.zeros((H, W, 4), dtype=np.float32)
    rgba[..., 3] = geom["shadow_a"]
    rgba[hit, :3] = color
    rgba[hit, 3] = 1.0

    u8 = np.clip(rgba * 255.0 + 0.5, 0, 255).astype(np.uint8)
    img = Image.fromarray(u8, mode="RGBA")
    return img.resize((geom["out_w"], geom["out_h"]), resample=Image.Resampling.LANCZOS)


def main():
    # 1. 预计算两套正交 3D 几何缓冲
    hand_geom = raymarch_tile_ortho(
        out_w=200,
        out_h=280,
        box_half=np.array([0.68, 0.88, 0.46], dtype=np.float32),
        bevel_r=0.10,
        elev_deg=21.0,
        ortho_half_w=0.70,
        ortho_half_h=0.98,
        y_center_shift=-0.02,
    )
    flat_geom = raymarch_tile_ortho(
        out_w=200,
        out_h=256,
        box_half=np.array([0.68, 0.88, 0.36], dtype=np.float32),
        bevel_r=0.10,
        elev_deg=8.0,
        ortho_half_w=0.71,
        ortho_half_h=0.92,
        y_center_shift=-0.01,
    )

    # 2. 保存 4 张基础壳体（供牌背与回退使用）
    shade_cached_tile(hand_geom, seam_frac=-0.02, is_back=False).save(
        SHELL_OUT_DIR / "tile-hand-shell.webp", "WEBP", quality=93, method=6
    )
    shade_cached_tile(hand_geom, seam_frac=-0.02, is_back=True).save(
        SHELL_OUT_DIR / "tile-hand-back-shell.webp", "WEBP", quality=93, method=6
    )
    shade_cached_tile(flat_geom, seam_frac=-0.10, is_back=False).save(
        SHELL_OUT_DIR / "tile-flat-shell.webp", "WEBP", quality=93, method=6
    )
    shade_cached_tile(flat_geom, seam_frac=-0.10, is_back=True).save(
        SHELL_OUT_DIR / "tile-flat-back-shell.webp", "WEBP", quality=93, method=6
    )

    # 3. 烘焙全部 34 张一体化 3D 雕刻手牌与平放牌
    src_tiles = sorted(p for p in TILES_DIR.glob("*.webp") if p.name != "牌背.webp")
    total_hand_bytes = 0
    total_flat_bytes = 0
    for tp in src_tiles:
        is_white = tp.stem == "白"
        glyph_rgba, glyph_depth = extract_clean_glyph(tp, is_white_dragon=is_white)

        hand_img = shade_cached_tile(
            hand_geom,
            seam_frac=-0.02,
            is_back=False,
            glyph_rgba=glyph_rgba,
            glyph_depth=glyph_depth,
            glyph_inset_x=0.80,
            glyph_inset_y=0.76,
            bump_strength=0.45 if is_white else 0.36,
        )
        hp_out = HAND_OUT_DIR / tp.name
        hand_img.save(hp_out, "WEBP", quality=91, method=6)
        total_hand_bytes += hp_out.stat().st_size

        flat_img = shade_cached_tile(
            flat_geom,
            seam_frac=-0.10,
            is_back=False,
            glyph_rgba=glyph_rgba,
            glyph_depth=glyph_depth,
            glyph_inset_x=0.82,
            glyph_inset_y=0.80,
            bump_strength=0.45 if is_white else 0.36,
        )
        fp_out = FLAT_OUT_DIR / tp.name
        flat_img.save(fp_out, "WEBP", quality=91, method=6)
        total_flat_bytes += fp_out.stat().st_size

    print(
        f"Baked {len(src_tiles)} unified 3D engraved tiles: "
        f"hand={total_hand_bytes/1024:.1f}KB total, flat={total_flat_bytes/1024:.1f}KB total"
    )

    # 4. 生成与用户截图完全一致的 13 张 POV 手牌预览图供视觉核验
    sample_names = [
        "一万", "二万", "三万", "八万",
        "四筒", "九筒", "九筒",
        "二条", "六条", "七条", "八条",
        "西", "发",
    ]
    tw, th = 78, 112
    step = tw - 2  # 对应 -mx-[1px]
    strip = Image.new("RGBA", (step * len(sample_names) + 40, th + 32), (24, 15, 11, 255))
    for i, nm in enumerate(sample_names):
        im = Image.open(HAND_OUT_DIR / f"{nm}.webp").convert("RGBA").resize((tw, th), Image.Resampling.LANCZOS)
        strip.alpha_composite(im, (20 + i * step, 16))
    strip.save("/tmp/test_pov_baked_13.png")
    print("Saved /tmp/test_pov_baked_13.png:", strip.size)


if __name__ == "__main__":
    main()
