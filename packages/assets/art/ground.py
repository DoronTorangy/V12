"""What lies and grows under the trees: wood come down, bushes, grass, flowers and mushrooms"""
from kit import *
from trees import cap, crown, splinter, GREEN, AUTUMN, SNOWED

BARK = '#a5764f'

def parts(m, material):
	"""What is made of a material so far, as one: what moss and snow lie on"""
	made, at, points, faces = m.parts[material], 0, [], []
	for p in made:
		points.append(p['points']); faces.append(p['faces'] + at); at += len(p['points'])
	return np.concatenate(points), np.concatenate(faces)

# ------------------------------------------------------------------ wood

def cut_end(m, at, way, radius, sides=12, rings=2):
	"""A sawn end: pale, with its rings"""
	way, at = Vector(way).normalized(), Vector(at)
	side = way.orthogonal().normalized(); other = way.cross(side)
	points, shades = [tuple(at + way * 0.015)], [0.72]
	steps = [(s, 1.0 if i % 2 else 0.8) for i, s in enumerate(np.linspace(0.3, 1.0, rings * 2))]
	for size, tone in steps:
		for j in range(sides):
			a = TAU * j / sides
			points.append(tuple(at + (side * math.cos(a) + other * math.sin(a)) * radius * size + way * 0.015 * (1 - size))); shades.append(tone)
	faces = [(0, 1 + j, 1 + (j + 1) % sides) for j in range(sides)]
	for row in range(len(steps) - 1):
		for j in range(sides):
			a, b = 1 + row * sides + j, 1 + row * sides + (j + 1) % sides
			faces += [(a, a + sides, b + sides), (a, b + sides, b)]
	m.add('wood', points, faces, shades, two_sided=True, light=0.6)

def timber(m, start, end, radius, sides=12, first='cut', last='cut', bow=0.04, taper=0.9, shade=1.0, bumps=0.05):
	"""A length of trunk, each end `cut` or `snapped`"""
	r, start, end = m.r, Vector(start), Vector(end)
	way = (end - start).normalized()
	steps = 5
	off = Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.4, 0.4))) * bow
	line = [start.lerp(end, i / steps) + off * math.sin(math.pi * i / steps) for i in range(steps + 1)]
	radii = [radius * (1 - (1 - taper) * i / steps) for i in range(steps + 1)]
	limb(m, line, radii, sides, point=False, lobes=0.03, count=3, rough=bumps, shade=shade)
	for at, out, size, how in ((line[0], -way, radii[0], first), (line[-1], way, radii[-1], last)):
		if how == 'cut': cut_end(m, at, out, size * 0.97, sides)
		else: splinter(m, at, out, size, size * 1.7, 6)
	return line, radii

def stub(m, line, radii, t, turn, long, thick=0.4, cut=True):
	"""What is left of a limb on a trunk"""
	r = m.r
	on = (line[-1] - line[0]).normalized()
	off = on.orthogonal().normalized(); off.rotate(Matrix.Rotation(turn, 3, on))
	at, size = along(line, t), radii[int(t * (len(radii) - 1))]
	way = (off + on * 0.45).normalized()
	end = at + way * (size + long)
	limb(m, [at + way * size * 0.5, at + way * (size + long * 0.5), end], [size * thick * 1.2, size * thick, size * thick * 0.85], 7, point=False)
	if cut: cut_end(m, end, way, size * thick * 0.84, 7, 1)
	else: splinter(m, end, way, size * thick * 0.85, size * 0.7, 4)

