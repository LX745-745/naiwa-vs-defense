"""Pack nine ImageGen poses into a transparent 3x3 runtime atlas."""

import argparse
import json
from pathlib import Path
from statistics import mean

import numpy as np
from PIL import Image


TILE = 224
BASELINE = 161
REFERENCE_HEIGHT = 124


def silhouette(tile):
    pixels = np.asarray(tile.getchannel('A'))
    y, x = np.nonzero(pixels >= 104)
    if len(x) < 600:
        raise ValueError('frame is missing its character silhouette')
    return x, y


def bounds(tile):
    x, y = silhouette(tile)
    left, top, right, bottom = x.min(), y.min(), x.max() + 1, y.max() + 1
    return int(left), int(top), int(right), int(bottom)


def feet(tile, centered=False):
    x, y = silhouette(tile)
    bottom = np.quantile(y, .998)
    if centered:
        return (x.min() + x.max()) / 2, bottom
    lower = y >= bottom - .14 * (bottom - y.min())
    return np.median(x[lower]), bottom


def tiles_from(path):
    with Image.open(path) as source:
        source = source.convert('RGBA')
    return [
        source.crop((col * source.width // 3, row * source.height // 3,
                     (col + 1) * source.width // 3, (row + 1) * source.height // 3))
        for row in range(3) for col in range(3)
    ]


def pack(name, path, reference_path):
    tiles = tiles_from(path)
    with Image.open(reference_path) as ref:
        reference = ref.convert('RGBA')
    stand = [bounds(tiles[i]) for i in (0, 8)]
    ref_foot = feet(reference, name in ('roll', 'mine'))[0]
    ref_scale = REFERENCE_HEIGHT / reference.height
    anchor_x = TILE / 2 + (ref_foot - reference.width / 2) * ref_scale
    sx = reference.width * ref_scale / mean(r - l for l, t, r, b in stand)
    sy = REFERENCE_HEIGHT / mean(b - t for l, t, r, b in stand)

    atlas = Image.new('RGBA', (TILE * 3, TILE * 3))
    for i, tile in enumerate(tiles):
        center = name in ('roll', 'mine') or (name == 'squash' and 3 <= i <= 7)
        x, y = feet(tile, center)
        alpha = tile.getchannel('A')
        l, t, r, b = alpha.point(lambda a: 255 if a > 20 else 0).getbbox()
        l, t = max(0, l - 2), max(0, t - 2)
        r, b = min(tile.width, r + 2), min(tile.height, b + 2)
        cutout = tile.crop((l, t, r, b))
        cutout = cutout.resize((round((r - l) * sx), round((b - t) * sy)), Image.Resampling.LANCZOS)
        dx, dy = round(anchor_x - (x - l) * sx), round(BASELINE - (y - t) * sy)
        if not (0 <= dx and 0 <= dy and dx + cutout.width <= TILE and dy + cutout.height <= TILE):
            raise ValueError(f'{name} frame {i + 1} exceeds the registered atlas tile')
        atlas.paste(cutout, (i % 3 * TILE + dx, i // 3 * TILE + dy))
    return atlas


def pack_bursts(sources):
    names = ('fire', 'dust', 'berry')
    atlas = Image.new('RGBA', (TILE * 3, TILE * 3 * len(names)))
    for sequence, name in enumerate(names):
        tiles = tiles_from(Path(sources[name]))
        peak = [bounds(tile) for tile in tiles[2:5]]
        boxes = [tile.getchannel('A').point(lambda a: 255 if a > 12 else 0).getbbox()
                 for tile in tiles]
        rises = [max(0, i - 4) * {'fire':6, 'dust':2, 'berry':4}[name]
                 for i in range(len(tiles))]
        scale = min(188 / max(r - l for l, t, r, b in peak),
                    143 / max(b - t for l, t, r, b in peak))
        for box, rise in zip(boxes, rises):
            if box:
                l, t, r, b = box
                scale = min(scale, (TILE - 4) / (r - l), (BASELINE - rise - 2) / (b - t))
        for i, (tile, box, rise) in enumerate(zip(tiles, boxes, rises)):
            if not box:
                continue
            l, t, r, b = box
            cutout = tile.crop(box).resize(
                (max(1, round((r - l) * scale)), max(1, round((b - t) * scale))),
                Image.Resampling.LANCZOS,
            )
            # Keep the center grounded through impact, then lift the wisps.
            x = i % 3 * TILE + (TILE - cutout.width) // 2
            y = (sequence * 3 + i // 3) * TILE + BASELINE - cutout.height - rise
            if cutout.width > TILE or cutout.height + rise > BASELINE:
                raise ValueError(f'{name} frame {i + 1} exceeds the registered atlas tile')
            atlas.paste(cutout, (x, y))
    return atlas


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sources', type=Path, help='JSON object mapping plant IDs to source PNG files')
    parser.add_argument('--bursts', type=Path, help='JSON map for the fire, dust and berry sequence sheets')
    args = parser.parse_args()
    folder = Path(__file__).resolve().parents[1] / 'dist' / 'assets'
    output = folder / 'plant-actions-v1'
    output.mkdir(exist_ok=True)
    for name, path in json.loads(args.sources.read_text(encoding='utf-8')).items():
        atlas = pack(name, Path(path), folder / 'sprites-v1' / f'{name}.webp')
        atlas.save(output / f'{name}.webp', quality=89, method=6)
        print(name)
    if args.bursts:
        atlas = pack_bursts(json.loads(args.bursts.read_text(encoding='utf-8')))
        atlas.save(folder / 'bursts-motion-v1.webp', quality=89, method=6)


if __name__ == '__main__':
    main()
