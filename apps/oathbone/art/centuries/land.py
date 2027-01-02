"""
What the Tithefield's land is set with: its jungle's rock walls, the low walls and their pillars, crystals, lanterns, the stones round a pit, a plank
bridge, a wandering trader's stall. The Sworn's half is grey stone under moss, blue light; the Forsworn's slate with fire in its cracks, bone and thorn.

  B=/Applications/Blender.app/Contents/MacOS/Blender
  $B --background --factory-startup --python apps/oathbone/art/centuries/land.py -- <green | black | both | all>
  npm run lod -- apps/oathbone/public/models/centuries/<name>.glb …

`LAND_DRAFT=1`: small quick pictures. Look at them with `art/scenery/sheet.py --folder <public/models/centuries> --up 55`. Each family is one picture
(`family.py`), so all of it is made again when one of it changes. 1 is a cell; a thing's long side is x, its front -y here and +z on a map.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

from family import Family, Stuff, stuff  # noqa: E402

import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector, noise  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

from kit import Thing  # noqa: E402
from nodes import rgb  # noqa: E402
from paints import Paint  # noqa: E402
from paints import stone as plain_stone  # noqa: E402
from shapes import TAU, Shape, _from_bmesh, ball, beam, curve, flat, hewn, hoop, joined, lighter, rope, tube, turned, unit, vec, wound  # noqa: E402

# ------------------------------------------------------------------ paints


def dimmed(colour, by):
	return tuple(min(1, c * by) for c in rgb(colour))


def evened(p, face, much=1.0):
	"""The sun of the map stands behind what the camera looks at: sides painted lighter and cooler than they are; what lies flat a little darker"""
	up = p.span(p.split(p.out)[2], 0.15, 0.8)
	return face * p.mix((1 + 0.24 * much, 1 + 0.33 * much, 1 + 0.38 * much), (1 - 0.14 * much,) * 3, up)


@stuff(surface=('stone', 2.0, 2.0))
def mossy(p, base='#8f9690', dark='#616b6c', pale='#c3c8b6', moss=0.5, low='#3d5230', green='#566f38', high='#7d9448', size=1.0):
	"""Grey rock in large calm planes, green where it lies flat and down from there in tongues"""
	face, height = plain_stone(p, base, dark, pale, size, 0.5)
	up = p.split(p.out)[2]
	broad, fine = p.clouds(p.place, 0.9, detail=4), p.clouds(p.place, 0.06, detail=3, rough=0.7)
	runs = p.clouds(p.place, 0.16, (1, 1, 5), 3)
	lies = up * 0.62 + broad * 0.75 + (runs - 0.5) * 0.5 + (1 - p.open(0.35, samples=3)) * 0.25
	where = p.span(lies, 1.22 - 0.55 * moss, 1.34 - 0.55 * moss)
	grown = p.ramp(p.clouds(p.place, 0.35) * 0.6 + fine * 0.42, (0.34, low), (0.52, green), (0.70, high))
	return evened(p, p.mix(face, grown, where)), height + where * (0.02 + fine * 0.03)


@stuff()
def cushion(p, low='#384d2c', green='#526b36', high='#7f964a'):
	"""Moss thick enough to lie on: paler on its back"""
	broad, tuft = p.clouds(p.place, 0.3, detail=4), p.clouds(p.place, 0.045, rough=0.7)
	return p.ramp(broad * 0.5 + tuft * 0.5 + (p.split(p.out)[2] - 0.6) * 0.18, (0.30, low), (0.50, green), (0.74, high)), broad * 0.03 + tuft * 0.03


@stuff()
def blade(p, low='#3c5a2a', high='#8fb04a'):
	"""Grass and fern, paler to the tip"""
	tall = p.split(p.attribute('own'))[2]
	return p.mix(low, high, p.span(tall + (p.own - 0.5) * 0.5, 0.0, 1.0)), 0.0


@stuff(glows=True, surface=('stone', 2.0, 2.0))
def slate(p, base='#70757f', dark='#4a4f5b', pale='#a0a5ab', fire=0.6, size=1.0, low='#cf3408', high='#ff9430'):
	"""Cold slate that broke clean; thin cracks with fire in them, low down and where it is deep"""
	face, height = plain_stone(p, base, dark, pale, size, 0.4)
	grain = p.clouds(p.bent(p.place, 0.8, 0.15), 0.11, (3.5, 3.5, 1), 3)
	face = evened(p, face * p.mix(0.90, 1.08, p.span(grain, 0.35, 0.65)), 0.6)
	if not fire:
		return face, height, None, 0.0
	at = p.bent(p.place, 0.42, 0.32)
	edge = p.cells(at, 1.05, feature='DISTANCE_TO_EDGE')
	z = p.split(p.place)[2]
	held = p.span(p.clouds(p.place, 1.15, detail=2) + (0.9 - z) * 0.10, 0.68 - 0.16 * fire, 0.74 - 0.16 * fire)
	crack = p.span(edge, 0.026, 0.007) * held
	warmth = p.span(edge, 0.12, 0.0) * held
	face = p.mix(face, '#9a4426', warmth * 0.42)
	face = p.mix(face, p.ramp(crack, (0.1, low), (0.9, high)), p.span(crack, 0.05, 0.4))
	return face, height - p.span(edge, 0.08, 0.0) * held * 0.05, None, crack


@stuff(surface=('stone', 2.0, 2.0))
def worn_carving(p, base='#747b79', dark='#545c60', pale='#989d92', moss=0.35, signs=1.0):
	"""The stone of those who were here before either side: a coil with rays about it, half gone"""
	face, height = mossy_of(p, base, dark, pale, moss)
	x, y, z = p.split(p.plainly)
	front = p.span(p.size(p.split(p.out)[1]), 0.5, 0.75)
	worn = p.span(p.clouds(p.place, 0.55, detail=4), 0.40, 0.56) * front * signs
	far = p.length(p.join(x * 1.05, z - 1.75, 0))
	# (a line that winds outwards, and off it strokes up the stone as rain runs down)
	coil = p.span(p.size(p.part(far * 2.7 - p.way_round(z - 1.75, x) * 0.15915) - 0.5), 0.15, 0.07) * p.span(far, 0.62, 0.56)
	rays = p.span(p.size(p.part(p.way_round(z - 1.75, x) * 2.07) - 0.5), 0.17, 0.09) * p.span(far, 0.70, 0.74) * p.span(far, 0.98, 0.90)
	cut = p.largest(coil, rays) * worn
	return p.mix(face, dimmed(dark, 0.80), cut * 0.62), height - cut * 0.07


def mossy_of(p, base, dark, pale, moss):
	from paints import KINDS
	return KINDS['mossy'](p, base, dark, pale, moss)


@stuff(glows=True)
def crystal(p, deep='#174a98', base='#2b86dc', pale='#9fe0ff', much=0.55):
	"""Light grown solid: deep at its foot, pale to the tip, a face lighter than the next"""
	tall = p.split(p.attribute('own'))[2]
	vein = p.clouds(p.place, 0.22, (1, 1, 2.5), 3)
	facing = p.dot(p.out, (-0.5, -0.45, 0.74)) * 0.5 + 0.5
	light = tall * 0.45 + facing * 0.42 + (vein - 0.5) * 0.7
	return p.ramp(light, (0.12, deep), (0.45, base), (0.86, pale)), 0.0, None, p.mix(0.35, 1.0, p.span(light, 0.2, 0.8)) * much


@stuff(glows=True)
def blaze(p, low='#b82a08', base='#f2640e', high='#ffbe48'):
	"""A flame stood still"""
	tall = p.split(p.attribute('own'))[2]
	lick = p.clouds(p.place, 0.12, (1, 1, 2.2), 2)
	return p.ramp(tall * 0.9 + (lick - 0.5) * 0.5, (0.05, high), (0.42, base), (0.9, low)), 0.0, None, 1.0


@stuff(glows=True)
def pane(p, edge='#c96a14', light='#ffc768'):
	"""A lantern's glass"""
	middle = p.span(p.size(p.split(p.attribute('own'))[2] - 0.45), 0.55, 0.05)
	return p.mix(edge, light, middle), 0.0, None, p.mix(0.6, 1.0, middle)


