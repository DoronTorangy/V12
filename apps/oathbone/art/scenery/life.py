"""
What lives on the maps beside the armies: birds, moths, fish, beasts of field and wood. Each is one skin on a few bones and has the
clips `idle` and `move` (one that flies hangs in the air in both, one that jumps does it in `move`). Its front looks along -y.
"""
import math

import numpy as np

from grass import antler
from kit import Thing
from paints import Paint
from parts import set_down
from shapes import TAU, ball, curve, flat, melded, tube, turned, vec

EYE = Paint('plain', base='#17131a', dark='#0b090d', pale='#3c3546', size=0.05)
HOOF = Paint('plain', base='#3a2f2c', size=0.1)


def pulled(**bones):
	"""How a skin follows its bones: each a line from one place to another with how far it holds; the nearer, the more it pulls"""

	def weights(points):
		out = {}
		for name, (start, end, reach) in bones.items():
			start, along = np.asarray(start, float), np.asarray(end, float) - np.asarray(start, float)
			share = np.clip(((points - start) @ along) / max(along @ along, 1e-9), 0, 1)
			far = np.linalg.norm(points - start - share[:, None] * along, axis=1) / reach
			out[name] = 1 / (far**5 + 0.003)
		most = np.max(list(out.values()), axis=0)
		return {name: np.where(weight > most * 0.06, weight, 0) for name, weight in out.items()}

	return weights


def beats(seconds, count, turn=None, moved=None):
	"""Keys of a clip that comes round: `turn(t)` in degrees and `moved(t)` in metres, t from 0 to 1"""
	still = lambda t: (0, 0, 0)
	return [(seconds * k / count, (turn or still)(k / count % 1), (moved or still)(k / count % 1)) for k in range(count + 1)]


def swing(t, much, phase=0.0, turns=1):
	return much * math.sin(TAU * (t * turns + phase))


def eyes(made, at, size, node, paint=EYE):
	for side in (-1, 1):
		made.add(ball(size, 1).move(at[0] * side, at[1], at[2]), paint, node=node)


# ------------------------------------------------------------------ beasts on four legs


def beast(made, fur, long, high, deep, neck, head, legs, tail, triangles, voxel, step=26, lumps=0.0, tail_fur=None):
	"""
	A beast of `long` from chest to rump, `high` at the shoulder, `deep` its body's half height. `neck` and `head`: where they end and how
	thick; `legs`: how thick at the hip, the knee and the foot, and how far apart. Gives its bones' names and the keys of a walk
	"""
	front, back = -long / 2, long / 2
	body_z = high - deep
	made.node('body', (0, 0, body_z))
	made.node('neck', (0, front + deep * 0.3, high - deep * 0.6), 'body')
	made.node('head', neck[0], 'neck')
	made.node('tail', (0, back, high - deep * 0.5), 'body')
	skin = [
		tube(curve([(0, back + deep * 0.15, body_z), (0, back * 0.5, body_z + deep * 0.05), (0, 0, body_z - deep * 0.08), (0, front * 0.6, body_z), (0, front - deep * 0.1, body_z + deep * 0.1)], 2), [deep * 0.62, deep * 0.95, deep * 1.0, deep * 1.02, deep * 0.6], 12, flat=1.18),
		tube(curve([(0, front + deep * 0.5, body_z + deep * 0.2), (0, (front + neck[0][1]) / 2, (high + neck[0][2]) / 2 - 0.02), neck[0]], 2), [deep * 0.75, neck[1] * 1.15, neck[1]], 10),
		tube([neck[0], tuple((np.array(neck[0]) + np.array(head[0])) / 2 + vec(0, 0, head[1] * 0.15)), head[0]], [head[1], head[1] * 0.92, head[1] * 0.5], 10),
	]
	bones = {
		'body': ((0, back * 0.8, body_z), (0, front * 0.7, body_z), deep * 1.25),
		'neck': ((0, front + deep * 0.1, high - deep * 0.3), tuple(np.array(neck[0]) * 0.92 + np.array((0, front, high)) * 0.08), neck[1] * 1.5),
		'head': (neck[0], head[0], head[1] * 1.4),
	}
	hip, knee, foot, apart = legs
	for name, side, y in (('fl', -1, front + hip), ('fr', 1, front + hip), ('bl', -1, back - hip * 0.8), ('br', 1, back - hip * 0.8)):
		behind = 1 if name[0] == 'b' else 0
		x = side * apart
		top, mid, low = (x * 0.9, y, body_z), (x, y + behind * hip * 0.5, high * 0.42), (x, y + behind * hip * 0.15, 0.02)
		made.node(name, top, 'body')
		made.node(f'{name} low', mid, name)
		skin.append(tube(curve([(x * 0.7, y, body_z + deep * 0.15), top, mid, low], 2), [hip * 0.7, hip, knee * 1.15, knee, foot], 8))
		bones[name] = (tuple(np.array(top) - (0, 0, hip * 0.6)), mid, hip * 0.95)
		bones[f'{name} low'] = (mid, low, knee * 1.7)
		made.add(tube([(low[0], low[1] - foot * 0.5, 0.0), (low[0], low[1], foot * 1.6)], [foot * 1.35, foot * 1.1], 7), HOOF, node=f'{name} low')
	made.add(melded(skin, voxel, triangles, smooth=3, lumps=lumps, lump_size=0.12), fur, weights=pulled(**bones), fine=1.4)
	made.add(tail, tail_fur or fur, node='tail')

	def walk(seconds):
		keys = {}
		for name, phase in (('fl', 0.0), ('br', 0.08), ('fr', 0.5), ('bl', 0.58)):
			keys[name] = beats(seconds, 8, lambda t, phase=phase: (swing(t, step, phase), 0, 0))
			fold = -1 if name[0] == 'f' else 1
			keys[f'{name}__low'] = beats(seconds, 8, lambda t, phase=phase, fold=fold: (fold * max(0.0, math.cos(TAU * (t + phase))) * step * 1.4, 0, 0))
		return keys

	return walk


