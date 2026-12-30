"""
The shapes scenery is put together from: beams, tubes, turned things, rocks, cloth, flat cut-outs. Each is points and faces, and with
every point where it lies on what it is made of (`lies`): a bent branch's grain runs along the branch, a tower's bricks go round it.
Metres, Z up, the front of a thing at -Y.
"""
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.kdtree import KDTree

TAU = math.tau


def vec(*numbers):
	return np.array(numbers, float)


def unit(vector):
	vector = np.asarray(vector, float)
	return vector / np.maximum(np.linalg.norm(vector, axis=-1, keepdims=True), 1e-9)


class Shape:
	"""Points, faces of three or four, where each point lies on its material (metres: x along the grain), and which are cut ends"""

	def __init__(self, points, faces, lies=None, ends=None, sharp=38):
		self.points = np.asarray(points, float).reshape(-1, 3)
		self.faces = [tuple(int(i) for i in face) for face in faces]
		self.lies = self.points.copy() if lies is None else np.asarray(lies, float).reshape(-1, 3)
		self.ends = np.zeros(len(self.points)) if ends is None else np.asarray(ends, float)
		# edges bent more than this many degrees are drawn sharp
		self.sharp = sharp

	def copy(self):
		return Shape(self.points.copy(), self.faces, self.lies.copy(), self.ends.copy(), self.sharp)

	def area(self):
		"""How large its skin is"""
		fans = [(face[0], face[k], face[k + 1]) for face in self.faces for k in range(1, len(face) - 1)]
		if not fans:
			return 0.0
		a, b, c = self.points[np.array(fans)].transpose(1, 0, 2)
		return float(np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2)

	def move(self, x=0.0, y=0.0, z=0.0):
		made = self.copy()
		made.points = made.points + vec(x, y, z)
		return made

	def turn(self, x=0.0, y=0.0, z=0.0):
		"""Turned in degrees, about x, then y, then z"""
		made = self.copy()
		turn = Matrix.Rotation(math.radians(z), 3, 'Z') @ Matrix.Rotation(math.radians(y), 3, 'Y') @ Matrix.Rotation(math.radians(x), 3, 'X')
		made.points = made.points @ np.array(turn).T
		return made

	def scale(self, x=1.0, y=None, z=None):
		y = x if y is None else y
		z = x if z is None else z
		made = self.copy()
		made.points = made.points * vec(x, y, z)
		if x * y * z < 0:
			made.faces = [face[::-1] for face in made.faces]
		return made

	def bent(self, how):
		"""Every point put where `how(points)` says"""
		made = self.copy()
		made.points = np.asarray(how(made.points.copy()), float)
		return made

	def rough(self, much, size=0.4, seed=0):
		"""Knocked about: each point moved by a smooth noise, `size` metres from one bump to the next"""
		away = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
		return self.bent(lambda points: points + np.array([noise.noise_vector(Vector(point) / size + away) for point in points]) * much)

	@property
	def top(self):
		return float(self.points[:, 2].max())


def joined(shapes):
	points, faces, lies, ends, first = [], [], [], [], 0
	for shape in shapes:
		points.append(shape.points)
		lies.append(shape.lies)
		ends.append(shape.ends)
		faces += [tuple(i + first for i in face) for face in shape.faces]
		first += len(shape.points)
	return Shape(np.concatenate(points), faces, np.concatenate(lies), np.concatenate(ends), shapes[0].sharp)


# ------------------------------------------------------------------ what is sawn and hewn


