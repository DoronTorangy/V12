"""
What the wilds are made with: leaves cut out of a picture, limbs in bark, moss and snow, blades. A model is coloured by its
materials (`leaves`, `bark`, `snow`...): the pictures (`paint.py`) are near white and multiplied by them, and what has no picture
carries only light and dark in its vertices, so a material given another colour is shaded as it was. Metres, Z up here and Y up in
the file, standing on the origin.

The numbers of a colour are kept as they are written (sRGB): the client lights them in that space.
"""
import bpy, bmesh, json, math, os, random, struct
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau

# what each material is coloured, unless a model says otherwise: change one here, or in a game by the material's name
PALETTE = {
	'leaves': '#4f9a3a', 'bark': '#80593c', 'wood': '#d9ac6e', 'snow': '#f4f9ff', 'stone': '#7f8187', 'moss': '#557a30',
	'grass': '#93cf4b', 'petals': '#f2f0ff', 'heart': '#f5c13a', 'cap': '#cf3f30', 'stem': '#efe2c8', 'spots': '#fff6e6', 'berries': '#d5303e', 'reed': '#7a4a2a',
}

# the picture each material is painted with, where its part says how it lies on it (`uv`); cut out of it or not
PICTURES = {'leaves': 'leaves', 'bark': 'bark', 'snow': 'snow'}
CUT = ('leaves', 'snow')
HERE = os.path.dirname(os.path.abspath(__file__))

def rgb(code):
	return tuple(int(code[i:i + 2], 16) / 255 for i in (1, 3, 5))

