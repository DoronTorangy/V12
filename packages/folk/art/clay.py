"""
Flesh modelled as a sculptor does, out of lumps of clay that run into one another: a muscle along a line, a ball, a hollow pressed in. The lumps are
one solid (a field: how far outside it a place is), from which one skin is taken, with no seam where an arm comes out of a shoulder. The skin is
thinned to as many triangles as a unit can have; what is lost of its shape is painted on it (`Skin`: the way the clay itself faces, how deep in a
fold a place lies, which lump it belongs to), so the drawing has the detail of the clay.

	clay = Clay(k.m, cell=.011)
	clay.muscle([shoulder, elbow, wrist], [.09, .06, .04], [(0, 'upperarm.l'), (.45, 'upperarm.l'), (.6, 'lowerarm.l')], both=True)
	clay.ball(chest, (.2, .15, .2), 'chest')
	clay.hollow(...)
	clay.skin(paint, triangles=6000)

Metres, up is Z, the front is -Y, the left side is +X, as everywhere here. `both`: on either side of the body. What a lump is made of (`tag`) is for
the paint to tell flesh from what grew out of it.
"""
import math

import bpy
import numpy as np
import openvdb

from brush import curve, ease, span
from model import unit

FAR = 9.0


def _smooth_least(a, b, melt):
	"""The nearer of two fields, run into one another over `melt`"""
	if melt <= 1e-6:
		return np.minimum(a, b)
	h = np.maximum(melt - np.abs(a - b), 0) / melt
	return np.minimum(a, b) - h * h * melt * .25


def _mirrored(name):
	if name.endswith('.l'):
		return name[:-2] + '.r'
	if name.endswith('.r'):
		return name[:-2] + '.l'
	return name.replace('.l.', '.<.').replace('.r.', '.l.').replace('.<.', '.r.')


class Lump:
	"""`field(p)`: how far outside it, `low` and `high` the corners of the box it is in, `bones(p)` what moves it: {joint: how much}, `rim(p)` of a plate: how far in from its edge"""

	def __init__(self, field, low, high, melt, bones, tag, hollow, rim=None):
		self.rim = rim
		self.field, self.melt, self.bones, self.tag, self.is_hollow = field, melt, bones, tag, hollow
		self.low, self.high = np.asarray(low, 'f8'), np.asarray(high, 'f8')

	def mirrored(self):
		turned = np.array((-1.0, 1.0, 1.0))
		low, high = self.low * turned, self.high * turned
		bones = lambda p: {_mirrored(name): much for name, much in self.bones(p * turned).items()}
		rim = (lambda p: self.rim(p * turned)) if self.rim else None
		return Lump(lambda p: self.field(p * turned), np.minimum(low, high), np.maximum(low, high), self.melt, bones, self.tag, self.is_hollow, rim)


