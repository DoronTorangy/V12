"""The trees: pines, broad crowns, and bare ones; green, in autumn and under snow"""
from kit import *

GREEN, PINE, AUTUMN, AUTUMN_PINE, SNOWED = '#74c63c', '#46a348', '#ff8426', '#ff872a', '#4a9a7c'

# the firs of the deep woods: a dark, muted green
FIR, FIR_BARK = '#5f8f52', '#6b5342'

def bough(m, at, yaw, pitch, long, wide, tile=BOUGH, droop=0.32, fold=0.34, snow=0.0):
	"""A bough: a picture of one bent down to its tip and folded along its middle like a roof. `snow` how much of it is under snow"""
	r = random.Random(m.r.random())
	at, out, side = np.array(at, float), np.array((math.cos(yaw), math.sin(yaw), 0)), np.array((-math.sin(yaw), math.cos(yaw), 0))
	def on(s, w, more=0.0):
		p = at + out * long * s * math.cos(pitch) + side * w * wide / 2 + np.array((0, 0, long * (math.sin(pitch) * s - droop * s * s) - fold * abs(w) ** 1.3 * wide / 2 + more))
		# (a low one lies on the ground)
		p[2] = max(p[2], 0.03)
		return p
	rows, across = ((5, 3), (3, 3), (2, 3))[Model.level]
	grid = [on(s, w) for s in np.linspace(0, 1, rows) for w in np.linspace(-1, 1, across)]
	card(m, grid, across, tile, out * 0.75 + np.array((0, 0, 0.6)))
	if snow > 0:
		# thickest along the middle, nothing at its edges
		grid = [on(0.02 + 0.93 * s * (0.75 + 0.25 * snow), w * 0.96, long * (0.02 + 0.055 * (1 - abs(w)) * math.sin(math.pi * (0.12 + 0.8 * s)))) for s in np.linspace(0, 1, rows) for w in np.linspace(-1, 1, across)]
		card(m, grid, across, (0, 0, 1, 1), out * 0.5 + np.array((0, 0, 0.9)), 'snow')

def pine(name, seed, high=4.4, wide=1.55, tiers=8, lean=0.0, snow=0.0, ragged=1.0, thin=0.0, warm=False, shape=0.86, foot=0.25, **colours):
	"""A pine of boughs in tiers, each its own, hanging, dark in between"""
	m = Model(name, seed, pictures={'leaves': 'needles_autumn' if warm else 'needles'}, **colours)
	r = m.r
	bow = r.uniform(0, TAU)
	def middle(z):
		t = z / high
		return Vector((math.cos(bow) * lean * t * t * high + 0.04 * math.sin(t * 5 + seed), math.sin(bow) * lean * t * t * high + 0.04 * math.cos(t * 4), z))
	limb(m, [middle(high * t) for t in (0, 0.03, 0.08, 0.16, 0.3, 0.5, 0.75, 0.97)], [0.175 * s for s in (1.15, 1.05, 0.95, 0.88, 0.76, 0.55, 0.3, 0.08)], 10, flare=0.75, count=5, lobes=0.04)
	turn = r.uniform(0, TAU)
	for i in range(tiers):
		t = i / (tiers - 1)
		z = high * (foot + 0.09 + (0.8 - foot) * t ** 0.94)
		radius = wide * ((1 - t) ** shape * 0.88 + 0.17) * r.uniform(0.95, 1.05)
		boughs = round(8 - 2.6 * t)
		turn += math.pi / boughs + r.uniform(-0.12, 0.12)
		for k in range(boughs):
			gone, a, b, c, d = r.random() < thin, r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(0, 1), r.uniform(-1, 1)
			yaw = turn + TAU * k / boughs
			long = radius * (1.04 - 0.2 * ragged * c)
			broad_ = min(TAU * radius / boughs * 1.15, long * 0.92)
			# what is behind it, in the shade: a shorter one between two, a little lower
			if Model.level < 2: bough(m, middle(z - 0.1 * radius), yaw + math.pi / boughs, -0.12, radius * 0.8, broad_, BOUGH_SHADE, 0.42)
			else: r.random()
			if gone:
				r.random(); continue
			bough(m, middle(z + 0.07 * a * ragged), yaw + 0.13 * b * ragged, 0.16 - 0.2 * (1 - t) + 0.09 * d * ragged, long, broad_ * 1.05, BOUGH, 0.36, snow=snow)
	# the top: small ones close round it, hanging steeply, and its point
	for k in range(5):
		bough(m, middle(high * 0.955), turn + TAU * k / 5, -0.75, wide * 0.36, wide * 0.27, BOUGH, 0.3, 0.4, snow=snow * 0.9)
	for k in range(4):
		bough(m, middle(high * 1.0), turn + 0.5 + TAU * k / 4, -1.0, wide * 0.32, wide * 0.21, BOUGH, 0.2, 0.45, snow=snow * 0.9)
	for k in range(3):
		bough(m, middle(high * 1.05), turn + 0.2 + TAU * k / 3, -1.3, wide * 0.3, wide * 0.15, BOUGH, 0.0, 0.5, snow=snow * 0.9)
	return m.done(reach=wide * 0.6, dark=0.7, rise=0.2)

