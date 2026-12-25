#!/usr/bin/env python3
"""
Deterministic Branded Installer Artwork Generator for Embedded Flow Studio
Publisher: Hawfinch Technologies Private Limited

Generates strict 24-bit uncompressed Windows V3 BMP assets (24 bpp, BI_RGB = 0):
  - src-tauri/installer/header.bmp     (150 x 57)  NSIS header bitmap
  - src-tauri/installer/sidebar.bmp    (164 x 314) NSIS welcome/finish bitmap
  - src-tauri/installer/wix-banner.bmp (493 x 58)  WiX MSI top banner
  - src-tauri/installer/wix-dialog.bmp (493 x 312) WiX MSI welcome/finish dialog
"""
import os
import sys
from PIL import Image, ImageDraw, ImageFont

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "src-tauri", "installer")
SCALE = 4

BOLD_FONT_CANDIDATES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
)
REG_FONT_CANDIDATES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/arial.ttf",
)


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Loads a crisp TrueType font or Pillow's built-in scalable FreeType font."""
    candidates = BOLD_FONT_CANDIDATES if bold else REG_FONT_CANDIDATES
    for path in candidates:
        if os.path.isfile(path):
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default(size=size)


def draw_centered_text(
    draw: ImageDraw.ImageDraw,
    text: str,
    cx: float,
    y: float,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    fill: tuple[int, int, int],
) -> None:
    """Draws horizontally centered text using exact bounding-box metrics."""
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    draw.text((cx - tw / 2.0 - bbox[0], y - bbox[1]), text, font=font, fill=fill)


def draw_studio_emblem(
    draw: ImageDraw.ImageDraw,
    x: float,
    y: float,
    size: float,
) -> None:
    """Renders the Embedded Flow Studio rounded blue tile with dataflow silicon mark."""
    rad = size * 0.24
    border_pad = max(2.0, size * 0.03)
    draw.rounded_rectangle(
        [x, y, x + size, y + size],
        radius=rad,
        fill=(37, 99, 235),
    )
    draw.rounded_rectangle(
        [x + border_pad, y + border_pad, x + size - border_pad, y + size - border_pad],
        radius=max(2.0, rad - border_pad),
        fill=(10, 132, 255),
    )

    cx = x + size / 2.0
    cy = y + size / 2.0
    wire_w = max(2, int(round(size * 0.075)))
    arm = size * 0.27
    node_r = size * 0.085
    white = (255, 255, 255)
    soft_white = (219, 234, 254)

    # Orthogonal dataflow bus leads
    draw.line([(cx - arm, cy), (cx + arm, cy)], fill=soft_white, width=wire_w)
    draw.line([(cx, cy - arm), (cx, cy + arm)], fill=soft_white, width=wire_w)
    for dx, dy in ((-arm, 0), (arm, 0), (0, -arm), (0, arm)):
        px, py = cx + dx, cy + dy
        draw.ellipse([px - node_r, py - node_r, px + node_r, py + node_r], fill=soft_white)

    # Central silicon core circle
    core_r = size * 0.19
    draw.ellipse([cx - core_r, cy - core_r, cx + core_r, cy + core_r], fill=white)
    inner_r = size * 0.075
    draw.ellipse([cx - inner_r, cy - inner_r, cx + inner_r, cy + inner_r], fill=(10, 132, 255))


