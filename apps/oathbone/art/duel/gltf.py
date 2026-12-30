"""
Reads the folk's models as they are written (`packages/folk/public/models/folk`: a skin, its clips, its picture) into plain arrays, poses one at a
moment of a clip, and writes a model that never moves again. Everything here is Y up, as the files are; Blender is only asked for its numbers
"""
import gzip
import json
import os
import struct

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FOLK = os.path.normpath(os.path.join(HERE, '..', '..', '..', '..', 'packages', 'folk', 'public', 'models', 'folk'))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'models', 'duel'))
TYPES = {5120: '<i1', 5121: '<u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Glb:
	"""A file, opened: its nodes, meshes and clips as the file says them, its numbers as arrays"""

	def __init__(self, path):
		data = open(path, 'rb').read()
		if data[:2] == b'\x1f\x8b':
			data = gzip.decompress(data)
		said = struct.unpack('<I', data[12:16])[0]
		self.json = json.loads(data[20:20 + said])
		self.blob = data[20 + said + 8:]

	def array(self, index):
		said = self.json['accessors'][index]
		view = self.json['bufferViews'][said['bufferView']]
		kind, wide = np.dtype(TYPES[said['componentType']]), WIDE[said['type']]
		start = view.get('byteOffset', 0) + said.get('byteOffset', 0)
		stride = view.get('byteStride') or kind.itemsize * wide
		rows = np.ndarray((said['count'], wide), kind, self.blob, start, (stride, kind.itemsize))
		if not said.get('normalized'):
			return rows.astype(float if kind.kind == 'f' else int)
		return np.maximum(rows / np.iinfo(kind).max, -1.0)

	def picture(self):
		"""The bytes of the picture its first material is painted with"""
		materials, textures = self.json['materials'], self.json['textures']
		texture = textures[materials[0]['pbrMetallicRoughness']['baseColorTexture']['index']]
		image = self.json['images'][texture['extensions']['EXT_texture_webp']['source']]
		view = self.json['bufferViews'][image['bufferView']]
		start = view.get('byteOffset', 0)
		return self.blob[start:start + view['byteLength']]

	def clip(self, name):
		return next((clip for clip in self.json.get('animations', []) if clip['name'] == name), None)


def turned(q):
	x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
	return np.array([
		[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
		[2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
		[2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
	])


def placed(translation, rotation, scale):
	out = np.eye(4)
	out[:3, :3] = turned(rotation) * np.asarray(scale, float)
	out[:3, 3] = translation
	return out


def rest_of(node):
	return [node.get('translation', [0, 0, 0]), node.get('rotation', [0, 0, 0, 1]), node.get('scale', [1, 1, 1])]


def at_time(glb, clip, seconds):
	"""What the clip says of each node at a moment: node → {path: value}"""
	out = {}
	for channel in clip['channels']:
		sampler = clip['samplers'][channel['sampler']]
		times, values = glb.array(sampler['input'])[:, 0], glb.array(sampler['output'])
		moment = min(max(seconds, times[0]), times[-1])
		i = min(max(int(np.searchsorted(times, moment)) - 1, 0), max(len(times) - 2, 0))
		one, two = values[i], values[min(i + 1, len(values) - 1)]
		share = 0 if len(times) < 2 else (moment - times[i]) / max(times[i + 1] - times[i], 1e-6)
		if channel['target']['path'] == 'rotation' and np.dot(one, two) < 0:
			two = -two
		out.setdefault(channel['target']['node'], {})[channel['target']['path']] = one + (two - one) * share
	return out


def seconds_of(glb, clip):
	return max(glb.array(sampler['input'])[-1, 0] for sampler in clip['samplers'])


def worlds(glb, said):
	"""Where every node is, by what a clip says of it"""
	nodes, out = glb.json['nodes'], {}

	def walk(index, above):
		values = dict(zip(('translation', 'rotation', 'scale'), rest_of(nodes[index])), **said.get(index, {}))
		out[index] = above @ placed(values['translation'], values['rotation'], values['scale'])
		for child in nodes[index].get('children', []):
			walk(child, out[index])

	for index in glb.json['scenes'][glb.json.get('scene', 0)]['nodes']:
		walk(index, np.eye(4))
	return out


class Piece:
	"""Corners, normals, the places on its picture, and its triangles, and the picture's bytes"""

	def __init__(self, points, normals, uvs, faces, picture):
		self.points, self.normals, self.uvs, self.faces, self.picture = points, normals, uvs, faces, picture

	def by(self, matrix):
		turn = np.linalg.inv(matrix[:3, :3]).T
		normals = self.normals @ turn.T
		normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
		return Piece(self.points @ matrix[:3, :3].T + matrix[:3, 3], normals, self.uvs, self.faces, self.picture)


def _primitives(glb, mesh):
	for primitive in glb.json['meshes'][mesh]['primitives']:
		names = primitive['attributes']
		yield names, [glb.array(names[name]) for name in ('POSITION', 'NORMAL', 'TEXCOORD_0')], glb.array(primitive['indices'])[:, 0].reshape(-1, 3)


def still(name):
	"""A thing without a skin (what they hold), as it is made"""
	glb, out = Glb(os.path.join(FOLK, f'{name}.glb')), []
	where = worlds(glb, {})
	for index, node in enumerate(glb.json['nodes']):
		if 'mesh' in node:
			for _, (points, normals, uvs), faces in _primitives(glb, node['mesh']):
				out.append(Piece(points, normals, uvs, faces, glb.picture()).by(where[index]))
	return out


def posed(unit, clip, share=1.0, holds=(), nudge=None, without='smoke'):
	"""One of the folk at a share of a clip (its own, or one of its acting file's), with what it holds in its hands: a list of pieces.
	`nudge`: joint → a turn (degrees about x, y, z) laid over the clip's. What hangs on joints called `without…` is left out: the demons' smoke,
	which the dead have no more"""
	glb = Glb(os.path.join(FOLK, f'{unit}.glb'))
	source, found = glb, glb.clip(clip)
	if not found:
		source = Glb(os.path.join(FOLK, f'{unit}.acting.glb'))
		found = source.clip(clip)
	if not found:
		raise SystemExit(f'{unit} has no clip {clip}')
	names = {node.get('name'): index for index, node in enumerate(glb.json['nodes']) if 'mesh' not in node}
	said = {names[source.json['nodes'][index]['name']]: values for index, values in at_time(source, found, seconds_of(source, found) * share).items()}
	for joint, degrees in (nudge or {}).items():
		if joint in names:
			values = said.setdefault(names[joint], {})
			base = turned(values.get('rotation', glb.json['nodes'][names[joint]].get('rotation', [0, 0, 0, 1])))
			values['rotation'] = quaternion(base @ euler(degrees))
	where = worlds(glb, said)
	out = []
	for node in glb.json['nodes']:
		if 'mesh' not in node:
			continue
		skin = glb.json['skins'][node['skin']]
		binds = glb.array(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
		joints = np.array([where[joint] @ binds[i] for i, joint in enumerate(skin['joints'])])
		for attributes, (points, normals, uvs), faces in _primitives(glb, node['mesh']):
			weights, of = glb.array(attributes['WEIGHTS_0']), glb.array(attributes['JOINTS_0'])
			weights = weights / weights.sum(1, keepdims=True)
			blend = np.einsum('nk,nkij->nij', weights, joints[of])
			points = np.einsum('nij,nj->ni', blend[:, :3, :3], points) + blend[:, :3, 3]
			normals = np.einsum('nij,nj->ni', blend[:, :3, :3], normals)
			normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
			gone = np.array([glb.json['nodes'][joint].get('name', '').startswith(without) for joint in skin['joints']])
			lost = (weights * gone[of]).sum(1) > 0.3
			out.append(Piece(points, normals, uvs, faces[~lost[faces].any(1)], glb.picture()))
	for thing, slot in holds:
		out += [piece.by(where[names[slot]]) for piece in still(thing)]
	return out


def euler(degrees):
	x, y, z = np.radians(degrees)
	cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
	return np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


def quaternion(m):
	w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
	x = np.copysign(np.sqrt(max(0, 1 + m[0, 0] - m[1, 1] - m[2, 2])) / 2, m[2, 1] - m[1, 2])
	y = np.copysign(np.sqrt(max(0, 1 - m[0, 0] + m[1, 1] - m[2, 2])) / 2, m[0, 2] - m[2, 0])
	z = np.copysign(np.sqrt(max(0, 1 - m[0, 0] - m[1, 1] + m[2, 2])) / 2, m[1, 0] - m[0, 1])
	return [x, y, z, w]


def write(name, points, normals, uvs, faces, picture, joint=False):
	"""A model of one part and one picture (webp). With `joint` it hangs on one joint in its middle, `body`: what turns every way
	(`src/cinematics/kit/loose.ts` turns it by `prop.bones`)"""
	blob, views, accessors = bytearray(), [], []

	def put(array, kind, component, target=None, **more):
		while len(blob) % 4:
			blob.append(0)
		views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': array.nbytes, **({'target': target} if target else {})})
		blob.extend(array.tobytes())
		accessors.append({'bufferView': len(views) - 1, 'componentType': component, 'count': len(array), 'type': kind, **more})
		return len(accessors) - 1

	points = points.astype('<f4')
	flat = np.zeros((len(points), 4), '<i1')
	flat[:, :3] = np.round(normals * 127)
	def with_stride(index, stride):
		views[accessors[index]['bufferView']]['byteStride'] = stride
		return index
	attributes = {
		'POSITION': put(points, 'VEC3', 5126, 34962, min=points.min(0).tolist(), max=points.max(0).tolist()),
		'NORMAL': with_stride(put(flat, 'VEC3', 5120, 34962, normalized=True), 4),
		'TEXCOORD_0': put(np.round(np.clip(uvs, 0, 1) * 65535).astype('<u2'), 'VEC2', 5123, 34962, normalized=True)
	}
	nodes, skins = [{'name': name.split('/')[-1], 'mesh': 0}], []
	if joint:
		ones = np.zeros((len(points), 4), '<u1')
		attributes['JOINTS_0'] = put(ones.copy(), 'VEC4', 5121, 34962)
		ones[:, 0] = 255
		attributes['WEIGHTS_0'] = put(ones, 'VEC4', 5121, 34962, normalized=True)
		bind = put(np.eye(4, dtype='<f4').reshape(1, 16), 'MAT4', 5126)
		nodes = [{'name': 'body'}, {'name': name.split('/')[-1], 'mesh': 0, 'skin': 0}]
		skins = [{'joints': [0], 'inverseBindMatrices': bind}]
	index = faces.astype('<u4' if len(points) > 65535 else '<u2').reshape(-1, 1)
	indices = put(index, 'SCALAR', 5125 if len(points) > 65535 else 5123, 34963)
	while len(blob) % 4:
		blob.append(0)
	views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(picture)})
	blob.extend(picture)
	while len(blob) % 4:
		blob.append(0)
	said = {
		'asset': {'version': '2.0', 'generator': 'V12 apps/oathbone/art/duel'},
		'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'],
		'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp'],
		'scene': 0,
		'scenes': [{'nodes': list(range(len(nodes)))}],
		'nodes': nodes,
		**({'skins': skins} if skins else {}),
		'meshes': [{'name': name.split('/')[-1], 'primitives': [{'attributes': attributes, 'indices': indices, 'material': 0}]}],
		'materials': [{'name': 'paint', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.9}}],
		'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': 0}}}],
		'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
		'images': [{'name': name.split('/')[-1], 'mimeType': 'image/webp', 'bufferView': len(views) - 1}],
		'bufferViews': views,
		'accessors': accessors,
		'buffers': [{'byteLength': len(blob)}]
	}
	text = json.dumps(said, separators=(',', ':')).encode()
	text += b' ' * (-len(text) % 4)
	os.makedirs(OUT, exist_ok=True)
	path = os.path.join(OUT, f'{name}.glb')
	with open(path, 'wb') as file:
		file.write(struct.pack('<4sII', b'glTF', 2, 20 + len(text) + 8 + len(blob)))
		file.write(struct.pack('<I4s', len(text), b'JSON') + text)
		file.write(struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
	return path
