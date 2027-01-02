"""
Things that stand about in their hundreds, painted on one picture many share: the makers are as in `art/scenery` (`kit.Thing`), but all of a family are
laid out together on `<family>.webp` (and what shines of it on `<family>_shine.webp`), files beside the models, which each of them names
(`lite/scenery/beside.ts`): the client loads it once, and what does not shine is drawn in one go
"""
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
SCENERY = os.path.join(HERE, '..', 'scenery')
os.environ.setdefault('SCENERY_OUT', os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'models', 'centuries')))
if SCENERY not in sys.path:
	sys.path.insert(0, SCENERY)

import close as surfaces  # noqa: E402
import kit  # noqa: E402
import paints  # noqa: E402
from glb import File  # noqa: E402

# how deep they go into the ground, which is not flat
FOOT = -0.35
# (from one to the next, while they are painted)
APART = 14.0
DRAFT = bool(os.environ.get('LAND_DRAFT'))


class Stuff(paints.Paint):
	"""A paint of ours: `glows` says it has something in it that shines"""

	GLOWS = set()

	def __call__(self, **more):
		made = super().__call__(**more)
		return Stuff(made.kind, made.over, made.wear, **made.numbers)

	@property
	def shines(self):
		return self.kind in self.GLOWS


def stuff(glows=False, surface=None):
	"""A function of a brush, made a kind of paint"""

	def keep(paint):
		paints.KINDS[paint.__name__] = paint
		if glows:
			Stuff.GLOWS.add(paint.__name__)
		if surface:
			surfaces.PLAIN[paint.__name__] = surface
		return lambda over=None, wear=1.0, **numbers: Stuff(paint.__name__, over, wear, **numbers)

	return keep


def seen_only(parts):
	"""Without the faces that lie inside another of the parts that are `solid`, or under the ground"""
	trees = [(part, BVHTree.FromPolygons(part['shape'].points.tolist(), part['shape'].faces)) for part in parts if part.get('solid')]
	boxes = [(part['shape'].points.min(0), part['shape'].points.max(0)) for part, _ in trees]
	ways = [Vector(way).normalized() for way in ((0.31, 0.2, 0.93), (-0.72, 0.41, 0.35), (0.25, -0.86, 0.31))]

	def inside(tree, spot):
		votes = 0
		for way in ways:
			hits, at = 0, Vector(spot)
			while hits < 40:
				found = tree.ray_cast(at, way)
				if found[0] is None:
					break
				hits += 1
				at = found[0] + way * 1e-4
			votes += hits % 2
		return votes >= 2

	for part in parts:
		shape = part['shape'].copy()
		kept = []
		for face in shape.faces:
			corners = shape.points[list(face)]
			if corners[:, 2].max() < FOOT + 0.06:
				continue
			spots = [corners.mean(0), *(corners * 0.96 + corners.mean(0) * 0.04)]
			if not any(
				other is not part and (corners.min(0) >= low - 1e-6).all() and (corners.max(0) <= high + 1e-6).all() and all(inside(tree, spot) for spot in spots)
				for (other, tree), (low, high) in zip(trees, boxes)
			):
				kept.append(face)
		shape.faces = kept
		part['shape'] = shape
	return [part for part in parts if part['shape'].faces]


class Family(kit.Thing):
	def __init__(self, name, side, reach=0.8, shine=0.3, least=0.42):
		super().__init__(name, picture=side // 4 if DRAFT else side, foot=FOOT, reach=reach, shine=shine, close=True)
		self.nodes, self.members, self.least = {}, [], least

	def take(self, thing, burns):
		"""`burns`: drawn whole in the one material that shines, so that cracks in its rock cost no draw of their own"""
		count = len(self.members)
		place = (count % 4 * APART, count // 4 * APART, 0.0)
		self.nodes[thing.name] = (None, place)
		self.members.append(thing.name)
		for part in seen_only(thing.parts):
			self.parts.append({**part, 'shape': part['shape'].move(*place), 'node': thing.name, 'material': 'lit' if burns else None})

	def finish(self):
		start = time.time()
		scene = kit._scene()
		thing, classes, shown = self._object()
		kit._unwrap(thing, self.picture, [part['fine'] for part in self.parts])
		glows = any(kind == 'lit' for kind in classes)
		# (the ground they stand on is at 0, however deep they go: dark at the foot one sees)
		baked = kit._bake(scene, thing, shown, self.picture, 0.0, False, glows)
		# (no shade deeper than `least`: what the camera sees of a wall is mostly its shaded side)
		light = baked['colour'] @ np.array((0.3, 0.59, 0.11), 'f4')
		lift = np.clip(self.least - light, 0, None) * 0.7
		baked['colour'] = np.clip(baked['colour'] + lift[..., None] * np.array((0.97, 1.0, 1.12), 'f4'), 0, 1)
		os.makedirs(kit.OUT, exist_ok=True)
		names = {'paint': f'{self.name}.webp', 'shine': f'{self.name}_shine.webp'}
		for name, colour in (('paint', baked['colour']), *((('shine', baked['glow'][::2, ::2]),) if glows else ())):
			with open(os.path.join(kit.OUT, names[name]), 'wb') as file:
				file.write(kit._webp(names[name], colour, quality=84))
		pieces = self._pieces(thing, classes)
		about = {'paint': dict(picture='paint'), 'lit': dict(picture='paint', emissive=self.shine, shine='shine')}
		for member in self.members:
			own = [(home, kind, {**piece, 'points': piece['points'] - np.array(self.nodes[home][1])}) for home, kind, piece in pieces if home == member]
			kinds = {kind for _, kind, _ in own}
			pictures = {name: names[name] for name in (('paint', 'shine') if 'lit' in kinds else ('paint',))}
			path = os.path.join(kit.OUT, member + '.glb')
			File().write(path, member, own, {kind: about[kind] for kind in about if kind in kinds}, pictures, {member: (None, (0, 0, 0))}, [], False, {'names': surfaces.NAMES, 'per': surfaces.PER})
			points = np.concatenate([piece['points'] for _, _, piece in own])
			low, high = points.min(0), points.max(0)
			size = f'x {low[0]:.2f} to {high[0]:.2f}, y {low[1]:.2f} to {high[1]:.2f}, {high[2]:.2f} high'
			print(f'LAND {member}: {size}, {sum(len(piece["faces"]) for _, _, piece in own)} triangles, {len(kinds)} materials, {os.path.getsize(path) // 1024} KB', flush=True)
		print(f'LAND {self.name}: picture {self.picture}, {time.time() - start:.0f} s', flush=True)