def deer(name):
	"""A stag of the high grass, 1.2 at the shoulder"""
	made = Thing(name, dense=1.4, picture=512, bends=True, reach=0.35)
	fur = Paint('fur', base='#a5673a', dark='#5f3823', pale='#d9a36a', belly='#efe0c4', long=0.05)
	tail = tube([(0, 0.62, 1.08), (0, 0.74, 1.05), (0, 0.80, 0.92)], [0.05, 0.06, 0.01], 6)
	walk = beast(made, fur, 1.25, 1.18, 0.25, ((0, -0.92, 1.58), 0.105), ((0, -1.24, 1.46), 0.105), (0.13, 0.05, 0.034, 0.15), tail, 1500, 0.028)
	for side in (-1, 1):
		made.add(flat([(0, 0), (0.06, 0.10), (0.03, 0.24), (-0.03, 0.12)], 0.025, 0.006).turn(-25, side * 62, 0).move(side * 0.08, -0.90, 1.64), fur, node='head')
		for shape, paint in antler(0.62):
			made.add((shape if side > 0 else shape.scale(-1, 1, 1)).turn(-12, side * 24, 0).move(side * 0.05, -0.94, 1.66), paint, node='head')
	made.add(ball((0.042, 0.045, 0.036), 1).move(0, -1.225, 1.475), EYE, node='head')
	eyes(made, (0.092, -1.02, 1.585), 0.021, 'head')
	made.clip(
		'idle',
		neck=[(0, (0, 0, 0), (0, 0, 0)), (1.2, (0, 0, 0), (0, 0, 0)), (2.0, (74, 0, 0), (0, 0, 0)), (4.4, (76, 0, 4), (0, 0, 0)), (5.2, (0, 0, 0), (0, 0, 0)), (6.4, (0, 0, 0), (0, 0, 0))],
		head=[(0, (0, 0, 0), (0, 0, 0)), (0.6, (0, 0, 24), (0, 0, 0)), (1.2, (0, 0, 0), (0, 0, 0)), (2.0, (-26, 0, 0), (0, 0, 0)), (2.8, (-16, 0, 0), (0, 0, 0)), (3.4, (-28, 0, 0), (0, 0, 0)), (4.4, (-16, 0, 0), (0, 0, 0)), (5.2, (0, 0, 0), (0, 0, 0)), (5.8, (0, 0, -26), (0, 0, 0)), (6.4, (0, 0, 0), (0, 0, 0))],
		tail=beats(6.4, 16, lambda t: (0, swing(t, 16, 0, 8) * (0.35 < t < 0.6), 0)),
	)
	made.clip('move', body=beats(1.0, 8, moved=lambda t: (0, 0, 0.02 * math.sin(TAU * 2 * t))), neck=beats(1.0, 8, lambda t: (swing(t, 4, 0.1, 2), 0, 0)), **walk(1.0))
	return made