@stuff(surface=('weave', 0.4, 0.4))
def patched(p, base='#4f6e48', other='#a89f78', third='#9a6a3c', wide=0.48, dirt=0.4):
	"""An awning in two colours, mended here and there with a piece of a third"""
	x, y, _ = p.split(p.plainly)
	broad, fine = p.clouds(p.lies, 0.45, detail=4), p.clouds(p.lies, 0.05, detail=3)
	across = p.size(p.part(x / wide / 2 + 0.25 + (broad - 0.5) * 0.06) - 0.5)
	face = p.mix(base, other, p.span(across, 0.235, 0.265))
	seam = p.span(p.size(across - 0.25), 0.035, 0.012)
	at = p.bent(p.join(x + y * 0.22 + 0.13, y - x * 0.16 + 0.2, 0), 0.7, 0.10)
	between, number = p.bricks(at, 0.58, 0.46, 0.028, 0.2)
	sewn = p.span(number, 0.70, 0.71)
	face = p.mix(face, p.mix(third, dimmed(base, 0.72), p.span(number, 0.86, 0.87)), sewn)
	edge = p.largest(between * sewn, seam * (1 - sewn) * 0.5)
	face = face * p.mix(0.74, 1.14, p.span(broad, 0.28, 0.72)) * p.mix(0.9, 1.06, fine)
	face = p.mix(face, dimmed(base, 0.40), edge * 0.8)
	return p.mix(face, '#5a4a36', p.span(broad + y * 0.12, 0.66, 0.98) * dirt), broad * 0.02 - edge * 0.01


@stuff(glows=True)
def vial(p, base='#d8324a', pale='#ffb0a0', glass='#cfe6e2'):
	"""A potion: what is in it alight, a bright stroke down its glass"""
	tall = p.split(p.attribute('own'))[2]
	full = p.span(tall, 0.66, 0.62)
	stroke = p.span(p.dot(p.out, (-0.72, -0.55, 0.42)), 0.80, 0.94)
	swirl = p.clouds(p.place, 0.12, detail=2)
	face = p.mix(glass, p.mix(base, pale, p.span(swirl + tall * 0.3, 0.50, 0.85)), full)
	return p.mix(face, '#ffffff', stroke * 0.85), 0.0, None, full * 0.55


@stuff()
def thorn(p, base='#5f5d66', dark='#413f4a', pale='#96929b', tip='#a85a4c'):
	"""Black thorn: ridged along, redder to the point"""
	tall = p.split(p.attribute('own'))[2]
	ridge = p.clouds(p.lies, 0.05, (9, 1, 1), 3)
	face = p.ramp(ridge * 0.7 + p.clouds(p.place, 0.4) * 0.35, (0.34, dark), (0.52, base), (0.72, pale))
	return p.mix(face, tip, p.span(tall, 0.62, 1.0) * 0.75), ridge * 0.03


STONE = mossy(moss=0.62)
BARE = mossy(moss=0.30)
DRESSED = mossy(base='#9a9f96', dark='#687071', pale='#cccfbc', moss=0.36, size=0.7)
MOSS = cushion()
GRASS = blade()
FERN = blade(low='#2f5130', high='#7aa04c')
SLATE = slate()
COLD_SLATE = slate(fire=0)
DARK_BLOCK = slate(base='#6a6c78', dark='#454854', pale='#989aa3', fire=0.25, size=0.7)
RUST_GRASS = blade(low='#5a3330', high='#a8604a')
BONE = Paint('bone', base='#cfc3a4', dark='#83704f', pale='#efe6cc')
BLUE, RED = crystal(), crystal(deep='#5e0a18', base='#c4161f', pale='#ff7450')
FIRE = blaze()
BRASS = Paint('brass', base='#a9803c', dark='#5f431f', pale='#e6c67c', green=0.3)
BLACK_IRON = Paint('iron', base='#50535d', dark='#30323a', pale='#888d98', rust=0.3)
WOOD = Paint('wood', base='#8d6a48', dark='#4d3626', pale='#bf9a6c', grey=0.45)
DARK_WOOD = Paint('wood', base='#6b5248', dark='#3b2d2b', pale='#96796a', grey=0.35)
ROPE = Paint('rope')
GLASS = pane()

# ------------------------------------------------------------------ shapes


def put(thing, shape, paint, solid=True, **more):
	"""A part; `solid`: closed, so that what lies inside it is left out"""
	first = len(thing.parts)
	thing.add(shape, paint, **more)
	for part in thing.parts[first:]:
		part['solid'] = solid
	return thing


def slab(wide, deep, high, seed, triangles=110, square=4.5, cuts=8, rough=0.035, lean=(0, 0), tip=0.0, sharp=36, slope=0.16):
	"""
	A great piece of broken rock standing on the ground and a little in it. `square`: 2 a ball, more a block. `tip`: how much narrower its
	head is. `slope`: how far its top lies askew
	"""
	r = random.Random(f'slab{seed}')
	mesh = bmesh.new()
	bmesh.ops.create_icosphere(mesh, subdivisions=5, radius=1)
	made = _from_bmesh(mesh)
	points = made.points
	points = points / (np.abs(points) ** square).sum(1, keepdims=True) ** (1 / square)
	for k in range(cuts):
		angle = TAU * (k + r.uniform(-0.35, 0.35)) / cuts
		way = unit(vec(math.cos(angle), math.sin(angle), r.uniform(-0.15, 0.55)))
		far = np.max(points @ way)
		points = points - np.maximum(points @ way - far * r.uniform(0.76, 0.93), 0)[:, None] * way
	# (its top: one large plane askew, and one that took a corner of it)
	for way, share in ((unit(vec(r.uniform(-slope, slope), r.uniform(-slope, slope) - 0.05, 1)), 0.92), (unit(vec(r.uniform(-0.8, 0.8), -0.5, 1)), r.uniform(0.80, 0.9))):
		far = np.max(points @ way)
		points = points - np.maximum(points @ way - far * share, 0)[:, None] * way
	up = (points[:, 2:3] + 1) / 2
	points[:, :2] *= 1 - tip * up ** 1.3
	points = points * vec(wide / 2, deep / 2, (high + 0.45) / 2)
	points[:, 2] += high - points[:, 2].max()
	points[:, 0] += lean[0] * points[:, 2]
	points[:, 1] += lean[1] * points[:, 2]
	away = Vector((seed * 5.3 + 1.7, seed * 2.9, seed * 4.1))
	size = (wide + deep + high) / 3
	points = points + np.array([noise.noise_vector(Vector(point) / (0.5 * size) + away) for point in points]) * rough * size
	made.points = points
	made = lighter(made, triangles)
	made.lies = made.points.copy()
	made.sharp = sharp
	return made


def ground_under(shapes):
	"""How high the topmost of the shapes is at a place, or nothing"""
	whole = joined(shapes)
	tree = BVHTree.FromPolygons(whole.points.tolist(), whole.faces)

	def at(x, y):
		found = tree.ray_cast(Vector((x, y, 50)), Vector((0, 0, -1)))
		return None if found[0] is None else found[0].z
	return at