def draw_sidebar_panel(
    img: Image.Image,
    panel_w: int,
    panel_h: int,
) -> None:
    """Draws the Precision Dark Studio vertical sidebar panel onto an RGBA canvas."""
    sw, sh = panel_w * SCALE, panel_h * SCALE
    draw = ImageDraw.Draw(img)

    # Vertical gradient #0B0F19 -> #111827
    top_rgb = (11, 15, 25)
    bot_rgb = (17, 24, 39)
    denom = max(1, sh - 1)
    for py in range(sh):
        t = py / denom
        col = (
            int(top_rgb[0] + (bot_rgb[0] - top_rgb[0]) * t + 0.5),
            int(top_rgb[1] + (bot_rgb[1] - top_rgb[1]) * t + 0.5),
            int(top_rgb[2] + (bot_rgb[2] - top_rgb[2]) * t + 0.5),
            255,
        )
        draw.line([(0, py), (sw - 1, py)], fill=col)

    # Subtle hardware grid dots
    dot_r = max(1, SCALE // 2)
    for gy in range(18 * SCALE, (panel_h - 18) * SCALE, 16 * SCALE):
        for gx in range(16 * SCALE, (panel_w - 12) * SCALE, 16 * SCALE):
            draw.ellipse([gx - dot_r, gy - dot_r, gx + dot_r, gy + dot_r], fill=(38, 50, 68, 120))

    # Corner fiducial accents in Apple Blue
    tick_col = (56, 189, 248, 255)
    tick_len = 8 * SCALE
    pad = 12 * SCALE
    lw = SCALE
    draw.line([(pad, pad), (pad + tick_len, pad)], fill=tick_col, width=lw)
    draw.line([(pad, pad), (pad, pad + tick_len)], fill=tick_col, width=lw)
    draw.line([(sw - pad - tick_len, pad), (sw - pad, pad)], fill=tick_col, width=lw)
    draw.line([(sw - pad, pad), (sw - pad, pad + tick_len)], fill=tick_col, width=lw)
    draw.line([(pad, sh - pad), (pad + tick_len, sh - pad)], fill=tick_col, width=lw)
    draw.line([(pad, sh - pad - tick_len), (pad, sh - pad)], fill=tick_col, width=lw)
    draw.line([(sw - pad - tick_len, sh - pad), (sw - pad, sh - pad)], fill=tick_col, width=lw)
    draw.line([(sw - pad, sh - pad - tick_len), (sw - pad, sh - pad)], fill=tick_col, width=lw)

    # Framed emblem card
    cx = sw / 2.0
    card_s = 72 * SCALE
    card_x = cx - card_s / 2.0
    card_y = 34 * SCALE
    draw.rounded_rectangle(
        [card_x, card_y, card_x + card_s, card_y + card_s],
        radius=16 * SCALE,
        fill=(30, 41, 59, 255),
    )
    draw.rounded_rectangle(
        [card_x + SCALE, card_y + SCALE, card_x + card_s - SCALE, card_y + card_s - SCALE],
        radius=15 * SCALE,
        fill=(15, 23, 42, 255),
    )
    draw_studio_emblem(draw, card_x + 9 * SCALE, card_y + 9 * SCALE, 54 * SCALE)

    # Typography
    f_title = load_font(15 * SCALE, bold=True)
    f_sub = load_font(12 * SCALE, bold=True)
    f_badge = load_font(9 * SCALE, bold=True)
    f_small = load_font(9 * SCALE, bold=False)
    f_foot = load_font(8 * SCALE, bold=True)

    draw_centered_text(draw, "EMBEDDED", cx, 122 * SCALE, f_title, (248, 250, 252))
    draw_centered_text(draw, "FLOW STUDIO", cx, 143 * SCALE, f_sub, (148, 163, 184))

    rule_w = 56 * SCALE
    draw.rectangle([cx - rule_w / 2.0, 168 * SCALE, cx + rule_w / 2.0, 169 * SCALE], fill=(10, 132, 255, 220))

    pill_w, pill_h = 98 * SCALE, 20 * SCALE
    draw.rounded_rectangle(
        [cx - pill_w / 2.0, 181 * SCALE, cx + pill_w / 2.0, 181 * SCALE + pill_h],
        radius=6 * SCALE,
        fill=(23, 37, 64, 255),
        outline=(37, 99, 235, 180),
        width=SCALE,
    )
    draw_centered_text(draw, "DESKTOP IDE", cx, 186 * SCALE, f_badge, (96, 165, 250))

    draw_centered_text(draw, "VISUAL FIRMWARE", cx, 217 * SCALE, f_small, (148, 163, 184))
    draw_centered_text(draw, "WORKBENCH", cx, 231 * SCALE, f_small, (148, 163, 184))

    draw_centered_text(draw, "HAWFINCH", cx, (panel_h - 36) * SCALE, f_foot, (148, 163, 184))
    draw_centered_text(draw, "TECHNOLOGIES", cx, (panel_h - 24) * SCALE, f_foot, (128, 144, 168))


def save_bmp24(img_rgba: Image.Image, target_size: tuple[int, int], dst_path: str) -> None:
    """Downsamples with LANCZOS and writes a strict 24-bit uncompressed Windows V3 BMP."""
    resized = img_rgba.resize(target_size, Image.Resampling.LANCZOS).convert("RGB")
    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    resized.save(dst_path, format="BMP")
    verify_bmp(dst_path, target_size[0], target_size[1])
    print(f"[OK] {os.path.relpath(dst_path, PROJECT_ROOT)} ({target_size[0]}x{target_size[1]})")


def verify_bmp(file_path: str, expected_w: int, expected_h: int) -> None:
    """Verifies Windows V3 DIB header, dimensions, 24-bit RGB depth, and BI_RGB (0)."""
    with open(file_path, "rb") as fh:
        hdr = fh.read(54)
    if len(hdr) < 54 or hdr[0:2] != b"BM":
        raise ValueError(f"Invalid BMP signature in {file_path}")
    dib_size = int.from_bytes(hdr[14:18], "little")
    width = int.from_bytes(hdr[18:22], "little")
    height = int.from_bytes(hdr[22:26], "little")
    bpp = int.from_bytes(hdr[28:30], "little")
    comp = int.from_bytes(hdr[30:34], "little")
    if dib_size != 40:
        raise ValueError(f"Expected V3 DIB header (40 bytes) in {file_path}, got {dib_size}")
    if (width, height) != (expected_w, expected_h):
        raise ValueError(f"Expected {expected_w}x{expected_h} in {file_path}, got {width}x{height}")
    if bpp != 24 or comp != 0:
        raise ValueError(f"Expected 24-bit BI_RGB in {file_path}, got {bpp}-bit comp={comp}")


def render_top_banner(width: int, height: int, dst_path: str) -> None:
    """Renders NSIS header (150x57) or WiX top banner (493x58) with right-aligned emblem."""
    img = Image.new("RGBA", (width * SCALE, height * SCALE), (255, 255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, (height - 1) * SCALE, width * SCALE, height * SCALE], fill=(226, 232, 240, 255))
    tile = 40 * SCALE
    x0 = (width - 51) * SCALE
    y0 = ((height - 40) // 2) * SCALE
    draw_studio_emblem(draw, x0, y0, tile)
    save_bmp24(img, (width, height), dst_path)


def main() -> int:
    print("=== Generating Embedded Flow Studio Installer BMP Assets ===")
    render_top_banner(150, 57, os.path.join(OUT_DIR, "header.bmp"))
    render_top_banner(493, 58, os.path.join(OUT_DIR, "wix-banner.bmp"))

    sidebar = Image.new("RGBA", (164 * SCALE, 314 * SCALE), (11, 15, 25, 255))
    draw_sidebar_panel(sidebar, 164, 314)
    save_bmp24(sidebar, (164, 314), os.path.join(OUT_DIR, "sidebar.bmp"))

    dialog = Image.new("RGBA", (493 * SCALE, 312 * SCALE), (255, 255, 255, 255))
    draw_sidebar_panel(dialog, 164, 312)
    ddraw = ImageDraw.Draw(dialog)
    ddraw.rectangle([164 * SCALE, 0, 165 * SCALE, 312 * SCALE], fill=(203, 213, 225, 255))
    ddraw.rectangle([164 * SCALE, 311 * SCALE, 493 * SCALE, 312 * SCALE], fill=(226, 232, 240, 255))
    save_bmp24(dialog, (493, 312), os.path.join(OUT_DIR, "wix-dialog.bmp"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
