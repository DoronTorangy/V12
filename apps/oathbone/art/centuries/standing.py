"""
What the two sides of The Red Centuries have standing: towers, the heavier ones by the core, gatehouses, the cores themselves, and the trader's place. Both
sides' are of one size (`src/centuries/units.ts`: a tower 2 by 2 cells, a gatehouse 3 by 3, a core 4 by 4) and nothing else of them is alike, so that
whose it is can be told by its outline alone: the Sworn build square and roofed, round a lantern; the Forsworn's are claws about a blue fire
"""
from stuffs import *

buildings = {}
building = maker_of(buildings)


# ------------------------------------------------------------------ towers

def sworn_shaft(b, its, wide, foot, top, seed, square=0.9):
	"""A square tower that goes narrower, its corners held by buttresses, bands of iron round it and lit slits in it"""
	taper = lambda z: wide * (1 - 0.20 * (z - foot) / (top - foot))
	shaft = lathe([(taper(foot) * 0.72, foot - 0.1), (taper((foot + top) / 2) * 0.70, (foot + top) / 2), (taper(top) * 0.70, top)], 4, crease=30).turned(z=45)
	b.put(shaft.finer(1).roughened(0.02, 0.3, seed), its.wall, fine=1.1)
	for turn in (45, 135, 225, 315):
		buttress = together([stone(0.40, 0.46, 0.62, seed + turn, 0.05, 0.12).moved(0, 0, 0), stone(0.34, 0.38, 0.55, seed + turn + 1, 0.05, 0.12).moved(0, 0.05, 0.60),
			stone(0.28, 0.30, 0.50, seed + turn + 2, 0.05, 0.12).moved(0, 0.10, 1.13)])
		b.put(buttress.turned(z=turn).moved(math.sin(math.radians(turn)) * wide * 0.66, -math.cos(math.radians(turn)) * wide * 0.66, foot - 0.06), its.block)
	for z in np.linspace(foot + (top - foot) * 0.50, top - 0.25, 2):
		edge = taper(z) * 0.70 * 1.06
		b.put(lathe([(edge * 0.94, -0.07), (edge, -0.07), (edge, 0.07), (edge * 0.94, 0.07)], 4, crease=30).turned(z=45).moved(z=z), its.iron)
	return taper


def sworn_door(b, its, y, z, wide=0.52, high=0.92):
	b.put(arch(wide, high, 0.15, 0.26, 7, 4), its.block) if y is None else b.put([one.moved(0, y, z) for one in arch(wide, high, 0.15, 0.26, 7, 4)], its.block)
	b.put(box(wide * 1.02, 0.10, high * 0.97, 0).moved(0, y + 0.02, z), its.post, fine=1.3)
	b.many(box(wide * 0.9, 0.04, 0.07, 0.01), its.iron, [at((0, y - 0.05, z + high * k)) for k in (0.25, 0.62)])


def sworn_tower(b, heavy):
	lamp = 5.05 if not heavy else 5.15
	its = Sworn([((0, 0, lamp + 0.4), 1.5, 0.9), ((0, -1.0, 1.9), 0.7, 0.5)])
	b.put(slabs(1.96, 0.34, 5 + heavy, 2, 0.14), its.foot, fine=0.8)
	wide, top = (0.92, 3.55) if not heavy else (1.16, 3.35)
	sworn_shaft(b, its, wide, 0.34, top, 3 + heavy)
	face = -wide * 0.50
	sworn_door(b, its, face - 0.02, 0.32)
	for turn in (0, 90, 180, 270):
		slit = at(z=turn) @ at((0, -wide * 0.445, 2.35))
		b.put(box(0.13, 0.10, 0.52, 0.01).placed(slit), its.light, fine=1.4)
		b.put(together([box(0.34, 0.14, 0.11, 0.02).moved(0, 0, 0.53), box(0.30, 0.16, 0.08, 0.02).moved(0, 0, -0.08)]).placed(slit), its.block)
	# the gallery: brackets, a floor of oak wider than the tower, a breastwork of boards, the owner's cloth down all four sides
	out = 0.86 if not heavy else 0.98
	for turn in (0, 90, 180, 270):
		for x in (-0.36, 0.36):
			bracket = tube([(0, -wide * 0.38, -0.62), (0, -wide * 0.48, -0.36), (0, -out + 0.08, 0.0)], 0.085, 6, 2)
			b.put(bracket.moved(x, 0, top).turned(z=turn), its.post)
	b.put(box(out * 2, out * 2, 0.15, 0.03).moved(z=top), its.oak)
	for turn in (0, 90, 180, 270):
		b.many([plank(0.52, 0.22, 0.07, s).turned(y=90).moved(0, 0, 0.26) for s in range(3)], its.post,
			[at(z=turn) @ at((-out + 0.15 + i * (out * 2 - 0.3) / 6, -out + 0.04, top + 0.10)) for i in range(7)])
		b.put(box(out * 2 + 0.06, 0.12, 0.10, 0.02).moved(0, -out + 0.03, top + 0.60).turned(z=turn), its.oak)
		flying(b, 'flag%d' % turn, np.array(at(z=turn) @ at((0, -out - 0.06, top + 0.58)))[:3, 3], out * 1.10, 1.30 if turn in (0, 180) else 1.05, turn, its.cloth, 'swallow', its.brass, 9)
	b.many(together([box(0.17, 0.17, 0.86, 0.03), lathe([(0.13, 0.84), (0.15, 0.92), (0.0, 1.14)], 6, crease=30)]), its.brass,
		[at((x * (out - 0.06), y * (out - 0.06), top + 0.10)) for x in (-1, 1) for y in (-1, 1)])
	# the great lantern: what shoots, and what is seen of it from across the lane
	size = 1.75 if not heavy else 2.05
	b.put(lathe([(0.66, 0), (0.66, 0.16), (0.50, 0.24), (0.42, 0.50), (0.56, 0.62), (0.56, 0.72), (0.0, 0.84)], 8, crease=30).moved(z=top + 0.14), its.block)
	head = b.joint('lamp', (0, 0, top + 0.85))
	lantern(b, (0, 0, top + 0.98), size, its, head)
	peak = top + 0.98 + 1.16 * size
	b.put(ring(0.21, 0.035, 14, 6).moved(0, 0, peak + 0.12), its.brass, on=head)
	b.put(lathe([(0.06, -0.10), (0.035, 0.18), (0.0, 0.36)], 6).moved(z=peak + 0.14), its.brass, on=head)
	if heavy:
		# four small lamps on arms about the great one, and shields on the corners
		for turn in (45, 135, 225, 315):
			arm = round_about([(0.60, top + 0.72), (1.02, top + 1.16), (1.22, top + 1.02)], turn - 90)
			b.put(tube(arm, 0.05, 6, 4), its.brass)
			lantern(b, tuple(np.array(arm[-1]) - (0, 0, 0.66)), 0.52, its, hung=0.0, panes=6)
	middle = top + 0.98 + 0.34 * size
	b.point('launch', (0, -0.2, middle))
	b.point('light1', (0, -0.75, middle))
	b.point('smoke1', (0.3, 0, top + 0.5))
	b.point('fire1', (-0.5, -0.5, top + 0.3))
	b.point('fire2', (0.5, 0.2, 2.2))
	b.point('ember1', (0, 0, middle))

	def strike(t):
		return math.sin(min(t / 0.18, 1) * math.pi / 2) * (1 - t) ** 1.6 if t > 0 else 0.0
	b.clip('Idle_A', 3, lambda t: {head: dict(grow=1 + 0.012 * wave(t, 2)), **b.waving(t, 6)})
	b.clip('Attack', 0.9, lambda t: {head: dict(grow=(1 + 0.16 * strike(t), 1 + 0.16 * strike(t), 1 - 0.07 * strike(t))), **b.waving(t, 6, 1)}, 18)


