"""
Brinehold's buildings: a rich harbour the sea came back for. What it left stands on beds of reef: dead shells big enough to live in, wreck timber tarred
black, whale bone gone yellow, wet stone with lines of salt on it, iron that rusts from every nail. They hang things up here: fish, lamps, people. The one
colour is the owner's cloth, faded; the one light is pale and green, as seen through water.

First what the set is made with: its stuffs, then its parts, then the twelve, and last what is left when one falls
"""
import functools

from mathutils import Matrix, Vector

from brush import curve, mix, rgb, span
from close import over
from kit import *

buildings = {}
building = maker_of(buildings)


# ---------------------------------------------------------------- what they are made of

# (how high the sea stood in them, the night it came in: under it everything is black-green and slick, over it bleached)
TIDE = 1.15
SALT, RUST, SLIME, TAR = '#b4b9ae', '#74402a', '#36453d', '#2a2523'
# (the light of what drowned: their lamps, their windows, their fires of salted driftwood)
LIT, LITPALE, LITDEEP = '#7fb39f', '#d3e8d6', '#2f5148'


def laid_over(name, across=None, down=None, along=None):
	"""For a stuff (over its `@stuff`): all that is made of it is laid over with the surface `name` (`close.over`)"""
	def laid(maker):
		@functools.wraps(maker)
		def made(*given, **more):
			return over(maker(*given, **more), name, across, down, along)
		return made
	return laid


def drowned(t, tide=TIDE, much=1.0, rust=0.3, salt=0.75):
	"""What the sea did to it: dark growth up to where it stood, broken lines of salt there, one for each time it fell, rust come down from above"""
	level = t.at[:, 2] + (t.clouds(0.55, 71, 3, 'at') - 0.5) * 0.40
	under = 1 - span(level, tide * 0.50, tide * 1.04)
	t.lay(SLIME, under * 0.60 * much)
	t.lay('#566b56', under * span(t.clouds(0.10, 72, 3, 'at'), 0.52, 0.68) * 0.40 * much)
	upright = 1 - t.up() * 0.8
	for i, (high, wide) in enumerate(((1.04, 0.036), (1.24, 0.016), (0.78, 0.013))):
		broken = span(t.clouds(0.20, 73 + i, 3, 'at'), 0.40, 0.60)
		t.lay(SALT, np.exp(-((level - tide * high) / wide) ** 2) * broken * upright * salt)
	# (dried on it in crusts, thickest just over the line)
	crust = span(t.clouds(0.13, 77, 4, 'at'), 0.60, 0.74) * np.exp(-np.maximum(level - tide, 0) / 0.8) * (1 - under)
	t.lay(SALT, crust * salt * 0.55)
	t.raise_(0.006 * crust)
	t.streaked(RUST, rust, 0.07, 0.8, 78)


@laid_over('plaster', 1.2, 1.2)
@stuff
def shell(t, colour='#8f8a7c', band='#4f4a48', every=0.5, ridge=0.075, much=0.6, mouth=0.0, rust=0.25):
	"""
	A dead shell's outside, along its part's z as it grew: ridges that come and go, stains where it had colours once, chalk where it is worn. `mouth`: how
	many metres of its beginning are the smooth inside of its lip
	"""
	colour, band = rgb(colour) * 0.80, rgb(band) * 0.85
	wander = (t.clouds(0.5, 1, 3) - 0.5) * every * 1.3
	grown = np.sin((t.z + wander * 0.16 + (t.clouds(0.2, 6, 2) - 0.5) * 0.05) / ridge * 2 * math.pi) * 0.5 + 0.5
	here = span(t.clouds(0.45, 7, 2), 0.36, 0.62)
	t.lay(colour)
	t.lay(lighter(colour, 1.22), span(t.clouds(0.4, 2, 3), 0.5, 0.75) * 0.55)
	bands = np.sin((t.z + wander) / every * 2 * math.pi) * 0.5 + 0.5
	stained = span(bands + (t.clouds((0.16, 0.16, 0.4), 3, 4) - 0.5) * 1.7, 0.60, 1.05)
	t.lay(band, stained * much)
	t.lay(darker(band, 0.75), span(stained + (t.clouds(0.09, 4, 3) - 0.5) * 0.9, 0.95, 1.2) * much)
	t.lay(darker(colour, 0.55), span(1 - grown, 0.66, 1) * 0.45 * here)
	t.raise_((grown - 0.5) * 0.016 * (0.3 + 0.7 * here))
	if mouth:
		lip = 1 - span(t.z, mouth * 0.92, mouth)
		t.lay(mix(rgb('#5a4a4b'), rgb('#9b9185'), span(t.z, mouth * 0.35, mouth * 0.9)[:, None]), lip)
	drowned(t, rust=rust)
	t.lay('#3d3a38', t.hollow * 0.65)
	t.worn('#c0bcae', 0.7)


@stuff
def nacre(t, colour='#827f75', much=1.0):
	"""Mother of pearl gone blind: the inside of a shell"""
	drift = t.clouds((0.5, 0.5, 0.25), 1, 3)
	other = t.clouds((0.3, 0.3, 0.6), 2, 2)
	t.lay(colour)
	t.lay('#8b7b7c', span(drift, 0.45, 0.62) * 0.60 * much)
	t.lay('#6e8a83', span(1 - drift, 0.5, 0.68) * 0.70 * much)
	t.lay('#5f6a70', span(other, 0.54, 0.74) * 0.55 * much)
	t.lay('#9b9d93', span(t.clouds((0.6, 0.6, 0.05), 3, 2), 0.6, 0.8) * 0.4)
	t.lay('#433a36', span(t.clouds(0.24, 5, 4), 0.58, 0.78) * 0.55)
	drowned(t, much=0.6, rust=0.15, salt=0.4)
	t.lay('#3a3b3d', t.hollow * 0.65)
	t.crisp[:] = 0.5


@stuff
def pearl_light(t, colour=LIT, core=LITPALE, much=0.7, size=0.3):
	"""A drowned light: its colour in slow bands, pale where the light is, darker underneath, so it stays a thing by day"""
	way = t.at[:, 2] * 3 / size + (t.clouds(size, 1, 3, 'at') - 0.5) * 7
	band = np.sin(way) * 0.5 + 0.5
	t.lay(darker(colour, 0.66))
	t.lay(colour, span(band, 0.25, 0.7))
	t.lay(core, span(band, 0.72, 0.98) * 0.75)
	t.lay(darker(colour, 0.40), span(-t.out[:, 2], 0.0, 0.9) * 0.6)
	# (a third down from what it was: in full sun the lamps were the brightest thing of a whole town)
	t.colour = t.colour * 0.66
	t.glow = (mix(rgb(colour), rgb(core), span(band, 0.6, 1.0)[:, None] * 0.6) * much * 0.66).astype('f4')
	t.crisp[:] = 0.8


@laid_over('reef')
@stuff
def coral(t, colour='#6a5651', tip='#a39a88', long=1.0):
	"""Dead coral: pores all over it, the colour of old meat below, bleached where it grew last (`tip`: at the end of its part's z, which is `long`)"""
	near, edge, which = t.cells(0.07)
	share = t.z / long
	t.lay(colour)
	t.lay(darker(colour, 0.6), span(t.clouds(0.25, 1, 3), 0.5, 0.8) * 0.6)
	t.lay(lighter(colour, 1.3), (1 - span(near, 0.15, 0.4)) * 0.45)
	t.lay(tip, span(share + (which - 0.5) * 0.4, 0.62, 1.0) * 0.85)
	drowned(t, much=0.8, rust=0.2, salt=0.5)
	t.lay(darker(colour, 0.4), t.hollow * 0.6)
	t.raise_(0.012 * (1 - span(near, 0.1, 0.45)))
	t.worn(tip, 0.45)


@laid_over('stone', 1.8, 1.8)
@stuff
def reef(t, colour='#535a59', growth='#46594f', bloom='#6b5550', sand='#7b7565'):
	"""Rock out of the sea: wet and dark below, crusts of growth on it, silt lying in it"""
	big, small = t.clouds(0.7, 1, 4, 'at'), t.clouds(0.16, 2, 3, 'at')
	near, edge, which = t.cells((0.3, 0.3, 0.22), 1, 'at')
	t.lay(colour)
	t.lay(darker(colour, 0.62), span(big, 0.45, 0.7) * 0.7)
	t.lay(lighter(colour, 1.35), span(small, 0.55, 0.8) * 0.5)
	t.lay(darker(colour, 0.45), span(edge, 0.55, 1) * span(big, 0.4, 0.6) * 0.6)
	t.raise_((small - 0.5) * 0.05 - 0.02 * span(edge, 0.5, 1) * span(big, 0.4, 0.6))
	crust = span(t.clouds(0.4, 5, 4, 'at') + t.up() * 0.12, 0.56, 0.66)
	dots, _, tone = t.cells(0.06, 3, 'at')
	t.lay(mix(darker(growth, 0.75), lighter(growth, 1.25), tone[:, None]), crust * 0.8)
	t.raise_(0.014 * crust * (1 - dots))
	dead = span(t.clouds(0.3, 6, 4, 'at'), 0.62, 0.70)
	t.lay(mix(darker(bloom, 0.8), lighter(bloom, 1.2), tone[:, None]), dead * 0.7)
	t.raise_(0.01 * dead * (1 - dots))
	# (barnacles too many to be made, in patches where the sides are steep)
	lice, _, _ = t.cells(0.05, 9, 'at')
	where = span(t.clouds(0.35, 10, 3, 'at'), 0.55, 0.66) * (1 - t.up()) * (1 - span(t.at[:, 2], 0.7, 1.3))
	t.lay('#a8a493', where * (1 - span(lice, 0.25, 0.42)) * 0.75)
	t.lay('#2b2f2e', where * (1 - span(lice, 0.06, 0.14)) * 0.9)
	t.raise_(0.02 * where * (1 - span(lice, 0.2, 0.45)))
	t.worn(lighter(colour, 1.8), 0.7)
	flat = span(t.up(), 0.6, 0.95) * span(t.clouds(0.5, 7, 3, 'at') + t.hollow * 0.3, 0.42, 0.6) * (1 - span(t.at[:, 2], 0.5, 1.4))
	t.lay(sand, flat * 0.75)
	t.lay(lighter(sand, 1.25), flat * span(t.clouds((0.2, 0.05, 0.1), 8, 2, 'at'), 0.5, 0.7) * 0.5)
	t.lay('#26302f', t.hollow * 0.55)


@stuff
def weed(t, colour='#3f4a37', tip='#656947'):
	"""Kelp: a dark rib down it, its edges paler"""
	t.lay(colour)
	t.lay(tip, span(np.abs(t.x) * 9 + t.clouds(0.08, 1, 2) * 0.5, 0.6, 1.1) * 0.6)
	t.lay(darker(colour, 0.5), np.exp(-(t.x / 0.012) ** 2) * 0.8)
	t.lay(lighter(colour, 1.4), span(t.clouds((0.04, 0.04, 0.2), 2, 2), 0.6, 0.8) * 0.4)
	t.raise_((t.clouds((0.05, 0.05, 0.12), 3, 2) - 0.5) * 0.02)


@stuff
def fall(t, colour='#3c5853', foam='#8b9c92', bright=0.06):
	"""Falling water, down its part's z: strands of it, pale where it lands"""
	strand = t.clouds((0.05, 0.05, 0.6), 1, 2)
	share = t.z / max(float(t.z.max()), 1e-3)
	t.lay(colour)
	t.lay(darker(colour, 0.6), span(strand, 0.5, 0.7) * 0.6)
	t.lay(foam, span(1 - strand + share * 0.22, 0.56, 0.74) * 0.85)
	t.raise_((strand - 0.5) * 0.03)
	t.shine(colour, span(1 - strand, 0.5, 0.8) * bright)
	t.crisp[:] = 0.6


def wet_cloth(t, base='#8c8c8c', long=1.2, seed=0):
	"""
	The owner's cloth, wet for years. The looks say `worn`: what is grey here takes the owner's colour, as dull as the grey is, what is brown or green
	stays so: tar and slime from its foot up, salt in lines where it dried, the folds deep
	"""
	t.lay(base)
	folds = t.clouds((0.12, 0.12, 1.5), 90 + seed, 2)
	t.lay('#565656', span(folds, 0.50, 0.74) * 0.75)
	t.lay('#b9b9b9', span(1 - folds, 0.54, 0.76) * 0.45)
	t.raise_((0.5 - folds) * 0.035)
	t.lay('#626262', span(t.clouds(0.42, 91 + seed, 3), 0.50, 0.72) * 0.55)
	return t.z / long + (t.clouds((0.25, 0.25, 0.4), 92 + seed, 3) - 0.5) * 0.5


def ruined_cloth(t, down):
	"""What is on it, after the sign: `down` as `wet_cloth` gave it"""
	t.lay('#2c302a', span(down, 0.66, 1.0) * 0.85)
	for i, line in enumerate((0.60, 0.70)):
		t.lay('#a9aca0', np.exp(-((down - line) / 0.016) ** 2) * span(t.clouds(0.12, 95 + i, 3), 0.42, 0.62) * 0.65)
	t.lay('#54402f', span(t.clouds((0.22, 0.22, 0.5), 97, 3), 0.54, 0.74) * 0.75)
	t.lay('#2f2c28', span(t.edge + (t.clouds(0.08, 98, 3) - 0.5) * 0.9, 0.62, 0.98) * 0.70)
	t.lay('#2c2e2b', t.hollow * 0.40)
	t.crisp[:] = 0.5


@laid_over('weave', 0.3, 0.3)
@stuff
def pennant(t, wide=0.5, long=1.2, much=1.0):
	"""The owner's cloth with Brinehold's sign on it, a shell over two waves, in a paler tone of the same, half washed out"""
	down = wet_cloth(t, long=long)
	x, z = t.x / wide, t.z / long
	up = 0.36 - z
	fan_, reach = np.arctan2(x, np.maximum(up + 0.16, 1e-4) * long / wide), np.hypot(x, (up + 0.16) * long / wide)
	ribs = np.cos(fan_ * 9) * 0.5 + 0.5
	sign = (np.abs(fan_) < 1.15) * (1 - span(reach + (1 - ribs) * 0.035, 0.36, 0.38)) * span(ribs, 0.14, 0.32)
	for row in range(2):
		line = z - 0.56 - row * 0.085 - np.sin(x * 14 + row * 1.5) * 0.014
		sign = np.maximum(sign, (1 - span(np.abs(line), 0.014, 0.022)) * (np.abs(x) < 0.36))
	t.lay('#f2f2f2', sign * (0.96 - 0.45 * span(t.clouds(0.10, 99, 3), 0.50, 0.72)) * much)
	t.raise_(0.006 * sign)
	ruined_cloth(t, down)


@laid_over('weave', 0.3, 0.3)
@stuff
def canvas(t, long=2.0, stripes=0.34):
	"""A sail of the owner's: broad stripes nearly washed out, sewn from lengths, patched with what there was"""
	down = wet_cloth(t, long=long)
	striped, _ = t.bands(t.x, stripes * 2, stripes, 0.03)
	t.lay('#b4b4b4', striped * (0.65 - 0.4 * span(t.clouds(0.2, 96, 3), 0.46, 0.7)))
	seam, _ = t.bands(t.x, stripes, 0.018)
	t.lay('#3e3e3c', seam * 0.75)
	t.raise_(0.006 * seam)
	near, edge, which = t.cells(0.62, 12)
	patch = (which > 0.80) * span(1 - edge, 0.0, 0.3)
	t.lay('#5d564b', patch * 0.70)
	ruined_cloth(t, down)


@laid_over('wood')
@stuff
def tarred(t, colour='#544a40', along='x', tar=0.6, rust=0.6):
	"""Wreck timber: tarred black once, grey where that has gone, rust run out of every nail"""
	wood(colour, along=along, worn=0.35)(t)
	pitch = span(t.clouds((0.5, 0.5, 0.5), 21, 4, 'at') + t.hollow * 0.3, 0.40, 0.62)
	t.lay(TAR, pitch * tar)
	t.lay('#4b4744', pitch * span(t.clouds(0.05, 22, 2), 0.62, 0.80) * tar * 0.6)
	grain = {'x': t.x, 'y': t.y, 'z': t.z}[along]
	across = {'x': t.y, 'y': t.x, 'z': t.x}[along]
	low, high = float(grain.min()), float(grain.max())
	far = np.minimum(np.abs(grain - low - 0.08), np.abs(grain - high + 0.08))
	nail = np.hypot(far, np.abs(across) - float(np.abs(across).max()) * 0.5)
	t.lay(RUST, np.exp(-(nail / 0.075) ** 2) * rust)
	t.lay('#2c1f1a', 1 - span(nail, 0.012, 0.020))
	drowned(t, much=0.7, rust=rust * 0.7, salt=0.8)
	t.worn('#9a9384', 0.65)


