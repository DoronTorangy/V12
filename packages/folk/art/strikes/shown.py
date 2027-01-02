"""
The blows and gestures of a hero as strips of pictures, out of the files the game reads: a row a clip, from where one plays and from the side.

  blender --background --factory-startup --python packages/folk/art/strikes/shown.py -- <folder> tidesworn … [only Strike_1,Cast_Q] [clips moves|own]
"""
import json
import math
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
sys.dont_write_bytecode = True

import bpy
import numpy as np

from acting import OUT, read

KINDS = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDE = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
CELL = int(os.environ.get('CELL', 160))


def values(file, raw, index):
	said = file['accessors'][index]; view = file['bufferViews'][said['bufferView']]
	kind, wide = np.dtype(KINDS[said['componentType']]), WIDE[said['type']]
	start, stride = view.get('byteOffset', 0) + said.get('byteOffset', 0), view.get('byteStride') or kind.itemsize * wide
	rows = np.lib.stride_tricks.as_strided(np.frombuffer(raw, 'u1', stride * (said['count'] - 1) + kind.itemsize * wide, start), (said['count'], kind.itemsize * wide), (stride, 1))
	out = np.frombuffer(rows.tobytes(), kind).reshape(said['count'], wide).astype('f8')
	return out / np.iinfo(kind).max if said.get('normalized') else out


def matrix(place, turn, size):
	x, y, z, w = turn / np.linalg.norm(turn)
	m = np.eye(4)
	m[:3, :3] = np.array(((1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)), (2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)), (2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)))) * size
	m[:3, 3] = place
	return m


