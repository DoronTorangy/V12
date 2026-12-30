"""
A building's pictures: its parts laid flat (`lay_flat`), packed (`pack`), each texel's place on the building found (`Raster`), how much sky it
sees and how near an edge it lies baked by Cycles (`baked`), then painted by the stuffs (`paint.py`) and lit.
"""
import math
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from brush import blur, brushed, mix
from paint import Texels, light
from shape import unit

# (cells of the picture that take the owner's colour, of 8 by 4: the first four of the last row)
TEAM_CELLS = 4
TEAM = (0.0, 0.75, TEAM_CELLS / 8, 0.25)
FREE = ((0.0, 0.0, 1.0, 0.75), (TEAM_CELLS / 8, 0.75, 1 - TEAM_CELLS / 8, 0.25))
GUTTER = 3


# ---------------------------------------------------------------- flat

def lay_flat(shape):
	"""Where each corner of a shape lies on the flat, in metres, and which island each face is of"""
	flat = shape.flat if shape.flat is not None else _projected(shape)
	island = _islands(shape, flat)
	return flat, island


def _projected(shape):
	mesh = shape.mesh()
	thing = bpy.data.objects.new('flat', mesh)
	bpy.context.scene.collection.objects.link(thing)
	bpy.context.view_layer.objects.active = thing
	for other in bpy.context.selected_objects:
		other.select_set(False)
	thing.select_set(True)
	mesh.uv_layers.new(name='flat')
	bpy.ops.object.mode_set(mode='EDIT')
	bpy.ops.mesh.select_all(action='SELECT')
	bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.0, correct_aspect=False, scale_to_bounds=False)
	bpy.ops.object.mode_set(mode='OBJECT')
	flat = np.empty(len(mesh.loops) * 2, 'f4')
	mesh.uv_layers['flat'].data.foreach_get('uv', flat)
	bpy.data.objects.remove(thing)
	bpy.data.meshes.remove(mesh)
	return flat.reshape(-1, 2).astype('f8')


def _islands(shape, flat):
	"""Faces that share an edge on the shape and on the flat are of one island"""
	above = list(range(len(shape.faces)))

	def root(i):
		while above[i] != i:
			above[i] = above[above[i]]
			i = above[i]
		return i
	seen = {}
	start = 0
	spots = np.round(flat, 5)
	for f, face in enumerate(shape.faces):
		many = len(face)
		for k in range(many):
			a, b = start + k, start + (k + 1) % many
			ends = sorted(((face[k], *spots[a]), (face[(k + 1) % many], *spots[b])))
			key = (*ends[0], *ends[1])
			if key in seen:
				above[root(f)] = root(seen[key])
			else:
				seen[key] = f
		start += many
	return np.array([root(i) for i in range(len(above))])


class Island:
	"""Faces that lie together on the flat: `corners` which corners of the piece, their places from its lower left, its size in metres"""
	def __init__(self, piece, corners, flat, area, area_flat, fine):
		self.piece, self.corners, self.fine = piece, corners, fine
		self.metres = math.sqrt(area / max(area_flat, 1e-12))
		spots = flat[corners] * self.metres
		spots = _uprighted(spots)
		low = spots.min(0)
		self.spots = spots - low
		self.size = spots.max(0) - low


def _uprighted(spots):
	"""Turned to stand in the least box"""
	middle = spots - spots.mean(0)
	best = None
	for degrees in range(0, 90, 6):
		a = math.radians(degrees)
		turned = middle @ np.array(((math.cos(a), -math.sin(a)), (math.sin(a), math.cos(a))))
		room = np.prod(np.ptp(turned, axis=0) + 0.01)
		if best is None or room < best[0] * 0.97:
			best = room, turned
	return best[1]


# ---------------------------------------------------------------- packed

