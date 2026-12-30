"""
Shapes: points and faces, made by a few makers (`box`, `stone`, `boulder`, `lathe`, `tube`, `sheet`, `cut_out`, `ball`, …) and changed by
their own methods, each of which gives a new one, so they read as a sentence: `box(1, .2, .1).roughened(.01, .2).turned(z=30).moved(0, 1, 2)`.
In metres; up is Z, the front is -Y. Angles are in degrees.

Each point keeps where it lay when its shape was made (`own`): the grain of a plank, the ribs of a shell and the weave of a cloth are painted
by that, so they go with the plank however it is laid. A shape made of lines round and along also keeps how it lies flat (`flat`), which
is how it is unwrapped; one without is unwrapped by its faces' ways.
"""
import math
import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from brush import curve

UP = np.array((0.0, 0.0, 1.0))


def unit(vectors):
	"""Each a metre long"""
	return vectors / np.maximum(np.linalg.norm(vectors, axis=-1, keepdims=True), 1e-9)


# ---------------------------------------------------------------- noise, for shapes and for paint

_lattice = np.random.RandomState(11).rand(32, 32, 32).astype('f4')


def noise(places, size, seed=0, octaves=3, rough=0.5):
	"""Clouds in space, 0 to 1, a cloud `size` across (a number, or one for each axis)"""
	total = np.zeros(len(places), 'f4')
	most = 0.0
	strength = 1.0
	at = np.asarray(places, 'f4') / np.asarray(size, 'f4') + np.array((seed * 5.37 + 50, seed * 3.11 + 70, seed * 7.93 + 90), 'f4')
	for _ in range(octaves):
		low = np.floor(at)
		part = at - low
		part = part * part * (3 - 2 * part)
		i, j, k = (low.astype('i4') & 31).T
		i1, j1, k1 = (i + 1) & 31, (j + 1) & 31, (k + 1) & 31
		x, y, z = part.T
		near = (_lattice[i, j, k] * (1 - x) + _lattice[i1, j, k] * x) * (1 - y) + (_lattice[i, j1, k] * (1 - x) + _lattice[i1, j1, k] * x) * y
		far = (_lattice[i, j, k1] * (1 - x) + _lattice[i1, j, k1] * x) * (1 - y) + (_lattice[i, j1, k1] * (1 - x) + _lattice[i1, j1, k1] * x) * y
		total += strength * (near * (1 - z) + far * z)
		most += strength
		strength *= rough
		at = at * 2 + 13.7
	return total / most


# ---------------------------------------------------------------- a shape

