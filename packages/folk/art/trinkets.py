"""What people carry: satchels, gourds, books, strings of charms, beads about a neck, braids, a roll on the back. Each hangs by a joint of its own
(`Rig.chain`) and swings as its wearer moves, so each clip has its weight in it. All are thick things: a box, a gourd, a tooth, none a card"""
import math
import numpy as np
from mathutils import Vector
from form import *
from meld import unit
from stuff import *
from dress import Kin, Pal
from brush import ease
import dress

V = lambda *a: np.array(a, 'f8')

def spot(k, turn, z, by=.03):
	"""A place on the body: `turn` round it (0 its front, 1 its left, ±2 its back, −1 its right), `by` off it"""
	w, f, b, y = k.round_(z); a = turn * math.pi / 2; c = math.cos(a); return V(math.sin(a) * (w + by), y - c * ((f if c > 0 else b) + by), z)

def box(at, wide, high, deep, out, square=4.0, low=1.0):
	"""A soft-edged box, its front looking `out`: hung from its top"""
	at = V(*at); return tube([at, at - V(0, 0, high * .5), at - V(0, 0, high)], [(0, wide * .30, deep * .25), (.06, wide * .47, deep * .44), (.30, wide * .50, deep * .50), (.80, wide * .52 * low, deep * .56 * low), (.95, wide * .46 * low, deep * .46 * low), (1, wide * .2, deep * .2)], front=out, square=square)

def turned(k, at, prof, paint, bones, sides=10, fine=1.4, share=None, axis=None, team=False):
	"""A turned thing (`prof`: along, how thick) hung by its top"""
	at = V(*at); prof = sorted(prof); top, end = prof[0][0], prof[-1][0]; d = V(0, 0, -1) if axis is None else unit(V(*axis)); f = (0, -1, 0) if abs(d[1]) < .8 else (0, 0, 1)
	k.m.surf(tube([at + d * top, at + d * (top + end) / 2, at + d * end], [((a - top) / (end - top), r, r) for a, r in prof], front=f, straight=True), sides, [(a - top) / (end - top) for a, _ in prof], paint, bones, fine=fine, share=share, team=team, off=None)

def swing(k, name, at, long, parent='hips', stiff=.16, weight=1.6, out=(0, 0, 0)):
	"""The joint it hangs by"""
	at = V(*at); return k.rig.chain(name, parent, [tuple(at), tuple(at - V(0, 0, long) + V(*out))], stiff=stiff, thick=.015, weight=weight, loose=.90, hang=1.0, drop=1.0)

def loop(k, up, low, tilt, by=.03, n=40, a0=0.0, sag=0.0):
	"""A band round the trunk: highest at `tilt` (in quarter turns), `up` there and `low` across from it → its places and which way is out"""
	t = np.linspace(0, 1, n) * math.tau; P = []; O = []
	for a in t:
		c = math.cos(a - tilt * math.pi / 2); z = (up + low) / 2 + (up - low) / 2 * c; b = by(a) if callable(by) else by; w, f, bk, y = k.round_(min(z, k.nk - .030)); s, q = math.sin(a), math.cos(a); d = f if q > 0 else bk; p = 2 / 2.3; P.append((np.sign(s) * abs(s) ** p * w + s * b, y - np.sign(q) * abs(q) ** p * d - q * b, z - sag * max(0, -c) ** 3)); O.append((s, -q, .15))
	return np.array(P), np.array(O)

def strap(k, paint, side=1, wide=.052, by=.036, up=None, low=None, thick=.014, share='strap', team=False, fine=1.2):
	"""A strap from one shoulder to the other hip, all the way round"""
	P, O = loop(k, k.nk - .012 if up is None else up, k.hp + .085 if low is None else low, -1.0 * side, by, 34); O = unit(O); way = unit(np.gradient(P, axis=0)); A = unit(np.cross(O, way)); v0 = np.linspace(0, 1, len(P)); get = lambda a, v: np.stack([np.interp(v, v0, a[:, i]) for i in range(3)], -1)
	def fn(u, v): s = np.asarray(u, 'f8') * 2 - 1; v = np.asarray(v, 'f8'); return get(P, v) + get(A, v) * (s * wide / 2)[..., None] + get(O, v) * (thick * (1 - s ** 4))[..., None]
	k.m.surf(fn, 3, 26, paint, ('spine', 'chest', 'hips'), fine=fine, share=share, team=team, off=(0, k.yn, k.ch), rim=.02, rims='lr')