@laid_over('bone')
@stuff
def whale(t, colour='#8f8468', much=1.0):
	"""Whale bone gone yellow and brown, split along its length, green at its foot"""
	bone(colour, worn=0.4)(t)
	split = t.clouds((0.03, 0.03, 0.55), 31, 3)
	t.lay('#4a3f33', span(split, 0.60, 0.74) * 0.65)
	t.raise_(-0.008 * span(split, 0.58, 0.74))
	t.lay('#64573f', span(t.clouds(0.35, 32, 3), 0.48, 0.74) * 0.60)
	drowned(t, much=0.9, rust=0.35, salt=0.5)
	t.worn('#c8bea2', 0.6)


@laid_over('iron')
@stuff
def iron(t, colour='#4c4a49', rust=0.7):
	"""Black iron with the sea at it: rust in scabs, running"""
	metal(colour, rust=rust, worn=0.35)(t)
	scab = span(t.clouds(0.07, 25, 4), 0.50, 0.68)
	t.lay('#6b3b27', scab * rust * 0.8)
	t.lay('#94593a', scab * span(t.clouds(0.03, 26, 2), 0.56, 0.76) * rust * 0.6)
	t.raise_(0.006 * scab)
	t.metal *= 1 - scab * 0.8


@laid_over('iron')
@stuff
def bronze(t, colour='#66705c'):
	"""Bronze gone green, dark where hands still touch it"""
	metal(colour, dark='#2f4a42', worn=0.35)(t)
	green = span(t.clouds(0.12, 27, 4) + t.hollow * 0.3, 0.46, 0.66)
	t.lay('#5d8474', green * 0.75)
	t.lay('#94aa98', green * span(t.clouds(0.04, 28, 2), 0.58, 0.78) * 0.6)
	t.metal *= 1 - green * 0.8
	t.streaked('#48695c', 0.4, 0.05, 0.5, 29)


@laid_over('stone', 1.6, 1.6)
@stuff
def wet_stone(t, colour='#5d6261', second='#4f4b47'):
	"""Laid stones the sea stands in: dark, pitted, their edges pale, salt on them"""
	stone_paint(colour, second, moss='#46594a', worn=0.8, dirt='#2f3632')(t)
	drowned(t, much=0.7, rust=0.25, salt=0.8)


@laid_over('weave', 0.4, 0.4)
@stuff
def fishskin(t, colour='#655f50'):
	"""A split fish, dried: grey back, brown flesh, its ribs seen"""
	t.lay(colour)
	t.lay('#5b4a3c', span(t.clouds((0.06, 0.06, 0.18), 1, 3), 0.44, 0.7) * 0.75)
	bones, _ = t.bands(t.z, 0.055, 0.012, 0.02)
	t.lay('#8f8872', bones * (np.abs(t.x) > 0.012) * 0.6)
	t.lay('#3b3a37', np.exp(-(t.x / 0.012) ** 2) * 0.7)
	t.lay('#383a37', t.hollow * 0.6)


@laid_over('plaster', 0.8, 0.8)
@stuff
def salt(t, colour='#b9bbb0'):
	"""Salt in heaps, dirty as the floor it was swept from"""
	t.lay(colour)
	t.lay('#71726a', span(t.clouds(0.25, 1, 3, 'at'), 0.46, 0.72) * 0.7)
	t.lay('#c3c5ba', span(t.clouds(0.05, 2, 3, 'at'), 0.56, 0.76) * 0.6)
	t.raise_((t.clouds(0.05, 3, 2, 'at') - 0.5) * 0.02)
	t.lay('#3f433f', t.hollow * 0.6)


STONE = wet_stone()
TIMBER = tarred()
UPRIGHT = tarred(along='z')
BLEACHED = tarred('#787060', tar=0.12, rust=0.35)
WHALE = whale()
BRONZE = bronze()
IRON = iron()
NACRE = nacre()
REEF = reef()
ROPE = rope_paint('#6c6455')


@laid_over('bone', 0.9, 0.9)
@stuff
def glaze(t):
	"""The owner's shells: their colour in them still, under salt and slime"""
	t.lay('#747474')
	grown = np.sin((t.z + (t.clouds(0.3, 1, 3) - 0.5) * 0.3) / 0.09 * 2 * math.pi) * 0.5 + 0.5
	t.lay('#454545', span(1 - grown, 0.6, 1) * 0.6)
	t.lay('#424242', span(t.clouds(0.3, 2, 3), 0.48, 0.74) * 0.6)
	t.lay('#9a9a9a', span(t.clouds(0.16, 3, 3), 0.60, 0.8) * 0.4)
	t.raise_((grown - 0.5) * 0.012)
	t.lay('#4c4a40', span(t.clouds(0.2, 4, 4), 0.50, 0.64) * 0.85)
	t.lay('#3c4139', t.hollow * 0.5)
	t.worn('#a3a194', 0.5)


GLAZE = glaze(shine=True)


@stuff
def indoors(t, warm='#6f9a84', dark='#171d1d', much=0.26):
	"""What is seen through a gate: a drowned lamp low in the middle of a room, dark to its corners and its roof, beams across it"""
	low, high = t.at.min(0), t.at.max(0)
	span_ = np.maximum(high - low, 1e-3)
	across = np.hypot(*((t.at[:, :2] - (low[:2] + high[:2]) / 2) / span_[:2].max()).T) * 2
	up = (t.at[:, 2] - low[2]) / span_[2]
	near = np.exp(-((across / 0.62) ** 2 + ((up - 0.30) / 0.34) ** 2))
	near = np.clip(near * (0.8 + 0.4 * t.clouds(0.25, 3, 2)), 0, 1)
	near *= 1 - 0.6 * (np.abs(np.sin(up * 11)) < 0.13) * (up > 0.42)
	t.lay(dark)
	t.lay(warm, near * 0.85)
	t.lay('#b9d3bb', span(near, 0.72, 1.0) * 0.8)
	t.shine(warm, near * much)
	t.crisp[:] = 0.8


@laid_over('wood')
@stuff
def buckler(t):
	"""A shield of the owner's: boards painted round their boss, a pale wave round it, most of the paint gone"""
	share, way = t.z / max(float(t.z.max()), 1e-3), t.x / max(float(t.x.max()), 1e-3) * 2 * math.pi
	rib = np.abs(np.sin(way * 6))
	t.lay('#858585')
	t.lay('#4a4a4a', (1 - span(rib, 0.05, 0.4)) * 0.7)
	t.lay('#c4c4c4', (1 - span(np.abs(share - 0.56 - 0.05 * np.sin(way * 6)), 0.03, 0.05)) * 0.8)
	t.lay('#5b4c3f', span(t.clouds(0.14, 3, 4), 0.50, 0.66) * 0.85)
	t.lay('#352f2b', span(share, 0.86, 0.97) * 0.8)
	t.raise_(-0.02 * (1 - span(rib, 0.0, 0.5)))
	t.worn('#a59d8e', 0.5)
	t.crisp[:] = 0.8


# ---------------------------------------------------------------- what it grew

def whelk(size, high, turns=3.0, shrink=0.46, waist=0.86, throat=0.6, sides=16, steps=13, ribs=0, knob=0.12, flat=1.0):
	"""
	A coiled shell, its mouth open to the front at the right of its axis, its first coil on the ground. `size`: the radius of its
	mouth; `high`: how high its tip is; `shrink`: how big each coil is against the one before; `ribs`: knobs a turn on its shoulder
	"""
	# (from deep in its throat out to the lip, round it, and then up the coils: the way round, and how wide it is there)
	mouth = [(throat, 0.40), (throat * 0.7, 0.66), (throat * 0.3, 0.80), (-0.02, 0.90), (-0.10, 1.04), (-0.08, 1.16), (0.02, 1.17), (0.14, 1.06)]
	coils = [(a, 1.0) for a in np.linspace(0.32, turns * 2 * math.pi, int(turns * steps))]
	rows = np.array(mouth + coils)

	def place(u, v):
		row = np.rint(v * (len(rows) - 1)).astype(int)
		a, wide = rows[row, 0], rows[row, 1]
		scale = shrink ** (np.maximum(a, 0) / (2 * math.pi)) * size
		around = u * 2 * math.pi - math.pi / 2
		if ribs:
			shoulder = np.exp(-((around - 0.75) / 0.42) ** 2)
			wide = wide + knob * shoulder * np.maximum(np.cos(a * ribs), -0.3) * (a > 0.3)
		reach = scale * wide * np.cos(around) + scale * waist
		up = size * flat + (high - size * flat) * (1 - scale / size) + scale * wide * np.sin(around) * flat
		return np.stack([np.cos(a) * reach, np.sin(a) * reach, up], -1)
	return sheet(place, sides, len(rows) - 1, crease=70)


def fan(radius, ribs=9, deep=0.25, spread=78, across=None, down=6, thick=0.05, lip=0.0):
	"""Half of a scallop, standing on its hinge and bulging to the front by `deep` of its radius. `lip`: how far its rim curls over"""
	across = across or ribs * 3

	def place(u, v):
		a = np.radians((u - 0.5) * 2 * spread)
		q = 1 - v * 0.94
		wave = np.cos((u - 0.5) * 2 * math.pi * ribs)
		reach = radius * q * (1 + 0.05 * wave * q) * (0.86 + 0.14 * np.cos(a))
		swell = deep * radius * (np.sin(np.minimum(q * 1.12, 1) * math.pi * 0.92) * np.cos(a * 0.85) + 0.10 * wave * q) + lip * radius * np.maximum(q - 0.8,
			0) * 5
		return np.stack([np.sin(a) * reach, -swell, np.cos(a) * reach], -1)
	return sheet(place, across, down, thick, 55)


def auger(radius, high, turns=6.0, sides=16, taper=1.0, bulge=0.16, foot=1.0, tip=0.04):
	"""A tall pointed shell: coils that lie on one another up to a tip"""
	rows = int(turns * 5)
	profile = [(radius * ((1 - s) ** taper * (foot if s == 0 else 1) + tip * s), high * (1 - (1 - s) ** 1.12)) for s in np.linspace(0, 1, rows)]

	def coil(angle, share):
		step = (share * turns * (1.35 - 0.35 * share) - angle / (2 * math.pi)) % 1
		return 1 + bulge * (np.sin(step ** 0.7 * math.pi) - 0.45)
	return lathe(profile + [(0, high * 1.01)], sides, coil, crease=60)


def branching(foot, way, long, thick, forks=3, seed=0, spread=34, sides=6):
	"""Coral that grows from a place one way and forks as it goes"""
	random = np.random.RandomState(seed + 31)
	parts = []

	def grow(start, on, much, wide, left):
		on = unit(np.asarray(on, 'f8'))
		bend = unit(random.randn(3)) * 0.22
		middle = start + (on + bend * 0.6) * much * 0.5
		end = start + unit(on + bend * 0.5 + (0, 0, 0.15)) * much
		narrow = wide * (0.66 if left else 0.42)
		parts.append(tube([start, middle, end], [wide, wide * 0.8, narrow], sides, 3))
		if not left:
			parts.append(ball(narrow * 1.45, sides, 4).to(end))
			return
		for side in range(2 if random.rand() < 0.75 else 3):
			out = unit(on + unit(random.randn(3) * (1, 1, 0.5)) * math.tan(math.radians(spread)))
			grow(end - on * narrow * 0.4, out, much * random.uniform(0.62, 0.86), narrow * 0.92, left - 1)
	grow(np.asarray(foot, 'f8'), way, long, thick, forks)
	return together(parts)


def footing(wide, deep, high, seed=0, square=3.2, sides=30, slope=0.86):
	"""The bed of reef a building stands on: rounded, near enough as wide as its cells, its foot in the ground"""
	def corners(angle, share):
		c, s = np.abs(np.cos(angle)) / wide, np.abs(np.sin(angle)) / deep
		return (c ** square + s ** square) ** (-1 / square) * 2
	profile = [(0.5, -0.25), (0.5, 0.02), (0.485, high * 0.45), (0.46, high * 0.8), (0.5 * slope, high), (0.25, high * 1.02), (0, high * 1.03)]
	return lathe([(r / 2, z) for r, z in profile], sides, corners).roughened(min(0.09, high * 0.3), 0.55, seed, 3).creased(34)


def tusk(path, wide, sides=8, smooth=6):
	"""A whale's rib along a line: broad and flat at its foot, a point at its end"""
	return tube(path, [wide, wide * 1.05, wide * 0.85, wide * 0.6, wide * 0.18], sides, smooth, flat=0.6)


BARNACLE = lathe([(0.10, -0.02), (0.075, 0.07), (0.05, 0.10), (0.032, 0.095), (0.02, 0.04), (0, 0.035)], 7, crease=50)


def kelp(long, wide=0.11, seed=0):
	"""A leaf of kelp hanging from the origin"""
	def place(u, v):
		side = (u - 0.5) * wide * np.sin(np.clip(v * 3.0 + 0.25, 0, math.pi)) ** 0.6
		return np.stack([side, 0.03 * np.sin(v * 9 + seed * 2 + u * 2), -v * long], -1)
	return sheet(place, 2, 6, 0.015, 75)


def puddle(radius, z=0.0, sides=20, seed=0):
	"""The face of still water, a little uneven round its edge"""
	return lathe([(radius, 0), (radius * 0.72, 0.004), (radius * 0.4, 0.006), (0, 0.008)], sides, lambda a,
		s: 1 + 0.04 * np.sin(a * 3 + seed) + 0.03 * np.sin(a * 5 + seed * 2)).moved(z=z)


def banner(b, name, top, wide, long, turn=0.0, tail='torn', on='root', bar=True):
	"""A banner of the owner's with its bar, hanging from `top`; it waves"""
	x, y, z = top
	flag = b.hanging(name, top, (x, y, z - long), 4, on)
	b.put(cloth(wide, long, 10, 9, tail=tail, seed=len(b.parts)).turned(z=turn).to(top), pennant(wide, long), on=flag, team=True)
	if bar:
		b.put(tube([(-wide * 0.6, 0, 0), (wide * 0.6, 0, 0)], 0.035, 6, 0).turned(z=turn).moved(x, y, z + 0.02), BLEACHED, on=on)
		b.many(ball(0.055, 6, 4), BRONZE, [at(top) @ at(z=turn) @ at((side * wide * 0.6, 0, 0.02)) for side in (-1, 1)], on=on)


def lamp(b, name, place, size=0.16, on='root'):
	"""A pearl in brass claws that gives light, and its point"""
	x, y, z = place
	b.put(ball(size, 10, 7).to(place), pearl_light(much=0.8, size=size), on=on, fine=1.4)
	claw = tube([(size * 0.5, 0, -size * 1.1), (size * 1.12, 0, -size * 0.3), (size * 0.92, 0, size * 0.65)], [size * 0.18, size * 0.14, size * 0.04], 5, 3)
	b.many(claw, IRON, [at(place, z=a) for a in (20, 140, 260)], on=on)
	b.put(lathe([(size * 0.2, -size * 1.5), (size * 0.62, -size * 1.2), (size * 0.5, -size), (0, -size * 0.95)], 8).to(place), BRONZE, on=on)
	b.point(name, place, on=on)


def on_whelk(size, high, turns, around, shrink=0.46, waist=0.86, out=0.0):
	"""A place on a `whelk` of the same measures, `turns` up its coils and `around` them (degrees: 0 out, 90 up), and the way out of it there"""
	a, b = turns * 2 * math.pi, math.radians(around)
	scale = size * shrink ** turns
	way = np.array((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)))
	middle = np.array((math.cos(a) * scale * waist, math.sin(a) * scale * waist, size + (high - size) * (1 - scale / size)))
	return middle + way * (scale + out), way


def port(b, place, way, size=0.17, on='root'):
	"""A round window in brass, warm behind"""
	turn = lambda form: form.turned(x=90).aimed(way).to(place)
	b.put(turn(ring(size, size * 0.26, 12, 6)), IRON, on=on)
	b.put(turn(ball(size * 0.95, 10, 6, 0.99).scaled(1, 0.35, 1)), WINDOW, on=on, fine=1.3)


