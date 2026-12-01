"""Build dense, registered action textures from the approved painted poses."""

from pathlib import Path

import cv2
import numpy as np
from PIL import Image


ASSETS = Path(__file__).resolve().parents[1] / 'dist' / 'assets'
SIZE = 176
COLUMNS = 8
SUBSTEPS = 5
GRID_X, GRID_Y = np.meshgrid(np.arange(SIZE, dtype=np.float32), np.arange(SIZE, dtype=np.float32))
GRID = np.dstack((GRID_X, GRID_Y))


def poses_for(path):
    with Image.open(path) as atlas:
        tile = atlas.width // 3
        frames = [atlas.crop((x, y, x + tile, y + tile)).convert('RGBA')
                  for y in range(0, atlas.height, tile) for x in range(0, atlas.width, tile)]
    with Image.open(ASSETS / 'sprites-v2' / path.name) as portrait:
        stand = Image.new('RGBA', (tile, tile))
        height = round(124 * tile / 224)
        width = round(height * portrait.width / portrait.height)
        stand.paste(portrait.convert('RGBA').resize((width, height), Image.Resampling.LANCZOS),
                    ((tile - width) // 2, round(161 * tile / 224) - height))
    return [clean_pose(pose.resize((SIZE, SIZE), Image.Resampling.LANCZOS))
            for pose in (stand, *frames[1:], stand)]


def clean_pose(pose):
    pixels = np.array(pose)
    alpha = pixels[:, :, 3]
    count, ids, stats, _ = cv2.connectedComponentsWithStats((alpha >= 80).astype(np.uint8))
    if count <= 2:
        return pose
    areas = stats[:, cv2.CC_STAT_AREA]
    largest = areas[1:].max()
    main = (ids != 0) & (areas[ids] >= max(8, largest*.028))
    nearby = cv2.dilate(main.astype(np.uint8), np.ones((7, 7), np.uint8))
    alpha[nearby == 0] = 0
    return Image.fromarray(pixels)


def match_image(premult):
    rgb = premult[:, :, :3] + (1 - premult[:, :, 3:4]) * .36
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    # Include the alpha edge so tracking follows the silhouette as well as the face.
    gray = gray*.82 + premult[:, :, 3]*.18
    return np.rint(gray * 255).astype(np.uint8)


def warp_coords(flow, progress):
    coords = GRID - flow * progress
    for _ in range(2):
        sampled = cv2.remap(flow, coords, None, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        coords = GRID - sampled * progress
    return coords


def signed_edge(surface):
    inside = (surface[:, :, 3] >= .37).astype(np.uint8)
    return cv2.distanceTransform(inside, cv2.DIST_L2, 3) - cv2.distanceTransform(1 - inside, cv2.DIST_L2, 3)


def between(first, second, tracker):
    surfaces = [np.array(image, dtype=np.float32)/255 for image in (first, second)]
    for surface in surfaces:
        surface[:, :, :3] *= surface[:, :, 3:4]
    left, right = (match_image(surface) for surface in surfaces)
    near_edge, far_edge = (signed_edge(surface) for surface in surfaces)
    forward = np.clip(tracker.calc(left, right, None), -SIZE*.24, SIZE*.24)
    backward = np.clip(tracker.calc(right, left, None), -SIZE*.24, SIZE*.24)
    for step in range(1, SUBSTEPS):
        mix = step / SUBSTEPS
        from_coords, to_coords = warp_coords(forward, mix), warp_coords(backward, 1-mix)
        a = cv2.remap(surfaces[0], from_coords, None, cv2.INTER_LINEAR)
        b = cv2.remap(surfaces[1], to_coords, None, cv2.INTER_LINEAR)
        first_alpha, second_alpha = a[:, :, 3], b[:, :, 3]
        first_color = a[:, :, :3] / np.maximum(first_alpha[:, :, None], 1/255)
        second_color = b[:, :, :3] / np.maximum(second_alpha[:, :, None], 1/255)
        opacity = first_alpha*(1-mix) + second_alpha*mix
        color_mix = second_alpha*mix / np.maximum(opacity, 1/255)
        # For high-contrast details such as the mouth closing, prefer the
        # nearest warped painting instead of superimposing two expressions.
        differs = np.max(np.abs(first_color-second_color), axis=2)
        contrast = np.clip((differs-.16)*3.2, 0, 1) * np.minimum(first_alpha, second_alpha)
        closest = np.clip(.5 + (color_mix-.5)*3.5, 0, 1)
        color_mix += (closest-color_mix)*contrast
        color = first_color + (second_color-first_color)*color_mix[:, :, None]
        # Inside aligned areas keep translucent shading. In newly exposed
        # areas constrain the blend to a single moving silhouette.
        da = cv2.remap(near_edge, from_coords, None, cv2.INTER_LINEAR, borderValue=-SIZE)
        db = cv2.remap(far_edge, to_coords, None, cv2.INTER_LINEAR, borderValue=-SIZE)
        edge = np.clip((da*(1-mix) + db*mix)*.52 + .75, 0, 1)
        overlap = np.clip(np.minimum(first_alpha, second_alpha)*4, 0, 1)
        solid = np.maximum(first_alpha, second_alpha)
        opacity = np.maximum(opacity, np.where(solid>.88, solid*edge, 0))
        alpha = opacity * (edge + overlap*(1-edge))
        blended = np.dstack((color,alpha))
        yield Image.fromarray(np.rint(np.clip(blended, 0, 1)*255).astype(np.uint8))


def main():
    cv2.setNumThreads(1)
    tracker = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    target = ASSETS / 'plant-actions-v3'
    target.mkdir(exist_ok=True)
    for path in sorted((ASSETS / 'plant-actions-v2').glob('*.webp')):
        keys = poses_for(path)
        frames = [keys[0]]
        for first, second in zip(keys, keys[1:]):
            frames.extend(between(first, second, tracker))
            frames.append(second)
        if path.stem == 'roll':
            frames.extend(between(keys[7], keys[4], tracker))
        rows = (len(frames) + COLUMNS - 1) // COLUMNS
        atlas = Image.new('RGBA', (COLUMNS*SIZE, rows*SIZE))
        for index, image in enumerate(frames):
            atlas.paste(image, ((index % COLUMNS)*SIZE, (index // COLUMNS)*SIZE))
        atlas.save(target/path.name, quality=87, method=4)
        print(path.stem, len(frames), flush=True)


if __name__ == '__main__':
    main()
