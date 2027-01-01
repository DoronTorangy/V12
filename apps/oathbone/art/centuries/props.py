"""
The things of The Red Centuries' objectives, and what some heroes leave lying: the Last Door's arches broken and alight, the altar, the Oathbone, the iron mast,
candles that watch, a trap, a shard, a dead tree
"""
from stuffs import *

buildings = {}
building = maker_of(buildings)

RED, RED_CORE = '#c4200e', '#ff9a4a'
PALE = over(stone_paint('#6c6760', second='#47454a', moss='#5b6042', dirt='#3c3836', cracked=1.0), 'stone')


@stuff
def old_bone(t, signs=0.0, lit='#ffcf6a'):
	"""Bone that has been sworn on: brown with hands, signs cut round it that shine"""
	bone('#b09c74', worn=0.6)(t)
	t.lay('#8a6a3e', span(t.clouds((0.14, 0.14, 0.4), 3, 3), 0.55, 0.85) * 0.6)
	if signs:
		row = np.floor(t.z / 0.16)
		across = np.abs(((t.x / 0.13 + row * 0.37) % 1) - 0.5) * 2
		up = np.abs((t.z / 0.16) % 1 - 0.5) * 2
		line = np.maximum(1 - span(np.abs(across - up), 0.10, 0.2), 1 - span(np.abs(across + up - 1), 0.08, 0.16) * 1.0) * (up < 0.72)
		there = line * (np.floor(t.z / 0.16) % 3 != 0) * signs
		t.raise_(-0.012 * there)
		t.lay(lit, there)
		t.shine(lit, there)


@stuff
def carved_dead(t, lit=0.0, high=3.4):
	"""The Last Door's stone: those who paid for it, worn faces one over another with their mouths open. `lit`: what burns in the mouths and the cracks"""
	PALE(t)
	# (each in a place of its own, a size of its own; a third of them long worn away)
	x, z = t.at[:, 0] * 2.6 + np.floor(t.at[:, 2] / 0.50) * 0.37, t.at[:, 2] / 0.50
	i, j = np.floor(x), np.floor(z)
	rolled = lambda a, c: np.modf(np.abs(np.sin(i * a + j * c + np.sign(t.out[:, 1])) * 43758.5))[0]
	size = 0.72 + 0.5 * rolled(12.9, 78.2)
	u = ((x % 1 - 0.5) * 2 + (rolled(3.1, 9.7) - 0.5) * 0.5) / size
	v = ((z % 1 - 0.5) * 2 + (rolled(7.7, 2.3) - 0.5) * 0.4) / size
	u, v = u + v * (rolled(5.3, 1.9) - 0.5) * 0.6, v
	there = (np.abs(t.out[:, 1]) > 0.5) * span(rolled(1.7, 4.9), 0.30, 0.55)
	head = np.hypot(u * (1.35 - 0.25 * v), v * 0.92)
	brow = np.hypot((np.abs(u) - 0.30) * 1.1, (v - 0.20) * 1.7)
	mouth = np.hypot(u * 2.3, (v + 0.44) * 1.25)
	t.raise_(0.06 * (1 - span(head, 0.45, 0.95)) * there)
	t.lay('#2e2b2e', span(head, 0.70, 0.98) * (head < 1.3) * there * 0.5)
	hole = np.maximum(1 - span(brow, 0.14, 0.30), 1 - span(mouth, 0.22, 0.40)) * there
	t.lay('#211d20', hole * 0.85)
	t.raise_(-0.05 * hole)
	if lit:
		crack = t.veins(0.55, 0.018, 5, 'at', 4)
		much = np.maximum(hole, crack) * lit
		t.lay(RED, much)
		t.lay(RED_CORE, span(much, 0.6, 1.0) * 0.6)
		t.shine('#ff5a22', much)


@stuff
def red_light(t, much=1.0):
	heat = t.clouds((0.16, 0.16, 1.5), 1, 4)
	x, y = t.at[:, 0] / 1.06, (t.at[:, 2] - 1.9) / 1.9
	deep = span(np.hypot(x, y * 0.9), 0.15, 1.05)
	line = span(heat, 0.56, 0.80) * (0.25 + 0.75 * deep)
	t.lay('#120204')
	t.lay('#5a0808', deep * 0.9)
	t.lay(RED, span(heat, 0.42, 0.66) * deep)
	t.lay(RED_CORE, line)
	t.glow = mix(mix(rgb('#1c0204'), rgb('#9a1008'), (deep * span(heat, 0.3, 0.66))[:, None]), rgb('#ffa04e'), line[:, None]) * much
	t.crisp[:] = 0.7


