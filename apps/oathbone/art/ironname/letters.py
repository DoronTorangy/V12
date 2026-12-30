"""
The outlines of the iron name: OATHBONE in letters of our own, drawn as strokes of a broad nib (thick where the pen goes down, thin where
it goes across), their stems waisted, their ends drawn out to points like something cut from plate with a chisel. Between a roman and a
blackletter: read at once, and not kind. One unit is the height of a letter; the feet stand on 0.
"""
import math

import numpy as np

# the pen: how thick its strokes are, how thin, and the angle it is held at
THICK, THIN, HELD = 0.215, 0.082, math.radians(24)


def curve(points, count=26, soft=9):
	"""A smooth line through points (Catmull-Rom), evened out so that no point shows as a corner"""
	p = np.array(points, float)
	p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
	out = []
	for i in range(1, len(p) - 2):
		t = np.linspace(0, 1, count, endpoint=False)[:, None]
		a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
		out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
	line = np.concatenate([*out, p[-2:-1]])
	# points at even distances, then each the mean of those about it
	gone = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
	even = np.linspace(0, gone[-1], 160)
	line = np.stack([np.interp(even, gone, line[:, axis]) for axis in (0, 1)], 1)
	padded = np.concatenate([2 * line[0] - line[soft:0:-1], line, 2 * line[-1] - line[-2:-soft - 2:-1]])
	bell = np.hanning(2 * soft + 3)[1:-1]
	return np.stack([np.convolve(padded[:, axis], bell / bell.sum(), 'valid') for axis in (0, 1)], 1)


def edge(*points):
	"""A piece whose sides bend: each three points are a side's start, what it is drawn towards, and (the next's start) its end"""
	p = np.array(points, float)
	t = np.linspace(0, 1, 14, endpoint=False)[:, None]
	return [np.concatenate([p[i] * (1 - t) ** 2 + 2 * p[i + 1] * t * (1 - t) + p[(i + 2) % len(p)] * t**2 for i in range(0, len(p), 2)])]


def pen(points, thick=THICK, thin=THIN, ends=(1.0, 1.0), run=0.16, held=HELD):
	"""A stroke of the pen along a line, as the quads between its samples. `ends`: how wide it is at its start and end (0: drawn out to a point) over `run`"""
	line = np.array(points, float)
	way = np.gradient(line, axis=0)
	way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-9
	across = np.stack([-way[:, 1], way[:, 0]], 1)
	angle = np.arctan2(way[:, 1], way[:, 0])
	wide = thin + (thick - thin) * np.abs(np.sin(angle - held)) ** 1.35
	gone = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
	for end, far in ((ends[0], gone), (ends[1], gone[-1] - gone)):
		t = np.clip(far / run, 0, 1)
		wide = wide * (end + (1 - end) * (t * (2 - t)))
	bell = np.hanning(15)[1:-1]
	wide = np.convolve(np.pad(wide, 6, 'edge'), bell / bell.sum(), 'valid')
	left, right = line + across * wide[:, None] / 2, line - across * wide[:, None] / 2
	return [np.array([left[i], left[i + 1], right[i + 1], right[i]]) for i in range(len(line) - 1)]


def bowed(a, b, bow, count=10):
	"""From a to b, bent aside by `bow` in its middle"""
	a, b = np.array(a, float), np.array(b, float)
	t = np.linspace(0, 1, count)[:, None]
	way = b - a
	return a + way * t + np.array([-way[1], way[0]]) * bow * 4 * t * (1 - t)


