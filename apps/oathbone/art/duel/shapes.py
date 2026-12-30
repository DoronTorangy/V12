"""
Bone and iron by sums: a shape is how far each place is from its skin (below 0 inside), rounded into each other, hollowed out, and then skinned
with triangles whose corners know exactly which way they face. So a skull of few triangles still turns its light softly
"""
import bpy
import numpy as np
import openvdb

from gltf import Piece


def ball(p, at, radii):
	"""An egg: about right near its skin, which is all that is asked of it"""
	radii = np.broadcast_to(np.asarray(radii, float), 3)
	d = p - np.asarray(at, float)
	k = np.linalg.norm(d / radii, axis=-1)
	return k * (k - 1) / np.maximum(np.linalg.norm(d / (radii * radii), axis=-1), 1e-6)


def rod(p, a, b, ra, rb=None):
	a, b = np.asarray(a, float), np.asarray(b, float)
	rb = ra if rb is None else rb
	t = np.clip(((p - a) @ (b - a)) / max(np.dot(b - a, b - a), 1e-9), 0, 1)
	return np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * t)


def chain(p, points, radii, soft=0.004):
	out = None
	for i in range(len(points) - 1):
		one = rod(p, points[i], points[i + 1], radii[i], radii[i + 1])
		out = one if out is None else both(out, one, soft)
	return out


def both(a, b, soft=0.01):
	"""One shape of two, melted together over so much"""
	h = np.clip(0.5 + 0.5 * (b - a) / soft, 0, 1)
	return b + (a - b) * h - soft * h * (1 - h)


def less(a, b, soft=0.006):
	"""The first with the second taken out of it"""
	return -both(-a, b, soft)


def mirrored(p):
	"""Both sides made as one"""
	return np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1)


def skinned(shape, low, high, step, most, stuff):
	"""The triangles of a shape within a box, no more than `most`; Z up as it is thought, Y up as the files have it"""
	low, high = np.asarray(low, float), np.asarray(high, float)
	count = np.ceil((high - low) / step).astype(int) + 1
	axes = [low[i] + np.arange(count[i]) * step for i in range(3)]
	grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
	values = np.concatenate([shape(part) for part in np.array_split(grid, max(1, len(grid) // 24))])
	field = openvdb.FloatGrid(step * 4)
	field.copyFromArray(np.clip(values, -step * 3.9, step * 3.9).astype('f4'))
	points, quads = field.convertToQuads(0.0)
	mesh = bpy.data.meshes.new('shape')
	mesh.from_pydata((low + points * step).tolist(), [], quads[:, ::-1].tolist())
	thing = bpy.data.objects.new('shape', mesh)
	bpy.context.scene.collection.objects.link(thing)
	count = len(quads) * 2
	if count > most:
		change = thing.modifiers.new('fewer', 'DECIMATE')
		change.ratio = most / count
		change.use_collapse_triangulate = True
	made = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
	made.calc_loop_triangles()
	corners = np.empty(len(made.vertices) * 3, 'f4')
	made.vertices.foreach_get('co', corners)
	faces = np.empty(len(made.loop_triangles) * 3, int)
	made.loop_triangles.foreach_get('vertices', faces)
	corners, faces = corners.reshape(-1, 3).astype(float), faces.reshape(-1, 3)
	e = step * 0.6
	normals = np.stack([shape(corners + np.eye(3)[i] * e) - shape(corners - np.eye(3)[i] * e) for i in range(3)], 1)
	normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
	bpy.data.objects.remove(thing)
	# (whichever way round the grid gave them: outward)
	a, b, c = (corners[faces[:, i]] for i in range(3))
	if (np.cross(b - a, c - a) * normals[faces].mean(1)).sum() < 0:
		faces = faces[:, ::-1]
	turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
	return Piece(turn(corners), turn(normals), np.zeros((len(corners), 2)), faces, stuff)
