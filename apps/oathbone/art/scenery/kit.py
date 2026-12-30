"""
A thing of the scenery: shapes (`shapes.py`), each in its paint (`paints.py`), some on nodes of their own that move. `finish` lays it
all out on one picture, bakes the paint with its light into it, and writes the file. A thing's leaves and blades are cut from a picture
many share (`greens.py`).
"""
import filecmp
import math
import os
import random
import shutil
import sys
import tempfile
import time

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FOLK = os.path.join(HERE, '..', '..', '..', '..', 'packages', 'folk', 'art')
OUT = os.environ.get('SCENERY_OUT') or os.path.join(HERE, '..', '..', 'public', 'models', 'harrowfell')
GREENS = os.path.join(HERE, 'greens.webp')
if FOLK not in sys.path:
	sys.path.append(FOLK)

from brush import blur, brushed  # noqa: E402
import close as surfaces  # noqa: E402
from glb import File  # noqa: E402
from nodes import rgb  # noqa: E402
from paints import material  # noqa: E402
from shapes import joined, unit  # noqa: E402

# the picture's sides, and how many of its points a metre gets where they are enough
SIZES = (128, 256, 512, 1024)
DENSE = 78


def _beside(picture):
	"""A picture many models name, put into the folder they are written to"""
	os.makedirs(OUT, exist_ok=True)
	there = os.path.join(OUT, os.path.basename(picture))
	if not os.path.exists(there) or not filecmp.cmp(picture, there, shallow=False):
		shutil.copyfile(picture, there)


