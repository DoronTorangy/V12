"""
Each hero's own blows, and the spells that wanted a sound of their own, out of two packs of CC0 sounds from itch.io:
`800 Free Game Sound Effects` (untamedpixels) and `400+ Sounds Pack` (Chequered Ink). Which file of which pack is which number is in
`raw/recordings.json` (`pack`, `member`). A recipe is a row: for each take, the layers of it, each a recording, how fast it is played, how
loud beside the others, when it comes in, and how much of it is taken (all of it where none is said).
"""
from book import sound
from raw import hit, swept
from synth import mixed

ARCANE = 9000001
ARCANE_TWO = 9000002
BELL = 9000003
BITE = 9000004
BLADE = 9000005
BLINK = 9000006
BOX = 9000007
BRANCH = 9000008
BREATH = 9000009
BUBBLE = 9000010
CHOP = 9000011
CLASH = 9000012
CLASH_TWO = 9000013
CRACKLE = 9000014
CURE = 9000015
FIREBALL = 9000016
FLAME = 9000017
FLAME_SHORT = 9000018
FLAME_TWO = 9000019
FLICK = 9000020
FREEZE = 9000021
HEAVY_SWING = 9000022
HIGH_MAGIC = 9000023
ICE = 9000024
ICE_TWO = 9000025
LEAF = 9000026
LEAVES = 9000027
LOW_SWING = 9000028
MAGIC_SHORT = 9000029
MEAT = 9000030
MEAT_TWO = 9000031
MEGASWOSH = 9000032
METAL = 9000033
MINING = 9000034
MINING_TWO = 9000035
PLATE = 9000036
PLATE_TWO = 9000037
POTTERY = 9000038
PUNCH = 9000039
PUNCH_TWO = 9000040
QUICK_SWING = 9000041
ROAR = 9000042
SHADE = 9000043
SLASH = 9000044
SLASH_TWO = 9000045
SLIME = 9000046
SOFT_SWING = 9000047
SPLASH = 9000048
SWORD = 9000049
SWORD_AIR = 9000050
SWORD_TWO = 9000051
TEAR = 9000052
THUD = 9000053
THUD_TWO = 9000054
TICK = 9000055
TUBE = 9000056
VIBES = 9000057
WHOOSH_LOW = 9000058
WHOOSH_POLE = 9000059
WOOD = 9000060
WOODBREAK = 9000061
WOOD_TWO = 9000062
XYLOPHONE = 9000063
ZAP = 9000064

