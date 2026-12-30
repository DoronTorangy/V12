"""
The Windhollow's buildings: a camp of herders who own nothing they cannot carry. Hide and canvas pulled tight over leaning poles, wheels, rope,
feathers, horn and bone. Three things hold for all of them:

- nothing touches the ground by more than a leg, a peg or a wheel: daylight is seen under every floor and through every wall;
- cloth hangs from something: a panel's corners lie at a pole's tip and are lashed to it, it sags between them, and its middle moves in the wind;
- every rope is tight and ends at a peg or a pole.

The wind blows from the west: whatever streams, streams to +X.

`Camp` holds what they all are made with: their stuffs, and the poles, ropes, roofs, wheels, flags and horns, each a method that puts it and
remembers how it moves. `camp.live(4)` makes `Idle_A` (and `Work`) of all that was put.
"""
from kit import *
from brush import far
from mathutils import Vector

buildings = {}
building = maker_of(buildings)

GOLD, CREAM, RUST, SKY, STORM, COPPER = '#dc9a34', '#efdfbf', '#b04a2c', '#3f9fc4', '#66758a', '#c9814a'
TIMBER, DARK, ROPE, HORN, INDIGO = '#8a5232', '#4d2f2a', '#cfae74', '#d8c39c', '#3f4a78'
# (the client gives a texel the owner's colour by how light it is against all that is painted so: pale hems keep the cloth itself deep)
PALE_OWNER, DEEP_OWNER, MID_OWNER = '#f4f4f4', '#666666', '#9e9e9e'


# ---------------------------------------------------------------- lines and places

def spot(*place):
	return np.array(place, 'f8')


def between(a, b, share):
	return np.asarray(a, 'f8') * (1 - share) + np.asarray(b, 'f8') * share


def on_ring(degrees, radius, height=0.0, middle=(0, 0)):
	a = math.radians(degrees)
	return spot(middle[0] + math.cos(a) * radius, middle[1] + math.sin(a) * radius, height)


def slack(a, b, sag, many=9):
	"""A line hung between two points"""
	return [between(a, b, t) - spot(0, 0, sag * 4 * t * (1 - t)) for t in np.linspace(0, 1, many)]


def hill(x):
	"""0 at both ends of 0 to 1, 1 in the middle"""
	return 4 * x * (1 - x)


# ---------------------------------------------------------------- cloth

def hemmed(shape, sides='b'):
	"""A sheet whose `own` y says how far it is to the nearest of its hems (`sides`: of l, r, t, b), for `canvas` to paint borders by"""
	own = shape.own.copy()
	wide, tall = np.abs(own[:, 0]).max(), own[:, 2].max()
	to = {'l': own[:, 0] + wide, 'r': wide - own[:, 0], 't': own[:, 2], 'b': tall - own[:, 2]}
	own[:, 1] = np.min([to[side] for side in sides], axis=0) if sides else 9.0
	return Shape(shape.points, shape.faces, own, shape.flat, shape.crease)


@stuff
def canvas(t, colour=GOLD, border=None, mark=None, seam=0.55, patches=0.25, patch=None, sign=None, wide=0.24, bleached=0.5, hair=0.0, stripe=None):
	"""
	Their cloth and hide: panels sewn together every `seam` metres, mended with patches, its hem worked in a `border` colour with diamonds of
	`mark`. `sign`: (colour, x, z, size) the curling horns of the herds sewn on
	"""
	colour = rgb(colour)
	x, hem, z = t.x, t.y, t.z
	folds = t.clouds((0.10, 9.0, 1.1), 1, 2)
	cloud = t.clouds((0.5, 9.0, 0.6), 2, 3)
	t.lay(colour)
	if stripe is not None:
		t.lay(stripe, span(np.abs(np.mod(x / seam, 1) - 0.5), 0.27, 0.27 + 0.02))
	t.lay((1 + (t.part[:, None] - 0.5) * 0.14).astype('f4'), 1, 'times')
	t.lay(darker(colour, 0.60), span(folds, 0.50, 0.85) * 0.5)
	t.lay(lighter(colour, 1.22), span(1 - folds, 0.52, 0.85) * 0.5)
	t.lay(darker(colour, 0.72), span(cloud, 0.55, 0.8) * 0.45)
	t.lay(lighter(colour, 1.35), span(1 - cloud, 0.55, 0.85) * bleached * 0.7)
	t.raise_((folds - 0.5) * 0.020)
	if hair:
		tuft = t.clouds((0.025, 9.0, 0.15), 6, 2)
		t.lay(darker(colour, 0.5), span(tuft, 0.55, 0.8) * hair)
		t.lay(lighter(colour, 1.4), span(1 - tuft, 0.58, 0.8) * hair * 0.6)
		t.raise_((tuft - 0.5) * 0.014 * hair)
	else:
		thread = np.sin(x * 300) * np.sin(z * 300)
		t.lay((1 + thread * 0.05)[:, None], 1, 'times')
	if patches:
		_patched(t, patch if patch is not None else lighter(colour, 1.25), patches)
	_seams(t, colour, seam)
	if sign is not None:
		_signed(t, *sign)
	if border is not None:
		_bordered(t, rgb(border), rgb(mark) if mark is not None else lighter(border, 1.6), wide)
	# (the rolled edge itself, sewn over with cord)
	roll = 1 - span(hem, 0.012, 0.030)
	t.lay(darker(colour, 0.45), (1 - span(np.abs(hem - 0.036), 0.004, 0.012)) * 0.8)
	t.lay(lighter(colour, 1.3), roll * 0.6)
	t.raise_(0.012 * roll)
	t.lay(darker(colour, 0.42), t.hollow * 0.55)
	t.weathered('#6b5236', 0.30, foot=0.5)
	t.crisp[:] = 0.4


def _seams(t, colour, every):
	"""Two panels meet: a raised fold, its shadow, and the cord that crosses it"""
	off = (np.mod(t.x / every + 0.5, 1) - 0.5) * every
	near = 1 - span(np.abs(off), 0.010, 0.022)
	cord = near * (np.mod(t.z / 0.07 + off * 9, 1) < 0.42)
	t.lay(darker(colour, 0.42), (1 - span(np.abs(off - 0.020), 0.006, 0.016)) * 0.75)
	t.lay(lighter(colour, 1.15), near * 0.5)
	t.lay('#fff0cf', cord * 0.75)
	t.raise_(0.012 * near + 0.006 * cord)


def _patched(t, colour, much):
	"""Squares of another cloth, no two alike, sewn round with big stitches"""
	size = 0.62
	column, row = np.floor(t.x / size + 20), np.floor(t.z / size)
	seed = np.sin(column * 12.99 + row * 78.23 + np.floor(t.part * 97) * 3.7) * 43758.5
	own = (seed - np.floor(seed)).astype('f4')
	other = np.mod(own * 7.31, 1)
	u, v = np.mod(t.x / size + 20, 1) - 0.5, np.mod(t.z / size, 1) - 0.5
	turn = (own - 0.5) * 0.7
	p, q = u * np.cos(turn) - v * np.sin(turn), u * np.sin(turn) + v * np.cos(turn)
	inside = np.minimum(0.17 + 0.16 * own - np.abs(p), 0.17 + 0.16 * other - np.abs(q)) * size
	here = (np.mod(own * 13.7, 1) < much) & (t.y > 0.34)
	on = span(inside, -0.004, 0.006) * here
	tone = rgb(colour) * (0.8 + 0.4 * other[:, None])
	t.lay(np.clip(tone, 0, 1), on * 0.92)
	rim = np.exp(-(inside / 0.010) ** 2) * here
	stitch = (np.abs(inside - 0.022) < 0.009) & (np.mod((p + q) * size / 0.045, 1) < 0.5) & here
	t.lay(darker(colour, 0.42), rim * 0.8)
	t.lay('#fff2d6', stitch * 0.8)
	t.raise_(0.010 * on)


def _bordered(t, colour, mark, wide):
	"""A band along the hem: diamonds between two cords"""
	hem = t.y
	where = span(hem, 0.045, 0.055) * (1 - span(hem, wide, wide + 0.012))
	t.lay(colour, where * 0.95)
	middle, half = (0.05 + wide) / 2, (wide - 0.05) / 2
	# (how far along the hem: across a top hem that is x, and elsewhere what is not the way to it)
	top = np.abs(t.z - hem) < 0.004
	along = np.mod(np.where(top, t.x, np.abs(t.x) + t.z + hem) / (half * 2.1), 1) - 0.5
	diamond = np.abs(along) * 2 + np.abs(hem - middle) / half
	t.lay(mark, (1 - span(diamond, 0.70, 0.78)) * where)
	t.lay(colour, (1 - span(diamond, 0.36, 0.44)) * where)
	for line in (0.062, wide - 0.006):
		cord = 1 - span(np.abs(hem - line), 0.008, 0.016)
		t.lay(CREAM if colour.max() - colour.min() > 0.05 else mark, cord * 0.9)
		t.raise_(0.008 * cord)


def _signed(t, colour, x, z, size):
	"""A pair of curling horns under a disc"""
	for side in (-1, 1):
		turns = np.linspace(0, 1, 26)
		angle = math.pi * (1.0 - 2.1 * turns)
		reach = size * 0.5 * (1 - 0.62 * turns)
		line = np.stack([x + side * (size * 0.56 + np.cos(angle) * reach), z - size * 0.1 - np.sin(angle) * reach], -1)
		line = np.concatenate([[(x + side * size * 0.05, z + size * 0.62)], line])
		away, along = far(t.x, t.z, line)
		wide = size * 0.105 * (1 - 0.6 * along)
		on = 1 - span(away - wide, -0.004, 0.008)
		t.lay(colour, on * 0.95)
		t.lay(darker(colour, 0.5), np.exp(-((away - wide - 0.006) / 0.008) ** 2) * 0.6)
		t.raise_(0.010 * on)
	disc = np.hypot(t.x - x, t.z - z + size * 0.75)
	t.lay(colour, 1 - span(disc, size * 0.13, size * 0.13 + 0.01))


@stuff
def horn_paint(t, colour=HORN, rings=0.11):
	"""A ram's horn: ridge after ridge along it, darker to the tip"""
	share = t.z / max(float(t.z.max()), 1e-3)
	ridge = np.abs(np.mod(t.z / rings + (t.clouds(0.2, 1, 2) - 0.5) * 0.35, 1) - 0.5) * 2
	t.lay(colour)
	t.lay('#8a6242', span(ridge, 0.62, 0.98) * 0.85)
	t.lay(lighter(colour, 1.3), span(1 - ridge, 0.45, 0.9) * 0.6)
	t.lay('#5d4238', span(share, 0.72, 1.0) * 0.75)
	t.raise_((1 - ridge ** 2) * 0.020)
	t.lay(darker(colour, 0.5), t.hollow * 0.6)
	t.worn('#fff3d8', 0.4)


@stuff
def banded(t, colour='#a5532f', bands=(), wide=0.10):
	"""A pole with rings painted round it: (metres from its foot, colour) each"""
	wood(colour, worn=0.7, along='z')(t)
	for high, paint in bands:
		on = 1 - span(np.abs(t.z - high + (t.clouds(0.1, 8, 1) - 0.5) * 0.02), wide / 2, wide / 2 + 0.008)
		t.lay(paint, on * (1 - 0.6 * span(t.clouds(0.05, 9, 2), 0.62, 0.75)))


@stuff
def skull_paint(t):
	"""Old bone, painted for luck: lines down the brow, a band over the nose"""
	bone('#eadfc6')(t)
	front = np.clip(-t.out[:, 1] * 2, 0, 1)
	side = np.abs(t.at[:, 0] - np.median(t.at[:, 0]))
	middle = 1 - span(np.abs(side - 0.045), 0.012, 0.020)
	t.lay(RUST, middle * front * span(t.z, 0.10, 0.14) * 0.9)
	for along, colour in ((0.62, SKY), (0.70, RUST), (0.78, SKY)):
		t.lay(colour, (1 - span(np.abs(t.z / max(float(t.z.max()), 1e-3) - along), 0.022, 0.030)) * front * 0.9)


@stuff
def fleece(t, colour='#ffe6ba'):
	"""Curls of wool"""
	near, _, which = t.cells(0.09)
	t.lay(colour)
	t.lay(darker(colour, 0.62), span(near, 0.35, 0.85) * 0.8)
	t.lay(lighter(colour, 1.2), span(1 - near, 0.55, 0.95) * 0.6)
	t.lay(darker(colour, 0.8), which * 0.3)
	t.raise_(0.030 * (1 - near))
	t.lay(darker(colour, 0.45), t.hollow * 0.6)


class Soft:
	"""What some joints pull along with them, each most where its own share says; the rest stays with `base`. `on` of a part"""
	def __init__(self, shares, base='root'):
		self.shares, self.base = shares, base

	def __call__(self, points):
		out = {joint: share(points) for joint, share in self.shares.items()}
		out[self.base] = np.clip(1 - sum(out.values()), 0, 1)
		return out


def bulge(middle, reach):
	"""All of it at a place, less and less to nothing `reach` away"""
	def share(points):
		away = np.linalg.norm(points - middle, axis=1) / reach
		return np.clip(1 - away ** 2, 0, 1) ** 1.5
	return share


# ---------------------------------------------------------------- the camp's kit

