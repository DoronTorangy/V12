"""
A finished model made rounder for its picture: the game's own is of few triangles, and near to one sees every straight edge of a hood. Each edge is bent into a curve: across a surface
as the ways of its two ends say, along a rim (where the cloth ends, or folds sharply) as the rim itself runs. What is really sharp stays: the tip of a horn, a blade, the corner of a plate.
Both sides of an edge bend it alike, so nothing gapes.
"""
import math

import bpy
import numpy as np

CUTS = 5
# (a rim that turns more than this at a point has a corner there)
CORNER = math.cos(math.radians(62))
# (and two faces that meet more sharply than this are not one surface)
FOLD = math.cos(math.radians(48))


def unit(ways): return ways / np.maximum(np.linalg.norm(ways, axis=-1, keepdims=True), 1e-9)


def curved(corners, ways):
	"""`corners`: triangles, n x 3 x 3; `ways`: which way the surface faces at each. Gives the bend of their edges: for each edge (0-1, 1-2, 2-0) the way the curve leaves its first and its last end"""
	n = len(corners)
	span = float(np.ptp(corners.reshape(-1, 3), axis=0).max())
	_, spot = np.unique(np.round(corners.reshape(-1, 3) / (span * 1e-5)).astype('i8'), axis=0, return_inverse=True)
	spot = spot.reshape(n, 3)
	places = np.zeros((spot.max() + 1, 3))
	places[spot.reshape(-1)] = corners.reshape(-1, 3)
	face = unit(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]))
	a, b = spot, np.roll(spot, -1, 1)
	low, high = np.minimum(a, b).reshape(-1), np.maximum(a, b).reshape(-1)
	_, first, edge, many = np.unique(low * (spot.max() + 1) + high, return_index=True, return_inverse=True, return_counts=True)
	low, high, edges = low[first], high[first], len(first)
	owner = np.repeat(np.arange(n), 3)
	# the ways at both ends of each edge, the middle of what its faces say; and how far these are from each other
	way_a, way_b = ways, np.roll(ways, -1, 1)
	turned = (a > b)[..., None]
	at_low, at_high = np.where(turned, way_b, way_a).reshape(-1, 3), np.where(turned, way_a, way_b).reshape(-1, 3)
	of_low, of_high, of_face = (np.zeros((edges, 3)) for _ in range(3))
	for into, what in ((of_low, at_low), (of_high, at_high), (of_face, face[owner])): np.add.at(into, edge, what)
	together = np.linalg.norm(of_face, axis=1) / many
	split = np.minimum(np.linalg.norm(of_low, axis=1), np.linalg.norm(of_high, axis=1)) / many
	# (two faces at an angle: the middle of their ways is as long as the cosine of half of it)
	half = math.sqrt((1 + FOLD) / 2)
	rim = (many != 2) | (together < half) | (split < half)
	straight = places[high] - places[low]
	long = np.linalg.norm(straight, axis=1, keepdims=True)
	leave, arrive = straight.copy(), straight.copy()
	for into, way in ((leave, unit(of_low)), (arrive, unit(of_high))):
		bent = straight - (straight * way).sum(1, keepdims=True) * way
		into[:] = np.where(np.linalg.norm(bent, axis=1, keepdims=True) > .35 * long, unit(bent) * long, straight)
	# along a rim: where just two pieces of it meet, and not in a corner, it runs through as one line
	ends = np.concatenate([low[rim], high[rim]])
	which = np.concatenate([np.flatnonzero(rim)] * 2)
	out = np.concatenate([straight[rim], -straight[rim]])
	order = np.argsort(ends, kind='stable')
	ends, which, out = ends[order], which[order], out[order]
	starts = np.flatnonzero(np.r_[True, ends[1:] != ends[:-1]])
	number = np.diff(np.r_[starts, len(ends)])
	leave[rim], arrive[rim] = straight[rim], straight[rim]
	on_rim = np.zeros(len(places), bool)
	on_rim[ends] = True
	i = starts[number == 2]
	one, other = unit(out[i]), unit(out[i + 1])
	through = -(one * other).sum(1) > CORNER
	i, line = i[through], unit(one[through] - other[through])
	for k, way in ((i, line), (i + 1, -line)):
		e = which[k]
		starts_here = low[e] == ends[k]
		leave[e[starts_here]] = way[starts_here] * long[e[starts_here]]
		arrive[e[~starts_here]] = -way[~starts_here] * long[e[~starts_here]]
	# (what runs into a rim from a surface goes straight at that end, unless both its faces agree there)
	flip = (a > b).reshape(-1)[:, None]
	gone, came = np.where(flip, -arrive[edge], leave[edge]), np.where(flip, -leave[edge], arrive[edge])
	return gone.reshape(n, 3, 3), came.reshape(n, 3, 3)


