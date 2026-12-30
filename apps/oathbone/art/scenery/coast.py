"""
The coast: what the sea brings, what fishers leave, and what stood there before either. What goes down into the water (docks, posts,
the causeway, stacks) reaches under its origin, so it can stand in the shallows.
"""
import math
import random

import numpy as np

from kit import Thing
from paints import Paint
from parts import (
	BLACK_IRON, BRASS, IRON, LAMP, OAK, OLD_WOOD, ROPE, SEA_STONE, SEA_WOOD, WET_WOOD, barrel, chain, crate, door,
	figure, house, lantern, roof_side, set_down, walled, window,
)
from plants import pad, tuft
from shapes import TAU, Shape, ball, beam, cloth, coil, curve, flat, hewn, hoop, joined, melded, rock, rope, shell_plank, tube, turned, unit, vec

NET = Paint('net')
SAIL = Paint('cloth', base='#d9ccb0', pale='#f1e8d2', dirt=0.6)
MASONRY = Paint('masonry', over={'lichen': 0.3, 'salt': 0.3})
WET_MASONRY = Paint('masonry', base='#7f8380', over={'weed': 0.55, 'salt': 0.35})
BONE = Paint('bone', over={'salt': 0.2})
RED, WHITE, SEA_GREEN = '#d0644a', '#fff2dc', '#7fc0b8'


# ------------------------------------------------------------------ boats


def hull(long, wide, deep, sheer=0.35, blunt=0.0):
	"""A boat's skin: `place(u, v)`, u from its stern to its bow, v from the keel to the rim, on its +y side"""

	def place(u, v):
		off = abs(u * 2 - 1)
		if u < 0.5:
			off *= 1 - blunt
		full = max(1e-3, 1 - off**2.4) ** 0.62
		keel = deep * 0.45 * off**5
		out = math.sin(max(v, 0) * math.pi / 2) ** 0.72 * wide / 2 * full * (0.86 + 0.14 * v)
		return ((u - 0.5) * long, out, keel + (deep + sheer * deep * off**2.2 - keel) * max(v, 0) ** 1.35)

	return place


def mirrored(place):
	return lambda u, v: tuple(a * b for a, b in zip(place(u, v), (1, -1, 1)))


def planked(thing, place, strakes, paint, start=0.02, end=0.98, thick=0.03, steps=9, lap=0.02, missing=(), broken=0.0, seams=1, tint=None, seed=0):
	"""A hull's two sides in strakes, from the keel up. `missing`: (side, strake) left out. `broken`: how far their ends are broken off"""
	r = random.Random(f'planked{seed}')
	for side in (1, -1):
		skin = place if side > 0 else mirrored(place)
		for strake in range(strakes):
			if (side, strake) in missing:
				continue
			low, high = strake / strakes, (strake + 1) / strakes + 0.01
			near = start + (r.uniform(0, broken) if broken and start > 0.05 else 0)
			far = end - (r.uniform(0, broken) if broken and end < 0.95 else 0)
			colour = tint(side, strake) if tint else None
			plank = shell_plank(skin, (near, far), (low, high), thick, steps, 1, jag=0.02 if broken and end < 0.95 else 0, jag_start=0.02 if broken and start > 0.05 else 0, lap=lap, seed=f'{seed}{side}{strake}')
			thing.add(plank, paint, colour)


def rib(place, u, radius, inset=0.96, top=1.0, sides=4):
	"""A rib from rim to rim across the keel"""
	half = [place(u, v) for v in (top, 0.75, 0.5, 0.25, 0.08)]
	path = [(x, y * inset, z + 0.02) for x, y, z in half] + [(x, -y * inset, z + 0.02) for x, y, z in reversed(half)]
	return tube(curve(path, 2), radius, sides)


def oar(thing, start, end, tint='#d06a50'):
	start, end = vec(*start), vec(*end)
	way = unit(end - start)
	thing.add(tube([start, end], [0.03, 0.024], 6), SEA_WOOD(grey=0.1))
	thing.add(beam(end - way * 0.08, end + way * 0.55, 0.17, 0.028, chamfer=0.01), SEA_WOOD(grey=0.1), tint)


def boat_fittings(thing, place, long, deep, benches):
	thing.add(beam((-long * 0.47, 0, 0.05), (long * 0.46, 0, 0.05), 0.09, 0.1, chamfer=0.02), WET_WOOD)
	for way in (-1, 1):
		tip = place(0.5 + way * 0.488, 1.0)
		foot = place(0.5 + way * 0.43, 0.0)
		thing.add(beam(foot, (tip[0], 0, tip[2] + (0.16 if way > 0 else 0.05)), 0.1, 0.13, chamfer=0.02), SEA_WOOD)
	for u in benches:
		x, y, z = place(u, 0.72)
		thing.add(beam((x, -y, z), (x, y, z), 0.24, 0.045, chamfer=0.012), SEA_WOOD)
	for u in (0.17, 0.33, 0.6, 0.8):
		thing.add(rib(place, u, 0.028), SEA_WOOD)


def rowboat(name):
	made = Thing(name)
	place = hull(3.8, 1.5, 0.62)
	planked(made, place, 5, SEA_WOOD(grey=0.3), tint=lambda side, strake: SEA_GREEN if strake == 4 else RED if strake == 3 else None)
	boat_fittings(made, place, 3.8, 0.62, (0.24, 0.5, 0.74))
	oar(made, (-1.35, 0.25, 0.56), (0.8, 0.32, 0.50))
	oar(made, (-1.30, -0.30, 0.56), (0.7, -0.22, 0.50))
	made.add(coil(0.17, 0.022, 3).move(1.35, 0.0, 0.26), ROPE)
	made.add(rope((1.88, 0, 0.88), (1.35, 0.14, 0.3), 0.1, 0.018), ROPE)
	return made


def rowboat_broken(name):
	made = Thing(name)
	place = hull(3.8, 1.5, 0.62)
	inner = Thing(name)
	planked(inner, place, 5, OLD_WOOD(over={'moss': 0.35, 'salt': 0.3}), missing={(-1, 2), (-1, 3), (1, 4)}, tint=lambda side, strake: '#a9c9c0' if strake == 4 else None)
	boat_fittings(inner, place, 3.8, 0.62, (0.27, 0.72))
	for part in inner.parts:
		made.add(part['shape'].turn(24, 4, 0).move(0, 0, -0.10), part['paint'])
	made.add(beam((-0.9, -1.15, 0.05), (0.5, -0.85, 0.08), 0.16, 0.03, jag=0.18, jag_start=0.12), OLD_WOOD)
	made.add(beam((0.4, -1.3, 0.04), (1.3, -1.0, 0.05), 0.14, 0.03, jag=0.15), OLD_WOOD)
	for k in range(5):
		tuft(made, made.r, (-0.9 + 0.5 * k, 0.4 - 0.3 * (k % 2), 0.05), 4, 0.6, 0.3, 'sedge')
	return made


SHIP = hull(17, 5.6, 4.4, sheer=0.42, blunt=0.22)


def heeled(thing, parts, turn, move):
	for part in parts:
		thing.add(part['shape'].turn(*turn).move(*move), part['paint'], node=None)
		thing.parts[-1]['tint'] = part['tint']


def ship_tint(side, strake):
	return '#8ec2bf' if strake == 9 else '#d9b26a' if strake == 7 else None


def wreck_bow(name):
	whole, made = Thing(name), Thing(name, reach=1.0)
	planked(whole, SHIP, 11, WET_WOOD, start=0.70, end=0.985, thick=0.07, steps=6, lap=0.05, broken=0.13, missing={(-1, 5), (-1, 6), (1, 8)}, tint=ship_tint)
	for k in range(6):
		u = 0.62 + k * 0.055
		whole.add(rib(SHIP, u, 0.13, 0.95, top=1.0 if k > 1 else 0.6 + 0.12 * k, sides=5), WET_WOOD)
	tip, foot = SHIP(0.985, 1.0), SHIP(0.93, 0.0)
	whole.add(tube(curve([foot, (tip[0] * 0.985, 0, tip[2] * 0.45), (tip[0] + 0.15, 0, tip[2] + 0.55)], 3), [0.24, 0.22, 0.2, 0.17], 6), WET_WOOD)
	whole.add(tube([(tip[0] - 1.6, 0, tip[2] - 0.1), (tip[0] + 2.6, 0, tip[2] + 1.35)], [0.2, 0.09], 8), OAK)
	for k in range(4):
		u = 0.76 + 0.055 * k
		x, y, z = SHIP(u, 0.93)
		whole.add(beam((x, -y * 0.95, z), (x + 0.05 * (k % 2), y * 0.95, z), 0.7, 0.07, jag=0.2 if k == 0 else 0), OLD_WOOD)
	for side in (1, -1):
		rail = [tuple(a * b for a, b in zip(SHIP(u, 1.03), (1, side, 1))) for u in (0.76, 0.84, 0.91, 0.965, 0.985)]
		whole.add(tube(curve(rail, 2), 0.1, 6), OAK, '#d9b26a')
		x, y, z = SHIP(0.9, 0.72)
		whole.add(hoop(0.24, 0.07, (x, side * (y + 0.09), z), 6, 10, tilt=(78 * side, 0, 18 * side)), IRON)
		whole.add(chain((x, side * (y + 0.12), z - 0.1), (x + 0.5, side * (y + 0.35), 0.35), 0.0, 0.34, 0.05), IRON)
	whole.add(prow_figure().move(tip[0] + 0.35, 0, tip[2] - 0.15), Paint('wood', base='#c79a4e', dark='#7a4a2a', pale='#f1d79a', grey=0.25), None)
	heeled(made, whole.parts, (16, -9, 0), (-5.6, 0.0, -0.35))
	for k in range(6):
		tuft(made, made.r, (-1.8 + k * 0.9, -1.9 + 0.35 * (k % 3), 0), 4, 0.9, 0.5, 'kelp', lean=1.6, droop=1.0)
	return made


def prow_figure():
	"""A woman of the sea with her arms back along the bow, cut from one log"""
	body = [
		tube(curve([(-0.5, 0, -0.9), (0.0, 0, -0.5), (0.18, 0, 0.1), (0.30, 0, 0.62)], 3), [0.14, 0.24, 0.27, 0.22, 0.26, 0.24, 0.16], 8),
		ball((0.17, 0.155, 0.2), 2).move(0.42, 0, 0.98),
		tube([(0.31, 0, 0.6), (0.38, 0, 0.86)], [0.1, 0.09], 8),
	]
	for side in (-1, 1):
		body.append(tube(curve([(0.24, side * 0.2, 0.58), (0.02, side * 0.36, 0.28), (-0.4, side * 0.34, 0.22)], 3), [0.10, 0.08, 0.06], 6))
		body.append(tube(curve([(0.36, side * 0.08, 1.12), (0.12, side * 0.2, 0.95), (-0.15, side * 0.24, 0.62), (-0.45, side * 0.2, 0.55)], 3), [0.12, 0.13, 0.10, 0.03], 6))
	return melded(body, 0.035, 700, smooth=3).scale(1.1)


