#!/usr/bin/env python3
"""
离线正交光线步进（Orthographic SDF Raymarching）渲染《雀魂》级圆润双层釉面麻将牌体底壳：
- 正交投影保证左右两条垂直边 100% 笔直平行，彻底消除透视倒梯形畸变与牌间 V 形黑缝
- tile-hand-shell.webp (240x336): 直立手牌（顶部圆润翡翠玉肩 + 明亮奶油象牙白瓷面 + 柔和底影）
- tile-hand-back-shell.webp (240x336): 直立翡翠玉背牌壳
- tile-flat-shell.webp (240x308): 平放圆润瓷牌壳体（弹窗/结算/规则手册/牌例）
- tile-flat-back-shell.webp (240x308): 平放翡翠玉背牌壳
"""

from pathlib import Path
import numpy as np
from PIL import Image

OUT_DIR = Path("/Users/fanhongrui/Projects/MahjongHero-Web/packages/web-client/public/assets/ui/battle")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def normalize(v: np.ndarray) -> np.ndarray:
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-8)


def sd_round_box(p: np.ndarray, b: np.ndarray, r: float) -> np.ndarray:
    q = np.abs(p) - b + r
    outside = np.linalg.norm(np.maximum(q, 0.0), axis=-1)
    inside = np.minimum(np.maximum(q[..., 0], np.maximum(q[..., 1], q[..., 2])), 0.0)
    return outside + inside - r


def shade_tile_ortho(
    out_w: int,
    out_h: int,
    box_half: np.ndarray,
    bevel_r: float,
    elev_deg: float,
    ortho_half_w: float,
    ortho_half_h: float,
    seam_frac: float = -0.10,
    is_back: bool = False,
    y_center_shift: float = 0.0,
) -> Image.Image:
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

    # 正交相机：每条光线方向严格平行，彻底消除倒梯形透视畸变！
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

    rgba = np.zeros((H, W, 4), dtype=np.float32)

    # 柔和接触阴影（仅贴底边缘，左右边保持干净透明，避免邻牌叠加变脏）
    sx = np.maximum(np.abs(uu) - 0.84, 0.0)
    sy = np.maximum(np.abs(vv + 0.88) - 0.03, 0.0)
    shadow_d = np.sqrt(sx * sx * 1.4 + sy * sy * 8.0)
    shadow_a = np.clip(1.0 - shadow_d / 0.34, 0.0, 1.0) ** 2.2 * 0.34
    rgba[..., 3] = shadow_a

    if np.any(hit):
        hp = ro[hit] + rd[hit] * t[hit][..., None]
        eps = 0.0014
        nx = sdf(hp + np.array([eps, 0.0, 0.0])) - sdf(hp - np.array([eps, 0.0, 0.0]))
        ny = sdf(hp + np.array([0.0, eps, 0.0])) - sdf(hp - np.array([0.0, eps, 0.0]))
        nz = sdf(hp + np.array([0.0, 0.0, eps])) - sdf(hp - np.array([0.0, 0.0, eps]))
        n = normalize(np.stack([nx, ny, nz], axis=-1))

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

        # 高键摄影棚打光：正面奶白通透（~RGB 246, 241, 232），圆角倒角细腻有立体感
        v_dir = -rd[hit]
        l_key = normalize(np.array([-0.28, 0.66, 0.70], dtype=np.float32))
        l_fill = normalize(np.array([0.45, 0.32, 0.83], dtype=np.float32))

        ndotl_k = np.clip(np.sum(n * l_key, axis=-1), 0.0, 1.0)[..., None]
        ndotl_f = np.clip(np.sum(n * l_fill, axis=-1), 0.0, 1.0)[..., None]
        hemi = (0.5 + 0.5 * np.clip(n[:, 1], -1.0, 1.0))[..., None]
        front_lift = np.clip(n[:, 2], 0.0, 1.0)[..., None]

        light = 0.62 + 0.12 * hemi + 0.22 * ndotl_k + 0.08 * ndotl_f
        side_shade = 1.0 - 0.16 * (1.0 - front_lift) * np.clip(-n[:, 1] * 0.45 + 0.55, 0.0, 1.0)[..., None]
        color = albedo * light * side_shade

        # 清漆釉面高光（落在圆角顶肩与上唇倒角）
        h_key = normalize(l_key + v_dir)
        spec_broad = (np.clip(np.sum(n * h_key, axis=-1), 0.0, 1.0) ** 28)[..., None] * 0.10
        spec_sharp = (np.clip(np.sum(n * h_key, axis=-1), 0.0, 1.0) ** 88)[..., None] * 0.30

        color = np.clip(color + spec_broad + spec_sharp, 0.0, 1.0)

        rgba[hit, 0] = color[:, 0]
        rgba[hit, 1] = color[:, 1]
        rgba[hit, 2] = color[:, 2]
        rgba[hit, 3] = 1.0

    u8 = np.clip(rgba * 255.0 + 0.5, 0, 255).astype(np.uint8)
    img = Image.fromarray(u8, mode="RGBA")
    return img.resize((out_w, out_h), resample=Image.Resampling.LANCZOS)


