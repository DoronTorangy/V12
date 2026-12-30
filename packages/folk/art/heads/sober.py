"""
A face that was modelled with a grin on it, without the grin. Two joints more, which only the clips for films turn (`acts/player.py`): `grin` takes the
corners of the mouth and the upper lip down, `brows` lifts the brows, most over the nose. With the jaw a little up the lips lie shut on one another, and
the jaw opens from there when he speaks. In play he grins on
"""
import math
import numpy as np
from brush import span
from heads.sculpt import LINES, ROW

DEEP = -.03  # (how far behind the skull's middle both turn, so that what they turn goes up and down rather than in)
FROWN = .022  # (how far the corners of the shut mouth lie under its middle)


class Sober:
	def __init__(self, rig, face, turns):
		"""`turns`: how far each joint goes for it, in degrees: jaw, grin, brows, lids"""
		self.face, self.turns, m = face, turns, face.m
		place = lambda x, y, z: face.at + type(face.at)((x, -z, y)) * face.h
		for name, high in (('grin', m['mouth_high'] + m['mouth_curl'] * .6), ('brows', m['brow_high'])):
			rig.joints[name] = ('head', place(0, high, DEEP))
			rig.ends[name] = place(0, high, .30)
			rig.extra = getattr(rig, 'extra', []) + [name]
		rig.sober = dict(jaw=(turns['jaw'],), grin=(turns['grin'], 0, 0), brows=(turns['brows'], 0, 0), lids=(turns['lids'], 0, 0))

	def share(self, x, z, jaw, way):
		"""How much of a lip at `x` goes with `grin`, for the mouth to be shut there and level. `way`: 1 the upper lip, -1 the lower; `jaw`: what the jaw has of it"""
		m = self.face.m
		t = np.clip(x / m['mouth_wide'], 0, 1)
		gap = m['mouth_open'] * .5 * np.clip(1 - t ** 2.4, 0, 1) ** .8
		down = FROWN * t ** 2 + m['mouth_curl'] * t ** 1.6 + way * gap
		reach = np.maximum(z - DEEP, .1)
		lift, drop = reach * math.sin(math.radians(-self.turns['jaw'])) * jaw, reach * math.sin(math.radians(self.turns['grin']))
		return np.clip((down + lift) / (drop + lift), 0, 1)

	def skin(self, held, s, v):
		"""The face's own shares (`head.Bound`), with those of the two joints taken out of them"""
		m, p = self.face.m, self.face.read('skin', s, v)
		x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
		row = np.asarray(v) * (len(LINES) - 1)
		# (which lip it goes with, and how far off that lip it is: the cheeks go along less and less, the nose and the chin not at all)
		top, upper, lower, low = self.face.lips(x)
		half = np.clip((row - ROW['mouth top']) / (ROW['mouth foot'] - ROW['mouth top']), 0, 1)
		grin = self.share(x, z, held['jaw'], 1) * (1 - half) + self.share(x, z, held['jaw'], -1) * half
		foot = self.face.nose_foot
		nose = span(x, m['nose_wide'] + .10, m['nose_wide'])
		over = np.minimum(span(y - top, .19, .01), 1 - nose * span(y, top + (foot - top) * .15, foot - .004))
		grin = grin * over * span(low - y, .13, .0) * span(x, m['mouth_wide'] + .115, m['mouth_wide'] + .005) * (z > .02)
		b, near = m['brow_high'], m['eye_apart']
		brows = np.where(y > b, span(y, b + .17, b + .02), span(row, ROW['crease'] + .1, ROW['brow'])) * (1 - .70 * span(x, near * .55, near * 1.7)) * (z > .02)
		left = 1 - np.maximum(grin, brows)
		return {**{bone: share * left for bone, share in held.items()}, 'grin': np.where(grin >= brows, grin, 0), 'brows': np.where(brows > grin, brows, 0)}

	def teeth(self, way):
		"""The rows of teeth go with their lips, or they would stand through them"""
		face = self.face
		def bones(places):
			p = face.heads(places)
			x, z = np.abs(p[:, 0]), p[:, 2]
			jaw = np.zeros(len(p)) if way > 0 else np.ones(len(p))
			grin = self.share(x, z, jaw, way)
			return {'jaw' if way < 0 else 'head': 1 - grin, 'grin': grin}
		return bones
