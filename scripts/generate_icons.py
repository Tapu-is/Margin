"""Generate Margin's dark PWA icons from the same OMR-sheet mark used in the app.

Run from the project root: python3 scripts/generate_icons.py
Requires Pillow (PIL).
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

BOARD = "#0C1820"
DESK = "#132530"
RULE = "#2A4450"
SLATE = "#A7B8BE"
AMBER = "#F4D35E"
CORAL = "#FF7A7A"


def rounded_rule(draw: ImageDraw.ImageDraw, xy: tuple[int, int, int, int], radius: int, fill: str) -> None:
    draw.rounded_rectangle(xy, radius=radius, fill=fill)


def render(size: int, *, maskable: bool = False) -> Image.Image:
    scale = 4
    s = size * scale
    img = Image.new("RGB", (s, s), BOARD)
    draw = ImageDraw.Draw(img)

    def p(value: float) -> int:
        return int(round(value * s / 512))

    # Card inset. Maskable icons keep the mark inside the central safe zone and skip the rounded tile.
    if maskable:
        inset, radius = 24, 0
    else:
        inset, radius = 40, 92

    tile = (p(inset), p(inset), p(512 - inset), p(512 - inset))
    if radius > 0:
        rounded_rule(draw, tile, p(radius), DESK)
        draw.rounded_rectangle(tile, radius=p(radius), outline=RULE, width=p(12))
    else:
        draw.rounded_rectangle((p(28), p(28), p(484), p(484)), radius=p(80), fill=DESK)
        draw.rounded_rectangle((p(28), p(28), p(484), p(484)), radius=p(80), outline=RULE, width=p(12))

    # Ruled lines
    line_w = p(11)
    for y in (162, 256, 350):
        draw.rounded_rectangle((p(118), p(y) - line_w // 2, p(398), p(y) + line_w // 2), radius=line_w // 2, fill=RULE)

    # Coral margin rule
    draw.rounded_rectangle((p(196) - p(9), p(98), p(196) + p(9), p(414)), radius=p(9), fill=CORAL)

    # Three OMR bubbles: empty, filled, empty
    radius_bubble = p(38)
    stroke = p(15)
    for index, cy in enumerate((162, 256, 350)):
        cx = 326
        box = (p(cx) - radius_bubble, p(cy) - radius_bubble, p(cx) + radius_bubble, p(cy) + radius_bubble)
        if index == 1:
            draw.ellipse(box, fill=AMBER)
        else:
            draw.ellipse(box, outline=SLATE, width=stroke)

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    render(192).save(OUT / "icon-192.png", optimize=True)
    render(512).save(OUT / "icon-512.png", optimize=True)
    render(512, maskable=True).save(OUT / "icon-maskable-512.png", optimize=True)
    render(180).save(OUT / "apple-touch-icon.png", optimize=True)
    print("Wrote icons to", OUT)


if __name__ == "__main__":
    main()