def wreck_stern(name):
	whole, made = Thing(name), Thing(name, reach=1.0)
	planked(whole, SHIP, 11, WET_WOOD, start=0.0, end=0.31, thick=0.07, steps=5, lap=0.05, broken=0.13, missing={(1, 6), (-1, 8), (-1, 4)}, tint=ship_tint)
	for k in range(5):
		whole.add(rib(SHIP, 0.10 + k * 0.07, 0.13, 0.95, top=1.0 if k < 3 else 0.75, sides=5), WET_WOOD)
	x0 = SHIP(0.004, 1.0)[0]
	outline = [SHIP(0.004, v) for v in (0.05, 0.25, 0.5, 0.75, 1.0)]
	for k in range(9):
		z0 = outline[0][2] + (outline[-1][2] + 1.1 - outline[0][2]) * k / 9
		z1 = outline[0][2] + (outline[-1][2] + 1.1 - outline[0][2]) * (k + 1) / 9
		level = (z0 + z1) / 2
		half = next((y for _, y, z in outline if z > level), outline[-1][1] * (1.0 - 0.05 * max(level - outline[-1][2], 0)))
		whole.add(beam((x0 - 0.05, -half - 0.1, level), (x0 - 0.05, half + 0.1, level), (z1 - z0) * 0.97, 0.1, roll=90), OAK(grey=0.35, over={'salt': 0.3}), '#8ec2bf' if k == 8 else None)
	top = outline[-1][2]
	for y in (-1.05, 0, 1.05):
		window(whole, -y, x0 - 0.12, top - 0.85, 0.6, 0.75, light=Paint('plain', base='#2c4650', size=0.2), timber=OAK(base='#b98a45', pale='#edd08a'), turn=-90)
	for side in (1, -1):
		rail = [tuple(a * b for a, b in zip(SHIP(u, 1.0), (1, side, 1))) for u in (0.005, 0.07, 0.15, 0.23, 0.29)]
		whole.add(tube(curve([(x, y, z + 0.85) for x, y, z in rail], 2), 0.09, 6), OAK, '#d9b26a')
		for x, y, z in rail[:-1]:
			whole.add(turned([(0.06, 0), (0.1, 0.2), (0.05, 0.45), (0.09, 0.7), (0.05, 0.85)], 6).move(x, y, z), OAK)
	for k in range(5):
		x, y, z = SHIP(0.03 + 0.062 * k, 0.97)
		whole.add(beam((x, -y * 0.95, z - 0.1), (x, y * 0.95, z - 0.1), 1.0, 0.08, jag=0.3 if k == 4 else 0, jag_start=0.3 if k == 4 else 0), OLD_WOOD)
	whole.add(beam((x0 - 0.35, 0, 0.7), (x0 - 0.2, 0, top - 1.0), 0.16, 0.9, taper=0.6, chamfer=0.03), WET_WOOD)
	post = (x0 - 0.05, 0, top + 1.05)
	whole.add(tube(curve([post, (x0 - 0.35, 0, top + 1.7), (x0 - 0.75, 0, top + 1.62)], 3), 0.045, 5), BRASS)
	for shape, paint in lantern(0.7, 0.24, BRASS):
		whole.add(shape.move(x0 - 0.75, 0, top + 1.62), paint)
	heeled(made, whole.parts, (-19, 11, 0), (6.9, 0.0, -0.75))
	return made


def wreck_ribs(name):
	"""The middle of a ship: its keel, great ribs, and on the far side the planks that still hold"""
	made = Thing(name, reach=0.9)
	r = made.r
	keel = [SHIP(u, 0.0) for u in (0.17, 0.3, 0.5, 0.7, 0.85)]
	made.add([beam(a, b, 0.42, 0.5, chamfer=0.06, seed=k) for k, (a, b) in enumerate(zip(keel, keel[1:]))], WET_WOOD)
	made.add(beam((keel[0][0] + 0.9, 0, 0.62), (keel[-1][0] - 0.9, 0, 0.62), 0.34, 0.26, chamfer=0.04, jag=0.4, jag_start=0.4), OLD_WOOD)
	for k in range(7):
		u = 0.25 + k * 0.083
		for side, top in ((1, (1.0, 1.06, 1.04, 1.08, 1.03, 0.9, 0.72)[k]), (-1, (0.75, 0.92, 1.0, 0.7, 0.95, 0.6, 0.45)[k])):
			path = [tuple(a * b for a, b in zip(SHIP(u, v * top), (1, side, 1))) for v in (0.03, 0.3, 0.55, 0.8, 1.0)]
			made.add(tube(curve(path, 2), [0.29, 0.27, 0.24, 0.21, 0.16], 7, flat=0.8, jag=0.25), WET_WOOD)
	planked(made, SHIP, 9, WET_WOOD, start=0.23, end=0.74, thick=0.09, steps=6, lap=0.05, broken=0.14, missing={(side, k) for side in (1, -1) for k in range(9) if (k > 6 if side > 0 else k > 1)})
	for k, (x, y) in enumerate(((-3.4, -1.6), (1.0, -1.9))):
		made.add(beam((x, y, 0.12), (x + r.uniform(1.6, 2.4), y + r.uniform(-0.5, 0.5), 0.22), 0.36, 0.09, jag=0.3, jag_start=0.2, seed=k), OLD_WOOD)
	for parts, at, turn in ((barrel(), (0.6, -0.5, 0.62), (80, 0, 30)), (crate(seed=2), (-1.7, -0.5, 0.5), (12, 14, 20))):
		set_down(made, parts, at, turn, about=0.4)
	return made


def wreck_mast(name):
	made = Thing(name, sway={'cloth': (0.5, 6.5, 1.5)}, reach=0.8)
	lean = lambda z: (z * 0.20, z * -0.05)
	spot = lambda z: (lean(z)[0], lean(z)[1], z)
	made.add(tube([spot(-0.1), spot(3), spot(6.5), spot(10)], [0.34, 0.31, 0.25, 0.15], 10, jag=0.5), SEA_WOOD)
	for z in (0.9, 3.4, 6.0):
		made.add(hoop(0.345 - z * 0.012, 0.035, spot(z), 5, 12, tilt=(0, 11, 0)), IRON)
	yard = [(-2.6, 0.1, 6.0), (1.35, -0.35, 6.9), (4.6, -0.75, 7.6)]
	made.add(tube(curve(yard, 2), [0.09, 0.14, 0.16, 0.14, 0.08], 8), SEA_WOOD)

	def sail(u, v):
		x = -2.1 + 5.9 * u
		z = 6.05 + (x + 2.1) * 0.225 - v * 4.7
		belly = math.sin(math.pi * u) * math.sin(math.pi * min(v * 0.85, 1)) * 1.1
		return (x + v * 0.35, -0.1 - x * 0.11 - belly + 0.14 * math.sin(u * 17) * v, z)

	made.add(cloth(sail, 5.9, 4.7, 10, 8), SAIL(wide=5.9, tall=4.7, torn=0.55, holes=0.55, sign='salt', sign_colour='#3c8f96', stripe='#cdbf9f', stripe_wide=1.2))
	for k in range(9):
		x = -2.0 + 5.7 * k / 8
		made.add(hoop(0.17, 0.02, (x, 0.12 - x * 0.12, 6.05 + (x + 2.1) * 0.226), 4, 8, tilt=(0, 90, 0)), ROPE)
	nest = spot(8.3)
	made.add(turned([(0.32, -0.12), (0.62, 0.0), (0.72, 0.7), (0.68, 0.7), (0.58, 0.06), (0.1, 0.06)], 12, seam=True).turn(0, 11, 0).move(*nest), SEA_WOOD)
	for a, b, sag in ((spot(9.4), (-4.2, 1.6, 0.05), 0.5), (spot(9.4), (5.6, 1.9, 0.05), 0.3), (spot(7.4), (4.6, -0.75, 7.6), 0.25), (spot(9.2), (-2.6, 0.1, 6.0), 0.2), ((4.6, -0.75, 7.6), (4.9, -1.3, 2.4), 0.0)):
		made.add(rope(a, b, sag, 0.03, 7, 4), ROPE)
	r = made.r
	for k in range(4):
		made.add(beam((r.uniform(-2, 1), r.uniform(-1.4, 1), 0.06), (r.uniform(1, 3), r.uniform(-1.4, 1), 0.1 + 0.1 * k), 0.3, 0.07, jag=0.3, jag_start=0.2, seed=k), OLD_WOOD)
	made.add(rock((0.9, 0.8, 0.45), 4, triangles=160).move(-0.2, 0.2, 0), SEA_STONE)
	return made


# ------------------------------------------------------------------ docks

DECK, LONG, WIDE, UNDER = 1.0, 4.0, 2.4, -2.2


def pile(x, y, top=DECK + 0.55, radius=0.15, seed=0, cap=True):
	r = random.Random(f'pile{seed}{x}{y}')
	lean = r.uniform(-0.05, 0.05), r.uniform(-0.05, 0.05)
	return tube([(x - lean[0], y - lean[1], UNDER), (x, y, 0.4), (x + lean[0], y + lean[1], top + r.uniform(-0.12, 0.12))], [radius * 1.08, radius, radius * 0.94], 9)


def decked(thing, x0, x1, y0, y1, seed, along='x', missing=()):
	"""Boards across a deck, none quite straight, some short, some gone"""
	r = random.Random(f'deck{seed}')
	run = x1 - x0 if along == 'x' else y1 - y0
	count = round(run / 0.31)
	for k in range(count):
		if k in missing:
			continue
		at = (x0 if along == 'x' else y0) + (k + 0.5) * run / count
		over = r.uniform(-0.06, 0.10), r.uniform(-0.06, 0.10)
		twist, high = r.uniform(-0.03, 0.03), DECK - 0.03 + r.uniform(-0.012, 0.012)
		if along == 'x':
			board = beam((at - twist, y0 - over[0], high), (at + twist, y1 + over[1], high), 0.285, 0.06, chamfer=0.012 if k % 2 else 0.0)
		else:
			board = beam((x0 - over[0], at - twist, high), (x1 + over[1], at + twist, high), 0.285, 0.06)
		thing.add(board, SEA_WOOD(grey=0.7))


def dock_piece(name, posts=((-2, -1.05), (-2, 1.05), (0, -1.05), (0, 1.05)), **more):
	return Thing(name, foot=UNDER, stands=False, reach=0.5, **more), posts


def dock_frame(thing, x0, x1, posts, seed=0):
	for y in (-0.85, 0.0, 0.85):
		thing.add(beam((x0, y, DECK - 0.15), (x1, y, DECK - 0.15), 0.16, 0.18), WET_WOOD)
	for x, y in posts:
		thing.add(pile(x, y, seed=seed), WET_WOOD(over={'weed': 0.35, 'salt': 0.35}))
	for x in sorted({x for x, _ in posts}):
		thing.add(beam((x, -1.2, DECK - 0.3), (x, 1.2, DECK - 0.3), 0.16, 0.2, chamfer=0.02), WET_WOOD)
		thing.add(beam((x + 0.1, -1.05, -0.9), (x + 0.1, 1.05, 0.55), 0.13, 0.08, roll=90), WET_WOOD)


def dock_straight(name):
	made, posts = dock_piece(name)
	dock_frame(made, -2, 2, posts, 1)
	decked(made, -2, 2, -1.2, 1.2, name)
	made.add(coil(0.24, 0.035, 3, inward=0.2).move(1.2, 0.72, DECK), ROPE)
	return made


def dock_worn(name):
	made, posts = dock_piece(name)
	dock_frame(made, -2, 2, posts, 2)
	decked(made, -2, 2, -1.2, 1.2, name, missing=(4, 5, 9))
	made.add(beam((-0.9, -0.9, 0.55), (-0.4, 1.0, 0.95), 0.26, 0.05, jag=0.25, seed=3), SEA_WOOD)
	made.add(rope((-2, 1.05, DECK + 0.45), (0, 1.05, DECK + 0.42), 0.3, 0.03), ROPE)
	return made


def dock_end(name):
	made, posts = dock_piece(name, ((-2, -1.05), (-2, 1.05), (0, -1.05), (0, 1.05), (1.9, -1.05), (1.9, 1.05)))
	dock_frame(made, -2, 2, posts, 3)
	decked(made, -2, 2, -1.2, 1.2, name)
	for y in (-1.05, 1.05):
		for k in range(4):
			made.add(hoop(0.165, 0.028, (1.9, y, DECK + 0.12 + k * 0.05), 5, 10), ROPE)
	set_down(made, crate(0.7, 0.7, 0.55, seed=5), (-1.1, 0.6, DECK), (0, 0, 12))
	for z in (-0.9, -0.5, -0.1, 0.3, 0.7):
		made.add(tube([(2.08, -0.35, z), (2.08, 0.35, z)], 0.03, 5), WET_WOOD)
	for y in (-0.35, 0.35):
		made.add(beam((2.06, y, -1.4), (2.06, y, DECK + 0.25), 0.07, 0.07), WET_WOOD)
	return made