class Shape:
	def __init__(self, points, faces, own=None, flat=None, crease=38):
		self.points = np.asarray(points, 'f8').reshape(-1, 3)
		self.faces = [tuple(int(i) for i in face) for face in faces]
		self.own = self.points.copy() if own is None else np.asarray(own, 'f8').reshape(-1, 3)
		# (for each corner of each face, one after another: metres on the flat)
		self.flat = None if flat is None else np.asarray(flat, 'f8').reshape(-1, 2)
		# (faces that meet at more than this many degrees meet at an edge that is seen; less, and they are one round surface)
		self.crease = crease

	def like(self, points):
		"""The same faces with their points elsewhere"""
		return Shape(points, self.faces, self.own, self.flat, self.crease)

	@property
	def low(self):
		return self.points.min(0)

	@property
	def high(self):
		return self.points.max(0)

	@property
	def triangles(self):
		return sum(len(face) - 2 for face in self.faces)

	# ---- where it is
	def moved(self, x=0.0, y=0.0, z=0.0):
		return self.like(self.points + np.array((x, y, z)))

	def to(self, place):
		return self.moved(*place)

	def scaled(self, by, y=None, z=None):
		"""By one number, or by three"""
		scale = np.array((by, by if y is None else y, by if z is None else z), 'f8')
		out = self.like(self.points * scale)
		return out.flipped() if scale.prod() < 0 else out

	def turned(self, x=0.0, y=0.0, z=0.0, about=(0, 0, 0)):
		"""About x, then y, then z"""
		matrix = np.array(Euler((math.radians(x), math.radians(y), math.radians(z))).to_matrix())
		about = np.asarray(about, 'f8')
		return self.like((self.points - about) @ matrix.T + about)

	def aimed(self, way, up=(0, 0, 1)):
		"""Its own up (Z) turned to point `way`, its front as near as it can be to facing away from `up`"""
		z = Vector(way).normalized()
		x = Vector(up).cross(z)
		if x.length < 1e-4:
			x = Vector((1, 0, 0))
		x.normalize()
		y = z.cross(x)
		matrix = np.array((x, y, z)).T
		return self.like(self.points @ matrix.T)

	def placed(self, matrix):
		m = np.array(matrix, 'f8')
		out = self.like(self.points @ m[:3, :3].T + m[:3, 3])
		return out.flipped() if np.linalg.det(m[:3, :3]) < 0 else out

	def mirrored(self, axis='x'):
		"""Its image on the other side"""
		return self.scaled(*(-1 if a == axis else 1 for a in 'xyz'))

	def flipped(self):
		"""Its inside out"""
		faces = [face[::-1] for face in self.faces]
		flat = None
		if self.flat is not None:
			ends = np.cumsum([len(face) for face in self.faces])
			flat = np.concatenate([self.flat[end - len(face):end][::-1] for face, end in zip(self.faces, ends)])
		return Shape(self.points, faces, self.own, flat, self.crease)

	def creased(self, degrees):
		return Shape(self.points, self.faces, self.own, self.flat, degrees)

	def __add__(self, other):
		return together([self, other])

	# ---- what form it has
	def bent(self, how):
		"""Each point where `how(points)` puts it (arrays, a row a point)"""
		return self.like(how(self.points.copy()))

	def normals(self):
		"""The way out at each point"""
		out = np.zeros_like(self.points)
		for face in self.faces:
			corners = self.points[list(face)]
			way = np.cross(corners[1] - corners[0], corners[2] - corners[0])
			if len(face) > 3:
				way = way + np.cross(corners[2] - corners[0], corners[3] - corners[0])
			out[list(face)] += way
		return unit(out)

	def roughened(self, by, size=0.3, seed=0, octaves=2):
		"""Its surface in and out by up to `by`, in swellings `size` across"""
		much = (noise(self.points, size, seed, octaves) - 0.5) * 2 * by
		# (points that lie in one place go one way, whatever faces they are of)
		keys = np.round(self.points, 4)
		_, same = np.unique(keys, axis=0, return_inverse=True)
		same = same.reshape(-1)
		ways = np.zeros((same.max() + 1, 3))
		np.add.at(ways, same, self.normals())
		return self.like(self.points + unit(ways[same]) * much[:, None])

	def bevelled(self, wide, steps=1, over=35):
		"""Its edges sharper than `over` degrees taken off, `wide` across"""
		def change(thing):
			bevel = thing.modifiers.new('bevel', 'BEVEL')
			bevel.width = wide
			bevel.segments = steps
			bevel.limit_method = 'ANGLE'
			bevel.angle_limit = math.radians(over)
			bevel.use_clamp_overlap = True
		return self._through(change)

	def smoothed(self, times=1):
		"""Rounded, each face made four"""
		def change(thing):
			thing.modifiers.new('round', 'SUBSURF').levels = times
		return self._through(change)

	def finer(self, times=1):
		"""Each face made four, its form as it is: to be bent or roughened"""
		def change(thing):
			finer = thing.modifiers.new('finer', 'SUBSURF')
			finer.levels = times
			finer.subdivision_type = 'SIMPLE'
		return self._through(change)

	def lighter(self, share):
		"""With this share of its triangles"""
		def change(thing):
			thing.modifiers.new('lighter', 'DECIMATE').ratio = share
		return self._through(change)

	def thick(self, by):
		"""A surface given a thickness, inwards"""
		def change(thing):
			solid = thing.modifiers.new('thick', 'SOLIDIFY')
			solid.thickness = by
			solid.offset = -1
		# (unwrapped anew: its two sides would lie on each other)
		return Shape(self.points, self.faces, self.own, None, self.crease)._through(change)

	def cut(self, other):
		"""What is left of it without `other` (both closed)"""
		return self._with(other, 'DIFFERENCE')

	def within(self, other):
		"""What of it is inside `other` (both closed)"""
		return self._with(other, 'INTERSECT')

	def melted(self, other):
		"""The two as one closed shape, nothing of either left inside"""
		return self._with(other, 'UNION')

	# ---- through Blender and back
	def mesh(self, name='shape'):
		mesh = bpy.data.meshes.new(name)
		mesh.from_pydata(self.points.tolist(), [], self.faces)
		mesh.attributes.new('own', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', self.own.astype('f4').reshape(-1))
		if self.flat is not None:
			mesh.uv_layers.new(name='flat').data.foreach_set('uv', self.flat.astype('f4').reshape(-1))
		return mesh

	@staticmethod
	def of_mesh(mesh, crease=38):
		points = np.empty(len(mesh.vertices) * 3, 'f4')
		mesh.vertices.foreach_get('co', points)
		own = np.empty(len(mesh.vertices) * 3, 'f4')
		mesh.attributes['own'].data.foreach_get('vector', own)
		flat = None
		if 'flat' in mesh.uv_layers:
			flat = np.empty(len(mesh.loops) * 2, 'f4')
			mesh.uv_layers['flat'].data.foreach_get('uv', flat)
		return Shape(points, [tuple(polygon.vertices) for polygon in mesh.polygons], own, flat, crease)

	def _through(self, change):
		thing = bpy.data.objects.new('shape', self.mesh())
		bpy.context.scene.collection.objects.link(thing)
		change(thing)
		seen = thing.evaluated_get(bpy.context.evaluated_depsgraph_get())
		out = Shape.of_mesh(seen.to_mesh(), self.crease)
		seen.to_mesh_clear()
		mesh = thing.data
		bpy.data.objects.remove(thing)
		bpy.data.meshes.remove(mesh)
		return out

	def _with(self, other, how):
		tool = bpy.data.objects.new('tool', Shape(other.points, other.faces, other.own).mesh())
		tool.data.name = 'tool'
		bpy.context.scene.collection.objects.link(tool)

		def change(thing):
			cut = thing.modifiers.new('cut', 'BOOLEAN')
			cut.operation = how
			cut.solver = 'EXACT'
			cut.object = tool
		out = Shape(self.points, self.faces, self.own, None, self.crease)._through(change)
		mesh = tool.data
		bpy.data.objects.remove(tool)
		bpy.data.meshes.remove(mesh)
		return out


def together(shapes):
	"""Several as one: laid beside or into each other, not melted"""
	shapes = [shape for shape in shapes if len(shape.points)]
	faces = []
	start = 0
	for shape in shapes:
		faces += [tuple(i + start for i in face) for face in shape.faces]
		start += len(shape.points)
	flat = None
	if all(shape.flat is not None for shape in shapes):
		# (side by side on the flat, so that no two lie on each other)
		laid = []
		right = 0.0
		for shape in shapes:
			low = shape.flat.min(0)
			laid.append(shape.flat - low + np.array((right, 0)))
			right += shape.flat[:, 0].max() - low[0] + 0.05
		flat = np.concatenate(laid)
	return Shape(np.concatenate([s.points for s in shapes]), faces, np.concatenate([s.own for s in shapes]), flat, shapes[0].crease)


# ---------------------------------------------------------------- makers

def box(wide, deep, high, bevel=0.02, steps=1):
	"""On the ground, its middle at the origin"""
	x, y = wide / 2, deep / 2
	points = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, high), (x, -y, high), (x, y, high), (-x, y, high)]
	faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
	shape = Shape(points, faces)
	return shape.bevelled(bevel, steps) if bevel else shape


