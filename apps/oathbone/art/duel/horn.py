"""
Skarneth's left great horn as Orsen's maul takes it: the piece that flies. What stays on him is his state `hornless` (`packages/folk/art/wounded.py`),
whose break this one's fits, fibre for fibre: both are the same horn, cut by the same surface. It is as big as it is on him (metres of his rig), hangs on
one joint in the middle of its mass like all that is kicked about (`src/cinematics/kit/loose.ts`), and is turned as it grew: laid at `PIVOT` + his
rest it closes the horn again. The run prints where that is

  blender --background --factory-startup --python apps/oathbone/art/duel/horn.py -- [size=512]
"""
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.normpath(os.path.join(HERE, '..', '..', '..', '..', 'packages', 'folk', 'art')))
sys.dont_write_bytecode = True

import gltf
from model import Model


def horn(size):
	import dreadmarrow
	from dress import said_twice
	from wounded import horn_of
	him = said_twice(dreadmarrow.people['skarneth'])
	seed = him.shared['great horn']['seed']
	m = Model('horn', None, size)
	m.tall = him.tall
	clay, piece = horn_of(m, him.rig, True, seed, 2600)
	m.paint()
	# (the middle of what is solid in the clay, not of its corners: it turns about where it is heavy)
	solid = np.argwhere(clay.field < 0)
	middle = solid.mean(0) * clay.cell + clay.low
	points, faces = piece['p'] - middle, m.tris(piece)
	turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
	path = gltf.write('horn', turn(points), turn(piece['n']), m.uv(piece), np.asarray(faces), m.webp(), True)
	low, high = turn(points).min(0), turn(points).max(0)
	head = np.array(him.rig['head'])
	print(f'DUEL horn: {len(faces)} triangles, {os.path.getsize(path) // 1024} KB, {np.round(high - low, 3).tolist()} from {np.round(low, 3).tolist()}', flush=True)
	print(f'DUEL horn: PIVOT (glTF, metres of his rig) {np.round(turn(middle[None])[0], 4).tolist()}, from his joint head {np.round(turn((middle - head)[None])[0], 4).tolist()}', flush=True)


if __name__ == '__main__':
	asked = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
	if os.environ.get('DUEL_OUT'):
		gltf.OUT = os.environ['DUEL_OUT']
	bpy.ops.wm.read_factory_settings(use_empty=True)
	horn(next((int(a[5:]) for a in asked if a.startswith('size=')), 512))
