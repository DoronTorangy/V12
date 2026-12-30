"""What makes each of the people told apart from far away: a colour of their own (`dye`), one thing far too big for them, and what swings from them
as they go. `Kin.done` asks here (`dressed`) before a model is painted"""
import math
import numpy as np
from brush import rgb, span, bump, noise, ease
from form import *
from stuff import *
from beast import egg, feathers
import trinkets
from trinkets import V, turned, swing, spot

def hue(c):
	"""(hue in turns, how much colour, how light)"""
	r, g, b = c[..., 0], c[..., 1], c[..., 2]; hi, lo = c.max(-1), c.min(-1); d = np.maximum(hi - lo, 1e-5); h = np.where(hi == r, (g - b) / d % 6, np.where(hi == g, (b - r) / d + 2, (r - g) / d + 4)) / 6; return h, (hi - lo) / np.maximum(hi, 1e-4), c @ np.array((.3, .59, .11), 'f4')

def dyed(c, dyes):
	"""Each colour near `was` made `new`, its lights and darks kept; never flesh"""
	h, s, l = hue(np.clip(c.colour, 0, 1)); out = c.colour.copy(); free = 1 - np.clip(getattr(c, 'flesh', 0), 0, 1)
	for was, new, wide, least in dyes:
		h0, _, l0 = hue(rgb(was)[None]); d = np.abs((h - h0[0] + .5) % 1 - .5); k = span(d, wide * 1.35, wide * .8) * span(s, least * .6, least) * free; q = l / max(float(l0[0]), .02); N = rgb(new); q = q[..., None]; made = np.where(q < 1, N * q, N + (1 - N) * np.clip((q - 1) * .55, 0, 1)); out = out + (made - out) * k[..., None]
	c.colour = out.astype('f4')

DYES = {
}
KEEP = {}

def back(k, z, by=.0): w, f, b, y = k.round_(min(z, k.nk - .04)); return V(0, y + b + by, z)
def ring(k, at, r, deep, paint, bones, sides=12, vs=None, axis=None, prof=None, fine=1.2, share=None): turned(k, at, prof or [(0, .001), (.005, r * .8), (.02, r), (deep - .02, r), (deep - .005, r * .8), (deep, .001)], paint, bones, sides, fine, share, axis)







DONE = {}
# (what stands off the shoulders of those who fight: each people's own. Kind, how long, how many, its root and its tip)
SPINES = {
	
	'stormshepherd': ('horn', .30, 4, '#4a3a30', '#b8a684'),
	'stormshepherd': ('horn', .30, 4, '#4a3a30', '#b8a684'),
	'stormshepherd': ('horn', .30, 4, '#4a3a30', '#b8a684'),
	'gustcleaver': ('horn', .24, 3, '#46362c', '#b8a684'),
	'kitelancer': ('horn', .17, 2, '#46362c', '#b8a684'),
	'hawkflint': ('horn', .13, 2, '#46362c', '#b8a684'),
	'kitelancer': ('horn', .17, 2, '#46362c', '#b8a684'),
	'hawkflint': ('horn', .13, 2, '#46362c', '#b8a684'),
	'kitelancer': ('horn', .17, 2, '#46362c', '#b8a684'),
	'hawkflint': ('horn', .13, 2, '#46362c', '#b8a684'),
	
}
def spines(k, kind, long, many, root, tip):
	"""Out of the shoulder, up and back: urchin's needles, broken glaze, horn, thorns"""
	a, b = V(*k.rig['upperarm.l']), V(*k.rig['lowerarm.l']); d = unit(b - a); up = unit(np.cross(np.cross(d, V(0, 0, 1)), d)); back_ = V(0, 1, 0); f = k.known.get('arm'); s = k.m
	def paint(c):
		c.lay(root, 1); c.lay(tip, span(c.v, .30, .95) * .95); c.lay(rgb(root) * .5, span(c.v, .22, 0)); c.flat()
		if kind == 'horn': [c.lay(rgb(root) * .6, np.exp(-((np.mod(c.v * 7, 1) - .5) / .12) ** 2) * span(c.v, .8, .3) * .8)]
		if kind == 'shard': c.lay('#fff0d0', np.exp(-((np.abs(c.u - .5) - .02) / .03) ** 2) * .5)
	for i in range(many):
		t = i / max(many - 1, 1); turn = (t - .42) * 1.9; l = long * (1 - .45 * abs(t - .45) * 1.6); w = unit(up * math.cos(turn) + back_ * math.sin(turn)); o = a + d * (.015 + .055 * ((i % 2) + t * .4)); r = .03
		# (where the sleeve or the plate over it ends)
		if f is not None:
			while r < .24 and float(np.ravel(f(np.array([o + w * r])))[0]) < 0: r += .006
		p = o + w * (r - .018); lean = unit(w + d * .35 + V(0, .22, 0)); wide, flat, hook = dict(urchin=(.020, .95, .10), shard=(.040, .42, -.02), horn=(.036, .90, .55), thorn=(.026, .70, .35))[kind]
		s.surf(lock([tuple(p), tuple(p + lean * l * .5), tuple(p + lean * l + V(0, -.35 if kind == 'horn' else .5, .5) * l * hook)], wide, flat, tuple(d), .03), 4 if kind == 'shard' else 6, 4, paint, ('shoulder.l', 'upperarm.l'), mirror=True, share='spine', fine=1.0)

def dressed(k):
	name = k.m.name; base = len(k.m.cards)
	if name in DYES:
		for c in k.m.cards: c['dyes'] = None if any(k.m.shared.get(s) is c for s in KEEP.get(name, ())) else DYES[name]
	if name in DONE: DONE[name](k)
	if name in SPINES: spines(k, *SPINES[name])
