"""The clips of each way of fighting, by the names the client plays a character by (`Idle_A`, `Running_A`, `Death_A`…)"""
import math
from motion import *

def struck(actor, clip, wound=.10, deep=.10, wait=.30, much=1.16, low=.022, fast=.80):
	"""A blow as it is felt: a short wind-up that hangs a moment, the blow itself in three frames, then the end of it held, deep, still
	sinking, for as long as cloth takes to catch up; and home. `wound`: how long before the hit it was still wound up, `deep`: how long after it
	was all the way through (both in the clip as it was said), `wait`: how long it is held"""
	b, was, old, h0 = actor.base, clip.fn, clip.long, clip.hit; a0, f0 = h0 - wound, h0 + deep; a1 = a0 * fast; h1 = a1 + .05 + .085; f1 = h1 + .085; e1 = f1 + wait; long = e1 + max(old - f0 - .06, .22) * .95
	new, then = np.array([0, a1, a1 + .05, h1, f1, e1, long]), np.array([0, a0 - .012, a0, h0, f0, min(f0 + .06, old), old]); more = [('hit', h1)] + [(k, float(np.interp(t, then, new))) for k, t in clip.marks if k != 'hit']
	def fn(t):
		p = was(float(np.interp(t, new, then))); q = smooth((t - a1 - .05) / .10) * (1 - smooth((t - e1) / (long - e1))); w = smooth(t / a1) * (1 - smooth((t - a1 - .05) / .08)); k = 1 + (much - 1) * q + .08 * w; sink = smooth((t - f1) / wait) * q; shake = math.exp(-(t - h1) / .09) * math.sin((t - h1) * 62) * (t > h1)
		for name in ('hipr', 'spn', 'cst', 'hed'):
			if name in p: p[name] = tuple(z + (x - z) * k for x, z in zip(p[name], b[name]))
		if 'cst' in p: p['cst'] = add(p['cst'], (2.4 * shake + 2.0 * sink, 0, 1.2 * shake))
		if 'hip' in p: p['hip'] = add(p['hip'], (0, .012 * sink, -low * q - .016 * sink))
		if 'rh' in p: p['rh'] = add(p['rh'], (0, 0, -.020 * sink + .010 * shake))
		return p
	return Clip(clip.name, long, fn, hit=h1, marks=more)
def blows(actor, clips, **how): return [struck(actor, c, **how) for c in clips]

def breathe(actor, long=2.6, deep=1.0, sway=1.0, extra=None):
	"""Two breaths: on the first the weight settles on one leg, on the second it is shifted and something is looked for off to a side"""
	b = actor.base; lap = long * 2
	def fn(t):
		p = t / long * math.tau; s, c = math.sin(p), math.cos(p); late = math.sin(p - 0.7); w = math.sin(p / 2); look = smooth((t / lap - .46) / .10) * (1 - smooth((t / lap - .80) / .12)); glance = smooth((t / lap - .10) / .08) * (1 - smooth((t / lap - .30) / .10))
		out = dict(hip=add(b['hip'], (0.026 * sway * w, 0.006 * s, -0.014 * deep * (1 - c) / 2 - 0.004 - .010 * look)), hipr=add(b['hipr'], (0, 2.4 * sway * w, 1.6 * sway * w)), spn=add(b['spn'], (0.8 * deep * c, 2.0 * look, -1.4 * sway * w)),
			cst=add(b['cst'], (-2.4 * deep * s, 1.0 * sway * math.sin(p + 0.5) + 5 * look - 3 * glance, -0.8 * sway * w)), hed=add(b['hed'], (1.4 * deep * late + 2 * look, 17 * look - 11 * glance, 2.5 * look)),
			rsh=(b['rsh'][0], b['rsh'][1] + 2.6 * deep * s), lsh=(b['lsh'][0], b['lsh'][1] + 2.6 * deep * s),
			rh=add(b['rh'], (0.010 * s, 0.012 * late, 0.024 * deep * late)), lh=add(b['lh'], (0.010 * s, 0.012 * late, 0.024 * deep * late)))
		return {**out, **(extra(t, out) if extra else {})}
	return Clip('Idle_A', lap, fn, True)

def flinch(actor):
	b = actor.base
	return Clip('Hit_A', 0.42, keys((0, dict(hip=b['hip'], cst=b['cst'], hed=b['hed'], spn=b['spn'], rh=b['rh'], lh=b['lh'])),
		(0.09, dict(hip=add(b['hip'], (0, -0.10, -0.05)), spn=add(b['spn'], (-8, 10, 0)), cst=add(b['cst'], (-14, 16, 6)), hed=add(b['hed'], (16, -14, 6)), rh=add(b['rh'], (0.12, 0.08, 0.10)), lh=add(b['lh'], (0.12, 0.05, 0.12)))),
		(0.42, dict(hip=b['hip'], cst=b['cst'], hed=b['hed'], spn=b['spn'], rh=b['rh'], lh=b['lh']))))

def fall(actor, back=True, long=1.5, drop=0.0):
	"""Struck, he stands a moment, his knees give, and he goes down and lies"""
	b = actor.base; hip = actor.rig['hips'].z; leg = actor.rig.leg
	lie = (0.135 + drop - hip) / leg
	free = dict(grip=(0,), rfree=(0.6,), lfree=(1,))
	if back:
		return Clip('Death_A', long, keys((0, {**{k: b[k] for k in ('hip', 'hipr', 'spn', 'cst', 'hed', 'rh', 'lh', 'lf', 'rf', 'lfr', 'rfr', 'grip', 'rfree', 'lfree', 'rp', 'lp', 'rw')}}),
			(0.14, dict(hip=add(b['hip'], (0, -0.10, -0.06)), hipr=(-6, 8, 0), cst=(-22, 14, 6), hed=(-14, -10, 0), rh=(0.55, 0.30, 0.15), lh=(0.60, 0.25, 0.10), **free)),
			(0.42, dict(hip=(0.04, -0.26, -0.24), hipr=(-14, 12, 4), spn=(6, 0, 0), cst=(6, 10, 8), hed=(24, 4, 0), rh=(0.62, 0.42, -0.25), lh=(0.70, 0.25, -0.35), rf=(0.03, 0.05, 0), lf=(0.06, 0.22, 0), lfr=(0, 18, 0), rfr=(0, 22, 0))),
			(0.74, dict(hip=(0.05, -0.62, lie * 0.86), hipr=(-52, 14, 4), spn=(14, 0, 0), cst=(16, 4, 0), hed=(30, 0, 0), rh=(0.80, 0.30, 0.25), lh=(0.85, 0.30, 0.05), lf=(0.14, 0.38, 0.03), rf=(0.10, 0.22, 0.0), lfr=(-14, 30, 0), rfr=(0, 34, 0), rp=(0.6, -0.6, -0.4))),
			(0.92, dict(hip=(0.05, -0.80, lie), hipr=(-86, 14, 0), spn=(2, 0, 0), cst=(-2, 0, 0), hed=(-8, 6, 0), rh=(0.88, 0.05, 0.42), lh=(0.90, 0.02, -0.10), lf=(0.20, 0.36, 0.06), rf=(0.14, 0.10, 0.02), lfr=(-38, 40, 0), rfr=(-10, 40, 0), rw=(0.7, 0.2, 0.7))),
			(1.04, dict(hip=(0.05, -0.82, lie + 0.035), hipr=(-83, 14, 0), spn=(6, 0, 0), hed=(6, 10, 0), rh=(0.88, 0.10, 0.42), lh=(0.90, 0.08, -0.10))),
			(1.20, dict(hip=(0.05, -0.83, lie), hipr=(-88, 14, 0), spn=(0, 0, 0), cst=(-3, 0, 0), hed=(-6, 24, 0), rh=(0.90, -0.06, 0.40), lh=(0.92, -0.08, -0.14), lf=(0.22, 0.32, 0.05), rf=(0.18, 0.02, 0.05), lfr=(-52, 46, 0), rfr=(-46, 46, 0), rw=(0.95, 0.10, 0.30))),
			(long, dict(hed=(-6, 30, 0), rw=(0.99, -0.06, 0.10)))))
	return Clip('Death_A', long, keys((0, {k: b[k] for k in ('hip', 'hipr', 'spn', 'cst', 'hed', 'rh', 'lh', 'lf', 'rf', 'lfr', 'rfr', 'grip', 'rfree', 'lfree', 'rp', 'lp', 'rw')}),
		(0.14, dict(hip=add(b['hip'], (0, 0.04, -0.08)), cst=(26, -14, 0), hed=(20, 0, 0), rh=(0.3, 0.45, -0.45), lh=(0.0, 0.40, -0.45), **free)),
		(0.50, dict(hip=(0, 0.02, -0.52), hipr=(10, -8, 0), spn=(10, 0, 0), cst=(22, -8, 6), hed=(26, 0, 6), rh=(0.45, 0.30, -0.75), lh=(0.15, 0.45, -0.45), lf=(0.02, 0.10, 0), rf=(0.02, -0.28, 0.02), rfr=(48, 10, 0))),
		(0.66, dict(hip=(0, 0.04, -0.56), hipr=(16, -8, 0), rf=(0.02, -0.34, 0.03), rfr=(70, 10, 0), lf=(0.02, -0.12, 0.02), lfr=(48, 10, 0))),
		(0.94, dict(hip=(0, 0.24, lie + 0.02), hipr=(74, -10, 0), spn=(4, 0, 0), cst=(2, 0, 0), hed=(-20, 20, 0), rh=(0.62, 0.20, 0.42), lh=(0.70, 0.10, 0.05), rf=(0.10, -0.52, 0.02), lf=(0.08, -0.40, 0.03), rfr=(80, 14, 0), lfr=(78, 14, 0), rp=(0.8, 0.2, -0.4), lp=(0.8, 0.2, -0.4))),
		(1.06, dict(hip=(0, 0.26, lie + 0.045), hipr=(80, -10, 0), hed=(-24, 24, 0))),
		(1.22, dict(hip=(0, 0.27, lie), hipr=(86, -10, 0), spn=(0, 0, 0), cst=(0, 0, 0), hed=(-10, 40, 0), rh=(0.60, 0.10, 0.46), lh=(0.72, 0.06, 0.0), rf=(0.14, -0.62, 0.0), lf=(0.10, -0.58, 0.0), rfr=(86, 20, 0), lfr=(86, 20, 0))),
		(long, dict(hed=(-8, 46, 0)))))

