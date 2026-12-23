#!/usr/bin/env python3
"""
离线光线步进（SDF Raymarching）渲染《雀魂》级圆润双层釉面麻将牌体底壳：
- tile-hand-shell.webp (240x320): 直立微仰手牌壳体（清晰可见的圆润翡翠玉顶肩 + 温润高亮象牙白瓷面 + 柔和底座阴影）
- tile-hand-back-shell.webp (240x320): 直立翡翠玉背牌壳（暗杠/牌背）
- tile-flat-shell.webp (240x300): 俯视圆润平放瓷牌壳体（弹窗/结算/规则手册/牌例）
- tile-flat-back-shell.webp (240x300): 俯视翡翠玉背平放牌壳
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


def rot_x(p: np.ndarray, angle: float) -> np.ndarray:
    c, s = np.cos(angle), np.sin(angle)
    out = p.copy()
    out[..., 1] = c * p[..., 1] - s * p[..., 2]
    out[..., 2] = s * p[..., 1] + c * p[..., 2]
    return out


def shade_tile(
    out_w: int,
    out_h: int,
    box_half: np.ndarray,
    bevel_r: float,
    tilt_x_deg: float,
    cam_pos: np.ndarray,
    look_at: np.ndarray,
    fov_deg: float,
    seam_frac: float = -0.04,
    is_back: bool = False,
    shadow_offset: tuple[float, float] = (0.0, -0.06),
) -> Image.Image:
    ss = 2
    W, H = out_w * ss, out_h * ss
    aspect = W / H

    u = (np.linspace(0, W - 1, W) + 0.5) / W * 2.0 - 1.0
    v = 1.0 - (np.linspace(0, H - 1, H) + 0.5) / H * 2.0
    uu, vv = np.meshgrid(u, v)

    forward = normalize(look_at - cam_pos)
    right = normalize(np.cross(forward, np.array([0.0, 1.0, 0.0])))
    up = np.cross(right, forward)

    tan_half = np.tan(np.deg2rad(fov_deg) * 0.5)
    rd = normalize(
        uu[..., None] * aspect * tan_half * right
        + vv[..., None] * tan_half * up
        + forward
    )
    ro = np.broadcast_to(cam_pos, rd.shape).copy()

    tilt = np.deg2rad(tilt_x_deg)

    def sdf(p_world: np.ndarray) -> np.ndarray:
        p = rot_x(p_world, -tilt)
        return sd_round_box(p, box_half, bevel_r)

    t = np.zeros((H, W), dtype=np.float32)
    hit = np.zeros((H, W), dtype=bool)
    min_d = np.full((H, W), 10.0, dtype=np.float32)

    for _ in range(60):
        p = ro + rd * t[..., None]
        d = sdf(p)
        min_d = np.minimum(min_d, d)
        just_hit = (~hit) & (d < 0.0010)
        hit |= just_hit
        step = np.where(hit, 0.0, np.maximum(d * 0.90, 0.0009))
        t += step
        if np.all(hit | (t > 12.0)):
            break

    rgba = np.zeros((H, W, 4), dtype=np.float32)

    # 柔和接触阴影（仅贴底边缘，避免脏灰）
    sx = uu - shadow_offset[0]
    sy = vv - shadow_offset[1]
    shadow_d = np.sqrt(
        np.maximum(np.abs(sx) - 0.62, 0.0) ** 2 + np.maximum(np.abs(sy) - 0.72, 0.0) ** 2
    )
    shadow_a = np.clip(1.0 - shadow_d / 0.22, 0.0, 1.0) ** 2.3 * 0.34
    rgba[..., 3] = shadow_a

    if np.any(hit):
        hp = ro[hit] + rd[hit] * t[hit][..., None]
        eps = 0.0016
        nx = sdf(hp + np.array([eps, 0.0, 0.0])) - sdf(hp - np.array([eps, 0.0, 0.0]))
        ny = sdf(hp + np.array([0.0, eps, 0.0])) - sdf(hp - np.array([0.0, eps, 0.0]))
        nz = sdf(hp + np.array([0.0, 0.0, eps])) - sdf(hp - np.array([0.0, 0.0, eps]))
        n = normalize(np.stack([nx, ny, nz], axis=-1))

        lp = rot_x(hp, -tilt)
        hz = float(box_half[2])
        seam_z = hz * seam_frac
        blend = np.clip((lp[:, 2] - (seam_z - 0.018)) / 0.036, 0.0, 1.0)

        # 《雀魂》级明亮奶油象牙白瓷 + 清润翡翠玉背
        ivory_face = np.array([0.996, 0.986, 0.958], dtype=np.float32)
        ivory_side = np.array([0.945, 0.916, 0.858], dtype=np.float32)
        jade_seam = np.array([0.19, 0.66, 0.50], dtype=np.float32)
        jade_deep = np.array([0.095, 0.43, 0.32], dtype=np.float32)

        t_ivory = np.clip((lp[:, 2] - seam_z) / np.maximum(hz - seam_z, 1e-4), 0.0, 1.0)[..., None]
        c_ivory = ivory_side * (1.0 - t_ivory) + ivory_face * t_ivory

        t_jade = np.clip((seam_z - lp[:, 2]) / np.maximum(hz + seam_z, 1e-4), 0.0, 1.0)[..., None]
        c_jade = jade_seam * (1.0 - t_jade) + jade_deep * t_jade

        if is_back:
            albedo = c_jade * blend[..., None] + c_ivory * (1.0 - blend[..., None])
        else:
            albedo = c_jade * (1.0 - blend[..., None]) + c_ivory * blend[..., None]

        # 柔和摄影棚高键补光，确保正面瓷面通透奶白，绝不发灰
        v_dir = -rd[hit]
        l_key = normalize(np.array([-0.32, 0.62, 0.72], dtype=np.float32))
        l_fill = normalize(np.array([0.48, 0.28, 0.83], dtype=np.float32))

        ndotl_k = np.clip(np.sum(n * l_key, axis=-1), 0.0, 1.0)[..., None]
        ndotl_f = np.clip(np.sum(n * l_fill, axis=-1), 0.0, 1.0)[..., None]
        hemi = (0.55 + 0.45 * np.clip(n[:, 1], -1.0, 1.0))[..., None]

        # 正面保持温润奶油象牙白（~245,239,228，避免过曝成纯白丢掉倒角立体感）
        front_lift = np.clip(n[:, 2], 0.0, 1.0)[..., None]
        light = (
            0.52
            + 0.14 * hemi
            + 0.24 * ndotl_k
            + 0.08 * ndotl_f
            + 0.04 * front_lift
        )
        # 对远离正面 (+z) 的侧边/底缘倒角施加自然柔和的暖灰过渡
        side_shade = 1.0 - 0.22 * (1.0 - front_lift) * np.clip(-n[:, 1] * 0.55 + 0.45, 0.0, 1.0)[..., None]
        color = albedo * light * side_shade

        # 清漆釉面高光（落在圆角顶肩与上唇倒角）
        h_key = normalize(l_key + v_dir)
        spec_broad = (np.clip(np.sum(n * h_key, axis=-1), 0.0, 1.0) ** 28)[..., None] * 0.12
        spec_sharp = (np.clip(np.sum(n * h_key, axis=-1), 0.0, 1.0) ** 90)[..., None] * 0.34

        h_fill = normalize(l_fill + v_dir)
        spec_rim = (np.clip(np.sum(n * h_fill, axis=-1), 0.0, 1.0) ** 48)[..., None] * 0.06

        color = np.clip(color + spec_broad + spec_sharp + spec_rim, 0.0, 1.0)

        rgba[hit, 0] = color[:, 0]
        rgba[hit, 1] = color[:, 1]
        rgba[hit, 2] = color[:, 2]
        rgba[hit, 3] = 1.0

    u8 = np.clip(rgba * 255.0 + 0.5, 0, 255).astype(np.uint8)
    img = Image.fromarray(u8, mode="RGBA")
    return img.resize((out_w, out_h), resample=Image.Resampling.LANCZOS)


def main():
    # 1. 直立微仰手牌（elevated camera + 正倾角展示圆润翡翠玉背顶肩 + 奶油象牙瓷面）
    hand_front = shade_tile(
        out_w=240,
        out_h=320,
        box_half=np.array([0.66, 0.86, 0.44], dtype=np.float32),
        bevel_r=0.115,
        tilt_x_deg=10.0,
        cam_pos=np.array([0.0, 1.32, 3.68], dtype=np.float32),
        look_at=np.array([0.0, 0.06, 0.0], dtype=np.float32),
        fov_deg=34.5,
        seam_frac=0.06,
        is_back=False,
        shadow_offset=(0.01, -0.09),
    )
    hand_front.save(OUT_DIR / "tile-hand-shell.webp", "WEBP", quality=93, method=6)

    hand_back = shade_tile(
        out_w=240,
        out_h=320,
        box_half=np.array([0.66, 0.86, 0.44], dtype=np.float32),
        bevel_r=0.115,
        tilt_x_deg=10.0,
        cam_pos=np.array([0.0, 1.32, 3.68], dtype=np.float32),
        look_at=np.array([0.0, 0.06, 0.0], dtype=np.float32),
        fov_deg=34.5,
        seam_frac=0.06,
        is_back=True,
        shadow_offset=(0.01, -0.09),
    )
    hand_back.save(OUT_DIR / "tile-hand-back-shell.webp", "WEBP", quality=93, method=6)

    # 2. 平放俯视圆润瓷牌（弹窗/结算/规则手册/牌例）
    flat_front = shade_tile(
        out_w=240,
        out_h=300,
        box_half=np.array([0.68, 0.88, 0.36], dtype=np.float32),
        bevel_r=0.11,
        tilt_x_deg=0.0,
        cam_pos=np.array([0.0, 0.24, 3.82], dtype=np.float32),
        look_at=np.array([0.0, 0.0, 0.0], dtype=np.float32),
        fov_deg=32.0,
        seam_frac=-0.06,
        is_back=False,
        shadow_offset=(0.02, -0.07),
    )
    flat_front.save(OUT_DIR / "tile-flat-shell.webp", "WEBP", quality=93, method=6)

    flat_back = shade_tile(
        out_w=240,
        out_h=300,
        box_half=np.array([0.68, 0.88, 0.36], dtype=np.float32),
        bevel_r=0.11,
        tilt_x_deg=0.0,
        cam_pos=np.array([0.0, 0.24, 3.82], dtype=np.float32),
        look_at=np.array([0.0, 0.0, 0.0], dtype=np.float32),
        fov_deg=32.0,
        seam_frac=-0.06,
        is_back=True,
        shadow_offset=(0.02, -0.07),
    )
    flat_back.save(OUT_DIR / "tile-flat-back-shell.webp", "WEBP", quality=93, method=6)

    # 打印中心像素采样亮度以数值核验
    for name in (
        "tile-hand-shell.webp",
        "tile-hand-back-shell.webp",
        "tile-flat-shell.webp",
        "tile-flat-back-shell.webp",
    ):
        p = OUT_DIR / name
        im = np.array(Image.open(p))
        cy, cx = im.shape[0] // 2 + 12, im.shape[1] // 2
        print(f"  {p.name}: {p.stat().st_size} bytes, center RGBA={tuple(int(v) for v in im[cy, cx])}")


if __name__ == "__main__":
    main()