def draped(high_at, x, y, wide, deep, thick=0.14, seed=0, around=12, rings=3, turn=0.0, hang=0.4):
	"""A cushion of moss over whatever is under it, hanging over its edges by up to `hang`"""
	r = random.Random(f'draped{seed}')
	reach = [r.uniform(0.62, 1.15) for _ in range(around)]
	middle = high_at(x, y) or 0.0
	points, faces = [(x, y, middle + thick)], []
	a0 = math.radians(turn)
	before = [middle] * around
	for ring in range(1, rings + 1):
		share = ring / rings
		for k in range(around):
			a = TAU * k / around
			u, v = math.cos(a) * wide / 2 * reach[k] * share, math.sin(a) * deep / 2 * reach[k] * share
			px, py = x + u * math.cos(a0) - v * math.sin(a0), y + u * math.sin(a0) + v * math.cos(a0)
			under = high_at(px, py)
			under = before[k] - hang if under is None else max(under, before[k] - hang)
			under = min(under, before[k] + 0.22)
			before[k] = under
			points.append((px, py, under + thick * (1 - share ** 2.2) - (0.05 if ring == rings else -0.045)))
	for k in range(around):
		n = (k + 1) % around
		faces.append((0, 1 + k, 1 + n))
		for ring in range(rings - 1):
			a, b = 1 + ring * around + k, 1 + ring * around + n
			faces += [(a, a + around, b + around), (a, b + around, b)]
	return Shape(points, faces, sharp=75)


def blades(x, y, z, count, high, wide, seed, spread=0.16, out=0.5):
	"""A tuft: each blade a thin thing of three sides, bent outwards"""
	r = random.Random(f'blades{seed}')
	made = []
	for k in range(count):
		a = TAU * (k + r.uniform(-0.3, 0.3)) / count
		way = vec(math.cos(a), math.sin(a), 0)
		tall, far = high * r.uniform(0.65, 1.1), out * high * r.uniform(0.5, 1.2)
		foot = vec(x, y, z) + way * spread * r.uniform(0.2, 1)
		path = [foot - vec(0, 0, 0.05), foot + way * far * 0.35 + vec(0, 0, tall * 0.62), foot + way * far + vec(0, 0, tall * r.uniform(0.75, 1.0))]
		made.append(tube(path, [wide * 0.7, wide, 0.0], 3, flat=0.35, caps=(False, False)))
	return joined(made)


def spike(path, thick, sides=5, steps=2):
	"""A tooth, a thorn, a rib: round, bent, to a point"""
	line = curve(path, steps)
	return tube(line, [thick * (1 - (k / (len(line) - 1)) ** 1.5) for k in range(len(line))], sides, caps=(False, False))


def gem(x, y, high, radius, lean=(0, 0), turn=0, z=-0.15, sides=6, seed=0):
	"""One crystal: a few sides, a slanting point"""
	r = random.Random(f'gem{seed}')
	made = turned([(radius * 0.72, 0), (radius, high * r.uniform(0.55, 0.7)), (radius * 0.55, high * 0.88), (0.004, high)], sides)
	made.points[:, 0] += np.where(made.points[:, 2] > high * 0.95, radius * r.uniform(-0.3, 0.3), 0)
	made.sharp = 12
	return made.turn(0, 0, turn).turn(lean[0], lean[1], 0).move(x, y, z)


def flames(x, y, z, high, wide, seed=0, tongues=4):
	"""A fire gone stiff: a tall one and some that lick round its foot"""
	r = random.Random(f'flames{seed}')
	made = []
	for k in range(tongues + 1):
		a = TAU * k / tongues + 0.4
		tall, radius = (high, wide * 0.62) if k == tongues else (high * r.uniform(0.5, 0.75), wide * 0.36)
		out = 0 if k == tongues else wide * 0.52
		bx, by = x + math.cos(a) * out, y + math.sin(a) * out
		path = [(bx, by, z), (bx + math.cos(a) * 0.02, by, z + tall * 0.28), (bx + r.uniform(-0.1, 0.1) * wide, by + r.uniform(-0.1, 0.1) * wide, z + tall * 0.62), (bx + r.uniform(-0.25, 0.25) * wide, by, z + tall)]
		made.append(tube(path, [radius * 0.62, radius, radius * 0.52, 0.0], 6, caps=(False, False)))
	return made


# ------------------------------------------------------------------ the rock walls

# (each: its slabs as (x, y, foot, wide, deep, high, turn, tipped forward, tipped aside, triangles), the first ones its body; where moss lies on
# them as (x, y, wide, deep, thick, turn); what grows at its foot)
GREEN_ROCKS = {
	'green_rock_1': dict(
		slabs=[
			(-0.95, 0.15, 0, 2.3, 2.1, 1.45, 9, -3, -5, 120), (1.05, 0.2, 0, 2.1, 2.0, 1.25, -8, -4, 4, 120), (-0.25, 0.55, 1.05, 1.9, 1.35, 1.05, -12, -7, -6, 120), (1.3, 0.5, 0.9, 1.15, 1.1, 0.85, 16, -6, 8, 90),
			(-1.35, -0.95, 0, 1.25, 0.85, 0.8, -12, 6, 0, 80), (0.15, -1.05, 0, 1.5, 0.8, 0.62, 7, 8, 3, 80), (1.55, -0.85, 0, 0.8, 0.75, 0.55, -24, 4, 0, 60), (0.1, 1.15, 0, 2.6, 0.7, 1.0, 4, -6, 0, 80)
		],
		moss=[(-1.45, 0.25, 1.3, 1.6, 0.13, 15), (-0.25, 0.75, 1.6, 0.9, 0.13, -10), (0.75, -0.15, 1.1, 0.9, 0.11, 30), (1.5, 0.75, 0.9, 0.9, 0.11, 0)],
		grass=[(-0.65, -1.35), (0.95, -1.25), (-1.95, -0.75)]
	),
	'green_rock_2': dict(
		slabs=[
			(-1.1, 0.15, 0, 2.0, 2.0, 1.15, -8, -3, -4, 120), (0.85, 0.2, 0, 2.3, 2.2, 1.6, 10, -5, 5, 130), (0.95, 0.45, 1.25, 1.55, 1.4, 1.3, -14, -8, 9, 130), (-1.0, 0.6, 0.75, 1.5, 1.1, 0.9, 12, -6, -6, 100),
			(-0.35, -0.95, 0, 1.45, 0.95, 0.95, 10, 7, -3, 90), (1.3, -1.05, 0, 1.3, 0.75, 0.65, -10, 6, 0, 70), (-1.65, -0.85, 0, 0.9, 0.7, 0.5, 20, 6, 0, 60), (0.0, 1.2, 0, 2.7, 0.7, 1.15, -4, -6, 0, 80)
		],
		moss=[(-1.15, 0.45, 1.7, 1.3, 0.13, 0), (0.95, 0.7, 1.1, 0.9, 0.12, 20), (0.35, -0.3, 1.0, 1.0, 0.12, 0), (-0.45, -0.85, 1.0, 0.6, 0.10, 10)],
		grass=[(0.5, -1.35), (-1.2, -1.2), (2.0, -0.7)]
	),
	'green_rock_3': dict(
		slabs=[
			(-1.3, 0.1, 0, 1.75, 1.9, 1.05, 14, -3, -6, 110), (0.15, 0.25, 0, 1.9, 2.2, 1.5, -6, -4, 2, 130), (1.4, 0.1, 0, 1.6, 1.95, 1.15, 8, -3, 6, 110), (0.3, 0.55, 1.05, 2.1, 1.2, 0.8, 8, -7, -3, 110),
			(-0.75, -1.0, 0, 1.5, 0.8, 0.75, -7, 7, 2, 80), (0.85, -1.05, 0, 1.35, 0.75, 0.9, 12, 8, 0, 80), (1.85, -0.75, 0, 0.7, 0.7, 0.45, 0, 4, 0, 60), (-0.1, 1.15, 0, 2.8, 0.7, 0.95, 3, -6, 0, 80)
		],
		moss=[(-1.35, 0.35, 1.3, 1.5, 0.13, 10), (0.55, 0.7, 1.5, 0.8, 0.12, 8), (1.5, 0.05, 1.1, 1.3, 0.12, 0), (-0.8, -0.95, 1.0, 0.55, 0.10, -5)],
		grass=[(0.1, -1.35), (-1.65, -1.05), (1.55, -1.2)]
	),
	'green_rock_end': dict(
		slabs=[(-0.25, 0.15, 0, 1.4, 1.35, 0.95, 14, -4, -5, 100), (0.5, 0.1, 0, 0.95, 1.15, 0.65, -14, 0, 8, 80), (-0.2, 0.35, 0.55, 0.9, 0.8, 0.62, -10, -6, 5, 80), (-0.3, -0.65, 0, 1.1, 0.55, 0.45, 8, 6, 0, 60)],
		moss=[(-0.45, 0.35, 1.0, 1.0, 0.10, 0), (0.55, 0.15, 0.7, 0.8, 0.09, 0)],
		grass=[(0.45, -0.65), (-0.95, -0.35)]
	)
}