# ------------------------------------------------------------------ the Last Door

def door_pillar(side, high, seed, leans=0.0, broken=0.0):
	"""One side of an arch: blocks with a foot and a head"""
	out = [stone(0.92, 0.92, 0.42, seed, 0.05, 0.08).moved(0, 0, -0.10), stone(0.78, 0.78, 0.26, seed + 1, 0.04, 0.08).moved(0, 0, 0.30)]
	z = 0.54
	i = 0
	while z < high - 0.05:
		tall = min(0.62, high - z)
		out.append(stone(0.60, 0.62, tall * 0.985, seed + 2 + i, 0.04, 0.05).moved(0, 0, z))
		z += tall
		i += 1
	return [one.turned(y=leans).moved(side * 1.36) for one in out]


def last_door(b, lit):
	high = 2.75
	made = carved_dead(1.0 if lit else 0.0)
	b.put(door_pillar(-1, high, 3, 0 if lit else -2.0), made, fine=1.2)
	b.put(door_pillar(1, high if lit else 1.9, 13, 0 if lit else 3.0), made, fine=1.2)
	# the round of it: whole when it is alight; else its left shoulder, what hangs over, and the rest in the grass
	blocks = arch(2.12, high + 1.06, 0.62, 0.62, 9, 5)[-9:]
	for i, one in enumerate(blocks):
		if lit:
			b.put(one, made, fine=1.2)
		elif i > 4:
			b.put(one.turned(y=-2.0), made, fine=1.2)
	b.many([stone(0.24, 0.72, 0.14, s, 0.02, 0.1) for s in range(2)], PALE, [at((side * 1.36, 0, high - 0.14 if side < 0 or lit else 1.80), size=(3.1, 1.05, 1)) for side in (-1, 1)])
	iron = metal('#4a4347', rust=0.7)
	if lit:
		b.put(stone(0.66, 0.74, 0.80, 3, 0.05, 0.1).moved(0, 0, high + 1.00), made, fine=1.3)
		for side in (-1, 1):
			b.put(claw([(side * 0.30, 0, high + 1.55), (side * 0.72, 0, high + 1.86), (side * 0.92, 0, high + 2.34)], 0.16, 7), iron)
			b.put(claw([(side * 1.58, 0, high + 0.3), (side * 1.96, 0, high + 0.66), (side * 1.94, 0, high + 1.22)], 0.15, 7), iron)
		# what stands in it
		rim = [(-1.06, 0.20), (1.06, 0.20), (1.06, high)] + [(1.06 * math.cos(a), high + 1.06 * math.sin(a)) for a in np.linspace(0.2, math.pi - 0.2, 12)] + [(-1.06, high)]
		veil = b.joint('veil', (0, 0, 1.8))
		b.put(cut_out(rim, 0.06), red_light(0.9), on=veil, fine=0.9)
	else:
		random = np.random.RandomState(8)
		b.many([stone(0.58, 0.60, 0.44, s, 0.05, 0.2) for s in range(3)], made, [at((1.05, -0.95, -0.06), 12, 18, 40), at((0.35, -1.15, -0.10), -14, 6, 110), at((1.75, 0.80, -0.08), 20, -10, 15), at((0.35, 0.85, -0.14), 8, 24, 70)])
		b.many([boulder(0.4, 0.34, 0.28, s, 8, 1) for s in range(2)], PALE, [at((random.uniform(-0.6, 1.9), random.choice((-1, 1)) * random.uniform(0.5, 1.3), -0.05), z=random.uniform(0, 360), size=random.uniform(0.4, 0.9)) for _ in range(12)])
		b.many(claw([(0, 0, 0), (0.10, 0, 0.30), (0.04, 0, 0.62)], 0.08, 6), iron, [at((-1.36, -0.34, 2.2), x=60), at((-1.66, 0, 1.4), y=-70)])
	b.put(chain([(-1.64, -0.34, 2.4), (-1.52, -0.42, 1.5), (-1.72, -0.50, 0.5)], 0.19, 0.03), iron)
	b.point('veil1', (0, -0.1, 1.9))
	b.point('light1', (0, -0.9, 1.9))
	b.point('ember1', (0, -0.1, 0.5))
	b.clip('Idle_A', 3, lambda t: {'veil': dict(grow=(1, 1 + 0.5 * wave(t), 1))} if lit else {})


