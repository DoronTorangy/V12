"""
The pictures the bottom heroes' abilities are made of (`src/centuries/look/fx/bottom*.ts`), beside those everybody uses (`spell_pictures.py`): Grin's
teeth and bile, what comes out of Cobb's two barrels, the glass Josk looks through and his blanket.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python spell_pictures_bottom.py             all of them
    … --python spell_pictures_bottom.py -- teeth scope                                                                              those named

They go to `public/textures/centuries/fx`, a square of 256 each, in greys that the effect colours. Along a band is right, from its near edge to its
far one is up; the alpha is also the order in which it is eaten away.
"""
import math
import os
import sys

asked = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../../packages/folk/art'))
# (the folk's own are not painted again: none of them has this name)
sys.argv = [sys.argv[0], '--', 'none of them']
import numpy as np
import spells
from spells import P, TURN, cells, cloud, line, step

spells.OUT = os.path.join(HERE, '../../public/textures/centuries/fx')


def fang(x, y, foot, tip, wide, bend):
	"""One tooth standing up: how much of it is there, and how it is lit (its left side catches the light)"""
	along = np.clip((y - foot) / (tip - foot), 0, 1)
	middle = bend * along**2
	half = wide * (1 - along**1.7) * (0.86 + 0.3 * np.sin(np.clip(along * 1.6, 0, 1) * math.pi))
	off = (x - middle) / np.maximum(half, 1e-4)
	inside = step(1.0, 0.86, np.abs(off)) * (y > foot) * (y < tip)
	round_ = np.sqrt(np.clip(1 - off**2, 0, 1))
	light = 0.4 + 0.34 * round_ - 0.24 * off + 0.24 * along + 0.25 * line(off + 0.4, 0.16) * (along < 0.85)
	return inside, light * (0.55 + 0.45 * step(0, 0.3, along))


def teeth():
	"""A row of fangs standing in their gum, long and short. It meets itself left and right"""
	grey, alpha = np.zeros_like(P.x), np.zeros_like(P.x)
	for i, (tall, wide, bend) in enumerate(((0.95, 0.088, 0.03), (0.6, 0.07, -0.02), (0.82, 0.08, -0.03), (0.52, 0.066, 0.02), (0.98, 0.09, -0.04), (0.66, 0.07, 0.03))):
		for turn in (-1, 0, 1):
			inside, light = fang(P.u - (i + 0.5) / 6 + turn, P.v, 0.02, tall, wide, bend)
			grey = np.where(inside > 0.3, light, grey)
			alpha = np.maximum(alpha, inside)
	return np.clip(grey, 0, 1), np.clip(alpha * (1 - 0.35 * P.v), 0, 1)


def tooth():
	"""One fang by itself, its root torn"""
	inside, light = fang(P.x, P.y, -0.86, 0.94, 0.42, 0.22)
	root = step(-0.78, -0.62, P.y + 0.14 * np.sin(P.x * 17))
	rings = 0.1 * line(((P.y * 7) % 1) - 0.5, 0.14) * (P.y < -0.1)
	return np.clip(light - rings, 0, 1), inside * root


def scope():
	"""What a rifle's glass shows: a ring in a ring, marks round it, and the cross in it that leaves its middle free"""
	ring = np.maximum(line(P.r - 0.84, 0.028), 0.7 * line(P.r - 0.6, 0.012))
	turned = ((P.a / TURN * 24) % 1) - 0.5
	marks = line(turned * P.r, 0.05) * step(0.68, 0.7, P.r) * step(0.8, 0.78, P.r) * 0.8
	near = np.minimum(np.abs(P.x), np.abs(P.y))
	far = np.maximum(np.abs(P.x), np.abs(P.y))
	cross = step(0.02 + 0.05 * step(0.55, 0.9, far), 0.005, near) * step(0.17, 0.2, far) * step(0.98, 0.95, far)
	dot = step(0.055, 0.035, P.r)
	glow = 0.25 * line(P.r - 0.84, 0.1)
	sharp = np.maximum(np.maximum(ring, marks), np.maximum(cross, dot))
	return np.clip(0.6 + 0.4 * sharp, 0, 1), np.clip(np.maximum(sharp, glow), 0, 1) * step(1, 0.97, P.r)