def back_to(b, *names): return {k: b[k] for k in names}
ALL = ('hip', 'hipr', 'spn', 'cst', 'hed', 'rh', 'lh', 'rw', 'lw', 're', 'rp', 'lf', 'rf', 'lfr', 'rfr')

def one_handed(actor):
	"""Three blows with a blade in the right hand, the left keeping its guard, and a great one from over the head"""
	b = actor.base; g = back_to(b, *ALL); L = b['lh']
	chop = Clip('Melee_1H_Attack_Chop', 0.9, keys((0, g),
		(0.20, dict(hip=add(b['hip'], (-0.02, -0.10, -0.02)), hipr=(-4, -22, 0), spn=(-4, -10, 0), cst=(-10, -26, -4), hed=(4, 40, 0), rh=(0.42, -0.12, 0.62), rw=(0.05, -0.62, 0.75), rp=(1, -0.2, 0), lh=add(L, (0.0, 0.10, 0.12)), rf=(0.02, -0.16, 0), lf=(0, 0.02, 0))),
		(0.32, dict(hip=add(b['hip'], (-0.02, -0.12, -0.03)), cst=(-13, -30, -4), rh=(0.40, -0.18, 0.68), rw=(0.05, -0.75, 0.62), lf=(0, 0.14, 0.09))),
		(0.42, dict(hip=add(b['hip'], (0.02, 0.16, -0.12)), hipr=(9, 16, 0), spn=(8, 10, 0), cst=(16, 22, 6), hed=(-14, -34, 0), rh=(0.02, 0.92, -0.05), rw=(-0.05, 0.92, 0.25), lh=add(L, (0.12, -0.25, 0.0)), lf=(0, 0.30, 0), rf=(0.02, -0.18, 0), rfr=(24, 12, 0))),
		(0.52, dict(hip=add(b['hip'], (0.02, 0.18, -0.15)), hipr=(12, 22, 0), cst=(24, 30, 8), rh=(-0.22, 0.62, -0.62), rw=(-0.45, 0.70, -0.30), rfr=(30, 12, 0))),
		(0.62, dict(hip=add(b['hip'], (0.02, 0.17, -0.15)), cst=(24, 30, 8), rh=(-0.24, 0.58, -0.64), lf=(0, 0.30, 0), rf=(0.02, -0.18, 0))),
		(0.76, dict(lf=(0, 0.12, 0.05), rf=(0.01, -0.06, 0.0), rfr=(8, 10, 0))), (0.9, g)), hit=0.42)
	slice_ = Clip('Melee_1H_Attack_Slice_Diagonal', 0.9, keys((0, g),
		(0.22, dict(hip=add(b['hip'], (0.02, -0.06, -0.06)), hipr=(2, 26, 0), spn=(4, 12, 0), cst=(6, 30, 6), hed=(-6, -44, 0), rh=(-0.62, 0.42, 0.10), rw=(-0.85, -0.10, 0.45), rp=(0.8, 0.3, 0.2), lh=add(L, (0.22, -0.25, -0.05)), lf=(0, -0.08, 0), rf=(0, 0.05, 0))),
		(0.32, dict(cst=(7, 34, 6), rh=(-0.66, 0.38, 0.14), rw=(-0.90, -0.25, 0.40), rf=(0.02, 0.15, 0.08))),
		(0.42, dict(hip=add(b['hip'], (-0.02, 0.14, -0.11)), hipr=(6, -12, 0), spn=(4, -10, 0), cst=(8, -18, -4), hed=(-8, 24, 0), rh=(0.35, 0.90, -0.05), rw=(0.10, 0.98, 0.10), rf=(0.04, 0.28, 0), lf=(0, -0.20, 0), lfr=(26, 10, 0))),
		(0.54, dict(hip=add(b['hip'], (-0.03, 0.14, -0.12)), hipr=(6, -26, 0), cst=(6, -34, -8), rh=(0.92, 0.25, 0.02), rw=(0.95, 0.05, 0.25), lh=add(L, (0.1, -0.1, 0)))),
		(0.64, dict(rh=(0.90, 0.18, 0.0), rw=(0.92, -0.10, 0.3), rf=(0.04, 0.28, 0), lf=(0, -0.20, 0))), (0.78, dict(rf=(0.02, 0.10, 0.05), lf=(0, -0.06, 0), lfr=(8, 10, 0))), (0.9, g)), hit=0.42)
	stab = Clip('Melee_1H_Attack_Stab', 0.85, keys((0, g),
		(0.20, dict(hip=add(b['hip'], (-0.02, -0.12, -0.05)), hipr=(0, -30, 0), cst=(-2, -26, 0), hed=(0, 50, 0), rh=(0.42, -0.35, -0.22), rw=(-0.10, 0.98, 0.12), rp=(0.5, -1, 0.3), lh=add(L, (0, 0.12, 0.10)), rf=(0.02, -0.12, 0))),
		(0.30, dict(rh=(0.42, -0.42, -0.20), lf=(0, 0.16, 0.07))),
		(0.39, dict(hip=add(b['hip'], (0.0, 0.24, -0.16)), hipr=(8, 18, 0), cst=(12, 26, 0), hed=(-12, -40, 0), rh=(0.0, 0.99, 0.08), rw=(-0.02, 1, 0.02), lh=add(L, (0.18, -0.35, -0.05)), lf=(0, 0.38, 0), rf=(0.02, -0.22, 0), rfr=(30, 14, 0))),
		(0.50, dict(hip=add(b['hip'], (0.0, 0.25, -0.17)), rh=(0.0, 0.97, 0.05), lf=(0, 0.38, 0), rf=(0.02, -0.22, 0))), (0.70, dict(lf=(0, 0.14, 0.05), rf=(0.01, -0.08, 0), rfr=(8, 10, 0))), (0.85, g)), hit=0.39)
	great = Clip('Melee_2H_Attack_Slice', 1.05, keys((0, g),
		(0.26, dict(hip=add(b['hip'], (0, -0.04, -0.20)), hipr=(14, -30, 0), cst=(16, -30, 0), hed=(-14, 44, 0), rh=(0.40, -0.45, -0.45), rw=(0.3, -0.85, -0.2), lf=(0, 0.02, 0), rf=(0.02, -0.10, 0))),
		(0.44, dict(hip=add(b['hip'], (0, 0.10, 0.30)), hipr=(-6, -4, 0), cst=(-18, -8, 0), hed=(6, 10, 0), rh=(0.20, 0.10, 0.92), rw=(0, -0.45, 0.9), rp=(1, 0.1, 0), lh=add(L, (0.25, -0.1, 0.35)), lf=(0.02, 0.16, 0.30), rf=(0.02, -0.12, 0.26), lfr=(24, 8, 0), rfr=(40, 8, 0))),
		(0.58, dict(hip=add(b['hip'], (0, 0.30, -0.24)), hipr=(16, 12, 0), spn=(10, 4, 0), cst=(28, 14, 0), hed=(-26, -20, 0), rh=(-0.05, 0.88, -0.42), rw=(-0.05, 0.95, -0.25), lf=(0.03, 0.44, 0), rf=(0.03, 0.02, 0), lfr=(0, 10, 0), rfr=(22, 10, 0))),
		(0.76, dict(hip=add(b['hip'], (0, 0.30, -0.27)), cst=(30, 14, 0), rh=(-0.08, 0.80, -0.55), lf=(0.03, 0.44, 0), rf=(0.03, 0.02, 0))), (0.92, dict(lf=(0.01, 0.16, 0.05), rf=(0.01, 0.0, 0))), (1.05, g)), hit=0.58)
	return blows(actor, [chop, slice_, stab]) + [struck(actor, great, .14, .14, .34)]

