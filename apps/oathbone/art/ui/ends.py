"""
What strikes the picture as a mission is over: a burst of blood and what runs from it, and the words, cut by hand with a wide knife.

	<python with numpy> -B art/ui/ends.py [burst,runs,lost,stands]

Writes `public/images/ui/end/<name>.webp`. The words are pictures of letters of our own (`KNIFE`: each letter a few strokes of a blade, every stroke
wide where the blade went in and narrow where it left); a word that is not here is written in the game's typeface (`src/look/ends.ts`).
"""
import sys

from stuffs import *  # noqa: F403
from stuffs import Sheet, Stuff

WIDE, HIGH = 1600, 900
# where it strikes
HIT = (520, 330)

# Each letter: how wide it is, and its strokes (from x, y to x, y in its box, y down, then how thick at each end), in the order they were cut
THICK, THIN = 0.20, 0.085
KNIFE = {
	'A': (0.62, [(0.30, -0.02, 0.02, 1.01, 0.09, 0.13), (0.29, -0.03, 0.56, 1.0, 0.11, THICK), (0.08, 0.66, 0.50, 0.62, THIN, 0.05)]),
	'D': (0.60, [(0.12, -0.01, 0.11, 1.02, THICK, 0.17), (0.02, 0.04, 0.40, 0.08, 0.06, 0.12), (0.37, 0.04, 0.53, 0.46, 0.12, 0.18), (0.53, 0.42, 0.35, 0.95, 0.18, 0.10), (0.42, 0.90, 0.02, 0.97, 0.10, 0.06)]),
	'E': (0.50, [(0.12, 0.0, 0.13, 1.0, THICK, 0.18), (0.03, 0.05, 0.50, 0.02, 0.10, 0.05), (0.12, 0.49, 0.42, 0.46, THIN, 0.05), (0.03, 0.96, 0.52, 0.94, 0.07, 0.12)]),
	'F': (0.48, [(0.12, -0.02, 0.10, 1.05, THICK, 0.12), (0.02, 0.05, 0.52, 0.00, 0.11, 0.05), (0.12, 0.48, 0.41, 0.44, THIN, 0.045)]),
	'G': (0.60, [(0.52, 0.12, 0.26, 0.02, 0.10, 0.09), (0.30, 0.01, 0.07, 0.42, 0.10, 0.18), (0.07, 0.38, 0.24, 0.95, 0.18, 0.12), (0.19, 0.95, 0.50, 0.93, 0.10, 0.09), (0.47, 0.54, 0.48, 1.0, 0.15, 0.13), (0.32, 0.55, 0.58, 0.53, 0.06, 0.07)]),
	'I': (0.24, [(0.12, -0.01, 0.12, 1.02, THICK, 0.15)]),
	'L': (0.46, [(0.12, -0.02, 0.12, 1.0, 0.16, THICK), (0.03, 0.96, 0.48, 0.92, 0.08, 0.13)]),
	'N': (0.64, [(0.10, 0.0, 0.10, 1.03, 0.13, 0.11), (0.05, -0.02, 0.55, 1.02, 0.15, 0.18), (0.54, -0.03, 0.54, 1.0, 0.13, 0.10)]),
	'S': (0.50, [(0.47, 0.12, 0.24, 0.01, 0.12, 0.09), (0.27, 0.00, 0.08, 0.27, 0.10, 0.16), (0.07, 0.24, 0.43, 0.70, 0.18, 0.18), (0.44, 0.65, 0.27, 0.97, 0.16, 0.10), (0.32, 0.96, 0.02, 0.86, 0.10, 0.13)]),
	'T': (0.54, [(0.27, 0.0, 0.27, 1.04, THICK, 0.13), (-0.02, 0.07, 0.56, 0.01, 0.09, 0.08)]),
	' ': (0.24, []),
}


def stroke(shape, x0, y0, x1, y1, a, b, r):
	"""One cut: a wedge, its ends slanted as the blade was held"""
	dx, dy = x1 - x0, y1 - y0
	long = np.hypot(dx, dy)
	nx, ny = -dy / long, dx / long
	slant = [r.normal() * 0.12 * each + 0.10 * each for each in (a, b)]
	ux, uy = dx / long, dy / long
	corners = [
		(x0 + nx * a / 2 - ux * slant[0], y0 + ny * a / 2 - uy * slant[0]),
		(x1 + nx * b / 2 + ux * slant[1], y1 + ny * b / 2 + uy * slant[1]),
		(x1 - nx * b / 2 - ux * slant[1] * 0.4, y1 - ny * b / 2 - uy * slant[1] * 0.4),
		(x0 - nx * a / 2 + ux * slant[0] * 0.4, y0 - ny * a / 2 + uy * slant[0] * 0.4),
	]
	return poly(shape, corners)


