"""The sculpted head as a model has it: its net made into triangles, the eyes, the lashes, the teeth and the ears on it, and the bones that move them"""
import functools
import math
import numpy as np
from brush import rgb, span
from heads.paint import Skin, eyeball, teeth
from heads.people import face_of
from heads.sculpt import LINES, ROW
from heads.smile import Smile
from heads.sober import Sober
from stuff import skin

BACK = .03  # (how far behind the skull's middle the jaw hangs)
# How much of the picture each length between two lines of the net gets for its height
WORTH = {'crown': .30, 'hair': .55, 'forehead': .85, 'chin': .75, 'jaw': .55, 'throat': .40}
FRONT = .74  # (the share of the card's width that the front of the face takes)


@functools.lru_cache(None)
def known(name, at, h): return face_of(name, at, h)


# ------------------------------------------------------------------ the net
def rows_of(face, last='foot'):
	"""Where the rows of triangles lie, 0 to 1 down the lines"""
	out = []
	for i, (_, _, many) in enumerate(LINES[:ROW[last]]): out += [i + k / many for k in range(many)]
	return np.array(out + [ROW[last]]) / (len(LINES) - 1)


def columns_of(face):
	half = np.arange(face.many + 1) / face.many
	return np.concatenate([-half[:0:-1], half])


def net(face):
	"""Points, the way each faces, and the four-cornered faces between them (for a look at the clay alone)"""
	s, v = np.meshgrid(columns_of(face), rows_of(face))
	p, n = face.pushed(face.read('skin', s, v)), face.read('out', s, v)
	h, w = s.shape
	at = np.arange(h * w).reshape(h, w)
	faces = np.stack([at[:-1, :-1], at[1:, :-1], at[1:, 1:], at[:-1, 1:]], -1).reshape(-1, 4)
	return p.reshape(-1, 3), n.reshape(-1, 3), faces


class Layout:
	"""How the net lies on its card: the front of the face, and what is looked at there, takes most of it"""
	def __init__(self, face, last='neck'):
		self.last = ROW[last]
		highs = np.array([high for _, high, _ in LINES[:self.last + 1]])
		worth = np.array([max(a - b, .013) * WORTH.get(LINES[i][0], 1.0) for i, (a, b) in enumerate(zip(highs[:-1], highs[1:]))])
		self.tall = float(worth.sum())
		self.down = np.concatenate([[0], np.cumsum(worth) / worth.sum()])
		self.lines = np.arange(self.last + 1) / (len(LINES) - 1)
		edge = (face.many - 9) / face.many
		self.across = np.array([0, edge * .5, edge, 1]), np.array([0, FRONT * .47, FRONT, 1])
	def s(self, u):
		q = np.asarray(u, 'f8') * 2 - 1
		return np.sign(q) * np.interp(np.abs(q), self.across[1], self.across[0])
	def u(self, s): return .5 + np.sign(s) * np.interp(np.abs(s), *self.across) / 2
	def line(self, v): return np.interp(v, self.down, self.lines)
	def v(self, line): return np.interp(line, self.lines, self.down)


# ------------------------------------------------------------------ on a body
def put_on(k, name, look, size=.250, lift=.028, fine=5.0):
	"""The head of a hero, on the shoulders of `k` (a `dress.Kin`). `look`: how it is painted (`heads.looks`)"""
	at = (0, k.rig['head'].y - .004, k.nk + lift + (.012 if k.woman else 0))
	face = known(name, at, size)
	k.hd = face
	k.note('head', face.field, 1)
	joints(k.rig, face)
	sober = Sober(k.rig, face, look.sober) if look.sober else None
	moods = [mood for mood in (sober, Smile(k.rig, face) if look.smile else None) if mood]
	first = len(k.m.cards)
	add_face(k.m, face, look, fine, moods)
	add_eyes(k.m, face, look)
	add_teeth(k.m, face, look, sober)
	if look.lash: add_lashes(k.m, face, look)
	if look.ear: add_ears(k.m, face, look)
	# (nobody's skin is dyed)
	for card in k.m.cards[first:]: card['plain'] = True
	return face