def stem(x, low=0.0, high=1.0, wide=THICK, top=(0.1, 0.1), foot=(0.1, 0.1), tip=0.05, lean=0.0):
	"""
	An upright: waisted, and at both ends drawn out left and right to points (`top`, `foot`: how far to each side), its end cut hollow
	so that the points stand proud of it. `lean`: how far its top is set to the right
	"""
	h, w = high - low, wide / 2
	rows = np.linspace(0, 1, 40)
	waist = w * (1 - 0.13 * np.sin(np.pi * rows))
	reach = 0.17 / max(h, 0.3)

	def side(foot_out, top_out):
		flare = np.clip(1 - rows / reach, 0, 1) ** 2.3 * foot_out + np.clip(1 - (1 - rows) / reach, 0, 1) ** 2.3 * top_out
		return waist + flare

	left, right = side(foot[0], top[0]), side(foot[1], top[1])
	y = low + rows * h
	middle = x + lean * rows
	# the ends' hollow: from point to point, bitten in between
	along = np.linspace(-1, 1, 12)
	bite = tip * (along**2)
	upper = np.stack([np.interp(along, [-1, 1], [middle[-1] - left[-1], middle[-1] + right[-1]]), high + bite], 1)
	lower = np.stack([np.interp(along, [1, -1][::-1], [middle[0] - left[0], middle[0] + right[0]]), low - bite], 1)[::-1]
	return [np.concatenate([np.stack([middle - left, y], 1)[1:-1], upper, np.stack([middle + right, y], 1)[1:-1][::-1], lower])]


def arm(a, b, thin=THIN, end=0.13, back=0.05):
	"""A bar from a stem outwards that ends in a wedge, higher on both sides, its points drawn a little outwards"""
	(x0, y0), (x1, y1) = a, b
	t = np.linspace(0, 1, 16)
	wide = thin / 2 * (1 - 0.18 * np.sin(np.pi * t)) + end * np.clip((t - 0.55) / 0.45, 0, 1) ** 2.4
	x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
	return [np.concatenate([np.stack([x, y + wide], 1), [[x1 - back, (y1)]], np.stack([x, y - wide], 1)[::-1]])]


def letter_s():
	line = curve([(0.575, 0.86), (0.48, 0.935), (0.33, 0.955), (0.17, 0.895), (0.105, 0.745), (0.18, 0.605), (0.37, 0.485), (0.525, 0.345), (0.52, 0.16), (0.36, 0.045), (0.18, 0.065), (0.06, 0.155)])
	parts = pen(line, thick=0.235, thin=0.098, ends=(0.7, 0.7), run=0.12)
	# its ends: a blade across each, drawn out up and down
	parts += edge((0.61, 1.09), (0.56, 0.93), (0.44, 0.955), (0.50, 0.86), (0.50, 0.80), (0.585, 0.80), (0.635, 0.60), (0.60, 0.84))
	parts += edge((0.02, -0.09), (0.07, 0.07), (0.20, 0.04), (0.13, 0.14), (0.13, 0.215), (0.045, 0.215), (0.0, 0.40), (0.035, 0.16))
	return parts, 0.64


def letter_u():
	left = stem(0.17, 0.2, 1.0, foot=(0, 0), tip=0.05)
	bowl = pen(curve([(0.17, 0.36), (0.172, 0.21), (0.245, 0.085), (0.375, 0.045), (0.50, 0.095), (0.60, 0.215)]), ends=(1, 0.75))
	right = stem(0.625, 0.0, 1.0, wide=0.17, foot=(0.0, 0.15), tip=0.05)
	return left + bowl + right, 0.80


def letter_n():
	left = stem(0.15, 0.0, 0.93, wide=0.12, top=(0.0, 0.0), foot=(0.09, 0.09), tip=0.04)
	across = pen(bowed((0.115, 0.94), (0.715, 0.04), -0.022, 40), thick=0.235, held=math.radians(35))
	right = stem(0.715, 0.05, 1.0, wide=0.12, top=(0.1, 0.1), foot=(0, 0), tip=0.05)
	flag = edge((-0.02, 1.05), (0.09, 1.0), (0.225, 1.0), (0.21, 0.93), (0.20, 0.82), (0.12, 0.90), (0.08, 0.86), (0.07, 0.97))
	foot = edge((0.765, 0.22), (0.77, 0.0), (0.74, -0.19), (0.70, -0.03), (0.60, 0.03), (0.66, 0.10))
	return left + across + right + flag + foot, 0.87


def letter_d():
	bowl = pen(curve([(0.16, 0.95), (0.36, 0.955), (0.56, 0.865), (0.675, 0.68), (0.695, 0.47), (0.63, 0.24), (0.47, 0.085), (0.28, 0.045), (0.16, 0.05)]), thick=0.225, thin=0.09)
	return stem(0.19, 0.0, 1.0, top=(0.13, 0), foot=(0.13, 0)) + bowl, 0.82