def shield_up(actor):
	b = actor.base
	hold = dict(hip=add(b['hip'], (0, -0.02, -0.12)), hipr=(6, -18, 0), cst=(8, -10, 0), hed=(-8, 24, 0), lh=(-0.18, 0.62, -0.02), lp=(1, 0.1, -0.1), rh=(0.40, -0.10, -0.35), rw=(0.1, 0.75, 0.55), lf=(0.02, 0.12, 0), rf=(0.04, -0.14, 0))
	return [Clip('Melee_Blocking', 1.6, lambda t: {**hold, 'cst': add(hold['cst'], (1.2 * math.sin(t / 1.6 * math.tau), 0, 0)), 'lh': add(hold['lh'], (0, 0, 0.012 * math.sin(t / 1.6 * math.tau - 0.5)))}, True)]

def cheer(actor):
	b = actor.base; g = back_to(b, 'hip', 'hipr', 'cst', 'hed', 'rh', 'lh', 'rw', 'jaw', 'rp')
	up = dict(hip=add(b['hip'], (0, 0, 0.02)), cst=(-14, 6, 0), hed=(-12, 0, 0), rh=(0.22, 0.10, 0.94), rw=(0.05, 0.15, 1), rp=(1, 0, -0.2), jaw=(22,), lh=add(b['lh'], (0.15, 0.05, 0.10)))
	low = {**up, 'hip': add(b['hip'], (0, 0, -0.07)), 'rh': (0.32, 0.15, 0.62), 'cst': (-4, 4, 0)}
	return Clip('Cheer', 1.8, keys((0, g), (0.18, dict(hip=add(b['hip'], (0, 0, -0.10)), cst=(12, 0, 0), rh=add(b['rh'], (0, 0, -0.05)))), (0.42, up), (0.66, low), (0.88, up), (1.10, low), (1.34, up), (1.8, g)))

def swordsman(rig, **more):
	"""A blade and a shield"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.055), hipr=(2, -14, 0), spn=(2, 3, 0), cst=(4, 2, 0), hed=(-4, 9, 0), rh=(0.36, 0.42, -0.52), rw=(0.12, 0.60, 0.80), rp=(0.6, -0.8, -0.3), rfree=(0,), lh=(-0.16, 0.66, -0.36), lw=(0.04, 0.05, 1), lp=(1, -0.1, -0.35), lfree=(0,), lf=(0.03, 0.13, 0), rf=(0.05, -0.12, 0), lfr=(0, 6, 0), rfr=(0, 24, 0)), **more})
	run, fast = gait(a, 0.62, 1.38, 0.38, 0.14, 0.055, 0.10, 18, 5, 13, 0.16, 0.0, 48, 0.18)
	walk, slow = gait(a, 1.0, 0.82, 0.60, 0.10, 0.022, 0.05, 5, 5, 7, 0.10, 0.01, 30)
	return a, [breathe(a), Clip('Running_A', 0.62, run, True, speed=fast, wind=fast), Clip('Walking_A', 1.0, walk, True, speed=slow, wind=slow), *one_handed(a), *shield_up(a), flinch(a), fall(a), cheer(a)]

# ------------------------------------------------------------------ other ways of fighting

STAND = dict(lf=(0.03, 0.10, 0), rf=(0.05, -0.09, 0), lfr=(0, 8, 0), rfr=(0, 22, 0))

def common(a, run=0.62, runs={}, walk=1.0, walks={}, breath={}, back=True, drop=0.0):
	r = dict(reach=1.38, stand=0.38, lift=0.14, bounce=0.055, crouch=0.10, lean=18, sway=5, twist=13, arms=0.18, heel=48, kick=0.18); r.update(runs)
	w = dict(reach=0.82, stand=0.60, lift=0.10, bounce=0.022, crouch=0.05, lean=5, sway=5, twist=7, arms=0.10, wide=0.01, heel=30); w.update(walks)
	f1, v1 = gait(a, run, **r); f2, v2 = gait(a, walk, **w)
	return [breathe(a, **breath), Clip('Running_A', run, f1, True, speed=v1, wind=v1), Clip('Walking_A', walk, f2, True, speed=v2, wind=v2), flinch(a), fall(a, back, drop=drop)]

def pick(clips, *names): return [c for c in clips if c.name in names]
def renamed(clip, name): clip.name = name; return clip

def worker(rig, **more):
	"""A tool in the right hand, the left free"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.045), hipr=(3, -6, 0), spn=(3, 0, 0), cst=(5, 0, 0), hed=(-6, 5, 0), rh=(0.34, 0.30, -0.76), rw=(0.05, 0.92, 0.38), rfree=(0,), lh=(0.32, 0.16, -0.86), lfree=(1,), **STAND), **more})
	b = a.base; L = 1.05
	# the great swing at a tree: both hands, from over the right shoulder, the hips first
	up = dict(hip=(-0.05, -0.04, -0.05), hipr=(2, -26, 0), spn=(-2, -14, 0), cst=(-4, -28, -4), hed=(2, 52, 0), rh=(0.42, 0.18, 0.30), rw=(0.35, -0.55, 0.75), rp=(1, -0.5, -0.2), grip=(1,), at=(0, -0.22), lp=(0.3, 0.2, -1), lf=(0.05, 0.16, 0), rf=(0.08, -0.16, 0), lfr=(0, 10, 0), rfr=(0, 26, 0))
	down = {**up, 'hip': (0.04, 0.10, -0.14), 'hipr': (8, 20, 0), 'spn': (6, 12, 0), 'cst': (12, 24, 6), 'hed': (-10, -34, 0), 'rh': (-0.12, 0.80, -0.36), 'rw': (-0.60, 0.80, 0.05), 'rfr': (18, 26, 0)}
	chop = Clip('Chop', L, keys((0.0, down), (0.10, {**down, 'rh': (-0.10, 0.76, -0.33), 'rw': (-0.56, 0.80, 0.12)}), (0.52, up), (0.66, {**up, 'cst': (-6, -31, -4), 'rh': (0.42, 0.10, 0.38), 'rw': (0.35, -0.70, 0.62)}), (0.86, down), loop=L), True, hit=0.86, marks=[('hit', 0.86)])
	lift = dict(hip=(0, -0.06, -0.06), hipr=(-2, -6, 0), spn=(-6, 0, 0), cst=(-14, -4, 0), hed=(6, 6, 0), rh=(0.18, 0.12, 0.72), rw=(0.05, -0.72, 0.66), rp=(1, -0.2, 0), grip=(1,), at=(0, -0.22), lp=(1, 0, -0.2), lf=(0.08, 0.10, 0), rf=(0.08, -0.12, 0), lfr=(0, 16, 0), rfr=(0, 20, 0))
	strike = {**lift, 'hip': (0, 0.0, -0.26), 'hipr': (22, -2, 0), 'spn': (14, 0, 0), 'cst': (26, 2, 0), 'hed': (-22, 0, 0), 'rh': (0.02, 0.72, -0.60), 'rw': (-0.02, 0.98, -0.22)}
	mine = Clip('Pickaxing', 1.1, keys((0, strike), (0.10, {**strike, 'rh': (0.03, 0.70, -0.55), 'rw': (-0.02, 0.98, -0.12)}), (0.54, lift), (0.70, {**lift, 'cst': (-17, -4, 0), 'rh': (0.18, 0.02, 0.76), 'rw': (0.05, -0.85, 0.50)}), (0.90, strike), loop=1.1), True, hit=0.90, marks=[('hit', 0.90)])
	tap = dict(hip=(0, 0.02, -0.12), hipr=(10, -6, 0), spn=(6, 0, 0), cst=(12, -8, 0), hed=(-8, 14, 0), rh=(0.28, 0.42, 0.18), rw=(0.05, -0.10, 1), lh=(0.12, 0.70, -0.42), lfree=(0.4,), lw=(-1, 0.2, 0.2), rp=(1, -0.4, -0.3))
	hammer = Clip('Hammering', 0.70, keys((0, {**tap, 'rh': (0.10, 0.70, -0.24), 'rw': (-0.02, 1, 0.12), 'cst': (17, 6, 0)}), (0.08, {**tap, 'rh': (0.11, 0.68, -0.18), 'rw': (-0.02, 0.98, 0.25), 'cst': (16, 5, 0)}), (0.36, tap), (0.44, {**tap, 'rh': (0.29, 0.38, 0.22), 'rw': (0.05, -0.3, 1)}), (0.60, {**tap, 'rh': (0.10, 0.70, -0.24), 'rw': (-0.02, 1, 0.12), 'cst': (17, 6, 0)}), loop=0.70), True, hit=0.60, marks=[('hit', 0.60)])
	return a, common(a, runs=dict(arms=0.44, lean=15), walks=dict(arms=0.26)) + one_handed(a)[:3] + [chop, mine, hammer, cheer(a)]

