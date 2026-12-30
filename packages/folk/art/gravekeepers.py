"""
The grave guard of Kinfall: those of the Windhollow who are sworn to the cliff where their dead lie, and let nobody pass. A state (`states.py`) of the
Gustcleaver and the Hawkflint: white with the chalk of the burial cliffs, the rope they carry the dead up with wound over one shoulder, the brow of a ram's
skull over their own, and nothing of their faces hidden
"""
import math

import numpy as np

import states
import steppe
from brush import noise, span
from form import V, tube
from model import unit
from stuff import metres

WHO = ('gustcleaver', 'hawkflint')
CHALK = '#cdc4b2'
TORSO = {'chest', 'spine'}
COAT = TORSO | {'hips', 'neck', 'shoulder.l', 'shoulder.r', 'upperarm.l', 'upperarm.r'}


def chalked(card, c):
	"""Chalk where it settles and where hands have put it: thick on what looks up, worn off what is moved. The face keeps its paint"""
	if card['team'] or 'eye' in card.get('said', ''):
		return
	x, y = metres(c)
	seed = card['seed'] + 60
	up = span(c.out[..., 2], -.2, .8)
	dust = span(noise(x, y, .11, seed, 4), .30, .72) * (.42 + .40 * up)
	c.lay(CHALK, dust * .56)
	c.lay(CHALK, span(noise(x * 3, y * .5, .040, seed + 1, 3), .58, .74) * .35)


def rope_paint(c):
	"""Laid of three strands, darkened by hands"""
	c.lay('#9c8a6c')
	strand = np.mod(c.v * c.tall / .020 + c.u, 1)
	c.lay('#54463a', span(np.abs(strand - .5), .34, .50) * .85)
	c.lay('#c9bb9c', span(np.abs(strand - .45), .16, .02) * .45)
	c.lay('#6a5a48', span(noise(*metres(c), .10, 5, 3), .50, .78) * .5)
	c.high = c.high + .003 * span(np.abs(strand - .5), .5, .2)


def rope(made, m):
	"""Four turns of it from the right shoulder to the left hip"""
	def points_of(bones):
		on = lambda piece: {piece['bones']} if isinstance(piece['bones'], str) else set(piece['bones']) if isinstance(piece['bones'], (tuple, list)) else set()
		return [piece['p'] for piece in m.pieces if on(piece) and on(piece) <= bones]

	# (whose coat hangs from the shoulders has it over that)
	points = np.concatenate(points_of(TORSO) + (points_of(COAT) if m.name == 'hawkflint' else []))
	middle = np.array(m.rig['chest']) + V(0, 0, -.02)
	across, over = unit(V(-.62, 0, .78)), V(0, 1, 0)
	lies = unit(np.cross(across, over))
	for turn in range(4):
		at = middle + lies * (turn - 1.5) * .024
		ring = []
		for angle in np.linspace(0, math.tau, 25)[:-1]:
			way = across * math.cos(angle) + over * math.sin(angle)
			rel = points - at
			along = rel @ way
			off = np.linalg.norm(rel - along[:, None] * way, axis=1)
			near = (off < .06) & (along > 0)
			ring.append(float(np.percentile(along[near], 85)) if near.any() else np.nan)
		ring = np.array(ring)
		known = np.flatnonzero(~np.isnan(ring))
		ring = np.interp(np.arange(24), known, ring[known], period=24)
		# (what hangs loose from a belt does not hold it off)
		ring = np.minimum(ring, np.median(ring) * (1.22 if m.name == 'gustcleaver' else 1.45))
		# (a rope is drawn tight: it does not follow each hollow)
		ring = np.maximum(ring, .5 * ring + .25 * (np.roll(ring, 1) + np.roll(ring, -1)))
		ring = .5 * ring + .25 * (np.roll(ring, 2) + np.roll(ring, -2))
		path = [tuple(at + (across * math.cos(a) + over * math.sin(a)) * (r + .011)) for a, r in zip(np.linspace(0, math.tau, 25), np.append(ring, ring[0]))]
		made.surf(tube(path, [(0, .0125, .0125), (1, .0125, .0125)], front=tuple(lies)), 6, 48, rope_paint, ('spine', 'chest'), share='grave rope', fine=1.0)


def brow(made, m):
	"""The forepart of a ram's skull bound over the forehead: it ends above the eyes"""
	H = m.hd

	def skull(c):
		steppe.of_bone()(c)
		c.flat()
		for s in (-1, 1):
			c.lay('#4a3b34', span(np.hypot((c.u - .5 - s * .20) * 1.4, c.v - .46), .115, .085) * .9)
		c.lay('#6d5a4a', span(np.abs(c.u - .5), .016, .006) * span(c.v, .1, .3) * .7)

	def plate(u, v):
		side = (np.asarray(u, 'f8') - .5) * 2
		down = np.asarray(v, 'f8')
		reach = 1 - .30 * down
		x = np.sin(side * 1.05) * .40 * reach
		y = -(.36 + .13 * down) * np.cos(side * 1.05) - .03
		z = 1.06 - .36 * down + .05 * np.abs(side) ** 2 * down
		at = np.array(H.at)
		return np.stack([at[0] + x * H.h, at[1] + y * H.h, at[2] + z * H.h], -1)
	made.surf(plate, 12, 7, skull, 'head', both=True, share='grave brow', fine=1.7, rim=.016)


def of(m):
	if m.name not in WHO:
		return None
	made = states.over(m, 'grave', chalked)
	rope(made, m)
	if getattr(m, 'hd', None) is not None:
		brow(made, m)
	return made


states.STATES['grave'] = of