def beam(start, end, wide, thick, roll=0.0, chamfer=0.0, bow=0.0, steps=1, taper=1.0, jag=0.0, jag_start=0.0, seed=0):
	"""
	A plank or a beam from `start` to `end`, `wide` across and `thick` through (up, unless rolled). `chamfer`: its long edges taken off.
	`bow`: how far its middle is bent up. `jag`, `jag_start`: an end broken off in splinters as long as that
	"""
	r = random.Random(f'beam{seed}{start}{end}')
	start, end = np.asarray(start, float), np.asarray(end, float)
	way = unit(end - start)
	long = float(np.linalg.norm(end - start))
	side = np.cross((0, 0, 1), way)
	side = vec(1, 0, 0) if np.linalg.norm(side) < 1e-3 else unit(side)
	up = np.cross(way, side)
	angle = math.radians(roll)
	side, up = side * math.cos(angle) + up * math.sin(angle), up * math.cos(angle) - side * math.sin(angle)
	w, t = wide / 2, thick / 2
	broken = jag > 0 or jag_start > 0
	if broken:
		steps = max(steps, 2)
		across = np.linspace(-w, w, 6)
		section = [(x, t) for x in across] + [(x, -t) for x in across[::-1]]
	elif chamfer:
		c = min(chamfer, w * 0.8, t * 0.8)
		section = [(-w, t - c), (-w + c, t), (w - c, t), (w, t - c), (w, -t + c), (w - c, -t), (-w + c, -t), (-w, -t + c)]
	else:
		section = [(-w, t), (w, t), (w, -t), (-w, -t)]
	around = len(section)
	splinters = [[r.uniform(-1, 0.25) for _ in range(6)] for _ in range(2)]
	points, lies = [], []
	for step in range(steps + 1):
		share = step / steps
		size = 1 + (taper - 1) * share
		for index, (x, y) in enumerate(section):
			along = long * share
			column = index if index < 6 else 11 - index
			if jag and step == steps:
				along += jag * splinters[0][column]
			if jag_start and step == 0:
				along -= jag_start * splinters[1][column]
			lift = bow * math.sin(math.pi * share)
			points.append(start + way * along + side * x * size + up * (y * size + lift))
			lies.append((along, x, y))
	faces = []
	for step in range(steps):
		for index in range(around):
			a, b = step * around + index, step * around + (index + 1) % around
			faces.append((a, b, b + around, a + around))
	ends = [0.0] * len(points)
	for step, order in ((0, 1), (steps, -1)):
		first = len(points)
		ring = [step * around + index for index in range(around)]
		points += [points[index] for index in ring]
		lies += [lies[index] for index in ring]
		ends += [1.0] * around
		if broken:
			for column in range(5):
				strip = (first + column, first + column + 1, first + around - 2 - column, first + around - 1 - column)
				faces.append(strip[::order])
		else:
			cap = tuple(first + index for index in range(around))[::order]
			faces.append(cap)
	made = Shape(points, faces, lies, ends)
	return wound(made)


def shell_plank(place, along, up, thick, steps=6, across=1, jag=0.0, jag_start=0.0, lap=0.0, seed=0):
	"""
	A plank laid on a skin, as a ship's are: `place(u, v)` a point of the skin, the plank from `along[0]` to `along[1]` and from `up[0]` to
	`up[1]`. `lap`: how far its lower edge stands out over the one below; `jag`: its ends broken, in shares of u
	"""
	r = random.Random(f'shell{seed}{along}{up}')
	near = 1e-3
	rows = across + 1
	broken = [[r.uniform(-1, 1) for _ in range(rows + 2)] for _ in range(2)]
	points, lies, run, last = [], [], 0.0, None
	for k in range(steps + 1):
		outer, inner = [], []
		for row in range(rows):
			v = up[0] + (up[1] - up[0]) * row / across
			u = along[0] + (along[1] - along[0]) * k / steps
			if k == steps:
				u += jag * broken[0][row]
			if k == 0:
				u += jag_start * broken[1][row]
			at = vec(*place(u, v))
			out = unit(np.cross(vec(*place(u + near, v)) - vec(*place(u - near, v)), vec(*place(u, v + near)) - vec(*place(u, v - near))))
			stand = thick + lap * (1 - row / across)
			outer.append(at + out * stand)
			inner.append(at)
		middle = sum(outer) / rows
		run += 0 if last is None else float(np.linalg.norm(middle - last))
		last = middle
		tall = float(np.linalg.norm(outer[-1] - outer[0]))
		points += outer + inner[::-1]
		lies += [(run, tall * row / across, 0) for row in range(rows)] + [(run, tall * (1 - row / across), thick) for row in range(rows)]
	around = rows * 2
	faces = [(k * around + i, k * around + (i + 1) % around, (k + 1) * around + (i + 1) % around, (k + 1) * around + i) for k in range(steps) for i in range(around)]
	ends = [0.0] * len(points)
	for k in (0, steps):
		first = len(points)
		points += points[k * around : (k + 1) * around]
		lies += lies[k * around : (k + 1) * around]
		ends += [1.0] * around
		faces += [(first + row, first + row + 1, first + around - 2 - row, first + around - 1 - row) for row in range(across)]
	return wound(Shape(points, faces, lies, ends, sharp=30))


