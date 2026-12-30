"""A building's file: a binary glTF of one skinned mesh (two materials at most, `paint` and `gloss`, on one picture), its joints, points and clips"""
import json
import struct
import numpy as np
from close import PER

# how bright the file's own emissive colour is. The client adds it to the picture of what shines, everywhere, so it is next to nothing here;
# a look's `glow` of 1 / SHINE makes up for it (`src/halls/look.ts`)
SHINE = 0.004


def turned(points):
	"""From Z up to glTF's Y up"""
	points = np.asarray(points, 'f8')
	return np.stack([points[..., 0], points[..., 2], -points[..., 1]], -1)


class File:
	def __init__(self):
		self.blob = bytearray()
		self.views = []
		self.accessors = []

	def raw(self, data, **more):
		while len(self.blob) % 4:
			self.blob.append(0)
		self.views.append({'buffer': 0, 'byteOffset': len(self.blob), 'byteLength': len(data), **more})
		self.blob.extend(data)
		return len(self.views) - 1

	def put(self, array, kind, component, target=None, normalized=False, ends=False):
		"""An array as an accessor. `ends`: with its least and its most"""
		more = {} if target is None else {'target': target}
		if target == 34962:
			more['byteStride'] = array.itemsize * array.shape[1]
		entry = {'bufferView': self.raw(array.tobytes(), **more), 'componentType': component, 'count': len(array), 'type': kind}
		if normalized:
			entry['normalized'] = True
		if ends:
			entry.update(min=np.atleast_1d(array.min(0)).tolist(), max=np.atleast_1d(array.max(0)).tolist())
		self.accessors.append(entry)
		return len(self.accessors) - 1

	def written(self, path, head):
		while len(self.blob) % 4:
			self.blob.append(0)
		head = {**head, 'accessors': self.accessors, 'bufferViews': self.views, 'buffers': [{'byteLength': len(self.blob)}]}
		said = json.dumps(head, separators=(',', ':')).encode()
		said += b' ' * (-len(said) % 4)
		whole = 28 + len(said) + len(self.blob)
		with open(path, 'wb') as file:
			file.write(struct.pack('<4sII', b'glTF', 2, whole))
			file.write(struct.pack('<I4s', len(said), b'JSON') + said)
			file.write(struct.pack('<I4s', len(self.blob), b'BIN\0') + self.blob)
		return whole