def green_rock(name):
	made = Thing(name)
	said = GREEN_ROCKS[name]
	seed = sum(map(ord, name))
	rocks = []
	for k, (x, y, foot, wide, deep, high, turn, tx, ty, triangles) in enumerate(said['slabs']):
		rocks.append(slab(wide, deep, high, seed + k * 7, triangles).turn(tx, ty, turn).move(x, y, foot))
		put(made, rocks[-1], STONE if k < 4 else BARE)
	under = ground_under(rocks)
	for k, (x, y, wide, deep, thick, turn) in enumerate(said['moss']):
		put(made, draped(under, x, y, wide, deep, thick, seed + k, turn=turn), MOSS, False)
	for k, (x, y) in enumerate(said['grass']):
		z = max(under(x, y) or 0, 0) if k == 9 else 0
		put(made, blades(x, y, z, 7, 0.5, 0.05, seed + k), (GRASS, FERN)[k % 2], False)
	return made


# (each: its shards as (x, y, wide, deep, high, turn, tipped forward, tipped aside, narrower to its head, how far its head slants); bones as (x, y, high, lean))
BLACK_ROCKS = {
	'black_rock_1': dict(
		shards=[
			(-1.35, 0.35, 1.5, 1.7, 1.45, 10, -6, 12, 0.16, 0.5), (-0.45, 0.45, 1.4, 1.6, 2.45, -14, -8, 16, 0.30, 0.9), (0.55, 0.25, 1.4, 1.8, 1.55, 22, -5, 14, 0.16, 0.5), (1.3, 0.35, 1.25, 1.6, 1.95, -8, -7, 18, 0.34, 0.8),
			(-1.15, -0.65, 1.2, 1.0, 0.95, 30, 6, 12, 0.18, 0.35), (0.05, -0.8, 1.3, 1.0, 1.05, -20, 8, 14, 0.25, 0.5), (1.15, -0.8, 1.2, 0.9, 0.7, 12, 6, 10, 0.16, 0.3), (-0.6, -1.25, 0.8, 0.6, 0.45, 40, 6, 10, 0.2, 0.2),
			(-0.9, 1.1, 1.5, 0.9, 1.1, 5, -8, 8, 0.2, 0.4), (0.7, 1.1, 1.6, 0.9, 1.2, -12, -8, 10, 0.2, 0.5)
		],
		bones=[(1.65, -0.95, 1.1, 25), (-1.85, -0.8, 0.9, -30)],
		grass=[(0.55, -1.4), (-1.35, -1.25)]
	),
	'black_rock_2': dict(
		shards=[
			(-1.45, 0.3, 1.35, 1.7, 1.25, -12, -5, 12, 0.16, 0.4), (-0.55, 0.4, 1.35, 1.7, 1.75, 16, -6, 14, 0.24, 0.7), (0.55, 0.35, 1.6, 1.8, 2.75, -6, -8, 15, 0.34, 1.0), (1.5, 0.25, 1.1, 1.6, 1.45, 20, -5, 16, 0.2, 0.5),
			(-0.95, -0.7, 1.3, 1.0, 0.8, -18, 7, 10, 0.16, 0.3), (0.2, -0.75, 1.2, 1.0, 1.2, 24, 7, 14, 0.25, 0.55), (1.25, -0.75, 1.3, 1.0, 0.85, -10, 7, 12, 0.18, 0.35), (-0.25, -1.3, 0.8, 0.5, 0.4, 10, 6, 8, 0.2, 0.2),
			(-0.8, 1.1, 1.6, 0.8, 1.0, -6, -8, 8, 0.2, 0.4), (0.95, 1.1, 1.5, 0.9, 1.35, 10, -8, 12, 0.2, 0.5)
		],
		bones=[(0.75, -1.3, 0.9, 10), (-1.8, -0.8, 1.2, -25)],
		grass=[(-0.95, -1.35), (1.85, -1.1)]
	),
	'black_rock_3': dict(
		shards=[
			(-1.5, 0.3, 1.25, 1.6, 1.55, 14, -5, 15, 0.26, 0.6), (-0.6, 0.35, 1.35, 1.7, 1.25, -18, -5, 10, 0.16, 0.4), (0.35, 0.4, 1.3, 1.7, 1.9, 8, -7, 16, 0.3, 0.8), (1.3, 0.3, 1.4, 1.6, 1.3, -14, -5, 13, 0.18, 0.5),
			(-1.3, -0.75, 1.1, 0.9, 0.65, -8, 6, 10, 0.16, 0.25), (-0.3, -0.75, 1.3, 1.0, 1.0, 26, 8, 13, 0.25, 0.5), (0.85, -0.8, 1.2, 1.0, 0.75, -16, 7, 10, 0.18, 0.3), (1.7, -0.75, 0.8, 0.8, 0.8, 30, 5, 14, 0.3, 0.4),
			(-0.95, 1.05, 1.6, 0.8, 0.95, 8, -8, 8, 0.2, 0.35), (0.75, 1.1, 1.6, 0.8, 1.05, -6, -8, 10, 0.2, 0.45)
		],
		bones=[(0.3, -1.35, 1.0, -12)],
		grass=[(-0.85, -1.35), (1.3, -1.35)]
	),
	'black_rock_end': dict(
		shards=[(-0.4, 0.25, 1.1, 1.1, 0.9, 12, -5, 12, 0.18, 0.4), (0.1, 0.2, 0.9, 1.0, 1.3, -16, -6, 16, 0.34, 0.7), (0.6, 0.1, 0.8, 1.0, 0.65, 20, -3, 14, 0.2, 0.3), (-0.25, -0.5, 1.0, 0.7, 0.5, -12, 6, 10, 0.18, 0.2), (0.5, -0.55, 0.6, 0.5, 0.35, 30, 6, 8, 0.2, 0.15)],
		bones=[(0.9, -0.5, 0.75, 20)],
		grass=[(-0.95, -0.4)]
	)
}


def shard(wide, deep, high, seed, taper=0.2, slant=0.5, chamfer=0.045, sides=5):
	"""A piece of slate as it splits: straight sides, its head cut off askew, highest on its left"""
	r = random.Random(f'shard{seed}')
	spots = []
	for k in range(sides):
		a = TAU * (k + 0.5 + r.uniform(-0.24, 0.24)) / sides
		c, s = math.cos(a), math.sin(a)
		far = 1 / (abs(c) ** 3 + abs(s) ** 3) ** (1 / 3)
		spots.append((c * far * wide / 2, s * far * deep / 2))
	aside = r.uniform(-0.35, 0.35)
	mesh = bmesh.new()
	low = [mesh.verts.new((x, y, -0.4)) for x, y in spots]
	top = [mesh.verts.new((x * (1 - taper) - wide * taper * 0.2, y * (1 - taper), high - slant * (x / wide + 0.5) - slant * aside * (y / deep + 0.5))) for x, y in spots]
	mesh.faces.new(low[::-1])
	mesh.faces.new(top)
	for k in range(sides):
		n = (k + 1) % sides
		mesh.faces.new((low[k], low[n], top[n], top[k]))
	bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
	rims = [edge for edge in mesh.edges if max(edge.verts[0].co.z, edge.verts[1].co.z) > 0]
	bmesh.ops.bevel(mesh, geom=rims, offset=chamfer, segments=1, affect='EDGES')
	made = _from_bmesh(mesh)
	made.sharp = 20
	return made


