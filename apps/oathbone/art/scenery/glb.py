"""Writes a model's file: a binary glTF with its pictures in it, its parts as nodes, and their clips"""
import json
import math
import struct

import numpy as np
from mathutils import Euler, Matrix, Vector

ARRAYS, INDICES = 34962, 34963
FLOAT, BYTE, UBYTE, SHORT, USHORT, UINT = 5126, 5120, 5121, 5122, 5123, 5125


def upright(points):
	"""Z up as it is made, Y up as a file has it"""
	return np.stack([points[:, 0], points[:, 2], -points[:, 1]], 1)


def turn_of(degrees):
	"""A turn about x, y, z in degrees as a file's quaternion"""
	q = Euler([math.radians(angle) for angle in degrees], 'XYZ').to_quaternion()
	return [q.x, q.z, -q.y, q.w]


class File:
	def __init__(self):
		self.blob, self.views, self.accessors = bytearray(), [], []

	def _view(self, data, **more):
		while len(self.blob) % 4:
			self.blob.append(0)
		self.views.append({'buffer': 0, 'byteOffset': len(self.blob), 'byteLength': len(data), **more})
		self.blob.extend(data)
		return len(self.views) - 1

	def _picture(self, picture):
		return {'uri': picture} if isinstance(picture, str) else {'bufferView': self._view(picture)}

	def put(self, array, kind, component, target=None, normalized=False, bounds=False):
		more = {} if target is None else {'target': target}
		if target == ARRAYS:
			more['byteStride'] = array.itemsize * array.shape[1]
		said = {'bufferView': self._view(array.tobytes(), **more), 'componentType': component, 'count': len(array), 'type': kind}
		if normalized:
			said['normalized'] = True
		if bounds:
			wide = 3 if kind == 'VEC3' else array.shape[-1]
			said['min'] = np.atleast_1d(array.min(0)).tolist()[:wide]
			said['max'] = np.atleast_1d(array.max(0)).tolist()[:wide]
		self.accessors.append(said)
		return len(self.accessors) - 1

	def places(self, points, step):
		"""Where the corners are: in metres, or counted in `step`s of one, whole and small, which their node makes large again"""
		if not step:
			return self.put(upright(points).astype('<f4'), 'VEC3', FLOAT, ARRAYS, bounds=True)
		counted = np.zeros((len(points), 4), '<i2')
		counted[:, :3] = np.round(upright(points) / step)
		return self.put(counted, 'VEC3', SHORT, ARRAYS, bounds=True)

	def piece(self, piece, material, step=None):
		"""Triangles of one material: `points`, `normals`, `uv`, `faces`, and for what bends its `joints` and `weights`"""
		normals = np.zeros((len(piece['points']), 4), 'i1')
		normals[:, :3] = np.round(upright(piece['normals']) * 127)
		attributes = {
			'POSITION': self.places(piece['points'], step),
			'NORMAL': self.put(normals, 'VEC3', BYTE, ARRAYS, True),
			'TEXCOORD_0': self.put(np.round(np.clip(piece['uv'], 0, 1) * 65535).astype('<u2'), 'VEC2', USHORT, ARRAYS, True),
		}
		if 'surface' in piece:
			laid = np.zeros((len(piece['points']), 4), '<i2')
			laid[:, :3] = piece['surface']
			attributes['_SURFACE'] = self.put(laid, 'VEC4', SHORT, ARRAYS)
		if 'joints' in piece:
			attributes['JOINTS_0'] = self.put(piece['joints'].astype('u1'), 'VEC4', UBYTE, ARRAYS)
			attributes['WEIGHTS_0'] = self.put(piece['weights'].astype('u1'), 'VEC4', UBYTE, ARRAYS, True)
		small = len(piece['points']) < 65536
		faces = piece['faces'].astype('<u2' if small else '<u4').reshape(-1)
		return {'attributes': attributes, 'indices': self.put(faces, 'SCALAR', USHORT if small else UINT, INDICES), 'material': material}

	def write(self, path, name, pieces, materials, pictures, nodes, clips, bends, surfaces=None):
		"""
		`pieces`: (node, material, triangles). `pictures`: webp bytes by name, or the name of a file beside this one, which the client reads
		(`lite/scenery/beside.ts`); `materials` name them. `nodes`: by name, their parent and pivot. `bends`: the nodes are bones of one
		skin, else each carries its own triangles. `surfaces`: what the pieces' `surface` counts
		"""
		names = list(nodes)
		placed = {each: Vector(nodes[each][1]) for each in names}
		written = []
		for each in names:
			parent = nodes[each][0]
			at = placed[each] - (placed[parent] if parent else Vector())
			written.append({'name': each, **({'translation': [round(at.x, 5), round(at.z, 5), round(-at.y, 5)]} if at.length > 1e-6 else {})})
		for index, each in enumerate(names):
			parent = nodes[each][0]
			if parent:
				written[names.index(parent)].setdefault('children', []).append(index)
		roots = [index for index, each in enumerate(names) if not nodes[each][0]]
		order = list(materials)
		meshes = []
		skins = []
		if bends:
			primitives = [self.piece(piece, order.index(material)) for _, material, piece in pieces]
			meshes.append({'name': name, 'primitives': primitives})
			written.append({'name': f'{name} skin', 'mesh': 0, 'skin': 0})
			roots.append(len(written) - 1)
			binds = [np.array(Matrix.Translation(-Vector((at.x, at.z, -at.y)))).T.reshape(-1) for at in placed.values()]
			skins.append({'joints': list(range(len(names))), 'inverseBindMatrices': self.put(np.array(binds, '<f4'), 'MAT4', FLOAT)})
		else:
			for index, each in enumerate(names):
				own = [(material, piece) for node, material, piece in pieces if node == each]
				if own:
					away = np.array(placed[each])
					# (what moves, and what others hang from, keeps its metres: its node's size is its own)
					still = not clips and not written[index].get('children')
					furthest = max(np.abs(piece['points'] - away).max() for _, piece in own)
					step = 2.0 ** (math.ceil(math.log2(max(furthest, 0.5))) - 15) * 1.0001 if still else None
					if step:
						written[index]['scale'] = [step] * 3
					primitives = [self.piece({**piece, 'points': piece['points'] - away}, order.index(material), step) for material, piece in own]
					meshes.append({'name': each, 'primitives': primitives})
					written[index]['mesh'] = len(meshes) - 1
		animations = [self._clip(clip, names, placed, nodes) for clip in clips]
		shown = list(pictures)
		images = [{'name': each, 'mimeType': 'image/webp', **self._picture(pictures[each])} for each in shown]
		wants = ['KHR_mesh_quantization', 'EXT_texture_webp']
		said = {
			'asset': {'version': '2.0', 'generator': 'Oathbone, art/scenery', **({'extras': {'surfaces': surfaces}} if surfaces else {})},
			'extensionsUsed': wants,
			'extensionsRequired': wants,
			'scene': 0,
			'scenes': [{'nodes': roots}],
			'nodes': written,
			'meshes': meshes,
			'materials': [self._material(each, materials[each], shown) for each in order],
			'images': images,
			'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
			'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': index}}} for index in range(len(shown))],
			**({'skins': skins} if skins else {}),
			**({'animations': animations} if animations else {}),
			'accessors': self.accessors,
			'bufferViews': self.views,
		}
		while len(self.blob) % 4:
			self.blob.append(0)
		said['buffers'] = [{'byteLength': len(self.blob)}]
		text = json.dumps(said, separators=(',', ':')).encode()
		text += b' ' * (-len(text) % 4)
		with open(path, 'wb') as file:
			file.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(self.blob)))
			file.write(struct.pack('<I4s', len(text), b'JSON') + text)
			file.write(struct.pack('<I4s', len(self.blob), b'BIN\0') + self.blob)

	@staticmethod
	def _material(name, about, shown):
		"""`picture`, and where said: `cut` out by its alpha, seen from `both` sides, how it shines (`emissive`, `shine` its picture), how it sways"""
		made = {
			'name': name,
			'pbrMetallicRoughness': {'baseColorTexture': {'index': shown.index(about['picture'])}, 'metallicFactor': 0, 'roughnessFactor': 0.9},
		}
		if about.get('cut'):
			made.update(alphaMode='MASK', alphaCutoff=0.4)
		if about.get('both'):
			made['doubleSided'] = True
		if about.get('emissive'):
			made['emissiveFactor'] = [about['emissive']] * 3
			made['emissiveTexture'] = {'index': shown.index(about['shine'])}
		if about.get('sway'):
			made['extras'] = {'sway': about['sway']}
		return made

	def _clip(self, clip, names, placed, nodes):
		"""`clip`: its name, and for each node its keys: (second, turn in degrees, moved in metres)"""
		channels, samplers = [], []
		for each, keys in clip['nodes'].items():
			times = self.put(np.array([key[0] for key in keys], '<f4'), 'SCALAR', FLOAT, bounds=True)
			index = names.index(each)
			parent = nodes[each][0]
			rest = placed[each] - (placed[parent] if parent else Vector())
			turns = np.array([turn_of(key[1]) for key in keys], '<f4')
			for k in range(1, len(turns)):
				if turns[k] @ turns[k - 1] < 0:
					turns[k] = -turns[k]
			tracks = [('rotation', turns, 'VEC4')]
			if any(len(key) > 2 for key in keys):
				moved = [rest + Vector(key[2] if len(key) > 2 else (0, 0, 0)) for key in keys]
				tracks.append(('translation', np.array([(at.x, at.z, -at.y) for at in moved], '<f4'), 'VEC3'))
			for path, values, kind in tracks:
				samplers.append({'input': times, 'output': self.put(values, kind, FLOAT), 'interpolation': 'LINEAR'})
				channels.append({'sampler': len(samplers) - 1, 'target': {'node': index, 'path': path}})
		return {'name': clip['name'], 'channels': channels, 'samplers': samplers}
