"""
Things made for the icons alone: hands, boots, hooks, bones, rope, coins … whatever a picture needs and no model has. Each is made by a function of its name and
gives its objects and its spots (places on it the painting asks for). They are said with a few shapes (`pipe`, `lathe`, `slab`, `lump`) and a few stuffs (`iron`, `bone`, `wood` …),
which are worn by themselves: rust in the hollows, bright edges, cracks.
"""
import hashlib
import inspect
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import posters
from brush import curve
from posters import Nodes, tint

makers = {}


def prop(maker):
	makers[maker.__name__] = maker
	return maker


def make(name, **said):
	made = makers[name](**said)
	things, spots = made if isinstance(made, tuple) else (made, {})
	flat = []
	for one in things: flat += one if isinstance(one, list) else [one]
	return flat, spots


def stamp(name): return hashlib.sha1((inspect.getsource(makers[name]) + STUFFS_SAID + SHAPES_SAID).encode()).hexdigest()[:12]


# ================================================================ stuffs
def worn(name, base, other, dark, scale=1.0, rough=.7, metal=0.0, dents=.5, grain=.5, cracks=0.0, glow=None, heat=4.0, edge=None, stretch=(1, 1, 1),
		sheen=0.0, through=0.0, wet=0.0, gap=.05, seed=0.0):
	"""
	One stuff: `base` and `other` in clouds, `dark` where it is hollow, `edge` where it is rubbed. `cracks`: how many run through it (their light: `glow`, `heat`),
	`through`: how much light goes into it, `stretch`: how its grain lies
	"""
	n = Nodes(name)
	where = n.add('VectorMath', operation='SCALE', i0=n.add('TexCoord', out=3), Scale=scale)
	where = n.add('VectorMath', operation='ADD', i0=n.add('VectorMath', operation='MULTIPLY', i0=where, i1=stretch), i1=(seed, seed * 2, seed * 3))
	bent = n.add('Bevel', samples=4, Radius=.02 / max(scale, .05))
	flat = n.add('NewGeometry', out=1)
	rub = n.add('MapRange', Value=n.add('VectorMath', out=1, operation='DOT_PRODUCT', i0=bent, i1=flat), From_Min=.995, From_Max=.86)
	# (metal is not clouded: it is dull where nobody rubs it, dark in its seams, and scratched)
	bent_in = n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=n.add('NewGeometry', out=7), From_Min=.505, From_Max=.44)
	hollow = n.add('AmbientOcclusion', out=1, samples=6, Distance=.16 / max(scale, .05))
	clouds, fine = n.clouds(where, 3.0, 8.0, .36, .68, 1.0), n.clouds(where, 14.0, 8.0, .38, .66, 7.0)
	if metal > .5:
		lines = n.clouds(n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(40.0, 40.0, 3.0)), 1.0, 4.0, .52, .74, 5.0)
		fine = n.sum('MAXIMUM', bent_in, n.sum('MULTIPLY', lines, .30))
		clouds = n.sum('MULTIPLY', n.clouds(where, 1.2, 3.0, .30, .75, 1.0), .7)
	colour = n.mix(clouds, tint(base), tint(other))
	colour = n.mix(n.sum('MULTIPLY', fine, .85 if metal > .5 else .45), colour, tint(dark))
	colour = n.mix(n.add('MapRange', Value=hollow, From_Min=.75, From_Max=.18), colour, tint(dark, .6))
	rubbed = n.sum('MULTIPLY', rub, n.clouds(where, 9.0, 6.0, .30, .55, 3.0))
	if edge: colour = n.mix(rubbed, colour, tint(edge))
	roughness = n.sum('ADD', rough, n.sum('MULTIPLY', n.sum('SUBTRACT', fine, .5), .25))
	roughness = n.sum('SUBTRACT', roughness, n.sum('MULTIPLY', n.sum('MULTIPLY', n.clouds(where, 2.2, 4.0, .42, .60, 9.0), wet), .55))
	high = n.sum('ADD', n.sum('MULTIPLY', n.add('TexNoise', Vector=where, Scale=4.0, Detail=6.0), dents), n.sum('MULTIPLY', n.add('TexNoise', Vector=where, Scale=32.0, Detail=6.0), grain * .22))
	shine, light = 0.0, tint(glow or '#000000')
	if cracks:
		shaken = n.add('VectorMath', operation='SCALE', i0=n.add('TexNoise', out=1, Vector=where, Scale=3.5, Detail=4.0), Scale=.35)
		cell = n.add('TexVoronoi', Vector=n.add('VectorMath', operation='ADD', i0=where, i1=shaken), Scale=cracks, feature='DISTANCE_TO_EDGE')
		split = n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=cell, From_Min=gap, From_Max=0.0)
		split = n.sum('MULTIPLY', split, n.clouds(where, 2.0, 3.0, .28, .50, 15.0))
		high = n.sum('SUBTRACT', high, n.sum('MULTIPLY', split, .8))
		colour = n.mix(split, colour, tint(dark, .3))
		if glow:
			shine = n.sum('MULTIPLY', n.sum('POWER', split, 1.6), heat)
			near = n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=cell, From_Min=gap * 3.2, From_Max=0.0)
			colour = n.mix(n.sum('MULTIPLY', near, .55), colour, tint(glow, .7))
	bump = n.add('Bump', Height=high, Strength=.8, Distance=.035 / max(scale, .05))
	dull = n.sum('SUBTRACT', metal, n.sum('MULTIPLY', fine, metal * .75)) if metal else 0.0
	body = n.add('BsdfPrincipled', Base_Color=colour, Roughness=n.add('Clamp', Value=roughness, Min=.06, Max=1.0), Metallic=dull, Normal=bump, Sheen_Weight=sheen,
		Subsurface_Weight=through, Subsurface_Radius=(1.0, .45, .25), Subsurface_Scale=.05 / max(scale, .05), Emission_Color=light, Emission_Strength=shine)
	return n.done(body)


