"""What grows on the ground of the moth woods: mushrooms with a light in them, ferns, flowers that open at night, lilies on still water"""
import math

from moth_stuffs import MOON_STONE, MOTH_WOOD, PLUM_IRON, SILK_ROPE, SINEW, TWIG, MothThing, blossom, lamp, limb
from paints import Paint
from plants import spray, tuft
from shapes import TAU, Shape, ball, beam, curve, hoop, tube, turned, vec

STALK = Paint('plain', base='#c9b4d6', dark='#7d6a9c', pale='#f2e6f4', size=0.3, grain=(1, 1, 5))
GILLS = Paint('gills', base='#e4c8ea', dark='#7a5a98')
GLOWS = {
	'moon': Paint('glowcap', base='#3f7ea8', light='#a4ffe4', dark='#2c4a86'),
	'dusk': Paint('glowcap', base='#6a52b8', light='#c8b0ff', dark='#3c3280'),
	'rose': Paint('glowcap', base='#a8508e', light='#ffb4d8', dark='#5f2f72'),
}


def mushroom(thing, at, high, wide, paint, lean=(0.0, 0.0), sides=14, turn=0.0, flat=0.55, node=None, steps=3):
	"""A bent stalk under a round cap with gills below it; `steps`: how finely it is made (1 for the small)"""
	x, y, z = at
	top = (x + lean[0], y + lean[1], z + high - wide * flat * 0.7)
	stalk = wide * 0.24
	path = curve([(x, y, z - 0.03), (x + lean[0] * 0.15, y + lean[1] * 0.15, z + high * 0.4), top], steps)
	thing.add(tube(path, [stalk * 1.35, stalk * 0.85, stalk * 0.8, stalk * 0.95], 5 if steps == 1 else 8), STALK, node=node)
	tilt = (math.degrees(math.atan2(-lean[1], high)) * 0.8, math.degrees(math.atan2(lean[0], high)) * 0.8, turn)
	cap = turned(
		[
			(wide * 0.94, -0.03 * wide), (wide, 0.05 * wide), (wide * 0.95, 0.22 * wide), (wide * 0.72, 0.62 * flat * wide + 0.1 * wide),
			(wide * 0.36, flat * wide * 0.95 + 0.06 * wide), (0.01, flat * wide + 0.08 * wide),
		],
		sides,
	)
	thing.add(cap.rough(wide * 0.05, wide * 0.7, int(high * 100)).turn(*tilt).move(*top), paint, node=node)
	thing.add(
		turned([(stalk * 0.7, wide * 0.12), (wide * 0.55, wide * 0.06), (wide * 0.95, -0.03 * wide)][::-1], sides).turn(*tilt).move(*top), GILLS, node=node,
	)
	if steps == 1:
		return top
	ring = turned([(stalk * 0.9, 0.05 * wide), (stalk * 1.7, -0.04 * wide), (stalk * 1.6, -0.08 * wide), (stalk * 0.9, 0)], 8)
	thing.add(ring.move(x + lean[0] * 0.55, y + lean[1] * 0.55, z + (high - wide * flat) * 0.68), STALK, node=node)
	return top