def box(wide, deep, high, chamfer=0.0, at=(0, 0, 0)):
	"""A block standing on `at`, its grain along x"""
	x, y, z = at
	return beam((x - wide / 2, y, z + high / 2), (x + wide / 2, y, z + high / 2), deep, high, chamfer=chamfer) if not chamfer else hewn(wide, deep, high, chamfer).move(x, y, z)


def hewn(wide, deep, high, chamfer=0.03):
	"""A block with every edge taken off, standing on the origin: a dressed stone, a chest, a step"""
	mesh = bmesh.new()
	bmesh.ops.create_cube(mesh, size=1.0)
	bmesh.ops.scale(mesh, vec=(wide, deep, high), verts=mesh.verts)
	bmesh.ops.bevel(mesh, geom=list(mesh.edges), offset=min(chamfer, wide * 0.4, deep * 0.4, high * 0.4), segments=1, affect='EDGES')
	return _from_bmesh(mesh).move(0, 0, high / 2)


def flat(outline, thick, chamfer=0.0):
	"""A flat thing cut to `outline` (x, z), `thick` through y, its middle on y = 0: a shield, a board's arrow, a blade"""
	outline = np.asarray(outline, float)
	area = 0.5 * float((outline[:, 0] * np.roll(outline[:, 1], -1) - np.roll(outline[:, 0], -1) * outline[:, 1]).sum())
	if area < 0:
		outline = outline[::-1]
	mesh = bmesh.new()
	corners = [mesh.verts.new((x, thick / 2, z)) for x, z in outline]
	face = mesh.faces.new(corners)
	pushed = bmesh.ops.extrude_face_region(mesh, geom=[face])
	bmesh.ops.translate(mesh, vec=(0, -thick, 0), verts=[each for each in pushed['geom'] if isinstance(each, bmesh.types.BMVert)])
	bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
	if chamfer:
		rims = [edge for edge in mesh.edges if abs(edge.verts[0].co.y - edge.verts[1].co.y) < 1e-6]
		bmesh.ops.bevel(mesh, geom=rims, offset=chamfer, segments=1, affect='EDGES')
	return _from_bmesh(mesh)


# ------------------------------------------------------------------ what grows, is turned or twisted


def curve(points, steps):
	"""A smooth line through points, in `steps` pieces a stretch"""
	p = [np.asarray(point, float) for point in points]
	if len(p) < 3:
		return [p[0] + (p[-1] - p[0]) * step / steps for step in range(steps + 1)]
	made = []
	for i in range(len(p) - 1):
		a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
		for step in range(steps):
			t = step / steps
			made.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
	return made + [p[-1]]


def tube(path, radii, sides=8, flat=1.0, caps=(True, True), closed=False, jag=0.0, ridges=0.0, ridge_count=5, seed=0, start_angle=0.0):
	"""
	A round thing along a path: a trunk, a rope, a bone, a rail. `radii`: one, or one a point (0 at an end: a point). `flat`: how thick it is
	of how wide. `closed`: a ring. `ridges`: how much its sides stand in ridges. `jag`: its end broken off in splinters
	"""
	r = random.Random(f'tube{seed}{len(path)}')
	path = [np.asarray(point, float) for point in path]
	count = len(path)
	radii = [radii] * count if isinstance(radii, (int, float)) else list(radii)
	if len(radii) != count:
		radii = list(np.interp(np.linspace(0, 1, count), np.linspace(0, 1, len(radii)), radii))
	points, lies, side, far = [], [], None, 0.0
	for i in range(count):
		before, after = (path[i - 1], path[(i + 1) % count]) if closed else (path[max(i - 1, 0)], path[min(i + 1, count - 1)])
		way = unit(after - before)
		if side is None:
			side = vec(0, 0, 1) if abs(way[2]) < 0.8 else vec(1, 0, 0)
		side = unit(side - way * side.dot(way))
		other = np.cross(way, side)
		if i:
			far += float(np.linalg.norm(path[i] - path[i - 1]))
		for j in range(sides):
			angle = start_angle + TAU * j / sides
			radius = max(radii[i], 1e-4) * (1 + ridges * math.cos(ridge_count * angle))
			x, y = math.cos(angle) * radius, math.sin(angle) * radius * flat
			splinter = jag * r.uniform(-0.3, 1) if jag and i == count - 1 else 0.0
			points.append(path[i] + side * x + other * y + way * splinter)
			lies.append((far + splinter, x, y))
	faces = []
	for i in range(count if closed else count - 1):
		for j in range(sides):
			a, b = i * sides + j, i * sides + (j + 1) % sides
			c, d = ((i + 1) % count) * sides + (j + 1) % sides, ((i + 1) % count) * sides + j
			faces.append((a, b, c, d))
	ends = [0.0] * len(points)
	if not closed:
		for at, wanted in ((0, caps[0]), (count - 1, caps[1])):
			if not wanted or radii[at] < 1e-3:
				continue
			first = len(points)
			ring = [at * sides + j for j in range(sides)]
			points += [points[k] for k in ring] + [sum(points[k] for k in ring) / sides]
			middle = np.mean([lies[k] for k in ring], axis=0)
			lies += [lies[k] for k in ring] + [middle]
			ends += [1.0] * (sides + 1)
			for j in range(sides):
				fan = (first + j, first + (j + 1) % sides, first + sides)
				faces.append(fan if at else fan[::-1])
	return wound(Shape(points, faces, lies, ends, sharp=60))