STUFFS = dict(
	iron=dict(base='#64666a', other='#4a4644', dark='#3b1e10', edge='#dcdfe2', metal=.70, rough=.42, dents=.45),
	rust=dict(base='#6a3a1e', other='#3c3230', dark='#24120a', edge='#a8978a', metal=.35, rough=.75, dents=.6, grain=1.0),
	steel=dict(base='#b4bac0', other='#8a9098', dark='#2e2a2a', edge='#ffffff', metal=.72, rough=.30, dents=.25),
	bronze=dict(base='#d0913c', other='#9a6426', dark='#2c3a30', edge='#ffe2a0', metal=.72, rough=.35, dents=.35),
	gold=dict(base='#f0b234', other='#d08a1c', dark='#5a2c08', edge='#fff4b8', metal=.72, rough=.30, dents=.7),
	bone=dict(base='#d8c8a4', other='#b89c70', dark='#4a2f1c', edge='#fff6e0', rough=.55, dents=.4, through=.15, stretch=(1, 1, .35)),
	horn=dict(base='#5a4632', other='#a88c60', dark='#1c1410', edge='#e8d8b0', rough=.40, dents=.5, stretch=(.5, .5, 3)),
	wood=dict(base='#5c4028', other='#3e2a1a', dark='#150c08', edge='#a8875c', rough=.75, dents=.9, grain=1.4, stretch=(5, 5, .5)),
	tarred=dict(base='#2c2620', other='#3c3428', dark='#0a0808', edge='#8a7c60', rough=.60, dents=.9, grain=1.4, stretch=(5, 5, .5), wet=.6),
	leather=dict(base='#6a4226', other='#46291a', dark='#1a0e08', edge='#b88a58', rough=.60, dents=.35, grain=1.1),
	hide=dict(base='#8a6a48', other='#5c4430', dark='#20140c', edge='#d0b488', rough=.85, dents=.5, grain=1.4, sheen=.3),
	cloth=dict(base='#5a5048', other='#443c38', dark='#1a1614', edge='#8a8074', rough=.95, dents=.3, grain=1.5, sheen=.4),
	stone=dict(base='#6c6862', other='#4c4844', dark='#1e1a18', edge='#b0aaa0', rough=.88, dents=1.0, grain=1.2),
	mud=dict(base='#3a2c20', other='#241a14', dark='#0e0a08', edge='#6a5440', rough=.65, dents=1.0, grain=1.0, wet=1.0),
	clay=dict(base='#8a4a2c', other='#5a3020', dark='#1c0e0a', edge='#d09068', rough=.7, dents=.5),
	slag=dict(base='#2a2422', other='#1a1616', dark='#0a0808', edge='#6a5a50', rough=.75, dents=1.0, cracks=3.0, glow='#ff6a1c', heat=9.0),
	flesh=dict(base='#a48478', other='#76544c', dark='#3a1816', edge='#dcc0b0', rough=.50, dents=.25, grain=.6, through=.4),
	pale=dict(base='#c8c0cc', other='#a094b4', dark='#3c2c50', edge='#fff8ff', rough=.50, dents=.25, grain=.6, through=.4),
	dead=dict(base='#7c8478', other='#5c5c5c', dark='#241c22', edge='#b8c0a8', rough=.55, dents=.4, grain=1.0, through=.2),
	charred=dict(base='#2a2224', other='#3c2c2c', dark='#0c0808', edge='#8a6a60', rough=.55, dents=.8, grain=1.0, cracks=2.4, glow='#ff7a20', heat=5.0, gap=.03),
	wax=dict(base='#e0cfa0', other='#c8b080', dark='#6a4a28', edge='#fff8e0', rough=.40, dents=.4, through=.7),
	silk=dict(base='#e4dcec', other='#bcb0d0', dark='#5a4c74', edge='#ffffff', rough=.45, dents=.4, sheen=.6, through=.3),
	shell=dict(base='#a89c84', other='#5e6e62', dark='#241c18', edge='#e8dcc4', rough=.42, dents=.8, grain=1.2, cracks=1.5, gap=.03, stretch=(1, 1, 1)),
	blood=dict(base='#7a0c0a', other='#4a0606', dark='#200202', edge='#d83a2c', rough=.16, dents=.5, wet=1.0),
	ice=dict(base='#8ab4cc', other='#5a8aa8', dark='#1c3a54', edge='#f4fcff', rough=.15, dents=.6, through=.4),
)