def dock_corner(name):
	made = Thing(name, foot=UNDER, stands=False, reach=0.5)
	for x in (-1.05, 1.05):
		for y in (-1.05, 1.05):
			made.add(pile(x, y, seed=4), WET_WOOD(over={'weed': 0.35, 'salt': 0.35}))
	for y in (-0.85, 0, 0.85):
		made.add(beam((-1.2, y, DECK - 0.15), (1.2, y, DECK - 0.15), 0.16, 0.18), WET_WOOD)
	for x in (-1.05, 1.05):
		made.add(beam((x, -1.2, DECK - 0.3), (x, 1.2, DECK - 0.3), 0.16, 0.2), WET_WOOD)
	decked(made, -1.2, 1.2, -1.2, 1.2, name)
	return made


def dock_stairs(name):
	made = Thing(name, foot=-0.3, stands=False, reach=0.5)
	for y in (-1.0, 1.0):
		made.add(beam((-1.15, y, DECK - 0.1), (1.0, y, -0.05), 0.12, 0.3), SEA_WOOD)
		made.add(tube([(-0.95, y, -0.3), (-0.95, y, DECK + 0.95)], 0.08, 7), SEA_WOOD)
		made.add(tube([(0.75, y, -0.3), (0.75, y, 0.98)], 0.075, 7), SEA_WOOD)
		made.add(rope((-0.95, y, DECK + 0.85), (0.75, y, 0.9), 0.12, 0.03), ROPE)
	for k in range(5):
		made.add(beam((-1.0 + k * 0.42, -1.12, DECK - 0.06 - k * 0.205), (-1.0 + k * 0.42, 1.12, DECK - 0.06 - k * 0.205), 0.38, 0.07, chamfer=0.015), SEA_WOOD(grey=0.7))
	return made


def mooring_post(name):
	many = 3 if name.endswith('2') else 1
	made = Thing(name, foot=-1.6, stands=False, reach=0.35)
	for k in range(many):
		angle = TAU * k / 3
		x, y = (math.cos(angle) * 0.2, math.sin(angle) * 0.2) if many > 1 else (0, 0)
		top = 1.5 if many == 1 else 1.7 - 0.22 * k
		made.add(tube([(x * 1.9, y * 1.9, -1.6), (x, y, 0.4), (x * 0.95, y * 0.95, top)], [0.2, 0.18, 0.165], 9), WET_WOOD(over={'weed': 0.4, 'salt': 0.4}))
	wide = 0.36 if many > 1 else 0.185
	for k in range(4):
		made.add(hoop(wide + 0.02, 0.032, (0, 0, 0.92 + k * 0.058), 5, 12, tilt=(made.r.uniform(-5, 5), 0, 0)), ROPE)
	made.add(rope((wide, 0, 0.95), (wide + 0.55, 0.3, 0.05), 0.12, 0.03, 6), ROPE)
	return made


# ------------------------------------------------------------------ fishers' things


def net_rack(name):
	made = Thing(name, sway={'cloth': (0.22, 1.95, 0.2)})
	for x in (-1.5, 1.5):
		for way in (-1, 1):
			made.add(tube([(x, way * 0.55, 0), (x, -way * 0.08, 2.15)], [0.055, 0.045], 6), SEA_WOOD)
		made.add(hoop(0.08, 0.02, (x, 0, 1.97), 4, 8, tilt=(0, 90, 0)), ROPE)
	made.add(tube([(-1.8, 0, 2.0), (1.8, 0, 2.02)], 0.045, 6), SEA_WOOD)
	for side, tall in ((-1, 1.75), (1, 1.3)):
		drape = lambda u, v, side=side, tall=tall: (-1.35 + 2.7 * u, side * (0.05 + 0.42 * v + 0.07 * math.sin(u * 11) * v), 2.03 - tall * v + 0.12 * math.sin(u * 8 + side) * v)
		made.add(cloth(drape, 2.7, tall, 9, 5), NET(torn=0.3 if side > 0 else 0.1))
	for k in range(6):
		x = -1.2 + 0.48 * k
		made.add(ball((0.075, 0.075, 0.055), 1).move(x, -0.42, 0.36 + 0.1 * math.sin(k * 2)), Paint('plain', base='#c9674a' if k % 2 else '#d8c79a', size=0.1))
	made.add(coil(0.2, 0.03, 3).move(1.0, 0.55, 0), ROPE)
	return made


def crab_pot(thing, at, turn, seed):
	"""A cage of hoops and laths with its net"""
	parts = [(hewn(0.75, 0.5, 0.05, 0.01), SEA_WOOD)]
	for x in (-0.34, 0, 0.34):
		arch = [(x, -0.24, 0.03), (x, -0.2, 0.3), (x, 0, 0.42), (x, 0.2, 0.3), (x, 0.24, 0.03)]
		parts.append((tube(curve(arch, 2), 0.02, 5), SEA_WOOD))
	for k in range(6):
		angle = math.pi * (k + 0.3) / 5.6
		y, z = -math.cos(angle) * 0.235, 0.05 + math.sin(angle) * 0.37
		parts.append((beam((-0.38, y, z), (0.38, y, z), 0.045, 0.018, roll=90 - math.degrees(angle)), SEA_WOOD))
	for x in (-0.36, 0.36):
		end = cloth(lambda u, v, x=x: (x, (u - 0.5) * 0.44, 0.04 + 0.36 * v * math.sin(math.pi * (0.12 + 0.76 * u))), 0.44, 0.4, 5, 2)
		parts.append((end, NET(mesh=0.08, torn=0)))
	set_down(thing, parts, at, turn)


def crab_pots(name):
	many = name.endswith('2')
	made = Thing(name)
	spots = [((0, 0, 0), (0, 0, 8))]
	if many:
		spots += [((0.9, 0.12, 0), (0, 0, -12)), ((0.42, 0.05, 0.43), (0, 0, 14)), ((-0.62, -0.55, 0), (0, 0, 70)), ((0.55, -0.62, 0.24), (-68, 0, 25))]
	for seed, (at, turn) in enumerate(spots):
		crab_pot(made, at, turn, seed)
	made.add(coil(0.16, 0.022, 3).move(0.1, -0.55, 0), ROPE)
	return made


def barrel_1(name):
	made = Thing(name)
	set_down(made, barrel())
	return made


def barrels(name):
	made = Thing(name)
	set_down(made, barrel(), (0, 0, 0), (0, 0, 40))
	set_down(made, barrel(0.95, 0.34, wood=OAK), (0.76, 0.18, 0))
	set_down(made, barrel(), (0.28, -0.82, -0.12), (0, 90, 28), about=0.48)
	set_down(made, barrel(0.7, 0.29, lid=False), (-0.62, -0.42, 0))
	return made


def crate_1(name):
	made = Thing(name)
	set_down(made, crate())
	return made


def crates(name):
	made = Thing(name)
	set_down(made, crate(0.95, 0.85, 0.75, seed=1), (0, 0, 0), (0, 0, 6))
	set_down(made, crate(0.75, 0.7, 0.6, seed=2), (0.95, 0.1, 0), (0, 0, -14))
	set_down(made, crate(0.7, 0.62, 0.55, wood=OAK, seed=3), (0.1, 0.05, 0.77), (0, 0, 22))
	set_down(made, crate(0.6, 0.6, 0.5, seed=4, lid=False), (0.35, -0.95, 0), (0, 0, 34))
	for k in range(9):
		made.add(fish(0.26).turn(made.r.uniform(-20, 20), made.r.uniform(-30, 30), made.r.uniform(0, 360)).move(0.35 + made.r.uniform(-0.16, 0.16), -0.95 + made.r.uniform(-0.16, 0.16), 0.5 + 0.015 * k), FISH)
	return made


FISH = Paint('shell', base='#8fa9b5', dark='#3f5a70', pale='#e6eef0', bands=22)


def fish(long):
	body = tube([(-long * 0.42, 0, 0), (-long * 0.3, 0, 0), (0, 0, 0.004), (long * 0.3, 0, 0), (long * 0.5, 0, 0)], [0.012, long * 0.07, long * 0.13, long * 0.10, 0.004], 7, flat=0.5)
	tail = flat([(-long * 0.36, 0), (-long * 0.62, long * 0.15), (-long * 0.54, 0), (-long * 0.62, -long * 0.15)], 0.012)
	return joined([body.turn(90), tail])


def rope_coil(name):
	made = Thing(name)
	made.add(coil(0.36, 0.045, 5, 6, 14, inward=0.22), ROPE)
	made.add(tube(curve([(0.36, 0, 0.05), (0.62, -0.22, 0.045), (0.75, 0.1, 0.045), (1.05, 0.02, 0.04)], 4), 0.045, 6), ROPE)
	return made


def buoy(name):
	"""A float with a bell in its cage. Clip `rock`: it rocks on the swell and the bell swings against it"""
	made = Thing(name, foot=-0.9, stands=False, reach=0.4)
	made.node('float', (0, 0, 0))
	made.node('bell', (0, 0, 1.62), 'float')
	red = Paint('iron', base='#b8432e', dark='#6a2420', pale='#e58a62', rust=0.6, over={'weed': 0.05, 'salt': 0.4})
	made.add(turned([(0.15, -0.85), (0.55, -0.5), (0.80, -0.1), (0.82, 0.16), (0.70, 0.30), (0.12, 0.36)], 16), red, node='float')
	made.add(hoop(0.80, 0.055, (0, 0, 0.04), 6, 16), IRON, node='float')
	for k in range(4):
		angle = TAU * (k + 0.5) / 4
		x, y = math.cos(angle), math.sin(angle)
		made.add(tube([(x * 0.6, y * 0.6, 0.3), (x * 0.36, y * 0.36, 1.3), (x * 0.1, y * 0.1, 1.72)], 0.035, 5), IRON, node='float')
	made.add(hoop(0.43, 0.028, (0, 0, 1.0), 5, 14), IRON, node='float')
	made.add(turned([(0.0, 1.98), (0.09, 1.9), (0.12, 1.75), (0.02, 1.68)][::-1], 8), red, WHITE, node='float')
	made.add(turned([(0.21, 1.10), (0.19, 1.16), (0.14, 1.30), (0.12, 1.46), (0.06, 1.55), (0.0, 1.58)], 12), BRASS, node='bell')
	made.add(tube([(0, 0, 1.5), (0, 0, 1.08)], [0.015, 0.045], 5), IRON, node='bell')
	made.clip(
		'rock',
		float=[(t * 0.5, (8 * math.sin(t * TAU / 8), 6 * math.sin(t * TAU / 8 + 1.3), 0), (0, 0, 0.09 * math.sin(t * TAU / 4))) for t in range(9)],
		bell=[(t * 0.25, (-19 * math.sin(t * TAU / 8 + 0.6), -13 * math.sin(t * TAU / 16 + 1.9), 0)) for t in range(17)],
	)
	return made


def fish_rack(name):
	made = Thing(name)
	for x in (-1.15, 1.15):
		for way in (-1, 1):
			made.add(tube([(x, way * 0.5, 0), (x, -way * 0.07, 1.85)], [0.05, 0.04], 6), SEA_WOOD)
	for z, y in ((1.7, 0.0), (1.15, -0.2), (1.15, 0.2)):
		made.add(tube([(-1.4, y, z), (1.4, y, z)], 0.032, 6), SEA_WOOD)
		for k in range(8):
			x = -1.0 + 0.28 * k + made.r.uniform(-0.03, 0.03)
			long = made.r.uniform(0.34, 0.46)
			made.add(fish(long).turn(0, 88, made.r.uniform(-30, 30)).move(x, y, z - long * 0.6), FISH, '#e2c79a' if k % 3 else None)
			made.add(tube([(x, y, z + 0.03), (x, y, z - 0.07)], 0.009, 3), ROPE)
	return made


