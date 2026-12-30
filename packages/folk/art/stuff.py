"""What things are made of, painted: each lays a colour with its own wear, light and folds on a card, all over it or where it is told (`on`, 0 to 1).
Then the marks that go on them: trims, rivets, seams, runes"""
import math
import numpy as np
from brush import bump, curve, ease, far, mix, noise, rgb, span, within

def full(c, on): return 1.0 if on is None else on
def put(c, field, value, on): setattr(c, field, mix(getattr(c, field), value, np.asarray(full(c, on) * c.mask, 'f4')))
def metres(c): return c.u * c.wide, c.v * c.tall

def metal(c, base, on=None, much=1.0, worn=0.6, dark=None, seed=0, hammered=0.0, sheen=1.0):
	"""Plate: patches lighter and darker, fine scratches, nicks along the high places"""
	x, y = metres(c); s = c.seed * 3 + seed; B = rgb(base); D = rgb(dark) if dark is not None else B * np.array((.52, .50, .64), 'f4'); k = full(c, on); c.lay(B, k); c.lay(D, k * span(noise(x, y, .085, s), .45, .85) * .62); c.lay(np.minimum(B * 1.32 + .05, 1), k * span(noise(x, y, .06, s + 3), .60, .95) * .55); put(c, 'metal', much, on)
	# (each plate bright near its top, dark to its foot, a slanting gleam over it)
	if sheen: c.lay(D * .72, k * span(c.v, .50, 1.05) * .55 * sheen); c.lay(np.minimum(B * 1.55 + .12, 1), k * (np.exp(-((c.v - .20 + .10 * np.sin(c.u * 5 + s)) / .10) ** 2) * .50 + np.exp(-((c.u * 1.0 + c.v * .55 - .62 - .1 * np.sin(s)) / .055) ** 2) * .28) * sheen)
	r = np.random.RandomState(s + 11); W, T = c.wide, c.tall; hold = c.x, c.y, c.one; c.x, c.y, c.one = x, y, 1.0
	for i in range(int(worn * 26 * min(1, W * T / .05)) + 2):
		px, py, a, l = r.rand() * W, r.rand() * T, r.rand() * math.pi, (.012 + .04 * r.rand() ** 2); q = [(px, py), (px + math.cos(a) * l, py + math.sin(a) * l)]
		c.line(q, .0022, np.minimum(B * 1.7 + .10, 1) if i % 3 else D * .6, 0, .55 * np.asarray(k), (.3, .7), 0)
	c.x, c.y, c.one = hold
	if hammered: c.high = c.high + (noise(x, y, .028, s + 5, 1) - .5) * .004 * hammered * k
	return c

def cloth(c, base, on=None, folds=(), weave=0.25, shade=0.5, seed=0, light=0.35):
	"""Woven stuff: the light and the dark of its folds (each a line down it, how wide, how deep), and a hint of the thread"""
	x, y = metres(c); s = c.seed * 3 + seed; B = rgb(base); k = full(c, on); c.lay(B, k); c.lay(B * np.array((.60, .56, .72), 'f4'), k * span(noise(x, y, .11, s), .42, .88) * shade); c.lay(np.minimum(B * 1.22 + .04, 1), k * span(noise(x, y, .07, s + 2), .58, .95) * light); put(c, 'metal', 0.0, on)
	if weave: c.lay((.86, .85, .90), k * weave * (np.sin(x * 900) * np.sin(y * 900) * .5 + .5) * .6, 'times')
	for line, wide, deep in folds: fold(c, line, wide, deep, base, on)
	return c