def stone(wide, deep, high, seed=0, bevel=0.05, uneven=0.12):
	"""A worked block, no side of it quite straight and its corners worn"""
	shape = box(wide, deep, high, 0)
	random = np.random.RandomState(seed + 1)
	size = np.array((wide, deep, high))
	points = shape.points + (random.rand(8, 3) - 0.5) * size.min() * uneven * 2
	points[:4, 2] = shape.points[:4, 2]
	return shape.like(points).bevelled(min(bevel, size.min() * 0.3)).creased(28)


def boulder(wide, deep, high, seed=0, cuts=14, detail=2, sunk=0.25):
	"""A broken rock: a ball with flat sides struck off it. `sunk`: the share of it in the ground"""
	made = bmesh.new()
	bmesh.ops.create_icosphere(made, subdivisions=detail + 1, radius=1)
	points = np.array([tuple(vertex.co) for vertex in made.verts])
	faces = [tuple(vertex.index for vertex in face.verts) for face in made.faces]
	made.free()
	random = np.random.RandomState(seed + 5)
	points *= 1 + (noise(points, 0.9, seed, 2) - 0.5)[:, None] * 0.5
	for _ in range(cuts):
		way = unit(random.randn(3) * np.array((1, 1, 0.8)))
		over = np.maximum(points @ way - random.uniform(0.62, 0.9), 0)
		points -= over[:, None] * way
	points /= np.abs(points).max(0)
	points = points * np.array((wide, deep, high)) / 2 / np.array((1, 1, 1 - sunk))
	points[:, 2] += high / 2 * (1 - 2 * sunk) / (1 - sunk)
	points[:, 2] = np.maximum(points[:, 2], -0.06)
	return Shape(points, faces, crease=24)