def stuff(name, **more): return worn(name, **{**STUFFS[name], **more})


def shines(colour, strength): return posters.shines('light', colour, strength)


# ================================================================ shapes
def pipe(points, thick, material, name='pipe'):
	"""Something long and bent: (x, y, z) or (x, y, z, how thick there)"""
	return posters.pipe(name, [p if len(p) == 4 else (*p, 1) for p in points], thick, material)


def solid(name, fill, material, smooth=True):
	data = bpy.data.meshes.new(name)
	made = bmesh.new()
	fill(made)
	bmesh.ops.recalc_face_normals(made, faces=made.faces)
	made.to_mesh(data)
	made.free()
	data.materials.append(material)
	if smooth: data.shade_smooth()
	return posters.put(name, data)


def rounded(thing, bevel=0.0, fine=0, rough=0.0, lumps=.2, seed=0):
	"""Edges taken off it, more faces, and what was even made uneven (`rough` metres, in lumps `lumps` across)"""
	if bevel:
		by = thing.modifiers.new('edges', 'BEVEL')
		by.width, by.segments, by.limit_method = bevel, 2, 'ANGLE'
	if fine:
		by = thing.modifiers.new('fine', 'SUBSURF')
		by.levels = by.render_levels = fine
		by.subdivision_type = 'SIMPLE' if bevel else 'CATMULL_CLARK'
	if rough:
		clouds = bpy.data.textures.new('clouds', 'CLOUDS')
		clouds.noise_scale, clouds.noise_depth = lumps, 3
		by = thing.modifiers.new('rough', 'DISPLACE')
		by.texture, by.strength, by.mid_level = clouds, rough * 2, .5
		if seed:
			by.texture_coords, by.texture_coords_object = 'OBJECT', posters.put('off', None, (seed * 3.1, seed * 1.7, seed * .9))
	return thing


def placed(thing, at, turn):
	thing.location, thing.rotation_euler = at, [math.radians(a) for a in turn]
	return thing


def box(size, material, at=(0, 0, 0), turn=(0, 0, 0), bevel=.01, rough=.004, lumps=.12, seed=1):
	def fill(made):
		bmesh.ops.create_cube(made, size=1)
		bmesh.ops.scale(made, vec=size, verts=made.verts)
		bmesh.ops.subdivide_edges(made, edges=made.edges, cuts=5, use_grid_fill=True)
	return rounded(placed(solid('box', fill, material), at, turn), bevel, 1, rough, lumps, seed)


def lathe(profile, material, many=48, at=(0, 0, 0), turn=(0, 0, 0), rough=0.0, lumps=.2, squash=1.0, name='lathe'):
	"""Turned about z: (how far out, how high) from its foot up"""
	profile = np.array(profile, 'f8')
	a = np.arange(many) / many * math.tau
	places = np.stack([np.outer(profile[:, 0], np.cos(a)), np.outer(profile[:, 0], np.sin(a)) * squash, np.repeat(profile[:, 1:2], many, 1)], -1)
	return rounded(placed(net(places, material, True, name=name), at, turn), 0, 1, rough, lumps)