class Clay:
	def __init__(self, model, cell=.011, name='flesh', mirror=True):
		"""`cell`: how fine the clay is. `mirror`: one half is made and drawn, the other is its mirror image (what is said without `both` lies in the middle)"""
		self.m, self.cell, self.name, self.mirror = model, cell, name, mirror
		self.lumps = []

	# ------------------------------------------------------------ the lumps
	def add(self, field, low, high, bones, melt=.03, tag='flesh', both=False, hollow=False, rim=None):
		if isinstance(bones, str):
			one = bones
			bones = lambda p: {one: np.ones(len(p))}
		lump = Lump(field, low, high, melt, bones, tag, hollow, rim)
		self.lumps.append(lump)
		if both:
			self.lumps.append(lump.mirrored())

	def muscle(self, points, radii, bones, melt=.03, flat=None, tag='flesh', both=False, hollow=False, smooth=True):
		"""
		Along a line, as thick as `radii` say at even steps of it. `bones`: a joint, or [(how far along, joint), …], one giving way to the next.
		`flat`: (a direction, how thick it is that way, 1 as round as it is)
		"""
		line = np.array([tuple(p) for p in points], 'f8')
		if smooth and len(line) > 2:
			line = curve(line, 5)
		step = np.linalg.norm(np.diff(line, axis=0), axis=1)
		along = np.concatenate([[0], step.cumsum()]) / step.sum()
		thick = curve([(r,) for r in radii], 6)[:, 0] if len(radii) > 2 else np.array(radii, 'f8')
		thick = np.interp(along, np.linspace(0, 1, len(thick)), thick)
		way, much = (unit(np.asarray(flat[0], 'f8')), flat[1]) if flat else (None, 1.0)

		def nearest(p):
			least = np.full(p.shape[:-1], FAR)
			where = np.zeros(p.shape[:-1])
			for i in range(len(line) - 1):
				a, d = line[i], line[i + 1] - line[i]
				t = np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1)
				off = p - a - t[..., None] * d
				if way is not None:
					off = off + way * ((off @ way) * (1 / much - 1))[..., None]
				far = np.linalg.norm(off, axis=-1) - (thick[i] + (thick[i + 1] - thick[i]) * t)
				near = far < least
				least = np.where(near, far, least)
				where = np.where(near, along[i] + (along[i + 1] - along[i]) * t, where)
			return least * min(much, 1), where

		if not isinstance(bones, str):
			said = list(bones)

			def bones(p):
				_, t = nearest(p)
				out = {}
				for i, (at, joint) in enumerate(said):
					before = said[i - 1][0] if i else -1
					after = said[i + 1][0] if i + 1 < len(said) else 2
					rising = ease((t - before) / max(at - before, 1e-6)) if i else 1.0
					falling = ease((after - t) / max(after - at, 1e-6)) if i + 1 < len(said) else 1.0
					out[joint] = out.get(joint, 0) + np.minimum(rising, falling) * np.ones(len(p))
				return out

		big = thick.max() * max(1, much)
		self.add(lambda p: nearest(p)[0], line.min(0) - big, line.max(0) + big, bones, melt, tag, both, hollow)

	def ball(self, at, r, bones, melt=.03, axes=None, tag='flesh', both=False, hollow=False):
		"""A round of it, longer one way than another. `axes`: which ways its three sizes go"""
		at = np.asarray(tuple(at), 'f8')
		r = np.asarray(r, 'f8') * np.ones(3)
		turn = np.eye(3) if axes is None else unit(np.asarray(axes, 'f8'))

		def field(p):
			q = (p - at) @ turn.T
			k = np.linalg.norm(q / r, axis=-1)
			slope = np.linalg.norm(q / (r * r), axis=-1)
			return np.where(k < 1e-4, -r.min(), k * (k - 1) / np.maximum(slope, 1e-6))

		reach = np.abs(turn.T) @ r
		self.add(field, at - reach, at + reach, bones, melt, tag, both, hollow)

	def shell(self, at, r, thick, bones, cut, melt=.012, axes=None, tag='plate', both=False):
		"""A piece of the rind of a ball, `thick` through, where `cut(q)` is less than nothing (`q`: a place in the ball's own measure, 1 on its rind)"""
		at = np.asarray(tuple(at), 'f8')
		r = np.asarray(r, 'f8') * np.ones(3)
		turn = np.eye(3) if axes is None else unit(np.asarray(axes, 'f8'))

		def field(p):
			q = (p - at) @ turn.T
			k = np.linalg.norm(q / r, axis=-1)
			slope = np.linalg.norm(q / (r * r), axis=-1)
			rind = np.abs(k * (k - 1) / np.maximum(slope, 1e-6)) - thick * .5
			return np.maximum(rind, cut(q / r) * r.min())

		def rim(p):
			return -cut((p - at) @ turn.T / r) * r.min()

		reach = np.abs(turn.T) @ (r + thick)
		self.add(field, at - reach, at + reach, bones, melt, tag, both, rim=rim)

	def hollow_ball(self, at, r, melt=.02, axes=None, both=False):
		self.ball(at, r, 'root', melt, axes, 'hollow', both, True)

	def hollow_line(self, points, radii, melt=.02, flat=None, both=False):
		self.muscle(points, radii, 'root', melt, flat, 'hollow', both, True)

	# ------------------------------------------------------------ the solid
	def solid(self):
		"""The field on a lattice, `cell` apart"""
		solids = [lump for lump in self.lumps if not lump.is_hollow]
		room = self.cell * 4
		low = np.min([lump.low for lump in solids], 0) - room
		high = np.max([lump.high for lump in solids], 0) + room
		if self.mirror:
			low[0] = -self.cell * 4
		count = np.ceil((high - low) / self.cell).astype(int) + 1
		axes = [low[i] + np.arange(count[i]) * self.cell for i in range(3)]
		field = np.full(count, .30, 'f8')
		for lump in self.lumps:
			reach = max(lump.melt, .05) + self.cell * 2
			first = np.maximum(np.floor((lump.low - reach - low) / self.cell).astype(int), 0)
			last = np.minimum(np.ceil((lump.high + reach - low) / self.cell).astype(int) + 1, count)
			if (last <= first).any():
				continue
			box = tuple(slice(a, b) for a, b in zip(first, last))
			places = np.stack(np.meshgrid(*[axes[i][box[i]] for i in range(3)], indexing='ij'), -1)
			mine = lump.field(places)
			if lump.is_hollow:
				field[box] = -_smooth_least(-field[box], mine, lump.melt)
			else:
				field[box] = _smooth_least(field[box], mine, lump.melt)
		self.low, self.count, self.field = low, count, field.astype('f4')

	def read(self, p):
		"""How far outside the solid places are, read between the points of the lattice"""
		q = np.clip((p - self.low) / self.cell, 0, self.count - 1.001)
		i = q.astype(int)
		f = q - i
		out = 0
		for x in (0, 1):
			for y in (0, 1):
				for z in (0, 1):
					share = (f[..., 0] if x else 1 - f[..., 0]) * (f[..., 1] if y else 1 - f[..., 1]) * (f[..., 2] if z else 1 - f[..., 2])
					out = out + share * self.field[i[..., 0] + x, i[..., 1] + y, i[..., 2] + z]
		return out

	def facing(self, p, step=None):
		step = step or self.cell
		slope = np.stack([self.read(p + np.eye(3)[i] * step) - self.read(p - np.eye(3)[i] * step) for i in range(3)], -1)
		return unit(slope)

	def shaded(self, p, n, reach=1.0):
		"""How open to the sky a place is: 1 on a height, less in a fold"""
		closed = 0.0
		total = 0.0
		for far, weight in ((.015, .8), (.035, 1.0), (.07, 1.0), (.12, .8), (.20, .5)):
			far = far * reach
			closed = closed + weight * np.clip(1 - self.read(p + n * far) / far, 0, 1.4)
			total += weight
		return np.clip(1 - closed / total * 1.15, 0, 1)

	def bent(self, p, n, by=.012):
		"""How the skin bends: more than nothing along a ridge, less in a crease"""
		around = 0.0
		side = unit(np.cross(n, np.where(np.abs(n[..., 2:3]) < .9, np.array((0, 0, 1.0)), np.array((1.0, 0, 0)))))
		other = np.cross(n, side)
		for way in (side, -side, other, -other):
			around = around + self.read(p + way * by)
		return np.clip(around / 4 / by * 2.2, -1, 1)

	def weights(self, p):
		"""What moves each place: the joints of the lumps it lies nearest"""
		solids = [lump for lump in self.lumps if not lump.is_hollow]
		fields = np.stack([lump.field(p) for lump in solids])
		share = np.exp(-(fields - fields.min(0)) / .014)
		share[share < .02] = 0
		out = {}
		for much, lump in zip(share, solids):
			on = much > 0
			if not on.any():
				continue
			for joint, weight in lump.bones(p[on]).items():
				if joint not in out:
					out[joint] = np.zeros(len(p))
				out[joint][on] += much[on] * weight
		return out

	def tagged(self, p, tag):
		"""How far inside what is of a tag each place lies, in metres (on a plate: from its edge); less than nothing: how far off it is"""
		mine = np.full(len(p), .5)
		rest = np.full(len(p), .5)
		inside = np.zeros(len(p))
		for lump in self.lumps:
			if lump.is_hollow:
				continue
			near = ((p > lump.low - .06) & (p < lump.high + .06)).all(-1)
			if not near.any():
				continue
			spots = p[near]
			far = lump.field(spots)
			if lump.tag != tag:
				rest[near] = np.minimum(rest[near], far)
				continue
			first = far < mine[near]
			deep = lump.rim(spots) if lump.rim else np.full(len(spots), .05)
			inside[near] = np.where(first, deep, inside[near])
			mine[near] = np.where(first, far, mine[near])
		on = mine < np.minimum(rest, .5) + .001
		return np.where(on, np.maximum(inside, .0002), -np.maximum(mine, .0))

	# ------------------------------------------------------------ the skin
	def skin(self, paint, triangles=6000, fine=1.0, share=None, part='body', bones=None):
		"""Takes the skin of the clay into the model, thinned to about so many triangles (both halves), painted by `paint(c)`: a `Card` with what the clay knows"""
		if self.m.dry:
			return None
		self.solid()
		grid = openvdb.FloatGrid(.30)
		grid.copyFromArray(self.field)
		points, quads = grid.convertToQuads(0.0)
		points = points.astype('f8') * self.cell + self.low
		mesh = self._thinned(points, quads, triangles // (2 if self.mirror else 1))
		places, faces, uvs, size = self._unfolded(mesh)
		normals = self.facing(places)
		middle = np.abs(places[:, 0]) < 1e-6
		if self.mirror:
			normals[middle, 0] = 0
			normals = unit(normals)
		drawing = Skin(self, places, faces, uvs)
		card = dict(fn=drawing, off=None, paint=drawing.painted(paint), wide=size, tall=size, fine=fine, team=False, id=len(self.m.cards), seed=len(self.m.cards), mirror=self.mirror, plain=True)
		self.m.cards.append(card)
		if share:
			self.m.shared[share] = card
		corners = np.concatenate([faces, faces[:, 2:3]], 1)
		piece = dict(p=places, n=normals, uv=uvs, f=corners, card=card, bones=bones or self.weights, part=part, sharp=6.0)
		self.m.pieces.append(piece)
		if self.mirror:
			self.m.pieces.append(self.m.mirrored(piece))
		return piece

	def _thinned(self, points, quads, triangles):
		mesh = bpy.data.meshes.new(self.name)
		mesh.from_pydata(points.tolist(), [], quads.tolist())
		mesh.update()
		body = bpy.data.objects.new(self.name, mesh)
		bpy.context.scene.collection.objects.link(body)
		bpy.ops.object.select_all(action='DESELECT')
		body.select_set(True)
		bpy.context.view_layer.objects.active = body
		if self.mirror:
			bpy.ops.object.mode_set(mode='EDIT')
			bpy.ops.mesh.select_all(action='SELECT')
			bpy.ops.mesh.bisect(plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True, use_fill=False)
			bpy.ops.object.mode_set(mode='OBJECT')
		smooth = body.modifiers.new('smooth', 'TRIANGULATE')
		thin = body.modifiers.new('thin', 'DECIMATE')
		thin.ratio = min(1.0, triangles / max(len(body.data.polygons) * 2, 1))
		thin.use_collapse_triangulate = True
		bpy.ops.object.modifier_apply(modifier=smooth.name)
		bpy.ops.object.modifier_apply(modifier=thin.name)
		if self.mirror:
			for vertex in body.data.vertices:
				if vertex.co.x < self.cell * .3:
					vertex.co.x = 0.0
		return body

	def _unfolded(self, body):
		"""Its skin laid flat: islands cut where it turns away, all of one scale. (places, triangles, uvs, how many metres the picture is across)"""
		bpy.ops.object.mode_set(mode='EDIT')
		bpy.ops.mesh.select_all(action='SELECT')
		bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.004, area_weight=.6, correct_aspect=False, scale_to_bounds=False)
		bpy.ops.uv.average_islands_scale()
		bpy.ops.uv.pack_islands(rotate=True, margin=.0045, shape_method='CONCAVE')
		bpy.ops.object.mode_set(mode='OBJECT')
		mesh = body.data
		count = len(mesh.loops)
		loops = np.zeros(count, 'i4')
		mesh.loops.foreach_get('vertex_index', loops)
		uvs = np.zeros(count * 2, 'f4')
		mesh.uv_layers.active.data.foreach_get('uv', uvs)
		uvs = uvs.reshape(-1, 2).astype('f8')
		uvs[:, 1] = 1 - uvs[:, 1]
		spots = np.zeros(len(mesh.vertices) * 3, 'f4')
		mesh.vertices.foreach_get('co', spots)
		spots = spots.reshape(-1, 3).astype('f8')
		faces = np.arange(count).reshape(-1, 3)
		key = np.concatenate([loops[:, None], np.round(uvs * 16384).astype('i4')], 1)
		_, first, new = np.unique(key, axis=0, return_index=True, return_inverse=True)
		places, flat, faces = spots[loops[first]], uvs[first], new.reshape(-1)[faces]
		a, b, c = (places[faces[:, i]] for i in range(3))
		solid = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-9
		faces, a, b, c = faces[solid], a[solid], b[solid], c[solid]
		# (the way it winds: out of the clay)
		out = self.facing((a + b + c) / 3)
		wrong = (np.cross(b - a, c - a) * out).sum(1) < 0
		faces[wrong] = faces[wrong][:, ::-1]
		ua, ub, uc = (flat[faces[:, i]] for i in range(3))
		sheet = np.abs((ub[:, 0] - ua[:, 0]) * (uc[:, 1] - ua[:, 1]) - (ub[:, 1] - ua[:, 1]) * (uc[:, 0] - ua[:, 0])).sum() / 2
		real = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2
		bpy.data.objects.remove(body)
		bpy.data.meshes.remove(mesh)
		return places, faces, flat, math.sqrt(real / max(sheet, 1e-9))


