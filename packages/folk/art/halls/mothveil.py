"""
The Mothveil's buildings. Nothing of theirs is built: it is spun, grown and hung. What all twelve share: bent living trees for bones, silk with
ropes and folds for walls, and lamps. All are heavy above and stand on hardly anything. What each is, and what its outline is:

  silkhollow      a great cocoon hung in four bent trees, two of them its feelers, two slanted windows its eyes      a moth's head on crooked legs
  duskcourt      the same; a second cocoon grown over it, two wings spread behind, galleries of silk                … with wings
  palepalace      the same; the feelers grown up into a crescent, the great lamp in it, hind wings, trains of veil   … under a horned moon
  larderweb   a fat spindle wound with silk, on its point in a nest in a forked branch                           a spinning top
  needlehouse   a round embroidery frame as high as a house, needles through it, clothes that wait for somebody    a drum on edge, with needles
  palecradle     one tree curled over like a crook, a crescent cradle hung in its curl over the stone               a question mark
  poisonloom      long cloths dripping from crossed poles over hanging pots of colour                                a comb over round bellies
  whispershrine    one lamp as big as a room on three spider's legs, small ones hung in rings under it                a pumpkin on stilts
  cocoonnursery     a bough between two trees, cocoons of every age hung on it, one of them open                       a row of drops under a bow
  thorncage    briars wound into a crown, a gate between their knots, dark roses in them                          a burr
  watchingtree    a drooping tree of the wood; its boughs lift and there are needles under them                      a tree
  blindlantern   a dark lamp in a bell of veils that trails on the ground                                           a jellyfish
"""
from mathutils import Quaternion, Vector
from kit import *

buildings = {}
building = maker_of(buildings)

SILK, SILK_SHADE = '#f6e4e6', '#a57ccb'
BARK, BARK_PALE = '#5b3a68', '#a5809f'
PLUM, VIOLET, ROSE, CRIMSON = '#5f3578', '#8a62b8', '#cc5a84', '#a02f55'
MOSS, TEAL, AMBER, CREAM = '#7f9f45', '#2f8580', '#e8a33a', '#f1e3c4'
# (what their lamps burn: the glass, and the light in it)
LIGHTS = {'moon': ('#46b98a', '#86e8ae'), 'honey': ('#ec9130', '#ffcb66'), 'rose': ('#e04a7c', '#ff94ae'), 'dusk': ('#7a4fdc', '#b698ff')}


# ---------------------------------------------------------------- what it is made of

def strands_at(t, slant, wide, seed, long=0.7):
	"""Threads laid slantwise over a thing: a number for each place, alike along a thread"""
	a = math.radians(slant)
	along, across = t.x * math.cos(a) + t.z * math.sin(a), t.z * math.cos(a) - t.x * math.sin(a)
	where = np.stack([along + t.part * 71, across, np.full_like(along, seed * 3.1)], -1)
	return noise(where, (long, wide, 1), seed, 3)


@stuff
def silk(t, colour=SILK, shade=SILK_SHADE, slant=24, lit=None, much=0.5, tint=None, coarse=1.0):
	"""Wound: threads crossing each other both ways, bundles of them standing up. `lit`: a light that comes through; `tint`: a colour it takes lower down"""
	one, other = strands_at(t, slant, 0.055 * coarse, 1), strands_at(t, -slant * 0.8, 0.075 * coarse, 2)
	bundle = strands_at(t, slant * 0.6, 0.20 * coarse, 3, 1.4)
	t.lay(colour)
	if tint is not None:
		t.lay(tint, span(1 - t.at[:, 2] / t.tall + (bundle - 0.5) * 0.5, 0.25, 0.85) * 0.75)
	t.lay(shade, span(1 - bundle, 0.46, 0.78) * 0.65)
	t.lay(darker(shade, 0.72), span(1 - np.maximum(one, other), 0.46, 0.62) * 0.55)
	t.lay('#fffaf0', span(one, 0.56, 0.72) * 0.7)
	t.lay('#fffaf0', span(other, 0.60, 0.74) * 0.55)
	t.raise_((one - 0.5) * 0.030 * coarse + (other - 0.5) * 0.022 * coarse + (bundle - 0.5) * 0.045 * coarse)
	t.lay(darker(shade, 0.62), t.hollow * 0.6)
	if lit is not None:
		thin = span(1 - bundle, 0.30, 0.8) * much
		t.lay(lit, thin * 0.7)
		t.shine(lit, thin * 0.75)
	t.crisp[:] = 0.35


@stuff
def tree(t, colour=BARK, second=BARK_PALE, moss=MOSS, mossy=0.7):
	"""A living trunk: long twisted sinews, pale on their backs, moss where it lies up"""
	sinew = strands_at(t, 74, 0.085, 1, 0.9)
	fine = strands_at(t, 78, 0.026, 2, 0.4)
	t.lay(colour)
	t.lay(second, span(sinew, 0.48, 0.74) * 0.85)
	t.lay(darker(colour, 0.55), span(1 - sinew, 0.52, 0.72) * 0.85)
	t.lay(darker(colour, 0.6), span(fine, 0.60, 0.76) * 0.5)
	t.lay(lighter(second, 1.25), span(1 - fine, 0.62, 0.8) * span(sinew, 0.5, 0.7) * 0.5)
	t.raise_((sinew - 0.5) * 0.075 + (fine - 0.5) * 0.014)
	t.lay(darker(colour, 0.5), t.hollow * 0.5)
	t.worn(lighter(second, 1.25), 0.4)
	where = span(t.clouds(0.17, 5, 4, 'at') + t.out[:, 2] * 0.26 + 0.10 * np.exp(-np.maximum(t.at[:, 2], 0)), 0.68, 0.80) * mossy
	tone = t.clouds(0.045, 6, 2, 'at')
	t.lay(mix(darker(moss, 0.62), lighter(moss, 1.25), tone[:, None]), where)
	t.raise_(0.022 * where * tone)


@stuff
def wing(t, ground=ROSE, root=PLUM, band=CREAM, eye='#8ce8b8', rim='#3f2458', lit=0.35, veins=7, eye_at=(0.5, 0.62), eye_size=0.15):
	"""
	A moth's wing as a window: panes between dark veins, a band of scallops, an eye. For `wing_shape`, whose `own` is the share of the way over it and the
	share out from its root
	"""
	u, v = t.x, t.z
	size = max(float(t.y.max()), 0.1)
	dust = noise(t.at, 0.07, 3, 3)
	t.lay(ground)
	t.lay(root, span(0.55 - v + (dust - 0.5) * 0.35, 0.0, 0.45) * 0.9)
	t.lay(lighter(ground, 1.35), span(v, 0.55, 0.8) * span(dust, 0.4, 0.75) * 0.6)
	scallop = v + 0.030 * np.abs(np.sin(u * veins * math.pi)) - 0.03
	t.lay(band, span(scallop, 0.765, 0.785) * (1 - span(scallop, 0.83, 0.85)) * 0.92)
	t.lay(rim, span(scallop, 0.85, 0.87))
	dots = np.hypot((u * veins - np.floor(u * veins) - 0.5) / veins * v * 2.0, scallop - 0.905)
	t.lay(band, 1 - span(dots, 0.014, 0.022))
	# (the eye: rings round a pupil, a glint in it)
	away = np.hypot((u - eye_at[0]) * eye_at[1] * 1.6, v - eye_at[1]) / eye_size
	for reach, colour in ((1.0, rim), (0.84, band), (0.66, CRIMSON), (0.50, eye), (0.26, '#2b1440')):
		t.lay(colour, 1 - span(away, reach - 0.05, reach))
	t.lay('#ffffff', 1 - span(np.hypot((u - eye_at[0] + 0.012) * 1.6 * eye_at[1], v - eye_at[1] - 0.014), 0.010, 0.018))
	where = u * veins
	line = np.abs(where - np.round(where)) / veins * np.maximum(v, 0.15) * size * 1.5
	branch = np.abs(where - np.floor(where) - 0.5 - (v - 0.62) * 0.9) / veins * v * size * 1.5
	vein = np.maximum(1 - span(line, 0.018, 0.034), (1 - span(branch, 0.010, 0.022)) * span(v, 0.60, 0.64)) * span(away, 0.95, 1.05)
	t.lay(rim, vein)
	t.raise_(0.03 * vein)
	pane = (1 - vein) * (1 - span(scallop, 0.84, 0.86)) * span(v, 0.1, 0.5) * (0.55 + 0.45 * dust)
	t.shine(t.colour, pane * lit)
	t.crisp[:] = 0.75


@stuff
def membrane(t, colour=VIOLET, vein=SILK, rim=SILK, lit=None, much=0.3, rays=9):
	"""Drum-tight silk: threads drawn out from its corners, a web of fine ones across, its rim rolled. For `stretched`, whose `own` is its shares"""
	u, v = t.x, t.z
	pull = noise(np.stack([np.arctan2(v + 0.05, u + 0.05) * 3, np.hypot(u, v) * 0.6, t.part * 9], -1), 0.22, 1, 3)
	other = noise(np.stack([np.arctan2(v + 0.05, 1.05 - u) * 3, np.hypot(1 - u, v) * 0.6, t.part * 9], -1), 0.22, 2, 3)
	t.lay(colour)
	t.lay(lighter(colour, 1.4), span(pull, 0.52, 0.78) * 0.75)
	t.lay(darker(colour, 0.55), span(1 - other, 0.52, 0.78) * 0.7)
	t.raise_((pull - 0.5) * 0.06 - (other - 0.5) * 0.04)
	ray = np.abs(u * rays - np.round(u * rays)) / rays
	t.lay(vein, (1 - span(ray, 0.006, 0.016)) * 0.55)
	edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
	t.lay(rim, 1 - span(edge, 0.035, 0.05))
	t.lay(darker(colour, 0.5), span(edge, 0.045, 0.055) * (1 - span(edge, 0.06, 0.09)) * 0.7)
	t.raise_(0.03 * (1 - span(edge, 0.03, 0.05)))
	if lit is not None:
		t.shine(lit, much * span(pull, 0.3, 0.8))
	t.crisp[:] = 0.4


@stuff
def mantle_cloth(t, light_='#7a7a7a', trim='#c8c8c8', long=1.0):
	"""
	The owner's cloth: folds, a pale border, a row of small moons over it (all grey: only its lightness is kept).
	The game lights it against the mean of all that is the owner's, so its underside is painted as light as its top:
	left dark, what nobody sees would wash out what everybody does
	"""
	u, v = t.x, t.z
	fold = noise(np.stack([u, v * 0.12, t.part * 7], -1), 0.045, 1, 3)
	t.lay(light_)
	t.lay('#3a3a3a', span(fold, 0.48, 0.78) * 0.7)
	t.lay('#9a9a9a', span(1 - fold, 0.56, 0.8) * 0.55)
	t.raise_((fold - 0.5) * 0.05)
	border = span(v, 0.895, 0.905)
	t.lay('#2c2c2c', span(v, 0.86, 0.87) * (1 - border))
	t.lay(trim, border)
	moons = np.hypot((u * 24 - np.floor(u * 24) - 0.5) / 24 * 3.2 / long, v - 0.80)
	t.lay('#c4c4c4', (1 - span(moons, 0.026, 0.034)) * span(np.hypot((u * 24 - np.floor(u * 24) - 0.32) / 24 * 3.2 / long, v - 0.785), 0.024, 0.032))
	t.lay('#484848', t.hollow * 0.5)
	t.lay((1.8, 1.8, 1.8), span(1 - t.sky, 0.72, 0.88))
	t.crisp[:] = 0.6


@stuff
def leaf(t, colour=MOSS, vein=None, tip=None):
	"""A leaf, a petal or a strip of moss: a vein down it, its rim lighter"""
	t.lay(colour)
	fleck = t.clouds((0.04, 0.04, 0.16), 1, 2)
	t.lay(darker(colour, 0.55), span(fleck, 0.5, 0.8) * 0.7)
	t.lay(lighter(colour, 1.4), span(1 - fleck, 0.56, 0.8) * 0.6)
	down = t.z / max(float(t.z.max()), 1e-3)
	if tip is not None:
		t.lay(tip, span(down + (fleck - 0.5) * 0.3, 0.45, 0.95))
	t.lay(vein if vein is not None else lighter(colour, 1.6), np.exp(-(t.x / 0.014) ** 2) * 0.6)
	t.raise_(0.012 * np.exp(-(t.x / 0.02) ** 2) + (fleck - 0.5) * 0.012)


@stuff
def cap(t, colour=ROSE, spots=CREAM, under='#e6c9d8'):
	"""A mushroom's: spotted above, gills below"""
	t.lay(colour)
	t.lay(darker(colour, 0.62), span(t.clouds(0.12, 1, 3), 0.5, 0.8) * 0.6)
	near, _, which = t.cells(0.34, 2)
	t.lay(spots, (1 - span(near, 0.22 + which * 0.12, 0.28 + which * 0.12)) * (which > 0.30) * (t.out[:, 2] > 0.05))
	below = span(-t.out[:, 2], 0.05, 0.2)
	t.lay(under, below)
	t.lay(darker(under, 0.55), below * (np.sin(np.arctan2(t.y, t.x) * 26 + t.x * 60) > 0.2) * 0.6)


@stuff
def lamp_glass(t, kind='moon', much=1.0, ribs=7):
	"""A lamp's belly: glass between ribs (or none), brightest in the middle"""
	glass_, burns = LIGHTS[kind]
	around = np.arctan2(t.y, t.x) / (2 * math.pi) * max(ribs, 1)
	rib = np.abs(around - np.round(around)) / ribs * 2 * math.pi if ribs else np.ones_like(around)
	flame = span(1 - np.abs(t.z - 0.48) * 2.0, 0.05, 0.9)
	t.lay(glass_)
	t.lay(burns, flame * 0.9)
	t.lay('#fff6dc', span(flame, 0.8, 1.0) * 0.08)
	t.shine(t.colour, (0.3 + 0.6 * flame) * much)
	dark = np.maximum(1 - span(rib, 0.055, 0.085), 1 - span(np.minimum(t.z, 1 - t.z), 0.05, 0.075))
	t.lay('#5a3a68', dark)
	t.glow = t.glow * (1 - dark[:, None])
	t.raise_(0.02 * dark)
	t.crisp[:] = 0.8


@stuff
def lit_silk(t, kind='honey', web=SILK, much=1.0, middle=(0.0, 1.35), rays=14, every=0.21):
	"""What a door or a window shows: the light of the inside, brighter to its `middle`, and a web before it"""
	glass_, burns = LIGHTS[kind]
	x, z = t.x - middle[0], t.z - middle[1]
	away, angle = np.hypot(x, z), np.arctan2(z, x) / (2 * math.pi) * rays
	patch = t.clouds(0.30, 1, 3)
	warm = np.clip(1.15 - away / (every * 5.5) + (patch - 0.5) * 0.7, 0, 1) * (1 - t.hollow * 0.6)
	t.lay(mix(darker(glass_, 0.55), rgb(glass_), span(warm, 0, 0.5)[:, None]))
	t.lay(burns, span(warm, 0.45, 1.05) * 0.65)
	t.shine(t.colour, (0.25 + 0.40 * warm) * much)
	ray = np.abs(angle - np.round(angle)) / rays * 2 * math.pi * away
	sagging = away / every * (1 + 0.16 * np.cos((angle - np.round(angle)) * 2 * math.pi))
	thread = np.maximum(1 - span(ray, 0.007, 0.016), (1 - span(np.abs(sagging - np.round(sagging)) * every, 0.007, 0.016)) * (away > every * 0.6))
	t.lay(web, thread * 0.85)
	t.glow = t.glow * (1 - 0.5 * thread[:, None])
	t.raise_(0.02 * thread)
	t.crisp[:] = 0.8


def silk_rope():
	return rope_paint(SILK, 0.07)


def thorn_paint():
	return bone('#d99a45', 0.6)


# ---------------------------------------------------------------- forms

def in_shares(shape, size=0.0):
	"""A sheet whose `own` says the share of the way over and down it (and `size`, metres)"""
	low, wide = shape.own.min(0), np.maximum(np.ptp(shape.own, axis=0), 1e-6)
	shape.own = (shape.own - low) / wide
	shape.own[:, 1] = size
	return shape


def facing(shape, place, round_front=0.0, pitch=0.0):
	"""Turned to look out that many degrees round from the front (to the left as one looks at it: less than nothing), and set there"""
	return shape.turned(x=pitch, z=round_front).to(place)


def limb(path, thick, seed=0, sides=9, smooth=5, twist=150, lobes=3, deep=0.13):
	"""A trunk or a branch: sinews wound along it"""
	def form(angle, share):
		return 1 + deep * np.cos(lobes * angle + seed) + deep * 0.5 * np.cos((lobes + 2) * angle + seed * 2 + share * 3)
	return tube(path, thick, sides, smooth, twist=twist, form=form, crease=70)


def roots(foot, thick, many=4, long=0.8, seed=0, start=0.0, turn=360.0):
	"""What holds a trunk: out from its foot and into the ground"""
	random = np.random.RandomState(seed)
	out = []
	for i in range(many):
		a = math.radians(start + turn * i / many + random.uniform(-18, 18))
		reach = long * random.uniform(0.75, 1.2)
		side = random.uniform(-0.2, 0.2)
		way, across = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
		path = [np.add(foot, (0, 0, thick * 2.6)) + way * thick * 0.3, np.add(foot, (0, 0, thick * 0.9)) + way * thick * 1.2,
			np.add(foot, (0, 0, 0.07)) + way * reach * 0.6 + across * side, np.add(foot, (0, 0, -0.14)) + way * reach + across * side * 1.5]
		out.append(limb(path, [thick * 0.62, thick * 0.5, thick * 0.3, thick * 0.12], seed + i, 6, 3))
	return out


def wound(line, where, thick, turns=3, wide=0.045):
	"""Rope wound round a trunk: at a share of its line, as thick as that is there"""
	path = curve(line, 8)
	k = where * (len(path) - 1)
	low = min(int(k), len(path) - 2)
	way = path[low + 1] - path[low]
	place = path[low] + way * (k - low)
	coil = [ring(thick * (1.02 + 0.05 * (i % 2)), wide, 8, 4).turned(x=90).moved(z=(i - turns / 2) * wide * 1.6) for i in range(turns)]
	return [one.aimed(way).to(place) for one in coil]


def slack(a, b, sag=0.15, many=4):
	"""The line a rope hangs in"""
	a, b = np.asarray(a, 'f8'), np.asarray(b, 'f8')
	return [a + (b - a) * s - np.array((0, 0, sag * 4 * s * (1 - s))) for s in np.linspace(0, 1, many + 1)]


def thorn(long, thick, bend=0.25, sides=5):
	"""Along Z, bent to its front"""
	return tube([(0, 0, -0.03), (0, -long * bend * 0.25, long * 0.5), (0, -long * bend, long)], [thick, thick * 0.6, 0.0], sides, 2)