def two_handed(rig, at=-0.24, spin=True, **more):
	"""A great blade or a hammer in both hands"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.06), hipr=(2, -22, 0), spn=(3, 4, 0), cst=(6, 4, 0), hed=(-6, 16, 0), rh=(0.06, 0.50, -0.50), rw=(0.10, 0.52, 0.85), rfree=(0,), rp=(1, -0.5, -0.4), lp=(1, -0.3, -0.5), lfree=(0,), grip=(1,), at=(0, at), lf=(0.05, 0.16, 0), rf=(0.07, -0.16, 0), lfr=(0, 6, 0), rfr=(0, 30, 0)), **more})
	b = a.base; g = back_to(b, *ALL)
	chop = Clip('Melee_2H_Attack_Chop', 1.15, keys((0, g),
		(0.28, dict(hip=add(b['hip'], (0, -0.12, 0.02)), hipr=(-4, -20, 0), spn=(-8, -4, 0), cst=(-18, -8, 0), hed=(10, 22, 0), rh=(0.10, 0.16, 0.76), rw=(0.02, -0.62, 0.72), rp=(1, 0.2, 0), lp=(1, 0.3, 0), lf=(0.04, 0.10, 0), rf=(0.06, -0.20, 0))),
		(0.42, dict(hip=add(b['hip'], (0, -0.10, 0.05)), cst=(-22, -9, 0), rh=(0.12, 0.06, 0.80), rw=(0.02, -0.85, 0.45), lf=(0.03, 0.26, 0.13), lfr=(-6, 6, 0))),
		(0.55, dict(hip=add(b['hip'], (0, 0.24, -0.20)), hipr=(14, 2, 0), spn=(12, 2, 0), cst=(26, 6, 0), hed=(-28, -4, 0), rh=(0.0, 0.88, -0.16), rw=(0, 0.72, 0.70), lf=(0.03, 0.42, 0), rf=(0.06, -0.22, 0), lfr=(0, 6, 0), rfr=(34, 20, 0))),
		(0.64, dict(hip=add(b['hip'], (0, 0.25, -0.25)), cst=(30, 6, 0), rh=(-0.02, 0.82, -0.36), rw=(0, 0.84, 0.54))),
		(0.82, dict(hip=add(b['hip'], (0, 0.24, -0.24)), cst=(29, 6, 0), rh=(-0.02, 0.82, -0.34), rw=(0, 0.84, 0.54), lf=(0.03, 0.42, 0), rf=(0.06, -0.22, 0))),
		(1.0, dict(lf=(0.04, 0.24, 0.05), rf=(0.06, -0.18, 0), rfr=(8, 28, 0))), (1.15, g)), hit=0.55)
	cut = Clip('Melee_2H_Attack_Slice', 1.1, keys((0, g),
		(0.26, dict(hip=add(b['hip'], (-0.05, -0.08, -0.06)), hipr=(4, -40, 0), spn=(2, -16, 0), cst=(4, -34, 0), hed=(-4, 74, 0), rh=(0.42, 0.10, 0.02), rw=(0.55, -0.75, 0.30), rp=(0.6, -1, 0.2), lp=(0.2, 0.4, -1), rf=(0.08, -0.18, 0))),
		(0.38, dict(cst=(4, -38, 0), rh=(0.44, 0.02, 0.04), rw=(0.45, -0.86, 0.25), lf=(0.04, 0.26, 0.08))),
		(0.52, dict(hip=add(b['hip'], (0.03, 0.18, -0.14)), hipr=(8, 6, 0), spn=(4, 10, 0), cst=(10, 14, 4), hed=(-12, -14, 0), rh=(0.0, 0.90, -0.06), rw=(0.0, 1.0, 0.04), lf=(0.05, 0.34, 0), rf=(0.08, -0.22, 0), rfr=(28, 24, 0))),
		(0.64, dict(hip=add(b['hip'], (0.04, 0.18, -0.15)), hipr=(8, 24, 0), spn=(4, 20, 0), cst=(8, 36, 6), hed=(-8, -44, 0), rh=(-0.52, 0.62, 0.02), rw=(-0.92, 0.10, 0.28))),
		(0.78, dict(rh=(-0.56, 0.52, 0.04), rw=(-0.90, -0.22, 0.34), lf=(0.05, 0.34, 0), rf=(0.08, -0.22, 0))), (0.95, dict(lf=(0.05, 0.20, 0.05), rf=(0.07, -0.17, 0), rfr=(6, 28, 0))), (1.1, g)), hit=0.52)
	out = [struck(a, chop, .13, .10, .36), struck(a, cut, .14, .12, .34)]
	if spin:
		flat = dict(rh=(0.30, 0.72, -0.12), rw=(0.45, 0.90, 0.02), cst=(10, -16, 0), spn=(4, -8, 0), hed=(-6, 20, 0))
		out.append(Clip('Melee_2H_Attack_Spin', 1.1, over(keys((0, g), (0.24, dict(hip=add(b['hip'], (0, 0, -0.12)), cst=(6, -40, 0), rh=(0.44, 0.10, 0.0), rw=(0.5, -0.8, 0.2), hed=(-4, 40, 0))), (0.40, flat), (0.80, flat), (1.1, g)),
			lambda t, p: {'hipr': (p['hipr'][0] if 'hipr' in p else 0, b['hipr'][1] + 360 * smooth((t - 0.24) / 0.62), 0), **({'lf': (0.10, 0.06, 0.05), 'rf': (0.10, 0.06, 0.02)} if 0.30 < t < 0.80 else {})}), hit=0.52))
	return a, common(a, runs=dict(arms=0.07, lean=20), walks=dict(arms=0.03)) + out + [cheer2(a)]

def cheer2(a, out=.16):
	b = a.base; g = back_to(b, *ALL); g['jaw'] = b['jaw']
	up = dict(cst=(-16, 4, 0), hed=(-10, 8, 0), rh=(out, 0.22, 0.88), rw=(0.05, 0.10, 1), rp=(1, 0, 0), lp=(1, 0, 0), jaw=(24,))
	return Clip('Cheer', 1.8, keys((0, g), (0.20, dict(hip=add(b['hip'], (0, 0, -0.10)), cst=(14, 0, 0))), (0.46, dict(up, hip=add(b['hip'], (0, 0, 0.02)))), (0.70, dict(rh=(out + .02, 0.26, 0.66), cst=(-8, 4, 0))), (0.94, up), (1.18, dict(rh=(out + .02, 0.26, 0.66), cst=(-8, 4, 0))), (1.40, up), (1.8, g)))

def gunner(rig, hold=(0.40, 0.02), kick=1.0, **more):
	"""A long gun: its stock in the right hand, its barrel on the left"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.05), hipr=(2, -24, 0), spn=(2, 6, 0), cst=(5, 4, 0), hed=(-5, 14, 0), rh=(0.20, 0.22, -0.62), rw=(0.40, -0.30, 0.86), re=(-0.75, 0.62, 0.22), rfree=(0,), rp=(1, -0.7, -0.2), lp=(0.7, -0.2, -0.8), lfree=(0,), grip=(1,), at=hold, lf=(0.04, 0.14, 0), rf=(0.07, -0.14, 0), lfr=(0, 4, 0), rfr=(0, 34, 0)), **more})
	b = a.base; g = back_to(b, *ALL)
	aim = dict(hip=add(b['hip'], (0, 0.02, -0.03)), hipr=(2, -34, 0), spn=(3, 0, 0), cst=(8, -10, -4), hed=(2, 40, 6), rh=(0.02, 0.42, -0.02), rw=(0.10, -0.20, 1), re=(-0.62, 0.78, 0.0), rp=(1, -0.3, 0.1), lp=(0.3, 0.1, -1))
	shoot = Clip('Ranged_2H_Shoot', 1.1, keys((0, g), (0.22, aim), (0.34, aim), (0.38, {**aim, 'hip': add(b['hip'], (0, -0.10 * kick, -0.05 * kick)), 'cst': (8 - 14 * kick, -10 - 6 * kick, -6), 'rh': (0.06, 0.42 - .16 * min(kick, 1.4), 0.04 * kick), 're': (-0.58, 0.74, 0.30 * kick), 'hed': (0, 42, 4 * kick), 'rfr': (0, 34, 0), 'rf': add(b['rf'], (0, -.10 * (kick - 1), 0))}), (0.52, {**aim, 'hip': add(b['hip'], (0, -0.05, -0.04)), 'cst': (2, -12, -4), 'rh': (0.04, 0.36, 0.0), 're': (-0.60, 0.78, 0.10)}), (0.74, aim), (1.1, g)), hit=0.33)
	load = dict(rh=(0.10, 0.36, -0.50), rw=(0.10, -0.72, 0.70), re=(-0.30, 0.66, 0.72), cst=(14, 2, 0), hed=(10, 12, 0), grip=(1,))
	reload_ = Clip('Ranged_2H_Reload', 1.8, keys((0, g), (0.30, load), (0.55, {**load, 'grip': (0,), 'lh': (0.10, 0.10, -0.72), 'lfree': (0.6,)}), (0.85, {**load, 'grip': (0,), 'lh': (-0.05, 0.66, 0.0), 'lfree': (0.3,)}), (1.0, {**load, 'grip': (0,), 'lh': (-0.05, 0.56, -0.12)}), (1.12, {**load, 'grip': (0,), 'lh': (-0.05, 0.68, 0.04)}), (1.35, load), (1.8, g)))
	bash = Clip('Melee_2H_Attack_Chop', 0.9, keys((0, g), (0.24, dict(cst=(-6, -34, 0), hed=(0, 40, 0), rh=(0.42, 0.0, -0.15), hip=add(b['hip'], (0, -0.08, -0.03)))), (0.42, dict(hip=add(b['hip'], (0, 0.18, -0.12)), cst=(16, 26, 0), hed=(-10, -30, 0), rh=(-0.10, 0.74, 0.04), re=(-0.95, 0.10, 0.45), rw=(0.10, 0.20, 1), lf=(0.04, 0.30, 0), rfr=(22, 30, 0))), (0.56, dict(cst=(17, 28, 0), rh=(-0.12, 0.70, 0.02))), (0.9, g)), hit=0.42)
	return a, common(a, runs=dict(arms=0.06, lean=17), walks=dict(arms=0.03)) + [shoot, reload_, bash, cheer2(a)]