def log(name, seed, long=2.2, radius=0.27, first='cut', last='cut', stubs=2, moss=0, snow=False, shrooms=0, **colours):
	m = Model(name, seed, **{'bark': BARK, **colours})
	r = m.r
	line, radii = timber(m, (-long / 2, 0, radius * 0.9), (long / 2, r.uniform(-0.1, 0.1), radius * 0.84), radius, first=first, last=last, bow=0.07)
	for k in range(stubs):
		stub(m, line, radii, 0.25 + 0.5 * (k + 0.3) / max(stubs, 1), r.uniform(-0.6, 0.6) + (0.9 if k % 2 else -0.9) + math.pi, r.uniform(0.1, 0.24), cut=k % 2 == 0)
	whole = parts(m, 'bark')
	for k in range(moss):
		drape(m, whole, (long * (-0.32 + 0.64 * (k + 0.5) / moss) + r.uniform(-0.1, 0.1), r.uniform(-0.05, 0.05)), radius * r.uniform(0.9, 1.3), thick=0.045, stretch=(1.5, 0.75), uneven=0.4, steep=0.3)
	if snow:
		for k in range(3): drape(m, whole, (long * (-0.31 + 0.31 * k), 0), radius * 0.98, thick=0.1, material='snow', stretch=(1.75, 0.82), uneven=0.15, steep=0.25, light=0.4)
	for k in range(shrooms):
		mushroom(m, (long * r.uniform(-0.4, 0.4), -radius * r.uniform(1.05, 1.4), 0), r.uniform(0.09, 0.15))
	return m.done(reach=0.6, dark=0.72, rise=0.2)

def stump(name, seed, radius=0.34, high=0.55, snapped=False, moss=0, axe=False, snow=False, shrooms=0, **colours):
	m = Model(name, seed, **{'bark': BARK, **colours})
	r = m.r
	top = Vector((r.uniform(-0.05, 0.05), r.uniform(-0.05, 0.05), high))
	limb(m, [Vector((0, 0, 0)), top * 0.14, top * 0.32, top * 0.62, top], [radius * s for s in (1.12, 1.05, 1.0, 0.95, 0.94)], 15, flare=0.62, count=5, lobes=0.05, point=False)
	if snapped: splinter(m, top, (0, 0, 1), radius * 0.94, high * 0.85, 8)
	else: cut_end(m, top, (0, 0, 1), radius * 0.92, 15, 3)
	whole = parts(m, 'bark')
	for k in range(moss):
		a = r.uniform(0, TAU)
		drape(m, whole, (math.cos(a) * radius * 1.5, math.sin(a) * radius * 1.5), radius * 0.6, thick=0.05, steep=0.1, uneven=0.4)
	if snow: drape(m, parts(m, 'wood'), (0, 0), radius * 0.84, thick=0.16, material='snow', uneven=0.12, light=0.3)
	if axe:
		# left standing in it
		at = top + Vector((0.05, 0, 0.02))
		limb(m, [at + Vector((0, 0, 0.1)), at + Vector((-0.28, 0.02, 0.34)), at + Vector((-0.56, 0.0, 0.52))], [0.03, 0.027, 0.034], 6, material='wood', point=False)
		m.add('stone', [(at.x + x, at.y + y, at.z + z) for x, y, z in ((-0.06, -0.035, 0.2), (0.07, -0.035, 0.11), (0.13, 0, -0.1), (-0.09, 0, 0.0), (-0.06, 0.035, 0.2), (0.07, 0.035, 0.11))],
			[(0, 3, 2), (0, 2, 1), (4, 5, 2), (4, 2, 3), (0, 1, 5), (0, 5, 4), (0, 4, 3), (1, 2, 5)], 1.0, light=0.3)
	for k in range(shrooms):
		a = r.uniform(0, TAU)
		mushroom(m, (math.cos(a) * radius * 1.7, math.sin(a) * radius * 1.7, 0), r.uniform(0.09, 0.14))
	return m.done(reach=0.6, dark=0.72, rise=0.2)

def branch(name, seed, long=1.7, thick=0.085, twigs=4, leafy=0, **colours):
	"""A limb broken off a tree: its thick end torn, its twigs still on it"""
	m = Model(name, seed, **{'bark': BARK, **colours})
	r = m.r
	line = [Vector((p.x, p.y, thick * 0.85 + 0.05 * math.sin(i * 1.4))) for i, p in enumerate(wander(r, (-long / 2, 0, thick), (1, 0.05, 0), long, 6, 0.24))]
	limb(m, line, [thick * (1 - 0.8 * i / 6) for i in range(6)] + [0], 7, shade=1.0)
	splinter(m, line[0], line[0] - line[1], thick, thick * 2.6, 5)
	for k in range(twigs):
		t, way = 0.28 + 0.62 * (k + 0.4) / twigs, 1 if k % 2 else -1
		at = along(line, t)
		size = long * (0.42 - 0.2 * t) * r.uniform(0.85, 1.2)
		twig = wander(r, at, (0.75, way * 0.8, r.uniform(0.0, 0.5)), size, 3, 0.25)
		for p in twig: p.z = max(p.z, 0.03)
		limb(m, twig, [thick * 0.5 * (1 - 0.5 * t), thick * 0.38, thick * 0.24, 0], 5)
		limb(m, wander(r, twig[1], (0.5, -way * 0.6, 0.35), size * 0.5, 2, 0.2), [thick * 0.26, thick * 0.17, 0], 3)
		for _ in range(leafy):
			a = r.uniform(0, TAU)
			bunch(m, along(twig, r.uniform(0.6, 1)), (math.cos(a) * 0.5, math.sin(a) * 0.5, 1), 0.34, roll=r.uniform(-1, 1))
	return m.done(reach=0.4, dark=0.7, rise=0.12)