def thorns_on(path, many, seed=0, first=0.1, last=0.95, size=(0.8, 1.3), below=True):
	"""Places for thorns all round a line, leaning on along it"""
	line = curve(path, 8) if len(path) > 2 else np.asarray(path, 'f8')
	random = np.random.RandomState(seed + 21)
	places = []
	for i in range(many):
		share = first + (last - first) * (i + random.uniform(0.1, 0.9)) / many
		k = share * (len(line) - 1)
		low = min(int(k), len(line) - 2)
		on = unit(line[low + 1] - line[low])
		place = line[low] + (line[low + 1] - line[low]) * (k - low)
		out = np.cross(on, random.randn(3))
		if not below and out[2] < 0:
			out = -out
		way = Matrix.Identity(4)
		way.translation = place
		turn = (unit(out) + on * 0.35)
		places.append(way @ Vector(turn).to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Scale(random.uniform(*size), 4))
	return places


def stretched(corners, pull=0.16, sag=0.12, thick=0.05, fine=7):
	"""Silk drawn tight between four corners (upper left, upper right, lower left, lower right, as seen from outside): its edges drawn in, its middle hanging"""
	a, b, c, d = (np.asarray(corner, 'f8') for corner in corners)

	def place(u, v):
		s = 0.5 + (u - 0.5) * (1 - pull * 4 * v * (1 - v))
		w = 0.5 + (v - 0.5) * (1 - pull * 4 * u * (1 - u))
		s, w = s[..., None], w[..., None]
		points = (a * (1 - s) + b * s) * (1 - w) + (c * (1 - s) + d * s) * w
		points[..., 2] -= sag * 16 * u * (1 - u) * v * (1 - v)
		return points
	return in_shares(sheet(place, fine, fine, thick))


def wing_shape(reach, start, end, scallops=5, bulge=0.25, thick=0.05, across=18, out=7, sharp=0.5):
	"""
	A wing standing up, its root at the origin, facing the front: from `start` to `end` degrees (0 is to the right, 90 up). `reach`: how far it goes, at
	even steps of the way between
	"""
	line = curve([(i, r) for i, r in enumerate(reach)], 6)
	shares, sizes = line[:, 0] / line[-1, 0], line[:, 1]

	def place(u, v):
		angle = np.radians(start + (end - start) * u)
		far = np.interp(u, shares, sizes) * (1 - 0.05 * np.abs(np.cos(u * scallops * math.pi)) ** 3)
		r = far * (0.05 + 0.95 * v)
		curl = -bulge * np.sin(v * math.pi * 0.9) * (0.4 + 0.6 * np.sin(u * math.pi)) + 0.05 * np.cos(u * scallops * 2 * math.pi) * v * sharp
		return np.stack([np.cos(angle) * r, curl, np.sin(angle) * r], -1)
	return in_shares(sheet(place, across, out, thick), max(reach))


class Cocoon:
	"""
	A bag of silk hung from its top. `profile`: (share of the way up, share of `wide`). `spot` gives a place on its skin, by degrees round from the
	front (to its right as one looks: more than nothing) and the share of the way up; what sits on it is put there
	"""
	EGG = [(0.0, 0.08), (0.05, 0.34), (0.16, 0.62), (0.32, 0.88), (0.50, 1.0), (0.66, 0.92), (0.80, 0.66), (0.91, 0.34), (1.0, 0.15)]
	DROP = [(0.0, 0.10), (0.04, 0.40), (0.14, 0.78), (0.28, 1.0), (0.44, 0.93), (0.62, 0.62), (0.80, 0.34), (0.92, 0.19), (1.0, 0.13)]

	def __init__(self, foot, high, wide, seed=0, profile=None, lean=(0.0, 0.0), deep=1.0, lobes=0.045):
		self.foot, self.high, self.wide, self.seed = np.asarray(foot, 'f8'), high, wide, seed
		self.line = curve(profile or self.EGG, 6)
		self.lean, self.deep, self.lobes = lean, deep, lobes

	def reach(self, angle, share):
		base = np.interp(share, self.line[:, 0], self.line[:, 1]) * self.wide
		lumps = np.sin(angle * 3 + self.seed + share * 5) + 0.7 * np.sin(angle * 5 - share * 7 + self.seed * 2)
		return base * (1 + self.lobes * lumps)

	def spot(self, round_front, share, out=0.0):
		angle = np.radians(np.asarray(round_front, 'f8') - 90)
		share = np.asarray(share, 'f8')
		reach = self.reach(angle, share) + out
		bow = np.sin(share * math.pi)
		x = np.cos(angle) * reach + self.lean[0] * bow
		y = np.sin(angle) * reach * self.deep + self.lean[1] * bow
		return np.stack(np.broadcast_arrays(x, y, share * self.high), -1) + self.foot

	def shape(self, sides=22, rows=16):
		shares = np.linspace(0, 1, rows + 1)
		base = lathe([(np.interp(s, self.line[:, 0], self.line[:, 1]) * self.wide, s * self.high) for s in shares], sides, crease=80)
		angle = np.arctan2(base.points[:, 1], base.points[:, 0])
		degrees = np.degrees(angle) + 90
		return base.like(self.spot(degrees, base.points[:, 2] / self.high))

	def patch(self, left, right, low, high, across=16, down=6, thick=0.05, out=0.05, scallops=0, dip=0.08, folds=0, deep=0.03):
		"""A cloth lying on it, from `left` to `right` degrees and from `high` down to `low` shares, its foot in `scallops`"""
		def place(u, v):
			foot = low - (dip * np.abs(np.sin(u * scallops * math.pi)) if scallops else 0)
			share = high + (foot - high) * v
			away = out + thick + (deep * np.sin(u * folds * 2 * math.pi) * v if folds else 0) + 0.03 * v ** 3
			return self.spot(left + (right - left) * u, share, away)
		return in_shares(sheet(place, across, down, thick))

	def band(self, start, end, low, high, thick=0.05, sides=5, many=14, out=0.0):
		"""A bundle of thread wound on it"""
		path = [self.spot(start + (end - start) * s, low + (high - low) * s + 0.012 * math.sin(s * 9 + self.seed), out) for s in np.linspace(0, 1, many)]
		return tube(path, thick, sides, 1, 0.7, ends=False, crease=80)

	def pitch(self, round_front, share):
		"""How far its skin leans back there, degrees"""
		low, high = self.spot(round_front, share - 0.03), self.spot(round_front, share + 0.03)
		way = high - low
		a = math.radians(round_front - 90)
		out = way[0] * math.cos(a) + way[1] * math.sin(a)
		return -math.degrees(math.atan2(-out, way[2]))


def almond(wide, tall, many=12, sharp=1.3):
	"""The outline of a slanting eye, points left and right"""
	line = []
	for i in range(many):
		a = 2 * math.pi * i / many
		line.append((math.cos(a) * wide / 2, math.copysign(abs(math.sin(a)) ** sharp, math.sin(a)) * tall / 2))
	return line


class Lamps:
	"""The lamps of a building: hung one by one, each on a joint that swings; painted once a kind"""
	def __init__(self, b):
		self.b, self.kinds, self.swings, self.cords, self.caps = b, {}, [], [], []

	def hang(self, hook, drop=0.4, size=0.3, kind='moon', on='root', long=False, light=False):
		name = 'lamp%d' % len(self.swings)
		self.b.joint(name, hook, on)
		self.swings.append(name)
		hook = np.asarray(hook, 'f8')
		self.cords.append((at(hook, size=(1, 1, drop)), name))
		place = at(hook - (0, 0, drop + size * (1.3 if long else 0.85)), z=len(self.swings) * 40, size=size)
		self.kinds.setdefault((kind, long), []).append((place, name))
		if light:
			self.b.point('light%d' % (1 + sum(point.startswith('light') for point in self.b.points)), hook - (0, 0, drop + size * 0.5), name)
		return name

	def made(self):
		b = self.b
		cords = [place for place, _ in self.cords]
		b.many(tube([(0, 0, 0.02), (0, 0, -1.02)], 0.022, 4, 0), rope_paint('#cdb7d8'), cords, on=[on for _, on in self.cords], fine=0.5)
		for (kind, long), hung in self.kinds.items():
			places, ons = [place for place, _ in hung], [on for _, on in hung]
			belly, trim = lamp_forms(long)
			b.many(belly, lamp_glass(kind), places, on=ons, fine=1.3)
			b.many(trim, bone(CREAM, 0.6), places, on=ons)

	def swinging(self, t, much=7.0, times=1):
		poses = {}
		for i, name in enumerate(self.swings):
			phase = i * 0.37
			poses[name] = dict(turn=(much * wave(t, times + i % 2, phase), much * 0.7 * wave(t, times, phase + 0.3), 0))
		return poses


def lamp_forms(long=False):
	"""A ribbed lamp as their lampkeepers carry, a metre across and about its middle; its caps and its tassel"""
	tall = 2.4 if long else 1.5
	line = [(0.24, 0), (0.62, 0.12), (1.0, 0.42), (0.90, 0.72), (0.30, 1)] if not long else [(0.18, 0), (0.55, 0.10), (0.80, 0.28), (0.62, 0.55),
		(0.40, 0.82), (0.22, 1)]
	ribs = lambda angle, share: 1 - 0.09 * np.abs(np.cos(angle * 3.5)) ** 4
	belly = lathe([(r, (s - 0.5) * tall) for r, s in line], 14, form=ribs, crease=70)
	belly.own = belly.points / (1, 1, tall) + (0, 0, 0.5)
	top = lathe([(0.42, 0), (0.36, 0.13), (0.10, 0.28), (0, 0.44)], 7).moved(z=tall * 0.5 - 0.10)
	foot = lathe([(0, -0.30), (0.32, -0.02), (0.32, 0.08)], 7).moved(z=-tall * 0.5 + 0.02)
	tassel = lathe([(0.0, -0.95), (0.13, -0.90), (0.05, -0.25)], 5).moved(z=-tall * 0.5)
	return belly, together([top, foot, tassel])


def strips(b, line, many, long=(0.5, 1.1), colour=MOSS, seed=0, first=0.05, last=0.95, wide=0.13, on='root'):
	"""Moss that hangs from a branch"""
	line = curve(line, 8)
	random = np.random.RandomState(seed + 31)
	forms = [moss_strip(1.0, wide, i) for i in range(3)]
	places = []
	for i in range(many):
		k = (first + (last - first) * (i + random.rand()) / many) * (len(line) - 1)
		low = min(int(k), len(line) - 2)
		place = line[low] + (line[low + 1] - line[low]) * (k - low)
		drop = random.uniform(*long)
		places.append(at(place, x=random.uniform(-8, 8), y=random.uniform(-8, 8), z=random.uniform(0, 360), size=(1, 1, drop)))
	b.many(forms, leaf(colour, tip=lighter(colour, 1.35)), places, fine=0.8, on=on)


def moss_strip(long, wide, seed):
	"""A hanging strip, ragged, drawn to a point, bent across so that it is seen from every side"""
	def place(u, v):
		half = wide / 2 * (1 - v ** 3) * (0.75 + 0.35 * np.sin(v * 11 + seed * 2))
		side = (u - 0.5) * 2
		return np.stack([side * half + 0.05 * np.sin(v * 5 + seed), 0.05 * (1 - side ** 2) * (1 - v) + 0.06 * np.sin(v * 4 + seed * 1.7), -v * long], -1)
	return sheet(place, 2, 3, 0.025, crease=80)


def mushroom(wide, high, seed=0, flat=0.45):
	"""Its cap, its stem"""
	lean = np.random.RandomState(seed).uniform(-0.12, 0.12, 2) * high
	top = lathe([(0.0, -0.02), (0.55, -0.05), (0.98, -0.06), (1.0, 0.03), (0.82, 0.30), (0.45, 0.48), (0, 0.55)], 12, crease=70)
	top = top.scaled(wide / 2, wide / 2, wide * flat).moved(lean[0], lean[1], high)
	stem = tube([(0, 0, -0.1), (lean[0] * 0.3, lean[1] * 0.3, high * 0.5), (lean[0], lean[1], high + wide * 0.03)], [wide * 0.16, wide * 0.09, wide * 0.11],
		7, 2)
	return top, stem


def mushrooms(b, places, colour=ROSE, on='root'):
	"""(where, how wide, how high) each"""
	forms = [mushroom(wide, high, i) for i, (_, wide, high) in enumerate(places)]
	b.put([top.to(where) for (top, _), (where, _, _) in zip(forms, places)], cap(colour), on=on)
	b.put([stem.to(where) for (_, stem), (where, _, _) in zip(forms, places)], plaster('#d9c4d6', VIOLET), fine=0.6, on=on)


def poppy(wide=0.5, petals=6, layers=2):
	"""A flower of thick ragged petals, looking up (its middle at the origin)"""
	out = []
	for layer in range(layers):
		for i in range(petals - layer):
			def place(u, v, layer=layer):
				side = (u - 0.5) * 2
				reach = wide / 2 * (1 - layer * 0.35) * v * (1 - 0.18 * side ** 2)
				lift = wide * ((0.10 + layer * 0.16) * v ** 1.5 + 0.05 * np.sin(u * 9) * v)
				return np.stack([side * wide * 0.30 * (0.25 + 0.75 * np.sin(v * 2.2)) * (1 - layer * 0.25), -reach, lift], -1)
			out.append(sheet(place, 2, 2, 0.03).turned(z=360 * i / (petals - layer) + layer * 31))
	return together(out)


def silk_ball(wide, seed=0):
	"""A bale of thread"""
	return ball(wide / 2, 10, 7, 0.85).roughened(wide * 0.04, 0.2, seed).moved(z=wide * 0.36)


def swag(a, b, drop, wide, thick=0.05, folds=3, across=12):
	"""Cloth hung between two points in a bow, gathered at both"""
	a, b = np.asarray(a, 'f8'), np.asarray(b, 'f8')

	def place(u, v):
		full = np.sin(u * math.pi)
		base = a + (b - a) * u[..., None]
		base[..., 2] -= drop * 4 * u * (1 - u) + wide * v * (0.18 + 0.82 * full)
		out = 0.06 * np.sin(v * folds * math.pi) * full + 0.05
		base[..., 1] -= out
		return base
	return in_shares(sheet(place, across, 5, thick))


def curtain(wide, high, side=1, tied=0.55, thick=0.045, folds=3):
	"""Half a door's curtain, from its top at the origin, held back to the `side` (1: to the right) at `tied` of the way down"""
	def place(u, v):
		held = np.where(v < tied, ease(v / tied), 1 - 0.45 * ease((v - tied) / (1 - tied)))
		inner = -wide * (1 - 0.80 * held)
		x = inner * (1 - u)
		fold = np.sin(u * folds * 2 * math.pi) * 0.05 * (0.5 + 0.5 * v)
		return np.stack([side * x, fold - 0.02, -high * v - 0.06 * (1 - u) * v], -1)
	return in_shares(sheet(place, 12, 6, thick))


def funnel(wide, high, deep, spread=0.25, thick=0.09, across=18, down=5):
	"""The mouth of a silk door: an arch from the ground over to the ground, wide at its front (y = 0) and narrower going in"""
	def place(u, v):
		a = u * math.pi
		grow = 1 + spread * (1 - v) ** 2
		x = -np.cos(a) * wide / 2 * grow * (1 + 0.10 * np.sin(a) ** 2)
		z = np.sin(a) ** 0.72 * high * (1 + spread * 0.55 * (1 - v) ** 2) + 0.10 * high * np.exp(-((u - 0.5) / 0.09) ** 2) * (1 - v)
		return np.stack([x, v * deep + 0.05 * np.sin(u * 23) * (1 - v), z - 0.08], -1)
	return sheet(place, across, down, thick, 75)


def arch_line(wide, high, many=14, grow=1.25, rise=1.14):
	"""The line of a `funnel`'s rim"""
	line = []
	for u in np.linspace(0, 1, many):
		a = u * math.pi
		x = -math.cos(a) * wide / 2 * grow * (1 + 0.10 * math.sin(a) ** 2)
		z = max(math.sin(a), 0) ** 0.72 * high * rise + 0.10 * high * math.exp(-((u - 0.5) / 0.09) ** 2)
		line.append((x, 0, z - 0.08))
	return line


# ---------------------------------------------------------------- the halls