def _grid(points, flat, round_=False, closed=False):
	"""The faces of rows of points: `points` (rows, columns, 3), `flat` (rows, columns + 1 if round, 2)"""
	rows, columns = points.shape[:2]
	faces, corners = [], []
	for r in range(rows - 1 if not closed else rows):
		for c in range(columns if round_ else columns - 1):
			c1 = (c + 1) % columns
			r1 = (r + 1) % rows
			faces.append((r * columns + c, r * columns + c1, r1 * columns + c1, r1 * columns + c))
			corners += [flat[r, c], flat[r, c + 1], flat[r + 1, c + 1], flat[r + 1, c]]
	return faces, corners


def lathe(profile, sides=16, form=None, smooth=0, turn=360, crease=38):
	"""
	Turned about Z: `profile` a line of (radius, height) from its foot up. `smooth`: how many steps to round it with between each two
	points. `form(angle, share)`: the radius times this, by the way round (radians, 0 is +X) and the share of the way up. `turn`: less than all
	the way round. `own` is (metres round, 0, metres along)
	"""
	line = np.array(profile, 'f8')
	if smooth:
		line = curve(line, smooth)
	line[:, 0] = np.maximum(line[:, 0], 0)
	step = np.linalg.norm(np.diff(line, axis=0), axis=1)
	along = np.concatenate([[0], np.cumsum(step)])
	share = along / max(along[-1], 1e-9)
	whole = turn >= 360
	angles = np.linspace(0, math.radians(turn), sides + 1)
	wide = float(np.average(np.interp(np.linspace(0, 1, 40), share, line[:, 0])))
	columns = sides if whole else sides + 1
	points = np.empty((len(line), columns, 3))
	own = np.empty_like(points)
	for r, ((radius, height), at) in enumerate(zip(line, share)):
		a = angles[:columns]
		reach = radius * (form(a, at) if form else 1.0)
		points[r] = np.stack([np.cos(a) * reach, np.sin(a) * reach, np.full(columns, height)], -1)
		own[r] = np.stack([a * wide, np.zeros(columns), np.full(columns, along[r])], -1)
	flat = np.stack(np.broadcast_arrays(angles[None] * wide, along[:, None]), -1)
	faces, corners = _grid(points, flat, whole)
	return _tidied(points.reshape(-1, 3), faces, own.reshape(-1, 3), corners, crease)


def _tidied(points, faces, own, corners, crease):
	"""Without the faces that come to nothing at a point on the axis"""
	corners = np.asarray(corners).reshape(-1, 4, 2)
	keep_faces, keep_corners = [], []
	for face, flat in zip(faces, corners):
		kept = [i for i in range(4) if np.linalg.norm(points[face[i]] - points[face[i - 1]]) > 1e-6]
		if len(kept) < 3:
			continue
		keep_faces.append(tuple(face[i] for i in kept))
		keep_corners.append(flat[kept])
	return Shape(points, keep_faces, own, np.concatenate(keep_corners), crease)