def clam(b, place, size, turn=0.0, gape=38.0, tint=None, upper='root', lean=0.0):
	"""A clam lying open to the front by `gape` degrees. `upper`: the joint its upper half is on"""
	tint = tint or CREAM
	x, y, z = place
	stand = lambda form: form.turned(x=lean).turned(z=turn).to(place)
	low = fan(size, 7, 0.34, 80, 21, 5, 0.05 * size).turned(x=88)
	high = fan(size, 7, 0.34, 80, 21, 5, 0.05 * size).mirrored('y').turned(x=90 - gape)
	b.put(stand(low.moved(z=0.02)), tint)
	b.put(stand(high.moved(z=0.03)), tint, on=upper)
	b.put(stand(fan(size * 0.94, 7, 0.27, 78, 21, 4, 0.02).turned(x=88).moved(z=0.05)), NACRE, fine=0.8)
	b.put(stand(fan(size * 0.94, 7, 0.27, 78, 21, 4, 0.02).mirrored('y').turned(x=90 - gape).moved(z=0.0)), NACRE, on=upper, fine=0.8)


def hull(long, wide, deep, sides=12, thick=0.06, sheer=0.22):
	"""A boat's skin the right way up, its keel along Y at the ground, its stem to the front: strakes of planks run along its x"""
	def place(u, v):
		s = (u - 0.5) * 2
		beam = np.maximum(1 - np.abs(s) ** 2.4, 0.0) ** 0.8 * wide / 2 + 0.02
		a = (v - 0.5) * math.pi * 1.04
		rise = deep * (1 + sheer * s ** 2)
		return np.stack([np.sin(a) * beam * (0.55 + 0.45 * np.abs(np.sin(a))), s * long / 2, rise * (1 - np.clip(np.cos(a), 0, 1) ** 0.8)], -1)
	return sheet(place, sides, 10, thick, 50)


def sail(corners, sag=0.25, across=8, down=6, thick=0.025):
	"""A cloth stretched between four corners (left and right at its head, right and left at its foot), hollow in the middle"""
	a, b_, c, d = (np.asarray(corner, 'f8') for corner in corners)

	def place(u, v):
		# (its foot in rags)
		torn = np.abs(np.sin(u * 11 + across)) * 0.10 + np.abs(np.sin(u * 27 + down)) * 0.06
		u_, v_ = u[..., None], (v * (1 - torn))[..., None]
		flat = (a * (1 - u_) + b_ * u_) * (1 - v_) + (d * (1 - u_) + c * u_) * v_
		pull = 1 - 0.10 * np.sin(v * math.pi)
		middle = (flat.reshape(-1, 3).mean(0))
		drop = sag * np.sin(u * math.pi) ** 0.8 * np.sin(v * math.pi) ** 0.8 + 0.03 * np.sin(u * 14) * v
		return middle + (flat - middle) * pull[..., None] - drop[..., None] * np.array((0, 0, 1))
	return sheet(place, across, down, thick, 75)


def post(foot, head, wide=0.08, seed=0):
	"""A round timber, not quite straight"""
	foot, head = np.asarray(foot, 'f8'), np.asarray(head, 'f8')
	bend = np.random.RandomState(seed + 4).randn(3) * 0.03 * np.linalg.norm(head - foot)
	return tube([foot, (foot + head) / 2 + bend, head], [wide * 1.1, wide, wide * 0.85], 8, 3)


def jetty(b, start, end, wide, seed=0):
	"""Planks laid from one place to another on two beams"""
	start, end = np.asarray(start, 'f8'), np.asarray(end, 'f8')
	way = end - start
	long = np.linalg.norm(way)
	angle = math.degrees(math.atan2(way[1], way[0]))
	tilt = -math.degrees(math.asin(way[2] / long))
	random = np.random.RandomState(seed)
	many = max(2, round(long / 0.24))
	boards = [plank(wide, 0.2, 0.06, i, 0.05) for i in range(3)]
	places = [at(start + way * (i + 0.5) / many, z=angle) @ at(y=tilt) @ at((0, random.uniform(-0.04, 0.04), 0),
		z=90 + random.uniform(-4, 4)) for i in range(many)]
	b.many(boards, TIMBER, places)
	for side in (-1, 1):
		across = np.array((-way[1], way[0], 0)) / long * side * wide * 0.36
		b.put(tube([start + across - (0, 0, 0.09), end + across - (0, 0, 0.09)], 0.06, 6, 0), TIMBER, fine=0.6)


CASK = lathe([(0.17, 0), (0.22, 0.2), (0.17, 0.42), (0.14, 0.42), (0.14, 0.38), (0, 0.38)], 12, crease=40)


def barnacled(b, form, many, seed=0, size=0.8, **where):
	b.many(BARNACLE, bone('#8d8a7c'), strewn(form, many * 2, seed, size * 0.55, **where), fine=0.8)


def corals(b, spots, seed=0):
	"""Trees of coral at (x, y, z, how tall)"""
	for i, (x, y, z, tall) in enumerate(spots):
		tree = branching((x, y, z - 0.1), (0.1 * math.cos(i * 2.4), 0.1 * math.sin(i * 2.4), 1), tall * 0.42, tall * 0.085, 2, seed + i)
		b.put(tree, coral(long=tall * 0.42))


def gibbet(b, name, top, size=1.0, drop=0.4):
	"""An iron cage on a chain, what is left of somebody in it. It swings with the cloths"""
	x, y, z = top
	high, wide = 0.78 * size, 0.20 * size
	swing = b.hanging(name, top, (x, y, z - drop - high), 1)
	b.put(chain([top, (x, y, z - drop)], 0.11, 0.020), IRON, on=swing)
	z -= drop
	bar = tube([(0.02, 0, 0), (wide * 0.8, 0, -0.10 * size), (wide * 1.05, 0, -high * 0.45), (wide * 0.9, 0, -high * 0.85), (wide * 0.3, 0, -high)], 0.018, 4, 3)
	b.many(bar, IRON, [at((x, y, z), z=a) for a in range(0, 360, 45)], on=swing, fine=0.7)
	b.put([ring(wide * r, 0.020, 14, 5, flat=1.6).turned(x=90).moved(x, y, z - high * h) for h, r in ((0.16, 0.92), (0.50, 1.07), (0.84, 0.92))], IRON, on=swing, fine=0.7)
	# (bones: a head against the bars, what is left of the rest on the floor)
	b.put(ball(0.085 * size, 9, 7, 1.15).moved(x + 0.05 * size, y - 0.08 * size, z - high * 0.62), WHALE, on=swing)
	limb = tube([(0, 0, 0), (0, 0.01, 0.05), (0.01, 0.02, 0.25), (0.01, 0.02, 0.30)], [0.030, 0.018, 0.016, 0.028], 5, 2).scaled(size)
	b.many(limb, WHALE, [at((x + dx * size, y + dy * size, z - high * 0.86), x=tip, y=lean) for dx, dy, tip, lean in
		((0.06, 0.02, 16, -12), (-0.07, -0.05, -10, 14), (-0.02, 0.06, 28, 30), (0.02, -0.08, 8, -34))], on=swing, fine=0.7)


FISH = cut_out([(-0.055, 0), (0, -0.03), (0.055, 0), (0.018, -0.08), (0.085, -0.20), (0.075, -0.34), (0, -0.46), (-0.075, -0.34), (-0.085, -0.20), (-0.018, -0.08)], 0.022)


def drying(b, start, end, many, seed=0, size=1.0):
	"""Split fish hung by the tail along a line"""
	random = np.random.RandomState(seed + 5)
	start, end = np.asarray(start, 'f8'), np.asarray(end, 'f8')
	angle = math.degrees(math.atan2(end[1] - start[1], end[0] - start[0]))
	spots = [start + (end - start) * (i + 0.5) / many for i in range(many)]
	b.many([FISH, FISH.bent(lambda p: p + np.stack([p[:, 0] * 0, 0.35 * p[:, 2] ** 2, p[:, 0] * 0], -1))], fishskin(),
		[at(spot, x=random.uniform(-9, 9), z=angle + random.uniform(-26, 26), size=size * random.uniform(0.85, 1.2)) for spot in spots])


def ringed(b, path, many):
	"""Drowned men's rings on a string"""
	line = curve(np.array(path, 'f8'), 8)
	b.put(rope(path, 0.014, 5), rope_paint('#6a5f4e'))
	step = np.linspace(0.08, 0.92, many) * (len(line) - 1)
	places = [at([np.interp(s, range(len(line)), line[:, k]) - (0.045 if k == 2 else 0) for k in range(3)], z=70 + i * 37 % 50) for i, s in enumerate(step)]
	b.many(ring(0.042, 0.011, 9, 4), BRONZE, places, fine=1.2)


def salted(b, spots):
	"""Heaps of salt at (x, y, z, how wide)"""
	heap = lathe([(1.0, -0.05), (0.80, 0.16), (0.42, 0.46), (0.12, 0.62), (0, 0.64)], 14, None, 2, crease=80).roughened(0.10, 0.5, 3)
	b.many(heap, salt(), [at((x, y, z), z=i * 70, size=wide) for i, (x, y, z, wide) in enumerate(spots)])


TEAL = shell('#6b7168', '#303a38', every=0.34, much=0.7)
CREAM = shell('#a09883', '#4c5450', every=0.62, much=0.7)
RUDDY = shell('#82705f', '#4a3932', every=0.4, much=0.7)
WINDOW = glass('#2a3c34', '#5a8272', 0.40)
BLOODY = water('#542b25', '#1e1211', '#6b4d43')
# (not glossy: a small pool in the sun was one white patch)
DARKWATER = water('#38534c', '#192827', '#5f776d')


# ---------------------------------------------------------------- the twelve

@building()
def bloodpool(b):
	"""The well that shells grow back at, red with rust and with what was given to it: a basin in a ring of stones, a cup of shell over it with a pearl of water turning above, and water running down"""
	bed = b.put(footing(2.1, 2.1, 0.22, 3), REEF, fine=0.8)
	basin = [stone(0.42, 0.30, 0.52, s, 0.07, 0.10) for s in range(4)]
	b.many(basin, STONE, round_(12, 0.80, 0.12, 15, jitter=0.25, seed=2))
	b.put(puddle(0.74, 0.46), BLOODY)
	b.put(lathe([(0.34, 0.2), (0.24, 0.5), (0.16, 0.8), (0.2, 1.05), (0.12, 1.12)], 10, lambda a, s: 1 + 0.16 * np.sin(a * 5 + s * 5), 3),
		coral(long=1.2))
	b.put(branching((0.1, 0.05, 0.5), (0.8, 0.5, 1), 0.36, 0.06, 1, 2), coral(long=0.4))
	b.put(branching((-0.1, 0.05, 0.6), (-0.9, 0.2, 1), 0.30, 0.055, 1, 5), coral(long=0.4))
	# the cup: petals of scallop leaning out, and the water that runs over between them
	petal = fan(0.62, 7, 0.22, 62, 14, 5, 0.04)
	b.many(petal, shell('#98917f', '#5b4d47', every=0.3, much=0.5), [at((0, 0, 1.02)) @ at(z=a) @ at(x=52) for a in (0, 72, 144, 216, 288)])
	b.put(puddle(0.30, 1.26, 14), BLOODY)
	stream = sheet(lambda u, v: np.stack([(u - .5) * (.16 + .08 * v), -.44 - .10 * np.sin(v * 1.5), 1.36 - .92 * v ** 1.5 + .08 * np.sin(v * 3)], -1), 3, 7,
		0.03, 75)
	b.many(stream, fall('#4d2c27', '#80655b'), [at(z=a) for a in (36, 108, 252)])
	b.joint('orb', (0, 0, 1.92))
	b.put(ball(0.30, 14, 10).moved(z=1.92), pearl_light(much=0.55, size=0.35), on='orb', fine=1.4)
	b.many(ball(0.07, 7, 5), pearl_light(size=0.07), round_(3, 0.50, 1.92, 10), on='orb')
	# the owner's: a scarf from each of two whale ribs that bend over the well
	for side in (-1, 1):
		b.put(tusk([(0.86 * side, 0.42, 0), (1.04 * side, 0.36, 0.9), (0.98 * side, 0.2, 1.9), (0.62 * side, 0.02, 2.55), (0.34 * side, -0.06, 2.66)], 0.13),
			WHALE)
		b.put(ring(0.115, 0.03, 10, 5, wide=1.15).turned(x=78).moved(1.03 * side, 0.27, 1.55), IRON)
		banner(b, 'flag%d' % (side + 2), (0.84 * side, 0.0, 2.32), 0.54, 1.2, side * 14)
	b.many(BARNACLE, bone('#8d8a7c'), strewn(bed, 26, 4, 0.8, low=0.02))
	b.many([boulder(0.44, 0.38, 0.4, s, detail=1) for s in (1, 2)], REEF,
		[at((0.95, 0.80, -0.02)), at((-0.9, 0.86, -0.02), z=70), at((-1.0, -0.8, -0.04), size=0.7)])
	b.point('light1', (0, 0, 1.95))
	b.point('water1', (0, 0, 0.55))
	b.point('smoke1', (0, 0, 1.2))
	b.point('fire1', (0.3, -0.2, 1.1))

	def idle(t):
		poses = {'orb': dict(turn=(0, 0, 120 * t), move=(0, 0, 0.07 * wave(t)), grow=1 + 0.04 * wave(t, 2, 0.2))}
		return {**poses, **b.waving(t)}
	b.clip('Idle_A', 3, idle)


@building()
def saltinghouse(b):
	"""Where the food is: great oysters in a heap, the biggest open in front, breathing; over them racks of split fish, before them salt"""
	bed = b.put(footing(2.1, 2.1, 0.2, 7), REEF, fine=0.8)
	b.joint('lid', (-0.12, -0.02, 0.52))
	clam(b, (-0.12, -0.02, 0.50), 0.86, 8, 52, TEAL, 'lid', lean=-6)
	clam(b, (0.42, 0.52, 1.02), 0.66, -28, 30, RUDDY, lean=-10)
	b.joint('lid2', (-0.50, 0.62, 0.98))
	clam(b, (-0.50, 0.62, 0.96), 0.56, 34, 34, CREAM, 'lid2', lean=-10)
	# the closed ones under and between them
	lens = lathe([(0, 0), (0.30, 0.07), (0.40, 0.16), (0.30, 0.25), (0, 0.32)], 14, lambda a, s: 1 + 0.05 * np.sin(a * 9), 2)
	heap = [at((0.55, -0.42, 0.18), x=8, z=30), at((-0.68, -0.30, 0.20), y=14), at((0.70, 0.18, 0.26), y=-12, z=80), at((0.05, 0.42, 0.42), size=1.3),
		at((-0.45, 0.45, 0.45), z=60, size=1.2),
		at((0.48, 0.50, 0.55), z=200, size=1.25), at((0.50, 0.50, 0.84), x=5, size=1.05), at((-0.48, 0.60, 0.74), y=6, z=90),
		at((0.05, 0.05, 0.25), size=1.2), at((0.62, -0.10, 0.48), y=-20, size=0.8)]
	b.many([lens, lens.turned(z=70).roughened(0.03, 0.2, 2)], CREAM, heap)
	b.many(lens, RUDDY, [at((0.18, -0.80, 0.16), z=110, size=0.62), at((-0.86, 0.12, 0.2), z=20, size=0.7), at((0.86, 0.72, 0.18), size=0.8)])
	# salt in heaps, a cask of it, weed
	salted(b, ((0.62, -0.74, 0.16, 0.36), (0.20, -0.92, 0.14, 0.20), (-0.80, -0.66, 0.15, 0.22)))
	b.put(CASK.moved(-0.52, -0.88, 0.18), tarred('#564a3e', along='z', tar=0.35))
	b.put([ring(0.205, 0.022, 12, 4).turned(x=90).moved(-0.52, -0.88, z) for z in (0.28, 0.48)], IRON)
	b.many([kelp(0.7, 0.13, s) for s in range(2)], weed(), [at((0.86, 0.45, 1.05), z=60), at((0.72, 0.18, 0.92), z=80), at((-0.95, 0.52, 1.0), z=-60),
		at((-0.25, 0.98, 1.05), z=170)])
	# the racks: poles, two spars, fish by the tail; the owner's flag
	poles = [((-0.88, 0.80, 0), (-0.94, 0.82, 3.05)), ((0.90, 0.84, 0), (0.88, 0.80, 2.90))]
	for i, (foot, head) in enumerate(poles):
		b.put(post(foot, head, 0.075, i), TIMBER)
		b.put(rope([(head[0] + math.cos(a) * 0.09, head[1] + math.sin(a) * 0.09, head[2] - 0.35 - a * 0.012) for a in np.linspace(0, 12.6, 14)], 0.03, 5, 2),
			ROPE)
	for k, (z, y) in enumerate(((2.86, 0.74), (2.30, 0.70))):
		b.put(tube([(-1.02, y, z), (0, y, z - 0.05), (1.0, y, z - 0.06)], [0.040, 0.036, 0.034], 6, 3), BLEACHED)
		drying(b, (-0.82, y, z - 0.04), (0.84, y, z - 0.08), 11 - k * 2, k)
	b.put(tube([(-0.94, 0.86, 2.24), (-0.94, 0.08, 2.32)], 0.035, 6, 0), BLEACHED)
	banner(b, 'flag', (-0.94, 0.42, 2.28), 0.62, 1.15, 90 - 180, bar=False)
	banner(b, 'front', (0.86, 0.62, 1.90), 0.46, 1.05, 0)
	barnacled(b, bed, 22, 3, 0.75, low=0.02)
	b.point('light1', (-0.12, -0.6, 0.75))
	b.point('water1', (0, -0.2, 0.7))
	b.point('smoke1', (0.3, 0.4, 1.4))
	b.point('fire1', (-0.4, 0.1, 1.3))

	def idle(t):
		breath, other = max(0, wave(t, 1)) ** 2, max(0, wave(t, 1, 0.4)) ** 2
		return {'lid': dict(turn=(16 * breath, 0, 0)), 'lid2': dict(turn=(14 * other, 0, 0)), **b.waving(t)}
	b.clip('Idle_A', 3, idle)