@building()
def last_door_broken(b):
	"""One of the three arches as they stand from the first minute: a shoulder of it, and the rest in the grass"""
	last_door(b, False)


@building()
def last_door_lit(b):
	"""The same, whole, with red in every mouth"""
	last_door(b, True)


# ------------------------------------------------------------------ the bones

def long_bone(long, thick):
	"""A thigh bone standing up, its foot at the origin: knuckled at both ends"""
	shaft = lathe([(thick * 0.9, long * 0.06), (thick * 0.62, long * 0.22), (thick * 0.52, long * 0.5), (thick * 0.62, long * 0.78), (thick * 0.95, long * 0.93)], 12, lambda a, s: 1 + 0.07 * np.cos(a * 2), 3, crease=80)
	knobs = [ball(thick * r, 11, 8).scaled(1, 0.92, 0.9).moved(x * thick, 0, z * long) for x, z, r in ((-0.72, 0.045, 0.92), (0.72, 0.045, 0.86), (-0.66, 0.955, 0.80), (0.70, 0.985, 1.04))]
	return [shaft, *knobs]


@building(size=512)
def oathbone(b):
	"""The Oathbone: a thigh as long as a man's arm, gold where it was broken and bound, old signs alight round it. It hangs over the ground and turns"""
	head = b.joint('bone', (0, 0, 1.0))
	gold = metal('#d9a23a', worn=0.95, hammered=0.8, shine=True)
	whole = long_bone(1.75, 0.20)
	lean = lambda form: form.moved(z=-0.875).turned(y=24).moved(z=1.15)
	b.put([lean(one) for one in whole], old_bone(0.8), on=head, fine=1.3)
	for z, r in ((0.40, 0.138), (0.875, 0.116), (1.34, 0.140)):
		b.put(lean(lathe([(r * 0.9, -0.055), (r * 1.22, -0.05), (r * 1.34, 0.0), (r * 1.22, 0.05), (r * 0.9, 0.055)], 12, crease=30).moved(z=z)), gold, on=head)
	crack = tube([(0.06, -0.10, 0.42), (-0.03, -0.112, 0.60), (0.05, -0.106, 0.74), (-0.02, -0.104, 0.86)], [0.01, 0.018, 0.018, 0.01], 5, 3)
	b.put(lean(crack), gold, on=head)
	b.put(lean(chain([(0.13, 0, 0.875), (0.30, -0.02, 0.62), (0.26, -0.02, 0.36)], 0.10, 0.016)), gold, on=head)
	b.point('ember1', (0, 0, 1.1))
	b.point('light1', (0, -0.3, 1.2))
	b.clip('Idle_A', 4, lambda t: {head: dict(turn=(0, 0, 360 * t), move=(0, 0, 0.10 * wave(t)))}, 60)