@building()
def sworn_tower1(b):
	"""The Sworn's tower: a square keep under a lantern as big as a man"""
	sworn_tower(b, 0)


@building()
def sworn_tower2(b):
	"""The one that stands by their core: thicker, and four more lamps about the great one"""
	sworn_tower(b, 1)


def forsworn_tower(b, heavy):
	fire = 4.55 if not heavy else 4.45
	its = Forsworn([((0, 0, fire + 0.5), 1.6, 0.9), ((0, -0.8, 1.6), 0.7, 0.4)])
	b.put(slabs(1.96, 0.30, 25 + heavy, 2, 0.12), its.foot, fine=0.8)
	wide = 0.72 if not heavy else 0.90
	# a neck of pale stone, six sides of it wrung a sixth of the way round, split by the fire in it
	top = 3.7 if not heavy else 3.55
	neck = lathe([(wide * 1.12, 0.2), (wide * 0.92, 0.9), (wide * 0.70, 1.9), (wide * 0.62, 2.9), (wide * 0.84, top)], 6, None, 3, crease=24)
	twist = lambda p: np.stack([p[:, 0] * np.cos(p[:, 2] * 0.30) - p[:, 1] * np.sin(p[:, 2] * 0.30), p[:, 0] * np.sin(p[:, 2] * 0.30) + p[:, 1] * np.cos(p[:, 2] * 0.30), p[:, 2]], -1)
	b.put(neck.bent(twist).roughened(0.035, 0.35, 8), its.wall, fine=1.2)
	for i, turn in enumerate((-90, 30, 150)):
		# what it is split by: a wound up its side, and the blue that looks out
		a = math.radians(turn)
		wound = tube([(0, 0, 0.9), (0.06, 0, 1.5), (-0.05, 0, 2.1), (0.03, 0, 2.8)], [0.02, 0.085, 0.10, 0.02], 6, 4, 0.8)
		b.put(wound.bent(lambda p: np.stack([p[:, 0], p[:, 1] - np.interp(p[:, 2], (0.9, 1.9, 2.9), (wide * 0.87, wide * 0.66, wide * 0.59)), p[:, 2]], -1)).turned(z=turn + 90), its.light, fine=1.3)
	# thorns of iron that stand round its foot and lean away
	for i, turn in enumerate(range(20, 380, 60)):
		b.put(claw(round_about([(wide * 1.02, 0.15), (wide * 1.24, 0.60), (wide * 1.12, 1.15 + 0.3 * (i % 2)), (wide * 1.30, 1.72 + 0.45 * (i % 2))], turn), 0.13), its.iron)
	for z, r in ((1.72, wide * 0.80), (3.02, wide * 0.72)):
		b.put(lathe([(r, -0.08), (r * 1.13, -0.06), (r * 1.13, 0.06), (r, 0.08)], 12, crease=30).moved(z=z), its.iron)
		b.many(lathe([(0.055, 0), (0.0, 0.24)], 5), its.iron, [place @ at(x=90) for place in round_(6, r * 1.10, z, 15)])
	# the collar under the claws, the owner's cloth torn off it at six places
	b.put(lathe([(wide * 0.78, -0.24), (wide * 1.22, 0.0), (wide * 1.26, 0.12), (wide * 0.96, 0.18), (wide * 0.50, 0.04), (0.0, 0.02)], 12, lambda a, s: 1 + 0.04 * np.cos(a * 6), crease=30).moved(z=top), its.block)
	for i, turn in enumerate(range(0, 360, 60)):
		place = np.array((math.sin(math.radians(turn)), -math.cos(math.radians(turn)), 0)) * wide * 1.24 + (0, 0, top + 0.08)
		flying(b, 'flag%d' % turn, place, wide * 0.92, 1.35 - 0.35 * (i % 2), turn, its.cloth, 'torn', None, 15)
	# the claws, and the fire they hold
	many = 5 if not heavy else 7
	for i in range(many):
		turn = -90 + 360 / many * (i + 0.5)
		reach = 1.0 if not heavy else 1.12
		tall = 1.95 + 0.25 * ((i * 2) % 3)
		path = [(wide * 0.80, top + 0.02), (reach * 1.02, top + 0.42), (reach * 1.06, top + 1.05), (reach * 0.72, top + 1.62), (reach * 0.30, top + tall)]
		b.put(claw(round_about(path, turn), 0.17 if not heavy else 0.19, 8), its.iron if i % 2 else its.bone, fine=1.1)
		b.put(claw(round_about([(reach * 1.06, top + 0.86), (reach * 1.34, top + 1.14), (reach * 1.36, top + 1.48)], turn), 0.08, 6), its.iron if i % 2 else its.bone)
	head = b.joint('fire', (0, 0, fire))
	size = 1.0 if not heavy else 1.15
	b.put(fire_of(1.55 * size, 0.42 * size, 2).moved(z=fire - 0.40), its.light, on=head, fine=1.3)
	shards = b.joint('shards', (0, 0, fire + 0.1))
	b.many(ball(0.12, 5, 2, 2.0).creased(10), its.light, [place @ at(x=20 * (-1) ** i) for i, place in enumerate(round_(5, 0.68 * size, fire + 0.18, 10, jitter=0.5, seed=4))], on=shards)
	b.point('launch', (0, -0.2, fire + 0.35))
	b.point('light1', (0, -0.85, fire + 0.4))
	b.point('ember1', (0, 0, fire + 0.3))
	b.point('smoke1', (0.2, 0, top + 0.3))
	b.point('fire1', (-0.5, -0.5, top + 0.1))
	b.point('fire2', (0.5, -0.2, 2.0))

	def strike(t):
		return math.sin(min(t / 0.18, 1) * math.pi / 2) * (1 - t) ** 1.6 if t > 0 else 0.0
	# (five in the ring: a fifth of the way round and it is as it was)
	b.clip('Idle_A', 3, lambda t: {head: dict(move=(0, 0, 0.05 * wave(t)), grow=1 + 0.04 * wave(t, 2, 0.1)), shards: dict(turn=(0, 0, 72 * t), move=(0, 0, 0.06 * wave(t, 1, 0.4))), **b.waving(t, 9)})
	b.clip('Attack', 0.9, lambda t: {head: dict(grow=1 + 0.35 * strike(t)), shards: dict(turn=(0, 0, 72 * t), grow=1 + 0.5 * strike(t)), **b.waving(t, 9, 1)}, 18)