@building()
def gibbetlight(b):
	"""The tower: a horn of shell on a neck of twisted coral, which spits water. Under it hang two who did not pay"""
	bed = b.put(footing(2.1, 2.1, 0.28, 11), REEF, fine=0.7)
	b.many([stone(0.46, 0.34, 0.44, s, 0.07, 0.1) for s in range(4)], STONE, round_(11, 0.76, 0.16, 8, jitter=0.25, seed=5))
	b.put(puddle(0.70, 0.42), DARKWATER)
	# the neck: strands of coral wound round one another
	twist = lambda a, s: 0.80 + 0.36 * np.abs(np.sin(a * 1.5 + s * 11)) ** 0.7
	neck = lathe([(0.60, 0.1), (0.42, 0.6), (0.32, 1.4), (0.27, 2.4), (0.30, 3.2), (0.42, 3.7)], 24, twist, 5, crease=50)
	b.put(neck, coral(long=6.0), fine=1.2)
	for i, (z, a) in enumerate(((1.0, 40), (1.5, 200), (2.1, 310), (2.6, 120))):
		way = (math.cos(math.radians(a)), math.sin(math.radians(a)), 0.7)
		b.put(branching((way[0] * 0.24, way[1] * 0.24, z), way, 0.34, 0.07, 1, 40 + i), coral(long=0.34), fine=0.8)
	# the horn: a conch from its tip at the back to its mouth at the front
	b.joint('horn', (0, 0, 3.75))
	path = [(0.0, 0.95, 5.15), (0.0, 0.72, 4.75), (0, 0.32, 4.36), (0, -0.12, 4.34), (0, -0.56, 4.66), (0, -0.86, 5.05)]
	ridged = lambda a, s: 1 + 0.07 * np.sin(s * 34) * (s < 0.85) + 0.05 * np.cos(a * 5)
	b.put(tube(path, [0.05, 0.24, 0.40, 0.46, 0.46, 0.62], 16, 5, form=ridged, crease=60), CREAM, on='horn', fine=1.3)
	lip = lathe([(0.50, -0.05), (0.70, 0.03), (0.74, 0.12), (0.64, 0.12), (0.46, -0.02), (0.30, -0.16)], 18, lambda a, s: 1 + 0.05 * np.cos(a * 9), 2,
		crease=70)
	b.put(lip.aimed((0, -0.62, 0.78)).to((0, -0.88, 5.08)), shell('#8d8473', '#54443f', every=0.3), on='horn')
	b.put(puddle(0.52, 0, 14).aimed((0, -0.62, 0.78)).to((0, -0.87, 5.07)), glow('#2c4a43', '#6f9c88', 0.20, 0.2), on='horn')
	spine = lathe([(0.10, -0.05), (0.07, 0.14), (0, 0.42)], 7, crease=60)
	b.many(spine, WHALE, [at((0, 0.80, 4.92), x=-65, size=0.8), at((0, 0.42, 4.82), x=-28), at((0, 0.02, 4.84), x=-4, size=1.1), at((0, -0.34, 5.02), x=26)],
		on='horn')
	# the collar it sits in, of fans, in the owner's glaze
	b.many(fan(0.66, 7, 0.20, 58, 14, 4, 0.045), GLAZE, [at((0, 0, 3.42)) @ at(z=a) @ at(x=44) for a in range(0, 360, 60)], team=True)
	b.put(ring(0.36, 0.07, 16, 6).turned(x=90).moved(z=3.36), IRON)
	b.put(ring(0.33, 0.055, 16, 6).turned(x=90).moved(z=1.86), IRON)
	for side in (-1, 1):
		banner(b, 'flag%d' % (side + 2), (0.46 * side, -0.36, 3.12), 0.50, 1.35, side * 34, 'point')
		b.put(tusk([(0.80 * side, -0.34, 0.1), (0.96 * side, -0.42, 0.9), (0.72 * side, -0.34, 1.7), (0.40 * side, -0.2, 2.2)], 0.12), WHALE)
	for side in (-1, 1):
		b.put(tube([(0.10 * side, 0.12, 2.98), (0.60 * side, 0.16, 3.20), (1.04 * side, 0.18, 3.10)], [0.050, 0.040, 0.030], 6, 4), IRON)
		gibbet(b, 'cage%d' % (side + 2), (1.0 * side, 0.18, 3.08), 1.05, 0.30 + 0.12 * side)
	b.many([kelp(0.9, 0.12, s) for s in range(2)], weed(), [at((0.30, 0.20, 3.2), z=120), at((-0.32, 0.12, 3.25), z=240), at((0.1, 0.34, 3.3), z=170),
		at((0.27, -0.12, 1.8), z=60)])
	barnacled(b, bed, 20, 9, 0.8, low=0.02)
	barnacled(b, neck, 14, 6, 0.6, low=0.5, high=1.6)
	b.many(boulder(0.5, 0.42, 0.5, 4, detail=1), REEF, [at((0.92, 0.72, -0.03)), at((-0.88, 0.80, -0.03), z=120, size=0.8),
		at((-0.9, -0.82, -0.04), z=40, size=0.6)])
	b.point('launch', (0, -1.05, 5.3), on='horn')
	b.point('light1', (0, -1.0, 5.3), on='horn')
	b.point('water1', (0, 0, 0.55))
	b.point('spout1', (0, -0.92, 5.14), on='horn')
	b.point('smoke1', (0, 0.2, 3.9))
	b.point('fire1', (0.2, -0.3, 3.5))
	b.clip('Idle_A', 3, lambda t: {'horn': dict(turn=(2.2 * wave(t), 0, 7 * wave(t, 1, 0.2)), grow=1 + 0.012 * wave(t, 2)), **b.waving(t)})
	strike = lambda t: math.sin(min(t / 0.25, 1) * math.pi / 2) * (1 - t) ** 1.5 if t > 0 else 0.0
	b.clip('Attack', 0.8, lambda t: {'horn': dict(turn=(-12 * strike(t), 0, 0), grow=(1 + 0.12 * strike(t), 1 - 0.06 * strike(t), 1 + 0.12 * strike(t)))}, 20)


@building()
def kingsgrave(b):
	"""Where heroes come up out of the sea: a great shell standing open behind a pearl, on steps the water runs down"""
	bed = b.put(footing(3.1, 3.1, 0.25, 13), REEF, fine=0.7)
	for i, (radius, z, many) in enumerate(((1.36, 0.10, 17), (1.02, 0.42, 13))):
		wide = radius * 2 * math.pi / many * 1.02
		b.many([stone(wide, 0.42, 0.40, s + i * 4, 0.06, 0.07) for s in range(4)], STONE,
			[place for k, place in enumerate(round_(many, radius - 0.2, z, 270 + 180 / many))])
	b.put(lathe([(1.2, 0.2), (1.2, 0.49), (0, 0.49)], 24, crease=20), STONE, fine=0.7)
	b.put(lathe([(0.86, 0.5), (0.86, 0.80), (0.80, 0.84), (0.72, 0.80), (0.72, 0.70)], 24, crease=20), STONE)
	b.put(puddle(0.76, 0.75), DARKWATER)
	# the shell that stands, and the half that lies in the water
	great = lambda r, deep, thick: fan(r, 11, deep, 74, 44, 8, thick, 0.03).mirrored('y')
	b.put(great(2.35, 0.24, 0.09).turned(x=-9).moved(0, 0.42, 0.62), CREAM, fine=1.15)
	b.put(great(2.20, 0.20, 0.02).turned(x=-9).moved(0, 0.34, 0.66), NACRE)
	b.put(fan(1.0, 9, 0.2, 76, 18, 4, 0.05).turned(x=82).moved(0, 0.34, 0.78), CREAM)
	b.put(tube([(-0.42, 0.44, 0.72), (0, 0.50, 0.80), (0.42, 0.44, 0.72)], [0.10, 0.20, 0.10], 9, 4), BRONZE)
	b.joint('pearl', (0, -0.08, 1.52))
	b.put(ball(0.50, 18, 12).moved(0, -0.08, 1.52), pearl_light('#5f9180', LIT, 0.26, 0.5), on='pearl', fine=1.4)
	hand = tube([(0.40, 0, -0.35), (0.62, 0, 0.1), (0.60, 0, 0.55), (0.42, 0, 0.86)], [0.10, 0.09, 0.06, 0.02], 7, 4)
	b.many(hand, coral(long=1.2), [at((0, -0.08, 1.02), z=a) for a in (15, 95, 165, 235, 305)])
	b.put(chain([(-0.92, -0.50, 3.02), (0, -0.56, 2.62), (0.92, -0.50, 3.02)], 0.20, 0.034, 6, 4), IRON)
	ringed(b, [(-1.30, -0.30, 2.62), (0, -0.62, 2.20), (1.30, -0.30, 2.62)], 17)
	# water over the steps, and the owner's cloth beside it
	def down(x, wide, lift):
		"""Something that lies over the steps from the basin to the ground, `x` to the side"""
		share = (0, 0.12, 0.30, 0.36, 0.48, 0.66, 0.72, 0.84, 1)
		radius = (0.74, 0.86, 1.05, 1.11, 1.12, 1.40, 1.46, 1.47, 1.72)
		height = (0.88, 0.87, 0.85, 0.78, 0.55, 0.53, 0.46, 0.27, 0.24)

		def place(u, v):
			across = x + (u - 0.5) * wide
			return np.stack([across, -np.sqrt(np.maximum(np.interp(v, share, radius) ** 2 - across ** 2, 0.09)),
				np.interp(v, share, height) + lift + 0.01 * np.sin(u * 9)], -1)
		return sheet(place, 4, 25, 0.03, 75)
	b.put(down(0, 0.46, 0.02), fall())
	for side in (-1, 1):
		b.put(down(0.56 * side, 0.42, 0.03), pennant(0.42, 1.5, 0.8), team=True)
		b.put(tusk([(1.16 * side, 0.55, 0.15), (1.52 * side, 0.36, 1.2), (1.46 * side, -0.1, 2.3), (1.12 * side, -0.42, 2.95), (0.90 * side, -0.5, 3.05)],
			0.17), WHALE)
		b.put(ring(0.155, 0.04, 12, 6, wide=1.15).turned(x=72).moved(1.50 * side, 0.27, 1.45), IRON)
		b.put(ring(0.13, 0.035, 12, 6, wide=1.15).turned(x=64).moved(1.44 * side, -0.14, 2.35), IRON)
		banner(b, 'flag%d' % (side + 2), (1.18 * side, -0.36, 2.72), 0.62, 1.5, side * 12)
		lamp(b, 'light%d' % (side + 3), (1.10 * side, -1.02, 0.98), 0.12)
		b.put(lathe([(0.17, 0.4), (0.11, 0.6), (0.09, 0.8), (0.13, 0.86)], 9).moved(1.10 * side, -1.02, -0.02), WHALE)
	corals(b, ((1.24, 0.90, 0.25, 1.15), (-1.28, 0.95, 0.25, 0.95), (1.30, -0.35, 0.2, 0.55), (-1.34, -0.30, 0.2, 0.6)), seed=60)
	barnacled(b, bed, 30, 5, 0.85, low=0.02)
	b.point('light1', (0, -0.08, 1.55))
	b.point('water1', (0, -0.1, 0.8))
	b.point('water2', (0, -1.5, 0.2))
	b.point('smoke1', (-0.6, 0.4, 2.2))
	b.point('fire1', (0.7, 0.2, 1.6))
	b.point('fire2', (-0.9, -0.3, 0.9))
	b.point('rally', (0, -1.9, 0))
	b.clip('Idle_A', 3, lambda t: {'pearl': dict(turn=(0, 0, 25 * wave(t)), move=(0, 0, 0.06 * wave(t)), grow=1 + 0.025 * wave(t, 2)), **b.waving(t)})
	b.clip('Work', 3, lambda t: {'pearl': dict(turn=(0, 0, 360 * t), move=(0, 0, 0.18 + 0.10 * wave(t, 2)), grow=1.08 + 0.08 * wave(t, 3)), **b.waving(t, 14)})


def great_shell(b, tier):
	"""The shell the Brinehold's court lives in, a storey higher each tier: its mouth is the gate. Gives where things on it are: (turns, around) → place, way"""
	size, high = 1.22, (4.55, 5.65, 6.8)[tier - 1]
	x, y, z = -0.42, 0.16, 0.30
	body = whelk(size, high, 3.2, 0.50, 0.84, 0.62, 18, 14, 7, 0.13).moved(x, y, z)
	b.put(body, shell('#83837a', '#343d3a', every=0.95, much=0.9, mouth=2.0, rust=0.6), fine=1.1)

	def spot(turns, around, out=0.0):
		place, way = on_whelk(size, high, turns, around, 0.50, 0.84, out)
		return place + (x, y, z), way
	# horns along its shoulder, smaller as it winds up
	horn = lathe([(0.17, -0.08), (0.13, 0.12), (0.07, 0.34), (0, 0.58)], 8, lambda a, s: 1 + 0.06 * np.cos(a * 4), 2, crease=60)
	places = []
	for i in range(1, 15):
		turns = i / 7
		place, way = spot(turns, 40, -0.04)
		places.append(Matrix.LocRotScale(Vector(place), Vector(way + (0, 0, 0.35)).to_track_quat('Z', 'Y'), Vector((1, 1, 1)) * 0.98 * 0.62 ** turns))
	b.many(horn, shell('#a29a86', '#55473f', every=0.3), places)
	for turns, around, wide in ((0.30, 18, 0.17), (0.60, 22, 0.16), (0.86, 30, 0.17), (0.93, 28, 0.13), (1.42, 12, 0.13), (1.75, 14, 0.12), (1.95, 14, 0.12)):
		port(b, *spot(turns, around, -0.02), wide)
	# mended with what there was, and moored, so that it does not leave: boards over its cracks, a chain laid up round it
	for i, (turns, around) in enumerate(((0.44, 34), (0.70, 12), (1.28, 30), (0.97, 52), (1.84, 28))):
		place, way = spot(turns, around, -0.05)
		lies = Matrix.Translation(Vector(place)) @ Vector(way).to_track_quat('Z', 'Y').to_matrix().to_4x4() @ at(z=i * 67)
		size_ = 0.72 ** turns
		b.many([plank(0.56, 0.17, 0.05, s + i, 0.08) for s in range(3)], TIMBER,
			[lies @ at((0.05 * (k % 2), (k - 1) * 0.19, 0.01 * k), z=(k - 1) * 7, size=size_) for k in range(3)])
		b.many(plank(0.56, 0.08, 0.04, 9), IRON, [lies @ at((side * 0.17 * size_, 0, 0.05), z=90, size=size_) for side in (-1, 1)], fine=0.8)
	b.put(chain([spot(t, 62, 0.05)[0] for t in np.linspace(0.36, 1.22, 12)], 0.26, 0.044, 3, 4), IRON)
	b.put(chain([spot(t, -8, 0.05)[0] for t in np.linspace(0.46, 0.74, 6)] + [np.array((-1.85, -0.55, 0.25))], 0.26, 0.044, 3, 4), IRON)
	# the gate: in its throat a wall of light, before it posts and a door of wreck timber standing open
	gx, gy = x + size * 0.84, y
	b.put(ball(size * 0.70, 16, 10).scaled(1, 0.10, 1).moved(gx, gy + 0.36, z + size), indoors(), fine=0.8)
	board = [plank(1.75, 0.24, 0.07, s, 0.05).turned(y=90) for s in range(3)]
	b.many(board, TIMBER, [at((gx - 0.86, gy - 0.30, z + 1.02), z=62) @ at((i * 0.24 - 0.24, 0, 0)) for i in range(3)])
	b.put([tube([(0, 0, 0), (0.7, 0, 0)], 0.035, 5, 0).turned(z=62).moved(gx - 1.0, gy - 0.60, z + h) for h in (0.55, 1.45)], BRONZE)
	b.point('door', (gx, gy - 0.6, z + 0.4))
	return spot, (gx, gy, z + size)


