"""What the creatures among the folk are made of: skulls with a muzzle or a beak, claws, talons, pincers, tails, feathers. They stand on the same
rig as the others, so every clip fits them; what more they have to move (`Rig.extra`: a pincer) is said by its own name in a pose"""
import math
import numpy as np
from dress import *
from face import Head

def skull(k, size, lift=.02): k.hd = Head((0, k.rig['head'].y - .004, k.nk + lift), size, woman=k.woman); return k.hd
def extra(rig, name, parent, at, end): rig.joints[name] = (parent, Vector([float(x) for x in at])); rig.ends[name] = Vector([float(x) for x in end]); rig.extra = getattr(rig, 'extra', []) + [name]
def limb(k, pts, table, paint, bones, heads=False, front=(0, 0, 1), sides=10, lines=10, mirror=False, fine=1.2, share=None, joins=(), square=2.0, both=False, team=False, note=None, swells=()):
	"""Anything round that runs along a line; `heads`: said in heads about the skull"""
	h = k.hd.h if heads else 1; pts = [k.H(*p) for p in pts] if heads else pts; f = tube(pts, [(v, a * h, b * h) for v, a, b in table], front, square=square)
	if note: k.note(note, f.field, 1)
	return k.m.surf(k.m.meld(f, k.joins(*joins), [(g, w) for g, w in swells], loop=True) if joins or swells else f, sides, lines, paint, bones, mirror=mirror, fine=fine, share=share, both=both, team=team)
def egg(k, at, r, paint, bones='head', heads=True, axes=None, us=10, vs=7, fine=1.6, share=None, mirror=True):
	"""A ball, longer one way than another: its card from its pole (the third of `axes`) down"""
	h = k.hd.h if heads else 1; o = V(*(k.H(*at) if heads else at)); A = np.eye(3) if axes is None else np.array([unit(V(*a)) for a in axes]); r = np.array(r, 'f8') * np.ones(3) * h
	def fn(u, v): a, b = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8') * math.pi; return o + (np.sin(a) * np.sin(b) * r[0])[..., None] * A[0] + (np.cos(a) * np.sin(b) * r[1])[..., None] * A[1] + (np.cos(b) * r[2])[..., None] * A[2]
	return k.m.surf(fn, us, vs, paint, bones, mirror=mirror, fine=fine, off=tuple(o), share=share)
def hand_of(k): r = k.rig; w, b = (V(*x) for x in r.ways['.l']); return V(*r['hand.l']), w, b, unit(np.cross(w, b))
def claws(k, paint, nail, size=1.0, long=1.0, hook=1.0):
	"""An open hand, each finger ending in a claw"""
	k.fist(paint, size, open_=True); o, w, b, ax = hand_of(k); h = .150 * size
	for a, l in ((-.24, .84), (-.08, 1), (.08, .97), (.24, .80)): q = o + w * 1.34 * h + ax * a * h * 1.15 - b * .16 * h; l = l * long * h; k.m.surf(tube([q - w * .1 * h, q + w * l * .45 + b * .10 * h, q + w * l * .85 - b * .18 * h * hook, q + w * l - b * .55 * h * hook], [(0, .085 * h, .09 * h), (.3, .10 * h, .13 * h), (.7, .065 * h, .09 * h), (1, .004, .004)], front=tuple(b)), 6, 5, nail, 'hand.l', mirror=True, share='claw', fine=1.0)