@building()
def forsworn_tower1(b):
	"""The Forsworn's tower: a wrung neck of pale stone, and five claws shut round a cold fire"""
	forsworn_tower(b, 0)


@building()
def forsworn_tower2(b):
	"""The one that stands by their core: thicker, seven claws"""
	forsworn_tower(b, 1)


# ------------------------------------------------------------------ gatehouses

@building()
def sworn_gate(b):
	"""The Sworn's gatehouse: two square towers with a lamp on each, an arch between them, its grating down and the owner's cloth over it"""
	its = Sworn([((-1.02, 0, 4.0), 1.2, 0.8), ((1.02, 0, 4.0), 1.2, 0.8), ((0, -0.7, 1.0), 0.9, 0.5)])
	b.put(slabs(2.94, 0.26, 41, 1), its.foot, fine=0.8)
	for side in (-1, 1):
		tower = lathe([(0.66, 0.1), (0.60, 1.5), (0.56, 3.0)], 4, crease=30).turned(z=45).scaled(1, 1.55, 1).moved(x=side * 1.0)
		b.put(tower.finer(1).roughened(0.02, 0.3, side + 5), its.wall, fine=1.1)
		b.put(box(1.06, 1.60, 0.20, 0.04).moved(side * 1.0, 0, 2.98), its.block)
		b.put(box(0.98, 1.50, 0.10, 0.03).moved(side * 1.0, 0, 1.55), its.iron)
		b.many([stone(0.26, 0.20, 0.34, s, 0.03, 0.12) for s in range(3)], its.block, [at((side * 1.0 + x, y, 3.16)) for x in (-0.40, 0.0, 0.40) for y in (-0.70, 0.70)]
			+ [at((side * 1.0 + x, y, 3.16), z=90) for x in (-0.43, 0.43) for y in (-0.28, 0.28)])
		b.put(lathe([(0.34, 0), (0.28, 0.20), (0.34, 0.30)], 8, crease=30).moved(side * 1.0, 0, 3.16), its.block)
		lantern(b, (side * 1.0, 0, 3.56), 1.20, its)
		b.put(box(0.13, 0.10, 0.46, 0.01).moved(side * 1.0, -0.69, 2.15), its.light, fine=1.3)
		b.put(box(0.34, 0.16, 0.09, 0.02).moved(side * 1.0, -0.69, 2.63), its.block)
		for y in (-0.62, 0.62):
			b.put(stone(0.52, 0.52, 0.95, side + 9, 0.06, 0.1).moved(side * 1.16, y * 1.18, 0.16), its.block)
		flying(b, 'flag%d' % (side + 2), (side * 1.02, -1.0, 2.02), 0.56, 1.12, side * 8, its.cloth, 'swallow', its.brass, 6)
		b.point('light%d' % (1 if side < 0 else 2), (side * 1.0, -0.5, 4.1))
		b.point('ember%d' % (1 if side < 0 else 2), (side * 1.0, 0, 3.95))
	# the arch, the dark in it, and what is let down in it
	for y in (-0.52, 0.52):
		b.put([one.moved(0, y, 0.18) for one in arch(1.05, 1.72, 0.24, 0.34, 9, 7)], its.block, fine=1.1)
	b.put(box(1.30, 0.80, 0.70, 0.02).moved(0, 0, 2.05), its.wall)
	b.put(box(1.04, 0.10, 1.80, 0).moved(0, 0.30, 0.16), stone_paint('#1d1816', second='#120e0e', worn=0.1))
	bars = [box(0.075, 0.075, 1.66, 0.012).moved(x, -0.44, 0.20) for x in (-0.39, -0.20, 0.0, 0.20, 0.39)] + [box(1.04, 0.06, 0.075, 0.012).moved(0, -0.44, z) for z in (0.52, 0.94, 1.36)]
	b.put(together(bars), its.iron, fine=1.5)
	b.many(lathe([(0.05, 0), (0, -0.16)][::-1], 5), its.iron, [at((x, -0.44, 0.20)) for x in (-0.39, -0.20, 0.0, 0.20, 0.39)])
	# the walk over it, roofed
	b.many([stone(0.24, 0.20, 0.30, s, 0.03, 0.12) for s in range(3)], its.block, [at((x, y, 2.74)) for x in (-0.30, 0.0, 0.30) for y in (-0.33, 0.33)])
	flying(b, 'flag0', (0, -0.72, 2.72), 0.92, 0.96, 0, its.cloth, 'point', its.brass, 12)
	b.point('smoke1', (-0.9, 0, 3.3))
	b.point('fire1', (0.9, -0.3, 3.2))
	b.point('fire2', (-0.3, -0.3, 2.8))
	b.clip('Idle_A', 3, lambda t: b.waving(t, 7))