def pile(name, seed, rows=3, long=1.9, radius=0.2, snow=False, **colours):
	"""Logs stacked for the winter, a stake at each corner"""
	m = Model(name, seed, **{'bark': BARK, **colours})
	r = m.r
	for row in range(rows):
		for k in range(rows + 1 - row):
			y, z = (k - (rows - row) / 2) * radius * 2.04, radius * (0.94 + row * 1.74)
			s = radius * r.uniform(0.9, 1.04)
			timber(m, (-long / 2 + r.uniform(-0.1, 0.1), y, z), (long / 2 + r.uniform(-0.1, 0.1), y, z), s, 10, bow=0.01, taper=0.96, shade=r.uniform(0.84, 1), bumps=0.04)
	for x in (-long * 0.3, long * 0.3):
		for way in (-1, 1):
			y = way * radius * 2.04 * (rows / 2 + 0.56)
			limb(m, [(x, y, -0.05), (x, y * 1.02, 0.4), (x, y * 1.03, 0.78)], [0.05, 0.047, 0.04], 6, point=False)
			cut_end(m, (x, y * 1.03, 0.78), (0, 0, 1), 0.04, 6, 1)
	if snow:
		whole = parts(m, 'bark')
		# along the logs that lie open to the sky
		for y in (-1.02 * radius, 1.02 * radius, -2.1 * radius, 2.1 * radius):
			for x in (-0.31, 0, 0.31): drape(m, whole, (x * long, y), radius * 0.95, thick=0.09, material='snow', stretch=(1.9, 0.85), uneven=0.15, steep=0.25, light=0.4)
	return m.done(reach=0.5, dark=0.78, rise=0.2)

# ------------------------------------------------------------------ mushrooms and flowers

def mushroom(m, at, size, tall=1.6, spots=True):
	r = m.r
	lean = (r.uniform(-0.18, 0.18), r.uniform(-0.18, 0.18))
	high = size * tall
	turned(m, at, [(size * 0.42, -0.02), (size * 0.34, high * 0.3), (size * 0.3, high)], 'stem', 8, [0.8] * 8 + [1.0] * 8 + [0.78] * 8, lean, light=0.45)
	head = np.array(at) + (lean[0] * high, lean[1] * high, high)
	turned(m, head, [(size * 0.28, 0.0), (size * 0.98, -size * 0.12), (size * 1.02, size * 0.1), (size * 0.8, size * 0.5), (size * 0.42, size * 0.74), (0, size * 0.82)], 'cap', 10,
		[0.45] * 10 + [0.6] * 10 + [0.82] * 10 + [0.95] * 10 + [1.0] * 10 + [1.0], lean)
	if spots:
		# (as many draws as there ever were, so that the rest of a model stays where it is)
		own = random.Random([r.random() for _ in range(20)][0])
		cap = m.parts['cap'][-1]
		tree = BVHTree.FromPolygons([tuple(p) for p in cap['points']], [tuple(int(i) for i in f) for f in cap['faces']])
		heart, laid = Vector(head) + Vector((0, 0, size * 0.2)), []
		for k in range(6):
			for _ in range(12):
				a, up, wide = k * 2.39996 + own.uniform(-0.5, 0.9), own.uniform(0.3, 1.3), own.uniform(0.18, 0.28)
				way = Vector((math.cos(a) * math.cos(up), math.sin(a) * math.cos(up), math.sin(up)))
				if all(way.angle(other) > (wide + much) * 1.25 for other, much in laid):
					laid.append((way, wide)); spot(m, tree, heart, way, size, wide)
					break