def silk_window(b, cocoon, round_front, share, wide, tall, tilt, kind, on):
	"""A slit in a cocoon: the light, ribs across it, its lips rolled, the upper heavier than the lower"""
	place = cocoon.spot(round_front, share, 0.0)
	pitch = cocoon.pitch(round_front, share)

	def put(shape):
		return facing(shape.turned(y=tilt), place, round_front, pitch)
	outline = almond(wide, tall)
	b.put(put(cut_out(outline, 0.12)), lit_silk(kind, middle=(0, 0), every=tall * 0.3, rays=9), on=on, fine=1.3)
	many = len(outline)
	lids = []
	for start, heavy in ((0, 0.085), (many // 2, 0.055)):
		path = [(x * 1.10, -0.05, z * 1.12) for x, z in (outline[(start + i) % many] for i in range(many // 2 + 1))]
		lids.append(tube([np.multiply(path[0], (1.14, 1, 1)), *path[1:-1], np.multiply(path[-1], (1.14, 1, 1))], [0.02, heavy, heavy, 0.02], 5, 1, crease=80))
	b.put([put(lid) for lid in lids], silk('#cbb1d8', VIOLET, 70, coarse=0.5), on=on)
	bars = [((x, -0.05, -tall * 0.5 * k), (x * 1.12, -0.10, 0), (x, -0.05, tall * 0.5 * k)) for x,
		k in ((-wide * 0.22, 0.72), (wide * 0.02, 0.95), (wide * 0.25, 0.68))]
	b.put([put(tube(bar, 0.026, 4, 1)) for bar in bars], tree(PLUM, VIOLET, mossy=0), on=on, fine=0.6)


def silk_door(b, place, wide=1.35, high=2.35, deep=1.15, kind='honey'):
	"""A mouth of silk with a rolled lip, two curtains tied back, the light of the inside behind threads"""
	shift = lambda shape: shape.to(place)
	b.put(shift(funnel(wide, high, deep)), silk(SILK, ROSE, 60, LIGHTS[kind][1], 0.3), fine=1.2)
	rim = arch_line(wide, high)
	b.put(shift(tube(rim, 0.10, 7, 2, form=lambda a, s: 1 + 0.16 * np.cos(2 * a + s * 60), crease=80)), rope_paint(SILK, 0.16), fine=1.2)
	b.put(shift(tube([(x * 1.13, 0.10, z * 1.06) for x, _, z in rim], 0.055, 6, 2)), rope_paint(ROSE, 0.12))
	back = cut_out([(x * 0.86, z * 0.90) for x, _, z in rim], 0.06).moved(0, deep * 0.94, 0)
	b.put(shift(back), lit_silk(kind), fine=1.1)
	for side in (-1, 1):
		cloth_ = curtain(wide * 0.62, high * 0.98, side).moved(side * wide * 0.56, 0.22, high * 0.99)
		top = np.add(place, (side * wide * 0.45, 0.2, high))
		hangs = b.hanging('curtain_left' if side < 0 else 'curtain_right', top, top - (0, 0, high * 0.9), 3)
		b.put(shift(cloth_), curtain_cloth(CRIMSON, AMBER), on=hangs, fine=1.2)
		b.put(shift(ring(0.13, 0.035, 10, 5, 0.7, 1.0).turned(x=80).moved(side * wide * 0.50, 0.20, high * 0.45)), rope_paint(AMBER, 0.05))


@stuff
def curtain_cloth(t, colour=CRIMSON, trim=AMBER):
	"""Heavy cloth with a worked border: its folds run down it"""
	u, v = t.x, t.z
	fold = noise(np.stack([u, v * 0.1, t.part * 7], -1), 0.07, 1, 3)
	t.lay(colour)
	t.lay(darker(colour, 0.55), span(fold, 0.48, 0.75) * 0.75)
	t.lay(lighter(colour, 1.4), span(1 - fold, 0.52, 0.8) * 0.6)
	t.raise_((fold - 0.5) * 0.05)
	edge = np.minimum(u, 1 - v)
	t.lay(trim, span(edge, 0.03, 0.04) * (1 - span(edge, 0.075, 0.085)))
	beads = np.abs(np.where(u < 1 - v, v, u) * 30 % 1 - 0.5)
	t.lay(CREAM, (1 - span(np.hypot(beads / 4, (edge - 0.115) * 2.5), 0.05, 0.07)))
	t.lay(darker(colour, 0.5), t.hollow * 0.6)
	t.crisp[:] = 0.6


def hall_trees(tier):
	"""The trees of a hall: the lines of their trunks. The two at the front go on up as its feelers, higher with each tier"""
	feelers = {
		1: [(-0.50, 0.05, 4.40), (-0.92, -0.10, 4.95), (-1.62, -0.45, 5.25), (-2.10, -0.70, 4.95)],
		2: [(-0.50, 0.10, 4.40), (-0.98, 0.15, 5.10), (-1.52, 0.05, 6.10), (-1.62, -0.15, 6.95), (-2.10, -0.45, 7.20), (-2.35, -0.60, 6.85)],
		3: [(-0.50, 0.10, 4.40), (-0.98, 0.20, 5.10), (-1.62, 0.20, 6.30), (-1.98, 0.10, 7.55), (-1.66, 0.0, 8.75), (-0.98, -0.05, 9.40), (-0.42, -0.08, 9.62)]
	}[tier]
	front = [(-1.55, -1.70, -0.2), (-1.98, -1.72, 0.75), (-1.82, -1.30, 1.75), (-1.95, -0.90, 2.75), (-1.25, -0.30, 3.70)] + feelers
	back = [(-1.40, 1.75, -0.2), (-1.90, 1.80, 1.1), (-1.68, 1.55, 2.2), (-1.70, 1.10, 3.1), (-0.90, 0.65, 4.05), (-0.10, 0.35, 4.55)]
	return front, back


def flipped(line):
	return [(-x, y, z) for x, y, z in line]


def both(line):
	"""A line and its image on the other side"""
	return line, flipped(line)


def hall(b, tier):
	"""One place in three ages: each tier puts its own on what stood"""
	bark_, thread = tree(), silk_rope()
	lamps = Lamps(b)
	front, back = hall_trees(tier)
	for side, line in enumerate(both(front)):
		b.put(limb(line, [0.27, 0.23, 0.20, 0.17, 0.13, 0.13, 0.17, 0.15, 0.03] if tier > 2 else [0.27, 0.23, 0.20, 0.17, 0.13, 0.10, 0.035], side + 2, 9, 3),
			bark_)
		b.put(roots(line[0], 0.28, 4, 0.7, side + 3, 200 + side * 60), bark_, fine=0.8)
	for side, line in enumerate(both(back)):
		b.put(limb(line, [0.25, 0.21, 0.18, 0.14, 0.12], side + 5, 9, 4), bark_, fine=0.8)
		b.put(roots(line[0], 0.25, 3, 0.65, side + 8, 30 + side * 60), bark_, fine=0.6)
	spurs = [[front[3], (-2.25, -0.85, 3.25), (-2.45, -0.55, 3.20)], [back[3], (-2.15, 0.85, 3.50), (-2.40, 0.45, 3.40)],
		[back[2], (-1.95, 1.95, 2.55), (-1.75, 2.25, 2.55)]]
	for i, spur in enumerate(spurs):
		for side, line in enumerate(both(spur)):
			b.put(limb(line, [0.12, 0.07, 0.03], i + side * 3, 6, 4), bark_, fine=0.7)
	great = _great_cocoon(b)
	silk_door(b, (0, -1.72, 0))
	_bound(b, tier, great, front, back, thread)
	_little_ones(b, spurs, thread)
	for i, line in enumerate((*both(front[4:]), *both(back[2:5]))):
		strips(b, line, 8 - tier, (0.35, 0.85), MOSS if i < 2 else TEAL, i, 0.15, 0.95)
	tip = front[-1]
	if tier < 3:
		lamps.hang(tip, 0.25, 0.25, 'moon', light=True)
		lamps.hang((-tip[0], tip[1], tip[2]), 0.32, 0.25, 'moon')
	for side in (-1, 1):
		lamps.hang((side * 2.42, -0.58, 3.18), 0.45, 0.24, 'honey')
		lamps.hang((side * 1.02, -1.98, 2.40), 0.12, 0.17, 'rose', light=side > 0)
	_doorstep(b)
	b.point('door', (0, -1.75, 0.1))
	b.point('rally', (0, -2.6, 0))
	b.point('fire1', (-1.2, -0.95, 3.5))
	b.point('fire2', (1.5, 0.0, 3.6))
	b.point('fire3', (0.3, 2.1, 3.0))
	b.point('smoke1', (0.5, -0.7, 4.6))
	moves = []
	if tier > 1:
		moves.append(_second_storey(b, tier, lamps))
	if tier > 2:
		moves.append(_moon(b, front, lamps, thread))
	lamps.made()

	def idle(t):
		poses = {'great': dict(grow=1 + 0.012 * wave(t), turn=(0.8 * wave(t, 1, 0.2), 0.8 * wave(t, 1, 0.5), 0))}
		for i in range(3):
			poses['small%d' % i] = dict(turn=(5 * wave(t, 1, i * 0.3), 4 * wave(t, 1, i * 0.4 + 0.2), 0), grow=1 + 0.03 * wave(t, 2, i * 0.3))
		for name, much in (('hood_left', 1), ('hood_right', -1)):
			poses[name] = dict(turn=(0, much * (2.5 * wave(t, 2) + 1.5 * wave(t, 3, 0.2)), 0))
		for move in moves:
			poses.update(move(t))
		return {**poses, **b.waving(t, 4, 1), **lamps.swinging(t)}
	def work(t):
		# (somebody is about to come out of it)
		poses = idle(t)
		poses['great'] = dict(grow=1.012 + 0.022 * wave(t, 2), turn=(1.2 * wave(t, 2, 0.2), 1.2 * wave(t, 2, 0.5), 0))
		for name, much in (('hood_left', 1), ('hood_right', -1)):
			poses[name] = dict(turn=(0, much * 9 * wave(t, 3), 0))
		return poses
	b.clip('Idle_A', 6, idle)
	b.clip('Work', 3, work)
	if tier > 2:
		b.clip('Lit', 6, lambda t: {**idle(t), 'moon_light': dict(grow=MOON_LIT + 0.05 * wave(t, 2))})


def _great_cocoon(b):
	"""The hall itself, with its windows and the owner's mantle"""
	great = Cocoon((0, 0.38, 0.75), 3.95, 1.56, 1.3, lean=(0, -0.08))
	b.joint('great', (0, 0.38, 4.4))
	b.put(great.shape(26, 20).cut(_plug(1.30, 2.30, 1.7).moved(0, -1.6, 0)), silk(tint='#d783a8', lit=LIGHTS['honey'][1], much=0.35), on='great')
	for i in range(8):
		wound = great.band(-170 + i * 53, 190 + i * 53, 0.24 + i * 0.065, 0.42 + i * 0.065, 0.045 + 0.014 * (i % 3), 5, 15)
		b.put(wound, silk((SILK, '#d9a9c6', '#c7b2e2')[i % 3], SILK_SHADE, 80), on='great', fine=0.7)
	for side in (-1, 1):
		silk_window(b, great, side * 23, 0.655, 0.86, 0.30, side * -34, 'moon', 'great')
		silk_window(b, great, side * 56, 0.675, 0.52, 0.22, side * -48, 'moon', 'great')
		silk_window(b, great, side * 100, 0.50, 0.55, 0.30, side * -12, 'honey', 'great')
	b.put(great.patch(-180, 180, 0.82, 0.985, 45, 4, 0.055, 0.05, 9, 0.095, 18, 0.03), mantle_cloth(), on='great', team=True)
	return great


def _bound(b, tier, great, front, back, thread):
	"""What ties it to the trees: a knot of thread round the crown, ropes, veils at its sides, and the wings over its door"""
	# (what the gallery hides of the knot is left out)
	for i in range(5 if tier == 1 else 2):
		b.put(ring(1, 0.085, 14, 5, 0.50 + 0.05 * (i % 2), 0.60 + 0.04 * (i % 3)).turned(x=90 + (i % 3 - 1) * 5, z=i * 25).moved(0, 0.26, 4.22 + i * 0.115),
			thread)
	knot = lathe([(0.52, 4.18), (0.62, 4.45), (0.56, 4.72), (0.30, 4.92), (0.10, 5.05), (0, 5.06)], 12, smooth=2)
	b.put(knot.scaled(1, 0.85, 1).moved(0, 0.28).roughened(0.04, 0.3, 4), silk('#c9a6d6', PLUM, 70))
	for line, where, thick in ((front, 2 / (len(front) - 1), 0.23), (front, 3 / (len(front) - 1), 0.20), (back, 0.42, 0.20), (back, 0.62, 0.17)):
		for one in both(line):
			b.put(wound(one, where, thick, 2 if tier > 2 else 3), thread, fine=0.7)
	for tree_, degrees, share in ((front[3], -40, 0.60), (front[2], -66, 0.46), (back[3], -138, 0.62), (back[2], -128, 0.42)):
		for side in (1, -1):
			start = np.multiply(tree_, (side, 1, 1))
			b.put(rope(slack(start, great.spot(side * degrees, share, 0.02), 0.08), 0.05, 5, 2), thread, fine=0.7)
	hood = wing_shape((0.95, 1.55, 1.75, 1.15, 0.80), -14, 66, 4, 0.22, 0.06, 13, 5).turned(x=-36)
	for side, name in ((-1, 'hood_left'), (1, 'hood_right')):
		b.joint(name, (side * 0.22, -1.86, 2.42))
		b.put((hood if side > 0 else hood.mirrored()).to((side * 0.20, -1.80, 2.42)),
			wing('#c14f78', PLUM, CREAM, veins=6, eye_at=(0.48, 0.66), eye_size=0.12), on=name, fine=1.3)
	b.put([ball(0.16, 9, 7, 1.5).turned(x=-34).moved(0, -1.88, 2.66), ball(0.12, 8, 6, 1.0).moved(0, -2.0, 2.92)], silk('#b795cf', PLUM, 70, coarse=0.4))
	feelers = [tube([(side * 0.04, -2.04, 2.98), (side * 0.16, -2.20, 3.22), (side * 0.40, -2.28, 3.30)], [0.035, 0.03, 0.012], 5, 3) for side in (-1, 1)]
	b.put(feelers, thorn_paint())
	for side, name in ((-1, 'veil_left'), (1, 'veil_right')):
		hangs = b.hanging(name, (side * 1.88, 0.2, 2.1), (side * 1.88, 0.2, 0.9), 3)
		b.put(swag((side * 1.86, -1.22, 2.10), (side * 1.88, 1.58, 2.25), 0.25, 0.95, folds=3), curtain_cloth(PLUM, ROSE), on=hangs, fine=0.8)


def _little_ones(b, spurs, thread):
	"""Small cocoons on the spurs, each with somebody asleep in it"""
	hung = [(flipped(spurs[1])[2], 1.30, 0.40, ROSE), (spurs[1][2], 1.05, 0.33, MOSS), (spurs[2][2], 0.95, 0.32, VIOLET)]
	for i, (hook, high, wide, colour) in enumerate(hung):
		foot = np.subtract(hook, (0, 0, high + 0.28))
		joint = b.joint('small%d' % i, hook)
		b.put(Cocoon(foot, high, wide, i * 2.1, Cocoon.DROP).shape(11, 8), silk(tint=colour, coarse=0.6, lit=LIGHTS['rose'][1], much=0.3), on=joint)
		b.put(rope([foot + (0, 0, high * 0.95), foot + (0, 0, high + 0.15), np.add(hook, (0, 0, 0.03))], 0.04, 5, 2), thread, on=joint)


def _doorstep(b):
	"""The ground before the door: caps to step on, bales of thread, flowers"""
	mushrooms(b, [((-1.10, -2.05, 0), 0.62, 0.30), ((-1.48, -2.12, 0), 0.36, 0.48), ((1.24, -2.12, 0), 0.46, 0.40), ((2.05, -0.75, 0), 0.55, 0.36),
		((-2.05, 0.6, 0), 0.6, 0.45)])
	b.put([silk_ball(0.5, 1).moved(0.98, -1.55), silk_ball(0.38, 2).moved(1.38, -1.62), silk_ball(0.36, 3).moved(1.14, -1.52, 0.38)],
		silk(coarse=0.5, slant=40))
	steps = [lathe([(wide, 0), (wide - 0.03, 0.08), (0, 0.10)], 14).scaled(1, 0.52, 1).moved(0, y, z) for wide, y,
		z in ((0.66, -2.06, 0.02), (0.55, -1.74, 0.07))]
	b.put(steps, cap(VIOLET, '#b99be0'), fine=0.8)
	poppies(b, [((-0.98, -2.32, 0.34), 0.42), ((2.12, -1.35, 0.42), 0.46), ((-2.22, -1.15, 0.40), 0.40)])


def poppies(b, places, colour='#d8405f'):
	"""(where its head is, how wide) each, on a stalk"""
	b.many(poppy(0.5, 5, 2), leaf(colour, '#ffd0c0', '#8e2450'), [at(place, x=24, z=40 * i, size=wide * 2) for i, (place, wide) in enumerate(places)])
	b.put([tube([(x, y, -0.05), (x + 0.04, y + 0.05, z * 0.6), (x, y, z)], 0.028, 5, 2) for (x, y, z), _ in places], leaf(MOSS), fine=0.5)


def _second_storey(b, tier, lamps):
	"""A smaller cocoon over the first, a ring of silk to walk on round it, and the wings behind"""
	upper = Cocoon((0, 0.32, 4.75), 2.25, 0.88, 4.1, lobes=0.05)
	b.joint('upper', (0, 0.32, 6.8))
	b.put(upper.shape(20, 14), silk('#dcc0e4', '#8a5fb0', tint=ROSE, lit=LIGHTS['rose'][1], much=0.35), on='upper')
	for i in range(4):
		b.put(upper.band(i * 80, 340 + i * 80, 0.18 + i * 0.12, 0.34 + i * 0.12, 0.045), silk((SILK, '#d9a9c6')[i % 2], SILK_SHADE, 80), on='upper', fine=0.7)
	for degrees, kind in ((-46, 'moon'), (0, 'honey'), (46, 'moon')):
		silk_window(b, upper, degrees, 0.44, 0.80 if degrees == 0 else 0.62, 0.30, 84, kind, 'upper')
	b.put(upper.patch(-180, 180, 0.76, 0.985, 28, 4, 0.05, 0.05, 7, 0.10, 14, 0.03), mantle_cloth(), on='upper', team=True)
	# ---- the gallery: a hoop on ropes, silk stretched from it to the crown, its rail hung with swags
	hoop = [(math.cos(a) * 1.42, 0.30 + math.sin(a) * 1.20, 4.86 + 0.05 * math.sin(a * 3)) for a in np.linspace(0, 2 * math.pi, 25)]
	b.put(tube(hoop, 0.075, 7, 1, form=lambda a, s: 1 + 0.15 * np.cos(2 * a + s * 80), crease=80), rope_paint(SILK, 0.14))
	floor = lathe([(0.35, 4.50), (0.9, 4.62), (1.36, 4.80), (1.40, 4.86), (0.9, 4.72), (0.35, 4.62)], 24)
	b.put(floor.scaled(1, 0.86, 1).moved(0, 0.30), silk('#c3a0d6', PLUM, 8, coarse=1.4), fine=0.7)
	for i in range(8):
		ends = [(math.cos(q) * 1.45, 0.30 + math.sin(q) * 1.23, 4.84) for q in (math.radians(-90 + i * 45), math.radians(-45 + i * 45))]
		b.put(_hung_out(*ends, 0.12, 0.42 if i % 2 else 0.55, (0, 0.30)), curtain_cloth((CRIMSON, '#b5662e')[i % 2], CREAM), fine=0.8)
	for i in range(4):
		lamps.hang(hoop[(3 + i * 6) % 24], 0.30, 0.19, ('honey', 'rose')[i % 2], light=i == 0)
	# ---- the wings, spread as of something that has settled there
	# (they have grown with the third age, and lean out past the crescent)
	large = wing_shape((1.25, 1.95, 2.60, 3.10, 2.75, 1.60), 2, 82, 6, 0.32, 0.08, 16, 5)
	if tier > 2:
		large = large.scaled(1.32, 1.1, 1.32).turned(y=13)
	wings = [('wing', large, (0.42, 0.88, 4.10), wing('#b23a62', PLUM, '#f3c9a0', veins=8, eye_at=(0.62, 0.62), eye_size=0.13, lit=0.4), -8)]
	if tier > 2:
		hind = wing_shape((1.0, 2.0, 3.35, 2.35, 1.75, 2.0, 1.85, 1.2), -74, 20, 5, 0.26, 0.07, 18, 5).scaled(1.12)
		wings.append(('hind', hind, (0.40, 1.02, 3.95), wing('#6fc09a', '#4a4f96', CREAM, veins=7, eye=LIGHTS['honey'][1], eye_at=(0.66, 0.64), eye_size=0.13,
			lit=0.4), 4))
	for name, form, (x, y, z), made_of, lean in wings:
		b.joint(name + '_right', (x, y, z))
		b.joint(name + '_left', (-x, y, z))
		b.put(form.turned(x=lean).moved(x, y, z), made_of, on=name + '_right', fine=1.1)
		b.put(form.turned(x=lean).mirrored().moved(-x, y, z), made_of, on=name + '_left', fine=1.1)
	b.point('smoke2', (0, -0.8, 6.6))
	b.point('fire4', (0.5, -0.9, 5.9))

	def moves(t):
		poses = {'upper': dict(grow=1 + 0.018 * wave(t, 1, 0.4), turn=(1.2 * wave(t, 1, 0.1), 1.0 * wave(t, 1, 0.6), 0))}
		for i, (name, *_) in enumerate(wings):
			slow = 5 * wave(t, 1, i * 0.12) + 1.5 * wave(t, 3, i * 0.2)
			poses[name + '_right'] = dict(turn=(0, 0, slow - 3))
			poses[name + '_left'] = dict(turn=(0, 0, 3 - slow))
		return poses
	return moves


def _hung_out(a, c, drop, wide, middle, thick=0.05):
	"""A swag that hangs outwards of `middle` (x, y)"""
	a, c = np.asarray(a, 'f8'), np.asarray(c, 'f8')

	def place(u, v):
		full = np.sin(u * math.pi)
		base = a + (c - a) * u[..., None]
		base[..., 2] -= drop * 4 * u * (1 - u) + wide * v * (0.25 + 0.75 * full)
		out = unit(np.stack([base[..., 0] - middle[0], base[..., 1] - middle[1]], -1))
		much = 0.07 + 0.09 * full + 0.05 * np.sin(v * 9) * full
		base[..., :2] += out * much[..., None]
		return base
	return in_shares(sheet(place, 6, 3, thick))


# (what burns in the great lamp is made this many times smaller than it is when it is lit, and lies in the middle of the glass until then)
@stuff
def full_moon(t):
	"""The light in the great lamp: a moon's face, pale green, its seas deeper"""
	seas = t.clouds(0.17, 2, 3)
	near, _, which = t.cells(0.12, 5)
	t.lay('#62cf98')
	t.lay('#2f9f82', span(seas, 0.50, 0.66) * 0.85)
	t.lay('#a4edb4', span(1 - seas, 0.58, 0.78) * 0.8)
	crater = (which > 0.62) * (1 - span(near, 0.30, 0.36))
	t.lay('#b4f5c0', crater * 0.7)
	t.lay('#3bae8a', (which > 0.62) * (1 - span(near, 0.20, 0.26)) * 0.8)
	t.shine(t.colour, 0.55)
	t.crisp[:] = 0.6


MOON_LIT = 3.4


def _moon(b, front, lamps, thread):
	"""The great lamp in the crescent the two trees have grown into: dim glass, until the clip `Lit` lets the light in it (`moon_light`) grow over it"""
	middle = np.array((0, 0.02, 8.02))
	radius = 0.92
	b.joint('moon', middle + (0, 0, 1.45))
	b.joint('moon_light', middle, 'moon')
	b.point('lamp', middle, 'moon')
	glass_ball = ball(radius * 0.94, 20, 12, 0.94)
	glass_ball.own = glass_ball.points / (1, 1, radius * 2) + (0, 0, 0.5)
	b.put(glass_ball.to(middle), lamp_glass('dusk', 0.35, 0), on='moon', fine=1.1)
	b.put(ball(radius * 0.965 / MOON_LIT, 18, 10, 0.94).to(middle), full_moon(), on='moon_light', fine=3.4)
	for i in range(10):
		rib = [(math.cos(a) * radius * 1.02, 0, math.sin(a) * radius * 0.98) for a in np.linspace(-1.35, 1.35, 8)]
		b.put(tube(rib, [0.03, 0.05, 0.055, 0.05, 0.03], 4, 1).turned(z=i * 36).to(middle), metal('#d8b36a', 0.8), on='moon', fine=0.7)
	b.put(ring(radius * 1.03, 0.05, 24, 6).turned(x=90).to(middle), metal('#d8b36a', 0.8), on='moon')
	top = lathe([(0.52, 0.74), (0.46, 0.88), (0.22, 0.98), (0.12, 1.12), (0, 1.14)], 12, smooth=2)
	foot = lathe([(0, -1.12), (0.12, -1.04), (0.24, -0.96), (0.50, -0.76), (0.48, -0.70)], 12, smooth=2)
	b.put([top.to(middle), foot.to(middle)], metal('#d8b36a', 0.8), on='moon')
	b.put(ring(0.11, 0.035, 10, 5).to(middle + (0, 0, 1.18)), metal('#d8b36a', 0.8), on='moon')
	# ---- it hangs from both tips of the crescent; thorns along its back, veils down from it
	left, right = both(front)
	b.put([rope(slack(line[-2], middle + (0, 0, 1.24), 0.03), 0.05, 5, 1) for line in (left, right)], thread)
	places = thorns_on(left[6:], 7, 3, 0.05, 0.9, (0.9, 1.5)) + thorns_on(right[6:], 7, 9, 0.05, 0.9, (0.8, 1.4))
	b.many(thorn(0.34, 0.05), thorn_paint(), places)
	for i, line in enumerate((left, right)):
		side = -1 if i == 0 else 1
		hangs = b.hanging('train%d' % i, (side * 1.90, 0.12, 7.3), (side * 1.95, 0.25, 4.6), 4)
		train = cloth(0.62, 2.8, 6, 6, 3, 0.09, 'point', 0.05, i, 0.55)
		b.put(in_shares(train).turned(z=side * 24).moved(side * 1.88, 0.12, 7.35), curtain_cloth(PLUM, ROSE), on=hangs)
		lamps.hang(np.add(line[8], (side * 0.02, 0, 0)), 0.30, 0.18, 'rose')
		lamps.hang(line[6], 0.40, 0.20, 'honey')
	return lambda t: {'moon': dict(turn=(2.5 * wave(t), 2 * wave(t, 1, 0.25), 0))}


def _plug(wide, high, deep):
	"""A tunnel's inside, closed: to cut a door with"""
	line = [(x * 0.80, z * 0.86) for x, _, z in arch_line(wide, high)]
	return cut_out(line, deep).moved(0, deep / 2, 0)


@building(size=2048)
def silkhollow(b):
	"""A great cocoon hung in four bent trees"""
	hall(b, 1)


@building(size=2048)
def duskcourt(b):
	"""The silkhollow with a second cocoon over the first, wings spread behind it, a gallery of silk"""
	hall(b, 2)


@building(size=2048)
def palepalace(b):
	"""The duskcourt under a crescent grown of its own trees, with the great lamp in it"""
	hall(b, 3)


# ---------------------------------------------------------------- more forms, for the rest

def saddle(path, first, last, round_, drop, thick=0.05, across=10, down=9, scallops=3):
	"""A cloth laid over a bough: between two shares of its line, over its back and down `drop` on both sides, its feet in scallops"""
	line = curve(path, 8)
	shares = np.linspace(0, 1, len(line))

	def on_line(s):
		return np.stack([np.interp(s, shares, line[:, k]) for k in range(3)], -1)

	def place(u, v):
		s = first + (last - first) * u
		side = unit(np.cross(unit(on_line(s + 0.02) - on_line(s - 0.02)), UP))
		turn = np.clip((v - 0.5) / 0.22, -1, 1)
		below = np.maximum(np.abs(v - 0.5) - 0.22, 0) / 0.28
		reach = round_ * (1.12 + 0.35 * below + 0.12 * np.sin(u * 14) * below)
		long = drop * (0.78 + 0.22 * np.abs(np.sin(u * scallops * math.pi)))
		out = on_line(s) + side * (np.sin(turn * math.pi / 2) * reach)[..., None]
		out[..., 2] += np.cos(turn * math.pi / 2) * reach - below * long
		return out
	made = in_shares(sheet(place, across, down, thick))
	# (it is painted from its back to its feet, the same on both sides)
	made.own[:, 2] = np.abs(made.own[:, 2] - 0.5) * 2
	return made


def bell(wide, top, hem, ruffles=9, deep=0.10, thick=0.06, sides=36, neck=0.12, flare=0.18):
	"""A bell of cloth, closed: from its neck at `top` out to its hem at `hem`, that stands in ruffles"""
	high = top - hem
	outside = [(neck, 0), (wide * 0.42, -0.08 * high), (wide * 0.74, -0.32 * high), (wide * 0.90, -0.68 * high), (wide * (1 + flare), -high)]
	inside = [(max(r - thick, 0.02), z - thick * 0.6) for r, z in outside[::-1]]
	inside[0] = (outside[-1][0] - thick, outside[-1][1] + 0.01)

	def ruffled(angle, share):
		near = math.exp(-((share - 0.5) / 0.20) ** 2)
		return 1 + deep * near * np.cos(ruffles * angle + 1.5 * np.sin(angle * 2))
	shape = lathe((outside + inside)[::-1], sides, form=ruffled, crease=70).moved(z=top)
	x, y, z = shape.points.T
	shape.own = np.stack([np.arctan2(y, x) / (2 * math.pi) + 0.5, np.full(len(x), wide), np.clip((top - z) / high, 0, 1)], -1)
	return shape


def needle(long, thick=0.055):
	"""Upright, its point at the origin, an eye at its head"""
	shaft = tube([(0, 0, 0), (0, 0, long * 0.25), (0, 0, long * 0.88)], [0.004, thick, thick * 0.9], 6, 3)
	return together([shaft, ring(thick * 2.0, thick * 0.62, 10, 5, 1.9, 1.0).moved(z=long * 0.88 + thick * 3.2)])


def poles(b, lines, thick, made_of, seed=0):
	b.put([limb(line, thick, seed + i, 7, 3) for i, line in enumerate(lines)], made_of)


def bales(b, places, colours):
	"""Balls of thread: (where, how wide) each, in several colours"""
	for i, (place, wide) in enumerate(places):
		colour = colours[i % len(colours)]
		b.put(silk_ball(wide, i).to(place), silk(colour, darker(colour, 0.6), 38, coarse=0.5), fine=0.8)


def burning(kind, much=0.8):
	"""What gives light with nothing before it: coloured all through, so that it is not white at night"""
	glass_, burns = LIGHTS[kind]
	return glow(glass_, burns, much)


def candles(b, places, kind):
	"""Left standing on the ground by whoever prayed there, burnt down more or less"""
	tall = [0.8 + 0.6 * (i % 3) for i in range(len(places))]
	wax = lathe([(0.12, -0.05), (0.10, 0.24), (0.12, 0.30), (0, 0.31)], 8)
	b.many(wax, plaster('#f3dfc6', ROSE), [at((x, y, 0), size=(1.1, 1.1, high)) for (x, y), high in zip(places, tall)])
	flame = lathe([(0, 0), (0.055, 0.06), (0.03, 0.16), (0, 0.26)], 6)
	b.many(flame, burning(kind), [at((x, y, 0.31 * high)) for (x, y), high in zip(places, tall)])


NEEDLE = '#cfd6ea'


# ---------------------------------------------------------------- the rest

@building(size=1024)
def larderweb(b):
	"""A fat spindle standing on its point in a nest: what they eat is spun, and kept here"""
	bark_, twig = tree(), bark('#8a5a6e', '#caa0a0', 0.4)
	lamps = Lamps(b)
	arms = [[(0.02, 0.10, 0.35), (-0.55, 0.05, 0.75), (-0.92, -0.10, 1.35), (-0.78, -0.12, 1.95)],
		[(0.05, 0.12, 0.35), (0.50, -0.20, 0.72), (0.86, -0.42, 1.25), (0.80, -0.35, 1.70)],
		[(0.05, 0.15, 0.40), (0.35, 0.60, 0.95), (0.55, 0.92, 1.75), (0.38, 0.72, 2.75), (0.02, 0.30, 3.42), (-0.45, -0.05, 3.30)]]
	for i, arm in enumerate(arms):
		b.put(limb(arm, [0.22, 0.16, 0.11, 0.07, 0.025] if i == 2 else [0.20, 0.14, 0.09, 0.03], i, 8, 4), bark_)
	b.put(limb([(0.10, 0.18, -0.15), (-0.05, 0.10, 0.25), (0.05, 0.12, 0.62)], [0.27, 0.22, 0.20], 5, 9, 3), bark_)
	b.put(roots((0.08, 0.16, 0), 0.26, 6, 0.85, 4), bark_, fine=0.8)
	# ---- the nest, and what is wrapped up in it
	random = np.random.RandomState(5)
	for i in range(7):
		reach = 0.62 + 0.045 * i
		turns = np.linspace(i, i + 2 * math.pi, 11)
		loop = [(math.cos(a) * reach * x, math.sin(a) * reach * 0.95 * y, 0.72 + i * 0.075 + (x - 1) * 0.7) for a,
			(x, y) in zip(turns, random.uniform(0.93, 1.07, (11, 2)))]
		b.put(tube(loop, 0.05, 5, 2), twig, fine=0.7)
	sticks = []
	for i, a in enumerate(np.linspace(0, 5.9, 14)):
		sticks.append(at((math.cos(a) * 0.80, math.sin(a) * 0.76, 0.86 + 0.1 * (i % 3)), z=math.degrees(a),
			size=random.uniform(0.7, 1.1)) @ at(y=68 + 20 * (i % 2)))
	b.many(thorn(0.5, 0.04), twig, sticks)
	for i, (x, y, colour) in enumerate(((-0.46, -0.44, ROSE), (0.12, -0.62, '#a8cf6a'), (0.60, -0.12, VIOLET), (-0.55, 0.28, AMBER), (0.35, 0.50, ROSE))):
		b.put(Cocoon((x * 1.05, y * 1.05, 0.88), 0.62, 0.22, i, lobes=0.03).shape(9, 7), silk(tint=colour, coarse=0.4, lit=LIGHTS['rose'][1], much=0.25))
	# ---- the spindle, a little aslant, so that it reels as it turns
	b.joint('spindle', (0, 0, 0.75))

	def lean(shape):
		return shape.turned(x=4, y=5, about=(0, 0, 0.75))
	fat = Cocoon((0, 0, 1.20), 1.75, 0.80, 0.4, [(0, 0.12), (0.10, 0.36), (0.36, 0.95), (0.47, 1.0), (0.60, 0.88), (0.86, 0.34), (1, 0.13)], lobes=0.018)
	b.put(lean(fat.shape(20, 14)), silk('#fbe9da', '#c98aa8', 7, tint=ROSE, lit=LIGHTS['honey'][1], much=0.35), on='spindle', fine=1.1)
	for i in range(6):
		b.put(lean(fat.band(i * 60, 372 + i * 60, 0.18 + i * 0.09, 0.24 + i * 0.09, 0.035, 5, 16)), silk((SILK, ROSE, '#e9c58a')[i % 3], SILK_SHADE, 80),
			on='spindle', fine=0.7)
	b.put(lean(fat.patch(-180, 180, 0.66, 0.93, 32, 4, 0.05, 0.05, 8, 0.10, 16, 0.02)), mantle_cloth(), on='spindle', team=True)
	rod = lathe([(0.0, 0.70), (0.09, 0.90), (0.07, 1.25), (0.08, 2.9), (0.15, 3.0), (0.08, 3.12), (0.12, 3.24), (0, 3.42)], 8, smooth=1)
	b.put(lean(rod), wood('#8d4d5a', along='z'), on='spindle')
	b.put(lean(lathe([(0.10, 1.02), (0.40, 1.06), (0.46, 1.13), (0.40, 1.20), (0.10, 1.26)], 14)), wood('#b0694f'), on='spindle')
	b.put(rope([(-0.45, -0.05, 3.30), (-0.40, -0.22, 2.9), (-0.42, -0.40, 2.25)], 0.03, 5, 3), silk_rope(), fine=0.7)
	strips(b, arms[2][1:], 7, (0.3, 0.6), MOSS, 2)
	lamps.hang((-0.78, -0.12, 1.95), 0.12, 0.17, 'honey', light=True)
	lamps.hang((0.80, -0.35, 1.70), 0.14, 0.14, 'rose')
	lamps.hang((-0.45, -0.05, 3.30), 0.10, 0.13, 'moon')
	mushrooms(b, [((-0.72, -0.62, 0), 0.42, 0.26), ((-0.90, -0.40, 0), 0.26, 0.38), ((0.78, 0.55, 0), 0.40, 0.30)])
	bales(b, [((0.62, -0.72, 0), 0.40), ((0.90, -0.52, 0), 0.30), ((0.30, -0.86, 0), 0.27)], ('#e98fa6', '#a8cf6a', '#f0c46a'))
	b.point('smoke1', (0, -0.3, 2.9))
	b.point('fire1', (0.45, -0.65, 1.9))
	b.point('door', (0, -0.9, 0))
	lamps.made()
	b.clip('Idle_A', 6, lambda t: {'spindle': dict(turn=(0, 0, 360 * t)), **lamps.swinging(t)})


@stuff
def embroidery(t):
	"""Silk in a frame with a moth being stitched on it: one half done, the other drawn"""
	x, z = t.x, t.z
	thread = np.sin(x * 260) * np.sin(z * 260)
	away = np.hypot(x, z)
	pull = noise(np.stack([np.arctan2(z, x) * 3, away, np.zeros_like(x)], -1), 0.25, 3, 3)
	t.lay('#f7e6dc')
	t.lay('#d9a9cc', span(away + (pull - 0.5) * 0.7, 0.5, 1.1) * 0.8)
	t.lay('#c08fd0', span(1 - pull, 0.55, 0.8) * 0.5)
	t.raise_(thread * 0.002 + (pull - 0.5) * 0.02)
	t.shine('#ffcf9a', 0.22 * (1 - span(away, 0.2, 1.0)))
	done = x < 0.06 + 0.10 * np.sin(z * 9)
	for middle, size, turn, colour, inner in (((0.44, 0.26), (0.42, 0.27), 28, CRIMSON, '#e98a5a'), ((0.32, -0.26), (0.32, 0.22), -48, '#4f8f86', '#c9e08a')):
		a = math.radians(turn)
		side, up = np.abs(x) - middle[0], z - middle[1]
		u, v = (side * math.cos(a) + up * math.sin(a)) / size[0], (up * math.cos(a) - side * math.sin(a)) / size[1]
		out, angle = np.hypot(u, v), np.arctan2(v, u)
		stitched = np.sin(angle * 40 + out * 8)
		inside = (1 - span(out, 0.97, 1.0)) * done
		t.lay(colour, inside)
		t.lay(lighter(colour, 1.5), inside * (stitched > 0.2) * 0.7)
		t.lay(PLUM, inside * span(out, 0.80, 0.84))
		t.lay(CREAM, inside * span(out, 0.70, 0.73) * (1 - span(out, 0.77, 0.80)))
		t.lay(inner, inside * (1 - span(out, 0.32, 0.36)))
		t.lay('#2b1440', inside * (1 - span(out, 0.13, 0.17)))
		t.raise_(inside * (0.022 + 0.008 * stitched))
		drawn = (1 - span(np.abs(out - 0.98) * min(size), 0.006, 0.014)) * ~done * (np.sin(angle * 26) > -0.2)
		t.lay(PLUM, drawn * 0.9)
	body = 1 - span(np.hypot(x / 0.075, (z + 0.02) / 0.36), 0.85, 1.0)
	t.lay(AMBER, body)
	t.lay(PLUM, body * (np.sin(z * 60) > 0.3))
	t.raise_(0.03 * body)
	t.crisp[:] = 0.8


def empty_gown(b, hook, high, colour, hem, joint):
	"""A gown on a hook, that waits for somebody to be put in it"""
	def ruffle(angle, share):
		return 1 + 0.14 * max(0, 1 - share * 2.6) * np.cos(angle * 6)
	foot = np.subtract(hook, (0, 0, high * 1.05 + 0.12))
	line = [(0.36, 0), (0.27, 0.30), (0.13, 0.60), (0.19, 0.80), (0.22, 0.92), (0.07, 0.99), (0.05, 1.04), (0, 1.05)]
	parts = [lathe([(r * 0.95, z) for r, z in line], 18, form=ruffle, crease=75)]
	for side in (-1, 1):
		parts.append(tube([(side * 0.17, 0, 0.88), (side * 0.34, -0.03, 0.72), (side * 0.37, -0.05, 0.42)], [0.07, 0.08, 0.13], 8, 3, 0.7))
	b.put([part.scaled(high).to(foot) for part in parts], cloth_paint(colour, hem=hem, stripe=darker(colour, 0.7), stripes=0.05), on=joint, fine=1.1)
	b.put(lathe([(0.15, 0.56), (0.165, 0.60), (0.15, 0.64)], 12).scaled(high).to(foot), metal(hem), on=joint)
	b.put(tube([np.add(foot, (0, 0, high)), np.add(hook, (0, 0, 0.02))], 0.03, 5, 0), silk_rope(), on=joint, fine=0.6)


@building(size=1024)
def needlehouse(b):
	"""An embroidery frame as high as a house, a tent of silk drawn out behind it: here the soldiers are stitched into what they are"""
	bark_, thread, pale_wood = tree(), silk_rope(), wood('#c98a5a', along='z')
	steel = metal(NEEDLE, 0.8, hammered=0.1, shine=True)
	lamps = Lamps(b)
	middle, radius, leaning = np.array((0, -0.62, 3.02)), 1.32, -9

	def stand(shape):
		return shape.turned(x=leaning).to(middle)
	# ---- the frame: two hoops of bent wood, lashed; the picture in it
	b.put(stand(ring(radius, 0.125, 30, 8, flat=1.3)), wood('#9a4f62', along='z', moss=MOSS))
	b.put(stand(ring(radius + 0.17, 0.07, 30, 6, flat=1.2).moved(y=0.07)), pale_wood)
	disc = lathe([(0, -0.05), (radius, -0.05), (radius, 0.0), (radius * 0.55, 0.035), (0, 0.05)], 26).turned(x=90)
	disc.own = disc.points * (1, 0, 1) / radius
	b.put(stand(disc), embroidery(), fine=1.5)
	lash = tube([(math.cos(a) * 0.21, math.sin(a) * 0.17, 0) for a in np.linspace(0, 2 * math.pi, 9)], 0.035, 5, 1, crease=80)
	b.many(together([lash.moved(z=z) for z in (-0.06, 0.0, 0.06)]), thread,
		[at(middle) @ at(x=leaning) @ at(y=-i * 30) @ at((radius + 0.06, 0.03, 0)) for i in range(12)], fine=0.7)
	_stitch_tent(b, middle)
	# ---- the trees that hold it
	legs = [[(-1.22, -0.85, -0.2), (-1.42, -0.95, 0.8), (-1.28, -0.75, 1.9), (-1.50, -0.55, 2.9), (-1.30, -0.45, 3.9), (-1.62, -0.55, 4.45)],
		[(1.22, -0.80, -0.2), (1.40, -0.92, 0.9), (1.30, -0.72, 1.9), (1.48, -0.52, 2.8), (1.72, -0.42, 3.4)],
		[(-0.55, 1.35, -0.2), (-0.75, 1.42, 1.1), (-0.30, 1.38, 2.3), (0.02, 1.36, 3.2), (0.20, 1.55, 3.8)],
		[(0.85, 1.25, -0.2), (0.80, 1.42, 1.0), (0.35, 1.40, 2.2), (0.02, 1.38, 3.1)]]
	for i, leg in enumerate(legs):
		b.put(limb(leg, [0.20, 0.16, 0.14, 0.11, 0.08, 0.03] if i < 2 else [0.15, 0.12, 0.10, 0.07, 0.03], i, 8, 4), bark_, fine=1 if i < 2 else 0.7)
		b.put(roots(leg[0], 0.18, 4, 0.5, i, 45 * i), bark_, fine=0.7)
	strips(b, legs[0][3:], 5, (0.4, 0.8), MOSS, 1)
	b.put(wound([(0, 1.30, 3.0), (0, 1.40, 3.05), (0, 1.52, 3.1)], 0.5, 0.17, 4), thread)
	# ---- the door under it
	for side, name in ((-1, 'curtain_left'), (1, 'curtain_right')):
		hangs = b.hanging(name, (side * 0.55, -0.72, 1.85), (side * 0.55, -0.72, 0.1), 3)
		b.put(curtain(0.92, 1.86, side, 0.6).moved(side * 0.98, -0.74, 1.88), curtain_cloth(CRIMSON, AMBER), on=hangs, fine=1.1)
		wall = stretched(((side * 0.95, -0.70, 1.85), (side * 0.90, 0.95, 1.9), (side * 1.10, -0.72, 0.02), (side * 0.80, 0.9, 0.05)), 0.06, 0)
		b.put(wall, membrane('#d9a3c4', SILK, SILK), fine=0.7)
	b.put(tube([(-1.30, -0.74, 1.86), (0, -0.80, 1.80), (1.30, -0.74, 1.86)], 0.055, 6, 4), pale_wood)
	b.put(cut_out([(-0.92, 0), (0.92, 0), (1.0, 1.0), (0.85, 1.8), (-0.85, 1.8), (-1.0, 1.0)], 0.06).moved(0, -0.15, 0), lit_silk('honey', middle=(0, 1.0)))
	# ---- needles: three stuck in the frame, one at work
	for i, (colour, x, z, tilt, long) in enumerate(((AMBER, -1.05, 4.05, -38, 2.5), ('#7fd0a0', 0.55, 4.28, 20, 2.2), (ROSE, 1.28, 3.55, 52, 2.4))):
		stuck = needle(long).moved(z=-long * 0.38).turned(x=-20, y=tilt).moved(x, -0.66, z)
		b.put(stuck, steel, fine=1.1)
		eye = stuck.points[np.argmax(stuck.points[:, 2])]
		b.put(tube(slack(eye, (x * 0.45, -0.78, 2.7 + 0.2 * i), 0.22), 0.028, 5, 3), rope_paint(colour, 0.05), fine=0.6)
	b.joint('needle', (0.30, -1.02, 2.92))
	b.put(needle(1.05, 0.04).turned(x=74).turned(z=18).moved(0.26, -0.72, 2.86), steel, on='needle')
	strand = b.hanging('strand', (0.55, -1.62, 3.10), (0.95, -1.05, 1.30), 4, on='needle')
	b.put(tube([(0.55, -1.62, 3.12), (0.85, -1.60, 2.55), (0.80, -1.30, 1.9), (1.02, -1.15, 1.30)], 0.026, 5, 4), rope_paint(ROSE, 0.05), on=strand, fine=0.6)
	# ---- clothes that wait, and the small things
	for i, (hook, high, colour, hem) in enumerate((((1.70, -0.42, 3.36), 1.30, '#d9782f', '#3a1f4a'), ((-1.60, -0.55, 4.42), 1.35, '#b3263c', AMBER))):
		empty_gown(b, hook, high, colour, hem, b.joint('gown%d' % i, hook))
	bales(b, [((1.18, -1.32, 0), 0.52), ((0.78, -1.38, 0), 0.34), ((1.45, -1.05, 0), 0.36)], ('#e98fa6', '#a8cf6a', '#f0c46a'))
	mushrooms(b, [((-1.10, -1.30, 0), 0.66, 0.40), ((-1.42, -1.22, 0), 0.32, 0.26), ((1.40, 0.65, 0), 0.5, 0.4)], CRIMSON)
	pin = together([tube([(0, 0, -0.1), (0, 0, 0.30)], 0.018, 4, 0), ball(0.05, 6, 4).moved(z=0.32)])
	turns = [i * 2.2 for i in range(5)]
	b.many(pin, steel, [at((-1.10 + 0.16 * math.cos(a), -1.30 + 0.15 * math.sin(a), 0.66), x=12 * math.sin(a), y=12 * math.cos(a)) for a in turns])
	lamps.hang((-1.36, -0.72, 2.30), 0.30, 0.20, 'honey', light=True)
	lamps.hang((0.0, -0.95, 1.72), 0.10, 0.16, 'rose')
	lamps.hang((0.20, 1.55, 3.8), 0.25, 0.18, 'moon')
	b.point('door', (0, -0.9, 0))
	b.point('smoke1', (0, 0.6, 4.5))
	b.point('fire1', (0.9, 0.2, 4.2))
	b.point('fire2', (-0.6, -0.9, 4.2))
	b.point('stitch', (0.26, -0.76, 2.86))
	lamps.made()

	def idle(t):
		gowns = {'gown%d' % i: dict(turn=(3 * wave(t, 1, i * 0.4), 4 * wave(t, 1, i * 0.4 + 0.2), 10 * wave(t, 1, i * 0.3))) for i in range(2)}
		return {**gowns, **b.waving(t, 4, 1), **lamps.swinging(t), 'needle': dict(move=(0, -0.04 * wave(t), 0))}

	def work(t):
		# (in through the silk, out, up a stitch and across)
		into = 0.5 - 0.5 * math.cos(t * 6 * math.pi)
		return {**idle(t), 'needle': dict(move=(-0.45 * wave(t), 0.42 * into - 0.22, 0.30 * wave(t, 1, 0.25)), turn=(0, 0, 8 * wave(t, 3)))}
	b.clip('Idle_A', 4, idle)
	b.clip('Work', 3, work)


def _stitch_tent(b, middle):
	"""Silk drawn from the hoop back to a knot, sagging; the owner's cloth over its back"""
	line = [(0.10, 0), (0.24, 0.08), (0.42, 0.40), (0.78, 1.0), (1.08, 1.55), (1.27, 2.05)]
	knot = 1.42

	def sunk(y):
		share = (knot - y) / 2.04
		return -0.28 * np.sin(share * math.pi) + 0.18 * (1 - share)
	tent = lathe(line, 24, form=lambda a, s: 1 + 0.05 * np.cos(a * 8) * s, smooth=2, crease=70).turned(x=90).moved(y=knot)
	tent = tent.bent(lambda p: p + np.stack([0 * p[:, 0], 0 * p[:, 0], sunk(p[:, 1])], -1))
	b.put(tent.moved(0, 0.02, middle[2]), silk(tint=VIOLET, lit=LIGHTS['honey'][1], much=0.35, slant=60))

	def roof(u, v):
		y = -0.38 + 1.45 * v + 0.10 * np.abs(np.sin(u * 5 * math.pi)) * v
		a = np.radians(18 + 144 * u)
		reach = (np.interp(knot - y, [z for _, z in line], [r for r, _ in line]) + 0.09) * (1 + 0.06 * np.cos(u * 40) * v)
		return np.stack([np.cos(a) * reach, y, middle[2] + np.sin(a) * reach + sunk(y)], -1)
	b.put(in_shares(sheet(roof, 24, 6, 0.05)), mantle_cloth(), team=True)


@stuff
def moon_silver(t):
	"""Chased silver: `own` is (metres round from its middle, across, metres out from its line). The moon's phases are cut in it, violet in the cuts"""
	patch = t.clouds(0.10, 1, 3)
	t.lay('#cfc9ee')
	t.metal[:] = 0.7
	t.lay('#8f7fce', span(patch, 0.45, 0.8) * 0.7)
	t.lay('#f6f4ff', span(1 - patch, 0.6, 0.85) * 0.6)
	# (each phase a disc with another laid over it, further off the nearer it is to a horn)
	apart = 0.235
	which = np.round(t.x / apart)
	u = t.x - which * apart
	disc = np.hypot(u, t.z) - 0.088
	shade = np.hypot(u - which * 0.021, t.z) - 0.080
	cut = (1 - span(disc, 0, 0.008)) * np.where(which == 0, 1.0, span(shade, -0.004, 0.004)) * (np.abs(which) < 6)
	t.lay('#4f3796', cut * 0.9)
	line = 1 - span(np.abs(np.abs(t.z) - 0.135), 0.006, 0.014)
	t.lay('#5a3fa0', line * 0.8)
	t.raise_(-0.014 * np.maximum(cut, line))
	t.lay('#6a53b0', t.hollow * 0.7)
	t.worn('#ffffff', 0.8)
	t.crisp[:] = 0.7


@building(size=1024)
def palecradle(b):
	"""One tree curled over like a crook; a crescent hangs in its curl, and in the crescent somebody great is asleep"""
	bark_, thread = tree(), silk_rope()
	lamps = Lamps(b)
	crook = [(1.02, 0.95, -0.2), (1.38, 1.05, 1.0), (1.32, 0.80, 2.3), (1.15, 0.50, 3.6), (0.62, 0.25, 4.75), (-0.35, 0.05, 5.10), (-1.15, -0.10, 4.55),
		(-1.25, -0.18, 3.75), (-0.80, -0.20, 3.40), (-0.50, -0.20, 3.72)]
	b.put(limb(crook, [0.36, 0.30, 0.25, 0.22, 0.20, 0.17, 0.14, 0.10, 0.07, 0.03], 3, 11, 5), bark_)
	b.put(roots(crook[0], 0.36, 6, 0.85, 3), bark_, fine=0.8)
	b.put(wound(crook, 0.36, 0.25, 4, 0.05), thread)
	twigs = [[crook[2], (1.60, 0.55, 2.75), (1.68, 0.10, 2.80)], [crook[4], (0.95, 0.10, 5.25), (1.45, -0.05, 5.45)],
		[crook[5], (-0.45, 0.35, 5.45), (-0.95, 0.60, 5.62)]]
	b.put([limb(line, [0.11, 0.07, 0.02], i, 6, 3) for i, line in enumerate(twigs)], bark_, fine=0.7)
	strips(b, crook[4:8], 13, (0.4, 1.0), MOSS, 3)
	b.many(thorn(0.30, 0.05), thorn_paint(), thorns_on(crook[1:7], 9, 5, 0.05, 0.9, (0.8, 1.4)))
	b.put(saddle(crook, 0.47, 0.68, 0.20, 0.85, scallops=3), mantle_cloth(), team=True)
	# ---- what hangs in it
	hook = np.array((-0.28, 0.02, 4.92))
	middle = np.array((-0.20, -0.18, 2.62))
	b.joint('cradle', hook)
	outer = [(math.cos(a) * 1.02, 0, math.sin(a) * 1.02) for a in np.radians(np.linspace(-208, 28, 17))]
	crescent = tube(outer, lambda s: 0.015 + 0.20 * math.sin(s * math.pi) ** 0.8, 8, 1, 0.62, crease=60)
	x, y, z = crescent.points.T
	crescent.own = np.stack([(np.mod(np.arctan2(z, x) + 1.5 * math.pi, 2 * math.pi) - math.pi) * 1.02, y, np.hypot(x, z) - 1.02], -1)
	b.put(crescent.to(middle), moon_silver(shine=True), on='cradle', fine=1.6)
	horns = [at(middle + (math.cos(a) * 1.02, 0, math.sin(a) * 1.02)) for a in np.radians((-208, 28))]
	b.many(ball(0.075, 7, 5), burning('moon'), horns, on='cradle')
	sleeper = Cocoon(middle + (0, 0, -0.84), 1.62, 0.56, 2.0, lobes=0.04)
	b.joint('sleeper', middle + (0, 0, 0.7), 'cradle')
	b.put(sleeper.shape(18, 13), silk('#eef4e0', '#7fb0a6', tint='#6fcf9f', lit=LIGHTS['moon'][1], much=0.6), on='sleeper', fine=1.2)
	silk_window(b, sleeper, -6, 0.52, 0.62, 0.20, 80, 'moon', 'sleeper')
	for i in range(3):
		b.put(sleeper.band(i * 120, 300 + i * 120, 0.22 + i * 0.16, 0.40 + i * 0.16, 0.035), silk(SILK, '#8fb8b0', 80), on='sleeper', fine=0.7)
	for x, z in ((-0.92, 0.45), (0.92, 0.45), (0, 0.78)):
		b.put(rope([middle + (x, 0, z), middle + (x * 0.55, 0.08, 1.45), hook], 0.04, 5, 3), thread, on='cradle', fine=0.7)
	# ---- the altar: a great cap grown out of the ground, smaller ones up to it
	table = lathe([(0.0, 0.40), (0.62, 0.36), (1.12, 0.30), (1.24, 0.38), (1.16, 0.54), (0.80, 0.63), (0.70, 0.60), (0, 0.58)], 26, form=lambda a,
		s: 1 + 0.03 * np.cos(a * 5 + 1), crease=60)
	b.put(table.moved(-0.20, -0.22), cap(PLUM, '#c9a3e6', '#d9b3cf'), fine=1.1)
	stem = lathe([(0.58, -0.1), (0.44, 0.15), (0.56, 0.42)], 14, form=lambda a, s: 1 + 0.06 * np.cos(a * 7))
	b.put(stem.moved(-0.20, -0.22), bark('#a8889c', '#e0c4d0', 0.6), fine=0.7)
	b.put(lathe([(0.66, 0.585), (0.60, 0.625), (0, 0.615)], 20).moved(-0.20, -0.22), water('#7fe0b4', '#2f8f86', '#f2fff2', 0.12, shine=True))
	for x, y, wide, high in ((-0.35, -1.42, 0.42, 0.10), (0.55, -1.28, 0.34, 0.20)):
		step = lathe([(wide * 0.5, -0.1), (wide * 0.5, high - 0.06), (wide, high - 0.04), (wide * 0.92, high + 0.06), (0, high + 0.08)], 14)
		b.put(step.moved(x, y), cap(VIOLET, '#c9a3e6'), fine=0.8)
	candles(b, [(-1.12, -0.95), (-1.30, -0.25), (-1.08, 0.55), (0.92, -0.72), (-0.30, 0.98), (0.85, 0.20)], 'moon')
	poppies(b, [((1.45, -0.55, 0.55), 0.5), ((1.30, -0.85, 0.36), 0.36), ((-1.38, 0.95, 0.5), 0.46)])
	lamps.hang(twigs[0][-1], 0.25, 0.22, 'rose', light=True)
	lamps.hang(twigs[1][-1], 0.25, 0.19, 'honey')
	lamps.hang(twigs[2][-1], 0.25, 0.16, 'rose')
	b.point('door', (-0.2, -1.5, 0.1))
	b.point('light2', middle + (0, -0.9, 0.2), 'cradle')
	b.point('born', middle + (0, -0.7, 0), 'cradle')
	b.point('smoke1', (0.2, 0.1, 5.4))
	b.point('fire1', (0.9, 0.2, 4.7))
	lamps.made()

	def idle(t):
		return {'cradle': dict(turn=(2.5 * wave(t), 3.5 * wave(t, 1, 0.25), 0)), 'sleeper': dict(grow=1 + 0.03 * wave(t, 2)), **lamps.swinging(t)}
	b.clip('Idle_A', 6, idle)
	b.clip('Work', 3, lambda t: {**idle(t), 'sleeper': dict(grow=1.03 + 0.06 * wave(t, 3), turn=(3 * wave(t, 2), 5 * wave(t, 3, 0.2), 0))})


@stuff
def dyed_cloth(t, colour, trim):
	"""Dyed from its foot up: deep and wet below, paler above, bands where it was tied"""
	u, v = t.x, t.z
	fold = noise(np.stack([u, v * 0.1, t.part * 7], -1), 0.08, 1, 3)
	soaked = noise(np.stack([u, v, t.part * 5], -1), 0.12, 2, 3)
	t.lay(lighter(colour, 1.45))
	t.lay(colour, span(v + (soaked - 0.5) * 0.35, 0.18, 0.62))
	t.lay(darker(colour, 0.62), span(v + (soaked - 0.5) * 0.25, 0.66, 0.95) * 0.85)
	t.lay(darker(colour, 0.5), span(fold, 0.5, 0.78) * 0.55)
	t.lay(lighter(colour, 1.5), span(1 - fold, 0.56, 0.8) * 0.4)
	for down, wide in ((0.30, 0.018), (0.36, 0.008), (0.58, 0.018), (0.64, 0.008)):
		t.lay(trim, 1 - span(np.abs(v + 0.02 * np.sin(u * 30) - down), wide * 0.8, wide * 1.3))
	t.raise_((fold - 0.5) * 0.05)
	t.lay(darker(colour, 0.45), t.hollow * 0.5)
	t.crisp[:] = 0.5


@stuff
def dripped_clay(t, colour, run):
	"""Clay with what it holds run down its sides"""
	patch = t.clouds(0.14, 1, 3)
	t.lay(colour)
	t.lay(darker(colour, 0.6), span(patch, 0.5, 0.8) * 0.7)
	t.lay(lighter(colour, 1.5), span(1 - patch, 0.55, 0.8) * 0.5)
	long = noise(np.stack([t.x, t.x * 0, t.part * 9], -1), 0.10, 2, 2)
	wet = span(t.z / float(t.z.max()) - 0.42 - (1 - long) * 0.42, 0.0, 0.04)
	t.lay(run, wet)
	t.lay(lighter(run, 1.5), wet * span(1 - patch, 0.5, 0.75) * 0.6)
	t.raise_(0.02 * wet)
	t.lay(darker(colour, 0.5), t.hollow * 0.5)
	t.worn(CREAM, 0.4)


def over_pole(wide, long, back, round_, seed=0, thick=0.045):
	"""A cloth hung over a pole along X (at the origin): `long` down its front, `back` a share of that behind"""
	whole = long * (1 + back)

	def place(u, v):
		s = v * whole - long * back
		down = np.maximum(np.abs(s) - round_ * 1.2, 0)
		over = np.clip(s / (round_ * 1.2), -1, 1) * math.pi / 2
		fold = np.sin(u * 5 * math.pi + seed) * 0.055 * np.clip(down / 0.6, 0, 1)
		narrow = 1 - 0.12 * np.clip(down / 0.5, 0, 1)
		foot = 0.10 * np.abs(np.sin(u * 2 * math.pi)) * np.clip(down / long, 0, 1)
		return np.stack([(u - 0.5) * wide * narrow, -np.sin(over) * round_ - fold - np.sign(s) * 0.02 * down, np.cos(over) * round_ - down + foot], -1)
	made = in_shares(sheet(place, 7, 12, thick))
	s = made.own[:, 2] * whole - long * back
	made.own[:, 2] = np.where(s > 0, s / long, np.abs(s) / (long * back))
	return made


def pot(b, place, wide, colour, foam, on):
	"""A round-bellied pot of colour: glazed, its lip run over"""
	line = [(0, -0.92), (0.42, -0.84), (0.86, -0.40), (1.0, 0.02), (0.90, 0.34), (0.84, 0.42), (0.94, 0.52), (0.86, 0.56), (0.76, 0.44)]
	b.put(lathe([(r * wide, z * wide) for r, z in line], 18, smooth=1, crease=60).to(place), dripped_clay('#7d4a5e', colour, shine=True), on=on, fine=1.1)
	b.put(lathe([(wide * 0.84, wide * 0.40), (0, wide * 0.43)], 16).to(place), water(colour, darker(colour, 0.5), foam, 0.10, shine=True), on=on)


def _drying(b, ridge, rear):
	"""The cloths on the poles: x, the pole, how long and wide, the dye and what was tied off; the owner's have none"""
	hung = [(-1.02, ridge, 2.35, 0.52, '#c43a6a', '#f0a13e'), (-0.40, ridge, 1.75, 0.55, None, None), (0.24, ridge, 2.50, 0.52, '#3f9a86', '#d7ea9a'),
		(0.86, ridge, 1.80, 0.55, None, None),
		(-0.95, rear, 1.9, 0.60, '#e09a3a', CRIMSON), (-0.12, rear, 2.1, 0.62, VIOLET, '#f3c9a0'), (0.78, rear, 1.75, 0.62, '#c43a6a', '#f0a13e')]
	for i, (x, pole, long, wide, colour, trim) in enumerate(hung):
		line = curve(pole, 8)
		y, z = (np.interp(x, line[:, 0], line[:, k]) for k in (1, 2))
		hangs = b.hanging('cloth%d' % i, (x, y, z), (x, y, z - long), 4)
		cloth_ = over_pole(wide, long, 0.55 + 0.25 * (i % 2), 0.12, i).moved(x, y, z)
		b.put(cloth_, dyed_cloth(colour, trim) if colour else mantle_cloth(), on=hangs, team=colour is None)


@building(size=1024)
def poisonloom(b):
	"""Long cloths hung to drip over pots of colour: what their arms and wings are dyed in"""
	bark_, thread = tree(), silk_rope()
	lamps = Lamps(b)
	crossed = [[(-1.42, -0.62, -0.15), (-1.30, 0.0, 2.0), (-1.38, 0.42, 3.75), (-1.52, 0.72, 4.55)],
		[(-1.35, 1.25, -0.15), (-1.42, 0.72, 1.8), (-1.32, 0.10, 3.70), (-1.45, -0.35, 4.50)],
		[(1.38, -0.60, -0.15), (1.45, -0.05, 1.9), (1.34, 0.40, 3.60), (1.50, 0.62, 4.30)], [(1.42, 1.28, -0.15), (1.32, 0.75, 1.9), (1.40, 0.12, 3.58),
			(1.38, -0.42, 4.42)]]
	poles(b, crossed, [0.16, 0.13, 0.10, 0.04], bark_, 2)
	ridge = [(-1.75, 0.25, 3.72), (-0.6, 0.24, 3.60), (0.6, 0.24, 3.52), (1.78, 0.25, 3.62)]
	low = [(-1.70, -1.02, 2.52), (0, -1.06, 2.36), (1.68, -1.02, 2.50)]
	rear = [(-1.62, 1.02, 2.72), (0, 1.05, 2.58), (1.62, 1.02, 2.66)]
	for i, (line, thick) in enumerate(((ridge, 0.10), (low, 0.085), (rear, 0.08))):
		b.put(limb(line, [thick * 0.7, thick, thick, thick * 0.6], i + 7, 7, 4), bark_)
	arms = [[(-1.30, 0.0, 2.0), (-1.48, -0.6, 2.45), (-1.45, -1.18, 2.70)], [(1.44, -0.05, 1.9), (1.52, -0.6, 2.4), (1.45, -1.20, 2.68)]]
	poles(b, arms, [0.09, 0.07, 0.04], bark_, 11)
	for x, z in ((-1.35, 3.70), (1.37, 3.58)):
		b.put(wound([(x - 0.3, 0.25, z), (x, 0.25, z), (x + 0.3, 0.25, z)], 0.5, 0.17, 4, 0.05), thread, fine=0.7)
	_drying(b, ridge, rear)
	# ---- the pots under them, and one that stands on its stones
	along = curve(low, 8)
	for i, (x, z, wide, colour, foam) in enumerate(((-0.98, 1.02, 0.42, '#e0447a', '#ffb0c0'), (0.02, 0.86, 0.48, '#58c08a', '#dfffc0'),
		(1.0, 1.04, 0.41, '#8a5ae0', '#dcc4ff'))):
		top = np.array([x, np.interp(x, along[:, 0], along[:, 1]), np.interp(x, along[:, 0], along[:, 2])])
		place = np.array((x, top[1], z))
		name = b.joint('pot%d' % i, top)
		pot(b, place, wide, colour, foam, name)
		for a in np.radians((90, 210, 330)):
			edge = place + np.array((math.cos(a) * wide * 0.86, math.sin(a) * wide * 0.86, wide * 0.42))
			b.put(rope([edge, edge * 0.4 + (place + (0, 0, wide * 0.42 + 0.62)) * 0.6, top], 0.032, 5, 2), thread, on=name, fine=0.6)
		b.point('pot%d_top' % (i + 1), place + (0, 0, wide * 0.5), name)
	vat = np.array((0.62, 0.50, 0.42))
	pot(b, vat, 0.66, '#e8902a', '#ffe6a0', 'root')
	b.put([stone(0.30, 0.26, 0.24, i).moved(vat[0] + math.cos(i * 2.1) * 0.46, vat[1] + math.sin(i * 2.1) * 0.46, -0.05) for i in range(3)],
		stone_paint('#8b7a98', moss=MOSS))
	b.put(tube([(0.42, 0.42, 0.6), (0.20, 0.15, 1.5), (0.05, -0.02, 2.0)], [0.075, 0.045, 0.05], 6, 3), wood('#c98a5a', along='z'))
	# ---- the store: a cocoon behind, and what is dyed already
	store = Cocoon((-0.82, 0.62, 0.35), 1.95, 0.68, 0.8)
	b.joint('store', (-0.82, 0.62, 2.4))
	b.put(store.shape(16, 12), silk(tint=ROSE, lit=LIGHTS['honey'][1], much=0.35), on='store')
	silk_window(b, store, -20, 0.55, 0.60, 0.30, -14, 'honey', 'store')
	b.put(rope([(-0.82, 0.62, 2.2), (-0.84, 0.75, 2.45), (-0.86, 1.0, 2.66)], 0.05, 5, 3), thread, on='store')
	bales(b, [((-1.28, -1.42, 0), 0.36), ((-0.98, -1.50, 0), 0.30), ((-1.18, -1.38, 0.28), 0.28), ((1.32, -1.36, 0), 0.36), ((1.02, -1.48, 0), 0.26)],
		('#e0447a', '#58c08a', '#e8902a', '#8a5ae0'))
	mushrooms(b, [((1.35, 0.95, 0), 0.5, 0.35), ((-1.45, 0.35, 0), 0.42, 0.3)])
	strips(b, ridge, 7, (0.25, 0.5), MOSS, 6)
	lamps.hang((-1.45, -1.16, 2.68), 0.18, 0.17, 'moon', light=True)
	lamps.hang((1.45, -1.18, 2.66), 0.20, 0.17, 'honey')
	lamps.hang((1.38, -0.41, 4.40), 0.20, 0.17, 'rose')
	lamps.hang((-1.45, -0.34, 4.48), 0.20, 0.17, 'rose')
	b.point('door', (0, -1.5, 0))
	b.point('smoke1', (0, 0.3, 3.9))
	b.point('fire1', (-0.6, -0.2, 3.7))
	b.point('fire2', (0.8, -1.0, 2.6))
	b.point('steam1', vat + (0, 0, 0.4))
	lamps.made()

	def idle(t):
		swing = {'pot%d' % i: dict(turn=(2.5 * wave(t, 1, i * 0.3), 2 * wave(t, 1, i * 0.4 + 0.1), 0)) for i in range(3)}
		return {**swing, 'store': dict(grow=1 + 0.018 * wave(t)), **b.waving(t, 6, 1), **lamps.swinging(t)}

	def work(t):
		# (two of the cloths let down into their colour and drawn up again)
		poses = idle(t)
		for name, much in (('cloth0.0', max(0.0, wave(t))), ('cloth2.0', max(0.0, -wave(t)))):
			poses[name] = {**poses[name], 'move': (0, 0, -0.42 * much)}
		return poses
	b.clip('Idle_A', 4, idle)
	b.clip('Work', 3, work)


@stuff
def shrine_glass(t, ribs):
	"""The great lamp's panes, in every other one a moth that has flown at it, dark against the light"""
	around = np.arctan2(t.y, t.x) / (2 * math.pi) * ribs
	pane = np.floor(around)
	u, v = (around - pane - 0.5) * 2, (t.z - 0.52) * 2
	flame = np.clip(1.15 - np.hypot(u * 0.55, v), 0, 1)
	streak = t.clouds(0.16, 2, 3)
	t.lay('#d9642e')
	t.lay('#f7a23e', span(flame + (streak - 0.5) * 0.5, 0.25, 0.70))
	t.lay('#ffd577', span(flame + (streak - 0.5) * 0.4, 0.66, 1.02))
	t.lay('#a83560', span(np.maximum(np.abs(u), np.abs(v) * 0.95), 0.70, 0.92) * 0.85)
	x, z = np.abs(u * 0.42), v * 0.62 + 0.05 * np.sin(pane * 2.4)
	upper = np.hypot((x - 0.15) * 0.9 + (z - 0.08) * 0.35, (z - 0.08) * 1.25 - (x - 0.15) * 0.5) - 0.125
	lower = np.hypot(x - 0.09, z + 0.10) - 0.075
	body = np.hypot(x * 4, z) - 0.15
	moth = (1 - span(np.minimum(np.minimum(upper, lower), body), 0.0, 0.012)) * (np.mod(pane, 2) == 0)
	t.shine(t.colour, 0.28 + 0.40 * flame)
	t.lay('#5a2350', moth * 0.92)
	t.glow = t.glow * (1 - 0.85 * moth[:, None])
	t.crisp[:] = 0.85


@stuff
def banded_leg(t):
	"""A spider's leg grown of wood: violet, ringed pale"""
	band, _ = t.bands(t.z, 0.46, 0.13, 0.05)
	hair = strands_at(t, 80, 0.03, 1, 0.3)
	t.lay('#5e3a86')
	t.lay('#8a62b8', span(hair, 0.5, 0.8) * 0.7)
	t.lay('#38225a', span(1 - hair, 0.55, 0.8) * 0.7)
	t.lay('#d9b8e0', band * 0.85)
	t.raise_((hair - 0.5) * 0.02 + 0.012 * band)
	t.worn('#e6cdf0', 0.5)
	t.weathered(much=0.35, moss=MOSS, mossy=0.5)


@building(size=1024)
def whispershrine(b):
	"""One lamp as big as a room on three spider's legs, the lamps it has given birth to hung in rings under it"""
	thread, gold, plum_wood = silk_rope(), metal('#d8a75a', 0.8, hammered=0.4), wood('#6a3560', along='z')
	lamps = Lamps(b)
	middle = np.array((0, 0.05, 3.05))
	wide, half, ribs = 1.30, 0.92, 9
	b.joint('lamp', middle + (0, 0, half))
	belly = [(0.42, -1.0), (0.80, -0.82), (0.99, -0.42), (1.0, 0.0), (0.93, 0.42), (0.70, 0.80), (0.40, 1.0)]
	glass_ = lathe([(r * wide, z * half) for r, z in belly], 36, form=lambda a, s: 1 - 0.10 * np.abs(np.cos(a * ribs / 2)) ** 5, smooth=1, crease=70)
	glass_.own = glass_.points / (1, 1, half * 2) + (0, 0, 0.5)
	b.put(glass_.to(middle), shrine_glass(ribs), on='lamp', fine=1.3)
	rib = tube([(r * wide * 0.93, 0, z * half) for r, z in belly], [0.05, 0.065, 0.065, 0.05], 5, 2)
	b.many(rib, plum_wood, [at(middle, z=360 * i / ribs) for i in range(ribs)], on='lamp', fine=0.8)
	b.put([ring(wide * r, 0.05, 28, 6).turned(x=90).to(middle + (0, 0, z)) for r, z in ((0.955, 0.30), (0.965, -0.34))], plum_wood, on='lamp', fine=0.8)
	# ---- its cap, the owner's skirt under it; its foot
	head = middle + (0, 0, half - 0.02)
	b.put(bell(1.12, 0.40, -0.06, 9, 0.07, 0.05, 36, 0.35, 0.02).to(head), mantle_cloth(long=0.6), on='lamp', team=True)
	top = lathe([(0.56, 0.20), (0.62, 0.30), (0.50, 0.42), (0.22, 0.52), (0.14, 0.72), (0.24, 0.84), (0.12, 0.98), (0.03, 1.22), (0, 1.24)], 14, smooth=2)
	foot = lathe([(0, -0.40), (0.16, -0.36), (0.32, -0.20), (0.62, -0.10), (0.62, 0.06), (0.4, 0.08)], 14, smooth=1)
	b.put([top.to(head), foot.to(middle - (0, 0, half))], gold, on='lamp')
	# ---- the legs: up over its shoulder and down, as a spider stands
	for i, degrees in enumerate((-152, -28, 90)):
		a = math.radians(degrees)
		leg = [(math.cos(a) * r, math.sin(a) * r * 0.97, z) for r, z in ((0.50, 4.02), (1.10, 4.66), (1.52, 4.02), (1.46, 3.0), (1.22, 1.62), (1.46, 0.72),
			(1.36, 0.25), (1.50, -0.15))]
		b.put(limb(leg, [0.09, 0.16, 0.13, 0.15, 0.10, 0.11, 0.07, 0.04], i, 8, 4, 60, 3, 0.10), banded_leg())
		b.put([ball(size, 9, 6, 0.8).roughened(0.02, 0.1, i).to(leg[k]) for k, size in ((2, 0.23), (4, 0.18))], cap('#4a2c74', '#d9b8e0'), fine=0.9)
		b.many(thorn(0.30, 0.05), thorn_paint(), thorns_on(leg[1:6], 9, i, 0.0, 0.95, (0.8, 1.4)))
		b.put(wound(leg, 0.76, 0.13, 3, 0.04), thread, fine=0.7)
		b.put(roots((leg[6][0], leg[6][1], 0), 0.09, 3, 0.35, i, degrees - 90, 270), banded_leg(), fine=0.6)
	# ---- the rings of small lamps
	for reach, z, many, size in ((1.02, 2.20, 7, 0.19), (0.52, 1.98, 4, 0.22)):
		b.put(ring(reach, 0.04, 22, 5).turned(x=90).moved(0, 0.05, z), gold, on='lamp', fine=0.8)
		for i in range(many):
			a = 2 * math.pi * (i + 0.5) / many - math.pi / 2
			spot = (math.cos(a) * reach, 0.05 + math.sin(a) * reach, z)
			lamps.hang(spot, 0.10 + 0.16 * (i % 3), size, ('moon', 'honey', 'rose')[i % 3], 'lamp', i % 2 == 1)
			if i % 2 == 0:
				b.put(tube([spot, (spot[0] * 0.9, 0.05 + (spot[1] - 0.05) * 0.9, 2.42)], 0.028, 4, 0), thread, on='lamp', fine=0.5)
	lamps.hang((0, 0.05, 1.80), 0.02, 0.34, 'honey', 'lamp', True, True)
	# ---- a ladder of silk up to its door
	doorway = middle + (0, -wide * 0.955, -0.08)
	b.put(cut_out([(-0.32, -0.42), (0.32, -0.42), (0.40, 0.0), (0.22, 0.42), (0, 0.55), (-0.22, 0.42), (-0.40, 0.0)], 0.10).to(doorway),
		lit_silk('moon', middle=(0, 0), every=0.13), on='lamp', fine=1.3)
	b.put(tube([(x, -0.07, z) for x, z in ((-0.34, -0.44), (-0.43, 0.0), (-0.24, 0.46), (0, 0.62), (0.24, 0.46), (0.43, 0.0), (0.34, -0.44), (-0.34, -0.44))],
		0.055, 6, 1).to(doorway), gold, on='lamp')
	b.put([rope([(s * 0.30, -1.30, 2.55), (s * 0.27, -1.38, 1.5), (s * 0.30, -1.50, 0.02)], 0.04, 5, 3) for s in (-1, 1)], thread)
	b.many(tube([(-0.36, 0, 0), (0.36, 0, 0.02)], 0.042, 5, 0), wood('#c98a5a', along='z'),
		[at((0, -1.32 - 0.17 * i / 7, 2.38 - i * 0.31), y=4 * (-1) ** i) for i in range(8)])
	# ---- the ground: candles, caps, a bowl of light
	candles(b, [(-0.55, -0.75), (-0.78, -0.42), (0.62, -0.72), (0.86, -0.38), (-0.72, 0.52), (0.62, 0.70), (0.30, 0.95)], 'honey')
	mushrooms(b, [((-1.18, 0.15, 0), 0.55, 0.42), ((-1.0, 0.42, 0), 0.34, 0.26), ((1.15, 0.35, 0), 0.5, 0.36)], VIOLET)
	b.put(lathe([(0.34, -0.05), (0.30, 0.10), (0.46, 0.30), (0.50, 0.38), (0.42, 0.36), (0, 0.30)], 14, smooth=1).moved(0, 0.05), gold)
	b.put(lathe([(0.42, 0.33), (0, 0.36)], 14).moved(0, 0.05), burning('honey', 0.6))
	b.point('door', (0, -1.6, 0))
	b.point('heart', middle + (0, -1.4, 0), 'lamp')
	b.point('light2', middle + (0, -1.6, 0.2), 'lamp')
	b.point('smoke1', (0, -0.3, 5.0))
	b.point('fire1', (0.8, -0.7, 4.3))
	b.point('fire2', (-0.9, 0.2, 4.3))
	lamps.made()

	def idle(t, much=1.0):
		return {'lamp': dict(turn=(1.4 * much * wave(t), 1.8 * much * wave(t, 1, 0.25), 0), grow=1 + 0.012 * (much - 1) * wave(t, 2)),
			**lamps.swinging(t, 6 + 3 * much)}
	b.clip('Idle_A', 6, idle)
	b.clip('Work', 3, lambda t: idle(t, 2.2))


@building(size=1024)
def cocoonnursery(b):
	"""A bough grown between two trees with cocoons of every age on it. One is open, and what was in it dries its wings"""
	bark_, thread = tree(), silk_rope()
	lamps = Lamps(b)
	bow = [(-1.42, 0.10, -0.2), (-1.62, 0.18, 1.2), (-1.42, 0.10, 2.7), (-0.85, 0.0, 3.85), (0.05, -0.05, 4.18), (0.92, 0.0, 3.80), (1.45, 0.10, 2.6),
		(1.58, 0.15, 1.1), (1.38, 0.10, -0.2)]
	rear = [(-1.05, 1.22, -0.2), (-1.25, 1.20, 1.3), (-0.90, 0.95, 2.8), (-0.10, 0.70, 3.55), (0.75, 0.85, 3.0), (1.12, 1.12, 1.4), (1.0, 1.25, -0.2)]
	b.put(limb(bow, [0.27, 0.22, 0.20, 0.19, 0.18, 0.19, 0.20, 0.22, 0.27], 3, 10, 5), bark_)
	b.put(limb(rear, [0.19, 0.15, 0.13, 0.12, 0.13, 0.15, 0.19], 5, 8, 4), bark_, fine=0.7)
	for i, (foot, thick) in enumerate(((bow[0], 0.27), (bow[-1], 0.27), (rear[0], 0.18), (rear[-1], 0.18))):
		b.put(roots(foot, thick, 4, 0.6, i, i * 40), bark_, fine=0.7)
	twigs = [[bow[3], (-1.25, -0.15, 4.35), (-1.70, -0.25, 4.45)], [bow[5], (1.30, -0.10, 4.35), (1.72, 0.10, 4.62)],
		[bow[4], (0.10, 0.15, 4.62), (-0.25, 0.30, 4.95)]]
	b.put([limb(line, [0.12, 0.07, 0.02], i, 6, 3) for i, line in enumerate(twigs)], bark_, fine=0.7)
	b.put(saddle(bow, 0.40, 0.60, 0.20, 0.50, scallops=4, across=14), mantle_cloth(), team=True)
	# ---- the cocoons: where on the bough, how low, how high and wide, what colour is coming through
	brood = [((-1.12, 0.05, 3.42), 0.35, 1.20, 0.34, '#a8cf6a'), ((-0.52, -0.05, 4.0), 0.38, 2.05, 0.54, ROSE),
		((0.86, -0.02, 3.88), 0.30, 1.55, 0.46, AMBER), ((1.30, 0.06, 3.10), 0.25, 0.95, 0.28, VIOLET)]
	for i, (hook, drop, high, wide, colour) in enumerate(brood):
		name = b.joint('brood%d' % i, hook)
		foot = np.subtract(hook, (0, 0.02, drop + high))
		one = Cocoon(foot, high, wide, i * 1.7, Cocoon.DROP, lobes=0.05)
		b.put(one.shape(16, 12), silk(tint=colour, lit=LIGHTS['honey' if i % 2 else 'rose'][1], much=0.5, coarse=0.8), on=name)
		for k in range(3):
			start = k * 110 + i * 40
			b.put(one.band(start, start + 300, 0.15 + k * 0.2, 0.32 + k * 0.2, 0.030, 5, 12), silk(SILK, SILK_SHADE, 80), on=name, fine=0.6)
		b.put(rope([foot + (0, 0, high * 0.96), np.subtract(hook, (0, 0.01, drop * 0.4)), np.add(hook, (0, 0, 0.1))], 0.055, 6, 2), thread, on=name)
	for i, (hook, high, wide, colour) in enumerate((((-0.55, 0.78, 3.28), 0.75, 0.22, VIOLET), ((0.30, 0.74, 3.35), 1.0, 0.28, '#a8cf6a'),
		((0.82, 0.88, 2.92), 0.7, 0.21, ROSE))):
		name = b.joint('small%d' % i, hook)
		small = Cocoon(np.subtract(hook, (0, 0, high + 0.2)), high, wide, i, Cocoon.DROP)
		b.put(small.shape(10, 8), silk(tint=colour, coarse=0.6, lit=LIGHTS['rose'][1], much=0.4), on=name, fine=0.8)
		b.put(tube([np.subtract(hook, (0, 0, 0.28)), np.add(hook, (0, 0, 0.05))], 0.035, 5, 0), thread, on=name, fine=0.6)
	# ---- the open one, and who came out of it
	hook = np.array((0.18, -0.08, 4.05))
	b.joint('open', hook)
	foot = hook - (0, 0, 2.45)
	tear = ball(0.50, 12, 8, 1.75).moved(0.04, -0.60, 0.80).to(foot)
	b.put(Cocoon(foot, 2.05, 0.60, 3.0, Cocoon.DROP, lobes=0.05).shape(20, 14).cut(tear),
		silk('#f3dfc6', '#b98a7a', tint=AMBER, lit=LIGHTS['honey'][1], much=0.45), on='open', fine=1.1)
	b.put(Cocoon(foot + (0, 0.05, 0.05), 1.75, 0.50, 3.0, Cocoon.DROP).shape(14, 9), lit_silk('honey', middle=(0, 0.8)), on='open', fine=0.7)
	b.put(rope([foot + (0, 0, 1.95), hook + (0, 0, 0.1)], 0.06, 6, 1), thread, on='open')
	lullwing_young(b, foot + (0.02, -0.46, 0.86))
	# ---- caps on the trunks and on the ground: the other half of the brood
	shelf = lathe([(0.0, -0.04), (0.55, -0.10), (0.98, -0.10), (1.0, 0.04), (0.80, 0.34), (0.45, 0.50), (0, 0.55)], 18, crease=70)
	shelves = [shelf.scaled(0.52, 0.48, 0.50).turned(y=-14).moved(-1.62, -0.12, 2.05), shelf.scaled(0.36).turned(y=-10, x=8).moved(-1.55, -0.18, 1.45),
		shelf.scaled(0.40).turned(y=14).moved(1.62, -0.05, 1.85)]
	b.put(shelves, cap('#d83f7c', CREAM), fine=1.1)
	mushrooms(b, [((-0.95, -1.05, 0), 0.92, 0.62), ((-1.30, -0.80, 0), 0.50, 0.40), ((-0.52, -1.28, 0), 0.40, 0.28), ((1.18, -0.95, 0), 0.70, 0.45),
		((1.42, -0.62, 0), 0.40, 0.30), ((0.35, 0.95, 0), 0.6, 0.5)], '#d83f7c')
	strips(b, bow[3:6], 11, (0.3, 0.7), MOSS, 3)
	strips(b, rear[2:5], 7, (0.3, 0.6), TEAL, 4)
	lamps.hang(twigs[0][-1], 0.25, 0.20, 'moon', light=True)
	lamps.hang(twigs[1][-1], 0.25, 0.20, 'rose')
	lamps.hang(twigs[2][-1], 0.18, 0.16, 'honey')
	b.point('door', (0, -1.4, 0))
	b.point('smoke1', (0, 0, 4.7))
	b.point('fire1', (-0.7, -0.2, 4.2))
	b.point('fire2', (1.1, -0.1, 4.0))
	b.point('spores', (-0.95, -1.05, 0.95))
	lamps.made()

	def idle(t, breath=0.035, times=2):
		poses = {}
		for i in range(4):
			poses['brood%d' % i] = dict(grow=1 + breath * wave(t, times, i * 0.27), turn=(3 * wave(t, 1, i * 0.3), 3 * wave(t, 1, i * 0.21 + 0.2), 0))
		for i in range(3):
			poses['small%d' % i] = dict(turn=(4 * wave(t, 1, i * 0.4), 4 * wave(t, 1, i * 0.3 + 0.1), 0))
		poses['open'] = dict(turn=(1.5 * wave(t), 2 * wave(t, 1, 0.3), 0))
		for side, name in ((1, 'young_right'), (-1, 'young_left')):
			poses[name] = dict(turn=(0, 0, side * (9 * wave(t, 2) - 6)))
		return {**poses, **lamps.swinging(t)}
	b.clip('Idle_A', 6, idle)
	b.clip('Work', 3, lambda t: {**idle(t, 0.05, 3), 'brood1': dict(grow=1.04 + 0.07 * wave(t, 3), turn=(5 * wave(t, 2), 8 * wave(t, 3, 0.2), 0))})


def lullwing_young(b, place):
	"""One just hatched, holding on to its cocoon with its wings out"""
	place = np.asarray(place, 'f8')
	fur = silk('#f1e2ce', '#9a7ab8', 80, coarse=0.35)
	b.put([ball(0.17, 10, 7, 1.7).turned(x=-12).to(place), ball(0.145, 9, 6).to(place + (0, -0.10, 0.36))], fur, on='open', fine=1.2)
	eyes, feelers, legs = [], [], []
	for s in (-1, 1):
		eyes.append(ball(0.062, 7, 5).to(place + (s * 0.085, -0.20, 0.40)))
		feelers.append(tube([place + (s * 0.05, -0.17, 0.48), place + (s * 0.16, -0.30, 0.66), place + (s * 0.34, -0.33, 0.70)], [0.03, 0.035, 0.01], 5, 3))
		for z in (0.16, -0.02):
			legs.append(tube([place + (s * 0.10, -0.08, z), place + (s * 0.30, -0.22, z + 0.02), place + (s * 0.42, 0.02, z - 0.10)], 0.025, 4, 2))
	b.put(eyes, glass('#2f1c4f', LIGHTS['moon'][1], 0.35, shine=True), on='open')
	b.put(feelers, thorn_paint(), on='open')
	b.put(legs, banded_leg(), on='open', fine=0.6)
	fore = wing_shape((0.65, 1.0, 1.15, 0.80, 0.5), -20, 62, 4, 0.14, 0.045, 12, 5)
	for side, name in ((1, 'young_right'), (-1, 'young_left')):
		root = place + (side * 0.09, -0.04, 0.16)
		b.joint(name, root, 'open')
		b.put((fore if side > 0 else fore.mirrored()).to(root), wing('#b9683a', '#6a3f8a', CREAM, veins=5, eye_at=(0.55, 0.62), eye_size=0.16), on=name,
			fine=1.3)


def _briars():
	"""The stems of the bower: six that turn as they rise, five loops over and under each other for its crown"""
	random = np.random.RandomState(12)
	stems, loops = [], []
	for i, degrees in enumerate((-132, -48, 8, 62, 118, 172)):
		stem = []
		for share, reach, z in ((0, 1.22, -0.2), (0.25, 1.02, 0.7), (0.55, 1.08, 1.6), (0.8, 1.36, 2.35), (1.0, 1.30, 3.05), (1.12, 1.26, 3.7),
			(1.3, 1.52, 4.35)):
			# (the two at the gate stand still until they are over it)
			turned = share * (70 if i % 2 else -70) * (0.25 if i < 2 and share < 0.6 else 1)
			a = math.radians(degrees + turned)
			stem.append((math.cos(a) * reach, 0.05 + math.sin(a) * reach, z + random.uniform(-0.06, 0.06)))
		stems.append(stem)
	for i in range(5):
		loop = []
		for k in range(12):
			a = 2 * math.pi * k / 12 + i
			reach = 1.38 + 0.14 * math.sin(k * 2.0 + i * 1.7) - 0.10 * (i == 4)
			loop.append((math.cos(a) * reach, 0.05 + math.sin(a) * reach, 2.12 + i * 0.26 + 0.17 * math.sin(k * 1.5 + i * 2.2) + 0.18 * math.sin(a)))
		loops.append(loop + loop[:1])
	return stems, loops


@building(size=1024)
def thorncage(b):
	"""Briars wound into a crown as big as a house. The gate is where they did not close"""
	briar, dark_briar = tree('#4b3a6a', '#9a86b0', MOSS, 0.5), tree('#5a2f52', '#b0708c', MOSS, 0.4)
	lamps = Lamps(b)
	stems, loops = _briars()
	for i, stem in enumerate(stems):
		b.put(limb(stem, [0.24, 0.20, 0.17, 0.17, 0.14, 0.08, 0.0], i, 8, 4), briar if i % 2 else dark_briar)
		b.put(roots(stem[0], 0.24, 3, 0.45, i, i * 60), briar, fine=0.6)
	for i, loop in enumerate(loops):
		b.put(limb(loop, 0.135 - 0.012 * i, i + 11, 6, 2), dark_briar if i % 2 else briar)
	spikes = []
	for i, degrees in enumerate((-155, -112, -68, -25, 32, 90, 148)):
		a = math.radians(degrees)
		high = 4.45 if i % 2 else 4.07
		spikes.append([(math.cos(a) * 1.15, 0.05 + math.sin(a) * 1.15, 2.75), (math.cos(a) * 1.52, 0.05 + math.sin(a) * 1.50, 3.25),
			(math.cos(a + 0.2) * 1.42, 0.05 + math.sin(a + 0.2) * 1.42, high)])
	b.put([limb(line, [0.13, 0.08, 0.0], i, 6, 3) for i, line in enumerate(spikes)], briar, fine=0.8)
	# ---- the owner's cloth drawn over the inside, sunk like a hammock; walls of silk under it, the gate cut in them
	roof = lathe([(0, 3.22), (0.5, 3.12), (0.95, 3.08), (1.30, 2.94), (1.32, 3.02), (0.95, 3.16), (0.5, 3.20), (0.0, 3.30)], 28, form=lambda a,
		s: 1 + 0.05 * np.cos(a * 7), crease=70)
	x, y, _ = roof.points.T
	roof.own = np.stack([np.arctan2(y, x) / (2 * math.pi) + 0.5, np.ones(len(x)), np.hypot(x, y) / 1.38], -1)
	b.put(roof.moved(0, 0.05), mantle_cloth(), team=True)
	web = [rope(slack((0, 0.05, 3.36), (math.cos(a) * 1.36, 0.05 + math.sin(a) * 1.36, 3.10), 0.05, 2), 0.026, 4,
		1) for a in np.radians(np.arange(20, 380, 45))]
	for reach, z in ((0.42, 3.27), (0.82, 3.19)):
		corners = [np.array((math.cos(a) * reach, 0.05 + math.sin(a) * reach, z)) for a in np.radians(np.arange(20, 425, 45))]
		sagging = [spot for one, other in zip(corners, corners[1:]) for spot in (one, (one + other) / 2 * (0.93, 0.93, 1))]
		web.append(rope(sagging + corners[-1:], 0.022, 4, 0))
	b.put(web, silk_rope(), fine=0.6)
	walls = lathe([(0.98, -0.1), (0.94, 0.8), (1.06, 1.7), (1.22, 2.4)], 18, form=lambda a, s: 1 + 0.05 * np.cos(a * 9)).turned(z=10).moved(0, 0.12)
	b.put(walls.thick(0.06).cut(box(1.35, 1.5, 2.3, 0).moved(0, -1.15, -0.2)), silk('#a98ac6', PLUM, 70, lit=LIGHTS['rose'][1], much=0.35), fine=0.8)
	b.put(cut_out([(-0.72, 0), (0.72, 0), (0.78, 1.2), (0.60, 2.1), (-0.60, 2.1), (-0.78, 1.2)], 0.06).moved(0, -0.30, 0), lit_silk('rose', middle=(0, 1.25)))
	gate = [[(-0.86, -1.18, -0.2), (-0.92, -1.32, 0.9), (-0.72, -1.36, 1.8), (-0.10, -1.42, 2.42), (0.55, -1.42, 2.62)],
		[(0.86, -1.18, -0.2), (0.92, -1.32, 0.9), (0.72, -1.38, 1.8), (0.10, -1.48, 2.38), (-0.55, -1.44, 2.66)]]
	b.put([limb(line, [0.17, 0.14, 0.12, 0.10, 0.03], i, 8, 4) for i, line in enumerate(gate)], dark_briar)
	antlers(b, (0, -1.50, 2.58))
	# ---- thorns, leaves and roses on all of it
	places, leaves = [], []
	for i, line in enumerate(stems + loops + gate):
		places += thorns_on(line, 8, i, 0.05, 0.95, (0.7, 1.5))
		leaves += thorns_on(line, 5, i + 50, 0.15, 0.95, (0.8, 1.4))
	b.many(thorn(0.36, 0.065, 0.3, 4), thorn_paint(), places)
	b.many([briar_leaf(i) for i in range(2)], leaf(TEAL, tip=MOSS), leaves, fine=0.8)
	roses = [((-1.05, -1.05, 2.62), 0.66), ((0.98, -1.12, 2.50), 0.58), ((1.42, 0.10, 2.90), 0.54), ((-1.42, 0.25, 2.80), 0.60), ((0.45, 1.36, 3.05), 0.6),
		((-0.62, 1.30, 3.0), 0.5), ((-0.98, -1.42, 1.15), 0.42), ((1.02, -1.40, 0.72), 0.40)]
	outwards = [at(place, z=math.degrees(math.atan2(place[1], place[0])) + 90, size=wide * 2) @ at(x=42) for place, wide in roses]
	heads = [b.joint('rose%d' % i, place) for i, (place, _) in enumerate(roses)]
	b.many(poppy(0.5, 7, 3), leaf('#c01f45', '#ff9aa0', '#5a1038'), outwards, on=heads, fine=1.2)
	b.many(ball(0.05, 6, 4), burning('honey'), [place @ at((0, 0, 0.07)) for place in outwards], on=heads)
	lamps.hang((-0.62, -1.44, 2.02), 0.05, 0.15, 'rose')
	lamps.hang((0.62, -1.46, 2.02), 0.05, 0.15, 'rose', light=True)
	lamps.hang((0, -1.40, 2.36), 0.06, 0.17, 'honey')
	b.point('door', (0, -1.45, 0))
	b.point('smoke1', (0, 0, 4.2))
	b.point('fire1', (-0.8, -0.9, 3.5))
	b.point('fire2', (0.9, 0.3, 3.6))
	b.point('petals', (0, -0.2, 3.5))
	lamps.made()

	def idle(t, much=0.07, times=1):
		return {**{head: dict(grow=1 + much * wave(t, times, i * 0.29)) for i, head in enumerate(heads)}, **lamps.swinging(t)}
	b.clip('Idle_A', 4, idle)
	b.clip('Work', 3, lambda t: idle(t, 0.18, 2))


def briar_leaf(seed):
	"""Standing on its stalk along Z, folded down its middle"""
	def place(u, v):
		side = (u - 0.5) * 2
		half = 0.10 * np.sin(np.clip(v * 0.94 + 0.06, 0, 1) * math.pi) ** 0.8
		return np.stack([side * half, 0.05 * np.abs(side) - 0.12 * (1 - v) ** 2, 0.30 * (1 - v)], -1)
	return sheet(place, 2, 3, 0.02, crease=50).turned(z=seed * 60)


@stuff
def antler_bone(t):
	"""Bone, turning moon green to its tips"""
	t.lay('#eadfd0')
	grain = t.clouds((0.03, 0.03, 0.2), 1, 3)
	t.lay('#a88fa8', span(grain, 0.5, 0.8) * 0.7)
	t.raise_((grain - 0.5) * 0.02)
	high = span(t.at[:, 2], 3.15, 3.95)
	t.lay('#5fd0a4', high)
	t.shine('#5fd0a4', high * 0.4)
	t.lay('#6a4a78', t.hollow * 0.5)
	t.worn('#fff6e6', 0.5)


def antlers(b, place):
	"""A stag's, moon green at their tips"""
	made = []
	for side in (-1, 1):
		beam = [(side * 0.06, 0, 0), (side * 0.36, -0.10, 0.36), (side * 0.72, -0.10, 0.86), (side * 0.62, -0.05, 1.42)]
		made.append(tube(beam, [0.08, 0.065, 0.05, 0.012], 6, 4))
		for low, share, (x, y, z) in ((1, 0.0, (0.72, -0.28, 0.52)), (1, 0.6, (1.02, -0.18, 0.78)), (2, 0.2, (0.98, -0.08, 1.22))):
			root = np.array(beam[low]) + np.subtract(beam[low + 1], beam[low]) * share
			tip = np.array((side * x, y, z))
			made.append(tube([root, (root + tip) / 2 + (side * 0.04, 0, -0.04), tip], [0.05, 0.035, 0.008], 5, 2))
	b.put([one.to(place) for one in made], antler_bone(), fine=1.1)
	b.put(ball(0.17, 10, 7, 0.9).to(place), bone('#e9dcc6'))


@stuff
def foliage(t, colour, tip):
	"""Drooping: long thin leaves side by side, darker under"""
	u, v = t.x, t.z
	strand = noise(np.stack([u, v * 0.08, t.part * 9], -1), 0.035, 1, 2)
	tuft = noise(np.stack([u, v, t.part * 3], -1), 0.18, 2, 3)
	t.lay(colour)
	t.lay(darker(colour, 0.5), span(strand, 0.5, 0.75) * 0.8)
	t.lay(lighter(colour, 1.45), span(1 - strand, 0.55, 0.8) * 0.6)
	t.lay(tip, span(v + (tuft - 0.5) * 0.5 + (strand - 0.5) * 0.3, 0.62, 1.0) * 0.9)
	t.raise_((strand - 0.5) * 0.05)
	t.lay(darker(colour, 0.6), span(-t.out[:, 2], 0.1, 0.5) * 0.6)


def bough(long, wide, drop, seed=0):
	"""A drooping bough of leaves from the origin out to the front, ragged at its foot"""
	phase = np.random.RandomState(seed).rand() * 6

	def place(u, v):
		side = (u - 0.5) * 2
		ragged = 1 + 0.10 * np.cos(u * 9 * math.pi + phase) * v ** 2 - 0.16 * side ** 2 * v
		reach = long * v * ragged
		half = wide * (0.10 + 0.90 * np.sin(np.clip(v * 1.7, 0, math.pi / 2)))
		down = -drop * (v * ragged) ** 2.2 + 0.14 * long * np.sin(v * math.pi) - 0.22 * wide * side ** 2 * v
		return np.stack([side * half / 2, -reach * (1 - 0.18 * v), down], -1)
	return in_shares(sheet(place, 7, 5, 0.05, crease=50))


def quill_fan(long):
	"""Five needles side by side, out to the front from the origin"""
	quills = []
	for a in np.radians((-26, -13, 0, 13, 26)):
		way = np.array((math.sin(a), -math.cos(a), 0)) * long
		quills.append(tube([(0, 0, 0), way * 0.5 + (0, 0, 0.02), way], [0.02, 0.034, 0.002], 4, 1))
	return together(quills)


def _lifted(around, degrees):
	"""Turned up about the line across the way `around` (radians) points, as angles about x, y and z"""
	turn = Quaternion((-math.sin(around), math.cos(around), 0), math.radians(degrees)).to_euler()
	return tuple(math.degrees(angle) for angle in turn)


@building(size=1024)
def watchingtree(b):
	"""A drooping tree among trees. When somebody comes near, its boughs lift, and there are needles under them, and eyes"""
	trunk = [(0.16, 0.12, -0.2), (-0.16, 0.06, 0.9), (0.20, 0.0, 2.0), (-0.10, 0.05, 3.1), (0.16, 0.0, 4.2), (-0.02, -0.02, 4.95), (-0.42, -0.06, 5.22),
		(-0.66, -0.08, 4.98)]
	b.put(limb(trunk, [0.30, 0.22, 0.19, 0.16, 0.12, 0.08, 0.05, 0.02], 2, 9, 4), tree())
	b.put(roots(trunk[0], 0.30, 6, 0.80, 2), tree(), fine=0.8)
	line = curve(trunk, 8)
	rising = line[: int(np.argmax(line[:, 2]))]

	def on_trunk(z):
		return np.array([np.interp(z, rising[:, 2], rising[:, k]) for k in (0, 1)] + [z])
	# ---- its boughs, a joint each, grown round it at their own heights. Under them needles laid in to the trunk, that stand out when it opens
	random = np.random.RandomState(4)
	leaves = (foliage('#4f8a6a', '#a7c95f'), foliage('#6a62ae', '#c3a0ee'), foliage('#3f8f86', '#9fd87a'))
	storeys = ((2.25, 5, (1.25, 1.02, 1.30), 0), (3.20, 5, (1.10, 0.92, 1.12), 30), (4.15, 5, (0.88, 0.78, 0.90), 12))
	opens, boughs, quills = [], [[], [], []], []
	forms = [bough(1, 1, 1.05, k) for k in range(3)]
	for storey, (z, many, size, start) in enumerate(storeys):
		for i in range(many):
			degrees = start + 360 * i / many + random.uniform(-14, 14)
			a = math.radians(degrees - 90)
			root = on_trunk(z + random.uniform(-0.28, 0.28)) + (math.cos(a) * 0.08, math.sin(a) * 0.08, 0)
			under = root - (0, 0, 0.20)
			names = b.joint('bough%d_%d' % (storey, i), root), b.joint('quill%d_%d' % (storey, i), under)
			grown = np.array(size)[[1, 0, 2]] * random.uniform(0.82, 1.18)
			boughs[(storey + (i % 5 == 2)) % 3].append((at(root, z=degrees, size=tuple(grown)), names[0]))
			quills.append((at(under, z=degrees, size=1 - 0.12 * storey), names[1]))
			opens.append((*names, a, storey, i))
	for painted, own in zip(leaves, boughs):
		b.many(forms, painted, [place for place, _ in own], on=[name for _, name in own])
	steel = metal('#e4dcf4', 0.9, dark='#c0507a', hammered=0.1, shine=True)
	b.many(quill_fan(0.95), steel, [place for place, _ in quills], on=[name for _, name in quills])
	eyes = [(z, math.radians(degrees - 90)) for z, degrees in ((2.62, -24), (2.66, 20), (2.84, -2), (3.66, -34), (3.70, 26), (2.70, 180))]
	b.many(ball(0.085, 8, 6), burning('rose'), [at(on_trunk(z) + (math.cos(a) * 0.17, math.sin(a) * 0.17, 0)) for z, a in eyes])
	for share, turn in ((5, 40), (5, 160), (5, 280), (6, 20), (6, 200), (7, 110)):
		b.put(bough(0.52, 0.40, 0.55, 20 + turn).turned(x=26, z=turn).to(trunk[share]), leaves[1], fine=0.9)
	# ---- a strand or two of web that nobody looks at twice
	b.put([rope(slack(on_trunk(2.1) + (0.1, -0.1, 0), (0.95, -0.62, 0.05), 0.12), 0.014, 4, 3),
		rope(slack(on_trunk(2.4), (-1.0, -0.30, 0.05), 0.12), 0.014, 4, 3)], silk_rope(), fine=0.5)
	# ---- the owner's: blossoms on its boughs, a sash tied round it
	flowering = [one for one in opens if (one[3] == 2 and one[4] != 2) or (one[3] == 1 and one[4] in (0, 1, 4))]
	places = []
	for name, _, a, storey, i in flowering:
		reach = 0.40 - 0.07 * storey
		root = np.array(b.joints[name][1])
		places.append(at(root + (math.cos(a) * reach, math.sin(a) * reach, 0.02), z=math.degrees(a) + 90, size=0.62 + 0.10 * (i % 3)) @ at(x=22))
	b.many(poppy(0.74, 5, 2), cloth_paint('#808080', faded=0.2), places, on=[one[0] for one in flowering], team=True)
	for i, (x, long) in enumerate(((-0.20, 0.85), (0.16, 0.70))):
		sash = b.hanging('sash%d' % i, (x, -0.24, 1.42), (x, -0.30, 0.6), 3)
		b.put(in_shares(cloth(0.24, long, 4, 6, 2, 0.05, 'swallow', 0.04, i)).moved(x, -0.26, 1.42), mantle_cloth(), on=sash, team=True)
	b.put(lathe([(0.24, 1.32), (0.29, 1.40), (0.24, 1.50), (0.2, 1.41), (0.24, 1.32)], 14).moved(0.02, 0.03), cloth_paint('#808080'), team=True)
	mushrooms(b, [((-0.62, -0.52, 0), 0.40, 0.26), ((-0.80, -0.30, 0), 0.24, 0.36), ((0.70, 0.45, 0), 0.40, 0.30)])
	poppies(b, [((0.62, -0.55, 0.40), 0.36)])
	b.point('launch', (0, -0.35, 2.95))
	b.point('light1', (0, -0.9, 2.7))
	b.point('smoke1', (0, -0.2, 5.4))
	b.point('fire1', (0.5, -0.6, 3.5))

	def pose(t, much):
		poses = {}
		for bough_, quill, a, storey, i in opens:
			sway = 2.2 * wave(t, 1, storey * 0.2 + i * 0.13)
			poses[bough_] = dict(turn=_lifted(a, sway - (84 - storey * 8) * much))
			poses[quill] = dict(turn=_lifted(a, 78 * (1 - much)), grow=0.72 + 0.48 * much)
		return {**poses, **b.waving(t, 6, 1)}

	def shooting(t):
		# (open from end to end, for the blend into the clip to be the boughs snapping up: drawn in, let go two fifths in, and back)
		return 0.88 - 0.34 * math.exp(-((t - 0.25) / 0.09) ** 2) + 0.16 * math.exp(-((t - 0.46) / 0.08) ** 2)
	b.clip('Idle_A', 4, lambda t: pose(t, 0))
	b.clip('Attack', 0.5, lambda t: pose(0, shooting(t)), 14)


@stuff
def veil_cloth(t, colour, light_):
	"""Thin silk in layers: light at its folds and its hem, a little lit from behind"""
	u, v = t.x, t.z
	fold = noise(np.stack([u, v * 0.10, t.part * 7], -1), 0.05, 1, 3)
	t.lay(colour)
	t.lay(darker(colour, 0.62), span(fold, 0.5, 0.78) * 0.7)
	t.lay(light_, span(1 - fold, 0.56, 0.82) * 0.6)
	t.lay(light_, span(v, 0.90, 0.92))
	t.lay(darker(colour, 0.6), span(v, 0.84, 0.86) * (1 - span(v, 0.885, 0.90)))
	dots = np.hypot((u * 20 - np.floor(u * 20) - 0.5) / 20 * 3, v - 0.76)
	t.lay(light_, 1 - span(dots, 0.018, 0.026))
	t.raise_((fold - 0.5) * 0.05)
	t.shine(t.colour, 0.08 + 0.18 * span(v, 0.3, 1.0))
	t.crisp[:] = 0.5


@stuff
def dark_glass(t):
	"""Night in a bottle: near indigo, stars in it, violet at its rim"""
	near, _, which = t.cells(0.16, 4)
	rim = span(np.abs(t.z - 0.5), 0.15, 0.42)
	t.lay('#2c1a5e')
	t.lay('#6a3fc0', rim * 0.8)
	t.lay('#3f58b0', span(t.clouds(0.5, 1, 3), 0.5, 0.75) * 0.6)
	star = (1 - span(near, 0.10, 0.17)) * (which > 0.45)
	t.lay('#f4eaff', star)
	t.shine('#5a35c0', 0.35 * rim)
	t.shine('#d9c4ff', star)
	t.crisp[:] = 0.8


@building(size=1024)
def blindlantern(b):
	"""A lamp that gives dark, in a bell of veils. Who stands by it is not seen"""
	bark_, gold = tree(), metal('#d8a75a', 0.8)
	violet, rose, blue = veil_cloth('#7a56c4', '#cdb2ff'), veil_cloth('#b04a86', '#ffb3d0'), veil_cloth('#4f7fb8', '#b8f0e0')
	lamps = Lamps(b)
	stem = [(0.52, 0.62, -0.2), (0.78, 0.72, 0.8), (0.66, 0.62, 1.9), (0.72, 0.52, 2.9), (0.42, 0.22, 3.55), (0.0, 0.0, 3.62), (-0.30, -0.10, 3.40)]
	b.put(limb(stem, [0.20, 0.15, 0.12, 0.10, 0.08, 0.06, 0.02], 4, 8, 5), bark_)
	b.put(roots(stem[0], 0.20, 5, 0.6, 6), bark_, fine=0.8)
	b.put(limb([stem[3], (1.0, 0.42, 3.25), (1.08, 0.15, 3.30)], [0.07, 0.05, 0.015], 3, 6, 3), bark_, fine=0.6)
	b.many(thorn(0.22, 0.04), thorn_paint(), thorns_on(stem[:4], 7, 2, 0.1, 0.95))
	hook = (0.0, 0.0, 3.60)
	b.joint('bell', hook)
	b.put(rope([hook, (0, 0, 3.2)], 0.05, 6, 1), silk_rope(), on='bell')
	b.put(bell(0.62, 3.32, 2.78, 7, 0.10, 0.05, 28, 0.08, 0.10), mantle_cloth(long=0.5), on='bell', team=True)
	b.put(bell(0.86, 3.08, 2.36, 9, 0.10, 0.05, 36, 0.20, 0.10), violet, on='bell', fine=1.1)
	b.put(bell(0.74, 2.62, 1.96, 8, 0.12, 0.05, 32, 0.30, 0.16), rose, on='bell')
	b.put(lathe([(0.0, 3.22), (0.13, 3.28), (0.15, 3.40), (0.07, 3.50), (0, 3.52)], 10, smooth=1), gold, on='bell')
	# ---- the lamp: a dark glass with a ring of light round it
	b.joint('dark', (0, 0, 2.5), 'bell')
	belly, trim = lamp_forms()
	b.put(belly.scaled(0.40).moved(z=1.58), dark_glass(), on='dark', fine=1.5)
	b.put(trim.scaled(0.40).moved(z=1.58), gold, on='dark')
	b.put(tube([(0, 0, 1.95), (0, 0, 2.5)], 0.03, 5, 0), silk_rope(), on='dark', fine=0.6)
	b.put(ring(0.56, 0.028, 24, 5).turned(x=78, y=12).moved(z=1.58), burning('dusk'), on='dark')
	# ---- the trains, down to the ground
	for i in range(8):
		a = 2 * math.pi * (i + 0.5) / 8 - math.pi / 2
		way = np.array((math.cos(a), math.sin(a), 0))
		top = way * 0.70 + (0, 0, 2.42)
		hangs = b.hanging('train%d' % i, top, way * 0.80 + (0, 0, 0.10), 5, 'bell')
		train = in_shares(cloth(0.30 if i % 2 else 0.22, 2.36 if i % 2 else 1.75, 4, 9, 2, 0.07, 'point', 0.035, i, 0.3))
		b.put(train.turned(z=math.degrees(a) + 90).to(top), (violet, rose, blue)[i % 3], on=hangs)
	lamps.hang((1.08, 0.16, 3.28), 0.16, 0.14, 'dusk')
	lamps.hang((-0.30, -0.10, 3.40), 0.02, 0.10, 'dusk')
	mushrooms(b, [((0.80, -0.20, 0), 0.40, 0.30), ((0.62, -0.42, 0), 0.24, 0.20), ((-0.72, 0.55, 0), 0.42, 0.34)], VIOLET)
	b.put([boulder(0.42, 0.36, 0.30, 0).moved(0.25, 0.72), boulder(0.42, 0.36, 0.30, 1).moved(0.86, 0.35)], stone_paint('#7d6a96', moss=MOSS), fine=0.7)
	b.point('light1', (0, -0.7, 1.6), 'dark')
	b.point('dark1', (0, 0, 1.58), 'dark')
	b.point('smoke1', (0, 0, 3.9))
	b.point('fire1', (0.3, -0.7, 3.1))
	lamps.made()

	def idle(t):
		breath = 1 + 0.035 * wave(t, 2)
		poses = {'bell': dict(turn=(2 * wave(t), 2.5 * wave(t, 1, 0.25), 0), grow=(breath, breath, 2 - breath)),
			'dark': dict(turn=(4 * wave(t, 1, 0.4), 4 * wave(t, 1, 0.1), 0))}
		return {**poses, **b.waving(t, 5, 1), **lamps.swinging(t)}
	b.clip('Idle_A', 6, idle)