class Camp:
	def __init__(self, b):
		self.b = b
		self.moving, self.working = [], []
		self.names = {}
		# (the joint in the middle of every cloth, and how far that falls when its ropes are let go)
		self.cloths = {}
		# (poles have their grain along their z, planks along their x)
		self.timber = wood(TIMBER, worn=0.7, along='z')
		self.red = wood('#a5532f', worn=0.7, along='z')
		self.dark = wood(DARK, worn=0.5, along='z')
		self.planks = wood('#a07a55', worn=0.7)
		self.cord = rope_paint(ROPE)
		self.copper = metal(COPPER, dark='#4f8f7c', rust=0.25, shine=True)
		self.horn = horn_paint()
		self.bone = bone('#eadfc6')
		self.gold = canvas(GOLD, RUST, CREAM, patch='#c77f2c')
		self.cream = canvas(CREAM, SKY, CREAM, patch='#d9b780')
		self.rust = canvas(RUST, INDIGO, GOLD, patch='#cf6a3c')
		self.sky = canvas(SKY, CREAM, RUST, patch='#2f7fa8')
		self.storm = canvas(STORM, INDIGO, CREAM, patch='#8595a8')
		self.owned = canvas(MID_OWNER, PALE_OWNER, DEEP_OWNER, patch='#7c7c7c', patches=0.15, bleached=0.2)
		self.hide = leather('#a8683a', hair=0.4)
		self.fleece = fleece()
		self.lamp = glass('#ffc56a', light_='#ffdc8a', lit=1.0)

	def named(self, what):
		"""A name of its own for one more joint of a kind"""
		self.names[what] = self.names.get(what, 0) + 1
		return '%s%d' % (what, self.names[what])

	def moves(self, pose, working=None):
		"""How something moves in `Idle_A`, and in `Work` where that is otherwise"""
		self.moving.append(pose)
		self.working.append(working or pose)

	def live(self, seconds=4, work=None):
		"""`Idle_A`, and with `work` (seconds) `Work`, of all that was put"""
		for name, length, poses in (('Idle_A', seconds, self.moving), ('Work', work, self.working)):
			if length:
				self.b.clip(name, length, lambda t, poses=poses: {joint: how for pose in poses for joint, how in pose(t).items()})

	# ---- poles and ropes
	def pole(self, foot, tip, thick=0.075, made_of=None, on='root', bend=0.03, ends='copper', sides=6, seed=0):
		"""A leaning pole, thinner to its tip, never quite straight. `ends`: what sits on its tip: `copper`, `horn` or nothing"""
		foot, tip = np.asarray(foot, 'f8'), np.asarray(tip, 'f8')
		way = tip - foot
		long = np.linalg.norm(way)
		side = unit(np.cross(way, (0.3, 1, 0.2)))
		random = np.random.RandomState(seed + int(abs(foot[0] * 97 + foot[1] * 31) * 10) % 999)
		off = side * long * bend * random.choice((-1, 1))
		line = [foot, between(foot, tip, 0.35) + off, between(foot, tip, 0.7) + off * 0.6, tip]
		self.b.put(tube(line, [thick * 1.15, thick, thick * 0.72], sides, 2, crease=66), made_of or self.timber, on=on)
		if ends == 'copper':
			cap = lathe([(thick * 0.95, -0.10), (thick * 1.05, 0), (thick * 1.35, 0.05), (0, 0.26)], 6)
			self.b.put(cap.aimed(way).to(tip), self.copper, on=on)
		if ends == 'horn':
			self.b.put(tube([(0, 0, -0.05), (0.02, 0, 0.16), (0.12, 0, 0.34)], [thick, thick * 0.7, 0.008], 6, 3).aimed(way).to(tip), self.horn, on=on)
		return tip

	def lashing(self, place, way, thick=0.10, long=0.16, on='root'):
		"""Rope wound round a pole"""
		step = unit(np.asarray(way, 'f8')) * long / 2
		self.b.put(tube([place - step, place, place + step], [thick * 0.9, thick * 1.08, thick * 0.9], 8, 1), self.cord, on=on, fine=0.7)

	def rope(self, a, b, sag=0.03, thick=0.024, on='root', many=5):
		self.b.put(tube(slack(a, b, sag, many), thick, 5, 0), self.cord, on=on, fine=0.6)

	def guy(self, high, low, thick=0.024):
		"""A tight rope from a pole down to a peg driven in against it"""
		high, low = np.asarray(high, 'f8'), np.asarray(low, 'f8')
		back = unit((low - high) * (1, 1, 0))
		self.rope(high, low + (0, 0, 0.17), 0.02, thick, many=4)
		peg = tube([(0, 0, -0.10), (0, 0, 0.30)], [0.03, 0.05], 6, 0)
		self.b.put(peg.aimed(back * 0.55 + UP).to(low), self.red, fine=0.6)
		# (the toggle it is pulled tight with)
		self.b.put(box(0.05, 0.05, 0.16, 0.012).moved(z=-0.08).aimed(high - low).to(between(low, high, 0.24) + (0, 0, 0.12)), self.bone, fine=0.6)

	# ---- cloth
	def panel(self, place, across, down, made_of, thick=0.03, hems='b', team=False, breath=0.06, base='root', phase=None, fine=1.0, reach=0.46, crease=60):
		"""A cloth where `place(u, v)` puts it; its middle goes out and in by `breath` as the wind presses on it"""
		form = hemmed(sheet(place, across, down, thick, crease), hems)
		on = base
		if breath:
			u, v = np.array([[0.5]]), np.array([[0.55]])
			middle = np.asarray(place(u, v))[0, 0]
			right = np.asarray(place(u + 0.05, v))[0, 0] - middle
			lower = np.asarray(place(u, v + 0.05))[0, 0] - middle
			out = unit(np.cross(lower, right))
			corners = [np.asarray(place(np.array([[p]]), np.array([[q]])))[0, 0] for p, q in ((0.5, 0), (0.5, 1), (0, 0.55), (1, 0.55))]
			joint = self.b.joint(self.named('cloth'), middle, base)
			self.cloths[joint] = min(0.5, middle[2] * 0.22)
			near = min(np.linalg.norm(corner - middle) for corner in corners)
			on = Soft({joint: bulge(middle, near * reach * 2)}, base)
			phase = np.random.RandomState(len(self.moving)).rand() if phase is None else phase
			self.moves(lambda t: {joint: dict(move=tuple(out * breath * (wave(t, 1, phase) + 0.4 * wave(t, 3, phase * 2))))})
		self.b.put(form, made_of, on=on, team=team, fine=fine)
		return form

	def sail(self, corners, made_of, sag=0.18, pull=0.10, across=8, down=6, way=(0, 0, -1), ripple=0.02, **more):
		"""A cloth held by its four corners (upper left, upper right, lower right, lower left, seen from its face), its edges drawn in between them"""
		a, b, c, d = (np.asarray(corner, 'f8') for corner in corners)
		middle = (a + b + c + d) / 4
		way = np.asarray(way, 'f8')

		def place(u, v):
			u, v = u[..., None], v[..., None]
			spots = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
			edge = hill(u) * (2 * v - 1) ** 4 + hill(v) * (2 * u - 1) ** 4
			spots = spots + (middle - spots) * pull * edge * 1.4
			# (folds run from a corner to the corner across from it)
			folds = np.sin((u + v) * 13) * np.abs(u - v) + np.sin((u - v) * 13) * np.abs(u + v - 1)
			return spots + way * (sag * hill(u) * hill(v) + ripple * folds)
		return self.panel(place, across, down, made_of, hems='lrtb', **more)

	def roof(self, top, eaves, made_of, dip=0.10, belly=0.05, scallop=0.22, across=6, down=7, collar=0.14, team=(), closed=True, low=0.0, **more):
		"""
		A pointed roof from round `top` to each of `eaves` (counter-clockwise from above), a panel between every two of them. `dip`: how hollow
		it falls, `belly`: how much more so between its ribs; `scallop`: how far its edge is drawn in between two eaves; `made_of`: one stuff or
		several in turn; `team`: which panels are the owner's. Gives the line of each edge, for what hangs from it
		"""
		top = np.asarray(top, 'f8')
		eaves = [np.asarray(eave, 'f8') for eave in eaves]
		stuffs = made_of if isinstance(made_of, (list, tuple)) else [made_of]
		edges = []
		for i in range(len(eaves) if closed else len(eaves) - 1):
			a, b = eaves[i], eaves[(i + 1) % len(eaves)]
			from_a, from_b = (top + unit((eave - top) * (1, 1, 0)) * collar for eave in (a, b))
			inward = unit((top - (a + b) / 2) * (1, 1, 0))

			def edge(u, a=a, b=b, inward=inward):
				u = np.asarray(u)[..., None]
				return a * (1 - u) + b * u + (inward + UP * 0.3) * scallop * hill(u)

			def place(u, v, a=from_a, b=from_b, edge=edge, inward=inward):
				v = low + v * (1 - low)
				above = a * (1 - u[..., None]) + b * u[..., None]
				under = edge(u)
				long = np.linalg.norm(under - above, axis=-1, keepdims=True)
				v = v[..., None]
				hollow = hill(v) * (1.25 - 0.5 * v)
				drop = hollow * (dip + belly * hill(u[..., None])) * long
				return above * (1 - v) + under * v + (inward * 0.45 - UP * 0.8) * drop
			owned = i in team
			self.panel(place, across, down, self.owned if owned else stuffs[i % len(stuffs)], team=owned, **more)
			edges.append(edge)
		return edges

	def wall(self, edge, foot_a, foot_b, made_of, gap=0.12, across=6, down=6, team=False, up=0.0, **more):
		"""A hide or a rug hung from a roof's edge down to a hand above the floor. `up`: the share of it that is rolled up and tied"""
		foot_a, foot_b = np.asarray(foot_a, 'f8'), np.asarray(foot_b, 'f8')
		middle = (foot_a + foot_b) / 2
		inward = unit((np.array((0, 0.1, 0)) - middle) * (1, 1, 0))

		def place(u, v):
			high = edge(0.04 + 0.92 * u) + inward * 0.05 - UP * 0.03
			low = foot_a * (1 - u[..., None]) + foot_b * u[..., None] + UP * gap
			spots = high + (low - high) * (v * (1 - up))[..., None]
			waves = np.sin(u * 15 + 1) * 0.035 * (0.3 + 0.7 * v) + 0.10 * hill(v) * hill(u)
			return spots - inward * waves[..., None]
		self.panel(place, across, down, made_of, thick=0.028, hems='lrb', team=team, **more)
		if up:
			a, b, c = (place(np.array([[u]]), np.array([[1.0]]))[0, 0] for u in (0.0, 0.5, 1.0))
			self.b.put(tube([a, b, c], 0.085, 8, 3), made_of, team=team)
			for share in (0.22, 0.78):
				spot_ = place(np.array([[share]]), np.array([[1.0]]))[0, 0]
				self.b.put(ring(0.10, 0.018, 9, 4).turned(z=90).aimed(UP, inward).to(spot_), self.cord, fine=0.6)

	def rug(self, line, wide, made_of, across=4, team=False, on='root'):
		"""A carpet laid along a line of places (its long middle), whatever they go over"""
		line = curve(line, 3) if len(line) > 2 else np.array([between(line[0], line[1], share) for share in np.linspace(0, 1, 7)])
		along = unit(np.gradient(line, axis=0))
		side = unit(np.cross(UP, along))

		def place(u, v):
			row = np.round(v * (len(line) - 1)).astype(int)
			return line[row] + side[row] * ((u - 0.5) * wide)[..., None] + UP * (0.010 * np.sin(u * 9 + v * 11))[..., None]
		self.b.put(hemmed(sheet(place, across, len(line) - 1, 0.03, 60), 'lrtb'), made_of, team=team, on=on)

	def valance(self, edge, made_of, deep=0.32, teeth=3, across=None, team=False, base='root', shape='round', **more):
		"""A strip hanging from an edge, cut into tongues, swinging"""
		across = across or teeth * 3 + 1
		a, b = (edge(np.array(end)) for end in (0.0, 1.0))
		along = unit(b - a)
		out = unit(np.cross(along, UP))
		middle = edge(np.array(0.5))
		joint = self.b.joint(self.named('valance'), middle, base)

		def place(u, v):
			tooth = np.abs(np.sin(u * teeth * math.pi)) if shape == 'round' else 1 - np.abs(np.mod(u * teeth, 1) * 2 - 1)
			length = deep * (0.55 + 0.45 * tooth ** 0.7)
			swell = np.sin(u * teeth * 2 * math.pi) * 0.025 * v + 0.02 + 0.05 * v
			return edge(u) + out * swell[..., None] - UP * (v * length)[..., None] + UP * 0.02
		form = hemmed(sheet(place, across, 2, 0.024, 60), 'b')

		def share(points):
			return _below(points, edge, deep)
		phase = np.random.RandomState(len(self.moving)).rand()
		self.b.put(form, made_of, on=Soft({joint: share}, base), team=team, **more)
		self.moves(lambda t: {joint: dict(move=tuple(out * 0.07 * (0.3 + wave(t, 2, phase) + 0.4 * wave(t, 3, phase))))})

	def flag(self, top, wide, long, made_of=None, team=False, tail='swallow', base='root', facing=0, bar=True, joints=4, much=7, **more):
		"""A banner hanging from a bar at `top`, its face turned `facing` degrees from the front"""
		top = np.asarray(top, 'f8')
		hanging = self.b.hanging(self.named('flag'), top, top - (0, 0, long), joints, base)
		form = cloth(wide, long, 6, 9, tail=tail, thick=0.024, seed=len(self.moving), deep=0.05)
		form = hemmed(form, 'lrb').turned(z=facing).to(top)
		self.b.put(form, made_of or self.owned, on=hanging, team=team or made_of is None, **more)
		if bar:
			side = np.array((math.cos(math.radians(facing)), math.sin(math.radians(facing)), 0)) * wide * 0.62
			self.b.put(tube([top - side, top + side], 0.035, 6, 0), self.red, on=base)
		phase = np.random.RandomState(len(self.moving)).rand()
		self.moves(lambda t: hanging.waving(t, much, 2, phase, lean=2))
		return hanging

	def streamer(self, place, long, wide=0.3, made_of=None, team=False, base='root', drop=0.25, joints=5, twist=1.0, rise=0.0, **more):
		"""A long pennant flying from a mast down the wind"""
		place = np.asarray(place, 'f8')
		end = place + (long, 0, rise - drop)
		hanging = self.b.hanging(self.named('streamer'), place, end, joints, base)
		phase = np.random.RandomState(len(self.moving)).rand()

		def lies(u, v):
			width = wide * (1 - 0.72 * u ** 1.3)
			middle = place + np.stack([u * long, np.sin(u * 7 + phase * 6) * 0.10 * u * twist, (rise - drop) * u + np.sin(u * 6) * 0.05], -1)
			lean = np.sin(u * 5 + phase * 6) * 0.5 * twist
			side = np.stack([0 * u, np.sin(lean), -np.cos(lean)], -1)
			return middle + side * ((v - 0.5) * width)[..., None]
		form = hemmed(sheet(lies, 12, 2, 0.022, 70), 'tb')
		self.b.put(form, made_of or self.owned, on=hanging, team=team or made_of is None, **more)

		def blown(t):
			poses = {}
			for i, name in enumerate(hanging.names):
				strength = 5 + 5 * i / joints
				poses[name] = dict(turn=(0, wave(t, 2, phase - i * 0.16) * strength * 0.7, wave(t, 2, phase + 0.2 - i * 0.16) * strength))
			return poses
		self.moves(blown)

	def bunting(self, a, b, many=8, sag=0.25, size=0.22, base='root', colours=None):
		"""A line of little flags between two poles, all blown one way"""
		a, b = np.asarray(a, 'f8'), np.asarray(b, 'f8')
		joint = self.b.joint(self.named('line'), between(a, b, 0.5), base)
		line = slack(a, b, sag, 9)
		span_ = np.linalg.norm(b - a)

		def share(points):
			along = np.clip((points - a) @ (b - a) / span_ ** 2, 0, 1)
			return hill(along) ** 0.7
		on = Soft({joint: share}, base)
		self.b.put(tube(line, 0.018, 4, 0), self.cord, on=on, fine=0.5)
		stuffs = colours or [None, self.rust, self.cream, self.sky]
		along = unit((b - a) * (1, 1, 0))
		turn = math.degrees(math.atan2(along[1], along[0]))
		for i in range(many):
			share_ = (i + 0.5) / many
			place = between(a, b, share_) - UP * sag * hill(share_)
			made_of = stuffs[i % len(stuffs)]
			form = cloth(size, size * 1.35, 2, 3, 2, 0.03, 'point' if i % 2 else 'swallow', 0.018, seed=i)
			form = hemmed(form, '').turned(x=12 + 9 * (i % 3), z=turn).to(place)
			self.b.put(form, made_of or self.owned, on=on, team=made_of is None, fine=0.8)
		phase = np.random.RandomState(len(self.moving)).rand()
		self.moves(lambda t: {joint: dict(move=(0.03 + 0.05 * wave(t, 2, phase), 0.05 * wave(t, 1, phase), 0.03 * wave(t, 2, phase + 0.2)))})

	# ---- things
	def wheel(self, place, radius, facing=0, on='root', spokes=8, thick=0.07, lean=0):
		"""A cart's wheel standing up, its axle out to the front; `facing` degrees round from that"""
		def put(form, made_of, **more):
			self.b.put(form.turned(x=lean).turned(z=facing).to(place), made_of, on=on, **more)
		put(ring(radius - thick * 0.6, thick * 0.75, 18, 4, flat=1.25).creased(40), self.red)
		put(ring(radius, thick * 0.35, 18, 4, flat=2.2).creased(40), self.copper, fine=0.7)
		for i in range(spokes):
			spoke = tube([(0, 0, 0.06), (0, 0, radius - thick)], [0.042, 0.030], 5, 0)
			put(spoke.turned(y=360 * (i + 0.5) / spokes), self.timber, fine=0.7)
		put(lathe([(0.10, -0.13), (0.13, -0.05), (0.13, 0.05), (0.10, 0.11), (0.05, 0.17), (0, 0.18)], 9).turned(x=90), self.copper)

	def windwheel(self, place, radius, arms=6, facing=0, tilt=0, base='root', turns=1, stuffs=None, team=(), fast=2, back=False):
		"""A wheel of little sails that the wind turns; `turns` in a clip, `fast` in `Work`"""
		joint = self.b.joint(self.named('windwheel'), place, base)
		stuffs = stuffs or [self.cream, self.rust]

		def put(form, made_of, **more):
			self.b.put(form.turned(x=tilt).turned(z=facing).to(place), made_of, on=joint, **more)
		hub = lathe([(0.0, -0.30), (0.10, -0.22), (0.15, -0.10), (0.15, 0.08), (0.10, 0.14), (0, 0.14)], 9).turned(x=90)
		put(hub.scaled(1, -1, 1) if back else hub.turned(z=0), self.copper)
		for i in range(arms):
			angle = 360 * i / arms
			put(tube([(0, 0, 0), (0, 0, radius)], [0.045, 0.025], 5, 0).turned(y=angle), self.timber)
			owned = i in team

			def place_(u, v):
				# (a three-cornered sail: its long side on the arm, its loose corner held by a cord to the next one)
				up = radius * (0.24 + 0.74 * (1 - v))
				wide = radius * 0.62 * (0.10 + 0.90 * v ** 0.9) * (1 - 0.12 * hill(v))
				full = -0.13 * radius * hill(u * 0.9) * (0.3 + v)
				return np.stack([0.03 + u * wide, full - u * 0.22 * radius * 0.6, up - 0.06 * radius * hill(u) * v], -1)
			put(hemmed(sheet(place_, 4, 5, 0.022, 70), 'rb').turned(y=angle), self.owned if owned else stuffs[i % len(stuffs)], team=owned)
			loose = spot(0.03 + radius * 0.62, -0.13 * radius, radius * 0.24)
			after = Shape([(0, 0, radius * 0.86)], []).turned(y=360 / arms).points[0]
			put(tube([loose, after], 0.012, 4, 0).turned(y=angle), self.cord, fine=0.5)
		axis = Matrix.Rotation(math.radians(facing), 3, 'Z') @ Matrix.Rotation(math.radians(tilt), 3, 'X')

		def spun(rounds):
			def pose(t):
				matrix = axis @ Matrix.Rotation(-t * rounds * 2 * math.pi, 3, 'Y') @ axis.inverted()
				return {joint: dict(turn=tuple(math.degrees(a) for a in matrix.to_euler()))}
			return pose
		self.moves(spun(turns), spun(fast))
		return joint

	def chimes(self, place, many=5, radius=0.13, long=0.42, base='root', made_of=None):
		"""Pipes on cords under a disc, that knock together in the wind"""
		place = np.asarray(place, 'f8')
		joint = self.b.joint(self.named('chimes'), place, base)
		self.b.put(tube([place, place - (0, 0, 0.18)], 0.014, 4, 0), self.cord, on=joint, fine=0.5)
		disc = lathe([(radius * 1.25, 0), (radius * 1.25, 0.03), (0, 0.10)], 9)
		self.b.put(disc.to(place - (0, 0, 0.24)), self.red, on=joint)
		for i in range(many):
			foot = on_ring(360 * i / many, radius, -0.30)
			size = long * (0.7 + 0.3 * ((i * 2) % many) / many)
			self.b.put(tube([foot, foot - (0, 0, size)], 0.028, 6, 0).to(place), made_of or self.copper, on=joint, fine=0.8)
		phase = np.random.RandomState(len(self.moving)).rand()
		self.moves(lambda t: {joint: dict(turn=(7 * wave(t, 2, phase), 9 * wave(t, 3, phase) - 4, 20 * wave(t, 1, phase)))})

	def horns(self, place, size=0.6, facing=0, on='root', out=0.5, turns=1.1, thick=0.13, skull=True, tilt=0):
		"""A ram's skull with its horns curled beside it"""
		def put(form, made_of, **more):
			self.b.put(form.scaled(size).turned(x=tilt).turned(z=facing).to(place), made_of, on=on, **more)
		for side in (-1, 1):
			path = [(side * 0.12, 0.05, 0.06)]
			for t in np.linspace(0.02, 1, 9):
				angle = t * turns * 2 * math.pi
				reach = 0.52 * (1 - t * 0.5)
				path.append((side * (0.22 + out * t), 0.10 + math.sin(angle) * reach * 0.55, math.cos(angle) * reach - 0.32))
			put(tube(path, [thick, thick * 1.05, thick * 0.8, thick * 0.5, 0.02], 7, 1), self.horn)
		if not skull:
			return
		face = tube([(0, 0.14, 0.18), (0, -0.02, 0.12), (0, -0.16, -0.16), (0, -0.26, -0.52), (0, -0.30, -0.70)], [0.16, 0.24, 0.20, 0.12, 0.09], 9, 2, 0.85)
		put(face, skull_paint())
		for side in (-1, 1):
			put(ball(0.075, 7, 5).moved(side * 0.165, -0.13, -0.02), leather('#35202a', worn=0))
			put(ball(0.03, 5, 4).scaled(1, 1, 1.8).moved(side * 0.045, -0.385, -0.60), leather('#35202a', worn=0))

	def lantern(self, place, size=1.0, base='root', hang=0.25, light=None):
		"""A lamp of horn panes in a copper cage, on a cord"""
		place = np.asarray(place, 'f8')
		joint = self.b.joint(self.named('lantern'), place, base)
		low = place - (0, 0, hang)
		self.b.put(tube([place, low], 0.014, 4, 0), self.cord, on=joint, fine=0.5)
		self.b.put(lathe([(0.0, -0.30), (0.09, -0.29), (0.13, -0.15), (0.09, -0.02), (0, 0)], 8).scaled(size).to(low), self.lamp, on=joint)
		self.b.put(lathe([(0.15, -0.05), (0.11, 0.02), (0.03, 0.09), (0, 0.10)], 8).scaled(size).to(low), self.copper, on=joint)
		self.b.put(lathe([(0, -0.36), (0.10, -0.33), (0.11, -0.28)], 8).scaled(size).to(low), self.copper, on=joint)
		if light:
			self.b.point(light, low - (0, 0, 0.15 * size), joint)
		phase = np.random.RandomState(len(self.moving)).rand()
		self.moves(lambda t: {joint: dict(turn=(4 * wave(t, 1, phase), 6 * wave(t, 2, phase), 0))})

	def deck(self, middle, wide, deep, height, round_=False, seed=0, on='root', thick=0.07):
		"""A floor of planks laid from side to side, its middle at `middle`, its top at `height`"""
		random = np.random.RandomState(seed)
		rows = max(3, round(deep / 0.235))
		places = []
		for i in range(rows):
			y = (i + 0.5) / rows - 0.5
			long = wide * (math.sqrt(max(1 - (y * 2) ** 2, 0.12)) if round_ else 1.0) + random.uniform(-0.05, 0.09)
			place = (middle[0] + random.uniform(-0.03, 0.03), middle[1] + y * deep, height - thick / 2)
			places.append(at(place, z=random.uniform(-0.8, 0.8), x=random.uniform(-1.5, 1.5), size=(long, 1, 1)))
		planks = [plank(1, deep / rows * 0.95, thick, seed + i) for i in range(3)]
		self.b.many(planks, self.planks, places, on)

	def ladder(self, foot, head, wide=0.42, rungs=6, on='root'):
		foot, head = np.asarray(foot, 'f8'), np.asarray(head, 'f8')
		way = head - foot
		side = unit(np.cross(way, UP)) * wide / 2
		for s in (-1, 1):
			self.pole(foot + side * s, head + side * s * 0.85, 0.045, self.red, on, 0.01, None, 6)
		for i in range(rungs):
			middle = between(foot, head, (i + 0.7) / (rungs + 0.4))
			self.b.put(tube([middle - side * 1.15, middle + side * 1.15], 0.032, 5, 0), self.timber, on=on, fine=0.7)

	def sack(self, place, size=0.4, made_of=None, turn=0, on='root', seed=0):
		"""A full sack, tied at its neck"""
		form = lathe([(0.0, 0), (0.40, 0.02), (0.52, 0.22), (0.46, 0.52), (0.24, 0.78), (0.10, 0.86), (0.20, 1.02), (0, 0.98)], 9, smooth=1)
		form = form.roughened(0.05, 0.3, seed).creased(70).scaled(size).turned(z=turn, x=(seed % 3 - 1) * 5).to(place)
		self.b.put(form, made_of or leather('#d2b27c', patched=0.4), on=on)
		self.b.put(ring(0.115 * size, 0.03 * size + 0.006, 8, 4).turned(x=90).moved(0, 0, 0.86 * size).to(place), self.cord, on=on, fine=0.6)

	def bundle(self, place, long=0.9, thick=0.17, turn=0, made_of=None, on='root', team=False, tilt=0):
		"""A hide or a rug rolled up, two cords about it"""
		def turn_(angle, share):
			return 1 + 0.05 * np.cos(angle * 3 + 1)
		roll = tube([(-long / 2, 0, 0), (0, 0, 0.012), (long / 2, 0, 0)], thick, 10, 2, 1, form=turn_, crease=65)
		def put(form, stuff_, **more):
			self.b.put(form.turned(y=tilt).turned(z=turn).to(place), stuff_, on=on, **more)
		put(roll, made_of or self.hide, team=team)
		for x in (-0.28, 0.28):
			put(tube([(x * long - 0.03, 0, 0), (x * long + 0.03, 0, 0)], thick * 1.09, 10, 0), self.cord, fine=0.6)
		return roll

	def basket(self, place, size=0.35, on='root', filled=None):
		form = lathe([(0.0, 0.01), (0.34, 0.0), (0.46, 0.30), (0.52, 0.62), (0.56, 0.66), (0.50, 0.70), (0.42, 0.60), (0.0, 0.56)], 10)
		self.b.put(form.scaled(size).to(place), brick('#c39a58', '#5e3d26', 0.10, 0.045), on=on)
		if filled:
			self.b.put(ball(0.42, 9, 5, 0.45).moved(z=0.60).scaled(size).to(place), filled, on=on)

	def plume(self, place, way, long=0.6, wide=0.16, colour=CREAM, tip=INDIGO, on='root', up=(0, 0, 1), bend=0.15, dark=0.35):
		"""One great feather from its quill at `place`"""
		def lies(u, v):
			half = wide * np.sin(np.clip(v * 1.05 + 0.02, 0, 1) ** 0.75 * math.pi) ** 0.6
			half = np.maximum(half, 0.012)
			across_ = (u - 0.5) * half
			return np.stack([across_, -bend * long * v ** 2 - np.abs(u - 0.5) * half * 0.35, v * long], -1)
		self.b.put(sheet(lies, 2, 5, 0.016, 70).aimed(way, up).to(place), feather(colour, tip, dark), on=on, fine=0.9)

	def drum(self, middle, radius, deep, facing=0, tilt=0, on='root', head=None, body=None, laces=10, team=False):
		"""A drum lying with its head to the front: `tilt` raises it to the sky"""
		def put(form, made_of, **more):
			self.b.put(form.turned(x=90 - tilt).turned(z=facing).to(middle), made_of, on=on, **more)
		half = deep / 2
		sides = 20 if radius > 0.4 else 12
		put(lathe([(radius * 0.94, -half), (radius * 1.06, 0), (radius * 0.94, half)], sides, smooth=3 if radius > 0.4 else 2), body or self.red, team=team)
		for side in (-1, 1):
			skin = lathe([(radius * 1.0, half - 0.12), (radius * 1.01, half + 0.01), (radius * 0.93, half + 0.05), (radius * 0.5, half + 0.035), (0, half + 0.03)], sides)
			skin = skin if side > 0 else skin.turned(x=180)
			put(skin, head or leather('#e9cf9c', worn=0.4, patched=0.5))
			put(ring(radius * 1.02, 0.035, sides, 5).turned(x=90).moved(z=side * (half - 0.12)), self.cord, fine=0.7)
		for i in range(laces):
			for lean in (-1, 1):
				a, b = (math.radians(360 * (i + q) / laces) for q in (0, 0.5 * lean))
				path = []
				for share in (0, 0.5, 1):
					angle, reach = a + (b - a) * share, radius * (1.0 + 0.09 * hill(share)) + 0.012
					path.append((math.cos(angle) * reach, math.sin(angle) * reach, (half - 0.12) * (1 - 2 * share)))
				put(tube(path, 0.016, 4, 2 if radius > 0.4 else 0), self.cord, fine=0.5)

	def kite(self, tied, place, size=0.7, made_of=None, team=False, base='root'):
		"""A kite on its line, its cross of sticks behind it, a tail of bows; it wanders on the wind"""
		tied, place = np.asarray(tied, 'f8'), np.asarray(place, 'f8')
		joint = self.b.joint(self.named('kite'), tied, base)
		self.b.put(tube(slack(tied, place, 0.10, 6), 0.013, 4, 0), self.cord, on=joint, fine=0.5)

		def lies(u, v):
			half = np.where(v < 0.36, v / 0.36, (1 - v) / 0.64) * 0.62
			x = (u - 0.5) * 2 * half
			return np.stack([x, 0.10 * hill(u) * np.minimum(half * 2, 1), 0.62 - v * 1.35], -1)
		def put(form, made_of_, **more):
			self.b.put(form.scaled(size).turned(x=-38, z=18).to(place), made_of_, on=joint, **more)
		put(hemmed(sheet(lies, 4, 6, 0.03, 70), 'lr'), made_of or self.owned, team=team or made_of is None)
		put(tube([(0, 0.13, 0.66), (0, 0.16, 0), (0, 0.10, -0.76)], 0.026, 5, 2), self.red)
		put(tube([(-0.64, 0.04, 0.13), (0, 0.15, 0.17), (0.64, 0.04, 0.13)], 0.024, 5, 2), self.red)
		low = Shape([(0, 0.05, -0.75)], []).scaled(size).turned(x=-38, z=18).to(place).points[0]
		tail = self.b.hanging(self.named('tail'), low, low + (0.55 * size, 0, -0.85 * size), 3, joint)
		path = [low + (0.55 * size * s + 0.05 * math.sin(s * 9), 0.05 * math.cos(s * 7), -0.85 * size * s) for s in np.linspace(0, 1, 9)]
		self.b.put(tube(path, 0.012, 4, 0), self.cord, on=tail, fine=0.5)
		for i in (2, 4, 6, 8):
			bow = cloth(0.17 * size + 0.04, 0.17 * size, 2, 2, 1, 0.02, 'swallow', 0.016, i)
			self.b.put(hemmed(bow, '').turned(z=40 * i).to(path[i]), [self.rust, self.sky][i // 2 % 2], on=tail, fine=0.7)
		phase = np.random.RandomState(len(self.moving)).rand()
		self.moves(lambda t: {joint: dict(turn=(3 * wave(t, 1, phase), 3 * wave(t, 2, phase + 0.2), 5 * wave(t, 1, phase + 0.4))), **tail.waving(t, 8, 2, phase)})

	def saddle(self, place, turn=0, made_of=None, on='root'):
		"""A rider's saddle over a rail that runs along its x: a blanket hung over, the seat on it"""
		def put(form, stuff_, **more):
			self.b.put(form.turned(z=turn).to(place), stuff_, on=on, **more)

		def over(wide, long, high):
			def lies(u, v):
				angle = (v - 0.5) * 2
				y = np.sin(np.clip(angle * 2.2, -1.57, 1.57)) * 0.17 * (1 + 0.25 * np.abs(angle))
				down = np.maximum(np.abs(angle) - 0.45, 0) / 0.55 * long
				return np.stack([(u - 0.5) * wide, y, high + 0.10 * np.cos(np.clip(angle * 2.6, -1.57, 1.57)) - down], -1)
			return lies
		put(hemmed(sheet(over(0.62, 0.42, 0.02), 4, 12, 0.025, 60), 'lrtb'), made_of or self.rust)
		seat = sheet(over(0.40, 0.16, 0.07), 6, 8, 0.05, 60)
		seat = seat.bent(lambda p: p + np.stack([0 * p[:, 0], 0 * p[:, 0], (p[:, 0] / 0.2) ** 2 * 0.09], -1))
		put(seat, leather('#8a4a2c'))
		put(tube([(0.20, 0, 0.20), (0.25, 0, 0.33), (0.20, 0, 0.38)], [0.045, 0.03, 0.045], 6, 2), self.horn)

	def hawk(self, place, size=0.5, facing=0, on='root'):
		"""A hunting bird on its perch, its feet at `place`; it looks about"""
		place = np.asarray(place, 'f8')
		plumage = feather('#9a5f38', '#4a2c2a', 0.4)
		head = self.b.joint(self.named('hawk'), place + (0, 0, size * 0.78), on)

		def put(form, made_of, joint=on):
			self.b.put(form.scaled(size).turned(z=facing).to(place), made_of, on=joint)
		body = lathe([(0.0, 0.04), (0.16, 0.12), (0.24, 0.40), (0.19, 0.66), (0.11, 0.80), (0, 0.84)], 9, smooth=1)
		put(body.turned(x=-12), leather('#e9d6b4', hair=0.8))
		for side in (-1, 1):
			def folded(u, v, side=side):
				deep = 0.34 * np.sin(np.clip(v * 2.6 + 0.3, 0, 3.0))
				across = (u - 0.5) * side
				return np.stack([side * (0.20 + 0.05 * np.sin(v * 3)) + 0 * u, across * deep + 0.06 + v * 0.18, 0.72 - v * 0.82], -1)
			put(sheet(folded, 3, 5, 0.03), plumage)
			put(tube([(side * 0.08, -0.02, 0.14), (side * 0.09, -0.05, 0.0), (side * 0.09, -0.12, -0.02)], 0.035, 5, 2), leather('#e0a63a'))
		put(sheet(lambda u, v: np.stack([(0.5 - u) * (0.14 + 0.16 * v), 0.16 + v * 0.18, 0.30 - v * 0.62], -1), 3, 4, 0.03), plumage)
		put(ball(0.145, 9, 6).moved(0, -0.05, 0.90), leather('#7d4a30', worn=0.9), head)
		put(tube([(0, -0.15, 0.92), (0, -0.25, 0.90), (0, -0.27, 0.80)], [0.055, 0.04, 0.008], 6, 2), leather('#e8b040', worn=0.6), head)
		for side in (-1, 1):
			put(ball(0.030, 5, 4).moved(side * 0.10, -0.145, 0.94), leather('#2a1a20', worn=0), head)
		self.moves(lambda t: {head: dict(turn=(0, 0, 38 * float(np.clip(wave(t, 1) * 2.4, -1, 1))))})

	def ram(self, place, facing=0, size=1.0):
		"""A great ram lying down, breathing"""
		place = np.asarray(place, 'f8')

		def there(*spot_):
			return Shape([spot_], []).scaled(size).turned(z=facing).to(place).points[0]
		body = self.b.joint(self.named('ram'), place + (0, 0, 0.1 * size))
		head = self.b.joint(self.named('ramhead'), there(0, -0.62, 0.62), body)
		dark = leather('#5a3c38', worn=0.5, hair=0.5)

		def put(form, made_of, joint=body, **more):
			self.b.put(form.scaled(size).turned(z=facing).to(place), made_of, on=joint, **more)
		put(ball(0.5, 14, 9).scaled(0.92, 1.42, 0.86).roughened(0.09, 0.2, 5).moved(0, 0.05, 0.40), self.fleece)
		put(ball(0.34, 11, 7).roughened(0.06, 0.15, 6).moved(0, -0.56, 0.58), self.fleece)
		for side in (-1, 1):
			put(tube([(side * 0.30, -0.45, 0.16), (side * 0.36, -0.86, 0.10), (side * 0.22, -1.02, 0.07)], [0.13, 0.085, 0.07], 7, 3), dark)
			put(tube([(side * 0.40, 0.45, 0.20), (side * 0.52, 0.12, 0.10), (side * 0.46, -0.10, 0.07)], [0.17, 0.09, 0.07], 7, 3), dark)
			put(ball(0.030, 5, 4).moved(side * 0.135, -0.90, 0.70), leather('#ffd27a', worn=0), head)
			put(tube([(side * 0.12, -0.72, 0.78), (side * 0.32, -0.74, 0.70), (side * 0.38, -0.78, 0.60)], [0.05, 0.05, 0.01], 5, 2), dark, head)
		put(tube([(0, -0.66, 0.78), (0, -0.84, 0.72), (0, -1.06, 0.50), (0, -1.12, 0.42)], [0.15, 0.17, 0.12, 0.08], 9, 3), dark, head)
		self.horns(there(0, -0.74, 0.86), 0.62 * size, facing, head, out=0.42, thick=0.17, skull=False)
		put(tube([(-0.47, 0.10, 0.46), (-0.34, 0.08, 0.76), (0, 0.06, 0.87), (0.34, 0.08, 0.76), (0.47, 0.10, 0.46)], 0.05, 5, 3), self.hide)
		self.moves(lambda t: {body: dict(grow=(1 + 0.012 * wave(t, 1), 1, 1 + 0.022 * wave(t, 1))), head: dict(turn=(5 * wave(t, 1, 0.3), 0, 7 * wave(t, 1, 0.6)))})

	def packs(self, wide=0.62, low=0.16):
		"""`Pack`: the ropes let go and the cloth falls slack, it leans, turns about itself and comes down no higher than a wain's bed; dust hides the rest"""
		def pose(t):
			slackens = float(ease(np.clip(t / 0.35, 0, 1)))
			down = float(ease(np.clip((t - 0.18) / 0.72, 0, 1)))
			leans = hill(t) * 9
			side = 1 - (1 - wide) * down
			moved = {joint: dict(move=(0, 0, -deep * slackens)) for joint, deep in self.cloths.items()}
			moved['root'] = dict(turn=(leans, leans * 0.6, -70 * down), grow=(side, side, 1 - (1 - low) * down))
			return moved
		self.b.clip('Pack', 1.5, pose)
		# (a clip of the kit's ends as it began: this one stays down)
		for kept in self.b.clips[-1][2].values():
			for poses in kept:
				if poses is not None:
					poses[-1] = poses[-2]


def drooping(places, seed=0):
	"""Places out of a surface turned to hang down it, as straw does"""
	random = np.random.RandomState(seed)
	out = []
	for place in places:
		way = np.array(place.col[2])[:3]
		down = unit(way * random.uniform(0.35, 0.8) + (random.uniform(-0.3, 0.3), random.uniform(-0.3, 0.3), -1.0))
		turn = Vector(down).to_track_quat('Z', 'Y').to_euler()
		out.append(at(place.translation, *(math.degrees(angle) for angle in turn), size=random.uniform(0.7, 1.3)))
	return out


def _below(points, edge, deep):
	"""How far down from an edge each point hangs, as a share of `deep`"""
	line = edge(np.linspace(0, 1, 33))
	near = np.argmin(np.linalg.norm(points[:, None, :2] - line[None, :, :2], axis=2), axis=1)
	return np.clip((line[near, 2] - points[:, 2]) / deep, 0, 1)


# ---------------------------------------------------------------- the hall

DOOR = 0


def _great_tent(camp, top=5.0, streams=True):
	"""What the hall is from its first day, and still is when it has grown. Its mast goes on up to `top`"""
	middle = (-0.12, 0.28)
	mast_foot, mast_way = spot(-0.30, 0.42, 0.4), unit(spot(0.14, -0.012, 1.0))

	def up_mast(height):
		return mast_foot + mast_way * (height - mast_foot[2]) / mast_way[2]
	_hall_floor(camp, middle)
	eaves, edges, feet = _hall_roof(camp, middle, up_mast)
	_hall_wings(camp, up_mast, eaves)
	_hall_door(camp, eaves)
	_hall_life(camp, edges, feet)
	camp.pole(mast_foot, up_mast(top), 0.11, camp.red, sides=9, bend=0.008)
	if streams:
		camp.streamer(up_mast(top - 0.10), 1.45, 0.36)
	return up_mast


def _hall_floor(camp, middle):
	b = camp.b
	camp.deck(middle, 3.05, 2.85, 0.62, round_=True)
	for degrees in range(20, 380, 45):
		foot, head = on_ring(degrees, 1.52, -0.1, middle), on_ring(degrees, 1.28, 0.56, middle)
		camp.pole(foot, head, 0.07, camp.dark, ends=None)
	for y in (-0.75, 0.85):
		b.put(tube([(-1.35, y + middle[1], 0.49), (1.15, y + middle[1], 0.49)], 0.065, 6, 0), camp.dark)
	for i, (y, z) in enumerate(((-1.92, 0.17), (-1.64, 0.36))):
		b.put(plank(1.15 - i * 0.05, 0.30, 0.07, i).to((middle[0], y, z)), camp.planks)
	for x in (-0.45, 0.45):
		camp.pole((x + middle[0], -2.08, -0.05), (x + middle[0], -1.30, 0.52), 0.05, camp.dark, ends=None)
	x = middle[0]
	steps = ((0.0, 0.64), (-0.8, 0.64), (-1.14, 0.65), (-1.24, 0.60), (-1.44, 0.45), (-1.62, 0.445), (-1.80, 0.43), (-1.86, 0.27), (-2.08, 0.25), (-2.20, 0.04))
	camp.rug([(x, y, z) for y, z in steps], 0.72, camp.rust, 4)


def _hall_roof(camp, middle, up_mast):
	"""The skirt of gold and cream on poles that lean out from the floor's edge; over it, on struts from the mast, the owner's crown"""
	turns = (-120, -62, -20, 26, 70, 112, 154, 200)
	highs = (2.62, 2.62, 2.35, 2.15, 2.05, 1.95, 1.85, 2.05)
	eaves, edges, feet = [], [], []
	for i, (degrees, high) in enumerate(zip(turns, highs)):
		front = i < 2
		foot, tip = on_ring(degrees, 1.34, 0.38, middle), on_ring(degrees, 1.98 if front else 1.78, high + 0.24, middle)
		camp.pole(foot, tip, 0.065, camp.red, ends='horn' if front else 'copper', seed=i)
		camp.lashing(between(foot, tip, 0.12), tip - foot, 0.095)
		camp.lashing(between(foot, tip, 0.90), tip - foot, 0.082, 0.12)
		eaves.append(between(foot, tip, 0.88) + unit((spot(*middle, 0) - tip) * (1, 1, 0)) * 0.08)
		feet.append(foot * (1, 1, 0) + (0, 0, 0.62))
		if i in (4, 5):
			camp.guy(tip - (0, 0, 0.12), on_ring(degrees, 2.15 / max(abs(math.sin(math.radians(degrees))), 0.75) - 0.35, 0, middle))
	cream = canvas(CREAM, RUST, GOLD, patch='#d9b780')
	edges = camp.roof(up_mast(4.0), eaves, [camp.gold, cream], dip=0.13, belly=0.05, low=0.04)
	for i, edge in enumerate(edges):
		if i != DOOR:
			camp.valance(edge, camp.owned if i % 2 else camp.rust, 0.26, 3, team=bool(i % 2))
	crown = up_mast(4.62)
	hem = [on_ring(degrees, 0.86, 3.22 + 0.10 * (i % 2), up_mast(3.2)[:2]) for i, degrees in enumerate(range(-120, 240, 60))]
	for corner in hem:
		inner = up_mast(corner[2] - 0.22)
		camp.b.put(tube([inner, corner + unit((corner - inner) * (1, 1, 0.2)) * 0.04], [0.045, 0.030], 6, 0), camp.red)
	corners = [corner + (0, 0, 0.05) for corner in hem]
	camp.roof(crown, corners, camp.owned, dip=0.13, belly=0.02, scallop=0.08, across=5, down=6, collar=0.10, team=range(6), breath=0.03)
	camp.lashing(crown + (0, 0, 0.05), up_mast(5) - up_mast(4), 0.15, 0.22)
	return eaves, edges, feet


def _hall_wings(camp, up_mast, eaves):
	"""To the lee a wing thrown up on two long poles, to the wind another pegged down low: the whole tent leans as a bird does before it goes"""
	high_front, high_back = spot(2.12, -1.02, 3.30), spot(2.16, 1.10, 3.02)
	for tip, foot in ((high_front, (1.62, -0.98, -0.1)), (high_back, (1.66, 1.02, -0.1))):
		camp.pole(foot, tip + unit(tip - foot) * 0.16, 0.07, banded('#a5532f', ((1.5, CREAM), (1.64, SKY), (1.78, CREAM), (2.75, CREAM), (2.9, RUST), (3.05, CREAM))))
		camp.lashing(tip - (0.02, 0, 0.02), tip - foot, 0.09, 0.14)
	camp.guy(high_front - (0, 0, 0.05), (2.10, -1.86, 0))
	camp.guy(high_back - (0, 0, 0.05), (2.10, 1.90, 0))
	near_front, near_back = up_mast(3.0) + (0.62, -0.62, -0.02), up_mast(3.0) + (0.66, 0.42, -0.02)
	camp.sail([near_front, high_front - (0.07, 0, 0), high_back - (0.07, 0, 0), near_back], camp.owned, sag=0.24, pull=0.14, team=True, breath=0.09, fine=1.1)
	low_front, low_back = spot(-2.12, -1.18, 0.98), spot(-2.12, 1.32, 0.86)
	for tip, foot, peg in ((low_front, (-2.02, -1.12, -0.1), (-2.2, -1.70, 0)), (low_back, (-2.02, 1.26, -0.1), (-2.2, 1.80, 0))):
		camp.pole(foot, tip + (-0.02, 0, 0.14), 0.055, camp.red, ends='horn')
		camp.guy(tip, peg)
	near_front, near_back = eaves[7] + (-0.12, 0.02, -0.02), eaves[6] + (-0.12, -0.02, 0.0)
	camp.sail([low_front, near_front, near_back, low_back], camp.storm, sag=0.12, pull=0.12, breath=0.06)


def _hall_door(camp, eaves):
	"""The skull and horns of the first ram over the door, a lamp at each side"""
	left, right = eaves[0], eaves[1]
	bar = between(left, right, 0.5) + (0, -0.10, 0.10)
	camp.b.put(tube([left + (-0.16, -0.06, 0.06), bar, right + (0.16, -0.06, 0.06)], 0.05, 7, 3), camp.red)
	camp.horns(bar + (0, -0.16, 0.16), 0.74, tilt=-8, out=0.62)
	for i, eave in enumerate((left, right)):
		camp.lantern(eave + ((0.10, -0.06, 0.02) if i else (-0.10, -0.06, 0.02)), 1.0, light='light%d' % (i + 1))
	camp.b.point('door', (-0.12, -1.75, 0.3))


def _hall_life(camp, edges, feet):
	"""Walls of hides and rugs behind, the hearth in the middle, what they own round it"""
	b = camp.b
	hung = {3: camp.sky, 4: canvas(RUST, GOLD, CREAM, sign=(CREAM, 0, 0.72, 0.34)), 5: camp.cream}
	for i, made_of in hung.items():
		camp.wall(edges[i], feet[i], feet[(i + 1) % 8], made_of)
	camp.wall(edges[6], feet[6], feet[7], camp.gold, up=0.62)
	bowl = lathe([(0.10, 0.0), (0.30, 0.08), (0.40, 0.24), (0.36, 0.25), (0.26, 0.14), (0, 0.10)], 12)
	b.put(bowl.moved(0.42, 0.10, 0.80), camp.copper)
	b.put(ball(0.27, 9, 5, 0.4).roughened(0.05, 0.12).moved(0.42, 0.10, 0.97), glow('#ff7a2a', '#ffd070'))
	for degrees in (20, 140, 260):
		b.put(tube([on_ring(degrees, 0.34, 0.62, (0.42, 0.10)), on_ring(degrees, 0.24, 0.95, (0.42, 0.10))], 0.03, 5, 0), camp.copper)
	b.point('fire1', (0.42, 0.10, 1.05))
	b.point('smoke1', (0.28, 0.35, 4.75))
	b.point('fire2', (1.2, -0.4, 2.6))
	b.point('fire3', (-0.9, 0.9, 2.5))
	# (the seat of who leads them: horns for its back)
	b.put(box(0.62, 0.46, 0.34, 0.05).moved(-0.30, 0.98, 0.62), camp.planks)
	b.put(ball(0.36, 10, 6, 0.4).moved(-0.30, 0.94, 1.0), camp.fleece)
	camp.horns((-0.30, 1.20, 1.35), 0.75, skull=False)
	camp.sack((-1.02, -0.30, 0.62), 0.42, seed=1)
	camp.sack((-1.16, 0.10, 0.62), 0.36, seed=2, turn=70)
	camp.basket((0.86, 0.66, 0.62), 0.50, filled=ball_of_fruit())
	camp.drum((0.95, -0.42, 0.86), 0.26, 0.46, tilt=90, laces=7)
	# (under the low wing, out of the wind)
	camp.bundle((-1.72, 0.35, 0.16), 1.3, 0.17, 84, camp.rust)
	camp.bundle((-1.70, 0.22, 0.44), 1.1, 0.14, 95, camp.hide)
	camp.sack((-1.70, -0.72, 0), 0.52, seed=3)


def ball_of_fruit():
	return leather('#c4452f', worn=0.9)


def _upper_loft(camp, up_mast, top=6.72):
	"""The second storey: a lookout's floor held up by four long legs that stand round the great tent, a pointed roof of its own over it"""
	b = camp.b
	centre = up_mast(4.98)
	corners = []
	for i, (x, y) in enumerate(((-1.98, -1.55), (1.86, -1.92), (1.92, 1.92), (-1.80, 1.92))):
		foot = spot(x, y, -0.1)
		way = unit(spot(x, y, 0) - (centre[0], centre[1], 0))
		head = centre + way * 1.06
		paint = banded('#a5532f', ((3.4, CREAM), (3.56, RUST if i % 2 else SKY), (3.72, CREAM)))
		camp.pole(foot, head + unit(head - foot) * 0.22, 0.085, paint, ends='copper', bend=0.006, seed=i)
		camp.lashing(head - (0, 0, 0.05), head - foot, 0.115, 0.20)
		# (from the floor's corners the poles of the roof lean out again)
		tip = centre + way * 1.52 + (0, 0, 1.16)
		camp.pole(centre + way * 0.90 - (0, 0, 0.1), tip, 0.06, camp.red, ends='horn', seed=i)
		corners.append(between(head, tip, 0.93) - way * 0.10)
	camp.deck(centre, 2.05, 1.85, 4.98, round_=True, seed=4)
	for y in (-0.5, 0.5):
		b.put(tube([(centre[0] - 1.12, centre[1] + y, 4.86), (centre[0] + 1.12, centre[1] + y, 4.86)], 0.055, 6, 0), camp.dark)
	for i in range(4):
		low = [between(centre, place, 0.80) * (1, 1, 0) + (0, 0, 5.42) for place in (corners[i], corners[(i + 1) % 4])]
		camp.rope(low[0], low[1], 0.05, 0.028)
	cream = canvas(CREAM, RUST, GOLD, patch='#d9b780')
	edges = camp.roof(up_mast(top), corners, [cream, camp.gold], dip=0.14, belly=0.06, scallop=0.26, across=8, down=6, collar=0.09, team=(0, 2), breath=0.05)
	for i, edge in enumerate(edges):
		camp.valance(edge, camp.rust if i % 2 == 0 else camp.owned, 0.24, 4, team=bool(i % 2))
	camp.lashing(up_mast(top + 0.05), up_mast(5) - up_mast(4), 0.13, 0.20)
	# (the owner's great banner from the lookout's floor, over the crown's front)
	front = spot(centre[0], centre[1] - 1.02, 4.86)
	camp.flag(front, 0.95, 1.55, facing=0, tail='swallow', much=5, fine=1.1)
	# (what a lookout has up there)
	camp.drum((centre[0] + 0.42, centre[1] - 0.35, 5.18), 0.20, 0.36, tilt=90, laces=6)
	camp.sack((centre[0] - 0.45, centre[1] + 0.30, 4.98), 0.36, seed=2)
	camp.lantern(corners[0] - (0, 0, 0.30), 0.9, light='light3')
	b.point('smoke2', (centre[0], centre[1], 6.2))
	camp.ladder((-0.98, 1.50, 2.2), (centre[0] - 0.62, centre[1] + 0.72, 5.05), rungs=8)
	return corners


def _pavilion_masts(camp, corners):
	"""The wind-wheel to the west and lines of flags"""
	arm = corners[0]
	boom = arm + (-0.42, -0.16, -0.25)
	camp.b.put(tube([arm + (0.3, 0.12, -0.32), boom], [0.06, 0.05], 6, 0), camp.red)
	camp.windwheel(boom + (0, -0.12, 0.02), 0.74, 6, facing=-14, tilt=-6, turns=1, stuffs=[camp.gold, camp.cream])
	camp.bunting(corners[1] + (0, 0, 0.10), (2.14, -1.04, 3.40), 6, 0.22, 0.24)
	camp.bunting(corners[2] + (0, 0, 0.10), (2.18, 1.12, 3.12), 6, 0.22, 0.24)


@building(size=2048)
def stormhall(b):
	"""The great tent, and over it on four long legs a lookout's floor with a pointed roof of its own, a wind-wheel beside it"""
	camp = Camp(b)
	up_mast = _great_tent(camp, 7.05, streams=False)
	corners = _upper_loft(camp, up_mast)
	_pavilion_masts(camp, corners)
	camp.streamer(up_mast(6.96), 1.7, 0.38)
	camp.live(4)


def _sky_wings(camp, up_mast):
	"""Two wings of cloth and great feathers spread from the mast, as wide as the tent under them: the whole camp about to go up"""
	b = camp.b
	for side in (-1, 1):
		root_high, root_low = up_mast(8.25) + (side * 0.14, -0.10, 0), up_mast(6.98) + (side * 0.20, -0.16, 0)
		elbow, tip = up_mast(8.45) + (side * 1.15, 0.05, 0.42), up_mast(8.45) + (side * 2.15, 0.25, 0.10)
		bone_ = tube([root_high - (side * 0.14, 0, 0.10), root_high + (side * 0.4, 0.02, 0.28), elbow, tip], [0.085, 0.075, 0.06, 0.035], 7, 5)
		b.put(bone_, banded('#a5532f', ((0.7, CREAM), (0.85, SKY), (1.0, CREAM), (1.7, CREAM), (1.85, RUST))))

		def arm(u, a=root_high, m=elbow, c=tip):
			u = np.asarray(u)[..., None]
			return a * (1 - u) ** 2 + 2 * u * (1 - u) * (m + (0, 0, 0.12)) + c * u ** 2

		def foot(u, a=root_low, side=side):
			u = np.asarray(u)[..., None]
			return a + np.array((side * 1.75, -0.30, 0.55)) * u + UP * 0.25 * hill(u)

		def place(u, v):
			# (seen from the front: u goes to the right on both sides)
			along = u if side > 0 else 1 - u
			line = arm(along) * (1 - v[..., None]) + foot(along) * v[..., None]
			full = 0.26 * hill(v) * (0.4 + 0.6 * along)
			ribs = np.abs(np.sin(along * 4 * math.pi)) * 0.07 * v
			return line + np.stack([0 * u, full + ribs - 0.05, 0 * u], -1)
		camp.panel(place, 12, 6, camp.owned, hems='lrb', team=True, breath=0.10, fine=0.9)
		for share in (0.34, 0.67, 1.0):
			rib = [np.asarray(arm(share)), between(arm(share), foot(share), 0.5) + (0, 0.36, 0), np.asarray(foot(share)) + (0, 0.02, 0)]
			b.put(tube(rib, [0.035, 0.022], 5, 3), camp.red)
		for i in range(7):
			share = 0.10 + 0.145 * i
			quill = foot(share) + (0, 0.02, 0.10)
			way = spot(side * (0.25 + 0.9 * share), -0.12, -1.0 + 0.55 * share)
			camp.plume(quill, way, 0.72 + 0.25 * share, 0.27, CREAM if i % 2 else '#7fb8d4', INDIGO if i % 2 else RUST, up=(0, 1, 0.3), bend=0.10)
		camp.rope(tip - (0, 0, 0.02), up_mast(9.12), 0.03)
		camp.rope(foot(1.0) - (0, 0, 0), up_mast(6.86) + (side * 0.10, 0, 0), 0.02)


@building(size=2048)
def thunderseat(b):
	"""The high pavilion with wings: two great sails edged with feathers spread from its mast, the owner's third roof over them, kites on their lines"""
	camp = Camp(b)
	up_mast = _great_tent(camp, 9.45, streams=False)
	corners = _upper_loft(camp, up_mast)
	_pavilion_masts(camp, corners)
	_sky_wings(camp, up_mast)
	hem = [on_ring(degrees, 0.62, 8.62, up_mast(8.6)[:2]) for degrees in range(-126, 234, 72)]
	for corner in hem:
		b.put(tube([up_mast(8.50), corner + (0, 0, 0.02)], [0.04, 0.028], 5, 0), camp.red)
	edges = camp.roof(up_mast(9.28), [corner + (0, 0, 0.05) for corner in hem], camp.gold, dip=0.14, belly=0.03, scallop=0.07, across=4, down=5, collar=0.08, breath=0.02)
	for edge in edges:
		camp.valance(edge, camp.rust, 0.20, 2)
	camp.streamer(up_mast(9.36), 1.75, 0.40)
	camp.kite(corners[2] + (0, 0, 0.05), (2.35, 1.75, 7.35), 0.62, camp.sky)
	camp.kite(corners[3] + (0, 0, 0.05), (-1.75, 2.0, 7.15), 0.55, camp.rust)
	camp.chimes(corners[1] - (0.02, 0.06, 0.32), 5, 0.12, 0.42)
	b.point('fire4', up_mast(8.3))
	camp.live(4)


@building(size=2048)
def hidehall(b):
	"""One great pointed tent on a floor with legs, a wing of cloth thrown up to its lee and one pegged low to the wind, a ram's horns over the door"""
	camp = Camp(b)
	_great_tent(camp)
	camp.live(4)


# ---------------------------------------------------------------- what feeds them

@building()
def carrioncart(b):
	"""A hay cart as high as a house: a heap of high grass on two wheels, roped down under the owner's cloth, a trough at its tail"""
	camp = Camp(b)
	hay = thatch('#d3b04a', 0.4)
	# the bed, tipped a little back over its axle
	b.put(tube([(-0.98, 0.10, 0.62), (0.98, 0.10, 0.62)], 0.06, 7, 0), camp.dark)
	for side in (-1, 1):
		camp.wheel((side * 0.92, 0.10, 0.62), 0.62, facing=90 * side, spokes=8, lean=-4)
		b.put(tube([(side * 0.34, -1.12, 0.30), (side * 0.42, -0.6, 0.62), (side * 0.52, 0.95, 0.86)], [0.045, 0.065, 0.055], 7, 3), camp.red)
	camp.deck((0, 0.12), 1.30, 1.55, 0.86, seed=2)
	# (racks that lean out with the load on them)
	for side in (-1, 1):
		for y in (-0.60, -0.12, 0.36, 0.84):
			camp.pole((side * 0.56, y, 0.72), (side * 0.90, y * 1.08, 1.72 + 0.08 * math.sin(y * 9)), 0.040, camp.timber, ends=None)
		for share in (0.45, 0.88):
			x, z = 0.56 + 0.34 * share, 0.72 + share
			b.put(tube([(side * x, -0.78, z), (side * x, 0.12, z + 0.02), (side * x, 1.02, z)], 0.034, 6, 2), camp.red)
	for x in (-0.24, 0.24):
		camp.pole((x, 0.86, 0.72), (x * 1.2, 1.12, 1.80), 0.040, camp.timber, ends=None)
	# the heap: thrown on in layers, each hanging over the one below
	profile = [(0.50, 0.0), (0.78, 0.30), (0.96, 0.85), (0.92, 1.25), (0.70, 1.62), (0.34, 1.88), (0.0, 1.96)]
	heap = lathe(profile, 18, smooth=2).scaled(0.96, 1.0, 1).roughened(0.12, 0.40, 3).moved(0, 0.12, 0.88)
	b.put(heap, hay)
	for i, (high, reach) in enumerate(((0.52, 1.02), (0.98, 1.10), (1.42, 0.98))):
		def ragged(angle, share, i=i):
			return 1 + (1 - share) * (0.05 * np.sin(angle * 5 + i * 2) + 0.05 * np.sin(angle * 11 + i))
		fringe = lathe([(reach * 1.06, high - 0.36), (reach * 1.04, high - 0.12), (reach * 0.80, high + 0.10)], 38, form=ragged)
		points = fringe.points.copy()
		points[:38, 2] += 0.07 * np.sin(np.arange(38) * 2.4 + i) + 0.06 * np.sin(np.arange(38) * 5.1) + 0.05 * np.sin(np.arange(38) * 0.7 + i * 2)
		b.put(fringe.like(points).scaled(0.96, 1.0, 1).thick(0.05).creased(85).moved(0, 0.12, 0.88), hay)
	wisp = tube([(0, 0, -0.06), (0.0, 0.02, 0.14), (0.0, 0.08, 0.34)], [0.034, 0.026, 0.004], 3, 1)
	b.many([wisp, wisp.scaled(1, 1.6, 0.8)], hay, drooping(strewn(heap, 90, 4, low=1.2, high=2.5), 5), fine=0.6)
	# the owner's cloth over it, roped to the racks
	def over(u, v):
		x, y = (u - 0.5) * 2, (v - 0.5) * 2
		away = np.sqrt(np.minimum(x ** 2 + y ** 2, 2)) / 1.0
		down = 0.98 * (away / 1.42) ** 2.1
		reach = 0.93 * np.sin(np.clip(away / 1.42, 0, 1) * 1.5) / np.maximum(away, 1e-3)
		wrinkle = 0.03 * np.sin(x * 7 + y * 4) * away
		return np.stack([x * reach, 0.12 - y * reach, 2.96 - down + wrinkle], -1)
	camp.panel(over, 12, 12, camp.owned, thick=0.035, hems='lrtb', team=True, breath=0.05, fine=1.1)
	for u, v, x, y in ((0, 0, -0.9, 1.0), (1, 0, 0.9, 1.0), (1, 1, 0.9, -0.76), (0, 1, -0.9, -0.76)):
		corner = over(np.array(float(u)), np.array(float(v)))
		camp.rope(corner, (x, y, 1.62), 0.0, 0.026)
	for v in (0.36, 0.64):
		path = [over(np.array(u), np.array(v)) + (0, 0, 0.045) for u in np.linspace(0, 1, 9)]
		path = [spot(-0.91, path[0][1], 1.62), *path, spot(0.91, path[-1][1], 1.62)]
		b.put(tube(path, 0.026, 5, 2), camp.cord, fine=0.7)
	# the fork in the hay, a plume of dried grass on a pole, the bells
	camp.pole((0.52, -0.30, 2.0), (0.92, -0.62, 3.10), 0.032, camp.timber, ends=None, bend=0.0)
	for x in (-0.09, 0, 0.09):
		b.put(tube([(0, 0, 0), (x, 0, 0.10), (x * 1.1, 0.03, 0.36)], [0.022, 0.018, 0.006], 5, 2).aimed((0.4, -0.32, 1.1)).to((0.91, -0.61, 3.06)), camp.copper)
	camp.pole((-0.66, 0.98, 0.8), (-0.88, 1.10, 3.05), 0.045, camp.red)
	camp.streamer((-0.88, 1.10, 2.92), 1.15, 0.28, camp.rust, joints=4)
	# the shafts stand on a prop; feed bags and sacks
	b.put(tube([(-0.62, -1.06, 0.36), (0.62, -1.06, 0.36)], 0.045, 6, 0), camp.timber)
	camp.pole((0, -0.92, -0.08), (0, -0.78, 0.62), 0.05, camp.dark, ends=None)
	for x, turn, seed in ((-0.42, 20, 1), (0.10, 80, 2)):
		camp.sack((x, -0.80, 0.63), 0.44, turn=turn, seed=seed)
	for x, y in ((-0.86, -0.72), (0.90, -0.70)):
		bag = camp.b.joint(camp.named('bag'), (x, y, 1.42), 'root')
		b.put(tube([(x, y, 1.44), (x, y, 1.18)], 0.018, 4, 0), camp.cord, on=bag, fine=0.5)
		camp.sack((x, y, 0.82), 0.40, camp.hide, seed=3, on=bag)
		camp.moves(lambda t, bag=bag, x=x: {bag: dict(turn=(4 * wave(t, 1, x), 5 * wave(t, 2, x), 0))})
	# (the trough at the tail)
	trough = lathe([(0.0, 0.02), (0.20, 0.0), (0.26, 0.22), (0.21, 0.22), (0.16, 0.10), (0, 0.09)], 10).scaled(2.0, 1, 1).turned(z=16)
	b.put(trough.moved(0.66, -1.02, 0.12), camp.planks)
	b.put(ball(0.20, 9, 4, 0.35).scaled(1.8, 0.9, 1).turned(z=16).moved(0.66, -1.02, 0.28), hay)
	for x in (0.32, 1.0):
		b.put(tube([(x, -1.10 + (x - 0.3) * 0.28, -0.05), (x, -1.10 + (x - 0.3) * 0.28, 0.16)], 0.05, 6, 0), camp.dark)
	b.put(plank(1.05, 0.34, 0.07, 3).to((0, -0.80, 0.60)), camp.planks)
	b.point('smoke1', (0, 0.1, 3.0))
	b.point('fire1', (0.1, -0.5, 2.85))
	b.point('door', (0, -1.0, 0.2))
	camp.live(4)
	camp.packs()


# ---------------------------------------------------------------- where they are trained

@building()
def bloodingring(b):
	"""A riding ring: lances leaned outwards all round it like a crown, ropes between them, and a turning dummy to ride at in the middle"""
	camp = Camp(b)
	many = 11
	tips, feet = [], []
	for i in range(many):
		degrees = -90 + 360 * (i + 0.5) / many
		if i in (0, many - 1):
			# (the gate: two tusks)
			side = 1 if i == 0 else -1
			b.put(tube([(side * 0.50, -1.38, -0.1), (side * 0.72, -1.46, 0.8), (side * 0.62, -1.42, 1.6), (side * 0.26, -1.36, 2.15)], [0.12, 0.13, 0.09, 0.02], 8, 4), camp.horn)
			feet.append(spot(side * 0.62, -1.42, 0))
			tips.append(spot(side * 0.68, -1.45, 1.55))
			continue
		foot = on_ring(degrees, 1.28, -0.1)
		tip = on_ring(degrees, 1.72, 1.95 + 0.22 * math.sin(i * 2.4))
		camp.pole(foot, between(foot, tip, 0.52), 0.075, camp.dark, ends=None)
		camp.pole(foot + (0.05, 0.02, 0.3), tip, 0.042, banded('#b06a3c', ((1.2, CREAM), (1.32, RUST), (1.44, CREAM))), ends='copper', bend=0.0)
		camp.lashing(between(foot, tip, 0.45), tip - foot, 0.095, 0.12)
		feet.append(foot)
		tips.append(tip)
	for i in range(many - 1):
		for share in (0.26, 0.44):
			a, c = (between(feet[k], tips[k], share + (0.1 if k in (0, many - 1) else 0)) for k in (i, i + 1))
			camp.rope(a, c, 0.05, 0.030)
	for i in (1, 3, 7, 9):
		camp.streamer(tips[i] - (0, 0, 0.16), 0.62, 0.20, None if i in (1, 9) else camp.rust, joints=3, twist=0.7)
	for i, made_of in ((2, camp.rust), (4, camp.sky), (8, camp.gold)):
		place = between(feet[i], tips[i], 0.36)
		out = unit(place * (1, 1, 0))
		_hung_shield(camp, place + out * 0.10, math.degrees(math.atan2(out[1], out[0])) + 90, made_of)
	_quintain(camp)
	_lance_shed(camp)
	camp.saddle((-0.98, 0.02, 0.92), 78, camp.owned)
	camp.saddle((-0.90, 0.52, 0.92), 62)
	b.put(tube([(-1.10, -0.32, 0.86), (-0.80, 0.86, 0.90)], 0.05, 6, 0), camp.timber)
	for foot in ((-1.06, -0.18, 0), (-0.84, 0.72, 0)):
		b.put(tube([foot, np.array(foot) + (0, 0, 0.88)], 0.05, 6, 0), camp.dark)
	camp.basket((-0.52, 0.98, 0), 0.52, filled=camp.fleece)
	camp.sack((-0.20, 1.10, 0), 0.46, seed=4)
	b.point('door', (0, -1.6, 0.1))
	b.point('smoke1', (0.6, 0.9, 2.6))
	b.point('smoke2', (-0.6, 0.4, 1.0))
	b.point('fire1', (0.6, 0.9, 2.9))
	b.point('fire2', (-0.9, 0.4, 1.0))
	camp.live(4, work=2)
	camp.packs()


def _hung_shield(camp, place, facing, made_of):
	"""A round shield hung with its face `facing` degrees round from the front"""
	disc = lathe([(0.27, -0.02), (0.28, 0.03), (0.18, 0.07), (0, 0.10)], 13).turned(x=78, z=facing)
	camp.b.put(disc.to(place), made_of)
	camp.b.put(ball(0.065, 7, 4).moved(0, -0.10, 0.02).turned(z=facing).to(place), camp.copper)
	camp.b.put(ring(0.27, 0.024, 13, 5).turned(x=-12, z=facing).to(place), camp.copper)


def _quintain(camp):
	"""The dummy they ride at: a shield on one end of an arm, a sack on the other, and it hits back"""
	b = camp.b
	camp.pole((0, -0.12, -0.1), (0.02, -0.12, 2.35), 0.10, banded('#a5532f', ((1.5, CREAM), (1.62, SKY), (1.74, CREAM))), bend=0.01)
	for degrees in (40, 160, 280):
		b.put(tube([on_ring(degrees, 0.48, -0.05, (0, -0.12)), (0, -0.12, 0.62)], 0.045, 6, 0), camp.dark)
	arm = b.joint('arm', (0.02, -0.12, 2.12))
	b.put(tube([(-0.92, -0.12, 2.06), (0, -0.12, 2.16), (0.92, -0.12, 2.06)], [0.05, 0.075, 0.05], 7, 3), camp.red, on=arm)
	b.put(lathe([(0.15, -0.10), (0.17, 0), (0.15, 0.10)], 9).moved(0.02, -0.12, 2.14), camp.copper, on=arm)
	shield = lathe([(0.44, -0.02), (0.45, 0.03), (0.30, 0.09), (0.0, 0.12)], 16).turned(x=90)
	b.put(shield.moved(-0.80, -0.20, 1.72), canvas(OWNER, DEEP_OWNER, PALE_OWNER, patches=0), on=arm, team=True, fine=1.4)
	b.put(ring(0.44, 0.035, 16, 5).moved(-0.80, -0.20, 1.72), camp.copper, on=arm)
	b.put(ball(0.10, 8, 5).moved(-0.80, -0.30, 1.72), camp.copper, on=arm)
	b.put(tube([(-0.80, -0.14, 1.60), (-0.80, -0.12, 2.08)], 0.035, 5, 0), camp.timber, on=arm)
	b.put(tube([(0.82, -0.12, 2.06), (0.82, -0.12, 1.70)], 0.022, 5, 0), camp.cord, on=arm, fine=0.6)
	camp.sack((0.82, -0.12, 1.22), 0.52, camp.hide, seed=1, on=arm)
	for i in range(5):
		camp.plume((0.02, -0.12, 2.30), (math.cos(i * 1.26) * 0.6, math.sin(i * 1.26) * 0.6, 0.7), 0.42, 0.14, CREAM, RUST, on=arm)
	camp.moves(lambda t: {'arm': dict(turn=(0, 0, 16 * wave(t, 1) - 14))}, lambda t: {'arm': dict(turn=(0, 0, -360 * float(ease(min(t * 1.35, 1.0)))))})


def _lance_shed(camp):
	"""A lean-to of the owner's cloth over racked lances and shields"""
	b = camp.b
	tips = [spot(-0.28, 1.50, 3.25), spot(1.55, 0.98, 2.95), spot(1.62, -0.16, 1.72), spot(0.10, 0.50, 1.95)]
	feet = [(-0.18, 1.28, -0.1), (1.32, 1.02, -0.1), (1.46, -0.02, -0.1), (0.12, 0.56, -0.1)]
	for i, (tip, foot) in enumerate(zip(tips, feet)):
		way = tip - foot
		camp.pole(foot, tip + unit(way) * 0.12, 0.065, camp.red, ends='copper' if i < 2 else 'horn', seed=i)
		camp.lashing(tip, way, 0.085, 0.12)
	d, c, b_, a = tips[3], tips[2], tips[1], tips[0]
	camp.sail([a, b_, c, d], camp.owned, sag=0.26, pull=0.13, team=True, breath=0.08)
	camp.guy(tips[0], (-0.62, 1.86, 0))
	camp.hawk(tips[3] + (-0.03, 0, 0.30), 0.55, 150)
	camp.guy(tips[1], (1.86, 1.40, 0))
	for z in (0.62, 1.12):
		b.put(tube([(0.05, 1.12, z), (1.22, 0.86, z)], 0.045, 6, 0), camp.timber)
	for i in range(5):
		x = 0.16 + i * 0.22
		lean = 0.04 * ((i % 3) - 1)
		y = 1.02 - x * 0.22
		b.put(tube([(x, y, 0.02), (x + lean, y + 0.08, 2.05 + 0.1 * (i % 2))], 0.028, 5, 0), camp.timber)
		b.put(lathe([(0.0, -0.05), (0.055, 0.02), (0.03, 0.18), (0, 0.32)], 6).scaled(1, 0.5, 1).moved(x + lean, y + 0.08, 2.05 + 0.1 * (i % 2)), camp.copper)
	for x, y, turn, stuff_ in ((0.98, 0.50, 24, camp.sky), (1.26, 0.36, 40, camp.rust)):
		disc = lathe([(0.34, -0.02), (0.35, 0.03), (0.22, 0.08), (0, 0.11)], 14).turned(x=74, z=turn)
		b.put(disc.moved(x, y, 0.36), stuff_)
		b.put(ball(0.08, 7, 4).moved(0, -0.10, 0).turned(z=turn).moved(x, y, 0.38), camp.copper)


# ---------------------------------------------------------------- the heroes

@building()
def skyburial(b):
	"""Two horns as tall as three men, and between them, hung on ropes in a ring of bronze, a storm that was caught"""
	camp = Camp(b)
	middle = spot(0, 0.10, 2.95)
	camp.deck((0, 0.10), 2.35, 2.15, 0.55, round_=True, seed=6)
	for degrees in range(30, 390, 60):
		camp.pole(on_ring(degrees, 1.22, -0.1, (0, 0.1)), on_ring(degrees, 1.00, 0.50, (0, 0.1)), 0.07, camp.dark, ends=None)
	b.put(plank(1.0, 0.30, 0.08, 1).to((0, -1.18, 0.28)), camp.planks)
	for x in (-0.4, 0.4):
		camp.pole((x, -1.36, -0.05), (x, -0.86, 0.46), 0.045, camp.dark, ends=None)
	steps = ((0.55, 0.57), (-0.4, 0.57), (-0.88, 0.58), (-1.00, 0.52), (-1.10, 0.35), (-1.28, 0.33), (-1.38, 0.18), (-1.55, 0.03))
	camp.rug([(0, y, z) for y, z in steps], 0.78, camp.owned, 6, team=True)
	tips = []
	for side in (-1, 1):
		line = ((0.95, 0.18, -0.12), (1.38, 0.16, 0.9), (1.60, 0.12, 2.2), (1.38, 0.10, 3.5), (0.86, 0.10, 4.45), (0.52, 0.06, 5.1), (0.66, 0.0, 5.72))
		path = [(side * x, y, z) for x, y, z in line]
		b.put(tube(path, [0.24, 0.27, 0.24, 0.19, 0.14, 0.08, 0.012], 10, 4), camp.horn, fine=1.2)
		tips.append(spot(side * 0.55, 0.05, 5.2))
		for place, way in ((path[1], (0.3 * side, 0, 1)), (path[3], (-0.4 * side, 0, 1))):
			b.put(tube([np.array(place) - unit(np.array(way)) * 0.13, np.array(place) + unit(np.array(way)) * 0.13], 0.275 if place is path[1] else 0.215, 10, 0), camp.copper)
		# (props: a horn does not stand by itself)
		for y in (-0.85, 1.05):
			camp.pole((side * 1.50, y, -0.1), (side * 1.44, 0.13 + 0.12 * (1 if y > 0 else -1), 1.42), 0.055, camp.red, ends=None)
		camp.lashing((side * 1.47, 0.14, 1.34), (0.1 * side, 0, 1), 0.30, 0.22)
	_caught_storm(camp, middle, tips)
	# banners from the horns' bends, lines of flags from their tips to the ground
	for side in (-1, 1):
		camp.flag((side * 1.34, -0.24, 3.42), 0.56, 1.75, tail='swallow', much=6)
		camp.b.put(tube([(side * 1.40, 0.06, 3.46), (side * 1.34, -0.30, 3.42)], 0.035, 6, 0), camp.red)
		for x, y in ((1.72, -1.55), (1.66, 1.75)):
			end = spot(side * x, y, 0)
			lean = unit(end * (0.25, 0.25, 0) + UP)
			camp.bunting(tips[1 if side > 0 else 0] + (side * 0.04, 0.14 * np.sign(y), -0.2), end + lean * 0.40, 9, 0.22, 0.20)
			b.put(tube([(0, 0, -0.1), (0, 0, 0.5)], [0.035, 0.05], 6, 0).aimed(lean).to(end), camp.red)
	# what is brought to it
	bowl = lathe([(0.0, 0.0), (0.16, 0.02), (0.26, 0.16), (0.22, 0.17), (0.0, 0.10)], 10)
	for x, y, filling in ((-0.68, -0.42, ball_of_fruit()), (0.70, -0.40, glow('#ff8a3a', '#ffe08a'))):
		b.put(bowl.moved(x, y, 0.56), camp.copper)
		b.put(ball(0.18, 8, 4, 0.5).moved(x, y, 0.70), filling)
	camp.sack((-0.76, 0.50, 0.55), 0.34, seed=1)
	camp.drum((0.74, 0.55, 0.75), 0.22, 0.36, tilt=90, laces=6)
	for x in (-0.62, -0.42, 0.42, 0.62):
		camp.plume((x, 0.92, 0.55), (x * 0.4, 0.15, 1), 0.85, 0.20, CREAM, SKY)
	b.point('fire1', (0.70, -0.40, 0.85))
	b.point('fire2', (0, 0.1, 0.7))
	b.point('smoke1', (0, 0.1, 1.2))
	b.point('door', (0, -1.5, 0.1))
	camp.live(6)
	camp.packs()


def _caught_storm(camp, middle, tips):
	b = camp.b
	hung = b.joint('ring', middle)
	b.put(ring(0.92, 0.085, 26, 8, flat=1.3).to(middle), metal(COPPER, dark='#4f8f7c', rust=0.3, shine=True), on=hung, fine=1.2)
	stud = ball(0.075, 7, 4)
	b.many(stud, camp.copper, [at(middle + (math.cos(a) * 0.92, -0.10, math.sin(a) * 0.92)) for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)], on=hung)
	for side, tip in zip((-1, 1), tips):
		camp.rope(tip, middle + (side * 0.62, 0, 0.72), 0.0, 0.032)
		camp.rope(spot(side * 1.56, 0.1, 2.35), middle + (side * 0.90, 0, -0.16), 0.02, 0.032)
	storm = b.joint('storm', middle, 'ring')
	cloudy = ball(0.44, 16, 10).roughened(0.10, 0.22, 4)
	b.put(cloudy.to(middle), storm_paint(), on=storm, fine=1.3)
	# (the net that holds it)
	for i in range(3):
		b.put(ring(0.56, 0.022, 20, 5).turned(z=60 * i).to(middle), camp.copper, on=storm)
	b.put(ring(0.57, 0.024, 20, 5).turned(x=90).to(middle), camp.copper, on=storm)
	for side in (-1, 1):
		for z in (-1, 1):
			camp.b.put(tube([middle + (side * 0.62, 0, z * 0.62), middle + (side * 0.36, 0, z * 0.42)], 0.020, 5, 0), camp.cord, on=hung, fine=0.6)
	for x in (-0.5, 0, 0.5):
		foot = middle + (x, 0, -math.sqrt(0.92 ** 2 - x * x) - 0.05)
		camp.chimes(foot, 5, 0.10, 0.40, base='ring')
	for x in (-0.25, 0.25):
		camp.plume(middle + (x, -0.02, -0.98), (x * 0.4, 0, -1), 0.5, 0.15, CREAM, RUST, on='ring', up=(0, 1, 0))
	b.point('light1', middle + (0, -0.5, 0), 'ring')
	b.point('storm1', middle, 'storm')
	camp.moves(lambda t: {'ring': dict(turn=(0, 0, 9 * wave(t, 1)), move=(0, 0, 0.04 * wave(t, 2))), 'storm': dict(turn=(0, 0, 360 * t))})


@stuff
def storm_paint(t):
	"""A cloud with its lightning still in it"""
	swell, vein = t.clouds(0.20, 1, 3), t.veins(0.22, 0.028, 5, octaves=3)
	t.lay('#5a86b8')
	t.lay('#cfe8f6', span(swell, 0.50, 0.75))
	t.lay('#3a4f8c', span(1 - swell, 0.55, 0.80) * 0.8)
	t.lay('#f2fcff', vein)
	t.shine('#8fdcff', np.clip(vein * 1.0 + span(swell, 0.55, 0.8) * 0.35 + 0.12, 0, 1))
	t.raise_((swell - 0.5) * 0.04)
	t.crisp[:] = 0.8


# ---------------------------------------------------------------- what is found out

@building()
def bonecarver(b):
	"""A loft on stilts whose roof is one great folded wing, feather over feather; hides stretched and a grindstone under it"""
	camp = Camp(b)
	floor = 1.92
	# stilts and floor
	for x, y, tx, ty in ((-1.18, -0.92, -0.90, -0.62), (1.22, -0.92, 0.94, -0.62), (1.20, 1.12, 0.92, 0.86), (-1.18, 1.12, -0.90, 0.86)):
		foot, tip = spot(x, y, -0.1), spot(tx, ty, floor + 0.10)
		camp.pole(foot, tip + unit(tip - foot) * 0.12, 0.085, camp.dark, ends=None)
		camp.lashing(tip - (0, 0, 0.12), tip - foot, 0.115, 0.18)
	for y in (-0.62, 0.86):
		b.put(tube([(-1.15, y, floor - 0.08), (1.15, y, floor - 0.08)], 0.065, 7, 0), camp.red)
	camp.deck((0, 0.12), 2.25, 1.75, floor + 0.05, seed=8)
	# the wing: a ridge that rises down the wind, a slope to each side of it
	ridge = [spot(-1.45, 0.62, 3.05), spot(-0.55, 0.60, 3.95), spot(0.55, 0.62, 4.45), spot(1.62, 0.70, 4.80)]
	b.put(tube(ridge, [0.05, 0.085, 0.085, 0.045], 8, 5), camp.red)
	line = curve(ridge, 8)
	eave = curve([spot(-1.62, -0.98, 2.20), spot(-0.6, -1.12, 2.62), spot(0.5, -1.10, 2.86), spot(1.75, -0.92, 3.05)], 8)
	back = curve([spot(-1.45, 1.42, 2.30), spot(-0.5, 1.50, 2.72), spot(0.6, 1.50, 2.95), spot(1.65, 1.40, 3.10)], 8)
	for x in (-0.92, 0.92):
		camp.pole((x, -0.62, floor), (x * 1.02, -0.80, 2.78 if x < 0 else 3.22), 0.055, camp.red, ends=None)
	camp.pole((-0.95, 0.62, floor), (-0.98, 0.61, 3.52), 0.075, camp.red, ends=None)
	camp.pole((0.95, 0.64, floor), (0.98, 0.64, 4.58), 0.075, camp.red, ends=None)
	_wing_side(camp, line, eave, 1)
	_wing_side(camp, line, back, -1)
	# (long feathers where the wing ends)
	for i in range(6):
		way = (0.9 + 0.05 * i, -0.75 + 0.22 * i, 0.42 - 0.10 * abs(i - 2))
		camp.plume(ridge[-1] + (-0.12, -0.10 + 0.05 * i, -0.04), way, 0.95 - 0.06 * abs(i - 2), 0.24, SKY if i % 2 else CREAM, INDIGO, bend=-0.12)
	camp.horns(ridge[0] + (-0.02, -0.12, 0.05), 0.55, facing=-62, tilt=-10)
	_loft_life(camp, floor)
	_grindstone(camp)
	b.point('door', (0, -1.3, 0.1))
	b.point('smoke1', (0.4, 0.3, 4.6))
	b.point('fire1', (0.2, -0.5, 3.9))
	b.point('fire2', (-0.9, -0.5, 3.2))
	camp.live(4, work=2)
	camp.packs()


def _wing_side(camp, line, eave, side):
	"""One slope of the wing: a skin of cloth, on it rows of feathers from the eave up to the ridge. `side`: 1 the front one, -1 the back"""
	count = len(line) - 1

	def place(u, v):
		if side < 0:
			u = 1 - u
		row = u * count
		low = np.floor(row).astype(int).clip(0, count - 1)
		part = (row - low)[..., None]
		top = line[low] * (1 - part) + line[low + 1] * part
		foot = eave[low] * (1 - part) + eave[low + 1] * part
		return top + (foot - top) * v[..., None] * 0.92 + UP * (0.20 * hill(v))[..., None] - UP * 0.04
	camp.panel(place, 10, 5, camp.rust, thick=0.035, hems='b', breath=0)
	# (each: how far down it begins, how many, how long)
	rows = ((0.62, 12, 0.66), (0.28, 12, 0.80), (-0.03, 11, 0.76)) if side > 0 else ((0.55, 9, 0.70), (-0.02, 9, 0.98))
	kinds = feather(CREAM, SKY, 0.30), feather('#f1e3c6', RUST, 0.32)
	owners = feather(OWNER, '#707070', 0.30)
	wide = 0.42 if side > 0 else 0.54
	for r, (share, many, long) in enumerate(rows):
		for i in range(many):
			u = (i + 0.5 + 0.25 * (r % 2)) / (many + 0.25)
			quill, below = (place(np.array(u if side > 0 else 1 - u), np.array(v)) for v in (share, share + 0.36))
			out = unit(np.cross(line[-1] - line[0], below - quill))
			out = out if out[2] > 0 else -out
			owned = r == 1 and (side > 0 or i % 2 == 0)

			def lies(p, q, long=long):
				half = wide * np.maximum(np.sin(np.clip(q * 0.94 + 0.06, 0, 1) ** 0.8 * math.pi) ** 0.55, 0.05)
				return np.stack([(p - 0.5) * half, 0.05 * hill(q) - 0.10 * q ** 2 - np.abs(p - 0.5) * half * 0.30, q * long], -1)
			askew = 0.25 + 0.10 * ((i * 7 + r) % 3 - 1)
			way = unit(below - quill) + (askew, 0, 0) + out * 0.06
			form = sheet(lies, 2, 5, 0.02, 70).aimed(way, out).to(quill + out * (0.05 + 0.03 * (2 - r)))
			camp.b.put(form, owners if owned else kinds[(i + r) % 2], team=owned, fine=0.9)


def _loft_life(camp, floor):
	"""What is done up there and hung beneath: hides on frames, bundles of feathers, a ladder"""
	camp.ladder((-0.35, -1.62, -0.05), (-0.30, -0.80, floor + 0.35), 0.44, 7)
	for x, y, seed in ((-0.62, 0.30, 1), (0.55, 0.42, 2)):
		camp.basket((x, y, floor + 0.05), 0.62)
		for i in range(5):
			colour, tip = (CREAM, '#d8b06a', '#9fc4d4')[(i + seed) % 3], (RUST, INDIGO, DARK)[i % 3]
			camp.plume((x + 0.05 * (i - 2), y, floor + 0.36), (0.22 * (i - 2), -0.12 + 0.1 * (i % 2), 1), 0.55, 0.15, colour, tip)
	camp.bundle((0.10, -0.42, floor + 0.17), 0.8, 0.13, 12, camp.sky)
	_stretched_hide(camp, (-1.36, 0.10), -78, '#c98a4c')
	_stretched_hide(camp, (0.02, 1.32), 180, '#a8683a')


def _stretched_hide(camp, place, facing, colour):
	"""A hide laced into a frame, leaning on the stilts"""
	def put(form, made_of, **more):
		camp.b.put(form.turned(x=-14).turned(z=facing).to((*place, 0)), made_of, **more)
	for side in (-1, 1):
		put(tube([(side * 0.62, 0, 0.0), (side * 0.56, 0, 1.62)], 0.045, 6, 0), camp.timber)
	for high in (0.22, 1.48):
		put(tube([(-0.70, 0, high), (0.70, 0, high)], 0.045, 6, 0), camp.timber)
	outline = [(-0.36, 1.30), (0.36, 1.30), (-0.42, 0.38), (0.42, 0.38), (0, 1.26), (0, 0.44)]

	def lies(u, v):
		# (its legs at the corners, drawn in at its flanks)
		half = np.interp(v, (0, 0.10, 0.35, 0.65, 0.9, 1.0), (0.37, 0.33, 0.26, 0.29, 0.38, 0.43))
		drawn = 0.10 * hill(u) * np.sign(0.5 - v) * np.abs(2 * v - 1) ** 4
		return np.stack([(u - 0.5) * 2 * half, 0.03 * hill(u) * hill(v), 1.32 - v * 0.95 - drawn], -1)
	put(hemmed(sheet(lies, 6, 10, 0.035, 70), 'lrtb'), leather(colour, hair=0.5, worn=1.0))
	for x, z in outline:
		if abs(x) > 0.2:
			put(tube([(x, 0, z), (np.sign(x) * 0.58, 0, z + 0.05)], 0.014, 4, 0), camp.cord, fine=0.5)
		elif x == 0:
			put(tube([(0, 0, z), (0, 0, 1.46 if z > 0.8 else 0.24)], 0.014, 4, 0), camp.cord, fine=0.5)


def _grindstone(camp):
	"""A wheel of stone turned by the wind: a belt goes up to a wind-wheel at the loft's corner"""
	b = camp.b
	place = spot(0.66, -0.55, 0.78)
	wheel = b.joint('stone', place)
	disc = lathe([(0.0, -0.09), (0.36, -0.09), (0.40, -0.06), (0.40, 0.06), (0.36, 0.09), (0, 0.09)], 16).turned(x=90)
	b.put(disc.to(place), stone_paint('#9aa3a8', worn=1.0), on=wheel)
	b.put(tube([place - (0, 0.30, 0), place + (0, 0.30, 0)], 0.045, 6, 0), camp.copper, on=wheel)
	for i in range(3):
		b.put(tube([(0, -0.14, 0), (0.16, -0.14, 0)], 0.03, 5, 0).turned(y=120 * i).to(place), camp.red, on=wheel)
	for y in (-0.24, 0.24):
		for x in (-0.30, 0.30):
			b.put(tube([(place[0] + x, place[1] + y, -0.06), (place[0], place[1] + y, place[2] + 0.06)], 0.045, 6, 0), camp.timber)
	b.put(box(0.66, 0.30, 0.16, 0.03).moved(place[0], place[1], 0.18), camp.planks)

	def turning(speed):
		return lambda t: {'stone': dict(turn=(0, -360 * t * speed, 0))}
	camp.moves(turning(1), turning(4))
	top = spot(1.52, -0.55, 2.42)
	b.put(tube([(1.02, -0.36, 2.02), top + (0, 0.1, 0)], [0.06, 0.05], 6, 0), camp.red)
	camp.windwheel(top + (0.02, -0.16, 0), 0.52, 5, turns=1, fast=3, stuffs=[camp.gold, camp.sky])
	for side in (-1, 1):
		b.put(tube([place + (side * 0.10, 0.29, 0.0), top + (side * 0.06, 0.0, 0)], 0.016, 4, 0), camp.cord, fine=0.5)
	b.point('spark1', place + (-0.2, -0.05, 0.40))


# ---------------------------------------------------------------- magic

@stuff
def drum_skin(t, radius, beaten=0.5):
	"""A drum's head: rays of red round a sun, between rings, worn pale where it is beaten"""
	leather('#ecd3a2', worn=0.3, patched=0.5)(t)
	# (its own z runs from its edge to its middle)
	out = (t.z.max() - t.z) / radius
	angle = t.x / max(float(np.abs(t.x).max()), 1e-3)
	rays = np.abs(np.mod(angle * 14, 1) - 0.5) * 2
	between_ = span(out, 0.50, 0.51) * (1 - span(out, 0.80, 0.81))
	t.lay(RUST, between_ * (1 - span(rays - (1 - (out - 0.5) / 0.3), -0.04, 0.04)) * 0.95)
	for where, colour in ((0.50, INDIGO), (0.83, SKY), (0.30, RUST)):
		t.lay(colour, (1 - span(np.abs(out - where), 0.018, 0.028)) * 0.95)
	t.lay('#fff2d2', (1 - span(out, 0.10, 0.34)) * beaten)


@building()
def skindrum(b):
	"""A drum as large as a room, turned up to the sky on a cradle of tusks under a flying hood, two beams to beat it with"""
	camp = Camp(b)
	middle, radius, tilt = spot(0, 0.12, 1.72), 1.12, 34
	body = canvas(OWNER, DEEP_OWNER, PALE_OWNER, patches=0, seam=0.4, stripe='#9c9c9c')
	camp.drum(middle, radius, 1.15, tilt=tilt, head=drum_skin(radius), body=body, team=True, laces=12)
	# the cradle
	for side in (-1, 1):
		front = [(side * 0.62, -0.92, -0.10), (side * 1.10, -0.62, 0.70), (side * 1.34, -0.25, 1.60), (side * 1.30, -0.10, 2.25)]
		behind = [(side * 0.70, 1.22, -0.10), (side * 1.02, 0.95, 0.60), (side * 1.28, 0.42, 1.55), (side * 1.36, 0.22, 2.0)]
		for path in (front, behind):
			b.put(tube(path, [0.13, 0.13, 0.09, 0.015], 8, 4), camp.horn)
		b.put(tube([(side * 0.95, -0.80, 0.42), (side * 0.92, 1.05, 0.42)], 0.075, 7, 0), camp.dark)
		camp.lashing((side * 0.96, -0.76, 0.42), (0, 1, 0), 0.13, 0.16)
	for y in (-0.62, 0.90):
		b.put(tube([(-1.12, y, 0.48), (0, y, 0.40), (1.12, y, 0.48)], 0.075, 7, 2), camp.red)
	_drum_hood(camp)
	_beaters(camp, middle, tilt)
	# small ones beside it
	camp.drum((-1.16, -1.22, 0.36), 0.30, 0.62, tilt=78, facing=20, laces=8, body=camp.sky)
	camp.drum((-0.66, -1.44, 0.26), 0.21, 0.44, tilt=82, facing=-10, laces=7)
	camp.drum((1.14, -1.24, 0.42), 0.27, 0.74, tilt=80, facing=-24, laces=8, body=camp.gold)
	b.point('beat1', middle + (0, -0.55, 0.40))
	b.point('door', (0, -1.6, 0.1))
	b.point('smoke1', (0.1, 0.7, 4.3))
	b.point('fire1', (0.5, 0.5, 3.75))
	b.point('fire2', (-0.7, 0.6, 3.5))
	camp.live(4, work=2)
	camp.packs()


def _drum_hood(camp):
	"""Cloth on five poles behind the drum and over it, thrown up to the front"""
	peak = spot(0.10, 0.85, 4.15)
	eaves = [spot(1.72, -0.20, 3.20), spot(1.45, 1.30, 2.45), spot(0.10, 1.72, 2.20), spot(-1.35, 1.30, 2.40), spot(-1.66, -0.20, 3.05)]
	feet = [(1.46, 0.10, -0.1), (1.30, 1.35, -0.1), (0.08, 1.62, -0.1), (-1.26, 1.35, -0.1), (-1.46, 0.10, -0.1)]
	for i, (tip, foot) in enumerate(zip(eaves, feet)):
		way = tip - foot
		camp.pole(foot, tip + unit(way) * 0.18 + unit(way * (1, 1, 0)) * 0.05, 0.065, camp.red, ends='horn' if i in (0, 4) else 'copper', seed=i)
		camp.lashing(tip + unit(way) * 0.02, way, 0.085, 0.13)
	eaves = [eave - unit((eave - peak) * (1, 1, 0)) * 0.07 for eave in eaves]
	cream = canvas(CREAM, RUST, GOLD, patch='#d9b780')
	edges = camp.roof(peak, eaves, [camp.gold, cream], dip=0.12, belly=0.05, closed=False, scallop=0.20, across=7, collar=0.10)
	for i, edge in enumerate(edges):
		owned = i in (0, 3)
		camp.valance(edge, camp.owned if owned else camp.sky, 0.28, 4, team=owned)
	near = [peak + (-0.12, -0.02, 0), peak + (0.12, -0.02, 0), eaves[0] + (0, 0, 0.03), eaves[4] + (0, 0, 0.03)]
	camp.sail(near, camp.owned, sag=0.10, pull=0.10, team=True, breath=0.05)
	camp.pole((0.10, 1.48, -0.1), peak + (0, -0.10, 0.42), 0.085, camp.red, sides=8)
	camp.lashing(peak + (0, 0.02, 0.06), (0, -0.1, 1), 0.125, 0.20)
	camp.streamer(peak + (0, -0.09, 0.36), 1.25, 0.30, camp.rust)
	for i, side in ((0, 1), (4, -1)):
		camp.guy(eaves[i] + (side * 0.05, 0, 0.1), (side * 1.78, -1.25, 0))
		camp.chimes(eaves[i] + (0, 0.04, -0.06), 5, 0.11, 0.40)
	camp.lantern(eaves[1] + (0, 0, -0.04), 0.9, light='light1')
	camp.lantern(eaves[3] + (0, 0, -0.04), 0.9, light='light2')


def _beaters(camp, middle, tilt):
	"""Two beams on the cradle's sides, a ball of hide at the end of each, that fall on the drum's head by turns"""
	b = camp.b
	out = spot(0, -math.cos(math.radians(tilt)), math.sin(math.radians(tilt)))
	face = middle + out * 0.63
	for side in (-1, 1):
		pivot = spot(side * 1.20, -0.62, 1.12)
		head = face + (side * 0.34, 0, 0) + out * 0.42
		name = b.joint('beater%d' % (1 if side < 0 else 2), pivot)
		b.put(tube([pivot, between(pivot, head, 0.5) + out * 0.10, head], [0.055, 0.045, 0.04], 7, 3), camp.red, on=name)
		b.put(ball(0.17, 10, 7).to(head), camp.hide, on=name)
		b.put(tube([head - (0.18 * side, 0, 0), head + (0.18 * side, 0, 0)], 0.09, 8, 0), camp.cord, on=name)
		camp.lashing(pivot, (side, 0, 0.2), 0.11, 0.22)
		b.put(tube([(side * 1.12, -0.58, 0.55), pivot], 0.06, 6, 0), camp.dark)
		# (it falls about the line across its arm and the way to the drum)
		axis = Vector(np.cross(head - pivot, -out)).normalized()

		def turned(degrees, axis=axis):
			return tuple(math.degrees(angle) for angle in Matrix.Rotation(math.radians(degrees), 3, axis).to_euler())

		def rests(t, name=name, side=side, turned=turned):
			return {name: dict(turn=turned(3 * wave(t, 1, 0.25 * side)))}

		def beats(t, name=name, side=side, turned=turned):
			since = (t * 2 + (0.5 if side > 0 else 0)) % 1
			falls = math.sin(since / 0.22 * math.pi) * 14 if since < 0.22 else -10 * math.sin((since - 0.22) / 0.78 * math.pi)
			return {name: dict(turn=turned(falls))}
		camp.moves(rests, beats)


# ---------------------------------------------------------------- the birds

@building()
def vultureroost(b):
	"""A ship's mast with no ship: three great nests on its arms, one over another, a sail to tell the birds the wind"""
	camp = Camp(b)
	foot, tip = spot(-0.08, 0.10, -0.1), spot(0.16, 0.10, 6.0)

	def up_mast(height):
		return between(foot, tip, (height + 0.1) / 6.1)
	paint = banded('#8f4a2e', ((1.3, CREAM), (1.45, SKY), (1.6, CREAM), (4.3, CREAM), (4.42, RUST)), 0.12)
	b.put(tube([foot, up_mast(2), up_mast(4), tip], [0.17, 0.15, 0.12, 0.07], 10, 3), paint)
	b.put(lathe([(0.08, -0.05), (0.12, 0.03), (0.07, 0.12), (0, 0.30)], 8).to(tip), camp.copper)
	# what holds it: a cross of beams on little wheels, legs up from them
	for degrees in (45, 135, 225, 315):
		out = on_ring(degrees, 1.45, 0.24, (0, 0.1))
		b.put(tube([(0, 0.1, 0.30), out], [0.10, 0.075], 7, 0), camp.dark)
		camp.pole(out + (0, 0, 0.02), up_mast(1.55), 0.06, camp.red, ends=None)
		camp.wheel(out + unit(out * (1, 1, 0)) * 0.05, 0.24, facing=degrees + 90, spokes=5, thick=0.05)
	camp.lashing(up_mast(1.50), (0, 0, 1), 0.21, 0.30)
	places = ((spot(-0.98, -0.28, 2.15), 0.66, 1), (spot(1.00, 0.08, 3.35), 0.58, 2), (up_mast(5.02), 0.50, 3))
	for middle, size, seed in places:
		if seed < 3:
			_nest_arm(camp, up_mast, middle, size)
		_nest(camp, middle, size, seed)
	_roost_sail(camp, up_mast)
	camp.streamer(tip - (0, 0, 0.12), 1.35, 0.32)
	_climbing_net(camp, up_mast)
	# meat hung to dry for them, bones under the nests
	for x in (0.86, 1.14):
		piece = b.joint(camp.named('meat'), (x, 0.24, 3.05))
		b.put(tube([(x, 0.24, 3.16), (x, 0.24, 2.85)], 0.016, 4, 0), camp.cord, on=piece, fine=0.5)
		b.put(tube([(x, 0.24, 2.88), (x, 0.24, 2.66), (x, 0.24, 2.36)], [0.04, 0.12, 0.05], 7, 3), leather('#b8483a', worn=0.8), on=piece)
		camp.moves(lambda t, piece=piece, x=x: {piece: dict(turn=(7 * wave(t, 2, x), 5 * wave(t, 1, x), 0))})
	for i, (x, y) in enumerate(((-0.9, -0.75), (-0.62, -0.98), (0.95, 0.62))):
		knuckled = tube([(-0.20, 0, 0), (-0.13, 0, 0), (0.13, 0, 0), (0.20, 0, 0)], [0.055, 0.03, 0.03, 0.06], 6, 0)
		b.put(knuckled.turned(z=50 * i).moved(x, y, 0.05), camp.bone)
	b.point('door', (0, -1.5, 0.1))
	b.point('smoke1', (0.1, 0.1, 5.6))
	b.point('fire1', (0.1, 0.1, 5.3))
	b.point('fire2', (-0.98, -0.28, 2.5))
	b.point('fire3', (1.0, 0.08, 3.7))
	camp.live(4)
	camp.packs()


def _nest_arm(camp, up_mast, middle, size):
	"""The arm that bears a nest, its strut below and its rope above"""
	b = camp.b
	root = up_mast(middle[2] - 0.10)
	end = middle + unit((middle - root) * (1, 1, 0)) * size * 0.8 - (0, 0, 0.06)
	b.put(tube([root - (end - root) * 0.22, root, end], [0.06, 0.085, 0.05], 7, 2), camp.red)
	camp.lashing(root, (0.2, 0, 1), 0.19, 0.26)
	b.put(tube([up_mast(middle[2] - 0.95), between(root, end, 0.66)], 0.05, 6, 0), camp.red)
	camp.rope(end - (0, 0, 0.02), up_mast(middle[2] + 1.25), 0.0, 0.028)


def _nest(camp, middle, size, seed):
	"""A bowl of branches as wide as a bed: sticks laid round and round, down in it, eggs"""
	b = camp.b
	bowl = lathe([(0.10, -0.22), (0.62, -0.14), (0.92, 0.10), (0.98, 0.26), (0.80, 0.30), (0.62, 0.12), (0, 0.04)], 13)
	b.put(bowl.scaled(size).to(middle), thatch('#8a6a40', 0.3))
	stick = tube([(-0.5, 0, 0), (0, 0.05, 0.03), (0.5, -0.02, 0)], [0.045, 0.040, 0.018], 4, 1)
	random = np.random.RandomState(seed)
	places = []
	for _ in range(34):
		degrees, high = random.uniform(0, 360), random.uniform(-0.16, 0.30)
		reach = (0.74 + 0.26 * math.sin(min((high + 0.2) / 0.4, 1) * 1.5)) * size
		turn = degrees + 90 + random.uniform(-26, 26)
		places.append(at(on_ring(degrees, reach, high * size) + middle, z=turn, y=random.uniform(-16, 16), size=size * random.uniform(0.8, 1.35)))
	b.many([stick, stick.scaled(1.2, 1, 0.8), stick.mirrored()], wood('#7a5a3c', along='z', worn=0.8), places, fine=0.7)
	b.put(ball(0.60, 10, 5, 0.35).roughened(0.05, 0.14, seed).scaled(size).to(middle + (0, 0, 0.12 * size)), camp.fleece)
	egg = lathe([(0.0, 0.0), (0.12, 0.04), (0.17, 0.16), (0.12, 0.32), (0.05, 0.39), (0, 0.40)], 9, smooth=1)
	for i in range(3 if seed < 3 else 2):
		place = on_ring(120 * i + 40 * seed, 0.22 * size, 0.22 * size) + middle
		shell = stone_paint(('#cfe0e2', '#e7d6b8', '#9fc3cf')[(i + seed) % 3], cracked=0.0, rough=0.3)
		b.put(egg.turned(x=20 * (i - 1), y=16).scaled(1.15 * size).to(place), shell)
	for i in range(4):
		degrees = 80 * i + 30 * seed
		camp.plume(on_ring(degrees, 0.80 * size, 0.22 * size) + middle, on_ring(degrees, 1, 0.9), 0.42, 0.13, '#7f93b8' if i % 2 else CREAM, INDIGO)


def _roost_sail(camp, up_mast):
	"""From a yard down to the beams, bellied to the front"""
	yard = up_mast(4.55)
	left, right = yard + (-1.05, -0.22, -0.12), yard + (0.50, -0.16, 0.14)
	camp.b.put(tube([left - (0.12, 0, 0.01), yard + (0, -0.17, 0), right + (0.12, 0, 0.02)], [0.04, 0.065, 0.04], 7, 2), camp.red)
	low_right, low_left = spot(0.92, -0.96, 2.02), spot(-0.40, -1.18, 1.72)
	made_of = canvas(MID_OWNER, '#6a6a6a', '#ffffff', patches=0, bleached=0.2, seam=0.42, stripe='#7e7e7e', sign=('#ffffff', 0, 1.30, 0.62))
	camp.sail([left, right, low_right, low_left], made_of, sag=0.52, pull=0.12, across=10, down=10, way=(0.35, -0.9, 0.0), team=True, breath=0.12, fine=1.1)
	for share in (0.02, 0.26, 0.74, 0.98):
		held = between(left, right, share)
		camp.b.put(ring(0.075, 0.018, 8, 4).turned(z=90).to(held + (0, 0, -0.01)), camp.cord, fine=0.6)
	camp.rope(low_right, on_ring(315, 1.40, 0.30, (0, 0.1)), 0.0)
	camp.rope(low_left, on_ring(225, 1.40, 0.30, (0, 0.1)), 0.0)


def _climbing_net(camp, up_mast):
	"""A ladder of rope up the mast's back"""
	low, high = spot(-0.52, 0.98, 0.20), up_mast(4.1) + (-0.10, 0.10, 0)
	for x in (-0.20, 0.20):
		camp.rope(low + (x, 0, 0), high + (x * 0.5, 0, 0), 0.03, 0.026)
	for i in range(11):
		share = (i + 0.7) / 11.5
		place, half = between(low, high, share) - (0, 0, 0.03 * hill(share)), 0.24 * (1 - share * 0.5)
		camp.b.put(tube([place - (half, 0, 0), place + (half, 0, 0)], 0.026, 5, 0), camp.timber, fine=0.6)


# ---------------------------------------------------------------- the beasts and the great wagons

@building()
def breakingpen(b):
	"""A wagon of bare ribs half under its hood, and before it the pen of the great ram, fenced with tusks and hurdles"""
	camp = Camp(b)
	# the wagon: its length from side to side, at the back
	bed = 0.78
	middle = spot(0.08, 0.72, 0)
	for x in (-0.95, 1.12):
		for side in (-1, 1):
			camp.wheel((x, middle[1] + side * 0.80, 0.46), 0.46, facing=0 if side < 0 else 180, spokes=8)
		b.put(tube([(x, middle[1] - 0.82, 0.46), (x, middle[1] + 0.82, 0.46)], 0.06, 6, 0), camp.dark)
	for side in (-1, 1):
		b.put(tube([(-1.62, middle[1] + side * 0.42, 0.62), (1.72, middle[1] + side * 0.42, 0.62)], 0.07, 7, 0), camp.dark)
		b.put(plank(3.1, 0.34, 0.07, 4 + side).turned(x=90 - 10 * side).to((middle[0], middle[1] + side * 0.70, bed + 0.12)), camp.planks)
	camp.deck((middle[0], middle[1]), 3.05, 1.32, bed, seed=3)
	_wagon_hood(camp, middle, bed)
	_wagon_load(camp, middle, bed)
	_ram_pen(camp)
	b.point('door', (-0.3, -1.6, 0.1))
	b.point('smoke1', (0.6, 0.7, 2.9))
	b.point('smoke2', (-0.8, 0.7, 1.6))
	b.point('fire1', (0.7, 0.3, 2.7))
	b.point('fire2', (-0.6, 0.6, 1.5))
	camp.live(4)
	# (its hood lies on ribs, and falls with them)
	camp.cloths.clear()
	camp.packs()


def _wagon_hood(camp, middle, bed):
	"""Six ribs, three of them bare as a beast's; cloth over the others, rolled back from the rest"""
	b = camp.b

	def hoop(x, share, out=0.0):
		"""A place on a rib: `share` 0 its front foot, 1 its back one"""
		angle = math.pi * share
		rise = max(math.sin(angle), 0) ** 0.85
		return spot(x + 0.10 * (x - middle[0]) * rise, middle[1] - math.cos(angle) * (0.80 + out), bed + 0.18 + rise * (1.62 + out))
	stations = [middle[0] + off for off in (-1.42, -0.86, -0.28, 0.30, 0.88, 1.45)]
	for i, x in enumerate(stations):
		b.put(tube([hoop(x, share) for share in np.linspace(0, 1, 11)], 0.055, 7, 0), camp.horn if i < 3 else camp.timber)
		thorn = tube([(0, 0, -0.04), (0, 0, 0.20), (0.05 * (1 if i > 2 else -1), 0, 0.42)], [0.065, 0.05, 0.008], 6, 2)
		b.put(thorn.to(hoop(x, 0.5)), camp.horn if i % 2 == 0 else camp.copper)
	for share in (0.22, 0.5, 0.78):
		b.put(tube([hoop(x, share, -0.10) for x in stations], 0.035, 6, 0), camp.red)
	joins = (stations[2] + 0.22, stations[3] + 0.29, stations[4] + 0.29, stations[5] + 0.12)
	for i in range(3):
		left, right = joins[i], joins[i + 1]

		def over(u, v, left=left, right=right):
			# (from the back's foot over the ribs to the front's, sunk a little between two of them)
			angle = math.pi * (0.99 - 0.98 * v)
			rise = np.sin(angle) ** 0.85
			x = left + (right - left) * u + 0.012 * np.sin(v * 30)
			off = 0.055 + 0.055 * hill(u) * rise
			return np.stack([x + 0.10 * (x - middle[0]) * rise, middle[1] - np.cos(angle) * (0.80 + off), bed + 0.16 + rise * (1.64 + off)], -1)
		owned = i == 1
		camp.panel(over, 5, 14, camp.owned if owned else camp.gold, team=owned, hems='tb', breath=0.035, reach=0.8)
	roll = [hoop(stations[2] + 0.12, share, 0.13) for share in np.linspace(0.02, 0.98, 11)]
	b.put(tube(roll, 0.11, 8, 0, form=lambda angle, share: 1 + 0.12 * np.sin(angle * 3 + share * 9)), camp.gold)
	for share in (0.25, 0.5, 0.75):
		place = hoop(stations[2] + 0.12, share, 0.13)
		out = unit(place - (place[0], middle[1], bed + 0.4))
		b.put(ring(0.125, 0.022, 9, 4).turned(z=90).aimed(out, (1, 0, 0)).to(place), camp.cord, fine=0.6)


def _wagon_load(camp, middle, bed):
	"""Under the ribs: a bow of horn half made, a new wheel, bolts as long as a man"""
	b = camp.b
	x, y = middle[0] - 0.95, middle[1]
	bow = [(x - 0.05, y - 0.72, bed + 0.95), (x + 0.10, y - 0.36, bed + 0.72), (x + 0.12, y, bed + 0.66), (x + 0.10, y + 0.36, bed + 0.72), (x - 0.05, y + 0.72, bed + 0.95)]
	b.put(tube(bow, [0.02, 0.08, 0.10, 0.08, 0.02], 8, 4), camp.horn)
	b.put(box(0.5, 0.22, 0.60, 0.04).moved(x + 0.2, y, bed), camp.planks)
	camp.wheel((middle[0] - 0.22, y - 0.52, bed + 0.40), 0.38, facing=0, lean=-14)
	for i in range(4):
		place = spot(middle[0] - 0.35 + 0.02 * i, y + 0.16 + 0.14 * (i % 2), bed + 0.08 + 0.13 * (i // 2))
		b.put(tube([place, place + (1.6, 0, 0)], 0.045, 6, 0), camp.timber)
		b.put(lathe([(0.0, -0.05), (0.08, 0.02), (0.05, 0.16), (0, 0.32)], 6).turned(y=-90).to(place), camp.copper)
	camp.sack((middle[0] + 0.55, y - 0.30, bed), 0.46, seed=2)
	camp.basket((middle[0] + 1.05, y - 0.25, bed), 0.60, filled=camp.fleece)
	camp.lantern((middle[0] + 1.56, y - 0.60, bed + 1.35), 0.9, light='light1')


def _ram_pen(camp):
	"""Hurdles that lean out, tusks at the gate, the ram asleep, its trough and its saddle"""
	b = camp.b
	wattle = wood('#b08a58', along='z', worn=0.8)
	left = [(-1.72, 0.15), (-1.78, -0.62), (-1.45, -1.36), (-0.80, -1.72)]
	right = [(0.52, -1.74), (1.24, -1.46), (1.70, -0.82), (1.72, -0.10)]
	for a, c in [*zip(left, left[1:]), *zip(right, right[1:])]:
		a, c = spot(*a, 0), spot(*c, 0)
		out = unit(((a + c) / 2 - (0, -0.5, 0)) * (1, 1, 0))
		for share, high in ((0.04, 1.0), (0.5, 0.86), (0.96, 0.95)):
			place = between(a, c, share)
			camp.pole(place - (0, 0, 0.1), place + out * 0.16 + (0, 0, high), 0.045, camp.dark, ends=None)
		for i, high in enumerate((0.26, 0.42, 0.58, 0.74)):
			# (woven: before one stake and behind the next)
			weave = 0.045 * (1 if i % 2 else -1)
			path = [between(a, c, share) + out * (0.16 * high + weave * way) + (0, 0, high) for share, way in ((-0.04, 1), (0.25, -1), (0.5, 1), (0.75, -1), (1.04, 1))]
			b.put(tube(path, 0.050, 5, 1), wattle, fine=0.7)
	for side, x in ((-1, -0.68), (1, 0.42)):
		tusk = [(x, -1.74, -0.1), (x + side * 0.14, -1.78, 0.75), (x + side * 0.06, -1.74, 1.45), (x - side * 0.22, -1.70, 1.92)]
		b.put(tube(tusk, [0.11, 0.12, 0.08, 0.015], 8, 4), camp.horn)
	camp.ram((-0.30, -0.56, 0.0), 14, 0.95)
	camp.pole((1.70, -0.62, -0.1), (1.72, -0.68, 2.12), 0.06, camp.red)
	camp.flag((1.72, -0.76, 1.98), 0.44, 0.95, facing=0, much=6)
	trough = lathe([(0.0, 0.02), (0.20, 0.0), (0.27, 0.22), (0.22, 0.22), (0.16, 0.10), (0, 0.09)], 10).scaled(1.9, 1, 1)
	b.put(trough.turned(z=-32).moved(0.95, -0.92, 0.10), camp.planks)
	b.put(ball(0.20, 9, 4, 0.35).scaled(1.8, 0.9, 1).turned(z=-32).moved(0.95, -0.92, 0.26), thatch('#d3b04a', 0.3))
	for x, y in ((0.70, -0.78), (1.20, -1.06)):
		b.put(tube([(x, y, -0.05), (x, y, 0.16)], 0.05, 6, 0), camp.dark)
	rail = spot(-1.70, 0.52, 0.92), spot(-1.62, -0.28, 0.92)
	b.put(tube(rail, 0.045, 7, 0), camp.red)
	for end in rail:
		for side in (-1, 1):
			b.put(tube([end + (side * 0.20, 0, -1.0), end + (-side * 0.03, 0, 0.06)], 0.035, 6, 0), camp.dark)
	camp.saddle(between(*rail, 0.5), 96, camp.owned)


# ---------------------------------------------------------------- the tower

def _bow_arm(side, middle):
	return [middle + (side * x, y, z) for x, y, z in ((0.05, -0.10, 0), (0.48, -0.24, 0.04), (0.98, -0.16, 0.14), (1.36, 0.14, 0.24), (1.52, 0.42, 0.28))]


@building()
def impaler(b):
	"""Three poles lashed together as a tripod, and on their crossing a bow of rams' horns that takes two men to draw"""
	camp = Camp(b)
	knot = spot(0, 0.04, 4.05)
	feet = [on_ring(degrees, 1.0, -0.1) for degrees in (-76, 30, 150)]
	paint = banded('#a5532f', ((1.0, CREAM), (1.12, SKY), (1.24, CREAM), (3.4, CREAM), (3.52, RUST)))
	for foot in feet:
		camp.pole(foot, knot + unit(knot - foot) * 0.42, 0.105, paint, bend=0.012, sides=8)
	camp.lashing(knot, (0, 0, 1), 0.27, 0.42)
	for high in (0.95, 2.1):
		stays = [between(foot, knot, (high + 0.1) / 4.15) for foot in feet]
		for i in range(3):
			b.put(tube([stays[i], stays[(i + 1) % 3]], 0.045, 6, 0), camp.timber)
			camp.lashing(stays[i], knot - feet[i], 0.125, 0.13)
	# (hides between its legs, against the wind and what is shot back)
	for i, made_of in ((0, camp.gold), (2, camp.storm)):
		near, far_ = feet[i], feet[(i + 1) % 3]
		held = [between(near, knot, 0.86), between(far_, knot, 0.86), between(far_, knot, 0.40), between(near, knot, 0.40)]
		out = unit(((near + far_) / 2) * (1, 1, 0))
		camp.sail([corner + out * 0.12 for corner in held], made_of, sag=0.10, pull=0.10, way=out, across=6, down=7, breath=0.05)
	# (a stand for who draws it, behind)
	camp.deck((0, 0.62), 1.15, 0.72, 3.42, seed=2)
	for x in (-0.46, 0.46):
		camp.pole((x * 1.6, 1.08, -0.1), (x, 0.86, 4.12), 0.055, camp.red)
	camp.rope((-0.45, 0.86, 3.92), (0.45, 0.86, 3.92), 0.06, 0.026)
	camp.ladder((0.0, 1.45, 0.0), (0.0, 0.98, 3.55), 0.40, 10)
	_great_bow(camp, spot(0, -0.30, 4.92))
	front = spot(0.02, -0.66, 3.72)
	camp.flag(front, 0.72, 1.45, much=5, fine=1.3)
	b.put(tube([front, front + (0, 0.62, 0.06)], 0.035, 6, 0), camp.red)
	camp.sack((-0.42, 0.34, 0.0), 0.46, seed=2)
	_quiver(camp, spot(0.62, 0.50, 0.02))
	b.point('smoke1', (0, 0.4, 4.4))
	b.point('fire1', (0, 0.6, 3.8))
	b.point('door', (0, -1.0, 0.1))
	camp.live(4)
	b.clip('Attack', 1.2, _shot, 34)
	camp.packs()


def _shot(t):
	"""It is drawn a little further, let go at a fifth of the way, kicks and nods, and is drawn again with a new bolt"""
	aimed = float(ease(np.clip(t / 0.2, 0, 1))) if t < 0.2 else 0.0
	t = max(t - 0.2, 0) / 0.8
	gone = float(np.clip(t / 0.06, 0, 1))
	drawn = float(ease(np.clip((t - 0.42) / 0.5, 0, 1)))
	slack_ = gone * (1 - drawn)
	kick = math.exp(-t * 9) * math.sin(min(t * 12, 1) * math.pi * 0.5)
	shake = math.exp(-t * 7) * math.sin(t * 60)
	laying = t > 0.4
	return {
		'bow': dict(turn=(2.5 * aimed - 7 * kick + 1.5 * shake, 0, 0), move=(0, 0.16 * kick, 0)),
		'arm1': dict(turn=(0, 0, 3 * aimed - 13 * slack_ + 4 * shake)),
		'arm2': dict(turn=(0, 0, -3 * aimed + 13 * slack_ - 4 * shake)),
		'string': dict(move=(0, 0.12 * aimed - 0.62 * slack_ + 0.06 * shake, 0)),
		'bolt': dict(move=(0, 0.12 * aimed + (0.5 * (1 - drawn) if laying else -1.2 * gone), 0), grow=max(drawn if laying else 1 - gone, 0.001)),
	}


def _quiver(camp, place):
	"""A tub of hide with bolts in it"""
	tub = lathe([(0.18, 0), (0.21, 0.35), (0.19, 0.62), (0.15, 0.62), (0.14, 0.1), (0, 0.1)], 10)
	camp.b.put(tub.to(place), camp.hide)
	for i in range(5):
		foot = place + (0.07 * math.cos(i * 1.3), 0.07 * math.sin(i * 1.3), 0.13)
		way = spot(0.03 * (i - 2), 0.02, 0.95)
		camp.b.put(tube([foot, foot + way], 0.026, 5, 0), camp.timber)
		camp.plume(foot + way * 0.74, way, 0.30, 0.13, CREAM, RUST)


def _great_bow(camp, middle):
	"""The bow, on a joint that rocks; its arms, its string and its bolt each on their own"""
	b = camp.b
	bow = b.joint('bow', (0, 0.10, middle[2] - 0.30))
	# (in short lengths: a face both of whose ends are inside something else is taken for a hidden one)
	b.put(tube([(0, 0.05, 4.18), (0, 0.06, 4.28), (0, 0.07, 4.37), (0, 0.08, 4.46), (0, 0.10, 4.62)], [0.22, 0.23, 0.18, 0.19, 0.12], 9, 0), camp.copper)
	for side in (-1, 1):
		b.put(tube([(0, 0.10, 4.48), (side * 0.20, 0.08, 4.66), (side * 0.19, 0.06, 4.88)], 0.055, 6, 2), camp.copper)
	stock = [middle + (0, -0.42, -0.04), middle + (0, 0.20, -0.10), middle + (0, 1.12, -0.12)]
	b.put(tube(stock, [0.10, 0.14, 0.085], 6, 2, 0.9), camp.red, on=bow)
	b.put(tube([middle + (0, -0.30, 0.09), middle + (0, 0.95, 0.03)], 0.045, 6, 0), camp.copper, on=bow)
	camp.horns(middle + (0, -0.52, -0.05), 0.46, on=bow, out=0.42, tilt=14)
	nock = middle + (0, 0.86, 0.10)
	string = b.joint('string', nock, bow)
	for side, name in ((-1, 'arm1'), (1, 'arm2')):
		line = _bow_arm(side, middle)
		arm = b.joint(name, middle + (side * 0.10, -0.12, 0), bow)
		b.put(tube(line, [0.13, 0.145, 0.115, 0.07, 0.025], 9, 4), camp.horn, on=arm, fine=1.2)
		way = spot(side, 0.05, 0.1) * 0.07
		for place, thick in ((line[1], 0.155), (line[2], 0.125)):
			b.put(tube([place - way, place + way], thick, 9, 0), camp.rust, on=arm)
		tip = line[4]
		b.put(ball(0.05, 6, 4).to(tip), camp.copper, on=arm)
		camp.streamer(tip + (0, 0, -0.03), 0.60, 0.20, base=arm, joints=3)

		# (its half of the string goes with the arm at one end and with the nock at the other)
		def share(points, tip=tip):
			return np.clip((points - tip) @ (nock - tip) / ((nock - tip) @ (nock - tip)), 0, 1)
		b.put(tube([tip, between(tip, nock, 0.5), nock], 0.020, 5, 0), camp.cord, on=Soft({string: share}, arm))
	b.put(tube([nock - (0.06, 0, 0), nock + (0.06, 0, 0)], 0.045, 6, 0), camp.cord, on=string)
	bolt = b.joint('bolt', nock, bow)
	head = middle + (0, -0.76, 0.17)
	b.put(tube([nock, head], 0.042, 6, 0), camp.timber, on=bolt)
	b.put(lathe([(0.0, -0.10), (0.11, 0.0), (0.06, 0.18), (0, 0.42)], 6).turned(x=90).to(head), camp.copper, on=bolt)
	for i in range(3):
		way = Shape([(0, 0, 1)], []).turned(y=120 * i).points[0]
		camp.plume(nock + (0, -0.34, 0.02) + way * 0.03, spot(0, 1, 0) + way * 0.35, 0.34, 0.20, CREAM, RUST, on=bolt, up=way, bend=0.0)
	b.point('launch', middle + (0, -0.95, 0.17), bow)
	camp.moves(lambda t: {'bow': dict(turn=(1.5 * wave(t, 1), 0, 2.5 * wave(t, 1, 0.3)))})


# ---------------------------------------------------------------- theirs alone

@building()
def howlingmast(b):
	"""A wheel of eight sails on a leaning mast, a tail like a kite's to turn it to the wind, and pipes that sing in it"""
	camp = Camp(b)
	foot, tip = spot(0.0, 0.35, 0.10), spot(0.0, 0.02, 4.35)
	paint = banded('#a5532f', ((1.5, CREAM), (1.65, SKY), (1.8, CREAM), (2.9, CREAM), (3.05, RUST), (3.2, CREAM)), 0.12)
	camp.pole(foot, tip, 0.135, paint, ends=None, bend=0.012, sides=9)
	# a sledge of beams on two wheels, the legs that hold the mast
	for side in (-1, 1):
		b.put(tube([(side * 0.42, -0.98, 0.10), (side * 0.36, 0, 0.34), (side * 0.30, 0.95, 0.38)], 0.07, 7, 2), camp.dark)
		camp.wheel((side * 0.66, 0.35, 0.38), 0.38, facing=90 * side, spokes=7)
		camp.pole((side * 0.86, -0.72, -0.1), (side * 0.05, 0.16, 2.05), 0.06, camp.red, ends=None)
		for y in (-0.98, 1.0):
			camp.guy((side * 0.05, 0.10, 3.25), (side * 0.98, y, 0))
	b.put(tube([(-0.66, 0.35, 0.38), (0.66, 0.35, 0.38)], 0.055, 6, 0), camp.dark)
	camp.deck((0, 0.15), 0.95, 1.05, 0.46, seed=1)
	camp.lashing((0, 0.18, 2.0), tip - foot, 0.18, 0.26)
	_wind_head(camp, tip)
	# the arms the pipes hang from, below the wheel's reach
	for side in (-1, 1):
		arm = spot(side * 0.78, 0.20, 2.42)
		b.put(tube([(0, 0.18, 2.22), (side * 0.4, 0.19, 2.44), arm], [0.055, 0.05, 0.035], 6, 3), camp.red)
		camp.chimes(arm - (side * 0.06, 0, 0), 6, 0.13, 0.55)
		camp.plume(arm, (side, 0, 0.5), 0.36, 0.13, CREAM, SKY)
	camp.horns((0, -0.02, 1.40), 0.50, tilt=-4, out=0.45)
	camp.sack((0.22, 0.42, 0.46), 0.38, seed=1)
	camp.bundle((-0.02, -0.20, 0.60), 0.72, 0.12, 8, camp.owned, team=True)
	b.point('door', (0, -0.9, 0.1))
	b.point('smoke1', (0, 0.1, 4.6))
	b.point('fire1', (0, 0.1, 4.7))
	camp.live(3)
	camp.packs()


def _wind_head(camp, tip):
	"""What turns with the wind: the wheel before the mast, the tail behind it"""
	b = camp.b
	head = b.joint('head', tip + (0, 0, 0.10))
	b.put(lathe([(0.17, -0.18), (0.20, 0), (0.16, 0.18), (0.06, 0.34), (0, 0.52)], 10).to(tip), camp.copper, on=head)
	b.put(tube([tip + (0, -0.42, 0.06), tip + (0, 0.1, 0.06), tip + (0, 1.25, 0.34)], [0.075, 0.085, 0.045], 7, 2), camp.red, on=head)
	sails = [camp.gold, camp.owned, camp.cream, camp.owned]
	camp.windwheel(tip + (0, -0.46, 0.06), 1.45, 8, tilt=-5, base=head, turns=2, fast=2, stuffs=sails, team=(1, 3, 5, 7))
	tail = [tip + (0, 0.62, 0.62), tip + (0.05, 1.55, 0.95), tip + (0.05, 1.42, -0.12), tip + (0, 0.62, 0.0)]
	camp.sail(tail, camp.rust, sag=0.10, pull=0.12, way=(1, 0, 0), across=6, down=5, base=head, breath=0.08)
	for low, high, thick in (((0, 0.62, -0.05), (0, 0.62, 0.68), 0.035), ((0.02, 1.42, -0.18), (0.02, 1.58, 1.02), 0.030), ((0, 1.2, 0.33), (0.02, 1.50, 0.40), 0.035)):
		b.put(tube([tip + low, tip + high], thick, 6, 0), camp.red, on=head)
	camp.streamer(tip + (0, 0.05, 0.50), 1.15, 0.26, base=head, joints=4)
	b.point('wind1', tip + (0, -0.6, 0.06))
	camp.moves(lambda t: {'head': dict(turn=(0, 0, 7 * wave(t, 1)))})


# ---------------------------------------------------------------- on the move

@building()
def packwain(b):
	"""What a building is when it walks: its poles, hides and ropes laden on a wagon, a sail of the owner's colour that draws it"""
	camp = Camp(b)
	radius = 0.44
	body = b.joint('bed', (0, 0, 0.72))
	wheels = []
	for y in (-0.72, 0.72):
		for side in (-1, 1):
			place = spot(side * 0.70, y, radius)
			wheels.append(b.joint(camp.named('wheel'), place))
			camp.wheel(place, radius, facing=90 * side, on=wheels[-1], spokes=8)
		b.put(tube([(-0.70, y, radius), (0.70, y, radius)], 0.055, 6, 0), camp.dark)
	for side in (-1, 1):
		b.put(tube([(side * 0.36, -1.12, 0.62), (side * 0.36, 0, 0.60), (side * 0.36, 1.12, 0.66)], 0.065, 7, 2), camp.dark, on=body)
		b.put(plank(2.1, 0.30, 0.06, 5 + side).turned(x=90 - 14 * side).turned(z=90).to((side * 0.60, 0, 0.88)), camp.planks, on=body)
	camp.deck((0, 0), 1.10, 2.1, 0.74, seed=5, on=body)
	_wain_load(camp, body)
	_wain_sail(camp, body)
	# what is hung on it anyhow
	camp.basket((-0.70, 0.05, 1.00), 0.36, on=body)
	camp.sack((0.20, -0.92, 0.75), 0.42, seed=2, on=body)
	camp.lantern((0.42, 1.17, 1.81), 0.8, base=body, light='light1')
	camp.horns((0, -1.20, 0.86), 0.62, on=body, out=0.5, tilt=-6)
	camp.drum((-0.74, 0.62, 1.12), 0.20, 0.26, facing=-90, on=body, laces=6)
	b.point('dust1', (0, 0.9, 0.1))
	b.point('smoke1', (0, 0.4, 1.95), body)
	b.point('fire1', (0, 0.3, 1.75), body)
	camp.live(4)

	def walks(t):
		"""Its wheels go round once; the load rocks after them"""
		moved = {joint: how for pose in camp.moving for joint, how in pose(t).items()}
		for wheel in wheels:
			moved[wheel] = dict(turn=(360 * t, 0, 0))
		moved['bed'] = dict(turn=(1.3 * wave(t, 2), 1.8 * wave(t, 1, 0.1), 0), move=(0, 0, 0.022 * wave(t, 3)))
		return moved
	b.clip('Walking_A', 1.2, walks, 24)


def _wain_load(camp, body):
	"""Rolled hides one on another, the owner's cloth roped over them, the poles on top"""
	b = camp.b
	stuffs = [camp.gold, camp.cream, camp.rust, camp.hide, camp.sky]
	rolls = ((-0.33, 0.92, 0.20, 1.5), (0.06, 0.93, 0.21, 1.7), (0.42, 0.90, 0.17, 1.4), (-0.16, 1.24, 0.19, 1.6), (0.26, 1.22, 0.18, 1.5))
	for i, (x, z, thick, long) in enumerate(rolls):
		camp.bundle((x, 0.10 + 0.04 * (i % 3), z), long, thick, 90 + (i - 2) * 1.5, stuffs[i], on=body)

	def over(u, v):
		round_it = (u - 0.5) * 3.0
		return np.stack([np.sin(round_it) * 0.62, 0.63 - v * 0.95, 1.02 + 0.52 * np.cos(round_it) + 0.02 * np.sin(v * 14)], -1)
	camp.panel(over, 10, 5, camp.owned, thick=0.04, hems='lrtb', team=True, breath=0.03, base=body)
	for y in (-0.14, 0.46):
		path = [spot(math.sin(angle) * 0.66, y, 1.03 + 0.57 * math.cos(angle)) for angle in np.linspace(-1.5, 1.5, 9)]
		b.put(tube([(-0.66, y, 0.86), *path, (0.66, y, 0.86)], 0.026, 5, 2), camp.cord, on=body, fine=0.7)
	random = np.random.RandomState(3)
	for i in range(7):
		x = -0.30 + 0.10 * i
		low = spot(x, -0.55 + random.uniform(-0.1, 0.1), 1.62 + 0.05 * (i % 2))
		high = spot(x * 1.5, 1.60 + random.uniform(-0.15, 0.25), 1.88 + 0.10 * (i % 3))
		camp.pole(low, high, 0.045, camp.red if i % 2 else camp.timber, on=body, ends='copper' if i % 2 else 'horn', seed=i)
	for y, z, wide in ((-0.30, 1.60, 0.42), (0.95, 1.70, 0.50)):
		loop = ((-wide, z - 0.05), (-wide * 0.6, z + 0.17), (wide * 0.6, z + 0.17), (wide, z - 0.05), (0, z - 0.10), (-wide, z - 0.05))
		b.put(tube([(x, y, high) for x, high in loop], 0.035, 5, 2), camp.cord, on=body)


def _wain_sail(camp, body):
	"""A mast at its front with a square sail, bellied forwards by the wind that pushes it"""
	b = camp.b
	mast = b.joint('mast', (0, -0.70, 0.8), body)
	camp.pole((0, -0.70, 0.70), (0, -0.78, 3.10), 0.075, banded('#a5532f', ((0.9, CREAM), (1.02, SKY))), on=mast)
	high, low = 2.78, 1.62
	b.put(tube([(-0.92, -0.86, high), (0, -0.88, high + 0.05), (0.92, -0.86, high)], [0.035, 0.055, 0.035], 7, 2), camp.red, on=mast)
	b.put(tube([(-0.78, -0.84, low), (0.78, -0.84, low)], 0.040, 6, 0), camp.red, on=mast)
	corners = [(-0.84, -0.92, high - 0.03), (0.84, -0.92, high - 0.03), (0.72, -0.88, low + 0.04), (-0.72, -0.88, low + 0.04)]
	made_of = canvas(MID_OWNER, '#6a6a6a', '#ffffff', patches=0, bleached=0.2, sign=('#ffffff', 0, 0.58, 0.46))
	camp.sail(corners, made_of, sag=0.36, pull=0.07, way=(0, -1, 0.05), across=10, down=8, team=True, base=mast, breath=0.09, fine=1.2)
	for side in (-1, 1):
		camp.rope((side * 0.90, -0.85, high), (side * 0.58, 0.55, 1.02), 0.0, 0.022, on=body)
		camp.rope((side * 0.76, -0.84, low), (side * 0.60, -0.30, 1.02), 0.0, 0.022, on=body)
	camp.streamer((0, -0.78, 3.02), 0.9, 0.24, camp.rust, base=mast, joints=4)
	camp.moves(lambda t: {'mast': dict(turn=(1.6 * wave(t, 1), 1.0 * wave(t, 1, 0.3), 0))})
