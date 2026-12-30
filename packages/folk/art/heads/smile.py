"""
A smile for a face that has none: two joints more, which one clip alone turns (`Sit_Warm`, `acts/small.py`). At rest the
face is to the last corner as it was, and so it is in every other clip. `smile` (on the head) takes the corners of the mouth up, the cheeks a
little, and the frown out of the brows; `smile.low` (on the jaw) is the same for what the jaw carries, so that the lips stay shut on one another. Both turn upward by `TURN` degrees
"""
import math
import numpy as np
from brush import span

DEEP = -.03  # (how far behind the skull's middle both turn, so that what they turn goes up rather than in)
TURN = 8.0


class Smile:
	def __init__(self, rig, face, corner=.031, cheek=.014, brow=.015):
		"""How far the corners, the cheeks and the inner ends of the brows go up, in heads"""
		self.face = face
		full = math.sin(math.radians(TURN))
		self.corner, self.cheek, self.brow = corner / full, cheek / full, brow / full
		high = face.m['mouth_high']
		place = lambda x, y, z: face.at + type(face.at)((x, -z, y)) * face.h
		for name, parent in (('smile', 'head'), ('smile.low', 'jaw')):
			rig.joints[name] = (parent, place(0, high, DEEP))
			rig.ends[name] = place(0, high, .30)
			rig.extra = getattr(rig, 'extra', []) + [name]

	def skin(self, held, s, v):
		"""The face's own shares (`head.Bound`): the smile's are taken out of the head's and the jaw's, each by the joint that hangs on it"""
		m, p = self.face.m, self.face.read('skin', s, v)
		x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
		wide, high = m['mouth_wide'], m['mouth_high'] + m['mouth_curl']
		# (the middle of the mouth stays; from its corners it fades out over the cheek, and before it comes to the chin)
		corner = np.clip(x / wide, 0, 1) ** 2.2 * span(x, wide + .095, wide + .010) * np.where(y > high, span(y, high + .150, high + .020), span(y, high - .110, high - .025))
		low, up = .400 + m['cheek_high'], .115
		cheek = np.exp(-((x - .165) / .055) ** 2 - ((y - low) / .050) ** 2) * span(y, low + up * .72, low + up * .30)
		# (the frown over the nose lets go, or it is a sneer)
		b, near = m['brow_high'], m['eye_apart']
		brow = np.where(y > b, span(y, b + .15, b + .02), span(y, b - .045, b - .005)) * span(x, near * 1.35, near * .35)
		much = np.clip((corner * self.corner + cheek * self.cheek + brow * self.brow) / np.maximum(z - DEEP, .15), 0, .9) * (z > .02)
		out = dict(held)
		for joint, by in (('smile', 'head'), ('smile.low', 'jaw')):
			out[joint] = held[by] * much
			out[by] = held[by] * (1 - much)
		return out