def powder_raft(name):
	"""Kegs of powder sent across the water: points `fuse` at its bow and `lamp` in its lantern, clip `rock`"""
	made = Thing(name, foot=-0.3, stands=False, reach=0.4, picture=1024)
	made.node('raft', (0, 0, 0))
	r = made.r
	on = lambda shape, paint, tint=None, **more: made.add(shape, paint, tint, node='raft', **more)
	for x in (-0.95, 0.95):
		for y in (-0.62, 0.62):
			for shape, paint in barrel(1.15, 0.32, wood=WET_WOOD(over={'weed': 0.12})):
				on(shape.turn(90, 0, 0).move(x, y + 0.575, 0.02), paint)
	for k in range(9):
		x = -1.46 + 0.365 * k
		on(beam((x, -1.08 - r.uniform(0, 0.08), 0.40), (x + r.uniform(-0.03, 0.03), 1.08 + r.uniform(0, 0.08), 0.40), 0.35, 0.09, chamfer=0.02), SEA_WOOD)
	for y in (-0.8, 0.8):
		on(tube([(-1.62, y, 0.50), (1.62, y, 0.52)], 0.07, 7), WET_WOOD)
		for x in (-1.2, -0.4, 0.4, 1.2):
			on(hoop(0.13, 0.025, (x, y, 0.47), 5, 8, tilt=(0, 90, 0)), ROPE)
	kegs = [(-0.62, 0.42, 0.45), (0.0, 0.46, 0.45), (0.62, 0.42, 0.45), (-0.34, -0.16, 0.45), (0.34, -0.16, 0.45), (0.0, 0.16, 1.02)]
	powder = OAK(base='#7a3b2c', dark='#3a1e1c', pale='#b5654a')
	for x, y, z in kegs:
		for shape, paint in barrel(0.62, 0.27, wood=powder, iron=BLACK_IRON):
			on(shape.turn(0, 0, r.uniform(0, 90)).move(x, y, z), paint)

	def tarred(u, v):
		# (over the kegs like a cloth over a heap: it falls where they end)
		x, y = -1.12 + 2.24 * u, 1.0 - 1.62 * v
		away = math.hypot(max(0, abs(x) - 0.20) / 0.72, max(0, abs(y - 0.2) - 0.18) / 0.55)
		high = 1.70 - 0.55 * min(away, 1) ** 1.6 - 0.75 * max(0.0, min(1, (away - 0.92) / 0.35))
		return (x, y, max(high + 0.045 * math.sin(u * 15 + v * 6) * min(away, 1), 0.47))

	on(cloth(tarred, 2.0, 1.6, 16, 14), Paint('cloth', base='#4a4650', pale='#77727a', wide=2.0, tall=1.6, torn=0.12, holes=0.05, dirt=0.5))
	on(rope((-1.02, 0.1, 0.55), (1.02, 0.3, 0.55), -1.02, 0.025, 10, 5), ROPE)
	on(tube([(0, 0.92, 0.42), (0, 0.94, 2.25)], [0.065, 0.05], 8), OAK)
	on(beam((0, 0.96, 2.18), (0, 0.45, 2.24), 0.06, 0.07, chamfer=0.01), OAK)
	made.point('lamp', (0, 0.5, 1.88), 'raft')
	red = Paint('lamp', light='#ff7a4a', edge='#c4221a')
	for shape, paint in lantern(0.38, 0.13):
		glass = paint is LAMP
		on(shape.move(0, 0.5, 2.21), red if glass else paint, material='lamp' if glass else None)
	fuse = curve([(0.0, -0.3, 0.98), (0.12, -0.52, 0.62), (-0.1, -0.78, 0.52), (0.06, -1.05, 0.56), (0.0, -1.2, 0.68)], 4)
	on(tube(fuse, 0.022, 5), ROPE(base='#d8c39a', dark='#8a6d4a'))
	made.point('fuse', (0.0, -1.2, 0.68), 'raft')
	on(coil(0.17, 0.028, 3).move(-1.1, -0.55, 0.45), ROPE)
	made.clip('rock', raft=[(t * 0.375, (3.5 * math.sin(t * TAU / 8), 4.5 * math.sin(t * TAU / 8 + 1.2), 0), (0, 0, 0.05 * math.sin(t * TAU / 8 + 2.4))) for t in range(9)])
	return made


# ------------------------------------------------------------------ what the sea grows


def shell_1(name):
	"""A spiral shell as big as a cart, on its side"""
	made = Thing(name)
	path, radii = [], []
	turns, steps = 3.6, 54
	for k in range(steps + 1):
		t = k / steps
		angle, far = TAU * turns * t, 0.9 * (1 - t) ** 1.25
		path.append((math.cos(angle) * far * 0.8, math.sin(angle) * far * 0.8, 0.55 + 1.35 * t))
		radii.append(max(0.62 * (1 - t) ** 1.15, 0.02))
	body = tube(path, radii, 10, ridges=0.06, ridge_count=5)
	mouth = tube([path[0], tuple(a * 1.0 + b for a, b in zip(path[0], (0.0, -0.32, -0.02)))], [0.60, 0.72], 12, flat=0.92, caps=(False, False))
	paint = Paint('shell', base='#e3b28c', dark='#a4553c', pale='#fff0d9', bands=4.0, over={'weed': 0.25, 'moss': 0.1})
	made.add([body.turn(0, 62, 18).move(-0.75, 0, 0.42)], paint)
	made.add(mouth.turn(0, 62, 18).move(-0.75, 0, 0.42), Paint('shell', base='#f2a99a', dark='#c25a58', pale='#ffe9dc', bands=3))
	return made


def fan_shell(wide=1.0, high=0.95, ribs=9, deep=0.32):
	"""Half a clam, its lip in waves, standing on its hinge"""
	points, lies, faces = [], [], []
	rows, columns = 6, ribs * 2
	for row in range(rows + 1):
		v = row / rows
		for k in range(columns + 1):
			u = k / columns
			angle = math.pi * (0.06 + 0.88 * u)
			wave = (0.055 if k % 2 else -0.02) * v**1.2
			far = v * (1 + (0.05 if k % 2 else -0.03) * v)
			belly = deep * math.sin(math.pi * 0.62 * v) * (0.6 + 0.4 * math.sin(math.pi * u))
			points.append((-math.cos(angle) * far * wide / 2 * 1.15, -belly - wave, math.sin(angle) * far * high))
			lies.append((v * 1.0, math.cos(angle * 6) * 0.1, math.sin(angle * 6) * 0.1))

	span = columns + 1
	for row in range(rows):
		for k in range(columns):
			a = row * span + k
			faces.append((a, a + 1, a + span + 1, a + span))
	front = Shape(points, faces, lies, sharp=60)
	back = Shape([(x, y + 0.03, z) for x, y, z in points], [face[::-1] for face in faces], lies, sharp=60)
	return front, back


def shell_2(name):
	"""A great clam sunk in the sand, open to the front, its pearl in it"""
	made = Thing(name)
	size, hinge = 1.9, 0.42
	outside = Paint('shell', base='#c9b6b8', dark='#6f5a78', pale='#f3e9e4', bands=7, over={'moss': 0.15, 'salt': 0.2})
	inside = Paint('shell', base='#f3c9c4', dark='#c98a9a', pale='#fff6ee', bands=3)
	outer, inner = fan_shell()
	for shape, paint in ((outer, outside), (inner, inside)):
		made.add(shape.scale(size).turn(84, 0, 0).move(0, 0, hinge), paint)
		made.add(shape.scale(size).turn(0, 0, 180).turn(-24, 0, 0).move(0, 0, hinge), paint)
	made.add(ball(0.26, 3).move(0.05, -size * 0.52, hinge - size * 0.21 + 0.2), Paint('shell', base='#e9e4f3', dark='#a99cc9', pale='#ffffff', bands=1, wear=0.2))
	return made


def shell_3(name):
	"""Small ones, a handful"""
	made = Thing(name)
	r = made.r
	paint = Paint('shell', base='#ecc7a4', dark='#a86a4c', pale='#fff3e0', bands=30)
	for k in range(7):
		size = r.uniform(0.16, 0.34)
		path = [(math.cos(TAU * 2.4 * t) * size * 0.5 * (1 - t), math.sin(TAU * 2.4 * t) * size * 0.5 * (1 - t), size * (0.25 + 1.0 * t)) for t in (i / 18 for i in range(19))]
		shape = tube(path, [size * 0.42 * (1 - i / 18) + 0.004 for i in range(19)], 6).turn(0, r.uniform(55, 80), r.uniform(0, 360))
		made.add(shape.move(r.uniform(-0.7, 0.7), r.uniform(-0.5, 0.5), size * 0.28), paint, r.choice((None, '#ffd0c0', '#cfe0e6')))
	front, back = fan_shell(0.42, 0.4, 7, 0.10)
	for k in range(4):
		turn, at = (r.uniform(58, 84), 0, r.uniform(0, 360)), (r.uniform(-0.8, 0.8), r.uniform(-0.6, 0.6), 0.07)
		for shape in (front, back):
			made.add(shape.turn(*turn).move(*at), paint, '#f7b8a8' if k % 2 else None)
	return made


def branching(r, at, way, long, thick, depth, spread=0.55):
	"""Coral's arms, each splitting in two or three, blunt at their ends"""
	at, way = vec(*at), unit(vec(*way))
	end = at + way * long
	parts = [tube([at, (at + end) / 2 + vec(r.uniform(-1, 1), r.uniform(-1, 1), 0) * long * 0.08, end], [thick, thick * 0.88, thick * 0.82], 6), ball(thick * 0.95, 1).move(*end)]
	if depth:
		for _ in range(r.choice((2, 2, 3))):
			turned_way = way + vec(r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.1, 0.5)) * spread
			parts += branching(r, end, turned_way, long * r.uniform(0.62, 0.85), thick * 0.78, depth - 1, spread)
	return parts


CORALS = {'1': ('#e0604f', '#8c2c3b', '#ffc3a0'), '2': ('#e6a33a', '#9a5424', '#ffe9a0'), '3': ('#b05aa8', '#5c2a6c', '#f0b6e4')}


def coral(name):
	made = Thing(name)
	r = made.r
	base, dark, pale = CORALS[name[-1]]
	paint = Paint('coral', base=base, dark=dark, pale=pale)
	if name.endswith('1'):
		arms = []
		for k in range(6):
			angle = TAU * k / 6
			arms += branching(r, (math.cos(angle) * 0.18, math.sin(angle) * 0.18, 0.02), (math.cos(angle) * 0.7, math.sin(angle) * 0.7, 1), 0.38, 0.095, 2)
		made.add(melded(arms, 0.035, 2200, smooth=2), paint)
	elif name.endswith('2'):
		for k in range(9):
			angle, far = k * 2.4, 0.16 * math.sqrt(k)
			high = r.uniform(0.45, 1.0) * (1.15 - far)
			at = math.cos(angle) * far, math.sin(angle) * far
			path = [(at[0], at[1], 0), (at[0] * 1.25, at[1] * 1.25, high * 0.6), (at[0] * 1.4, at[1] * 1.4, high)]
			made.add(tube(path, [0.10, 0.12, 0.15], 9, caps=(False, False), ridges=0.05), paint)
			made.add(tube([path[2], path[1]], [0.12, 0.08], 9, caps=(False, True)), paint(base=dark, dark='#3c1f20'))
	else:
		for k in range(4):
			angle = r.uniform(-25, 25) + k * 43
			fan = []
			outline = [(math.cos(math.pi * t) * 0.62 * (1 + 0.12 * math.sin(t * 23 + k)), 0.12 + math.sin(math.pi * t) * 0.95 * (1 + 0.1 * math.cos(t * 17 + k))) for t in (i / 16 for i in range(17))]
			fan.append(flat([(-0.07, 0), *outline[::-1], (0.07, 0)], 0.06, 0.02))
			size = r.uniform(0.8, 1.15)
			made.add(joined(fan).rough(0.05, 0.3, k).scale(size).turn(r.uniform(-12, 12), 0, angle).move(r.uniform(-0.2, 0.2), r.uniform(-0.25, 0.25), -0.05), paint)
	made.add(rock((0.62, 0.55, 0.24), int(name[-1]) + 20, triangles=140), SEA_STONE(over={'weed': 0.2, 'lichen': 0.4}))
	return made


