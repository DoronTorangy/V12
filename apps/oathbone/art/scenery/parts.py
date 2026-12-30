"""What several themes put together their things from: barrels, crates, lamps, chains, houses, figures of stone"""
import math
import os
import random

import bpy
import numpy as np

from paints import Paint
from shapes import TAU, Shape, ball, beam, hewn, hoop, melded, tube, turned, vec, wound

SEA_WOOD = Paint('wood', base='#8a6647', dark='#46332a', pale='#bd9a70', grey=0.55, over={'salt': 0.3})
WET_WOOD = Paint('wood', base='#6d5140', dark='#33272a', pale='#9c7c5c', grey=0.35, over={'weed': 0.7, 'salt': 0.35})
OAK = Paint('wood', base='#8f6440', dark='#4b3022', pale='#c79a63')
DARK_OAK = Paint('wood', base='#5f4231', dark='#2f211d', pale='#8f6a4a', wear=0.8)
OLD_WOOD = Paint('wood', base='#84654a', dark='#40302a', pale='#b89770', grey=0.7, cracks=1.0)
CHARRED = Paint('wood', base='#6b4a36', dark='#2b1f1c', pale='#94694a', burnt=0.62)
ROPE = Paint('rope')
IRON = Paint('iron', rust=0.55)
BLACK_IRON = Paint('iron', base='#44464f', dark='#24252d', pale='#7f8590', rust=0.25)
STEEL = Paint('iron', base='#8d95a3', dark='#4d5464', pale='#d3dbe4', rust=0.3)
BRASS = Paint('brass')
LAMP = Paint('lamp')
SEA_STONE = Paint('stone', base='#7d8286', dark='#444b57', pale='#b5b3a6', over={'lichen': 0.35})
RED, TEAL, WHITE, GOLD, INDIGO = '#b5472f', '#2f7f86', '#d8cfba', '#c8963c', '#4c4a8c'


def staves(profile, sides=14):
	"""A turned thing of upright boards: its grain up it"""
	made = turned(profile, sides, seam=True)
	made.lies = made.lies[:, [1, 0, 2]]
	return made


def barrel(high=1.05, radius=0.36, wood=SEA_WOOD, iron=IRON, lid=True):
	"""Its shapes with their paints, standing on the origin"""
	shares = ((0, 0.80), (0.2, 0.93), (0.5, 1.0), (0.8, 0.93), (1, 0.80))
	parts = [(staves([(radius * wide, high * at) for at, wide in shares]), wood)]
	inner = radius * 0.80
	if lid:
		for k in range(3):
			x = (k - 1) * inner * 0.62
			half = math.sqrt(inner**2 - (abs(x) + inner * 0.24) ** 2)
			parts.append((beam((x, -half, high - 0.05), (x, half, high - 0.05), inner * 0.6, 0.05), wood))
	else:
		parts.append((turned([(0.01, high * 0.72), (inner * 0.98, high * 0.72)], 12), Paint('plain', base='#2f3a44', size=0.2)))
	for share, wide in ((0.09, 0.865), (0.27, 0.968), (0.73, 0.968), (0.91, 0.865)):
		low, out = high * share, radius * wide
		parts.append((turned([(out, low - 0.028), (out + 0.018, low - 0.024), (out + 0.018, low + 0.024), (out, low + 0.028)], 14), iron))
	return parts


