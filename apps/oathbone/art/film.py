"""
The moves made for the game's films (`src/cinematics`): clips of the heroes' own rigs, a file of clips each beside the models
(`packages/folk/public/models/folk/film_<who>.glb`), laid on the hero by the film (`ModelDef.clipsFile`). The folk's own files are
not made again: only the hero's rig is (a dry make, nothing painted), and the clips are written by the folk's own way of saying poses
(`packages/folk/art/motion.py`).

  blender --background --factory-startup --python apps/oathbone/art/film.py -- [cinderhart tidesworn duskregent]
"""
import importlib
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
FOLK = os.path.normpath(os.path.join(HERE, '..', '..', '..', 'packages', 'folk'))
sys.path.insert(0, os.path.join(FOLK, 'art'))
sys.dont_write_bytecode = True

import bpy
import numpy as np
from mathutils import Quaternion, Vector

import dress
from model import gl
from motion import Clip, add, keys

OUT = os.path.join(FOLK, 'public', 'models', 'folk')


def ask(b):
	"""She lets go of the brand with her left hand and holds it out to him, open; and takes it back"""
	out = dict(grip=(0,), lfree=(1,), lh=(-0.05, 0.86, -0.18), lw=(0.2, 1, 0.5), cst=add(b['cst'], (7, -6, 0)), hed=add(b['hed'], (-7, -6, 0)), spn=add(b['spn'], (3, -3, 0)))
	rest = dict(grip=(0,), lfree=(1,), lh=(0.22, 0.2, -0.86), lw=b['lw'], cst=b['cst'], hed=b['hed'], spn=b['spn'])
	return Clip('Film_Ask', 4.6, keys((0, rest), (0.5, rest), (1.5, out), (2.9, {**out, 'lh': (-0.07, 0.9, -0.15)}), (4.6, rest)))


def palm(b):
	"""Her left hand comes up before her, palm up, and she looks down into it; held"""
	low = dict(grip=(0,), lfree=(1,), lh=(0.22, 0.2, -0.86), lw=b['lw'], hed=b['hed'], cst=b['cst'])
	up = dict(grip=(0,), lfree=(1,), lh=(-0.12, 0.62, -0.30), lw=(0.1, 1, 0.25), hed=add(b['hed'], (24, -14, 0)), cst=add(b['cst'], (5, -5, 0)))
	return Clip('Film_Palm', 6, keys((0, low), (1.3, up), (4.2, up), (5.2, {**up, 'hed': add(b['hed'], (-4, 0, 0))}), (6, {**up, 'hed': add(b['hed'], (-4, 0, 0))})))


def take(b):
	"""Her left hand goes up to what hangs in the air before her, and closes under it; held"""
	low = dict(grip=(0,), lfree=(1,), lh=(0.22, 0.2, -0.86), hed=b['hed'], cst=b['cst'])
	up = dict(grip=(0,), lfree=(1,), lh=(-0.1, 0.8, 0.22), lw=(0.1, 0.6, 1), hed=add(b['hed'], (-16, -8, 0)), cst=add(b['cst'], (-6, -4, 0)))
	held = dict(grip=(0,), lfree=(0.4,), lh=(-0.16, 0.5, -0.1), lw=(0.1, 0.8, 0.6), hed=add(b['hed'], (14, -10, 0)), cst=add(b['cst'], (3, -4, 0)))
	return Clip('Film_Take', 5, keys((0, low), (1.6, up), (2.6, up), (4, held), (5, held)))


def refuse(b):
	"""He looks down, and shakes his head, a little, twice"""
	down = add(b['hed'], (17, 0, 0))
	def shaken(by):
		return dict(hed=add(down, (0, by, 0)), cst=add(b['cst'], (4, by * 0.2, 0)))
	rest = dict(hed=b['hed'], cst=b['cst'])
	return Clip('Film_Refuse', 4.4, keys((0, rest), (0.9, shaken(0)), (1.5, shaken(-10)), (2.1, shaken(9)), (2.7, shaken(-7)), (3.2, shaken(0)), (4.4, rest)))


def guard(b):
	"""The maul across his body, high, against a blow; the blow lands three tenths of a second in, and drives him down into his knees"""
	up = dict(hip=add(b['hip'], (0, -0.04, -0.07)), cst=add(b['cst'], (-6, 6, 0)), hed=add(b['hed'], (6, -4, 0)), rh=(-0.12, 0.62, 0.22), rw=(-1, 0.1, 0.35), at=(0, -0.5))
	struck = dict(hip=add(b['hip'], (0, -0.13, -0.2)), cst=add(b['cst'], (-14, 8, 0)), hed=add(b['hed'], (12, -4, 0)), rh=(-0.1, 0.46, 0.08), rw=(-1, 0.1, 0.3), at=(0, -0.5))
	rest = dict(hip=b['hip'], cst=b['cst'], hed=b['hed'], rh=b['rh'], rw=b['rw'], at=b['at'])
	return Clip('Film_Guard', 1.5, keys((0, rest), (0.24, up), (0.3, up), (0.4, struck), (0.8, up), (1.1, up), (1.5, rest)), hit=0.3)