def kelp(name):
	made = Thing(name, sway={'leaves': (0.25, 0.1, 1.6)})
	r = made.r
	if name.endswith('1'):
		# (thrown up on the sand in a heap)
		made.add(ball((0.85, 0.6, 0.2), 2, 0.5, 3, 0.4), Paint('moss', dark='#2f3a1c', base='#5f6426', pale='#a08c3c'))
		tuft(made, r, (0, 0, 0.14), 14, 1.05, 0.5, 'kelp', lean=2.6, droop=0.9, spread=0.4)
		tuft(made, r, (0.15, 0.1, 0.2), 8, 0.8, 0.4, 'kelp', lean=1.7, droop=1.2, spread=0.35)
		for k in range(8):
			made.add(ball(r.uniform(0.045, 0.07), 1).move(r.uniform(-0.7, 0.7), r.uniform(-0.5, 0.5), 0.17), Paint('plain', base='#8f7a34', size=0.05))
	else:
		# (standing in the water)
		tuft(made, r, (0, 0, 0), 9, 1.9, 0.75, 'kelp', lean=0.35, droop=0.5, steps=4, spread=0.25)
	return made


def driftwood(name):
	made = Thing(name)
	r = made.r
	wood = Paint('wood', base='#a59a8a', dark='#5f574f', pale='#d9d0bd', grey=0.6, cracks=1.0, over={'salt': 0.35})
	kind = int(name[-1])
	if kind == 1:
		trunk = curve([(-1.7, 0.1, 0.24), (-0.6, -0.12, 0.3), (0.6, 0.05, 0.26), (1.5, 0.35, 0.5)], 4)
		parts = [tube(trunk, [0.27, 0.25, 0.22, 0.17, 0.08], 9, ridges=0.07)]
		for k in range(7):
			angle = TAU * k / 7
			parts.append(tube(curve([(-1.55, 0.1, 0.25), (-1.9, 0.1 + math.cos(angle) * 0.3, 0.3 + math.sin(angle) * 0.3), (-2.15, 0.1 + math.cos(angle) * 0.62, 0.35 + math.sin(angle) * 0.55)], 3), [0.13, 0.08, 0.02], 6))
		parts.append(tube(curve([(0.1, 0, 0.3), (0.4, -0.35, 0.6), (0.5, -0.4, 1.0)], 3), [0.12, 0.08, 0.02], 6))
		made.add(melded(parts, 0.035, 1100, smooth=2), wood)
	elif kind == 2:
		parts = [tube(curve([(-0.9, 0, 0.1), (-0.2, 0.15, 0.16), (0.5, -0.05, 0.3), (0.95, 0.1, 0.62)], 4), [0.1, 0.12, 0.09, 0.02], 7), tube(curve([(-0.1, 0.12, 0.17), (0.25, 0.5, 0.2), (0.75, 0.65, 0.12)], 3), [0.08, 0.06, 0.02], 6)]
		made.add(melded(parts, 0.025, 480, smooth=2), wood)
	else:
		for k in range(8):
			angle = r.uniform(-28, 28)
			long = r.uniform(0.9, 2.1)
			path = curve([(-long / 2, 0, 0), (0, r.uniform(-0.12, 0.12), r.uniform(0, 0.06)), (long / 2, 0, r.uniform(-0.02, 0.1))], 3)
			made.add(tube(path, [0.08, 0.1, 0.07, 0.03], 6).turn(0, 0, angle).move(r.uniform(-0.3, 0.3), -0.55 + 0.16 * k, 0.09 + 0.05 * (k % 3)), wood)
	return made


def whale_ribs(name):
	made = Thing(name, reach=0.6)
	r = made.r
	spine = []
	for k in range(9):
		x = -3.4 + k * 0.85
		size = 0.30 * (1 - abs(k - 3.5) / 10)
		z = 0.25 + 0.12 * math.sin(k * 0.6)
		spine.append(joined([tube([(x - size * 0.8, 0, z), (x, 0, z), (x + size * 0.8, 0, z)], [size, size * 0.78, size], 8), tube([(x, 0, z), (x, 0.0, z + size * 2.3)], [size * 0.42, size * 0.16], 5)]))
	made.add(spine, BONE)
	for k in range(7):
		x = -2.7 + k * 0.85
		high = 3.3 * math.sin(math.pi * (0.28 + 0.62 * k / 6)) ** 0.8
		for side in (-1, 1):
			broken = (k, side) in ((4, 1), (6, -1))
			path = [(x, side * 0.15, 0.35), (x + 0.1, side * 1.05, 0.55), (x + 0.22, side * 1.55, high * 0.45), (x + 0.3, side * 1.25, high * 0.85), (x + 0.32, side * 0.62, high)]
			path = path[:3] if broken else path
			made.add(tube(curve(path, 3), [0.15, 0.17, 0.15, 0.11, 0.04 if not broken else 0.13], 7, flat=0.7, jag=0.12 if broken else 0), BONE)
	return made


def whale_skull(name):
	made = Thing(name, reach=0.6)
	parts = [
		ball((0.75, 0.62, 0.5), 3).move(-0.9, 0, 0.62),
		tube(curve([(-0.4, 0, 0.75), (0.6, 0, 0.72), (1.7, 0, 0.38), (2.35, 0, 0.12)], 3), [0.52, 0.44, 0.3, 0.2, 0.07], 9, flat=0.62),
		tube([(-1.5, 0, 0.55), (-1.72, 0, 0.5)], [0.3, 0.2], 8),
	]
	for side in (-1, 1):
		parts.append(tube(curve([(-0.75, side * 0.45, 0.85), (-0.35, side * 0.82, 0.8), (0.1, side * 0.55, 0.72)], 3), [0.17, 0.15, 0.14], 7))
		parts.append(ball((0.26, 0.2, 0.3), 2).move(-0.95, side * 0.62, 0.42))
	made.add(melded(parts, 0.05, 1500, smooth=3), BONE)
	for side in (-1, 1):
		jaw = curve([(-0.9, side * 0.75, 0.2), (0.3, side * 0.95, 0.12), (1.5, side * 0.6, 0.12), (2.3, side * 0.18, 0.1)], 4)
		made.add(tube(jaw, [0.17, 0.15, 0.12, 0.06], 7), BONE)
		made.add(ball((0.15, 0.06, 0.14), 2).move(-0.42, side * 0.60, 0.80), Paint('plain', base='#3d2f2c', size=0.1))
	return made


# ------------------------------------------------------------------ the old stones

CLIFF = Paint('stone', base='#8f8a80', dark='#4c505c', pale='#cbbf9f', beds=1.0, size=1.6, over={'weed': 1.3, 'lichen': 0.35, 'moss': 0.42})


def crag(shapes, triangles, voxel, seed, lumps=0.25):
	"""Rocks run together into one cliff and worn"""
	made = melded(shapes, voxel, triangles, smooth=1, lumps=lumps, lump_size=1.3, seed=seed, sharp=36)
	made.lies = made.points.copy()
	return made


def deep_rock(size, seed, at, layers=0.12, lean=(0, 0)):
	return rock(size, seed, cuts=16, rough=0.07, triangles=1800, flat_foot=False, layers=layers, lean=lean).move(*at)


def sea_arch(name):
	made = Thing(name, foot=-1.5, stands=False, reach=2.0, picture=1024)
	legs = [
		deep_rock((3.0, 2.6, 5.2), 1, (-5.0, 0, 2.6)), deep_rock((2.2, 2.0, 4.6), 2, (5.1, 0.3, 2.4)), deep_rock((3.6, 2.2, 1.9), 3, (-2.4, 0, 7.0)),
		deep_rock((3.4, 2.0, 1.6), 4, (2.4, 0.1, 7.1)), deep_rock((2.6, 2.1, 2.0), 5, (-5.6, 0.2, 7.6)), deep_rock((1.7, 1.5, 1.4), 6, (7.2, -0.8, 0.0)),
	]
	made.add(crag(legs, 5200, 0.2, 3), CLIFF)
	for x, y, z, size in ((-5.2, -0.2, 9.35, 1.0), (-2.2, 0.2, 8.75, 0.8), (2.0, 0.3, 8.6, 0.8)):
		for k in range(5):
			tuft(made, made.r, (x + made.r.uniform(-1, 1), y + made.r.uniform(-0.7, 0.7), z - 0.25), 5, 0.8 * size, 0.6, 'sedge', lean=0.8)
	return made


STACKS = {
	'1': [((2.0, 1.8, 5.2), (0, 0, 3.6)), ((2.5, 2.2, 1.7), (0.3, 0.2, 0.2)), ((1.5, 1.4, 1.1), (0.25, 0, 8.4))],
	'2': [((1.7, 1.9, 3.6), (0, 0, 2.2)), ((1.3, 1.2, 2.4), (1.9, 0.6, 1.0)), ((1.1, 1.2, 1.2), (-1.7, -0.4, 0.2))],
	'3': [((1.5, 1.3, 2.0), (0, 0, 0.9)), ((0.9, 1.0, 1.1), (1.5, 0.3, 0.2)), ((0.8, 0.7, 0.8), (-1.3, 0.5, 0.0))],
}


def sea_stack(name):
	kind = name[-1]
	made = Thing(name, foot=-1.5, stands=False, reach=1.5)
	parts = [deep_rock(size, 10 * int(kind) + k, at, 0.16) for k, (size, at) in enumerate(STACKS[kind])]
	made.add(crag(parts, {'1': 2600, '2': 2000, '3': 1100}[kind], {'1': 0.17, '2': 0.14, '3': 0.1}[kind], int(kind)), CLIFF(size=1.2 if kind != '3' else 0.8))
	top = max(point[2] for point in made.parts[0]['shape'].points)
	if kind != '3':
		for k in range(6):
			tuft(made, made.r, (made.r.uniform(-0.6, 0.6), made.r.uniform(-0.6, 0.6), top - 0.35), 5, 0.75, 0.6, 'sedge', lean=0.8)
	return made


def no_wheel(bones, rest):
	"""The ship's wheel on Orsen's back, his chains and his cape's hem, which no carver would have cut"""
	wheel = (bones == 'chest') & ((rest[:, 2] > 1.66) | (abs(rest[:, 0]) > 0.34) | (rest[:, 1] > 0.17) | (rest[:, 2] < 1.05))
	return wheel | np.char.startswith(bones.astype(str), 'chain')


def king(high, body, head):
	"""The king of the tide in stone, his trident in his hand: his shapes, his feet on the origin"""
	shapes, places = figure('tidesworn', high=high, voxel=body[0], triangles=body[1], smooth=3, without=no_wheel, head=head)
	unit_ = high / 6.6
	hand = places['hand.r']
	shaft = tube([(hand[0], hand[1], 0), (hand[0], hand[1], high * 0.6), (hand[0], hand[1], high * 1.06)], [0.13 * unit_, 0.12 * unit_, 0.11 * unit_], 9)
	fork = [
		beam((hand[0] - 0.5 * unit_, hand[1], high * 1.05), (hand[0] + 0.5 * unit_, hand[1], high * 1.05), 0.2 * unit_, 0.2 * unit_, chamfer=0.03),
		*[tube([(hand[0] + x * unit_, hand[1], high * 1.05), (hand[0] + x * unit_, hand[1], high * 1.05 + tall * unit_)], [0.1 * unit_, 0.02], 6) for x, tall in ((-0.48, 0.75), (0, 1.0), (0.48, 0.5))],
	]
	return [*shapes, shaft, *fork]