def crate(wide=0.8, deep=0.8, high=0.7, wood=SEA_WOOD, seed=0, lid=True):
	"""Boards on a frame, a diagonal across its sides"""
	r = random.Random(f'crate{seed}')
	parts = [hewn(wide * 0.94, deep * 0.94, high * 0.94, 0.01).move(0, 0, high * 0.03)]
	edge = 0.085
	for x in (-1, 1):
		for y in (-1, 1):
			parts.append(beam((x * (wide / 2 - edge / 2), y * (deep / 2 - edge / 2), 0), (x * (wide / 2 - edge / 2), y * (deep / 2 - edge / 2), high), edge, edge, chamfer=0.012))
	for z in (edge / 2, high - edge / 2):
		for side in (-1, 1):
			parts.append(beam((-wide / 2 + edge, side * (deep / 2 - edge / 2), z), (wide / 2 - edge, side * (deep / 2 - edge / 2), z), edge, edge, chamfer=0.012))
			parts.append(beam((side * (wide / 2 - edge / 2), -deep / 2 + edge, z), (side * (wide / 2 - edge / 2), deep / 2 - edge, z), edge, edge, chamfer=0.012))
	for side in (-1, 1):
		way = r.choice((-1, 1))
		parts.append(beam((-way * (wide / 2 - edge), side * (deep / 2 - 0.03), edge), (way * (wide / 2 - edge), side * (deep / 2 - 0.03), high - edge), edge, 0.03, roll=90))
		parts.append(beam((side * (wide / 2 - 0.03), -way * (deep / 2 - edge), edge), (side * (wide / 2 - 0.03), way * (deep / 2 - edge), high - edge), edge, 0.03, roll=90))
	if lid:
		boards = 4
		for k in range(boards):
			y = (k + 0.5) / boards * deep - deep / 2
			parts.append(beam((-wide / 2 - 0.02, y, high + 0.012), (wide / 2 + 0.02, y, high + 0.012 + r.uniform(-0.008, 0.008)), deep / boards * 0.94, 0.03))
	return [(part, wood) for part in parts]


def set_down(thing, parts, at=(0, 0, 0), turn=(0, 0, 0), tint=None, node=None, about=0.0):
	"""Shapes with their paints put into a thing, turned about a point `about` metres up"""
	for shape, paint in parts:
		thing.add(shape.move(0, 0, -about).turn(*turn).move(0, 0, about).move(*at), paint, tint, node=node)


def chain(start, end, sag=0.0, link=0.11, thick=0.018):
	"""Links of a chain hanging from one place to another"""
	start, end = vec(*start), vec(*end)
	long = float(np.linalg.norm(end - start)) + sag * 1.5
	count = max(2, round(long / (link * 0.78)))
	spots = [start + (end - start) * t - vec(0, 0, sag * 4 * t * (1 - t)) for t in np.linspace(0, 1, count + 1)]
	links = []
	for k, (a, b) in enumerate(zip(spots[:-1], spots[1:])):
		way = (b - a) / np.linalg.norm(b - a)
		side = vec(0, 0, 1) if abs(way[2]) < 0.8 else vec(1, 0, 0)
		if k % 2:
			side = np.cross(way, side)
		side = side - way * side.dot(way)
		side = side / np.linalg.norm(side)
		middle, half, wide = (a + b) / 2, link * 0.5, link * 0.3
		ring = [middle + way * math.cos(angle) * half + side * math.sin(angle) * wide for angle in np.linspace(0, TAU, 7)[:-1]]
		links.append(tube(ring, thick, 4, closed=True))
	return links


def lantern(high=0.42, radius=0.13, iron=BLACK_IRON, sides=6):
	"""A lamp hanging from the origin: a hood, a cage, and the light in it"""
	top = -0.12
	parts = [
		(hoop(0.045, 0.011, (0, 0, -0.03), 4, 8, tilt=(90, 0, 0)), iron),
		(turned([(0.02, top + 0.06), (radius * 0.5, top + 0.03), (radius * 1.3, top - 0.05), (radius * 1.22, top - 0.075), (radius * 0.6, top - 0.07)][::-1], sides), iron),
		(turned([(radius * 0.78, top - high + 0.03), (radius * 0.86, top - high * 0.5), (radius * 0.78, top - 0.07)], sides), LAMP),
		(turned([(0.03, top - high - 0.06), (radius * 1.05, top - high), (radius * 1.05, top - high + 0.04), (radius * 0.7, top - high + 0.045)], sides), iron),
	]
	for k in range(sides):
		angle = TAU * k / sides
		x, y = math.cos(angle) * radius * 0.98, math.sin(angle) * radius * 0.98
		parts.append((beam((x, y, top - high + 0.03), (x, y, top - 0.06), 0.018, 0.018), iron))
	return parts


# ------------------------------------------------------------------ houses