def frames(path):
	"""Along a line of points: the way on at each, and two ways across, turning as little as they can"""
	path = np.asarray(path, 'f8')
	on = unit(np.gradient(path, axis=0))
	side = np.cross(on[0], UP if abs(on[0, 2]) < 0.9 else (0, 1, 0))
	sides = [unit(side)]
	for i in range(1, len(path)):
		last = sides[-1]
		sides.append(unit(last - on[i] * (last @ on[i])))
	sides = np.array(sides)
	return on, sides, np.cross(sides, on)


def tube(path, radius, sides=8, smooth=6, flat=1.0, twist=0.0, ends=True, form=None, crease=50):
	"""
	Along a line: `radius` one, or several spread along it, or a function of the share of the way. `flat`: how thick across against how wide.
	`twist`: degrees from one end to the other. `form(angle, share)`: the radius times this. `own` is (metres round, 0, metres along)
	"""
	line = curve(path, smooth) if smooth and len(path) > 2 else np.asarray(path, 'f8')
	step = np.linalg.norm(np.diff(line, axis=0), axis=1)
	along = np.concatenate([[0], np.cumsum(step)])
	share = along / max(along[-1], 1e-9)
	if callable(radius):
		wide = np.array([radius(s) for s in share], 'f8')
	else:
		wide = np.interp(share, np.linspace(0, 1, len(np.atleast_1d(radius))), np.atleast_1d(radius)) if np.ndim(radius) else np.full(len(line), float(radius))
	on, side, across = frames(line)
	a = np.linspace(0, 2 * math.pi, sides + 1)
	points = np.empty((len(line), sides, 3))
	own = np.empty_like(points)
	mean = float(wide.mean()) * (1 + flat) / 2
	for r in range(len(line)):
		b = a[:-1] + math.radians(twist) * share[r]
		reach = wide[r] * (form(a[:-1], share[r]) if form else 1.0)
		points[r] = line[r] + (np.cos(b) * reach)[:, None] * side[r] + (np.sin(b) * reach * flat)[:, None] * across[r]
		own[r] = np.stack([a[:-1] * mean, np.zeros(sides), np.full(sides, along[r])], -1)
	lies = np.stack(np.broadcast_arrays(a[None] * mean, along[:, None]), -1)
	faces, corners = _grid(points, lies, True)
	faces = [face[::-1] for face in faces]
	corners = np.asarray(corners).reshape(-1, 4, 2)[:, ::-1].reshape(-1, 2)
	shape = _tidied(points.reshape(-1, 3), faces, own.reshape(-1, 3), corners, crease)
	if not ends:
		return shape
	# (the ends closed, each a round lying beside the rest)
	for r, turn in ((0, 1), (len(line) - 1, -1)):
		if wide[r] < 1e-4:
			continue
		ring = [r * sides + i for i in range(sides)][::turn]
		shape.faces.append(tuple(ring))
		centre = np.array((-wide[r] * 1.5 - (0 if r == 0 else wide[r] * 3), along[-1] / 2))
		spots = np.stack([np.cos(a[:-1]), np.sin(a[:-1])], -1)[::turn] * wide[r] + centre
		shape.flat = np.concatenate([shape.flat, spots])
	return shape


def sheet(place, across, down, thick=0.0, crease=60):
	"""
	A surface: `place(u, v)` (arrays, 0 to 1 each) gives its points (…, 3), seen from the side where u goes right and v goes down.
	`across`, `down`: into how many. `own` is (metres across, 0, metres down). `thick`: closed, that much behind it
	"""
	u, v = np.meshgrid(np.linspace(0, 1, across + 1), np.linspace(0, 1, down + 1))
	points = np.asarray(place(u, v), 'f8')
	wide = np.linalg.norm(np.diff(points, axis=1), axis=2).sum(1).mean()
	tall = np.linalg.norm(np.diff(points, axis=0), axis=2).sum(0).mean()
	flat = np.stack([u * wide, -v * tall], -1)
	own = np.stack([(u - 0.5) * wide, np.zeros_like(u), v * tall], -1)
	faces, corners = _grid(points, flat)
	faces = [face[::-1] for face in faces]
	corners = np.asarray(corners).reshape(-1, 4, 2)[:, ::-1].reshape(-1, 2)
	front = Shape(points, faces, own, corners, crease)
	if not thick:
		return front
	return _backed(front, thick, across, down)