def beads(k, colours, low=.17, r=.013, by=.030, n=26, share='beads', up=None, bones=('chest', 'neck')):
	"""A string of beads about the neck, down on the chest"""
	up = k.nk + .015 if up is None else up; P = []
	for i in range(n):
		a = i / n * math.tau; c = math.cos(a); z = up - low * (.5 + .5 * c) ** 1.5; w, f, b, y = k.round_(min(z, k.nk - .035)); w = min(w, .105 + .05 * (.5 + .5 * c)); P.append((math.sin(a) * w, y - c * ((f if c > 0 else b * .8) + by), z))
	P = np.array(P + P[:1]); L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); many = int(L / (r * 2.1))
	def paint(c): i = np.floor(c.v * many); q = np.abs(np.mod(c.v * many, 1) - .5) * 2; [c.lay(x, (np.mod(i, len(colours)) == j) * 1.0) for j, x in enumerate(colours)]; c.flat(); c.lay('#fffaf0', bump(c.u, np.mod(c.v * many, 1), .5, .35, .12, .22) * .75); c.lay((.25, .20, .26), span(q, .55, 1) * .85, 'times'); c.lay((.5, .42, .5), span(np.abs(c.u - .5), .2, .5) * .6, 'times')
	k.m.surf(tube(P, [(0, r, r), (1, r, r)], front=(0, -1, 0)), 5, n, paint, bones, fine=2.0, share=share, off=None); return P[0]