def talons(k, paint, nail, size=1.0, spread=.5, long=1.0, back=True, sides=7):
	"""A foot of three toes and a spur, clawed"""
	r = k.rig; a, t = V(*r['foot.l']), V(*r['toes.l']); s = size; L = (a[1] - t[1]) * 1.25 * long; bones = ('lowerleg.l', 'foot.l', 'toes.l')
	for i, g in enumerate((-spread, .06, spread) + ((math.pi - .15,) if back else ())):
		d = V(math.sin(g), -math.cos(g), 0); l = L * (1 if i == 1 else .86 if i < 3 else .52); p = [a + V(0, .0, .015), a + d * l * .30 + V(0, 0, -a[2] * .36), a + d * l * .72 + V(0, 0, -a[2] * .66), a + d * l + V(0, 0, -a[2] * .76)]
		k.m.surf(tube([tuple(q) for q in p], [(0, .036 * s, .036 * s), (.3, .034 * s, .036 * s), (.55, .027 * s, .026 * s), (.80, .031 * s, .028 * s), (1, .012 * s, .012 * s)], front=(0, 0, 1)), sides, 7, paint, bones, mirror=True, share='toe', fine=1.0)
		e = p[-1]; k.m.surf(tube([tuple(e - d * .02), tuple(e + d * .030 * s + V(0, 0, .016)), tuple(e + d * .066 * s + V(0, 0, -.006)), tuple(e + d * .078 * s + V(0, 0, -a[2] * .24 + .004))], [(0, .017 * s, .018 * s), (.4, .016 * s, .020 * s), (1, .002, .002)], front=(0, 0, 1)), 6, 4, nail, bones[1:], mirror=True, share='talon', fine=1.0)
def ridge(k, spots, wide, paint, bones, share='ridge', flat=.35, lines=5, front=(1, 0, 0)):
	"""Tongues, spines or feathers down the middle of a back: (from, to, half as wide) in metres"""
	for a, b, w in spots: a, b = V(*a), V(*b); k.m.surf(lock([tuple(a), tuple(a + (b - a) * .5 + V(0, 0, .02)), tuple(b)], w, flat, front), 6, lines, paint, bones, share=share, fine=.9)

def scaled(c, base, dark, light, size=.022, on=None, high=.0022):
	"""Hide of small scales, each darker at its root"""
	x, y = metres(c); k = full(c, on); leather(c, base, on, worn=.35); j = np.floor(y / size); u = np.mod(x / size + .5 * np.mod(j, 2), 1) - .5; v = np.mod(y / size, 1); d = np.hypot(u * 1.05, (v - .25) * .85); i = np.floor(x / size + .5 * np.mod(j, 2)); rnd = np.sin(i * 12.9 + j * 78.2) * 43758.5; rnd = rnd - np.floor(rnd)
	c.lay(dark, k * span(d, .40, .58) * .85); c.lay(light, k * span(v, .45, .75) * span(d, .52, .30) * (.15 + .55 * rnd)); c.high = c.high + high * span(d, .56, .25) * k; return c
def feathers(c, base, tip, size=.050, on=None, dark=None, seed=0):
	"""Laid one over another down the card, each with its shaft"""
	x, y = metres(c); k = full(c, on); B, D = rgb(base), rgb(dark) if dark else rgb(base) * .45; c.lay(B, k); w = size * .62; hold = np.zeros_like(x) - 1
	j = np.floor(y / size); u = np.mod(x / w + .5 * np.mod(j, 2), 1) - .5; i = np.floor(x / w + .5 * np.mod(j, 2)); v = np.mod(y / size, 1); rnd = np.sin(i * 12.9 + j * 78.2 + seed) * 43758.5; rnd = rnd - np.floor(rnd); edge = np.abs(u) * 2 - (1.02 - 1.0 * np.clip(v - .45, 0, 1) ** 1.6 * 1.8)
	c.lay(D, k * span(edge, -.16, .02) * .95); c.lay(D, k * span(v, .34, .0) * .70); c.lay(tip, k * span(v, .48, .78) * span(edge, .0, -.22) * (.45 + .5 * rnd)); c.lay(D, k * np.exp(-(u / .045) ** 2) * span(v, .10, .3) * .45); c.lay(B * .8, k * (np.sin((y * 520 + np.abs(u) * 13)) > .55) * .16); c.high = c.high + .003 * span(edge, .05, -.5) * k * (.3 + .7 * v); return c