def joints(rig, face):
	"""The jaw hangs before the ear; the lids turn about a line through both eyes"""
	place = lambda x, y, z: face.at + type(face.at)((x, -z, y)) * face.h
	rig.joints['jaw'] = ('head', place(0, face.m['jaw_high'] + .16, -BACK))
	rig.ends['jaw'] = place(0, .04, .28)
	rig.joints['lids'] = ('head', place(0, *face.eye[1:]))
	rig.ends['lids'] = place(0, face.eye[1], face.eye[2] + face.ball)
	rig.extra = getattr(rig, 'extra', []) + ['lids']


class Bound:
	"""Which bones hold each place of the face: read from the net, by where it is on the card"""
	def __init__(self, face, layout, moods=()): self.face, self.layout, self.moods = face, layout, moods
	def __call__(self, places):
		"""Asked by place alone (by who sorts the pieces: `remains`): the head"""
		return {'head': np.ones(len(places))}
	def on_card(self, uv):
		s, v = self.layout.s(uv[:, 0]), self.layout.line(uv[:, 1])
		jaw = np.clip(self.face.read('jaw', s, v), 0, 1)
		lids = np.clip(self.face.read('shut', s, v), 0, 1)
		neck = span(self.face.read('skin', s, v)[..., 1], -.04, -.22) * (1 - jaw)
		held = {'jaw': jaw, 'lids': lids * (1 - jaw), 'neck': neck, 'head': np.maximum(1 - jaw - lids - neck, 0)}
		for mood in self.moods: held = mood.skin(held, s, v)
		return held


def add_face(m, face, look, fine, moods=()):
	layout = Layout(face)
	def fn(u, v): return face.placed(face.pushed(face.read('skin', layout.s(u), layout.line(v))))
	fn.out = lambda u, v: face.turned(face.read('out', layout.s(u), layout.line(v)))
	def paint(card):
		s, v = layout.s(card.u), layout.line(card.v)
		drawn = Skin(card, face, s, v)
		look.paint(drawn)
		if look.hair: drawn.hair(*look.hair)
	us, vs = layout.u(columns_of(face)), layout.v(rows_of(face, 'neck'))
	m.surf(fn, us, vs, paint, Bound(face, layout, moods), fine=fine, wide=face.h * .82, tall=face.h * layout.tall, off=(0, face.at.y, None))
	if look.hair and not m.dry: bare_of_hair(m.pieces[-1], face, look.hair[0])


def bare_of_hair(piece, face, line, under=.07):
	"""The skull that lies well under the hair is not made"""
	at = face.heads(piece['p'])
	turn = np.arctan2(np.abs(at[:, 0]), at[:, 2]) / math.pi
	edge = np.interp(turn, *np.array(line, 'f8').T)
	hidden = at[:, 1] > edge + under
	piece['f'] = piece['f'][~hidden[piece['f']].all(axis=1)]


def add_eyes(m, face, look):
	for side in (1, -1):
		said = look.eyes(side)
		middle = face.pushed(face.eye * (side, 1, 1))
		def fn(u, v, middle=middle):
			a, b = (np.asarray(u, 'f8') - .5) * 2.86, (.5 - np.asarray(v, 'f8')) * 2.2
			return face.placed(middle + face.ball * np.stack([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], -1))
		share = 'eye ' + ' '.join('%s=%s' % q for q in sorted(said.items()))
		m.surf(fn, 10, 7, lambda c, said=said: eyeball(c, **said), 'head', fine=3.6, share=share, off=tuple(face.placed(middle)))