def _backed(front, thick, across, down):
	"""A sheet with a back and a rim: the back shares the front's place on the flat, so what is drawn on one is on the other"""
	many = len(front.points)
	back = front.points - front.normals() * thick
	columns = across + 1
	faces = list(front.faces)
	flat = [front.flat]
	corners = front.flat.reshape(-1, 4, 2)
	for face, spots in zip(front.faces, corners):
		faces.append(tuple(i + many for i in face[::-1]))
	flat.append(corners[:, ::-1].reshape(-1, 2))
	place = {}
	for face, spots in zip(front.faces, corners):
		for i, spot in zip(face, spots):
			place[i] = spot
	rim = [r * columns for r in range(down)] + [down * columns + c for c in range(across)]
	rim += [r * columns + across for r in range(down, 0, -1)] + [c for c in range(across, 0, -1)]
	# (the rim's points are its own, so that it turns a sharp corner; its paint is what lies just inside the edge)
	middle = np.mean(list(place.values()), axis=0)
	start = 2 * many
	points = [front.points, back, front.points[rim], back[rim]]
	own = [front.own, front.own, front.own[rim], front.own[rim]]
	for i in range(len(rim)):
		j = (i + 1) % len(rim)
		faces.append((start + i, start + len(rim) + i, start + len(rim) + j, start + j)[::-1])
		a, b = (middle + (place[rim[k]] - middle) * 0.985 for k in (i, j))
		inner_a, inner_b = (middle + (place[rim[k]] - middle) * 0.965 for k in (i, j))
		flat.append(np.array((a, inner_a, inner_b, b))[::-1])
	return Shape(np.concatenate(points), faces, np.concatenate(own), np.concatenate(flat), front.crease)


def cut_out(outline, thick, bevel=0.0, smooth=0):
	"""A board cut to an outline of (x, z), facing the front, its middle plane at y = 0"""
	line = curve(outline, smooth, True) if smooth else np.asarray(outline, 'f8')
	turned = 0.5 * float((line[:, 0] * np.roll(line[:, 1], -1) - np.roll(line[:, 0], -1) * line[:, 1]).sum())
	if turned < 0:
		line = line[::-1]
	many = len(line)
	front = np.stack([line[:, 0], np.full(many, -thick / 2), line[:, 1]], -1)
	points = np.concatenate([front, front + (0, thick, 0)])
	faces = [tuple(range(many)), tuple(range(2 * many - 1, many - 1, -1))]
	faces += [(i, i + many, (i + 1) % many + many, (i + 1) % many) for i in range(many)]
	shape = Shape(points, faces)
	return shape.bevelled(bevel, 1, 50) if bevel else shape


def ball(radius, sides=12, rows=8, squash=1.0):
	"""Its middle at the origin"""
	angles = np.linspace(-math.pi / 2, math.pi / 2, rows + 1)
	return lathe([(math.cos(a) * radius, math.sin(a) * radius * squash) for a in angles], sides, crease=80)


def plank(long, wide, thick, seed=0, broken=0.0):
	"""Along X, its middle at the origin: a little warped, its ends uneven (`broken`: how far they are splintered)"""
	random = np.random.RandomState(seed + 3)
	many = 5 if broken else 2
	line = [(-long / 2 - random.rand() * broken, -wide / 2 + wide * i / many) for i in range(many + 1)]
	line = line[::-1] + [(long / 2 + random.rand() * broken, -wide / 2 + wide * i / many) for i in range(many + 1)]
	shape = cut_out(line, thick, min(thick, wide) * 0.18)
	points = shape.points[:, (0, 2, 1)] * np.array((1, -1, 1))
	points[:, 2] += np.sin(points[:, 0] / long * 3 + random.rand() * 6) * thick * 0.15
	return Shape(points, shape.faces, points).creased(30)


