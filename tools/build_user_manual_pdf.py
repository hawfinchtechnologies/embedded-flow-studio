#!/usr/bin/env python3
"""
Builds the print-ready Embedded Flow Studio User Manual PDF from MkDocs sources.
Writes both dist/Embedded-Flow-Studio-User-Manual.pdf and
docs/assets/Embedded-Flow-Studio-User-Manual.pdf.
"""
from __future__ import annotations

import html
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

import markdown

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = PROJECT_ROOT / "docs"
MANUAL_DIR = DOCS_DIR / "manual"
THEME_CSS = PROJECT_ROOT / "tools" / "manual_pdf_theme.css"
OUT_DIST = PROJECT_ROOT / "dist" / "Embedded-Flow-Studio-User-Manual.pdf"
OUT_ASSETS = DOCS_DIR / "assets" / "Embedded-Flow-Studio-User-Manual.pdf"

CHAPTERS = [
    ("01-welcome-and-setup.md", "Chapter 1", "Welcome & Setup"),
    ("02-workspace-tour.md", "Chapter 2", "Tour of the Workspace"),
    ("03-hands-on-examples.md", "Chapter 3", "Hands-On Examples"),
    ("04-simulation-and-validation.md", "Chapter 4", "Testing Before You Plug In"),
    ("05-uploading-and-monitoring.md", "Chapter 5", "Uploading & Reading Live Data"),
    ("06-block-reference.md", "Chapter 6", "Complete Block Reference"),
    ("07-studio-tools-and-security.md", "Chapter 7", "Organizing, Sharing & Protecting Projects"),
    ("08-hardware-and-preferences.md", "Chapter 8", "Boards, Safe Pins & Preferences"),
    ("09-troubleshooting-and-glossary.md", "Chapter 9", "Troubleshooting & Glossary"),
]
CHAPTER_ANCHOR = {fname: f"ch-{idx:02d}" for idx, (fname, _, _) in enumerate(CHAPTERS, start=1)}

COVER_ART_SVG = (
    '<svg viewBox="0 0 620 154" width="100%" xmlns="http://www.w3.org/2000/svg">'
    '<rect x="1" y="1" width="618" height="152" rx="14" fill="#FFFFFF" stroke="#E5E5EA" stroke-width="1.2"/>'
    '<rect x="28" y="34" width="144" height="86" rx="10" fill="#F8FAFC" stroke="#0969DA" stroke-width="1.4"/>'
    '<circle cx="48" cy="56" r="6" fill="#0969DA"/>'
    '<text x="62" y="60" font-family="sans-serif" font-size="11.5" font-weight="700" fill="#1D1D1F">Sensor Input</text>'
    '<rect x="42" y="74" width="114" height="28" rx="6" fill="#FFFFFF" stroke="#E5E5EA"/>'
    '<text x="99" y="92" text-anchor="middle" font-family="monospace" font-size="10" fill="#515154">GPIO 34 · 3.3V</text>'
    '<path d="M172 77 L236 77" stroke="#D97706" stroke-width="2.5" fill="none"/>'
    '<circle cx="204" cy="77" r="4" fill="#D97706"/>'
    '<rect x="236" y="34" width="144" height="86" rx="10" fill="#F8FAFC" stroke="#7C3AED" stroke-width="1.4"/>'
    '<circle cx="256" cy="56" r="6" fill="#7C3AED"/>'
    '<text x="270" y="60" font-family="sans-serif" font-size="11.5" font-weight="700" fill="#1D1D1F">Signal Logic</text>'
    '<rect x="250" y="74" width="114" height="28" rx="6" fill="#FFFFFF" stroke="#E5E5EA"/>'
    '<text x="307" y="92" text-anchor="middle" font-family="monospace" font-size="10" fill="#515154">Filter &amp; Limit</text>'
    '<path d="M380 77 L444 77" stroke="#16A34A" stroke-width="2.5" fill="none"/>'
    '<circle cx="412" cy="77" r="4" fill="#16A34A"/>'
    '<rect x="444" y="34" width="148" height="86" rx="10" fill="#F8FAFC" stroke="#16A34A" stroke-width="1.4"/>'
    '<circle cx="464" cy="56" r="6" fill="#16A34A"/>'
    '<text x="478" y="60" font-family="sans-serif" font-size="11.5" font-weight="700" fill="#1D1D1F">Board Action</text>'
    '<rect x="458" y="74" width="120" height="28" rx="6" fill="#FFFFFF" stroke="#E5E5EA"/>'
    '<text x="518" y="92" text-anchor="middle" font-family="monospace" font-size="10" fill="#515154">Relay &amp; Cloud</text>'
    '</svg>'
)


def read_version() -> str:
    return (PROJECT_ROOT / "VERSION").read_text(encoding="utf-8").strip()


def find_balanced_div_end(html_text: str, start_idx: int) -> int:
    """Returns the closing index right after the matching </div> for start_idx."""
    depth = 0
    for match in re.finditer(r"<div\b|</div>", html_text[start_idx:]):
        depth += 1 if match.group(0) == "<div" else -1
        if depth == 0:
            return start_idx + match.end()
    return len(html_text)