def lettering(text, tall, space=0.075, seed=1):
	"""The word as a shape: its distance, with room round it (above, below for what runs)"""
	r = np.random.default_rng(seed)
	wide = sum(KNIFE[each][0] + space for each in text) * tall
	margin = int(tall * 0.22)
	shape = (int(tall * 1.75), int(wide + margin * 2))
	best = np.full(shape, 1e6, np.float32)
	left = margin
	for each in text:
		size, cuts = KNIFE[each]
		drop, lean = r.normal() * 0.016 * tall, r.normal() * 0.012
		for x0, y0, x1, y1, a, b in cuts:
			spots = [(left + (x + lean * (0.5 - y)) * tall, margin + y * tall + drop) for x, y in ((x0, y0), (x1, y1))]
			best = np.minimum(best, stroke(shape, *spots[0], *spots[1], a * tall, b * tall, r))
		left += (size + space) * tall
	return best, margin


def word(text, tall, tones, seed, blood):
	"""A word cut into the picture: its edge torn by the grain, places the blade missed, scratched over; with `blood`, it runs"""
	d, margin = lettering(text, tall, seed=seed)
	shape = d.shape
	x, y = places(shape)
	d = d + noise(shape, (150, 13), seed + 1, 3, 0.6) * tall * 0.0045 + noise(shape, 11, seed + 2, 3, 0.7) * tall * 0.005 + noise(shape, 70, seed + 9, 2) * tall * 0.006
	# where the wood did not come away, along its grain
	missed = smooth(noise(shape, (190, 7), seed + 3, 3, 0.6) * 0.8 + noise(shape, 110, seed + 4, 4, 0.65) * 0.8, 1.12, 1.24)
	d = d + missed * tall * 0.2
	r = np.random.default_rng(seed + 5)
	if blood:
		inside = d < -tall * 0.02
		for _ in range(26):
			px = int(r.uniform(margin, shape[1] - margin))
			rows = np.nonzero(inside[:, px])[0]
			if not len(rows):
				continue
			foot, long, thick = rows[-1], tall * r.uniform(0.05, 0.5) ** 1.3, tall * r.uniform(0.008, 0.02)
			way = [(px + np.sin(k * 1.3 + px) * 1.6, foot - 6 + long * k / 6) for k in range(7)]
			down, _ = line(shape, way, thick)
			d = np.minimum(d, down + (y - foot) / long * thick * 0.22)
			d = np.minimum(d, disc(shape, *way[-1], thick * r.uniform(0.6, 0.95)))
	sheet = Sheet(shape[1], shape[0])
	tone = ramp(np.clip(0.55 + noise(shape, 90, seed + 6, 6, 0.65) * 0.36 - smooth(y, margin, margin + tall * 1.3) * 0.18, 0, 1), *tones)
	sheet.put(Stuff(tone, noise(shape, (60, 9), seed + 7, 4) * 1.0, 0.34 if blood else 0.1), d, 6, tall * 0.02)
	scratches(sheet, 26, seed + 8, (tall * 0.2, tall * 0.9), 2.2, 0.3)
	picture = lit(sheet, sun=0.85, sky=0.55, ground=False)
	# (a dark breath round it, so that it stands on whatever is behind)
	there = picture[..., 3]
	round_ = np.clip(blur(there, tall * 0.035) * 1.25, 0, 1) * 0.78
	whole = there + round_ * (1 - there)
	picture[..., :3] *= (there / np.maximum(whole, 1e-4))[..., None]
	picture[..., 3] = whole
	return picture


def wet(there, thick, seed):
	"""Blood on the picture itself: nearly black where it is thick, its rim darker, wet lights on it"""
	shape = there.shape
	sheet = Sheet(shape[1], shape[0])
	tone = ramp(np.clip(0.52 - thick * 0.36 + noise(shape, 60, seed, 4) * 0.16, 0, 1), '#1a0203', '#4a0708', '#7d0f0d')
	sheet.put(Stuff(tone * (1 - np.clip(blur(there, 2) - blur(there, 5), 0, 1) * 0.5)[..., None], thick * 5 + noise(shape, 90, seed + 1, 3) * thick * 5, 0.5), (0.5 - there) * 4, 4, 3)
	picture = lit(sheet, sun=0.62, sky=0.55, ground=False)
	picture[..., 3] = np.clip(there * (0.74 + thick * 0.4), 0, 0.97)
	return picture