def turned(profile, sides=14, around=1.0, seam=False):
	"""What a lathe makes: (radius, height) from the bottom up. `seam`: laid out unrolled (x round it, y up it), for bricks and staves"""
	points, lies, faces = [], [], []
	columns = sides + 1 if seam or around < 1 else sides
	widest = max(radius for radius, _ in profile)
	run = 0.0
	for i, (radius, high) in enumerate(profile):
		if i:
			run += math.hypot(radius - profile[i - 1][0], high - profile[i - 1][1])
		for j in range(columns):
			angle = TAU * around * j / sides
			place = (math.cos(angle) * radius, math.sin(angle) * radius, high)
			points.append(place)
			lies.append((angle * widest, run, 0) if seam else place)
	for i in range(len(profile) - 1):
		for j in range(columns if columns == sides else sides):
			a, b = i * columns + j, i * columns + (j + 1) % columns
			faces.append((a, b, b + columns, a + columns))
	return wound(Shape(points, faces, lies, sharp=40))


def ball(size, detail=2, lumps=0.0, seed=0, bump=0.7):
	"""A round lump, `size` its half-widths (or one)"""
	size = np.broadcast_to(np.asarray(size, float), 3)
	mesh = bmesh.new()
	bmesh.ops.create_icosphere(mesh, subdivisions=detail, radius=1)
	made = _from_bmesh(mesh)
	away = Vector((seed * 3.7, seed * 1.9, seed * 8.1))
	swell = np.array([1 + lumps * noise.noise(Vector(point) / bump + away) for point in made.points])
	made.points = made.points * swell[:, None] * size
	made.lies = made.points.copy()
	made.sharp = 80
	return made


def rope(start, end, sag=0.2, radius=0.03, steps=8, sides=5):
	start, end = np.asarray(start, float), np.asarray(end, float)
	path = [start + (end - start) * t - vec(0, 0, sag * 4 * t * (1 - t)) for t in np.linspace(0, 1, steps + 1)]
	return tube(path, radius, sides)


def hoop(radius, thick, at=(0, 0, 0), sides=6, steps=18, flat=1.0, share=1.0, tilt=(0, 0, 0)):
	"""A ring lying on its side at `at`"""
	path = [(math.cos(TAU * share * k / steps) * radius, math.sin(TAU * share * k / steps) * radius, 0) for k in range(steps if share >= 1 else steps + 1)]
	return tube(path, thick, sides, flat=flat, closed=share >= 1).turn(*tilt).move(*at)


def coil(radius, thick, turns=4, sides=5, steps=12, inward=0.0, seed=0):
	"""A rope laid in a heap of rings"""
	r = random.Random(seed)
	path = []
	for k in range(turns * steps + 1):
		round_ = k / steps
		wide = radius * (1 - inward * round_ / turns) * (1 + r.uniform(-0.03, 0.03))
		path.append((math.cos(TAU * round_) * wide, math.sin(TAU * round_) * wide, thick + round_ * thick * 1.55))
	return tube(path, thick, sides)


