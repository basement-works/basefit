"""
Regenerates every raster brand asset from the mark's geometry (same as
src/renderer/src/components/Logo.tsx and web/src/components/brand.tsx):

  build/icon.ico, build/icon.png             app + installer icon
  resources/icon.png, resources/icon-256.png window / taskbar icon
  resources/icon.svg                         vector source
  build/installerSidebar.bmp, uninstallerSidebar.bmp, installerHeader.bmp
  docs/banner.jpg                            README banner

Run from the repo root:  python scripts/brand-assets.py   (needs Pillow)
Everything is drawn at 4x and downsampled, so edges stay crisp at every size.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
TILE = (20, 20, 23)
PAPER = (251, 250, 247)
LINE = (228, 225, 217)
INK = (20, 20, 23)
MUTED = (95, 94, 102)
EMBER = [(255, 138, 61), (255, 79, 109), (177, 77, 255)]
BARS = [(8, 8.5, 9.5), (8, 14, 16), (8, 19.5, 16)]  # x, y, width on the 32 grid; height 4


def ember_at(t: float):
    """The ember gradient (stops 0, .55, 1) at position t in [0, 1]."""
    if t <= 0.55:
        a, b, u = EMBER[0], EMBER[1], t / 0.55
    else:
        a, b, u = EMBER[1], EMBER[2], (t - 0.55) / 0.45
    return tuple(round(a[i] + (b[i] - a[i]) * u) for i in range(3))


def ember_strip(w: int, h: int) -> Image.Image:
    strip = Image.new("RGB", (w, 1))
    for x in range(w):
        strip.putpixel((x, 0), ember_at(x / max(1, w - 1)))
    return strip.resize((w, h))


def mark(size: int, pad: float = 0) -> Image.Image:
    """The tile mark, `pad` as a fraction of the size left transparent around it."""
    S = size * 4
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    inset = S * pad
    u = (S - 2 * inset) / 32  # one grid unit
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([inset, inset, S - inset - 1, S - inset - 1], radius=8 * u, fill=TILE)
    for i, (x, y, w) in enumerate(BARS):
        box = [inset + x * u, inset + y * u, inset + (x + w) * u, inset + (y + 4) * u]
        if i == 0:
            bw, bh = round(box[2] - box[0]), round(box[3] - box[1])
            mask = Image.new("L", (bw, bh), 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, bw - 1, bh - 1], radius=bh / 2, fill=255)
            img.paste(ember_strip(bw, bh), (round(box[0]), round(box[1])), mask)
        else:
            d.rounded_rectangle(box, radius=2 * u, fill=(255, 255, 255))
    return img.resize((size, size), Image.LANCZOS)


def font(names: list[str], size: int):
    for n in names:
        p = Path("C:/Windows/Fonts") / n
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default(size)


SEMIBOLD = ["seguisb.ttf", "segoeuib.ttf"]
MONO = ["CascadiaMono.ttf", "consola.ttf"]


def paste_mark(canvas: Image.Image, size: int, xy):
    m = mark(size)
    canvas.paste(m, xy, m)


def wordmark(canvas: Image.Image, x: int, y: int, h: int):
    """Mark + 'Basefit', vertically centred on y + h/2."""
    paste_mark(canvas, h, (x, y))
    d = ImageDraw.Draw(canvas)
    f = font(SEMIBOLD, round(h * 0.78))
    d.text((x + round(h * 1.32), y + h / 2), "Basefit", font=f, fill=INK, anchor="lm")


def ember_text(canvas: Image.Image, xy, text: str, f):
    """Text filled with the ember gradient."""
    d = ImageDraw.Draw(canvas)
    l, t, r, b = d.textbbox(xy, text, font=f, anchor="ls")
    mask = Image.new("L", canvas.size, 0)
    ImageDraw.Draw(mask).text(xy, text, font=f, fill=255, anchor="ls")
    canvas.paste(ember_strip(r - l, b - t + 10), (l, t), mask.crop((l, t, r, b + 10)))
    return r


def frame_lines(canvas: Image.Image, margin: int):
    d = ImageDraw.Draw(canvas)
    w, h = canvas.size
    d.line([(margin, 0), (margin, h)], fill=LINE, width=2)
    d.line([(w - margin, 0), (w - margin, h)], fill=LINE, width=2)


def main():
    build, res, docs = ROOT / "build", ROOT / "resources", ROOT / "docs"

    big = mark(1024, pad=1 / 34)  # same padding as logoSvg's -1..33 viewBox
    big.resize((512, 512), Image.LANCZOS).save(build / "icon.png")
    big.resize((512, 512), Image.LANCZOS).save(res / "icon.png")
    big.resize((256, 256), Image.LANCZOS).save(res / "icon-256.png")
    # Small sizes drawn natively rather than shrunk, so 16/24px stay sharp.
    sizes = [16, 24, 32, 48, 64, 128, 256]
    frames = [mark(s, pad=1 / 34) for s in sizes]
    frames[-1].save(build / "icon.ico", sizes=[(s, s) for s in sizes], append_images=frames[:-1])

    bars = "".join(
        f'<rect x="{x}" y="{y}" width="{w}" height="4" rx="2" fill="{"url(#g)" if i == 0 else "#fff"}"/>' for i, (x, y, w) in enumerate(BARS)
    )
    (res / "icon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="-1 -1 34 34">'
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff8a3d"/><stop offset="0.55" stop-color="#ff4f6d"/><stop offset="1" stop-color="#b14dff"/></linearGradient></defs>'
        '<rect width="32" height="32" rx="8" fill="#141417"/>'
        '<rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" stroke="#fff" stroke-opacity="0.08"/>' + bars + "</svg>",
        encoding="utf8",
    )

    # NSIS sidebar (164x314): paper, frame hairline, mark, name, ember rule at the foot.
    for name in ("installerSidebar.bmp", "uninstallerSidebar.bmp"):
        sb = Image.new("RGB", (164, 314), PAPER)
        d = ImageDraw.Draw(sb)
        d.line([(16, 0), (16, 314)], fill=LINE)
        paste_mark(sb, 44, (30, 36))
        d.text((30, 98), "Basefit", font=font(SEMIBOLD, 24), fill=INK)
        d.text((30, 130), "Storage, kept healthy.", font=font(SEMIBOLD, 11), fill=MUTED)
        d.text((30, 286), "uninstall" if name.startswith("un") else "setup", font=font(MONO, 10), fill=(154, 152, 160))
        sb.paste(ember_strip(164, 3), (0, 311))
        sb.save(build / name)

    hd = Image.new("RGB", (150, 57), (255, 255, 255))
    paste_mark(hd, 30, (110, 13))
    hd.save(build / "installerHeader.bmp")

    # README banner (2560x880).
    W, H = 2560, 880
    bn = Image.new("RGB", (W, H), PAPER)
    frame_lines(bn, 200)
    d = ImageDraw.Draw(bn)
    d.line([(0, 120), (W, 120)], fill=LINE, width=2)
    d.line([(0, H - 120), (W, H - 120)], fill=LINE, width=2)
    wordmark(bn, 280, 200, 72)
    title = font(SEMIBOLD, 136)
    x = 280
    d.text((x, 560), "Storage, kept ", font=title, fill=INK, anchor="ls")
    x = d.textbbox((x, 560), "Storage, kept ", font=title, anchor="ls")[2]
    x = ember_text(bn, (x, 560), "healthy", title)
    d.text((x, 560), ".", font=title, fill=INK, anchor="ls")
    d.text((284, 650), "Find what fills your drives and clear it safely —\non your PC and anything you plug in.", font=font(SEMIBOLD, 40), fill=MUTED, anchor="ls")
    d.text((280, H - 60), "windows 10 & 11  /  free  /  open source", font=font(MONO, 30), fill=(154, 152, 160), anchor="ls")
    # The mark, large, on the right.
    paste_mark(bn, 360, (W - 200 - 120 - 360, 260))
    bn.paste(ember_strip(W, 8), (0, H - 8))
    bn.save(docs / "banner.jpg", quality=92)

    print("brand assets written")


if __name__ == "__main__":
    main()
