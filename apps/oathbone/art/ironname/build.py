"""
Makes the iron name for the end of the film "The Hill": the word and a link of its chains (`public/models/ironname/iron.glb`), the word's front
in fine (`face.webp`: which way it faces, how eaten it is), the blood on it (`stain.webp`: when each place is reached, how thick), iron from very
near (`grain.webp`), and what the film has to know of it (`src/cinematics/duel/ironname.json`: the eyes the chains hang from, where it drips).

	/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python art/ironname/build.py [-- iron|paint]
"""
import json
import os
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import numpy as np  # noqa: E402

import skin  # noqa: E402
from field import Plane, blurred, write_png  # noqa: E402
from solid import DEPTH, LOW, Word  # noqa: E402
from stains import LAST, Stain  # noqa: E402

GAME = os.path.join(HERE, '..', '..')
OUT = os.path.join(GAME, 'public', 'models', 'ironname')
SAID = os.path.join(GAME, 'src', 'cinematics', 'duel', 'ironname.json')
WIDE, STEP = 4096, 0.0125


def picture(name, channels, quality):
	"""Channels between 0 and 1, rows from the bottom up, as a picture"""
	with tempfile.TemporaryDirectory() as folder:
		png = os.path.join(folder, 'picture.png')
		write_png(png, np.round(np.clip(np.stack(channels, -1), 0, 1) * 255)[::-1])
		cwebp = next((path for path in ('/opt/homebrew/bin/cwebp', '/usr/local/bin/cwebp') if os.path.exists(path)), 'cwebp')
		subprocess.run([cwebp, '-quiet', '-near_lossless', str(quality), '-m', '4', png, '-o', os.path.join(OUT, name)], check=True)
	print(f'IRON {name}: {os.path.getsize(os.path.join(OUT, name)) // 1024} KB', flush=True)


def iron(word):
	field, corner = word.volume(STEP)
	print(f'IRON volume {field.shape}', flush=True)
	points, faces = skin.skin(field, corner, STEP, 230_000)
	soft = skin.soft_volume(field, 0.8)
	normals = skin.facing(soft, corner, STEP, points)
	across = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
	if (across * normals[faces[:, 0]]).sum() < 0:
		faces = faces[:, ::-1]
	skin.write(os.path.join(OUT, 'iron.glb'), {'word': (points, normals, faces, *skin.wear(field, corner, STEP, points, normals)), 'link': skin.link()})


def paint(word):
	x0, x1 = word.plane.x[0], word.plane.x[-1]
	plane = Plane(x0, LOW, x1, LOW + (x1 - x0) / (WIDE - 1) * 1215, (x1 - x0) / (WIDE - 1))
	high, eaten, inside = word.front(plane)
	on = high > -0.9
	level = blurred(np.where(on, high, 0), 0.7)
	sy, sx = np.gradient(level, plane.step)
	# (past the edge the front goes on as it was: the wall there has its own way to face)
	long = np.sqrt(1 + sx**2 + sy**2)
	hollow = np.clip((blurred(np.where(on, high, 0), 6) / np.maximum(blurred(on.astype('f4'), 6), 0.05) - high) / 0.022, 0, 1)
	picture('face.webp', [0.5 - 0.5 * sx / long, 0.5 - 0.5 * sy / long, np.where(on, np.clip(0.7 * hollow + 0.75 * eaten, 0, 1), 0.4)], 60)
	stain = Stain(plane, high, inside)
	stain.thrown()
	stain.runs()
	when, thick = stain.pictures()
	picture('stain.webp', [when, thick, np.clip(inside / 0.08, 0, 1)], 60)
	drips = stain.drips()
	print(f'IRON {len(stain.leaves)} runs leave the iron, {len(drips)} places drip', flush=True)
	with open(SAID, 'w') as file:
		said = {'about': 'Made by art/ironname/build.py', 'front': [round(float(v), 5) for v in (x0, LOW, x1, plane.y[-1])], 'depth': DEPTH, 'last': LAST}
		rows = ',\n'.join(f'\t\t{json.dumps(each)}' for each in drips)
		eyes = ',\n'.join(f'\t\t{json.dumps([round(float(v), 4) for v in eye])}' for eye in word.eyes)
		file.write(json.dumps(said, indent='\t')[:-2] + f',\n\t"eyes": [\n{eyes}\n\t],\n\t"drips": [\n{rows}\n\t]\n}}\n')


def grain(size=1024):
	"""Iron from near, that goes on over its own edges: scale, pits, fine scratches; which way it faces, and how dull it is"""
	random = np.random.default_rng(3)
	fy, fx = np.meshgrid(np.fft.fftfreq(size) * size, np.fft.rfftfreq(size) * size, indexing='ij')
	far = np.hypot(fx, fy)

	def cloud(low, high, power):
		much = np.where((far >= low) & (far <= high), 1 / np.maximum(far, 1) ** power, 0)
		out = np.fft.irfft2(much * np.exp(2j * np.pi * random.random(far.shape)), s=(size, size))
		return out / out.std()

	scale, fine, blotch = cloud(5, 90, 1.5), cloud(60, 420, 1.1), cloud(2, 24, 1.7)
	height = 0.55 * np.tanh(scale * 1.2) + 0.13 * fine
	height -= 1.5 * np.clip(cloud(24, 160, 0.9) - 1.75, 0, 1)
	x, y = np.meshgrid(np.arange(size), np.arange(size))
	scratched = np.zeros((size, size))
	for _ in range(230):
		cx, cy, turn, long = random.uniform(0, size), random.uniform(0, size), random.normal(0.5, 0.5), random.uniform(20, 190)
		dx, dy = (x - cx + size / 2) % size - size / 2, (y - cy + size / 2) % size - size / 2
		u, v = dx * np.cos(turn) + dy * np.sin(turn), -dx * np.sin(turn) + dy * np.cos(turn)
		scratched = np.maximum(scratched, np.clip(1 - np.abs(v) / 1.3, 0, 1) * np.clip(1 - (u / long) ** 2, 0, 1) * random.uniform(0.3, 1))
	height -= 0.55 * scratched
	sx, sy = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 1.3, (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 1.3
	long = np.sqrt(1 + sx**2 + sy**2)
	picture('grain.webp', [0.5 - 0.5 * sx / long, 0.5 - 0.5 * sy / long, 0.5 + 0.17 * blotch + 0.10 * scale - 0.35 * scratched], 80)


if __name__ == '__main__':
	asked = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
	os.makedirs(OUT, exist_ok=True)
	os.makedirs(os.path.dirname(SAID), exist_ok=True)
	start = time.time()
	made = Word()
	if not asked or 'iron' in asked:
		iron(made)
	if not asked or 'paint' in asked:
		paint(made)
	if not asked or 'grain' in asked:
		grain()
	print(f'IRON made in {time.time() - start:.0f} s', flush=True)
