"""
The Dreadmarrow's buildings: nobody built them. Burnt flesh that crept out of the ground, held up by the ribs of what is too big to have a name,
hide stretched between them and stitched where it tore, horn where it is touched; and in every one a piece of somebody's town it has not finished yet.
Amber is what looks at you; the pale fire without a colour (the throne's, the furnace's) is what the dead are warmed with.

First what the set is made with: its stuffs, then its parts (flesh grown together, ribs, a spine, skulls, a stretched hide, teeth, eyes, ruins), then
the twelve. Black on black ground would not be seen: the edges of all that is hard are pale, and the flesh is a good deal lighter than the word says.
"""
import functools

from close import over
from kit import *
from mathutils import Vector

buildings = {}
building = maker_of(buildings)

FLESH, DEEP, SINEW, ASH = '#3f3b44', '#141117', '#6c666d', '#9c9ca3'
BONE, BONEDARK, BONEPALE = '#a89b86', '#463833', '#ddd2bc'
HORN, HORNTIP, HORNDARK = '#35343c', '#c3bcb2', '#131116'
HIDE, TONGUE = '#75686a', '#3c2229'
AMBER, AMBERHOT, AMBERDEEP = '#f58a12', '#ffd27a', '#8f330c'
COLD, COLDHOT, COLDDEEP = '#9b958c', '#cbc5b9', '#4b4745'


# ---------------------------------------------------------------- stuffs

def close_by(name, across=None, down=None, along=None):
	"""For a stuff (over its `@stuff`): all that is made of it is laid over with the surface `name` (`close.over`), so it is sharp from close too"""
	def laid(maker):
		@functools.wraps(maker)
		def made(*given, **more):
			return over(maker(*given, **more), name, across, down, along)
		return made
	return laid


planed = close_by('wood', along='x')(wood)
wood, metal, stone_paint = close_by('wood')(wood), close_by('iron')(metal), close_by('stone', 1.4, 1.4)(stone_paint)

def lit_by(t, fires):
	"""The light of what burns near by on what faces it. `fires`: (where, how far it reaches, how strong, whether it is the cold fire)"""
	for place, reach, much, cold in fires:
		way = np.asarray(place, 'f4') - t.at
		far = np.linalg.norm(way, axis=1)
		faces = np.clip((unit(way) * t.out).sum(1) * 0.6 + 0.5, 0, 1)
		lit = np.exp(-(far / reach) ** 2) * faces * much
		t.lay(COLD if cold else AMBER, lit * (0.40 if cold else 0.26), 'light')
		t.shine('#77736d' if cold else '#b9560c', lit * (0.30 if cold else 0.12))


def burning(t, much):
	"""What burns inside, seen through a crack: `much` from 0 to 1, 1 its hot middle"""
	t.lay(AMBERDEEP, span(much, 0.02, 0.35) * 0.85)
	t.lay(AMBER, span(much, 0.30, 0.70))
	t.lay(AMBERHOT, span(much, 0.78, 1.0) * 0.8)
	t.shine(AMBER, span(much, 0.15, 0.75))


@close_by('bark', 1.9, 0.95, 'z')
@stuff
def flesh(t, colour=FLESH, embers=0.5, fires=(), ash=0.4, stretch='z'):
	"""Burnt black and dry, drawn over what lies under it: strands, wrinkles, cracks (`embers`: how many of them still glow), ash on what looks up"""
	long = {'x': (0.8, 0.07, 0.07), 'y': (0.07, 0.8, 0.07), 'z': (0.07, 0.07, 0.8)}[stretch]
	strands, broad, fine = t.clouds(long, 1, 3, 'at'), t.clouds(0.6, 2, 3, 'at'), t.clouds(0.06, 3, 3, 'at')
	t.lay(colour)
	t.lay(DEEP, span(broad, 0.42, 0.78) * 0.55)
	t.lay(SINEW, span(strands, 0.55, 0.74) * 0.62)
	t.lay(DEEP, span(1 - strands, 0.53, 0.72) * 0.80)
	t.lay(lighter(SINEW, 1.15), span(fine, 0.62, 0.85) * 0.35)
	_, cracks, which = t.cells(0.34, 5, 'at')
	cracks = span(cracks, 0.45, 0.95) * span(t.clouds(0.5, 9, 2, 'at'), 0.44, 0.58)
	t.lay(DEEP, cracks * 0.85)
	t.raise_((strands - 0.5) * 0.075 + (fine - 0.5) * 0.012 - 0.030 * cracks)
	t.lay(DEEP, t.hollow * 0.75)
	t.lay(ASH, span(t.up(), 0.35, 0.95) * span(t.clouds(0.16, 7, 4, 'at'), 0.44, 0.66) * ash)
	t.worn(ASH, 0.55)
	if embers:
		burning(t, cracks * span(t.clouds(0.9, 11, 2, 'at') + t.hollow * 0.2, 0.62 - embers * 0.18, 0.80) * 1.1)
	lit_by(t, fires)


@close_by('bone', 0.8, 0.8)
@stuff
def marrow(t, colour=BONE, long=1.0, charred=0.5, fires=(), carved=0.0, burnt=0.0):
	"""Old bone: brown in its pits, long cracks, pale where it is touched, black where it comes out of the flesh (its part's z from 0; `long`: how long it is)"""
	stain, grain = t.clouds((0.22, 0.22, 0.6), 1, 3), t.clouds((0.025, 0.025, 0.30), 2, 2)
	# (along it; where it looks up the grain would be seen from its end, as spots)
	grain = 0.5 + (grain - 0.5) * span(np.abs(t.out[:, 2]), 0.75, 0.35)
	t.lay(colour)
	t.lay(BONEDARK, span(stain, 0.46, 0.80) * 0.70)
	_, split_, _ = t.cells(0.42, 7, 'at')
	split_ = span(split_, 0.72, 0.98) * span(t.clouds(0.4, 5, 2, 'at'), 0.46, 0.60)
	t.lay(darker(BONEDARK, 0.55), split_ * 0.85)
	t.raise_(-0.018 * split_)
	t.lay(BONEPALE, span(1 - stain, 0.52, 0.80) * 0.60)
	t.lay(darker(BONEDARK, 0.6), span(grain, 0.62, 0.78) * 0.65)
	t.raise_(-0.012 * span(grain, 0.60, 0.8) + (stain - 0.5) * 0.012)
	t.lay('#3c3038', t.hollow * 0.75)
	t.worn('#fff7e6', 0.65)
	if carved:
		ringed, _ = t.bands(t.z, 0.22, 0.035, 0.05)
		t.lay(BONEDARK, ringed * carved)
		t.raise_(-0.014 * ringed * carved)
	if burnt:
		# (through a fire once: soot in patches, black round every hollow)
		soot = t.clouds((0.40, 0.40, 0.55), 9, 4, 'at')
		t.lay(BONEDARK, span(soot, 0.36, 0.56) * 0.75 * burnt)
		t.lay(HORNDARK, span(soot, 0.50, 0.70) * 0.85 * burnt)
		t.lay(HORNDARK, span(t.hollow, 0.15, 0.6) * burnt)
	if charred:
		share = t.z / max(long, 1e-3) + (t.clouds(0.12, 6, 3) - 0.5) * 0.35
		t.lay(HORNDARK, span(share, 0.34, 0.04) * charred)
	t.weathered('#2b2228', 0.5)
	lit_by(t, fires)


@close_by('bone', 0.7, 0.35)
@stuff
def blackhorn(t, long=1.0, pale=0.85, fires=()):
	"""Horn: near black, crowded with uneven rings at its root and none further out, only its tip pale"""
	share = np.clip(t.z / max(long, 1e-3), 0, 1)
	# (each ring its own width, closer together the nearer the root)
	along = np.sqrt(share + 0.02) * (9 + 5 * min(long, 3)) + (t.clouds((0.25, 0.25, 0.12), 1, 3) - 0.5) * 2.6
	ringed = (0.5 + 0.5 * np.sin(along * 2 * math.pi)) * span(share, 0.46, 0.10)
	streaks = t.clouds((0.02, 0.02, 0.35), 2, 2)
	t.lay(HORN)
	t.lay(HORNDARK, ringed * 0.80)
	t.lay('#5d5c66', span(streaks, 0.52, 0.8) * 0.55)
	t.lay(HORNDARK, span(1 - streaks, 0.55, 0.8) * 0.55)
	t.lay(HORNTIP, span(share, 0.70, 1.0) * pale)
	t.raise_(-0.020 * ringed)
	t.worn('#b9b7ba', 0.5)
	t.lay(HORNDARK, t.hollow * 0.7)
	lit_by(t, fires)


@stuff
def tooth(t, long=0.4):
	share = np.clip(t.z / max(long, 1e-3), 0, 1)
	t.lay('#8a7055')
	t.lay('#efe3c6', span(share, 0.10, 0.60))
	t.lay('#5d3f35', span(t.clouds((0.03, 0.03, 0.2), 1, 2), 0.58, 0.8) * 0.5)
	t.worn('#fffaf0', 0.6)


def _sewn(t, colour, dark, light_, seams=0.55, veined=0.8):
	"""Skins sewn to each other: each its own tone, veins in them, thread over the seams"""
	far, edge, which = t.cells(seams, 3)
	t.lay(colour)
	t.lay(light_, span(which, 0.55, 0.9) * 0.55)
	t.lay(dark, span(1 - which, 0.6, 0.95) * 0.40)
	pull = t.clouds((0.05, 0.05, 0.7), 1, 3)
	t.lay(dark, span(pull, 0.55, 0.8) * 0.45)
	t.lay(light_, span(1 - pull, 0.56, 0.8) * 0.50)
	vein = np.maximum(t.veins(0.45, 0.018, 4), t.veins(0.22, 0.014, 6) * 0.6) * span(t.clouds(0.5, 8, 1), 0.38, 0.55)
	t.lay(dark, vein * veined)
	t.lay(dark, span(t.clouds(0.35, 14, 3), 0.55, 0.74) * 0.60)
	t.raise_(0.012 * vein + (pull - 0.5) * 0.020)
	seam = span(edge, 0.55, 0.80)
	t.lay(dark, seam * 0.90)
	thread = np.sin((t.x + t.z) * 75) * 0.5 + 0.5
	t.lay(light_, span(edge, 0.30, 0.45) * span(thread, 0.62, 0.80) * 0.85)
	t.raise_(-0.02 * seam + 0.012 * span(edge, 0.30, 0.45) * span(thread, 0.62, 0.80))


@close_by('felt', 0.8, 0.8)
@stuff
def hide(t, colour=HIDE, fires=()):
	"""What was flayed, dried and stretched"""
	_sewn(t, rgb(colour), darker(colour, 0.45), lighter(colour, 1.35))
	t.lay(DEEP, t.hollow * 0.6)
	t.worn('#d9b9a0', 0.4)
	t.weathered('#2b2228', 0.5)
	lit_by(t, fires)


@close_by('felt', 0.8, 0.8)
@stuff
def owned_hide(t, sign=None, much=1.0):
	"""The same dyed in the owner's colour. `sign`: (x, z, how big) of the mark drawn on it, a slit eye that runs"""
	_sewn(t, rgb('#6a6a6a'), rgb('#2c2c2c'), rgb('#868686'), 0.70, 0.55)
	# (soiled: brown enough that the owner's colour, worn as it is, stays off it: `teamWorn`)
	t.lay('#33210f', span(t.clouds(0.30, 17, 4), 0.46, 0.62) * 0.92)
	if sign:
		x, z = (t.x - sign[0]) / sign[2], (t.z - sign[1]) / sign[2]
		# (daubed on with a hand: an eye drawn long to its corners, its slit, and what ran down from it)
		lid = 0.27 * (1 - np.clip(np.abs(x) / 0.62, 0, 1) ** 1.7)
		drawn = span(np.abs(np.abs(z - 0.10 * x) - lid), 0.060, 0.030) * span(np.abs(x), 0.66, 0.60)
		drawn = np.maximum(drawn, span(np.abs(x) + np.abs(z) * 0.18, 0.085, 0.055) * span(np.abs(z), 0.24, 0.20))
		for at_, long in ((-0.34, 0.42), (-0.02, 0.75), (0.21, 0.55), (0.44, 0.34)):
			drawn = np.maximum(drawn, span(np.abs(x - at_ - 0.012 * np.sin(z * 30)), 0.034, 0.016) * span(z, -0.10, -0.16) * span(z, -0.16 - long, -0.06 - long))
		drawn = drawn * span(t.clouds(0.05, 12, 2), 0.22, 0.34)
		t.lay('#101010', drawn * 0.9 * much)
	t.lay('#3a3a3a', t.hollow * 0.5)
	t.lay('#4a4a4a', t.edge * 0.6)


@stuff
def owned_tongue(t, long=1.0):
	"""A tongue the owner's colour was rubbed into, and has half gone off again: a furrow down its middle, the flesh showing through"""
	bumps, broad = t.clouds(0.035, 1, 2), t.clouds((0.12, 0.12, 0.5), 2, 2)
	t.lay('#6c6c6c')
	t.lay('#343434', span(broad, 0.50, 0.8) * 0.6)
	t.lay('#8d8d8d', span(bumps, 0.58, 0.8) * 0.55)
	t.lay('#1f1f1f', span(np.abs(t.x), 0.05, 0.01) * 0.75)
	# (dark and red enough that it stays flesh in the game: `teamWorn`)
	t.lay('#3a1520', 0.76 + 0.16 * span(t.clouds((0.2, 0.2, 0.5), 6, 2), 0.3, 0.7))
	t.raise_((bumps - 0.5) * 0.012 - 0.02 * span(np.abs(t.x), 0.06, 0.01))


@stuff
def tongue(t, long=1.0):
	bumps, broad = t.clouds(0.05, 1, 2), t.clouds((0.14, 0.14, 0.6), 2, 2)
	t.lay(TONGUE)
	t.lay(darker(TONGUE, 0.5), span(broad, 0.48, 0.8) * 0.7)
	t.lay('#7d4a4c', span(bumps, 0.60, 0.85) * 0.5)
	t.lay('#3a1a24', span(np.abs(t.x), 0.07, 0.015) * 0.8)
	t.raise_((bumps - 0.5) * 0.020 - 0.03 * span(np.abs(t.x), 0.08, 0.02))
	t.lay(DEEP, t.hollow * 0.6)
	t.worn('#93625f', 0.4)


@stuff
def gullet(t, back, front, cold=False):
	"""The inside of a throat: rings of dark flesh at its lip (`front`), alight at its `back`"""
	way = np.asarray(back, 'f4') - np.asarray(front, 'f4')
	inward = np.clip((t.at - np.asarray(front, 'f4')) @ way / (way @ way), 0, 1)
	ringed = 0.5 + 0.5 * np.sin(inward * 34 + t.clouds(0.3, 1, 2, 'at') * 7)
	t.lay('#3c2129')
	t.lay('#140b11', span(ringed, 0.35, 0.80) * 0.85)
	t.raise_(0.03 * (1 - ringed))
	deep, middle, hot = (COLDDEEP, COLD, COLDHOT) if cold else (AMBERDEEP, AMBER, AMBERHOT)
	much = np.clip(inward ** 2.0 * (1.12 - 0.62 * ringed), 0, 1)
	if not cold:
		# (coals far in, a crust over most of them: not a lamp)
		much = much * (0.18 + 0.82 * span(t.clouds(0.14, 4, 3, 'at'), 0.47, 0.64))
	t.lay(deep, span(much, 0.05, 0.40) * 0.85)
	t.lay(middle, span(much, 0.35, 0.80) * 0.95)
	t.lay(hot, span(much, 0.85, 1.05) * 0.6)
	t.shine(middle, span(much, 0.15, 0.95) * (0.95 if cold else 0.45))


@stuff
def afire(t, cold=False, size=0.16, much=1.0):
	"""The thing itself that burns: amber, or the cold fire"""
	heat = t.clouds((size, size, size * 1.8), 1, 3)
	deep, middle, hot = (COLDDEEP, COLD, COLDHOT) if cold else (AMBERDEEP, AMBER, AMBERHOT)
	t.lay(middle)
	t.lay(deep, span(1 - heat, 0.50, 0.68))
	t.lay(hot, span(heat, 0.56, 0.74))
	t.glow = t.colour.copy() * much
	t.crisp[:] = 0.8


@stuff
def coals(t, size=0.16):
	"""What burns in them seen from above: a black crust, and the fire only where it has broken"""
	_, crack, which = t.cells(size * 1.6, 3)
	t.lay('#1a1013')
	t.lay('#3a2a2c', span(t.clouds(size, 2, 3), 0.50, 0.75) * 0.7)
	burning(t, span(crack + (t.clouds(size * 0.7, 6, 3) - 0.5) * 0.9, 0.55, 1.0) * span(t.clouds(size * 2.2, 5, 2), 0.36, 0.60) * (0.5 + 0.7 * which))
	t.raise_(-0.03 * span(crack, 0.4, 0.9))
	t.crisp[:] = 0.8


@stuff
def eyeball(t, wide):
	"""For a `dome`: a slit in burning amber, veins to its edge"""
	x, z = t.x / wide * 2, (t.z - t.z.max() / 2) / wide * 2
	far, turn = np.hypot(x, z), np.arctan2(z, x)
	spokes = np.sin(turn * 23 + t.clouds(0.1, 1, 2) * 6) * 0.5 + 0.5
	t.lay('#6b2207')
	t.lay(AMBERDEEP, span(far, 1.0, 0.75))
	t.lay(AMBER, span(far + spokes * 0.12, 0.86, 0.60))
	t.lay(AMBERHOT, span(far + spokes * 0.16, 0.58, 0.28))
	slit = np.abs(x) - 0.13 * np.clip(1 - np.abs(z) / 0.74, 0, 1)
	t.lay('#1c0705', span(slit, 0.045, 0.0) * span(np.abs(z), 0.78, 0.70))
	t.shine(AMBER, span(far, 1.0, 0.55) * span(slit, 0.0, 0.05))
	t.crisp[:] = 0.9


@stuff
def vowed(t, wide, tall):
	"""The black stone with every promise that was made cut into it: lines of small signs, burning"""
	stone_paint('#4d4650', '#2a242e', dirt='#1d171e', worn=0.9, cracked=0.8)(t)
	front = span(-t.out[:, 1], 0.45, 0.7)
	x, z = t.x, t.z
	row = np.floor(z / 0.17)
	height = z / 0.17 - row
	column = np.floor(x / 0.105 + row * 0.37)
	cell = x / 0.105 + row * 0.37 - column
	key = np.sin(row * 12.99 + column * 78.23) * 43758.5
	key = key - np.floor(key)
	upright = span(np.abs(cell - 0.35 - key * 0.2), 0.13, 0.05) * span(np.abs(height - 0.5), 0.36, 0.30)
	bar = span(np.abs(height - 0.25 - 0.5 * ((key * 7) % 1)), 0.12, 0.05) * span(np.abs(cell - 0.5), 0.40, 0.34) * (key > 0.25)
	signs = np.maximum(upright, bar) * (key > 0.12) * front
	signs = signs * span(np.abs(x), wide * 0.42, wide * 0.38) * span(z, 0.40, 0.50) * span(z, tall - 0.30, tall - 0.45)
	alight = span(t.clouds(0.7, 21, 2), 0.36, 0.60)
	t.raise_(-0.02 * signs)
	t.lay('#120c10', signs)
	burning(t, signs * (0.35 + 0.75 * alight))


