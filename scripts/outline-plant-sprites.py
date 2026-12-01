"""Build matching fine outlines for the idle and action textures."""

from math import ceil, hypot
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


ASSETS = Path(__file__).resolve().parents[1] / 'dist' / 'assets'
INK = (21, 19, 16)
ACTION_TILE = 224


def thin_squash_edge(sprite, bridge_size):
    rgba = np.array(sprite)
    transparent = rgba[:, :, 3] < 40
    dark = rgba[:, :, :3].max(axis=2) <= 100
    edge = transparent
    while True:
        # Reach old ink only from the transparent background. Enclosed
        # details such as the eyes and mouth keep their original colors.
        expanded = Image.fromarray(edge).convert('L').filter(ImageFilter.MaxFilter(3))
        nearby = np.asarray(expanded) != 0
        next_edge = transparent | (nearby & dark)
        if np.array_equal(edge, next_edge):
            # The old ink also connects the stem to the fruit. Close narrow
            # gaps in the remaining silhouette before clearing exposed ink.
            body = Image.fromarray((~edge) & (rgba[:, :, 3] >= 128)).convert('L')
            bridged = body.filter(ImageFilter.MaxFilter(bridge_size)).filter(ImageFilter.MinFilter(bridge_size))
            rgba[edge & ((np.asarray(bridged) == 0) | transparent), 3] = 0
            return Image.fromarray(rgba)
        edge = next_edge


def outlined(sprite, thickness):
    alpha = np.asarray(sprite.getchannel('A'), dtype=np.float32)
    alpha = np.where(alpha >= 64, alpha, 0)
    pad = ceil(thickness + .5)
    height, width = alpha.shape
    enlarged = np.zeros((height + 2 * pad, width + 2 * pad), dtype=np.float32)
    for dy in range(-pad, pad + 1):
        for dx in range(-pad, pad + 1):
            coverage = min(1, thickness + .5 - hypot(dx, dy))
            if coverage <= 0:
                continue
            target = enlarged[pad + dy:pad + dy + height, pad + dx:pad + dx + width]
            np.maximum(target, alpha * coverage, out=target)
    expanded = enlarged[pad:pad + height, pad:pad + width]
    border = Image.new('RGBA', sprite.size, (*INK, 0))
    border.putalpha(Image.fromarray(np.rint(expanded).astype(np.uint8)))
    return Image.alpha_composite(border, sprite)


def portrait(img, squash):
    if squash:
        img = thin_squash_edge(img, 15)
    pad = 4
    width, height = img.size
    # Preserve the texture dimensions used by the cards and the battle rig.
    # Leave enough transparent border for the stroke on tightly cut sprites.
    content = img.resize((width - 2 * pad, height - 2 * pad), Image.Resampling.LANCZOS)
    tile = Image.new('RGBA', img.size)
    tile.paste(content, (pad, pad))
    return outlined(tile, 2.9)


def actions(img, squash):
    atlas = Image.new('RGBA', img.size)
    for y in range(0, img.height, ACTION_TILE):
        for x in range(0, img.width, ACTION_TILE):
            frame = img.crop((x, y, x + ACTION_TILE, y + ACTION_TILE))
            if squash:
                frame = thin_squash_edge(frame, 9)
            atlas.paste(outlined(frame, 1.5), (x, y))
    return atlas


def build(source, target, render):
    target.mkdir(exist_ok=True)
    for path in sorted(source.glob('*.webp')):
        if path.stem in ('dog', 'sun'):
            continue
        with Image.open(path) as original:
            sprite = render(original.convert('RGBA'), path.stem == 'squash')
        sprite.save(target / path.name, quality=90, method=6)


if __name__ == '__main__':
    build(ASSETS / 'sprites-v1', ASSETS / 'sprites-v2', portrait)
    build(ASSETS / 'plant-actions-v1', ASSETS / 'plant-actions-v2', actions)