# ------------------------------------------------------------------ cloth


def cloth(place, wide, tall, across=6, down=8):
	"""A sheet: `place(u, v)` where each of it is, u across and v down, 0 to 1"""
	points, lies = [], []
	for i in range(down + 1):
		for j in range(across + 1):
			u, v = j / across, i / down
			points.append(place(u, v))
			lies.append((u * wide, v * tall, 0))
	columns = across + 1
	faces = []
	for i in range(down):
		for j in range(across):
			a = i * columns + j
			faces.append((a, a + columns, a + columns + 1, a + 1))
	return Shape(points, faces, lies, sharp=180)


# ------------------------------------------------------------------ rock


def rock(size, seed=0, cuts=14, rough=0.05, triangles=500, flat_foot=True, layers=0.0, sharpness=1.0, lean=(0, 0)):
	"""
	A rock as it breaks: a lump cut by planes, each cut a face of it, its faces chipped and uneven. `size` its half-widths.
	`layers`: how much it stands in beds, one over the other
	"""
	r = random.Random(f'rock{seed}')
	mesh = bmesh.new()
	bmesh.ops.create_icosphere(mesh, subdivisions=5, radius=1)
	points = np.array([vertex.co[:] for vertex in mesh.verts])
	away = Vector((seed * 5.3 + 1.7, seed * 2.9, seed * 4.1))
	swell = np.array([1 + 0.28 * noise.noise(Vector(point) * 0.9 + away) for point in points])
	points = points * swell[:, None]
	for k in range(cuts):
		# (spread round it evenly, then shaken, so no side is left round)
		up = 1 - 2 * (k + 0.5) / cuts
		angle = k * 2.39996 + r.uniform(-0.5, 0.5)
		way = unit(vec(math.cos(angle) * math.sqrt(1 - up * up), math.sin(angle) * math.sqrt(1 - up * up), up + r.uniform(-0.25, 0.25)))
		depth = r.uniform(0.62, 0.9)
		over = points @ way - depth
		points = points - np.maximum(over, 0)[:, None] * way * sharpness
	if layers:
		beds = points[:, 2] * 3.2
		step = np.abs(beds - np.floor(beds) - 0.5) * 2
		points[:, :2] *= (1 - layers * np.clip((step - 0.72) / 0.28, 0, 1))[:, None]
	half = np.broadcast_to(np.asarray(size, float), 3)
	points = points * half
	points[:, 0] += lean[0] * points[:, 2]
	points[:, 1] += lean[1] * points[:, 2]
	scale = float(half.mean())
	for much, wave in ((rough, 0.55), (rough * 0.45, 0.2)):
		points = points + np.array([noise.noise_vector(Vector(point) / (wave * scale) + away) for point in points]) * much * scale
	for vertex, point in zip(mesh.verts, points):
		vertex.co = point
	made = _from_bmesh(mesh)
	made = lighter(made, triangles)
	if flat_foot:
		foot = made.points[:, 2].min() * 0.55
		made.points[:, 2] = np.maximum(made.points[:, 2] - foot, -0.06)
	made.lies = made.points.copy()
	made.sharp = 34
	return made


def pillar(outline_sides, radius, high, seed=0, taper=0.95, tilt=0.12, chamfer=0.05):
	"""A column as basalt breaks: straight sides, a slanting top"""
	r = random.Random(f'pillar{seed}')
	turn = r.uniform(0, TAU)
	corners = [(math.cos(turn + TAU * j / outline_sides + r.uniform(-0.12, 0.12)) * radius, math.sin(turn + TAU * j / outline_sides) * radius) for j in range(outline_sides)]
	slope = (r.uniform(-tilt, tilt), r.uniform(-tilt, tilt))
	mesh = bmesh.new()
	low = [mesh.verts.new((x, y, 0)) for x, y in corners]
	top = [mesh.verts.new((x * taper, y * taper, high + x * slope[0] / radius + y * slope[1] / radius)) for x, y in corners]
	mesh.faces.new(top)
	for j in range(outline_sides):
		k = (j + 1) % outline_sides
		mesh.faces.new((low[j], low[k], top[k], top[j]))
	bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
	rims = [edge for edge in mesh.edges if edge.verts[0].co.z > 0 or edge.verts[1].co.z > 0]
	bmesh.ops.bevel(mesh, geom=rims, offset=chamfer, segments=1, affect='EDGES')
	return _from_bmesh(mesh)