def black_rock(name):
	made = Thing(name)
	said = BLACK_ROCKS[name]
	seed = sum(map(ord, name)) + 11
	for k, (x, y, wide, deep, high, turn, tx, ty, taper, slant) in enumerate(said['shards']):
		put(made, shard(wide, deep, high, seed + k * 7, taper, slant, 0.05 + 0.02 * (k % 3), 5 + k % 2).turn(tx, ty, turn).move(x, y, 0), SLATE)
	for k, (x, y, high, lean) in enumerate(said['bones']):
		for side, share in ((0, 1.0), (0.26, 0.62)):
			tall, aside = high * share, math.sin(math.radians(lean))
			put(made, spike([(x + side, y, -0.15), (x + side + aside * 0.1, y - 0.16, tall * 0.45), (x + side + aside * 0.45, y - 0.10, tall)], 0.12 * share + 0.02), BONE, False, fine=0.8)
	for k, (x, y) in enumerate(said['grass']):
		put(made, blades(x, y, 0, 7, 0.45, 0.05, seed + k), RUST_GRASS, False)
	return made


# ------------------------------------------------------------------ walls and pillars


def wall_blocks(courses, seed, jitter=0.03, chamfer=0.05):
	"""
	Blocks four long in courses, (foot, head, deep, how many): what stands at either end stands there in every piece alike, so that they join
	"""
	r = random.Random(f'wall{seed}')
	made = []
	for foot, head, deep, count in courses:
		cuts = [-2.0] + [-2 + 4 * (k + r.uniform(-0.14, 0.14)) / count for k in range(1, count)] + [2.0]
		for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
			last = k in (0, count - 1)
			off = 0 if last else r.uniform(-jitter, jitter)
			tall = head - foot + (0 if last else r.uniform(-0.5, 0.5) * jitter)
			made.append(hewn(b - a - 0.012, deep, tall, chamfer).turn(0, 0, 0 if last else r.uniform(-1.2, 1.2)).move((a + b) / 2, off, foot))
	return made


def green_wall(name):
	made = Thing(name)
	blocks = wall_blocks([(-0.3, 0.32, 0.90, 4), (0.31, 0.80, 0.70, 5), (0.79, 1.24, 0.68, 4)], 3)
	caps = wall_blocks([(1.23, 1.5, 0.86, 3)], 5, 0.02, 0.07)
	put(made, blocks + caps, DRESSED)
	under = ground_under(blocks + caps)
	for k, (x, y, wide, deep) in enumerate(((-0.95, 0.05, 1.1, 0.75), (0.95, -0.1, 0.8, 0.6))):
		put(made, draped(under, x, y, wide, deep, 0.08, 40 + k, hang=0.35), MOSS, False)
	for k, (x, y) in enumerate(((-1.35, -0.5), (0.6, -0.52), (1.3, 0.5))):
		put(made, blades(x, y, 0, 6, 0.42, 0.045, 50 + k), (GRASS, FERN)[k % 2], False)
	return made


def pillar_body(made, paint, seed, cap=0.98):
	stones = [hewn(1.3, 1.3, 0.62, 0.08).move(0, 0, -0.3), hewn(1.1, 1.1, 0.24, 0.06).move(0, 0, 0.31), hewn(0.86, 0.86, 0.62, 0.06).move(0, 0, 0.54), hewn(0.84, 0.84, 0.50, 0.06).turn(0, 0, 1.5).move(0, 0, 1.15)]
	stones += [hewn(cap, cap, 0.14, 0.05).move(0, 0, 1.64), hewn(cap + 0.14, cap + 0.14, 0.18, 0.06).move(0, 0, 1.77)]
	put(made, stones, paint)
	return stones


def green_pillar(name):
	made = Thing(name)
	stones = pillar_body(made, DRESSED, 2)
	put(made, turned([(0.40, 1.93), (0.34, 2.02), (0.30, 2.04), (0.20, 2.03)], 8), BRASS, False)
	put(made, gem(0, 0, 0.66, 0.20, z=1.95, seed=1), BLUE, False, fine=1.4)
	for k in range(4):
		a = TAU * k / 4 + TAU / 8
		out = vec(math.cos(a), math.sin(a), 0)
		path = [out * 0.27 + vec(0, 0, 1.98), out * 0.38 + vec(0, 0, 2.16), out * 0.27 + vec(0, 0, 2.40)]
		put(made, spike(path, 0.055, 4, 1), BRASS, False)
	# (a pane of the same light let into each side)
	for k in range(4):
		put(made, hewn(0.20, 0.06, 0.52, 0.02).move(0, -0.43, 0.98).turn(0, 0, 90 * k), BLUE, False)
	under = ground_under(stones)
	put(made, draped(under, 0.34, 0.36, 0.5, 0.4, 0.05, 61, hang=0.1, around=9, rings=2), MOSS, False)
	return made


def black_wall(name):
	made = Thing(name)
	put(made, wall_blocks([(-0.3, 0.34, 0.90, 4), (0.33, 0.86, 0.66, 4), (0.85, 1.26, 0.62, 5)], 13, 0.025, 0.04), DARK_BLOCK)
	# (its head a ridge: a roof of slabs, and iron thorns along it)
	for k in range(4):
		ridge = flat([(-0.43, 0), (0.43, 0), (0.43, 0.08), (0.05, 0.30), (-0.05, 0.30), (-0.43, 0.08)], 0.988, 0.02).turn(0, 0, 90).move(-1.5 + k, 0, 1.24)
		put(made, ridge, COLD_SLATE)
	for k in range(4):
		x = -1.5 + k
		put(made, hewn(0.24, 0.24, 0.16, 0.03).move(x, 0, 1.44), BLACK_IRON)
		put(made, spike([(x, 0, 1.55), (x + 0.02, 0.01, 1.85), (x + 0.10, 0.02, 2.15)], 0.10, 5, 1), BLACK_IRON if k % 2 else BONE, False)
	put(made, blades(-1.0, -0.5, 0, 6, 0.4, 0.045, 71), RUST_GRASS, False)
	return made


def black_pillar(name):
	made = Thing(name)
	pillar_body(made, DARK_BLOCK, 4, 0.94)
	put(made, turned([(0.26, 1.93), (0.44, 2.04), (0.47, 2.16), (0.38, 2.15), (0.30, 2.08)], 8), BLACK_IRON, False)
	put(made, flames(0, 0, 2.04, 0.86, 0.36, 3, 3), FIRE, False, fine=1.2)
	for k in range(4):
		a = TAU * k / 4 + TAU / 8
		out = vec(math.cos(a), math.sin(a), 0)
		put(made, spike([out * 0.56 + vec(0, 0, 1.70), out * 0.84 + vec(0, 0, 1.98), out * 0.70 + vec(0, 0, 2.42)], 0.10, 5, 2), BONE, False)
	return made


# ------------------------------------------------------------------ crystals, lights, thorns

