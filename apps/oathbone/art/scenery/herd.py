"""
The starving herds of the wind people (chapter 3): long-horned cattle of the steppe, all hide and bones, that walk, graze and fall. One skin on a few
bones like what `life.py` makes. Its front looks along -y.
"""
import math

import numpy as np

from kit import Thing
from life import beast, beats, eyes, swing
from paints import Paint
from shapes import ball, curve, flat, melded, tube

HORN = Paint('plain', base='#b3a587', dark='#4a4038', pale='#ddd2b6', size=0.3)
MUZZLE = Paint('plain', base='#4d4341', dark='#2c2628', pale='#7d6f69', size=0.12)
STILL = (0, 0, 0)


def herd_cow(name):
	"""1: dun, its horns whole; 2: grey, a horn broken off. 2.6 long, 1.65 at the back. Clips `idle`, `graze`, `move`, `die`"""
	broken = name.endswith('2')
	made = Thing(name, dense=1.0, picture=512, bends=True, reach=0.45)
	r = made.r
	if broken:
		fur = Paint('fur', base='#7d7a75', dark='#46444a', pale='#aaa69c', belly='#8f8a80', long=0.10)
		shag = Paint('fur', base='#5c595b', dark='#343238', pale='#837f7c', long=0.16)
	else:
		fur = Paint('fur', base='#7d6a50', dark='#443629', pale='#a8967a', belly='#8b7c66', long=0.10)
		shag = Paint('fur', base='#574634', dark='#302621', pale='#7d6a50', long=0.16)
	long, high, deep = 1.62, 1.56, 0.40
	front, back, middle = -long / 2, long / 2, high - deep
	hang = [tube(curve([(0, back + 0.02, 1.36), (0, back + 0.13, 1.20), (0, back + 0.11, 0.72)], 3), [0.05, 0.045, 0.04, 0.034, 0.03, 0.028, 0.026], 6), ball((0.055, 0.055, 0.17), 1).move(0, back + 0.11, 0.62)]
	tail = melded(hang, 0.025, 130, smooth=1)
	walk = beast(made, fur, long, high, deep, ((0, -1.22, 1.40), 0.165), ((0, -1.62, 0.98), 0.165), (0.16, 0.075, 0.05, 0.21), tail, 1500, 0.045, step=17, tail_fur=shag)
	# what hunger left: the back's ridge, the hips, the shoulder blades and each rib under the hide
	ridge = curve([(0, front + 0.22, high - 0.09), (0, front + 0.45, high - 0.035), (0, 0.15, high - 0.06), (0, back - 0.15, high - 0.065), (0, back + 0.04, high - 0.20)], 3)
	bones = [tube(ridge, list(np.interp(np.linspace(0, 1, len(ridge)), (0, 0.3, 0.8, 1), (0.02, 0.055, 0.055, 0.02))), 8, flat=1.6)]
	for side in (-1, 1):
		bones.append(ball((0.085, 0.15, 0.085), 2).turn(24, side * 30, 0).move(side * 0.23, back - 0.24, high - 0.125))
		bones.append(ball((0.05, 0.13, 0.25), 2).turn(-16, side * 8, 0).move(side * 0.325, front + 0.22, middle + 0.05))
		for k in range(6):
			y = front + 0.42 + 0.125 * k
			round_ = 0.412 - 0.010 * k
			bow = [(side * math.sin(a) * round_ * 1.17, y + 0.10 * a / 2.4, middle - 0.03 + math.cos(a) * round_) for a in np.linspace(0.55, 2.35, 7)]
			bones.append(tube(bow, [0.014, 0.030, 0.037, 0.039, 0.037, 0.030, 0.012], 5))
	made.add(melded(bones, 0.026, 900, smooth=1, sharp=70), fur, node='body')
	# the long hair: under the neck and the belly, over the eyes, clotted
	for k in range(9):
		y = front + 0.02 + 1.30 * k / 8 + r.uniform(-0.03, 0.03)
		side = -1 if k % 2 else 1
		drop = r.uniform(0.17, 0.30) * (1.15 if k < 3 else 0.85)
		made.add(tube([(side * 0.10, y, middle - 0.27), (side * 0.13, y + 0.03, middle - 0.36 - drop * 0.4), (side * 0.09, y + 0.06, middle - 0.36 - drop)], [0.115, 0.085, 0.008], 6, flat=1.5), shag, node='body')
	for k in range(5):
		t = k / 4
		at = np.array((0, front - 0.02, middle + 0.04)) * (1 - t) + np.array((0, -1.16, 1.24)) * t
		made.add(tube([tuple(at + (0, 0, 0.06)), tuple(at + (0.03 * (-1) ** k, 0.02, -0.13)), tuple(at + (0.0, 0.05, -0.32 + 0.06 * t))], [0.10, 0.075, 0.006], 6), shag, node='neck')
	for k in range(5):
		x = 0.045 * (k - 2)
		made.add(tube([(x * 0.7, -1.20, 1.565), (x * 1.5, -1.36, 1.46), (x * 1.6, -1.44, 1.27 + 0.02 * (k % 2))], [0.05, 0.042, 0.005], 5), shag, node='head')
	made.add(ball((0.098, 0.10, 0.088), 2).turn(38, 0, 0).move(0, -1.615, 0.985), MUZZLE, node='head')
	eyes(made, (0.142, -1.335, 1.32), 0.027, 'head')
	for side in (-1, 1):
		made.add(flat([(0, 0), (0.06, 0.07), (0.045, 0.24), (-0.045, 0.15)], 0.03, 0.008).turn(-14, side * 112, 0).move(side * 0.14, -1.20, 1.44), fur, node='head')
		path = curve([(side * 0.09, -1.20, 1.53), (side * 0.36, -1.19, 1.60), (side * 0.66, -1.26, 1.72), (side * 0.80, -1.34, 1.99), (side * 0.76, -1.36, 2.16)], 3)
		sizes = np.interp(np.linspace(0, 1, len(path)), (0, 0.3, 0.75, 1), (0.062, 0.055, 0.034, 0.004))
		if broken and side > 0:
			cut = len(path) // 2
			path, sizes = path[:cut], sizes[:cut]
		made.add(tube(path, list(sizes), 7, jag=0.05 if broken and side > 0 else 0), HORN, node='head')
	chew = [(0.4 * k, (2.2 * (k % 2), 0, 3 * math.sin(k * 0.6)), STILL) for k in range(16)]
	made.clip(
		'idle',
		neck=beats(6.0, 8, lambda t: (4 + swing(t, 3), 0, swing(t, 5, 0.2))),
		head=[*chew, (6.0, STILL, STILL)] if chew[-1][0] < 6.0 else [*chew[:-1], (6.0, STILL, STILL)],
		body=beats(6.0, 8, moved=lambda t: (0, 0, 0.006 * math.sin(math.tau * 2 * t))),
		tail=beats(6.0, 18, lambda t: (0, swing(t, 20, 0, 6) * (0.2 < t < 0.55), 0)),
	)
	made.clip(
		'graze',
		neck=beats(5.0, 10, lambda t: (74 + swing(t, 2.5, 0, 2), 0, swing(t, 7))),
		head=beats(5.0, 20, lambda t: (-24 + swing(t, 7, 0, 5), 0, 0)),
		tail=beats(5.0, 15, lambda t: (0, swing(t, 16, 0, 5) * (t > 0.6), 0)),
	)
	made.clip(
		'move',
		body=beats(1.5, 8, lambda t: (0, swing(t, 1.6), 0), lambda t: (0, 0, 0.022 * math.sin(math.tau * 2 * t))),
		neck=beats(1.5, 8, lambda t: (14 + swing(t, 4, 0.1, 2), 0, 0)),
		tail=beats(1.5, 8, lambda t: (0, swing(t, 6), 0)),
		**walk(1.5),
	)
	# the knees go first, then it lies down on its side and does not get up
	low = -(middle - 0.45)
	knees = dict(fl=(-34, 0, 0), fr=(-40, 0, 0), bl=(20, 0, 0), br=(26, 0, 0))
	made.clip(
		'die',
		body=[(0, STILL, STILL), (0.7, (13, 0, 0), (0, -0.05, -0.30)), (1.2, (9, 22, 0), (0.10, -0.05, -0.42)), (1.75, (2, 84, 0), (0.25, 0, low)), (1.95, (2, 80, 0), (0.25, 0, low + 0.03)), (2.2, (2, 84, 0), (0.25, 0, low)), (3.0, (2, 84, 0), (0.25, 0, low))],
		neck=[(0, STILL, STILL), (0.7, (-20, 0, 0), STILL), (1.2, (-26, 0, -8), STILL), (1.85, (6, 0, 14), STILL), (2.3, (12, 0, 4), STILL), (3.0, (14, 0, 4), STILL)],
		head=[(0, STILL, STILL), (0.7, (-12, 0, 0), STILL), (1.85, (12, 0, 6), STILL), (2.3, (-6, 0, 0), STILL), (3.0, (-6, 0, 0), STILL)],
		**{bone: [(0, STILL, STILL), (0.7, turn, STILL), (1.75, tuple(0.6 * a for a in turn), STILL), (3.0, tuple(0.35 * a for a in turn), STILL)] for bone, turn in knees.items()},
		**{f'{bone}__low': [(0, STILL, STILL), (0.7, (62 if bone[0] == 'f' else -30, 0, 0), STILL), (1.75, (24 if bone[0] == 'f' else -12, 0, 0), STILL), (3.0, (18 if bone[0] == 'f' else -10, 0, 0), STILL)] for bone in knees},
	)
	return made


THINGS = {'herd_cow_1': herd_cow, 'herd_cow_2': herd_cow}