@building()
def forsworn_gate(b):
	"""The Forsworn's gatehouse: four great horns that lean together over a door of thorns, a cold fire hung where they meet"""
	its = Forsworn([((0, 0, 3.55), 1.5, 0.9), ((0, -0.7, 1.0), 1.0, 0.7)])
	b.put(slabs(2.94, 0.26, 61, 1), its.foot, fine=0.8)
	for side in (-1, 1):
		pier = lathe([(0.70, 0.1), (0.58, 1.0), (0.50, 2.0), (0.60, 2.55)], 6, None, 2, crease=24).scaled(0.92, 1.25, 1).roughened(0.04, 0.35, side + 4)
		b.put(pier.turned(y=-side * 5).moved(x=side * 0.98), its.wall, fine=1.1)
		b.put(lathe([(0.50, 0), (0.70, 0.12), (0.68, 0.24), (0.40, 0.30)], 8, crease=30).scaled(0.95, 1.25, 1).moved(side * 0.80, 0, 2.42), its.block)
		for y in (-1, 1):
			horn = [(side * 0.92, y * 0.44, 2.40), (side * 1.34, y * 0.66, 3.10), (side * 1.26, y * 0.62, 3.95), (side * 0.74, y * 0.36, 4.60), (side * 0.24, y * 0.12, 4.86)]
			b.put(claw(horn, 0.24, 8), its.bone if y < 0 else its.iron, fine=1.1)
			b.put(claw([(side * 1.30, y * 0.64, 3.40), (side * 1.58, y * 0.80, 3.72), (side * 1.56, y * 0.80, 4.10)], 0.10, 6), its.bone if y < 0 else its.iron)
			b.put(claw([(side * 1.18, y * 1.02, 0.1), (side * 1.46, y * 1.20, 0.7), (side * 1.32, y * 1.10, 1.5), (side * 1.46, y * 1.20, 2.0)], 0.16), its.iron)
		b.put(lathe([(0.56, -0.07), (0.64, -0.05), (0.64, 0.05), (0.56, 0.07)], 10, crease=30).scaled(0.92, 1.25, 1).moved(side * 0.94, 0, 1.35), its.iron)
		flying(b, 'flag%d' % (side + 2), (side * 0.98, -0.88, 2.50), 0.66, 1.50, side * 10, its.cloth, 'torn', its.iron, 8)
	for y in (-0.48, 0.48):
		b.put([one.moved(0, y, 0.18) for one in arch(1.02, 1.95, 0.24, 0.32, 7, 17)], its.block, fine=1.1)
	b.put(box(1.10, 0.70, 0.46, 0.04).roughened(0.03, 0.3, 2).moved(0, 0, 2.20), its.wall)
	# in the arch: blue that stands like water, and iron thorns grown across it
	b.put(box(1.02, 0.06, 1.95, 0).moved(0, 0.05, 0.16), cold_light(0.55, 0.34), fine=1.2)
	random = np.random.RandomState(3)
	for i, x in enumerate((-0.42, -0.21, 0.0, 0.21, 0.42)):
		path = [(x, -0.30, 0.12), (x + random.uniform(-0.1, 0.1), -0.36, 0.7), (x + random.uniform(-0.1, 0.1), -0.30, 1.25), (x * 0.5 + random.uniform(-0.05, 0.05), -0.32, 1.95 - abs(x) * 0.7)]
		b.put(claw(path, 0.065, 6, 0.3), its.iron, fine=1.3)
	b.many(lathe([(0.03, 0), (0.0, 0.17)], 4), its.iron, [at((random.uniform(-0.4, 0.4), -0.35, random.uniform(0.4, 1.5)), x=90, z=random.uniform(-60, 60)) for _ in range(12)])
	head = b.joint('fire', (0, 0, 3.6))
	b.put(fire_of(1.45, 0.42, 1).moved(z=3.05), its.light, on=head, fine=1.3)
	flying(b, 'flag0', (0, -0.70, 2.78), 0.86, 0.86, 0, its.cloth, 'torn', its.iron, 12)
	b.point('light1', (0, -0.8, 3.6))
	b.point('light2', (0, -0.9, 0.9))
	b.point('ember1', (0, 0, 3.4))
	b.point('smoke1', (-0.9, 0, 2.7))
	b.point('fire1', (0.9, -0.3, 2.6))
	b.point('fire2', (-0.3, -0.3, 2.5))
	b.clip('Idle_A', 3, lambda t: {head: dict(move=(0, 0, 0.05 * wave(t)), grow=1 + 0.05 * wave(t, 2, 0.1)), **b.waving(t, 9)})


# ------------------------------------------------------------------ the cores