class Model:
	"""Its parts by material, each a mesh as numbers; `done` shades them all by what is over them"""
	# how lightly models are made now: 0 whole, 1 and 2 for seen from further (`build.py`): the same tree each time, of fewer triangles
	level = 0

	def __init__(self, name, seed=0, pictures=None, **colours):
		self.name, self.colours, self.parts, self.r = name, colours, {}, random.Random(f'{name}{seed}')
		self.pictures = {**PICTURES, **(pictures or {})}

	def add(self, material, points, faces, shade=1.0, hue=None, two_sided=False, normals=None, light=1.0, uv=None):
		"""Faces of three. `shade` a number or one a point; `hue` what the point's colour is multiplied by; `light` how much of what is over it darkens it"""
		points = np.asarray(points, float).reshape(-1, 3)
		n = len(points)
		faces = np.asarray(faces, int).reshape(-1, 3)
		if normals is None:
			normals = smooth(points, faces)
		self.parts.setdefault(material, []).append(dict(points=points, faces=faces, normals=normals, shade=np.broadcast_to(np.asarray(shade, float), n).copy(),
			hue=np.broadcast_to(np.asarray((1, 1, 1) if hue is None else hue, float), (n, 3)).copy(), light=np.full(n, float(light)), two=two_sided, painted=uv is not None,
			uv=np.zeros((n, 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2)))

	def done(self, reach=0.9, dark=0.8, rise=0.16, rays=28):
		"""Everything joined by material, darkened where it is covered (`reach` metres off counts, `dark` the darkest) and lighter to the top (`rise`)"""
		out, all_points, all_faces, at = {}, [], [], 0
		for material, parts in self.parts.items():
			offsets = np.cumsum([0] + [len(p['points']) for p in parts])
			out[material] = {key: np.concatenate([p[key] for p in parts]) for key in ('points', 'normals', 'shade', 'hue', 'light', 'uv')}
			out[material]['faces'] = np.concatenate([p['faces'] + o for p, o in zip(parts, offsets)])
			out[material]['two'] = any(p['two'] for p in parts)
			out[material]['picture'] = self.pictures.get(material) if any(p['painted'] for p in parts) else None
			all_points.append(out[material]['points']); all_faces.append(out[material]['faces'] + at); at += offsets[-1]
		points, faces = np.concatenate(all_points), np.concatenate(all_faces)
		tree = BVHTree.FromPolygons([tuple(p) for p in points], [tuple(int(i) for i in f) for f in faces])
		top = max(points[:, 2].max(), 0.01)
		sphere = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - z * z), math.sin(i * 2.39996) * math.sqrt(1 - z * z), z)) for i in range(rays) for z in [1 - 2 * (i + 0.5) / rays]]
		for part in out.values():
			cover = np.zeros(len(part['points']))
			for i, (p, n) in enumerate(zip(part['points'], part['normals'])):
				n = Vector(n); start = Vector(p) + n * 0.02; got = weight = 0.0
				for d in sphere:
					facing = d.dot(n)
					if facing <= 0.05: continue
					# the sky counts for more than what is beside
					w = facing * (1.4 if d.z > 0 else 0.6)
					weight += w
					hit = tree.ray_cast(start, d, reach)
					if hit[0] is not None: got += w * (1 - hit[3] / reach) ** 0.5
					elif d.z < 0 and start.z + d.z * reach < 0: got += w * 0.45
				cover[i] = got / max(weight, 1e-6)
			lit = 1 - np.clip(cover * 1.25, 0, 1) * dark * part['light']
			part['shade'] = np.clip(part['shade'] * lit * (1 - rise + rise * 1.5 * np.clip(part['points'][:, 2] / top, 0, 1)), 0.05, 1)
		self.meshes = out
		return self

	@property
	def triangles(self):
		return sum(len(m['faces']) for m in self.meshes.values())

	def colour(self, material):
		return rgb(self.colours.get(material, PALETTE[material]))

	def tones(self, material):
		"""A point's light and dark as a colour: what is dark is a little bluer, what is bright as the material is"""
		part = self.meshes[material]
		s = part['shade'][:, None]
		return np.clip(np.power(s, [1.07, 1.0, 0.94]) * part['hue'], 0, 1)

	def show(self, collection, at=(0, 0, 0)):
		"""As an object of Blender's, to look at and to work on by hand"""
		points, faces, tones, normals, slots, mesh, base = [], [], [], [], [], bpy.data.meshes.new(self.name), 0
		for slot, (material, part) in enumerate(self.meshes.items()):
			points += [tuple(p) for p in part['points']]
			faces += [tuple(int(i) + base for i in f) for f in part['faces']]
			slots += [slot] * len(part['faces'])
			normals += [tuple(n) for n in part['normals']]
			tones += [(*t, 1) for t in self.tones(material)]
			base += len(part['points'])
			mesh.materials.append(shown(material, self.colour(material), part['picture']))
		mesh.from_pydata(points, [], faces)
		mesh.polygons.foreach_set('material_index', slots)
		places = np.concatenate([part['uv'] for part in self.meshes.values()])[np.array(faces).reshape(-1)]
		mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', np.stack([places[:, 0], 1 - places[:, 1]], 1).astype('f4').reshape(-1))
		mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', [c for t in tones for c in t])
		mesh.normals_split_custom_set_from_vertices(normals)
		thing = bpy.data.objects.new(self.name, mesh)
		thing.location = at
		collection.objects.link(thing)
		return thing

	def sways(self, name):
		"""How the map's wind moves it (`extras.sway`): leaves and the snow on them, the more the higher; what has no picture stands still"""
		if name not in CUT or not self.meshes[name]['picture']: return {}
		high = max(float(part['points'][:, 2].max()) for part in self.meshes.values())
		return {'extras': {'sway': {'much': round(0.05 + 0.035 * high, 3), 'from': round(0.15 * high, 3), 'to': round(high, 3)}}}

	def write(self, folder):
		"""
		The GLB: a mesh a material, places in floats, normals and tones in bytes. What is painted has its picture and where it lies on
		it instead of tones. A lighter level (`<name>.lod<n>.glb`) has no pictures: it is drawn with its whole model's
		"""
		level = Model.level
		blob, views, accessors, primitives, materials, images = bytearray(), [], [], [], [], []
		def picture(name):
			if name not in images:
				while len(blob) % 4: blob.append(0)
				with open(os.path.join(HERE, 'pictures', name + '.webp'), 'rb') as file: data = file.read()
				views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)})
				blob.extend(data); images.append(name); pictured.append(len(views) - 1)
			return images.index(name)
		pictured = []
		def put(array, kind, component, target, normalized=False, **more):
			while len(blob) % 4: blob.append(0)
			stride = {} if target == 34963 else {'byteStride': array.itemsize * array.shape[1]}
			views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': array.nbytes, 'target': target, **stride})
			blob.extend(array.tobytes())
			accessors.append({'bufferView': len(views) - 1, 'componentType': component, 'count': len(array) if array.ndim > 1 else array.size, 'type': kind, **({'normalized': True} if normalized else {}), **more})
			return len(accessors) - 1
		for name, part in self.meshes.items():
			turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
			p = turn(part['points']).astype('<f4')
			n = np.zeros((len(p), 4), 'i1'); n[:, :3] = np.round(turn(part['normals']) * 127)
			c = np.full((len(p), 4), 255, 'u1'); c[:, :3] = np.round(self.tones(name) * 255)
			faces = part['faces'].astype('<u2' if len(p) < 65536 else '<u4').reshape(-1)
			attributes = {'POSITION': put(p, 'VEC3', 5126, 34962, min=p.min(0).tolist(), max=p.max(0).tolist()),
				'NORMAL': put(n, 'VEC3', 5120, 34962, True)}
			if part['picture']: attributes['TEXCOORD_0'] = put(part['uv'].astype('<f4'), 'VEC2', 5126, 34962)
			else: attributes['COLOR_0'] = put(c, 'VEC4', 5121, 34962, True)
			painted = {'baseColorTexture': {'index': picture(part['picture'])}} if part['picture'] and not level else {}
			cut = {'alphaMode': 'MASK', 'alphaCutoff': 0.4} if part['picture'] and name in CUT else {}
			materials.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [*(round(v, 4) for v in self.colour(name)), 1], 'metallicFactor': 0, 'roughnessFactor': 0.9, **painted}, **cut, **({'doubleSided': True} if part['two'] else {}), **self.sways(name)})
			primitives.append({'attributes': attributes, 'indices': put(faces, 'SCALAR', 5123 if faces.itemsize == 2 else 5125, 34963), 'material': len(materials) - 1})
		while len(blob) % 4: blob.append(0)
		wants = ['KHR_mesh_quantization'] + (['EXT_texture_webp'] if images else [])
		drawn = {'images': [{'name': name, 'mimeType': 'image/webp', 'bufferView': view} for name, view in zip(images, pictured)], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
			'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(len(images))]} if images else {}
		about = {'version': '2.0', 'generator': 'V12 packages/assets/art', **({'extras': {'lod': {'ratio': (1, 0.4, 0.15)[level]}}} if level else {})}
		said = json.dumps({'asset': about, 'extensionsUsed': wants, 'extensionsRequired': wants, **drawn,
			'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': self.name}], 'meshes': [{'name': self.name, 'primitives': primitives}], 'materials': materials,
			'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}, separators=(',', ':')).encode()
		said += b' ' * (-len(said) % 4)
		path = os.path.join(folder, self.name + (f'.lod{level}' if level else '') + '.glb')
		with open(path, 'wb') as file:
			file.write(struct.pack('<4sII', b'glTF', 2, 28 + len(said) + len(blob)) + struct.pack('<I4s', len(said), b'JSON') + said + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
		return os.path.getsize(path)

def smooth(points, faces, power=1.0):
	"""A normal a point, each face's by its size (`power` 2: the big faces win, so a chipped edge is round and its faces flat)"""
	a, b, c = points[faces[:, 0]], points[faces[:, 1]], points[faces[:, 2]]
	cross = np.cross(b - a, c - a)
	size = np.linalg.norm(cross, axis=1, keepdims=True)
	cross = cross * np.power(np.maximum(size, 1e-12), power - 1)
	normals = np.zeros_like(points)
	for k in range(3): np.add.at(normals, faces[:, k], cross)
	return normals / np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)

def shown(name, colour, picture=None):
	"""The material as Blender shows it: the tone times the colour, both as they are written, made linear"""
	key = f'{name} {picture or ""} {"%02x%02x%02x" % tuple(round(c * 255) for c in colour)}'
	made = bpy.data.materials.get(key)
	if made: return made
	made = bpy.data.materials.new(key)
	made.use_nodes = True
	made.diffuse_color = (*colour, 1)
	tree = made.node_tree
	nodes, link = tree.nodes, tree.links.new
	tone, times, gamma, base = nodes.new('ShaderNodeVertexColor'), nodes.new('ShaderNodeVectorMath'), nodes.new('ShaderNodeGamma'), nodes['Principled BSDF']
	tone.layer_name, times.operation, gamma.inputs[1].default_value = 'Color', 'MULTIPLY', 2.2
	times.inputs[1].default_value = colour
	if picture:
		image = nodes.new('ShaderNodeTexImage')
		image.image = bpy.data.images.load(os.path.join(HERE, 'pictures', picture + '.webp'), check_existing=True)
		image.image.colorspace_settings.name = 'Non-Color'
		link(image.outputs[0], times.inputs[0])
		if name in CUT:
			more = nodes.new('ShaderNodeMath'); more.operation = 'GREATER_THAN'; more.inputs[1].default_value = 0.4
			link(image.outputs[1], more.inputs[0]); link(more.outputs[0], base.inputs['Alpha'])
	else: link(tone.outputs[0], times.inputs[0])
	link(times.outputs[0], gamma.inputs[0]); link(gamma.outputs[0], base.inputs['Base Color'])
	base.inputs['Roughness'].default_value = 0.85
	base.inputs['Specular IOR Level'].default_value = 0.15
	return made

# ------------------------------------------------------------------ leaves

def frame(yaw, pitch, roll=0.0):
	"""Outward, sideways and up of what grows at `yaw`, raised by `pitch`"""
	out = np.array((math.cos(yaw) * math.cos(pitch), math.sin(yaw) * math.cos(pitch), math.sin(pitch)))
	side = np.array((-math.sin(yaw), math.cos(yaw), 0.0))
	up = np.cross(out, side)
	return out, side * math.cos(roll) + up * math.sin(roll), up * math.cos(roll) - side * math.sin(roll)

def unit(v):
	return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

def card(m, grid, across, tile, soft, material='leaves'):
	"""
	A piece of a picture bent over a grid of points (rows of `across`), `tile` its corner and size on the picture. Lit half as it
	lies and half as `soft` says (the way out of the crown), so many of them are one round thing
	"""
	grid = np.asarray(grid, float)
	rows = len(grid) // across
	u0, v0, wide, high = tile
	uv = [(u0 + wide * j / (rows - 1), v0 + high * i / (across - 1)) for j in range(rows) for i in range(across)]
	faces = [f for j in range(rows - 1) for i in range(across - 1) for f in ((j * across + i, (j + 1) * across + i, (j + 1) * across + i + 1), (j * across + i, (j + 1) * across + i + 1, j * across + i + 1))]
	normals = smooth(grid, np.array(faces))
	soft = np.broadcast_to(np.asarray(soft, float), grid.shape)
	if (normals * soft).sum() < 0:
		faces, normals = [(a, c, b) for a, b, c in faces], -normals
	m.add(material, grid, faces, normals=unit(normals * 0.45 + unit(soft) * 0.75), uv=uv, two_sided=True)

# where the pictures' pieces are: a corner and a size, from the top left
LIGHT_A, LIGHT_B, SHADE, FULL = (0, 0, 0.5, 0.5), (0.5, 0, 0.5, 0.5), (0, 0.5, 0.5, 0.5), (0.52, 0.52, 0.46, 0.46)
BOUGH, BOUGH_SHADE = (0.0, 0.0, 1.0, 0.5), (0.0, 0.5, 1.0, 0.5)

def bunch(m, at, way, size, tile=LIGHT_A, roll=0.0, dome=0.22, soft=None):
	"""A bunch of leaves facing `way`, hanging, bent back at its edges"""
	at, way = np.asarray(at, float), unit(np.asarray(way, float))
	side = np.cross((0, 0, 1), way)
	side = np.array((1.0, 0, 0)) if np.linalg.norm(side) < 0.05 else unit(side)
	down = np.cross(side, way)
	side, down = side * math.cos(roll) + down * math.sin(roll), down * math.cos(roll) - side * math.sin(roll)
	n = 2 if Model.level else 3
	grid = [at + side * x * size / 2 + down * y * size / 2 + way * size * dome * (0.5 - (x * x + y * y) * (0.3 if n == 2 else 0.6)) for x in np.linspace(-1, 1, n) for y in np.linspace(-1, 1, n)]
	card(m, grid, n, tile, way if soft is None else soft)

# ------------------------------------------------------------------ limbs

def limb(m, path, radii, sides=7, material='bark', lobes=0.0, count=3, flare=0.0, shade=1.0, point=True, twist=0.0, rough=0.06, start=False):
	"""A trunk or a branch: rings along a path, its bark in ridges, ending in a point unless told; `flare` spreads its foot in `count` roots"""
	# (chance of its own: a level of fewer sides is the same tree)
	r, path = random.Random(m.r.random()), [Vector(p) for p in path]
	n, points, shades, faces, uv = len(path), [], [], [], []
	if Model.level: sides = max(3, round(sides * (1, 0.7, 0.5)[Model.level]))
	side, far = None, 0.0
	# its bark goes round a whole number of times, a picture of it half a metre across and one high
	round_ = max(1, round(TAU * max(radii) / 0.6)) if material == 'bark' else 1
	phase = 0.0 if flare else r.uniform(0, TAU)
	# a thick one's bark is in ridges, dark between them
	groove = 0.045 if sides >= 9 else 0.0
	grain = [r.uniform(0.86, 1.0) * (0.7 if groove and j % 2 else 1.0) if groove else r.uniform(0.74, 1.0) for j in range(sides)]
	for i, (p, radius) in enumerate(zip(path, radii)):
		along = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
		side = (Vector((1, 0, 0)) if abs(along.x) < 0.8 else Vector((0, 1, 0))) if side is None else side
		side = (side - along * side.dot(along)).normalized()
		other = along.cross(side)
		if i: far += (p - path[i - 1]).length
		if point and i == n - 1:
			points.append(tuple(p)); shades.append(0.95); uv.append((round_ / 2, far / 1.1))
			break
		foot = flare * (1.0, 0.42, 0.14, 0.03)[i] if i < 4 else 0.0
		first = len(points)
		for j in range(sides):
			angle = TAU * j / sides + twist * i
			size = radius * (1 + lobes * math.cos(count * angle + phase) + foot * (0.35 + 0.95 * max(0.0, math.cos(count * angle + phase))) + (-groove if j % 2 else groove) + r.uniform(-rough, rough))
			q = p + (side * math.cos(angle) + other * math.sin(angle)) * size
			if foot > 0 and i == 0: q.z = min(q.z, 0.0) - 0.06
			points.append(tuple(q)); shades.append(grain[j] * r.uniform(0.9, 1.04)); uv.append((round_ * j / sides, far / 1.1))
		# (its seam twice: where the picture ends and where it starts)
		points.append(points[first]); shades.append(shades[first]); uv.append((round_, far / 1.1))
	rings, around = n - 1 if point else n, sides + 1
	for i in range(rings - 1):
		for j in range(sides):
			a, b = i * around + j, i * around + j + 1
			faces += [(a, b, b + around), (a, b + around, a + around)]
	if point:
		faces += [((rings - 1) * around + j, (rings - 1) * around + j + 1, len(points) - 1) for j in range(sides)]
	points, faces = np.array(points), np.array(faces)
	normals = smooth(points, faces)
	for i in range(rings):
		a, b = i * around, i * around + sides
		normals[a] = normals[b] = unit(normals[a] + normals[b])
	m.add(material, points, faces, np.clip(np.array(shades) * shade, 0, 1), normals=normals, uv=uv if material == 'bark' else None)
	return points

def wander(r, start, way, long, steps, bend=0.2, lift=0.0):
	"""A path that grows from `start` along `way`, turning a little at each step, up (`lift`) or down"""
	p, d, path = Vector(start), Vector(way).normalized(), [Vector(start)]
	for _ in range(steps):
		d = (d + Vector((r.uniform(-bend, bend), r.uniform(-bend, bend), r.uniform(-bend, bend) * 0.6 + lift))).normalized()
		p = p + d * (long / steps)
		path.append(p.copy())
	return path

def along(path, t):
	at = t * (len(path) - 1)
	i = min(int(at), len(path) - 2)
	return path[i].lerp(path[i + 1], at - i)

# ------------------------------------------------------------------ what lies on it

def drape(m, over, at, radius, thick=0.07, material='moss', around=12, uneven=0.3, shade=1.0, light=0.6, stretch=(1, 1), steep=0.35):
	"""A patch of moss or snow lying on what is there (`over`: parts of points and faces), thick in its middle, its edge tucked in"""
	r = m.r
	tree = BVHTree.FromPolygons([tuple(p) for p in over[0]], [tuple(int(i) for i in f) for f in over[1]])
	def drop(x, y):
		hit = tree.ray_cast(Vector((x, y, 50)), Vector((0, 0, -1)))
		return hit if hit[0] is not None else None
	middle = drop(at[0], at[1])
	if middle is None: return
	edge = [radius * r.uniform(1 - uneven, 1 + uneven * 0.5) for _ in range(around)]
	ways = [(math.cos(TAU * j / around) * stretch[0], math.sin(TAU * j / around) * stretch[1]) for j in range(around)]
	for j, (dx, dy) in enumerate(ways):
		# as far as what is under it goes on without falling away
		last = middle[0].z
		for i in range(1, 13):
			far = edge[j] * i / 12
			hit = drop(at[0] + dx * far, at[1] + dy * far)
			if not hit or hit[1].z < steep or abs(hit[0].z - last) > edge[j] / 12 * 1.9 + 0.01:
				edge[j] = edge[j] * (i - 0.6) / 12
				break
			last = hit[0].z
	edge = [max(min(edge[j], (edge[j - 1] + edge[(j + 1) % around]) * 0.62 + radius * 0.08), radius * 0.1) for j in range(around)]
	points, shades = [(at[0], at[1], middle[0].z + thick)], [1.0]
	for step, puff, tone in ((0.4, 0.95, 1.0), (0.75, 0.7, 0.98), (0.97, 0.25, 0.9), (1.03, -0.4, 0.72)):
		for j, (dx, dy) in enumerate(ways):
			x, y = at[0] + dx * edge[j] * step, at[1] + dy * edge[j] * step
			hit = drop(x, y)
			z = hit[0].z if hit and abs(hit[0].z - middle[0].z) < radius * 1.6 else middle[0].z - thick
			points.append((x, y, z + thick * puff)); shades.append(tone)
	faces = [(0, 1 + j, 1 + (j + 1) % around) for j in range(around)]
	for row in range(3):
		for j in range(around):
			a, b = 1 + row * around + j, 1 + row * around + (j + 1) % around
			faces += [(a, a + around, b + around), (a, b + around, b)]
	m.add(material, points, faces, np.array(shades) * shade, light=light)

# ------------------------------------------------------------------ small things

def blade(m, at, yaw, long, wide, lean, curl=0.5, steps=3, material='grass', shade=1.0, hue=None, fold=0.25, deep=0.5):
	"""A blade of grass: narrow, folded along its middle, bent over to its point"""
	out, side = np.array((math.cos(yaw), math.sin(yaw), 0)), np.array((-math.sin(yaw), math.cos(yaw), 0))
	points, shades, p, angle = [], [], np.array(at, float), math.pi / 2 - lean
	for i in range(steps):
		t = i / steps
		w = wide * (1 - t ** 1.8) * (0.75 + 0.6 * min(t * 2.5, 1) * 0.4)
		crease = np.array((0, 0, 1)) * math.cos(angle) * w * fold - out * math.sin(angle) * w * fold
		points += [p - side * w / 2, p - crease, p + side * w / 2]
		shades += [deep + (1 - deep) * t] * 3
		p = p + (out * math.cos(angle) + np.array((0, 0, 1)) * math.sin(angle)) * long / steps
		angle -= curl / steps
	points.append(p); shades.append(1.0)
	faces = []
	for i in range(steps - 1):
		for k in (0, 1):
			a = i * 3 + k
			faces += [(a, a + 1, a + 4), (a, a + 4, a + 3)]
	a = (steps - 1) * 3
	faces += [(a, a + 1, a + 3), (a + 1, a + 2, a + 3)]
	points = np.array(points)
	# lit as the ground it grows on, half and half with its own side: a tuft is one soft thing
	normals = smooth(points, np.array(faces)) * 0.35 + np.array((0, 0, 1)) * 0.8
	# (its back drawn as a face of its own with the same normals: a two-sided material would light it from below, dark)
	faces += [(a, c, b) for a, b, c in faces]
	m.add(material, points, faces, np.array(shades) * shade, hue, normals=normals / np.linalg.norm(normals, axis=1, keepdims=True), light=0.5)

def ball(m, at, size, material, detail=1, shade=1.0, hue=None, lumps=0.0, light=1.0):
	mesh = bmesh.new()
	bmesh.ops.create_icosphere(mesh, subdivisions=max(1, detail - Model.level), radius=1)
	off = Vector((m.r.uniform(-50, 50), 0, 0))
	points = np.array([(v.co * (1 + lumps * noise.noise(v.co * 1.6 + off)))[:] for v in mesh.verts]) * np.asarray(size) + np.asarray(at)
	faces = [[v.index for v in f.verts] for f in mesh.faces]
	mesh.free()
	m.add(material, points, faces, shade, hue, light=light)
	return points, np.array(faces)

def turned(m, at, profile, material, sides=12, shade=1.0, lean=(0, 0), hue=None, light=1.0):
	"""What a lathe makes: a profile of (radius, height) from the bottom up; a radius of 0 is a point"""
	points, starts = [], []
	for radius, high in profile:
		starts.append(len(points))
		c = np.asarray(at) + np.array((lean[0] * high, lean[1] * high, high))
		points += [tuple(c)] if radius == 0 else [tuple(c + np.array((math.cos(TAU * j / sides) * radius, math.sin(TAU * j / sides) * radius, 0))) for j in range(sides)]
	faces = []
	for i in range(len(profile) - 1):
		a, b = starts[i], starts[i + 1]
		for j in range(sides):
			k = (j + 1) % sides
			if profile[i][0] == 0 and profile[i + 1][0] == 0: continue
			if profile[i][0] == 0: faces.append((a, b + k, b + j))
			elif profile[i + 1][0] == 0: faces.append((a + j, a + k, b))
			else: faces += [(a + j, a + k, b + k), (a + j, b + k, b + j)]
	m.add(material, points, faces, shade, hue, light=light)
