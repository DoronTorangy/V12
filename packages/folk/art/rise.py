"""
How those get up from the dead who have no legs of their own to do it by `acts/dead.py`: riders, birds, a kraken's arm. One clip, `Rise`, made
from what their model already has: they fell as `Death_A` has it, and go back the same way, by jerks and with waits between, until they stand as
`Idle_A` begins. It lies beside the model as `<id>.dead.glb`, as everybody's clips of the dead do (`src/looks.ts` lays it on the Unburied).

  <any Python with numpy> packages/folk/art/rise.py [hornrider …]      (none named: whoever has an `.unburied.glb` and no legs)

Make it again when a model is built anew: `Death_A` may have changed.
"""
import glob
import gzip
import json
import os
import struct
import sys

import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'models', 'folk')
FPS = 24
# seconds, and how far they are up by then: it stirs, it is wrenched up, it hangs there, it stands
JERKS = [(0, 0), (.55, 0), (.75, .10), (1.35, .10), (1.65, .38), (2.25, .34), (2.60, .70), (3.05, .66), (3.55, 1)]
LONG = 4.4
STANDS = (3.3, 4.3)
WIDE = {'rotation': 4, 'translation': 3, 'scale': 3, 'weights': 1}
KINDS = {5120: ('<i1', 127), 5121: ('<u1', 255), 5122: ('<i2', 32767), 5123: ('<u2', 65535), 5126: ('<f4', 1)}
PARTS = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}


def read(path):
	"""A GLB: what it says, and its bytes"""
	with open(path, 'rb') as file: raw = file.read()
	if raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
	long = struct.unpack('<I', raw[12:16])[0]
	return json.loads(raw[20:20 + long]), raw[20 + long + 8:]


def numbers(file, raw, index):
	said = file['accessors'][index]
	view = file['bufferViews'][said['bufferView']]
	kind, most = KINDS[said['componentType']]
	wide = PARTS[said['type']]
	size = np.dtype(kind).itemsize * wide
	step = view.get('byteStride') or size
	begins = view.get('byteOffset', 0) + said.get('byteOffset', 0)
	rows = np.stack([np.frombuffer(raw, kind, wide, begins + i * step) for i in range(said['count'])]).astype('f8')
	return np.maximum(rows / most, -1) if said.get('normalized') else rows


def tracks(file, raw, name):
	"""A clip of the file: (node, what of it) → its seconds and values; and how long it is. None where it has no such clip"""
	clip = next((clip for clip in file.get('animations', []) if clip['name'] == name), None)
	if not clip: return None, 0
	found = {}
	for channel in clip['channels']:
		target, said = channel['target'], clip['samplers'][channel['sampler']]
		if target['path'] == 'weights': continue
		assert said.get('interpolation', 'LINEAR') != 'CUBICSPLINE', name
		found[target['node'], target['path']] = numbers(file, raw, said['input'])[:, 0], numbers(file, raw, said['output'])
	return found, max(float(times[-1]) for times, _ in found.values())


def unit(rows): return rows / np.maximum(np.linalg.norm(rows, axis=-1, keepdims=True), 1e-9)


def at(track, seconds, turns):
	"""The values of a track at so many seconds"""
	times, values = track
	if turns:
		values = values.copy()
		for i in range(1, len(values)):
			if values[i] @ values[i - 1] < 0: values[i] *= -1
	said = np.stack([np.interp(seconds, times, values[:, k]) for k in range(values.shape[1])], -1)
	return unit(said) if turns else said


def smooth(x): return x * x * (3 - 2 * x)


def back(when, death):
	"""Which second of the fall it is in, at each second of getting up"""
	up = np.zeros_like(when)
	for (a, low), (b, high) in zip(JERKS, JERKS[1:]):
		within = (when >= a) & (when <= b)
		up[within] = low + (high - low) * smooth((when[within] - a) / (b - a))
	up[when > JERKS[-1][0]] = 1
	# (the end of a fall is mostly lying still: that is passed over quickly)
	return death * (1 - up) ** 1.6


def rise(name):
	file, raw = read(os.path.join(OUT, name + '.glb'))
	(death, long), (idle, _) = tracks(file, raw, 'Death_A'), tracks(file, raw, 'Idle_A')
	if not death or not idle: return print('no Death_A or Idle_A', name)
	when = np.arange(round(LONG * FPS) + 1) / FPS
	there, stands = back(when, long), smooth(np.clip((when - STANDS[0]) / (STANDS[1] - STANDS[0]), 0, 1))[:, None]
	blob, views, accessors, channels, samplers = bytearray(), [], [], [], []

	def put(values, kind, component, **more):
		views.append(dict(buffer=0, byteOffset=len(blob), byteLength=values.nbytes))
		accessors.append(dict(bufferView=len(views) - 1, componentType=component, count=len(values), type=kind, **more))
		blob.extend(values.tobytes() + b'\0' * (-values.nbytes % 4))
		return len(accessors) - 1

	seconds = put(when.astype('<f4'), 'SCALAR', 5126, min=[0], max=[float(when[-1])])
	for node, path in sorted({*death, *idle}):
		turns = path == 'rotation'
		rest = np.array([file['nodes'][node].get(path, (0, 0, 0, 1) if turns else (1, 1, 1) if path == 'scale' else (0, 0, 0))], 'f8')
		still = np.zeros(1), rest
		falls, last = at(death.get((node, path), still), there, turns), at(idle.get((node, path), still), np.zeros(1), turns)
		if turns: last = np.where((falls * last).sum(-1, keepdims=True) < 0, -last, last)
		made = falls * (1 - stands) + last * stands
		if turns: made = unit(made)
		if np.abs(made - rest).max() < 1e-5: continue
		output = put(np.round(made * 32767).astype('<i2'), 'VEC4', 5122, normalized=True) if turns else put(made.astype('<f4').round(4), 'VEC3', 5126)
		samplers.append(dict(input=seconds, output=output))
		channels.append(dict(sampler=len(samplers) - 1, target=dict(node=node, path=path)))
	# (the nodes as the model has them, without what is drawn: a clip is laid by their names)
	nodes = [{key: node[key] for key in ('name', 'children', 'translation', 'rotation', 'scale') if key in node} for node in file['nodes']]
	clip = dict(name='Rise', channels=channels, samplers=samplers, extras=dict(seconds=LONG, loop=False))
	told = dict(asset=dict(version='2.0', generator='folk/art/rise'), scene=0, scenes=file['scenes'][:1], nodes=nodes, animations=[clip], accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(blob))])
	said = json.dumps(told, separators=(',', ':')).encode()
	said += b' ' * (-len(said) % 4)
	whole = struct.pack('<4sII', b'glTF', 2, 28 + len(said) + len(blob)) + struct.pack('<I4s', len(said), b'JSON') + said + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob)
	path = os.path.join(OUT, name + '.dead.glb')
	# (whole or not at all: others read it while it is made)
	with open(path + '.new', 'wb') as out: out.write(gzip.compress(whole, 9, mtime=0))
	os.replace(path + '.new', path)
	print('Rise', name, round(os.path.getsize(path) / 1024), 'KB', len(channels), 'tracks')


def legless():
	"""Who has a torn model, and no clips of acting: those are for legs"""
	names = [os.path.basename(path)[:-len('.unburied.glb')] for path in sorted(glob.glob(os.path.join(OUT, '*.unburied.glb')))]
	return [name for name in names if not os.path.exists(os.path.join(OUT, name + '.acting.glb'))]


if __name__ == '__main__':
	for each in sys.argv[1:] or legless(): rise(each)