def sheep(name):
	"""A sheep of the wind people: wool, and a dark face"""
	made = Thing(name, dense=1.5, picture=512, bends=True, reach=0.3)
	r = made.r
	wool = Paint('fur', base='#dccfb4', dark='#9c8b72', pale='#fbf3df', belly='#a8977c', long=0.09)
	dark = Paint('fur', base='#4a3b38', dark='#2a2125', pale='#7b655a', long=0.04)
	tail = tube([(0, 0.44, 0.66), (0, 0.55, 0.62), (0, 0.58, 0.46)], [0.05, 0.055, 0.03], 6)
	walk = beast(made, dark, 0.86, 0.72, 0.20, ((0, -0.58, 0.80), 0.10), ((0, -0.80, 0.70), 0.095), (0.085, 0.042, 0.035, 0.13), tail, 700, 0.03, step=22, tail_fur=wool)
	fleece = [ball((0.30, 0.46, 0.27), 2).move(0, 0.04, 0.60)]
	for k in range(30):
		angle, along = r.uniform(0, TAU), r.uniform(-1, 1)
		fat = math.sqrt(max(0.15, 1 - along * along))
		fleece.append(ball(r.uniform(0.09, 0.13), 1).move(math.cos(angle) * 0.27 * fat, 0.04 + along * 0.42, 0.60 + math.sin(angle) * 0.24 * fat))
	made.add(melded(fleece, 0.035, 900, smooth=2), wool, node='body')
	made.add(ball((0.11, 0.11, 0.08), 2, lumps=0.25).move(0, -0.57, 0.89), wool, node='head')
	for side in (-1, 1):
		made.add(flat([(0, 0), (0.05, 0.05), (0.03, 0.16), (-0.03, 0.09)], 0.025, 0.006).turn(-10, side * 105, 0).move(side * 0.08, -0.60, 0.82), dark, node='head')
	eyes(made, (0.075, -0.69, 0.80), 0.02, 'head', Paint('plain', base='#e0b04a', size=0.05))
	made.clip(
		'idle',
		neck=[(0, (0, 0, 0), (0, 0, 0)), (0.8, (52, 0, 0), (0, 0, 0)), (3.6, (54, 0, 6), (0, 0, 0)), (4.4, (0, 0, 0), (0, 0, 0)), (5.6, (0, 0, 0), (0, 0, 0))],
		head=[(0, (0, 0, 0), (0, 0, 0)), *[(0.8 + 0.35 * k, (-10 + 9 * (k % 2), 0, 0), (0, 0, 0)) for k in range(9)], (4.4, (0, 0, 0), (0, 0, 0)), (5.0, (0, 0, 22), (0, 0, 0)), (5.6, (0, 0, 0), (0, 0, 0))],
		tail=beats(5.6, 14, lambda t: (0, swing(t, 18, 0, 7) * (t > 0.7), 0)),
	)
	made.clip('move', body=beats(0.9, 8, moved=lambda t: (0, 0, 0.018 * math.sin(TAU * 2 * t))), neck=beats(0.9, 8, lambda t: (10 + swing(t, 5, 0.1, 2), 0, 0)), **walk(0.9))
	return made


def hare(name):
	"""A hare, sitting; it goes in leaps"""
	made = Thing(name, dense=2.6, picture=256, bends=True, reach=0.15)
	fur = Paint('fur', base='#a08260', dark='#5b4634', pale='#d8bd93', belly='#f0e6d2', long=0.03)
	made.node('body', (0, 0.12, 0.10))
	made.node('head', (0, -0.14, 0.27), 'body')
	made.node('ears', (0, -0.15, 0.36), 'head')
	made.node('fore', (0, -0.09, 0.17), 'body')
	made.node('hind', (0, 0.10, 0.13), 'body')
	skin = [
		ball((0.12, 0.17, 0.14), 2).move(0, 0.08, 0.17), ball((0.095, 0.12, 0.11), 2).move(0, -0.06, 0.20), ball((0.068, 0.088, 0.072), 2).move(0, -0.18, 0.315),
		*[ball((0.05, 0.11, 0.085), 1).move(side * 0.095, 0.10, 0.11) for side in (-1, 1)],
		*[tube([(side * 0.09, 0.13, 0.03), (side * 0.09, -0.06, 0.025)], [0.03, 0.022], 6) for side in (-1, 1)],
		*[tube([(side * 0.05, -0.09, 0.17), (side * 0.05, -0.125, 0.02)], [0.036, 0.02], 6) for side in (-1, 1)],
	]
	bones = pulled(body=((0, 0.15, 0.2), (0, -0.05, 0.2), 0.14), head=((0, -0.13, 0.30), (0, -0.24, 0.31), 0.08), fore=((0, -0.09, 0.12), (0, -0.12, 0.02), 0.07), hind=((0, 0.10, 0.07), (0, -0.05, 0.02), 0.085))
	made.add(melded(skin, 0.018, 620, smooth=2), fur, weights=bones)
	made.add(ball(0.045, 1).move(0, 0.25, 0.16), Paint('fur', base='#f0e6d2', long=0.03), node='body')
	for side in (-1, 1):
		ear = tube([(side * 0.028, -0.15, 0.36), (side * 0.05, -0.12, 0.47), (side * 0.06, -0.09, 0.58)], [0.018, 0.034, 0.006], 6, flat=0.45)
		made.add(ear, fur, node='ears')
	eyes(made, (0.058, -0.205, 0.335), 0.013, 'head')
	made.clip(
		'idle',
		head=[(0, (0, 0, 0), (0, 0, 0)), (0.5, (0, 0, 30), (0, 0, 0)), (1.6, (0, 0, 30), (0, 0, 0)), (1.9, (-8, 0, -24), (0, 0, 0)), (3.0, (-8, 0, -24), (0, 0, 0)), (3.4, (0, 0, 0), (0, 0, 0)), (4.0, (0, 0, 0), (0, 0, 0))],
		ears=beats(4.0, 16, lambda t: (swing(t, 13, 0, 4) * (0.35 < t < 0.7), swing(t, 5, 0, 3), 0)),
		body=beats(4.0, 8, moved=lambda t: (0, 0, 0.004 * math.sin(TAU * 4 * t))),
	)
	leap = lambda t: math.sin(math.pi * min(1, t / 0.7)) if t < 0.7 else 0.0
	made.clip(
		'move',
		body=beats(0.5, 10, lambda t: (swing(t, 16, 0.55), 0, 0), lambda t: (0, 0, 0.20 * leap(t))),
		fore=beats(0.5, 10, lambda t: (-48 * leap(t) + 24 * (t > 0.7), 0, 0)),
		hind=beats(0.5, 10, lambda t: (52 * leap(min(1, t * 1.3)) - 18 * (t > 0.8), 0, 0)),
		ears=beats(0.5, 10, lambda t: (-42 - swing(t, 12), 0, 0)),
	)
	return made