@stuff
def womb(t, middle, wide, tall):
	"""A sac with light in it and something curled up before that"""
	x, y, z = (t.at - np.asarray(middle, 'f4')).T
	x, y, z = x / wide, y / wide, z / tall
	vein = np.maximum(t.veins(0.55, 0.030, 1, 'at'), t.veins(0.28, 0.022, 2, 'at') * 0.8)
	lit = np.clip(0.95 - np.hypot(x, z * 0.9) * 0.85 + (t.clouds(0.5, 3, 2, 'at') - 0.5) * 0.5, 0, 1)
	t.lay('#5a2a22')
	t.lay(AMBERDEEP, span(lit, 0.10, 0.45))
	t.lay(AMBER, span(lit, 0.32, 0.75))
	t.lay(AMBERHOT, span(lit, 0.70, 1.0) * 0.7)
	# (its back, its head, a horn, an arm: from in front and from above alike)
	spine = span(np.abs(np.hypot(x + 0.02, z + 0.05) - 0.44), 0.17, 0.10) * span(x + z * 0.4, -0.18, 0.02)
	head = span(np.hypot((x + 0.10) * 1.1, z - 0.40), 0.25, 0.19)
	horned_ = span(np.abs(np.hypot(x + 0.34, z - 0.36) - 0.20), 0.055, 0.03) * span(z, 0.36, 0.44)
	arm = span(np.abs(z + 0.08 - x * 0.7), 0.09, 0.05) * span(np.abs(x + 0.10), 0.34, 0.28)
	inside = np.maximum(np.maximum(spine, head), np.maximum(horned_, arm))
	t.lay('#2c0f10', inside * 0.88)
	t.lay('#3c1518', vein * 0.85)
	t.raise_(0.03 * vein)
	t.shine(AMBER, span(lit, 0.15, 0.85) * (1 - inside * 0.9) * (1 - vein * 0.7) * 0.55)


@stuff
def ground_meal(t):
	"""Bone gone to meal"""
	t.lay('#cfc4ae')
	t.lay('#8d7f6d', span(t.clouds(0.09, 1, 3), 0.48, 0.8) * 0.7)
	t.lay('#f4ecd9', span(t.clouds(0.03, 2, 2), 0.58, 0.8) * 0.8)
	t.raise_((t.clouds(0.05, 3, 2) - 0.5) * 0.03)


class Stuffs:
	"""What a building of theirs is made of, each made once. `fires`: what burns in it (`lit_by`)"""
	def __init__(self, fires=(), embers=0.5):
		self.fires = fires
		self.flesh = flesh(fires=fires, embers=embers)
		self.dark = flesh('#493c45', embers=embers * 0.5, fires=fires)
		self.bone, self.old = marrow(fires=fires, charred=0.0), marrow('#978873', fires=fires, charred=0.0)
		self.hide = hide(fires=fires)
		self.sinew = rope_paint('#c79f86', 0.05)
		self.iron = metal('#6a6570', rust=0.6, worn=0.8)
		self.rock = stone_paint('#5a505a', '#3a323c', dirt='#241d25', worn=0.6)
		self.tooth = tooth()

	def rib(self, long):
		return marrow(long=long, charred=0.85, fires=self.fires)

	def horn(self, long):
		return blackhorn(long, fires=self.fires)


# ---------------------------------------------------------------- parts

def grown(lumps, grain=0.09, share=0.30, smooth=5, rough=0.05, seed=0, size=0.4):
	"""Lumps and strands grown into one skin. `grain`: how fine it is made, `share`: how much of that is kept"""
	whole = together([Shape(lump.points, lump.faces) for lump in lumps])
	thing = bpy.data.objects.new('grown', whole.mesh())
	bpy.context.scene.collection.objects.link(thing)
	skin = thing.modifiers.new('skin', 'REMESH')
	skin.mode = 'VOXEL'
	skin.voxel_size = grain
	soft = thing.modifiers.new('soft', 'SMOOTH')
	soft.factor = 0.5
	soft.iterations = smooth
	seen = thing.evaluated_get(bpy.context.evaluated_depsgraph_get())
	mesh = seen.to_mesh()
	points = np.empty(len(mesh.vertices) * 3, 'f4')
	mesh.vertices.foreach_get('co', points)
	faces = [tuple(polygon.vertices) for polygon in mesh.polygons]
	seen.to_mesh_clear()
	mesh = thing.data
	bpy.data.objects.remove(thing)
	bpy.data.meshes.remove(mesh)
	form = Shape(points, faces, crease=70)
	if rough:
		form = form.roughened(rough, size, seed, 3)
	return form.lighter(share)


def lump(place, size, turn=(0, 0, 0)):
	"""A ball drawn out three ways"""
	size = size if hasattr(size, '__len__') else (size, size, size)
	return ball(1, 14, 10).scaled(*size).turned(*turn).to(place)


def strand(path, thick, sides=7, steps=4):
	"""A muscle, a root: thick in its middle and thin at its ends"""
	thick = thick if hasattr(thick, '__len__') else [thick * 0.8, thick, thick * 0.7, thick * 0.2]
	return tube(path, thick, sides, steps)


def roots(many, inner, outer, seed=0, thick=0.17, high=0.45, only=None, deep=1.0):
	"""Feet of flesh that creep out over the ground from what stands there: strands for `grown`"""
	random = np.random.RandomState(seed + 70)
	made = []
	for i in range(many):
		angle = (i + random.uniform(-0.25, 0.25)) / many * 2 * math.pi
		if only and not only(math.degrees(angle) % 360):
			continue
		bend = random.uniform(-0.35, 0.35)
		reach = outer * random.uniform(0.88, 1.10)
		steps = [(inner, high, 0), (inner * 0.4 + reach * 0.6, high * 0.32, bend * 0.4), (reach * 0.92, 0.05, bend * 0.8), (reach * 1.05, -0.06, bend * 1.3)]
		path = [(math.cos(angle + turn) * far, math.sin(angle + turn) * far * deep, up) for far, up, turn in steps]
		made.append(strand(path, [thick * 1.3, thick, thick * 0.6, thick * 0.25]))
	return made


# how round and how finely bent what is made just now is, 1 the most: a hall with two more on its back has each of them plainer
_plain = [1.0]


def plainer(sides, steps, thick):
	"""So many sides and steps of what there would be, never so few on what is thick that its corners show"""
	share = _plain[0]
	return max(round(sides * share), min(sides, 10 if thick > 0.3 else 8 if thick > 0.2 else 5)), max(round(steps * share), 3 if thick > 0.1 else 2)


def bowed(path, thick, sides=8, steps=5, flat=0.62, knob=True):
	"""A rib along a line, and how long it is: a knob at its root, flat, thin at its point"""
	sides, steps = plainer(sides, steps, thick)
	line = curve(path, steps)
	long = float(np.linalg.norm(np.diff(line, axis=0), axis=1).sum())
	wide = [thick * (1.25 if knob else 0.9), thick * 0.92, thick * 1.02, thick * 0.95, thick * 0.72, thick * 0.42, 0.012]
	return tube(path, wide, sides, steps, flat), long


def horned(path, thick, sides=9, steps=5):
	"""A horn along a line, and how long it is"""
	sides, steps = plainer(sides, steps, thick)
	line = curve(path, steps)
	long = float(np.linalg.norm(np.diff(line, axis=0), axis=1).sum())
	return tube(path, [thick, thick * 0.95, thick * 0.74, thick * 0.42, 0.012], sides, steps), long


def fang(long, wide=0.09, bend=0.10):
	"""A tooth that points up from the origin, bent to the front"""
	return tube([(0, 0, -0.05), (0, 0.04 * long, long * 0.45), (0, -bend * long, long)], [wide, wide * 0.82, 0.008], 6 if _plain[0] == 1 else 4, 2 if _plain[0] == 1 else 1)


def stands(place, up, front=(0, -1, 0)):
	"""A place for what was made upright: its up along `up`, its front as near `front` as that lets it"""
	z = Vector(up).normalized()
	y = -(Vector(front) - z * Vector(front).dot(z)).normalized()
	x = y.cross(z)
	return Matrix(((x[0], y[0], z[0], place[0]), (x[1], y[1], z[1], place[1]), (x[2], y[2], z[2], place[2]), (0, 0, 0, 1)))


def vertebra(seed=0, spike=1.0):
	"""One of a spine, a metre across: its body, the spike down its back (the front, -Y) and one to either side"""
	body = lathe([(0.20, 0.0), (0.46, 0.02), (0.36, 0.30), (0.46, 0.60), (0.20, 0.62)], 7)
	back = tube([(0, -0.25, 0.32), (0, -0.70, 0.42), (0, -0.55 - 0.75 * spike, 0.20)], [0.20, 0.15, 0.03], 5, 1, 0.6)
	sides = [tube([(s * 0.25, -0.05, 0.34), (s * 0.62, -0.16, 0.42), (s * 0.86, -0.20, 0.28)], [0.17, 0.12, 0.05], 4, 1) for s in (-1, 1)]
	return together([body, back] + sides).roughened(0.03, 0.3, seed)


def spine(b, path, size, made_of, out=(0, 0, 1), many=None, taper=0.6, spike=1.0, on='root'):
	"""Vertebrae along a line, their spikes to `out`; smaller by `taper` at its end"""
	line = curve(path, 8)
	step = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
	many = many or max(3, round(step[-1] / (size * 0.62 * (1 + taper) / 2)))
	places = []
	shares = np.linspace(0, 1, many + 1)
	sizes = size * (1 + (taper - 1) * (shares[:-1] + shares[1:]) / 2)
	ends = np.concatenate([[0], np.cumsum(sizes)]) / sizes.sum() * step[-1]
	for i in range(many):
		here = np.array([np.interp(ends[i], step, line[:, k]) for k in range(3)])
		there = np.array([np.interp(ends[i + 1], step, line[:, k]) for k in range(3)])
		big = np.linalg.norm(there - here) / 0.66
		places.append(stands(here, there - here, out) @ Matrix.Diagonal((sizes[i], sizes[i], big, 1)))
	b.many([vertebra(s, spike) for s in range(2)], made_of, places, on=on)
	return places


_skulls = {}


def skull(kind='man', share=0.30):
	"""One of the small ones, a metre high, looking to the front: `man`, or `beast` (a long snout). `share`: how much of its fineness is kept"""
	if (kind, share) in _skulls:
		return _skulls[kind, share]
	if kind == 'man':
		lumps = [lump((0, 0.10, 0.66), (0.36, 0.44, 0.34)), lump((0, -0.18, 0.44), (0.27, 0.22, 0.26)), lump((0, -0.20, 0.17), (0.20, 0.17, 0.13))]
		lumps += [lump((s * 0.25, -0.18, 0.42), (0.11, 0.14, 0.08)) for s in (-1, 1)]
		holes = [lump((s * 0.145, -0.42, 0.54), (0.105, 0.20, 0.10)) for s in (-1, 1)] + [lump((0, -0.44, 0.36), (0.055, 0.14, 0.08))]
		holes += [box(0.30, 0.20, 0.035, 0).moved(0, -0.38, 0.215)]
	else:
		lumps = [lump((0, 0.20, 0.62), (0.36, 0.38, 0.30)), strand([(0, 0.0, 0.56), (0, -0.45, 0.42), (0, -0.95, 0.24)], [0.32, 0.24, 0.17], 9)]
		lumps += [strand([(s * 0.16, 0.15, 0.34), (s * 0.18, -0.35, 0.14), (s * 0.07, -0.85, 0.05)], [0.11, 0.08, 0.06]) for s in (-1, 1)]
		holes = [lump((s * 0.27, -0.12, 0.62), (0.14, 0.17, 0.12)) for s in (-1, 1)] + [lump((s * 0.08, -1.02, 0.34), (0.05, 0.14, 0.07)) for s in (-1, 1)]
	form = grown(lumps, 0.045, 0.30, 3, 0.012, 1, 0.2)
	for hole in holes:
		form = form.cut(hole)
	form = form._through(lambda thing: thing.modifiers.new('split', 'TRIANGULATE'))
	form = form.lighter(share)
	_skulls[kind, share] = Shape(form.points, form.faces, crease=50)
	return _skulls[kind, share]


def teeth_round(place, wide, tall, many, long, seed=0, lean=30, turn=360, start=0.0, uneven=0.45):
	"""Places for fangs round a mouth, `place` its middle looking out (-Y): each stands on its lip and leans in"""
	random = np.random.RandomState(seed + 90)
	places = []
	for i in range(many):
		angle = math.radians(start + turn * (i + 0.5) / many)
		spot = (math.cos(angle) * wide, 0, math.sin(angle) * tall)
		size = long * (1 + random.uniform(-1, 1) * uneven)
		# (out of the lip to the front, its point to the middle)
		way = Vector((-math.cos(angle) * math.sin(math.radians(lean)), -math.cos(math.radians(lean)), -math.sin(angle) * math.sin(math.radians(lean))))
		places.append(Matrix(place) @ stands(spot, way, (-math.cos(angle), 0, -math.sin(angle))) @ Matrix.Diagonal((size ** 0.6, size ** 0.6, size, 1)))
	return places