def transform_tabbed_blocks(body_html: str) -> str:
    """Turns MkDocs pymdownx.tabbed radio sets into stacked cards for print."""
    out: list[str] = []
    pos = 0
    marker = '<div class="tabbed-set'
    while True:
        idx = body_html.find(marker, pos)
        if idx == -1:
            out.append(body_html[pos:])
            break
        out.append(body_html[pos:idx])
        end_idx = find_balanced_div_end(body_html, idx)
        segment = body_html[idx:end_idx]
        labels = re.findall(r"<label[^>]*>(.*?)</label>", segment, re.DOTALL)
        blocks_start = segment.find('<div class="tabbed-content">')
        extracted: list[str] = []
        if blocks_start != -1:
            content_part = segment[blocks_start:]
            b_marker = '<div class="tabbed-block">'
            b_pos = 0
            while (bi := content_part.find(b_marker, b_pos)) != -1:
                b_end = find_balanced_div_end(content_part, bi)
                extracted.append(content_part[bi + len(b_marker) : b_end - 6].strip())
                b_pos = b_end
        if labels and len(extracted) == len(labels):
            cards = ['<div class="os-tabs-stack">']
            for lbl, body in zip(labels, extracted):
                cards.append(
                    f'<div class="os-tab-card"><div class="os-tab-label">{lbl.strip()}</div>'
                    f'<div class="os-tab-body">{body}</div></div>'
                )
            cards.append("</div>")
            out.append("\n".join(cards))
        else:
            out.append(segment)
        pos = end_idx
    return "".join(out)


def rewrite_images_and_links(body_html: str) -> str:
    """Resolves manual image paths to file:// URIs, wraps figures, and rewrites chapter links."""
    def _fig_replace(m: re.Match[str]) -> str:
        alt, src, cap = html.escape(m.group(1)), m.group(2), m.group(3)
        if src.startswith("images/"):
            src = (MANUAL_DIR / src).resolve().as_uri()
        cap_html = f'<figcaption class="manual-caption">{cap.strip()}</figcaption>' if cap else ""
        return f'<figure class="manual-figure"><img src="{src}" alt="{alt}"/>{cap_html}</figure>'

    body_html = re.sub(
        r'<p><img[^>]*alt="([^"]*)"[^>]*src="([^"]+)"[^>]*/?></p>\s*(?:<p><em>(.*?)</em></p>)?',
        _fig_replace,
        body_html,
        flags=re.DOTALL,
    )
    body_html = re.sub(
        r'src="(images/[^"]+)"',
        lambda m: f'src="{(MANUAL_DIR / m.group(1)).resolve().as_uri()}"',
        body_html,
    )
    for fname, anchor in CHAPTER_ANCHOR.items():
        body_html = re.sub(rf'href="{re.escape(fname)}(?:#[^"]*)?"', f'href="#{anchor}"', body_html)
    body_html = re.sub(r'href="(?:\.\./)?USER_MANUAL\.md(?:#[^"]*)?"', 'href="#toc"', body_html)
    # Strip any remaining relative or file:// links so Chromium never embeds local /home/ paths into PDF URIs.
    return re.sub(
        r'<a\b[^>]*href="(?!(?:https?:|mailto:|#))[^"]*"[^>]*>(.*?)</a>',
        r'\1',
        body_html,
        flags=re.DOTALL | re.IGNORECASE,
    )


def render_chapters() -> tuple[str, list[tuple[str, str, str, list[str]]]]:
    md = markdown.Markdown(
        extensions=[
            "admonition",
            "pymdownx.details",
            "pymdownx.superfences",
            "pymdownx.highlight",
            "pymdownx.inlinehilite",
            "pymdownx.tabbed",
            "tables",
            "attr_list",
            "md_in_html",
        ],
        extension_configs={"pymdownx.tabbed": {"alternate_style": True}},
    )
    sections_html: list[str] = []
    toc_entries: list[tuple[str, str, str, list[str]]] = []
    for fname, ch_label, title in CHAPTERS:
        raw = (MANUAL_DIR / fname).read_text(encoding="utf-8")
        h2_titles = [
            re.sub(r"`([^`]+)`", r"\1", line[3:].strip())
            for line in raw.splitlines()
            if line.startswith("## ")
        ]
        md.reset()
        compiled = rewrite_images_and_links(transform_tabbed_blocks(md.convert(raw)))
        anchor = CHAPTER_ANCHOR[fname]
        toc_entries.append((anchor, ch_label, title, h2_titles))
        sections_html.append(
            f'<section class="chapter" id="{anchor}">'
            f'<div class="chapter-eyebrow">{html.escape(ch_label)}</div>'
            f"{compiled}</section>"
        )
    return "\n".join(sections_html), toc_entries