CLUSTERS = {
	1: dict(
		gems=[(0, 0.05, 1.12, 0.20, 4, 5, 0), (-0.27, 0.0, 0.85, 0.15, 6, -24, 20), (0.28, 0.06, 0.78, 0.15, -4, 26, 40), (0.05, -0.25, 0.62, 0.13, 30, 8, 10), (-0.16, -0.24, 0.45, 0.10, 34, -26, 30), (0.1, 0.3, 0.6, 0.12, -28, 10, 0)],
		stones=[(0.42, -0.25, 0.5, 0.4, 0.22), (-0.45, 0.15, 0.55, 0.5, 0.28), (0.2, 0.4, 0.6, 0.4, 0.25)]
	),
	2: dict(
		gems=[
			(0.02, 0.1, 2.12, 0.33, 3, 4, 0), (-0.42, 0.05, 1.55, 0.25, 6, -20, 20), (0.46, 0.12, 1.4, 0.25, -2, 24, 40), (0.1, -0.38, 1.05, 0.20, 28, 10, 10), (-0.28, -0.38, 0.8, 0.17, 32, -22, 30),
			(0.15, 0.5, 1.1, 0.2, -26, 12, 0), (0.62, -0.28, 0.62, 0.14, 24, 38, 25), (-0.7, -0.15, 0.6, 0.14, 12, -42, 15)
		],
		stones=[(0.6, -0.45, 0.8, 0.6, 0.32), (-0.68, 0.25, 0.9, 0.8, 0.42), (0.35, 0.65, 0.9, 0.6, 0.38), (-0.35, -0.7, 0.55, 0.45, 0.24)]
	)
}


def crystals(name):
	made = Thing(name)
	blue, size = name.startswith('blue'), int(name[-1])
	for k, (x, y, high, radius, tx, ty, turn) in enumerate(CLUSTERS[size]['gems']):
		put(made, gem(x, y, high + 0.15, radius, (tx, ty), turn + (0 if blue else 30), seed=k + (0 if blue else 20), sides=6 if blue else 5), BLUE if blue else RED, fine=1.2)
	for k, (x, y, wide, deep, high) in enumerate(CLUSTERS[size]['stones']):
		put(made, slab(wide, deep, high, 200 + k + size * 5, 50).turn(0, 0, 40 * k).move(x, y, 0) if blue else shard(wide, deep, high * 1.25, 210 + k, 0.25, 0.1).turn(0, 0, 50 * k).move(x, y, 0), STONE if blue else COLD_SLATE)
	return made


def lantern_stone(name):
	made = Thing(name)
	stones = [slab(0.85, 0.75, 0.30, 301, 60).turn(0, 0, 15), slab(0.56, 0.52, 0.72, 302, 80, square=6).turn(0, 3, -10)]
	put(made, stones, STONE)
	put(made, turned([(0.22, 0.70), (0.24, 0.74), (0.24, 0.79), (0.15, 0.80)], 6), BRASS, False)
	put(made, turned([(0.15, 0.78), (0.235, 0.90), (0.225, 1.04), (0.13, 1.17)], 6), GLASS, False, fine=1.5)
	put(made, turned([(0.13, 1.155), (0.155, 1.165), (0.14, 1.20), (0.05, 1.25), (0.05, 1.29), (0.004, 1.32)], 6), BRASS, False)
	for k in range(6):
		a = TAU * k / 6
		put(made, tube([(math.cos(a) * far, math.sin(a) * far, z) for far, z in ((0.155, 0.78), (0.242, 0.90), (0.232, 1.04), (0.13, 1.18))], 0.02, 4, caps=(False, False)), BRASS, False)
	put(made, draped(ground_under(stones), -0.24, 0.2, 0.45, 0.4, 0.06, 303, around=9, rings=2, hang=0.2), MOSS, False)
	put(made, blades(0.35, -0.3, 0, 6, 0.36, 0.04, 304), GRASS, False)
	return made


def ember_stone(name):
	made = Thing(name)
	put(made, [shard(0.8, 0.7, 0.34, 311, 0.15, 0.1).turn(0, 0, 20), shard(0.55, 0.5, 0.82, 312, 0.12, 0.06).turn(0, 4, -10)], SLATE)
	put(made, turned([(0.12, 0.72), (0.24, 0.84), (0.26, 0.94), (0.19, 0.92)], 6), BLACK_IRON, False)
	put(made, flames(0, 0, 0.84, 0.52, 0.24, 5, 3), FIRE, False, fine=1.4)
	for k in range(3):
		a = TAU * k / 3 + 0.5
		out = vec(math.cos(a), math.sin(a), 0)
		put(made, spike([out * 0.22 + vec(0, 0, 0.55), out * 0.44 + vec(0, 0, 0.80), out * 0.34 + vec(0, 0, 1.16)], 0.065, 5, 2), BONE, False)
	put(made, blades(0.36, -0.28, 0, 6, 0.34, 0.04, 314), RUST_GRASS, False)
	return made


def thorn_spikes(name):
	made = Thing(name)
	for k, (turn, high, far, thick) in enumerate(((100, 2.5, 0.75, 0.20), (20, 1.9, 0.95, 0.17), (175, 2.05, 0.9, 0.18), (255, 1.35, 0.95, 0.15), (320, 1.5, 0.8, 0.15), (215, 0.9, 1.0, 0.11), (60, 1.0, 1.05, 0.11))):
		a = math.radians(turn)
		out = vec(math.cos(a), math.sin(a), 0)
		side = vec(-math.sin(a), math.cos(a), 0) * (0.18 if k % 2 else -0.18)
		line = [out * 0.1 - vec(0, 0, 0.3), out * far * 0.62 + side + vec(0, 0, high * 0.30), out * far * 0.98 + side + vec(0, 0, high * 0.66), out * far * 0.62 + vec(0, 0, high)]
		put(made, spike(line, thick * 1.3, 6, 3), THORN, False)
		# (the small ones on its back)
		for share, tall in ((0.30, 0.34), (0.58, 0.28)):
			path = curve(line, 6)
			spot = path[int(share * len(path))]
			put(made, spike([spot, spot + out * tall * 0.7 + vec(0, 0, 0.08), spot + out * tall + vec(0, 0, 0.24)], thick * 0.6, 4, 1), THORN, False)
	put(made, [shard(0.7, 0.6, 0.35, 321, 0.25, 0.15).turn(0, 0, 30).move(0.1, -0.15, 0), shard(0.5, 0.5, 0.28, 322, 0.25, 0.1).move(-0.35, 0.2, 0)], COLD_SLATE)
	return made


# ------------------------------------------------------------------ what both sides have

PIT_STONES = {
	'pit_stone_1': dict(stones=[(0, 0.1, 2.15, 1.0, 3.35, -5, -4, 3, 0.22, 180), (-0.85, -0.45, 1.1, 0.8, 0.95, 20, 6, -6, 0.1, 70), (0.9, -0.35, 0.9, 0.8, 0.6, -25, 6, 4, 0.1, 60), (0.55, 0.65, 1.2, 0.6, 1.0, 8, -6, 4, 0.1, 60)], moss=[(0.05, 0.15, 1.3, 0.8, 0.12), (-0.85, -0.4, 0.8, 0.6, 0.10)], grass=[(0.1, -0.75)]),
	'pit_stone_2': dict(stones=[(-0.45, 0.1, 1.45, 0.95, 3.6, 8, -5, -5, 0.28, 160), (0.65, 0.05, 1.15, 0.9, 2.15, -10, -3, 7, 0.14, 120), (0.35, -0.7, 1.2, 0.65, 0.55, 14, 10, 0, 0.1, 70), (-0.9, -0.45, 0.7, 0.6, 0.6, -20, 5, -5, 0.1, 60)], moss=[(0.7, 0.1, 0.9, 0.8, 0.12), (-0.45, 0.2, 0.8, 0.6, 0.10)], grass=[(1.05, -0.55)]),
	'pit_stone_3': dict(stones=[(0.2, 0.1, 2.0, 1.05, 2.45, 4, -4, 4, 0.12, 170), (-0.15, 0.2, 1.45, 0.8, 3.05, -6, -4, 9, 0.3, 120), (-0.95, -0.3, 0.9, 0.9, 1.15, -14, 4, -10, 0.16, 80), (0.75, -0.65, 1.1, 0.6, 0.45, 22, 8, 0, 0.1, 60)], moss=[(0.6, 0.15, 1.0, 0.9, 0.12), (-0.95, -0.25, 0.7, 0.7, 0.09)], grass=[(-0.2, -0.75)])
}