class _Bin:
	"""A field of the picture filled from its foot up: the line of what is filled kept as steps"""
	def __init__(self, x, y, wide, high):
		self.x, self.y, self.wide, self.high = x, y, wide, high
		self.steps = [(0, 0, wide)]

	def best(self, wide, high):
		found = None
		for i, (x, _, _) in enumerate(self.steps):
			if x + wide > self.wide:
				break
			top = 0
			waste = 0
			for sx, sy, sw in self.steps[i:]:
				if sx >= x + wide:
					break
				top = max(top, sy)
			for sx, sy, sw in self.steps[i:]:
				if sx >= x + wide:
					break
				waste += (top - sy) * (min(sx + sw, x + wide) - sx)
			if top + high > self.high:
				continue
			score = (top + high) * 1.0 + waste / wide * 2
			if found is None or score < found[0]:
				found = score, x, top
		return found

	def put(self, x, top, wide, high):
		out = []
		for sx, sy, sw in self.steps:
			if sx + sw <= x or sx >= x + wide:
				out.append((sx, sy, sw))
				continue
			if sx < x:
				out.append((sx, sy, x - sx))
			if sx + sw > x + wide:
				out.append((x + wide, sy, sx + sw - x - wide))
		out.append((x, top + high, wide))
		out.sort()
		merged = [out[0]]
		for sx, sy, sw in out[1:]:
			if merged[-1][1] == sy:
				merged[-1] = (merged[-1][0], sy, merged[-1][2] + sw)
			else:
				merged.append((sx, sy, sw))
		self.steps = merged


def _packed(islands, fields, dense):
	bins = [_Bin(*field) for field in fields]
	places = {}
	sized = []
	for i, island in enumerate(islands):
		wide, high = (max(2, math.ceil(side * dense * island.fine)) + 2 * GUTTER for side in island.size)
		sized.append((i, wide, high))
	sized.sort(key=lambda entry: (-max(entry[1], entry[2]), -min(entry[1], entry[2])))
	for i, wide, high in sized:
		best = None
		for bin_ in bins:
			for turned, w, h in ((False, wide, high), (True, high, wide)):
				found = bin_.best(w, h)
				if found and (best is None or found[0] / bin_.high < best[0]):
					best = found[0] / bin_.high, bin_, found[1], found[2], w, h, turned
			if best and bin_ is best[1] and len(bins) > 1 and max(wide, high) < 40:
				break
		if best is None:
			return None
		_, bin_, x, y, w, h, turned = best
		bin_.put(x, y, w, h)
		places[i] = (bin_.x + x + GUTTER, bin_.y + y + GUTTER, turned)
	return places


def pack(islands, fields, size, most):
	"""Every island a place in the fields (shares of the picture), as big as they can all be: texels a metre, and at most `most`"""
	fields = [(round(x * size), round(y * size), round(w * size), round(h * size)) for x, y, w, h in fields]
	area = sum(np.prod(island.size) * island.fine ** 2 for island in islands)
	room = sum(w * h for _, _, w, h in fields)
	high = min(most, math.sqrt(room / max(area, 1e-9)))
	low = 0.0
	best = None
	dense = high
	for _ in range(9):
		places = _packed(islands, fields, dense)
		if places is None:
			high = dense
		else:
			best, low = places, dense
			if dense >= most:
				break
		dense = (low + high) / 2 if low else dense * 0.8
	assert best, 'the parts do not fit the picture'
	return best, low


# ---------------------------------------------------------------- what each texel is