def net(places, material, around=False, thick=0.0, name='net'):
	"""A surface through rows of places (rows, columns, 3); `around`: its last column meets its first"""
	high, wide = places.shape[:2]
	i, j = np.mgrid[0:high - 1, 0:wide if around else wide - 1]
	after = (j + 1) % wide
	faces = np.stack([i * wide + j, i * wide + after, (i + 1) * wide + after, (i + 1) * wide + j], -1).reshape(-1, 4)
	data = bpy.data.meshes.new(name)
	data.from_pydata(places.reshape(-1, 3).tolist(), [], faces.tolist())
	data.materials.append(material)
	data.shade_smooth()
	thing = posters.put(name, data)
	if thick:
		by = thing.modifiers.new('thick', 'SOLIDIFY')
		by.thickness, by.offset = thick, 0
	return thing


def slab(outline, thick, material, bevel=.012, at=(0, 0, 0), turn=(0, 0, 0), rough=.003, bend=None, lumps=.12, seed=1, name='slab'):
	"""A plate cut to a shape: `outline` in (x, z), its face to who looks. `bend(x, z)`: how far each place is moved (x, y, z)"""
	outline = np.array(outline, 'f8')
	wide = float((outline.max(0) - outline.min(0)).max())
	def fill(made):
		face = made.faces.new([made.verts.new((x, -thick / 2, z)) for x, z in outline])
		out = bmesh.ops.extrude_face_region(made, geom=[face])
		bmesh.ops.translate(made, vec=(0, thick, 0), verts=[v for v in out['geom'] if isinstance(v, bmesh.types.BMVert)])
		bmesh.ops.triangulate(made, faces=made.faces)
	thing = solid(name, fill, material, smooth=False)
	remesh = thing.modifiers.new('even', 'REMESH')
	remesh.mode, remesh.use_smooth_shade = 'VOXEL', True
	remesh.voxel_size = max(min(thick / 3.2, wide / 60), wide / 220)
	smooth = thing.modifiers.new('smooth', 'SMOOTH')
	smooth.iterations, smooth.factor = max(1, round(bevel / remesh.voxel_size * 2)), .5
	if bend: baked(thing, lambda p: p + np.array([bend(x, z) for x, _, z in p]))
	return rounded(placed(thing, at, turn), 0, 0, rough, lumps, seed)


def baked(thing, move=None):
	"""Its modifiers made part of it, its places moved"""
	bpy.context.view_layer.update()
	data = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
	thing.modifiers.clear()
	thing.data = data
	if move:
		places = np.empty(len(data.vertices) * 3, 'f4')
		data.vertices.foreach_get('co', places)
		data.vertices.foreach_set('co', move(places.reshape(-1, 3)).astype('f4').reshape(-1))
		data.update()
	data.shade_smooth()
	return thing


def lump(parts, material, fine=.012, smooth=6, rough=0.0, lumps=.1, seed=0, name='lump'):
	"""One skin round balls and limbs: a part is (place, radius) or (place, radius, place, radius …), a line of balls with what is between them. `fine`: how small its faces are"""
	def fill(made):
		def ball(at, by, sub):
			by = by if isinstance(by, (tuple, list, np.ndarray)) else (by,) * 3
			bmesh.ops.create_icosphere(made, subdivisions=sub, radius=1, matrix=Matrix.Translation(at) @ Matrix.Diagonal((*by, 1)))
		for part in parts:
			pairs = list(zip(part[::2], part[1::2]))
			ball(*pairs[0], 3)
			for (a, r), (b, q) in zip(pairs, pairs[1:]):
				a, b = Vector(a), Vector(b)
				steps = max(1, math.ceil((b - a).length / (min(np.min(r), np.min(q)) * .42)))
				for i in range(1, steps + 1):
					t = i / steps
					ball(a.lerp(b, t), tuple(np.broadcast_to(r, 3) * (1 - t) + np.broadcast_to(q, 3) * t), 2)
	thing = solid(name, fill, material)
	remesh = thing.modifiers.new('one skin', 'REMESH')
	remesh.mode, remesh.voxel_size, remesh.use_smooth_shade = 'VOXEL', fine, True
	by = thing.modifiers.new('smooth', 'SMOOTH')
	by.iterations, by.factor = smooth, .5
	return rounded(thing, 0, 0, rough, lumps, seed)


def spun(a, b, turn=0.0):
	"""The turn that lays z along a → b"""
	return (Vector(b) - Vector(a)).to_track_quat('Z', 'Y').to_matrix() @ Matrix.Rotation(math.radians(turn), 3, 'Z')