def pit_stone(name):
	made = Thing(name)
	said = PIT_STONES[name]
	seed = 400 + int(name[-1]) * 20
	rocks = []
	for k, (x, y, wide, deep, high, turn, tx, ty, tip, triangles) in enumerate(said['stones']):
		rocks.append(slab(wide, deep, high, seed + k, triangles, square=6, cuts=6, rough=0.022, tip=tip, slope=0.35 if k < 2 else 0.15).turn(tx, ty, turn).move(x, y, 0))
		put(made, rocks[-1], CARVED if k < 2 else PIT)
	under = ground_under(rocks)
	for k, (x, y, wide, deep, thick) in enumerate(said['moss']):
		put(made, draped(under, x, y, wide, deep, thick, seed + 30 + k, hang=0.3), MOSS, False)
	for k, (x, y) in enumerate(said['grass']):
		put(made, blades(x, y, 0, 7, 0.45, 0.05, seed + 40 + k), FERN, False)
	return made


def plank_bridge(name):
	"""Boards across two beams: its top at a tenth of a cell, nothing on it to trip over"""
	made = Thing(name)
	r = random.Random(name)
	for y in (-0.72, 0.72):
		put(made, beam((-3.0, y, -0.06), (3.0, y + 0.03, -0.06), 0.22, 0.2), DARK_WOOD, False)
	x = -2.98
	while x < 2.85:
		wide = min(r.uniform(0.25, 0.36), 3.0 - x)
		short = r.random() < 0.14
		a, b = -1.0 + r.uniform(0, 0.10) + (0.18 if short else 0), 1.0 - r.uniform(0, 0.10)
		skew = r.uniform(-0.02, 0.02)
		put(made, beam((x + wide / 2 - skew, a, 0.065 + r.uniform(-0.01, 0.01)), (x + wide / 2 + skew, b, 0.065 + r.uniform(-0.01, 0.01)), wide - 0.035, 0.06, chamfer=0.014), WOOD, True, tint=(t := r.uniform(0.82, 1.1), t * r.uniform(0.96, 1.0), t * r.uniform(0.9, 1.0)))
		x += wide
	for y in (-0.80, 0.80):
		for k in range(3):
			put(made, beam((-2.95 + k * 1.97, y, 0.118), (-1.03 + k * 1.97, y + r.uniform(-0.03, 0.03), 0.118), 0.11, 0.05, chamfer=0.014), DARK_WOOD, False)
	return made


def bottle(x, y, z, high, radius, paint, kind=0):
	"""A potion with its cork: round, tall, or a flask"""
	line = (
		[(0.55, 0), (1.0, 0.16), (1.0, 0.40), (0.34, 0.66), (0.30, 0.86), (0.44, 0.88), (0.40, 0.93)],
		[(0.80, 0), (0.84, 0.10), (0.84, 0.56), (0.34, 0.72), (0.32, 0.88), (0.46, 0.90), (0.42, 0.95)],
		[(0.95, 0), (1.05, 0.10), (0.34, 0.60), (0.30, 0.84), (0.46, 0.87), (0.42, 0.92)]
	)[kind]
	body = turned([(radius * wide, high * up) for wide, up in line], 7).move(x, y, z)
	body.sharp = 60
	cork = turned([(radius * 0.30, high * 0.90), (radius * 0.34, high * 1.04), (0.003, high * 1.05)], 5).move(x, y, z)
	return [(body, paint), (cork, CORK)]


def awning(place, wide, tall, across, down, thick=0.045):
	"""A cloth seen from both sides"""
	points, lies = [], []
	for i in range(down + 1):
		for j in range(across + 1):
			points.append(place(j / across, i / down))
			lies.append((j / across * wide, i / down * tall, 0))
	count, columns = len(points), across + 1
	points += [(x, y, z - thick) for x, y, z in points]
	lies += lies
	quads = [(i * columns + j, (i + 1) * columns + j, (i + 1) * columns + j + 1, i * columns + j + 1) for i in range(down) for j in range(across)]
	rim = [*range(columns), *[(i + 1) * columns - 1 for i in range(1, down + 1)], *range(count - 2, count - columns - 1, -1), *[i * columns for i in range(down - 1, 0, -1)]]
	faces = quads + [tuple(k + count for k in quad[::-1]) for quad in quads] + [(a, b, b + count, a + count) for a, b in zip(rim, rim[1:] + rim[:1])]
	return wound(Shape(points, faces, lies, sharp=60))


def wheel(x, y, z, radius, wood, iron, tilt=0):
	parts = [(hoop(radius, 0.055, sides=4, steps=16).turn(90, 0, 0), wood), (hoop(radius + 0.045, 0.025, sides=4, steps=16).turn(90, 0, 0), iron)]
	parts += [(beam((0, 0, 0), (math.cos(TAU * k / 8) * radius, 0, math.sin(TAU * k / 8) * radius), 0.055, 0.045), wood) for k in range(8)]
	parts.append((turned([(0.06, -0.10), (0.11, -0.05), (0.11, 0.05), (0.06, 0.10), (0.003, 0.11)], 8).turn(90, 0, 0), iron))
	return [(shape.turn(tilt, 0, 0).move(x, y, z), paint) for shape, paint in parts]