def fir(name, seed, high=5.0, wide=1.35, foot=0.2, whorls=14, boughs=5, thick=0.1, lean=0.02, shape=0.72, gaps=0.14, **colours):
	"""A fir of the deep woods: a tall trunk seen between its boughs, which stand apart, uneven, light coming through them"""
	m = Model(name, seed, pictures={'leaves': 'fir'}, **colours)
	r = m.r
	bow, bend = r.uniform(0, TAU), r.uniform(0, TAU)
	def middle(z):
		t = z / high
		return Vector((math.cos(bow) * lean * t * high + 0.03 * high * math.sin(t * 4 + bend) * t * (1 - t), math.sin(bow) * lean * t * high + 0.03 * high * math.cos(t * 5) * t * (1 - t), z))
	limb(m, [middle(high * t) for t in (0, 0.03, 0.09, 0.22, 0.4, 0.6, 0.8, 0.98)], [thick * s for s in (1.4, 1.12, 0.98, 0.88, 0.72, 0.52, 0.3, 0.07)], 9, flare=0.5, count=4, lobes=0.04)
	# dead stubs under the lowest boughs
	for k in range(4):
		a, t, long = r.uniform(0, TAU), foot * r.uniform(0.5, 1.0), wide * r.uniform(0.18, 0.34)
		at = middle(high * t)
		if Model.level < 2: limb(m, [at, at + Vector((math.cos(a) * long, math.sin(a) * long, -0.12 * long))], [thick * 0.2, 0], 4)
		else: r.random()
	turn = r.uniform(0, TAU)
	for i in range(whorls):
		t = i / (whorls - 1)
		radius = wide * ((1 - t) ** shape * 0.8 + 0.2) * (0.72 + 0.28 * min(1, t * 5))
		turn += 1.05 + r.uniform(-0.25, 0.25)
		count = boughs + (1 if i % 2 else 0) - (1 if t > 0.75 else 0)
		for k in range(count):
			gone, a, b, c, d, e = r.random() < gaps, r.uniform(-1, 1), r.uniform(-1, 1), r.random(), r.uniform(-1, 1), r.random()
			if gone:
				r.random(); r.random(); continue
			z = high * (foot + (0.94 - foot) * t ** 0.95 + 0.018 * a)
			yaw, long = turn + TAU * k / count + 0.3 * b, radius * (1.12 - 0.5 * c * c)
			# the low ones hang, the high ones reach up
			pitch = -0.28 + 0.62 * t + 0.14 * d
			at = middle(z)
			out = Vector((math.cos(yaw), math.sin(yaw), 0))
			if long > 0.5 and Model.level < 2: limb(m, [at, at + out * long * 0.3 * math.cos(pitch) + Vector((0, 0, long * (0.3 * math.sin(pitch) - 0.02))), at + out * long * 0.62 * math.cos(pitch) + Vector((0, 0, long * (0.62 * math.sin(pitch) - 0.1)))], [thick * 0.26 * (1.1 - 0.5 * t), thick * 0.17, 0], 4)
			else: r.random()
			bough(m, at + out * 0.04, yaw, pitch, long, long * (0.78 + 0.2 * e), BOUGH, 0.26, 0.5)
			# what hangs under it, in its shade: it is thick seen from the side too
			if Model.level < 2: bough(m, at + out * long * 0.12 - Vector((0, 0, 0.03 * high)), yaw + 0.35 * (1 if b > 0 else -1), pitch - 0.3, long * 0.78, long * 0.66, BOUGH_SHADE, 0.3, 0.7)
			else: r.random()
	# its top: a spire with small ones close to it
	for k in range(3): bough(m, middle(high * 0.93), turn + TAU * k / 3, -0.35, wide * 0.34, wide * 0.24, BOUGH, 0.2, 0.3)
	for k in range(3): bough(m, middle(high * 1.0), turn + 0.8 + TAU * k / 3, -1.1, wide * 0.24, wide * 0.13, BOUGH, 0.05, 0.4)
	return m.done(reach=wide * 0.6, dark=0.75, rise=0.25)

