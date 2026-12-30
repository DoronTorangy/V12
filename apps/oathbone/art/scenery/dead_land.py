"""
What stands in green land after the withering: the trees of the plain, of the coast and of the moth woods with the same trunks and boughs, place for
place, their leaves gone. They do not move in the wind. (`<tree>_dead`, for `src/look/scenery.json`)
"""
import math
import random

import numpy as np

import coast
import grass
import moth
from ruin_stuffs import *
from shapes import TAU, curve, tube, unit, vec

GREY_BARK = Grim('grim_wood', base='#6d645c', dark='#352f30', pale='#a39a8e', grey=1.0, cracks=1.4, drain=0.4, mould=0.25, foot=0.5, streak=0.4)


def bare(made, r, at, wide, count=7, tile='bare_spray', up=0.35):
	"""Where a cloud of leaves was: the twigs that carried it, some broken off"""
	branches = []
	for k in range(count):
		angle = TAU * k / count + r.uniform(-0.35, 0.35)
		if r.random() < 0.18:
			continue
		reach = wide * r.uniform(0.45, 0.95)
		way = vec(math.cos(angle), math.sin(angle), r.uniform(-0.1, up))
		start = vec(*at) - vec(0, 0, wide * 0.10)
		knee = start + way * reach * 0.5 + vec(r.uniform(-0.1, 0.1), r.uniform(-0.1, 0.1), wide * r.uniform(0.02, 0.12))
		end = start + way * reach + vec(0, 0, wide * r.uniform(-0.05, 0.22))
		branches.append(tube(curve([start, knee, end], 2), [wide * 0.030, wide * 0.024, wide * 0.016, wide * 0.010, wide * 0.004], 5))
		twig(made, knee, unit(end - knee) + vec(0, 0, 0.3), wide * r.uniform(0.35, 0.55), tile, roll=r.uniform(0, 3), droop=0.0)
		twig(made, end - (end - knee) * 0.3, unit(end - knee), wide * r.uniform(0.35, 0.5), tile, roll=r.uniform(0, 3), droop=0.0)
	made.add(branches, GREY_BARK)


def dead(module, maker, leafy, instead, skin):
	"""`maker` of another theme, with what makes its leaves (`leafy`, by name) replaced"""

	def make(name):
		alive = name.removesuffix('_dead')
		before = {each: getattr(module, each) for each in leafy}
		before[skin] = getattr(module, skin)

		def bare_thing(of, **more):
			more.pop('sway', None)
			return Bleak(of, **more)

		try:
			for each in leafy:
				setattr(module, each, instead.get(each, lambda *_, **__: None))
			setattr(module, skin, bare_thing)
			made = maker(alive)
		finally:
			for each, value in before.items():
				setattr(module, each, value)
		return renamed(made, name)

	return make


def renamed(made, name):
	old, made.name = made.name, name
	made.nodes = {name if each == old else each: (name if parent == old else parent, at) for each, (parent, at) in made.nodes.items()}
	for part in [*made.parts, *made.cards]:
		part['node'] = name if part['node'] == old else part['node']
		if 'paint' in part and part['paint'].kind in ('bark', 'grim_sinew', 'sinew'):
			part['paint'] = GREY_BARK
	return made


def bare_umbrella(made, r, start, top, radius, tile='', **_):
	"""The ribs of a veil: long, thin, hanging, rags of it on two of them"""
	ribs = []
	for k in range(9):
		angle = TAU * k / 9 + r.uniform(-0.2, 0.2)
		if r.random() < 0.2:
			continue
		reach = radius * r.uniform(0.6, 1.0)
		way = vec(math.cos(angle), math.sin(angle), 0)
		path = curve([vec(*top) - vec(0, 0, 0.5), vec(*top) + way * reach * 0.5 + vec(0, 0, 0.1), vec(*top) + way * reach - vec(0, 0, radius * r.uniform(0.2, 0.5))], 3)
		ribs.append(tube(path, [0.085, 0.07, 0.055, 0.045, 0.035, 0.02, 0.008], 5))
		twig(made, path[3], unit(way + vec(0, 0, 0.1)), radius * 0.4, 'bare_spray', roll=r.uniform(0, 3), droop=0.05)
		if k % 3 == 0:
			twig(made, path[4], vec(way[0] * 0.2, way[1] * 0.2, -1), radius * 0.45, 'hanging_root', roll=r.uniform(0, 3), droop=0.0)
	made.add(ribs, GREY_BARK)


def bare_beard(made, r, path, low, high, count, long, wide):
	for k in range(max(1, count // 2)):
		share = r.uniform(low, high)
		at = np.array(path[min(int(share * (len(path) - 1)), len(path) - 1)], float)
		twig(made, at, vec(0.05, 0, -1), long * 0.8, 'hanging_root', roll=r.uniform(0, 3), droop=0.0)


def bare_pad(made, r, at, wide, tall, tile='', shade='', count=0, size=0, **_):
	bare(made, r, at, wide * 0.95)


PADS = dict(pad=bare_pad)
VEILS = dict(umbrella=bare_umbrella, bearded=bare_beard, lamp=lambda made, at, *_, **__: tuple(at))

THINGS = {
	**{f'flat_tree_{k}_dead': dead(grass, grass.flat_tree, ('pad',), PADS, 'Thing') for k in (1, 2, 3)},
	**{f'wind_pine_{k}_dead': dead(coast, coast.wind_pine, ('pad',), PADS, 'Thing') for k in (1, 2, 3)},
	**{f'moth_tree_{k}_dead': dead(moth, moth.moth_tree, ('umbrella', 'bearded', 'lamp', 'shelves'), VEILS, 'MothThing') for k in (1, 2, 3)},
}