def trader_tent(name):
	"""
	A stall on a cart: a patched cloth over it that falls to the ground behind, bottles on its board and along its eave, a lamp at each end. What is for
	sale is at the very front, where the play camera looks under the cloth
	"""
	made = Thing(name)
	green = name.endswith('green')
	r = random.Random(name)
	wood, metal_, sail = (WOOD, BRASS, GREEN_SAIL) if green else (DARK_WOOD, BLACK_IRON, BLACK_SAIL)

	def all_of(parts, **more):
		for shape, paint in parts:
			put(made, shape, paint, False, **more)
	# the cart: its board, its sides, a wheel before it, a leg, its shafts
	for k in range(4):
		put(made, beam((-1.3, -0.66 + k * 0.30, 0.80), (1.28, -0.66 + k * 0.30, 0.80 + r.uniform(-0.01, 0.01)), 0.285, 0.07), wood)
	put(made, hewn(2.3, 0.07, 0.36, 0.015).move(0, -0.72, 0.42), wood, tint=(0.9, 0.86, 0.82))
	for x in (-1.14, 1.14):
		put(made, hewn(0.07, 1.0, 0.36, 0.015).move(x, -0.2, 0.42), wood)
		put(made, beam((x, -0.6, -0.2), (x, -0.6, 0.45), 0.10, 0.10), wood)
	all_of(wheel(-0.55, -0.86, 0.54, 0.50, wood, metal_))
	for y in (-0.5, 0.2):
		put(made, beam((1.1, y, 0.60), (1.62, y * 0.9, 0.16), 0.08, 0.08), wood, False)
	# its poles and the cloth over them
	if green:
		for x in (-1.3, 1.3):
			put(made, tube([(x, -0.62, 0.3), (x * 1.01, -0.68, 2.02)], 0.05, 6), wood, False)
			put(made, tube([(x, 0.42, -0.2), (x * 0.98, 0.36, 2.72)], 0.055, 6), wood, False)
	else:
		for side in (-1, 1):
			# (ribs of something large hold the black one up)
			put(made, tube(curve([(side * 1.25, -0.55, 0.2), (side * 1.46, -0.66, 1.2), (side * 1.24, -0.72, 2.1), (side * 0.98, -0.80, 2.5)], 3), [0.09, 0.085, 0.07, 0.015], 6), BONE, False)
			put(made, tube(curve([(side * 1.3, 0.45, -0.2), (side * 1.42, 0.42, 1.5), (side * 1.20, 0.36, 2.55), (side * 1.02, 0.3, 2.85)], 3), [0.09, 0.09, 0.07, 0.015], 6), BONE, False)
	put(made, tube([(-1.42, 0.36, 2.68), (0, 0.36, 2.60), (1.42, 0.36, 2.68)], 0.05, 6), wood, False)

	def over(u, v):
		x = (u - 0.5) * 2
		sag = (1 - x * x)
		# (from the eave in front up to the ridge, then down behind)
		if v < 0.45:
			t = v / 0.45
			y, z = -0.86 + 1.22 * t, 2.02 + 0.72 * t - 0.10 * math.sin(math.pi * t) - 0.10 * sag
		else:
			t = (v - 0.45) / 0.55
			y, z = 0.36 + 0.95 * t ** 0.8, 2.74 - 2.35 * t - 0.10 * sag * (1 - t) + 0.10 * math.sin(math.pi * t)
		return (x * (1.42 + 0.08 * v) + 0.02 * math.sin(v * 9), y + 0.05 * math.sin(u * 15) * v, z + 0.03 * math.cos(u * 12.6))

	put(made, awning(over, 2.9, 3.8, 8, 9), sail, False, fine=1.15)
	# (rags along the eave, every other one of the second cloth)
	for k in range(8):
		u = (k + 0.5) / 8
		x, y, z = over(u, 0.0)
		long = r.uniform(0.20, 0.30)
		tongue = flat([(-0.17, 0.02), (0.17, 0.02), (0.15, -long * 0.6), (0.0, -long), (-0.15, -long * 0.6)], 0.025).turn(-12, 0, 0).move(x, y - 0.01, z)
		put(made, tongue, HEM if green else BLOOD_HEM, False)
	# what is sold: on the board, and on strings from the eave
	stock = [RED_VIAL, BLUE_VIAL, GREEN_VIAL, GOLD_VIAL] if green else [RED_VIAL, VIOLET_VIAL, GOLD_VIAL, BLUE_VIAL]
	for k in range(7):
		x = -1.02 + k * 0.33
		big = k in (1, 4)
		all_of(bottle(x, -0.62 + 0.06 * (k % 2), 0.835, 0.52 if big else r.uniform(0.32, 0.40), 0.16 if big else 0.115, stock[k % 4], k % 3), fine=1.2)
	for k, x in enumerate((-0.62, 0.05, 0.70)):
		top = over(x / 2.84 + 0.5, 0.0)[2]
		put(made, beam((x, -0.90, top), (x, -0.90, top - 0.34), 0.02, 0.02), ROPE, False)
		all_of(bottle(x, -0.90, top - 0.66, 0.36, 0.125, stock[(k + 2) % 4], 0), fine=1.2)
	for x in (-1.40, 1.40):
		z = 1.62
		put(made, beam((x, -0.90, 2.06), (x, -0.90, z + 0.30), 0.025, 0.025), metal_, False)
		put(made, turned([(0.09, z - 0.02), (0.17, z + 0.07), (0.15, z + 0.20), (0.08, z + 0.27)], 6).move(x, -0.90, 0), GLASS if green else FIRE, False, fine=1.3)
		put(made, turned([(0.09, z + 0.26), (0.10, z + 0.28), (0.04, z + 0.33), (0.003, z + 0.34)], 6).move(x, -0.90, 0), metal_, False)
		put(made, turned([(0.003, z - 0.05), (0.10, z - 0.04), (0.11, z + 0.0), (0.07, z + 0.01)], 6).move(x, -0.90, 0), metal_, False)
	# what stands about it: a great bottle for a sign, sacks, a chest
	all_of(bottle(1.18, -1.12, -0.02, 0.92, 0.27, GREEN_VIAL if green else VIOLET_VIAL, 0), fine=1.1)
	sack = ball((0.28, 0.25, 0.25), 2, 0.25, 5, 0.5)
	put(made, [sack.move(-1.38, -0.95, 0.18), sack.scale(0.8).turn(0, 0, 60).move(-1.02, -1.18, 0.13)], SACK)
	put(made, hewn(0.55, 0.42, 0.34, 0.03).turn(0, 0, -12).move(0.52, -1.12, 0), wood)
	put(made, hewn(0.59, 0.46, 0.10, 0.03).turn(0, 0, -12).move(0.52, -1.12, 0.33), metal_)
	# (a rolled rug across the top of the cloth, tied on)
	put(made, tube([(-0.62, 0.46, 2.66), (0.62, 0.46, 2.66)], 0.13, 8), HEM if green else BLOOD_HEM, False)
	for x in (-0.38, 0.38):
		put(made, tube([(x - 0.03, 0.46, 2.66), (x + 0.03, 0.46, 2.66)], 0.145, 8), ROPE, False)
	return made


PIT = mossy(base='#8b9190', dark='#5b6369', pale='#bcc1b6', moss=0.34)
CARVED = worn_carving()
THORN = thorn()
CORK = Paint('plain', base='#a67c4e', size=0.1)
SACK = Paint('plain', base='#a8906a', size=0.25)
GREEN_SAIL = patched()
BLACK_SAIL = patched(base='#565068', other='#77383f', third='#8f8478', dirt=0.25)
HEM = Paint('plain', base='#a88a4e', size=0.3)
BLOOD_HEM = Paint('plain', base='#84363a', size=0.3)
RED_VIAL, BLUE_VIAL = vial(), vial(base='#2f7fe0', pale='#a8e4ff')
GREEN_VIAL, GOLD_VIAL, VIOLET_VIAL = vial(base='#3fae4a', pale='#c8f59a'), vial(base='#e8981e', pale='#ffe79a'), vial(base='#8a44d0', pale='#e6b8ff')

# ------------------------------------------------------------------

# (each: its maker, and whether all of it is drawn in the one material that shines)
# (all in the material that shines: what it adds to everything lifts the shaded sides as well, and a land's stones are then of one light)
GREEN = {
	**{name: (green_rock, True) for name in GREEN_ROCKS},
	'green_wall': (green_wall, True),
	'green_pillar': (green_pillar, True),
	'blue_crystals_1': (crystals, True),
	'blue_crystals_2': (crystals, True),
	'lantern_stone': (lantern_stone, True)
}
BLACK = {
	**{name: (black_rock, True) for name in BLACK_ROCKS},
	'black_wall': (black_wall, True),
	'black_pillar': (black_pillar, True),
	'red_crystals_1': (crystals, True),
	'red_crystals_2': (crystals, True),
	'thorn_spikes': (thorn_spikes, True),
	'ember_stone': (ember_stone, True)
}
BOTH = {**{name: (pit_stone, True) for name in PIT_STONES}, 'plank_bridge': (plank_bridge, True), 'trader_tent_green': (trader_tent, True), 'trader_tent_black': (trader_tent, True)}
FAMILIES = {'green': ('land_green', 2048, GREEN), 'black': ('land_black', 2048, BLACK), 'both': ('land_both', 2048, BOTH)}

if __name__ == '__main__':
	asked = sys.argv[sys.argv.index('--') + 1 :]
	for key, (name, side, things) in FAMILIES.items():
		if key in asked or 'all' in asked:
			family = Family(name, side, least={'land_green': 0.46, 'land_black': 0.36}.get(name, 0.42))
			for each, (maker, burns) in things.items():
				family.take(maker(each), burns)
			family.finish()