def burst():
	"""The blow: a torn middle, tongues thrown outward, most of them across to the right, a mist of drops"""
	shape = (HIGH, WIDE)
	x, y = places(shape)
	r = np.random.default_rng(4)
	# (its edge by the way out: short nearly all round, long where it was thrown)
	turn, far = np.arctan2(y - HIT[1], x - HIT[0]), np.hypot(x - HIT[0], y - HIT[1])
	turn = turn + noise(shape, 130, 5, 3) * 0.05
	edge = 118 + 34 * np.cos(turn * 3 + 1) + 22 * np.cos(turn * 7 + 2)
	for _ in range(150):
		way_ = r.normal() * 0.95 + (0.05 if r.random() < 0.7 else 3.1)
		off = np.abs((turn - way_ + np.pi) % (2 * np.pi) - np.pi)
		reach = r.gamma(1.6, 95) * (1.35 if np.cos(way_) > 0 else 0.7)
		edge = np.maximum(edge, 110 + reach * np.clip(1 - (off / r.uniform(0.012, 0.05)) ** 0.8, 0, 1))
	there = np.clip((edge - far + noise(shape, 22, 6, 4) * 7) * 0.5, 0, 1).astype(np.float32)
	for _ in range(1500):
		# (drops: few are large, the far ones drawn out along their way)
		way_ = r.normal() * 0.8 + (0.02 if r.random() < 0.8 else 3.1)
		off = 130 + r.gamma(1.7, 190) * (1.2 if np.cos(way_) > 0 else 0.6)
		cx, cy = HIT[0] + np.cos(way_) * off, HIT[1] + np.sin(way_) * off + (off / 900) ** 2 * 60
		radius = 0.8 + r.pareto(1.9) * 1.7
		if radius > 26 or not (0 < cx < WIDE and 0 < cy < HIGH):
			continue
		drawn, reach = 1 + r.random() * 2.6 * min(off / 500, 1.4), 0
		reach = int(radius * drawn + 4)
		part = (slice(max(0, int(cy) - reach), int(cy) + reach), slice(max(0, int(cx) - reach), int(cx) + reach))
		dx, dy = x[part] - cx, y[part] - cy
		a, b = dx * np.cos(way_) + dy * np.sin(way_), -dx * np.sin(way_) + dy * np.cos(way_)
		there[part] = np.maximum(there[part], np.clip((1 - np.hypot(a / drawn, b * (1 + 0.35 * np.sign(a) * np.clip(np.abs(a) / (radius * drawn), 0, 1)))/ radius) * radius + 0.5, 0, 1))
	for _ in range(26):
		# (a tongue: from the middle outward, thick, thin, and a drop at its end)
		turn = r.normal() * 0.75 + (0.1 if r.random() < 0.72 else 3.1)
		start, long, thick = r.uniform(60, 110), r.uniform(120, 560) * (1 if np.cos(turn) > 0 else 0.55), r.uniform(5, 17)
		bend = r.normal() * 0.13
		way = [(HIT[0] + np.cos(turn + bend * t) * (start + long * t), HIT[1] + np.sin(turn + bend * t) * (start + long * t) + 46 * t * t) for t in np.linspace(0, 1, 8)]
		d, along = line(shape, way, thick)
		t = along / long
		d = d + thick * 0.5 * smooth(t, 0, 0.72) * 0.86 + smooth(noise(shape, 34, int(thick * 9), 2), 0.35, 0.9) * smooth(t, 0.3, 0.8) * thick
		there = np.maximum(there, np.clip(0.5 - d, 0, 1))
		there = np.maximum(there, np.clip(0.5 - disc(shape, *way[-1], thick * r.uniform(0.25, 0.5)), 0, 1))
	thick = np.clip(blur(there, 9) * 1.15 - 0.15, 0, 1) * there
	return wet(there, thick, 21)


def running():
	"""What runs from it, one stream slower than the other: shown from above downward"""
	shape = (HIGH, WIDE)
	r = np.random.default_rng(9)
	there = np.zeros(shape, np.float32)
	x, y = places(shape)
	for _ in range(34):
		px = HIT[0] + r.normal() * 210 + (r.uniform(0, 620) if r.random() < 0.35 else 0)
		top, long, thick = HIT[1] + r.uniform(-60, 90), r.uniform(120, 560), r.uniform(3, 11)
		way = [(px + np.sin(k * 0.9 + px) * thick * 0.5 + noise((1, 16), 5, int(px), 2)[0, k] * 5, top + long * k / 12) for k in range(13)]
		d, along = line(shape, way, thick)
		d = d + thick * 0.24 * smooth(along, 0, long * 0.8)
		there = np.maximum(there, np.clip(0.5 - d, 0, 1))
		there = np.maximum(there, np.clip(0.5 - disc(shape, *way[-1], thick * 0.62), 0, 1))
	thick = np.clip(blur(there, 4) * 1.2 - 0.1, 0, 1) * there
	return wet(there, thick, 22)


THINGS = {
	'burst': lambda: burst(),
	'runs': lambda: running(),
	'lost': lambda: word('FALLEN', 300, ('#200203', '#520708', '#841110'), 31, True),
	'stands': lambda: word('STILL STANDING', 210, ('#6d6150', '#b0a287', '#dcd0b4'), 41, False),
}

if __name__ == '__main__':
	for name in next((each.split(',') for each in sys.argv[1:]), THINGS):
		save(THINGS[name](), f'end/{name}.webp', 82)