@building()
def altar(b):
	"""Where the bones are brought home: a slab on steps, four iron hands to hold them, candles run down over its edge"""
	warm = [((x, y, 1.35), 0.7, 0.8) for x in (-0.66, 0.66) for y in (-0.3, 0.3)]
	its = Sworn(warm)
	iron = metal('#3f3b40', rust=0.5, worn=0.9)
	pale = lit_by(stone_paint('#756d60', second='#4f4a46', moss='#5b6042', dirt='#3c3836', cracked=0.9), warm, '#ff9a3a')
	form = [together([stone(0.64, 0.36, 0.22, i, 0.04, 0.1).moved(0.0, 0, -0.08)]) for i in range(3)]
	b.many(form, its.foot, round_(10, 1.16, 0, 18, jitter=0.08, seed=2))
	b.put(lathe([(1.14, -0.05), (1.10, 0.12), (0.0, 0.14)], 14, crease=30), its.foot, fine=0.8)
	b.put(stone(1.30, 0.66, 0.60, 5, 0.06, 0.06).moved(0, 0, 0.12), pale)
	b.put(stone(1.72, 0.94, 0.20, 7, 0.05, 0.06).moved(0, 0, 0.70), pale, fine=1.3)
	for x in (-0.60, -0.20, 0.20, 0.60):
		# a hand for each: two prongs and the hollow between them
		for side in (-1, 1):
			b.put(claw([(x, side * 0.13, 0.88), (x, side * 0.22, 1.02), (x, side * 0.16, 1.18), (x, side * 0.06, 1.25)], 0.045, 6), iron, fine=1.3)
		b.put(lathe([(0.09, 0), (0.11, 0.03), (0.06, 0.06)], 8).moved(x, 0, 0.89), iron)
	wax = plaster('#a89c7a', worn=0.2)
	random = np.random.RandomState(4)
	spots = [(-0.76, -0.34, 0.90), (-0.66, -0.40, 0.90), (0.74, -0.34, 0.90), (0.66, 0.38, 0.90), (-0.72, 0.34, 0.90), (-0.98, -0.66, 0.12), (-0.84, -0.78, 0.12), (0.92, -0.74, 0.12), (1.02, 0.56, 0.12)]
	flames = []
	for i, (x, y, z) in enumerate(spots):
		tall = random.uniform(0.14, 0.34)
		b.put(lathe([(0.085, -0.01), (0.062, 0.03), (0.052, tall), (0.03, tall + 0.01), (0.0, tall)], 8, lambda a, s, i=i: 1 + 0.16 * np.sin(a * 3 + i), crease=60).moved(x, y, z), wax)
		flames.append(flame_of(0.15, 0.032, i, 6).moved(x, y, z + tall))
	b.put(together(flames), glow('#ffa52e', '#ffe9a0', 1.0, 0.1), fine=1.5)
	b.put(cloth(0.46, 0.66, 6, 7, 3, 0.03, 'torn', 0.02, 3).moved(0, -0.49, 0.92), cloth_paint('#6a2422', hem='#b08a3e', worn=0.7))
	b.put(together([ball(0.13, 10, 7).scaled(0.9, 1, 1), box(0.15, 0.12, 0.09, 0.03).moved(0, -0.05, -0.17)]).turned(z=20).moved(0.86, -0.34 + 0.02, 0.26 + 0.03), bone('#d6c9a8'))
	b.point('ember1', (0, 0, 1.1))
	b.point('light1', (0, -0.7, 1.5))


# ------------------------------------------------------------------ what the guardians' tricks need

@building(size=512)
def iron_mast(b):
	"""An iron mast in the pit, struck before: a spike of iron bound to a broken spar, rings round its head, chains to the ground"""
	iron = metal('#555a66', worn=0.9, rust=0.35, shine=True)
	dark = metal('#33353d', rust=0.5)
	stones = stone_paint('#6b6a6c', moss='#565a34', dirt='#33302e')
	b.many([boulder(0.62, 0.54, 0.44, s, 10, 1) for s in range(3)], stones, round_(6, 0.38, -0.04, 20, jitter=0.5, seed=4))
	b.put(tube([(0, 0, -0.1), (0.03, 0, 1.4), (-0.02, 0, 2.8), (0.0, 0, 3.9)], [0.15, 0.12, 0.095, 0.06], 8, 3), iron)
	for z, r in ((0.75, 0.16), (1.7, 0.145), (2.5, 0.13)):
		b.put(lathe([(r * 0.8, -0.08), (r * 1.2, -0.07), (r * 1.2, 0.07), (r * 0.8, 0.08)], 8, crease=30).moved(z=z), dark)
	for z, r in ((3.08, 0.40), (3.34, 0.30), (3.58, 0.20)):
		b.put(ring(r, 0.035, 18, 6).turned(x=90).moved(z=z), iron)
		b.many(box(0.03, r, 0.03, 0.005).moved(0, -r / 2, 0), dark, [at((0, 0, z), z=a) for a in (0, 90, 180, 270)])
	b.put(lathe([(0.0, 0.0), (0.13, 0.10), (0.05, 0.28), (0.0, 0.86)], 6, crease=25).moved(z=3.86), iron)
	for turn in (30, 150, 270):
		b.put(claw(round_about([(0.06, 3.84), (0.34, 4.02), (0.34, 4.36)], turn), 0.05, 6), iron)
		b.put(chain(round_about([(0.38, 3.06), (0.62, 1.5), (1.02, 0.03)], turn), 0.15, 0.024), dark)
		b.put(lathe([(0.05, 0.16), (0.045, -0.1)][::-1], 6).moved(*round_about([(1.02, 0.0)], turn)[0]), dark)
	b.point('ember1', (0, 0, 4.3))
	b.point('light1', (0, 0, 4.4))


