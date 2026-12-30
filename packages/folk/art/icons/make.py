"""
The icons: a painted picture, 256 dots a side, for everything the player can press, carry, suffer or build (`public/images/icons/<kind>/<id>.webp`), and the faces of the folk, 512 a side (`public/images/folk/<id>.webp`).

  blender --background --factory-startup --python packages/folk/art/icons/make.py -- [breaker … | brinehold | abilities | buildings | all] [sheet=<file.png>] [draft]

What each shows is said in `ideas/`, a function to a picture: first the scene it is taken from (`stage.py`, drawn once and kept in FOLK_WORK until it is said otherwise or its
models change), then what is painted over it (`canvas.py`). So after a model was reworked, running this again is all there is to do.
`sheet`: all that were made beside each other, big and as they are seen in the game. `draft`: only the sheet, nothing is kept.
"""
import importlib
import os
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..'))
sys.dont_write_bytecode = True

import numpy as np

import textures
from brush import blur
from ideas import ICONS

OUT = os.environ.get('FOLK_ICONS') or os.path.join(HERE, '..', '..', 'public', 'images', 'icons')
# (faces lie where they always did)
FACES = os.path.join(OUT, '..', 'folk')
IDEAS = sorted(file[:-3] for file in os.listdir(os.path.join(HERE, 'ideas')) if file.endswith('.py') and file[0] != '_')


def small(picture, side):
	"""Made small as a screen does it: each dot the middle of what falls into it"""
	soft = np.stack([blur(picture[..., i], 256 / side * .42) for i in range(3)], -1)
	at = ((np.arange(side) + .5) * 256 / side).astype(int)
	return soft[at][:, at]


def sheet(made, path):
	across = min(6, max(1, len(made)))
	rows = (len(made) + across - 1) // across
	paper = np.full((rows * 324 + 6, across * 262 + 6, 3), .085, 'f4')
	for i, picture in enumerate(made):
		if picture.shape[0] == 512: picture = picture.reshape(256, 2, 256, 2, -1).mean((1, 3))
		# (a sign without a ground: as it lies on the dark board of the HUD)
		if picture.shape[-1] == 4: picture = picture[..., :3] * picture[..., 3:] + .13 * (1 - picture[..., 3:])
		y, x = i // across * 324 + 6, i % across * 262 + 6
		paper[y:y + 256, x:x + 256] = picture
		for side, right in ((48, 0), (36, 56)): paper[y + 262:y + 262 + side, x + right:x + right + side] = small(picture, side)
	textures.write(paper, path)


def main(said):
	for name in IDEAS: importlib.import_module('ideas.' + name)
	options = dict(one.split('=', 1) for one in said if '=' in one)
	wanted = {one for one in said if '=' not in one} - {'draft'}
	made, wrong, known = [], [], {'all'}
	for (kind, name), (group, paint) in ICONS.items():
		names = {name, f'{kind}/{name}', kind, group}
		known |= names
		if not wanted & (names | {'all'}): continue
		began = time.time()
		try: picture = paint()
		except Exception:
			traceback.print_exc()
			wrong.append(name)
			continue
		made.append(picture)
		if 'draft' not in said:
			there = FACES if kind == 'faces' else os.path.join(OUT, kind)
			os.makedirs(there, exist_ok=True)
			textures.write(picture, os.path.join(there, name + '.webp'), 86)
		print(f'ICON {kind}/{name} {time.time() - began:.1f} s', flush=True)
	if 'sheet' in options and made: sheet(made, options['sheet'])
	if wrong or wanted - known: sys.exit(f'not made: {" ".join(wrong)}; nobody knows: {" ".join(sorted(wanted - known))}')


if __name__ == '__main__': main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['all'])