def core(m, at, size):
	"""The dark inside of a crown: leaves on leaves, so no light comes through"""
	mesh = bmesh.new()
	bmesh.ops.create_icosphere(mesh, subdivisions=1, radius=1)
	way = np.array([v.co[:] for v in mesh.verts])
	faces = np.array([[v.index for v in f.verts] for f in mesh.faces])
	mesh.free()
	u0, v0, wide, high = FULL
	uv = np.stack([u0 + wide * (0.5 + 0.49 * way[:, 0]), v0 + high * (0.5 - 0.35 * way[:, 2] - 0.14 * way[:, 1])], 1)
	m.add('leaves', way * size + at, faces, normals=unit(way + (0, 0, 0.3)), uv=uv)

def crown(m, at, size, middle, rows=((1.35, 3), (0.72, 6), (0.12, 7), (-0.45, 6)), others=(), big=1.12, thin=0.0):
	"""A ball of leaves: bunches laid round it, each over the one below. `middle` is the whole crown's, which it is lit as a part of"""
	r, at, size = m.r, np.array(at, float), np.array(size, float)
	core(m, at, size * 0.8)
	turn = r.uniform(0, TAU)
	for up, count in reversed(rows):
		turn += math.pi / count
		for k in range(count):
			a, b, c, d, roll = r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1), r.random(), r.uniform(-0.45, 0.45)
			if d < thin: continue
			yaw, lift = turn + TAU * k / count + 0.16 * a, up + 0.12 * b
			way = np.array((math.cos(yaw) * math.cos(lift), math.sin(yaw) * math.cos(lift), math.sin(lift)))
			root = at + way * size * 0.84
			# not where another ball of them covers it
			if any((((root - o) / s) ** 2).sum() < 0.5 for o, s in others): continue
			# from far off, every other one and bigger
			if Model.level == 2 and k % 2: continue
			away = unit(root - np.asarray(middle)) + way * 0.7 + (0, 0, 0.35)
			bunch(m, root, way + (0, 0, 0.18), size.mean() * big * (1.06 + 0.22 * c) * (1.4 if Model.level == 2 else 1), SHADE if up < -0.2 else (LIGHT_A, LIGHT_B)[k % 2], roll, soft=away)