def caster(rig, sway=1.0, **more):
	"""A staff in the right hand, the left for what it calls up"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.03), hipr=(2, -8, 0), spn=(3, 2, 0), cst=(5, 0, 0), hed=(-6, 6, 0), rh=(0.50, 0.46, -0.42), rw=(0.04, 0.10, 1), rp=(0.9, -0.7, -0.4), rfree=(0,), lh=(0.22, 0.36, -0.62), lp=(0.8, -0.8, -0.2), lfree=(1,), **STAND), **more})
	b = a.base; g = {**back_to(b, *ALL), 'lfree': b['lfree']}
	shoot = Clip('Ranged_Magic_Shoot', 1.0, keys((0, g),
		(0.24, dict(hip=add(b['hip'], (0, -0.12, -0.05)), hipr=(-4, -26, 0), spn=(-4, -10, 0), cst=(-10, -24, 0), hed=(4, 46, 0), rh=(0.56, 0.02, 0.10), rw=(0.12, -0.42, 0.9), lh=(0.06, 0.66, -0.06), rf=(0.05, -0.18, 0))),
		(0.34, dict(cst=(-13, -27, 0), rh=(0.56, -0.06, 0.16), rw=(0.12, -0.58, 0.8), lf=(0.03, 0.22, 0.07))),
		(0.45, dict(hip=add(b['hip'], (0, 0.18, -0.10)), hipr=(8, 14, 0), spn=(6, 8, 0), cst=(14, 18, 0), hed=(-14, -24, 0), rh=(0.10, 0.90, 0.16), rw=(0.0, 0.86, 0.52), re=(0, 0.2, -1), lh=(0.52, 0.02, -0.52), lf=(0.03, 0.30, 0), rfr=(26, 18, 0))),
		(0.60, dict(rh=(0.10, 0.88, 0.17), rw=(0, 0.84, 0.55), cst=(13, 18, 0), lf=(0.03, 0.30, 0))), (0.82, dict(lf=(0.03, 0.18, 0.04), rfr=(6, 22, 0))), (1.0, g)), hit=0.45)
	def channel(t):
		p = t / 2.0 * math.tau
		return dict(hip=(0, 0, -0.07 + 0.012 * math.sin(p)), hipr=(-2, 0, 0), spn=(-4, 0, 0), cst=(-12 + 2 * math.sin(p), 2 * math.sin(p + 1), 0), hed=(-8, 0, 2 * math.sin(p)), rh=(0.42, 0.42, 0.62 + 0.03 * math.sin(p)), rw=(0.06 * math.sin(p), -0.12, 1), rp=(1, 0, -0.3), lh=(0.46 + 0.05 * math.cos(p), 0.46, 0.56 + 0.05 * math.sin(p)), lp=(1, 0, -0.3), lf=(0.08, 0.10, 0), rf=(0.10, -0.10, 0), jaw=(8 + 4 * math.sin(p * 2),))
	raise_ = Clip('Ranged_Magic_Raise', 1.3, keys((0, g), (0.30, dict(hip=add(b['hip'], (0, 0, -0.16)), hipr=(14, 0, 0), cst=(24, 0, 0), hed=(-6, 0, 0), rh=(0.40, 0.55, -0.48), rw=(0, 0.1, 1), lh=(0.16, 0.58, -0.72))), (0.62, dict(hip=add(b['hip'], (0, 0, 0.03)), hipr=(-4, 0, 0), cst=(-18, 0, 0), hed=(-10, 0, 0), rh=(0.40, 0.36, 0.72), lh=(0.44, 0.40, 0.72), jaw=(16,))), (0.86, dict(rh=(0.40, 0.38, 0.66), lh=(0.46, 0.42, 0.66), cst=(-16, 0, 0), jaw=(12,))), (1.3, {**g, 'jaw': (0,)})), hit=0.62)
	slam = renamed(one_handed(a)[0], 'Melee_2H_Attack_Chop')
	return a, common(a, run=0.66, runs=dict(reach=1.08, arms=0.12, lean=14, lift=0.10), walks=dict(reach=0.66, arms=0.08), breath=dict(long=3.0)) + [struck(a, shoot, .11, .14, .32), Clip('Ranged_Magic_Spellcasting_Long', 2.0, channel, True), raise_, slam, cheer(a)]

def archer(rig, **more):
	"""A bow in the left hand, arrows from over the right shoulder"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.045), hipr=(2, -26, 0), spn=(2, 6, 0), cst=(4, 6, 0), hed=(-4, 14, 0), lh=(0.30, 0.42, -0.62), lw=(-0.34, 0.30, 0.9), lp=(0.9, -0.5, -0.2), lfree=(0,), rh=(0.34, 0.20, -0.80), rfree=(1,), lf=(0.04, 0.14, 0), rf=(0.07, -0.14, 0), lfr=(0, 4, 0), rfr=(0, 36, 0)), **more})
	b = a.base; g = {**back_to(b, *ALL), 'lp': b['lp'], 'rfree': b['rfree']}
	side = dict(hip=add(b['hip'], (0, 0, -0.03)), hipr=(0, -58, 0), spn=(0, -12, 0), cst=(-2, -14, 0), hed=(0, 82, 0))
	reach = dict(rh=(0.10, -0.12, 0.50), rp=(0.7, 0.2, 0.7), lh=(0.62, 0.55, -0.20), lw=(0, 0.1, 1), rfree=(0.8,), rw=(0, 0, 1))
	nock = {**side, 'lh': (0.86, 0.36, 0.05), 'lw': (0, 0, 1), 'lp': (0.2, -0.3, -1), 'rh': (-0.62, 0.55, 0.06), 'rw': (0, 0.2, 1), 'rfree': (0.2,), 'rp': (1, 0.1, 0.3)}
	drawn = {**nock, 'lh': (0.97, 0.22, 0.10), 'rh': (0.02, 0.30, 0.13), 'rp': (1, -0.3, 0.25), 'cst': (-4, -18, 0)}
	shot = Clip('Ranged_Bow_Release', 1.25, keys((0, g), (0.20, {**side, 'cst': (2, 0, 0), 'hipr': (0, -40, 0), 'hed': (0, 50, 0), **reach}), (0.42, nock), (0.66, drawn), (0.76, {**drawn, 'rh': (0.04, 0.27, 0.13)}), (0.81, {**drawn, 'rh': (0.40, -0.02, 0.18), 'lh': (0.98, 0.22, 0.06), 'cst': (-3, -24, 0), 'rfree': (1,)}), (0.96, {**drawn, 'rh': (0.44, -0.04, 0.10), 'lh': (0.96, 0.24, 0.04)}), (1.25, g)), hit=0.77, marks=[('taken', 0.20), ('nocked', 0.42)])
	kick = Clip('Melee_1H_Attack_Chop', 0.85, keys((0, g), (0.22, dict(cst=(-4, 26, 0), hed=(0, -20, 0), lh=(0.46, -0.10, 0.10), hip=add(b['hip'], (0, -0.08, -0.03)))), (0.40, dict(hip=add(b['hip'], (0, 0.16, -0.10)), cst=(14, -30, 0), hed=(-8, 34, 0), lh=(-0.10, 0.88, 0.0), lw=(-0.8, 0.5, 0.4), lf=(0.04, 0.28, 0), rfr=(24, 30, 0))), (0.54, dict(lh=(-0.30, 0.74, -0.10), cst=(14, -34, 0))), (0.85, g)), hit=0.40)
	return a, common(a, run=0.56, runs=dict(reach=1.48, arms=0.22, lean=19, lift=0.13, twist=13), walks=dict(arms=0.14, sway=8, roll=5)) + [shot, kick, cheer(a)]