def glow_mushroom(name):
	"""`_1` a ring of small ones (0.45), `_2` three of 1.2, `_3` a great one of 2.6 with its young. Point `light1` on `_3`"""
	kind = name[-1]
	made = MothThing(name, reach=0.3, dense=1.4 if kind != '3' else 1.1, sway={'leaves': (0.25, 0, 0.8)})
	r = made.r
	if kind == '1':
		for k in range(9):
			angle, far = k * 2.4, 0.17 * math.sqrt(k + 0.3)
			high = r.uniform(0.2, 0.46)
			c, s = math.cos(angle), math.sin(angle)
			mushroom(made, (c * far, s * far, 0), high, high * 0.36, GLOWS['moon' if k % 4 else 'dusk'], (c * 0.08, s * 0.08), 8, steps=1)
	elif kind == '2':
		for x, y, high, wide, paint in (
			(0, 0.05, 1.25, 0.46, 'dusk'), (-0.48, -0.18, 0.82, 0.33, 'dusk'), (0.45, -0.22, 0.60, 0.27, 'rose'), (0.15, -0.5, 0.32, 0.15, 'rose'),
			(-0.25, 0.42, 0.4, 0.17, 'dusk'),
		):
			mushroom(made, (x, y, 0), high, wide, GLOWS[paint], (x * 0.22, y * 0.2), 12)
	else:
		mushroom(made, (0, 0, 0), 2.6, 1.15, GLOWS['moon'], (0.22, -0.08), 20)
		for x, y, high, wide in (
			(-0.75, -0.25, 1.35, 0.5), (0.62, -0.62, 0.85, 0.36), (-0.35, -0.8, 0.5, 0.2), (0.8, 0.35, 0.6, 0.24), (-0.62, 0.55, 0.42, 0.18),
		):
			mushroom(made, (x, y, 0), high, wide, GLOWS['moon'], (x * 0.2, y * 0.2), 12)
		made.node('light1', (0.2, -0.1, 1.7))
	for k in range(4 if kind != '1' else 2):
		angle = r.uniform(0, TAU)
		far = {'1': 0.4, '2': 0.65, '3': 1.05}[kind]
		tuft(made, r, (math.cos(angle) * far, math.sin(angle) * far, 0), 4, 0.4 if kind != '3' else 0.6, 0.3, 'tuft', lean=0.5)
	return made


def mushroom_house(name):
	"""6 high, 5 across: somebody lives in it. A door, two windows, a crooked chimney, a lamp by the step. Points `light1`, `smoke1`"""
	made = MothThing(name, reach=0.9, picture=1024, sway={'leaves': (0.3, 0, 1.0)})
	r = made.r
	wall = Paint('plaster', base='#dccbdc', dark='#a48db4', under='#8a5f86', gone=0.15)
	body = turned([(1.62, -0.05), (1.52, 0.3), (1.30, 1.2), (1.18, 2.2), (1.24, 3.0), (1.42, 3.6)], 18, seam=True)
	made.add(body.rough(0.09, 0.8, 4), wall)
	cap = [(2.55, 3.22), (2.72, 3.36), (2.66, 3.75), (2.25, 4.55), (1.45, 5.25), (0.62, 5.62), (0.02, 5.72)]
	made.add(turned(cap, 24).rough(0.13, 1.3, 7), Paint('hood'))
	made.add(turned([(2.55, 3.22), (1.7, 3.40), (1.2, 3.52)], 24), GILLS(count=70.0))
	for z, radius, tint in ((0.42, 1.56, None), (2.95, 1.30, None)):
		made.add(hoop(radius, 0.06, (0, 0, z), 6, 20), SILK_ROPE)
	round_door(made, 0.0, -1.42)
	for x, y, z, turn in ((-1.08, -0.72, 1.75, -56), (1.05, -0.78, 1.95, 54)):
		round_window(made, (x, y, z), 0.32, turn)
	round_window(made, (0.0, -1.24, 2.62), 0.24, 0)
	chimney = curve([(0.95, 0.6, 4.6), (1.2, 0.65, 5.5), (1.05, 0.65, 6.0), (1.25, 0.62, 6.45)], 3)
	made.add(tube(chimney, [0.26, 0.22, 0.20, 0.22], 9, caps=(False, False)), MOON_STONE)
	made.add(hoop(0.23, 0.06, (1.25, 0.62, 6.42), 6, 10), PLUM_IRON)
	made.node('smoke1', (1.25, 0.62, 6.6))
	mushroom(made, (-1.75, 0.35, 0), 2.6, 0.95, Paint('hood', base='#a8508e', dark='#5f2f72', pale='#eab0d4', size=0.35), (-0.35, 0.1), 16)
	mushroom(made, (1.75, -0.35, 0), 1.2, 0.5, GLOWS['moon'], (0.18, -0.1), 12)
	mushroom(made, (2.05, 0.15, 0), 0.75, 0.32, GLOWS['moon'], (0.1, 0.1), 10)
	arm = limb([(0.72, -1.25, 1.95), (0.85, -1.75, 2.35), (0.95, -2.1, 2.2)], [0.08, 0.06, 0.03], 6, 2)
	made.add(arm, TWIG)
	made.node('light1', lamp(made, (0.95, -2.08, 2.2), 0.2, 'honey', 0.15))
	for k in range(3):
		stone = turned([(0.55 - 0.06 * k, 0), (0.54 - 0.06 * k, 0.12), (0.02, 0.15)], 10)
		made.add(stone.scale(1, 0.75, 1).move(0.12 * (k % 2), -1.85 - 0.62 * k, 0.05 - 0.05 * k), MOON_STONE)
	for k in range(9):
		angle = r.uniform(-0.2, math.pi + 0.2)
		tuft(made, r, (math.cos(angle) * 1.9, math.sin(angle) * 1.7, 0), 5, 0.7, 0.4, r.choice(('night_grass', 'night_fern', 'moon_fern')), lean=0.8)
	return made


