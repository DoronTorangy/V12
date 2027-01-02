"""
The pictures the support heroes' abilities, the vows and the items are made of (`src/centuries/look/fx/support*.ts`, `items.ts`), beside those everybody
uses (`spell_pictures.py`): Oma's frieze and potsherd, Sylie's needle and moon, Ondrel's hook, bell and whirlpool, Ebbe's drum and the names on it,
Whist's mouths, and what an hourglass, a nail, a bell and a seam are known by.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python spell_pictures_support.py             all of them
    … --python spell_pictures_support.py -- frieze whirl                                                                              those named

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
from spells import P, TURN, cells, cloud, curl, folded, line, lit_from_above, polygon, ring_of, segment, sigil, step

spells.OUT = os.path.join(HERE, '../../public/textures/centuries/fx')
BOX = np.maximum


def bevelled(d, light=0.06):
	"""A sign cut out of a distance: under nothing is inside"""
	return np.clip(0.55 + 0.45 * line(d + light, light * 0.9) + 0.18 * P.y, 0, 1), step(0.02, -0.02, d)


def way_to(x, y, points):
	"""How far a place is from a line through points"""
	return np.min([segment(x, y, ax, ay, bx, by)[0] for (ax, ay), (bx, by) in zip(points, points[1:])], axis=0)


# ---- Oma


def frieze():
	"""What is painted round a jar: a key running along below, a zigzag over it with a dot in each tooth, two lines at either end"""
	u, v = P.u, P.v
	drawn = np.zeros_like(u)
	for at, wide in ((0.04, 0.02), (0.1, 0.01), (0.46, 0.012), (0.52, 0.012), (0.9, 0.01), (0.96, 0.02)):
		drawn = np.maximum(drawn, step(wide + 0.006, wide - 0.002, np.abs(v - at)))
	x, y = (u * 4) % 1, (v - 0.14) / 0.28
	key = way_to(x, y, [(0, 0.06), (0.12, 0.06), (0.12, 0.94), (0.86, 0.94), (0.86, 0.3), (0.4, 0.3), (0.4, 0.62), (0.62, 0.62)])
	key = np.minimum(key, way_to(x, y, [(0.12, 0.06), (1, 0.06)]))
	drawn = np.maximum(drawn, step(0.075, 0.05, key) * (y > -0.1) * (y < 1.1))
	tooth = np.abs(((u * 6) % 1) - 0.5) * 2
	zig = np.abs((v - 0.57) / 0.28 - tooth)
	drawn = np.maximum(drawn, step(0.13, 0.08, zig) * (v > 0.53) * (v < 0.89))
	dots = np.minimum(np.hypot((((u * 6) % 1) - 0.5) / 6, v - 0.79), np.hypot(((((u + 1 / 12) * 6) % 1) - 0.5) / 6, v - 0.63))
	drawn = np.maximum(drawn, step(0.028, 0.02, dots))
	skin = cloud(u, v, 5, 5, 511, 4)
	hand = 0.75 + 0.35 * cloud(u, v, 16, 16, 512, 2)
	return np.clip(0.34 + 0.18 * skin + 0.62 * drawn * hand, 0, 1), np.clip(0.2 + 0.14 * skin + 0.8 * drawn * hand, 0, 1)


def sherd():
	"""A piece of a great jar, broken all round: its painted band runs across it, and its broken edge shows the clay. Its point is ahead"""
	edge = [(0.94, -0.06), (0.34, 0.6), (-0.3, 0.72), (-0.84, 0.34), (-0.7, -0.3), (-0.16, -0.7), (0.5, -0.46)]
	outside = polygon(P.x + 0.03 * (cloud(P.u, P.v, 9, 9, 521, 2) - 0.5), P.y + 0.05 * (cloud(P.u, P.v, 8, 8, 522, 2) - 0.5), edge[::-1])
	inside = step(0.015, -0.015, outside)
	face = step(-0.07, -0.12, outside)
	bent = P.y - 0.16 * P.x**2 + 0.05
	bands = np.maximum(line(bent - 0.26, 0.035), line(bent + 0.3, 0.035))
	zig = np.abs(bent + 0.02 - 0.2 * (np.abs(((P.x * 2.4) % 1) - 0.5) * 4 - 1))
	drawn = np.maximum(bands, step(0.085, 0.05, zig) * (np.abs(bent) < 0.24))
	round_ = 0.62 + 0.3 * P.y - 0.14 * P.x
	shine = 0.4 * line(P.y - 0.42 + 0.25 * P.x, 0.07)
	grey = np.where(face > 0.5, round_ * (1 - 0.72 * drawn) + shine, 0.98)
	return np.clip(grey, 0, 1), inside


def sign_staple():
	"""Mended: a crack, and the two staples over it"""
	crack = way_to(P.x, P.y, [(0.1, 0.96), (-0.14, 0.5), (0.12, 0.16), (-0.1, -0.2), (0.12, -0.55), (-0.06, -0.96)]) - 0.045
	d = crack
	for at in (0.4, -0.4):
		staple = np.minimum(BOX(np.abs(P.y - at) - 0.11, np.abs(P.x) - 0.66), BOX(np.abs(P.y - at + 0.13) - 0.22, np.abs(np.abs(P.x) - 0.58) - 0.1))
		d = np.minimum(np.maximum(d, 0.07 - staple), staple)
	return bevelled(d)


# ---- Sylie


def needle():
	"""A needle cut from a bone: its point ahead, its eye behind, and the end of a thread through that"""
	x, y = P.x, P.y
	along = np.clip((x + 0.94) / 1.9, 0, 1)
	half = 0.13 * np.clip((1 - along) / 0.8, 0, 1) ** 0.75 * (0.75 + 0.35 * line(along - 0.12, 0.12)) * step(-0.95, -0.88, x)
	off = y / np.maximum(half, 1e-3)
	inside = step(1.02, 0.86, np.abs(off)) * (along > 0) * (along < 1)
	eye = step(1, 0.8, np.hypot((x + 0.7) / 0.13, y / 0.05))
	grain = cloud(P.u, P.v, 4, 60, 531, 2)
	grey = 0.5 + 0.36 * np.sqrt(np.clip(1 - off**2, 0, 1)) + 0.2 * off + 0.14 * (grain - 0.5)
	thread = way_to(x, y, curl([(-0.7, 0), (-0.6, 0.3), (-0.84, 0.42), (-0.96, 0.18), (-0.76, -0.26), (-0.98, -0.44)], 12))
	sewn = step(0.03, 0.012, thread)
	return np.clip(np.where(sewn > 0.4, 0.95, grey), 0, 1), np.clip(np.maximum(inside * (1 - eye), sewn), 0, 1)


def moondisc():
	"""The whole moon: its seas, its craters, and the light round its edge"""
	seas = step(0.42, 0.66, cloud(P.u, P.v, 3, 3, 541, 4))
	near, _, name = cells(P.u, P.v, 7, 7, 542)
	size = 0.16 + 0.24 * name
	crater = line(near - size, 0.05) - 0.5 * step(size, size - 0.1, near)
	edge = step(0.93, 0.89, P.r)
	rim = line(P.r - 0.88, 0.06)
	grey = 0.86 - 0.24 * seas + 0.14 * crater + 0.2 * rim
	return np.clip(grey, 0, 1), np.clip(edge * (0.62 + 0.12 * crater - 0.14 * seas) + 0.5 * rim * edge + 0.16 * np.exp(-np.abs(P.r - 0.9) / 0.04), 0, 1) * step(1, 0.97, P.r)


# ---- Ondrel


def lighthook():
	"""A hook to catch people with, made of light: its shank from behind, its bend ahead, its barb turned back"""
	shank = [(-0.98, 0.3), (-0.5, 0.3), (0.3, 0.3), (0.72, 0.16), (0.84, -0.16), (0.66, -0.5), (0.28, -0.58), (0.02, -0.4)]
	way = curl(shank, 14)
	d = way_to(P.x, P.y, way)
	wide = 0.075 + 0.03 * step(0, 0.7, P.x)
	barb = polygon(P.x, P.y, [(-0.16, -0.16), (0.16, -0.58), (0.16, -0.24)][::-1])
	barb = np.minimum(barb, polygon(P.x, P.y, [(-0.16, -0.16), (0.16, -0.58), (0.16, -0.24)]))
	shape = np.minimum(d - wide, barb)
	heart = step(0.01, -0.05, shape)
	glow = np.exp(-np.clip(shape, 0, 9) / 0.09) * 0.5
	return np.clip(0.5 + 0.55 * heart, 0, 1), np.clip(np.maximum(heart, glow), 0, 1) * step(1, 0.94, np.maximum(np.abs(P.x) - 0.0, np.abs(P.y)))


def bellskin():
	"""The side of a diving bell: plates with their rivets, a hoop above and below, and round windows that shine. It meets itself"""
	u, v = P.u, P.v
	x = ((u * 3) % 1) - 0.5
	seam = line(np.abs(x) - 0.5, 0.022)
	rivets = np.zeros_like(u)
	for side in (-0.44, 0.44):
		rivets = np.maximum(rivets, step(0.3, 0.16, np.hypot((x - side) / 0.07, (((v * 12) % 1) - 0.5) / 0.9)))
	hoops = np.zeros_like(u)
	for at in (0.07, 0.3, 0.84):
		hoops = np.maximum(hoops, step(0.05, 0.035, np.abs(v - at)))
	studs = step(0.3, 0.16, np.hypot((((u * 24) % 1) - 0.5), (np.minimum(np.minimum(np.abs(v - 0.07), np.abs(v - 0.3)), np.abs(v - 0.84))) * 24))
	window = np.hypot(x / 3, v - 0.57)
	frame = step(0.135, 0.125, window)
	glass = step(0.095, 0.085, window)
	bars = np.maximum(line(x / 3, 0.01), line(v - 0.57, 0.01)) * glass
	worn = cloud(u, v, 6, 6, 551, 4)
	grey = 0.42 + 0.2 * worn + 0.14 * (0.5 - np.abs(x)) + 0.2 * hoops + 0.35 * rivets + 0.3 * studs - 0.2 * seam
	grey = np.where(frame > 0.5, 0.62 + 0.3 * line(window - 0.115, 0.012), grey)
	grey = np.where(glass > 0.5, np.where(bars > 0.5, 0.45, 0.97), grey)
	return np.clip(grey, 0, 1), np.clip(0.8 + 0.08 * worn + 0.2 * np.maximum(hoops, frame) + 0.1 * rivets, 0, 1)


def whirl():
	"""Water going down, from above: arms of foam that wind in to a dark throat"""
	r = np.clip(P.r, 0.02, 1)
	wound = P.a / TURN + 0.62 * np.log(r)
	arms = 0.5 + 0.5 * np.sin(wound * TURN * 4)
	fine = cloud(wound * 1.0, r * 0.7, 12, 3, 561, 4)
	threads = cloud(wound * 1.0, r * 0.35, 40, 2, 562, 2)
	foam = step(0.62, 0.86, arms * 0.62 + fine * 0.5)
	lace = step(0.6, 0.8, threads) * 0.55
	throat = step(0.1, 0.3, r)
	rim = step(1, 0.86, r + 0.07 * (fine - 0.5))
	grey = 0.1 + 0.2 * throat + 0.24 * arms * throat + np.maximum(foam, lace) * 0.62 * step(0.08, 0.2, r)
	return np.clip(grey, 0, 1), np.clip(rim * (0.66 + 0.34 * np.maximum(foam, 1 - throat)), 0, 1)


# ---- Ebbe


def little_man(x, y):
	"""One of those painted on a drum: how far from his lines"""
	d = np.abs(np.hypot(x, y - 0.66) - 0.17)
	for a, b in (((0, 0.48), (0, -0.1)), ((-0.42, 0.52), (0, 0.24)), ((0.42, 0.52), (0, 0.24)), ((0, -0.1), (-0.3, -0.78)), ((0, -0.1), (0.3, -0.78))):
		d = np.minimum(d, segment(x, y, *a, *b)[0])
	return d


def drumskin():
	"""The head of a drum from above: hide laced round its rim, four men painted on it hand to hand, and the sun between them"""
	along, across = folded(4)
	hide = cloud(P.u, P.v, 4, 4, 571, 5)
	men = step(0.1, 0.05, little_man(across / 0.25, (along - 0.5) / 0.25))
	rays, _ = folded(12)
	spoke = folded(12)[1]
	sun = np.maximum(ring_of(0.13, 0.016), line(spoke, 0.012) * (rays > 0.16) * (rays < 0.22))
	ring = np.maximum(ring_of(0.78, 0.014), ring_of(0.245, 0.008))
	lace_along, lace_across = folded(20)
	lace = line(np.abs(lace_across) - 0.1 * (lace_along - 0.8), 0.014) * (lace_along > 0.8) * (lace_along < 0.96)
	rim = ring_of(0.95, 0.024)
	drawn = np.clip(np.maximum(np.maximum(np.maximum(men, sun), ring), np.maximum(lace, rim)) * (0.8 + 0.3 * hide), 0, 1)
	return np.clip(0.42 + 0.2 * hide + 0.6 * drawn, 0, 1), np.clip(0.2 + 0.14 * hide + drawn, 0, 1) * step(1, 0.985, P.r)


def beat():
	"""A beat as it goes through the air: three walls of it one behind the other, the farthest the hardest, each trembling"""
	u, v = P.u, P.v
	shake = 0.014 * np.sin(u * TURN * 9) + 0.02 * (cloud(u, v * 0, 7, 1, 581, 2) - 0.5)
	total, hard = np.zeros_like(u), np.zeros_like(u)
	for at, strong in ((0.9, 1), (0.62, 0.72), (0.36, 0.46)):
		behind = at + shake * (0.5 + strong) - v
		total = np.maximum(total, strong * np.where(behind > 0, np.exp(-behind / 0.1), line(behind, 0.012)))
		hard = np.maximum(hard, strong * line(behind - 0.012, 0.022))
	tremble = cloud(u, v * 0.3, 44, 2, 582, 2)
	return np.clip(0.5 + 0.55 * hard, 0, 1), np.clip(np.maximum(hard, total * (0.35 + 0.65 * tremble)), 0, 1)


def names():
	"""Names in a writing nobody living reads: eight signs in a row, a stave each with its strokes. It meets itself"""
	random = np.random.default_rng(591)
	d = np.full(P.u.shape, 9.0)
	for i in range(8):
		x = ((P.u - (i + 0.5) / 8 + 0.5) % 1 - 0.5) * 8
		y = (P.v - 0.5) * 2.3
		d = np.minimum(d, segment(x, y, 0, -0.9, 0, 0.9)[0])
		for side in (-1, 1):
			for _ in range(random.integers(1, 3)):
				from_, to = random.uniform(-0.7, 0.8), random.uniform(-0.45, 0.45)
				d = np.minimum(d, segment(x, y, 0, from_, side * 0.32, np.clip(from_ + to, -0.9, 0.9))[0])
	hand = 0.8 + 0.3 * cloud(P.u, P.v, 20, 20, 592, 2)
	drawn = step(0.11, 0.06, d) * hand
	return np.clip(0.55 + 0.5 * drawn, 0, 1), np.clip(drawn + 0.34 * np.exp(-d / 0.12), 0, 1) * step(0, 0.06, P.v) * step(1, 0.94, P.v)


# ---- Whist


def lips(open_):
	"""Two arcs that meet at the corners: how far outside the mouth a place is (under 0: inside)"""
	x = np.clip(np.abs(P.x) / 0.9, 0, 1)
	smile = 0.34 * (P.x**2) - 0.1
	return np.abs(P.y - smile) - open_ * np.sqrt(np.clip(1 - x**2, 0, 1)) - 0.02 + 9 * (np.abs(P.x) > 0.92)


def mouth():
	"""A mouth by itself, grinning: long teeth in two rows, and the dark between them"""
	d = lips(0.5)
	smile = 0.34 * (P.x**2) - 0.1
	inside = step(0.02, -0.02, d)
	lip = step(-0.15, -0.06, d) * inside
	tooth = np.abs(((P.x * 5.5 + 0.5) % 1) - 0.5) * 2
	gap = 0.07 + 0.12 * tooth**2
	teeth = step(gap - 0.02, gap + 0.02, np.abs(P.y - smile)) * step(0.97, 0.86, tooth)
	grey = np.where(lip > 0.5, 0.56 + 0.25 * P.y + 0.3 * line(d + 0.05, 0.03), 0.04 + 0.94 * teeth * (0.74 + 0.26 * (1 - tooth)))
	return np.clip(grey, 0, 1), inside


def sewn():
	"""The same mouth shut, and sewn up so that it stays so"""
	smile = 0.2 * (P.x**2) - 0.06
	shut = np.abs(P.y - smile) - 0.24 * np.sqrt(np.clip(1 - (P.x / 0.94) ** 2, 0, 1))
	lips_ = step(0.02, -0.02, shut) * (np.abs(P.x) < 0.94)
	seam = line(P.y - smile, 0.03)
	grey = 0.62 - 0.55 * seam + 0.22 * line(shut + 0.08, 0.05)
	thread = np.full(P.x.shape, 9.0)
	for at in (-0.66, -0.33, 0, 0.33, 0.66):
		y = 0.2 * at * at - 0.06
		for way in (-1, 1):
			thread = np.minimum(thread, segment(P.x, P.y, at - 0.1 * way, y - 0.42, at + 0.1 * way, y + 0.42)[0])
	thread = step(0.055, 0.03, thread)
	return np.clip(np.where(thread > 0.4, 1, grey), 0, 1), np.clip(np.maximum(lips_, thread), 0, 1)


def twofaces():
	"""A mask that is two: the one half smiles, and the other does not"""
	x, y = P.x / 0.8, P.y / 0.98
	d = np.hypot(x, (y - 0.1) * np.where(y < 0.1, 0.82, 1.1)) - 0.9
	left = P.x < 0
	eye = np.hypot((np.abs(P.x) - 0.32) / 1.25, P.y - 0.26 + np.where(left, 0.35, -0.35) * (np.abs(P.x) - 0.32)) - 0.13
	eye = np.maximum(eye, np.where(left, 0.24 - P.y, P.y - 0.3))
	line_ = np.where(left, 0.9 * P.x**2 - 0.5, -0.9 * P.x**2 - 0.3)
	smile = np.maximum(np.abs(P.y - line_) - 0.075, np.abs(P.x) - 0.46)
	hole = step(0.02, -0.02, np.minimum(eye, smile))
	inside = step(0.02, -0.02, d)
	tear = step(0.05, 0.02, segment(P.x, P.y, 0.34, 0.12, 0.34, -0.16)[0])
	tone = np.where(left, 0.92, 0.34) + 0.12 * P.y + 0.2 * line(d + 0.06, 0.05)
	tone = np.where(tear > 0.5, 0.9, tone)
	split = line(P.x - 0.02 * np.sin(P.y * 14), 0.016)
	return np.clip(tone * (1 - 0.9 * hole) - 0.5 * split, 0, 1), inside


def sigil_eye():
	"""What sees you as you are: an open eye, its rays, and small ones all round it that look the same way"""
	lid = np.maximum(np.hypot(P.x, P.y - 0.36) - 0.68, np.hypot(P.x, P.y + 0.36) - 0.68)
	eye = np.maximum(line(lid, 0.018), line(P.r - 0.25, 0.018) * (lid < 0))
	slit = step(0.02, -0.01, np.hypot(P.x / 0.34, P.y) - 0.2)
	along, across = folded(24)
	rays = line(across, 0.008) * (along > 0.62) * (along < 0.68 + 0.06 * (np.cos(P.a * 12) > 0))
	along, across = folded(8)
	small = np.maximum(np.hypot(along - 0.78, 0) * 0 + np.hypot(across, along - 0.78 - 0.07) - 0.115, np.hypot(across, along - 0.78 + 0.07) - 0.115)
	small = np.maximum(line(small, 0.009), step(0.03, 0.018, np.hypot(across, along - 0.78)))
	return sigil(np.maximum(np.maximum(eye, slit), np.maximum(rays, small)), 0.96)


def scrawl():
	"""Words nobody can make out: a hand that runs on in loops, thick and thin. It meets itself left and right"""
	d = np.full(P.u.shape, 9.0)
	t = np.linspace(0, 1, 420)
	x = t + 0.03 * np.sin(t * TURN * 11) + 0.012 * np.sin(t * TURN * 5)
	y = 0.5 + 0.2 * np.cos(t * TURN * 11) * (0.5 + 0.5 * np.cos(t * TURN * 3 + 0.8)) + 0.14 * np.sin(t * TURN * 4) + 0.05 * np.sin(t * TURN * 7)
	for shift in (-1, 0, 1):
		for i in range(len(t) - 1):
			if -0.1 < x[i] + shift < 1.1:
				d = np.minimum(d, segment(P.u, P.v, x[i] + shift, y[i], x[i + 1] + shift, y[i + 1])[0])
	thick = 0.012 + 0.012 * cloud(P.u, P.v, 7, 5, 601, 2)
	drawn = step(thick + 0.008, thick - 0.004, d)
	return np.clip(0.55 + 0.45 * drawn, 0, 1), np.clip(drawn + 0.3 * np.exp(-d / 0.04), 0, 1)


# ---- vows and items


def sign_hourglass():
	"""Time, stopped"""
	half = 0.1 + 0.46 * np.clip(np.abs(P.y) / 0.66, 0, 1) ** 1.3
	glass = np.maximum(np.abs(P.x) - half, np.abs(P.y) - 0.68)
	hollow = glass + 0.11
	sand = np.maximum(hollow + 0.02, np.where(P.y > 0, P.y - 0.3, P.y + 0.34))
	caps = BOX(np.abs(np.abs(P.y) - 0.78) - 0.11, np.abs(P.x) - 0.7)
	return bevelled(np.minimum(np.minimum(np.maximum(glass, -hollow), sand), caps))


def sign_bell():
	"""A bell, and its tongue"""
	height = np.clip((P.y + 0.52) / 1.2, 0, 1)
	half = 0.72 - 0.42 * step(0, 0.55, height) - 0.3 * np.clip(height - 0.72, 0, 1) ** 1.2 * 2.2
	bell = np.maximum(np.abs(P.x) - half, np.maximum(-0.5 - P.y, P.y - 0.66))
	lip = BOX(np.abs(P.y + 0.44) - 0.1, np.abs(P.x) - 0.78)
	tongue = np.hypot(P.x, P.y + 0.7) - 0.15
	loop = np.abs(np.hypot(P.x, P.y - 0.76) - 0.13) - 0.06
	return bevelled(np.minimum(np.minimum(np.maximum(bell, 0.05 - lip), lip), np.minimum(tongue, loop)))


def nail():
	"""A nail for a ship's side: its head behind, its four-sided point ahead"""
	along = np.clip((P.x + 0.7) / 1.64, 0, 1)
	half = 0.15 * (1 - along) ** 0.7
	shaft = np.maximum(np.abs(P.y) - half, np.maximum(-0.72 - P.x, P.x - 0.94))
	head = np.maximum(np.abs(P.x + 0.8) - 0.12, np.abs(P.y) - 0.36 + 0.1 * (P.x + 0.8))
	inside = step(0.02, -0.02, np.minimum(shaft, head))
	rust = cloud(P.u, P.v, 9, 9, 611, 3)
	grey = np.where(P.y > 0, 0.86, 0.42) + 0.16 * (rust - 0.5) + 0.3 * line(P.y, 0.02)
	return np.clip(grey, 0, 1), inside