@building(size=2048)
def sworn_core(b):
	"""What the Sworn swore by: a lantern as high as a house, held up by four piers of stone, chains from it to the lamps at its corners"""
	its = Sworn([((0, 0, 4.6), 2.6, 1.0), ((0, -1.9, 1.6), 1.0, 0.4)])
	b.put(slabs(3.92, 0.66, 71, 3, 0.20), its.foot, fine=0.8)
	# a drum with a lit window in each side, and the steps up to it
	b.put(lathe([(1.34, 0.5), (1.26, 1.2), (1.16, 2.0)], 8, crease=30).turned(z=22.5).finer(1).roughened(0.02, 0.3, 2), its.wall, fine=1.1)
	b.put(lathe([(1.16, 0), (1.40, 0.10), (1.40, 0.26), (1.10, 0.34), (1.06, 0.16), (0.0, 0.16)], 8, crease=30).turned(z=22.5).moved(z=1.92), its.block)
	b.put(lathe([(0.30, 0), (0.24, 0.30), (0.66, 0.62), (0.70, 0.74), (0.60, 0.74), (0.0, 0.60)], 8, crease=30).moved(z=2.06), its.brass)
	b.many(boulder(0.34, 0.30, 0.24, 3, 8, 1), warm_light(0.9), round_(6, 0.34, 2.66, 0, jitter=0.4, seed=3) + [at((0, 0, 2.70), size=1.3)])
	b.point('ember2', (0, 0, 2.75))
	b.put([box(1.1 - 0.14 * i, 0.30, 0.20 + 0.20 * i, 0.03).moved(0, -1.86 + 0.24 * i, 0) for i in range(4)], its.block)
	for turn in range(0, 360, 45):
		if turn % 90 == 0:
			place = at(z=turn) @ at((0, -1.15, 0.72))
			b.put([one.placed(place) for one in arch(0.50, 0.95, 0.15, 0.26, 7, turn)], its.block)
			b.put(box(0.52, 0.06, 0.92, 0).placed(place @ at((0, 0.03, 0))), its.light, fine=1.2)
	# the four piers: they lean in, and carry the lantern by its ring
	for turn in (45, 135, 225, 315):
		path = round_about([(1.62, 0.45), (1.60, 1.5), (1.42, 2.6), (1.02, 3.55)], turn - 90)
		b.put(tube(path, [0.36, 0.30, 0.26, 0.20], 4, 3, twist=0, crease=30).roughened(0.02, 0.3, turn), its.block, fine=1.1)
		b.put(stone(0.86, 0.86, 0.62, turn, 0.06, 0.08).turned(z=turn).to(round_about([(1.60, 0.34)], turn - 90)[0]), its.block)
		b.put(lathe([(0.34, -0.08), (0.37, -0.06), (0.37, 0.06), (0.34, 0.08)], 4, crease=30).turned(z=turn).to(round_about([(1.59, 1.62)], turn - 90)[0]), its.brass)
		# a lamp on an arm at each, on a chain from the great one
		arm = round_about([(1.55, 2.05), (1.86, 2.46), (1.98, 2.34)], turn - 90)
		b.put(tube(arm, 0.055, 6, 4), its.brass)
		lantern(b, tuple(np.array(arm[-1]) - (0, 0, 0.78)), 0.62, its)
		b.put(chain(round_about([(1.86, 2.50), (1.40, 3.35), (0.86, 4.85)], turn - 90), 0.17, 0.028), its.iron)
		place = np.array((math.sin(math.radians(turn - 45)), -math.cos(math.radians(turn - 45)), 0)) * 1.42 + (0, 0, 2.20)
		flying(b, 'flag%d' % turn, place, 0.96, 1.20, turn - 45, its.cloth, 'swallow', its.brass, 12)
	b.put(lathe([(0.84, 0), (1.12, 0.10), (1.14, 0.26), (0.92, 0.36), (0.70, 0.36)], 12, crease=30).moved(z=3.45), its.brass)
	# the great lantern, and the flame seen in it
	head = b.joint('lamp', (0, 0, 3.8))
	eight = 8
	b.put(lathe([(0.66, 0.0), (1.00, 0.55), (1.08, 1.10), (0.94, 1.66), (0.66, 2.05)], eight, crease=20).moved(z=3.72), its.light, on=head, fine=1.3)
	for i in range(eight):
		rib = round_about([(0.68, 3.70), (1.05, 4.27), (1.13, 4.82), (0.99, 5.38), (0.70, 5.80)], 360 / eight * i)
		b.put(tube(rib, 0.062, 6, 3), its.brass, on=head)
	for z, r in ((4.27, 1.02), (5.38, 0.96)):
		b.put(lathe([(r - 0.03, -0.05), (r + 0.06, -0.04), (r + 0.06, 0.04), (r - 0.03, 0.05)], eight, crease=20).moved(z=z), its.brass, on=head)
	b.put(lathe([(0.74, 0.0), (1.10, 0.06), (1.06, 0.20), (0.90, 0.22)], eight, crease=25).moved(z=5.72), its.brass, on=head)
	b.put(lathe([(1.03, 0.20), (0.62, 0.52), (0.32, 0.92), (0.22, 1.22)], eight, crease=25).moved(z=5.72), its.roof, on=head)
	b.put(lathe([(0.24, 1.18), (0.34, 1.26), (0.34, 1.32), (0.20, 1.42), (0.0, 1.50)], eight, crease=25).moved(z=5.72), its.brass, on=head)
	b.put(together([tube(round_about([(1.05, 5.92), (0.64, 6.25), (0.34, 6.64), (0.24, 6.94)], 45 * i), 0.045, 6, 0) for i in range(eight)]), its.brass, on=head)
	b.put(ring(0.40, 0.06, 18, 7).moved(0, 0, 7.52), its.brass, on=head)
	b.many(lathe([(0.06, 0), (0.0, 0.34)], 5), its.brass, [at((math.cos(a) * 0.44, 0, 7.52 + math.sin(a) * 0.44), y=90 - math.degrees(a)) for a in np.linspace(-0.6, math.pi + 0.6, 7)], on=head)
	b.point('light1', (0, -1.5, 4.9))
	b.point('light2', (0, -2.1, 1.4))
	b.point('ember1', (0, 0, 5.0))
	b.point('crown1', (0, 0, 7.5))
	b.point('smoke1', (0.7, 0, 3.6))
	b.point('fire1', (-0.9, -0.8, 2.3))
	b.point('fire2', (0.9, -0.7, 2.3))
	b.clip('Idle_A', 3, lambda t: {head: dict(grow=1 + 0.014 * wave(t, 1), move=(0, 0, 0.02 * wave(t, 1, 0.25))), **b.waving(t, 6)})


