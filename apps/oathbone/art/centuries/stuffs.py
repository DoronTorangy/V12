"""
What both sides of The Red Centuries are made of. The Sworn: brown stone, oak and brass, and lanterns of warm gold. The Forsworn: pale stone, black iron
and bone, and a cold blue fire that nothing holds but claws. The owner's colour is on cloth alone
"""
from close import over
from kit import *

# the owner's cloth: dark, so that it takes the colour deep
CLOTH = '#8a8a8a'
COLD, COLD_CORE = '#2f7fe0', '#a8dcff'


@stuff
def warm_light(t, much=1.0):
	"""A lantern's glass: brass-gold, a flame's heat in the middle of each pane"""
	heat = t.clouds((0.16, 0.16, 0.3), 1, 3)
	# (painted deep: daylight comes on top of what shines, and makes peach of a bright one)
	t.lay('#a84a06')
	t.lay('#6e2604', span(heat, 0.45, 0.25) * 0.8)
	t.lay('#f09a1c', span(heat, 0.55, 0.82))
	t.glow = mix(rgb('#d85c06'), rgb('#ffb030'), span(heat, 0.5, 0.82)[:, None]) * much
	t.crisp[:] = 0.8


@stuff
def cold_light(t, much=1.0, size=0.2):
	"""The Forsworn's fire where it is thick enough to touch: deep blue, white veins in it"""
	heat = t.clouds((size, size, size * 2.2), 1, 3)
	vein = t.veins(size * 2.6, 0.05, 3)
	t.lay('#16468f')
	t.lay(COLD, span(heat, 0.35, 0.6))
	t.lay(COLD_CORE, np.maximum(span(heat, 0.56, 0.82), vein * 0.8))
	t.glow = mix(rgb('#1a5cc0'), rgb('#9ad4ff'), np.maximum(span(heat, 0.5, 0.85), vein * 0.8)[:, None]) * much
	t.crisp[:] = 0.8


@stuff
def lit_by(t, made, lights, colour):
	"""Another stuff, with the light of lamps near by on it. `lights`: (where, how far, how strong)"""
	made(t)
	for place, reach, much in lights:
		way = np.asarray(place, 'f4') - t.at
		far = np.linalg.norm(way, axis=1)
		faces = np.clip((unit(way) * t.out).sum(1) * 0.6 + 0.5, 0, 1)
		lit = np.exp(-(far / reach) ** 2) * faces * much
		t.lay(colour, lit * 0.6, 'light')
		t.shine(colour, lit * 0.4)


def _lit(made, lights, colour):
	if not lights:
		return made
	kept = lit_by(made, lights, colour)
	if hasattr(made, 'surface'):
		kept.surface = made.surface
	return kept


@stuff
def stained(t, made, colour, much=0.5, high=9.0):
	"""Another stuff, streaked down from a height"""
	made(t)
	t.streaked(colour, much * span(t.at[:, 2], 0.0, high), 0.14, 1.1)


class Sworn:
	"""Their stuffs; `lights` are the lamps that shine on them"""
	def __init__(self, lights=()):
		lit = lambda made: _lit(made, lights, '#ff9a3a')
		self.wall = lit(over(stone_paint('#6c5d4b', second='#4b4138', moss='#565a34', dirt='#3a3026', cracked=0.5), 'masonry', 2.2, 2.1))
		self.block = lit(over(stone_paint('#83725b', second='#5d5040', moss='#565a34', dirt='#3a3026'), 'stone'))
		self.foot = over(stone_paint('#6a5f52', second='#4c443c', moss='#565a34', dirt='#2e2822'), 'stone')
		self.oak = lit(over(wood('#5b4029', worn=0.7), 'wood'))
		self.post = lit(over(wood('#5b4029', worn=0.7, along='z'), 'wood'))
		self.shingle = lit(over(wood('#4a3a34', worn=0.5, moss='#565a34'), 'shingles'))
		self.brass = lit(metal('#77572a', worn=0.95, hammered=1.0, shine=True))
		self.iron = lit(metal('#4d4a4c', rust=0.5))
		self.roof = lit(over(metal('#3b3a42', worn=0.8, rust=0.3, hammered=0.6), 'iron'))
		self.light = warm_light()
		self.cloth = cloth_paint(CLOTH, hem='#e0e0e0', worn=0.5)
		self.rope = rope_paint('#9a7d4e')