# ------------------------------------------------------------------ birds


def bird(name, coat, tips, beak, span, bill):
	"""A bird on the wing, its wings of two bones each; `idle` glides"""
	made = Thing(name, dense=2.0, picture=256, bends=True, stands=False, reach=0.12)
	k = span / 1.3
	made.node('body', (0, 0, 0))
	made.node('head', (0, -0.17 * k, 0.03 * k), 'body')
	made.node('tail', (0, 0.18 * k, 0.01 * k), 'body')
	skin = turned([(0.0, -0.26), (0.05, -0.21), (0.085, -0.08), (0.075, 0.08), (0.035, 0.20), (0.0, 0.24)], 9).turn(90, 0, 0).scale(k)
	made.add(skin, coat, node='body')
	made.add(ball((0.052 * k, 0.07 * k, 0.055 * k), 2).move(0, -0.245 * k, 0.045 * k), coat, node='head')
	made.add(tube([(0, -0.29 * k, 0.045 * k), (0, (-0.33 - bill * 0.4) * k, 0.04 * k), (0, (-0.33 - bill) * k, 0.02 * k)], [0.024 * k, 0.017 * k, 0.003 * k], 6), beak, node='head')
	eyes(made, (0.043 * k, -0.27 * k, 0.062 * k), 0.010 * k, 'head')
	fan = flat([(-0.03, 0), (0.03, 0), (0.095, 0.20), (0.04, 0.225), (0, 0.215), (-0.04, 0.225), (-0.095, 0.20)], 0.012, 0.003).scale(k)
	made.add(fan.turn(-90, 0, 0).move(0, 0.17 * k, 0.012 * k), tips, node='tail')
	for side, word in ((-1, 'left'), (1, 'right')):
		made.node(word, (side * 0.055 * k, -0.05 * k, 0.045 * k), 'body')
		made.node(f'{word} tip', (side * 0.33 * k, -0.09 * k, 0.05 * k), word)
		inner = [(0.03, 0.10), (0.18, 0.135), (0.35, 0.10), (0.35, -0.07), (0.18, -0.085), (0.03, -0.12)]
		outer = [(0.33, 0.10), (0.47, 0.045), (0.60, -0.05), (0.655, -0.115), (0.56, -0.095), (0.50, -0.115), (0.44, -0.085), (0.38, -0.10), (0.33, -0.07)]
		for outline, paint, node in ((inner, coat, word), (outer, tips, f'{word} tip')):
			# (laid out as seen from above: x along the wing, y forwards)
			wing = flat([(x * side, y) for x, y in (outline if side > 0 else outline[::-1])], 0.016, 0.004).turn(-90, 0, 0).scale(k)
			made.add(wing.bent(lambda p: p * vec(1, 1, 1) + vec(0, 0, 0.045 * k) + np.abs(p[:, :1]) * vec(0, 0, 0.10)), paint, node=node)
	flap, glide = {}, {}
	for side, word in ((-1, 'left'), (1, 'right')):
		flap[word] = beats(0.6, 10, lambda t, side=side: (0, side * (-swing(t, 38) - 6), 0))
		flap[f'{word}__tip'] = beats(0.6, 10, lambda t, side=side: (0, side * -swing(t, 34, -0.16), 0))
		glide[word] = beats(4.0, 16, lambda t, side=side: (0, side * (-4 - swing(t, 3)) + swing(t, 7, 0.1), 0))
		glide[f'{word}__tip'] = beats(4.0, 16, lambda t, side=side: (0, side * (6 + swing(t, 4, 0.2)), 0))
	made.clip('move', body=beats(0.6, 10, moved=lambda t: (0, 0, swing(t, 0.045 * k, 0.5))), **flap)
	made.clip('idle', body=beats(4.0, 16, lambda t: (0, swing(t, 9), swing(t, 3, 0.2)), lambda t: (0, 0, swing(t, 0.06, 0.3))), head=beats(4.0, 16, lambda t: (0, 0, swing(t, 20, 0, 2))), tail=beats(4.0, 16, lambda t: (0, swing(t, 12, 0.1), 0)), **glide)
	return made