def rope(path, radius=0.03, sides=6, smooth=6):
	"""A rope along a line: for the `rope` paint, which draws its strands"""
	return tube(path, radius, sides, smooth, crease=80)


def chain(path, size=0.12, thick=0.022, smooth=8, sides=5):
	"""Links along a line, each turned a quarter from the last. `size`: how long a link is"""
	line = curve(path, smooth) if len(path) > 2 else np.array([np.asarray(path[0], 'f8') + (np.asarray(path[1], 'f8') - path[0]) * t for t in np.linspace(0, 1,
		20)])
	step = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
	pitch = size * 0.68
	many = max(1, round(step[-1] / pitch))
	link = ring(size / 2, thick, 8, sides, long=1.0, wide=0.62)
	links = []
	for i in range(many):
		at = (i + 0.5) / many * step[-1]
		place = np.array([np.interp(at, step, line[:, k]) for k in range(3)])
		ahead = np.array([np.interp(at + 0.01, step, line[:, k]) for k in range(3)])
		behind = np.array([np.interp(at - 0.01, step, line[:, k]) for k in range(3)])
		links.append(link.turned(z=90 * (i % 2)).aimed(ahead - behind, (0, 1, 0.01)).to(place))
	return together(links)


def ring(radius, thick, around=16, sides=6, long=1.0, wide=1.0, flat=1.0):
	"""A ring standing up, facing the front: `long`, `wide` how far it is drawn out up and across; `flat`: how deep it is against how thick"""
	points = np.empty((around, sides, 3))
	own = np.empty_like(points)
	a = np.linspace(0, 2 * math.pi, around + 1)
	b = np.linspace(0, 2 * math.pi, sides + 1)
	for r in range(around):
		middle = np.array((math.cos(a[r]) * radius * wide, 0, math.sin(a[r]) * radius * long))
		out = unit(middle)
		points[r] = middle + np.cos(b[:-1])[:, None] * thick * out + np.sin(b[:-1])[:, None] * thick * flat * np.array((0, 1, 0))
		own[r] = np.stack([b[:-1] * thick, np.zeros(sides), np.full(sides, a[r] * radius)], -1)
	lies = np.stack(np.broadcast_arrays(b[None] * thick, (a * radius)[:, None]), -1)
	faces, corners = _grid(points, lies, True, True)
	return Shape(points, faces, own, corners, 60)


def arch(wide, high, thick, deep, stones=9, seed=0, bevel=0.03, gap=0.012, foot=None):
	"""
	Blocks round an opening `wide` by `high` (to its crown), facing the front: two legs, then wedges over a half round. `thick`: how
	wide the band of them is, `deep` how far back they go. A list of shapes, one a block, for each to have its own tone
	"""
	random = np.random.RandomState(seed + 9)
	radius = wide / 2
	legs = high - radius
	blocks = []

	def wedge(corners):
		points = [(x, y, z) for y in (-deep / 2, deep / 2) for x, z in corners]
		faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
		shape = Shape(points, faces)
		return shape.like(shape.points + (random.rand(8, 3) - 0.5) * 0.10 * thick).bevelled(bevel).creased(28)
	rows = max(1, round(legs / (thick * 0.8))) if legs > 0.05 else 0
	for side in (-1, 1):
		for i in range(rows):
			low, high_ = legs * i / rows + gap, legs * (i + 1) / rows - gap
			near, far = radius, radius + thick * random.uniform(0.92, 1.12)
			corners = [(side * near, low), (side * far, low), (side * far, high_), (side * near, high_)]
			blocks.append(wedge(corners if side > 0 else corners[::-1]))
	for i in range(stones):
		a, b = math.pi * i / stones + gap / radius, math.pi * (i + 1) / stones - gap / radius
		key = i == stones // 2
		far = radius + thick * (1.28 if key else random.uniform(0.94, 1.1))
		spots = [(radius, a), (far, a), (far, b), (radius, b)]
		blocks.append(wedge([(math.cos(q) * r, legs + math.sin(q) * r) for r, q in spots]))
	return blocks


