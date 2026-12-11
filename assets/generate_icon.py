"""
Generate crisp multi-resolution CppFlow Studio desktop icons (assets/cppflow.ico & assets/cppflow.png).
Matches the CppFlow Studio brand mark in TopBar.tsx & index.html with 4x supersampled anti-aliasing.
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ASSETS_DIR = Path(__file__).resolve().parent
ICO_PATH = ASSETS_DIR / "cppflow.ico"
PNG_PATH = ASSETS_DIR / "cppflow.png"

S = 1024  # 4x supersampled canvas for crisp downscaling to 256..16


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_color(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return (
        int(round(lerp(c1[0], c2[0], t))),
        int(round(lerp(c1[1], c2[1], t))),
        int(round(lerp(c1[2], c2[2], t))),
    )


def quad_bezier(p0: tuple[float, float], p1: tuple[float, float], p2: tuple[float, float], t: float) -> tuple[float, float]:
    u = 1.0 - t
    return (
        u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
        u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    )


def build_icon_image() -> Image.Image:
    # 1. Rounded square background mask
    pad = int(S * 0.04)
    radius = int(S * 0.23)

    bg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    px = bg.load()

    # Deep Manim Studio diagonal gradient (#0b1222 -> #14223d)
    c_tl = (11, 18, 34)
    c_br = (21, 34, 62)
    for y in range(S):
        fy = y / (S - 1)
        for x in range(S):
            fx = x / (S - 1)
            t = 0.55 * fx + 0.45 * fy
            r, g, b = lerp_color(c_tl, c_br, t)
            px[x, y] = (r, g, b, 255)

    mask = Image.new("L", (S, S), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle([pad, pad, S - pad - 1, S - pad - 1], radius=radius, fill=255)

    canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    canvas.paste(bg, (0, 0), mask)

    # 2. Ambient radial glow behind the algorithm flow curve
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    gdraw.ellipse([S * 0.08, S * 0.30, S * 0.56, S * 0.86], fill=(56, 189, 248, 72))
    gdraw.ellipse([S * 0.36, S * 0.14, S * 0.90, S * 0.68], fill=(167, 139, 250, 68))
    gdraw.ellipse([S * 0.48, S * 0.26, S * 0.94, S * 0.72], fill=(52, 211, 153, 46))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=int(S * 0.095)))
    canvas = Image.alpha_composite(canvas, Image.composite(glow, Image.new("RGBA", (S, S), (0, 0, 0, 0)), mask))

    # 3. Subtle inner border highlight
    border_layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(border_layer)
    bdraw.rounded_rectangle(
        [pad + 6, pad + 6, S - pad - 7, S - pad - 7],
        radius=radius - 5,
        outline=(148, 197, 255, 76),
        width=12,
    )
    canvas = Image.alpha_composite(canvas, border_layer)

    # 4. Luminous Bezier Flow Path: M(6.8, 21.8) Q(15.6, 4.4) (25.2, 13.4) in 32x32 coords
    scale = S / 32.0
    p0 = (6.8 * scale, 21.6 * scale)
    p1 = (15.8 * scale, 4.4 * scale)
    p2 = (25.2 * scale, 13.4 * scale)

    # Soft glow pass for curve
    curve_glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    cg_draw = ImageDraw.Draw(curve_glow)
    steps = 160
    stroke_r_glow = 1.75 * scale
    for i in range(steps + 1):
        t = i / steps
        x, y = quad_bezier(p0, p1, p2, t)
        col = lerp_color((56, 189, 248), (167, 139, 250), t)
        cg_draw.ellipse([x - stroke_r_glow, y - stroke_r_glow, x + stroke_r_glow, y + stroke_r_glow], fill=(*col, 120))
    curve_glow = curve_glow.filter(ImageFilter.GaussianBlur(radius=int(S * 0.026)))
    canvas = Image.alpha_composite(canvas, curve_glow)

    # Crisp gradient curve stroke
    curve_layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    c_draw = ImageDraw.Draw(curve_layer)
    stroke_r = 1.25 * scale
    for i in range(steps + 1):
        t = i / steps
        x, y = quad_bezier(p0, p1, p2, t)
        col = lerp_color((56, 189, 248), (167, 139, 250), t)
        c_draw.ellipse([x - stroke_r, y - stroke_r, x + stroke_r, y + stroke_r], fill=(*col, 255))
    canvas = Image.alpha_composite(canvas, curve_layer)

    # 5. Three signature luminous nodes along the flow
    mid_pt = quad_bezier(p0, p1, p2, 0.5)  # exact midpoint on curve
    nodes = [
        (p0[0], p0[1], 3.15 * scale, (56, 189, 248), (224, 242, 254)),    # Sky Blue
        (mid_pt[0], mid_pt[1], 2.85 * scale, (251, 191, 36), (254, 249, 195)),  # Manim Gold
        (p2[0], p2[1], 3.15 * scale, (52, 211, 153), (209, 250, 229)),    # Emerald
    ]

    # Outer colored halo behind nodes
    node_glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ng_draw = ImageDraw.Draw(node_glow)
    for cx, cy, r, col, _ in nodes:
        gr = r * 1.55
        ng_draw.ellipse([cx - gr, cy - gr, cx + gr, cy + gr], fill=(*col, 140))
    node_glow = node_glow.filter(ImageFilter.GaussianBlur(radius=int(S * 0.034)))
    canvas = Image.alpha_composite(canvas, node_glow)

    # Crisp nodes with dark studio ring separation
    ndraw = ImageDraw.Draw(canvas)
    for cx, cy, r, col, _ in nodes:
        ring = r + 0.52 * scale
        ndraw.ellipse([cx - ring, cy - ring, cx + ring, cy + ring], fill=(11, 18, 34, 235))
        ndraw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(*col, 255))

    # Soft blurred specular highlights inside each node
    spec_layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(spec_layer)
    for cx, cy, r, _, hi in nodes:
        hr = r * 0.42
        hx = cx - r * 0.28
        hy = cy - r * 0.28
        sdraw.ellipse([hx - hr, hy - hr, hx + hr, hy + hr], fill=(*hi, 175))
    spec_layer = spec_layer.filter(ImageFilter.GaussianBlur(radius=int(S * 0.014)))
    canvas = Image.alpha_composite(canvas, spec_layer)

    # Re-apply rounded square alpha clip cleanly
    final_img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    final_img.paste(canvas, (0, 0), mask)
    return final_img


def main() -> None:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    master = build_icon_image()

    # Save 256x256 PNG preview
    png_256 = master.resize((256, 256), Image.Resampling.LANCZOS)
    png_256.save(PNG_PATH, format="PNG")

    # Save multi-resolution Windows .ico (256, 128, 64, 48, 32, 24, 16)
    ico_sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (24, 24), (16, 16)]
    master.save(ICO_PATH, format="ICO", sizes=ico_sizes)
    print(f"Generated {ICO_PATH} ({ICO_PATH.stat().st_size:,} bytes) and {PNG_PATH}")


if __name__ == "__main__":
    main()