def down(b):
	"""He goes down on a knee, the maul's head on the ground beside him, and looks up; held"""
	stood = dict(hip=b['hip'], hipr=b['hipr'], cst=b['cst'], hed=b['hed'], rh=b['rh'], rw=b['rw'], lf=b['lf'], rf=b['rf'], rfr=b['rfr'], spn=b['spn'])
	knelt = dict(hip=add(b['hip'], (0, -0.08, -0.52)), hipr=(0, -8, 0), spn=add(b['spn'], (10, 0, 0)), cst=add(b['cst'], (10, 4, 0)), hed=add(b['hed'], (-26, 6, 0)), rh=(0.3, 0.42, -0.42), rw=(0.1, 0.25, 1),
		lf=(0.06, 0.3, 0), rf=(0.08, -0.52, 0), rfr=(62, 20, 0))
	reeling = dict(hip=add(b['hip'], (0, -0.2, -0.2)), cst=add(b['cst'], (-16, 10, 0)), hed=add(b['hed'], (14, 0, 0)), rh=(0.2, 0.5, -0.2), rw=(-0.6, 0.3, 0.7))
	return Clip('Film_Down', 4, keys((0, stood), (0.35, reeling), (1.3, knelt), (2.6, {**knelt, 'hed': add(b['hed'], (-30, 4, 0))}), (4, knelt)))


def clap(b):
	"""The lamp's staff stood in the crook of his arm, he claps: slowly, the hands meeting a second in"""
	held = dict(rh=(-0.34, 0.56, -0.2), rw=(0.15, 0.1, 1), hed=add(b['hed'], (4, 0, 5)))
	apart = dict(**held, lfree=(1,), lh=(-0.05, 0.6, -0.22), lw=(-0.6, 0.5, 0.6))
	met = dict(**held, lfree=(1,), lh=(-0.4, 0.58, -0.2), lw=(-0.6, 0.5, 0.6))
	return Clip('Film_Clap', 2, keys((0, apart), (0.8, {**apart, 'lh': (0.02, 0.6, -0.2)}), (1.0, met), (1.12, met), (1.7, apart), loop=2), True, marks=[('clap', 1.0)])


MOVES = {'coldforge.cinderhart': (ask, palm, take), 'brinehold.tidesworn': (refuse, guard, down), 'mothveil.duskregent': (clap,)}


def write(name, rig, clips):
	"""A file of nothing but the rig's joints, by their names, and the clips on them: as `Model.write` has them"""
	blob, views, accessors = bytearray(), [], []
	def put(array, kind, component, target=None, normalized=False, span=False):
		while len(blob) % 4:
			blob.append(0)
		views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': array.nbytes})
		blob.extend(array.tobytes())
		accessors.append({'bufferView': len(views) - 1, 'componentType': component, 'count': len(array), 'type': kind, **({'normalized': True} if normalized else {})})
		if span:
			accessors[-1].update(min=np.atleast_1d(array.min(0)).tolist(), max=np.atleast_1d(array.max(0)).tolist())
		return len(accessors) - 1
	names, nodes = rig.names, []
	for joint in names:
		parent, place = rig.joints[joint]
		off = place - (rig[parent] if parent else Vector())
		node = {'name': joint, 'translation': [round(v, 5) for v in (off.x, off.z, -off.y)]}
		if joint in rig.turns:
			node['rotation'] = gl(rig.turns[joint])
		nodes.append(node)
	for i, joint in enumerate(names):
		parent = rig.joints[joint][0]
		if parent:
			nodes[names.index(parent)].setdefault('children', []).append(i)
	moves = [clip.written(put, names, gl) for clip in clips]
	while len(blob) % 4:
		blob.append(0)
	head = {'asset': {'version': '2.0', 'generator': 'V12 apps/oathbone/art/film.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes, 'animations': moves,
		'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
	said = json.dumps(head, separators=(',', ':')).encode()
	said += b' ' * (-len(said) % 4)
	path = os.path.join(OUT, name + '.glb')
	with open(path, 'wb') as f:
		f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(said) + 8 + len(blob)))
		f.write(struct.pack('<I4s', len(said), b'JSON'))
		f.write(said)
		f.write(struct.pack('<I4s', len(blob), b'BIN\0'))
		f.write(blob)
	print('written', path, [clip.name for clip in clips], len(blob) + len(said), 'bytes')


if __name__ == '__main__':
	bpy.ops.wm.read_factory_settings(use_empty=True)
	wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
	for who, moves in MOVES.items():
		race, name = who.split('.')
		if wanted and name not in wanted:
			continue
		# (dry: the rig and how he stands, with nothing of him drawn)
		dress.STATE['dry'] = True
		made = importlib.import_module(race).people[name]()
		actor = made.actor
		clips = [move(actor.base) for move in moves]
		for clip in clips:
			clip.bake(actor)
		write('film_' + name, made.rig, clips)