class Raster:
	"""Which triangle each texel of the picture is on, and where on it"""
	def __init__(self, size, corners):
		"""`corners`: (triangles, 3, 2), in texels, rows from the top"""
		self.size = size
		self.which = np.full((size, size), -1, 'i4')
		self.share = np.zeros((size, size, 3), 'f4')
		depth = np.full((size, size), -9.0, 'f4')
		a, b, c = corners[:, 0], corners[:, 1], corners[:, 2]
		twice = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
		low = np.maximum(np.floor(corners.min(1) - 1.5).astype(int), 0)
		high = np.minimum(np.ceil(corners.max(1) + 1.5).astype(int), size)
		longest = np.max(np.linalg.norm(corners - np.roll(corners, 1, 1), axis=2), axis=1)
		for t in np.nonzero(np.abs(twice) > 1e-7)[0]:
			(x0, y0), (x1, y1) = low[t], high[t]
			x = np.arange(x0, x1) + 0.5
			y = (np.arange(y0, y1) + 0.5)[:, None]
			ax, ay = a[t]
			bx, by = b[t]
			cx, cy = c[t]
			w1 = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / twice[t]
			w2 = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / twice[t]
			w0 = 1 - w1 - w2
			inside = np.minimum(np.minimum(w0, w1), w2)
			# (a texel and a half past its edges too, where nobody else is: so no gap shows between two)
			reach = 1.5 * longest[t] / abs(twice[t])
			spot = np.s_[y0:y1, x0:x1]
			near = np.minimum(inside, 0) / max(reach, 1e-9)
			take = (near > -1) & (near > depth[spot])
			if not take.any():
				continue
			depth[spot] = np.where(take, near, depth[spot])
			self.which[spot] = np.where(take, t, self.which[spot])
			self.share[spot] = np.where(take[..., None], np.stack([w0, w1, w2], -1), self.share[spot])
		self.rows, self.columns = np.nonzero(self.which >= 0)
		self.triangle = self.which[self.rows, self.columns]
		share = np.clip(self.share[self.rows, self.columns], 0, 1)
		self.share = share / share.sum(1, keepdims=True)

	def spread(self, values):
		"""Values of the triangles' corners (triangles, 3, …), as each texel has them"""
		return np.einsum('ij,ij...->i...', self.share, values[self.triangle]).astype('f4')

	def drawn(self, values, empty=0.0):
		"""Values of the texels as a picture"""
		out = np.full((self.size, self.size) + values.shape[1:], empty, 'f4')
		out[self.rows, self.columns] = values
		return out