def roof_side(wide, long, thick, sag=0.12, ragged=0.10, seed=0, steps=5):
	"""One side of a roof, its ridge along x at the origin, falling away along -y: a thick skin that sags, ragged at its foot"""
	r = random.Random(f'roof{seed}')
	columns = steps + 1
	foot = [r.uniform(-ragged, ragged) for _ in range(columns)]
	points, lies = [], []
	for layer in (0, 1):
		for row in range(4):
			for k in range(columns):
				u, v = k / steps, row / 3
				x = (u - 0.5) * wide * (1 + 0.03 * v)
				y = -(long + (foot[k] if row == 3 else 0)) * v
				z = -sag * math.sin(math.pi * u) * (1 - v * 0.6) - sag * 0.6 * math.sin(math.pi * v) - (thick if layer else 0)
				points.append((x, y, z))
				lies.append((u * wide, v * long, -layer * thick))
	size = columns * 4
	faces = []
	for layer in (0, 1):
		for row in range(3):
			for k in range(steps):
				a = layer * size + row * columns + k
				faces.append((a, a + 1, a + columns + 1, a + columns))
	rim = [k for k in range(columns)] + [row * columns + steps for row in range(1, 4)] + [3 * columns + k for k in range(steps - 1, -1, -1)] + [row * columns for row in range(2, 0, -1)]
	for a, b in zip(rim, rim[1:] + rim[:1]):
		faces.append((a, b, b + size, a + size))
	return wound(Shape(points, faces, lies, sharp=50))


def house(thing, wide, deep, wall, rise, walls, roof, timber, thick=0.16, eaves=0.35, gable_eaves=0.3, base=None, base_high=0.35, posts=True, at=0.0, seed=0, sag=0.10):
	"""
	A house along x: its walls between timbers on a foot of stone, gables at its ends, a roof on it. `wall` how high its walls, `rise` how
	much higher its ridge
	"""
	top = at + wall
	ridge = top + rise
	half_x, half_y = wide / 2, deep / 2
	low = at + (base_high if base else 0)
	body = []
	corners = [(-half_x, -half_y), (half_x, -half_y), (half_x, half_y), (-half_x, half_y)]
	run = 0.0
	for k in range(4):
		(ax, ay), (bx, by) = corners[k], corners[(k + 1) % 4]
		long = math.hypot(bx - ax, by - ay)
		points = [(ax, ay, low), (bx, by, low), (bx, by, top), (ax, ay, top)]
		lies = [(run, 0, 0), (run + long, 0, 0), (run + long, top - low, 0), (run, top - low, 0)]
		faces = [(0, 1, 2, 3)]
		if k % 2:
			points.append((ax, 0, ridge - 0.05))
			lies.append((run + long / 2, ridge - low, 0))
			faces = [(0, 1, 2, 4, 3)]
		body.append(Shape(points, faces, lies))
		run += long + 0.7
	thing.add(body, walls)
	if base:
		thing.add(foundation(wide + 0.16, deep + 0.16, base_high + 0.02).move(0, 0, at), base)
	if posts:
		size = 0.17
		for x in (-1, 1):
			for y in (-1, 1):
				thing.add(beam((x * half_x, y * half_y, low), (x * half_x, y * half_y, top), size, size, chamfer=0.02), timber)
			thing.add(beam((x * (half_x + 0.02), -half_y, top), (x * (half_x + 0.02), half_y, top), size, size, chamfer=0.02), timber)
			thing.add(beam((x * (half_x + 0.03), 0, top), (x * (half_x + 0.03), 0, ridge - 0.1), 0.13, 0.13), timber)
			for y in (-1, 1):
				thing.add(beam((x * (half_x + 0.03), y * half_y * 0.55, top), (x * (half_x + 0.03), 0, top + rise * 0.62), 0.1, 0.1), timber)
		for y in (-1, 1):
			thing.add(beam((-half_x, y * (half_y + 0.02), top - 0.05), (half_x, y * (half_y + 0.02), top - 0.05), size, size, chamfer=0.02), timber)
			middle = round(wide / 1.5)
			for k in range(1, middle):
				x = -half_x + wide * k / middle
				thing.add(beam((x, y * (half_y + 0.015), low), (x, y * (half_y + 0.015), top - 0.1), 0.12, 0.09), timber)
	pitch = math.atan2(rise, half_y)
	long = math.hypot(rise, half_y) + eaves
	for side in (0, 180):
		slope = roof_side(wide + gable_eaves * 2, long, thick, sag=sag, seed=f'{seed}{side}')
		thing.add(slope.turn(math.degrees(pitch)).move(0, 0, ridge + thick * 0.7).turn(0, 0, side), roof)
	return ridge