@building(size=512)
def harbour_lantern(b):
	"""The lantern on the wreck: a ship's stern lamp as high as a man, on a post lashed with rope"""
	light_ = [((0, 0, 1.75), 0.9, 0.9)]
	its = Sworn(light_)
	green = metal('#4d6a5c', worn=0.9, dark='#2c4038', rust=0.4, shine=True)
	b.put(tube([(0.05, 0.02, -0.1), (0, 0, 0.7), (0, 0, 1.25)], [0.13, 0.11, 0.10], 8, 2), its.post)
	b.put([tube([(0, 0, 0.02), (x * 0.5, y * 0.5, -0.02)], [0.075, 0.05], 6, 0) for x, y in ((1, 0.3), (-0.9, 0.5), (0.1, -1))], its.post)
	b.put(together([ring(0.125, 0.026, 14, 5).turned(x=90 + 4 * i).moved(z=0.60 + 0.05 * i) for i in range(5)]), its.rope)
	its.brass = green
	lantern(b, (0, 0, 1.36), 0.95, its)
	b.put(ring(0.11, 0.022, 12, 5).moved(0, 0, 2.55), green)
	b.point('light1', (0, -0.4, 1.75))
	b.point('ember1', (0, 0, 1.7))


@building(size=512)
def dusk_lamp(b):
	"""The lamp that shows a shadow: silver, moth-winged, a pale green light in it. It stands on the ground until somebody takes it up"""
	silver = metal('#4c4d62', worn=0.9, shine=True)
	b.put(lathe([(0.30, 0), (0.33, 0.05), (0.20, 0.12), (0.12, 0.20), (0.20, 0.28)], 8, crease=30), silver)
	b.put(lathe([(0.17, 0.26), (0.29, 0.44), (0.29, 0.62), (0.16, 0.84)], 8, crease=20), glow('#1f8a6c', '#8af0cc', 0.9, 0.2), fine=1.3)
	b.put(together([tube(round_about([(0.18, 0.26), (0.305, 0.44), (0.305, 0.62), (0.17, 0.84)], 45 * i), 0.02, 5, 2) for i in range(8)]), silver)
	b.put(lathe([(0.20, 0.80), (0.27, 0.84), (0.20, 0.93), (0.08, 1.04), (0.0, 1.16)], 8, crease=25), silver)
	b.put(ring(0.15, 0.024, 14, 6).moved(0, 0, 1.26), silver)
	wing = [(0, 0), (0.18, 0.20), (0.46, 0.32), (0.50, 0.10), (0.34, -0.06), (0.36, -0.28), (0.20, -0.32), (0.06, -0.12)]
	for side in (-1, 1):
		b.put(cut_out([(x * side, z) for x, z in wing], 0.035, 0, 2).moved(side * 0.06, 0, 0).turned(z=side * 28).moved(side * 0.14, 0.14, 0.72), silver, fine=1.2)
	b.point('light1', (0, -0.4, 0.6))
	b.point('ember1', (0, 0, 0.55))


# ------------------------------------------------------------------ what heroes leave