def add_lashes(m, face, look):
	"""A dark edge that stands out from the upper lid"""
	ex, ew = face.m['eye_apart'], face.m['eye_wide']
	line = ROW['lid'] / (len(LINES) - 1)
	half = np.linspace(0, 1, 1200)
	skin_ = {side: face.pushed(face.read('skin', half * side, np.full_like(half, line))) for side in (1, -1)}
	for side in (1, -1):
		x = skin_[side][:, 0] * side
		order = np.argsort(x[:700])
		def fn(u, v, side=side, x=x, order=order):
			t = np.asarray(u, 'f8') * 2 - 1
			at = ex + ew * (t * 1.03)
			p = np.stack([np.interp(at, x[order], skin_[side][order, i]) for i in range(3)], -1)
			long = look.lash_long * (.35 + .65 * span(t, -.9, .75)) * span(t, -1.02, -.7)
			way = np.stack([side * .45 * span(t, -.2, 1), np.full_like(t, .35), np.full_like(t, .85)], -1)
			return face.placed(p + way * (long * np.asarray(v, 'f8'))[..., None] + np.array((0, 0, .002)))
		m.surf(fn, 8, 1, lambda c: (c.lay(look.lash), setattr(c, 'crisp', c.crisp + 1)), 'lids', both=True, rim=.0004, rims='b', share='lash',
			off=tuple(face.placed(face.eye * (side, 1, 1))))


def add_teeth(m, face, look, sober=None):
	q = face.m
	high, out, gap = q['mouth_high'], .345 + q['mouth_out'] - look.teeth_in, q['mouth_open'] / 2
	for way, bone in ((1, 'head'), (-1, 'jaw')):
		def fn(u, v, way=way):
			t = (np.asarray(u, 'f8') * 2 - 1) * look.teeth_wide
			x = t * q['mouth_wide'] * .98
			v = np.asarray(v, 'f8')
			y = high + q['mouth_curl'] * np.abs(t) ** 1.6 + way * (gap * (1 - np.abs(t) ** 2.4) + .034 - look.teeth_long * v)
			z = out - .044 * t ** 2 - .008 * v * 0
			return face.placed(np.stack([x, y, np.broadcast_to(z, y.shape)], -1))
		m.surf(fn, 10, 1, lambda c, way=way: teeth(c, **look.teeth), sober.teeth(way) if sober else bone, fine=2.0, share='teeth up' if way > 0 else 'teeth low', off=(0, face.at.y, None))


def add_ears(m, face, look):
	"""An ear is a dish with a rolled rim; `long`: how far it runs out to a point"""
	said = {**dict(colour='#c08060', size=1.0, long=0.0, high=.47, out=.45, rise=.9, rings=()), **look.ear}
	size, long = said['size'], said['long']
	x, z, _ = (float(q) for q in face.shape(.50, said['high']))
	root = np.array((x - .012, said['high'], z - .02))
	back = np.array((math.sin(said['out']), 0, -math.cos(said['out'])))
	up = np.array((.12, .97, -.20))
	off = np.cross(up, back)
	def fn(u, v):
		a, r = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		# (0 to the front, a quarter up, a half to the back)
		point = np.exp(-(((a - math.pi * (1 - said['rise'] * .5)) / .42) ** 2)) * long
		wide = .058 * size * (1 + .25 * np.sin(a) - .10 * np.cos(a)) + point * .30
		tall = .088 * size + point
		rim = np.exp(-((r - .80) / .15) ** 2) * .024 - .020 * np.exp(-(r / .55) ** 2) - .030 * np.clip((r - .86) / .14, 0, 1)
		rim = rim * (1 - .75 * span(np.cos(a), .4, 1)) * size
		q = root + back * (.052 * size - np.cos(a) * r * wide)[..., None] + up * (np.sin(a) * r * tall)[..., None] - off * (rim + .012 * size)[..., None]
		return face.placed(q)
	def paint(c):
		skin(c, said['colour'], '#b4523f')
		c.flat()
		a, r = c.u * math.tau, c.v
		base = rgb(said['colour'])
		c.lay(base * np.array((.46, .30, .32), 'f4'), span(r, .62, .12) * .85)
		c.lay(np.minimum(base * 1.28 + .03, 1), np.exp(-((r - .80) / .09) ** 2) * .60)
		c.lay(base * np.array((.62, .42, .42), 'f4'), np.exp(-((r - .60) / .07) ** 2) * span(np.cos(a), .5, -.2) * .65)
		c.high = c.high + .006 * np.exp(-((r - .80) / .10) ** 2)
	m.surf(fn, 14, [0, .30, .58, .74, .86, 1], paint, 'head', mirror=True, fine=1.6, share='ear', both=True, rim=.004, rims='b',
		off=tuple(face.placed(root - off * -.3 * 0 - np.array((.20, 0, 0)))))