def fold(c, line, wide, deep, base, on=None):
	"""A fold along a line, in shares of the card: dark on one side of it, light on the other"""
	q = curve([(a * c.wide, b * c.tall) for a, b in line], 8); hold = c.x, c.y, c.one; x, y = metres(c); d, t = far(x, y, q); n = np.gradient(q, axis=0); left = np.zeros_like(x); best = np.full(x.shape, 1e9)
	for (ax, ay), (nx, ny) in zip(q, n): r = (x - ax) ** 2 + (y - ay) ** 2; near = r < best; best = np.where(near, r, best); left = np.where(near, (x - ax) * ny - (y - ay) * nx, left)
	side = np.tanh(left / np.maximum(np.abs(left).max(), 1e-9) * 60); w = wide * (.35 + .65 * np.maximum(np.sin(np.clip(t, 0, 1) * math.pi), 0) ** .5); g = np.exp(-(d / w) ** 2); B = rgb(base); k = full(c, on); f = ease(t / .15) * (.4 + .6 * ease((1 - t) / .4))
	c.lay(B * np.array((.40, .36, .54), 'f4'), g * f * (side > 0) * deep * k); c.lay(np.minimum(B * 1.45 + .06, 1), np.exp(-((d - w * .5) / (w * .55)) ** 2) * f * (side <= 0) * deep * .75 * k); c.lay(B * .30, np.exp(-(d / (w * .20)) ** 2) * f * deep * .7 * k); return c

def drape(c, base, many=5, on=None, deep=.7, seed=0, gather=None, slant=.05, spread_=1.0):
	"""The folds of cloth that hangs, from its top down"""
	r = np.random.RandomState(c.seed * 7 + seed + 1)
	for i in range(many):
		a = (i + .5 + r.uniform(-.25, .25)) / many; top = a if gather is None else gather + (a - gather) * .45; fold(c, [(top, r.uniform(-.02, .12)), (mix(top, a, .5) + r.uniform(-slant, slant) * .5, .45), (a + r.uniform(-slant, slant), r.uniform(.86, 1.05))], c.wide / many * r.uniform(.26, .42) * spread_, deep * r.uniform(.6, 1.0), base, on)
	return c

def leather(c, base, on=None, seed=0, worn=.7):
	x, y = metres(c); s = c.seed * 3 + seed; B = rgb(base); k = full(c, on); c.lay(B, k); c.lay(B * np.array((.48, .44, .54), 'f4'), k * span(noise(x, y, .07, s, 4), .42, .82) * .75); c.lay(np.minimum(B * 1.40 + .05, 1), k * span(noise(x, y, .035, s + 4, 3), .60, .92) * worn * .6); g = np.abs(noise(x, y, .030, s + 6, 2) - .5); c.lay(B * .35, k * np.exp(-(g / .018) ** 2) * .35); put(c, 'metal', .10, on); return c

def skin(c, base='#d9a07a', red='#c0604c', on=None, muscles=(), seed=0):
	"""Flesh: warm and cool patches, and its muscles (each a round of light: x, y, half as wide, half as high in the drawing's own measure, how strong)"""
	x, y = metres(c); s = c.seed + seed; B, R = rgb(base), rgb(red); k = full(c, on); c.flesh = np.maximum(getattr(c, 'flesh', 0), k * np.ones_like(c.u)); c.lay(B, k); c.lay(mix(B, R, .55), k * span(noise(x, y, .09, s), .4, .9) * .55); c.lay(B * np.array((.74, .70, .86), 'f4'), k * span(noise(x, y, .12, s + 3), .5, .9) * .4)
	for mx, my, rx, ry, p in muscles:
		d = np.hypot((c.x - mx) / rx, (c.y - my) / ry); c.lay(np.minimum(B * 1.24 + .06, 1), k * bump(c.x, c.y, mx, my + ry * .28, rx * .62, ry * .52) * p * .8); c.lay(mix(B, R, .5) * np.array((.50, .42, .54), 'f4'), k * np.exp(-((d - 1.02) / .16) ** 2) * p * .72 * span(my + ry * .75 - c.y, -ry * .5, ry * .9))
	return c

def bone(c, base='#d9cdb0', on=None, seed=0):
	x, y = metres(c); s = c.seed + seed; B = rgb(base); k = full(c, on); c.lay(B, k); c.lay(B * np.array((.66, .54, .46), 'f4'), k * span(noise(x, y, .05, s, 4), .42, .85) * .7); g = np.abs(noise(x * 1.0, y * .35, .022, s + 6, 2) - .5); c.lay(B * .42, k * np.exp(-(g / .02) ** 2) * .45); put(c, 'metal', .12, on); return c