def watch_candle(b, drowned):
	"""A candle set on a skull: it sees"""
	wax = plaster('#a89a74' if not drowned else '#76908a', worn=0.2)
	light_ = glow('#ffa52e', '#ffe9a0', 1.0, 0.1) if not drowned else glow('#3fc0a8', '#dffff4', 1.0, 0.1)
	skull = together([ball(0.225, 12, 9).scaled(0.94, 1.08, 0.92).moved(0, 0.02, 0.22), box(0.24, 0.18, 0.15, 0.05).moved(0, -0.12, 0.01)])
	b.put(skull, bone('#9a8c6a' if not drowned else '#7f8a7a'), fine=1.2)
	b.many(ball(0.050, 8, 6), glow('#6a2404', '#e07a1a', 0.6, 0.08) if not drowned else glow('#0a3a32', '#3fbfa4', 0.6, 0.08), [at((s * 0.088, -0.185, 0.225), size=(1, 0.6, 1)) for s in (-1, 1)])
	b.put(box(0.035, 0.03, 0.05, 0.005).moved(0, -0.215, 0.12), stone_paint('#1c1614', worn=0))
	tall = 0.44 if not drowned else 0.56
	b.put(lathe([(0.15, 0.28), (0.115, 0.36), (0.098, 0.30 + tall), (0.07, 0.31 + tall), (0.0, 0.28 + tall)], 11, lambda a, s: 1 + 0.10 * np.sin(a * 4 + 1) + 0.06 * np.sin(a * 7), 1, crease=60), wax)
	b.many(tube([(0, 0, 0), (0, -0.01, -0.12), (0, 0.0, -0.20)], [0.02, 0.022, 0.028], 6, 2), wax, [at((math.cos(a) * 0.115, math.sin(a) * 0.115, 0.30 + tall * k)) for a, k in ((-1.2, 0.8), (-2.2, 0.5), (0.3, 0.65), (1.6, 0.9), (-0.4, 0.35), (2.8, 0.7))])
	fire = b.joint('flame', (0, 0, 0.30 + tall))
	b.put(flame_of(0.34, 0.075, 1, 8).moved(z=0.29 + tall), light_, on=fire, fine=1.5)
	if drowned:
		iron = metal('#4d6a5c', worn=0.9, dark='#2c4038', rust=0.4)
		for a in (45, 135, 225, 315):
			b.put(tube(round_about([(0.26, 0.0), (0.24, 0.6), (0.21, 1.14), (0.0, 1.32)], a), 0.018, 5, 3), iron)
		b.put(ring(0.25, 0.022, 14, 5).turned(x=90).moved(z=0.02), iron)
		b.put(ring(0.235, 0.018, 14, 5).turned(x=90).moved(z=0.66), iron)
	b.point('light1', (0, -0.3, 0.55 + tall))
	b.point('ember1', (0, 0, 0.45 + tall))
	b.clip('Idle_A', 2, lambda t: {fire: dict(grow=(1 + 0.08 * wave(t, 3), 1, 1 + 0.14 * wave(t, 2, 0.2)), turn=(5 * wave(t, 2), 6 * wave(t, 1), 0))})


@building(size=512)
def watch_candle_1(b):
	"""The Watch Candle"""
	watch_candle(b, False)


@building(size=512)
def watch_candle_2(b):
	"""The same lit at the Drowned Lantern: taller, in a cage, its flame sea green"""
	watch_candle(b, True)


@building(size=512)
def burr_trap(b):
	"""A burr as big as a shield, half in the ground, its jaws open"""
	husk = bark('#5b4a2c', '#8f7a48', moss='#5f6a30')
	b.put(lathe([(0.0, -0.04), (0.36, -0.03), (0.44, 0.06), (0.38, 0.14), (0.20, 0.10), (0.0, 0.08)], 14, lambda a, s: 1 + 0.08 * np.cos(a * 7), 1, crease=60), husk)
	spine = tube([(0, 0, 0), (0, -0.06, 0.18), (0, 0.02, 0.38)], [0.045, 0.032, 0.004], 6, 3)
	b.many(spine, bone('#cdbb8a'), [place @ at(x=18) for place in round_(11, 0.38, 0.06, 0, jitter=0.25, seed=2)], fine=1.3)
	b.many(spine, bone('#b59a5e'), [place @ at(x=74, size=0.8) for place in round_(9, 0.36, 0.03, 15, jitter=0.3, seed=5)])
	b.put(ball(0.15, 10, 7, 0.8).moved(z=0.12), glass('#5a1a14', '#b83a1a', 0.35, shine=True), fine=1.3)
	b.many(tube([(0, 0, 0), (0.1, -0.02, 0.01), (0.26, 0.02, -0.02)], [0.02, 0.014, 0.004], 5, 2), husk, round_(7, 0.42, 0.01, 30, jitter=0.5, seed=7))