def old_king(name):
	"""Kings nobody remembers, worn by the tide: `old_king_1` stands on his plinth, `_2` has sunk to his chest, `_3` is the head alone"""
	made = Thing(name, reach=0.8, foot=-0.05)
	worn = Paint('stone', base='#8d9590', dark='#4a5560', pale='#cfcdb8', size=0.9, cracks=0.7, over={'weed': 1.2, 'lichen': 0.4, 'salt': 0.25, 'moss': 0.22})
	if name.endswith('1'):
		made.add(walled(3.4, 3.0, 0.7), WET_MASONRY(wide=1.1, high=0.36))
		made.add(walled(2.9, 2.5, 0.5).move(0, 0, 0.7), WET_MASONRY(wide=0.9, high=0.26))
		shapes = king(6.0, (0.045, 4200), (0.024, 2600, 1))
		made.add(shapes[0].move(0, 0, 1.15), worn, fine=1.8)
		made.add([shape.move(0, 0, 1.15) for shape in shapes[1:]], worn)
	elif name.endswith('2'):
		shapes = king(9.0, (0.07, 2600), (0.036, 2600, 1))
		made.add([shape.turn(9, -13, 0).move(0, 0, -4.9) for shape in shapes], worn(size=1.2))
	else:
		shapes, _ = figure('tidesworn', high=16.0, voxel=0.08, triangles=2800, smooth=1, without=no_wheel, keep=lambda points: points[:, 2] > 12.2, head=(0.055, 3600, 1))
		low = float(shapes[0].points[:, 2].min())
		middle = shapes[0].points.mean(0)
		made.add(shapes[0].move(-middle[0], -middle[1], -low - 0.5).turn(-12, 24, 0), worn(size=1.2), fine=1.4)
	for k in range(5):
		angle = TAU * k / 5
		made.add(rock((0.6, 0.5, 0.35), 40 + k, triangles=90).move(math.cos(angle) * 2.0, math.sin(angle) * 1.8, 0), SEA_STONE(over={'weed': 0.4}))
	return made


def causeway(name):
	"""
	A road of old stone over the shallows, 4 along x and 5 across, its top at 1.2: `causeway_1` and `_2` whole, `causeway_broken` fallen in on
	one side, `causeway_sunk` tilted and under weed
	"""
	made = Thing(name, foot=-1.6, stands=False, reach=0.7, picture=1024)
	r = made.r
	kind = name.split('_')[1]
	top, half = 1.2, 2.5
	sides = WET_MASONRY(wide=0.85, high=0.42, gap=0.03)
	paving = Paint('stone', base='#908c80', dark='#565a60', pale='#c7bda3', size=0.6, cracks=0.6, over={'moss': 0.32, 'salt': 0.25})
	broken = kind == 'broken'
	reach = (-2.0, 0.3) if broken else (-2.0, 2.0)

	for side in (-1, 1):
		x0, x1 = reach
		if broken and side > 0:
			x1 = 2.0
		foot, high = side * (half + 0.35), side * half
		wall = [(x0, foot, -1.6), (x1, foot, -1.6), (x1, high, top - 0.18), (x0, high, top - 0.18)]
		lies = [(x0, 0, 0), (x1, 0, 0), (x1, 2.8, 0), (x0, 2.8, 0)]
		made.add(Shape(wall, [(0, 1, 2, 3) if side < 0 else (3, 2, 1, 0)], lies), sides)
	made.add(hewn(4.0, half * 2, 0.2, 0.01).move(0, 0, top - 0.42) if not broken else hewn(2.3, half * 2, 0.2, 0.01).move(-0.85, 0, top - 0.42), paving)
	rows = 6
	for row in range(rows):
		y = -half + 0.42 + (half * 2 - 0.84) * row / (rows - 1)
		x = -2.0
		while x < 1.98:
			wide = min(r.uniform(0.6, 1.05), 2.0 - x)
			if 2.0 - x - wide < 0.35:
				wide = 2.0 - x
			middle = x + wide / 2
			x += wide
			drop, tip = r.uniform(-0.025, 0.025), (r.uniform(-1.5, 1.5), r.uniform(-1.5, 1.5), 0)
			if broken:
				edge = 0.35 + 0.9 * row / rows + r.uniform(-0.2, 0.2)
				if middle > edge:
					if r.random() < 0.55:
						continue
					drop, tip = -r.uniform(0.7, 2.0), (r.uniform(-40, 40), r.uniform(-40, 40), r.uniform(-30, 30))
			made.add(hewn(wide - 0.03, 0.80, 0.26, 0.045).turn(*tip).move(middle, y, top - 0.26 + drop), paving, r.choice((None, '#e6e2d6', '#d6d8dc', '#f4ead2')))
	for side in (-1, 1):
		x = -2.0
		while x < 1.95:
			wide = min(r.uniform(0.8, 1.2), 2.0 - x)
			if 2.0 - x - wide < 0.4:
				wide = 2.0 - x
			middle = x + wide / 2
			x += wide
			if (broken and side < 0 and middle > 0.1) or r.random() < (0.12 if kind in '12' else 0.4):
				continue
			made.add(hewn(wide - 0.04, 0.42, r.uniform(0.34, 0.42), 0.06).turn(0, r.uniform(-2, 2), r.uniform(-2, 2)).move(middle, side * (half - 0.08), top - 0.05), paving(over={'moss': 0.25, 'lichen': 0.5}))
	if broken:
		for k in range(8):
			made.add(rock((0.55, 0.5, 0.4), 60 + k, triangles=90).move(0.6 + r.uniform(0, 1.3), r.uniform(-2.6, 1.4), r.uniform(-1.4, -0.4)), SEA_STONE(over={'weed': 0.6}))
	for k in range(5):
		tuft(made, r, (r.uniform(-1.9, 0), r.choice((-1, 1)) * r.uniform(1.6, 2.2), top - 0.02), 4, 0.4, 0.35, 'sedge', lean=0.9)
	if kind == 'sunk':
		for part in made.parts:
			part['shape'] = part['shape'].turn(8, 0, 0).move(0, 0, -0.75)
			part['paint'] = part['paint'](over={'weed': 0.55})
		made.cards.clear()
		for k in range(8):
			tuft(made, r, (r.uniform(-1.8, 1.8), r.uniform(-2, 2), 0.35), 3, 0.8, 0.5, 'kelp', lean=2.4, droop=0.8)
	return made


# ------------------------------------------------------------------ what is built by the sea


def lighthouse(name):
	"""Sixteen metres; its lamp is lit"""
	made = Thing(name, reach=1.2, picture=1024)
	profile = [(2.75, 0), (2.6, 0.5), (2.35, 2.5), (2.05, 6.0), (1.82, 9.6), (1.78, 11.0)]
	white = Paint('masonry', base='#d3cbb8', dark='#8f8a80', pale='#f3ecd9', wide=0.75, high=0.40, gap=0.018, mortar='#7a7266', over={'lichen': 0.25, 'moss': 0.18, 'soot at': 40})
	red = Paint('masonry', base='#b2503a', dark='#6d2f2c', pale='#dc8a62', wide=0.75, high=0.40, gap=0.018, mortar='#5a3a32')
	steps = 24
	cuts = ((0, 2.6, white), (2.6, 4.9, red), (4.9, 7.2, white), (7.2, 9.4, red), (9.4, 11.0, white))
	for low, high, paint in cuts:
		heights = [low, *[z for _, z in profile if low < z < high], high]
		made.add(turned([(float(radius_at(profile, z)), z) for z in heights], steps, seam=True), paint)
	made.add(turned([(3.15, 0), (3.1, 0.42), (2.95, 0.5), (2.7, 0.5)], steps, seam=True), WET_MASONRY(over={'weed': 0.4, 'moss': 0.4}))
	made.add(turned([(1.78, 10.7), (2.15, 11.0), (2.5, 11.15), (2.5, 11.34), (1.2, 11.36)], steps), SEA_STONE)
	for k in range(12):
		angle = TAU * k / 12
		x, y = math.cos(angle), math.sin(angle)
		made.add(beam((x * 1.8, y * 1.8, 10.45), (x * 2.35, y * 2.35, 11.05), 0.14, 0.16), OAK)
		made.add(tube([(x * 2.42, y * 2.42, 11.3), (x * 2.42, y * 2.42, 12.15)], 0.035, 5), BLACK_IRON)
	for z in (11.75, 12.15):
		made.add(hoop(2.42, 0.04, (0, 0, z), 5, 24), BLACK_IRON)
	made.add(turned([(1.36, 11.3), (1.36, 11.75), (1.30, 11.8)], 12), red)
	made.add(turned([(1.18, 11.8), (1.24, 12.6), (1.18, 13.5)], 12), LAMP, material='lamp')
	made.point('lamp', (0, 0, 12.65))
	for k in range(12):
		angle = TAU * k / 12
		x, y = math.cos(angle) * 1.27, math.sin(angle) * 1.27
		made.add(beam((x, y, 11.75), (x, y, 13.55), 0.08, 0.08), BLACK_IRON)
	made.add(hoop(1.27, 0.045, (0, 0, 12.65), 5, 12), BLACK_IRON)
	made.add(turned([(1.35, 13.45), (1.72, 13.42), (1.5, 13.75), (0.85, 14.6), (0.3, 15.2), (0.12, 15.45)], 12), Paint('shingles', base='#3f8a80', dark='#25504f', pale='#8fcab2', wide=0.4, high=0.3))
	made.add(ball(0.2, 2).move(0, 0, 15.55), BRASS)
	made.add(tube([(0, 0, 15.6), (0, 0, 16.4)], [0.035, 0.01], 5), BRASS)
	door(made, 0, -2.62, 0.45, 1.05, 2.0, OAK, '#8fc0bd', OAK)
	for k in range(3):
		made.add(hewn(1.9 - k * 0.2, 0.42, 0.16, 0.03).move(0, -3.55 + k * 0.33, k * 0.155), WET_MASONRY)
	for z, turn in ((4.0, 0), (6.4, 130), (8.6, 250), (4.6, 200)):
		window(made, 0, -radius_at(profile, z) - 0.02, z, 0.45, 0.75, turn=turn)
	for k in range(9):
		angle = TAU * k / 9 + 0.35
		if abs(math.cos(angle)) > 0.35 or math.sin(angle) > 0:
			made.add(rock((0.9, 0.75, 0.6), 70 + k, triangles=130).move(math.cos(angle) * 3.4, math.sin(angle) * 3.4, 0), SEA_STONE(over={'weed': 0.35, 'moss': 0.35}))
	return made


def radius_at(profile, z):
	for (r0, z0), (r1, z1) in zip(profile[:-1], profile[1:]):
		if z0 <= z <= z1:
			return r0 + (r1 - r0) * (z - z0) / max(z1 - z0, 1e-6)
	return profile[-1][0]


DAUB = Paint('plaster', over={'earth': 0.5, 'moss': 0.12})
SLATS = Paint('shingles', base='#7d8f90', dark='#435056', pale='#b9c4ba', wide=1.4, high=0.24)
REED = Paint('thatch', green=0.35, over={'moss': 0.25})
SLATE = Paint('shingles', base='#5f6d78', dark='#323a47', pale='#96a2a4', over={'moss': 0.3, 'lichen': 0.3})
FOOT = Paint('masonry', wide=0.5, high=0.24, over={'moss': 0.4})