def measured(points):
	"""A smooth line through places, and how long it is at each of its points"""
	line = np.array(curve(points, 14))
	return line, np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])


def rope(points, thick, material, strands=3, twist=9.0):
	"""Laid rope along a line"""
	line, long = measured(points)
	t = np.linspace(0, long[-1], int(long[-1] / (thick * .55)) + 2)
	line = np.stack([np.interp(t, long, line[:, i]) for i in range(3)], -1)
	way = np.gradient(line, axis=0)
	way /= np.linalg.norm(way, axis=1, keepdims=True)
	side = np.cross(way, (.13, .98, .17))
	side /= np.linalg.norm(side, axis=1, keepdims=True)
	up = np.cross(way, side)
	made = []
	for k in range(strands):
		a = t / thick / twist * math.tau + k / strands * math.tau
		made.append(pipe((line + side * (np.cos(a) * thick * .52)[:, None] + up * (np.sin(a) * thick * .52)[:, None]).tolist(), thick * .62, material, 'rope'))
	return made


def chain(points, link, material):
	"""Links along a line, every other one turned. `link`: how long one is"""
	line, long = measured(points)
	made = []
	for i, t in enumerate(np.arange(0, long[-1] - link * .3, link * .74)):
		at, on = (np.array([np.interp(q, long, line[:, k]) for k in range(3)]) for q in (t, t + link * .3))
		one = pipe([(math.cos(a) * link * .29, 0, math.sin(a) * link * .52) for a in np.linspace(0, math.tau, 13)], link * .105, material, 'link')
		one.rotation_euler, one.location = spun(at, on, 90 * (i % 2) + 20).to_euler(), at
		made.append(one)
	return made


STUFFS_SAID = inspect.getsource(worn) + repr(STUFFS)
SHAPES_SAID = ''.join(inspect.getsource(one) for one in (pipe, solid, rounded, box, lathe, net, slab, baked, lump, rope, chain))


# ================================================================ hands
# how far each finger is closed (thumb first), and how they are spread
HANDS = dict(
	open=dict(curl=(.15, .10, .05, .08, .15), spread=1.0),
	claw=dict(curl=(.45, .48, .42, .46, .52), spread=1.15),
	reach=dict(curl=(.20, .32, .18, .26, .38), spread=1.1),
	fist=dict(curl=(.9, 1, 1, 1, 1), spread=.25),
	point=dict(curl=(.8, .03, .95, 1, 1), spread=.4),
	hold=dict(curl=(.55, .62, .62, .64, .68), spread=.5),
	cup=dict(curl=(.35, .30, .28, .30, .36), spread=.55),
)