def main():
    # 1. 直立手牌（正交 20° 俯角：左右边 100% 笔直平行 + 顶部圆润翡翠玉肩 + 明亮象牙瓷面）
    # 牌体尺寸: width=1.36 (-0.68..+0.68), height=1.76 (-0.88..+0.88), depth=0.92 (-0.46..+0.46)
    # 几乎无多余左右透明留白，仅留 2px 抗锯齿余量，方便无缝紧贴排列
    hand_front = shade_tile_ortho(
        out_w=240,
        out_h=336,
        box_half=np.array([0.68, 0.88, 0.46], dtype=np.float32),
        bevel_r=0.10,
        elev_deg=21.0,
        ortho_half_w=0.70,
        ortho_half_h=0.98,
        seam_frac=-0.02,
        is_back=False,
        y_center_shift=-0.02,
    )
    hand_front.save(OUT_DIR / "tile-hand-shell.webp", "WEBP", quality=94, method=6)

    hand_back = shade_tile_ortho(
        out_w=240,
        out_h=336,
        box_half=np.array([0.68, 0.88, 0.46], dtype=np.float32),
        bevel_r=0.10,
        elev_deg=21.0,
        ortho_half_w=0.70,
        ortho_half_h=0.98,
        seam_frac=-0.02,
        is_back=True,
        y_center_shift=-0.02,
    )
    hand_back.save(OUT_DIR / "tile-hand-back-shell.webp", "WEBP", quality=94, method=6)

    # 2. 平放圆润瓷牌（弹窗/结算/规则手册/牌例）
    flat_front = shade_tile_ortho(
        out_w=240,
        out_h=308,
        box_half=np.array([0.68, 0.88, 0.36], dtype=np.float32),
        bevel_r=0.10,
        elev_deg=8.0,
        ortho_half_w=0.71,
        ortho_half_h=0.92,
        seam_frac=-0.10,
        is_back=False,
        y_center_shift=-0.01,
    )
    flat_front.save(OUT_DIR / "tile-flat-shell.webp", "WEBP", quality=94, method=6)

    flat_back = shade_tile_ortho(
        out_w=240,
        out_h=308,
        box_half=np.array([0.68, 0.88, 0.36], dtype=np.float32),
        bevel_r=0.10,
        elev_deg=8.0,
        ortho_half_w=0.71,
        ortho_half_h=0.92,
        seam_frac=-0.10,
        is_back=True,
        y_center_shift=-0.01,
    )
    flat_back.save(OUT_DIR / "tile-flat-back-shell.webp", "WEBP", quality=94, method=6)

    # 输出数值校验（含左右透明边与正面中心亮度）
    for name in (
        "tile-hand-shell.webp",
        "tile-hand-back-shell.webp",
        "tile-flat-shell.webp",
        "tile-flat-back-shell.webp",
    ):
        p = OUT_DIR / name
        im = np.array(Image.open(p))
        mid_y = int(im.shape[0] * 0.56)
        row_a = im[mid_y, :, 3]
        solid_xs = np.where(row_a > 200)[0]
        top_y = int(im.shape[0] * 0.30)
        top_xs = np.where(im[top_y, :, 3] > 200)[0]
        bot_y = int(im.shape[0] * 0.82)
        bot_xs = np.where(im[bot_y, :, 3] > 200)[0]
        print(
            f"  {p.name}: {p.stat().st_size}B | center={tuple(int(v) for v in im[mid_y, im.shape[1]//2])} "
            f"| width@top={top_xs[-1]-top_xs[0]+1} width@mid={solid_xs[-1]-solid_xs[0]+1} width@bot={bot_xs[-1]-bot_xs[0]+1}"
        )


if __name__ == "__main__":
    main()