def gull(name):
	white = Paint('fur', base='#eceae2', dark='#b9bcc2', pale='#ffffff', long=0.03)
	return bird(name, white, Paint('fur', base='#aab2bd', dark='#4b505c', pale='#d9dee4', long=0.03), Paint('plain', base='#e8a535', size=0.05), 1.3, 0.07)


def crow(name):
	black = Paint('fur', base='#33313f', dark='#16151d', pale='#64607c', long=0.03)
	return bird(name, black, Paint('fur', base='#24222d', dark='#100f15', pale='#4c4960', long=0.03), Paint('plain', base='#4a444a', size=0.05), 1.0, 0.09)


# ------------------------------------------------------------------ wings of colour


def flutterer(made, word, at, size, wing, body, turn=0.0):
	"""A moth or a butterfly at a place, on a bone of its own with one for each wing"""
	made.node(word, at)
	c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
	placed = lambda shape: shape.scale(size).turn(0, 0, turn).move(*at)
	made.add(placed(tube([(0, -0.20, 0.01), (0, -0.04, 0), (0, 0.24, -0.02)], [0.03, 0.05, 0.012], 6)), body, node=word)
	for side, name in ((-1, 'l'), (1, 'r')):
		made.node(f'{word} {name}', tuple(np.array(at) + np.array((side * 0.03 * c, side * 0.03 * s, 0)) * size), word)
		outline = [(0.02, 0.14), (0.24, 0.34), (0.46, 0.36), (0.50, 0.20), (0.36, 0.02), (0.42, -0.16), (0.30, -0.33), (0.14, -0.28), (0.02, -0.08)]
		shape = flat([(x * side, y) for x, y in (outline if side > 0 else outline[::-1])], 0.02).turn(-90, 0, 0)
		made.add(placed(shape), wing, node=f'{word} {name}')


def wing_beats(word, seconds, flaps, much=58, rest=None):
	"""Both wings of one up and down, `flaps` times in a clip"""
	keys = {}
	for side, name in ((-1, 'l'), (1, 'r')):
		keys[f'{word}__{name}'] = beats(seconds, flaps * 6, lambda t, side=side: (0, -side * (12 + swing(t, much, 0, flaps)) * (rest(t) if rest else 1), 0))
	return keys


def moths(name):
	"""Five moths about a light that is not there: a cloud's piece, three across"""
	made = Thing(name, dense=4.0, picture=256, bends=True, stands=False, reach=0.05)
	r = made.r
	keys, fast = {}, {}
	colours = (('#cdb6ea', '#6d4e9e', '#fff1ff'), ('#e9d3a4', '#8a6a48', '#fffbe6'), ('#9fc7dd', '#4b6690', '#eefcff'))
	for k in range(5):
		base, dark, pale = colours[k % 3]
		angle = TAU * k / 5
		at = (math.cos(angle) * r.uniform(0.5, 1.2), math.sin(angle) * r.uniform(0.5, 1.2), 1.3 + r.uniform(-0.5, 0.6))
		word = f'moth {k + 1}'
		flutterer(made, word, at, r.uniform(0.26, 0.36), Paint('plain', base=base, dark=dark, pale=pale, size=0.10), Paint('fur', base=pale, dark=dark, long=0.02), r.uniform(0, 360))
		a, b, c, turns = r.uniform(0.25, 0.5), r.uniform(0.25, 0.5), r.random(), r.choice((1, 2))
		path = lambda t, a=a, b=b, c=c, turns=turns: (swing(t, a, c, turns), swing(t, b, c + 0.25, turns), swing(t, 0.22, c, turns + 1))
		turn = lambda t, c=c, turns=turns: (swing(t, 14, c, 3), swing(t, 14, c, 2), swing(t, 55, c, turns))
		for clip, seconds, flaps in ((keys, 6.0, 30), (fast, 3.0, 20)):
			clip[word.replace(' ', '__')] = beats(seconds, 24, turn, path)
			clip.update(wing_beats(word.replace(' ', '__'), seconds, flaps))
	made.clip('idle', **keys)
	made.clip('move', **fast)
	return made