def round_door(thing, x, y):
	boards = [(-0.3, 1.52), (-0.1, 1.68), (0.1, 1.68), (0.3, 1.52)]
	for k, (at, high) in enumerate(boards):
		thing.add(beam((x + at, y - 0.10, 0.18), (x + at, y - 0.02, high + 0.1), 0.195, 0.08), MOTH_WOOD, ('#e8b0c4', '#d89ab4')[k % 2])
	arch = [(x + math.cos(a) * 0.48, y - 0.14 + 0.03 * math.sin(a), 1.25 + math.sin(a) * 0.62) for a in [math.pi * k / 8 for k in range(9)]]
	thing.add(tube([(x + 0.5, y - 0.18, 0.1), *arch, (x - 0.5, y - 0.18, 0.1)], 0.085, 7), SINEW(coarse=0.5, mossy=0.2))
	for z in (0.55, 1.3):
		thing.add(beam((x - 0.38, y - 0.15, z), (x + 0.15, y - 0.15, z), 0.03, 0.07), PLUM_IRON)
	thing.add(ball(0.05, 1).move(x + 0.27, y - 0.16, 0.95), PLUM_IRON)


def round_window(thing, at, size, turn):
	"""A lit pane in a ring of wood, looking out along -y turned by `turn`"""
	pane = turned([(size, -0.02), (size * 0.98, 0.04), (0.01, 0.06)], 12).turn(90, 0, turn).move(*at)
	thing.add(pane, Paint('lamp', light='#ffca6a', edge='#d9803a'))
	thing.add(hoop(size * 1.05, 0.055, (0, 0, 0), 6, 14).turn(90, 0, turn).move(*at), MOTH_WOOD)
	c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
	for a, b in (((-size, 0), (size, 0)), ((0, -size), (0, size))):
		start = (at[0] + a[0] * c + 0.05 * s, at[1] + a[0] * s - 0.05 * c, at[2] + a[1])
		end = (at[0] + b[0] * c + 0.05 * s, at[1] + b[0] * s - 0.05 * c, at[2] + b[1])
		thing.add(tube([start, end], 0.022, 5), MOTH_WOOD)


# ------------------------------------------------------------------ leaves


def fern(name):
	"""`_1` violet, 1.3 high; `_2` teal, lower and wider: rings of fronds, the outer ones arch over, the inner ones stand"""
	one = name.endswith('1')
	made = MothThing(name, sway={'leaves': (0.35, 0.1, 1.3)})
	r = made.r
	tile = 'night_fern' if one else 'moon_fern'
	# (how many, how far they lean, how long, how far they bend down)
	rings = ((8, 0.95, 1.55, 0.62), (6, 0.45, 1.65, 0.45), (4, 0.15, 1.55, 0.3)) if one else ((9, 1.2, 1.55, 0.65), (7, 0.55, 1.35, 0.5))
	for ring, (count, lean, long, droop) in enumerate(rings):
		for k in range(count):
			angle = TAU * k / count + ring * 0.5 + r.uniform(-0.15, 0.15)
			c, s = math.cos(angle), math.sin(angle)
			size = r.uniform(0.85, 1.12)
			foot, way = (c * 0.06, s * 0.06, 0), (c * lean, s * lean, 1)
			spray(made, foot, way, long * size, 0.52 * size, tile, droop, fold=0.16, steps=5, soft=(c * 0.4, s * 0.4, 1))
	for k in range(2):
		angle = 1.0 + 2.6 * k
		line = [vec(math.cos(angle) * 0.1, math.sin(angle) * 0.1, 0), vec(math.cos(angle) * 0.2, math.sin(angle) * 0.2, 0.55)]
		line += [vec(
			math.cos(angle) * (0.2 + 0.10 - math.cos(a) * 0.10), math.sin(angle) * (0.2 + 0.10 - math.cos(a) * 0.10), 0.55 + math.sin(a) * 0.12,
		) for a in (0.8, 1.7, 2.7, 3.8, 4.8)]
		made.add(tube(line, [0.03, 0.028, 0.025, 0.02, 0.016, 0.012, 0.008], 5), TWIG(coarse=0.3, mossy=0.0))
	return made