def chimney(thing, x, y, top, seed=0):
	thing.add(walled(0.62, 0.55, top).move(x, y, 0), Paint('masonry', wide=0.34, high=0.2, over={'soot': 0.4, 'soot at': top - 0.3}))
	thing.add(hewn(0.78, 0.7, 0.16, 0.04).move(x, y, top - 0.05), SEA_STONE)
	thing.add(turned([(0.15, top + 0.08), (0.13, top + 0.42), (0.17, top + 0.46)], 8).move(x, y, 0), Paint('clay', over={'soot': 0.8, 'soot at': top}))


def fisher_house_1(name):
	made = Thing(name, reach=0.9)
	house(made, 4.6, 3.4, 1.95, 1.9, DAUB, REED, OLD_WOOD, 0.24, base=FOOT, seed=name, sag=0.16)
	door(made, 0.75, -1.78, 0.3, tint='#7fb7bd', timber=OLD_WOOD)
	made.add(hewn(1.1, 0.5, 0.2, 0.04).move(0.75, -2.1, 0), SEA_STONE)
	window(made, -1.05, -1.76, 0.95, shutters='#7fb7bd', timber=OLD_WOOD)
	window(made, 0, -2.38, 1.0, shutters='#7fb7bd', timber=OLD_WOOD, turn=90)
	chimney(made, -1.45, 0.75, 4.1)
	set_down(made, barrel(), (2.05, -2.2, 0))
	made.add(cloth(lambda u, v: (-2.15 + 1.9 * u, -1.98 - 0.3 * v, 1.75 - 1.2 * v - 0.22 * math.sin(math.pi * u) * (1 - v)), 1.9, 1.2, 6, 3), NET(torn=0.35))
	for k in range(3):
		made.add(ball(0.10, 1).move(-1.9 + 0.55 * k, -2.05, 1.55 - 0.1 * (k % 2)), Paint('plain', base=('#c9674a', '#d8c79a', '#5fa3a8')[k], size=0.1))
	oar(made, (2.42, -1.4, 0), (2.36, -0.9, 2.0))
	return made


def fisher_house_2(name):
	"""Roofed with a boat that will not sail again"""
	made = Thing(name, reach=0.9)
	house(made, 4.2, 2.9, 2.0, 0.55, SLATS, SEA_WOOD, SEA_WOOD, 0.08, eaves=0.0, gable_eaves=0.0, base=FOOT, seed=name, sag=0.02)
	place = hull(6.2, 3.7, 1.75, sheer=0.25)
	upside = Thing(name)
	planked(upside, place, 7, WET_WOOD(over={'moss': 0.45, 'salt': 0.2}), thick=0.05, steps=9, lap=0.035, tint=lambda side, strake: '#8ec2bf' if strake == 6 else None)
	upside.add(beam((-2.7, 0, -0.03), (2.7, 0, -0.03), 0.16, 0.16, chamfer=0.03), OLD_WOOD)
	for way in (-1, 1):
		tip, foot = place(0.5 + way * 0.49, 1.0), place(0.5 + way * 0.44, 0.0)
		upside.add(beam(foot, (tip[0], 0, tip[2] + 0.12), 0.14, 0.18, chamfer=0.03), OLD_WOOD)
	for part in upside.parts:
		made.add(part['shape'].turn(180).move(0, 0, 3.62), part['paint'])
		made.parts[-1]['tint'] = part['tint']
	door(made, -0.8, -1.53, 0.3, high=1.55, tint='#d98a5a', timber=OLD_WOOD)
	window(made, 0.95, -1.5, 0.95, 0.65, 0.55, shutters='#d98a5a', timber=OLD_WOOD)
	made.add(tube(curve([(1.3, 0.5, 2.5), (1.32, 0.5, 4.0), (1.35, 0.45, 4.25)], 2), 0.11, 7), IRON)
	set_down(made, crate(0.8, 0.7, 0.6, seed=9), (2.0, -2.0, 0), (0, 0, 12))
	crab_pot(made, (2.0, -2.0, 0.63), (0, 0, -10), 1)
	return made


def fisher_house_3(name):
	made = Thing(name, reach=0.9)
	house(made, 5.2, 3.6, 2.1, 1.7, DAUB(base='#c9c2ae', gone=0.5), SLATE, OLD_WOOD, 0.12, base=FOOT, seed=name, sag=0.12)
	shed = Paint('shingles', base='#7f7468', dark='#463e3a', pale='#b7a78f', wide=1.2, high=0.26)
	made.add(walled(2.2, 1.8, 1.7).move(3.5, 0.2, 0), shed)
	made.add(roof_side(2.7, 2.5, 0.1, seed='shed').turn(20).turn(0, 0, 0).move(3.55, 1.3, 2.4), SLATE)
	door(made, -0.6, -1.88, 0.3, tint='#c9d08a', timber=OLD_WOOD)
	window(made, 1.1, -1.86, 1.0, shutters='#c9d08a', timber=OLD_WOOD)
	window(made, -1.9, -1.86, 1.0, 0.5, 0.55, timber=OLD_WOOD)
	chimney(made, 1.75, 0.8, 4.35)
	made.add(tube([(-2.95, -2.3, 0), (-2.95, -2.3, 2.0)], 0.06, 6), OLD_WOOD)
	made.add(tube([(-0.9, -2.9, 0), (-0.9, -2.9, 2.0)], 0.06, 6), OLD_WOOD)
	made.add(rope((-2.95, -2.3, 1.9), (-0.9, -2.9, 1.9), 0.15, 0.02), ROPE)
	for k in range(5):
		t = 0.14 + 0.18 * k
		made.add(fish(0.42).turn(0, 88, 20 * k).move(-2.95 + 2.05 * t, -2.3 - 0.6 * t, 1.55), FISH)
	return made


def net_loft(name):
	"""A shed on legs with nets hung under it to dry"""
	made = Thing(name, reach=0.9, sway={'cloth': (0.2, 2.1, 0.3)})
	for x in (-2.0, 0, 2.0):
		for y in (-1.3, 1.3):
			made.add(tube([(x * 1.04, y * 1.08, 0), (x, y, 2.45)], [0.14, 0.12], 7), WET_WOOD)
		made.add(beam((x, -1.55, 2.3), (x, 1.55, 2.3), 0.16, 0.18), SEA_WOOD)
	for x0, x1, y in ((-2, 0, -1.3), (0, 2, 1.3)):
		made.add(beam((x0, y, 0.5), (x1, y, 2.0), 0.1, 0.1), SEA_WOOD)
	for k in range(11):
		y = -1.6 + 3.2 * (k + 0.5) / 11
		made.add(beam((-2.35, y, 2.42), (2.35 + made.r.uniform(-0.1, 0.1), y, 2.42), 0.28, 0.06), SEA_WOOD(grey=0.7))
	inner = Thing(name)
	house(inner, 4.2, 2.6, 1.6, 1.35, SLATS(base='#8f7d68', dark='#4d423c', pale='#c4b192'), REED(green=0.6), OLD_WOOD, 0.2, base=None, seed=name, sag=0.14)
	door(inner, -0.9, -1.36, 0.02, 0.8, 1.45, tint='#e0b060', timber=OLD_WOOD)
	window(inner, 0.95, -1.34, 0.6, 0.6, 0.5, timber=OLD_WOOD)
	for part in inner.parts:
		made.add(part['shape'].move(0, 0.1, 2.45), part['paint'])
		made.parts[-1]['tint'] = part['tint']
	for k in range(9):
		made.add(beam((-1.65 - k * 0.05, -1.75 - k * 0.17, 2.3 - k * 0.27), (-0.95 - k * 0.05, -1.75 - k * 0.17, 2.3 - k * 0.27), 0.09, 0.05), SEA_WOOD)
	for x in (-1.72, -0.9):
		made.add(beam((x, -1.55, 2.5), (x - 0.45, -3.2, 0.0), 0.08, 0.08), SEA_WOOD)
	for x0, y in ((0.25, -1.2), (-1.9, 1.1), (0.3, 0.5)):
		made.add(cloth(lambda u, v, x0=x0, y=y: (x0 + 1.6 * u, y + 0.12 * math.sin(u * 9) * v, 2.2 - 1.7 * v + 0.2 * math.sin(math.pi * u) * v), 1.6, 1.7, 6, 5), NET(torn=0.25))
	set_down(made, barrel(), (1.4, 0.6, 0))
	return made


def lamp_post(name):
	made = Thing(name, reach=0.4)
	made.node('lamp', (0.62, 0, 2.98))
	made.add(tube([(0, 0, 0), (0.02, 0, 1.6), (0, 0, 3.3)], [0.12, 0.10, 0.075], 8), SEA_WOOD)
	made.add(hewn(0.5, 0.5, 0.25, 0.07), SEA_STONE)
	made.add(beam((-0.12, 0, 3.05), (0.75, 0, 3.1), 0.09, 0.1, chamfer=0.015), SEA_WOOD)
	made.add(beam((0.02, 0, 2.55), (0.45, 0, 3.02), 0.07, 0.07), SEA_WOOD)
	made.add(hoop(0.105, 0.025, (0.0, 0, 2.5), 5, 10), IRON)
	for shape, paint in lantern(0.5, 0.16):
		made.add(shape.move(0.62, 0, 3.0), paint, node='lamp')
	made.clip('swing', lamp=[(t * 0.4, (5 * math.sin(t * TAU / 8), 8 * math.sin(t * TAU / 8 + 0.8), 0)) for t in range(9)])
	return made


def harbor_wall(name):
	"""6 along x, 1.6 thick, 3.6 high with its merlons; `harbor_wall_broken` breached"""
	made = Thing(name, reach=0.9, foot=-1.0, stands=False, picture=1024)
	r = made.r
	broken = name.endswith('broken')
	stone = Paint('masonry', wide=0.8, high=0.42, gap=0.028, over={'weed': 0.45, 'moss': 0.32, 'lichen': 0.35})

	def top_at(x):
		if not broken:
			return 3.0
		fallen = 3.0 - 2.5 * max(0.0, 1 - ((x - 0.3) / 1.9) ** 2) ** 0.7
		return 3.0 if fallen > 2.9 else 0.42 * round((fallen + 0.2 * math.sin(x * 7)) / 0.42)

	# (broken off course by course: every stone's end is a step)
	columns = 13 if broken else 6
	xs = [-3 + 6 * k / columns for k in range(columns + 1)]
	tops = [top_at(x) for x in xs]
	if broken:
		steps = [(x + aside, top_at(x + 3 / columns * (1 if aside > 0 else -1))) for x in xs[1:-1] for aside in (-0.004, 0.004)]
		steps = [(xs[0], 3.0), *steps, (xs[-1], 3.0)]
		xs, tops = [x for x, _ in steps], [high for _, high in steps]
		columns = len(xs) - 1
	for side in (-1, 1):
		points, lies, faces = [], [], []
		for x, high in zip(xs, tops):
			for z, y in ((-1.0, 0.98), (0.2, 0.9), (high, 0.8)):
				points.append((x, side * y, z))
				lies.append((x + 10, z + 1, 0))
		for k in range(columns):
			for row in range(2):
				a = k * 3 + row
				faces.append((a, a + 3, a + 4, a + 1) if side < 0 else (a + 1, a + 4, a + 3, a))
		made.add(Shape(points, faces, lies), stone)
	points, lies = [], []
	for x, high in zip(xs, tops):
		for y in (-0.8, 0, 0.8):
			points.append((x, y, high))
			lies.append((x, y, 0))
	made.add(Shape(points, [(k * 3 + row, k * 3 + 3 + row, k * 3 + 4 + row, k * 3 + 1 + row) for k in range(columns) for row in range(2)], lies), Paint('stone', size=0.7, over={'moss': 0.4}))
	for x in (-3, 3):
		made.add(Shape([(x, -0.98, -1), (x, 0.98, -1), (x, 0.8, 3.0), (x, -0.8, 3.0)], [(0, 1, 2, 3) if x > 0 else (3, 2, 1, 0)], [(0, 0, 0), (2, 0, 0), (2, 4, 0), (0, 4, 0)]), stone)
	cap = Paint('stone', base='#97938a', size=0.6, cracks=0.6, over={'moss': 0.3, 'lichen': 0.5})
	for k in range(6):
		x = -2.5 + k
		if min(top_at(x - 0.4), top_at(x), top_at(x + 0.4)) < 2.8:
			continue
		made.add(hewn(1.02, 1.95, 0.24, 0.05).turn(0, r.uniform(-1, 1), 0).move(x, 0, 2.95), cap, r.choice((None, '#e8e4d8')))
		if k % 2 == 0:
			made.add(hewn(0.85, 0.5, 0.72, 0.07).move(x, -0.62, 3.15), cap)
		made.add(hewn(1.0, 0.24, 0.32, 0.05).move(x, 0.82, 3.15), cap)
	for x in (-2.0, 2.0):
		made.add(walled(0.8, 0.7, 1.5).move(x, 1.0, 0), stone)
		made.add(walled(0.66, 0.5, 0.8).move(x, 0.95, 1.5), stone)
		for z, deep in ((1.46, 0.8), (2.26, 0.6)):
			made.add(hewn(0.9 if deep > 0.7 else 0.76, deep, 0.13, 0.04).move(x, 0.98, z), cap)
	if broken:
		for k in range(9):
			x = -1.5 + 0.42 * k
			made.add(hewn(0.52, 0.7, 0.36, 0.05).turn(r.uniform(-8, 8), r.uniform(-9, 9), r.uniform(-12, 12)).move(x, r.choice((-0.35, 0.3)), top_at(x) - 0.04), cap)
		for k in range(18):
			x, y = r.uniform(-1.3, 1.9), r.choice((-1, 1)) * r.uniform(0.2, 1.9)
			made.add(hewn(r.uniform(0.5, 0.85), r.uniform(0.4, 0.6), 0.4, 0.06).turn(r.uniform(-35, 35), r.uniform(-35, 35), r.uniform(0, 180)).move(x, y, r.uniform(-0.1, 0.35)), cap)
		for k in range(6):
			made.add(rock((0.35, 0.3, 0.22), 90 + k, triangles=70).move(r.uniform(-1.5, 2), r.uniform(-1.9, 1.9), 0), SEA_STONE)
	return made