def court(b, tier):
	"""What stands round the great shell in every tier: the reef, a pool, a wreck, the porch"""
	bed = b.put(footing(4.15, 4.15, 0.34, 17, 3.6, 36, 0.9), REEF, fine=0.7)
	spot, (gx, gy, gz) = great_shell(b, tier)
	# steps and a jetty up to the gate
	b.many([stone(0.72, 0.36, 0.20, s, 0.05, 0.1) for s in range(3)], STONE,
		[at((gx - 0.38, -1.32, 0.24)), at((gx + 0.36, -1.32, 0.24)), at((gx - 0.40, -1.66, 0.10)), at((gx + 0.34, -1.66, 0.10), size=1.05)])
	jetty(b, (gx, -1.18, 0.50), (gx, -0.35, 0.56), 1.5, 3)
	# the porch: two whale ribs over it, and the owner's sail
	for side in (-1, 1):
		b.put(tusk([(gx + 1.02 * side, -1.34, 0.1), (gx + 1.24 * side, -1.42, 1.1), (gx + 1.06 * side, -1.36, 2.1), (gx + 0.5 * side, -1.20, 2.85),
			(gx + 0.1 * side, -1.10, 3.02)], 0.17, 9), WHALE)
		b.put(ring(0.165, 0.045, 12, 6, wide=1.1).turned(x=84).moved(gx + 1.17 * side, -1.41, 1.45), IRON)
	b.put(ball(0.19, 10, 7).moved(gx, -1.12, 3.04), BRONZE)
	b.put(sail([(gx - 0.95, 0.05, 2.62), (gx + 0.98, 0.0, 2.50), (gx + 1.10, -1.66, 1.98), (gx - 1.08, -1.66, 2.02)], 0.24, 10, 8),
		canvas(stripes=0.34), team=True)
	ringed(b, [(gx - 1.02, -1.42, 2.12), (gx, -1.52, 1.86), (gx + 1.02, -1.42, 2.12)], 13)
	drying(b, (-1.92, 0.30, 1.72), (-0.98, 0.10, 1.72), 6, 3, 0.9)
	b.put(tube([(-2.0, 0.32, 1.74), (-0.90, 0.08, 1.74)], 0.03, 6, 0), BLEACHED)
	b.put(post((-1.98, 0.32, 0.1), (-2.0, 0.32, 1.84), 0.055, 7), TIMBER)
	for side, foot in ((-1, (gx - 1.42, -1.86, 0.05)), (1, (gx + 1.22, -1.88, 0.05))):
		b.put(rope([(gx + 1.09 * side, -1.66, 2.0), foot], 0.028, 5, 0), ROPE)
	# a pool on the left with stones round it, fed by a spring under the shell
	px, py = -1.22, -1.22
	b.many([boulder(0.46, 0.36, 0.42, s, detail=1) for s in range(3)], REEF,
		[at((px, py, 0.26)) @ place for place in round_(9, 0.62, 0, 200, 250, jitter=0.3, seed=3)])
	b.put(puddle(0.62, 0.40, 20, 2).moved(px, py), DARKWATER)
	clam(b, (px + 0.10, py + 0.40, 0.46), 0.40, 12, 40, RUDDY, lean=-6)
	# half a wreck for a store on the left at the back, its keel up
	wreck = hull(2.3, 1.25, 0.95).turned(y=180).turned(z=-28).moved(-1.36, 0.95, 1.55)
	b.put(wreck, tarred('#4d443b'), fine=0.9)
	rib = tube([(-0.60, 0, 0), (-0.52, 0, 0.62), (0, 0, 0.98), (0.52, 0, 0.62), (0.60, 0, 0)], 0.055, 5, 4)
	b.many(rib, BLEACHED, [at((-1.36, 0.95, 0.58), z=-28) @ at((0, o, 0), size=(1.02 - abs(o) * 0.24, 1, 1.02 - abs(o) * 0.12)) for o in (-0.72, -0.24, 0.24,
		0.72)])
	b.many([stone(0.4, 0.3, 0.36, s) for s in range(3)], STONE,
		[at((-1.36, 0.95, 0.26), z=-28) @ at((sx, o, 0), z=90) for sx in (-0.52, 0.52) for o in (-0.8, -0.4, 0, 0.4, 0.8)])
	# barrels, a net with floats, an anchor of brass by the gate
	b.many(CASK, tarred('#564a3e', along='z', tar=0.35), [at((-0.30, -1.50, 0.32)), at((1.62, -0.78, 0.30), z=40, size=1.1), at((1.72, -0.34, 0.30), z=80)])
	b.many(ring(0.205, 0.022, 12, 4).turned(x=90), IRON, [at((-0.30, -1.50, 0.42)), at((-0.30, -1.50, 0.62)), at((1.62, -0.78, 0.41), size=1.1),
		at((1.62, -0.78, 0.63), size=1.1), at((1.72, -0.34, 0.40)), at((1.72, -0.34, 0.60))])
	b.many([kelp(0.9, 0.14, s) for s in range(3)], weed(), [at(spot(t, 6, 0.05)[0], z=t * 360 + 90) for t in (0.42, 0.52, 0.63, 0.74)])
	corals(b, ((1.55, 1.42, 0.3, 1.7), (0.95, 1.76, 0.3, 1.1), (-1.86, -0.22, 0.25, 0.9), (1.86, 0.55, 0.25, 0.8)), seed=80)
	corals(b, ((1.85, 1.0, 0.3, 1.0), (-0.45, 1.85, 0.3, 1.0)), 90)
	b.many([boulder(0.62, 0.5, 0.6, s, detail=1) for s in (7, 8)], REEF,
		[at((1.8, 1.75, 0.0)), at((-1.85, 1.8, 0.0), z=80), at((-1.92, -1.8, -0.05), z=30, size=0.7), at((1.9, -1.55, 0.0), z=200, size=0.7)])
	barnacled(b, bed, (40, 26, 14)[tier - 1], 6, 0.95, low=0.02)
	# the lamp: a mast of whale bone with a pearl hanging from it, and the owner's flag from its spar
	b.put(tube([(1.45, 0.62, 0.2), (1.62, 0.66, 1.6), (1.62, 0.60, 3.0), (1.36, 0.30, 3.9), (1.02, 0.0, 3.98)], [0.13, 0.11, 0.09, 0.07, 0.04], 9, 6), WHALE)
	b.joint('lamp', (1.02, 0.0, 3.94))
	b.put(chain([(1.02, 0, 3.96), (1.02, 0, 3.62)], 0.12, 0.022), IRON, on='lamp')
	lamp(b, 'light1', (1.02, 0.0, 3.40), 0.17, 'lamp')
	b.point('light2', (gx, -0.6, 1.4))
	b.point('water1', (px, py, 0.5))
	b.point('rally', (gx, -2.6, 0))
	b.point('smoke1', (-0.9, 0.3, 2.6))
	b.point('smoke2', (gx, -0.9, 2.5))
	b.point('fire1', (gx - 0.6, -0.9, 2.4))
	b.point('fire2', (-1.5, 0.9, 1.7))
	return spot, (gx, gy, gz)


def crowned(b, place, size, pearl=True):
	"""A fan on each side of a tip, a pearl between them"""
	x, y, z = place
	b.many(fan(0.62 * size, 7, 0.22, 60, 14, 4, 0.045), RUDDY, [at(place) @ at(z=a) @ at(x=24) for a in (0, 120, 240)])
	if pearl:
		lamp(b, 'lightTop', (x, y, z + 0.52 * size), 0.24 * size)


def tower(b, foot, radius, high, seed=0):
	"""A pointed shell on a drum of stones, a window up it and a banner on it"""
	x, y, z = foot
	b.many([stone(0.40, 0.30, 0.44, s, 0.06, 0.1) for s in range(3)], STONE,
		[at(foot) @ place for row in range(2) for place in round_(7, radius * 0.86, 0.40 * row - 0.05, 25 * row, jitter=0.15, seed=row)])
	spire = auger(radius, high, 5, 12, 0.86, 0.17).moved(x, y, z + 0.66)
	b.put(spire, shell('#7d7f77', '#3f403c', every=0.9, much=0.7))
	port(b, (x + radius * 0.10, y - radius * 0.86, z + 1.18), (0.1, -1, 0.12), 0.13)
	b.put(ball(0.09, 8, 6).moved(x, y, z + 0.70 + high), BRONZE)


def lives(b, more=lambda t, much: {}):
	"""A hall's clips: its lamp swings and its cloths wave, more of both while it trains. `more(t, how much)`: what else moves"""
	def at_rest(t):
		return {'lamp': dict(turn=(5 * wave(t), 4 * wave(t, 1, 0.3), 0)), **more(t, 1), **b.waving(t)}

	def at_work(t):
		return {'lamp': dict(turn=(11 * wave(t, 2), 8 * wave(t, 1, 0.3), 0), grow=1 + 0.10 * wave(t, 3)), **more(t, 2), **b.waving(t, 14)}
	b.clip('Idle_A', 3, at_rest)
	b.clip('Work', 3, at_work, 60)


@building(size=2048)
def tidehold(b):
	"""The first hall: a great shell washed up on the reef, its mouth the gate; a wreck beside it, a pool, one lamp"""
	spot, gate = court(b, 1)
	top, _ = spot(3.0, 90)
	b.put(tube([top - (0, 0, 0.35), top + (0, 0, 0.62)], 0.04, 6, 0), BRONZE)
	b.put(tube([top + (0, 0, 0.55), top + (0.92, -0.22, 0.55)], 0.03, 6, 0), BLEACHED)
	banner(b, 'flag', tuple(top + (0.50, -0.14, 0.52)), 0.80, 1.15, -13, bar=False)
	lives(b)


@building(size=2048)
def brinekeep(b):
	"""The second: the shell a storey higher in a sea-wall of stone, a pointed tower at each side of the gate, fans round its crown"""
	spot, gate = court(b, 2)
	gx = gate[0]
	keep_wall(b)
	tower(b, (-0.62, -1.42, 0.3), 0.46, 2.7, 1)
	tower(b, (1.70, -1.46, 0.3), 0.42, 2.3, 2)
	tower(b, (-1.62, 1.55, 0.3), 0.50, 3.4, 3)
	top, _ = spot(2.7, 90)
	crowned(b, tuple(top + (0, 0, -0.30)), 0.95)
	banner(b, 'left', (-0.62, -1.96, 2.45), 0.62, 1.35, 0)
	banner(b, 'right', (1.70, -1.96, 2.25), 0.56, 1.2, 0)
	second_sail(b, spot)
	hung(b, 3.0)
	lives(b)


def keep_wall(b):
	"""The wall of the second tier: worked stones in two rows round the back and the sides, capped"""
	random = np.random.RandomState(8)
	places, caps = [], []
	line = curve(np.array([(2.02, -0.95), (2.04, 0.2), (1.98, 1.35), (1.45, 1.95), (0.2, 2.02), (-0.95, 2.02)], 'f8'), 6)
	step = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
	for row in range(2):
		for i, along in enumerate(np.arange(0.2 + row * 0.22, step[-1], 0.46)):
			x, y = (np.interp(along, step, line[:, k]) for k in (0, 1))
			ahead = [np.interp(min(along + 0.05, step[-1]), step, line[:, k]) - np.interp(along - 0.05, step, line[:, k]) for k in (0, 1)]
			turn = math.degrees(math.atan2(ahead[1], ahead[0]))
			places.append(at((x, y, 0.14 + row * 0.44), z=turn + random.uniform(-4, 4)))
			if row and i % 2 == 0:
				caps.append(at((x, y, 1.0), z=turn + random.uniform(-6, 6)))
	b.many([stone(0.48, 0.34, 0.46, s, 0.06, 0.1) for s in range(4)], STONE, places)
	b.many([stone(0.36, 0.38, 0.30, s + 5, 0.06, 0.1) for s in range(2)], STONE, caps)


def hung(b, high):
	"""Two cages on arms from the tower behind, `high` up, where the whole harbour sees them"""
	for i, (x, y) in enumerate(((-0.62, -0.30), (0.46, -0.52))):
		b.put(tube([(-1.62, 1.55, high), (-1.62 + x * 0.6, 1.55 + y * 0.6, high + 0.16), (-1.62 + x, 1.55 + y, high + 0.10)], [0.055, 0.045, 0.030], 6, 4), IRON)
		gibbet(b, 'cage%d' % i, (-1.62 + x, 1.55 + y, high + 0.08), 1.0, 0.24 + 0.22 * i)


def second_sail(b, spot):
	"""The owner's cloth over the yard behind, seen from above"""
	near = [spot(0.36, 62, 0.02)[0], spot(0.60, 50, 0.02)[0]]
	b.put(sail([tuple(near[0]), tuple(near[1]), (-1.70, 0.35, 1.75), (-0.25, 1.80, 1.75)], 0.12, 8, 6),
		canvas(stripes=0.34), team=True)


@building(size=2048)
def drownedthrone(b):
	"""The third: the reef has grown up round it into a crown, water falls from its shoulders, and the great pearl burns on top"""
	spot, gate = court(b, 3)
	keep_wall(b)
	tower(b, (-0.62, -1.42, 0.3), 0.50, 3.5, 1)
	tower(b, (1.70, -1.46, 0.3), 0.46, 3.0, 2)
	tower(b, (-1.62, 1.55, 0.3), 0.54, 4.6, 3)
	tower(b, (1.62, 1.50, 0.3), 0.50, 4.2, 4)
	banner(b, 'left', (-0.62, -1.98, 2.85), 0.66, 1.65, 0)
	banner(b, 'right', (1.70, -1.96, 2.55), 0.60, 1.45, 0)
	second_sail(b, spot)
	hung(b, 3.9)
	# the crown: five arms of coral that rise round the spire and hold the pearl
	top, _ = spot(2.4, 90)
	x, y, z = top
	for i in range(5):
		a = math.radians(i * 72 + 20)
		out = np.array((math.cos(a), math.sin(a), 0))
		arm = [out * 0.42 + (x, y, z - 1.95), out * 1.14 + (x, y, z - 1.05), out * 1.24 + (x, y, z + 0.25), out * 0.90 + (x, y, z + 1.35),
			out * 0.66 + (x, y, z + 2.15)]
		b.put(tube(arm, [0.20, 0.17, 0.13, 0.09, 0.03], 8, 3, form=lambda a, s: 1 + 0.12 * np.sin(s * 40) * np.cos(a * 2)),
			coral(long=4.4))
		b.put(branching(arm[2] - (0, 0, 0.1), out + (0, 0, 0.9), 0.46, 0.09, 1, 120 + i), coral(long=0.44))
		b.put(branching(arm[1] + (0, 0, 0.1), out + (0, 0, 0.4), 0.34, 0.07, 1, 140 + i), coral(long=0.34))
	b.many(fan(0.74, 7, 0.22, 60, 14, 4, 0.045), GLAZE, [at((x, y, z - 0.25)) @ at(z=a) @ at(x=36) for a in range(56, 416, 72)], team=True)
	b.joint('pearl', (x, y, z + 1.20))
	b.put(ball(0.40, 18, 12).moved(x, y, z + 1.20), pearl_light('#5f9180', LIT, 0.36, 0.4), on='pearl', fine=1.4)
	b.put(ring(0.74, 0.05, 28, 6).turned(x=78).moved(x, y, z + 1.20), IRON, on='pearl')
	b.many(ball(0.09, 8, 6), BRONZE, [at((x, y, z + 1.20)) @ at(x=-12) @ place for place in round_(6, 0.74, 0)], on='pearl')
	b.point('lightTop', (x, y, z + 1.25))
	# water from a mouth in its shoulder, down to the pool
	place, way = spot(0.56, 18, 0.0)
	mouth = lathe([(0.16, -0.05), (0.24, 0.10), (0.27, 0.20), (0.22, 0.20), (0.15, 0.05), (0, 0.0)], 12,
		crease=60).aimed(way * (1, 1, 0.2) + (0, 0, 0.05)).to(place)
	b.put(mouth, RUDDY)
	fx, fy, fz = place + way * 0.2
	ends = np.array((-1.45, -0.95, 0.42))
	drop = lambda u, v: np.stack([fx + (ends[0] - fx) * v ** 0.62 + (u - .5) * .26 * (1 + .5 * v) * 0.7,
		fy + (ends[1] - fy) * v ** 0.62 - (u - .5) * .26 * (1 + .5 * v) * 0.7, fz + (ends[2] - fz) * v ** 1.7], -1)
	b.put(sheet(drop, 4, 12, 0.05, 75), fall())
	b.point('water2', (-1.45, -0.95, 0.5))
	lives(b, lambda t, much: {'pearl': dict(turn=(0, 0, 60 * much * t), move=(0, 0, 0.07 * wave(t)), grow=1 + 0.05 * (much - 1) * wave(t, 2))})