def cap(m, at, size, reach=0.85):
	"""Snow on a ball of leaves: thick, its edge uneven"""
	r, at, size = random.Random(m.r.random()), np.array(at, float), np.array(size, float)
	around, lean = (18, 10, 6)[Model.level], r.uniform(0, TAU)
	edge = [reach * (0.98 + 0.13 * math.sin(j * TAU * 3 / around + lean) + r.uniform(-0.05, 0.05)) for j in range(around)]
	points, shades = [at + (0, 0, size[2] * 1.3)], [1.0]
	for step, puff, tone in ((0.5, 1.27, 1.0), (0.88, 1.2, 0.97), (1.0, 1.06, 0.84)):
		for j in range(around):
			a, off = TAU * j / around, edge[j] * step
			points.append(at + np.array((math.cos(a) * math.sin(off), math.sin(a) * math.sin(off), math.cos(off))) * size * puff); shades.append(tone)
	faces = [(0, 1 + j, 1 + (j + 1) % around) for j in range(around)]
	for row in range(2):
		for j in range(around):
			a, b = 1 + row * around + j, 1 + row * around + (j + 1) % around
			faces += [(a, a + around, b + around), (a, b + around, b)]
	m.add('snow', points, faces, shades, light=0.4, two_sided=True)

def broad(name, seed, high=4.4, wide=1.6, clumps=6, warm=False, thin=0.0, lean=0.05, slim=1.0, **colours):
	"""A broad tree: a stout trunk that forks, a ball of leaves on each limb"""
	m = Model(name, seed, pictures={'leaves': 'leaves_autumn' if warm else 'leaves'}, **colours)
	r = m.r
	fork = high * 0.4
	way = r.uniform(0, TAU)
	trunk = [Vector((math.cos(way) * lean * high * s, math.sin(way) * lean * high * s, z * fork)) for s, z in ((0, 0), (0.05, 0.08), (0.2, 0.22), (0.7, 0.46), (1.0, 0.75), (0.8, 1.05))]
	limb(m, trunk + [trunk[-1] + Vector((0, 0, high * 0.2))], [0.25, 0.22, 0.19, 0.17, 0.165, 0.19, 0.05], 10, flare=0.85, count=5, lobes=0.05, twist=0.12)
	top = trunk[-1]
	turn = r.uniform(0, TAU)
	balls = []
	for k in range(clumps):
		yaw = turn + TAU * k / clumps + r.uniform(-0.2, 0.2)
		low = k % 2
		out = wide * (0.56 if low else 0.44) * r.uniform(0.92, 1.12) * slim
		at = np.array((top.x + math.cos(yaw) * out, top.y + math.sin(yaw) * out, high * (0.55 if low else 0.68) + r.uniform(-0.14, 0.14)))
		size = wide * r.uniform(0.4, 0.53)
		limb(m, [top - Vector((0, 0, 0.2)), top.lerp(Vector(at), 0.5) + Vector((0, 0, -0.12)), at], [0.1, 0.075, 0.045], 6)
		balls.append((at, np.array((size, size, size * 0.78))))
	balls.append((np.array((top.x * 0.8, top.y * 0.8, high * 0.84)), np.array((wide * 0.56 * slim ** 0.5, wide * 0.56 * slim ** 0.5, high * 0.15))))
	for at, size in balls:
		crown(m, at, size, (top.x, top.y, high * 0.5), others=[(o, s) for o, s in balls if o is not at], thin=thin)
	return m.done(reach=wide * 0.5, dark=0.75, rise=0.24)