def spot(m, tree, heart, way, size, wide):
	"""A white patch on a cap: laid on it, hardly thicker than it, its edge tucked in"""
	side = way.orthogonal().normalized(); other = way.cross(side)
	# (a small one's is one round piece and its edge)
	big = size > 0.2
	around, points, normals = 12 if big else 7, [], []
	def on(x, y, lift):
		ray = (way + side * x + other * y).normalized()
		hit = tree.ray_cast(heart + ray * size * 4, -ray)[0] or heart + ray * size * 0.8
		points.append(tuple(hit + ray * size * lift)); normals.append(tuple(ray))
	on(0, 0, 0.035)
	rings = ((0.62, 0.032), (1.0, 0.016), (1.05, -0.02)) if big else ((1.0, 0.024), (1.05, -0.02))
	for step, lift in rings:
		for j in range(around):
			a = TAU * j / around
			on(math.cos(a) * wide * step, math.sin(a) * wide * step, lift)
	faces = [(0, 1 + j, 1 + (j + 1) % around) for j in range(around)]
	for row in range(len(rings) - 1):
		for j in range(around):
			a, b = 1 + row * around + j, 1 + row * around + (j + 1) % around
			faces += [(a, a + around, b + around), (a, b + around, b)]
	m.add('spots', points, faces, [1.0] * (len(points) - around) + [0.8] * around, normals=np.array(normals), light=0.4)

def mushrooms(name, seed, sizes, across, tall=1.6, **colours):
	m = Model(name, seed, **colours)
	r = m.r
	for k, size in enumerate(sizes):
		a, d = k * 2.39996 + r.uniform(-0.3, 0.3), 0 if k == 0 else across * r.uniform(0.7, 1.1)
		mushroom(m, (math.cos(a) * d, math.sin(a) * d, 0), size, tall * r.uniform(0.85, 1.15))
	return m.done(reach=0.35, dark=0.6, rise=0.1)

def flower(m, at, high, size, petals=5, bend=0.12, cup=0.35, wide=0.52):
	"""A stem with two leaves, and its petals round its heart"""
	r = m.r
	yaw = r.uniform(0, TAU)
	top = np.array(at) + (math.cos(yaw) * bend * high, math.sin(yaw) * bend * high, high)
	limb(m, [at, np.array(at) * 0.5 + top * 0.5 + (0, 0, 0.03 * high), top], [0.016, 0.013, 0.012], 4, material='leaves', shade=0.8, point=False)
	for k in range(2):
		blade(m, at, yaw + 1.2 + k * 2.6, high * 0.55, 0.075, 0.5, 0.7, 2, material='leaves', shade=0.9)
	turn = r.uniform(0, TAU)
	for k in range(petals):
		a = turn + TAU * k / petals
		out, side, up = frame(a, cup)
		tip, mid = top + out * size, top + out * size * 0.58
		points = [top, mid - side * size * wide * 0.62 + up * size * 0.05, mid + side * size * wide * 0.62 + up * size * 0.05, tip - side * size * wide * 0.32, tip + side * size * wide * 0.32, mid - up * size * 0.05]
		m.add('petals', points, [(0, 1, 5), (0, 5, 2), (1, 3, 5), (5, 3, 4), (5, 4, 2)], [0.68, 0.92, 0.92, 1, 1, 0.84], (1, 1 - 0.1 * r.random(), 1), two_sided=True, light=0.4)
	ball(m, top + (0, 0, size * 0.1), (size * 0.27, size * 0.27, size * 0.2), 'heart', 1, light=0.3)

def flowers(name, seed, count, across, high=0.42, size=0.12, tufts=5, cup=0.35, round_=5, **colours):
	m = Model(name, seed, **{'leaves': '#6fae45', **colours})
	r = m.r
	for k in range(count):
		a, d = k * 2.39996 + r.uniform(-0.3, 0.3), across * math.sqrt((k + 0.15) / count)
		flower(m, (math.cos(a) * d, math.sin(a) * d, 0), high * r.uniform(0.75, 1.15), size * r.uniform(0.85, 1.15), round_, cup=cup)
	for k in range(tufts * 3):
		a, d = r.uniform(0, TAU), across * r.uniform(0.1, 1.0)
		blade(m, (math.cos(a) * d, math.sin(a) * d, 0), r.uniform(0, TAU), high * r.uniform(0.4, 0.7), 0.05, 0.3, 0.6, 2, material='leaves', shade=0.92)
	return m.done(reach=0.3, dark=0.55, rise=0.2)