@prop
def hand(how='open', of='flesh', nails='#8a6a5a', claws=0.0, wrist=.34, cuff=None, bony=0.0, right=1, tone=None):
	"""
	A hand, its fingers up, its palm to who looks; a unit is about a hand's length. `how`: one of `HANDS`. `claws`: how long. `bony`: 1 is next to no flesh.
	`cuff`: the stuff of a sleeve about its wrist
	"""
	said = HANDS[how] if isinstance(how, str) else how
	skin = stuff(of, **(tone or {}))
	fat = 1 - .42 * bony
	parts = [((0, 0, -.36 - wrist), (.135 * fat, .10 * fat, .12), (0, 0, -.30), (.12 * fat, .085 * fat, .10), (0, 0, -.08), (.19 * fat, .085 * fat, .12), (0, 0, .10), (.21, .080 * fat, .10))]
	tips, ends = {}, []
	lengths = ((.235, .150, .115), (.255, .170, .125), (.240, .155, .115), (.185, .115, .095))
	for k, (x, z) in enumerate(((.155, .155), (.055, .180), (-.050, .165), (-.150, .125))):
		x *= right
		curl, fan = said['curl'][k + 1], (1.5 - k) * 8 * said['spread'] * right
		at, bend, line = Vector((x, 0, z)), 0.0, []
		parts.append(((x * .55, .01, -.10), .06 * fat, tuple(at), .062 * (1 - .25 * bony)))
		for j, long in enumerate(lengths[k]):
			bend += curl * (88, 100, 70)[j]
			way = Matrix.Rotation(math.radians(fan), 3, 'Y') @ Vector((0, -math.sin(math.radians(bend)), math.cos(math.radians(bend))))
			thick = (.056, .050, .044)[j] * fat
			line += [tuple(at), thick * (1 + .30 * bony), tuple(at + way * long * .5), thick * (1 - .12 * bony)]
			at = at + way * long
		parts.append((*line, tuple(at), .036 * fat))
		ends.append((at.copy(), way.copy()))
		tips[('index', 'long', 'ring', 'little')[k]] = tuple(at)
	thumb, line, bend = Vector((.13 * right, -.03, -.17)), [], 0.0
	for j, long in enumerate((.20, .165, .125)):
		bend += said['curl'][0] * (30, 55, 60)[j]
		out = 48 * min(said['spread'] + .25, 1.15) - bend * .75
		way = Vector((math.sin(math.radians(out)) * right, -math.sin(math.radians(bend * .85 + 14)), math.cos(math.radians(out)) * .9)).normalized()
		thick = (.085, .062, .052)[j] * fat
		line += [tuple(thumb), thick, tuple(thumb + way * long * .5), thick * (.94 - .1 * bony)]
		thumb = thumb + way * long
	parts.append((*line, tuple(thumb), .040 * fat))
	ends.append((thumb.copy(), way.copy()))
	tips['thumb'] = tuple(thumb)
	made = [lump(parts, skin, .0125, 5, .006, .07, 2)]
	if claws:
		nail = stuff('horn')
		for at, way in ends:
			back = Vector((0, .5, 0))
			bent = [at - way * .03 + back * .02, at + way * claws * .35 + back * .05 * claws, at + way * claws * .75 - back * .06 * claws, at + way * claws - back * .30 * claws]
			made.append(pipe([(*p, r) for p, r in zip(bent, (1, .9, .5, .05))], .040, nail, 'claw'))
	if cuff:
		made.append(lathe([(.23, -1.2), (.24, -.90), (.215, -.66), (.20, -.50), (.19, -.40), (.155, -.42)], stuff(cuff), rough=.02, lumps=.12))
	return made, dict(palm=(0, -.09, -.02), wrist=(0, 0, -.42), **tips)


# ================================================================ the rest, by what it is for
@prop
def sun_of_slag(size=1.0, seed=1):
	"""A ball of the kiln's own: black crust, and what is under it"""
	crust = stuff('slag', cracks=2.2, heat=14.0, gap=.075, glow='#ff7a1e', scale=1 / size)
	r = np.random.RandomState(seed)
	parts = [((0, 0, 0), size * .80)]
	for _ in range(16):
		way = Vector(r.normal(0, 1, 3)).normalized()
		parts.append((tuple(way * size * .55), size * r.uniform(.26, .40)))
	return [lump(parts, crust, size * .035, 3, size * .10, size * .35, seed)], {}


@prop
def boot(of='leather', mud=True):
	"""A soldier's boot, its toe to the left: straps, an iron toe, mud half way up it"""
	hide, dark, iron = stuff(of), stuff('leather', base='#3a2418', other='#26160e'), stuff('iron')
	foot = [((.30, 0, .13), (.13, .115, .12), (.12, 0, .17), (.155, .125, .15), (-.12, 0, .14), (.15, .14, .115), (-.33, 0, .10), (.13, .135, .085), (-.46, 0, .085), (.085, .105, .062)),
		((.26, 0, .20), (.135, .125, .12), (.27, 0, .48), (.135, .13, .10), (.25, 0, .80), (.165, .155, .10), (.24, 0, 1.12), (.19, .175, .08))]
	made = [lump(foot, hide, .016, 5, .018, .12, 1)]
	made.append(lump([((-.50, 0, .02), (.07, .12, .025), (-.2, 0, .02), (.13, .15, .025), (.10, 0, .02), (.13, .12, .025), (.36, 0, .02), (.10, .125, .03)), ((.30, 0, .0), (.13, .115, .05))], dark, .014, 3))
	made.append(lump([((-.36, 0, .095), (.135, .145, .10), (-.47, 0, .08), (.095, .118, .072))], iron, .012, 3, .006, .06))
	for x, z, r, tilt in ((.02, .235, .165, 52), (.262, .42, .155, 4), (.255, .62, .165, -3), (.245, .95, .195, 3)):
		made.append(lathe([(r - .01, -.035), (r + .016, -.03), (r + .016, .03), (r - .01, .035)], dark, 40, (x, 0, z), (0, tilt, 0), .004, .05, .92))
		made.append(placed(pipe([(math.cos(a) * .038, 0, math.sin(a) * .046) for a in np.linspace(0, math.tau, 9)], .009, stuff('bronze'), 'buckle'), (x - .02, -r * .92 - .02, z), (0, 0, 0)))
	made.append(lathe([(.17, -.06), (.215, -.05), (.225, .02), (.20, .07), (.165, .06)], stuff('hide', base='#a89070', other='#7a6248', scale=1.5), 60, (.24, 0, 1.10), (0, 0, 0), .035, .05, .92))
	if mud:
		r = np.random.RandomState(4)
		parts = [((-.95, .1, -.10), (.4, .5, .10), (1.0, .1, -.10), (.5, .5, .10))]
		for _ in range(46):
			a = r.uniform(0, math.tau)
			parts.append(((-.06 + math.cos(a) * r.uniform(.48, .75), math.sin(a) * r.uniform(.17, .42), r.uniform(-.06, .02)), r.uniform(.03, .10)))
		made.append(lump(parts, stuff('mud', scale=1.3), .02, 3, .05, .10, 3))
	return made, dict(toe=(-.5, -.1, .06), sole=(-.1, -.1, 0), top=(.24, 0, 1.1))