def build_html(version: str) -> str:
    css = THEME_CSS.read_text(encoding="utf-8").replace('var(--manual-version, "0.7.5")', f'"{version}"')
    chapters_html, toc_entries = render_chapters()
    icon_uri = (PROJECT_ROOT / "src-tauri" / "icons" / "128x128.png").resolve().as_uri()
    toc_cards = [
        f'<div class="toc-item"><a class="toc-chapter-link" href="#{anchor}">'
        f'<span class="toc-num">{html.escape(ch_label)}</span>'
        f'<span>{html.escape(title)}</span></a>'
        f'<div class="toc-subs">{" · ".join(html.escape(h) for h in h2s)}</div></div>'
        for anchor, ch_label, title, h2s in toc_entries
    ]
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Embedded Flow Studio — User Manual (v{html.escape(version)})</title>
<style>{css}</style>
</head>
<body>
  <section class="cover-page">
    <div>
      <div class="cover-top">
        <div class="cover-brand">
          <img src="{icon_uri}" alt="App icon" style="width:28pt;height:28pt;border-radius:7pt;border:0.8pt solid #D2D2D7;"/>
          <span>Embedded Flow Studio</span>
        </div>
        <span class="cover-pill">Version {html.escape(version)}</span>
      </div>
      <div class="cover-hero">
        <div class="cover-eyebrow">Official Product Guide</div>
        <h1 class="cover-title">Embedded Flow Studio</h1>
        <div class="cover-subtitle">User Manual</div>
        <p class="cover-lead">
          Design, test, and install programs on ESP32, ESP32-S3, ESP32-C3, ESP32-C6,
          ESP8266, Raspberry Pi Pico (RP2040), and STM32 electronics boards by connecting
          clear visual blocks—with live simulation, pin safety checks, and real-time telemetry charts.
        </p>
        <div class="cover-art">{COVER_ART_SVG}</div>
        <div class="cover-meta-grid">
          <div class="cover-meta-card">
            <div class="cover-meta-label">Supported Boards</div>
            <div class="cover-meta-val">ESP32 Family · ESP8266 · RP2040 · STM32</div>
          </div>
          <div class="cover-meta-card">
            <div class="cover-meta-label">Built-In Library</div>
            <div class="cover-meta-val">35 Blocks · 6 Presets · 10 Templates</div>
          </div>
          <div class="cover-meta-card">
            <div class="cover-meta-label">Platforms</div>
            <div class="cover-meta-val">Windows · macOS · Linux</div>
          </div>
        </div>
      </div>
    </div>
    <div class="cover-footer">
      <span>Hawfinch Technologies Private Limited · Apache License 2.0</span>
      <span>Visual Microcontroller Studio &amp; Reference</span>
    </div>
  </section>
  <section class="toc-page" id="toc">
    <div class="toc-eyebrow">User Manual</div>
    <h1 class="toc-title">Contents</h1>
    <div class="toc-list">{"".join(toc_cards)}</div>
  </section>
  {chapters_html}
</body>
</html>
"""


def find_chromium_binary() -> str:
    env_bin = os.environ.get("EFS_CHROMIUM_BIN")
    if env_bin and os.path.isfile(env_bin):
        return env_bin
    pw_root = Path(os.environ.get("PLAYWRIGHT_BROWSERS_PATH", Path.home() / ".cache" / "ms-playwright"))
    for pattern in ("chromium_headless_shell-*/**/chrome-headless-shell", "chromium-*/**/chrome"):
        hits = sorted(pw_root.glob(pattern))
        if hits:
            return str(hits[-1])
    for cand in ("chromium", "google-chrome", "chromium-browser"):
        if found := shutil.which(cand):
            return found
    raise RuntimeError("No Chromium binary found to render the PDF.")


def render_pdf(html_path: Path, out_pdf: Path) -> None:
    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    try:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=find_chromium_binary(),
                headless=True,
                args=["--no-sandbox", "--disable-dev-shm-usage"],
            )
            page = browser.new_page()
            page.goto(html_path.resolve().as_uri(), wait_until="networkidle")
            page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
            page.pdf(path=str(out_pdf), print_background=True, prefer_css_page_size=True)
            browser.close()
        return
    except ImportError:
        pass
    subprocess.run(
        [
            find_chromium_binary(),
            "--headless",
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--no-pdf-header-footer",
            f"--print-to-pdf={out_pdf}",
            html_path.resolve().as_uri(),
        ],
        check=True,
    )


def main() -> int:
    version = read_version()
    html_doc = build_html(version)
    with tempfile.TemporaryDirectory(dir=os.environ.get("KIROCREW_SCRATCH") or None) as tmpdir:
        html_path = Path(tmpdir) / "user-manual.html"
        html_path.write_text(html_doc, encoding="utf-8")
        render_pdf(html_path, OUT_DIST)
    OUT_ASSETS.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(OUT_DIST, OUT_ASSETS)
    print(f"Generated User Manual PDF (v{version}):")
    print(f"  - {OUT_DIST} ({OUT_DIST.stat().st_size} bytes)")
    print(f"  - {OUT_ASSETS} ({OUT_ASSETS.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