# ------------------------------------------------------------------ bushes

def bush(name, seed, balls, warm=False, fruit=0, blooms=0, snow=False, **colours):
	"""Balls of leaves on the ground: (at, size) each. With berries (`fruit`), or `blooms`"""
	m = Model(name, seed, pictures={'leaves': 'leaves_autumn' if warm else 'leaves'}, **{'leaves': GREEN, **colours})
	r = m.r
	made = [(np.array(at, float), np.array(size, float)) for at, size in balls]
	for at, size in made:
		crown(m, at, size, (0, 0, -0.1), rows=((1.35, 3), (0.72, 6), (0.12, 7)), others=[(o, s) for o, s in made if o is not at], big=1.2)
		if snow: cap(m, at, size, 0.8)
	for kind, count in (('berries', fruit), ('petals', blooms)):
		for k in range(count):
			at, size = made[k % len(made)]
			a, up = r.uniform(0, TAU), r.uniform(0.25, 1.35)
			way = np.array((math.cos(a) * math.cos(up), math.sin(a) * math.cos(up), math.sin(up)))
			p = at + way * size * 1.16
			if any((((p - o) / s) ** 2).sum() < 0.95 for o, s in made if o is not at): continue
			if kind == 'berries':
				for j in range(3):
					off, tone = np.array((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.6, 0.6))), r.uniform(0.85, 1)
					# (from further, the three are one)
					if not Model.level: ball(m, p + off * 0.045, 0.04, 'berries', 1, tone, light=0.4)
					elif j == 0: ball(m, p, 0.06, 'berries', 1, tone, light=0.4)
			else:
				side = Vector(way).orthogonal().normalized(); other = Vector(way).cross(side)
				points, shades = [p + way * 0.02], [0.75]
				for j in range(10):
					b = TAU * j / 10
					points.append(p + np.array(side * math.cos(b) + other * math.sin(b)) * (0.085 if j % 2 else 0.05) + way * (0.045 if j % 2 else 0.02)); shades.append(1.0 if j % 2 else 0.85)
				m.add('petals', points, [(0, 1 + j, 1 + (j + 1) % 10) for j in range(10)], shades, two_sided=True, light=0.3)
				if not Model.level: ball(m, p + way * 0.035, 0.024, 'heart', 0, light=0.2)
	return m.done(reach=0.6, dark=0.85, rise=0.3)

# ------------------------------------------------------------------ grass

def grass(name, seed, blades, high=0.5, across=0.18, wide=0.085, lean=0.25, curl=0.6, steps=3, material='grass', dry=0.0, **colours):
	"""A tuft of blades"""
	m = Model(name, seed, **colours)
	r = m.r
	for k in range(blades):
		a, d = k * 2.39996 + r.uniform(-0.4, 0.4), across * math.sqrt((k + 0.3) / blades)
		edge = d / across
		blade(m, (math.cos(a) * d, math.sin(a) * d, -0.01), a + r.uniform(-0.5, 0.5), high * r.uniform(0.7, 1.12) * (1.1 - 0.35 * edge), wide * r.uniform(0.85, 1.15), lean * (0.3 + edge), curl * r.uniform(0.6, 1.3), steps, material, r.uniform(0.84, 1.0), (1, 1 - dry * r.random() * 0.25, 1 - r.uniform(0, 0.2)), deep=0.42)
	return m.done(reach=0.25, dark=0.4, rise=0.1)