@building(size=2048)
def forsworn_core(b):
	"""What the Forsworn keep: a heart of blue fire, a crown of seven great claws about it, iron rings that turn round it"""
	its = Forsworn([((0, 0, 4.1), 2.6, 1.0), ((0, -1.6, 1.0), 1.2, 0.5)])
	b.put(slabs(3.92, 0.56, 91, 3, 0.18), its.foot, fine=0.8)
	mound = lathe([(1.62, 0.3), (1.46, 0.9), (1.10, 1.5), (0.86, 2.1), (1.00, 2.5)], 7, lambda a, s: 1 + 0.05 * np.cos(a * 7), 3, crease=24)
	b.put(mound.roughened(0.05, 0.4, 3), its.wall, fine=1.1)
	b.put(lathe([(0.96, -0.1), (1.30, 0.06), (1.28, 0.22), (0.90, 0.28), (0.3, 0.10)], 14, lambda a, s: 1 + 0.04 * np.cos(a * 7), crease=30).moved(z=2.42), its.block)
	# what runs down from it, in the cracks between the claws' feet
	for i in range(7):
		turn = 360 / 7 * i
		run = tube([(0, -0.90, 2.20), (0.05, -0.98, 1.7), (-0.05, -1.28, 1.2), (0.04, -1.52, 0.62)], [0.03, 0.10, 0.12, 0.05], 6, 4, 0.7)
		b.put(run.turned(z=turn), its.light, fine=1.2)
	for i in range(7):
		turn = -90 + 360 / 7 * (i + 0.5)
		front = abs(math.sin(math.radians(turn)) + 1) < 0.2
		tall = 6.9 - (1.0 if front else 0.0) + 0.35 * ((i * 3) % 2)
		path = [(1.60, 0.10), (1.86, 1.0), (1.50, 2.1), (1.74, 3.2), (1.62, 4.4), (1.10, tall - 1.0), (0.52, tall)]
		made = its.bone if i % 2 else its.iron
		b.put(claw(round_about(path, turn), 0.27, 7, 0.05, 5), made, fine=1.1)
		b.put(claw(round_about([(1.72, 3.0), (2.04, 3.40), (2.02, 3.95)], turn), 0.13, 6), made)
		b.put(claw(round_about([(1.60, 4.3), (1.92, 4.72), (1.84, 5.22)], turn), 0.11, 6), made)
		b.put(claw(round_about([(1.74, 0.55), (1.98, 0.50), (1.97, 0.02)], turn), 0.15, 6), made)
		b.put(chain(round_about([(1.66, 2.35), (1.34, 2.15), (1.12, 2.52)], turn), 0.17, 0.028), its.iron)
	for i, turn in enumerate(range(0, 360, 72)):
		place = np.array((math.sin(math.radians(turn)), -math.cos(math.radians(turn)), 0)) * 1.30 + (0, 0, 2.56)
		flying(b, 'flag%d' % turn, place, 0.92, 1.55 - 0.3 * (i % 2), turn, its.cloth, 'torn', its.iron, 20)
	heart = b.joint('heart', (0, 0, 4.0))
	b.put(fire_of(3.5, 0.84, 2).moved(z=2.62), its.light, on=heart, fine=1.4)
	first, second = b.joint('ring1', (0, 0, 3.9)), b.joint('ring2', (0, 0, 3.9))
	runed = [lathe([(r - 0.05, -0.10), (r + 0.04, -0.10), (r + 0.04, 0.10), (r - 0.05, 0.10), (r - 0.05, -0.10)], 24, crease=30).turned(x=x, y=y).moved(z=3.9) for r, x, y in ((1.14, 20, 8), (1.30, -16, 14))]
	b.put(runed[0], its.iron, on=first)
	b.put(runed[1], its.iron, on=second)
	shards = b.joint('shards', (0, 0, 5.0))
	b.many(ball(0.16, 5, 2, 2.2).creased(10), its.light, [place @ at(x=18 * (-1) ** i) for i, place in enumerate(round_(6, 1.0, 5.05))], on=shards)
	b.point('light1', (0, -1.6, 4.0))
	b.point('light2', (0, -2.1, 1.2))
	b.point('ember1', (0, 0, 4.2))
	b.point('crown1', (0, 0, 6.2))
	b.point('smoke1', (0.7, 0, 2.8))
	b.point('fire1', (-0.9, -0.9, 2.4))
	b.point('fire2', (0.9, -0.8, 2.4))

	def pose(t):
		beat = max(0, wave(t, 2)) ** 3
		return {
			heart: dict(grow=(1 + 0.07 * beat, 1 + 0.07 * beat, 1 + 0.03 * beat), move=(0, 0, 0.05 * wave(t))),
			first: dict(turn=(5 * wave(t), 5 * wave(t, 1, 0.25), 0)), second: dict(turn=(6 * wave(t, 1, 0.5), 6 * wave(t, 1, 0.75), 0)),
			shards: dict(turn=(0, 0, 60 * t), move=(0, 0, 0.1 * wave(t, 1, 0.3))), **b.waving(t, 9)
		}
	b.clip('Idle_A', 3, pose)


# ------------------------------------------------------------------ what is left of them

def ruined(b, its, wide, seed, sworn):
	"""A heap of what it was, the stump of a wall in it, and the last of its light"""
	random = np.random.RandomState(seed)
	half = wide / 2
	b.many([stone(0.52, 0.40, 0.34, s, 0.05, 0.25) for s in range(4)], its.block, [
		at((random.normal() * half * 0.42, random.normal() * half * 0.42, random.uniform(-0.05, 0.16) * wide * 0.5), random.uniform(-35, 35), random.uniform(-35, 35),
			random.uniform(0, 360), random.uniform(0.7, 1.35)) for _ in range(int(9 * wide))])
	b.many([boulder(0.5, 0.42, 0.34, s, 8, 1) for s in range(3)], its.foot, [
		at((random.uniform(-half, half), random.uniform(-half, half), -0.04), z=random.uniform(0, 360), size=random.uniform(0.4, 1.0)) for _ in range(int(9 * wide))])
	stump = lathe([(half * 0.50, -0.1), (half * 0.48, 0.5 * wide * 0.5), (half * 0.46, 0.85 * wide * 0.5)], 4 if sworn else 6, None, 1, 210, 30).thick(0.22)
	b.put(stump.turned(z=10).roughened(0.05, 0.3, seed).moved(0.05, half * 0.2, 0), its.wall)
	if sworn:
		b.many([plank(1.1, 0.14, 0.10, s, 0.14) for s in range(3)], its.oak, [
			at((random.uniform(-half, half) * 0.7, random.uniform(-half, half) * 0.7, 0.34), random.uniform(-15, 15), random.uniform(-32, 32), random.uniform(0, 360)) for _ in range(int(3 * wide))])
		b.put(lathe([(0.36, 0.0), (0.34, 0.08), (0.16, 0.26), (0.09, 0.36), (0.10, 0.44), (0, 0.54)], 6, crease=25).scaled(wide * 0.55).turned(x=118, z=24).moved(half * 0.25, -half * 0.55, 0.36), its.brass)
		b.many(ball(0.11, 5, 3).creased(10), warm_light(0.5), [at((random.uniform(-half, half) * 0.6, -half * 0.5 + random.uniform(-0.3, 0.3), 0.14), size=random.uniform(0.6, 1.2)) for _ in range(6)])
	else:
		for i in range(int(2 * wide)):
			turn = random.uniform(0, 360)
			reach = half * random.uniform(0.35, 0.8)
			path = round_about([(reach * 0.5, 0.0, 0.0), (reach, 0.1, 0.45), (reach * 1.15, 0.2, 0.9 * random.uniform(0.6, 1.3)), (reach * 0.95, 0.25, 1.4 * random.uniform(0.6, 1.2))], turn)
			b.put(claw(path, 0.15, 7), its.bone if i % 2 else its.iron)
		b.many(ball(0.12, 5, 2, 1.8).creased(10), cold_light(0.5), [at((random.uniform(-half, half) * 0.6, random.uniform(-half, half) * 0.6, 0.24), random.uniform(-60, 60), 0, random.uniform(0, 360)) for _ in range(6)])
	# a pole of theirs still stands in it, with what is left of the cloth
	lean = at((-half * 0.42, -half * 0.35, 0), x=-14, y=-16)
	b.put(tube([(0, 0, -0.1), (0, 0, 1.55)], 0.05, 7, 0).placed(lean), its.brass if sworn else its.iron)
	b.put(cloth(0.62, 1.0, 7, 8, 3, 0.09, 'torn', 0.02, seed, 0.2).moved(0.32, -0.05, 1.50).placed(lean), its.cloth, team=True)