def shield(size=0.42):
	"""A round shield of shell, its face to the front"""
	return lathe([(size, 0), (size * 1.0, 0.04), (size * 0.8, 0.10), (size * 0.3, 0.16), (0, 0.17)], 20, crease=60).turned(x=90)


def shields(b, size, places):
	"""Shields of the owner's, each with a rim and a boss of brass"""
	b.many(shield(size), buckler(shine=True), places, team=True, fine=1.3)
	brass = together([ring(size * 1.0, 0.035, 20, 6), ball(size * 0.24, 10, 6).scaled(1, 0.7, 1).moved(y=-0.15)])
	b.many(brass, BRONZE, places)


def trident(long=2.1):
	"""A pike of the reef, its foot at the origin: a shaft, and three points"""
	points = [tube([(0, 0, long - 0.42), (0, 0, long)], [0.035, 0.05, 0.008], 6, 0)]
	for side in (-1, 1):
		points.append(tube([(0, 0, long - 0.42), (0.13 * side, 0, long - 0.36), (0.15 * side, 0, long - 0.06)], [0.028, 0.034, 0.006], 5, 4))
	return tube([(0, 0, 0), (0, 0, long - 0.38)], 0.034, 6, 0), together(points)


@building()
def pressyard(b):
	"""Where soldiers are made: a turtle's back for a roof over a ring of stone, pikes and shields in racks, a post to strike at"""
	bed = b.put(footing(3.1, 3.1, 0.26, 23), REEF, fine=0.7)
	x, y = -0.12, 0.34
	# the wall under the shell, open to the front
	stones = [place for row in range(3) for place in round_(15, 1.10, 0.18 + 0.36 * row, 290 + 12 * row, 320, jitter=0.12, seed=row)]
	b.many([stone(0.44, 0.30, 0.38, s, 0.06, 0.1) for s in range(4)], STONE, [at((x, y, 0)) @ place for place in stones])
	b.put(lathe([(1.02, 0.2), (1.02, 1.1), (0, 1.1)], 18, crease=30).moved(x, y), tarred('#38322d', along='z'), fine=0.5)
	# the back: a dome, plates standing up from it, a row of small ones round the rim
	dome = lathe([(1.46, 1.02), (1.56, 1.12), (1.48, 1.32), (1.16, 1.82), (0.66, 2.16), (0, 2.28)], 24, lambda a, s: 1 + 0.05 * np.cos(a * 2), 2)
	hide = shell('#4f5a50', '#262d2b', every=0.28, much=0.7)
	b.put(dome.moved(x, y), over(leather('#3a423e'), 'hide'), fine=0.8)
	plate = lathe([(0.50, -0.06), (0.46, 0.07), (0.32, 0.13), (0.14, 0.19), (0, 0.22)], 6, crease=30)

	def upon(angle, share, size, spin=0.0):
		a = math.radians(angle)
		radius, height = np.interp(share, (0, 0.35, 0.7, 1), (1.42, 1.12, 0.62, 0)), np.interp(share, (0, 0.35, 0.7, 1), (1.34, 1.84, 2.15, 2.28))
		lean = np.interp(share, (0, 0.35, 0.7, 1), (68, 45, 22, 0))
		return at((x + math.cos(a) * radius, y + math.sin(a) * radius, height)) @ at(z=angle + 90) @ at(x=lean) @ at(z=spin, size=size)
	places = [upon(0, 1, 1.05, 30)] + [upon(i * 60 + 30, 0.60, 0.98, 30) for i in range(6)] + [upon(i * 32.7 + 8, 0.17, 0.86, 0) for i in range(11)]
	b.many([plate, plate.roughened(0.02, 0.2, 3)], hide, places)
	rim = lathe([(0.23, -0.05), (0.21, 0.05), (0, 0.11)], 5, crease=30).scaled(1, 0.75, 1)
	b.many(rim, shell('#5f6458', '#33342f', every=0.2, much=0.5), [at((x, y, 1.12)) @ place for place in round_(20, 1.52, 0, 0, tilt=82)])
	b.many(lathe([(0.11, -0.05), (0.08, 0.12), (0, 0.36)], 7, crease=60), WHALE,
		[upon(i * 60 + 30, 0.60, 1, 0) @ at((0, 0, 0.16)) for i in range(6)] + [upon(0, 1, 1.25) @ at((0, 0, 0.16))])
	# the door: a gate of ribs with the owner's cloth over it, crossed pikes above
	dx, dy = x + 0.10, y - 1.18
	b.many(arch(1.06, 1.32, 0.22, 0.42, 7, 3), STONE, [at((dx, dy, 0.18))])
	b.put(cut_out([(-0.52, 0), (0.52, 0), (0.52, 0.8), (0.36, 1.16), (0, 1.30), (-0.36, 1.16), (-0.52, 0.8)], 0.05).moved(dx, dy + 0.12, 0.18), indoors(),
		fine=0.9)
	b.put(sail([(dx - 0.62, dy + 0.22, 1.98), (dx + 0.62, dy + 0.22, 1.98), (dx + 0.82, dy - 0.70, 1.52), (dx - 0.82, dy - 0.70, 1.52)], 0.12, 8, 5),
		canvas(stripes=0.27), team=True)
	for side in (-1, 1):
		b.put(post((dx + 0.84 * side, dy - 0.70, 0.1), (dx + 0.82 * side, dy - 0.72, 1.56), 0.06, side + 3), BLEACHED)
	shaft, points = trident(1.9)
	for side in (-1, 1):
		lay = lambda form: form.moved(0, 0, -0.95).turned(y=54 * side).turned(x=-20).moved(dx, dy + 0.02 - 0.05 * side, 2.22)
		b.put(lay(shaft), BLEACHED)
		b.put(lay(points), IRON)
	shields(b, 0.36, [at((dx, dy - 0.16, 2.24), x=-20)])
	# the rack: pikes standing in it, shields hung on it
	rx, ry = 1.22, -0.72
	b.put([post((rx, ry - 0.62, 0.15), (rx, ry - 0.62, 1.35), 0.055, 1), post((rx, ry + 0.62, 0.15), (rx, ry + 0.62, 1.35), 0.055, 2)], TIMBER)
	b.put([plank(1.44, 0.10, 0.07, 4).turned(z=90).moved(rx, ry, h) for h in (0.55, 1.18)], TIMBER)
	shaft, points = trident(2.05)
	places = [at((rx + 0.06, ry + o, 0.2), x=0, y=-6) for o in (-0.44, -0.15, 0.15, 0.44)]
	b.many(shaft, BLEACHED, places)
	b.many(points, IRON, places)
	shields(b, 0.30, [at((rx + 0.16, ry + o, 0.80), z=78, x=-8) for o in (-0.33, 0.35)])
	# the post they strike at: a shell on a pole with an old helm of brass, on a joint that shakes as they train
	tx, ty = -1.06, -1.02
	b.joint('mark', (tx, ty, 0.2))
	b.put(post((tx, ty, 0.1), (tx, ty, 1.5), 0.07, 9), TIMBER, on='mark')
	b.put(post((tx - 0.42, ty, 1.12), (tx + 0.42, ty, 1.16), 0.05, 5), TIMBER, on='mark')
	b.put(lathe([(0.14, 0.62), (0.26, 0.80), (0.29, 1.05), (0.2, 1.26), (0, 1.3)], 12, None, 2).moved(tx, ty), over(thatch('#6d6550'), 'thatch'), on='mark')
	b.put(ring(0.24, 0.03, 12, 5).turned(x=90).moved(tx, ty, 0.95), ROPE, on='mark')
	b.put(lathe([(0.19, 1.40), (0.20, 1.55), (0.13, 1.74), (0, 1.80)], 10, crease=50).moved(tx, ty), BRONZE, on='mark')
	b.put(fan(0.26, 5, 0.1, 50, 10, 3, 0.03).turned(z=90).moved(tx, ty + 0.0, 1.72), RUDDY, on='mark')
	# the owner's flag, a lamp, things lying about
	b.put(tube([(-1.30, 0.86, 0.1), (-1.40, 0.92, 2.0), (-1.36, 0.80, 3.55)], [0.08, 0.07, 0.05], 8, 4), WHALE)
	b.put(tube([(-1.48, 0.86, 3.38), (-0.48, 0.74, 3.46)], 0.032, 6, 0), BLEACHED)
	banner(b, 'flag', (-0.94, 0.78, 3.42), 0.80, 1.20, 7, bar=False)
	b.put(tube([(1.16, 0.95, 0.1), (1.40, 1.05, 1.2), (1.34, 0.9, 2.1), (1.12, 0.72, 2.3)], [0.09, 0.08, 0.05, 0.03], 7, 5), WHALE)
	lamp(b, 'light1', (1.12, 0.72, 2.06), 0.13)
	corals(b, ((1.26, 1.24, 0.2, 0.9), (-1.32, 1.30, 0.2, 0.7)), seed=20)
	barnacled(b, bed, 26, 8, 0.85, low=0.02)
	b.many(boulder(0.5, 0.42, 0.46, 5, detail=1), REEF, [at((-1.36, 0.02, 0.0)), at((1.36, 0.24, -0.02), z=90, size=0.8),
		at((0.62, -1.40, 0.0), z=10, size=0.6)])
	b.point('light2', (dx, dy - 0.3, 1.0))
	b.point('door', (dx, dy - 0.5, 0.3))
	b.point('rally', (dx, -1.9, 0))
	b.point('smoke1', (x - 0.4, y - 0.1, 2.3))
	b.point('fire1', (dx - 0.4, dy - 0.3, 1.75))
	b.point('fire2', (x + 0.8, y + 0.2, 2.1))
	b.clip('Idle_A', 3, lambda t: {**b.waving(t), 'mark': dict(turn=(0, 0, 0))})
	struck = lambda t: math.exp(-((t * 4) % 1) * 5) * math.sin(((t * 4) % 1) * 22)
	b.clip('Work', 3, lambda t: {**b.waving(t, 12), 'mark': dict(turn=(-9 * struck(t), 5 * struck((t + 0.11) % 1), 0))}, 60)


@building()
def rustworks(b):
	"""Where arms are made: a kettle of brine over coals under a chimney of shell, a wheel that drives a hammer onto an anvil"""
	bed = b.put(footing(3.1, 3.1, 0.24, 31), REEF, fine=0.7)
	# the floor and the hearth
	b.many([stone(0.52, 0.44, 0.12, s, 0.04, 0.1) for s in range(4)], STONE,
		[at((-1.05 + i * 0.52 + (j % 2) * 0.2, -1.02 + j * 0.45, 0.17), z=(i * 7 + j * 11) % 8 - 4) for i in range(5) for j in range(3)], fine=0.8)
	x, y = -0.42, 0.52
	b.many([stone(0.44, 0.34, 0.38, s, 0.06, 0.1) for s in range(4)], STONE,
		[at((x, y, 0.2 + 0.34 * row)) @ place for row in range(3) for place in round_(12, 0.82 - row * 0.04, 0, 300 + 15 * row, 300, seed=row, jitter=0.1)])
	b.put(lathe([(0.76, 0.15), (0.70, 0.42), (0.4, 0.55), (0, 0.6)], 16).roughened(0.05, 0.15, 3).moved(x, y), glow(LITDEEP, LIT, 0.55, 0.14), fine=0.8)
	b.many(arch(0.72, 0.72, 0.18, 0.4, 5, 5), STONE, [at((x + 0.05, y - 0.80, 0.2))])
	# the kettle: a great shell of brass, brine boiling in it
	kettle = lathe([(0, 1.16), (0.42, 1.20), (0.72, 1.40), (0.86, 1.72), (0.84, 1.98), (0.94, 2.08), (0.88, 2.13), (0.76, 2.02), (0.72, 1.9)], 20, lambda a,
		s: 1 + 0.03 * np.cos(a * 10), 2)
	b.put(kettle.moved(x, y), IRON, fine=1.1)
	b.joint('brine', (x, y, 1.98))
	b.put(lathe([(0.80, 0), (0.6, 0.02), (0.3, 0.02), (0, 0.03)], 18, crease=80).roughened(0.03, 0.14, 4).moved(x, y, 1.98),
		DARKWATER, on='brine')
	b.many(ball(0.10, 8, 6), glow('#5e7f73', '#a9c0b0', 0.10),
		[at((x + dx, y + dy, 2.00), size=s) for dx, dy, s in ((0.3, -0.2, 1), (-0.25, 0.1, 1.3), (0.05, 0.4, 0.8), (-0.35, -0.35, 0.7), (0.5, 0.2, 0.6))],
		on='brine')
	b.many(ball(0.05, 6, 4), BRONZE, [at((x, y, 0)) @ place for place in round_(14, 0.87, 1.80)])
	# the chimney: a pointed shell, its tip broken off, leaning out over the back
	pipe = auger(0.62, 4.6, 7, 16, 0.62, 0.15)
	pipe = pipe.bent(lambda p: np.where(p[:, 2:3] > 3.35, np.stack([p[:, 0] * 0.8, p[:, 1] * 0.8, 3.35 - (p[:, 2] - 3.35) * 0.25], -1), p))
	b.put(pipe.turned(y=9, x=-5).moved(0.62, 1.02, 0.35), shell('#6f5b4c', '#33251f', every=0.6, much=0.8, rust=0.7), fine=1.0)
	b.put(ring(0.30, 0.075, 14, 6).turned(x=90).turned(y=9, x=-5).moved(1.14, 1.30, 3.62), IRON)
	b.put(tube([(0.28, 0.72, 1.85), (0.42, 0.85, 2.3), (0.72, 1.02, 2.2)], 0.13, 9, 5), BRONZE)
	# the wheel at the side, its scoops of shell, water poured on it from a trough
	wx, wy, wz = 1.36, -0.05, 1.05
	b.joint('wheel', (wx, wy, wz))
	turned = lambda form: form.turned(z=90).moved(wx, wy, wz)
	b.put([turned(ring(0.78, 0.055, 20, 5, flat=1.3)).moved(o, 0, 0) for o in (-0.17, 0.17)], TIMBER, on='wheel')
	b.put(turned(tube([(0, -0.34, 0), (0, 0.34, 0)], 0.10, 9, 0)), BRONZE, on='wheel')
	b.many(box(0.07, 0.07, 0.74, 0.01), TIMBER, [at((wx + o, wy, wz), x=a) for a in range(0, 360, 45) for o in (-0.17, 0.17)], on='wheel')
	scoop = fan(0.30, 5, 0.3, 66, 10, 4, 0.03).turned(z=0)
	b.many(scoop, RUDDY, [at((wx, wy, wz), x=a) @ at((0, 0, 0.66)) for a in range(0, 360, 45)], on='wheel')
	b.put([post((wx + 0.32, wy, 0.1), (wx + 0.32, wy, 1.25), 0.08, 2), post((wx - 0.34, wy + 0.02, 0.1), (wx - 0.34, wy, 1.25), 0.08, 3)], TIMBER)
	trough = hull(1.5, 0.42, 0.22, 8, 0.04, 0.05).moved(wx, 0.72, 1.98)
	b.put(trough, TIMBER)
	b.put(sheet(lambda u, v: np.stack([wx + (u - .5) * .24, 0.02 - .30 * v ** .6, 2.10 - .42 * v ** 1.8], -1), 3, 6, 0.03, 75), fall())
	b.many([post((wx, 1.25, 0.1), (wx, 1.25, 1.98), 0.06, 4)], TIMBER, [at()])
	b.put(puddle(0.52, 0.24, 14, 3).moved(wx - 0.02, wy - 0.25), DARKWATER)
	# the hammer on its beam, the anvil under it
	hx, hy = 0.62, -0.72
	b.joint('hammer', (0.98, -0.62, 1.32))
	b.put(tube([(1.10, -0.60, 1.32), (0.06, -0.74, 1.42)], 0.075, 7, 0), TIMBER, on='hammer')
	b.put(stone(0.34, 0.30, 0.46, 3, 0.05, 0.05).moved(0.14, -0.73, 1.02), IRON, on='hammer')
	b.put(ring(0.12, 0.035, 10, 5).turned(z=83).moved(0.28, -0.71, 1.40), IRON, on='hammer')
	b.put([post((0.98, -0.82, 0.1), (0.98, -0.80, 1.5), 0.07, 6), post((0.98, -0.42, 0.1), (0.98, -0.44, 1.5), 0.07, 7)], TIMBER)
	b.put(stone(0.52, 0.44, 0.36, 9, 0.06).moved(0.12, -0.74, 0.2), TIMBER)
	anvil = lathe([(0.24, 0), (0.17, 0.10), (0.17, 0.16), (0.30, 0.24), (0.30, 0.34), (0, 0.34)], 4, crease=30).turned(z=45).scaled(1.35, 0.8, 1).moved(0.12,
		-0.74, 0.54)
	b.put(anvil, IRON)
	b.put(tube([(0.44, -0.74, 0.80), (0.66, -0.74, 0.83)], [0.10, 0.02], 7, 0), IRON)
	b.put(box(0.44, 0.10, 0.045, 0.01).turned(z=14).moved(0.10, -0.74, 0.88), glow('#8f2f1a', '#d8713a', 0.55, 0.1))
	# what is made here: shields and points on a stand in front; the owner's cloth over the hearth's front, and a flag
	shields(b, 0.33, [at((-1.18, -1.02, 0.58), x=-14, z=-10), at((-0.62, -1.16, 0.52), x=-14, z=6, size=0.85)])
	shaft, points = trident(1.6)
	b.many(shaft, BLEACHED, [at((-1.34, -0.72, 0.2), y=-7), at((-1.22, -0.70, 0.2), y=5)])
	b.many(points, IRON, [at((-1.34, -0.72, 0.2), y=-7), at((-1.22, -0.70, 0.2), y=5)])
	for ax, ay, az in ((-1.30, 0.05, 2.62), (-1.30, 1.30, 2.95), (0.38, -0.18, 2.62)):
		b.put(tusk([(ax * 1.0, ay, 0.1), (ax * 1.06, ay, 1.3), (ax, ay, az)], 0.11), WHALE)
	b.put(sail([(-1.42, 1.32, 2.90), (-0.72, 1.40, 3.02), (-0.62, -0.05, 2.70), (-1.42, 0.0, 2.52)], 0.12, 8, 7),
		canvas(stripes=0.27), team=True)
	b.put([rope([(-0.72, 1.40, 3.02), (0.0, 1.30, 3.02), (0.56, 1.14, 3.16)], 0.026, 5, 4),
		rope([(-0.62, -0.05, 2.70), (-0.1, -0.14, 2.62), (0.38, -0.18, 2.66)], 0.026, 5, 4)], ROPE)
	banner(b, 'flag', (0.38, -0.34, 2.56), 0.56, 1.10, 0, 'point')
	lamp(b, 'light1', (-1.30, -0.12, 2.30), 0.12)
	b.many(boulder(0.46, 0.4, 0.42, 4, detail=1), REEF, [at((1.40, 1.40, 0.02)), at((-1.40, 1.42, 0.0), z=70), at((1.42, -1.40, 0.0), z=20, size=0.8)])
	barnacled(b, bed, 22, 4, 0.85, low=0.02)
	b.point('light2', (x, y - 0.9, 0.7))
	b.point('steam1', (1.16, 1.30, 3.75))
	b.point('steam2', (x, y, 2.15))
	b.point('sparks', (0.12, -0.74, 0.95))
	b.point('water1', (wx, wy - 0.2, 0.4))
	b.point('smoke1', (-0.9, 0.7, 2.9))
	b.point('fire1', (0.2, 0.1, 1.9))
	b.point('fire2', (-1.1, -0.5, 1.3))
	b.point('rally', (0, -1.9, 0))

	def working(turns, blows):
		def pose(t):
			# (lifted slowly, let go: at rest where it strikes nothing)
			beat = (t * blows) % 1
			lift = math.sin(min(beat / 0.75, 1) * math.pi / 2) * (1 - max(0, (beat - 0.78) / 0.22) ** 2)
			return {'wheel': dict(turn=(-360 * turns * t, 0, 0)), 'hammer': dict(turn=(0, 26 * lift, 0)),
				'brine': dict(move=(0, 0, 0.02 * wave(t, 3)), turn=(0, 0, 8 * wave(t))), **b.waving(t)}
		return pose
	b.clip('Idle_A', 3, working(0.25, 0), 30)
	b.clip('Work', 3, working(1, 3), 72)