def spill():
	"""Something thick spat along a path: lobes to either side, a skin with a light on it, blisters. It meets itself at its two ends"""
	edge = 0.62 + 0.3 * cloud(P.u, P.v * 0 + step(-0.01, 0.01, P.y) * 0.5, 5, 2, 411, 3)
	off = np.abs(P.y) / edge
	inside = step(1.0, 0.93, off)
	skin = cloud(P.u, P.v, 5, 5, 412, 4)
	near, second, _ = cells(P.u, P.v, 7, 7, 413)
	blister = step(0.34, 0.1, near) * step(0.72, 0.5, off)
	shine = line(near - 0.2, 0.07) * step(0.2, 0.75, skin)
	rim = line(off - 0.9, 0.07)
	grey = 0.34 + 0.24 * skin + 0.28 * blister + 0.4 * shine * (off < 0.8) + 0.5 * rim
	return np.clip(grey, 0, 1), np.clip(inside * (0.72 + 0.28 * rim - 0.3 * skin * (1 - blister)), 0, 1)


def blastfan():
	"""What leaves two barrels at once, laid out as a fan: spears of fire that spread, hot at the mouth and torn at their ends"""
	spears = cloud(P.u, P.v * 0.12, 13, 1, 421, 3)
	fine = cloud(P.u, P.v * 0.4, 34, 3, 422, 3)
	reach = 0.78 + 0.34 * spears
	tip = step(reach, reach - 0.22, P.v) * step(1, 0.97, P.v)
	heart = step(0.95, 0.1, P.v) * (0.45 + 0.75 * spears)
	sides = step(0, 0.06, P.u) * step(1, 0.94, P.u)
	body = tip * (0.35 + 0.5 * fine + 0.45 * heart)
	return np.clip(0.3 + 0.55 * heart + 0.35 * step(0.55, 0.9, fine), 0, 1), np.clip(body * sides, 0, 1)


def blanket():
	"""A herder's blanket: woven stripes, a row of lozenges between them, and its fringe below. It meets itself left and right"""
	u, v = P.u, P.v
	weave = 0.5 + 0.5 * np.sin(u * TURN * 64) * np.sin(v * TURN * 64)
	zig = np.abs(((u * 8) % 1) - 0.5) * 2
	lozenge = np.abs((v - 0.56) / 0.13) + zig
	grey = 0.46 + 0.0 * u
	for at, wide, tone in ((0.27, 0.03, 0.92), (0.34, 0.016, 0.22), (0.8, 0.03, 0.92), (0.87, 0.016, 0.22), (0.95, 0.02, 0.8)):
		grey = np.where(np.abs(v - at) < wide, tone, grey)
	grey = np.where(np.abs(v - 0.56) < 0.15, 0.26, grey)
	grey = np.where(lozenge < 0.95, 0.95, grey)
	grey = np.where(lozenge < 0.5, 0.4, grey)
	folds = 0.5 + 0.5 * np.sin(u * TURN * 5 + 1.6 * cloud(u, v * 0.4, 4, 2, 431, 2))
	threads = step(0.35, 0.6, np.abs(((u * 40) % 1) - 0.5) * 2)
	hem = 0.17
	inside = np.where(v > hem, 1, threads * step(0.02, 0.06, v - 0.05 * cloud(u, v * 0, 20, 1, 432, 1)))
	return np.clip(grey * (0.62 + 0.4 * folds) * (0.84 + 0.2 * weave), 0, 1), np.clip(inside * (0.75 + 0.25 * folds), 0, 1)


def gob():
	"""A gob of something thick in the air: round lobes run together, a wet light on its upper side and a dark rim"""
	lobes = 0.66 + 0.1 * np.sin(P.a * 3 + 0.7) + 0.07 * np.sin(P.a * 5 + 2.1) + 0.04 * np.sin(P.a * 8 + 0.4)
	off = P.r / lobes
	inside = step(1.0, 0.93, off)
	small = step(0.13, 0.1, np.hypot(P.x - 0.74, P.y - 0.5)) + step(0.09, 0.065, np.hypot(P.x + 0.78, P.y + 0.52))
	light = step(0.3, 0.1, np.hypot((P.x + 0.2) * 1.1, (P.y - 0.3) * 1.9)) + 0.7 * step(0.1, 0.05, np.hypot(P.x - 0.2, P.y - 0.36))
	grey = 0.66 + 0.22 * P.y - 0.34 * step(0.68, 1.0, off) * (off < 1) + 0.6 * light
	return np.clip(grey, 0, 1), np.clip(inside + small, 0, 1)


SINGLE = {'teeth': teeth, 'tooth': tooth, 'scope': scope, 'spill': spill, 'blastfan': blastfan, 'blanket': blanket, 'gob': gob}
os.makedirs(spells.OUT, exist_ok=True)
for name, painter in SINGLE.items():
	if not asked or name in asked:
		spells.write(name, 1, 1, lambda _, painter=painter: painter())