def wood(c, base='#7a5636', on=None, along='y', seed=0):
	x, y = metres(c); s = c.seed + seed; a, b = (x, y) if along == 'y' else (y, x); B = rgb(base); k = full(c, on); g = noise(a, b * .10, .013, s, 3); c.lay(B, k); c.lay(B * np.array((.45, .40, .46), 'f4'), k * span(g, .48, .78) * .85); c.lay(np.minimum(B * 1.35 + .04, 1), k * span(1 - g, .60, .85) * .55); c.high = c.high - span(g, .5, .8) * .0016 * k; put(c, 'metal', 0.0, on); return c

def strands(c, base, light=None, many=16, on=None, seed=0, wave=.03, deep=.9):
	"""Hair, down the card: strands lighter and darker, a band of shine across them"""
	x, y = metres(c); s = c.seed * 5 + seed; B = rgb(base); L = rgb(light) if light else np.minimum(B * 1.7 + .08, 1); k = full(c, on); u = c.u + wave * np.sin(c.v * 5 + s) * .6; f = many
	g = noise(u * f, c.v * .9, 1.0, s, 3, .6); fine = noise(u * f * 3.1, c.v * 1.6, 1.0, s + 5, 2); c.lay(B, k); c.lay(B * np.array((.34, .32, .44), 'f4'), k * span(g, .50, .74) * deep); c.lay(L, k * span(1 - g, .52, .78) * (.30 + .70 * np.exp(-((c.v - .32) / .17) ** 2) + .35 * np.exp(-((c.v - .74) / .12) ** 2)) * .85); c.lay(B * .30, k * span(fine, .66, .86) * .45); c.high = c.high - span(g, .5, .72) * .0030 * k; return c

def fur(c, base, tip=None, on=None, size=.030, seed=0):
	"""Tufts, laid one over another from the foot of the card up"""
	x, y = metres(c); B = rgb(base); T = rgb(tip) if tip is not None else np.minimum(B * 1.45 + .08, 1); k = np.asarray(full(c, on)); c.lay(B * .55, k); r = np.random.RandomState(c.seed + seed); hold = c.x, c.y, c.one; c.x, c.y, c.one = x, y, 1.0; step = size * .62
	for j in range(int(c.tall / step) + 2, -2, -1):
		off = (j % 2) * .5; p = (x / size + off + .18 * np.sin(j * 2.1)); i = np.floor(p); q = p - i - .5; rnd = np.sin(i * 12.9898 + j * 78.233) * 43758.5453; rnd = rnd - np.floor(rnd); yy = (y - j * step) / size - rnd * .35; shape = (np.abs(q + (rnd - .5) * .25 * yy) < .56 * (1 - np.clip(yy, 0, 1.6) / 1.6) ** .8) & (yy > -.3) & (yy < 1.6); t = np.clip((yy + .1) / 1.5, 0, 1); tone = B * .62 + (T - B * .62) * (t ** 1.1 * (.65 + .5 * rnd))[..., None]
		m = shape.astype('f4') * k; c.colour = mix(c.colour, tone, (m * c.mask)[..., None]); c.high = c.high * (1 - m) + (.004 * (1 - np.abs(q) * 1.6)) * m
	c.x, c.y, c.one = hold; put(c, 'metal', 0.0, on); return c

# ------------------------------------------------------------------ marks
def trim(c, d, wide, colour, much=1.0, high=.005, shade=.75, line=None):
	"""A raised border `wide` in from where `d` is nothing (d: how far inside a shape each place is)"""
	k = c.cover(d - wide) * c.cover(-d) if d.min() < 0 else c.cover(d - wide); metal(c, colour, k, much, .35, sheen=.35); c.high = c.high + high * k * ease(np.minimum(np.maximum(wide - d, 0), np.maximum(d, 0) + wide * .3) / (wide * .34)); after = np.maximum(d - wide, 0); c.lay((.26, .22, .36), np.exp(-after / (wide * .40)) * (1 - k) * (d > 0) * shade, 'times')
	if line: c.lay(line, c.cover(np.abs(d - wide * .5) - wide * .07) * .8)
	return k

def border(c, sides='lrtb', wide=.016, colour='#d2a24a', much=1.0, **more): return trim(c, c.edge(sides), wide, colour, much, **more)