class Skin:
	"""
	The surface of a card that is a skin laid flat: `fn(u, v)` → the place on the clay. The paint's `c` has besides (all of the clay itself, not of the
	thinned mesh): `c.open` how open to the sky, `c.bend` ridges and creases, `c.on(tag)` 0 to 1 where the clay is of a tag, `c.border(tag)` how far a
	place is inside it in metres, `c.relief(height)` a drawn relief that takes the light
	"""

	def __init__(self, clay, places, faces, uvs):
		self.clay, self.places, self.faces, self.uvs = clay, places, faces, uvs
		self.known = {}

	def _laid(self, width, height):
		"""Which triangle each dot of a picture is of, and where in it: the places"""
		if (width, height) in self.known:
			return self.known[width, height]
		out = np.zeros((height, width, 3))
		mine = np.zeros((height, width), bool)
		at = self.uvs * np.array((width, height)) - .5
		for face in self.faces:
			a, b, c = at[face]
			low = np.maximum(np.floor(np.min((a, b, c), 0) - .5).astype(int), 0)
			high = np.minimum(np.ceil(np.max((a, b, c), 0) + .5).astype(int) + 1, (width, height))
			if (high <= low).any():
				continue
			area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
			if abs(area) < 1e-9:
				continue
			x, y = np.meshgrid(np.arange(low[0], high[0]), np.arange(low[1], high[1]))
			wb = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area
			wc = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area
			wa = 1 - wb - wc
			edge = -.6 / max(math.sqrt(abs(area)), 1)
			inside = (wa >= edge) & (wb >= edge) & (wc >= edge)
			box = (slice(low[1], high[1]), slice(low[0], high[0]))
			fresh = inside & ~(mine[box] & ((wa < 0) | (wb < 0) | (wc < 0)))
			spot = wa[..., None] * self.places[face[0]] + wb[..., None] * self.places[face[1]] + wc[..., None] * self.places[face[2]]
			out[box] = np.where(fresh[..., None], spot, out[box])
			mine[box] |= inside
		own = mine.copy()
		# (round each island its edge goes on, for the picture to be read across it)
		for _ in range(10):
			if mine.all():
				break
			for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
				near = np.roll(mine, step, axis) & ~mine
				out[near] = np.roll(out, step, axis)[near]
				mine |= near
		self.known = {(width, height): (out, own, mine)}
		return self.known[width, height]

	def __call__(self, u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		if u.ndim == 2 and min(u.shape) > 100:
			return self._laid(u.shape[1], u.shape[0])[0]
		places = next(iter(self.known.values()))[0] if self.known else self._laid(512, 512)[0]
		height, width = places.shape[:2]
		return places[np.clip((v * height).astype(int), 0, height - 1), np.clip((u * width).astype(int), 0, width - 1)]

	def out(self, u, v):
		return self.clay.facing(self(u, v))

	def hidden(self, u, v):
		"""(all of it, for the model not to look for its shade: the clay knows it better)"""
		return np.ones(np.asarray(u).shape)

	def painted(self, paint):
		def draw(c):
			clay = self.clay
			places, own, reached = self._laid(c.w, c.h)
			p = places.astype('f8')
			n = clay.facing(p, clay.cell * .8)
			c.p, c.n, c.out = p, n, n.astype('f4')
			c.own = own
			c.open = clay.shaded(p, n)
			c.bend = clay.bent(p, n)
			c.ao = np.where(reached, c.open, 1).astype('f4')
			c.fine_ = c.wide / c.w
			known = {}

			def border(tag):
				if tag not in known:
					known[tag] = clay.tagged(p.reshape(-1, 3), tag).reshape(c.h, c.w)
				return known[tag]

			c.border = border
			c.on = lambda tag, soft=.0015: span(border(tag), -soft, soft)
			c.relief = lambda height, strength=1.0: _relief(c, height, strength)
			paint(c)

		return draw


def _relief(c, height, strength):
	"""What is drawn standing up by `height` metres takes the light: the way the skin faces is turned by it"""
	p = c.p
	across, down = np.gradient(p, axis=1), np.gradient(p, axis=0)
	step_x, step_y = np.gradient(height, axis=1), np.gradient(height, axis=0)
	n = c.n
	area = (n * np.cross(across, down)).sum(-1)
	limit = c.fine_ * 3
	good = (np.linalg.norm(across, axis=-1) < limit) & (np.linalg.norm(down, axis=-1) < limit) & (np.abs(area) > 1e-12)
	slope = (step_x[..., None] * np.cross(down, n) + step_y[..., None] * np.cross(n, across)) / np.where(good, area, 1)[..., None]
	slope = np.where(good[..., None], slope, 0) * strength
	steep = np.linalg.norm(slope, axis=-1, keepdims=True)
	slope = slope * np.minimum(1, 1.6 / np.maximum(steep, 1e-6))
	turned = unit(n - slope)
	key = unit(np.array((-.24, -.50, .80)))
	# (more than the light of the whole body gives it: it is drawn to be read from above)
	gain = np.clip((turned - n) @ key, -.9, .9)
	c.colour = np.clip(c.colour * (1 + .85 * gain)[..., None] + np.maximum(gain, 0)[..., None] * .05, 0, 1).astype('f4')
	c.out = turned.astype('f4')


# ------------------------------------------------------------ marks in the round: of a place, not of a card
_table = np.random.RandomState(11).rand(64, 64, 64).astype('f4')


def clouds(p, size, seed=0, octaves=3, rough=.5, stretch=(1, 1, 1)):
	"""Clouds in space, 0 to 1, a cloud `size` across"""
	out, most, much = 0.0, 0.0, 1.0
	q = p / (np.asarray(stretch, 'f8') * size) + 40 + seed * 7.31
	for octave in range(octaves):
		a = q * 2 ** octave
		i = np.floor(a).astype(int)
		f = ease(a - i)
		value = 0
		for x in (0, 1):
			for y in (0, 1):
				for z in (0, 1):
					share = (f[..., 0] if x else 1 - f[..., 0]) * (f[..., 1] if y else 1 - f[..., 1]) * (f[..., 2] if z else 1 - f[..., 2])
					value = value + share * _table[(i[..., 0] + x) & 63, (i[..., 1] + y + seed * 5) & 63, (i[..., 2] + z) & 63]
		out, most, much = out + value * much, most + much, much * rough
	return out / most


def web(p, size, seed=0, wide=.05, stretch=(1, 1, 1)):
	"""Cracks: 1 in the middle of one, 0 between them, a cell `size` across. (the edges between cells, each about a point of its own)"""
	q = p / (np.asarray(stretch, 'f8') * size) + 30 + seed * 3.7
	q = q + (clouds(p, size * .9, seed + 5, 2)[..., None] - .5) * .55
	i = np.floor(q).astype(int)
	first = np.full(p.shape[:-1], FAR)
	second = np.full(p.shape[:-1], FAR)
	for x in (-1, 0, 1):
		for y in (-1, 0, 1):
			for z in (-1, 0, 1):
				cell = i + np.array((x, y, z))
				key = (cell[..., 0] & 63, (cell[..., 1] + seed) & 63, cell[..., 2] & 63)
				spot = cell + .15 + .7 * np.stack([_table[key], _table[(key[1], key[2], key[0])], _table[(key[2], key[0], key[1])]], -1)
				far = np.linalg.norm(q - spot, axis=-1)
				second = np.where(far < first, first, np.minimum(second, far))
				first = np.minimum(first, far)
	return np.exp(-(((second - first) / wide) ** 2))
