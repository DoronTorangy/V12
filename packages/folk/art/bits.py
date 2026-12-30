"""What comes off the dead: small pictures, four to a sheet, all greys to be coloured by the effect that throws them (`src/effects.ts`).
`Blender --background --factory-startup --python bits.py` writes them to `public/textures/folk`"""
import math, os
import bpy
import numpy as np

SIZE = 128
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/textures/folk')
y, x = np.mgrid[0:SIZE * 2, 0:SIZE * 2] / (SIZE * 2 - 1) * 2 - 1; y = -y
rnd = np.random.default_rng(7)
soft = lambda d, w=.02: np.clip(.5 - d / w, 0, 1)

def plume(i):
	"""A feather, its quill down: some with a gap torn in the vane"""
	bend = (.18, -.24, .32, -.10)[i]; t = (y + .92) / 1.84; mid = bend * (t - .5) ** 2 * 2 - bend * .25; s = x - mid
	wide = np.where(t > .16, (.30, .22, .26, .34)[i] * np.sin(np.clip((t - .16) / .84, 0, 1) ** .72 * math.pi) ** .62, 0); side = np.where(s > 0, .72, 1.12)
	d = np.abs(s) - wide * side; barb = np.sin((t * 62 - np.abs(s) * 34)) * .5 + .5; gap = np.zeros_like(x)
	for at, k in (((.42, 1), (.66, -1)), ((.55, 1),), ((.35, -1), (.72, 1)), ((.6, -1),))[i]: gap = np.maximum(gap, (s * k > .02) * soft(np.abs(t - at - np.abs(s) * .45) - .035 * np.abs(s) / .2, .02))
	vane = soft(d + .03 * barb, .03) * (1 - gap); quill = soft(np.abs(s) - .022 * (1.25 - t), .015) * (t > 0) * (t < .97)
	return np.clip(.62 + .22 * barb + .16 * (s > 0) - .30 * np.exp(-(s / .05) ** 2) + .5 * quill - .25 * np.exp(-(d / .05) ** 2), 0, 1), np.maximum(vane, quill)

def poly(points):
	d = np.full(x.shape, -9.); n = len(points); cx, cy = np.mean(points, axis=0)
	for k in range(n):
		(ax, ay), (bx, by) = points[k], points[(k + 1) % n]; nx, ny = by - ay, ax - bx; l = math.hypot(nx, ny); nx, ny = nx / l, ny / l
		if (cx - ax) * nx + (cy - ay) * ny > 0: nx, ny = -nx, -ny
		d = np.maximum(d, (x - ax) * nx + (y - ay) * ny)
	return d

def shard(i):
	"""A broken piece of something fired or grown: a face, a lit edge, a broken one"""
	n = (5, 4, 6, 3)[i]; a = np.sort(rnd.uniform(0, 1, n) * .5 + np.arange(n)) / n * math.tau; r = rnd.uniform(.55, .92, n); d = poly([(math.cos(q) * k, math.sin(q) * k * .8) for q, k in zip(a, r)])
	crack = np.exp(-(np.abs(x * .8 + y * .6 + .10 * np.sin(y * 9 + i)) / .025) ** 2) * (i % 2 == 0)
	return np.clip(.55 + .30 * (y - x) * .6 + .35 * np.exp(-((d + .07) / .05) ** 2) * (y - x > 0) - .35 * np.exp(-((d + .05) / .07) ** 2) * (y - x < 0) - .4 * crack, 0, 1), soft(d, .03)

def scrap(i):
	"""A torn piece of a moth's wing: veined, its edge ragged"""
	a = np.arctan2(y, x); r = np.hypot(x * (1.0, 1.3, .9, 1.15)[i], y); edge = .72 + .10 * np.sin(a * 3 + i * 2) + .06 * np.sin(a * 7 + i) + .035 * np.sin(a * 17 + i * 3)
	v = np.abs(np.sin((np.arctan2(y + 1.1, x + .1 * i)) * 13)); vein = np.exp(-(v / .16) ** 2); eye = np.hypot(x - .12, y - .15); ring = np.exp(-((eye - .24) / .05) ** 2) * (i in (0, 3))
	# (torn across: a piece of one, not one)
	for q, by in ((i * 1.7 + .4, .16 + .08 * (i % 2)), (i * 1.7 + 2.3, .30), (i * 1.7 + 4.2, .42)): edge = np.minimum(edge, r - (x * math.cos(q) + y * math.sin(q) - by - .07 * np.sin((x * math.sin(q) - y * math.cos(q)) * 11 + i) - .03 * np.sin((x * math.sin(q) - y * math.cos(q)) * 31)))
	return np.clip(.66 + .20 * r - .34 * vein + .34 * ring - .4 * np.exp(-(eye / .12) ** 2) * (i in (0, 3)), 0, 1), soft(r - edge, .04) * .96

def splinter(i):
	"""Wood, broken along its grain"""
	w = (.13, .20, .10, .16)[i]; tip = .9 - .5 * np.abs(np.sin(x * 23 + i * 2)) * .6 - np.abs(x) * .8; s = x - .06 * np.sin(y * 3 + i); d = np.maximum(np.abs(s) - w, np.abs(y) - tip)
	return np.clip(.62 + .22 * np.sin(s * 60 + np.sin(y * 4) * 2) + .25 * np.exp(-((s + w * .7) / .04) ** 2) - .25 * (s > w * .5), 0, 1), soft(d, .03)

for name, fn in dict(plume=plume, shard=shard, scrap=scrap, splinter=splinter).items():
	sheet = np.ones((SIZE, SIZE * 4, 4), 'f4')
	for i in range(4):
		for k, plane in enumerate(fn(i)): m = plane.reshape(SIZE, 2, SIZE, 2).mean((1, 3)); sheet[:, i * SIZE:(i + 1) * SIZE, *(([0, 1, 2],) if k == 0 else (3,))] = m[..., None] if k == 0 else m
	# (a picture of Blender's runs up from its foot)
	img = bpy.data.images.new(name, SIZE * 4, SIZE, alpha=True); img.colorspace_settings.name = 'sRGB'; img.alpha_mode = 'STRAIGHT'; img.pixels = sheet[::-1].ravel().tolist(); img.filepath_raw = os.path.join(OUT, name + '.png'); img.file_format = 'PNG'; img.save()