def fern(name, seed, fronds=8, long=0.75, **colours):
	"""Fronds arched out of one root, their leaves in pairs"""
	m = Model(name, seed, **{'leaves': '#6db344', **colours})
	r = m.r
	for k in range(fronds):
		yaw, size = TAU * k / fronds + r.uniform(-0.2, 0.2), long * r.uniform(0.8, 1.12)
		out, side = np.array((math.cos(yaw), math.sin(yaw), 0)), np.array((-math.sin(yaw), math.cos(yaw), 0))
		p, angle, steps = np.array((0, 0, 0.02)), 1.15 + r.uniform(-0.15, 0.1), 6
		points, shades, faces = [p], [0.4], []
		for i in range(steps):
			p = p + (out * math.cos(angle) + np.array((0, 0, 1)) * math.sin(angle)) * size / steps
			angle -= 0.36
			t = (i + 1) / steps
			wide = size * 0.24 * math.sin(math.pi * min(0.98, 0.16 + 0.82 * t)) ** 0.8
			n = len(points)
			points += [p, p + side * wide + out * size * 0.05 - (0, 0, wide * 0.25), p - side * wide + out * size * 0.05 - (0, 0, wide * 0.25)]
			shades += [0.62 + 0.3 * t, 1.0, 1.0]
			before = 0 if i == 0 else n - 3
			faces += [(before, n + 1, n), (before, n, n + 2)]
		tip = len(points); points.append(p + (out * math.cos(angle) + np.array((0, 0, 1)) * math.sin(angle)) * size * 0.14); shades.append(1.0)
		faces += [(tip - 3, tip - 2, tip), (tip - 3, tip, tip - 1)]
		points = np.array(points)
		up = smooth(points, np.array(faces))
		if up[:, 2].mean() < 0: faces = [(a, c, b) for a, b, c in faces]
		m.add('leaves', points, faces, np.array(shades) * r.uniform(0.88, 1), (1, 1, 1 - 0.2 * r.random()), two_sided=True, light=0.6)
	return m.done(reach=0.3, dark=0.6, rise=0.2)

def reeds(name, seed, stalks=4, blades=12, high=1.25, **colours):
	m = Model(name, seed, **{'grass': '#7fa54a', **colours})
	r = m.r
	for k in range(blades):
		a, d = k * 2.39996, 0.2 * math.sqrt((k + 0.3) / blades)
		blade(m, (math.cos(a) * d, math.sin(a) * d, -0.01), a + r.uniform(-0.6, 0.6), high * r.uniform(0.6, 1.0), 0.06, 0.16, 0.5 * r.uniform(0.4, 1.4), 3, 'grass', r.uniform(0.85, 1))
	for k in range(stalks):
		a, d = r.uniform(0, TAU), r.uniform(0.02, 0.17)
		foot = Vector((math.cos(a) * d, math.sin(a) * d, 0))
		top = foot + Vector((math.cos(a) * 0.1, math.sin(a) * 0.1, high * r.uniform(0.8, 1.05)))
		limb(m, [foot, foot.lerp(top, 0.5), top], [0.016, 0.014, 0.012], 4, material='grass', shade=0.85, point=False)
		turned(m, top - Vector((0, 0, 0.1)), [(0, -0.01), (0.034, 0.02), (0.038, 0.12), (0.032, 0.2), (0.008, 0.225), (0, 0.31)], 'reed', 6, light=0.5)
	return m.done(reach=0.3, dark=0.45, rise=0.15)

# ------------------------------------------------------------------ all of it

def wood():
	yield lambda: log('log_1', 1)
	yield lambda: log('log_2', 2, long=2.7, radius=0.31, first='snapped', last='cut', moss=3, shrooms=3)
	yield lambda: log('log_3', 3, long=1.5, radius=0.22, last='snapped', stubs=1)
	yield lambda: log('log_snowy', 4, long=2.4, radius=0.28, snow=True, stubs=1)
	yield lambda: stump('stump_1', 1)
	yield lambda: stump('stump_2', 2, radius=0.4, high=0.72, snapped=True, moss=2, shrooms=2)
	yield lambda: stump('stump_axe', 3, radius=0.38, high=0.48, axe=True)
	yield lambda: stump('stump_snowy', 4, radius=0.36, high=0.5, snow=True)
	yield lambda: branch('branch_1', 1)
	yield lambda: branch('branch_2', 2, long=2.3, thick=0.11, twigs=6)
	yield lambda: branch('branch_3', 3, long=1.5, thick=0.075, twigs=4, leafy=3, leaves=GREEN)
	yield lambda: pile('log_pile_1', 1)
	yield lambda: pile('log_pile_snowy', 2, snow=True)

