#!/usr/bin/env python3
"""
Process Concept A generated assets into optimized WebP files:
1. Clubroom backdrop -> 1600x900 opaque WebP
2. Tabletop top-down -> 1280x920 opaque WebP
3. Compass brass bezel (on pure #FF00FF magenta) -> 512x512 transparent WebP
4. Corner slash ornament (on pure #00FF00 green) -> tightly cropped transparent WebP (<=640px wide)

Usage:
  python3 scripts/process-concept-a-assets.py <clubroom> <tabletop> <compass> <slash>
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

CWEBP = os.environ.get("CWEBP_BIN") or shutil.which("cwebp") or "cwebp"
ROOT = Path(__file__).resolve().parent.parent
BG_OUT = ROOT / "packages/web-client/public/assets/backgrounds"
UI_OUT = ROOT / "packages/web-client/public/assets/ui/battle"


def run_cwebp(src_png: Path, dst_webp: Path, quality: int, alpha_q: int | None = None) -> None:
    dst_webp.parent.mkdir(parents=True, exist_ok=True)
    cmd = [CWEBP, "-quiet", "-q", str(quality)]
    if alpha_q is not None:
        cmd += ["-alpha_q", str(alpha_q)]
    cmd += [str(src_png), "-o", str(dst_webp)]
    subprocess.run(cmd, check=True)
    size_kb = dst_webp.stat().st_size / 1024
    print(f"[cwebp] {dst_webp.relative_to(ROOT)} -> {size_kb:.1f} KB")


def cover_resize(img: Image.Image, tw: int, th: int) -> Image.Image:
    sw, sh = img.size
    scale = max(tw / sw, th / sh)
    nw, nh = max(tw, round(sw * scale)), max(th, round(sh * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - tw) // 2
    top = (nh - th) // 2
    return resized.crop((left, top, left + tw, top + th))


def border_flood_key(
    img: Image.Image,
    key_rgb: tuple[float, float, float],
    hard_dist: float,
    soft_dist: float,
    despill: str,
) -> Image.Image:
    """
    Border-seeded flood fill chroma key removal + soft edge feathering + fringe despill.
    Preserves interior pixels matching the hue if surrounded by non-key border.
    """
    arr = np.asarray(img.convert("RGBA"), dtype=np.float32)
    rgb = arr[:, :, :3]
    h, w = rgb.shape[:2]

    # Sample actual corner colors so slight compression shifts don't leave haze
    corners = np.vstack([
        rgb[0:8, 0:8].reshape(-1, 3),
        rgb[0:8, w - 8 : w].reshape(-1, 3),
        rgb[h - 8 : h, 0:8].reshape(-1, 3),
        rgb[h - 8 : h, w - 8 : w].reshape(-1, 3),
    ])
    target = np.array(key_rgb, dtype=np.float32)
    corner_dists = np.linalg.norm(corners - target, axis=1)
    if np.any(corner_dists < 90):
        ref = np.median(corners[corner_dists < 90], axis=0)
    else:
        ref = target

    dist = np.linalg.norm(rgb - ref, axis=2)
    key_mask = dist <= soft_dist

    # Border-connected flood fill to isolate exterior background
    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if key_mask[0, x] and not visited[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if key_mask[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if key_mask[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if key_mask[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and key_mask[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.ones((h, w), dtype=np.float32)
    # Fully transparent where well inside key color
    alpha[visited & (dist <= hard_dist)] = 0.0
    # Smooth feather ramp in soft fringe zone
    fringe = visited & (dist > hard_dist) & (dist <= soft_dist)
    alpha[fringe] = np.clip((dist[fringe] - hard_dist) / max(1.0, soft_dist - hard_dist), 0.0, 1.0)

    # Erode opaque edge by 1px to shave off anti-aliased key-color halo, then apply light despill
    opaque = alpha > 0.5
    eroded = ndimage.binary_erosion(opaque, iterations=1)
    # Soft feather only inside eroded boundary
    dist_inside = ndimage.distance_transform_edt(eroded)
    alpha_clean = np.clip(dist_inside / 1.5, 0.0, 1.0)
    alpha_clean[alpha_clean < 0.08] = 0.0

    # Aggressive despill within 4px of transparency so zero green/magenta rim survives
    near_bg = ndimage.binary_dilation(alpha_clean < 0.5, iterations=4)
    if despill == "magenta":
        excess = np.maximum(0.0, np.minimum(rgb[:, :, 0], rgb[:, :, 2]) - rgb[:, :, 1])
        mask = near_bg & (excess > 4.0)
        rgb[mask, 0] = np.maximum(0.0, rgb[mask, 0] - excess[mask])
        rgb[mask, 2] = np.maximum(0.0, rgb[mask, 2] - excess[mask])
    elif despill == "green":
        max_rb = np.maximum(rgb[:, :, 0], rgb[:, :, 2])
        excess = np.maximum(0.0, rgb[:, :, 1] - max_rb)
        mask = near_bg & (excess > 4.0)
        rgb[mask, 1] = np.minimum(rgb[mask, 1], max_rb[mask])
        # Also neutralize stray pale-green white fringe pixels along border
        fringe_px = near_bg & (alpha_clean > 0) & ((rgb[:, :, 1] - rgb[:, :, 0]) > 14.0) & ((rgb[:, :, 1] - rgb[:, :, 2]) > 14.0)
        alpha_clean[fringe_px] = 0.0

    arr[:, :, :3] = np.clip(rgb, 0, 255)
    arr[:, :, 3] = np.clip(alpha_clean * 255.0, 0, 255)
    return Image.fromarray(arr.astype(np.uint8), mode="RGBA")


def crop_to_alpha_bbox(img: Image.Image, pad: int = 4) -> Image.Image:
    alpha = np.asarray(img)[:, :, 3]
    ys, xs = np.where(alpha > 12)
    if len(xs) == 0:
        raise ValueError("Image became completely transparent after chroma-keying!")
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(img.width, int(xs.max()) + 1 + pad)
    y1 = min(img.height, int(ys.max()) + 1 + pad)
    return img.crop((x0, y0, x1, y1))


def main() -> None:
    if len(sys.argv) != 5:
        print("Usage: process-concept-a-assets.py <clubroom> <tabletop> <compass> <slash>", file=sys.stderr)
        sys.exit(2)

    clubroom_p, tabletop_p, compass_p, slash_p = [Path(p) for p in sys.argv[1:5]]
    with tempfile.TemporaryDirectory() as tmp:
        td = Path(tmp)

        # 1. Clubroom ambient backdrop (1600x900 + subtle depth-of-field bokeh)
        bg = cover_resize(Image.open(clubroom_p).convert("RGB"), 1600, 900).filter(
            ImageFilter.GaussianBlur(radius=2.0)
        )
        bg_png = td / "clubroom.png"
        bg.save(bg_png)
        run_cwebp(bg_png, BG_OUT / "battle-clubroom-bg.webp", quality=84)

        # 2. Tabletop top-down texture (1280x920)
        tt = Image.open(tabletop_p).convert("RGB").resize((1280, 920), Image.Resampling.LANCZOS)
        tt_png = td / "tabletop.png"
        tt.save(tt_png)
        run_cwebp(tt_png, BG_OUT / "table-concept-a-top.webp", quality=86)

        # 3. Brass compass bezel (#FF00FF chroma key -> 512x512 transparent)
        cb_raw = Image.open(compass_p)
        cb_keyed = border_flood_key(cb_raw, (255.0, 0.0, 255.0), hard_dist=130.0, soft_dist=195.0, despill="magenta")
        cb_crop = crop_to_alpha_bbox(cb_keyed, pad=4)
        cb_final = cb_crop.resize((512, 512), Image.Resampling.LANCZOS)
        cb_png = td / "compass.png"
        cb_final.save(cb_png)
        run_cwebp(cb_png, UI_OUT / "compass-brass-bezel.webp", quality=90, alpha_q=100)

        # 4. Corner comic slash (#00FF00 chroma key -> top-right crop, <=640px wide)
        sl_raw = Image.open(slash_p)
        sl_keyed = border_flood_key(sl_raw, (0.0, 255.0, 0.0), hard_dist=130.0, soft_dist=195.0, despill="green")
        # Crop strictly anchored to the top-right edge so ornament hugs corner seamlessly
        alpha = np.asarray(sl_keyed)[:, :, 3]
        ys, xs = np.where(alpha > 16)
        if len(xs) == 0:
            raise ValueError("Corner slash became empty after chroma-keying!")
        x0 = max(0, int(xs.min()) - 6)
        y1 = min(sl_keyed.height, int(ys.max()) + 6)
        sl_crop = sl_keyed.crop((x0, 0, sl_keyed.width, y1))
        if sl_crop.width > 640:
            nh = round(sl_crop.height * (640 / sl_crop.width))
            sl_crop = sl_crop.resize((640, nh), Image.Resampling.LANCZOS)
        sl_png = td / "slash.png"
        sl_crop.save(sl_png)
        run_cwebp(sl_png, UI_OUT / "corner-slash-accent.webp", quality=90, alpha_q=100)
        print(f"[slash] cropped size: {sl_crop.width}x{sl_crop.height}")


if __name__ == "__main__":
    main()