def bare(name, seed, high=4.4, limbs=8, lean=0.1, spread=0.8, lift=0.1, bend=0.24, thick=0.2, first=0.34, snapped=False, twin=False, snow=False, **colours):
	"""A tree with no leaves: crooked limbs, each with its twigs"""
	m = Model(name, seed, **colours)
	r = m.r
	caps = []
	def twig(start, way, long, radius, depth):
		steps = (5, 4, 3)[depth]
		path = wander(r, start, way, long, steps, bend * (1.25 if depth else 1), lift)
		sides = (6, 5, 3)[depth]
		# (the thinnest are not seen from far)
		if depth + Model.level < 4: limb(m, path, [radius * (1 - 0.78 * i / steps) for i in range(steps)] + [0], sides, shade=(1, 0.98, 0.94)[depth])
		else: r.random()
		if depth == 2: return
		if snow and depth == 0: caps.append((path, radius))
		for k in range((5, 4)[depth]):
			t = 0.3 + 0.62 * (k + r.uniform(0.1, 0.9)) / (5, 4)[depth]
			i = min(int(t * steps), steps - 1)
			on = (path[i + 1] - path[i]).normalized()
			off = on.orthogonal().normalized()
			off.rotate(Matrix.Rotation(k * 2.4 + r.uniform(-0.5, 0.5), 3, on))
			twig(along(path, t), on * 0.75 + off * 0.8 + Vector((0, 0, 0.12)), long * (0.56 - 0.26 * t) * r.uniform(0.8, 1.25), radius * (1 - 0.78 * t) * 0.62, depth + 1)
	def trunk(yaw, tilt, tall, size, count):
		way = Vector((math.cos(yaw) * tilt, math.sin(yaw) * tilt, 1)).normalized()
		path = [Vector((0, 0, 0)), way * tall * 0.03, way * tall * 0.09] + wander(r, way * tall * 0.2, way, tall * 0.8, 6, bend * 0.65, 0.08)
		radii = [size * s for s in (1.3, 1.1, 0.95, 0.85, 0.74, 0.62, 0.5, 0.38, 0.24)] + [0]
		if snapped:
			path, radii = path[:7], radii[:7]
			limb(m, path, radii, 10, flare=0.8, count=5, lobes=0.06, twist=0.16, point=False)
			splinter(m, path[-1], (path[-1] - path[-2]).normalized(), radii[-1], 0.5)
		else:
			limb(m, path, radii[:len(path) - 1] + [0], 10, flare=0.8, count=5, lobes=0.06, twist=0.16)
		turn = r.uniform(0, TAU)
		for k in range(count):
			t = first + (0.92 - first) * (k + r.uniform(0, 0.5)) / count
			a = turn + k * 2.39996
			at = min(t * (0.95 if snapped else 1), 0.95)
			twig(along(path, at), Vector((math.cos(a), math.sin(a), spread * (0.35 + t))), tall * 0.46 * (1.12 - 0.72 * t) * r.uniform(0.85, 1.15), size * 0.56 * (1.12 - 0.75 * t), 0)
	yaw = r.uniform(0, TAU)
	trunk(yaw, lean, high, thick, limbs)
	if twin: trunk(yaw + math.pi, lean * 1.5, high * 0.78, thick * 0.8, limbs - 2)
	for path, radius in caps: rest(m, path, radius)
	return m.done(reach=0.5, dark=0.7, rise=0.24)

def rest(m, path, radius):
	"""Snow lying along a limb"""
	points, shades, n = [], [], len(path) - 1
	for i, p in enumerate(path[:-1]):
		on = (path[i + 1] - p).normalized()
		side = Vector((on.y, -on.x, 0)); side = side.normalized() if side.length > 0.1 else Vector((1, 0, 0))
		size = radius * (1 - 0.7 * i / n) * (0.6 if i == 0 else 1.25)
		for a, b, tone in ((-0.95, 0.35, 0.82), (-0.5, 1.45, 1), (0.5, 1.45, 1), (0.95, 0.35, 0.82)):
			points.append(tuple(p + side * a * size + Vector((0, 0, b * size)))); shades.append(tone)
	faces = [f for i in range(n - 1) for j in range(3) for f in ((i * 4 + j, i * 4 + j + 1, i * 4 + j + 5), (i * 4 + j, i * 4 + j + 5, i * 4 + j + 4))]
	m.add('snow', points, faces, shades, light=0.4, two_sided=True)

def splinter(m, at, way, radius, long, count=7, material='wood'):
	"""Where wood snapped: long teeth of it, uneven"""
	r, way, at = m.r, Vector(way).normalized(), Vector(at)
	side = way.orthogonal().normalized(); other = way.cross(side)
	points, shades = [tuple(at + way * long * 0.12)], [0.7]
	for j in range(count * 2):
		a = TAU * j / (count * 2)
		tip = j % 2
		points.append(tuple(at + (side * math.cos(a) + other * math.sin(a)) * radius * (0.72 if tip else 1.0) + way * (long * r.uniform(0.35, 1.0) if tip else -0.03)))
		shades.append(1.0 if tip else 0.75)
	n = count * 2
	m.add(material, points, [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)], shades, two_sided=True)