def plants():
	yield lambda: bush('bush_1', 1, [((0, 0, 0.26), (0.46, 0.46, 0.42)), ((0.42, 0.12, 0.18), (0.32, 0.32, 0.3)), ((-0.32, -0.26, 0.16), (0.32, 0.32, 0.28))])
	yield lambda: bush('bush_2', 2, [((0, 0, 0.3), (0.42, 0.42, 0.5)), ((-0.42, 0.1, 0.2), (0.36, 0.36, 0.34))])
	yield lambda: bush('bush_3', 3, [((0, 0, 0.2), (0.5, 0.46, 0.34)), ((0.55, -0.05, 0.16), (0.36, 0.36, 0.28)), ((-0.52, 0.14, 0.16), (0.36, 0.34, 0.27)), ((0.1, -0.42, 0.12), (0.3, 0.3, 0.22))])
	yield lambda: bush('bush_berries', 4, [((0, 0, 0.27), (0.46, 0.46, 0.43)), ((0.4, -0.18, 0.18), (0.33, 0.33, 0.3)), ((-0.36, 0.2, 0.18), (0.33, 0.33, 0.3))], fruit=36, leaves='#5fa045')
	yield lambda: bush('bush_flowers', 5, [((0, 0, 0.27), (0.46, 0.46, 0.43)), ((0.4, 0.2, 0.18), (0.34, 0.34, 0.31)), ((-0.36, -0.2, 0.18), (0.33, 0.33, 0.3))], blooms=42, petals='#ff9ec4')
	yield lambda: bush('bush_autumn_1', 6, [((0, 0, 0.26), (0.46, 0.46, 0.42)), ((0.42, 0.12, 0.18), (0.32, 0.32, 0.3)), ((-0.32, -0.26, 0.16), (0.32, 0.32, 0.28))], warm=True, leaves=AUTUMN)
	yield lambda: bush('bush_autumn_2', 7, [((0, 0, 0.3), (0.42, 0.42, 0.5)), ((-0.42, 0.1, 0.2), (0.36, 0.36, 0.34))], warm=True, leaves=AUTUMN)
	yield lambda: bush('bush_snowy_1', 8, [((0, 0, 0.26), (0.46, 0.46, 0.42)), ((0.42, 0.12, 0.18), (0.32, 0.32, 0.3)), ((-0.32, -0.26, 0.16), (0.32, 0.32, 0.28))], snow=True, leaves=SNOWED)
	yield lambda: grass('grass_1', 1, 16)
	yield lambda: grass('grass_2', 2, 22, high=0.75, across=0.23)
	yield lambda: grass('grass_3', 3, 34, high=0.42, across=0.44, lean=0.4)
	yield lambda: grass('grass_dry_1', 4, 8, high=0.62, steps=2, wide=0.075, dry=1, grass='#ecd27a')
	yield lambda: grass('grass_dry_2', 5, 10, high=0.48, across=0.26, steps=2, wide=0.075, lean=0.4, dry=1, grass='#ecd27a')
	yield lambda: grass('grass_dry_3', 6, 7, high=0.8, across=0.12, steps=2, wide=0.075, curl=0.9, dry=1, grass='#e2c268')
	yield lambda: fern('fern_1', 1)
	yield lambda: fern('fern_2', 2, 6, 0.55)
	yield lambda: reeds('reeds_1', 1)
	yield lambda: reeds('reeds_2', 2, 6, 18, 1.5)
	yield lambda: flowers('flowers_1', 1, 6, 0.32)
	yield lambda: flowers('flowers_2', 2, 7, 0.34, high=0.5, round_=6, size=0.13, cup=0.1, petals='#ffd23f', heart='#7a4a2a')
	yield lambda: flowers('flowers_3', 3, 9, 0.38, high=0.3, size=0.09, cup=0.7, petals='#b79bff')
	yield lambda: mushrooms('mushrooms_1', 1, (0.17, 0.11, 0.08), 0.24)
	yield lambda: mushrooms('mushrooms_2', 2, (0.12, 0.1, 0.08, 0.07, 0.06), 0.2, 2.0, cap='#c98a4a')
	yield lambda: mushrooms('mushroom_giant', 3, (0.62, 0.3), 0.75, 1.7)