def grown(picture, known):
	"""What is empty filled from what is beside it, near and far, so a picture made smaller has nothing of the empty in it"""
	levels = [(picture * known[..., None], known.astype('f4'))]
	while min(levels[-1][1].shape) > 1:
		colour, weight = levels[-1]
		h, w = weight.shape
		halved = lambda a: a.reshape(h // 2, 2, w // 2, 2, *a.shape[2:]).sum((1, 3))
		c, k = halved(colour), halved(weight)
		on = np.maximum(k, 1e-6)
		levels.append((c / on[..., None] * (k > 0)[..., None], (k > 0).astype('f4')))
	out = levels[-1][0]
	for colour, weight in levels[-2::-1]:
		wide = out.repeat(2, 0).repeat(2, 1)
		out = np.where(weight[..., None] > 0, colour, wide)
	return out


# ---------------------------------------------------------------- what the sky sees

def hidden(points, faces, still):
	"""Which faces can be seen from nowhere: inside another part, or against the ground. `still`: which do not move (what moves hides nothing)"""
	tree = BVHTree.FromPolygons(points.tolist(), [face for face, stays in zip(faces, still) if stays])
	ways = []
	for i in range(28):
		z = 1 - (i + 0.5) / 28
		around = math.sqrt(1 - z * z)
		ways.append((around * math.cos(i * 2.39996), around * math.sin(i * 2.39996), z))
	ways = np.array(ways)
	out = np.zeros(len(faces), bool)
	for f, face in enumerate(faces):
		corners = points[list(face)]
		way = np.cross(corners[1] - corners[0], corners[2] - corners[0])
		if len(face) > 3:
			way = way + np.cross(corners[2] - corners[0], corners[3] - corners[0])
		way = unit(way)
		side = unit(np.cross(way, (0, 0, 1) if abs(way[2]) < 0.9 else (1, 0, 0)))
		across = np.cross(way, side)
		rays = ways[:, :1] * side + ways[:, 1:2] * across + ways[:, 2:] * way
		middle = corners.mean(0)
		starts = [middle] + [corner + (middle - corner) * 0.08 for corner in corners]
		out[f] = not any(_escapes(tree, start + way * 0.003, rays) for start in starts)
	return out


def _escapes(tree, start, rays):
	if start[2] < -0.02:
		return False
	for ray in rays:
		if ray[2] < 0 and -start[2] / ray[2] < 6:
			# (to the ground: seen, if that place of the ground is not under the building; what looks straight down is not looked at)
			if ray[2] < -0.85:
				continue
		if tree.ray_cast(Vector(start), Vector(ray), 40)[0] is None:
			return True
	return False


def baked(target, size, tall):
	"""Of every texel: how much sky it sees, how deep in a corner it is, how near an edge that stands out (each 0 to 1)"""
	scene = bpy.context.scene
	scene.render.engine = 'CYCLES'
	scene.cycles.samples = 40
	scene.cycles.use_denoising = False
	scene.cycles.device = 'CPU'
	# (several of these run at once, and others work on the machine)
	scene.render.threads_mode = 'FIXED'
	scene.render.threads = 4
	paint = bpy.data.materials.new('bake')
	paint.use_nodes = True
	nodes, links = paint.node_tree.nodes, paint.node_tree.links
	nodes.clear()
	out = nodes.new('ShaderNodeOutputMaterial')
	emission = nodes.new('ShaderNodeEmission')
	joined = nodes.new('ShaderNodeCombineColor')
	links.new(joined.outputs[0], emission.inputs['Color'])
	links.new(emission.outputs[0], out.inputs['Surface'])
	for i, (reach, inside) in enumerate(((max(1.0, tall * 0.3), False), (0.13, False), (0.05, True))):
		seen = nodes.new('ShaderNodeAmbientOcclusion')
		seen.samples = 1
		seen.inside = inside
		seen.only_local = inside
		seen.inputs['Distance'].default_value = reach
		links.new(seen.outputs['AO'], joined.inputs[i])
	image = bpy.data.images.new('bake', size, size, alpha=False, float_buffer=True)
	image.colorspace_settings.name = 'Non-Color'
	onto = nodes.new('ShaderNodeTexImage')
	onto.image = image
	nodes.active = onto
	target.data.materials.clear()
	target.data.materials.append(paint)
	for thing in bpy.context.selected_objects:
		thing.select_set(False)
	target.select_set(True)
	bpy.context.view_layer.objects.active = target
	bpy.ops.object.bake(type='EMIT', margin=3, use_clear=True)
	pixels = np.empty(size * size * 4, 'f4')
	image.pixels.foreach_get(pixels)
	bpy.data.images.remove(image)
	seen = pixels.reshape(size, size, 4)[::-1, :, :3]
	return seen[..., 0], 1 - seen[..., 1], 1 - seen[..., 2]


# ---------------------------------------------------------------- painted

def paint(pieces, raster, corners, seen, tall, texel):
	"""
	The picture, what shines in it and its relief. `corners`: of each triangle's corners `at`, `out`, `own` (triangles, 3, 3), `part`, `piece` a triangle,
	and the ways its picture's right and down run on it (`right`, `down`)
	"""
	size = raster.size
	at, out, own = (raster.spread(corners[name]) for name in ('at', 'out', 'own'))
	out = unit(out)
	part, piece = corners['part'][raster.triangle], corners['piece'][raster.triangle]
	share = seen[0].shape[0] / size
	rows, columns = (raster.rows * share).astype(int), (raster.columns * share).astype(int)
	sky, hollow, edge = (softened[rows, columns] for softened in (blur(seen[0], 1.5), blur(seen[1], 1.0), blur(seen[2], 0.7)))
	hollow = np.clip(hollow * 1.5 - 0.15, 0, 1)
	edge = np.clip((edge - 0.18) * 2.4, 0, 1)
	many = len(at)
	colour, glow = np.zeros((many, 3), 'f4'), np.zeros((many, 3), 'f4')
	high, metal, crisp = np.zeros(many, 'f4'), np.zeros(many, 'f4'), np.zeros(many, 'f4')
	groups = {}
	for i, entry in enumerate(pieces):
		groups.setdefault(id(entry.stuff), (entry.stuff, []))[1].append(i)
	for made, members in groups.values():
		here = np.nonzero(np.isin(piece, members))[0]
		if not len(here):
			continue
		texels = Texels(at=at[here], out=out[here], own=own[here], part=part[here], sky=sky[here], hollow=hollow[here], edge=edge[here], texel=texel[here],
			tall=tall)
		made(texels)
		colour[here], glow[here], high[here], metal[here], crisp[here] = texels.colour, texels.glow, texels.high, texels.metal, texels.crisp
	# ---- the relief: how steep what stands up is, along the picture's right and down
	heights = raster.drawn(high)
	who = raster.drawn(corners['island'][raster.triangle].astype('f4'), -1.0)
	steep = []
	for axis in (1, 0):
		ahead, behind = np.roll(heights, -1, axis), np.roll(heights, 1, axis)
		has_ahead, has_behind = np.roll(who, -1, axis) == who, np.roll(who, 1, axis) == who
		rise = np.where(has_ahead, ahead - heights, 0) + np.where(has_behind, heights - behind, 0)
		rise = rise / np.maximum(has_ahead.astype('f4') + has_behind, 1)
		steep.append(np.clip(rise[raster.rows, raster.columns] / texel, -1.6, 1.6))
	relief = unit(np.stack([-steep[0], -steep[1], np.ones(many, 'f4')], -1))
	slope = unit(out - steep[0][:, None] * corners['right'][raster.triangle] - steep[1][:, None] * corners['down'][raster.triangle]).astype('f4')
	lit = light(colour, out, at, sky, hollow, edge, metal, slope, tall)
	shines = glow.max(1)
	lit = mix(lit, np.maximum(colour, lit), np.clip(shines, 0, 1)[:, None])
	known = who >= 0
	painted = grown(raster.drawn(lit), known)
	soft = brushed(painted, 2)
	keep = raster.drawn(np.clip(crisp + shines, 0, 1))[..., None]
	painted = mix(soft, painted, keep * 0.8 + 0.1)
	painted = np.clip(painted + (painted - blur(painted, 2.0)) * 0.55, 0, 1)
	painted = grown(painted, known)
	relief = grown(raster.drawn(relief), known) * 0.5 + 0.5
	return painted, relief, raster.drawn(glow), known


def halved(picture):
	h, w = picture.shape[:2]
	return picture.reshape(h // 2, 2, w // 2, 2, *picture.shape[2:]).mean((1, 3))


def evened(picture, known):
	"""
	The owner's cells all of one lightness: the client lights each against its own mean, so an island over two cells would show the line between.
	What no part covers makes up for it
	"""
	size = picture.shape[0]
	wide, top = size // 8, size * 3 // 4
	light_ = np.array((0.3, 0.59, 0.11), 'f4')
	cells = [np.s_[top:, c * wide:(c + 1) * wide] for c in range(TEAM_CELLS)]
	covered = known[top:, :TEAM_CELLS * wide]
	if not covered.any():
		return picture
	aim = float((picture[top:, :TEAM_CELLS * wide][covered] @ light_).mean())
	ends = []
	for cell in cells:
		total = float((picture[cell][known[cell]] @ light_).sum())
		many = known[cell].size
		ends.append((total / many, (total + (~known[cell]).sum()) / many))
	aim = min(max(aim, max(end[0] for end in ends)), min(end[1] for end in ends))
	for cell in cells:
		free = ~known[cell]
		if free.any():
			total = float((picture[cell][known[cell]] @ light_).sum())
			picture[cell][free] = np.clip((aim * free.size - total) / free.sum(), 0, 1)
	return picture


def saved(picture, path, quality=90):
	"""As a WebP; its bytes"""
	size = picture.shape[0]
	scene = bpy.context.scene
	scene.render.image_settings.file_format = 'WEBP'
	scene.render.image_settings.color_mode = 'RGB'
	scene.render.image_settings.quality = quality
	scene.view_settings.view_transform = 'Raw'
	image = bpy.data.images.new('picture', size, size, alpha=False)
	image.colorspace_settings.name = 'Non-Color'
	pixels = np.concatenate([np.clip(picture[::-1], 0, 1), np.ones((size, size, 1), 'f4')], 2)
	image.pixels.foreach_set(pixels.reshape(-1).astype('f4'))
	image.update()
	image.filepath_raw = path
	image.file_format = 'WEBP'
	image.save(quality=quality)
	bpy.data.images.remove(image)
	with open(path, 'rb') as file:
		return file.read()
