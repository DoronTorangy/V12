"""
What a night of rain, mud and blood does to a thing: its pieces are joined into one, laid out on a picture of its own, and that picture is painted
anew from what they wore, darkened where nothing gets at it, muddy from below, bloody in places, and with the cold light the wet throws back painted
on what looks up. The game's scenery has no shine of its own: this is it
"""
import math
import os
import subprocess
import tempfile

import bpy
import numpy as np

from gltf import write

MUD, MUD_LIGHT = (0.018, 0.0145, 0.012), (0.048, 0.040, 0.033)
BLOOD, BLOOD_WET = (0.014, 0.0022, 0.0022), (0.050, 0.0060, 0.0058)
SHEEN = (0.17, 0.22, 0.28)
#: The key light of the place stands in the north-east and comes from behind (`environments.duel`); but a body lies any way round: from above, mostly
LOOKS = (0.18, -0.12, 0.97)


def clear():
	bpy.ops.wm.read_factory_settings(use_empty=True)
	scene = bpy.context.scene
	scene.render.engine = 'CYCLES'
	scene.cycles.device = 'CPU'
	scene.cycles.samples = 24
	scene.cycles.use_denoising = False
	scene.world = bpy.data.worlds.new('world')


def picture_of(data, kept):
	if data in kept:
		return kept[data]
	path = tempfile.mktemp(suffix='.webp')
	open(path, 'wb').write(data)
	image = bpy.data.images.load(path)
	image.pack()
	os.remove(path)
	kept[data] = image
	return image


class Nodes:
	"""A few words for a material's nodes"""

	def __init__(self, material):
		material.use_nodes = True
		self.tree = material.node_tree
		self.tree.nodes.clear()

	def add(self, kind, inputs=None, **settings):
		node = self.tree.nodes.new(kind)
		for name, value in settings.items():
			setattr(node, name, value)
		for name, value in (inputs or {}).items():
			self.put(node.inputs[name], value)
		return node

	def put(self, socket, value):
		if hasattr(value, 'is_output'):
			self.tree.links.new(value, socket)
		elif isinstance(value, tuple) and len(value) == 3 and socket.type == 'RGBA':
			socket.default_value = (*value, 1)
		else:
			socket.default_value = value

	def sum(self, how, a, b=0.0, clamp=False):
		return self.add('ShaderNodeMath', {0: a, 1: b}, operation=how, use_clamp=clamp).outputs[0]

	def ease(self, value, low, high):
		return self.add('ShaderNodeMapRange', {'Value': value, 'From Min': low, 'From Max': high}, interpolation_type='SMOOTHSTEP').outputs['Result']

	def mix(self, share, a, b, how='MIX'):
		node = self.add('ShaderNodeMix', data_type='RGBA', blend_type=how)
		self.put(node.inputs[0], share)
		self.put(node.inputs[6], a)
		self.put(node.inputs[7], b)
		return node.outputs[2]

	def noise(self, where, scale, detail=4.0, stretch=None, seed=0.0):
		if stretch:
			where = self.add('ShaderNodeMapping', {'Vector': where, 'Scale': stretch}).outputs[0]
		return self.add('ShaderNodeTexNoise', {'Vector': where, 'Scale': scale, 'Detail': detail, 'Roughness': 0.62, 'W': seed}, noise_dimensions='4D').outputs[0]