class Forsworn:
	def __init__(self, lights=()):
		lit = lambda made: _lit(made, lights, '#5aa6ff')
		self.wall = lit(over(stone_paint('#727a85', second='#4d5461', dirt='#33363f', cracked=0.9), 'masonry', 2.2, 2.1))
		self.block = lit(over(stone_paint('#868d97', second='#596170', dirt='#33363f', cracked=0.9), 'stone'))
		self.foot = over(stone_paint('#5f6672', second='#434955', dirt='#25272e', cracked=0.9), 'stone')
		self.iron = lit(metal('#3c414d', worn=0.9, rust=0.25, hammered=0.9, shine=True))
		self.bone = lit(over(bone('#a5a294', worn=0.6), 'bone'))
		self.wood = lit(over(wood('#3d3a40', worn=0.6), 'wood'))
		self.light = cold_light()
		self.cloth = cloth_paint(CLOTH, worn=0.9, faded=0.6)


# ------------------------------------------------------------------ parts of both

def claw(path, thick, sides=7, tip=0.06, smooth=4):
	"""What holds: a limb drawn to a point along a line, swollen at its joints"""
	many = len(path)
	radii = [thick * (1 - 0.72 * (i / (many - 1)) ** 1.2) for i in range(many - 1)] + [thick * tip]
	return tube(path, radii, sides, smooth, form=lambda a, s: 1 + 0.05 * np.sin(s * many * 3.1) + 0.06 * np.cos(a * 3), crease=46)


def round_about(path, angle):
	"""A line of (out, up) or (out, aside, up) set going out from the middle, `angle` degrees round"""
	a = math.radians(angle)
	out = []
	for spot in path:
		r, side, z = spot if len(spot) == 3 else (spot[0], 0.0, spot[1])
		out.append((math.cos(a) * r - math.sin(a) * side, math.sin(a) * r + math.cos(a) * side, z))
	return out


def slabs(wide, high, seed, steps=2, shrink=0.16, sides=4):
	"""Steps of laid blocks that go a little into the ground, each course smaller: a square of `wide`"""
	random = np.random.RandomState(seed)
	out = []
	for step in range(steps):
		edge = wide - step * shrink * 2
		tall = high / steps
		many = max(2, round(edge / 0.62))
		for side in range(4):
			for i in range(many):
				long = edge / many
				form = stone(long * 0.98, 0.42, tall + 0.10, seed * 31 + step * 97 + side * 13 + i, 0.045, 0.16)
				out.append(form.moved(-edge / 2 + long * (i + 0.5), -edge / 2 + 0.21 + random.uniform(-0.03, 0.03), step * tall - 0.10).turned(z=side * 90))
		out.append(box(edge - 0.5, edge - 0.5, step * tall + tall - 0.03, 0))
	return out


def flying(b, name, place, wide, long, turn, made, tail='swallow', bar=None, lean=7.0, fine=1.2, on='root'):
	"""A banner from `place` down, faced `turn` degrees round from the front and leaning out at its foot, with its bar"""
	a = math.radians(turn)
	out = np.array((math.sin(a), -math.cos(a), 0))
	foot = np.asarray(place, 'f8') + out * math.sin(math.radians(lean)) * long - (0, 0, long * math.cos(math.radians(lean)))
	hang = b.hanging(name, place, foot, 3, on)
	b.put(cloth(wide, long, 7, 9, 3, 0.06, tail, 0.02, int(abs(turn)) + 3).turned(x=-lean).turned(z=turn).to(place), made, on=hang, team=True, fine=fine)
	if bar is not None:
		b.put(tube([(-wide / 2 - 0.10, 0, 0), (wide / 2 + 0.10, 0, 0)], 0.045, 7, 0).turned(z=turn).to(np.asarray(place) + (0, 0, 0.01)), bar, on=on)
		b.many(ball(0.075, 7, 5), bar, [at(np.asarray(place) + np.array((math.cos(a), math.sin(a), 0)) * s * (wide / 2 + 0.11)) for s in (-1, 1)], on=on)