def pendant(k, at, paint, size=.05, shape='disc', name='pendant', share=None, stiff=.22, parent='chest'):
	"""What hangs on the beads (or, `parent`, from an ear)"""
	j = swing(k, name, V(*at) + V(0, .012, 0), size * 2.2, parent, stiff, 1.2); at = V(*at) + V(0, -.006, 0)
	if shape == 'disc': c = at - V(0, 0, size * 1.05); fn = lambda u, v: (lambda a, b: np.stack([c[0] + np.sin(a) * np.sin(b) * size, c[1] - np.cos(b) * size * .34, c[2] + np.cos(a) * np.sin(b) * size], -1))(np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8') * math.pi); k.m.surf(fn, 12, 6, paint, tuple(j), fine=2.0, share=share, off=tuple(c))
	else: k.m.surf(lock([at, at - V(size * .10, .01, size), at - V(-size * .15, .0, size * 2.2)], size * .42, .8), 6, 5, paint, tuple(j), fine=1.8, share=share)

def cord(k, a, b, r, paint, bones, share='cord'): k.m.surf(tube([a, (V(*a) + V(*b)) / 2, b], [(0, r, r), (1, r, r)], front=(0, -1, 0) if abs(V(*b)[1] - V(*a)[1]) < .7 * np.linalg.norm(V(*b) - V(*a)) else (0, 0, 1)), 5, 2, paint, bones, fine=.5, share=share)

def satchel(k, turn=1.05, wide=.21, high=.19, deep=.10, colour='#8a5a36', flap=None, metal_='#d8a24a', band=True, z=None, name='satchel', more=None, team=False, side=1):
	"""A bag on a strap: its flap is folded over and buckled"""
	z = k.hp + .035 if z is None else z; at = spot(k, turn, z, deep * .62 + .035); a = turn * math.pi / 2; out = (math.sin(a), -math.cos(a), 0); j = tuple(swing(k, name, at + V(0, 0, .03), high, 'hips', .20, 1.8, tuple(V(*out) * .01)))
	hide = lambda c: (leather(c, colour), c.flat(), stitches(c, [(-c.wide * .5, c.tall * .90), (c.wide * .5, c.tall * .90)]), c.lay('#1c1210', span(c.v, .85, 1.0) * .35))
	k.m.surf(box(at, wide, high, deep, out), 12, 6, hide, j, fine=1.2, off=None); o = V(*out); s = V(math.cos(a), math.sin(a), 0)
	def lid(u, v): x = np.asarray(u, 'f8') * 2 - 1; v = np.asarray(v, 'f8'); t = v * 1.0; r = np.interp(t, (0, .22, .34, 1), (-.50, .30, .66, .70)) * deep; q = np.interp(t, (0, .22, .34, 1), (.004, .012, -.012, -high * .60)) - .020 * (1 - x ** 2) * span(t, .5, 1); return at + s * (x * wide * .545)[..., None] + o * (r - .012 * x ** 2 * deep / .1)[..., None] + V(0, 0, 1) * q[..., None]
	def front(c): leather(c, flap or colour, worn=.9); c.flat(); border(c, 'lrb', .010, metal_, .9, high=.004); stitches(c, [(-c.wide * .42, c.tall * .36), (-c.wide * .42, c.tall * .88), (c.wide * .42, c.tall * .88), (c.wide * .42, c.tall * .36)]); ribbon(c, [(0, c.tall * .30), (0, c.tall * .96)], .030, rgb(colour) * .55, 1, .006); gem(c, 0, c.tall * .80, .020, .020, metal_, tuple(rgb(metal_) * .5), .006); more and more(c)
	k.m.surf(lid, 5, 6, front, j, fine=1.7, both=True, team=team, off=tuple(at - o * .05)); band and strap(k, hide, side, share=name + ' strap')

def pouch(k, turn, r=.052, colour='#7a5236', tie='#d8a24a', z=None, name=None, long=1.25):
	"""A purse drawn shut"""
	z = k.hp + .035 if z is None else z; name = name or 'pouch%d' % round(turn * 100); at = spot(k, turn, z, r * .9 + .030); j = tuple(swing(k, name, at + V(0, 0, .02), r * 2.6)); turned(k, at, [(-.03, r * .46), (-.012, r * .62), (.014, r * .34), (r * .7, r * .92), (r * 1.4 * long, r * 1.06), (r * 2.0 * long, r * .74), (r * 2.2 * long, .002)], lambda c: (leather(c, colour), c.flat(), c.lay(rgb(colour) * .4, np.exp(-((np.mod(c.u * 9, 1) - .5) / .14) ** 2) * span(c.v, .45, .2) * .7), metal(c, tie, np.exp(-((c.v - .20) / .035) ** 4)), c.lay('#fff0d8', bump(c.u, c.v, .5, .62, .10, .10) * .18)), j, 9, share='pouch' + colour + str(r))

def gourd(k, turn, r=.062, colour='#c8883c', band='#7a3428', z=None, name=None, glow=None):
	"""Something to drink, in a gourd corked and corded"""
	z = k.hp + .03 if z is None else z; name = name or 'gourd%d' % round(turn * 100); at = spot(k, turn, z, r + .034); j = tuple(swing(k, name, at + V(0, 0, .04), r * 3.6, weight=2.0)); turned(k, at, [(-.045, .001), (-.044, r * .26), (-.012, r * .30), (.0, r * .36), (r * .55, r * .66), (r * .95, r * .60), (r * 1.25, r * .52), (r * 1.9, r * .98), (r * 2.7, r * 1.02), (r * 3.3, r * .62), (r * 3.45, .001)], lambda c: (wood(c, colour), c.flat(), cloth(c, band, np.exp(-((c.v - .47) / .045) ** 4), weave=0), c.lay('#4a3020', span(c.v, .12, .08)), c.lay('#fff4d8', bump(c.u, c.v, .5, .70, .07, .10) * .55), glow and c.lay(glow, span(c.v, .60, .66) * (np.abs(np.mod(c.u * 6, 1) - .5) < .12)), glow and put(c, 'glow', .8, span(c.v, .60, .66) * (np.abs(np.mod(c.u * 6, 1) - .5) < .12))), j, 11, share='gourd' + colour)

def book(k, turn, colour='#7a2f36', metal_='#d8a24a', wide=.13, high=.17, deep=.055, z=None, mark=None, name='book'):
	"""A book on a chain, its boards bound in metal"""
	z = k.hp + .015 if z is None else z; at = spot(k, turn, z, deep * .6 + .034); a = turn * math.pi / 2; out = (math.sin(a), -math.cos(a), 0); j = tuple(swing(k, name, at + V(0, 0, .04), high, stiff=.18)); k.m.surf(box(at, wide, high, deep, out, 9.0), 16, [0, .03, .08, .5, .92, .97, 1], lambda c: (leather(c, '#e8dcc0'), c.lay('#a89470', np.exp(-(np.mod(c.u * 90, 1) - .5) ** 2 / .03) * .5), c.flat(), leather(c, colour, 1 - span(np.abs(np.abs(c.u - .5) - .25), .055, .045)), [border_corner(c, x, metal_) for x in (.5,)], gem(c, 0, c.tall * .5, .030, .030, mark or metal_, metal_, .008, .5 if mark else 0)), j, fine=2.0, off=None); cord(k, at + V(0, 0, .05), at + V(0, 0, -.004), .008, lambda c: metal(c, metal_), j)
def border_corner(c, x, m): d = np.maximum(np.abs(c.u - x) * c.wide - c.wide * .12, np.abs(c.v - .5) * c.tall - c.tall * .36); on = span(np.abs(c.u - x), .20, .185) * (d > 0) * (np.abs(np.abs(c.u - x) * c.wide - c.wide * .19) + np.abs(np.abs(c.v - .5) * c.tall - c.tall * .46) < .045); metal(c, m, on * 1.0)

def name_tag(c, colour):
	"""A little plate of clay with a name scratched in it: whose it was is dead"""
	bone(c, colour)
	c.flat()
	for i, q in enumerate((.42, .56, .70)):
		c.lay('#3a2622', np.exp(-((c.v - q + .02 * np.sin(c.u * 70 + i * 2)) / .022) ** 2) * span(np.abs(np.mod(c.u * 2, 1) - .5), .36, .28) * .85)
	c.lay('#5a3a30', span(np.minimum(c.v, 1 - c.v), .10, .02) * .7)

def charms(k, name, at, things, long=.26, parent='hips', stiff=.05, r=.006, string='#c8b088', joints=3, weight=1.0):
	"""A string with things on it (each: 'tooth', 'bead', 'coin', 'feather', 'bell', 'shell', 'tag', and its colour), one under the other"""
	at = V(*at); pts = [tuple(at - V(0, 0, long * t)) for t in np.linspace(0, 1, joints + 1)]; j = tuple(k.rig.chain(name, parent, pts, stiff=stiff, thick=.02, weight=weight, hang=1.0, drop=1.0)); k.m.surf(tube([pts[0], pts[1], pts[-1]], [(0, r, r), (1, r, r)]), 4, 4, lambda c: cloth(c, string, weave=0), j, fine=.5, share='string'); n = len(things)
	for i, (kind, colour) in enumerate(things):
		p = at - V(0, 0, long * (i + .45) / n); room = long / n
		if kind == 'bead': turned(k, p, [(-.018, .004), (-.012, .015), (0, .020), (.012, .015), (.018, .004)], lambda c, q=colour: (metal(c, q, much=.5), c.lay('#ffffff', bump(c.u, c.v, .5, .35, .08, .14) * .7)), j, 7, share='bead' + colour)
		elif kind == 'coin': fn = lambda u, v, p=p: (lambda a, b: np.stack([p[0] + np.sin(a) * np.sin(b) * .030, p[1] - np.cos(b) * .009, p[2] + np.cos(a) * np.sin(b) * .030], -1))(np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8') * math.pi); k.m.surf(fn, 9, 4, lambda c, q=colour: (metal(c, q), c.flat(), c.lay(rgb(q) * .4, np.exp(-((np.abs(c.v - .5) - .28) / .03) ** 2) * .8), c.lay(rgb(q) * .3, span(np.minimum(c.v, 1 - c.v), .09, .06))), j, fine=2.0, share='coin' + colour, off=tuple(p))
		elif kind == 'bell': turned(k, p + V(0, 0, .02), [(0, .004), (.006, .014), (.026, .020), (.046, .030), (.050, .001)], lambda c, q=colour: (metal(c, q), c.lay('#201418', span(c.v, .90, .95))), j, 8, share='bell' + colour)
		else:
			l, w, f = dict(tooth=(room * 1.25, .015, .8), feather=(room * 1.9, .034, .22), shell=(room * .9, .028, .55), leaf=(room * 1.3, .030, .25), tag=(room * .92, .030, .30))[kind]; s = -1 if i % 2 else 1; look = dict(tooth=lambda c, q=colour: (bone(c, q), c.lay('#6a4a34', span(c.v, .14, .0) * .8)), feather=lambda c, q=colour: (c.lay(q, 1), c.lay('#2c2024', span(c.v, .62, .72)), c.lay('#fff6e4', np.exp(-(np.mod(c.u * 2, 1) - .5) ** 2 / .003) * .7), c.lay((.7, .6, .6), np.exp(-(np.mod(c.v * 12, 1) - .5) ** 2 / .02) * .5, 'times')), shell=lambda c, q=colour: (bone(c, q), c.lay(rgb(q) * .5, np.exp(-((np.mod(c.u * 8, 1) - .5) / .14) ** 2) * .5)), leaf=lambda c, q=colour: (cloth(c, q, weave=0),), tag=lambda c, q=colour: name_tag(c, q))[kind]
			k.m.surf(lock([p, p - V(-s * .012, 0, l * .5), p - V(-s * .016, 0, l)], w, f, tip=dict(shell=.4, tag=.9).get(kind, .05)), 6 if f > .4 else 4, 5, look, j, fine=1.4, share=kind + colour)

def braid(k, name, pts, wide, base, light, ring='#d8a24a', stiff=.10, mirror=False, joints=3, tuft=True):
	"""A plait (`pts` in heads), thick as a rope, tied off"""
	q = curve([k.H(*p) for p in pts], 5); st = np.concatenate([[0], np.linalg.norm(np.diff(q, axis=0), axis=1).cumsum()]); get = lambda t: tuple(np.interp(t * st[-1], st, q[:, i]) for i in range(3)); at = [get(t) for t in np.linspace(0, 1, joints + 1)]; j = tuple(k.rig.chain(name + ('.l' if mirror else ''), 'head', at, stiff=stiff, thick=.02)); mirror and k.rig.chain(name + '.r', 'head', [(-x, y, z) for x, y, z in at], stiff=stiff, thick=.02)
	r = wide * k.hd.h; n = max(3, int(st[-1] / r / 1.3))
	def paint(c): s = np.mod(c.u * 2, 1) - .5; strands(c, base, light, 14); c.flat(); z = np.mod(c.v * n + np.abs(s) * 1.1, 1); c.lay(rgb(base) * .30, np.exp(-((z - .5) / .10) ** 2) * .85); c.lay(rgb(base) * .30, np.exp(-(s / .05) ** 2) * .6); c.lay(light, bump(z, 0 * z, .95, 0, .16, 1) * .35); metal(c, ring, np.exp(-((c.v - .86) / .035) ** 4))
	k.m.surf(tube(q[::2] if len(q) > 6 else q, [(0, r * .8, r * .7), (.15, r, r * .85), (.80, r * .72, r * .62), (.88, r * .60, r * .55), (.94, r * .85, r * .7), (1, .002, .002)]), 7, 12, paint, j + ('head',), mirror=mirror, fine=1.3, share=name)

def roll(k, colour='#8a7a5a', tie='#5a3a28', z=None, wide=.40, r=.075, by=.02, more=None, bones='chest', team=False, up=True):
	"""A blanket rolled and strapped across the back"""
	z = k.ch + .18 if z is None else z; w, f, b, y = k.round_(min(z, k.nk - .05)); c0 = V(0, y + b + r + by, z); q = lambda x: c0 + V(x, .012 * math.cos(x * 6), -.02 * abs(x) / wide)
	def paint(c): cloth(c, colour, weave=.3); c.flat(); e = c.v; [c.lay(rgb(colour) * .35, np.exp(-((np.mod(c.u * 3 + .2, 1) - .5) / .03) ** 2) * .7)]; more and more(c); [leather(c, tie, np.exp(-((e - x) / .028) ** 4)) for x in (.25, .75)]; c.lay(rgb(colour) * .3, span(np.minimum(e, 1 - e), .045, .02)); c.lay('#f0e0c0', np.exp(-((np.minimum(e, 1 - e) - .016) / .006) ** 2) * .7)
	k.m.surf(tube([q(-wide / 2), q(-wide / 4), q(0), q(wide / 4), q(wide / 2)], [(0, .001, .001), (.012, r * .80, r * .80), (.05, r * .98, r * .98), (.5, r, r), (.95, r * .98, r * .98), (.988, r * .80, r * .80), (1, .001, .001)], front=(0, 1, 0)), 11, [0, .012, .05, .22, .28, .5, .72, .78, .95, .988, 1], paint, bones, fine=1.2, team=team, off=None)

def coil(k, turn, r=.085, thick=.017, colour='#c8a468', z=None, name=None, loops=3):
	"""Rope, wound and hung"""
	z = k.hp + .03 if z is None else z; name = name or 'coil%d' % round(turn * 100); at = spot(k, turn, z, .045); a = turn * math.pi / 2; s = V(math.cos(a), math.sin(a), 0); o = V(math.sin(a), -math.cos(a), 0); j = tuple(swing(k, name, at + V(0, 0, .02), r * 2.4, stiff=.14)); P = [at - V(0, 0, r * 1.05) + s * math.sin(t) * r * .82 + V(0, 0, math.cos(t) * r * 1.2) + o * (.013 * math.sin(t * .5 + .4) + .008 * t / math.tau * 2) for t in np.linspace(0, math.tau * loops, 11 * loops)]
	k.m.surf(tube(P, [(0, thick, thick), (1, thick, thick)], front=tuple(o), straight=True), 5, 11 * loops, lambda c: (wood(c, colour), c.lay('#5a3c20', np.exp(-((np.mod(c.v * 90 + c.u * 2, 1) - .5) / .15) ** 2) * .75)), j, fine=.7, off=None)

def scrolls(k, turn, colour='#e8d8b0', cap='#d8a24a', z=None, n=2, name=None, r=.030, long=.24):
	"""Cases of rolled writing, hung slantwise"""
	z = k.hp + .035 if z is None else z; name = name or 'scroll%d' % round(turn * 100); a = turn * math.pi / 2; s = V(math.cos(a), math.sin(a), 0); at = spot(k, turn, z, r + .036); j = tuple(swing(k, name, at + V(0, 0, .02), long, stiff=.16))
	for i in range(n): p = at + s * (i - (n - 1) / 2) * r * 2.3 - V(0, 0, i * .03); turned(k, p, [(0, .001), (.002, r * .9), (.012, r * 1.15), (.030, r * 1.15), (.034, r * .95), (long - .034, r * .95), (long - .030, r * 1.15), (long - .012, r * 1.15), (long - .002, r * .9), (long, .001)], lambda c: (leather(c, colour), c.flat(), metal(c, cap, span(np.abs(c.v - .5), .34, .37)), c.lay('#a8402c', bump(c.u, c.v, .5, .5, .10, .07)), c.lay(rgb(colour) * .45, np.exp(-((np.mod(c.u, 1) - .72) / .015) ** 2) * .7)), j, 8, share='scroll' + colour, axis=(s[0] * .35, s[1] * .35, -1))

def ruff(k, paint, wide=1.0, high=.10, by=.05, low=.075, bones=('chest', 'neck', 'shoulder.l')):
	"""A thick collar of fur or feathers that lies over the shoulders"""
	k.over(lambda u: k.nk - .004 + 0 * u, lambda u: k.nk - low - .05 * np.sin(u * math.pi), lambda u, v: by * (.35 + np.sin(np.clip(v, 0, 1) * math.pi) ** .6), paint, 11, 5, 1.5, .02, bones=bones)

for f in (satchel, pouch, gourd, book, charms, braid, roll, coil, scrolls, beads, pendant, strap, ruff): setattr(Kin, f.__name__, f)
Kin.spot = spot