@building()
def drowningwell(b):
	"""Where the sea's magic is taught: a round house of coral pillars, on its roof a chambered shell set on edge, a light in each chamber"""
	bed = b.put(footing(3.1, 3.1, 0.26, 41), REEF, fine=0.7)
	b.many([stone(0.52, 0.42, 0.26, s, 0.05, 0.08) for s in range(4)], STONE, round_(17, 1.26, 0.16, 5, jitter=0.12, seed=1))
	b.put(lathe([(1.12, 0.2), (1.12, 0.46), (0, 0.48)], 24, crease=30), STONE, fine=0.6)
	# the house: a wall of mother of pearl behind seven pillars, a door in front
	b.put(lathe([(0.84, 0.4), (0.86, 1.2), (0.80, 1.95)], 21), NACRE, fine=0.9)
	pillar = lathe([(0.17, 0.42), (0.12, 0.62), (0.10, 1.2), (0.13, 1.7), (0.20, 2.0)], 9, lambda a, s: 1 + 0.14 * np.sin(a * 3 + s * 8), 3)
	b.many([pillar, pillar.turned(z=50)], coral(long=2.0),
		[at((math.cos(math.radians(a)) * 1.04, math.sin(math.radians(a)) * 1.04, 0), z=a) for a in (-125, -165, 155, 115, 65, 25, -15, -55)])
	for a in (-145, 180, 90, 0, -35):
		c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
		port(b, (c * 0.86, s * 0.86, 1.28), (c, s, 0), 0.20)
	b.many(arch(0.86, 1.62, 0.17, 0.42, 7, 7), WHALE, [at((0, -0.86, 0.44))])
	b.put(cut_out([(-0.43, 0), (0.43, 0), (0.43, 1.16), (0.30, 1.48), (0, 1.60), (-0.30, 1.48), (-0.43, 1.16)], 0.05).moved(0, -0.82, 0.44),
		indoors(), fine=0.9)
	strings = b.hanging('beads', (0, -0.98, 1.95), (0, -0.98, 0.75), 3)
	b.many(ball(0.030, 6, 4, 1.7), WHALE, [at((sx, -0.98, 1.92 - abs(sx) * 0.55 - k * 0.115 - 0.03 * (k * 5 % 3)), x=k * 40 % 25) for sx in (-0.30, -0.18, -0.06, 0.06, 0.18,
		0.30) for k in range(8 - int(abs(sx) * 9))], on=strings)
	for k, (wide, deep, z) in enumerate(((1.5, 0.42, 0.24), (1.7, 0.42, 0.08))):
		b.many([stone(wide / 3, deep, 0.18, s + k, 0.05, 0.1) for s in range(3)], STONE,
			[at((-wide / 3 + i * wide / 3, -1.32 - k * 0.24, z)) for i in range(3)])
	# the well itself: black water in a ring of stones, and the cage they are let down in
	wx, wy = -1.08, -1.06
	b.many([stone(0.30, 0.20, 0.34, s, 0.05, 0.12) for s in range(3)], STONE, [at((wx, wy, 0.18)) @ place for place in round_(9, 0.40, 0, 10, jitter=0.2, seed=6)])
	b.put(puddle(0.38, 0.40, 14, 2).moved(wx, wy), DARKWATER)
	b.put(tusk([(-1.40, -0.62, 0.1), (-1.62, -0.72, 1.3), (-1.42, -0.92, 2.3), (wx, wy, 2.62)], 0.13, 8), WHALE)
	gibbet(b, 'cage', (wx, wy, 2.60), 1.15, 0.50)
	# the roof: a low cap of shell with the owner's glaze round its edge
	b.put(lathe([(1.30, 1.90), (1.36, 1.98), (1.24, 2.12), (0.86, 2.42), (0.42, 2.58), (0, 2.62)], 28, lambda a, s: 1 + 0.03 * np.cos(a * 14) * (1 - s), 2),
		CREAM)
	b.many(fan(0.48, 5, 0.12, 50, 10, 4, 0.05), GLAZE, [at((0, 0, 2.55)) @ place @ at(x=120) for place in round_(14, 0.80)], team=True)
	b.many(lathe([(0.075, 0), (0.05, 0.12), (0, 0.24)], 6, crease=60), BRONZE, round_(12, 1.30, 1.98, 15, tilt=40))
	# the chambered shell: a flat coil standing up, its chambers open and lit
	x, y, z = 0.0, 0.10, 3.62
	coil = whelk(0.62, 0.62, 2.6, 0.36, 1.02, 0.5, 14, 16, 0).moved(z=-0.62)
	stand = lambda form: form.turned(x=90).turned(y=100).moved(x, y, z)
	b.put(stand(coil), shell('#8c8a80', '#3a4244', every=0.55, much=0.8, mouth=1.0), fine=1.2)
	lights = []
	for i in range(13):
		turns = 0.12 + i * 0.105
		a = turns * 2 * math.pi
		scale = 0.62 * 0.36 ** turns
		lights.append((math.cos(a) * scale * 1.06, math.sin(a) * scale * 1.06, scale))
	for side in (-1, 1):
		for lx, ly, scale in lights:
			b.put(stand(ball(scale * 0.46, 8, 5).scaled(1.0, 1.0, 0.4).moved(lx, ly, side * scale * 0.88)), glow(LITDEEP, LIT, 0.55, 0.15), fine=0.7)
			b.put(stand(ring(scale * 0.47, scale * 0.09, 10, 5).turned(x=90).moved(lx, ly, side * scale * 0.90)), IRON, fine=0.6)
	b.put(lathe([(0.52, 2.46), (0.44, 2.56), (0.30, 2.66), (0.34, 2.80), (0.54, 2.98), (0.50, 3.02), (0.30, 2.90), (0, 2.88)], 16, lambda a,
		s: 1 + 0.05 * np.cos(a * 8), 2).moved(x, y), BRONZE)
	# pearls that go round it
	b.joint('round', (x, y, z))
	b.many(ball(0.12, 9, 7), pearl_light(much=0.7, size=0.12), [at((x, y, z)) @ at(x=16) @ place for place in round_(3, 1.34)], on='round')
	for side in (-1, 1):
		banner(b, 'flag%d' % (side + 2), (0.92 * side, -1.06, 2.02), 0.44, 1.25, side * 38, 'point')
	corals(b, ((1.22, 1.20, 0.2, 1.3), (-1.26, 1.16, 0.2, 1.0)), 33)
	corals(b, ((1.34, 0.78, 0.2, 0.7), (-1.36, -0.72, 0.2, 0.55)), seed=36)
	barnacled(b, bed, 24, 12, 0.85, low=0.02)
	b.point('light1', (0, -1.1, 1.1))
	b.point('light2', (x, y - 0.6, z))
	b.point('motes1', (x, y, z))
	b.point('door', (0, -1.1, 0.5))
	b.point('rally', (0, -1.9, 0))
	b.point('smoke1', (-0.5, 0.3, 2.6))
	b.point('fire1', (0.6, -0.4, 2.4))
	b.point('fire2', (-0.7, -0.3, 2.35))
	b.clip('Idle_A', 3, lambda t: {'round': dict(turn=(0, 0, 120 * t)), **b.waving(t, 7)})
	b.clip('Work', 3, lambda t: {'round': dict(turn=(12 * wave(t), 0, 480 * t), grow=1 + 0.08 * wave(t, 2)), **b.waving(t, 12)}, 60)