def glow_plant(name):
	"""`_1` broad blades with light in their ribs, `_2` stalks of bells, `_3` night stars open on the ground; all about knee to hip high"""
	kind = name[-1]
	made = MothThing(name, reach=0.25, dense=1.4, sway={'leaves': (0.3, 0.05, 1.1)})
	r = made.r
	if kind == '1':
		for k in range(9):
			angle = TAU * k / 9 + r.uniform(-0.2, 0.2)
			c, s = math.cos(angle), math.sin(angle)
			spray(
				made, (c * 0.05, s * 0.05, 0), (c * (0.5 + 0.5 * (k % 2)), s * (0.5 + 0.5 * (k % 2)), 1), r.uniform(0.8, 1.15), 0.62, 'glow_leaf', 0.7, steps=4,
				soft=(c * 0.4, s * 0.4, 1),
			)
		for k in range(3):
			angle = TAU * k / 3 + 0.4
			bulb(made, (math.cos(angle) * 0.16, math.sin(angle) * 0.16, 0), r.uniform(0.75, 1.0), 0.13, 'moon', (math.cos(angle) * 0.2, math.sin(angle) * 0.2))
	elif kind == '2':
		tuft(made, r, (0, 0, 0), 8, 1.15, 0.72, 'glow_bell', lean=0.45, droop=0.5, steps=4)
		tuft(made, r, (0, 0, 0), 6, 0.6, 0.45, 'night_grass', lean=0.8)
	else:
		for k, (x, y, high, size) in enumerate((
			(0, 0, 0.42, 0.62), (-0.42, -0.2, 0.26, 0.48), (0.4, -0.25, 0.3, 0.5), (0.2, 0.42, 0.2, 0.42), (-0.3, 0.38, 0.32, 0.44),
		)):
			made.add(tube([(x * 0.8, y * 0.8, 0), (x, y, high)], [0.03, 0.02], 5), TWIG(coarse=0.3, mossy=0.0))
			blossom(made, (x, y, high), size, (x * 0.6, y * 0.6 - 0.25, 1), roll=k)
			for leaf in range(3):
				angle = TAU * leaf / 3 + k
				spray(made, (x * 0.9, y * 0.9, 0.02), (math.cos(angle), math.sin(angle), 0.5), 0.42, 0.24, 'briar_leaf', 0.6, steps=2)
	return made


def bulb(thing, at, high, size, light, lean=(0, 0)):
	"""A stalk with a lamp of its own growing at its top"""
	x, y, z = at
	top = (x + lean[0], y + lean[1], z + high)
	thing.add(tube(curve([(x, y, z), (x + lean[0] * 0.2, y + lean[1] * 0.2, z + high * 0.6), top], 2), [0.035, 0.025, 0.03], 5), TWIG(coarse=0.3, mossy=0.0))
	thing.add(
		turned([(size * 0.2, 0), (size, size * 0.6), (size * 0.85, size * 1.4), (size * 0.3, size * 2.0), (0.01, size * 2.2)], 9).move(*top), GLOWS[light],
	)