def paint(worn, look, seed):
	"""The material a piece is painted anew with, from what it wore: a picture, or a stuff (`stuffs.py`: the nodes of a colour by the place)"""
	mud, blood, sheen, dark, grey, reach = (look[each] for each in ('mud', 'blood', 'sheen', 'dark', 'grey', 'reach'))
	material = bpy.data.materials.new('wet')
	n = Nodes(material)
	spot = n.add('ShaderNodeNewGeometry')
	at, way = spot.outputs['Position'], spot.outputs['Normal']
	was = worn(n, at, seed) if callable(worn) else n.add('ShaderNodeTexImage', {'Vector': n.add('ShaderNodeUVMap', uv_map='old').outputs[0]}, image=worn).outputs[0]
	high = n.add('ShaderNodeSeparateXYZ', {0: at}).outputs[2]
	up = n.add('ShaderNodeVectorMath', {0: way, 1: LOOKS}, operation='DOT_PRODUCT').outputs['Value']
	near = n.add('ShaderNodeAmbientOcclusion', {'Distance': 0.32}, samples=8).outputs['AO']
	broad, fine = n.noise(at, 2.4, seed=seed), n.noise(at, 13, 6, seed=seed + 3)

	colour = n.add('ShaderNodeHueSaturation', {'Saturation': 1 - grey, 'Value': 1 - dark, 'Color': was}).outputs[0]
	# mud: from the ground up, further up where the noise says so, in the folds, and spattered over the rest
	from_below = n.ease(n.sum('SUBTRACT', high, n.sum('MULTIPLY', broad, reach * 1.6)), reach * 0.18, -reach * 0.62)
	folds = n.sum('MULTIPLY', n.ease(near, 0.62, 0.22), 0.7)
	spatter = n.ease(n.sum('ADD', n.sum('MULTIPLY', fine, 0.7), n.sum('MULTIPLY', broad, 0.45)), 0.68 - 0.1 * mud, 0.76 - 0.1 * mud)
	muddy = n.sum('MULTIPLY', n.sum('MAXIMUM', n.sum('MAXIMUM', from_below, folds), spatter), mud, clamp=True)
	colour = n.mix(muddy, colour, n.mix(n.ease(fine, 0.42, 0.7), MUD, MUD_LIGHT))
	# blood: pools of it, run down, near black where it is thick
	pools = n.noise(at, 2.9, 5, seed=seed + 11)
	bloody = n.sum('MULTIPLY', n.ease(n.sum('ADD', pools, n.sum('MULTIPLY', fine, 0.16)), 0.72 - 0.17 * blood, 0.78 - 0.17 * blood), min(1, blood * 1.6), clamp=True)
	colour = n.mix(n.sum('MULTIPLY', bloody, 0.92), colour, n.mix(n.ease(fine, 0.35, 0.62), BLOOD, BLOOD_WET))
	# what no light gets at
	colour = n.mix(1.0, colour, n.add('ShaderNodeCombineColor', {0: n.ease(near, 0.02, 0.86), 1: n.ease(near, 0.02, 0.86), 2: n.ease(near, 0.0, 0.8)}).outputs[0], 'MULTIPLY')
	# the wet: a cold light on what looks up, broken into runs and drops, and hard along the edges
	edges = n.ease(spot.outputs['Pointiness'], 0.505, 0.58)
	runs = n.ease(n.noise(at, 9, 5, stretch=(1, 1, 0.35), seed=seed + 7), 0.57, 0.70)
	looks_up = n.ease(up, 0.45, 1.0)
	shine = n.sum('MULTIPLY', n.sum('MULTIPLY', looks_up, n.ease(near, 0.35, 0.8)), n.sum('ADD', n.sum('MULTIPLY', runs, 0.5), n.sum('MULTIPLY', edges, 0.55)))
	colour = n.mix(n.sum('MULTIPLY', shine, sheen, clamp=True), colour, SHEEN)
	light = n.add('ShaderNodeEmission', {'Color': colour})
	n.tree.links.new(light.outputs[0], n.add('ShaderNodeOutputMaterial').inputs[0])
	return material, n


#: How much mud, blood, cold light on the wet; how much darker and greyer than it was; how far up from the ground the mud goes
LOOK = {'mud': 1.0, 'blood': 0.5, 'sheen': 0.7, 'dark': 0.45, 'grey': 0.16, 'reach': 0.2}


def object_of(pieces, look, seed):
	"""One mesh of all the pieces, each still wearing what it wore. The files are Y up; here Z is"""
	kept, materials, corners, normals, faces, uvs, of = {}, [], [], [], [], [], []
	start = 0
	for piece in pieces:
		image = piece.picture if callable(piece.picture) else picture_of(piece.picture, kept)
		if image not in [each[0] for each in materials]:
			materials.append((image, paint(image, look, seed)))
		slot = [each[0] for each in materials].index(image)
		corners.append(np.stack([piece.points[:, 0], -piece.points[:, 2], piece.points[:, 1]], 1))
		normals.append(np.stack([piece.normals[:, 0], -piece.normals[:, 2], piece.normals[:, 1]], 1))
		faces.append(piece.faces + start)
		uvs.append(piece.uvs)
		of.append(np.full(len(piece.faces), slot))
		start += len(piece.points)
	corners, normals, faces, uvs, of = (np.concatenate(each) for each in (corners, normals, faces, uvs, of))
	# (corners no triangle has any more: left out, or they are counted into its size)
	used, faces = np.unique(faces, return_inverse=True)
	corners, normals, uvs, faces = corners[used], normals[used], uvs[used], faces.reshape(-1, 3)
	mesh = bpy.data.meshes.new('thing')
	mesh.from_pydata(corners.tolist(), [], faces.tolist())
	layer = mesh.uv_layers.new(name='old')
	loops = np.empty(len(mesh.loops), int)
	mesh.loops.foreach_get('vertex_index', loops)
	said = uvs[loops].copy()
	said[:, 1] = 1 - said[:, 1]
	layer.data.foreach_set('uv', said.astype('f4').ravel())
	for _, (material, _) in materials:
		mesh.materials.append(material)
	mesh.polygons.foreach_set('material_index', of.astype('i4'))
	mesh.polygons.foreach_set('use_smooth', np.ones(len(mesh.polygons), bool))
	mesh.normals_split_custom_set_from_vertices(normals.tolist())
	mesh.update()
	thing = bpy.data.objects.new('thing', mesh)
	bpy.context.scene.collection.objects.link(thing)
	return thing, [nodes for _, (_, nodes) in materials]