class Shape:
	"""A model as it is drawn: its pieces, its picture, its joints"""
	def __init__(self, name):
		path = os.path.join(OUT, name + '.glb')
		self.file, self.raw = read(path)
		self.nodes = self.file['nodes']
		self.names = [n.get('name') for n in self.nodes]
		self.parent = {child: i for i, n in enumerate(self.nodes) for child in n.get('children', [])}
		self.picture = None
		if self.file.get('images'):
			view = self.file['bufferViews'][self.file['images'][0]['bufferView']]
			at = os.path.join(tempfile.mkdtemp(), name + '.webp')
			with open(at, 'wb') as f: f.write(self.raw[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']])
			self.picture = bpy.data.images.load(at)
		light = path.replace('.glb', '.lod1.glb')
		drawn, raw = read(light) if os.path.exists(light) else (self.file, self.raw)
		self.pieces = []
		for prim in drawn['meshes'][0]['primitives']:
			at = prim['attributes']
			self.pieces.append(dict(p=values(drawn, raw, at['POSITION']), uv=values(drawn, raw, at['TEXCOORD_0']), f=values(drawn, raw, prim['indices']).astype(int).reshape(-1, 3),
				j=values(drawn, raw, at['JOINTS_0']).astype(int) if 'JOINTS_0' in at else None, w=values(drawn, raw, at['WEIGHTS_0']) if 'WEIGHTS_0' in at else None))
		if 'skins' in drawn:
			skin = drawn['skins'][0]
			self.joints = [self.names.index(drawn['nodes'][i]['name']) for i in skin['joints']]
			self.ibm = values(drawn, raw, skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)

	def clips(self, file, raw):
		out = {}
		for clip in file['animations']:
			out[clip['name']] = ({(file['nodes'][c['target']['node']]['name'], c['target']['path']): (values(file, raw, clip['samplers'][c['sampler']]['input'])[:, 0], values(file, raw, clip['samplers'][c['sampler']]['output'])) for c in clip['channels']}, clip.get('extras', {}))
		return out

	def posed(self, clip, t):
		"""Every joint's place at a second of a clip"""
		local = []
		for i, n in enumerate(self.nodes):
			said = {}
			for what, rest in (('translation', (0, 0, 0)), ('rotation', (0, 0, 0, 1)), ('scale', (1, 1, 1))):
				track = clip.get((self.names[i], what))
				if not track: said[what] = np.array(n.get(what, rest), float); continue
				times, vs = track; k = min(max(int(np.searchsorted(times, t, 'right')) - 1, 0), len(times) - 1); e = min(k + 1, len(times) - 1)
				s = 0 if e == k else min(max((t - times[k]) / (times[e] - times[k]), 0), 1); b = vs[e] if what != 'rotation' or vs[k] @ vs[e] >= 0 else -vs[e]
				said[what] = vs[k] + (b - vs[k]) * s
			local.append(matrix(said['translation'], said['rotation'], said['scale']))
		made = {}
		def at(i):
			if i not in made: made[i] = at(self.parent[i]) @ local[i] if i in self.parent else local[i]
			return made[i]
		return [at(i) for i in range(len(self.nodes))]

	def drawn(self, placed):
		skin = np.array([placed[j] @ m for j, m in zip(self.joints, self.ibm)])
		for piece in self.pieces:
			p = np.c_[piece['p'], np.ones(len(piece['p']))]
			yield np.einsum('vk,vkab,vb->va', piece['w'], skin[piece['j']], p)[:, :3], piece


def main(said):
	folder, *names = said
	only = names.pop(names.index('only') + 1).split(',') if 'only' in names else None
	own = 'own' in names
	names = [n for n in names if n not in ('only', 'own')]
	folk = json.load(open(os.path.join(HERE, '..', '..', 'src', 'folk.json')))['folk']
	from moves import heroes
	places = {n: place for n, (place, _) in heroes().items()}
	names = [n for said_ in names for n in ([said_] if said_ in folk else [n for n in places if places[n] == said_ or said_ == 'all'])]
	for name in names:
		bpy.ops.wm.read_factory_settings(use_empty=True)
		shape = Shape(name); held = [(Shape(h['src']), h['at']) for h in folk[name]['hold']]
		clips = shape.clips(shape.file, shape.raw) if own else shape.clips(*read(os.path.join(OUT, name + '.moves.glb')))
		rows = [(n, c) for n, c in clips.items() if (not only or n in only) and (only or not own or 'Attack' in n or n in ('Throw', 'Ultimate'))]
		tall = max(folk[name]['height'], 1.9) * 1.22
		scene = bpy.context.scene
		scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'TEXTURE'; scene.display.shading.show_cavity = True
		scene.display.render_aa = '8'; scene.view_settings.view_transform = 'Standard'; scene.view_settings.exposure = 1.1
		scene.world = bpy.data.worlds.new('w'); scene.world.color = (.10, .13, .10); scene.display.shading.background_type = 'WORLD'
		ROW = 6
		for view, (pitch, yaw) in dict(play=(56, 62), side=(6, 82)).items():
			for o in list(bpy.data.objects): bpy.data.objects.remove(o)
			a, b = math.radians(pitch), math.radians(yaw)
			# (who strikes looks to the right of the picture; `right` and `up` are the picture's own)
			right, up = np.array((1, 0, 0)), np.array((0, math.sin(a), math.cos(a)))
			def put(points, piece, picture, col, row):
				c, s = math.cos(b), math.sin(b)
				# glTF: y up, +z ahead → Blender: z up, ahead is -y before it is turned
				x, y, z = points[:, 0], -points[:, 2], points[:, 1]
				# ahead (0,-1) goes to the right of the picture
				q = np.c_[x * c - y * s, x * s + y * c, z] + right * col * tall - up * row * tall
				mesh = bpy.data.meshes.new('m'); mesh.from_pydata(q.tolist(), [], piece['f'].tolist())
				uv = mesh.uv_layers.new(); flat = piece['uv'][piece['f'].reshape(-1)]; uv.data.foreach_set('uv', np.c_[flat[:, 0], 1 - flat[:, 1]].astype('f4').reshape(-1))
				mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
				mat = bpy.data.materials.get(picture.name) if picture else None
				if picture and not mat:
					mat = bpy.data.materials.new(picture.name); mat.use_nodes = True; tex = mat.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = picture; mat.node_tree.nodes.active = tex
				if mat: mesh.materials.append(mat)
				o = bpy.data.objects.new('o', mesh); scene.collection.objects.link(o)
			for row, (clip, (moves, told)) in enumerate(rows):
				long = told.get('seconds') or max(t[-1] for t, _ in moves.values()); marks = dict(told.get('marks') or []); hit = marks.get('hit') or next((m['at'] for m in folk[name]['clips'].get(clip, {}).get('marks', []) if m['name'] == 'hit'), long * .4)
				rest = long - hit
				for col, t in enumerate((hit * .40, hit * .80, hit, hit + .05, hit + min(.24, rest * .35), hit + rest * .66)):
					placed = shape.posed(moves, t)
					for points, piece in shape.drawn(placed): put(points, piece, shape.picture, col, row)
					# (the client hangs what is held mirrored under the hand: a barrel is made the other way round for it)
					for thing, at in held:
						m = placed[shape.names.index(at)]
						for piece in thing.pieces: put((np.c_[piece['p'] * (-1, 1, 1), np.ones(len(piece['p']))] @ m.T)[:, :3], piece, thing.picture, col, row)
			cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; n = len(rows); cam.ortho_scale = max(ROW, n) * tall; cam.clip_end = 500
			o = bpy.data.objects.new('c', cam); scene.collection.objects.link(o); scene.camera = o
			middle = right * (ROW - 1) / 2 * tall - up * (n - 1) / 2 * tall + np.array((0, 0, tall * .36))
			away = np.array((0, -math.cos(a), math.sin(a)))
			o.location = middle + away * 120; o.rotation_euler = (math.radians(90 - pitch), 0, 0)
			scene.render.resolution_x, scene.render.resolution_y = ROW * CELL, n * CELL
			scene.render.image_settings.file_format = 'JPEG'; scene.render.image_settings.quality = 88
			scene.render.filepath = os.path.join(folder, f"{name}.{view}{'.own' if own else ''}.jpg"); bpy.ops.render.render(write_still=True)
		# (both on one sheet: where one plays from, and the side)
		both = []
		for view in ('play', 'side'):
			at = os.path.join(folder, f"{name}.{view}{'.own' if own else ''}.jpg"); image = bpy.data.images.load(at); w, h = image.size; px = np.empty(w * h * 4, 'f4'); image.pixels.foreach_get(px); both.append(px.reshape(h, w, 4)); os.remove(at)
		sheet = np.concatenate(both, 1); image = bpy.data.images.new('sheet', sheet.shape[1], sheet.shape[0]); image.pixels.foreach_set(sheet.reshape(-1)); image.file_format = 'JPEG'; image.filepath_raw = os.path.join(folder, f"{name}{'.own' if own else ''}.jpg"); image.save()
		print(name, 'rows:', ', '.join(n for n, _ in rows), flush=True)


if __name__ == '__main__': main(sys.argv[sys.argv.index('--') + 1:])