def foundation(wide, deep, high):
	"""A foot of stones laid round a house: bricks lie round it unrolled"""
	corners = [(-wide / 2, -deep / 2), (wide / 2, -deep / 2), (wide / 2, deep / 2), (-wide / 2, deep / 2)]
	points, lies, faces, run = [], [], [], 0.0
	for k in range(4):
		(ax, ay), (bx, by) = corners[k], corners[(k + 1) % 4]
		long = math.hypot(bx - ax, by - ay)
		first = len(points)
		points += [(ax * 1.03, ay * 1.03, 0), (bx * 1.03, by * 1.03, 0), (bx, by, high), (ax, ay, high)]
		lies += [(run, 0, 0), (run + long, 0, 0), (run + long, high, 0), (run, high, 0)]
		faces.append((first, first + 1, first + 2, first + 3))
		run += long
	first = len(points)
	points += [(x, y, high) for x, y in corners]
	lies += [(x + 20, y, 0) for x, y in corners]
	faces.append((first, first + 1, first + 2, first + 3))
	return Shape(points, faces, lies)


def walled(wide, deep, high):
	"""A block of laid stones or bricks standing on the origin, its courses going round it"""
	return foundation(wide / 1.03, deep / 1.03, high)


def door(thing, x, y, z, wide=0.85, high=1.75, paint=OAK, tint=None, timber=OAK, iron=BLACK_IRON, turn=0):
	"""A door of boards in its frame, on a wall that faces -y (turned about z first)"""
	parts = [(beam((x - wide / 2 + wide * (k + 0.5) / 4, 0, 0), (x - wide / 2 + wide * (k + 0.5) / 4, 0, high), wide / 4 * 0.97, 0.06), paint, tint) for k in range(4)]
	for side in (-1, 1):
		parts.append((beam((x + side * (wide / 2 + 0.06), -0.02, 0), (x + side * (wide / 2 + 0.06), -0.02, high + 0.06), 0.14, 0.12, chamfer=0.015), timber, None))
	parts.append((beam((x - wide / 2 - 0.2, -0.03, high + 0.06), (x + wide / 2 + 0.2, -0.03, high + 0.06), 0.15, 0.15, chamfer=0.02), timber, None))
	for share in (0.2, 0.78):
		parts.append((beam((x - wide / 2 + 0.03, -0.045, high * share), (x + wide * 0.32, -0.045, high * share), 0.02, 0.07), iron, None))
	parts.append((hoop(0.055, 0.012, (x + wide * 0.32, -0.07, high * 0.5), 4, 8, tilt=(90, 0, 0)), iron, None))
	for shape, stuff, colour in parts:
		thing.add(shape.move(0, y, z).turn(0, 0, turn), stuff, colour)


def window(thing, x, y, z, wide=0.6, high=0.6, shutters=None, timber=OAK, light=LAMP, turn=0):
	"""A lit window with bars and shutters, on a wall that faces -y"""
	parts = [(hewn(wide, 0.05, high, 0.005).move(x, 0, 0), light, None)]
	for side in (-1, 1):
		parts.append((beam((x + side * wide / 2, -0.03, -0.05), (x + side * wide / 2, -0.03, high + 0.05), 0.08, 0.09), timber, None))
		if shutters:
			parts.append((beam((x + side * (wide / 2 + 0.2), -0.06, 0.0), (x + side * (wide / 2 + 0.2), -0.05, high), 0.3, 0.035), timber, shutters))
	parts.append((beam((x, -0.03, 0), (x, -0.03, high), 0.035, 0.04), timber, None))
	parts.append((beam((x - wide / 2, -0.03, high / 2), (x + wide / 2, -0.03, high / 2), 0.035, 0.04), timber, None))
	parts.append((beam((x - wide / 2 - 0.1, -0.05, high + 0.05), (x + wide / 2 + 0.1, -0.05, high + 0.05), 0.12, 0.09), timber, None))
	parts.append((beam((x - wide / 2 - 0.12, -0.07, -0.05), (x + wide / 2 + 0.12, -0.07, -0.05), 0.16, 0.07), timber, None))
	for shape, stuff, colour in parts:
		thing.add(shape.move(0, y, z).turn(0, 0, turn), stuff, colour)


# ------------------------------------------------------------------ figures

FOLK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..', 'packages', 'folk', 'public', 'models', 'folk')