def butterfly(name):
	"""One butterfly, larger than any is, so that it is seen from above"""
	made = Thing(name, dense=5.0, picture=128, bends=True, stands=False, reach=0.05)
	flutterer(made, 'body', (0, 0, 0), 0.42, Paint('plain', base='#f0a63a', dark='#7c2f1c', pale='#ffe9a0', size=0.09), Paint('fur', base='#4a332c', long=0.02))
	slow = lambda t: 1.0 if t < 0.5 else 0.35
	made.clip('idle', body=beats(3.0, 12, moved=lambda t: (0, 0, swing(t, 0.03))), **wing_beats('body', 3.0, 5, rest=slow))
	made.clip('move', body=beats(2.0, 16, lambda t: (swing(t, 10, 0, 2), swing(t, 12), swing(t, 25)), lambda t: (swing(t, 0.22), 0, swing(t, 0.18, 0.2, 2))), **wing_beats('body', 2.0, 9))
	return made


# ------------------------------------------------------------------ water and shore


def fish(name):
	"""A fish: `move` is one leap out of the water over 1.6 m, its water at 0; `idle` swims in place under it"""
	made = Thing(name, dense=2.2, picture=256, bends=True, stands=False, foot=-1, reach=0.15)
	scales = Paint('fur', base='#5f93a4', dark='#27475c', pale='#b9e0dc', belly='#f2efe0', long=0.035)
	fin = Paint('plain', base='#d97b4a', dark='#8d3d2d', pale='#ffc58a', size=0.08)
	made.node('body', (0, 0, -0.45))
	made.node('rear', (0, 0.10, -0.45), 'body')
	made.node('tail', (0, 0.30, -0.45), 'rear')
	skin = tube(curve([(0, -0.42, -0.46), (0, -0.30, -0.45), (0, -0.05, -0.44), (0, 0.18, -0.45), (0, 0.36, -0.45)], 2), [0.02, 0.085, 0.13, 0.085, 0.03], 10, flat=0.62)
	made.add(skin, scales, weights=pulled(body=((0, -0.4, -0.45), (0, -0.02, -0.45), 0.12), rear=((0, 0.10, -0.45), (0, 0.24, -0.45), 0.08), tail=((0, 0.32, -0.45), (0, 0.42, -0.45), 0.06)))
	made.add(flat([(0, 0), (0.17, 0.17), (0.115, 0), (0.17, -0.17)], 0.014, 0.003).turn(0, 0, 90).move(0, 0.34, -0.45), fin, node='tail')
	made.add(flat([(-0.12, 0), (0.14, 0), (0.10, 0.11), (-0.03, 0.085)], 0.014, 0.003).turn(0, 0, 90).move(0, -0.02, -0.33), fin, node='body')
	for side in (-1, 1):
		made.add(flat([(0, 0), (0.12, 0.02), (0.13, -0.06)], 0.012).turn(0, 0, 90 - side * 35).move(side * 0.07, -0.14, -0.49), fin, node='body')
	eyes(made, (0.052, -0.315, -0.43), 0.017, 'body')
	made.clip('idle', body=beats(1.6, 8, lambda t: (0, 0, swing(t, 5, 0.5))), rear=beats(1.6, 8, lambda t: (0, 0, swing(t, 13))), tail=beats(1.6, 8, lambda t: (0, 0, swing(t, 22, -0.15))))
	made.clip(
		'move',
		body=[(1.4 * k / 12, (-58 + 116 * k / 12, 0, 12 * math.sin(k)), (0, 1.1 - 2.2 * k / 12, 1.35 * math.sin(math.pi * k / 12) - 0.25)) for k in range(13)] + [(3.6, (58, 0, 0), (0, -1.1, -0.5)), (3.7, (-58, 0, 0), (0, 1.1, -0.5)), (4.0, (-58, 0, 0), (0, 1.1, -0.25))],
		rear=beats(4.0, 40, lambda t: (0, 0, swing(t, 22, 0, 12) * (t < 0.36))),
		tail=beats(4.0, 40, lambda t: (0, 0, swing(t, 30, -0.15, 12) * (t < 0.36))),
	)
	return made