def clawed(rig, low=0.0, **more):
	"""Bent low, both hands claws: it lopes, and tears"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.24), hipr=(24, 0, 0), spn=(14, 0, 0), cst=(16, 0, 0), nck=(-18, 0, 0), hed=(-34, 0, 0), rh=(0.34, 0.58, -0.58), lh=(0.40, 0.46, -0.70), rp=(1, -0.6, 0.3), lp=(1, -0.6, 0.3), rfree=(1,), lfree=(1,), lf=(0.10, 0.16, 0), rf=(0.12, -0.14, 0), lfr=(0, 18, 0), rfr=(0, 26, 0), lk=(0.55,), rk=(0.55,)), **more})
	b = a.base; g = back_to(b, *ALL); g['jaw'] = (4,)
	def twitch(t, p):
		k = math.exp(-((t - 1.5) / 0.09) ** 2) - 0.6 * math.exp(-((t - 1.72) / 0.07) ** 2)
		return {'hed': add(p['hed'], (4 * k, 10 * k, 14 * k)), 'jaw': (4 + 10 * max(0, math.sin(t / 2.2 * math.tau)) + 8 * abs(k),), 'rh': add(p['rh'], (0.02 * k, 0.03 * k, 0.05 * k))}
	def rip(s, name, hit):
		o = 'l' if s == 'r' else 'r'; q = 1 if s == 'r' else -1
		return Clip(name, 0.72, keys((0, g), (0.18, {'hip': add(b['hip'], (0, -0.10, 0.06)), 'hipr': (8, -18 * q, 0), 'cst': (0, -30 * q, 0), 'hed': (-14, 40 * q, 0), s + 'h': (0.62, 0.0, 0.52), o + 'h': (0.30, 0.50, -0.40), 'jaw': (22,)}),
			(0.33, {'hip': add(b['hip'], (0, 0.24, 0.0)), 'hipr': (28, 16 * q, 0), 'cst': (24, 34 * q, 0), 'hed': (-40, -36 * q, 0), s + 'h': (-0.18, 0.92, -0.16), o + 'h': (0.62, -0.10, -0.40), ('l' if s == 'r' else 'r') + 'f': (0.10, 0.34, 0), 'jaw': (30,)}),
			(0.44, {s + 'h': (-0.46, 0.62, -0.58), 'cst': (26, 42 * q, 0), 'jaw': (12,)}), (0.72, g)), hit=hit)
	both = Clip('Melee_Dualwield_Attack_Chop', 0.95, keys((0, g), (0.22, dict(hip=add(b['hip'], (0, -0.12, -0.06)), rh=(0.60, 0.0, 0.30), lh=(0.60, 0.0, 0.30), jaw=(10,))), (0.38, dict(hip=add(b['hip'], (0, 0.16, 0.42)), hipr=(-4, 0, 0), spn=(-6, 0, 0), cst=(-18, 0, 0), hed=(-8, 0, 0), rh=(0.50, 0.12, 0.84), lh=(0.50, 0.12, 0.84), lf=(0.10, 0.30, 0.34), rf=(0.12, 0.02, 0.30), rfr=(44, 20, 0), lfr=(24, 18, 0), jaw=(34,))), (0.52, dict(hip=add(b['hip'], (0, 0.36, -0.10)), hipr=(34, 0, 0), spn=(16, 0, 0), cst=(28, 0, 0), hed=(-50, 0, 0), rh=(0.12, 0.90, -0.40), lh=(0.12, 0.90, -0.40), lf=(0.10, 0.50, 0), rf=(0.12, 0.22, 0), rfr=(10, 26, 0), lfr=(0, 18, 0), jaw=(30,))), (0.66, dict(rh=(0.02, 0.62, -0.70), lh=(0.02, 0.62, -0.70), lf=(0.10, 0.50, 0), rf=(0.12, 0.22, 0), jaw=(10,))), (0.82, dict(lf=(0.10, 0.28, 0.05), rf=(0.12, 0.0, 0.02))), (0.95, g)), hit=0.52)
	eat = dict(hip=(0, 0, -0.62), hipr=(40, 0, 0), spn=(22, 0, 0), cst=(24, 0, 0), hed=(-10, 0, 0), rh=(0.10, 0.72, -0.62), lh=(0.10, 0.72, -0.62), lf=(0.20, 0.16, 0), rf=(0.20, -0.02, 0.0), rfr=(30, 34, 0), lfr=(10, 34, 0), jaw=(24,))
	feed = Clip('Feed', 1.2, keys((0, eat), (0.20, {**eat, 'rh': (0.06, 0.50, -0.28), 'hed': (4, 14, 8), 'jaw': (6,)}), (0.42, {**eat, 'hed': (-16, -10, -8), 'jaw': (26,)}), (0.62, {**eat, 'lh': (0.06, 0.50, -0.28), 'hed': (4, -14, -8), 'jaw': (6,)}), (0.90, {**eat, 'hed': (-14, 6, 6), 'jaw': (28,)}), loop=1.2), True)
	run = common(a, run=0.52, runs=dict(reach=1.5, stand=0.36, arms=0.50, lean=10, crouch=0.22, bounce=0.075, lift=0.15, wide=0.08, twist=12, kick=0.10), walk=1.1, walks=dict(reach=0.8, arms=0.20, crouch=0.24, limp=0.7, wide=0.08, sway=12, roll=6), breath=dict(long=2.2, deep=1.6, extra=twitch), back=False)
	return a, run + [struck(a, rip('r', 'Melee_1H_Attack_Chop', 0.33), .15, .10, .24), struck(a, rip('l', 'Melee_1H_Attack_Slice_Diagonal', 0.33), .15, .10, .24), struck(a, both, .14, .12, .30), feed, renamed(cheer(a), 'Cheer')]

def spearman(rig, **more):
	"""A spear, thrown from over the shoulder, or thrust"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.08), hipr=(6, -22, 0), spn=(6, 6, 0), cst=(10, 4, 0), nck=(-6, 0, 0), hed=(-14, 12, 0), rh=(0.44, 0.24, -0.62), rw=(0.02, 0.60, 0.80), rfree=(0,), rp=(1, -0.8, -0.1), lh=(0.32, 0.42, -0.66), lfree=(1,), lf=(0.05, 0.16, 0), rf=(0.08, -0.16, 0), lfr=(0, 6, 0), rfr=(0, 32, 0)), **more})
	b = a.base; g = back_to(b, *ALL)
	throw = Clip('Throw', 1.15, keys((0, g),
		(0.26, dict(hip=add(b['hip'], (0, -0.16, -0.03)), hipr=(-6, -40, 0), spn=(-6, -14, 0), cst=(-14, -30, -6), hed=(0, 70, 0), rh=(0.55, -0.42, 0.46), rw=(-0.10, 0.96, 0.24), rp=(0.8, -0.2, -0.8), lh=(0.20, 0.86, 0.22), rf=(0.08, -0.26, 0))),
		(0.40, dict(hip=add(b['hip'], (0, -0.16, -0.05)), cst=(-17, -33, -6), rh=(0.55, -0.50, 0.50), lf=(0.05, 0.30, 0.12))),
		(0.52, dict(hip=add(b['hip'], (0, 0.24, -0.12)), hipr=(12, 14, 0), spn=(10, 10, 0), cst=(22, 26, 4), hed=(-24, -34, 0), rh=(0.10, 0.88, 0.42), rw=(0, 0.66, 0.75), rp=(1, 0, 0), lh=(0.50, -0.26, -0.40), lf=(0.05, 0.42, 0), rfr=(40, 26, 0))),
		(0.58, dict(hip=add(b['hip'], (0, 0.27, -0.14)), cst=(27, 30, 5), rh=(0.02, 0.90, 0.24), rw=(0, 0.66, 0.75), lf=(0.05, 0.42, 0), rf=(0.08, -0.22, 0.02))),
		(0.64, dict(hip=add(b['hip'], (0, 0.28, -0.16)), cst=(30, 34, 6), rh=(-0.20, 0.74, -0.40), rw=(-0.3, 0.7, -0.6), lf=(0.05, 0.42, 0), rf=(0.08, -0.20, 0.03))), (0.86, dict(lf=(0.05, 0.24, 0.05), rf=(0.08, -0.16, 0), rfr=(6, 30, 0), cst=(2, -16, 0), rh=(0.42, -0.30, 0.34), rw=(-0.10, 0.40, 0.90), rp=(0.8, -0.2, -0.8))), (1.15, g)), hit=0.52, marks=[('taken', 0.84)])
	return a, common(a, run=0.60, runs=dict(reach=1.48, arms=0.22, lean=20, crouch=0.13, lift=0.15), walks=dict(arms=0.12, sway=8, crouch=0.10)) + [struck(a, throw, .12, .11, .30)] + pick(one_handed(a), 'Melee_1H_Attack_Stab') + [cheer(a)]