def cloth(wide, long, across=8, down=10, folds=3, deep=0.05, tail='straight', thick=0.018, seed=0, pinched=0.0):
	"""
	A hanging: from a bar at the origin down, facing the front. `tail`: `straight`, `swallow`, `point` or `torn`. `folds`: how many, `deep` how deep they
	get at its foot. `pinched`: how much narrower it is at the top
	"""
	random = np.random.RandomState(seed + 2)
	phase = random.rand() * 6

	def place(u, v):
		side = (u - 0.5) * 2
		length = np.ones_like(u)
		if tail == 'swallow':
			length = 0.76 + 0.24 * np.abs(side) ** 0.8
		if tail == 'point':
			length = 1 - 0.28 * np.abs(side)
		if tail == 'torn':
			length = 0.86 + 0.14 * np.sin(u * 19 + phase) * np.sin(u * 7 + phase)
		x = side * wide / 2 * (1 - pinched * (1 - v) ** 2)
		swell = np.sin(side * folds * math.pi / 2 + phase) * deep * (0.25 + 0.75 * v)
		return np.stack([x, swell - 0.02, -v * long * length], -1)
	return sheet(place, across, down, thick, 75)


# ---------------------------------------------------------------- where many of one go

def at(place=(0, 0, 0), x=0.0, y=0.0, z=0.0, size=1.0):
	"""A place for one of many (`Building.many`): where, turned about x, y and z (degrees), how big (one number, or three)"""
	scale = (size, size, size) if np.isscalar(size) else size
	turn = Euler((math.radians(x), math.radians(y), math.radians(z)))
	return Matrix.LocRotScale(Vector(place), turn.to_quaternion(), Vector(scale))


def round_(many, radius, height=0.0, start=0.0, turn=360.0, tilt=0.0, size=1.0, jitter=0.0, seed=0):
	"""Places in a ring, each with its front (-Y) facing out. `tilt`: leaning out"""
	random = np.random.RandomState(seed + 7)
	places = []
	for i in range(many):
		angle = start + turn * i / many + random.uniform(-1, 1) * jitter * turn / many
		a = math.radians(angle)
		how_big = size * (1 + random.uniform(-1, 1) * jitter * 0.4)
		places.append(at((math.cos(a) * radius, math.sin(a) * radius, height), z=0, size=1) @ at(z=angle + 90, size=how_big) @ at(x=tilt))
	return places


def strewn(form, many, seed=0, size=1.0, uneven=0.4, low=-9.0, high=9.0, up=-1.0, only=None):
	"""
	Places all over a shape as it stands, their up out of its surface: barnacles, moss, studs. `low`, `high`: between these heights; `up`: only where it
	faces the sky more than this (-1 to 1); `only(points)`: which of the places will do (an array of yes and no)
	"""
	random = np.random.RandomState(seed + 21)
	corners = [(face[0], face[i], face[i + 1]) for face in form.faces for i in range(1, len(face) - 1)]
	a, b, c = (form.points[[corner[k] for corner in corners]] for k in range(3))
	way = np.cross(b - a, c - a)
	area = np.linalg.norm(way, axis=1)
	way = unit(way)
	spots = (a + b + c) / 3
	good = (area > 1e-7) & (spots[:, 2] > low) & (spots[:, 2] < high) & (way[:, 2] >= up)
	if only is not None:
		good &= only(spots)
	chances = area * good
	places = []
	for i in random.choice(len(corners), many, p=chances / chances.sum()):
		share = random.dirichlet((1, 1, 1))
		spot = a[i] * share[0] + b[i] * share[1] + c[i] * share[2]
		turn = Vector(way[i]).to_track_quat('Z', 'Y') @ Euler((0, 0, random.rand() * 6.28)).to_quaternion()
		places.append(Matrix.LocRotScale(Vector(spot), turn, Vector((1, 1, 1)) * size * (1 + random.uniform(-1, 1) * uneven)))
	return places


def dot(a, b):
	return (np.asarray(a) * np.asarray(b)).sum(-1)