def letter_e():
	parts = stem(0.17, 0.0, 1.0, top=(0.11, 0.02), foot=(0.11, 0.02))
	parts += arm((0.17, 0.955), (0.545, 0.955), end=0.115)
	parts += arm((0.17, 0.515), (0.47, 0.515), thin=0.075, end=0.1)
	parts += arm((0.17, 0.045), (0.58, 0.045), end=0.125)
	return parts, 0.625


def letter_r(kick=0.0):
	parts = stem(0.17, 0.0, 1.0, top=(0.12, 0), foot=(0.1, 0.09))
	parts += pen(curve([(0.16, 0.955), (0.34, 0.96), (0.50, 0.90), (0.565, 0.76), (0.525, 0.61), (0.40, 0.515), (0.22, 0.48)]), thick=0.215, thin=0.085)
	leg = curve([(0.33, 0.52), (0.44, 0.36), (0.56, 0.16), (0.70, -0.01), (0.83 + kick, -0.075 - kick * 0.6)])
	return parts + pen(leg, thick=0.215, thin=0.07, ends=(0.8, 0.0), run=0.34), 0.725


def letter_m():
	parts = stem(0.15, 0.0, 1.0, wide=0.115, top=(0.12, 0.0), foot=(0.09, 0.08), lean=0.03)
	parts += pen(bowed((0.17, 0.985), (0.49, 0.09), -0.015, 36), thick=0.225, held=math.radians(25))
	parts += pen(bowed((0.50, 0.09), (0.80, 0.985), -0.015, 36), thick=0.16, thin=0.07, held=math.radians(60))
	parts += stem(0.855, 0.0, 1.0, wide=0.21, top=(0.0, 0.12), foot=(0.09, 0.09), lean=-0.03)
	return parts + edge((0.40, 0.24), (0.47, 0.06), (0.495, -0.13), (0.52, 0.06), (0.575, 0.24), (0.49, 0.30)), 1.0


def letter_a():
	parts = pen(bowed((0.41, 1.0), (0.105, 0.03), 0.02, 36), thick=0.10, thin=0.075, held=math.radians(0))
	parts += pen(bowed((0.375, 1.02), (0.70, 0.03), -0.018, 36), thick=0.235, thin=0.1, held=math.radians(0))
	parts += arm((0.60, 0.33), (0.13, 0.33), thin=0.075, end=0.0)
	parts += edge((0.20, 1.12), (0.33, 1.045), (0.485, 1.045), (0.46, 0.98), (0.485, 0.86), (0.36, 0.86), (0.345, 0.93), (0.31, 1.03))
	parts += edge((-0.03, -0.05), (0.07, 0.03), (0.09, 0.16), (0.13, 0.14), (0.165, 0.14), (0.16, 0.03), (0.25, -0.05), (0.11, 0.03))
	parts += edge((0.50, -0.05), (0.60, 0.03), (0.575, 0.20), (0.66, 0.18), (0.725, 0.15), (0.77, 0.02), (0.87, -0.05), (0.69, 0.03))
	return parts, 0.80


def letter_k():
	parts = stem(0.17, 0.0, 1.0, top=(0.12, 0.06), foot=(0.1, 0.08))
	parts += pen(curve([(0.24, 0.46), (0.40, 0.62), (0.55, 0.83), (0.66, 1.0)]), thick=0.115, thin=0.075, ends=(1, 1.0), held=math.radians(-40))
	parts += edge((0.50, 1.05), (0.57, 0.98), (0.545, 0.83), (0.60, 0.84), (0.645, 0.86), (0.70, 0.97), (0.82, 1.06), (0.66, 0.97))
	leg = curve([(0.31, 0.55), (0.46, 0.36), (0.60, 0.13), (0.77, -0.075), (0.98, -0.19), (1.22, -0.20)])
	return parts + pen(leg, thick=0.245, thin=0.075, ends=(0.55, 0.0), run=0.62), 0.86