def dancer(rig, **more):
	"""A long haft with a blade at each end, spun in both hands"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.07), hipr=(2, -28, 0), spn=(2, 6, 0), cst=(4, 6, 0), hed=(-4, 18, 0), rh=(0.30, 0.52, -0.34), rw=(0.74, -0.06, 0.64), rfree=(0,), rp=(1, -0.5, -0.3), lp=(1, -0.3, -0.5), lfree=(0,), grip=(1,), at=(0, -0.30), lf=(0.05, 0.18, 0), rf=(0.07, -0.18, 0), lfr=(0, 4, 0), rfr=(0, 34, 0)), **more})
	b = a.base; g = back_to(b, *ALL); base = two_handed(rig, -0.30, True, **{k: v for k, v in a.base.items() if k != 'at'})[1]
	flash = Clip('Melee_2H_Attack_Stab', 0.85, keys((0, g), (0.20, dict(hip=add(b['hip'], (0, -0.14, -0.05)), hipr=(0, -48, 0), cst=(-2, -18, 0), hed=(0, 66, 0), rh=(0.46, -0.10, -0.10), rw=(-0.45, 0.88, 0.10), rp=(0.7, -1, 0.2))), (0.36, dict(hip=add(b['hip'], (0, 0.26, -0.18)), hipr=(8, -10, 0), cst=(12, 14, 0), hed=(-14, -4, 0), rh=(0.02, 0.86, 0.02), rw=(-0.02, 1, 0.0), lf=(0.05, 0.42, 0), rfr=(34, 30, 0))), (0.48, dict(rh=(0.02, 0.84, 0.0), lf=(0.05, 0.42, 0))), (0.68, dict(lf=(0.05, 0.24, 0.05), rfr=(6, 34, 0))), (0.85, g)), hit=0.36)
	run = common(a, run=0.54, runs=dict(reach=1.5, arms=0.08, lean=20, twist=14), walks=dict(arms=0.03, sway=8, roll=5))
	return a, run + pick(base, 'Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice', 'Melee_2H_Attack_Spin') + [struck(a, flash, .16, .10, .28), cheer2(a)]

def brute(rig, **more):
	"""Heavy and slow, a hook or a cleaver in each hand"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.08), hipr=(8, 0, 0), spn=(8, 0, 0), cst=(10, 0, 0), nck=(-6, 0, 0), hed=(-18, 0, 0), rh=(0.50, 0.44, -0.62), rw=(0.10, 0.82, 0.55), lh=(0.50, 0.44, -0.62), lw=(0.10, 0.82, 0.55), rfree=(0,), lfree=(0,), rp=(1, -0.6, 0.1), lp=(1, -0.6, 0.1), lf=(0.10, 0.08, 0), rf=(0.12, -0.08, 0), lfr=(0, 20, 0), rfr=(0, 24, 0), lk=(0.4,), rk=(0.4,)), **more})
	b = a.base; g = {**back_to(b, *ALL), 'jaw': (0,)}
	chop = Clip('Melee_Dualwield_Attack_Chop', 1.25, keys((0, g), (0.36, dict(hip=add(b['hip'], (0, -0.12, 0.03)), hipr=(-6, 0, 0), spn=(-6, 0, 0), cst=(-16, 0, 0), hed=(6, 0, 0), rh=(0.50, 0.12, 0.66), rw=(0.1, -0.5, 0.8), lh=(0.50, 0.12, 0.66), lw=(0.1, -0.5, 0.8), jaw=(20,))), (0.48, dict(cst=(-20, 0, 0), rh=(0.50, 0.04, 0.70), lh=(0.50, 0.04, 0.70), lf=(0.10, 0.18, 0.10))), (0.60, dict(hip=add(b['hip'], (0, 0.18, -0.14)), hipr=(18, 0, 0), spn=(14, 0, 0), cst=(28, 0, 0), hed=(-34, 0, 0), rh=(0.10, 0.88, -0.26), rw=(-0.2, 0.95, -0.1), lh=(0.10, 0.88, -0.26), lw=(-0.2, 0.95, -0.1), lf=(0.10, 0.28, 0), rfr=(16, 24, 0), jaw=(28,))), (0.72, dict(rh=(-0.05, 0.70, -0.56), lh=(-0.05, 0.70, -0.56), rw=(-0.4, 0.8, -0.5), lw=(-0.4, 0.8, -0.5), jaw=(10,))), (0.90, dict(lf=(0.10, 0.28, 0))), (1.06, dict(lf=(0.10, 0.16, 0.04))), (1.25, g)), hit=0.60)
	right = one_handed(a)[:2]
	for c in right: c.fn = (lambda f, k: lambda t: f(t / k))(c.fn, 1.2); c.long *= 1.2; c.hit *= 1.2; c.marks = [(n, t * 1.2) for n, t in c.marks]
	return a, common(a, run=0.92, runs=dict(reach=1.0, stand=0.54, arms=0.18, lean=13, crouch=0.10, bounce=0.05, wide=0.06, sway=14, roll=7, twist=10, kick=0.05, heel=30), walk=1.3, walks=dict(reach=0.7, sway=16, roll=8, wide=0.06, arms=0.10), breath=dict(long=3.0, deep=1.6), back=False, drop=0.10) + right + [struck(a, chop, .12, .12, .42), cheer(a)]