def write(path, name, mesh, joints, points, clips, picture, shine):
	"""
	`mesh`: `points`, `normals`, `uvs`, `joints`, `weights` a corner, and `triangles` by material. `joints`: name → (parent, place). `points`: name →
	(joint, place). `clips`: (name, times, joint → its moves, turns and sizes). `picture`, `shine`: WebPs' bytes, `shine` what gives light (or nothing)
	"""
	file = File()
	names = list(joints)
	nodes = []
	for joint, (parent, place) in joints.items():
		off = np.subtract(place, joints[parent][1] if parent else (0, 0, 0))
		nodes.append({'name': joint, 'translation': np.round(turned(off), 5).tolist()})
	for i, (parent, _) in enumerate(joints.values()):
		if parent:
			nodes[names.index(parent)].setdefault('children', []).append(i)
	for point, (joint, place) in points.items():
		nodes.append({'name': point, 'translation': np.round(turned(np.subtract(place, joints[joint][1])), 5).tolist()})
		nodes[names.index(joint)].setdefault('children', []).append(len(nodes) - 1)
	binds = []
	for _, place in joints.values():
		bind = np.eye(4, dtype='<f4')
		bind[3, :3] = -turned(place)
		binds.append(bind.reshape(-1))
	bind = file.put(np.array(binds, '<f4'), 'MAT4', 5126)
	normals = np.zeros((len(mesh['normals']), 4), 'i1')
	normals[:, :3] = np.round(turned(mesh['normals']) * 127)
	attributes = {
		'POSITION': file.put(turned(mesh['points']).astype('<f4'), 'VEC3', 5126, 34962, ends=True),
		'NORMAL': file.put(normals, 'VEC3', 5120, 34962, True),
		'TEXCOORD_0': file.put(np.round(np.clip(mesh['uvs'], 0, 1) * 65535).astype('<u2'), 'VEC2', 5123, 34962, True),
		'JOINTS_0': file.put(mesh['joints'].astype('u1'), 'VEC4', 5121, 34962),
		'WEIGHTS_0': file.put(mesh['weights'].astype('u1'), 'VEC4', 5121, 34962, True)
	}
	if 'surfaces' in mesh:
		# (what of it is of which of the game's repeating surfaces: `close.py`)
		attributes['_SURFACE'] = file.put(mesh['surfaces'].astype('<i2'), 'VEC4', 5122, 34962)
	materials, primitives = [], []
	wide = len(mesh['points']) > 65535
	for material, triangles in mesh['triangles'].items():
		if not len(triangles):
			continue
		indices = file.put(triangles.reshape(-1).astype('<u4' if wide else '<u2'), 'SCALAR', 5125 if wide else 5123, 34963)
		primitives.append({'attributes': attributes, 'indices': indices, 'material': len(materials)})
		said = {'name': material, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.9}}
		if shine:
			said.update(emissiveFactor=[SHINE, SHINE, SHINE], emissiveTexture={'index': 1})
		materials.append(said)
	nodes.append({'name': 'body', 'mesh': 0, 'skin': 0})
	animations = [_clip(file, names, joints, *clip) for clip in clips]
	images = [{'name': name, 'mimeType': 'image/webp', 'bufferView': file.raw(picture)}]
	if shine:
		images.append({'name': name + '_shine', 'mimeType': 'image/webp', 'bufferView': file.raw(shine)})
	wants = ['KHR_mesh_quantization', 'EXT_texture_webp']
	head = {
		'asset': {'version': '2.0', 'generator': 'V12 packages/folk/art/halls'},
		'extensionsUsed': wants, 'extensionsRequired': wants,
		'scene': 0, 'scenes': [{'nodes': [0, len(nodes) - 1]}], 'nodes': nodes,
		'meshes': [{'name': 'body', 'primitives': primitives}], 'materials': materials,
		'skins': [{'joints': list(range(len(names))), 'inverseBindMatrices': bind, 'skeleton': 0}],
		'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(len(images))],
		'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'images': images
	}
	if 'surfaces' in mesh:
		head['asset']['extras'] = {'surfaces': {'names': mesh['names'], 'per': PER}}
	if animations:
		head['animations'] = animations
	return file.written(path, head)


def _clip(file, names, joints, name, times, poses):
	"""`poses`: joint → (moves, turns, sizes), each a row a time, or nothing"""
	input_ = file.put(np.asarray(times, '<f4').reshape(-1, 1), 'SCALAR', 5126, ends=True)
	samplers, channels = [], []
	for joint, (moves, turns, sizes) in poses.items():
		parent, place = joints[joint]
		rest = np.subtract(place, joints[parent][1] if parent else (0, 0, 0))
		tracks = {}
		if moves is not None:
			tracks['translation'] = turned(moves + rest), 'VEC3'
		if turns is not None:
			tracks['rotation'] = np.stack([turns[:, 1], turns[:, 3], -turns[:, 2], turns[:, 0]], -1), 'VEC4'
		if sizes is not None:
			tracks['scale'] = sizes[:, (0, 2, 1)], 'VEC3'
		for path, (values, kind) in tracks.items():
			samplers.append({'input': input_, 'output': file.put(values.astype('<f4'), kind, 5126), 'interpolation': 'LINEAR'})
			channels.append({'sampler': len(samplers) - 1, 'target': {'node': names.index(joint), 'path': path}})
	return {'name': name, 'samplers': samplers, 'channels': channels}