def rounded(corners, ways, spots, cuts=CUTS):
	"""The same triangles, each cut into `cuts` x `cuts`: places, ways and places in the painting, by point, and the faces"""
	rows = [(i, j) for i in range(cuts + 1) for j in range(cuts + 1 - i)]
	at = {spot: k for k, spot in enumerate(rows)}
	share = np.array([(cuts - i - j, i, j) for i, j in rows]) / cuts
	faces = []
	for i, j in rows:
		if i + j < cuts:
			faces.append((at[i, j], at[i + 1, j], at[i, j + 1]))
			if i + j < cuts - 1: faces.append((at[i + 1, j], at[i + 1, j + 1], at[i, j + 1]))
	leave, arrive = curved(corners, ways)
	made = np.einsum('kc,ncx->nkx', share, corners)
	for e in range(3):
		p, q = share[:, e], share[:, (e + 1) % 3]
		both = p + q
		t = np.where(both > 0, q / np.maximum(both, 1e-9), 0)
		straight = corners[:, (e + 1) % 3] - corners[:, e]
		# (a curve that leaves and comes as it is told, less the straight line it stands for)
		bow = np.einsum('k,nx->nkx', t * (1 - t) ** 2, leave[:, e] - straight) - np.einsum('k,nx->nkx', t * t * (1 - t), arrive[:, e] - straight)
		made += bow * (both ** 2)[None, :, None]
	n, k = len(corners), len(rows)
	return made.reshape(-1, 3), unit(np.einsum('kc,ncx->nkx', share, ways)).reshape(-1, 3), np.einsum('kc,ncx->nkx', share, spots).reshape(-1, spots.shape[-1]), (np.array(faces)[None] + np.arange(n)[:, None, None] * k).reshape(-1, 3)


def sound(name, corners, ways):
	"""What is no number, or a triangle without an inside, never gets to Blender: it does not fail there, it takes the program down"""
	good = np.isfinite(corners).all((1, 2)) & np.isfinite(ways).all((1, 2))
	good &= np.linalg.norm(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]), axis=1) > 1e-12
	if not good.all(): print(f'ROUND {name}: {(~good).sum()} of {len(good)} triangles left out')
	return good


def round_all(things):
	"""Puts a rounder one in the place of each mesh, as it stands now"""
	seen = bpy.context.evaluated_depsgraph_get()
	made = []
	for one in things:
		if one.type != 'MESH' or one.hide_render or not len(one.data.polygons):
			made.append(one)
			continue
		drawn = one.evaluated_get(seen)
		data = drawn.data
		data.calc_loop_triangles()
		many = len(data.loop_triangles)
		loops, corners_, of = np.empty(many * 3, 'i4'), np.empty(many * 3, 'i4'), np.empty(many, 'i4')
		data.loop_triangles.foreach_get('loops', loops)
		data.loop_triangles.foreach_get('vertices', corners_)
		data.loop_triangles.foreach_get('material_index', of)
		places, ways = np.empty(len(data.vertices) * 3, 'f4'), np.empty(len(data.loops) * 3, 'f4')
		data.vertices.foreach_get('co', places)
		data.corner_normals.foreach_get('vector', ways)
		layers = [layer.name for layer in data.uv_layers]
		spots = np.empty((len(data.loops), 2 * len(layers)), 'f4')
		for i, layer in enumerate(layers):
			flat = np.empty(len(data.loops) * 2, 'f4')
			data.uv_layers[layer].uv.foreach_get('vector', flat)
			spots[:, i * 2:i * 2 + 2] = flat.reshape(-1, 2)
		stands = np.array(drawn.matrix_world)
		corners = places.reshape(-1, 3)[corners_].reshape(-1, 3, 3).astype('f8') @ stands[:3, :3].T + stands[:3, 3]
		ways = unit(ways.reshape(-1, 3)[loops].reshape(-1, 3, 3).astype('f8') @ np.linalg.inv(stands[:3, :3]))
		good = sound(one.name, corners, ways)
		points, ways, spots, faces = rounded(corners[good], ways[good], spots[loops].reshape(many, 3, -1)[good])
		if not (np.isfinite(points).all() and np.isfinite(ways).all() and faces.max() < len(points)): raise ValueError(f'{one.name}: rounded into nothing')
		mesh = bpy.data.meshes.new(one.name + ' round')
		mesh.vertices.add(len(points))
		mesh.vertices.foreach_set('co', points.astype('f4').reshape(-1))
		mesh.loops.add(faces.size)
		mesh.loops.foreach_set('vertex_index', faces.astype('i4').reshape(-1))
		mesh.polygons.add(len(faces))
		mesh.polygons.foreach_set('loop_start', np.arange(0, faces.size, 3, dtype='i4'))
		mesh.polygons.foreach_set('material_index', np.repeat(of[good], CUTS * CUTS).astype('i4'))
		for i, layer in enumerate(layers): mesh.uv_layers.new(name=layer).uv.foreach_set('vector', spots[faces.reshape(-1), i * 2:i * 2 + 2].astype('f4').reshape(-1))
		for slot in one.material_slots: mesh.materials.append(slot.material)
		mesh.update(calc_edges=True)
		mesh.shade_smooth()
		mesh.attributes.new('custom_normal', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', ways.astype('f4').reshape(-1))
		new = bpy.data.objects.new(one.name + ' round', mesh)
		bpy.context.scene.collection.objects.link(new)
		one.hide_render = True
		made.append(new)
	return made