def harbor_gate(name):
	"""An arch 4.4 wide between two towers. Nodes `gate left`, `gate right` turn on their hinges: clip `open`"""
	made = Thing(name, reach=1.0, picture=1024)
	stone = Paint('masonry', wide=0.8, high=0.42, gap=0.028, over={'weed': 0.4, 'moss': 0.25, 'lichen': 0.35})
	cap = Paint('stone', base='#97938a', size=0.6, cracks=0.6, over={'moss': 0.3, 'lichen': 0.4})
	for side in (-1, 1):
		tower = turned([(1.55, 0), (1.42, 0.6), (1.3, 4.6), (1.5, 5.0), (1.5, 5.7)], 12, seam=True)
		made.add(tower.move(side * 3.45, 0, 0), stone)
		made.add(turned([(1.5, 5.7), (1.15, 5.72), (1.1, 5.3), (0.05, 5.3)], 12).move(side * 3.45, 0, 0), cap)
		for k in range(6):
			angle = TAU * k / 6 + 0.2
			made.add(hewn(0.62, 0.42, 0.55, 0.06).turn(0, 0, math.degrees(angle) + 90).move(side * 3.45 + math.cos(angle) * 1.3, math.sin(angle) * 1.3, 5.68), cap)
		window(made, side * 3.45, -1.36, 2.6, 0.35, 0.8)
		window(made, -side * 3.45, -1.36, 3.0, 0.35, 0.7, turn=180)
		back = Thing(name)
		door(back, -side * 3.45, -1.44, 0.05, 0.8, 1.7, OAK, '#8fc0bd', OAK)
		for part in back.parts:
			made.add(part['shape'].turn(0, 0, 180), part['paint'], part['tint'])
		made.add(turned([(0.09, 0), (0.05, 0.25), (0.2, 0.5), (0.24, 0.72), (0.0, 0.62)], 8).move(side * 3.45, 0, 5.32), BRASS)
	arch = []
	for k in range(11):
		angle = math.pi * k / 10
		x, z = math.cos(angle) * 2.35, 2.55 + math.sin(angle) * 1.55
		block = hewn(0.62, 1.5, 0.66, 0.05).move(0, 0, -0.33).turn(0, 90 - math.degrees(angle), 0)
		arch.append(block.move(x, 0, z))
	made.add(arch, cap)
	made.add(walled(4.6, 1.3, 0.9).move(0, 0, 4.3), stone)
	made.add(hewn(4.9, 1.6, 0.2, 0.05).move(0, 0, 5.15), cap)
	crown = [(-0.75, 0), (-0.6, 0.62), (-0.3, 0.3), (0, 0.8), (0.3, 0.3), (0.6, 0.62), (0.75, 0)]
	for y in (-0.75, 0.75):
		made.add(flat(crown, 0.14, 0.03).move(0, y, 4.36), BRASS)
	for side, node in ((-1, 'gate left'), (1, 'gate right')):
		made.node(node, (side * 2.1, 0.2, 0))
		for k in range(6):
			x = side * (0.2 + k * 0.34)
			high = 2.5 + 1.5 * math.sqrt(max(0, 1 - (x / 2.2) ** 2))
			made.add(beam((x, 0.2, 0.06), (x, 0.2, high), 0.33, 0.13), SEA_WOOD(base='#7a5a40'), node=node)
		for z in (0.6, 1.7, 2.6):
			made.add(beam((side * 0.08, 0.1, z), (side * 2.08, 0.1, z), 0.06, 0.16), IRON, node=node)
			for k in range(6):
				made.add(ball(0.045, 1).move(side * (0.2 + k * 0.34), 0.06, z), IRON, node=node)
		made.add(hoop(0.13, 0.025, (side * 0.32, 0.04, 1.3), 5, 10, tilt=(90, 0, 0)), IRON, node=node)
		made.add(beam((side * 0.15, 0.31, 0.45), (side * 2.0, 0.31, 2.5), 0.2, 0.09), OAK, node=node)
		for z in (0.45, 1.5, 2.55):
			made.add(beam((side * 0.08, 0.31, z), (side * 2.08, 0.31, z), 0.2, 0.09), OAK, node=node)
	made.clip('open', gate__left=[(0, (0, 0, 0)), (0.5, (0, 0, 8)), (2.6, (0, 0, 96)), (3.0, (0, 0, 92))], gate__right=[(0, (0, 0, 0)), (0.5, (0, 0, -8)), (2.6, (0, 0, -96)), (3.0, (0, 0, -92))])
	return made


# ------------------------------------------------------------------ trees and grass by the sea


def wind_pine(name):
	"""A pine the sea wind has bent: flat clouds of needles all to one side (+x)"""
	kind = int(name[-1])
	high = (4.6, 5.6, 3.4)[kind - 1]
	made = Thing(name, reach=0.7, sway={'leaves': (0.35, 0.8, high)})
	r = made.r
	bark = Paint('bark', base='#80543c', dark='#3d2822', pale='#b98660', size=0.16, over={'lichen': 0.2})
	lean = 0.36 + 0.1 * kind
	path = curve([(0, 0, -0.05), (-0.12, 0.05, high * 0.22), (high * lean * 0.35, -0.05, high * 0.52), (high * lean * 0.8, 0.1, high * 0.76), (high * lean * 1.25, 0, high * 0.9)], 3)
	parts = [tube(path, [high * 0.062, high * 0.05, high * 0.042, high * 0.03, high * 0.012], 9, ridges=0.08)]
	for k in range(5):
		angle = TAU * k / 5 + 0.3
		parts.append(tube(curve([(0, 0, high * 0.10), (math.cos(angle) * 0.3, math.sin(angle) * 0.3, 0.08), (math.cos(angle) * 0.75, math.sin(angle) * 0.75, -0.07)], 3), [high * 0.03, 0.09, 0.03], 6))
	pads = []
	for k, t in enumerate((0.5, 0.62, 0.74, 0.86, 1.0) if kind < 3 else (0.55, 0.75, 1.0)):
		at = path[min(int(t * (len(path) - 1)), len(path) - 1)]
		angle = k * 2.3 + kind
		reach = (1.0 - 0.55 * (t - 0.5) * 2 * 0.6) * high * 0.24
		end = vec(at[0] + math.cos(angle) * reach * 0.6 + reach * 0.75, at[1] + math.sin(angle) * reach, at[2] + high * 0.07)
		if t == 1.0:
			end = vec(at[0], at[1], at[2] + 0.05)
		parts.append(tube(curve([at, (vec(*at) + end) / 2 - vec(0, 0, 0.08), end], 3), [high * 0.02, high * 0.015, high * 0.008], 6))
		pads.append((end, high * r.uniform(0.21, 0.27)))
	made.add(melded(parts, 0.05, 900, smooth=2), bark)
	for at, wide in pads:
		pad(made, r, at + vec(0, 0, 0.12), wide, wide * 0.55, 'pine', 'pine_shade', count=22, size=wide * 0.8)
	return made


def sea_grass(name):
	made = Thing(name, sway={'leaves': (0.4, 0.05, 1.0)})
	r = made.r
	many = 9 if name.endswith('1') else 5
	for k in range(many):
		angle, far = k * 2.4, 0.3 * math.sqrt(k)
		tuft(made, r, (math.cos(angle) * far, math.sin(angle) * far, -0.03), 5, r.uniform(0.7, 1.1), 0.5, 'sedge', lean=0.45, droop=0.5)
	return made


THINGS = {
	'wreck_bow': wreck_bow, 'wreck_ribs': wreck_ribs, 'wreck_stern': wreck_stern, 'wreck_mast': wreck_mast,
	'rowboat': rowboat, 'rowboat_broken': rowboat_broken,
	'dock_straight': dock_straight, 'dock_worn': dock_worn, 'dock_end': dock_end, 'dock_corner': dock_corner, 'dock_stairs': dock_stairs,
	'mooring_post_1': mooring_post, 'mooring_post_2': mooring_post,
	'net_rack': net_rack, 'crab_pots_1': crab_pots, 'crab_pots_2': crab_pots, 'barrel_1': barrel_1, 'barrels': barrels, 'crate_1': crate_1, 'crates': crates,
	'rope_coil': rope_coil, 'buoy': buoy, 'powder_raft': powder_raft, 'fish_rack': fish_rack,
	'shell_1': shell_1, 'shell_2': shell_2, 'shell_3': shell_3, 'coral_1': coral, 'coral_2': coral, 'coral_3': coral, 'kelp_1': kelp, 'kelp_2': kelp,
	'driftwood_1': driftwood, 'driftwood_2': driftwood, 'driftwood_3': driftwood, 'whale_ribs': whale_ribs, 'whale_skull': whale_skull,
	'sea_arch': sea_arch, 'sea_stack_1': sea_stack, 'sea_stack_2': sea_stack, 'sea_stack_3': sea_stack,
	'old_king_1': old_king, 'old_king_2': old_king, 'old_king_3': old_king,
	'causeway_1': causeway, 'causeway_2': causeway, 'causeway_broken': causeway, 'causeway_sunk': causeway,
	'lighthouse': lighthouse, 'fisher_house_1': fisher_house_1, 'fisher_house_2': fisher_house_2, 'fisher_house_3': fisher_house_3, 'net_loft': net_loft,
	'lamp_post': lamp_post, 'harbor_wall': harbor_wall, 'harbor_wall_broken': harbor_wall, 'harbor_gate': harbor_gate,
	'wind_pine_1': wind_pine, 'wind_pine_2': wind_pine, 'wind_pine_3': wind_pine, 'sea_grass_1': sea_grass, 'sea_grass_2': sea_grass,
}