def lantern(b, place, size, its, on='root', hung=0.0, panes=6):
	"""A lamp of the Sworn with its foot at `place`: brass, glass, a little roof. `hung`: on a chain that long over it. Its light is at the middle of it"""
	x, y, z = place
	glass_ = lathe([(0.20, 0.0), (0.32, 0.20), (0.35, 0.42), (0.23, 0.68)], panes, crease=20).scaled(size)
	b.put(glass_.to(place), its.light, on=on, fine=1.2)
	b.put(lathe([(0.0, -0.12), (0.14, -0.10), (0.25, -0.02), (0.25, 0.05), (0.18, 0.05)], panes, crease=25).scaled(size).to(place), its.brass, on=on)
	b.put(lathe([(0.22, 0.64), (0.29, 0.66), (0.27, 0.73), (0.20, 0.735)], panes, crease=25).scaled(size).to(place), its.brass, on=on)
	b.put(lathe([(0.265, 0.72), (0.13, 0.88), (0.07, 0.99)], panes, crease=25).scaled(size).to(place), its.roof, on=on)
	b.put(lathe([(0.075, 0.96), (0.10, 0.99), (0.09, 1.06), (0.0, 1.16)], panes, crease=25).scaled(size).to(place), its.brass, on=on)
	if size > 1:
		b.put(together([tube(round_about([(0.275, 0.725), (0.14, 0.88), (0.08, 0.98)], 360 / panes * i), 0.02, 5, 0).scaled(size).to(place) for i in range(panes)]), its.brass, on=on)
	ribs = [tube(round_about([(0.21, 0.0), (0.335, 0.20), (0.365, 0.42), (0.24, 0.68)], 360 / panes * i), 0.026, 5, 2).scaled(size).to(place) for i in range(panes)]
	b.put(together(ribs), its.brass, on=on)
	if hung:
		b.put(chain([(x, y, z + 1.12 * size), (x, y, z + 1.12 * size + hung)], 0.16, 0.026), its.iron, on=on)


def flame_of(high, wide, seed=0, sides=10):
	"""A tongue of fire gone stiff: a drop drawn up and wrung"""
	form = lathe([(0.0, 0.0), (wide * 0.72, high * 0.10), (wide, high * 0.28), (wide * 0.78, high * 0.50), (wide * 0.36, high * 0.76), (0.0, high)], sides,
		lambda a, s: 1 + 0.16 * np.sin(a * 3 + s * 7 + seed), 3, crease=70)

	def wrung(p):
		up = p[:, 2] / high
		return p + np.stack([np.sin(up * 4.2 + seed) * 0.16 * wide * up * 1.6, np.cos(up * 3.4 + seed) * 0.16 * wide * up, 0 * up], -1)
	return form.bent(wrung)


def fire_of(high, wide, seed=0):
	"""A fire of them: one tall, and four that lick up round its foot"""
	parts = [flame_of(high, wide, seed)]
	for i, (size, turn) in enumerate(((0.66, 20), (0.52, 118), (0.72, 205), (0.48, 290))):
		tongue = flame_of(high * size, wide * 0.42, seed + i * 1.7 + 1, 7)
		parts.append(tongue.turned(x=-17).moved(0, -wide * 0.80, high * 0.10).turned(z=turn))
	return together(parts)
