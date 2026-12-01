"""Encode the game's existing character art as small, transparent runtime sprites."""

from pathlib import Path

from PIL import Image


assets = Path(__file__).resolve().parents[1] / "dist" / "assets"
target = assets / "sprites-v1"
target.mkdir(exist_ok=True)


def encode(name, image, size=256, trim=True):
    image = image.convert("RGBA")
    if trim:
        box = image.getchannel("A").point(lambda value: 255 if value > 145 else 0).getbbox()
        if not box:
            raise ValueError(f"Empty sprite: {name}")
        left, top, right, bottom = box
        image = image.crop(
            (max(0, left - 2), max(0, top - 2), min(image.width, right + 2), min(image.height, bottom + 2))
        )
    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    image.save(target / f"{name}.webp", quality=88, method=6, exact=True)


with Image.open(assets / "plants.png") as atlas:
    regions = {
        "shooter": (.355, 0, .312, .535),
        "wall": (.667, 0, .333, .535),
        "mine": (0, .535, .355, .465),
        "squash": (.355, .535, .312, .465),
    }
    for name, (x, y, width, height) in regions.items():
        left, top = round(x * atlas.width), round(y * atlas.height)
        encode(name, atlas.crop((left, top, left + round(width * atlas.width), top + round(height * atlas.height))))

for suffix, names in [
    ("a", ["moonlamp", "tandem", "raft", "lobber"]),
    ("b", ["spinner", "comet", "pearls", "dew"]),
]:
    with Image.open(assets / f"expansion-plants-naiwa-{suffix}-v2.png") as atlas:
        x, y = (0, atlas.width // 2, atlas.width), (0, atlas.height // 2, atlas.height)
        for i, name in enumerate(names):
            col, row = i % 2, i // 2
            encode(name, atlas.crop((x[col], y[row], x[col + 1], y[row + 1])))

for name, filename in {
    "sunflower": "sunflower-naikui-v2.png",
    "cactus": "cactus-naici-v1.png",
    "chomp": "chomp-naishi-v1.png",
    "frost": "frost-naidong-v1.png",
    "roll": "roll-naijuan-v1.png",
    "magnet": "magnet-naici-v1.png",
    "dog": "naigou.png",
    "sun": "sun-naidou-v1.png",
}.items():
    with Image.open(assets / filename) as art:
        encode(name, art, size=160 if name == "sun" else 256, trim=name != "sun")