for side, kind in (('sworn', Sworn), ('forsworn', Forsworn)):
	for cells in (2, 3, 4):
		def rubble(b, kind=kind, cells=cells, side=side):
			ruined(b, kind(), cells * 0.92, 11 + cells, side == 'sworn')
		buildings['%s_rubble%d' % (side, cells)] = (rubble, 512)


# ------------------------------------------------------------------ the trader's

GOODS = ('#9a2f2a', '#2f6f8f', '#5f8a35', '#7a4a90')


@building()
def shop(b):
	"""The trader's: a stall on a wagon's bed under a striped awning, wares on its board, and who sells them behind it with a lamp"""
	its = Sworn([((-0.78, -0.75, 1.75), 1.1, 0.9), ((0.5, -0.2, 1.3), 0.8, 0.5)])
	canvas = over(cloth_paint('#8d7a58', worn=0.6), 'weave')
	# its bed of boards and the wheels it came on
	b.put([plank(2.0, 0.24, 0.09, i).moved(0, -0.62 + i * 0.25, 0.30) for i in range(6)], its.oak)
	b.put([box(0.14, 1.5, 0.14, 0.02).moved(x, 0, 0.14) for x in (-0.7, 0.7)], its.oak)
	wheel = together([ring(0.40, 0.055, 18, 6)] + [box(0.06, 0.06, 0.78, 0.01).moved(z=-0.39).turned(y=a) for a in (0, 45, 90, 135)] + [lathe([(0.10, -0.09), (0.10, 0.09)], 8).turned(x=90)])
	b.many(wheel, its.oak, [at((x, 0.20, 0.38), z=90) for x in (-1.0, 1.0)])
	# the board, cloth of the holder's over its front
	b.put(box(1.72, 0.52, 0.09, 0.02).moved(0, -0.62, 0.92), its.oak, fine=1.3)
	b.put([box(0.10, 0.10, 0.62, 0.01).moved(x, y, 0.32) for x in (-0.78, 0.78) for y in (-0.82, -0.44)], its.post)
	hang = b.hanging('front', (0, -0.90, 0.96), (0, -0.92, 0.35), 2)
	b.put(cloth(1.66, 0.62, 16, 5, 7, 0.05, 'straight', 0.02, 5).moved(0, -0.89, 0.99), its.cloth, on=hang, team=True)
	# the posts and the awning, high at its back so that the board is seen from above
	for x in (-0.92, 0.92):
		b.put(tube([(x, -0.22, 0.3), (x, -0.22, 2.16)], 0.06, 7, 0), its.post)
		b.put(tube([(x, 0.66, 0.3), (x, 0.66, 2.62)], 0.06, 7, 0), its.post)
		b.put(tube([(x, 0.72, 2.66), (x, -0.24, 2.14)], 0.045, 7, 0), its.post)

	many, across = 7, 2.12
	fringe = b.hanging('fringe', (0, -0.22, 2.22), (0, -0.24, 1.96), 1)
	plain = over(cloth_paint('#a8987a', worn=0.7, faded=0.7), 'weave')
	for i in range(many):
		def spot(u, v, i=i):
			x = ((i + u) / many - 0.5) * across
			sag = 0.07 * np.sin((x / across + 0.5) * math.pi * 3) ** 2 * (0.3 + v) + 0.06 * np.sin(v * math.pi)
			return x, sag

		def roof(u, v):
			x, sag = spot(u, v)
			return np.stack([x, 0.76 - v * 1.00, 2.74 - v * 0.52 - sag], -1)

		def tongue(u, v):
			x, sag = spot(u, np.ones_like(v))
			return np.stack([x, -0.245 - 0.03 * v, 2.215 - sag - v * (0.10 + 0.17 * np.sin(u * math.pi) ** 0.6)], -1)
		held = i % 2 == 0
		b.put(sheet(roof, 5, 8, 0.03, 70), its.cloth if held else plain, team=held, fine=1.1)
		b.put(sheet(tongue, 6, 2, 0.025, 70), its.cloth if held else plain, on=fringe, team=held)
	# the back of it: a hanging, shelves with jars
	b.put(cloth(1.72, 1.9, 10, 8, 5, 0.06, 'torn', 0.02, 8).moved(0, 0.70, 2.46), canvas, fine=0.7)
	b.put([box(1.60, 0.22, 0.06, 0.01).moved(0, 0.54, z) for z in (1.05, 1.55)], its.oak)
	jar = lathe([(0.07, 0), (0.10, 0.05), (0.10, 0.17), (0.05, 0.23), (0.065, 0.27)], 8, smooth=1)
	for i, colour in enumerate(GOODS):
		b.many(jar, glass(colour, lighter(colour, 1.5), 0.55, shine=True), [at((-0.66 + 0.18 * i + 0.72 * k, 0.53, 1.11 if k else 1.61), size=1.05 - 0.1 * ((i + k) % 2)) for k in (0, 1)])
	# who sells: a hood, a bent back, two hands of light in the dark of it
	robe = cloth_paint('#5a3438', worn=0.6)
	b.put(lathe([(0.36, 0.34), (0.33, 0.9), (0.29, 1.25), (0.16, 1.50)], 12, lambda a, s: 1 + 0.07 * np.cos(a * 6) * (1 - s), 2, crease=70).moved(0.10, -0.06, 0), robe)
	seller = b.joint('seller', (0.10, -0.08, 1.42))
	hood = lathe([(0.20, 0), (0.24, 0.12), (0.22, 0.30), (0.12, 0.44), (0.0, 0.50)], 12, None, 2, crease=70).bent(lambda p: p + np.stack([0 * p[:, 0], -0.10 * p[:, 2] / 0.5 + 0.22 * np.maximum(p[:, 2] - 0.3, 0), 0 * p[:, 0]], -1))
	b.put(hood.moved(0.10, -0.10, 1.38), robe, on=seller, fine=1.4)
	b.put(ball(0.155, 10, 7).scaled(1, 0.7, 1.15).moved(0.10, -0.25, 1.55), stone_paint('#140f12', worn=0), on=seller)
	b.many(ball(0.028, 6, 4), its.light, [at((0.10 + s * 0.062, -0.355, 1.57)) for s in (-1, 1)], on=seller)
	for s in (-1, 1):
		b.put(tube([(0.10 + s * 0.26, -0.08, 1.32), (0.10 + s * 0.40, -0.26, 1.12), (0.10 + s * 0.30, -0.44, 1.05)], [0.10, 0.11, 0.09], 8, 3), robe)
	# on the board: flasks, a helm, a knife, a heap of gold, a scale
	flask = lathe([(0.0, 0), (0.10, 0.02), (0.12, 0.10), (0.05, 0.19), (0.04, 0.27), (0.055, 0.29)], 9, smooth=1)
	for x, colour in ((-0.70, '#c02a22'), (-0.52, '#2a6fd0'), (-0.36, '#3f9a3a')):
		b.put(flask.moved(x, -0.70, 1.0), glass(colour, lighter(colour, 1.6), 0.85, shine=True), fine=1.4)
	b.put(lathe([(0.17, 0), (0.17, 0.10), (0.13, 0.20), (0.0, 0.26)], 10, smooth=1).moved(0.62, -0.62, 1.0), its.iron, fine=1.3)
	b.many(lathe([(0.0, 0), (0.042, 0), (0.042, 0.016), (0.0, 0.016)], 8), metal('#e0ac3a', worn=0.9, shine=True), [at((0.10 + 0.13 * math.cos(k * 2.4) * (k / 16) ** 0.5, -0.68 + 0.10 * math.sin(k * 2.4) * (k / 16) ** 0.5, 1.0 + 0.045 * (1 - k / 16)), x=8 * (k % 3), z=40 * k) for k in range(17)], fine=1.3)
	b.put(together([box(0.34, 0.07, 0.015, 0.005), box(0.13, 0.04, 0.03, 0.005).moved(-0.22)]).turned(z=24).moved(0.38, -0.74, 1.01), its.brass)
	# round it: a barrel of blades, sacks, a chest, the lamp on its hook, and a coin as big as a shield for a sign
	barrel = lathe([(0.19, 0), (0.25, 0.20), (0.25, 0.36), (0.20, 0.56), (0.17, 0.55), (0.17, 0.46), (0, 0.46)], 12, smooth=0, crease=40)
	b.put(barrel.moved(1.06, -0.72, 0), its.post)
	b.many(ring(0.248, 0.018, 14, 4).turned(x=90), its.iron, [at((1.06, -0.72, z)) for z in (0.16, 0.40)])
	blade = together([box(0.07, 0.022, 0.62, 0.008).moved(z=0.10), box(0.24, 0.05, 0.05, 0.01).moved(z=0.72), box(0.05, 0.05, 0.20, 0.01).moved(z=0.74), ball(0.045, 6, 4).moved(z=0.96)])
	b.many(blade, metal('#9a9fa6', worn=0.9, shine=True), [at((1.00, -0.76, 0.30), x=8, y=-9, z=20), at((1.12, -0.66, 0.28), x=-10, y=12, z=70), at((1.06, -0.80, 0.34), x=14, y=6, z=-30)])
	sack = lathe([(0.0, 0), (0.22, 0.02), (0.26, 0.16), (0.18, 0.36), (0.07, 0.44), (0.12, 0.52)], 10, lambda a, s: 1 + 0.06 * np.sin(a * 5), 2, crease=70)
	b.many(sack, canvas, [at((-1.10, -0.52, 0), z=20, size=0.95), at((-1.02, -0.92, 0), x=6, z=80, size=0.75)])
	arm = [(-0.92, -0.22, 2.02), (-0.98, -0.72, 2.18), (-0.98, -0.94, 2.06)]
	b.put(tube(arm, 0.035, 6, 4), its.iron)
	lamp = b.joint('hung', arm[-1])
	lantern(b, (-0.98, -0.94, 1.48), 0.44, its, lamp, 0.06)
	b.put(tube([(0.92, 0.66, 2.55), (0.96, 0.62, 3.35)], 0.05, 7, 0), its.post)
	b.put(tube([(0.96, 0.62, 3.28), (0.42, 0.60, 3.34)], 0.04, 6, 0), its.iron)
	sign = b.joint('sign', (0.56, 0.60, 3.30))
	b.put(lathe([(0.0, -0.04), (0.26, -0.04), (0.31, -0.05), (0.31, 0.05), (0.26, 0.04), (0.0, 0.04)], 18, crease=30).turned(x=90).moved(0.56, 0.58, 2.96), metal('#e0ac3a', worn=0.9, shine=True), on=sign, fine=1.5)
	b.put(box(0.13, 0.13, 0.03, 0.005).turned(x=90, y=45).moved(0.56, 0.54, 2.96), its.iron, on=sign)
	b.point('light1', (-0.98, -1.1, 1.70))
	b.point('ember1', (-0.98, -0.94, 1.65))
	b.point('smoke1', (0, 0.3, 2.5))
	b.point('fire1', (0, 0, 2.3))
	b.clip('Idle_A', 4, lambda t: {lamp: dict(turn=(4 * wave(t, 2), 5 * wave(t, 1), 0)), sign: dict(turn=(5 * wave(t, 2, 0.3), 0, 0)), seller: dict(turn=(3 * wave(t, 1, 0.2), 0, 9 * wave(t, 1))), **b.waving(t, 5)})