def crab(name):
	"""A crab, going sideways"""
	made = Thing(name, dense=2.4, picture=256, bends=True, reach=0.12)
	red = Paint('shell', base='#c9573a', dark='#6d2723', pale='#f3a878', bands=5)
	made.node('body', (0, 0, 0.14))
	made.add(ball((0.21, 0.155, 0.085), 2, lumps=0.12, seed=3).move(0, 0, 0.15), red, node='body')
	for side in (-1, 1):
		made.add(tube([(side * 0.06, -0.14, 0.17), (side * 0.065, -0.17, 0.235)], [0.012, 0.010], 5), red, node='body')
		made.add(ball(0.019, 1).move(side * 0.066, -0.172, 0.245), EYE, node='body')
		claw = f'claw {"l" if side < 0 else "r"}'
		made.node(claw, (side * 0.17, -0.10, 0.14), 'body')
		made.add(tube(curve([(side * 0.17, -0.10, 0.14), (side * 0.29, -0.17, 0.15), (side * 0.22, -0.27, 0.14)], 2), [0.03, 0.035, 0.03], 6), red, node=claw)
		made.add([ball((0.055, 0.085, 0.042), 1).move(side * 0.19, -0.325, 0.14), tube(curve([(side * 0.215, -0.37, 0.14), (side * 0.215, -0.44, 0.14), (side * 0.165, -0.475, 0.14)], 2), [0.028, 0.022, 0.004], 5), tube(curve([(side * 0.165, -0.37, 0.14), (side * 0.13, -0.42, 0.14), (side * 0.145, -0.465, 0.14)], 2), [0.022, 0.017, 0.004], 5)], red, node=claw)
		for k in range(4):
			leg = f'leg {"l" if side < 0 else "r"}{k + 1}'
			y = -0.05 + 0.055 * k
			made.node(leg, (side * 0.16, y, 0.13), 'body')
			made.add(tube([(side * 0.15, y, 0.13), (side * 0.27, y * 1.7, 0.20), (side * 0.34, y * 2.2, 0.0)], [0.022, 0.019, 0.004], 5), red, node=leg)
	step = lambda k, side, much: beats(0.4, 8, lambda t: (0, swing(t, much, 0.5 * (k % 2) + (0.25 if side > 0 else 0)), 0))
	made.clip('idle', claw__l=beats(3.2, 16, lambda t: (-24 * max(0, swing(t, 1)), 0, 0)), claw__r=beats(3.2, 16, lambda t: (-24 * max(0, swing(t, 1, 0.5)), 0, 0)), body=beats(3.2, 16, moved=lambda t: (0, 0, swing(t, 0.008, 0, 2))))
	made.clip('move', body=beats(0.4, 8, lambda t: (0, swing(t, 3), 0), lambda t: (0, 0, 0.012 * math.sin(TAU * 2 * t))), claw__l=beats(0.4, 8, lambda t: (-20, 0, 0)), claw__r=beats(0.4, 8, lambda t: (-20, 0, 0)), **{f'leg__{"l" if side < 0 else "r"}{k + 1}': step(k, side, 17) for side in (-1, 1) for k in range(4)})
	return made


def lizard(name):
	"""A lizard on a warm stone"""
	made = Thing(name, dense=2.6, picture=256, bends=True, reach=0.1)
	skin = Paint('fur', base='#6f9a4a', dark='#2f4a2c', pale='#d6cf6a', belly='#efe4b4', long=0.02)
	made.node('body', (0, 0.05, 0.07))
	made.node('front', (0, -0.05, 0.08), 'body')
	made.node('head', (0, -0.18, 0.09), 'front')
	made.node('tail', (0, 0.16, 0.06), 'body')
	made.node('tip', (0, 0.36, 0.03), 'tail')
	back = curve([(0, -0.31, 0.085), (0, -0.24, 0.10), (0, -0.16, 0.09), (0, 0, 0.085), (0, 0.16, 0.07), (0, 0.38, 0.03), (0, 0.64, 0.015)], 2)
	made.add(
		tube(back, [0.018, 0.05, 0.043, 0.066, 0.05, 0.026, 0.004], 9, flat=0.8), skin,
		weights=pulled(body=((0, 0, 0.08), (0, 0.14, 0.07), 0.07), front=((0, -0.13, 0.09), (0, -0.05, 0.08), 0.06), head=((0, -0.3, 0.09), (0, -0.2, 0.09), 0.05), tail=((0, 0.2, 0.06), (0, 0.34, 0.03), 0.05), tip=((0, 0.4, 0.03), (0, 0.64, 0.01), 0.05)),
	)
	eyes(made, (0.034, -0.258, 0.122), 0.011, 'head')
	legs = {}
	for word, side, y, home, phase in (('fl', -1, -0.09, 'front', 0), ('fr', 1, -0.09, 'front', 0.5), ('bl', -1, 0.12, 'body', 0.5), ('br', 1, 0.12, 'body', 0)):
		made.node(word, (side * 0.04, y, 0.07), home)
		made.add(tube(curve([(side * 0.03, y, 0.07), (side * 0.12, y + 0.02, 0.075), (side * 0.145, y - 0.04, 0.008)], 2), [0.024, 0.02, 0.013], 6), skin, node=word)
		made.add(flat([(0, 0.03), (0.035, -0.05), (0.01, -0.03), (0, -0.06), (-0.01, -0.03), (-0.035, -0.05)], 0.012).turn(-90, 0, 0).scale(1, -1, 1).move(side * 0.148, y - 0.06, 0.008), skin, node=word)
		legs[word] = beats(0.4, 8, lambda t, phase=phase, side=side: (0, side * -14 * max(0, math.cos(TAU * (t + phase))), side * swing(t, 32, phase)))
	made.clip('idle', head=[(0, (0, 0, 0), (0, 0, 0)), (1.0, (0, 0, 0), (0, 0, 0)), (1.1, (-16, 0, 20), (0, 0, 0)), (2.2, (-16, 0, 20), (0, 0, 0)), (2.3, (-10, 0, -22), (0, 0, 0)), (3.4, (-10, 0, -22), (0, 0, 0)), (3.5, (0, 0, 0), (0, 0, 0)), (4.0, (0, 0, 0), (0, 0, 0))], front=beats(4.0, 16, lambda t: (-3 - swing(t, 3, 0, 4), 0, 0)), tail=beats(4.0, 16, lambda t: (0, 0, swing(t, 10))), tip=beats(4.0, 16, lambda t: (0, 0, swing(t, 24, -0.2))))
	made.clip('move', front=beats(0.4, 8, lambda t: (0, 0, swing(t, 13))), head=beats(0.4, 8, lambda t: (0, 0, swing(t, -11))), tail=beats(0.4, 8, lambda t: (0, 0, swing(t, 20, 0.35))), tip=beats(0.4, 8, lambda t: (0, 0, swing(t, 28, 0.15))), **legs)
	return made