HEAD = ('head', 'neck', 'beard', 'jaw', 'hair')


def figure(unit, clip='Idle', at=0.0, high=6.0, voxel=0.03, triangles=3500, smooth=5, sharp=60, keep=None, without=None, head=None):
	"""
	One of the folk as a stone carver would leave it: its skin made one, its small things worn away. `high`: to the top of its head.
	`keep(points)`: which of it is kept. `without(bones, rest)`: which of it is left out, by the bone that moves each point most and where it
	was at rest. `head`: (voxel, triangles, smooth) of its head, cut finer than the rest. Gives its shapes, and where its bones are
	"""
	before = set(bpy.data.objects)
	bpy.ops.import_scene.gltf(filepath=os.path.join(FOLK, unit + '.glb'))
	new = [each for each in bpy.data.objects if each not in before]
	_pose(next((each for each in new if each.type == 'ARMATURE'), None), clip, at)
	graph = bpy.context.evaluated_depsgraph_get()
	graph.update()
	points, rest, bones, faces = [], [], [], []
	for each in new:
		if each.type != 'MESH' or each.name.startswith('Icosphere'):
			continue
		names = [group.name for group in each.vertex_groups]
		first = len(points)
		for vertex in each.data.vertices:
			most = max(vertex.groups, key=lambda group: group.weight, default=None)
			bones.append(names[most.group] if most else '')
			rest.append((each.matrix_world @ vertex.co)[:])
		made = each.evaluated_get(graph)
		mesh = made.to_mesh()
		points += [(made.matrix_world @ vertex.co)[:] for vertex in mesh.vertices]
		faces += [tuple(index + first for index in face.vertices) for face in mesh.polygons]
	for each in new:
		bpy.data.objects.remove(each, do_unlink=True)
	points, rest, bones = np.array(points), np.array(rest), np.array(bones)
	of_head = np.array([bone.startswith(HEAD) for bone in bones])
	low = points[:, 2].min()
	points = (points - (0, 0, low)) * high / (points[of_head, 2].max() - low)
	kept = np.ones(len(points), bool) if keep is None else keep(points)
	if without is not None:
		kept &= ~without(bones, rest)
	places = {bone: points[bones == bone].mean(0) for bone in set(bones)}
	if head is None:
		return [melded([_part_of(points, faces, kept)], voxel, triangles, smooth=smooth, sharp=sharp)], places
	fine, many, soft = head
	# (what fills the skull: a face is a skin with nothing behind it, and stone is not hollow)
	skull = points[of_head & np.array([not bone.startswith(('neck', 'beard')) for bone in bones])]
	middle, half = (skull.max(0) + skull.min(0)) / 2, (skull.max(0) - skull.min(0)) / 2
	fill = ball(tuple(half * (0.66, 0.60, 0.74)), 3).move(middle[0], middle[1] + half[1] * 0.16, middle[2] - half[2] * 0.06)
	near = points[:, 2] < points[of_head, 2].min() + (points[of_head, 2].max() - points[of_head, 2].min()) * 0.45
	made = [melded([_part_of(points, faces, kept & of_head), fill], fine, many, smooth=soft, sharp=sharp)]
	body = kept & (~of_head | near)
	if body.any():
		made.append(melded([_part_of(points, faces, body & ~np.char.startswith(bones.astype(str), 'beard'))], voxel, triangles, smooth=smooth, sharp=sharp))
	return made, places


def _pose(bones, clip, at):
	"""A figure's bones as they are at a share of one of its clips"""
	wanted = [action for action in bpy.data.actions if action.name.split('.')[0].lower().startswith(clip.lower())]
	if not bones or not wanted:
		return
	bones.animation_data_create()
	for track in bones.animation_data.nla_tracks:
		track.mute = True
	bones.animation_data.action = wanted[0]
	if wanted[0].slots:
		bones.animation_data.action_slot = wanted[0].slots[0]
	first, last = wanted[0].frame_range
	bpy.context.scene.frame_set(round(first + (last - first) * at))


def _part_of(points, faces, kept):
	"""The faces all of whose points are kept"""
	faces = [face for face in faces if all(kept[index] for index in face)]
	used = sorted({index for face in faces for index in face})
	again = {index: place for place, index in enumerate(used)}
	return Shape(points[used], [tuple(again[index] for index in face) for face in faces], lies=points[used])