def trees():
	yield lambda: pine('pine_1', 1, leaves=PINE)
	yield lambda: pine('pine_2', 2, high=5.1, wide=1.45, tiers=8, lean=0.03, leaves=PINE)
	yield lambda: pine('pine_3', 3, high=3.7, wide=1.5, tiers=6, ragged=1.3, leaves=PINE)
	yield lambda: pine('pine_4', 4, high=4.7, wide=1.12, tiers=8, lean=0.05, shape=0.75, leaves=PINE)
	yield lambda: fir('fir_1', 1, foot=0.24, leaves=FIR, bark=FIR_BARK)
	yield lambda: fir('fir_2', 2, wide=1.3, foot=0.29, whorls=12, lean=0.045, gaps=0.22, leaves=FIR, bark=FIR_BARK)
	yield lambda: fir('fir_3', 3, high=4.2, wide=1.42, foot=0.14, whorls=12, boughs=5, thick=0.095, leaves=FIR, bark=FIR_BARK)
	yield lambda: fir('fir_4', 4, high=3.2, wide=1.4, foot=0.09, whorls=9, boughs=5, thick=0.075, shape=0.9, gaps=0.06, leaves=FIR, bark=FIR_BARK)
	yield lambda: pine('pine_autumn_1', 5, high=4.4, wide=1.5, warm=True, leaves=AUTUMN_PINE)
	yield lambda: pine('pine_autumn_2', 6, high=5.0, wide=1.4, tiers=8, warm=True, lean=0.04, thin=0.08, leaves=AUTUMN_PINE)
	yield lambda: pine('pine_autumn_3', 7, high=3.7, wide=1.45, tiers=6, warm=True, ragged=1.3, thin=0.1, leaves=AUTUMN_PINE)
	yield lambda: pine('pine_snowy_1', 8, snow=0.8, leaves=SNOWED)
	yield lambda: pine('pine_snowy_2', 9, high=5.1, wide=1.45, tiers=8, lean=0.03, snow=0.76, leaves=SNOWED)
	yield lambda: pine('pine_snowy_3', 10, high=3.6, wide=1.5, tiers=6, ragged=1.2, snow=0.84, leaves=SNOWED)
	yield lambda: broad('oak_1', 1, leaves=GREEN)
	yield lambda: broad('oak_2', 2, high=4.8, wide=1.6, clumps=7, leaves=GREEN)
	yield lambda: broad('oak_3', 3, high=3.6, wide=1.6, clumps=6, lean=0.09, leaves=GREEN)
	yield lambda: broad('oak_4', 4, high=4.7, wide=1.25, clumps=6, slim=0.72, leaves=GREEN)
	yield lambda: broad('oak_autumn_1', 5, warm=True, leaves=AUTUMN)
	yield lambda: broad('oak_autumn_2', 6, high=4.8, wide=1.6, clumps=7, warm=True, thin=0.08, leaves=AUTUMN)
	yield lambda: broad('oak_autumn_3', 7, high=3.7, wide=1.55, lean=0.09, warm=True, thin=0.12, leaves=AUTUMN)
	yield lambda: bare('bare_tree_1', 1, bark='#9c8068')
	yield lambda: bare('bare_tree_2', 2, high=4.9, twin=True, limbs=7, lean=0.18, bark='#9c8068')
	yield lambda: bare('bare_tree_3', 3, high=4.6, limbs=10, lift=-0.13, spread=0.25, first=0.3, bend=0.2, bark='#93795f')
	yield lambda: bare('bare_tree_4', 4, high=4.8, limbs=6, snapped=True, thick=0.25, spread=0.6, first=0.35, bark='#9c8068')
	yield lambda: bare('bare_tree_snowy_1', 5, snow=True, bark='#8d7869')
	yield lambda: bare('bare_tree_snowy_2', 6, high=4.8, snow=True, limbs=8, lean=0.16, bark='#8d7869')