@building(size=512)
def staple_shard(b):
	"""A piece of a great glazed pot broken off somebody: three of them standing in the ground, gold in the old breaks, still hot along the new"""
	@stuff
	def glazed(t):
		t.lay('#3f6f68')
		t.lay('#2a4c52', span(t.clouds(0.2, 2, 3), 0.5, 0.75) * 0.8)
		t.lay('#d8c9a2', span(np.abs(((t.at[:, 2] + 0.15 * t.at[:, 0]) / 0.22) % 1 - 0.5), 0.34, 0.40) * 0.8)
		gold = t.veins(0.30, 0.03, 6, 'at', 2)
		t.lay('#e0ac3a', span(gold, 0.5, 0.8))
		t.raise_(0.012 * span(gold, 0.5, 0.8))
		t.lay('#ff7a1e', t.edge * 0.9)
		t.shine('#ff6a12', t.edge * 0.8)
	def piece(outline, seed):
		form = cut_out(outline, 0.07, 0.012).finer(1)
		return form.bent(lambda p: np.stack([p[:, 0], p[:, 1] + 0.55 * p[:, 0] ** 2, p[:, 2]], -1))
	ware = glazed(shine=True)
	b.put(piece([(-0.22, -0.1), (0.18, -0.1), (0.25, 0.30), (0.08, 0.44), (0.02, 0.86), (-0.14, 0.52), (-0.26, 0.34)], 1).turned(x=-12, z=8), ware, fine=1.2)
	b.put(piece([(-0.16, -0.1), (0.14, -0.1), (0.20, 0.22), (0.02, 0.50), (-0.12, 0.28)], 2).turned(x=-22, z=-52).moved(0.24, -0.12, 0), ware)
	b.put(piece([(-0.14, -0.1), (0.16, -0.1), (0.08, 0.30), (-0.06, 0.40)], 3).turned(x=-24, z=66).moved(-0.24, -0.10, 0), ware)
	b.many(boulder(0.14, 0.11, 0.08, 2, 6, 1), ware, [at((0.10, -0.34, 0)), at((-0.20, -0.32, 0), z=80), at((0.34, 0.16, 0), z=40)])
	b.point('ember1', (0, 0, 0.3))


@building(size=512)
def dead_tree(b):
	"""What Ghesh leaves of a tree: black, split, a hollow in it that looks out, a few hands of branches"""
	skin = bark('#3a3233', '#6f655e', deep=1.3)
	trunk = tube([(0, 0, -0.1), (0.05, 0.02, 0.5), (-0.07, 0.0, 1.2), (0.06, 0.02, 1.9), (0.02, 0.05, 2.5)], [0.40, 0.25, 0.20, 0.15, 0.07], 10, 4, form=lambda a, s: 1 + 0.16 * np.sin(a * 3 + s * 5) + 0.45 * np.maximum(0.16 - s, 0) * 4 * np.maximum(np.cos(a * 5), 0))
	b.put(trunk.roughened(0.03, 0.2, 3), skin, fine=1.2)
	for path, thick in (
		([(-0.05, 0, 1.25), (-0.48, -0.08, 1.62), (-0.80, -0.02, 1.70), (-0.98, 0.05, 2.15)], 0.095), ([(0.05, 0, 1.70), (0.42, -0.14, 2.02), (0.60, -0.20, 2.50), (0.94, -0.16, 2.74)], 0.085),
		([(0.02, 0.05, 1.95), (-0.14, 0.40, 2.32), (-0.05, 0.62, 2.80)], 0.07), ([(-0.48, -0.08, 1.62), (-0.60, -0.36, 1.90), (-0.56, -0.50, 2.26)], 0.055),
		([(0.60, -0.20, 2.46), (0.52, -0.40, 2.76), (0.60, -0.48, 3.02)], 0.045), ([(0.02, 0.05, 2.4), (0.14, 0.0, 2.85), (0.06, -0.06, 3.15)], 0.055), ([(-0.80, -0.02, 1.70), (-1.10, -0.10, 1.66), (-1.28, -0.06, 1.90)], 0.05)):
		b.put(claw(path, thick, 6, 0.1), skin)
	for turn in (20, 110, 200, 290, 340):
		b.put(claw(round_about([(0.16, 0.22), (0.44, 0.06), (0.74, -0.06)], turn), 0.14, 7), skin)
	b.put(ring(0.13, 0.05, 12, 6, 1.5, 0.85).roughened(0.02, 0.1, 2).moved(-0.02, -0.20, 1.02), skin)
	b.put(ball(0.13, 9, 7).scaled(0.8, 0.4, 1.45).moved(-0.02, -0.19, 1.02), stone_paint('#0e0c0a', worn=0))
	b.many(ball(0.028, 6, 4), glow('#6a9a1a', '#d8ff6a', 1.0, 0.05), [at((-0.02 + s * 0.045, -0.245, 1.06 + 0.02 * s)) for s in (-1, 1)])
	b.point('ember1', (-0.02, -0.3, 1.0))
