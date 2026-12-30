"""
Looks at the sounds, for whoever cannot listen to them. Of the files `build.py` wrote (their measures in the folder `MEASURES`):

  MEASURES=<folder> <python> judge.py <folder for the pictures> [name …]

A table of each: how long, how loud and how high its peak (as decoded again from the mp3), how much of it is low (under 150 Hz), middle and
high (over 4 kHz), how even the loudness of its takes is, and what is wrong with it. And sheets of pictures: the wave over its spectrum.
"""
import json
import os
import struct
import subprocess
import sys
import zlib
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import numpy as np

from synth import RATE, loudness, steady_loudness

FFMPEG = os.environ.get('FFMPEG', '/opt/homebrew/bin/ffmpeg')
FONT = '/System/Library/Fonts/Helvetica.ttc'
A_SHEET = 30


def decoded(path, columns):
	raw = subprocess.run([FFMPEG, '-hide_banner', '-loglevel', 'error', '-i', path, '-f', 'f32le', '-ar', str(RATE), '-'], capture_output=True, check=True)
	return np.frombuffer(raw.stdout, '<f4').reshape(-1, columns).astype(float)


def shares(sound):
	"""How much of its strength is low, middle, high"""
	power = np.abs(np.fft.rfft(sound.mean(axis=1))) ** 2
	hz = np.fft.rfftfreq(len(sound), 1 / RATE)
	total = power.sum() or 1
	return power[hz < 150].sum() / total, power[(hz >= 150) & (hz < 4000)].sum() / total, power[hz >= 4000].sum() / total


def judged(one):
	sound = decoded(one['path'], one['columns'])
	heard = steady_loudness(sound) if one['steady'] else loudness(sound)
	peak = 20 * np.log10(np.abs(sound).max())
	low, middle, high = shares(sound)
	level = np.abs(sound).max(axis=1)
	wrong = []
	if peak > -0.3:
		wrong.append('clips')
	if one['asked'] is not None and abs(heard - one['asked']) > 1.5:
		wrong.append(f'{heard - one["asked"]:+.1f} LU')
	if level[-steps_of(0.002):].max() > 0.02 and one['name'][:5] not in ('works', 'ambie'):
		wrong.append('ends in a click')
	if abs(sound.mean()) > 0.004:
		wrong.append('leans to one side')
	first = np.argmax(level > np.abs(sound).max() * 0.1) / RATE
	if one['kind'] == 'sound' and first > 0.12:
		wrong.append(f'starts late ({first:.2f} s)')
	return {**one, 'heard': heard, 'peak': peak, 'low': low, 'middle': middle, 'high': high, 'wrong': wrong}


def steps_of(seconds):
	return int(seconds * RATE)


def png(pixels, path):
	"""Rows of (red, green, blue) as a picture"""
	rows = b''.join(b'\0' + row.tobytes() for row in pixels.astype(np.uint8))
	chunk = lambda kind, data: struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
	head = struct.pack('>IIBBBBB', pixels.shape[1], pixels.shape[0], 8, 2, 0, 0, 0)
	with open(path, 'wb') as file:
		file.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', head) + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))


WIDE, WAVE_HIGH, HIGH = 380, 50, 170


def picture(one, folder):
	"""The wave, and under it what is in it: 40 Hz at the foot to 16 kHz at the top, a line at 100, 1000 and 10000, 70 dB from black to white"""
	sound = decoded(one['path'], one['columns']).mean(axis=1)
	window = 2048
	padded = np.concatenate([np.zeros(window // 2), sound, np.zeros(window)])
	starts = np.linspace(0, len(sound), WIDE).astype(int)
	frames = np.abs(np.fft.rfft(padded[starts[:, None] + np.arange(window)] * np.hanning(window), axis=1))
	hz = np.geomspace(16000, 40, HIGH)
	bins = hz / (RATE / window)
	below = bins.astype(int)
	level = frames[:, below] * (1 - (bins - below)) + frames[:, below + 1] * (bins - below)
	shade = np.clip(1 + 20 * np.log10(level / level.max() + 1e-9) / 70, 0, 1).T
	picture_ = np.stack(
		[np.clip(shade * 2 - 0.6, 0, 1), np.clip(shade * 1.7 - 0.5, 0, 1) ** 1.3, np.clip(np.minimum(shade * 2.4, 1.7 - shade * 1.2), 0, 1)],
		axis=2
	) * 255
	for line in (100, 1000, 10000):
		picture_[np.argmin(np.abs(hz - line)), ::6] = 150
	wave = np.zeros((WAVE_HIGH, WIDE, 3))
	for x in range(WIDE):
		stretch = sound[starts[x]:max(starts[min(x + 1, WIDE - 1)], starts[x] + 1)]
		tall = np.abs(stretch).max() if len(stretch) else 0
		half = int(tall * WAVE_HIGH / 2)
		wave[WAVE_HIGH // 2 - half:WAVE_HIGH // 2 + half + 1, x] = 230
	out = os.path.join(folder, f'{one["name"]}_{one["take"]}.png')
	png(np.concatenate([wave, picture_]), out)
	return out


def main(folder, names):
	os.makedirs(folder, exist_ok=True)
	measures = []
	for file in sorted(os.listdir(os.environ['MEASURES'])):
		with open(os.path.join(os.environ['MEASURES'], file)) as opened:
			one = json.load(opened)
		if not names or one['name'] in names:
			measures.append(one)
	with ThreadPoolExecutor(8) as pool:
		table = list(pool.map(judged, measures))
		first = [one for one in table if one['take'] == 1]
		pictures = list(pool.map(lambda one: picture(one, folder), first))
	for one in table:
		parts = f'{one["low"]:4.0%} {one["middle"]:4.0%} {one["high"]:4.0%}'
		print(f'{one["name"]:22}{one["take"]} {one["seconds"]:6.2f}s {one["heard"]:6.1f} LUFS  peak {one["peak"]:5.1f}  crest {one["crest"]:5.1f}  {parts}  {", ".join(one["wrong"])}')
	for start in range(0, len(first), A_SHEET):
		labelled = [word for one, path in zip(first[start:start + A_SHEET], pictures[start:start + A_SHEET]) for word in ('-label', f'{one["name"]} {one["seconds"]:.1f}s', path)]
		sheet = os.path.join(folder, f'sheet-{start // A_SHEET + 1}.png')
		subprocess.run(['magick', 'montage', '-font', FONT, *labelled, '-tile', '5x', '-geometry', '+6+4', '-background', '#222222', '-fill', 'white', '-pointsize', '15', sheet], check=True)
		print(sheet)


if __name__ == '__main__':
	main(sys.argv[1], sys.argv[2:])