def stitches():
	"""A seam: crosses of thick thread, one after another, over the two edges they hold. It meets itself"""
	x = ((P.u * 4) % 1) - 0.5
	d = np.minimum(segment(x, P.y, -0.3, -0.62, 0.3, 0.62)[0], segment(x, P.y, -0.3, 0.62, 0.3, -0.62)[0])
	over = segment(x, P.y, -0.3, -0.62, 0.3, 0.62)[0]
	twist = 0.5 + 0.5 * np.sin((x + P.y) * 40)
	thread = step(0.14, 0.1, d)
	shade = np.where(over < 0.13, 0.9, 0.62) * (0.8 + 0.2 * twist)
	edge = 0.4 * line(P.y, 0.04)
	return np.clip(np.where(thread > 0.3, shade, 0.3), 0, 1), np.clip(np.maximum(thread, edge), 0, 1)


SINGLE = {
	'frieze': frieze,
	'sherd': sherd,
	'sign_staple': sign_staple,
	'needle': needle,
	'moondisc': moondisc,
	'lighthook': lighthook,
	'bellskin': bellskin,
	'whirl': whirl,
	'drumskin': drumskin,
	'beat': beat,
	'names': names,
	'mouth': mouth,
	'sewn': sewn,
	'twofaces': twofaces,
	'sigil_eye': sigil_eye,
	'scrawl': scrawl,
	'sign_hourglass': sign_hourglass,
	'sign_bell': sign_bell,
	'nail': nail,
	'stitches': stitches,
}
os.makedirs(spells.OUT, exist_ok=True)
for name, painter in SINGLE.items():
	if not asked or name in asked:
		spells.write(name, 1, 1, lambda _, painter=painter: painter())