class Thing:
	"""
	`dense`: how much finer than others it is painted. `picture`: the side of its picture, where the thing is not to say itself.
	`foot`: how high its lowest is (less than 0 for what goes down into water or earth); `stands`: on the ground there, dark at its foot. `reach`: how far round a place darkens it, in metres. `sway`: how its cloth and leaves
	move in the wind: how much, and the heights between which it grows from nothing to whole. `grown`: how much larger than it is made
	here it is written, for what is seen from far off (its paint is broader too). `shine`: how strongly what shines does; `cloth_shine`: the
	same for all that is cut out like cloth, in its own colours. `close`: laid over with the game's repeating surfaces (`close.py`), its own
	picture for what is large, half the size where nearly all of it is so laid; left out: where a third of it is of paints that have a surface
	"""

	def __init__(self, name, dense=1.0, picture=None, stands=True, foot=0.0, reach=None, sway=None, bends=False, grown=1.0, shine=0.3, cloth_shine=None, close=None):
		self.name, self.dense, self.picture, self.stands, self.foot = name, dense, picture, stands, foot
		self.reach, self.sway, self.bends, self.grown = reach, sway, bends, grown
		self.shine, self.cloth_shine, self.close = shine, cloth_shine, close
		self.r = random.Random(name)
		self.parts, self.cards, self.clips = [], [], []
		self.nodes = {name: (None, (0, 0, 0))}

	# ---------------------------------------------------------------- what it is made of
	def add(self, shape, paint, tint=None, node=None, fine=1.0, weights=None, material=None):
		"""
		A shape in its paint. `tint`: its colour multiplied. `fine`: how much more of the picture it gets than its size asks. `material`:
		the name of a material of its own, for a light that somebody will want to put on and out
		"""
		shapes = shape if isinstance(shape, (list, tuple)) else [shape]
		for each in shapes:
			self.parts.append(dict(shape=each, paint=paint, tint=(1, 1, 1) if tint is None else rgb(tint) if isinstance(tint, str) else tint, node=node or self.name, fine=fine, weights=weights, material=material))
		return self

	def card(self, grid, across, tile, soft=(0, 0, 1), node=None, tint=1.0):
		"""A piece of the shared picture of leaves bent over a grid of points (rows of `across`, from the tile's left), lit half as `soft` says"""
		self.cards.append(dict(grid=np.asarray(grid, float), across=across, tile=tile, soft=np.asarray(soft, float), node=node or self.name))
		return self

	def node(self, name, pivot, parent=None):
		"""A part of its own, that turns about `pivot`"""
		if name in self.nodes:
			raise ValueError(f'{self.name}: there is a part {name} already')
		self.nodes[name] = (parent or self.name, tuple(float(v) for v in pivot))
		return name

	def point(self, name, at, parent=None):
		"""A place with a name and nothing in it: where a light burns, where a hand takes hold"""
		return self.node(name, at, parent)

	def clip(self, name, **nodes):
		"""How parts move: for each node its keys, (second, turn in degrees (x, y, z), moved in metres (x, y, z))"""
		self.clips.append(dict(name=name, nodes={each.replace('__', ' '): keys for each, keys in nodes.items()}))
		return self

	# ---------------------------------------------------------------- made
	@property
	def triangles(self):
		solid = sum(len(face) - 2 for part in self.parts for face in part['shape'].faces)
		leaves = sum((len(card['grid']) // card['across'] - 1) * (card['across'] - 1) * 2 for card in self.cards)
		return solid + leaves

	def finish(self):
		start = time.time()
		scene = _scene()
		pieces, pictures, materials = [], {}, {}
		side = 0
		if self.parts:
			covered = self._covered()
			if self.close is None:
				self.close = not self.bends and covered >= 0.33
			thing, classes, paints = self._object()
			side = self.picture or self._side(thing)
			if self.close and covered >= 0.75 and not any(surfaces.drawn(part['paint']) for part in self.parts):
				# (what is fine is on the surfaces; what is large keeps enough for its light and its soot)
				large = max(np.ptp(np.concatenate([part['shape'].points for part in self.parts]), 0)) * self.grown > 6
				side = max(side // 2, min(side, 512 if large else 256))
			_unwrap(thing, side, [part['fine'] for part in self.parts])
			baked = _bake(scene, thing, paints, side, self.foot if self.stands else None, any(kind == 'cloth' for kind in classes), any(kind == 'lit' for kind in classes))
			pictures['paint'] = _webp(self.name, baked['colour'], baked.get('clear'), quality=74 if side > 1024 else 86)
			if 'glow' in baked:
				pictures['shine'] = _webp(self.name + ' shine', baked['glow'][::2, ::2])
			pieces += self._pieces(thing, classes)
			materials = {
				'paint': dict(picture='paint'),
				'cloth': dict(picture='paint', cut=True, both=True, sway=self._sways('cloth'), emissive=self.cloth_shine, shine='paint'),
				'lit': dict(picture='paint', emissive=self.shine, shine='shine'),
			}
			materials.update({part['material']: materials['lit'] for part in self.parts if part['material']})
			bpy.data.objects.remove(thing, do_unlink=True)
		if self.cards:
			# (a file beside the models, which all of them name: the client loads it once)
			pictures['greens'] = os.path.basename(GREENS)
			_beside(GREENS)
			materials['leaves'] = dict(picture='greens', cut=True, both=True, sway=self._sways('leaves'))
			pieces += self._leaves()
		for _, _, piece in pieces:
			piece['points'] = piece['points'] * self.grown
		used = {material for _, material, _ in pieces}
		materials = {name: about for name, about in materials.items() if name in used}
		os.makedirs(OUT, exist_ok=True)
		path = os.path.join(OUT, self.name + '.glb')
		File().write(path, self.name, pieces, materials, pictures, self.nodes, self.clips, self.bends, {'names': surfaces.NAMES, 'per': surfaces.PER} if self.close else None)
		tris = sum(len(piece['faces']) for _, _, piece in pieces)
		points = np.concatenate([piece['points'] for _, _, piece in pieces])
		size = points.max(0) - points.min(0)
		about = f'{size[0]:.1f} x {size[1]:.1f} x {points[:, 2].max():.1f}'
		print(f'SCENERY {self.name}: {about} m, {tris} triangles, picture {side}, {os.path.getsize(path) // 1024} KB, {time.time() - start:.1f} s', flush=True)
		return dict(name=self.name, size=about, triangles=tris)

	def _sways(self, name):
		sway = self.sway.get(name) if isinstance(self.sway, dict) else self.sway
		if not sway:
			return None
		much, low, high = sway
		return {'much': much, 'from': low, 'to': high}

	def _covered(self):
		"""How much of it is of paints that have a surface, 0 to 1"""
		area, of_it = 0.0, 0.0
		for part in self.parts:
			size = part['shape'].area()
			area += size
			of_it += size if surfaces.surface_of(part['paint']) else 0
		return of_it / max(area, 1e-9)

	def _object(self):
		"""All its parts as one object, with what the paints ask of a point as its attributes"""
		points, faces, lies, apart, own, tint, slots, sharp, part_of = [], [], [], [], [], [], [], [], []
		paints, classes = [], []
		keys = {}
		first = 0
		for index, part in enumerate(self.parts):
			shape, paint = part['shape'], part['paint']
			shape = _above(shape, self.foot)
			count = len(shape.points)
			if paint.key not in keys:
				keys[paint.key] = len(paints)
				paints.append(paint)
				classes.append('cloth' if paint.cuts else 'lit' if paint.shines else 'paint')
			low, high = shape.points[:, 2].min(), shape.points[:, 2].max()
			points.append(shape.points)
			lies.append(shape.lies)
			apart.append(np.tile([self.r.uniform(-40, 40) for _ in range(3)], (count, 1)))
			own.append(np.stack([np.full(count, self.r.random()), shape.ends, (shape.points[:, 2] - low) / max(high - low, 1e-6)], 1))
			tint.append(np.tile((*part['tint'], 1.0), (count, 1)))
			faces += [tuple(i + first for i in face) for face in shape.faces]
			slots += [keys[paint.key]] * len(shape.faces)
			part_of += [index] * len(shape.faces)
			sharp += [shape.sharp] * len(shape.faces)
			first += count
		mesh = bpy.data.meshes.new(self.name)
		mesh.from_pydata(np.concatenate(points), [], faces)
		if len(mesh.polygons) != len(faces):
			raise ValueError(f'{self.name}: a face was not taken')
		for name, kind, values in (('lies', 'FLOAT_VECTOR', lies), ('apart', 'FLOAT_VECTOR', apart), ('own', 'FLOAT_VECTOR', own), ('tint', 'FLOAT_COLOR', tint)):
			field = 'color' if kind == 'FLOAT_COLOR' else 'vector'
			mesh.attributes.new(name, kind, 'POINT').data.foreach_set(field, np.concatenate(values).astype('f4').ravel())
		mesh.attributes.new('part', 'INT', 'FACE').data.foreach_set('value', part_of)
		mesh.polygons.foreach_set('material_index', slots)
		mesh.polygons.foreach_set('use_smooth', [True] * len(faces))
		_sharpen(mesh, sharp)
		size = np.concatenate(points)
		reach = self.reach or float(np.clip(np.linalg.norm(size.max(0) - size.min(0)) * 0.16, 0.12, 1.5))
		shown = [material(paint, reach, self.close and surfaces.takes_joints(paint)) for paint in paints]
		for made, _ in shown:
			mesh.materials.append(made)
		thing = bpy.data.objects.new(self.name, mesh)
		bpy.context.scene.collection.objects.link(thing)
		thing.modifiers.new('even', 'WEIGHTED_NORMAL').keep_sharp = True
		graph = bpy.context.evaluated_depsgraph_get()
		graph.update()
		thing.data = bpy.data.meshes.new_from_object(thing.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph)
		thing.modifiers.clear()
		return thing, classes, [show for _, show in shown]

	def _side(self, thing):
		"""As big a picture as its surface asks for"""
		area = sum(face.area * self.parts[part.value]['fine'] ** 2 for face, part in zip(thing.data.polygons, thing.data.attributes['part'].data))
		wanted = math.sqrt(area / 0.55) * DENSE * self.dense
		return next((side for side in SIZES if side * 1.25 >= wanted), SIZES[-1])

	def _pieces(self, thing, classes):
		"""Its triangles, by the part that moves them and by their material"""
		mesh = thing.data
		mesh.calc_loop_triangles()
		count = len(mesh.loop_triangles)
		corners = np.empty(count * 3, 'i4')
		mesh.loop_triangles.foreach_get('loops', corners)
		corners = corners.reshape(-1, 3)
		polygons = np.empty(count, 'i4')
		mesh.loop_triangles.foreach_get('polygon_index', polygons)
		loops = len(mesh.loops)
		vertices = np.empty(loops, 'i4')
		mesh.loops.foreach_get('vertex_index', vertices)
		points = np.empty(len(mesh.vertices) * 3, 'f4')
		mesh.vertices.foreach_get('co', points)
		points = points.reshape(-1, 3)[vertices]
		normals = np.empty(loops * 3, 'f4')
		mesh.corner_normals.foreach_get('vector', normals)
		normals = normals.reshape(-1, 3)
		uv = np.empty(loops * 2, 'f4')
		mesh.uv_layers.active.data.foreach_get('uv', uv)
		uv = uv.reshape(-1, 2)
		uv[:, 1] = 1 - uv[:, 1]
		slots = np.array([mesh.polygons[index].material_index for index in polygons])
		part_of = np.empty(len(mesh.polygons), 'i4')
		mesh.attributes['part'].data.foreach_get('value', part_of)
		part_of = part_of[polygons]
		kinds = np.array([self.parts[index]['material'] or classes[slot] for slot, index in zip(slots, part_of)])
		homes = np.array([self.parts[index]['node'] for index in part_of])
		weights = self._weights(points, corners, part_of) if self.bends else None
		laid = self._laid(mesh, vertices[corners], part_of) if self.close else None
		out = []
		for home in [self.name] if self.bends else list(self.nodes):
			for kind in dict.fromkeys(('paint', 'cloth', 'lit', *kinds)):
				wanted = (kinds == kind) & (True if self.bends else homes == home)
				if not wanted.any():
					continue
				loop = corners[wanted].reshape(-1)
				on = laid[wanted].reshape(-1, 3) if self.close else None
				rows = [np.round(points[loop], 4), np.round(normals[loop], 2), np.round(uv[loop], 5)]
				if self.bends:
					rows += [weights[0][loop], weights[1][loop]]
				if self.close:
					rows.append(on)
				rows = np.concatenate(rows, 1)
				_, chosen, back = np.unique(rows, axis=0, return_index=True, return_inverse=True)
				taken = loop[chosen]
				piece = dict(points=points[taken], normals=unit(normals[taken]), uv=uv[taken], faces=back.reshape(-1, 3))
				if self.close:
					piece['surface'] = on[chosen]
				if self.bends:
					piece.update(joints=weights[0][taken], weights=weights[1][taken])
				out.append((home, kind, piece))
		return out

	def _laid(self, mesh, vertices, part_of):
		"""Where each triangle's corners lie on the surfaces that repeat (`close.py`), as whole numbers"""

		def of(name):
			values = np.empty(len(mesh.vertices) * 3, 'f4')
			mesh.attributes[name].data.foreach_get('vector', values)
			return values.reshape(-1, 3)[vertices].astype('f8')

		places = np.empty(len(mesh.vertices) * 3, 'f4')
		mesh.vertices.foreach_get('co', places)
		places = places.reshape(-1, 3)[vertices].astype('f8')
		place = surfaces.laid([self.parts[index]['paint'] for index in part_of], of('lies'), of('apart'), of('own')[:, :, 1].min(1) > 0.5, part_of, places)
		place[..., :2] = np.round(place[..., :2] * surfaces.PER)
		if np.abs(place[..., :2]).max() > 32767:
			worst = int(np.abs(place[..., :2]).max((1, 2)).argmax())
			paint = self.parts[part_of[worst]]['paint']
			raise ValueError(f'{self.name}: {paint.kind} lies {np.abs(place[..., :2]).max() / surfaces.PER:.0f} pictures over its surface, more than a short says')
		return place

	def _weights(self, points, corners, part_of):
		"""For each corner the four bones that move it most (`add`'s `weights`: bones by name for points; else the part's own node)"""
		names = list(self.nodes)
		much = np.zeros((len(points), len(names)), 'f4')
		for index, part in enumerate(self.parts):
			loop = np.unique(corners[part_of == index])
			if part['weights'] is None:
				much[loop, names.index(part['node'])] = 1
				continue
			for bone, weight in part['weights'](points[loop]).items():
				much[loop, names.index(bone)] += weight
		much /= np.maximum(much.sum(1, keepdims=True), 1e-6)
		order = np.argsort(-much, 1)[:, :4]
		order = np.pad(order, ((0, 0), (0, 4 - order.shape[1])))
		kept = np.take_along_axis(much, order, 1)
		if len(names) < 4:
			kept[:, len(names):] = 0
		kept = np.round(kept / np.maximum(kept.sum(1, keepdims=True), 1e-6) * 255).astype(int)
		kept[:, 0] += 255 - kept.sum(1)
		order[kept == 0] = 0
		return order, kept

	def _leaves(self):
		"""The cards as triangles of the shared picture"""
		out = []
		for home in self.nodes:
			own = [card for card in self.cards if card['node'] == home]
			if not own:
				continue
			points, normals, uv, faces, first = [], [], [], [], 0
			for card in own:
				grid, across = card['grid'], card['across']
				rows = len(grid) // across
				left, top, wide, high = card['tile']
				place = np.arange(rows * across).reshape(rows, across)
				a, b, c, d = place[:-1, :-1].ravel(), place[1:, :-1].ravel(), place[1:, 1:].ravel(), place[:-1, 1:].ravel()
				quads = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
				cross = np.cross(grid[quads[:, 1]] - grid[quads[:, 0]], grid[quads[:, 2]] - grid[quads[:, 0]])
				lit = np.zeros_like(grid)
				for corner in range(3):
					np.add.at(lit, quads[:, corner], cross)
				lit = unit(lit)
				soft = unit(np.broadcast_to(card['soft'], grid.shape))
				if (lit * soft).sum() < 0:
					lit, quads = -lit, quads[:, ::-1]
				u, v = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, across), indexing='ij')
				points.append(grid)
				normals.append(unit(lit * 0.45 + soft * 0.75))
				uv.append(np.stack([left + u.ravel() * wide, top + v.ravel() * high], 1))
				faces.append(quads + first)
				first += len(grid)
			piece = dict(points=np.concatenate(points), normals=np.concatenate(normals), uv=np.concatenate(uv), faces=np.concatenate(faces))
			out.append((home, 'leaves', piece))
		return out


# ------------------------------------------------------------------ the steps of `finish`


def _scene():
	"""An empty scene of Cycles'"""
	scene = bpy.context.scene
	for thing in list(scene.collection.all_objects):
		bpy.data.objects.remove(thing, do_unlink=True)
	for made in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
		for each in list(made):
			if not each.users:
				made.remove(each)
	scene.render.engine = 'CYCLES'
	scene.cycles.samples = 20
	scene.cycles.use_denoising = False
	scene.view_settings.view_transform = 'Raw'
	scene.view_settings.look = 'None'
	return scene


def _above(shape, foot):
	"""Without the faces at or under its foot, which nobody sees"""
	made = shape.copy()
	made.faces = [face for face in shape.faces if max(shape.points[i][2] for i in face) > foot + 0.004]
	return made


def _sharpen(mesh, sharp):
	"""An edge is drawn sharp where its faces meet at more than their part's angle"""
	import bmesh

	work = bmesh.new()
	work.from_mesh(mesh)
	work.faces.ensure_lookup_table()
	for edge in work.edges:
		if len(edge.link_faces) == 2:
			edge.smooth = edge.calc_face_angle(0) < math.radians(sharp[edge.link_faces[0].index])
	work.to_mesh(mesh)
	work.free()


def _unwrap(thing, side, fine):
	"""Laid out flat on the picture. What is to be painted finer is unwrapped larger than it is"""
	mesh = thing.data
	points = np.empty(len(mesh.vertices) * 3, 'f4')
	mesh.vertices.foreach_get('co', points)
	grown = points.reshape(-1, 3).copy()
	if any(each != 1 for each in fine):
		for face, part in zip(mesh.polygons, mesh.attributes['part'].data):
			for index in face.vertices:
				grown[index] = points.reshape(-1, 3)[index] * fine[part.value]
		mesh.vertices.foreach_set('co', grown.ravel())
	mesh.uv_layers.new(name='UVMap')
	bpy.ops.object.select_all(action='DESELECT')
	thing.select_set(True)
	bpy.context.view_layer.objects.active = thing
	bpy.ops.object.mode_set(mode='EDIT')
	bpy.ops.mesh.select_all(action='SELECT')
	bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=2.0 / side, margin_method='SCALED', area_weight=0.4)
	bpy.ops.uv.select_all(action='SELECT')
	bpy.ops.uv.average_islands_scale()
	bpy.ops.uv.pack_islands(rotate=True, rotate_method='AXIS_ALIGNED', shape_method='CONCAVE', margin=3.0 / side, margin_method='SCALED')
	bpy.ops.object.mode_set(mode='OBJECT')
	mesh.vertices.foreach_set('co', points)
	mesh.update()


