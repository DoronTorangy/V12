"""
What the abilities put into the world for a moment: a wave, an anchor out of nothing, a mirror, a mask, broken ground.

    Blender --background --factory-startup --python spell_things.py                 all of them
    Blender --background --factory-startup --python spell_things.py -- wave mask    those named

Each is a file of its own, `fx_<name>.glb`, drawn by an effect (`src/effects`): it stands on its foot at the origin and
its front is to -Y, the way the effect is turned.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import bpy
import numpy as np

from brush import curve, ease, mix, noise, rgb, span, within
from form import tube
from gear import along, ball, hanging, horned
from model import Model
from stuff import metal, metres, put, trim

makers = {}


def thing(maker):
	makers[maker.__name__] = maker
	return maker


def outline_of(card):
	"""How far inside its outline each place of a flat thing is"""
	return -within(card.x, card.y, card.outline)


# ---- the sea


@thing
def wave(model):
	"""The sea standing up: a hollow face, a heavy lip thrown forward, foam torn off all along it"""
	# (from its back foot, up over its lip and down its hollow face: how far forward is less than nothing)
	profile = curve(
		[(1.7, -0.15), (1.25, 0.35), (0.85, 1.05), (0.45, 1.75), (-0.1, 2.25), (-0.75, 2.4), (-1.3, 2.1), (-1.5, 1.6), (-1.3, 1.55)]
		+ [(-1.0, 1.8), (-0.55, 1.75), (-0.2, 1.3), (-0.12, 0.75), (-0.4, 0.25), (-1.05, -0.12)],
		3,
	)
	places = np.linspace(0, 1, len(profile))
	lip = 0.47

	def surface(u, v):
		side = np.asarray(u, 'f8') * 2 - 1
		down = np.asarray(v, 'f8')
		tall = np.clip(1.04 - np.abs(side) ** 3.4, 0, 1) * (1 + 0.08 * np.sin(side * 7 + 1) + 0.05 * np.sin(side * 19))
		forward = np.interp(down, places, profile[:, 0])
		height = np.interp(down, places, profile[:, 1])
		thrown = np.exp(-(((down - lip) / 0.12) ** 2))
		ragged = 0.16 * np.sin(side * 31) + 0.12 * np.sin(side * 53 + 2)
		forward = forward * (0.45 + 0.55 * tall) + 0.7 * np.abs(side) ** 2.2 - thrown * ragged
		height = np.where(height > 0, height * tall, height) - thrown * np.abs(ragged) * 0.6
		return np.stack([side * 3.0, forward, height], -1)

	def water(card):
		x, y = metres(card)
		side = card.u * 2 - 1
		face = span(card.v, 0.5, 0.64)
		drawn_up = noise(x + 0.12 * np.sin(y * 2.2), y * 0.16, 0.16, 5, 3)
		fine = noise(x + 0.05 * np.sin(y * 5), y * 0.12, 0.06, 8, 2)
		card.lay('#0d3f72', 1)
		card.lay('#1c74ac', span(drawn_up, 0.42, 0.62))
		card.lay('#3fb0d6', span(drawn_up, 0.6, 0.76) * 0.85)
		card.lay('#8fe4ee', span(fine, 0.68, 0.8) * (0.35 + 0.5 * face))
		# (light comes through it where it is thin, under the lip)
		card.lay('#2fd0c4', np.exp(-(((card.v - 0.63) / 0.07) ** 2)) * 0.65)
		card.lay('#0a2f5c', np.exp(-(((card.v - 0.8) / 0.09) ** 2)) * 0.55)
		lace = noise(x, y, 0.16, 11, 3)
		foam = np.exp(-(((card.v - lip) / 0.06) ** 2)) * 1.3 + span(np.abs(side), 0.8, 0.99) * 0.9 + span(card.v, 0.9, 1) + span(card.v, 0.08, 0)
		fingers = span(card.v, 0.22, 0.45) * span(card.v, 0.6, 0.47) * span(fine, 0.45, 0.62)
		card.lay('#cfeef4', np.clip(fingers + span(lace, 0.6, 0.68) * 0.8 * span(card.v, 0.12, 0.4), 0, 1))
		card.lay('#f7feff', np.clip(foam * (0.45 + lace), 0, 1))
		card.high = card.high + 0.05 * np.clip(foam, 0, 1) * lace
		put(card, 'glow', 0.18, 1)

	model.surf(surface, 34, list(places), water, None, fine=0.9, both=True, wide=6.4, tall=8.0, off=(0, 0, 0.8))


@thing
def anchor(model):
	"""A great ship's anchor, crusted with the sea: its crown in the ground, its ring over a man's head"""
	iron, dark, brass = '#5d7686', '#22323f', '#c99a3e'
	def cast(card):
		metal(card, iron, dark=dark, worn=1)
		card.flat()
		x, y = metres(card)
		card.lay('#7fd0c8', span(noise(x, y, 0.3, 3, 3), 0.62, 0.72) * 0.5)
		card.lay('#d8e6e0', span(noise(x, y, 0.09, 6, 2), 0.76, 0.84) * 0.8)

	def fluke(card):
		cast(card)
		trim(card, outline_of(card), 0.035, brass)

	def banded(card):
		cast(card)
		for low in (0.12, 0.5, 0.86):
			metal(card, brass, np.exp(-(((card.v - low) / 0.025) ** 4)), dark='#6a4a18')

	arms = [(-1.0, 0, 0.82), (-0.86, 0, 0.42), (-0.5, 0, 0.08), (0, 0, -0.08), (0.5, 0, 0.08), (0.86, 0, 0.42), (1.0, 0, 0.82)]
	along(model, arms, [(0, 0.07, 0.05), (0.25, 0.12, 0.1), (0.5, 0.17, 0.15), (0.75, 0.12, 0.1), (1, 0.07, 0.05)], cast, 8, 18, (0, -1, 0), 0.9)
	along(model, [(0, 0, -0.05), (0, 0, 1.95)], [(0, 0.15, 0.13), (0.4, 0.1, 0.09), (1, 0.085, 0.08)], banded, 8, 8, (0, -1, 0), 0.9)
	for side in (1, -1):
		shape = [(0.62, 0.5), (1.02, 0.4), (1.3, 0.62), (1.12, 1.24), (0.86, 1.0), (0.7, 0.78)]
		model.poly([(x * side, y) for x, y in shape], 0.1, fluke, ridge=0.06, fine=1.0)
	wood = lambda card: (card.lay('#5a3c2a', 1), metal(card, brass, np.exp(-(((np.abs(card.v - 0.5) - 0.38) / 0.05) ** 2)), dark='#6a4a18'))
	along(model, [(-0.62, 0, 1.62), (0, -0.05, 1.68), (0.62, 0, 1.62)], [(0, 0.07, 0.07), (0.5, 0.12, 0.12), (1, 0.07, 0.07)], wood, 8, 8, (0, -1, 0), 0.8)
	ring = [(0.24 * math.sin(a), 0, 2.16 + 0.24 * math.cos(a)) for a in np.linspace(0, math.tau, 15)]
	along(model, ring, [(0, 0.05, 0.05), (1, 0.05, 0.05)], lambda card: metal(card, brass, dark='#6a4a18'), 7, 14, (0, -1, 0), 0.8)


# ---- the kilns


def shards(model, painted, seed, many=9, tall=1.0):
	"""Broken plates standing out of the ground in a ring, thrown outward from its middle"""
	random = np.random.default_rng(seed)
	for i in range(many):
		way = (i + 0.7 * random.random()) / many * math.tau
		high = tall * random.uniform(0.6, 1.1)
		wide = random.uniform(0.16, 0.3)
		lean = random.uniform(0.35, 0.75)
		out = np.array((math.sin(way), math.cos(way), 0.0))
		up = out * math.sin(lean) + np.array((0, 0, math.cos(lean)))
		across = np.array((out[1], -out[0], 0.0))
		shape = [(-wide, -0.25), (wide * 0.9, -0.25), (wide * 0.75, high * 0.5), (wide * random.uniform(-0.2, 0.4), high), (-wide * 0.8, high * random.uniform(0.45, 0.75))]
		model.poly(shape, 0.09, painted, at=tuple(out * random.uniform(0.55, 0.8)), axes=(tuple(across), tuple(up)), ridge=0.03, fine=0.9)


@thing
def rocks(model):
	"""Ground broken from beneath"""

	def stone(card):
		x, y = card.x, card.y
		card.lay('#6d645c', 1)
		card.lay('#8f8478', span(noise(x, y, 0.22, 3, 3), 0.45, 0.65))
		card.lay('#4a3c34', span(noise(x, y, 0.1, 6, 3), 0.6, 0.75) * 0.7)
		card.lay('#a89c8c', span(outline_of(card), 0.05, 0.015) * 0.6)
		card.lay('#3a2a20', span(y, 0.15, -0.1) * 0.8)

	shards(model, stone, 4, 13, 0.85)


@thing
def glass(model):
	"""A glaze burst off somebody: white ware, blue leaves, gold where it broke"""

	def ware(card):
		x, y = card.x, card.y
		card.lay('#eef3f6', 1)
		leaf = np.sin(x * 34 + np.sin(y * 16) * 1.3) * np.sin(y * 30)
		card.lay('#2f62b8', span(np.abs(leaf), 0.55, 0.7) * 0.9)
		card.lay('#f0bc48', span(outline_of(card), 0.05, 0.03))
		put(card, 'glow', 0.15, 1)

	shards(model, ware, 9, 8, 0.8)


# ---- the moth woods


@thing
def mirror(model):
	"""A mirror as tall as a door, framed in gilded wings: its glass is dusk"""
	gilt, gilt_dark = '#c69a5a', '#5a3466'
	middle = 1.42

	def oval(wide, high, many=22):
		return [(math.sin(a) * wide, middle + math.cos(a) * high) for a in np.linspace(0, math.tau, many + 1)[:-1]]

	def framed(card):
		metal(card, gilt, dark=gilt_dark)
		card.flat()
		trim(card, outline_of(card), 0.03, '#f0d08a')
		turned = np.arctan2(card.x, card.y - middle)
		card.lay('#5a2f72', span(np.sin(turned * 16), 0.55, 0.85) * span(outline_of(card), 0.03, 0.06) * 0.8)

	def dusk(card):
		x, y = card.x, card.y - middle
		card.lay('#2a1a4e', 1)
		card.lay('#7a56b8', span(noise(x, y, 0.5, 4, 3) + y * 0.25, 0.42, 0.75))
		streak = np.mod((x + y * 0.6) * 1.7, 1)
		card.lay('#e8dcff', np.exp(-(((streak - 0.5) / 0.09) ** 2)) * 0.55)
		card.lay('#ffffff', np.exp(-(((streak - 0.68) / 0.025) ** 2)) * 0.6)
		card.lay('#120a26', span(outline_of(card), 0.1, 0.0) * 0.8)
		put(card, 'glow', 0.35, 1)

	model.poly(oval(0.68, 1.1), 0.14, framed, ridge=0.02, fine=1.1)
	model.poly(oval(0.54, 0.95), 0.2, dusk, fine=1.2)

	def wing(card):
		metal(card, '#7a4a8e', dark='#2c1840')
		card.flat()
		trim(card, outline_of(card), 0.03, gilt)
		card.lay('#f0d08a', card.cover(np.abs(np.hypot(np.abs(card.x) - 0.86, card.y - 2.12) - 0.08) - 0.018))

	for side in (1, -1):
		upper = [(0.38, 2.0), (0.56, 2.36), (0.98, 2.62), (1.22, 2.5), (1.08, 2.02), (0.78, 1.7), (0.52, 1.5)]
		lower = [(0.5, 1.15), (0.88, 1.12), (1.02, 0.86), (0.86, 0.52), (0.7, 0.22), (0.5, 0.46), (0.38, 0.72)]
		for shape in (upper, lower):
			model.poly([(x * side, y) for x, y in shape], 0.06, wing, at=(0, 0.02, 0), ridge=0.02, fine=1.0)
		horned(model, [(side * 0.1, 0, 2.45), (side * 0.34, -0.03, 2.75), (side * 0.3, -0.03, 3.05)], 0.05, lambda card: metal(card, gilt, dark=gilt_dark), steps=6, share='feeler')
		horned(model, [(side * 0.3, 0, 0.42), (side * 0.5, -0.1, 0.14), (side * 0.72, -0.24, 0.0)], 0.08, lambda card: metal(card, gilt, dark=gilt_dark), steps=6, share='foot')


@thing
def mask(model):
	"""The regent's face with nobody behind it: white, slit-eyed, a moth's feelers for a crown"""

	def face(card):
		x, y = card.x, card.y
		inside = outline_of(card)
		card.lay('#ece6f4', 1)
		card.lay('#a894c8', span(y, 0.1, -0.55) * 0.7)
		card.lay('#b7a4d6', span(inside, 0.14, 0.0) * 0.6)
		eye = np.hypot((np.abs(x) - 0.22 - (y - 0.08) * 0.35) / 0.15, (y - 0.08 - np.abs(x) * 0.25) / 0.055) - 1
		card.lay('#1a0e2c', span(eye, 0.25, 0.0))
		card.lay('#ff5fa0', span(eye, -0.35, -0.75))
		put(card, 'glow', span(eye, -0.2, -0.7), 1)
		card.lay('#5a2f72', np.exp(-((eye - 0.5) / 0.16) ** 2) * 0.8)
		tear = np.exp(-(((np.abs(x) - 0.27) / 0.018) ** 2)) * span(y, -0.42, -0.1) * (y < 0.02)
		card.lay('#6a2f8e', tear)
		mouth = np.exp(-(((y + 0.36 - 0.05 * np.cos(x * 9)) / 0.014) ** 2)) * span(np.abs(x), 0.17, 0.1)
		card.lay('#3a1848', mouth)
		moon = card.cover(np.hypot(x, y - 0.4) - 0.075) * (1 - card.cover(np.hypot(x - 0.035, y - 0.42) - 0.062))
		card.lay('#c69a5a', moon)

	half = [(0, -0.74), (0.17, -0.6), (0.34, -0.3), (0.45, 0.05), (0.44, 0.38), (0.3, 0.58), (0.12, 0.62)]
	shape = half + [(-x, y) for x, y in reversed(half)][:-1]
	model.poly(shape, 0.06, face, at=(0, 0, 0.8), spine=[(0, -0.35), (0, 0.3)], ridge=0.2, bevel=0.1, fine=2.0)
	for side in (1, -1):
		way = [(side * 0.14, -0.02, 1.36), (side * 0.36, -0.05, 1.62), (side * 0.62, -0.02, 1.74), (side * 0.8, 0.05, 1.6)]
		horned(model, way, 0.045, lambda card: metal(card, '#c69a5a', dark='#4a2a5a'), steps=8, share='feeler')


@thing
def lantern(model):
	"""A paper lantern of the moth woods, lit: it hangs in the air by itself"""
	gilt = lambda card: metal(card, '#c69a5a', dark='#4a2a5a')

	def paper(card):
		glow = np.exp(-(((card.v - 0.5) / 0.34) ** 2))
		card.lay('#c09a68', 1)
		card.lay('#fff0cc', glow)
		rib = np.abs(np.mod(card.v * 8, 1) - 0.5)
		card.lay('#5a3f38', span(rib, 0.4, 0.49) * 0.8)
		wing = np.sin(card.u * math.tau * 4) * np.exp(-(((card.v - 0.5) / 0.16) ** 2))
		card.lay('#4a3468', span(wing, 0.55, 0.75) * 0.6)
		put(card, 'glow', 0.35 + 0.65 * glow, 1)

	bag = [(0, 0.12, 0.12), (0.12, 0.25, 0.25), (0.35, 0.36, 0.36), (0.6, 0.36, 0.36), (0.87, 0.24, 0.24), (1, 0.12, 0.12)]
	model.surf(tube([(0, 0, 0.3), (0, 0, 1.0)], bag, front=(0, -1, 0)), 14, 9, paper, None, fine=1.2)
	for low in (0.24, 0.98):
		model.surf(tube([(0, 0, low), (0, 0, low + 0.08)], [(0, 0.02, 0.02), (0.1, 0.15, 0.15), (0.9, 0.15, 0.15), (1, 0.02, 0.02)], front=(0, -1, 0)), 10, [0, 0.1, 0.9, 1], gilt, None, share='cap')
	for side in (1, -1):
		horned(model, [(side * 0.04, 0, 1.05), (side * 0.15, 0, 1.2), (side * 0.1, 0, 1.34)], 0.025, gilt, steps=5, share='feeler')
	hanging(model, (0, 0, 0.25), 0.4, 0.1, lambda card: (card.lay('#5a4684', 1), card.lay('#33244e', span(card.v, 0.6, 1))))
	ball(model, (0, 0, 0.22), 0.05, gilt, 8, 5)


if __name__ == '__main__':
	bpy.ops.wm.read_factory_settings(use_empty=True)
	asked = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
	for name, maker in makers.items():
		if asked and name not in asked:
			continue
		made = Model('fx_' + name, None, 512)
		maker(made)
		made.paint()
		made.write()