def ribbon(c, points, wide, colour, much=1.0, high=.004, smooth=8, taper=(0, 0), shade=.55):
	"""A raised line of metal (or of thread) on it"""
	d, t = far(c.x, c.y, curve(points, smooth) if smooth else points); k = np.ones_like(t)
	if taper[0]: k = np.minimum(k, .1 + .9 * ease(t / taper[0]))
	if taper[1]: k = np.minimum(k, .1 + .9 * ease((1 - t) / taper[1]))
	e = d - wide * k / 2; c.lay((.28, .24, .38), np.exp(-(np.maximum(e, 0) / (wide * .45)) ** 2) * shade * (e > -c.fine), 'times'); on = c.cover(e); c.lay(colour, on); put(c, 'metal', much, on); c.high = c.high + high * np.sqrt(np.clip(1 - (d / (wide * k / 2 + 1e-9)) ** 2, 0, 1)) * c.mask * c.one ** -1 * 1.0; return on

def studs(c, spots, r, colour, much=1.0):
	for x, y in spots:
		d = np.hypot(c.x - x, c.y - y); c.lay((.25, .22, .35), np.exp(-(np.maximum(d - r, 0) / (r * .55)) ** 2) * .7, 'times'); on = c.cover(d - r); c.lay(colour, on); put(c, 'metal', much, on); c.high = c.high + np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1)) * r * .55 / c.one * c.mask
	return c

def gem(c, x, y, rx, ry, colour, rim=None, wide=.006, glow=0.0):
	"""A cut stone (or a pearl) in its setting"""
	d = (np.hypot((c.x - x) / rx, (c.y - y) / ry) - 1) * min(rx, ry)
	if rim: c.lay((.25, .22, .35), np.exp(-(np.maximum(d - wide, 0) / wide) ** 2) * .7, 'times'); k = c.cover(d - wide); metal(c, rim, k, 1.0, .2); c.high = c.high + .004 * k
	on = c.cover(d); G = rgb(colour); c.lay(G * .42, on); c.lay(G, on * span(-(c.y - y) / ry * c.down + .3, -.9, .7)); c.lay(np.minimum(G * 1.5 + .16, 1), on * bump(c.x, c.y, x, y + ry * .45 * c.down, rx * .6, ry * .32) * .9); c.lay('#ffffff', on * bump(c.x, c.y, x - rx * .32, y - ry * .36 * c.down, rx * .17, ry * .17)); put(c, 'metal', 0.0, on); put(c, 'crisp', 1.0, on)
	if glow: c.lay(G, np.exp(-np.maximum(d, 0) / (max(rx, ry) * .9)) * (1 - on) * glow, 'light'); put(c, 'glow', .8, on)
	return c

def stitches(c, points, colour='#d8c49a', long=.012, wide=.0035, smooth=6):
	q = curve(points, smooth) if smooth else np.array(points, 'f8'); step = np.linalg.norm(np.diff(q, axis=0), axis=1).cumsum(); total = step[-1]; at = lambda s: np.array([np.interp(s, np.concatenate([[0], step]), q[:, i]) for i in (0, 1)]); s = long * .5; c.groove(q, wide * 1.3, .0012, 0, .30)
	while s < total - long * .4: c.line([at(s), at(min(s + long * .62, total))], wide, colour, 0, .85, (0, 0), 0); s += long
	return c

def cracks(c, base, on=None, size=.09, wide=.030, seed=0, deep=.004, glow=None):
	"""A web of cracks, dark, or with something bright in them"""
	x, y = metres(c); s = c.seed + seed; g = np.abs(noise(x + .02 * noise(x, y, .03, s + 9), y, size, s, 2, .45) - .5); k = np.exp(-(g / wide) ** 2) * span(noise(x, y, size * 2.2, s + 2, 1), .30, .55) * full(c, on)
	if glow: G = rgb(glow); c.lay(G, np.exp(-(g / (wide * 3.2)) ** 2) * .45 * (k > -1) * span(noise(x, y, size * 2.2, s + 2, 1), .30, .55) * full(c, on), 'light'); c.lay(G, k); c.lay(np.minimum(G * 1.2 + .35, 1), np.exp(-(g / (wide * .45)) ** 2) * k); c.glow = np.maximum(c.glow, np.clip(k * 1.1, 0, 1) * c.mask)
	else: c.lay(rgb(base) * .32, k * .85); c.high = c.high - deep * k
	return k
