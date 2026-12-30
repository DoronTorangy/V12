"""The skins of the word and of a link of its chains, as triangles, and how they are written: a binary glTF with nothing in it but shapes"""
import json
import struct

import bpy
import numpy as np
import openvdb

from field import noise, rough


def sampled(field, corner, step, points):
	"""A volume at places between its points"""
	p = np.clip((points - corner) / step, 0, np.array(field.shape) - 1.001)
	i = p.astype(int)
	f = p - i
	out = 0
	for a in (0, 1):
		for b in (0, 1):
			for c in (0, 1):
				share = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
				out = out + field[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * share
	return out


def soft_volume(field, sigma):
	"""A volume smoothed by a bell of so many points"""
	reach = int(np.ceil(sigma * 2.6))
	bell = np.exp(-0.5 * (np.arange(-reach, reach + 1) / sigma) ** 2).astype('f4')
	bell /= bell.sum()
	for axis in range(3):
		moved = np.moveaxis(field, axis, 0)
		padded = np.concatenate([np.repeat(moved[:1], reach, 0), moved, np.repeat(moved[-1:], reach, 0)])
		out = np.zeros_like(moved)
		for i, weight in enumerate(bell):
			out += weight * padded[i:i + len(moved)]
		field = np.moveaxis(out, 0, axis)
	return field


def skin(field, corner, step, most, least=400):
	"""The surface of a volume in at most `most` triangles, its crumbs of fewer than `least` left out: points and triangles, wound to be seen from outside"""
	grid = openvdb.FloatGrid(9.0)
	grid.copyFromArray(field)
	points, triangles, quads = grid.convertToPolygons(0.0, 0.0)
	mesh = bpy.data.meshes.new('skin')
	mesh.from_pydata(points * step + corner, [], [tuple(face) for face in triangles] + [tuple(face) for face in quads])
	thing = bpy.data.objects.new('skin', mesh)
	bpy.context.scene.collection.objects.link(thing)
	bpy.context.view_layer.objects.active = thing
	thing.modifiers.new('even', 'TRIANGULATE')
	fewer = thing.modifiers.new('fewer', 'DECIMATE')
	fewer.ratio = min(1.0, most / max(len(quads) * 2 + len(triangles), 1))
	made = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
	count = len(made.vertices)
	at = np.empty(count * 3, 'f4')
	made.vertices.foreach_get('co', at)
	made.calc_loop_triangles()
	faces = np.empty(len(made.loop_triangles) * 3, 'i4')
	made.loop_triangles.foreach_get('vertices', faces)
	at, faces = at.reshape(-1, 3), faces.reshape(-1, 3)
	# crumbs: pieces that hang on nothing
	piece = np.arange(count)
	while True:
		low = np.minimum.reduce([piece[faces[:, 0]], piece[faces[:, 1]], piece[faces[:, 2]]])
		new = piece.copy()
		for k in range(3):
			np.minimum.at(new, faces[:, k], low)
		new = new[new]
		if (new == piece).all():
			break
		piece = new
	sizes = np.bincount(piece[faces[:, 0]], minlength=count)
	faces = faces[sizes[piece[faces[:, 0]]] >= least]
	used = np.unique(faces)
	number = np.zeros(count, 'i4')
	number[used] = np.arange(len(used))
	bpy.data.objects.remove(thing, do_unlink=True)
	return at[used], number[faces]


def facing(field, corner, step, points):
	"""Which way a volume's surface faces at places on it: where it grows fastest"""
	way = np.stack([sampled(field, corner, step, points + d) - sampled(field, corner, step, points - d) for d in np.eye(3) * step * 0.8], 1)
	return way / (np.linalg.norm(way, axis=1, keepdims=True) + 1e-9)


def wear(field, corner, step, points, normals):
	"""What light and weather do to each place: how open it is to the sky (0 shut in, 1 free), and how much of an edge it is (0.5 flat, 1 sharp)"""
	solid = (field < 0).astype('f4')
	wide, close = soft_volume(solid, 0.085 / step), soft_volume(solid, 0.022 / step)
	open_ = 1 - np.clip((sampled(wide, corner, step, points + normals * 0.05) - 0.10) * 1.9, 0, 1)
	edge = np.clip(0.5 + (0.5 - sampled(close, corner, step, points)) * 2.2, 0, 1)
	return open_, edge


def link(long=0.60, wide=0.40, wire=0.062, around=26, along=72):
	"""
	A link of a chain, its length along x, flat in x and y: hammered round over an anvil, its ends worn where the next one pulls, a weld on one side
	"""
	ends = wide / 2 - wire
	half = long / 2 - wide / 2
	straight, bend = 2 * half, np.pi * ends
	total = 2 * (straight + bend)
	s = np.arange(along) / along * total
	x, y, nx, ny = np.empty(along), np.empty(along), np.empty(along), np.empty(along)
	for i, at in enumerate(s):
		if at < straight:
			x[i], y[i], nx[i], ny[i] = -half + at, -ends, 0, -1
		elif at < straight + bend:
			a = -np.pi / 2 + (at - straight) / ends
			x[i], y[i], nx[i], ny[i] = half + ends * np.cos(a), ends * np.sin(a), np.cos(a), np.sin(a)
		elif at < 2 * straight + bend:
			x[i], y[i], nx[i], ny[i] = half - (at - straight - bend), ends, 0, 1
		else:
			a = np.pi / 2 + (at - 2 * straight - bend) / ends
			x[i], y[i], nx[i], ny[i] = -half + ends * np.cos(a), ends * np.sin(a), np.cos(a), np.sin(a)
	turn = np.arange(around) / around * 2 * np.pi
	centre = np.stack([x, y, np.zeros(along)], 1)[:, None]
	out = np.stack([nx, ny, np.zeros(along)], 1)[:, None]
	up = np.array([0, 0, 1.0])[None, None]
	c, d = np.cos(turn)[None, :, None], np.sin(turn)[None, :, None]
	round_ = out * c + up * d
	weld = np.exp(-(((x - half * 0.1) / 0.035) ** 2)) * (y > 0)
	thick = wire * (1 + 0.16 * weld[:, None] - 0.10 * (np.abs(x)[:, None] > half + ends * 0.6) * np.clip(-c[0, :, 0], 0, 1)[None])
	# (flattened a little by the hammer)
	flat = 1 - 0.07 * np.cos(4 * turn)[None]
	points = centre + round_ * (thick * flat)[:, :, None]
	bumps = 0.0045 * rough(points[:, :, 0] * 13, points[:, :, 1] * 13, 91, 3, points[:, :, 2] * 13)
	points = (points + round_ * bumps[:, :, None]).reshape(-1, 3)
	i, j = np.mgrid[0:along, 0:around]
	a, b = i * around + j, (i + 1) % along * around + j
	e, f = (i + 1) % along * around + (j + 1) % around, i * around + (j + 1) % around
	faces = np.concatenate([np.stack([a, b, e], -1).reshape(-1, 3), np.stack([a, e, f], -1).reshape(-1, 3)])
	normals = np.zeros_like(points)
	across = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
	for k in range(3):
		np.add.at(normals, faces[:, k], across)
	normals /= np.linalg.norm(normals, axis=1, keepdims=True)
	inner = np.clip(-(np.repeat(c[..., 0], along, 0)), 0, 1).reshape(-1)
	return points, normals, faces, 1 - 0.55 * inner, np.full(len(points), 0.5) + 0.2 * weld.repeat(around)


def write(path, shapes):
	"""Writes shapes by their names: each its points, the way each faces, its triangles, how open each point is and how much of an edge"""
	blob, views, accessors, meshes, nodes = bytearray(), [], [], [], []

	def put(array, kind, component, stride=None, **more):
		while len(blob) % 4:
			blob.append(0)
		views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': array.nbytes, **({'byteStride': stride} if stride else {})})
		blob.extend(array.tobytes())
		accessors.append({'bufferView': len(views) - 1, 'componentType': component, 'count': len(array), 'type': kind, **more})
		return len(accessors) - 1

	for name, (points, normals, faces, open_, edge) in shapes.items():
		low, size = points.min(0), np.ptp(points, 0)
		at, way, worn = np.zeros((len(points), 4), '<u2'), np.zeros((len(points), 4), 'i1'), np.zeros((len(points), 4), 'u1')
		at[:, :3] = np.round((points - low) / size * 65535)
		way[:, :3] = np.round(normals * 127)
		worn[:, :2] = np.round(np.stack([open_, edge], 1) * 255)
		attributes = {
			'POSITION': put(at, 'VEC3', 5123, 8, normalized=True, min=[0, 0, 0], max=[65535] * 3),
			'NORMAL': put(way, 'VEC3', 5120, 4, normalized=True),
			'_WEAR': put(worn, 'VEC2', 5121, 4, normalized=True),
		}
		meshes.append({'name': name, 'primitives': [{'attributes': attributes, 'indices': put(faces.astype('<u4').reshape(-1), 'SCALAR', 5125)}]})
		nodes.append({'name': name, 'mesh': len(meshes) - 1, 'translation': [round(float(v), 6) for v in low], 'scale': [round(float(v), 6) for v in size]})
		print(f'IRON {name}: {len(points)} points, {len(faces)} triangles', flush=True)
	while len(blob) % 4:
		blob.append(0)
	said = {'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'asset': {'version': '2.0', 'generator': 'Oathbone, art/ironname'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
	text = json.dumps(said, separators=(',', ':')).encode()
	text += b' ' * (-len(text) % 4)
	with open(path, 'wb') as file:
		file.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text)
		file.write(struct.pack('<I4s', len(blob), b'BIN\0') + blob)