def fewer(thing, most):
	"""No more triangles than `most`"""
	count = len(thing.data.polygons)
	if count <= most:
		return
	bpy.context.view_layer.objects.active = thing
	change = thing.modifiers.new('fewer', 'DECIMATE')
	change.ratio = most / count
	bpy.ops.object.modifier_apply(modifier='fewer')


def lay_out(thing, size):
	"""A new place on a picture of its own for every piece of it: `new`"""
	bpy.ops.object.select_all(action='DESELECT')
	thing.select_set(True)
	bpy.context.view_layer.objects.active = thing
	layer = thing.data.uv_layers.new(name='new')
	thing.data.uv_layers.active = layer
	bpy.ops.object.mode_set(mode='EDIT')
	bpy.ops.mesh.select_all(action='SELECT')
	bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=3 / size, area_weight=0.6, correct_aspect=True)
	bpy.ops.object.mode_set(mode='OBJECT')


def bake(thing, nodes, size, name, quality=84):
	"""The picture painted, as webp's bytes"""
	image = bpy.data.images.new(name, size, size, alpha=False)
	image.generated_color = (0.02, 0.016, 0.013, 1)
	for each in nodes:
		target = each.add('ShaderNodeTexImage', image=image)
		each.tree.nodes.active = target
	bpy.ops.object.bake(type='EMIT', margin=6, margin_type='EXTEND', use_clear=False)
	path = tempfile.mktemp(suffix='.png')
	image.filepath_raw, image.file_format = path, 'PNG'
	image.save()
	made = path.replace('.png', '.webp')
	subprocess.run(['cwebp', '-quiet', '-q', str(quality), '-m', '6', path, '-o', made], check=True)
	data = open(made, 'rb').read()
	os.remove(path)
	os.remove(made)
	return data


def arrays(thing):
	"""Corners as a file wants them (one for each place on the picture it has), Y up again"""
	mesh = thing.data
	mesh.calc_loop_triangles()
	loops = np.empty(len(mesh.loop_triangles) * 3, int)
	mesh.loop_triangles.foreach_get('loops', loops)
	vertex = np.empty(len(mesh.loops), int)
	mesh.loops.foreach_get('vertex_index', vertex)
	where = np.empty(len(mesh.vertices) * 3, 'f4')
	mesh.vertices.foreach_get('co', where)
	normal = np.empty(len(mesh.loops) * 3, 'f4')
	mesh.corner_normals.foreach_get('vector', normal)
	uv = np.empty(len(mesh.loops) * 2, 'f4')
	mesh.uv_layers['new'].data.foreach_get('uv', uv)
	where, normal, uv = where.reshape(-1, 3)[vertex[loops]], normal.reshape(-1, 3)[loops], uv.reshape(-1, 2)[loops]
	rows = np.concatenate([np.round(where, 5), np.round(normal, 2), np.round(uv, 5)], 1)
	kept, faces = np.unique(rows, axis=0, return_inverse=True)
	points, normals, uvs = kept[:, :3], kept[:, 3:6], kept[:, 6:]
	turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
	return turn(points), turn(normals), np.stack([uvs[:, 0], 1 - uvs[:, 1]], 1), faces.reshape(-1, 3)


def make(name, pieces, size=1024, most=12000, seed=0, ground=True, joint=False, quality=84, before=None, **look):
	"""Paints a thing of these pieces wet and writes it (`public/models/duel/<name>.glb`)"""
	clear()
	thing, nodes = object_of(pieces, {**LOOK, **look}, seed * 7.3)
	if before:
		before(thing)
	fewer(thing, most)
	lay_out(thing, size)
	if ground:
		bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0.0))
		bpy.ops.object.select_all(action='DESELECT')
		thing.select_set(True)
		bpy.context.view_layer.objects.active = thing
	picture = bake(thing, nodes, size, name.split('/')[-1], quality)
	points, normals, uvs, faces = arrays(thing)
	path = write(name, points, normals, uvs, faces, picture, joint)
	low, high = points.min(0), points.max(0)
	print(f'DUEL {name}: {len(faces)} triangles, {os.path.getsize(path) // 1024} KB, {np.round(high - low, 2).tolist()} from {np.round(low, 2).tolist()}', flush=True)
