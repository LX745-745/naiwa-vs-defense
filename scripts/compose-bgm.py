"""Render the game's original 32-bar instrumental loop (NumPy + ffmpeg)."""
from pathlib import Path
import subprocess

import numpy as np

RATE = 44100
BEAT = 0.625  # 96 BPM, four beats per bar.
DURATION = 32 * 4 * BEAT
rng = np.random.default_rng(11052026)
mix = np.zeros((round(RATE * DURATION), 2), dtype=np.float64)


def add(signal, beat, pan=0):
    start = round(beat * BEAT * RATE)
    index = (start + np.arange(len(signal))) % len(mix)
    mix[index, 0] += signal * np.sqrt((1 - pan) / 2)
    mix[index, 1] += signal * np.sqrt((1 + pan) / 2)


def note(midi, beats, instrument, gain):
    t = np.arange(round((beats * BEAT + 0.45) * RATE)) / RATE
    frequency = 440 * 2 ** ((midi - 69) / 12)
    phase = 2 * np.pi * frequency * t
    attack = 1 - np.exp(-t * 140)
    release = np.exp(-np.maximum(t - beats * BEAT, 0) * 15)
    if instrument == 'mallet':
        sound = np.sin(phase) * np.exp(-t * 3.4)
        sound += 0.28 * np.sin(phase * 2.01) * np.exp(-t * 9)
        sound += 0.12 * np.sin(phase * 3.98) * np.exp(-t * 16)
    elif instrument == 'keys':
        sound = np.sin(phase + 0.8 * np.exp(-t * 4) * np.sin(phase * 2))
        sound *= np.exp(-t * 1.8)
    else:
        sound = (np.sin(phase) + 0.24 * np.sin(phase * 2)) * np.exp(-t * 3)
    return sound * attack * release * gain


chords = [(45, [57, 60, 64, 67]), (41, [57, 60, 64, 65]),
          (48, [55, 60, 64, 67]), (40, [56, 59, 62, 64])]
melody = [[(0, 76), (0.75, 72), (1.5, 71), (2.5, 69), (3.25, 72)],
          [(0.5, 69), (1.25, 72), (2, 76), (3, 74)],
          [(0, 67), (1, 72), (1.75, 76), (2.5, 79), (3.25, 76)],
          [(0.5, 74), (1.25, 71), (2, 68), (3, 71)]]

for bar in range(32):
    root, harmony = chords[bar % 4]
    beat = bar * 4
    section = bar // 8
    for offset, pitch in melody[bar % 4]:
        if section == 2:
            pitch -= 12
        if section == 3 and offset > 2:
            pitch += 12
        add(note(pitch, 0.55, 'mallet', 0.19), beat + offset, -0.25)
    for offset in (0.25, 2.25):
        for i, pitch in enumerate(harmony):
            add(note(pitch, 1.15, 'keys', 0.04), beat + offset + i * 0.025, 0.35)
    for offset, pitch in [(0, root), (1.5, root + 12), (2, root + 7), (3.5, root + 12)]:
        add(note(pitch, 0.65, 'bass', 0.18), beat + offset)
    if section in (1, 3):
        for i in range(8):
            add(note(harmony[i % 4] + 12, 0.22, 'keys', 0.025), beat + i / 2, 0.6)
    for i in range(8):
        t = np.arange(round(0.08 * RATE)) / RATE
        noise = rng.standard_normal(len(t))
        noise = np.concatenate(([0], np.diff(noise)))
        add(noise * np.exp(-t * 70) * (0.015 if i % 2 else 0.009), beat + i / 2, 0.55)
    for offset in (0, 2):
        t = np.arange(round(0.24 * RATE)) / RATE
        kick = np.sin(2 * np.pi * (48 * t + 3 * (1 - np.exp(-t * 30))))
        add(kick * np.exp(-t * 22) * 0.15, beat + offset)
    for offset in (1, 3):
        t = np.arange(round(0.12 * RATE)) / RATE
        rim = np.sin(2 * np.pi * 510 * t) + rng.standard_normal(len(t)) * 0.3
        add(rim * np.exp(-t * 55) * 0.035, beat + offset, -0.45)

# Wrap the stereo echo through the loop boundary, including the release tails.
dry = mix.copy()
mix += np.roll(dry[:, ::-1], round(BEAT * 0.75 * RATE), axis=0) * 0.18
mix += np.roll(dry, round(BEAT * 1.5 * RATE), axis=0) * 0.07
mix = np.tanh(mix * 1.5)
mix *= min(0.17 / np.sqrt(np.mean(mix ** 2)), 0.92 / np.max(np.abs(mix)))

output = Path(__file__).resolve().parents[1] / 'dist/assets/audio'


def write_loop(name, signal):
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 's16le',
                    '-ar', str(RATE), '-ac', '2', '-i', 'pipe:0', '-c:a', 'libvorbis',
                    '-q:a', '4', str(output / name)],
                   input=(signal * 32767).astype('<i2').tobytes(), check=True)


# Separate scores share the instrument palette of the lawn loop.
THEMES = {
    'night': (.75, [(45,[57,60,64,71]),(41,[53,57,60,64]),(48,[55,60,64,69]),(43,[55,59,62,67])],
              [(0,2),(1.75,3),(3.25,1)], 'keys'),
    'pool': (.56, [(48,[55,60,64,69]),(50,[57,62,65,72]),(47,[55,59,62,67]),(45,[57,60,64,67])],
             [(0,1),(.75,2),(1.5,3),(2.75,2),(3.5,0)], 'mallet'),
    'roof': (.52, [(43,[55,59,62,67]),(46,[58,62,65,70]),(48,[60,64,67,72]),(50,[57,62,66,72])],
             [(0,1),(.5,2),(1.25,1),(2,3),(3,0),(3.5,2)], 'mallet'),
    'fog': (.68, [(42,[54,57,61,64]),(38,[50,54,57,61]),(47,[54,59,62,66]),(44,[56,59,63,66])],
            [(.5,3),(1.5,1),(3,2)], 'keys'),
}


def theme_loop(beat_seconds, changes, phrase, lead):
    global BEAT, mix
    BEAT = beat_seconds
    mix = np.zeros((round(16 * 4 * BEAT * RATE), 2), dtype=np.float64)
    for bar in range(16):
        root, harmony = changes[bar % len(changes)]
        start = bar * 4
        for offset, degree in phrase:
            pitch = harmony[(degree + (bar // 4) % 2) % 4] + 12
            add(note(pitch, .65, lead, .24), start + offset, -.24)
        for offset in (0, 2.5):
            add(note(root + (7 if offset else 0), 1.0, 'bass', .22), start + offset)
            for i, pitch in enumerate(harmony):
                add(note(pitch, 1.05, 'keys', .065), start + offset + i * .035, .26)
        if lead == 'mallet':
            for offset in (.5, 1.5, 2.5, 3.5):
                add(note(harmony[2] + 12, .18, 'mallet', .055), start + offset, .55)
    dry = mix.copy()
    mix += np.roll(dry[:, ::-1], round(BEAT * .75 * RATE), axis=0) * .22
    mix = np.tanh(mix * 1.8)
    mix *= min(.14 / np.sqrt(np.mean(mix ** 2)), .89 / np.max(np.abs(mix)))
    return mix


if __name__ == '__main__':
    import sys

    if '--themes-only' not in sys.argv:
        write_loop('lawn-bgm-v1.ogg', mix)
    for theme, arrangement in THEMES.items():
        score = theme_loop(*arrangement)
        name = f'bgm-{theme}-v1.ogg'
        write_loop(name, score)
        print(f'{name} {len(score)/RATE:.1f}s')