def letter_o():
	"""Round, leaning on its pen: two bows that cross at the top and at the foot, their ends drawn past each other into points"""
	left = curve([(0.56, 0.985), (0.36, 0.93), (0.17, 0.77), (0.105, 0.50), (0.165, 0.24), (0.33, 0.06), (0.47, 0.012)])
	right = curve([(0.30, 1.0), (0.47, 0.95), (0.665, 0.79), (0.735, 0.51), (0.675, 0.23), (0.49, 0.06), (0.265, 0.018)])
	parts = pen(left, thick=0.235, thin=0.095, ends=(0.0, 0.7), run=0.2) + pen(right, thick=0.235, thin=0.095, ends=(0.6, 0.0), run=0.2)
	# (its foot is drawn out to the left: out to the right it would be a Q)
	parts += edge((0.14, 1.14), (0.25, 1.01), (0.40, 1.0), (0.47, 0.96), (0.42, 0.90), (0.30, 0.90), (0.22, 0.93), (0.19, 1.02))
	parts += edge((0.13, -0.10), (0.24, 0.0), (0.38, -0.01), (0.46, 0.03), (0.42, 0.10), (0.30, 0.10), (0.21, 0.08), (0.18, 0.0))
	return parts, 0.84


def letter_t():
	"""A blade standing on its point under a beam whose ends hang down"""
	parts = stem(0.40, 0.03, 0.96, wide=0.215, top=(0.03, 0.03), foot=(0.09, 0.09), tip=0.05)
	parts += pen(curve([(0.02, 0.90), (0.20, 0.965), (0.40, 0.955), (0.60, 0.945), (0.80, 1.0)]), thick=0.16, thin=0.105, ends=(1, 1), held=math.radians(8))
	parts += edge((-0.05, 0.62), (-0.01, 0.78), (-0.045, 0.985), (0.04, 0.965), (0.12, 1.0), (0.13, 0.90), (0.115, 0.84), (0.02, 0.78))
	parts += edge((0.86, 0.66), (0.80, 0.80), (0.70, 0.86), (0.69, 0.93), (0.70, 1.0), (0.80, 1.0), (0.90, 1.10), (0.845, 0.90))
	parts += edge((0.315, 0.06), (0.36, 0.0), (0.40, -0.17), (0.44, 0.0), (0.485, 0.06), (0.40, 0.12))
	return parts, 0.81


def letter_h():
	left = stem(0.17, 0.0, 1.0, top=(0.11, 0.08), foot=(0.11, 0.08))
	right = stem(0.665, 0.0, 1.0, wide=0.195, top=(0.08, 0.12), foot=(0.08, 0.12))
	bar = pen(bowed((0.20, 0.475), (0.66, 0.545), -0.05, 30), thick=0.115, thin=0.09, held=math.radians(0))
	thorn = edge((0.36, 0.52), (0.41, 0.42), (0.425, 0.28), (0.445, 0.42), (0.50, 0.53), (0.43, 0.56))
	return left + bar + right + thorn, 0.835


def letter_b():
	parts = stem(0.17, 0.0, 1.0, top=(0.12, 0), foot=(0.12, 0))
	parts += pen(curve([(0.16, 0.955), (0.33, 0.96), (0.47, 0.905), (0.53, 0.775), (0.485, 0.64), (0.36, 0.555), (0.20, 0.53)]), thick=0.205, thin=0.085)
	parts += pen(curve([(0.24, 0.545), (0.43, 0.535), (0.59, 0.445), (0.635, 0.285), (0.565, 0.125), (0.40, 0.045), (0.16, 0.045)]), thick=0.23, thin=0.09)
	return parts, 0.745


def moved(parts, x, y=0.0, size=1.0):
	return [part * size + np.array([x, y]) for part in parts]


def word():
	"""The whole word: its pieces, letter by letter, about its own middle. The first and the last stand taller than the rest"""
	first, last = 1.3, 1.26
	row = [
		(letter_o(), first, -0.15),
		(letter_a(), 1, 0),
		(letter_t(), 1, 0),
		(letter_h(), 1, 0),
		(letter_b(), 1, 0),
		(letter_o(), 1, 0),
		(letter_n(), 1, 0),
		(letter_e(), last, -0.13),
	]
	# how much nearer each stands to the one before: their points touch, so that it is one piece of iron
	near = [0, 0.06, 0.03, 0.0, -0.025, -0.015, -0.01, 0.0]
	x, out = 0.0, []
	for (parts, wide), size, y in row:
		x -= near[len(out)]
		out.append(moved(parts, x, y, size))
		x += wide * size
	middle = x / 2
	return [moved(parts, -middle, -0.5) for parts in out], x