def pikeman(rig, **more):
	"""A pike in both hands: the right at the hip, near its butt, the left out in front, which it runs through as it is thrust"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.08), hipr=(4, -30, 0), spn=(3, 6, 0), cst=(6, 4, 0), hed=(-6, 20, 0), rh=(0.34, 0.10, -0.66), rw=(-0.34, 0.90, 0.30), rfree=(0,), rp=(0.7, -1, -0.1), lp=(0.7, -0.2, -1), lfree=(0,), grip=(1,), at=(0, 0.46), lf=(0.04, 0.22, 0), rf=(0.07, -0.20, 0), lfr=(0, 2, 0), rfr=(0, 40, 0)), **more})
	b = a.base; g = {**back_to(b, *ALL), 'at': b['at'], 'rp': b['rp'], 'lp': b['lp']}
	def thrust(name, up, long, hit):
		back = dict(hip=add(b['hip'], (0, -0.16, -0.06)), hipr=(0, -44, 0), spn=(0, -4, 0), cst=(-2, -10, 0), hed=(0, 54, 0), rh=(0.42, -0.24, -0.46 + up * .5), rw=(-0.34, 0.92, 0.10 + up * .2), at=(0, 0.50), lf=(0.04, 0.16, 0.05))
		out = dict(hip=add(b['hip'], (0, 0.30, -0.20)), hipr=(12, -16, 0), spn=(8, 6, 0), cst=(16, 14, 0), hed=(-24, 0, 0), rh=(0.08, 0.66, -0.12 + up * .8), rw=(-0.16, 0.86, 0.46 + up * .5), at=(0, 0.17), lf=(0.05, 0.46, 0), rf=(0.07, -0.26, 0), rfr=(32, 34, 0))
		return struck(a, Clip(name, long, keys((0, g), (hit - 0.10, back), (hit, out), (hit + 0.10, {**out, 'hip': add(out['hip'], (0, .02, -.02)), 'rh': add(out['rh'], (0, -.02, -.02))}), (hit + 0.18, out), (long - 0.16, dict(lf=(0.04, 0.28, 0.05), rfr=(6, 40, 0))), (long, g)), hit=hit), .10, .10, .26)
	wide = dict(hip=add(b['hip'], (-0.05, -0.08, -0.06)), hipr=(4, -44, 0), spn=(2, -12, 0), cst=(4, -26, 0), hed=(-4, 70, 0), rh=(0.40, 0.06, -0.50), rw=(0.20, 0.92, 0.30), at=(0, 0.34), rf=(0.08, -0.18, 0))
	across = dict(hip=add(b['hip'], (0.04, 0.18, -0.16)), hipr=(8, 10, 0), spn=(4, 14, 0), cst=(10, 26, 4), hed=(-12, -26, 0), rh=(0.16, 0.42, -0.44), rw=(-0.62, 0.78, 0.10), at=(0, 0.34), lf=(0.05, 0.34, 0), rf=(0.08, -0.22, 0), rfr=(28, 24, 0))
	sweep = struck(a, Clip('Melee_2H_Attack_Slice', 1.1, keys((0, g), (0.36, wide), (0.52, across), (0.64, {**across, 'cst': (9, 32, 5), 'rw': (-0.72, 0.66, 0.10)}), (0.78, across), (0.95, dict(lf=(0.05, 0.20, 0.05), rfr=(6, 32, 0))), (1.1, g)), hit=0.52), .14, .12, .30)
	return a, common(a, run=0.60, runs=dict(reach=1.38, arms=0.05, lean=18), walks=dict(arms=0.02)) + [thrust('Melee_2H_Attack_Stab', 0.0, 0.85, 0.34), renamed(thrust('x', 0.34, 0.95, 0.38), 'Melee_2H_Attack_Chop'), sweep, cheer2(a, .36)]

def twinned(rig, **more):
	"""A blade in each hand: low, close, never one cut when it can be two"""
	a = Actor(rig, **{**dict(hip=(0, 0, -0.15), hipr=(10, -16, 0), spn=(8, 4, 0), cst=(10, 4, 0), nck=(-4, 0, 0), hed=(-22, 10, 0), rh=(0.42, 0.36, -0.50), rw=(-0.30, 0.86, 0.34), lh=(0.30, 0.58, -0.40), lw=(-0.42, 0.70, 0.55), rfree=(0,), lfree=(0,), rp=(1, -0.7, 0.0), lp=(1, -0.7, 0.0), lf=(0.06, 0.18, 0), rf=(0.09, -0.18, 0), lfr=(0, 6, 0), rfr=(8, 34, 0), lk=(.3,), rk=(.3,)), **more})
	b = a.base; g = back_to(b, *ALL)
	apart = dict(hip=add(b['hip'], (0, -0.12, 0.03)), hipr=(2, 0, 0), spn=(-4, 0, 0), cst=(-12, 0, 0), hed=(-2, 0, 0), rh=(0.86, 0.02, 0.36), rw=(0.45, -0.35, 0.8), lh=(0.86, 0.02, 0.36), lw=(0.45, -0.35, 0.8), lf=(0.06, 0.24, 0.10))
	cross = dict(hip=add(b['hip'], (0, 0.28, -0.10)), hipr=(20, 0, 0), spn=(12, 0, 0), cst=(24, 0, 0), hed=(-40, 0, 0), rh=(-0.34, 0.80, -0.28), rw=(-0.80, 0.55, -0.20), lh=(-0.30, 0.76, -0.40), lw=(-0.80, 0.55, -0.20), lf=(0.06, 0.44, 0), rf=(0.09, -0.24, 0), rfr=(34, 30, 0))
	both = Clip('Melee_Dualwield_Attack_Chop', 0.90, keys((0, g), (0.24, apart), (0.34, cross), (0.44, {**cross, 'rh': (-0.48, 0.60, -0.42), 'lh': (-0.44, 0.56, -0.54)}), (0.70, dict(lf=(0.06, 0.28, 0.05), rfr=(8, 34, 0))), (0.90, g)), hit=0.34)
	one = Clip('Melee_Dualwield_Attack_Slice', 1.0, keys((0, g), (0.18, dict(hipr=(6, -34, 0), cst=(2, -30, 0), hed=(-8, 58, 0), rh=(0.70, -0.10, 0.20), rw=(0.4, -0.5, 0.75), lh=(0.10, 0.62, -0.30))), (0.28, dict(hip=add(b['hip'], (0, 0.18, -0.06)), hipr=(14, 14, 0), cst=(16, 26, 4), hed=(-24, -30, 0), rh=(-0.30, 0.82, -0.20), rw=(-0.85, 0.5, -0.1), lh=(0.80, -0.06, 0.10), lw=(0.5, -0.5, 0.7), lf=(0.06, 0.34, 0), rfr=(26, 32, 0))), (0.40, dict(rh=(-0.40, 0.62, -0.34))), (0.50, dict(hip=add(b['hip'], (0, 0.26, -0.10)), hipr=(16, -22, 0), cst=(18, -30, -4), hed=(-28, 44, 0), lh=(-0.32, 0.84, -0.16), lw=(-0.85, 0.5, -0.1), rh=(0.60, 0.10, -0.50), rw=(0.3, 0.2, 0.9))), (0.60, dict(lh=(-0.44, 0.62, -0.30))), (0.82, dict(lf=(0.06, 0.22, 0.05), rfr=(8, 34, 0))), (1.0, g)), hit=0.28, marks=[('hit', 0.28), ('hit2', 0.50)])
	stab = Clip('Melee_1H_Attack_Stab', 0.80, keys((0, g), (0.20, dict(hip=add(b['hip'], (0, -0.14, -0.08)), hipr=(6, -44, 0), cst=(4, -20, 0), hed=(-10, 60, 0), rh=(0.40, -0.38, -0.14), rw=(-0.1, 0.98, 0.1), lh=(0.05, 0.70, 0.02))), (0.30, dict(hip=add(b['hip'], (0, 0.34, -0.16)), hipr=(18, 10, 0), cst=(20, 28, 0), hed=(-34, -34, 0), rh=(0.0, 1.0, 0.02), rw=(0, 1, 0), lh=(0.66, -0.40, -0.10), lw=(0.4, -0.6, 0.5), lf=(0.06, 0.54, 0), rf=(0.09, -0.28, 0), rfr=(40, 28, 0))), (0.42, dict(rh=(0, 0.98, 0), lf=(0.06, 0.54, 0))), (0.64, dict(lf=(0.06, 0.30, 0.05), rfr=(8, 34, 0))), (0.80, g)), hit=0.30)
	return a, common(a, run=0.50, runs=dict(reach=1.5, arms=0.26, lean=22, crouch=0.17, lift=0.13, twist=13), walks=dict(arms=0.12, crouch=0.14, sway=7), breath=dict(deep=1.3)) + [struck(a, both, .10, .10, .28), one, struck(a, stab, .10, .10, .24), cheer(a)]

# ------------------------------------------------------------------ the creatures
def pinched(clips, *names, wide=38):
	"""Pincers that open as a blow is wound up and shut as it lands; at rest they work slowly"""
	for c in clips:
		def more(t, p, c=c):
			if c.hit: q = smooth(t / (c.hit * .7)) * (1 - smooth((t - c.hit + .02) / .05)) + .25 * smooth((t - c.hit - .25) / .3)
			else: q = .25 + .25 * math.sin(t / c.long * math.tau * (2 if c.loop else 1)) * (1 if c.loop else 0) + (.6 * max(0, math.sin(t * 9)) ** 3 * math.exp(-((t - 2.0) / .5) ** 2) if c.name == 'Idle_A' else 0)
			return {n: (0, 0, 0) if not q else tuple(x * q * wide * (1 if i == 0 else -1) for x in names[1]) for i, n in enumerate(names[0])}
		c.fn = over(c.fn, more)
	return clips
def pincered(rig, axes, **more):
	"""Broad, bent, arms wide: it wades more than it walks, and shuts what it reaches"""
	a, own = brute(rig, **{**dict(hip=(0, 0, -0.12), hipr=(6, 0, 0), spn=(6, 0, 0), cst=(6, 0, 0), hed=(-10, 0, 0), rfree=(1,), lfree=(1,), rh=(0.62, 0.60, -0.36), lh=(0.52, 0.62, -0.46), rp=(1, -0.5, 0.5), lp=(1, -0.5, 0.5), lf=(0.16, 0.10, 0), rf=(0.18, -0.10, 0), lfr=(0, 26, 0), rfr=(0, 30, 0), lk=(0.8,), rk=(0.8,)), **more})
	return a, pinched(own, ('pinch.r', 'pinch.l'), axes)
def scaly(rig, **more):
	"""A lizard on two legs, its tail its counterweight: it tears, bites, and spits fire"""
	a, own = clawed(rig, **{**dict(hip=(0, 0, -0.18), hipr=(16, 0, 0), spn=(8, 0, 0), cst=(10, 0, 0), nck=(-10, 0, 0), hed=(-20, 0, 0), rh=(0.40, 0.56, -0.52), lh=(0.42, 0.50, -0.60)), **more}); b = a.base; g = {**back_to(b, *ALL), 'nck': b['nck'], 'jaw': (4,)}
	spit = Clip('Ranged_Magic_Shoot', 1.1, keys((0, g), (0.30, dict(hip=add(b['hip'], (0, -0.14, 0.05)), hipr=(2, 0, 0), spn=(-6, 0, 0), cst=(-20, 0, 0), nck=(-4, 0, 0), hed=(22, 0, 0), rh=(0.66, 0.05, -0.20), lh=(0.66, 0.05, -0.20), jaw=(0,))), (0.44, dict(hip=add(b['hip'], (0, 0.24, -0.10)), hipr=(24, 0, 0), spn=(16, 0, 0), cst=(24, 0, 0), nck=(4, 0, 0), hed=(-58, 0, 0), rh=(0.62, -0.20, -0.55), lh=(0.62, -0.20, -0.55), lf=(0.10, 0.36, 0), jaw=(38,))), (0.76, dict(hed=(-52, 8, 0), jaw=(34,), lf=(0.10, 0.36, 0))), (1.1, g)), hit=0.44)
	return a, own + [spit]
def feathered(rig, **more):
	"""A bird that stands: its head goes before the rest of it, its arms open into wings"""
	a, own = spearman(rig, **{**dict(hip=(0, 0, -0.16), hipr=(12, 0, 0), spn=(6, 0, 0), cst=(8, 0, 0), nck=(6, 0, 0), hed=(-26, 0, 0), lk=(0.3,), rk=(0.3,)), **more}); b = a.base
	def peer(t, p): k = sum(s * (smooth((t - x) / .05) - smooth((t - x - l) / .05)) for s, x, l in ((1, .5, .7), (-1, 1.6, .5), (.6, 2.5, .9), (-.5, 3.9, .6))); return {'hed': add(p['hed'], (3 * abs(k), 22 * k, 14 * k)), 'jaw': (10 * max(0, math.sin((t - 2.6) * 14)) * (2.6 < t < 3.05),)}
	for c in own:
		if c.name == 'Idle_A': c.fn = over(c.fn, peer)
		if c.name == 'Running_A': c.fn = over(c.fn, lambda t, p, c=c: {'rh': (0.72, -0.52, -0.02 + 0.10 * math.sin(t / c.long * 2 * math.tau)), 'lh': (0.72, -0.52, -0.02 + 0.10 * math.sin(t / c.long * 2 * math.tau)), 'rfree': (0.6,), 'lfree': (1,)})
	return a, own
def scythed(rig, **more):
	"""A mantis: still as a branch, its arms folded; then both at once"""
	a, own = twinned(rig, **{**dict(hip=(0, 0, -0.14), hipr=(6, -6, 0), spn=(2, 2, 0), cst=(2, 2, 0), nck=(4, 0, 0), hed=(-12, 4, 0), rfree=(1,), lfree=(1,), rh=(0.38, 0.36, -0.20), lh=(0.38, 0.36, -0.20), rp=(0.7, -0.6, -0.8), lp=(0.5, -0.4, -1)), **more})
	for c in own:
		if c.name == 'Idle_A': c.fn = over(c.fn, lambda t, p: {'hed': add(p['hed'], (0, 0, 12 * (smooth((t - 1.2) / .1) - smooth((t - 2.4) / .1)) - 10 * (smooth((t - 3.6) / .1) - smooth((t - 4.4) / .1)))), 'hip': add(p['hip'], (0.012 * math.sin(t * math.tau / 1.3), 0, 0))})
	return a, own