def frog(name):
	"""A frog of the ponds; it goes in jumps"""
	made = Thing(name, dense=3.0, picture=256, bends=True, reach=0.1)
	skin = Paint('fur', base='#5f9a3f', dark='#2c5230', pale='#b9d766', belly='#f1ecc2', long=0.02)
	made.node('body', (0, 0.06, 0.05))
	made.node('throat', (0, -0.11, 0.08), 'body')
	made.add(melded([ball((0.105, 0.14, 0.075), 2).move(0, 0.03, 0.095), ball((0.09, 0.085, 0.055), 2).move(0, -0.10, 0.125), *[ball(0.034, 1).move(side * 0.055, -0.115, 0.175) for side in (-1, 1)]], 0.014, 420, smooth=2), skin, node='body')
	made.add(ball((0.062, 0.05, 0.036), 1).move(0, -0.115, 0.088), Paint('plain', base='#f1ecc2', size=0.05), node='throat')
	for side in (-1, 1):
		made.add(ball((0.018, 0.023, 0.020), 1).move(side * 0.074, -0.132, 0.182), Paint('plain', base='#2a2016', dark='#120d0a', pale='#e6b23c', size=0.04), node='body')
		hind, fore = ('hl', 'fl') if side < 0 else ('hr', 'fr')
		made.node(hind, (side * 0.08, 0.10, 0.07), 'body')
		made.node(fore, (side * 0.075, -0.07, 0.08), 'body')
		made.add([ball((0.045, 0.095, 0.045), 1).turn(0, 0, side * 28).move(side * 0.125, 0.05, 0.065), tube([(side * 0.15, -0.01, 0.035), (side * 0.14, 0.13, 0.02)], [0.024, 0.018], 6), flat([(0, 0), (0.05, -0.10), (0.015, -0.085), (0, -0.115), (-0.015, -0.085), (-0.05, -0.10)], 0.012).turn(-90, 0, 0).scale(1, -1, 1).move(side * 0.15, 0.11, 0.008)], skin, node=hind)
		made.add([tube([(side * 0.08, -0.07, 0.08), (side * 0.12, -0.08, 0.045), (side * 0.095, -0.12, 0.008)], [0.022, 0.017, 0.012], 6), flat([(0, 0.01), (0.03, -0.05), (0, -0.04), (-0.03, -0.05)], 0.010).turn(-90, 0, 0).scale(1, -1, 1).move(side * 0.095, -0.12, 0.007)], skin, node=fore)
	made.clip('idle', throat=beats(3.0, 24, moved=lambda t: (0, -0.004, -0.016 * max(0, swing(t, 1, 0, 6)))), body=beats(3.0, 24, lambda t: (-3 * (0.4 < t < 0.7), 0, 0)))
	air = lambda t: math.sin(math.pi * (t - 0.2) / 0.5) if 0.2 < t < 0.7 else 0.0
	legs = {word: beats(0.9, 18, lambda t, side=side: (72 * air(t), 0, side * -26 * air(t))) for word, side in (('hl', -1), ('hr', 1))}
	arms = {word: beats(0.9, 18, lambda t: (-50 * air(t), 0, 0)) for word in ('fl', 'fr')}
	made.clip('move', body=beats(0.9, 18, lambda t: (-26 * math.sin(TAU * (t - 0.2) / 1.0) * (0.2 < t < 0.7), 0, 0), lambda t: (0, 0, 0.28 * air(t) - 0.012 * (t <= 0.2 or t >= 0.7))), **legs, **arms)
	return made


THINGS = {
	'gull': gull, 'crow': crow, 'moths': moths, 'butterfly': butterfly, 'fish': fish, 'crab': crab, 'hare': hare, 'deer': deer, 'sheep': sheep,
	'lizard': lizard, 'frog': frog,
}