def stretched(left, right, across=8, down=8, sag=0.12, bite=0.12, ties=3, thick=0.035, low=0.0, high=1.0, out=None):
	"""
	Hide between two lines (each from its top down; `low` to `high`: the part of them it is tied to). It hangs in by `sag` between them and is drawn in
	by `bite` between its ties, `ties` of them down either side
	"""
	across, down = max(round(across * _plain[0]), 4), max(round(down * _plain[0]), ties * 2)
	a, b = curve(np.array(left, 'f8'), 8), curve(np.array(right, 'f8'), 8)

	def on(line, v):
		step = np.linspace(0, 1, len(line))
		return np.stack([np.interp(v, step, line[:, k]) for k in range(3)], -1)
	way = unit(np.cross(b.mean(0) - a.mean(0), a[-1] - a[0]))
	if out is not None and way @ np.asarray(out, 'f8') < 0:
		way = -way

	def place(u, v):
		pulled = np.abs(np.sin(v * ties * math.pi)) * bite
		u2 = u + (0.5 - u) * 2 * pulled * np.abs(u - 0.5) * 2
		v2 = v + (0.5 - v) * 2 * 0.10 * np.sin(u * math.pi) * (np.abs(v - 0.5) * 2) ** 2
		where = low + (high - low) * v2
		p = on(a, where) * (1 - u2[..., None]) + on(b, where) * u2[..., None]
		return p - way * (np.sin(u * math.pi) * (sag + 0.03 * np.sin(v * 9 + u * 5)))[..., None]
	form = sheet(place, across, down, thick, 75)
	# (the front of a sheet is where u goes right and v goes down: which side that is hangs on the two lines)
	if out is not None:
		face = form.faces[len(form.faces) // 4]
		corners = form.points[list(face)]
		if np.cross(corners[1] - corners[0], corners[2] - corners[0]) @ np.asarray(out, 'f8') < 0:
			form = sheet(lambda u, v: place(1 - u, v), across, down, thick, 75)
	return form


def skinned(b, skin, made_of, sign=None):
	"""
	A stretched hide (`stretched`, or any sheet): bare, and over it, sewn on, a torn rag of the owner's colour, a third of it at most: so one knows
	whose it is and still sees whose skin it was. `sign`: the mark on the rag (`owned_hide`); it is then wider
	"""
	b.put(skin, made_of)
	# (the hide's own points, in their rows: a sheet has its front first, then its back, then the rim)
	columns = int(np.argmax(skin.own[:, 2] > 1e-6))
	rows = next(rows for rows in range(2, 99) if 2 * columns * rows + 4 * (columns + rows - 2) == len(skin.points))
	front, out = (each[:columns * rows].reshape(rows, columns, 3) for each in (skin.points, skin.normals()))
	random = np.random.RandomState(len(b.parts) * 7 + 3)
	middle, wide, foot = 0.5 + random.uniform(-0.12, 0.12), 0.21 if sign else 0.12, random.uniform(0.45, 0.70)
	torn = random.uniform(0, 0.24, 12)

	def on(grid, u, v):
		x, y = np.clip(u, 0, 1) * (columns - 1), np.clip(v, 0, 1) * (rows - 1)
		c, r = np.minimum(x.astype(int), columns - 2), np.minimum(y.astype(int), rows - 2)
		x, y = (x - c)[..., None], (y - r)[..., None]
		return (grid[r, c] * (1 - x) + grid[r, c + 1] * x) * (1 - y) + (grid[r + 1, c] * (1 - x) + grid[r + 1, c + 1] * x) * y

	def rag(u, v):
		edge = wide * (1 - 0.30 * v + 0.13 * np.sin(v * 17 + middle * 40) + 0.08 * np.sin(v * 41 + u * 3))
		down = 0.06 + v * (foot + np.interp(u, np.linspace(0, 1, 12), torn) - 0.06)
		across = middle + (u - 0.5) * 2 * edge
		return on(front, across, down) + on(out, across, down) * 0.022
	patch = sheet(rag, 8, 7, 0.075, 75)
	if sign:
		# (the eye in the rag's own measure: a third down it, as wide as it is)
		sign = (0, patch.own[:, 2].max() * 0.42, np.ptp(patch.own[:, 0]) * 0.72)
	b.put(patch, owned_hide(sign), team=True)


def lashed(b, line, made_of, shares, thick, wide=0.035, on='root'):
	"""Cords wound round a rib where a hide is tied to it"""
	path = curve(np.array(line, 'f8'), 8)
	step = np.linspace(0, 1, len(path))
	places = []
	for share in shares:
		here = np.array([np.interp(share, step, path[:, k]) for k in range(3)])
		ahead = np.array([np.interp(min(share + 0.03, 1), step, path[:, k]) for k in range(3)])
		behind = np.array([np.interp(max(share - 0.03, 0), step, path[:, k]) for k in range(3)])
		places.append(stands(here, ahead - behind, (0.3, -1, 0.2)))
	coil = lathe([(thick, -0.09), (thick + wide, -0.06), (thick + wide * 0.4, -0.03), (thick + wide, 0.0), (thick + wide * 0.4, 0.03), (thick + wide, 0.06), (thick, 0.09)], 8 if _plain[0] == 1 else 6)
	b.many([coil], made_of, places, on=on)


def staples(line, normals, size=0.16, every=0.17, seed=0):
	"""Places for stitches across a seam that runs along a line, lying on `normals` (one, or one a point)"""
	path = curve(np.array(line, 'f8'), 6)
	step = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
	random = np.random.RandomState(seed + 33)
	places = []
	for i in range(max(2, round(step[-1] / every))):
		at_ = (i + 0.5) * every
		here = np.array([np.interp(at_, step, path[:, k]) for k in range(3)])
		ahead = np.array([np.interp(at_ + 0.05, step, path[:, k]) for k in range(3)])
		places.append(stands(here, normals, ahead - here + 1e-6) @ at(z=random.uniform(-14, 14), size=size * random.uniform(0.85, 1.2)))
	return places


def stitch():
	"""One stitch, a metre across along X, lying on Z = 0"""
	return tube([(-0.5, 0, -0.20), (-0.36, 0, 0.16), (0.36, 0, 0.16), (0.5, 0, -0.20)], 0.12, 5, 2)


def dome(wide, across=12, down=10, high=0.5):
	"""A swelling that faces the front, `wide` across: an eye"""
	def place(u, v):
		a, c = (u - 0.5) * math.pi, (v - 0.5) * math.pi
		return np.stack([np.sin(a) * np.cos(c) * wide / 2, -np.cos(a) * np.cos(c) * wide * high, -np.sin(c) * wide / 2], -1)
	return sheet(place, across, down, crease=80)


@stuff
def slitted(t, wide):
	"""One of the small ones: all light, a thread of black in it"""
	x, z = t.x / wide * 2, (t.z - t.z.max() / 2) / wide * 2
	far = np.hypot(x, z)
	t.lay(AMBERDEEP)
	t.lay(AMBER, span(far, 0.95, 0.55))
	t.lay(AMBERHOT, span(far, 0.55, 0.15))
	t.lay('#1c0705', span(np.abs(x), 0.09, 0.04) * span(np.abs(z), 0.85, 0.7))
	t.shine(AMBER, span(far, 1.05, 0.5))
	t.crisp[:] = 0.9


def eyes(b, places, wide, brow, on='root'):
	"""Eyes sunk under a ridge, each a slanting slit: `places` with their z turned by which side they are on. `brow`: what the ridge is made of"""
	lid = tube([(-0.72, 0.10, -0.06), (-0.30, -0.24, 0.20), (0.25, -0.26, 0.20), (0.75, 0.08, 0.02)], [0.05, 0.22, 0.24, 0.06], 7, 3, 0.8)
	under = tube([(-0.66, 0.08, -0.05), (0.0, -0.10, -0.32), (0.68, 0.08, -0.02)], [0.05, 0.14, 0.05], 6, 3)
	b.many([dome(wide, 8, 6, 0.32).scaled(1.0, 1, 0.52)], slitted(wide), places, on=on, fine=1.6)
	b.many([together([lid, under]).scaled(wide)], brow, places, on=on)


def flame(seed=0):
	"""Tongues of a small fire, a metre high, from the origin up"""
	random = np.random.RandomState(seed + 5)
	made = [lump((0, 0, 0.14), (0.20, 0.20, 0.18))]
	for i in range(5):
		a, high = i * 1.26 + random.uniform(-0.3, 0.3), (1.0 if i == 0 else random.uniform(0.5, 0.78))
		x, y = math.cos(a) * (0.02 if i == 0 else 0.13), math.sin(a) * (0.02 if i == 0 else 0.13)
		made.append(tube([(x * 0.6, y * 0.6, 0.02), (x * 1.6, y * 1.6, high * 0.35), (x * 0.9 + 0.06, y * 0.9, high * 0.68), (x + 0.01, y, high)], [0.10, 0.12, 0.07, 0.008], 6, 3))
	return together(made)


def throat(b, place, wide, tall, deep, cold=False, sides=18, on='root', narrow=0.55):
	"""The inside of a mouth: `place` its middle at the lip, looking out"""
	place = Matrix(place)
	line = [(narrow * 0.25, 0.0), (narrow, deep * 0.10), (0.86, deep * 0.55), (1.0, deep)]
	form = lathe(line, sides, smooth=2).flipped().turned(x=90).scaled(wide, 1, tall).moved(0, deep, 0)
	b.put(form.placed(place), gullet(place @ Vector((0, deep, 0)), place.translation, cold), on=on, fine=1.2)


def bundle(seed=0):
	"""Somebody wrapped for the way, 1.7 long, lying along X"""
	random = np.random.RandomState(seed)
	bent = random.uniform(-0.09, 0.09)
	path = [(-0.86, 0, 0), (-0.55, 0, 0.01), (-0.2, bent, 0), (0.2, bent * 1.4, -0.01), (0.55, bent * 0.5, 0.01), (0.86, 0, 0)]
	# (a head, a neck, shoulders, the arms along it, the knees, the feet up)
	body = tube(path, [0.09, 0.155, 0.15, 0.085, 0.27, 0.27, 0.235, 0.21, 0.20, 0.165, 0.14, 0.13, 0.095, 0.085, 0.10], 8, 3, 0.66)
	feet = ball(1, 7, 5).scaled(0.07, 0.11, 0.16).moved(0.84, 0, 0.09)
	return together([body, feet]).roughened(0.03, 0.2, seed)


@close_by('weave', 0.5, 0.5)
@stuff
def shroud(t, colour='#8f8678'):
	"""Wound cloth, stained; the windings go round it"""
	winding = t.z + np.sin(t.x * 5) * 0.05 + (t.clouds(0.3, 1, 2) - 0.5) * 0.10
	band = winding / 0.13 - np.floor(winding / 0.13)
	t.lay(colour)
	t.lay(darker(colour, 0.45), span(band, 0.80, 0.97) * 0.85)
	t.lay(lighter(colour, 1.25), span(band, 0.45, 0.10) * 0.50)
	t.raise_(0.014 * band)
	t.lay('#4a2b2c', span(t.clouds(0.35, 4, 3), 0.56, 0.75) * 0.65)
	t.lay(DEEP, t.hollow * 0.6)
	t.weathered('#2b2228', 0.4)


class Lair:
	"""What all of them stand on: burnt ground that has swelled, stones and bones about it"""
	def __init__(self, b, stuffs, half):
		self.b, self.s, self.half = b, stuffs, half

	def ground(self, seed=0, stones=9, open_front=0.0, bones=5, skulls=2, deep=1.0):
		b, s, half = self.b, self.s, self.half
		random = np.random.RandomState(seed + 50)

		def spots(many, near, far):
			out = []
			while len(out) < many:
				angle = random.uniform(0, 2 * math.pi)
				reach = half * random.uniform(near, far)
				x, y = math.cos(angle) * reach * 1.08, math.sin(angle) * reach * deep * 1.08
				if not (y < -half * 0.5 and abs(x) < open_front):
					out.append((x, y))
			return out
		shards = [boulder(0.60, 0.44, 0.36, k + seed, 10, 0, 0.3) for k in range(3)]
		b.many(shards, s.rock, [at((x, y, 0), z=random.uniform(0, 360), size=random.uniform(0.5, 1.15)) for x, y in spots(stones, 0.92, 1.05)], fine=0.8)
		shin = tube([(0, 0, -0.34), (0, 0.02, 0), (0, 0, 0.34)], [0.085, 0.045, 0.04, 0.045, 0.09], 6, 3)
		b.many([shin], s.bone, [at((x, y, 0.07), x=90, y=random.uniform(0, 360), z=random.uniform(0, 360), size=random.uniform(0.7, 1.1)) for x, y in spots(bones, 0.80, 1.04)])
		heads = [at((x, y, -0.03), x=random.uniform(-25, 10), z=random.uniform(-70, 70), size=random.uniform(0.30, 0.40)) for x, y in spots(skulls, 0.86, 1.0)]
		if heads:
			b.many([skull()], s.bone, heads)


# ---------------------------------------------------------------- the hall, in its three tiers

class Hall:
	"""
	It grows: the `maw` is a mouth that came up through somebody's street; the `marrowgate` stands two tusks before it and rears a second back behind
	it; the `throneofpromises` has a seat on that, empty, under a hood of ribs. What an earlier tier has, a later one keeps
	"""
	# (the middle of the mouth, and the way it looks: forward, and up to whoever looks down on it)
	MOUTH = (0.0, -0.92, 1.42)
	TILT = -36

	def __init__(self, b, tier):
		self.b, self.tier = b, tier
		_plain[0] = (0.85, 0.65, 0.55)[tier - 1]
		self.mouth = at(self.MOUTH, x=self.TILT)
		self.light = self.mouth @ Vector((0, -0.5, 0.0))
		fires = [(self.light, 1.25, 0.9, False)]
		if tier > 1:
			fires += [((side * 1.62, -1.62, 5.0), 1.1, 0.5, False) for side in (-1, 1)]
		if tier > 2:
			fires += [((0, 1.3, 8.6), 2.0, 0.8, True)]
		self.s = Stuffs(fires)

	def made(self):
		Lair(self.b, self.s, 2.05).ground(3, 13, 0.8, 7, 4)
		self._body()
		self._jaws()
		self._back()
		self._horns()
		self._swallowed()
		if self.tier > 1:
			self._second_back()
			self._tusks()
			self._ship()
		if self.tier > 2:
			self._seat()
			self._hood()
			self._stack()
		self._moves()
		_plain[0] = 1.0

	def _body(self):
		b, s = self.b, self.s
		lumps = [
			lump((0, 0.75, 0.80), (1.35, 1.30, 1.15)), lump((0, 1.00, 1.75), (0.82, 0.90, 0.95)), lump((0, -0.45, 1.20), (1.10, 0.62, 0.90), (self.TILT, 0, 0)),
			lump((0, -1.20, 0.25), (0.90, 0.50, 0.35))
		]
		# the lips, drawn back off the teeth to a rim, uneven as a wound
		random = np.random.RandomState(8)
		lip = [self.mouth @ Vector((math.cos(a) * 1.05, -0.30 - 0.16 * math.sin(a * 5), math.sin(a) * 0.98)) for a in np.linspace(0, 2 * math.pi, 23)]
		lumps.append(tube([tuple(p) for p in lip], 0.15, 8, 0))
		# what holds it open: cords from the lips back over the hump and down into the ground, hollows between them
		for i in range(15):
			angle = math.radians(-42 + i * 264 / 14)
			start = self.mouth @ Vector((math.cos(angle) * 1.08, -0.28, math.sin(angle) * 1.0))
			middle = self.mouth @ Vector((math.cos(angle) * random.uniform(1.35, 1.62), 0.40, math.sin(angle) * random.uniform(1.15, 1.40)))
			end = (middle[0] * random.uniform(0.6, 1.05), random.uniform(0.9, 1.7), max(middle[2] * 0.75, 0.05))
			lumps.append(strand([tuple(start), tuple(middle), end], [0.10, 0.15, 0.13, 0.07]))
		lumps += roots(15, 1.10, 2.35, 4, 0.19, 0.75, lambda angle: not 250 < angle < 290)
		body = grown(lumps, 0.075, 0.15, 2, 0.05, 2, 0.35)
		hole = lathe([(0, -1.4), (1.08, -1.4), (0.94, -0.40), (0.74, 0.35), (0.40, 0.70), (0, 0.72)], 20).turned(x=-90).scaled(1.0, 1, 0.93)
		b.put(body.cut(hole.placed(self.mouth)), s.flesh)
		# plates of horn that broke through its hump
		plates = []
		for i in range(16):
			side = 1 if i % 2 else -1
			angle = math.radians(24 + 62 * (i // 2) / 7)
			plates.append(self.mouth @ at((side * math.cos(angle) * random.uniform(1.18, 1.34), 0.05 + random.uniform(-0.1, 0.25), math.sin(angle) * 1.22), y=side * (90 - math.degrees(angle))) @ at(x=-48 + random.uniform(-14, 14), size=random.uniform(0.6, 1.25)))
		spike, long = horned([(0, 0, -0.1), (0, 0.03, 0.22), (0, -0.05, 0.45), (0, -0.18, 0.66)], 0.13, 6, 3)
		b.many([spike, spike.scaled(1.4, 0.8, 0.8)], s.horn(long), plates)

	def _jaws(self):
		b, s = self.b, self.s
		throat(b, self.mouth @ at((0, -0.34, 0)), 0.94, 0.90, 1.05)
		deep = self.mouth @ at((0, 0.60, 0))
		b.put(cut_out([(math.cos(a) * 0.42, math.sin(a) * 0.40) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)], 0.04).placed(deep), coals())
		# three rows: long ones that stand out over the lip above and below, a ring of shorter, and what grew in behind those
		kinds = [fang(1.0, 0.105, 0.16), fang(1.0, 0.09, -0.08), fang(1.0, 0.10, 0.30)]
		b.many(kinds, tooth(1.0), teeth_round(self.mouth @ at((0, -0.40, 0)), 1.00, 0.95, 9, 0.98, 1, 38, 150, 15, 0.25))
		b.many(kinds, tooth(1.0), teeth_round(self.mouth @ at((0, -0.40, 0)), 1.00, 0.95, 8, 0.74, 5, 20, 150, 195, 0.35))
		b.many(kinds, tooth(1.0), teeth_round(self.mouth @ at((0, -0.22, 0)), 0.94, 0.90, 21, 0.40, 2, 48, start=8))
		b.many(kinds, tooth(1.0), teeth_round(self.mouth @ at((0, 0.10, 0)), 0.80, 0.76, 15, 0.30, 3, 66, start=12))
		# the way in: a tongue long dead, somebody's backbone laid down it for a stair
		line = [self.mouth @ Vector((0, 0.35, -0.36)), self.mouth @ Vector((0, -0.40, -0.80)), Vector((0, -1.75, 0.45)), Vector((0, -2.08, 0.14)), Vector((0, -2.50, 0.04))]
		line = curve(np.array([tuple(p) for p in line]), 6)
		step = np.linspace(0, 1, len(line))

		def place(u, v):
			side = (u - 0.5) * 2
			wide = np.interp(v, (0, 0.5, 0.85, 1), (0.34, 0.40, 0.36, 0.20)) * (1 + 0.10 * np.sin(v * 31))
			y, z = np.interp(v, step, line[:, 1]), np.interp(v, step, line[:, 2])
			return np.stack([side * wide, y + 0.10 * np.abs(side) * v * np.sin(side * 5), z + 0.10 * np.abs(side) ** 2 - 0.05 + 0.02 * np.sin(v * 40)], -1)
		b.put(sheet(place, 6, 16, 0.10), tongue(2.4))
		ribs_ = [at((0, np.interp(share, step, line[:, 1]), np.interp(share, step, line[:, 2]) + 0.03), z=(-1) ** k * 4) for k, share in enumerate((0.36, 0.48, 0.60, 0.72, 0.84))]
		b.many([tube([(-0.46, 0.05, 0.10), (-0.22, 0, 0.03), (0.22, 0, 0.03), (0.46, 0.05, 0.10)], [0.03, 0.055, 0.055, 0.03], 6, 2)], s.bone, ribs_)
		b.point('light1', tuple(self.mouth @ Vector((0, -0.55, 0))))
		b.point('ember1', tuple(self.mouth @ Vector((0, 0.1, 0))))
		b.point('door', (0, -2.2, 0.2))
		# what looks out from over it
		seen = [self.mouth @ at((side * x, -0.06 + x * 0.10, z), z=side * 18) @ at(y=-side * slant, size=size) for side in (-1, 1) for x, z, size, slant in ((0.40, 1.34, 0.40, 26), (0.78, 1.10, 0.26, 40), (0.74, 1.44, 0.20, 32))]
		eyes(b, seen, 1.0, s.dark)

	def _back(self):
		"""Ribs over its back, the owner's hide between them, the spine down its middle"""
		b, s = self.b, self.s
		self.ribs = {}
		for side in (-1, 1):
			for i, (y, wide, high) in enumerate(((-0.10, 1.88, 3.02), (0.72, 2.00, 3.22), (1.42, 1.80, 2.86), (1.98, 1.30, 2.10))):
				path = [(side * 0.16, y + 0.10, high), (side * wide * 0.60, y - 0.02, high * 0.93), (side * wide * 1.02, y - 0.06, high * 0.55), (side * wide * 1.04, y - 0.12, high * 0.20), (side * wide * 0.98, y - 0.20, -0.08)]
				form, long = bowed(path, 0.135)
				b.put(form, s.rib(long))
				self.ribs[side, i] = path
			for i in range(3):
				near, far = self.ribs[side, i], self.ribs[side, i + 1]
				skin = stretched(near, far, 7, 9, 0.13, 0.12, 4, 0.04, 0.08, 0.60 + 0.06 * (i % 2), (side, 0, 0.8))
				skinned(b, skin, s.hide)
				lashed(b, near, s.sinew, (0.14, 0.46), 0.115)
		spine(b, [(0, -0.30, 2.42), (0, -0.12, 2.92), (0, 0.32, 3.16), (0, 0.90, 3.25), (0, 1.55, 2.90), (0, 2.08, 2.10), (0, 2.25, 1.2)], 0.50, s.bone, (0, -0.2, 1), taper=0.62, spike=1.7)
		b.point('smoke1', (0.3, 0.9, 3.4))
		b.point('fire1', (-0.7, 0.6, 3.1))

	def _horns(self):
		"""A crown of them behind the jaws, no two alike; one is broken off"""
		b, s = self.b, self.s
		for side, path, thick in (
			(-1, [(1.00, -0.45, 1.9), (1.75, -0.60, 2.35), (2.25, -1.15, 3.05), (2.05, -1.75, 4.05)], 0.23), (1, [(1.00, -0.45, 1.9), (1.80, -0.55, 2.25), (2.30, -0.95, 2.75), (2.42, -1.55, 3.45)], 0.25),
			(-1, [(1.25, -0.80, 1.1), (2.00, -1.20, 1.15), (2.30, -1.85, 1.65)], 0.15), (1, [(1.25, -0.80, 1.1), (1.95, -1.30, 0.95), (2.10, -2.05, 1.50)], 0.16),
			(-1, [(0.70, -0.10, 2.4), (1.05, -0.10, 3.10), (0.95, -0.50, 3.85)], 0.14)
		):
			form, long = horned([(side * x, y, z) for x, y, z in path], thick)
			b.put(form, s.horn(long))
		b.put(tube([(0.70, -0.10, 2.4), (0.98, -0.08, 2.85), (1.04, -0.14, 3.05)], [0.15, 0.14, 0.12], 8, 3, form=lambda a, share: 1 + (0.25 * np.sin(a * 3) if share > 0.9 else 0)), blackhorn(2.0, 0.2, s.fires))
		# cords of it that never grew in, from the ribs to the lips
		for side in (-1, 1):
			for (x, y, z), (x2, y2, z2) in (((1.05, -1.02, 1.95), (1.72, -0.10, 2.35)), ((1.12, -1.10, 1.45), (1.92, -0.12, 1.55)), ((0.62, -0.70, 2.32), (0.95, 0.0, 2.92))):
				b.put(tube([(side * x, y, z), (side * (x + x2) / 2, (y + y2) / 2, (z + z2) / 2 - 0.05), (side * x2, y2, z2)], [0.075, 0.035, 0.065], 6, 3), s.dark)

	def _swallowed(self):
		"""The house it came up under: its gable leans on the ribs, half its roof still on; and what stood in the yard"""
		b, s = self.b, self.s
		beam, dark = wood('#5b4c48', worn=0.9), wood('#3d3335', worn=0.7)
		wall, slate = close_by('plaster', 1.2, 1.2)(plaster)('#8d8582', '#6d6468', worn=0.9), stone_paint('#4c4a55', '#33323b', worn=0.8)
		house = at((2.02, 0.42, -0.95), z=27) @ at(x=6, y=14, size=1.55)
		tall, wide, top = 1.55, 1.50, 2.75
		front = cut_out([(-wide / 2, 0), (wide / 2, 0), (wide / 2, tall), (0, top), (-wide / 2, tall)], 0.16).finer(2)
		gone = boulder(1.5, 1.2, 1.5, 6, 8, 1).moved(-0.75, 0, 1.75)
		window = box(0.36, 0.8, 0.50, 0).moved(0.24, 0, 0.72)
		b.put(split(front.cut(gone).cut(window)).placed(house), wall)
		# (somebody left a light on)
		b.put(box(0.38, 0.03, 0.52, 0).moved(0.24, 0.02, 0.71).placed(house), glow('#e08a2a', '#ffd48a', 0.75, 0.2))
		# (its frame stands on where the wall between is gone)
		for i, (x, z, turn, long) in enumerate(((0.74, 0.80, 90, 1.7), (-0.74, 0.62, 90, 1.3), (0.0, 0.06, 0, 1.6), (0.10, 1.52, 3, 1.5), (0.40, 2.16, 57, 1.5), (-0.44, 2.10, -57, 1.2), (0.03, 0.80, 90, 1.5), (0.40, 0.42, 38, 0.8))):
			b.put(plank(long, 0.15, 0.12, i, 0.12).turned(y=-turn).moved(x, -0.10, z).placed(house), beam)
		for x, z, turn in ((0.12, 0.72, 90), (0.36, 0.72, 90), (0.24, 0.48, 0), (0.24, 0.72, 0), (0.24, 0.96, 0)):
			b.put(plank(0.52, 0.05, 0.05, 3, 0).turned(y=turn).moved(x, -0.02, z).placed(house), dark)
		# the slope of its roof that is left, slates slipping off it over the ribs
		pitch = math.degrees(math.atan2(top - tall, wide / 2))
		slope = house @ at((0.42, 0, 2.20), y=pitch)
		for k in range(4):
			b.put(plank(1.30, 0.09, 0.08, k + 4, 0.2).turned(z=90).moved(-0.48 + k * 0.32, 0.52, 0.02).placed(slope), dark)
		random, slates = np.random.RandomState(4), []
		for row in range(5):
			for k in range(5):
				if random.rand() > 0.16 + 0.09 * k:
					slates.append(slope @ at((0.50 - row * 0.25, 0.02 + k * 0.25 + 0.12 * (row % 2), 0.09 + 0.012 * row), y=-9, z=random.uniform(-9, 9), size=random.uniform(0.9, 1.08)))
		b.many([box(0.33, 0.24, 0.035, 0.008)], slate, slates, fine=0.8)
		b.many([box(0.33, 0.24, 0.035, 0.008)], slate, [at((x, y, 0.05), x=random.uniform(-20, 20), y=random.uniform(-25, 25), z=random.uniform(0, 360)) for x, y in ((2.35, -0.35), (2.05, -0.80), (2.45, 0.10), (1.70, -1.55))])
		# a wheel of somebody's cart
		wheel = together([ring(0.42, 0.055, 14, 5)] + [tube([(0, 0, 0), (math.cos(a) * 0.42, 0, math.sin(a) * 0.42)], 0.035, 5, 0) for a in np.linspace(0, 2 * math.pi, 7)[:-1]])
		b.put(wheel.placed(at((-2.02, -0.55, 0.40), y=8, z=62, x=18)), beam)

	def _ship(self):
		"""Tier 2: a ship of the coast it reared up under. Her bow stands steep out of its back, stem and ribs bare where the strakes have sprung"""
		b, s = self.b, self.s
		tarred, pale = planed('#4a4346', worn=0.9), planed('#85796f', worn=0.9)
		spar = wood('#85796f', worn=0.9, along='z')
		# (the ship's own: x across, -y to her bow, z up; here she stands on her broken end, her keel to the front)
		ship = at((-1.25, 1.42, 2.35), z=-34) @ at(x=-66, y=-6, size=1.45)
		stem = [(0, 1.0, -0.28), (0, -0.7, -0.10), (0, -1.55, 0.62), (0, -1.98, 1.60), (0, -2.02, 2.25), (0, -1.86, 2.55)]
		b.put(tube(stem, [0.10, 0.12, 0.12, 0.11, 0.10, 0.13], 7, 4, 0.8).placed(ship), spar)
		for side in (-1, 1):
			for row in range(7):
				up, out = 0.02 + row * 0.27, 0.38 + 0.085 * row
				if row == (4 if side > 0 else 5):
					continue
				# (strakes that lie on each other's edge, broken off behind, no two at the same length)
				line = curve(np.array([(side * 0.04, -1.12 - row * 0.135, up + 0.18), (side * out * 0.74, -0.70, up + 0.04), (side * out, 0.0, up), (side * (out + 0.10 * (row % 2)), 0.30 + 0.17 * ((row * 5) % 4), up + 0.05 * (row % 2))]), 4)
				step = np.linspace(0, 1, len(line))

				def strake(u, v, line=line, step=step, side=side):
					x, y, z = (np.interp(u, step, line[:, k]) for k in range(3))
					return np.stack([x + side * (0.05 - 0.09 * v), y, z + 0.17 - 0.32 * v], -1)
				b.put(sheet(strake, 9, 1, 0.05, 40).placed(ship), tarred if row % 3 else pale)
			for k in range(4):
				reach = 1 - 0.13 * max(1 - k, 0)
				path = [(side * 0.05, -0.75 + k * 0.42, 0.0), (side * 0.36 * reach, -0.75 + k * 0.42, 0.22), (side * 0.70 * reach, -0.75 + k * 0.42, 0.95), (side * 0.84 * reach, -0.75 + k * 0.42, 1.95 + 0.12 * (k % 2))]
				b.put(tube(path, [0.065, 0.06, 0.045], 5, 3).placed(ship), spar)
		# her mast, fallen across its shoulder, what is left of the sail on the yard
		mast = [(-1.55, 1.10, 2.2), (-2.25, 0.80, 3.4), (-2.75, 0.55, 4.55)]
		b.put(tube(mast, [0.11, 0.09, 0.06], 8, 3), spar)
		yard = [(-3.05, 0.02, 3.72), (-2.52, 0.62, 4.02), (-1.95, 1.22, 4.22)]
		b.put(tube(yard, [0.035, 0.06, 0.035], 6, 3), spar)
		low_ = [(-2.98, -0.02, 2.30), (-2.45, 0.42, 2.55), (-1.95, 1.05, 2.95)]
		sail = close_by('weave', 0.7, 0.7)(cloth_paint)('#7d776f', worn=0.9)
		skinned(b, stretched([yard[0], (-3.08, -0.05, 3.0), low_[0]], [yard[2], (-1.94, 1.18, 3.6), low_[2]], 9, 9, 0.22, 0.10, 2, 0.02, 0.02, 0.96, (-0.6, -0.8, 0)), sail)
		b.put(rope([mast[2], (-1.9, 0.0, 3.9), (-1.2, -0.3, 3.0)], 0.022), s.sinew)

	def _stack(self):
		"""Tier 3: a kiln's chimney from the mountain, carried up with it as it grew: bricks, iron bands, no smoke in it any more"""
		b = self.b
		stack = at((1.42, 1.62, 1.2), z=20) @ at(x=-7, y=13)
		laid = close_by('slag', 1.4, 1.36)(stone_paint)('#7b5a52', '#54434a', worn=0.8)
		profile = [(0.62, 0.0), (0.56, 1.4), (0.47, 3.2), (0.44, 4.3), (0.54, 4.42), (0.54, 4.66), (0.40, 4.68), (0.34, 4.0), (0, 3.9)]
		chimney = lathe(profile, 14).cut(boulder(1.2, 1.2, 1.3, 9, 8, 1).moved(0.42, -0.28, 4.2))
		b.put(split(chimney).placed(stack), laid)
		b.many([lathe([(1.0, -0.05), (1.06, -0.05), (1.06, 0.05), (1.0, 0.05)], 14)], self.s.iron, [stack @ at((0, 0, z), size=(wide, wide, 1)) for z, wide in ((0.8, 0.59), (2.1, 0.525), (3.4, 0.465))])

	def _second_back(self):
		"""Tier 2: another back rears up behind the first"""
		b, s = self.b, self.s
		lumps = [lump((0, 1.02, 3.0), (1.02, 0.82, 1.25)), lump((0, 0.80, 4.15), (0.70, 0.60, 0.80)), lump((0, 0.30, 3.75), (0.62, 0.55, 0.60))]
		for side in (-1, 1):
			lumps += [strand([(side * 0.55, 0.45, 4.4), (side * 1.05, 0.70, 3.5), (side * 1.25, 0.80, 2.4)], [0.18, 0.20, 0.16, 0.10]), strand([(side * 0.3, 0.2, 4.5), (side * 0.7, 0.05, 3.5), (side * 0.95, -0.2, 2.6)], [0.13, 0.15, 0.12, 0.08])]
		# a wound down its breast that never closed, the cold fire kept in it
		wound = at((0, -0.26, 3.84), x=-18)
		lumps.append(tube([tuple(wound @ Vector((math.cos(a) * (0.36 + 0.05 * math.sin(a * 4)), -0.02 - 0.05 * math.sin(a * 3), math.sin(a) * 0.76))) for a in np.linspace(0, 2 * math.pi, 17)], 0.13, 7, 0))
		body = grown(lumps, 0.08, 0.22, 3, 0.06, 5, 0.4)
		b.put(body.cut(lathe([(0, -0.6), (0.30, -0.6), (0.27, 0.05), (0.18, 0.44), (0, 0.46)], 14).turned(x=-90).scaled(1, 1, 2.35).placed(wound)), s.flesh)
		for side in (-1, 1):
			lines = []
			for y, wide, high in ((0.15, 1.12, 4.95), (0.85, 1.38, 5.15), (1.55, 1.12, 4.70)):
				path = [(side * 0.13, y, high), (side * wide * 0.72, y - 0.05, high - 0.22), (side * wide, y - 0.12, high - 1.05), (side * wide * 0.80, y - 0.10, high - 1.95)]
				form, long = bowed(path, 0.12)
				b.put(form, s.rib(long))
				lines.append(path)
			for near, far in zip(lines, lines[1:]):
				skinned(b, stretched(near, far, 6, 8, 0.12, 0.12, 3, 0.04, 0.08, 0.72, (side, 0, 0.8)), s.hide)
				lashed(b, near, s.sinew, (0.2, 0.42, 0.66), 0.10)
		top = [(0, 0.05, 4.45), (0, 0.12, 4.88), (0, 0.45, 5.10), (0, 0.95, 5.20), (0, 1.55, 4.75), (0, 1.90, 3.9), (0, 2.02, 3.0)]
		spine(b, top, 0.46, s.bone, (0, 0, 1), taper=0.7)
		throat(b, wound @ at((0, -0.02, 0)), 0.27, 0.64, 0.42, True, 14)
		b.many([flame(4)], afire(True), [wound @ at((0, 0.26, -0.52), x=6, size=(0.55, 0.55, 1.02))])
		b.many([fang(1.0, 0.12)], s.tooth, teeth_round(wound @ at((0, -0.08, 0)), 0.32, 0.72, 15, 0.26, 7, 50))
		b.point('cold3', tuple(wound @ Vector((0, -0.1, 0))))

	def _tusks(self):
		"""Tier 2: the gate itself. Two tusks before the mouth, leaning to each other, what they were promised hung between"""
		b, s = self.b, self.s
		tips = []
		for side in (-1, 1):
			line = [(side * 1.62, -1.52, -0.1), (side * 2.02, -1.62, 1.5), (side * 1.90, -1.66, 3.1), (side * 1.46, -1.67, 4.12)]
			# (a leg of something, its knee up: thick at its ends, thin between, two knuckles at the top)
			b.put(tube(line, [0.40, 0.30, 0.235, 0.22, 0.235, 0.31, 0.36], 12, 5, form=lambda a, share: 1 + 0.10 * np.cos(a * 2 + share * 2) + 0.04 * np.sin(a * 5)), marrow('#9a9083', long=4.4, charred=0.9, fires=self.s.fires))
			b.put([lump((side * 1.46 + x, -1.67, 4.18), (0.23, 0.27, 0.24)) for x in (-0.17, 0.17)], s.bone)
			form, long = horned([(side * 1.40, -1.62, 4.55), (side * 1.16, -1.60, 4.92), (side * 0.84, -1.60, 5.02), (side * 0.60, -1.62, 4.94)], 0.13, 8, 4)
			b.put(form, blackhorn(long, 0.95, self.s.fires))
			foot = grown([lump((side * 1.66, -1.52, 0.1), (0.55, 0.50, 0.55))] + [s_.moved(side * 1.66, -1.52, 0) for s_ in roots(6, 0.25, 0.8, 11 + side, 0.13, 0.5)], 0.07, 0.35, 3, 0.04, 3, 0.3)
			b.put(foot, s.dark)
			for share, wide in ((0.22, 0.30), (0.45, 0.24)):
				lashed(b, line, s.iron, (share,), wide, 0.05)
			# a head run through by it, the cold fire on its crown
			bowl = (side * 1.36, -1.68, 4.56)
			b.put(skull('man', 0.55).scaled(0.72).turned(x=10, y=side * -20, z=side * 14).moved(bowl[0] + side * 0.10, bowl[1] - 0.05, bowl[2] - 0.34), s.bone, fine=1.3)
			b.put(flame(side).scaled(0.45).moved(bowl[0] + side * 0.06, bowl[1] + 0.02, bowl[2] + 0.22), afire(much=0.7))
			b.point('cold%d' % (1 if side < 0 else 2), (bowl[0], bowl[1], bowl[2] + 0.55))
			tips.append(line[-1])
		b.put(rope([(-1.05, -1.62, 4.82), (-0.5, -1.66, 4.50), (0, -1.66, 4.40), (0.5, -1.66, 4.50), (1.05, -1.62, 4.82)], 0.045), s.sinew)
		self.hung = b.joint('hung', (0, -1.66, 4.42))
		b.put(chain([(0, -1.66, 4.44), (0, -1.66, 4.05)], 0.16, 0.026, sides=4), s.iron, on=self.hung)
		b.put(ring(0.27, 0.045, 14, 6).moved(0, -1.66, 3.76), metal('#c79a4a', worn=0.8), on=self.hung)
		b.many([fang(0.24, 0.05, 0)], metal('#c79a4a', worn=0.8), [at((math.cos(a) * 0.27, -1.66, 3.76 + math.sin(a) * 0.27), y=90 - math.degrees(a)) for a in np.linspace(0.3, math.pi - 0.3, 5)], on=self.hung)
		# two who did not keep to it, on hooks
		for i, side in enumerate((-1, 1)):
			top, foot = (side * 1.02, -1.72, 4.80), (side * 1.02, -1.72, 2.55)
			line = b.hanging('strip%d' % i, top, foot, 3)
			b.put(chain([top, (top[0], top[1], 4.22 - i * 0.22)], 0.15, 0.026, sides=4), s.iron, on=line)
			b.put(bundle(3 + i).scaled(0.70).turned(y=90).moved(top[0], top[1], 3.62 - i * 0.22), shroud('#8f8678' if i else '#7f7672'), on=line)

	def _seat(self):
		"""Tier 3: up on the second back, the seat. Slabs of bone, two arms that end in hands, nobody in it"""
		b, s = self.b, self.s
		self.seat = (0, 0.42, 5.35)
		x, y, z = self.seat
		mass = grown([lump((0, 0.72, 5.1), (0.85, 0.72, 0.55)), lump((0, 1.25, 6.0), (0.55, 0.38, 1.1)), lump((0, 1.32, 7.2), (0.36, 0.28, 0.9))] + [strand([(side * 0.8, 0.75, 4.4), (side * 0.75, 1.1, 5.6), (side * 0.3, 1.35, 7.4)], [0.18, 0.2, 0.15, 0.08]) for side in (-1, 1)], 0.08, 0.28, 4, 0.05, 8, 0.4)
		b.put(mass, s.dark)
		b.put(stone(1.02, 0.86, 0.20, 3, 0.05, 0.10).moved(x, y - 0.05, z + 0.10), s.bone)
		b.put(stone(0.86, 0.17, 1.25, 5, 0.05, 0.10).turned(x=-10).moved(x, y + 0.46, z + 0.26), s.bone)
		for side in (-1, 1):
			b.put(tube([(side * 0.58, y + 0.35, z + 0.72), (side * 0.62, y - 0.10, z + 0.66), (side * 0.60, y - 0.48, z + 0.60)], [0.12, 0.10, 0.12], 8, 3, 0.8), s.bone)
			b.put(tube([(side * 0.60, y - 0.42, z + 0.58), (side * 0.60, y - 0.46, z + 0.05)], [0.10, 0.12], 7, 0), s.old)
			for i in range(4):
				spread = side * 0.60 + (i - 1.5) * 0.085
				b.put(tube([(spread, y - 0.48, z + 0.62), (spread * 1.02, y - 0.66, z + 0.60), (spread * 1.02, y - 0.70, z + 0.40)], [0.045, 0.042, 0.012], 5, 2), s.bone)
		# the way up to it: what they were, knelt in a row
		steps = [at((0.0, -0.10 - i * 0.13, 5.18 - i * 0.24), size=(0.85 - i * 0.03, 0.42, 0.24)) for i in range(4)]
		b.many([stone(1, 1, 1, k, 0.06, 0.08) for k in range(2)], s.old, steps)
		spill = [(y - 0.36, z + 0.36), (y - 0.55, z + 0.28), (-0.42, 5.02), (-0.66, 4.45), (-0.74, 4.05)]
		b.put(draped(spill, 0.62, 8, 14, 3, 0.03, 0.035, 0.05, 0.08), owned_hide((0, 0.95, 0.50)), team=True)

	def _hood(self):
		"""Tier 3: the hood over the seat. Seven ribs like the fingers of a hand, hide between them, the cold fire behind"""
		b, s = self.b, self.s
		root = np.array((0, 1.30, 6.15))
		lines = []
		for i in range(7):
			angle = math.radians(-88 + i * 29.3)
			reach = (2.75, 3.10, 2.55, 2.05, 2.70, 2.35, 3.0)[i]
			way = np.array((math.sin(angle), 0, math.cos(angle)))
			line = [root + way * reach * share + np.array((0, ahead, 0)) for share, ahead in ((0.10, 0.10), (0.42, 0.22), (0.74, 0.05), (1.0, -0.52))]
			lines.append([tuple(p) for p in line][::-1])
			form, long = bowed([tuple(p) for p in line], 0.115)
			b.put(form, marrow(long=long, charred=0.55, fires=s.fires))
		for i, (near, far) in enumerate(zip(lines, lines[1:])):
			skinned(b, stretched(near, far, 7, 9, 0.12, 0.30, 2 + i % 2, 0.04, 0.16 + 0.10 * (i * 2 % 3), 0.92, (0, -1, 0.2)), s.hide)
		for line in lines[1:6]:
			lashed(b, line, s.sinew, (0.24, 0.5), 0.09)
		# the crowns of those who took the word of its owner, each on a rib
		gold = metal('#d0a04c', worn=0.9, dark='#6b4520')
		for i, line in enumerate(lines):
			if i in (0, 3, 6):
				continue
			path = curve(np.array(line), 6)
			tip, below = path[3], path[7]
			crown = lathe([(0.15, 0), (0.17, 0.0), (0.18, 0.09), (0.15, 0.09)], 10) + together([fang(0.13, 0.035, 0).moved(0.165, 0, 0.08).turned(z=k * 60) for k in range(6)])
			b.put(crown.placed(stands(below, tip - below, (0, -1, 0)) @ at(y=6)), gold)
		# the head of the first who sat there looks down over whoever would be next, the cold fire in it
		head = at((0, 0.98, 7.10), x=16, size=1.30)
		b.put(skull('beast', 0.45).placed(head), marrow(charred=0, fires=self.s.fires, burnt=0.9), fine=1.4)
		b.many([lump((0, 0, 0), (0.13, 0.12, 0.11))], s.iron, [head @ at((side * 0.19, -0.04, 0.62)) for side in (-1, 1)])
		b.many([flame(3)], afire(much=0.8), [head @ at((side * 0.25, -0.13, 0.55), x=-16, y=side * 14, size=(0.30, 0.30, 0.36)) for side in (-1, 1)])
		# what is left of his crown, sunk into the bone
		band = tube([(math.cos(a) * 0.37, 0.20 + math.sin(a) * 0.36, 0.80 - 0.05 * math.sin(a)) for a in np.linspace(math.radians(-150), math.radians(160), 15)], 0.045, 6, 0, 0.45)
		points = [head @ at((math.cos(a) * 0.38, 0.20 + math.sin(a) * 0.37, 0.80), z=math.degrees(a) + 90, size=(0.8, 0.5, high)) for a, high in ((-2.4, 0.22), (-1.95, 0.34), (-1.57, 0.12), (-1.2, 0.40), (-0.7, 0.26), (0.2, 0.32), (1.2, 0.2), (2.2, 0.3))]
		b.put(band.placed(head), gold)
		b.many([fang(1, 0.14, 0)], gold, points)
		for side in (-1, 1):
			for path, thick in (([(0.30, 1.05, 7.95), (1.05, 1.20, 8.35), (1.45, 0.85, 9.10), (1.05, 0.35, 9.85)], 0.17), ([(0.34, 0.98, 7.70), (0.95, 0.85, 7.75), (1.20, 0.30, 7.45)], 0.11)):
				form, long = horned([(side * x, y, z) for x, y, z in path], thick)
				b.put(form, s.horn(long))
		b.point('cold4', (0, 1.75, 7.2))
		b.point('cold5', (-0.9, 1.70, 6.9))
		b.point('cold6', (0.9, 1.70, 6.9))
		b.point('light2', (0, 0.6, 7.6))

	def _moves(self):
		b = self.b

		def pose(t, much):
			poses = b.waving(t, 5, 1)
			if self.tier > 1:
				poses['hung'] = dict(turn=(5 * wave(t, 1), 4 * wave(t, 1, 0.25), 24 * wave(t, 1, 0.1)))
			if much > 1:
				# (at work only: standing, it would hold the joint its `Birth` moves)
				poses['root'] = dict(grow=(1 + 0.006 * much * wave(t, 1), 1 + 0.006 * much * wave(t, 1), 1 + 0.010 * much * wave(t, 1, 0.1)))
			return poses
		b.clip('Idle_A', 3, lambda t: pose(t, 1.0))
		b.clip('Work', 2, lambda t: pose(t, 2.6))


def split(form):
	"""In triangles: a face with many corners and a dent in it (after `cut`) does not know which way it looks"""
	return form._through(lambda thing: thing.modifiers.new('split', 'TRIANGULATE'))


def draped(path, wide, across=10, down=12, folds=4, deep=0.05, thick=0.03, flare=0.0, tail=0.0, seed=0):
	"""Hide laid over something: `path` its middle line, (y, z) from its top down; it is `wide`, wider by `flare` at its foot, its ends lower by `tail`"""
	line = curve(np.array(path, 'f8'), 6)
	step = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
	share = step / step[-1]
	way = np.gradient(line, axis=0)
	way = way / np.linalg.norm(way, axis=1, keepdims=True)
	phase = np.random.RandomState(seed).rand() * 6

	def place(u, v):
		side = (u - 0.5) * 2
		y, z = np.interp(v, share, line[:, 0]), np.interp(v, share, line[:, 1])
		dy, dz = np.interp(v, share, way[:, 0]), np.interp(v, share, way[:, 1])
		fold = np.sin(side * folds * math.pi / 2 + phase) * deep * (0.3 + 0.7 * v)
		ragged = (tail * np.abs(side) ** 1.5 + 0.05 * np.sin(u * 23 + phase)) * span(v, 0.6, 1.0)
		return np.stack([side * wide / 2 * (1 + flare * v), y + dz * fold, z - dy * fold - ragged], -1)
	return sheet(place, across, down, thick, 75)


@building(size=2048)
def maw(b):
	"""Tier 1: a mouth in the ground, its tongue out for whoever comes"""
	Hall(b, 1).made()


@building(size=2048)
def marrowgate(b):
	"""Tier 2: two tusks before it, the cold fire in its breast"""
	Hall(b, 2).made()


@building(size=2048)
def throneofpromises(b):
	"""Tier 3: a seat with nobody in it, under a hood of ribs, and the crowns of those who were promised something"""
	Hall(b, 3).made()


# ---------------------------------------------------------------- the others

def breathing(b, seconds=3, much=5, more=None, work=None):
	"""`Idle_A` and `Work`: what hangs waves, and `more(t)` (and `work(t)` over it while it works)"""
	def pose(t, extra):
		return {**b.waving(t, much, 1), **(extra(t) if extra else {})}
	b.clip('Idle_A', seconds, lambda t: pose(t, more))
	if work:
		b.clip('Work', 2, lambda t: pose(t, work))


@building()
def corpseheap(b):
	"""Supply: three ribs leaned together over a heap, a full net hung from where they meet, a hide thrown over it against the crows"""
	s = Stuffs([((0.95, -0.85, 0.75), 0.8, 0.5, False)], embers=0.25)
	Lair(b, s, 1.0).ground(2, 7, 0.0, 4, 0)
	# the cart they were brought in, tipped out: its bed on edge, a wheel still on it
	cart, worn_ = wood('#5b4b46', worn=0.9), wood('#75655b', worn=0.9)
	bed = at((-0.98, 0.62, 0.92), z=-52) @ at(x=66, y=8, size=1.5)
	b.put([plank(1.45, 0.20, 0.05, k, 0.10).moved(0, -0.42 + k * 0.21, 0).placed(bed) for k in range(5)], cart)
	b.put([plank(1.05, 0.10, 0.08, k + 7).turned(z=90).moved(x, 0, 0.06).placed(bed) for k, x in enumerate((-0.55, 0.5))], worn_)
	b.put([tube([(0.65, y, 0.04), (1.35, y * 0.9, 0.02), (1.85, y * 0.8, 0.10)], 0.035, 6, 2).placed(bed) for y in (-0.32, 0.32)], worn_)
	wheel = together([ring(0.40, 0.05, 16, 5), lathe([(0, -0.07), (0.08, -0.07), (0.08, 0.07), (0, 0.07)], 8).turned(x=90)] + [tube([(0, 0, 0), (math.cos(a) * 0.40, 0, math.sin(a) * 0.40)], 0.028, 5, 0) for a in np.linspace(0, 2 * math.pi, 9)[:-1]])
	b.many([wheel], worn_, [bed @ at((-0.30, 0.56, -0.12), z=4), at((-1.12, -0.66, 0.18), x=72, z=30, size=1.35)])
	b.put(grown([lump((0, 0.05, 0.02), (1.0, 0.95, 0.30))] + roots(9, 0.7, 1.15, 5, 0.12, 0.22), 0.07, 0.28, 3, 0.05, 1, 0.3), s.dark, fine=0.8)
	random = np.random.RandomState(12)
	wraps, bare = [shroud(), shroud('#a89a86'), shroud('#6f6468')], []
	for layer, (many, reach, up) in enumerate(((8, 0.62, 0.36), (6, 0.42, 0.66), (4, 0.24, 0.94), (2, 0.08, 1.18))):
		for i in range(many):
			angle = i / many * 360 + layer * 25 + random.uniform(-12, 12)
			a = math.radians(angle)
			place = at((math.cos(a) * reach, math.sin(a) * reach, up), z=angle + 90 + random.uniform(-28, 28)) @ at(x=random.uniform(-25, 25), y=random.uniform(-14, 14), size=random.uniform(0.60, 0.74))
			b.put(bundle(i % 3 + layer).placed(place), wraps[(i + layer) % 3])
			if (i + layer) % 3 == 0:
				# (a face the cloth has come off, looking up)
				bare.append(place @ at((-0.62, 0, 0.0), x=-78, z=-90, size=0.40))
	b.many([skull()], s.bone, bare)
	arm = together([tube([(0, 0, 0), (0.02, -0.05, 0.30), (0, -0.02, 0.56)], [0.05, 0.035, 0.045], 6, 2)] + [tube([(0, -0.02, 0.55), ((k - 1.5) * 0.05, -0.10, 0.68), ((k - 1.5) * 0.06, -0.19, 0.70)], [0.022, 0.018, 0.008], 5, 1) for k in range(4)])
	b.many([arm], s.old, [at((math.cos(a) * 0.66, math.sin(a) * 0.66, up), z=math.degrees(a) + 90) @ at(x=52) for a, up in ((-1.25, 0.55), (-2.3, 0.75), (0.2, 0.60), (-0.6, 0.95))])
	peak = (0.02, 0.10, 3.05)
	for i, (x, y) in enumerate(((-0.98, -0.42), (1.02, -0.30), (0.05, 1.05))):
		path = [(x, y, -0.1), (x * 1.18, y * 1.18, 1.0), (x * 0.80, y * 0.80, 2.15), (peak[0] + x * 0.05, peak[1] + y * 0.05, peak[2] + 0.02), (peak[0] - x * 0.30, peak[1] - y * 0.30, peak[2] + 0.42)]
		form, long = bowed(path, 0.125, 8, 5)
		b.put(form, s.rib(long))
	lashing = [at((peak[0], peak[1], peak[2] - 0.16 + k * 0.09), x=k * 7 - 10, y=k * 5) for k in range(4)]
	b.many([ring(0.17, 0.035, 12, 5).turned(x=90)], s.sinew, lashing)
	# the net, and what is in it
	net = b.hanging('net', (peak[0], peak[1] - 0.02, peak[2] - 0.15), (peak[0], peak[1] - 0.02, 1.25), 3)
	middle = np.array((peak[0], peak[1] - 0.02, 1.86))
	b.put(tube([(peak[0], peak[1] - 0.02, 2.95), (peak[0], peak[1] - 0.02, 2.42)], 0.03, 5, 0), s.sinew, on=net)
	for i in range(3):
		b.put(bundle(i).scaled(0.62).placed(at(middle + (0.12 * math.cos(i * 2.1), 0.12 * math.sin(i * 2.1), 0.02 * i), z=i * 60) @ at(y=72 + i * 9)), wraps[i], on=net)
	sack = []
	for i in range(8):
		a = i / 8 * 2 * math.pi
		sack.append(rope([(0, 0, 0.60), (math.cos(a) * 0.26, math.sin(a) * 0.26, 0.34), (math.cos(a + 0.2) * 0.37, math.sin(a + 0.2) * 0.37, -0.10), (math.cos(a + 0.4) * 0.22, math.sin(a + 0.4) * 0.22, -0.48), (0, 0, -0.58)], 0.022, 4, 4))
	sack += [ring(radius, 0.020, 14, 4).turned(x=90).moved(0, 0, up) for radius, up in ((0.31, 0.24), (0.38, -0.04), (0.33, -0.30))]
	b.put([part.to(middle) for part in sack], s.sinew, on=net)
	# the hide thrown over its back and one shoulder
	skinned(b, stretched([(-0.72, 0.16, 2.30), (-1.05, 0.55, 1.20), (-1.18, 0.72, 0.18)], [(0.55, 0.42, 2.42), (0.62, 1.02, 1.30), (0.72, 1.22, 0.22)], 10, 10, -0.16, 0.10, 3, 0.04, out=(-0.2, 1, 0.4)), s.hide)
	skinned(b, stretched([(-0.98, -0.42, 1.55), (-1.20, -0.48, 1.05), (-1.12, -0.50, 0.42)], [(-0.80, 0.30, 2.20), (-1.12, 0.40, 1.25), (-1.22, 0.62, 0.30)], 6, 8, 0.08, 0.10, 3, 0.04, out=(-1, -0.3, 0.6)), s.hide, (0, 0.55, 0.62))
	# what they carried, from every army there is
	b.put(lathe([(0, 0.10), (0.20, 0.07), (0.36, 0.0), (0.38, -0.03), (0.30, -0.02), (0, 0.04)], 14).placed(at((0.62, -0.86, 0.34), x=52, z=18)), metal('#4f8f8a', worn=0.8, dark='#28504f'))
	b.put(cut_out([(-0.22, 0.32), (0.22, 0.32), (0.26, 0), (0, -0.36), (-0.26, 0)], 0.07, 0.02).placed(at((-0.60, -0.92, 0.36), x=-38, z=-20)), metal('#7d4a34', worn=0.8, rust=0.9))
	for i, (place, turn) in enumerate((((0.28, -0.80, 0.55), (18, 30, 0)), ((-0.20, -0.72, 0.90), (28, -24, 10)))):
		blade = cut_out([(-0.035, 0), (0.035, 0), (0.03, 0.75), (0, 0.88), (-0.03, 0.75)], 0.025) + box(0.24, 0.05, 0.05, 0).moved(0, 0, -0.03) + tube([(0, 0, -0.24), (0, 0, 0)], 0.028, 5, 0)
		b.put(blade.turned(*turn).to(place), s.iron)
	post = [(0.95, -0.85, -0.05), (0.98, -0.87, 0.55)]
	b.put(tube(post, 0.05, 6, 0), s.old)
	b.put(skull().scaled(0.32).turned(x=-26, z=20).moved(0.98, -0.88, 0.50), s.bone)
	b.point('cold1', (0.98, -0.88, 0.78))
	b.point('light1', (0.9, -1.0, 0.95))
	b.point('smoke1', (0, 0.1, 1.5))
	b.point('fire1', (-0.2, -0.2, 1.2))
	breathing(b, 3, 6)


@building()
def flayingyard(b):
	"""Basic troops: three hides on frames of horn like sails, a fence of spikes, hooks, and the hole they come out of"""
	light = (0, 0.55, 0.95)
	s = Stuffs([(light, 0.9, 0.9, False), ((1.12, -1.05, 1.05), 0.9, 0.5, False)])
	Lair(b, s, 1.5).ground(6, 10, 0.75, 5, 3)
	# a tent of the plains it grew up through: the poles tied at their heads, the felt slid down them
	pole, felt_ = wood('#8a7565', worn=0.8, along='z'), close_by('felt', 0.7, 0.7)(cloth_paint)('#8f8375', worn=0.9)
	head = np.array((-1.12, 1.18, 2.75))
	feet = [(-2.05, 0.62, 0), (-1.95, 1.75, 0), (-0.95, 2.00, 0), (-0.45, 1.20, 0)]
	poles = [[tuple(head + (head - np.array(foot)) * 0.20 * (1 + 0.3 * k)), tuple(head), foot] for k, foot in enumerate(feet)]
	b.put([tube(line, 0.045, 6, 0) for line in poles], pole)
	b.many([ring(0.10, 0.025, 10, 5).turned(x=90)], s.sinew, [at(tuple(head + (0, 0, up)), x=9) for up in (-0.05, 0.0, 0.05)])
	for near, far, low_, high in ((3, 0, 0.30, 0.90), (0, 1, 0.34, 0.98), (1, 2, 0.52, 0.99)):
		b.put(stretched([tuple(head), feet[near]], [tuple(head), feet[far]], 7, 8, 0.10, 0.06, 3, 0.035, low_, high, (-1, -1 if near == 3 else 0.5 * near, 0.4)), felt_)
	lumps = [lump((0, 0.05, -0.02), (1.42, 1.35, 0.17)), lump((0, 1.10, 0.55), (1.05, 0.60, 0.85)), lump((-0.62, 0.95, 0.35), (0.62, 0.55, 0.60)), lump((0.62, 0.95, 0.35), (0.62, 0.55, 0.60))]
	lumps += roots(13, 1.0, 1.65, 8, 0.13, 0.22)
	den = at((0, 0.62, 0.72), x=-30)
	lumps.append(tube([tuple(den @ Vector((math.cos(a) * 0.52, -0.05, math.sin(a) * 0.50))) for a in np.linspace(0, 2 * math.pi, 13)], 0.15, 7, 0))
	body = grown(lumps, 0.07, 0.24, 4, 0.05, 3, 0.35)
	b.put(body.cut(lathe([(0, -0.8), (0.46, -0.8), (0.42, 0.10), (0.24, 0.46), (0, 0.48)], 14).turned(x=-90).placed(den)), s.flesh)
	throat(b, den @ at((0, -0.10, 0)), 0.45, 0.45, 0.52, False, 14)
	b.many([fang(1, 0.13), fang(1, 0.11, 0.2)], s.tooth, teeth_round(den @ at((0, -0.10, 0)), 0.50, 0.49, 11, 0.24, 3, 35))
	b.point('light1', tuple(den @ Vector((0, -0.4, 0))))
	# the frames: two horns that cross at their feet, a bar between, the hide laced to them
	frames_ = [((-0.98, 0.10, 0), 34, -24, 2.95, 1.0), ((0.98, 0.18, 0), -34, -24, 2.95, 1.0), ((0, 1.40, 0.7), 0, -14, 2.70, 0.92)]
	for i, (place, turn, tip, tall, wide) in enumerate(frames_):
		stand = at(place, z=turn) @ at(x=tip)
		sides = []
		for side in (-1, 1):
			path = [(side * 0.34, 0, -0.1), (side * 0.80 * wide, 0.05, tall * 0.30), (side * 0.86 * wide, 0, tall * 0.68), (side * 0.52 * wide, -0.16, tall)]
			path = [tuple(stand @ Vector(p)) for p in path]
			form, long = horned(path, 0.115, 8, 5)
			b.put(form, s.horn(long))
			sides.append(path[::-1])
		for up in (0.17, 0.86):
			reach = 0.62 * wide + (0.16 if up < 0.5 else 0.06)
			b.put(tube([tuple(stand @ Vector((-reach, 0.03, tall * up))), tuple(stand @ Vector((0, 0.06, tall * up - 0.02))), tuple(stand @ Vector((reach, 0.03, tall * up)))], 0.05, 6, 2), s.old)
		skin = stretched(sides[0], sides[1], 10, 12, 0.07, 0.17, 5, 0.035, 0.16, 0.80, tuple(stand.to_3x3() @ Vector((0, -1, 0))))
		skinned(b, skin, s.hide, (0, 0.80, 1.0))
		for path in sides:
			lashed(b, path, s.sinew, (0.20, 0.36, 0.52, 0.68), 0.085)
	# the fence
	random = np.random.RandomState(5)
	spikes = []
	for i in range(23):
		angle = math.radians(-58 + i * 296 / 22)
		if 60 < math.degrees(angle) < 120:
			continue
		spikes.append(at((math.cos(angle) * 1.42, math.sin(angle) * 1.40, -0.05), z=math.degrees(angle) + 90 + random.uniform(-20, 20)) @ at(x=16 + random.uniform(-9, 9), size=random.uniform(0.75, 1.2)))
	form, long = horned([(0, 0, 0), (0, 0.05, 0.35), (0, -0.05, 0.70), (0, -0.20, 0.95)], 0.09, 7, 3)
	b.many([form, form.turned(z=25).scaled(1, 1, 0.8)], s.horn(long), spikes)
	# the post with its hooks, beside the way out
	px, py = -0.62, -0.60
	b.put(tube([(px, py, -0.1), (px - 0.03, py - 0.02, 1.0), (px + 0.01, py, 1.85)], [0.11, 0.09, 0.08], 8, 3), s.old)
	b.put(skull('beast', 0.45).scaled(0.55).turned(x=-6, z=20).moved(px + 0.01, py + 0.02, 1.72), marrow(charred=0, burnt=0.8), fine=1.3)
	hooks = b.joint('hooks', (px, py - 0.01, 1.50))
	b.put(ring(0.26, 0.030, 12, 5).turned(x=90).moved(px, py - 0.01, 1.42), s.iron, on=hooks)
	for i in range(4):
		a = i * math.pi / 2 + 0.4
		x, y = px + math.cos(a) * 0.26, py - 0.01 + math.sin(a) * 0.26
		b.put(chain([(x, y, 1.42), (x, y, 1.12 - 0.08 * (i % 2))], 0.12, 0.018, sides=4), s.iron, on=hooks)
		b.put(tube([(0, 0, 0.05), (0, 0, -0.06), (0.05, 0, -0.13), (0.10, 0, -0.08), (0.10, 0, -0.01)], [0.018, 0.02, 0.02, 0.016, 0.004], 5, 2).turned(z=i * 70).moved(x, y, 1.08 - 0.08 * (i % 2)), s.iron, on=hooks)
	# the fire they work by
	b.put(tube([(1.10, -1.05, -0.05), (1.12, -1.05, 0.72)], 0.065, 7, 0), s.old)
	b.put(skull().scaled(0.42).turned(x=-26, z=24).moved(1.12, -1.05, 0.66), s.bone)
	b.point('cold1', (1.12, -1.05, 1.05))
	# hides rolled and piled
	rolls = [at((-0.98, -1.02, 0.16), y=90, z=12), at((-0.98, -0.80, 0.16), y=90, z=6), at((-0.97, -0.91, 0.36), y=90, z=9)]
	b.many([lathe([(0, 0), (0.12, 0.0), (0.125, 0.35), (0.12, 0.7), (0, 0.7)], 9).moved(0, 0, -0.35)], s.hide, rolls)
	b.point('door', (0, -1.3, 0.1))
	b.point('smoke1', (0, 1.1, 1.5))
	b.point('fire1', (-0.7, 0.3, 1.9))
	b.point('fire2', (0.7, 0.4, 1.9))
	breathing(b, 3, 5, lambda t: {'hooks': dict(turn=(2 * wave(t, 1), 2 * wave(t, 1, 0.3), 12 * wave(t, 1)))}, lambda t: {'hooks': dict(turn=(6 * wave(t, 2), 5 * wave(t, 2, 0.3), 30 * wave(t, 1)))})


@building()
def vowstone(b):
	"""Heroes: a hand as high as a house comes out of the ground and holds up a black stone, every promise ever made to them cut into it"""
	wide, tall = 1.72, 3.0
	middle = at((0, 0.10, 0.75), x=-17)
	s = Stuffs([(middle @ Vector((0, -0.9, 1.4)), 1.5, 0.7, False), ((-1.0, -0.95, 0.7), 0.8, 0.5, False), ((1.0, -0.95, 0.7), 0.8, 0.5, False)], embers=0.4)
	Lair(b, s, 1.5).ground(9, 9, 0.6, 4, 2)
	# the gravestones of those who were asked, from every country, crowded up to it
	graves = [cut_out([(-0.22, 0), (0.22, 0), (0.22, 0.52), (0.13, 0.68), (-0.13, 0.68), (-0.22, 0.52)], 0.11, 0.02), stone(0.34, 0.15, 0.80, 3, 0.03, 0.14), cut_out([(-0.07, 0), (0.07, 0), (0.07, 0.40), (0.24, 0.40), (0.24, 0.53), (0.07, 0.53), (0.07, 0.76), (-0.07, 0.76), (-0.07, 0.53), (-0.24, 0.53), (-0.24, 0.40), (-0.07, 0.40)], 0.10, 0.015)]
	random = np.random.RandomState(17)
	yard = [at((math.cos(a) * 1.68, 0.12 + math.sin(a) * 1.55, -0.10), z=math.degrees(a) + 90 + random.uniform(-25, 25)) @ at(x=random.uniform(-16, 10), y=random.uniform(-15, 15), size=random.uniform(1.6, 2.1)) for a in np.radians((-34, -8, 20, 62, 96, 128, 160, 188, 214))]
	b.many(graves, stone_paint('#86838a', '#57545f', worn=0.9), yard)
	# the stone
	outline = [(-0.80, 0.0), (0.74, 0.0), (0.86, 0.9), (0.80, 1.95), (0.88, 2.55), (0.46, 3.02), (0.12, 2.80), (-0.34, 3.10), (-0.84, 2.62), (-0.76, 1.6), (-0.88, 0.7)]
	slab = cut_out(outline, 0.34, 0.05).finer(1).roughened(0.03, 0.35, 4)
	b.put(split(slab).placed(middle), vowed(wide, tall), fine=1.6)
	# the hand: its palm behind the stone, the wrist going down into the ground, four fingers and a thumb round its edges
	fore = [strand([(side * 0.22, 1.05, -0.2), (side * 0.26, 0.95, 0.55), (side * 0.20, 0.72, 1.35)], [0.24, 0.21, 0.19, 0.18], 8) for side in (-1, 1)]
	palm = [lump(tuple(middle @ Vector((0, 0.46, 0.85))), (0.68, 0.26, 0.58), (-17, 0, 0))]
	fingers = []
	for i, (side, root, up, reach) in enumerate(((-1, 0.62, 1.95, 1.0), (-1, 0.55, 1.15, 0.95), (1, 0.62, 2.05, 1.0), (1, 0.55, 1.22, 0.95))):
		path = [(side * 0.30, 0.46, 0.75 + 0.35 * (i % 2 == 0)), (side * (root + 0.25), 0.48, up - 0.10), (side * 1.04, 0.10, up), (side * 0.92, -0.32, up - 0.03), (side * 0.52, -0.40, up - 0.10)]
		path = [tuple(middle @ Vector(p)) for p in path]
		fingers.append((path, side))
	thumb = [tuple(middle @ Vector(p)) for p in ((0.10, 0.46, 0.35), (0.42, 0.42, -0.20), (0.46, -0.05, -0.26), (0.34, -0.36, 0.02), (0.26, -0.36, 0.34))]
	fingers.append((thumb, 1))
	lumps = fore + palm + [strand(path, [0.20, 0.17, 0.165, 0.13, 0.11], 8, 4) for path, _ in fingers]
	for path, _ in fingers:
		lumps += [lump(p, 0.19) for p in path[1:4]]
	b.put(grown(lumps, 0.055, 0.26, 3, 0.03, 6, 0.3), flesh(fires=s.fires, embers=0.35))
	for path, side in fingers:
		last = np.array(path[-1])
		way = unit(last - np.array(path[-2]))
		out = np.array(middle.to_3x3() @ Vector((0, -1, 0)))
		form, long = horned([tuple(last - way * 0.05), tuple(last + way * 0.20 + out * 0.02), tuple(last + way * 0.40 - out * 0.10)], 0.105, 7, 4)
		b.put(form, s.horn(long))
	# what it came up through
	b.put(grown([lump((0, 0.75, 0.02), (1.05, 0.80, 0.42)), lump((0, -0.25, -0.02), (1.25, 1.05, 0.22))] + roots(12, 0.8, 1.6, 3, 0.14, 0.3), 0.075, 0.25, 4, 0.06, 2, 0.35), s.dark)
	plates = [at((math.cos(a) * 1.02, 0.55 + math.sin(a) * 0.85, 0.12), z=math.degrees(a) + 90) @ at(x=32) for a in np.radians((-20, 15, 48, 85, 122, 160, 198))]
	b.many([stone(0.62, 0.16, 0.55, k, 0.05, 0.16) for k in range(3)], s.rock, plates)
	# from its fingers, by the hair: those who asked for their promise back
	for i, (x, y, z, long) in enumerate(((-1.10, -0.36, 1.80, 0.62), (1.12, -0.36, 1.92, 0.80), (1.06, -0.30, 1.08, 0.40))):
		top = middle @ Vector((x, y, z))
		foot = top + Vector((0, 0, -long))
		line = b.hanging('vow%d' % i, top, foot, 3)
		b.put(tube([tuple(top), tuple((top + foot) / 2 + Vector((0.02, 0, 0))), tuple(foot)], 0.022, 5, 2), s.sinew, on=line)
		b.put(skull().scaled(0.36).turned(x=-24, z=-14 + 16 * i).moved(foot[0], foot[1], foot[2] - 0.33), s.bone, on=line)
	# hides hauled tight from its edges to horns in the ground: it stands like something with wings
	for side in (-1, 1):
		edge = [tuple(middle @ Vector(p)) for p in ((side * 0.80, 0.26, 2.78), (side * 0.80, 0.30, 1.9), (side * 0.84, 0.30, 0.9), (side * 0.80, 0.30, 0.05))]
		stay = [(side * 1.02, 0.95, 3.35), (side * 1.50, 0.62, 2.55), (side * 1.62, 0.30, 1.35), (side * 1.42, 0.12, -0.05)]
		form, long = horned(stay[::-1], 0.13, 8, 5)
		b.put(form, s.horn(long))
		skinned(b, stretched(edge, stay, 9, 11, 0.12, 0.17, 4, 0.04, 0.10, 0.86, (side * 0.2, -1, 0.4)), s.hide, (side * 1.12, 1.55, 0.55))
		lashed(b, stay, s.sinew, (0.24, 0.42, 0.60, 0.76), 0.085)
	# the bowls before it, and three who were left there, looking up at it still
	for i, side in enumerate((-1, 1)):
		b.put(tube([(side * 1.02, -0.98, -0.05), (side * 1.04, -1.0, 0.42)], [0.10, 0.06], 7, 0), s.old)
		b.put(skull().scaled(0.38).turned(x=-26, z=side * 18).moved(side * 1.04, -1.0, 0.36), s.bone)
		b.point('cold%d' % (i + 1), (side * 1.04, -1.0, 0.72))
	b.many([skull()], s.bone, [at((x, y, 0.10), x=-42, z=z, size=0.32) for x, y, z in ((-0.42, -1.02, -24), (0.05, -1.12, 8), (0.46, -0.98, 30))])
	b.point('light1', middle @ Vector((0, -0.8, 1.6)))
	b.point('ember1', middle @ Vector((-0.2, -0.3, 1.7)))
	b.point('ember2', middle @ Vector((0.3, -0.3, 1.1)))
	b.point('smoke1', (0, 0.6, 3.2))
	b.point('fire1', (0.3, 0.2, 3.2))
	breathing(b, 3, 6, None, lambda t: {})


@building()
def bonemill(b):
	"""Upgrades: a wheel of jaws and shins that grinds in a trough of itself, a hopper that was a skull, the meal under it"""
	s = Stuffs([((0, -0.10, 0.55), 0.9, 0.9, False)])
	Lair(b, s, 1.5).ground(12, 9, 0.5, 7, 1)
	b.put(grown([lump((0, 0.15, -0.02), (1.40, 1.25, 0.24)), lump((0, 0.95, 0.42), (0.95, 0.52, 0.62)), lump((-1.02, 0.42, 0.40), (0.42, 0.55, 0.60)), lump((1.02, 0.42, 0.40), (0.42, 0.55, 0.60))] + roots(12, 1.0, 1.65, 9, 0.13, 0.25), 0.07, 0.26, 4, 0.05, 7, 0.35), s.flesh)
	hub = np.array((0, 0.05, 1.88))
	# two thighs of something, and the axle that lies in their heads
	for side in (-1, 1):
		path = [(side * 1.12, 0.55, -0.1), (side * 0.98, 0.35, 0.95), (side * 0.80, 0.08, 1.88)]
		b.put(tube(path, [0.24, 0.15, 0.14, 0.17], 10, 5), s.bone)
		b.put(tube([(side * 0.94, -0.82, -0.1), (side * 0.88, -0.42, 0.95), (side * 0.80, 0.02, 1.84)], [0.17, 0.11, 0.13], 9, 4), s.old)
		b.put(together([lump((side * 0.80, 0.18, 1.98), (0.19, 0.17, 0.19)), lump((side * 0.80, -0.10, 1.98), (0.18, 0.16, 0.17))]), s.bone)
		for share in (0.0, 0.10, 0.20):
			b.put(ring(0.21, 0.035, 12, 5).turned(z=90).moved(side * (0.70 + share), 0.05, 1.90), s.sinew)
	wheel = b.joint('wheel', hub)
	b.put(tube([tuple(hub - (1.05, 0, 0)), tuple(hub + (1.05, 0, 0))], 0.095, 9, 0), s.old, on=wheel)
	b.put(lathe([(0.10, -0.24), (0.30, -0.22), (0.34, 0), (0.30, 0.22), (0.10, 0.24)], 12).turned(y=90).to(hub), s.iron, on=wheel)
	reach = 1.22
	rim = [at(hub) @ at(x=360 * i / 16) @ at((0, 0, reach)) for i in range(16)]
	block = box(0.40, 0.50, 0.24, 0.05).moved(0, 0, -0.12).finer().roughened(0.03, 0.25, 2)
	b.many([block, block.scaled(1.05, 1, 0.9)], marrow(charred=0, burnt=0.45), rim, on=wheel)
	for x in (-0.215, 0.215):
		b.put(ring(reach - 0.02, 0.035, 32, 5).turned(z=90).to(hub + (x, 0, 0)), s.iron, on=wheel)
	b.many([fang(0.25, 0.085, 0.35), fang(0.22, 0.10, 0.1)], s.tooth, [at(hub) @ at(x=360 * (i + 0.5) / 16) @ at(((0.10 if i % 2 else -0.10), 0, reach + 0.08)) for i in range(16)], on=wheel)
	shin = tube([(0, 0, 0.26), (0, 0, 0.42), (0, 0, 0.88), (0, 0, reach - 0.08)], [0.10, 0.055, 0.052, 0.10], 7, 3)
	b.many([shin], s.old, [at(hub) @ at(x=360 * i / 8 + 11) for i in range(8)], on=wheel)
	# the trough
	bed = lathe([(1.36, -0.40), (1.50, -0.40), (1.50, 0.40), (1.36, 0.40)], 26, turn=150).turned(y=90).turned(x=195)
	bed = sheet(lambda u, v: np.stack([(v - 0.5) * 0.96, hub[1] - np.cos(math.radians(22) + u * math.radians(136)) * 1.52, hub[2] - np.sin(math.radians(22) + u * math.radians(136)) * 1.52], -1), 14, 3, 0.12)
	if bed.normals()[len(bed.points) // 8] @ (0, 0, 1) < 0:
		bed = sheet(lambda u, v: np.stack([(0.5 - v) * 0.96, hub[1] - np.cos(math.radians(22) + u * math.radians(136)) * 1.52, hub[2] - np.sin(math.radians(22) + u * math.radians(136)) * 1.52], -1), 14, 3, 0.12)
	b.put(bed, s.rock)
	for x in (-0.50, 0.50):
		teeth = [at((x, hub[1] - math.cos(a) * 1.46, hub[2] - math.sin(a) * 1.46)) @ at(x=math.degrees(a) - 90) for a in np.radians(np.linspace(26, 154, 11))]
		b.many([stone(0.13, 0.30, 0.30, 4, 0.03, 0.12).moved(0, 0, -0.08)], s.rock, teeth)
	# the meal, and what glows where it is ground
	b.put(boulder(1.0, 0.85, 0.42, 3, 2, 2, 0.3).roughened(0.04, 0.16).moved(0, -1.12, 0.05), ground_meal())
	b.put(lump((0, -0.02, 0.40), (0.42, 0.55, 0.10)), coals(0.10))
	b.point('dust1', (0, -0.95, 0.55))
	b.point('ember1', (0, -0.3, 0.6))
	b.point('light1', (0, -0.8, 1.0))
	# the hopper over it
	head = skull('beast', 0.45).scaled(1.15).turned(x=16).moved(0.0, 1.20, 2.92)
	b.put(head, marrow(charred=0, burnt=0.8), fine=1.3)
	for side in (-1, 1):
		form, long = horned([(side * 0.28, 1.28, 3.72), (side * 0.95, 1.42, 3.88), (side * 1.22, 1.10, 4.50)], 0.14, 8, 5)
		b.put(form, s.horn(long))
		b.put(tube([(side * 0.55, 1.35, 0.4), (side * 0.42, 1.38, 2.0), (side * 0.24, 1.32, 3.40)], [0.15, 0.11, 0.10], 8, 3), s.old)
	# the hide over the works, from the thighs back over the skull's shoulders
	for side in (-1, 1):
		near = [(side * 0.86, 0.20, 2.15), (side * 1.08, 0.42, 1.45), (side * 1.22, 0.62, 0.62)]
		far = [(side * 0.30, 1.40, 3.30), (side * 0.86, 1.52, 1.95), (side * 1.02, 1.50, 0.72)]
		skinned(b, stretched(near, far, 8, 9, 0.12, 0.13, 4, 0.04, out=(side, 0.2, 0.8)), s.hide, (0, 0.62, 0.70))
	# the mill whose work it does now: two of its sails still on their shaft, behind, the canvas rotted off the laths
	lath, canvas = wood('#6b5d55', worn=0.9), close_by('weave', 0.7, 0.7)(cloth_paint)('#857e76', worn=0.9)
	for turn, long in ((-38, 2.9), (52, 2.1)):
		arm = at((0.05, 1.72, 2.55), x=-8, y=turn)
		b.put(box(0.13, 0.10, long, 0.02).placed(arm), lath)
		many = int(long / 0.34)
		b.put([plank(0.62 - 0.12 * ((k * 3) % 3), 0.05, 0.05, k, 0.10).moved(0.30, -0.02, 0.62 + k * 0.34).placed(arm) for k in range(many - 1)], lath)
		b.put([box(0.05, 0.05, long - 0.75 - 0.5 * k, 0).moved(0.30 + 0.26 * k, -0.02, 0.55).placed(arm) for k in range(2)], lath)
		left, right = ([tuple(arm @ Vector((x, -0.06, z))) for z in (long - 0.1, long * 0.7, long * 0.42)] for x in (0.05, 0.54))
		skinned(b, stretched(left, right, 6, 8, 0.05, 0.16, 3, 0.025, 0.0, 0.9, (0, -1, 0)), canvas)
	# ground and to be ground
	b.many([tube([(0, 0, -0.36), (0, 0.02, 0), (0, 0, 0.36)], [0.10, 0.05, 0.045, 0.05, 0.10], 7, 3)], s.bone, [at((1.12 + 0.07 * (i % 3), -0.92 + 0.11 * (i % 4), 0.14 + 0.09 * (i // 4)), x=90, z=i * 37) for i in range(9)])
	b.many([skull()], s.bone, [at((-1.12, -0.95, 0.10), x=-32, z=-25, size=0.42), at((-0.85, -1.18, 0.07), x=-38, z=20, size=0.38), at((-1.04, -1.02, 0.44), x=-34, z=5, size=0.38)])
	b.point('door', (0, -1.6, 0.1))
	b.point('smoke1', (0, 0.9, 3.3))
	b.point('fire1', (0.5, 0.9, 2.3))
	breathing(b, 6, 5, lambda t: {'wheel': dict(turn=(45 * t, 0, 0))}, lambda t: {'wheel': dict(turn=(90 * t, 0, 0), move=(0, 0, 0.012 * wave(t, 8)))})


@building()
def choiroftongues(b):
	"""Magic: seven throats grown out of one body, each open to the sky and each saying something else"""
	throats = [
		((0.0, 0.55, 0.9), (0.05, 0.75, 2.2), (0.0, 0.30, 3.75), 0.40), ((-0.55, 0.40, 0.8), (-0.85, 0.65, 1.8), (-0.95, 0.10, 2.85), 0.32),
		((0.55, 0.42, 0.8), (0.88, 0.70, 1.9), (0.98, 0.18, 3.10), 0.33), ((-0.70, -0.25, 0.5), (-1.12, -0.25, 1.1), (-1.18, -0.72, 1.75), 0.27),
		((0.68, -0.25, 0.5), (1.10, -0.20, 1.05), (1.20, -0.68, 1.62), 0.26), ((-0.10, -0.35, 0.6), (-0.22, -0.30, 1.4), (-0.30, -0.82, 2.05), 0.30),
		((0.30, -0.30, 0.6), (0.42, -0.42, 1.0), (0.48, -1.02, 1.32), 0.23)
	]
	s = Stuffs([((x, y - 0.25, z + 0.25), 0.40 + wide * 0.5, 0.30, False) for _, _, (x, y, z), wide in throats])
	Lair(b, s, 1.5).ground(15, 9, 0.4, 4, 2)
	# the gable of a chapel it grew up in: one window of it stands, the stone lace still in it, no glass
	chapel = at((-0.10, 1.32, -0.05), x=-6, size=1.25)
	front = cut_out([(-1.25, 0), (1.25, 0), (1.25, 1.55), (0.85, 1.75), (0.62, 2.55), (0.0, 3.05), (-0.40, 2.70), (-0.62, 2.10), (-1.25, 1.85)], 0.24, 0.02).finer(1)
	light_ = cut_out([(-0.52, 0.5), (0.52, 0.5), (0.52, 1.50), (0.36, 2.02), (0.0, 2.38), (-0.36, 2.02), (-0.52, 1.50)], 1.0)
	pale = stone_paint('#8d8a92', '#5b5964', worn=0.9)
	b.put(split(front.cut(light_).cut(boulder(0.9, 1.0, 1.0, 4, 8, 1).moved(1.05, 0, 1.75))).placed(chapel), pale)
	lace = [tube([(x, 0, 0.45), (x, 0, 1.55), (x * 0.4, 0, 2.05)], 0.045, 5, 2) for x in (-0.18, 0.18)] + [ring(0.17, 0.040, 12, 5).moved(0, 0, 1.95), tube([(-0.52, 0, 1.18), (0.52, 0, 1.18)], 0.035, 5, 0)]
	b.put([part.placed(chapel) for part in lace], pale)
	lumps = [lump((0, 0.25, 0.35), (1.05, 0.90, 0.85)), lump((0, 0.05, 0.05), (1.35, 1.20, 0.35))] + roots(13, 0.9, 1.65, 6, 0.15, 0.4)
	b.put(grown(lumps, 0.075, 0.28, 4, 0.07, 4, 0.35), s.flesh)
	for i, (foot, middle, top, wide) in enumerate(throats):
		sway = b.hanging('throat%d' % i, foot, top, 3)
		way = unit(np.array(top) - np.array(middle)) * 0.45 + np.array((0, -0.62, 0.55))
		mouth = stands(top, tuple(way), (0, -1, -0.6))
		path = [foot, middle, tuple(np.array(top) - unit(way) * 0.22), tuple(np.array(top) + unit(way) * 0.05)]

		def corded(a, share, seed=i):
			return 1 + 0.10 * np.sin(a * 5 + seed) + 0.05 * math.sin(share * 60)
		b.put(tube(path, [wide * 1.15, wide * 0.72, wide * 0.62, wide * 0.80, wide * 0.95], 14, 6, 1.0, 50, False, corded), s.flesh, on=sway)
		# the lips, the teeth in them, the light down it
		lips = lathe([(0.62, -0.30), (0.92, -0.12), (1.22, 0.10), (1.30, 0.26), (1.16, 0.36), (0.98, 0.28), (0.84, 0.02), (0.62, -0.18)], 15, smooth=1, form=lambda a, share, seed=i: 1 + 0.09 * np.sin(a * 3 + seed * 2)).scaled(wide)
		b.put(lips.placed(mouth), s.dark, on=sway)
		inside = lathe([(0, -1.70), (0.22, -1.66), (0.44, -1.05), (0.60, -0.45), (0.86, 0.06)], 13, smooth=2).flipped().scaled(wide)
		b.put(inside.placed(mouth), gullet(mouth @ Vector((0, 0, -1.62 * wide)), mouth @ Vector((0, 0, 0.05 * wide))), on=sway, fine=1.3)
		ring_ = [mouth @ at((math.cos(a) * wide * 1.02, math.sin(a) * wide * 1.02, 0.24 * wide)) @ at(z=math.degrees(a) + 90) @ at(x=-30, size=(wide ** 0.5 * 0.62, wide ** 0.5 * 0.62, wide * (0.80 + 0.45 * abs(math.sin(a * 2.5 + i))))) for a in np.linspace(0, 2 * math.pi, 12)[:-1]]
		b.many([fang(1, 0.14)], s.tooth, ring_, on=[sway] * len(ring_))
		# its tongue
		long = wide * 3.6 + 0.15 * (i % 3)
		lip = np.array(mouth @ Vector((0, -wide * 1.12, wide * 0.36)))
		line = curve(np.array([tuple(mouth @ Vector((0, wide * 0.1, -wide * 0.30))), tuple(lip), tuple(lip + (0, -0.15, -0.10)), tuple(lip + (0.03, -0.14, -long * 0.55)), tuple(lip + (0.10 * (-1) ** i, -0.24, -long))]), 5)
		share = np.linspace(0, 1, len(line))

		def licked(u, v, line=line, share=share, wide=wide):
			side = (u - 0.5) * 2
			broad = wide * np.interp(v, (0, 0.3, 0.7, 0.92, 1), (0.40, 0.52, 0.44, 0.26, 0.05))
			x, y, z = (np.interp(v, share, line[:, k]) for k in range(3))
			return np.stack([x + side * broad, y + 0.06 * np.abs(side) ** 2, z + 0.07 * np.abs(side) ** 2 * (1 - v)], -1)
		b.put(sheet(licked, 5, 12, 0.05), owned_tongue(long * 1.3) if i % 3 == 0 else tongue(long * 1.3), on=sway, team=i % 3 == 0, fine=1.1)
		if i < 3:
			b.point('voice%d' % (i + 1), tuple(mouth @ Vector((0, 0, wide * 0.3))), on='throat%d.2' % i)
			for up in (0.38, 0.62):
				here = np.array(foot) * (1 - up) + np.array(top) * up + np.array((0, 0.16, 0))
				b.put(ring(wide * 0.80, 0.035, 14, 5).turned(x=90).to(here), s.sinew, on=sway)
	b.point('light1', (0, -0.3, 3.9))
	b.point('light2', (-0.3, -1.3, 2.0))
	b.point('door', (0, -1.6, 0.1))
	b.point('smoke1', (0.3, 0.5, 1.8))
	b.point('fire1', (-0.4, 0.3, 1.6))

	def swayed(t, much):
		poses = {}
		for i, hanging in enumerate(b.hangings):
			poses.update(hanging.waving(t, much, 1, i * 0.29 % 1, 0.9))
		return poses
	b.clip('Idle_A', 4, lambda t: swayed(t, 4.5))
	b.clip('Work', 2, lambda t: swayed(t, 9))


@building()
def stitchingfloor(b):
	"""Advanced troops: a hide pegged out as a floor, somebody large on it who is not finished, three arms of bone with needles over them"""
	s = Stuffs([((-0.1, -0.35, 1.05), 0.9, 0.9, False), ((-1.2, -1.05, 1.0), 0.8, 0.5, False)])
	Lair(b, s, 1.5).ground(18, 8, 0.5, 4, 2)
	# from the moths' wood: cocoons it took for their thread, one of them opened, hung in the fork of a dead birch
	silk = close_by('silk', 0.7, 0.7)(cloth_paint)('#a9a4a6', worn=0.6)
	trunk = [(-1.42, 0.92, -0.1), (-1.52, 1.12, 1.1), (-1.36, 1.20, 2.3), (-1.66, 1.05, 3.55)]
	b.put([tube(trunk, [0.17, 0.13, 0.10, 0.03], 8, 3), tube([trunk[2], (-1.05, 1.05, 2.95), (-0.80, 0.70, 3.35)], [0.085, 0.055, 0.02], 6, 3), tube([trunk[1], (-1.85, 0.75, 1.85), (-1.95, 0.35, 2.40)], [0.085, 0.05, 0.02], 6, 3)], wood('#7b7478', worn=1.0, along='z'))
	for k, (x, y, z, size) in enumerate(((-0.88, 0.80, 3.08, 1.25), (-1.92, 0.42, 2.22, 0.95), (-1.58, 1.05, 3.05, 0.75))):
		form = lathe([(0.0, -1.02), (0.13, -0.98), (0.27, -0.66), (0.28, -0.36), (0.15, -0.08), (0.03, 0.06), (0.0, 0.12)], 12, smooth=2).roughened(0.02, 0.2, k)
		if k == 0:
			form = split(form.cut(lump((0.05, -0.34, -0.50), (0.12, 0.20, 0.30))))
		b.put(form.scaled(size).moved(x, y, z), silk)
	b.put(grown([lump((0, 0.0, 0.05), (1.40, 1.30, 0.34)), lump((0, 1.15, 0.55), (0.80, 0.42, 0.70))] + roots(12, 1.0, 1.65, 13, 0.14, 0.3), 0.075, 0.25, 4, 0.05, 9, 0.35), s.dark)
	# the floor: a hoop of ribs, the hide laced into it
	hoop = [(math.cos(a) * 1.42, math.sin(a) * 1.22 - 0.05, 0.52 + 0.05 * math.sin(a * 5)) for a in np.linspace(0, 2 * math.pi, 25)]
	for i in range(4):
		form, long = bowed(hoop[i * 6:i * 6 + 7], 0.095, 7, 2)
		b.put(form, s.rib(long))

	def floor(u, v):
		x, y = (u - 0.5) * 2, (0.5 - v) * 2
		a, far = np.arctan2(y, x), np.maximum(np.abs(x), np.abs(y))
		pulled = far * (1.32 - 0.12 * np.abs(np.sin(a * 6)) * far)
		return np.stack([np.cos(a) * pulled, np.sin(a) * pulled * 0.86 - 0.05, 0.50 - 0.09 * (1 - far ** 2)], -1)
	skinned(b, sheet(floor, 14, 14, 0.04), s.hide)
	laces = []
	for i in range(12):
		a = (i + 0.0) / 12 * 2 * math.pi
		spot = (math.cos(a) * 1.36, math.sin(a) * 1.17 - 0.05, 0.53)
		laces.append(at(spot, z=math.degrees(a)))
	b.many([tube([(-0.12, 0, -0.03), (0, 0, 0.09), (0.13, 0, -0.03)], 0.028, 5, 2)], s.sinew, laces)
	# who lies on it: a great body, its chest open and lit, an arm not yet on
	lying = at((-0.08, 0.0, 0.62), z=-24)
	torso = [lump((0, 0.32, 0.10), (0.46, 0.40, 0.25)), lump((0, -0.18, 0.06), (0.34, 0.36, 0.20)), lump((0, 0.78, 0.10), (0.17, 0.20, 0.17))]
	torso += [lump((side * 0.42, 0.46, 0.12), (0.22, 0.20, 0.19)) for side in (-1, 1)]
	torso += [strand([(-0.46, 0.46, 0.12), (-0.78, 0.16, 0.08), (-0.80, -0.30, 0.08)], [0.17, 0.15, 0.11, 0.08], 8)]
	torso += [strand([(side * 0.18, -0.42, 0.06), (side * 0.28, -0.85, 0.12), (side * 0.27, -1.16, 0.03)], [0.19, 0.17, 0.12, 0.10], 8) for side in (-1, 1)]
	b.put(grown(torso, 0.05, 0.35, 3, 0.02, 2, 0.2).placed(lying), flesh('#5d4a53', embers=0.6, fires=s.fires, ash=0.9), fine=1.3)
	chest = lying @ at((0.0, 0.26, 0.335))
	b.put(lump((0, 0, 0), (0.13, 0.30, 0.05)).placed(chest), coals(0.08))
	for side in (-1, 1):
		b.many([bowed([(side * 0.05, 0, 0.0), (side * 0.12, 0, 0.13), (side * 0.27, 0, 0.10)], 0.035, 6, 3)[0]], s.bone, [chest @ at((0, y, 0), size=0.9 + 0.1 * (k % 2)) for k, y in enumerate((-0.22, -0.08, 0.06, 0.20))])
	seams = staples([lying @ Vector(p) for p in ((-0.30, -0.16, 0.24), (0.0, -0.12, 0.30), (0.30, -0.16, 0.24))], (0, 0, 1), 0.15, 0.12) + staples([lying @ Vector(p) for p in ((-0.36, 0.30, 0.30), (-0.44, 0.48, 0.32), (-0.36, 0.64, 0.26))], (0, 0, 1), 0.14, 0.11, 2)
	b.many([stitch()], s.sinew, seams)
	for side in (-1, 1):
		form, long = horned([(side * 0.10, 0.84, 0.18), (side * 0.30, 0.98, 0.24), (side * 0.32, 1.22, 0.34)], 0.06, 7, 4)
		b.put(form.placed(lying), s.horn(long))
	loose = [strand([(0.0, 0.0, 0), (0.12, -0.40, 0.05), (0.02, -0.82, 0.0)], [0.18, 0.16, 0.11, 0.09], 8)] + [strand([(0.02 + k * 0.05, -0.80, 0), (0.05 + k * 0.10, -1.02, 0.05), (0.05 + k * 0.10, -1.10, -0.02)], [0.04, 0.035, 0.03], 5) for k in (-1, 0, 1)]
	b.put(grown(loose, 0.045, 0.4, 3, 0.015, 3, 0.2).placed(lying @ at((0.80, 0.42, 0.06), z=12)), flesh('#5d4a53', embers=0.3, fires=s.fires, ash=0.9))
	# the arms that sew: out of the hump behind, over the table, each at its own work
	self_arms = []
	for i, (root, elbow, wrist) in enumerate((((-0.42, 1.18, 0.95), (-1.02, 0.95, 2.45), (-0.36, 0.22, 1.72)), ((0.02, 1.28, 1.10), (0.12, 1.15, 3.05), (0.10, -0.02, 2.02)), ((0.45, 1.18, 0.95), (1.15, 0.85, 2.30), (0.62, -0.18, 1.62)))):
		b.put(tube([root, tuple((np.array(root) + elbow) / 2 + (0, 0.10, 0)), elbow], [0.15, 0.085, 0.13], 8, 4), s.bone)
		b.put(lump(elbow, (0.15, 0.15, 0.15)), s.dark)
		arm = b.joint('arm%d' % i, elbow)
		b.put(tube([elbow, tuple((np.array(elbow) + wrist) / 2 + (0, 0, 0.16)), wrist], [0.12, 0.075, 0.08], 8, 4), s.bone, on=arm)
		b.put(lump(wrist, (0.10, 0.10, 0.10)), s.dark, on=arm)
		for k in (-1, 1):
			b.put(tube([wrist, (wrist[0] + k * 0.10, wrist[1] - 0.10, wrist[2] - 0.10), (wrist[0] + k * 0.02, wrist[1] - 0.04, wrist[2] - 0.30)], [0.05, 0.045, 0.012], 6, 3), s.horn(0.35), on=arm)
		needle = tube([(wrist[0], wrist[1] - 0.05, wrist[2] - 0.02), (wrist[0] + 0.04, wrist[1] - 0.10, wrist[2] - 0.42), (wrist[0], wrist[1] - 0.02, wrist[2] - 0.86)], [0.032, 0.030, 0.006], 6, 3)
		b.put(needle, metal('#b9bcc8', worn=1.0, shine=True), on=arm)
		b.put(rope([(wrist[0], wrist[1] - 0.05, wrist[2]), (wrist[0] - 0.2, wrist[1] + 0.3, wrist[2] + 0.1), (elbow[0], elbow[1] - 0.1, elbow[2] + 0.05)], 0.018, 5, 5), s.sinew, on=arm)
		self_arms.append(arm)
	spine(b, [(0, 1.05, 1.35), (0, 1.42, 1.20), (0, 1.60, 0.65), (0, 1.62, 0.0)], 0.42, s.bone, (0, 0.6, 1), taper=0.8)
	# thread on shin bones, and the lamp
	for i, (x, y) in enumerate(((1.28, -0.98), (1.45, -0.62))):
		b.put(tube([(x, y, -0.02), (x, y, 0.78 - 0.1 * i)], [0.05, 0.04, 0.06], 6, 2), s.old)
		b.put(lathe([(0.05, 0.16), (0.17, 0.18), (0.13, 0.36), (0.17, 0.54), (0.05, 0.56)], 10, smooth=1).moved(x, y, 0), s.sinew)
	b.put(tube([(-1.22, -1.05, -0.05), (-1.24, -1.05, 0.62)], 0.06, 7, 0), s.old)
	b.put(skull().scaled(0.40).turned(x=-26, z=-24).moved(-1.24, -1.05, 0.56), s.bone)
	b.point('cold1', (-1.24, -1.05, 0.94))
	b.point('light1', (0, -0.4, 1.3))
	b.point('ember1', tuple(chest.translation))
	b.point('door', (0, -1.6, 0.1))
	b.point('smoke1', (0, 1.1, 1.5))
	b.point('fire1', (0.5, 0.6, 0.9))

	def sewing(t, much):
		return {arm: dict(turn=(much * wave(t, 1 + (k == 1), k * 0.33), 0, much * 0.6 * wave(t, 1, k * 0.4))) for k, arm in enumerate(self_arms)}
	breathing(b, 3, 5, lambda t: sewing(t, 3), lambda t: sewing(t, 11))


@building()
def birthingpit(b):
	"""Heavy units: a sac as big as a wagon hung in a cage of ribs over its own water, somebody in it who turns over now and then"""
	middle = np.array((0.0, 0.05, 1.72))
	s = Stuffs([(tuple(middle), 1.7, 0.85, False)])
	Lair(b, s, 1.5).ground(21, 9, 0.6, 5, 3)
	# the village well it began in: a side of its curb still laid, the posts of its roof gone over
	curb = [stone(0.44, 0.26, 0.24, k, 0.04, 0.14) for k in range(3)]
	laid = [at((math.cos(a) * 1.50, math.sin(a) * 1.44, 0.02 + 0.24 * row), z=math.degrees(a) + 90) for row in range(3) for a in np.radians(np.arange(128 + 9 * (row % 2) + row * 7, 236 - row * 16, 18))]
	b.many(curb, stone_paint('#86838a', '#5a5762', worn=0.9), laid)
	post = wood('#645349', worn=0.9)
	b.put([plank(2.7, 0.15, 0.13, 1, 0.12).turned(y=-90).turned(x=5, y=-9).to((-1.72, 0.42, 1.3)), plank(1.8, 0.15, 0.13, 2, 0.25).turned(y=-90).turned(x=-4, y=-17).to((-1.55, -0.62, 0.85)), plank(1.5, 0.12, 0.10, 3, 0.1).turned(z=78).turned(x=-19).to((-1.88, 0.02, 2.25))], post)
	rim = [(math.cos(a) * 1.18, math.sin(a) * 1.10, 0.18) for a in np.linspace(0, 2 * math.pi, 19)]
	lumps = [tube(rim, 0.34, 9, 0)] + [lump((math.cos(a) * 1.20, math.sin(a) * 1.12, 0.25), 0.30 + 0.06 * (k % 3)) for k, a in enumerate(np.linspace(0, 2 * math.pi, 12)[:-1])] + roots(13, 1.05, 1.75, 2, 0.15, 0.3)
	b.put(grown(lumps, 0.075, 0.30, 4, 0.07, 3, 0.35), s.flesh)
	b.put(pool_(1.02, 18).moved(0, 0, 0.20), coals(0.30), fine=0.8)
	# the cage
	lines = []
	many = 9
	for i in range(many):
		angle = math.radians(90 + 360 * i / many)
		x, y = math.cos(angle), math.sin(angle)
		front = y < -0.55
		top = (x * 0.10, y * 0.10 + 0.05, 3.62)
		path = [(x * 1.22, y * 1.14, 0.10), (x * 1.52, y * 1.42, 1.25), (x * 1.18, y * 1.10, 2.65), (x * 0.45, y * 0.42 + 0.02, 3.48), top]
		if front:
			# (the front ones have opened)
			path = [(x * 1.22, y * 1.14, 0.10), (x * 1.55, y * 1.50, 0.75), (x * 1.72, y * 1.55, 1.40), (x * 1.55, y * 1.30, 1.95)]
		form, long = bowed(path, 0.125, 8, 5)
		b.put(form, s.rib(long))
		lines.append((path[::-1], front))
	for i in range(many):
		(near, f1), (far, f2) = lines[i], lines[(i + 1) % many]
		if f1 or f2:
			continue
		out = (np.array(near[1]) + far[1]) / 2 - middle
		skinned(b, stretched(near, far, 7, 9, 0.10, 0.12, 4, 0.04, 0.16, 0.56 + 0.14 * (i % 2), tuple(out + (0, 0, 0.4))), s.hide)
		lashed(b, near, s.sinew, (0.3, 0.5), 0.105)
	knot = grown([lump((0, 0.05, 3.62), (0.32, 0.32, 0.22))] + [strand([(math.cos(a) * 0.12, math.sin(a) * 0.12, 3.6), (math.cos(a) * 0.34, math.sin(a) * 0.34, 3.35), (math.cos(a) * 0.36, math.sin(a) * 0.36, 2.9)], [0.09, 0.07, 0.03]) for a in np.linspace(0, 5.4, 6)], 0.05, 0.35, 3, 0.03, 4, 0.2)
	b.put(knot, s.dark)
	for i in range(5):
		a = math.radians(20 + i * 35)
		form, long = horned([(math.cos(a) * 0.12, 0.05 + math.sin(a) * 0.12, 3.70), (math.cos(a) * 0.38, 0.05 + math.sin(a) * 0.38, 3.95), (math.cos(a) * 0.40, 0.05 + math.sin(a) * 0.40, 4.35)], 0.075, 7, 4)
		b.put(form, s.horn(long))
	# the sac
	sac = b.joint('sac', (0, 0.05, 3.35))
	form = lathe([(0.0, -1.18), (0.42, -1.08), (0.80, -0.62), (0.92, -0.10), (0.78, 0.50), (0.44, 1.02), (0.20, 1.42), (0.12, 1.78)], 20, smooth=3).roughened(0.05, 0.5, 5)
	b.put(form.to(middle), womb(tuple(middle), 0.92, 1.18, shine=True), on=sac, fine=1.5)
	cords = []
	for i in range(7):
		a = i / 7 * 2 * math.pi + 0.3
		cords.append(strand([tuple(middle + (math.cos(a) * 0.14, math.sin(a) * 0.14, 1.65)), tuple(middle + (math.cos(a + 0.2) * 0.72, math.sin(a + 0.2) * 0.72, 0.72)), tuple(middle + (math.cos(a + 0.45) * 0.93, math.sin(a + 0.45) * 0.93, -0.05)), tuple(middle + (math.cos(a + 0.7) * 0.55, math.sin(a + 0.7) * 0.55, -0.95))], [0.06, 0.055, 0.045, 0.02], 6, 5))
	b.put(cords, s.dark, on=sac)
	drops = [strand([tuple(middle + (x, y, -1.05)), tuple(middle + (x * 1.1, y * 1.1, -1.30)), tuple(middle + (x * 1.1, y * 1.1, -1.55))], [0.06, 0.04, 0.015], 6) for x, y in ((0.12, -0.15), (-0.20, 0.05), (0.05, 0.22))]
	b.put(drops, s.dark, on=sac)
	b.point('light1', tuple(middle + (0, -1.2, 0.1)))
	b.point('heart', tuple(middle + (0, -0.95, 0)), on='sac')
	b.point('drip1', tuple(middle + (0.1, -0.1, -1.5)))
	b.point('door', (0, -1.7, 0.1))
	b.point('smoke1', (0.3, 0.6, 3.3))
	b.point('fire1', (-0.7, 0.5, 2.7))

	def carried(t, much):
		beat = max(0.0, wave(t, 2)) ** 2
		return {'sac': dict(grow=(1 + 0.030 * much * beat, 1 + 0.030 * much * beat, 1 - 0.012 * much * beat), turn=(1.2 * much * wave(t, 1), 1.0 * much * wave(t, 1, 0.25), 3 * much * wave(t, 1, 0.4)))}
	breathing(b, 3, 5, lambda t: carried(t, 1), lambda t: carried(t, 2.4))


def pool_(radius, sides=12):
	"""A round lying on its back, its top at the origin"""
	return cut_out([(math.cos(a) * radius, math.sin(a) * radius) for a in np.linspace(0, 2 * math.pi, sides, endpoint=False)], 0.04).turned(x=-90).moved(z=-0.02)


@building()
def gazingskull(b):
	"""The tower: a neck with no body to it, hides spread from it like a mantle, and the head bent down to look at whoever comes"""
	eye = (0.0, -0.62, 4.62)
	s = Stuffs([(eye, 1.0, 1.0, False)])
	Lair(b, s, 1.0).ground(24, 7, 0.0, 3, 2)
	# the palisade it broke out of
	stakes = [tube([(0, 0, -0.1), (0, 0, 0.75), (0, 0, 1.15), (0, 0, 1.42)], [0.10, 0.095, 0.085, 0.008], 7, 0), tube([(0, 0, -0.1), (0, 0, 0.62), (0.03, 0, 0.80)], [0.10, 0.095, 0.05], 7, 0)]
	random = np.random.RandomState(8)
	b.many(stakes, wood('#6a594f', worn=0.9, along='z'), [at((math.cos(a) * 1.08, 0.10 + math.sin(a) * 1.02, 0), z=math.degrees(a)) @ at(y=random.uniform(2, 17), x=random.uniform(-7, 7), size=random.uniform(0.95, 1.25)) for a in np.radians((-12, 0, 12, 25, 40, 58, 122, 138, 152, 164, 178, 192))])
	b.put(grown([lump((0, 0.25, 0.10), (0.95, 0.90, 0.50)), lump((0, 0.45, 0.65), (0.45, 0.42, 0.60))] + roots(10, 0.6, 1.2, 14, 0.14, 0.4), 0.065, 0.30, 4, 0.05, 8, 0.3), s.flesh)
	neck = [(0, 0.40, 0.55), (0, 0.72, 1.45), (0, 0.78, 2.55), (0, 0.58, 3.60), (0, 0.18, 4.42)]
	spine(b, neck, 0.62, s.bone, (0, 1, 0.15), taper=0.78, spike=1.3)
	sinews = [strand([(side * 0.30, 0.18, 0.5), (side * 0.20, 0.50, 1.6), (side * 0.15, 0.56, 2.7), (side * 0.12, 0.30, 3.9)], [0.13, 0.09, 0.08, 0.06], 7) for side in (-1, 1)]
	b.put(sinews, s.dark)
	# the mantle: from the neck down to two horns in the ground at either side
	for side in (-1, 1):
		stay = [(side * 0.62, 0.42, 3.05), (side * 1.00, 0.18, 1.95), (side * 1.02, -0.10, 0.90), (side * 0.92, -0.22, -0.05)]
		form, long = bowed(stay[::-1], 0.095, 7, 5)
		b.put(form, s.rib(long))
		inner = [(side * 0.12, 0.62, 3.55), (side * 0.16, 0.66, 2.45), (side * 0.20, 0.52, 1.35), (side * 0.30, 0.20, 0.62)]
		skinned(b, stretched(inner, stay, 8, 11, 0.10, 0.14, 4, 0.04, 0.03, 0.86, (side * 0.4, -1, 0.5)), s.hide, (0, 1.15, 0.62))
		lashed(b, stay, s.sinew, (0.12, 0.34, 0.56, 0.78), 0.08)
		back = [(side * 0.55, 1.05, 2.60), (side * 0.80, 1.10, 1.60), (side * 0.82, 0.98, -0.05)]
		form, long = bowed(back[::-1], 0.08, 7, 5)
		b.put(form, s.rib(long))
		skinned(b, stretched(stay[:3] + [(side * 0.96, -0.1, 0.45)], back[:2] + [(side * 0.82, 1.0, 0.5)], 6, 8, 0.08, 0.12, 3, 0.04, 0.05, 0.92, (side, 0, 0.5)), s.hide)
	# the head
	head = b.joint('head', (0, 0.10, 4.50))
	place = at((0, -0.12, 4.55), x=5)
	lumps = [lump((0, 0.05, 0.12), (0.50, 0.52, 0.44)), strand([(0, -0.30, 0.0), (0, -0.72, -0.16), (0, -1.10, -0.34)], [0.38, 0.30, 0.19], 10)]
	lumps += [strand([(side * 0.36, 0.0, 0.0), (side * 0.36, -0.42, -0.10), (side * 0.18, -0.85, -0.20)], [0.17, 0.15, 0.08], 8) for side in (-1, 1)]
	lumps.append(tube([(math.cos(a) * 0.34, -0.46 + 0.10 * math.sin(a), 0.24 + math.sin(a) * 0.29) for a in np.linspace(0, 2 * math.pi, 13)], 0.10, 7, 0))
	form = grown(lumps, 0.045, 0.30, 3, 0.02, 3, 0.25).cut(lump((0, -0.66, 0.26), (0.29, 0.44, 0.25), (-16, 0, 0)))
	for side in (-1, 1):
		form = form.cut(lump((side * 0.10, -1.16, -0.24), (0.05, 0.16, 0.07)))
	aged = marrow(charred=0, fires=s.fires, burnt=0.8)
	b.put(split(form).placed(place), aged, on=head, fine=1.4)
	b.put(dome(0.60, 14, 12, 0.40).placed(place @ at((0, -0.36, 0.25), x=-18)), eyeball(0.60), on=head, fine=2.2)
	jaw = b.joint('jaw', tuple(place @ Vector((0, 0.05, -0.22))), on='head')
	below = [strand([(side * 0.30, 0.05, -0.20), (side * 0.27, -0.45, -0.52), (side * 0.08, -0.95, -0.62)], [0.11, 0.09, 0.07], 8) for side in (-1, 1)] + [lump((0, -0.92, -0.62), (0.13, 0.12, 0.07))]
	b.put(grown(below, 0.045, 0.35, 3, 0.015, 5, 0.2).placed(place), aged, on=jaw)
	b.many([fang(0.20, 0.045)], s.tooth, [place @ at((side * (0.10 + 0.045 * k), -0.98 + 0.13 * k, -0.56 + 0.02 * k)) for side in (-1, 1) for k in range(4)], on=jaw)
	b.many([fang(0.24, 0.045)], s.tooth, [place @ at((side * (0.12 + 0.05 * k), -1.05 + 0.15 * k, -0.40 + 0.045 * k), x=180) for side in (-1, 1) for k in range(4)], on=head)
	# horns laid back, and swept down again: not a bull's
	for side in (-1, 1):
		form, long = horned([(side * 0.34, 0.15, 0.28), (side * 0.78, 0.50, 0.55), (side * 1.12, 0.62, 0.20), (side * 1.10, 0.25, -0.35), (side * 0.92, -0.20, -0.42)], 0.17, 9, 5)
		b.put(form.placed(place), s.horn(long), on=head)
		form, long = horned([(side * 0.18, 0.32, 0.42), (side * 0.30, 0.68, 0.82), (side * 0.26, 1.02, 0.98)], 0.10, 7, 4)
		b.put(form.placed(place), s.horn(long), on=head)
	b.point('launch', tuple(place @ Vector((0, -0.66, 0.19))), on='head')
	b.point('light1', tuple(place @ Vector((0, -0.95, 0.19))), on='head')
	b.point('cold1', tuple(place @ Vector((0, 0.55, 0.30))), on='head')
	b.point('smoke1', (0, 0.7, 2.8))
	b.point('fire1', (0.2, 0.5, 2.3))

	def looking(t):
		return {'head': dict(turn=(3 * wave(t, 1), 3 * wave(t, 1, 0.3), 13 * wave(t, 1, 0.1))), 'jaw': dict(turn=(3 + 3 * wave(t, 2), 0, 0))}

	def struck(t):
		out = math.sin(min(t / 0.35, 1) * math.pi)
		return {'head': dict(turn=(-14 * out, 0, 0), move=(0, 0.10 * out, 0.04 * out)), 'jaw': dict(turn=(26 * out, 0, 0))}
	b.clip('Idle_A', 5, looking)
	b.clip('Attack', 0.8, struck)


@building()
def gravefurnace(b):
	"""The special one: an oven laid out of other people's gravestones. It burns cold, and whoever got up stays up near it"""
	mouth = at((0, -0.52, 0.98), x=-20)
	fire = mouth @ Vector((0, -0.3, 0))
	s = Stuffs([(tuple(fire), 1.2, 1.0, True), ((0, 0.45, 3.5), 1.3, 1.0, True)], embers=0.0)
	Lair(b, s, 1.25).ground(27, 8, 0.5, 4, 2)
	# the iron door of a kiln, torn from the mountain and leaned before it, and the pipe that went with it
	kiln = at((0.98, -0.98, 0.0), z=-38) @ at(x=-13, y=7, size=1.15)
	b.put(cut_out([(-0.36, 0.0), (0.36, 0.0), (0.36, 0.62), (0.25, 0.86), (0, 0.97), (-0.25, 0.86), (-0.36, 0.62)], 0.07, 0.015).placed(kiln), s.iron)
	b.many([box(0.76, 0.05, 0.08, 0.01)], s.iron, [kiln @ at((0, -0.05, up)) for up in (0.16, 0.58)])
	b.many([lump((0, 0, 0), 0.028)], s.iron, [kiln @ at((x, -0.08, up)) for up in (0.20, 0.62) for x in (-0.28, 0, 0.28)])
	pipe = [(-0.95, 0.75, 0.0), (-1.12, 0.80, 1.05), (-0.98, 0.86, 2.0), (-1.12, 0.80, 2.95)]
	b.put(tube(pipe, 0.16, 10, 3), s.iron)
	b.many([ring(0.165, 0.03, 14, 5).turned(x=90)], s.iron, [at(place, y=turn) for place, turn in (((-1.06, 0.78, 0.55), 8), ((-1.07, 0.83, 1.45), -8), ((-1.10, 0.81, 2.88), 9))])
	lumps = [lump((0, 0.35, 0.80), (0.98, 0.88, 1.10)), lump((0, 0.45, 1.75), (0.62, 0.56, 0.70)), lump((0, 0.1, 0.02), (1.15, 1.05, 0.26))] + roots(11, 0.8, 1.40, 21, 0.14, 0.35)
	lumps.append(tube([tuple(mouth @ Vector((math.cos(a) * 0.55, -0.08, math.sin(a) * 0.52))) for a in np.linspace(0, 2 * math.pi, 15)], 0.15, 8, 0))
	body = grown(lumps, 0.065, 0.26, 4, 0.06, 5, 0.35)
	b.put(split(body.cut(lump((0, -0.10, 0), (0.50, 0.72, 0.48)).placed(mouth))), s.flesh)
	throat(b, mouth @ at((0, -0.12, 0)), 0.48, 0.46, 0.60, True, 15)
	b.many([fang(1, 0.13), fang(1, 0.11, 0.2)], s.tooth, teeth_round(mouth @ at((0, -0.14, 0)), 0.53, 0.51, 9, 0.24, 9, 35, 180, 0))
	# the gravestones it is walled with, each from another country
	tones = [stone_paint('#8f8b90', '#5e5a66', worn=0.9), stone_paint('#7a6a68', '#4c4046', worn=0.8), stone_paint('#a9a096', '#6d6660', worn=0.8)]
	tall = [cut_out([(-0.27, 0), (0.27, 0), (0.27, 0.72), (0.19, 0.90), (0, 0.98), (-0.19, 0.90), (-0.27, 0.72)], 0.13, 0.025), cut_out([(-0.24, 0), (0.24, 0), (0.24, 0.80), (0, 1.02), (-0.24, 0.80)], 0.13, 0.025), stone(0.52, 0.14, 0.92, 4, 0.04, 0.10)]

	@stuff
	def lettered(t, tone):
		tone(t)
		rows, which = t.bands(t.z, 0.115, 0.030)
		broken = span(noise(np.stack([t.x * 1, which * 3.7, which * 0], -1), 0.07, 5, 1), 0.42, 0.50)
		cut = rows * broken * span(np.abs(t.x), 0.19, 0.16) * span(t.z, 0.24, 0.28) * span(t.z, 0.72, 0.68) * span(-t.out[:, 1], 0.1, 0.4)
		t.lay('#2a2430', cut * 0.85)
		t.raise_(-0.012 * cut)
	random = np.random.RandomState(31)
	places = [[], [], []]
	for ring_, (many, reach, up, tip) in enumerate(((9, 1.26, 0.02, 14), (7, 0.98, 0.84, 24))):
		for i in range(many):
			angle = -90 + (i + 1) * 360 / (many + 1) + random.uniform(-6, 6)
			a = math.radians(angle)
			places[(i + ring_) % 3].append(at((math.cos(a) * reach, 0.35 + math.sin(a) * reach * 0.92, up + random.uniform(-0.05, 0.05)), z=angle + 90) @ at(x=-tip + random.uniform(-6, 6), y=random.uniform(-7, 7), size=random.uniform(0.92, 1.15)))
	for form, tone, standing in zip(tall, tones, places):
		b.many([form], lettered(tone), standing)
	# the flue: a hand of ribs closed round the fire
	top = np.array((0, 0.45, 2.15))
	hands = []
	for i in range(7):
		a = i / 7 * 2 * math.pi + 0.25
		x, y = math.cos(a), math.sin(a)
		path = [(top[0] + x * 0.48, top[1] + y * 0.44, 1.75), (top[0] + x * 0.62, top[1] + y * 0.58, 2.55), (top[0] + x * 0.50, top[1] + y * 0.46, 3.35), (top[0] + x * (0.16 + 0.05 * (i % 2)), top[1] + y * 0.15, 3.95 + 0.14 * (i % 3))]
		form, long = bowed(path, 0.095, 7, 5)
		b.put(form, s.rib(long))
		hands.append(path[::-1])
	# hides laced from rib to rib against the wind, one gone, no two torn off at the same height
	for i, high in enumerate((0.62, 0.48, 0.70, 0.40, 0.0, 0.50, 0.66)):
		if high:
			x, y = math.cos((i + 0.5) / 7 * 2 * math.pi + 0.25), math.sin((i + 0.5) / 7 * 2 * math.pi + 0.25)
			skinned(b, stretched(hands[i], hands[(i + 1) % 7], 7, 8, -0.05, 0.20, 3, 0.035, 1 - high, 0.97, (x, y, 0)), s.hide)
	for i, path in enumerate(hands):
		lashed(b, path, s.sinew, (0.42 + 0.06 * (i % 2), 0.72), 0.075)
	for up, wide in ((2.35, 0.60), (3.05, 0.56)):
		b.put(ring(wide, 0.035, 20, 5).turned(x=90).moved(top[0], top[1], up), s.iron)
	b.put([flame(i).scaled(wide, wide, high).moved(top[0] + x, top[1] + y, 1.98) for i, (x, y, wide, high) in enumerate(((0, 0, 1.7, 1.75), (-0.22, -0.08, 1.0, 1.05), (0.20, 0.12, 1.1, 1.20)))], afire(True, 0.22, 0.9))
	b.point('cold1', (top[0], top[1], 3.1))
	b.point('cold2', tuple(fire))
	b.point('light1', (top[0], top[1] - 0.5, 3.2))
	b.point('light2', tuple(mouth @ Vector((0, -0.7, 0))))
	# the next, half way in, on a litter
	b.put(bundle(2).scaled(0.98).placed(at((0, -1.20, 0.56), x=33) @ at(z=90)), shroud())
	for side in (-1, 1):
		b.put(tube([(side * 0.20, -1.95, 0.05), (side * 0.23, -1.30, 0.34), (side * 0.26, -0.72, 0.68)], 0.05, 6, 2), s.old)
	b.point('door', (0, -1.9, 0.1))
	b.point('smoke1', (0.2, 0.4, 2.0))
	b.point('fire1', (-0.4, 0.2, 1.7))
	breathing(b, 3, 5)


def fallen_(name, cells):
	"""What stays of one of theirs, `cells` across: ribs stood round nothing, a hide over them, the flesh gone to ash"""
	def make(b):
		half = cells / 2
		s = Stuffs(embers=0.35)
		random = np.random.RandomState(cells * 7)
		Lair(b, s, half).ground(cells, 5 + cells * 3, 0, 3 + cells * 2, cells - 1)
		lumps = [lump((random.uniform(-0.4, 0.4) * half, random.uniform(-0.4, 0.4) * half, 0.0), (half * random.uniform(0.35, 0.6), half * random.uniform(0.3, 0.5), 0.16 + 0.10 * random.rand())) for _ in range(cells + 1)]
		b.put(grown(lumps + roots(6 + cells * 2, half * 0.5, half * 1.02, cells, 0.10 + 0.02 * cells, 0.16), 0.05 + cells * 0.012, 0.25, 3, 0.05, cells, 0.3), s.dark)
		lines = []
		for i in range(1 + cells * 2):
			a = math.radians(20 + i * 320 / (1 + cells * 2) + random.uniform(-10, 10))
			x, y = math.cos(a), math.sin(a)
			tall = (0.45 + 0.30 * cells) * random.uniform(0.45, 1.0)
			path = [(x * half * 0.78, y * half * 0.78, -0.05), (x * half * 0.98, y * half * 0.98, tall * 0.5), (x * half * (0.80 + 0.1 * (i % 2)), y * half * 0.85, tall)]
			form, long = bowed(path, 0.06 + 0.02 * cells, 7, 4)
			b.put(form, s.rib(long))
			lines.append(path[::-1])
		for i in range(0, len(lines) - 1, 3):
			b.put(stretched(lines[i], lines[i + 1], 6, 6, 0.10, 0.14, 2, 0.035, 0.2, 1.0), s.hide)
		horned_, long = horned([(-half * 0.5, -half * 0.3, 0.12), (0, -half * 0.45, 0.30), (half * 0.45, -half * 0.25, 0.14)], 0.07 + 0.025 * cells, 8, 5)
		b.put(horned_, s.horn(long))
	make.__name__ = name
	make.__doc__ = fallen_.__doc__
	return make


for cells_ in (2, 3, 4):
	building(size=512)(fallen_('dreadrubble%d' % cells_, cells_))


# ---------------------------------------------------------------- how they come

def born(make, pushes=5):
	"""Nobody builds them: the ground gives birth to them. `Birth`, played along with how far it is: up in `pushes`, wide and flat first, sinking back a little after each"""
	def made(b):
		make(b)

		def pose(t):
			which = min(int(t * pushes), pushes - 1)
			share = t * pushes - which
			pushed = float(span(np.array(share), 0.0, 0.55))
			strain = math.sin(share * math.pi) * (1 - t)
			tall = 0.05 + 0.95 * (which + pushed) / pushes + 0.07 * strain
			wide = 1 + 0.16 * (1 - tall) + 0.05 * strain
			way = -1 if which % 2 else 1
			return {'root': dict(grow=(wide, wide, tall), turn=(3.0 * strain * way, 4.5 * strain * -way, 7 * (1 - t) * way * (1 - share)))}
		b.clip('Birth', 4, pose, 60)
	return made


for name_, (make_, size_) in list(buildings.items()):
	if not name_.startswith('dreadrubble'):
		buildings[name_] = (born(make_), size_)