def lily_pad(size, notch=0.35, sides=15):
	"""A round leaf lying on water, a notch in it, its rim turned up"""
	points, lies, faces = [(0, 0, 0.02)], [(0, 0, 0)], []
	for ring, far in enumerate((0.55, 0.92, 1.0)):
		for k in range(sides + 1):
			angle = notch / 2 + (TAU - notch) * k / sides
			z = 0.015 + (0.07 * size if ring == 2 else 0) + 0.012 * math.sin(angle * 5) * far
			points.append((math.cos(angle) * far * size, math.sin(angle) * far * size, z))
			lies.append((far * size, 0.18 * math.sin(angle * 8), angle))
	columns = sides + 1
	for k in range(sides):
		faces.append((0, 1 + k, 2 + k))
		for ring in (0, 1):
			a = 1 + ring * columns + k
			faces.append((a, a + columns, a + columns + 1, a + 1))
	under = len(points)
	points += [(x, y, z - 0.03) for x, y, z in points]
	lies += list(lies)
	faces += [tuple(index + under for index in face[::-1]) for face in list(faces)]
	for k in range(sides):
		a = 1 + 2 * columns + k
		faces.append((a, a + under, a + under + 1, a + 1))
	return Shape(points, faces, lies, sharp=60)


def lilies(name):
	"""Leaves on still water, 2 to 3 across, its face at 0: `_1` with two blossoms alight, `_2` leaves and buds"""
	one = name.endswith('1')
	made = MothThing(name, reach=0.25, dense=1.3, stands=False, foot=-0.5, sway={'leaves': (0.1, 0.0, 0.8)})
	r = made.r
	leaf = Paint('leaf', base='#4a7c9a', dark='#34507e', pale='#92c8c0', veins=5.0)
	spots = (
		(0, 0, 0.72), (1.05, 0.25, 0.55), (-0.9, 0.5, 0.6), (0.35, -0.95, 0.5), (-0.65, -0.7, 0.42), (0.55, 1.0, 0.4),
	) if one else ((0, 0, 0.55), (0.85, -0.2, 0.45), (-0.6, 0.5, 0.38), (0.2, 0.75, 0.33))
	for k, (x, y, size) in enumerate(spots):
		made.add(lily_pad(size).turn(0, 0, r.uniform(0, 360)).move(x, y, 0.004 * k), leaf, ('#ffffff', '#e4d8ff', '#d8f4f0')[k % 3])
	for x, y, size in ((0.15, 0.05, 0.36), (-0.85, 0.42, 0.26)) if one else ():
		water_lily(made, (x, y, 0.06), size)
	for x, y, high in ((0.62, 0.55, 0.42), (-0.25, -0.55, 0.3)) if one else ((0.15, 0.1, 0.45), (0.6, 0.35, 0.32)):
		bulb(made, (x, y, -0.2), high + 0.2, 0.075, 'rose', (0.05, -0.03))
	return made


def water_lily(thing, at, size):
	"""Petals in three rings about a heart of light"""
	paint = Paint('plain', base='#e6b4dc', dark='#a868b8', pale='#ffeef8', size=0.2)
	for ring, (count, lift, long) in enumerate(((8, 18, 1.0), (7, 42, 0.85), (5, 64, 0.65))):
		for k in range(count):
			angle = 360 * k / count + ring * 22
			petal = ball((0.5, 0.21, 0.07), 1).move(0.5, 0, 0).scale(size * long).turn(0, -lift, angle)
			thing.add(petal.move(*at), paint, ('#ffffff', '#ffe8f6', '#ffd8ee')[ring])
	thing.add(ball((size * 0.24, size * 0.24, size * 0.30), 1).move(at[0], at[1], at[2] + size * 0.22), Paint('lamp', light='#ffd88a', edge='#f0a060'))


THINGS = {
	'glow_mushroom_1': glow_mushroom, 'glow_mushroom_2': glow_mushroom, 'glow_mushroom_3': glow_mushroom, 'mushroom_house': mushroom_house,
	'fern_1': fern, 'fern_2': fern, 'glow_plant_1': glow_plant, 'glow_plant_2': glow_plant, 'glow_plant_3': glow_plant,
	'lilies_1': lilies, 'lilies_2': lilies,
}