def _bake(scene, thing, paints, side, floor, clear, glow):
	"""The pictures of it, as numbers, by what they are of"""
	ground = None
	if floor is not None:
		mesh = bpy.data.meshes.new('ground')
		mesh.from_pydata([(x, y, floor - 0.01) for x, y in ((-80, -80), (80, -80), (80, 80), (-80, 80))], [], [(0, 1, 2, 3)])
		ground = bpy.data.objects.new('ground', mesh)
		scene.collection.objects.link(ground)
	out = {}
	for name in ['colour', *(['clear'] if clear else []), *(['glow'] if glow else [])]:
		image = bpy.data.images.new(name, side, side, alpha=False, float_buffer=True)
		image.colorspace_settings.name = 'Non-Color'
		for show in paints:
			show(name, image)
		bpy.ops.object.bake(type='EMIT', margin=6, margin_type='EXTEND', use_clear=True)
		pixels = np.empty(side * side * 4, 'f4')
		image.pixels.foreach_get(pixels)
		out[name] = pixels.reshape(side, side, 4)[::-1, :, :3]
		bpy.data.images.remove(image)
	if ground:
		bpy.data.objects.remove(ground, do_unlink=True)
	# gone over with a brush: the grain of the light away, its patches run together
	colour = np.clip(out['colour'], 0, 1)
	soft = brushed(colour, 1 if side < 1024 else 2)
	colour = soft * 0.7 + colour * 0.3
	colour = np.clip(colour + (colour - blur(colour, 2.0)) * 0.45, 0, 1)
	# (nothing near black: a shadow is a colour)
	light = colour @ np.array((0.3, 0.59, 0.11), 'f4')
	lift = 0.10 * np.exp(-light / 0.16)
	out['colour'] = np.clip(colour + lift[..., None] * np.array((0.86, 0.86, 1.1), 'f4'), 0, 1)
	if glow:
		out['glow'] = np.clip(out['glow'] * out['colour'] * 1.2, 0, 1)
	return out


def _webp(name, colour, clear=None, quality=86):
	high, wide = colour.shape[:2]
	alpha = np.ones((high, wide), 'f4') if clear is None else np.clip(clear[..., 0], 0, 1)
	image = bpy.data.images.new(name, wide, high, alpha=clear is not None)
	image.colorspace_settings.name = 'Non-Color'
	image.alpha_mode = 'STRAIGHT'
	image.pixels.foreach_set(np.dstack([colour, alpha])[::-1].astype('f4').ravel())
	image.file_format = 'WEBP'
	path = os.path.join(tempfile.gettempdir(), f'{name} {os.getpid()}.webp')
	image.save(filepath=path, quality=quality)
	bpy.data.images.remove(image)
	with open(path, 'rb') as file:
		data = file.read()
	os.remove(path)
	return data


__all__ = ['Thing', 'joined', 'OUT', 'HERE']