@prop
def nuggets(many=16, coins=9, seed=3):
	"""Gold as it is taken out of the vein, and what is struck out of it"""
	made, r = [], np.random.RandomState(seed)
	raw = stuff('gold', dents=1.2, scale=2.2, rough=.34)
	for i in range(many):
		row = i / many
		at = np.array((r.uniform(-.50, .50) * (1.1 - row), r.uniform(-.28, .28) * (1 - row * .6), .10 + row * .42))
		big = r.uniform(.12, .20) * (1.25 - row * .3)
		made.append(lump([(tuple(at + r.normal(0, big * .42, 3)), tuple(big * r.uniform(.45, .85, 3))) for _ in range(5)], raw, big * .11, 1, big * .30, big * 1.1, i + 1))
	struck = stuff('gold', dents=.3, scale=3.0, base='#e8ae3a')
	coin = [(0, -.012), (.105, -.012), (.115, 0), (.105, .016), (.088, .010), (.082, .004), (.045, .004), (.035, .016), (0, .018)]
	for _ in range(coins):
		a, far = r.uniform(0, math.tau), r.uniform(.42, .72)
		made.append(lathe(coin, struck, 40, (math.cos(a) * far, -.30 + math.sin(a) * .22, .03 + r.uniform(0, .05)), (r.uniform(-30, 30), r.uniform(-30, 30), 0)))
	made.append(lathe([(x * 1.2, z) for x, z in coin], struck, 48, (-.26, -.44, .15), (66, 8, 24)))
	return made, dict(top=(0, 0, .6))


@prop
def meathook(meat=True):
	"""A butcher's hook that has gone through, and what it hangs in"""
	iron = stuff('rust', edge='#d8c8c0', metal=.7, rough=.45)
	line = curve([(.05, 0, 1.4), (.03, 0, .95), (.04, 0, .55), (.10, 0, .22), (.02, 0, -.12), (-.26, 0, -.28), (-.52, 0, -.12), (-.60, 0, .16), (-.55, 0, .36)], 6)
	made = [pipe([(*p, min(1.0, max(.05, (len(line) - 1 - i) / 9))) for i, p in enumerate(line)], .066, iron)]
	made.append(slab([(-.60, .10), (-.74, .13), (-.55, .42), (-.52, .30)], .03, iron, .006))
	made += chain([(.05, 0, 1.36), (.12, .1, 1.9), (.10, .1, 2.5)], .30, iron)
	if meat:
		flesh = stuff('flesh', base='#8c4a3a', other='#6a2a26', dark='#2c0808', wet=1.0, dents=.5)
		made.append(lump([((-1.6, .10, -.62), (.5, .22, .34), (-.55, .08, -.36), (.42, .20, .26), (.25, .10, -.46), (.42, .20, .28), (1.5, .12, -.85), (.6, .24, .42))], flesh, .035, 6, .06, .3, 3))
		made.append(lump([((-.33, -.10, -.20), (.12, .05, .08), (-.12, -.12, -.24), (.10, .05, .06))], stuff('blood'), .014, 4, .02, .06))
	return made, dict(point=(-.56, 0, .38), wound=(-.22, -.12, -.24), top=(.05, 0, 1.4))


@prop
def ground(of='mud', wide=3.0, deep=2.0, rough=.12, lumps=.35, seed=1, **more):
	"""A piece of ground"""
	places = np.stack([*np.meshgrid(np.linspace(-wide / 2, wide / 2, 90), np.linspace(-deep / 2, deep / 2, 60)), np.zeros((60, 90))], -1)
	return [rounded(net(places, stuff(of, **more)), 0, 1, rough, lumps, seed)], {}