# (`hit`: cut to where it begins, so that it lands at once; `air`: in and out softly)
SOUNDS = {
	'swing-maul': (-20, [
		[('air', HEAVY_SWING, 0.58, 0.8, 1.0, 0.0)],
		[('air', MEGASWOSH, 0.59, 0.9, 1.0, 0.0)],
	]),
	'maul-crush': (-18, [
		[('hit', PUNCH, 0.54, 0.85, 1.0, 0.0), ('hit', PLATE, 0.49, 0.9, 0.7, 0.0)],
		[('hit', PUNCH_TWO, 0.65, 0.8, 1.0, 0.0), ('hit', PLATE_TWO, 0.35, 0.85, 0.7, 0.0)],
	]),
	'swing-greatsword': (-20, [
		[('air', LOW_SWING, 0.36, 0.85, 1.0, 0.0), ('air', SWORD_AIR, 0.4, 0.75, 0.5, 0.0)],
		[('air', SOFT_SWING, 0.32, 0.8, 1.0, 0.0), ('air', SWORD_AIR, 0.4, 0.7, 0.5, 0.0)],
	]),
	'greatsword-hit': (-18, [
		[('hit', CLASH, 0.77, 0.75, 1.0, 0.0), ('hit', THUD, 0.57, 1.0, 0.7, 0.0)],
		[('hit', CLASH_TWO, 1.19, 0.7, 1.0, 0.0), ('hit', THUD_TWO, 0.57, 1.0, 0.7, 0.0)],
	]),
	'swing-spear': (-20, [
		[('air', WHOOSH_POLE, 0.21, 1.1, 1.0, 0.0)],
		[('air', WHOOSH_POLE, 0.21, 1.22, 1.0, 0.0)],
	]),
	'spear-hit': (-18, [
		[('hit', CHOP, 0.24, 1.2, 1.0, 0.0), ('hit', MEAT, 0.5, 1.0, 0.8, 0.0)],
		[('hit', CHOP, 0.24, 1.32, 1.0, 0.0), ('hit', MEAT_TWO, 0.5, 1.1, 0.8, 0.0)],
	]),
	'swing-lid': (-20, [
		[('air', WHOOSH_LOW, 0.34, 0.75, 1.0, 0.0)],
		[('air', WHOOSH_LOW, 0.34, 0.68, 1.0, 0.0)],
	]),
	'clay-hit': (-18, [
		[('hit', PLATE_TWO, 0.35, 1.1, 1.0, 0.0), ('hit', POTTERY, 0.5, 1.3, 0.7, 0.0)],
		[('hit', PLATE, 0.49, 1.2, 1.0, 0.0), ('hit', POTTERY, 0.5, 1.15, 0.7, 0.0)],
	]),
	'swing-saber': (-20, [
		[('air', QUICK_SWING, 0.22, 1.15, 1.0, 0.0), ('air', BLADE, 0.33, 1.1, 0.5, 0.0)],
		[('air', FLICK, 0.14, 1.0, 1.0, 0.0), ('air', BLADE, 0.33, 1.2, 0.5, 0.0)],
	]),
	'saber-hit': (-18, [
		[('hit', SWORD, 0.11, 1.0, 1.0, 0.0), ('hit', MEAT_TWO, 0.5, 1.4, 0.5, 0.0)],
		[('hit', SWORD_TWO, 0.1, 1.05, 1.0, 0.0), ('hit', MEAT, 0.5, 1.4, 0.5, 0.0)],
	]),
	'swing-antler': (-20, [
		[('air', MEGASWOSH, 0.59, 0.7, 1.0, 0.0)],
		[('air', HEAVY_SWING, 0.58, 0.65, 1.0, 0.0)],
	]),
	'antler-hit': (-18, [
		[('hit', WOOD, 0.31, 0.8, 1.0, 0.0), ('hit', PUNCH, 0.54, 0.7, 0.9, 0.0)],
		[('hit', WOOD_TWO, 0.31, 0.75, 1.0, 0.0), ('hit', PUNCH_TWO, 0.65, 0.7, 0.9, 0.0)],
	]),
	'swing-flame': (-20, [
		[('air', LOW_SWING, 0.36, 1.0, 1.0, 0.0), ('air', FLAME_SHORT, 0.58, 1.25, 0.8, 0.0)],
		[('air', SOFT_SWING, 0.32, 0.9, 1.0, 0.0), ('air', FLAME_SHORT, 0.58, 1.4, 0.8, 0.0)],
	]),
	'flame-hit': (-18, [
		[('hit', PUNCH, 0.54, 1.1, 1.0, 0.0), ('hit', FLAME, 0.45, 1.2, 0.7, 0)],
		[('hit', PUNCH_TWO, 0.65, 1.05, 1.0, 0.0), ('hit', FLAME_TWO, 0.45, 1.25, 0.7, 0)],
	]),
	'swing-legs': (-20, [
		[('air', SLASH, 0.56, 1.15, 1.0, 0.0)],
		[('air', SLASH_TWO, 0.51, 1.25, 1.0, 0.0)],
	]),
	'stab-hit': (-18, [
		[('hit', MEAT, 0.5, 1.3, 1.0, 0.0), ('hit', TICK, 0.14, 1.5, 0.5, 0.0)],
		[('hit', MEAT_TWO, 0.5, 1.35, 1.0, 0.0), ('hit', TICK, 0.14, 1.7, 0.5, 0.0)],
	]),
	'swing-branch': (-20, [
		[('air', SOFT_SWING, 0.32, 0.95, 1.0, 0.0), ('air', LEAVES, 0.35, 1.2, 0.7, 0)],
		[('air', LOW_SWING, 0.36, 1.05, 1.0, 0.0), ('air', LEAF, 0.35, 1.1, 0.7, 0)],
	]),
	'branch-hit': (-18, [
		[('hit', BRANCH, 0.35, 1.1, 1, 0), ('hit', WOOD, 0.31, 1.2, 0.8, 0.0)],
		[('hit', WOODBREAK, 0.35, 0.9, 1, 0), ('hit', WOOD_TWO, 0.31, 1.2, 0.8, 0.0)],
	]),
	'swing-talons': (-20, [
		[('air', TEAR, 0.3, 1.1, 1, 0), ('air', FLICK, 0.14, 0.8, 0.6, 0.0)],
		[('air', SLASH_TWO, 0.51, 0.75, 1.0, 0.0), ('air', FLICK, 0.14, 0.9, 0.6, 0.0)],
	]),
	'talon-hit': (-18, [
		[('hit', BITE, 0.38, 1.0, 1.0, 0.0), ('hit', MEAT, 0.5, 0.8, 0.9, 0.0)],
		[('hit', BITE, 0.38, 0.85, 1.0, 0.0), ('hit', MEAT_TWO, 0.5, 0.8, 0.9, 0.0)],
	]),
	'swing-paddle': (-20, [
		[('air', TUBE, 0.39, 0.9, 1.0, 0.0)],
		[('air', TUBE, 0.39, 1.05, 1.0, 0.0)],
	]),
	'paddle-hit': (-18, [
		[('hit', WOOD, 0.31, 1.4, 1.0, 0.0), ('hit', PLATE_TWO, 0.35, 1.5, 0.35, 0.0)],
		[('hit', WOOD_TWO, 0.31, 1.5, 1.0, 0.0), ('hit', PLATE, 0.49, 1.6, 0.35, 0.0)],
	]),
	'swing-wing': (-20, [
		[('air', WHOOSH_LOW, 0.34, 1.35, 1.0, 0.0), ('air', LEAF, 0.25, 1.4, 0.35, 0)],
		[('air', WHOOSH_POLE, 0.21, 0.85, 1.0, 0.0), ('air', LEAF, 0.25, 1.6, 0.35, 0)],
	]),
	'wing-hit': (-18, [
		[('hit', SWORD_TWO, 0.1, 1.35, 1.0, 0.0), ('hit', LEAVES, 0.2, 1.5, 0.5, 0)],
		[('hit', SWORD, 0.11, 1.4, 1.0, 0.0), ('hit', LEAF, 0.2, 1.5, 0.5, 0)],
	]),
	'ball-hit': (-18, [
		[('hit', METAL, 0.4, 0.8, 1.0, 0.0), ('hit', WOOD, 0.31, 1.3, 0.6, 0.0)],
		[('hit', METAL, 0.4, 0.9, 1.0, 0.0), ('hit', WOOD_TWO, 0.31, 1.4, 0.6, 0.0)],
	]),
	'drum-beat': (-20, [
		[('hit', THUD, 0.57, 1.6, 1.0, 0.0), ('hit', WOOD, 0.31, 0.9, 0.5, 0.0)],
		[('hit', THUD_TWO, 0.57, 1.5, 1.0, 0.0), ('hit', WOOD_TWO, 0.31, 0.9, 0.5, 0.0)],
	]),
	'drum-lands': (-18, [
		[('hit', MINING, 0.87, 1.3, 1.0, 0.0), ('hit', THUD, 0.57, 0.9, 0.8, 0.0)],
		[('hit', MINING_TWO, 0.8, 1.35, 1.0, 0.0), ('hit', THUD_TWO, 0.57, 0.9, 0.8, 0.0)],
	]),
	'whisper-dart': (-20, [
		[('air', MAGIC_SHORT, 0.7, 1.5, 1.0, 0.0), ('air', BREATH, 0.35, 1.8, 0.5, 0)],
		[('air', MAGIC_SHORT, 0.7, 1.7, 1.0, 0.0), ('air', BREATH, 0.35, 2.0, 0.5, 0)],
	]),
	'dart-hit': (-18, [
		[('hit', SHADE, 0.4, 1.7, 1, 0), ('hit', SLIME, 0.31, 1.3, 0.5, 0.0)],
		[('hit', SHADE, 0.4, 2.0, 1, 0), ('hit', SLIME, 0.31, 1.5, 0.5, 0.0)],
	]),
	'deep-bubble': (-20, [
		[('air', BUBBLE, 0.55, 0.8, 1.0, 0.0), ('air', WHOOSH_POLE, 0.21, 0.7, 0.4, 0.0)],
		[('air', BUBBLE, 0.55, 0.95, 1.0, 0.0), ('air', WHOOSH_POLE, 0.21, 0.8, 0.4, 0.0)],
	]),
	'deep-burst': (-18, [
		[('hit', SPLASH, 0.45, 0.85, 1, 0), ('hit', BUBBLE, 0.55, 0.6, 0.7, 0.0)],
		[('hit', SPLASH, 0.45, 1.0, 1, 0), ('hit', BUBBLE, 0.55, 0.7, 0.7, 0.0)],
	]),
	'ice-cast': (-17, [
		[('air', FREEZE, 1.1, 1.0, 1, 0)],
	]),
	'ice-lands': (-17, [
		[('hit', ICE, 0.83, 1.1, 1.0, 0.0), ('hit', ICE_TWO, 0.28, 0.8, 0.8, 0.0)],
		[('hit', ICE, 0.83, 0.95, 1.0, 0.0), ('hit', ICE_TWO, 0.28, 0.9, 0.8, 0.0)],
	]),
	'fire-cast': (-17, [
		[('air', FIREBALL, 1.0, 1.15, 1, 0)],
	]),
	'lightning-cast': (-17, [
		[('hit', CRACKLE, 0.5, 1.5, 1, 0), ('hit', ZAP, 0.53, 0.8, 0.7, 0.0), ('hit', THUD_TWO, 0.57, 0.8, 0.6, 0.0)],
	]),
	'arcane-cast': (-17, [
		[('air', ARCANE, 1.11, 1.1, 1.0, 0.0), ('air', HIGH_MAGIC, 1.54, 1.0, 0.5, 0.0)],
	]),
	'shadow-cast': (-17, [
		[('air', SHADE, 1.31, 0.9, 1.0, 0.0), ('air', BREATH, 1.0, 0.8, 0.6, 0)],
	]),
	'thorns-cast': (-17, [
		[('hit', WOODBREAK, 0.76, 0.8, 1.0, 0.0), ('hit', BRANCH, 0.6, 0.9, 0.8, 0.08), ('air', LEAVES, 0.99, 1.0, 0.6, 0.0)],
	]),
	'dash': (-17, [
		[('air', MEGASWOSH, 0.59, 1.25, 1.0, 0.0), ('air', WHOOSH_LOW, 0.34, 1.0, 0.8, 0.0)],
		[('air', MEGASWOSH, 0.59, 1.4, 1.0, 0.0), ('air', WHOOSH_LOW, 0.34, 1.1, 0.8, 0.0)],
	]),
	'shield-up': (-17, [
		[('hit', BELL, 0.7, 1.25, 1.0, 0.0), ('hit', PLATE, 0.49, 0.8, 0.7, 0.0), ('air', ARCANE_TWO, 1.38, 1.4, 0.35, 0.0)],
	]),
	'rally': (-17, [
		[('air', ROAR, 0.4, 0.9, 1.0, 0.0), ('hit', THUD, 0.57, 0.8, 0.8, 0.0)],
	]),
	'blink': (-17, [
		[('air', BLINK, 0.32, 0.9, 1.0, 0.0), ('air', HIGH_MAGIC, 0.7, 1.5, 0.6, 0)],
	]),
	'heal-chime': (-17, [
		[('air', CURE, 0.61, 1.0, 1.0, 0.0), ('air', BOX, 1.57, 1.2, 0.6, 0.0)],
	]),
	'ability-upgrade': (-18, [
		[('air', VIBES, 1.37, 1.0, 1.0, 0.0), ('air', XYLOPHONE, 1.04, 1.5, 0.5, 0.09), ('hit', TICK, 0.14, 1.0, 0.25, 0.0)],
	]),
}


def layered(kind, recording, seconds, pitch):
	if kind == 'hit':
		return hit(recording, 0, seconds, 0.35, pitch)
	return swept(recording, 0, seconds, pitch, 0.004, min(0.08, seconds * 0.25))


def recipe(takes):
	def make(dice, take):
		return mixed(*((layered(kind, recording, seconds, pitch), at, gain) for kind, recording, seconds, pitch, gain, at in takes[take]))
	return make


for name, (loud, takes) in SOUNDS.items():
	sound(takes=len(takes), loud=loud, name=name)(recipe(takes))