# ------------------------------------------------------------------ worked on as a whole


def wound(shape):
	"""Its faces turned outwards, whichever way they were laid"""
	mesh = bmesh.new()
	corners = [mesh.verts.new(point) for point in shape.points]
	for face in shape.faces:
		try:
			mesh.faces.new([corners[i] for i in face])
		except ValueError:
			pass
	mesh.verts.index_update()
	copy = mesh.copy()
	bmesh.ops.remove_doubles(copy, verts=copy.verts, dist=1e-6)
	bmesh.ops.recalc_face_normals(copy, faces=copy.faces)
	copy.normal_update()
	mesh.normal_update()
	copy.faces.ensure_lookup_table()
	mesh.faces.ensure_lookup_table()
	if len(copy.faces) == len(mesh.faces):
		shape.faces = [tuple(v.index for v in (face.verts if face.normal.dot(right.normal) >= 0 else reversed(face.verts))) for face, right in zip(mesh.faces, copy.faces)]
	mesh.free()
	copy.free()
	return shape


def _from_bmesh(mesh):
	mesh.verts.index_update()
	made = Shape([vertex.co[:] for vertex in mesh.verts], [[vertex.index for vertex in face.verts] for face in mesh.faces])
	mesh.free()
	return made


def _as_object(shape):
	mesh = bpy.data.meshes.new('work')
	mesh.from_pydata([tuple(point) for point in shape.points], [], shape.faces)
	thing = bpy.data.objects.new('work', mesh)
	bpy.context.scene.collection.objects.link(thing)
	return thing


def _worked(thing):
	"""What an object is with its modifiers done, the object taken away"""
	graph = bpy.context.evaluated_depsgraph_get()
	graph.update()
	mesh = thing.evaluated_get(graph).to_mesh()
	points = np.empty(len(mesh.vertices) * 3, 'f4')
	mesh.vertices.foreach_get('co', points)
	made = Shape(points.reshape(-1, 3), [tuple(face.vertices) for face in mesh.polygons])
	work = thing.data
	bpy.data.objects.remove(thing, do_unlink=True)
	bpy.data.meshes.remove(work)
	return made


def lighter(shape, triangles):
	"""The same with about so many triangles"""
	now = sum(len(face) - 2 for face in shape.faces)
	if now <= triangles:
		return shape
	thing = _as_object(shape)
	less = thing.modifiers.new('less', 'DECIMATE')
	less.ratio = triangles / now
	less.use_collapse_triangulate = True
	made = _worked(thing)
	made.sharp = shape.sharp
	return made


def melded(shapes, voxel, triangles, smooth=4, lumps=0.0, lump_size=0.3, seed=0, sharp=70):
	"""
	Shapes that run into each other made one skin, as roots are a tree's: joined, smoothed where they meet, made lighter again. What is
	painted on them goes on lying as it lay on each
	"""
	whole = joined(shapes)
	thing = _as_object(whole)
	skin = thing.modifiers.new('skin', 'REMESH')
	skin.mode = 'VOXEL'
	skin.voxel_size = voxel
	if smooth:
		softer = thing.modifiers.new('softer', 'SMOOTH')
		softer.factor = 0.5
		softer.iterations = smooth
	made = _worked(thing)
	if lumps:
		made = made.rough(lumps, lump_size, seed)
	made = lighter(made, triangles)
	near = KDTree(len(whole.points))
	for index, point in enumerate(whole.points):
		near.insert(point, index)
	near.balance()
	lies = []
	for point in made.points:
		found = near.find_n(point, 3)
		weights = np.array([1 / (distance + 1e-4) for _, _, distance in found])
		first = whole.lies[found[0][1]]
		# (only from points of the same shape: those that lie far apart are of two)
		close = [np.linalg.norm(whole.lies[index] - first) < 1.0 for _, index, _ in found]
		weights = weights * close
		lies.append(sum(whole.lies[index] * weight for (_, index, _), weight in zip(found, weights)) / weights.sum())
	made.lies = np.array(lies)
	made.sharp = sharp
	return made