@prop
def sword(blade='steel', grip='leather', guard='iron', long=1.25, wide=.105, nicked=5, blood=0.0, tone=None, seed=3):
	"""A soldier's broad sword, its point up, notched by use; its hand at nothing. `blood`: how much of the blade is wet with it, from the point"""
	r = np.random.RandomState(seed)
	left, right = [], []
	for t in np.linspace(0, 1, 26):
		by = wide * (1 - .18 * t) * (1 if t < .80 else math.sqrt(max(0, (1 - t) / .20)))
		left.append([-by, .16 + t * long])
		right.append([by, .16 + t * long])
	for _ in range(nicked):
		side, i = (left, right)[r.randint(2)], r.randint(6, 21)
		side[i][0] *= r.uniform(.62, .84)
	metal = stuff(blade, **(tone or {}))
	thing = slab([*left, *right[::-1]], .05, metal, .004, rough=.002)
	# (hollow ground: thick along its middle, nothing at its edges)
	baked(thing, lambda p: np.stack([p[:, 0], p[:, 1] * (1.25 - np.clip(np.abs(p[:, 0]) / wide, 0, 1) * 1.05), p[:, 2]], -1))
	made = [thing, pipe([(0, 0, .05), (0, 0, .15 + long * .72)], .030, metal, 'ridge')]
	made[-1].scale.y = .95
	made.append(pipe([(-.27, 0, .10, .7), (-.20, 0, .13, 1), (0, 0, .15, 1.35), (.20, 0, .13, 1), (.27, 0, .10, .7)], .042, stuff(guard)))
	made.append(rounded(lathe([(.0, -.36), (.036, -.36), (.046, -.22), (.042, -.10), (.040, .12), (0, .12)], stuff(grip)), 0, 0))
	made += rope([(.05 * math.cos(a), .05 * math.sin(a), -.32 + .42 * a / 44) for a in np.linspace(0, 44, 90)], .010, stuff(grip), 1)
	made.append(lump([((0, 0, -.41), (.075, .05, .07))], stuff(guard), .01, 2))
	if blood:
		wet = stuff('blood')
		drips = [((r.uniform(-.6, .6) * wide, -.024, .16 + long * r.uniform(1 - blood, .98)), (r.uniform(.012, .035), .012, r.uniform(.03, .10))) for _ in range(34)]
		made.append(lump(drips, wet, .008, 2))
	return made, dict(tip=(0, 0, .16 + long), middle=(0, 0, .16 + long * .5), guard=(0, 0, .14), hand=(0, 0, -.1))


@prop
def scallop(open_=0.0, tone=None, ribs=13):
	"""A great shell, its back to who looks, ribbed and ringed with its years"""
	made = []
	skin = stuff('shell', **(tone or {}))
	for side in ((1, -1) if open_ else (1,)):
		u, v = np.meshgrid(np.linspace(-1, 1, 180), np.linspace(.02, 1, 70))
		a = u * math.radians(74)
		wave = np.cos(u * math.pi * ribs)
		reach = v * (1.0 + .035 * wave * v) * (1 - .10 * np.abs(u) ** 3)
		steps = .012 * np.sin(v ** 1.5 * 44)
		high = .42 * np.sin(np.clip(v, 0, 1) * math.pi * .56) * np.cos(u * 1.35) ** .7 * (1 - .25 * v) + .030 * wave * v + steps
		places = np.stack([np.sin(a) * reach, -high * side, np.cos(a) * reach - .5], -1)
		made.append(net(places, skin, thick=.03))
		if side < 0: made[-1].rotation_euler.x = math.radians(-open_)
	made.append(lump([((-.26, .02, -.50), (.10, .06, .07), (.26, .02, -.50), (.10, .06, .07)), ((0, -.04, -.47), (.15, .11, .09))], skin, .014, 4, .01, .05))
	return made, dict(hinge=(0, 0, -.5), pearl=(0, -.1, -.1))


@prop
def whetstone():
	"""A worn stone on a plank"""
	return [box((.62, .34, .20), stuff('stone', scale=1.6), (0, 0, .06), (0, 0, -24), .02, .02, .12), box((3, .9, .12), stuff('wood', stretch=(.6, 5, 5)), (0, .05, -.12), (0, 0, -30), .01, .012, .2)], {}