@building()
def wreckpen(b):
	"""Where what flies and what crawls is raised: a stack of rock out of the sea, a nest of driftwood with eggs on it, a cave with water at its foot"""
	bed = b.put(footing(3.1, 3.1, 0.22, 51), REEF, fine=0.7)
	cave = ball(0.80, 14, 10).scaled(0.95, 1.5, 0.98).moved(0.25, -1.10, 0.50)
	foot = boulder(2.6, 2.3, 2.3, 21, 18, 3).moved(0, 0.30, 0.0).cut(cave)
	b.put(foot, REEF, fine=1.0)
	middle = boulder(1.7, 1.6, 2.1, 34, 16, 2, 0.1).turned(z=30).moved(-0.18, 0.42, 1.55)
	b.put(middle, REEF)
	top = boulder(1.35, 1.25, 1.2, 12, 14, 2, 0.1).moved(-0.05, 0.30, 3.02)
	b.put(top, REEF)
	b.put(boulder(0.9, 0.8, 1.9, 8, 12, 2, 0.15).turned(y=-8).moved(1.02, 0.78, 0.2), REEF)
	# half a ship, thrown against the rock
	thrown = hull(2.5, 1.25, 0.95, 14, 0.06, 0.3).cut(box(3, 2, 3, 0).moved(0, 1.18, -0.5)).turned(x=-38).turned(z=58).moved(1.02, -0.26, 0.86)
	b.put(thrown, tarred('#4d443b'), fine=1.0)
	b.many(tube([(-0.60, 0, 0.62), (-0.42, 0, 0.12), (0, 0, 0), (0.42, 0, 0.12), (0.60, 0, 0.62)], 0.05, 5, 4), BLEACHED,
		[at((1.02, -0.26, 0.92), z=58) @ at(x=-38) @ at((0, o, 0.02), size=1 - abs(o) * 0.16) for o in (-0.75, -0.40, -0.05, 0.28)])
	# the cave: water that shines in it, a claw out of it
	b.put(puddle(0.74, 0.30, 20, 2).scaled(1, 1.05, 1).moved(0.25, -0.76), DARKWATER)
	b.put(ball(0.60, 12, 8).scaled(1.1, 0.5, 0.9).moved(0.25, 0.05, 0.62), glass('#17292a', LITDEEP, 0.4), fine=0.6)
	b.joint('claw', (0.62, -0.62, 0.35))
	arm = tube([(0.62, -0.52, 0.22), (0.78, -0.86, 0.56), (0.66, -1.16, 0.78)], [0.17, 0.14, 0.13], 9, 5)
	b.put(arm, shell('#6e4f42', '#38302c', every=0.3, much=0.6), on='claw')
	palm = ball(0.27, 12, 8).scaled(0.85, 1.15, 0.8).moved(0.60, -1.30, 0.92)
	b.put(palm, shell('#6e4f42', '#38302c', every=0.3, much=0.6), on='claw')
	b.put(tube([(0.52, -1.46, 0.98), (0.40, -1.70, 1.16), (0.52, -1.84, 1.34)], [0.13, 0.11, 0.02], 8, 5), shell('#6e4f42', '#a0947e', every=0.4), on='claw')
	b.joint('pincer', (0.70, -1.42, 1.0), 'claw')
	b.put(tube([(0.70, -1.42, 1.0), (0.80, -1.64, 1.16), (0.66, -1.78, 1.36)], [0.10, 0.09, 0.02], 8, 5), shell('#6e4f42', '#a0947e', every=0.4), on='pincer')
	# the nest: sticks laid round and round, weed hanging from it, eggs in it
	nx, ny, nz = -0.05, 0.22, 4.02
	random = np.random.RandomState(3)
	sticks = [tube([(-0.62, 0, 0), (0, 0.10, 0.03), (0.62, 0, 0)], [0.05, 0.065, 0.035], 6, 3),
		tube([(-0.5, 0, 0), (0, 0.07, -0.02), (0.55, 0.02, 0.04)], [0.035, 0.05, 0.05], 6, 3)]
	places = []
	for i in range(44):
		a = random.uniform(0, 360)
		row = i % 4
		places.append(at((nx, ny, nz + row * 0.12)) @ at(z=a) @ at((0, 0.70 + row * 0.09 + random.uniform(-0.05, 0.05), 0), y=random.uniform(-9, 9),
			z=random.uniform(-14, 14), size=random.uniform(0.85, 1.2)))
	b.many(sticks, BLEACHED, places)
	b.put(lathe([(0.84, 0.30), (0.6, 0.18), (0, 0.10)], 14, crease=80).roughened(0.05, 0.2, 2).moved(nx, ny, nz), over(thatch('#4d4c3a'), 'thatch'))
	egg = lathe([(0, 0), (0.17, 0.06), (0.22, 0.20), (0.17, 0.38), (0.07, 0.50), (0, 0.52)], 12, None, 2)
	b.many([egg, egg.turned(z=90)], shell('#868069', '#39423c', every=0.16, ridge=0.5),
		[at((nx - 0.22, ny - 0.14, nz + 0.16), x=-10, y=-8), at((nx + 0.24, ny - 0.12, nz + 0.16), x=-6, y=12, z=40),
		at((nx + 0.02, ny + 0.26, nz + 0.17), x=8, size=1.1)])
	b.joint('egg', (nx + 0.02, ny - 0.38, nz + 0.16))
	b.put(egg.scaled(1.05).turned(x=-14).moved(nx + 0.02, ny - 0.38, nz + 0.14), shell('#8b856e', '#39423c', every=0.16, ridge=0.5), on='egg')
	b.many([kelp(1.0, 0.13, s) for s in range(3)], weed(), [at((nx + math.cos(a) * 0.92, ny + math.sin(a) * 0.92, nz + 0.12),
		z=math.degrees(a) + 90) for a in (0.3, 1.2, 2.2, 3.0, 3.7, 5.6)])
	# perches, and what the owner hangs from them
	b.put(post((-0.5, 0.2, 2.9), (-1.42, -0.42, 3.42), 0.085, 3), BLEACHED)
	b.put(post((0.45, 0.2, 3.0), (1.40, -0.30, 3.30), 0.08, 5), BLEACHED)
	banner(b, 'left', (-1.10, -0.22, 3.18), 0.66, 1.55, 28)
	banner(b, 'right', (1.10, -0.14, 3.12), 0.58, 1.35, -26)
	b.put(tube([(0.62, 0.72, 3.6), (0.92, 0.96, 4.9), (0.80, 0.84, 5.55)], [0.08, 0.06, 0.035], 7, 4), WHALE)
	b.put(sail([(0.84, 0.88, 5.42), (0.86, 0.84, 4.86), (-0.10, 0.46, 5.02), (-0.12, 0.50, 5.10)], 0.02, 6, 6), canvas(1.0), team=True)
	# a ladder of rope up to it, a skeleton of a fish below, gulls' droppings are the rock's own
	for side in (-1, 1):
		b.put(rope([(-0.72 + 0.16 * side, -0.62, 3.0), (-0.86 + 0.17 * side, -0.72, 1.9), (-0.92 + 0.19 * side, -1.05, 0.2)], 0.028, 5), ROPE)
	b.many(plank(0.42, 0.09, 0.05, 2), TIMBER, [at((-0.72 - 0.20 * min(k / 4, 1), -0.62 - 0.012 * k ** 1.7, 2.8 - k * 0.27), x=10) for k in range(10)])
	b.put(chain([(-1.36, -0.38, 3.40), (-1.30, -0.62, 2.4), (-0.92, -1.10, 1.5), (-0.30, -1.34, 0.32)], 0.24, 0.040, 6, 4), IRON)
	corals(b, ((-1.34, -0.20, 0.2, 0.8), (-1.32, 1.22, 0.2, 1.0), (1.34, 1.36, 0.2, 0.7)), seed=70)
	barnacled(b, foot, 34, 7, 0.95, low=0.05, high=1.3)
	lamp(b, 'light1', (1.40, -0.30, 3.06), 0.12)
	b.point('light2', (0.25, -0.7, 0.8))
	b.point('water1', (0.2, -1.1, 0.35))
	b.point('door', (0.2, -1.4, 0.3))
	b.point('rally', (0, -1.9, 0))
	b.point('smoke1', (-0.3, 0.1, 3.4))
	b.point('fire1', (nx + 0.5, ny - 0.5, nz + 0.4))
	b.point('fire2', (-0.7, -0.1, 2.5))
	rock = lambda t, much: math.sin(t * 12 * math.pi) * max(0, math.sin(t * 2 * math.pi)) * much
	snap = lambda t: max(0, wave(t, 2, 0.1)) ** 3
	b.clip('Idle_A', 3, lambda t: {'claw': dict(turn=(4 * wave(t), 0, 6 * wave(t, 1, 0.2))), 'pincer': dict(turn=(0, 0, 0)),
		'egg': dict(turn=(rock(t, 5), rock(t, 7), 0)), **b.waving(t)}, 48)
	b.clip('Work', 3, lambda t: {'claw': dict(turn=(12 * wave(t, 2), 0, 12 * wave(t))), 'pincer': dict(turn=(0, 0, 26 * snap(t))),
		'egg': dict(turn=(rock(t, 14), rock(t, 16), 0), grow=1 + 0.05 * abs(wave(t, 3))), **b.waving(t, 13)}, 60)


@building()
def breakerdock(b):
	"""Where the engines are built: a slip with a ship's bones on it, a crane that holds a great conch over them, the sea at its foot"""
	bed = b.put(footing(4.1, 3.1, 0.24, 61, 4.0, 34), REEF, fine=0.65)
	# the basin in front, a quay round it
	b.put(puddle(1.0, 0.27, 24, 1).scaled(1.45, 0.52, 1).moved(-0.28, -1.05), DARKWATER)
	quay = [at((-1.86, -1.02 + k * 0.44, 0.12), z=90) for k in range(2)] + [at((1.36, -1.06 + k * 0.44, 0.12), z=90) for k in range(2)]
	quay += [at((-1.62 + k * 0.50, -0.42 - 0.03 * (k % 2), 0.12), z=k * 3 % 5) for k in range(7)] + [at((-1.4 + k * 0.52, -1.44, 0.04),
		size=(1, 0.7, 0.7)) for k in range(6)]
	b.many([stone(0.50, 0.40, 0.34, s, 0.06, 0.1) for s in range(4)], STONE, quay)
	jetty(b, (-1.90, 0.52, 0.42), (1.06, 0.52, 0.42), 1.9, 6)
	# the ship: keel, ribs, and planks on the back half of it
	sx, sy = -0.62, 0.52
	lie = lambda form: form.turned(z=-90).moved(sx, sy, 0.62)
	b.put(lie(tube([(0, -1.30, 1.18), (0, -1.16, 0.42), (0, -0.7, 0.06), (0, 0.7, 0.04), (0, 1.12, 0.40), (0, 1.22, 1.0)], 0.085, 7, 5)), TIMBER)
	rib = lambda s: (max(1 - abs(s) ** 2.4, 0) ** 0.8 * 0.62 + 0.04)
	for s in (-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78):
		wide, rise = rib(s), 0.94 * (1 + 0.3 * s * s)
		b.put(lie(tube([(-wide * 1.02, s * 1.22, rise), (-wide * 0.92, s * 1.22, rise * 0.42), (0, s * 1.22, 0.05), (wide * 0.92, s * 1.22, rise * 0.42),
			(wide * 1.02, s * 1.22, rise)], 0.05, 6, 4)), BLEACHED, fine=0.8)
	skin = hull(2.44, 1.18, 0.86, 14, 0.05, 0.28).cut(box(3, 2.1, 3, 0).moved(0, -1.34, -0.5)).cut(box(1.0, 3, 1.2, 0).moved(0.55, 0, 0.52))
	b.put(lie(skin), tarred('#574b40'), fine=0.9)
	b.many([post((0, 0, 0), (0, 0.42, 0.72), 0.05, 1)], TIMBER,
		[at((sx + o, sy + side * 0.98, 0.42), z=0 if side < 0 else 180) for o in (-0.8, 0, 0.8) for side in (-1, 1)])
	# the crane: two whale ribs for its legs, a boom, and the conch it holds, which sways
	b.put(tusk([(1.42, 1.28, 0.1), (1.60, 1.22, 1.5), (1.36, 0.92, 3.1), (0.72, 0.62, 4.02), (0.10, 0.44, 4.22)], 0.20, 9), WHALE)
	b.put(tusk([(1.56, -0.02, 0.1), (1.66, 0.10, 1.2), (1.50, 0.48, 2.4), (1.30, 0.76, 3.0)], 0.16, 8), WHALE)
	b.put([ring(0.19, 0.05, 12, 6).turned(z=80, x=20).moved(1.46, 1.0, 2.72), ring(0.13, 0.04, 12, 6).turned(z=60).moved(0.40, 0.53, 4.16)], IRON)
	b.joint('hook', (0.12, 0.46, 4.16))
	cx, cy, cz = 0.12, 0.46, 2.55
	b.put(rope([(cx, cy, 4.18), (cx, cy, 3.30)], 0.035, 6, 0), ROPE, on='hook')
	for ends in ((-0.42, 0), (0.42, 0)):
		b.put(rope([(cx, cy, 3.34), (cx + ends[0], cy, 2.86)], 0.028, 5, 0), ROPE, on='hook')
	b.put(ball(0.10, 8, 6).moved(cx, cy, 3.32), BRONZE, on='hook')
	horn = whelk(0.42, 1.55, 3.0, 0.44, 0.80, 0.6, 14, 12, 5, 0.14).moved(z=-0.6).turned(x=78).turned(z=-32).moved(cx, cy, cz)
	b.put(horn, shell('#a29883', '#5a463d', every=0.42, mouth=0.75), on='hook', fine=1.2)
	b.put([ring(0.44, 0.045, 14, 6, wide=0.8).turned(z=88).moved(cx + o, cy, cz + 0.02) for o in (-0.28, 0.26)], IRON, on='hook')
	# the winch by the leg, balls of pearl in a heap, a wheel for the carriage leaning on the quay
	b.joint('drum', (1.62, -0.42, 0.78))
	b.put(tube([(1.30, -0.42, 0.78), (1.92, -0.42, 0.78)], 0.16, 10, 0), ROPE, on='drum')
	b.many(box(0.05, 0.07, 0.80, 0.01).moved(z=-0.40), TIMBER, [at((1.26, -0.42, 0.78), x=a) for a in (0, 90)], on='drum')
	b.put([post((x, y, 0.1), (x, -0.42, 0.95), 0.055, 1) for x in (1.36, 1.86) for y in (-0.66, -0.20)], TIMBER)
	b.put(rope([(1.62, -0.36, 0.94), (1.60, 0.40, 2.3), (0.72, 0.60, 4.0), (0.14, 0.46, 4.20)], 0.026, 5, 3), ROPE)
	b.many(ball(0.17, 11, 8), IRON, [at((1.72 + dx, 0.62 + dy, 0.40 + dz)) for dx, dy, dz in ((0, 0, 0), (0.3, 0.04, 0), (0.12, 0.3, 0), (0.14, 0.12, 0.25))])
	wheel = together([ring(0.40, 0.06, 16, 6, flat=1.2), ring(0.11, 0.06, 10, 6, flat=1.6)])
	lean = lambda form: form.turned(x=-18).turned(z=12).moved(-1.52, -0.72, 0.86)
	b.put(lean(wheel), BRONZE)
	b.put([lean(box(0.06, 0.06, 0.74, 0.01).moved(z=-0.37).turned(y=a)) for a in (0, 60, 120)], TIMBER)
	# the owner's: a great sail half furled on a yard behind the ship, a flag at the head of the crane
	b.put(tube([(-1.30, 1.36, 0.1), (-1.28, 1.34, 2.0), (-1.30, 1.36, 3.7)], [0.11, 0.09, 0.06], 9, 3), TIMBER)
	b.put(tube([(-2.02, 1.20, 3.12), (-0.36, 1.26, 3.18)], [0.05, 0.05], 7, 0), BLEACHED)
	b.put(sail([(-1.98, 1.16, 3.10), (-0.40, 1.22, 3.16), (-0.52, 0.66, 1.72), (-1.90, 0.60, 1.70)], -0.22, 10, 8), pennant(1.6, 1.6, 0.9), team=True, fine=1.1)
	b.many(ring(0.075, 0.022, 8, 4).turned(z=90), ROPE, [at((-1.95 + i * 0.3, 1.20, 3.13)) for i in range(6)])
	banner(b, 'flag', (0.42, 0.50, 4.10), 0.50, 0.95, 12)
	b.put(ball(0.09, 8, 6).moved(-1.30, 1.36, 3.74), BRONZE)
	lamp(b, 'light1', (1.42, 0.62, 2.10), 0.13)
	corals(b, ((1.80, 1.36, 0.2, 0.9), (-1.92, 1.40, 0.2, 0.8), (-1.92, -1.36, 0.1, 0.5)), seed=100)
	b.many(boulder(0.5, 0.42, 0.44, 6, detail=1), REEF, [at((1.84, -1.34, 0.0)), at((-1.10, 1.44, 0.0), z=70), at((0.6, 1.42, 0.02), z=20, size=0.8)])
	barnacled(b, bed, 30, 14, 0.9, low=0.02)
	b.point('water1', (-0.3, -1.05, 0.3))
	b.point('light2', (-0.6, 0.5, 1.3))
	b.point('door', (-0.3, -0.5, 0.4))
	b.point('rally', (0, -2.0, 0))
	b.point('smoke1', (-0.9, 0.8, 1.5))
	b.point('fire1', (-0.3, 0.4, 1.4))
	b.point('fire2', (1.3, 0.8, 2.9))
	b.clip('Idle_A', 3, lambda t: {'hook': dict(turn=(3 * wave(t, 1, 0.2), 3.5 * wave(t), 0)), 'drum': dict(turn=(0, 0, 0)), **b.waving(t)})
	b.clip('Work', 3, lambda t: {'hook': dict(turn=(4 * wave(t, 2, 0.2), 6 * wave(t), 8 * wave(t)), move=(0, 0, -0.28 + 0.28 * math.cos(t * 2 * math.pi))),
		'drum': dict(turn=(180 * wave(t, 1, 0.75) + 180, 0, 0)), **b.waving(t, 12)}, 60)


# ---------------------------------------------------------------- what is left of them

def rubble(b, cells, seed):
	"""What lies there for a while once one has fallen: the reef it stood on, wet stones, shards of shell, broken timbers, `cells` across"""
	random = np.random.RandomState(seed)
	reach = cells * 0.46
	bed = b.put(footing(cells * 0.98, cells * 0.98, 0.16, seed), REEF, fine=0.6)

	def lying(many, low, high, tip, size):
		"""Places heaped to the middle"""
		out = []
		for _ in range(many):
			a, far = random.uniform(0, 2 * math.pi), reach * random.uniform(0.05, 0.92) ** 0.8
			up = low + (high - low) * max(0, 1 - far / reach) * random.uniform(0.6, 1)
			turned = [random.uniform(-tip, tip), random.uniform(-tip, tip), random.uniform(0, 360)]
			out.append(at((math.cos(a) * far, math.sin(a) * far, up), *turned, size=size * random.uniform(0.7, 1.25)))
		# (the first of many is the one that is painted, for all of them: the topmost, where there is light)
		return sorted(out, key=lambda place: -place.translation.z)
	tall = 0.20 + cells * 0.10
	b.put(boulder(cells * 0.62, cells * 0.58, tall * 1.3, seed, 14, 2, 0.4), REEF, fine=0.8)
	b.many([stone(0.46, 0.36, 0.34, s, 0.06, 0.14) for s in range(4)], STONE, lying(cells ** 2 * 3, 0.10, tall, 30, 0.9))
	piece = fan(0.52, 5, 0.2, 50, 10, 4, 0.05)
	b.many([piece, fan(0.40, 4, 0.16, 40, 8, 3, 0.05)], CREAM, lying(cells ** 2, 0.22, tall + 0.22, 50, 1.0))
	b.many(piece, RUDDY, lying(cells, 0.26, tall + 0.22, 50, 0.9))
	b.many([plank(1.1, 0.20, 0.07, s, 0.3) for s in range(3)], TIMBER, lying(cells ** 2, 0.20, tall + 0.16, 24, 1.1))
	b.many(tube([(0, 0, 0), (0.10, 0, 0.5), (0.36, 0, 0.92)], [0.11, 0.09, 0.05], 7, 3), WHALE, lying(cells, 0.10, tall, 40, 1))
	b.many([kelp(0.7, 0.12, s) for s in range(2)], weed(), lying(cells, 0.30, tall + 0.2, 80, 1))
	barnacled(b, bed, cells * 5, seed, 0.8, low=0.02)


@building(size=512)
def saltrubble2(b):
	rubble(b, 2, 14)


@building(size=512)
def saltrubble3(b):
	rubble(b, 3, 21)


@building(size=512)
def saltrubble4(b):
	rubble(b, 4, 28)
