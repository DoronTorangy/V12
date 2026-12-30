"""
The kit all the buildings are made with. A race is a file (`brinehold.py`, …), a building a function in it:

  from kit import *

  buildings = {}
  building = maker_of(buildings)

  @building(size=1024)
  def saltinghouse(b):
      '''One line of what it is'''
      timber = wood('#6d5138', moss='#5f7a3a')                            # a stuff: what a part is made of (paint.py)
      b.put(box(1.6, .2, .1).turned(z=20), timber)                       # a part (shape.py): on the ground at the origin, moved where it goes
      b.many([stone(.4, .3, .2, s) for s in range(4)], stone_paint('#888'), round_(14, .9))   # one of the four at each of 14 places
      flag = b.hanging('flag', (0, -.9, 2), (0, -.9, .9), 4)
      b.put(cloth(.6, 1.1, tail='swallow').moved(0, -.9, 2), cloth_paint(OWNER, hem='#777'), on=flag, team=True)
      b.point('smoke1', (0, 0, 2))
      b.clip('Idle_A', 3, lambda t: flag.waving(t))

Make and look (Blender's own Python; `B=/Applications/Blender.app/Contents/MacOS/Blender`):

  $B --background --factory-startup --python packages/folk/art/halls/build.py -- saltinghouse            (an id, a race or `all`)
  $B --background --factory-startup --python packages/folk/art/halls/view.py  -- saltinghouse out.png    (its sheet: front, three quarters, back, play camera, outline)

`FOLK_OUT=<folder>` writes there and not to `public/` (`view.py` reads from there too); `HALLS_DRAFT=1` makes a small quick picture, to try
a form with. A finished one is made without it, then `npm run lod -- packages/folk/public/models/folk/<id>.glb`.

**Measures.** Metres, Z up, the front is -Y, the middle of the footprint at the origin, the ground at 0 (let what stands on it go a hand deep into
it: ground is not flat). Bigger than life: a door is 2.4 high, a plank .2 wide, a rope .05 thick; what is thinner than .04 is not seen by the play camera.

**Parts** (`shape.py`). `box`, `stone`, `boulder`, `lathe`, `tube`, `sheet`, `cut_out`, `ball`, `plank`, `rope`, `chain`, `ring`, `arch`, `cloth`; changed by
`.moved .turned .scaled .aimed .mirrored .bent .roughened .bevelled .smoothed .thick .cut .melted …`. Parts may go into each other: what
nobody can see (inside another, under the ground) is left out of the file by itself. Keep each closed, so that it breaks well.
`at`, `round_` (a ring) and `strewn` (all over a shape: barnacles, moss, studs) give the places `many` stands things in.

**Stuffs** (`paint.py`): `wood stone_paint brick plaster metal cloth_paint rope_paint leather bark bone thatch feather glass glow water`, and your own
with `@stuff`. Make a stuff once and put many parts with it. Three or four a building, well told apart in lightness and colour, beat ten alike.
`shine=True` on any of them (`metal(…, shine=True)`): drawn with highlights (wet, glazed, polished).
Light from above, the dark of corners, worn edges and the relief are laid on by the kit: a stuff only says its colours and what stands up.

**The owner's colour**: `team=True`, painted grey (`OWNER` and lighter or darker greys: only the lightness is kept). It has an eighth of the picture. Put it
where the play camera looks: on top and leaning to the front, not only hanging down a wall.

**The picture's room** is shared by how big a part is: `fine=1.5` gives a part half as much again (a door, a face), `fine=.6` less (a back, a foot in the
ground). `many` paints what is alike once: use it for planks, stones, scales, shells; three or four kinds, turned and sized otherwise, look like twenty.

**What moves.** `b.joint('wheel', (0, -.4, 1.2))` is a node; `on='wheel'` puts a part on it (`on='root'`, what stands still, when nothing is said).
`flag = b.hanging('flag', top, foot, 4)` is a row of them for cloth, ropes and weeds: `on=flag` bends with it.
`b.clip('Idle_A', 4, pose)`: `pose(t)` with t from 0 to 1 gives {joint: dict(turn=(x, y, z) degrees, move=(x, y, z), grow=1.1)}; it must look at 1 as it
did at 0 (`wave(t, times, phase)` does; a wheel of eight spokes may turn by 45). Up to 3 seconds is kept exactly, longer ones are sampled more
coarsely: for slow things only. `flag.waving(t)` gives a hanging's poses, `b.waving(t)` those of every hanging there is; join several with
`{**a, **b}`. `Idle_A` plays always; `Work` while it trains or works (the look's `loop` says so); a tower may have `Attack`. All that
moves in `Idle_A` must be in `Work` too, or it stops there.

**Points**: `b.point('smoke1', (x, y, z), on='wheel')`. They are nodes of the file: the client finds them by name wherever a look, an effect or a light names a
point (`damaged: [{ below: .5, fx: 'smoke', at: 'smoke1' }]`, `lights: [{ at: 'light1', … }]`), so `ModelDef.points` has nothing to say.
Names: `smoke1…`, `fire1…` (where it burns when hurt: two or three, on the roof), `light1…`, `door`, `rally`, `launch` (a tower's), and your own.

**Being built, broken.** The client cuts the model at a rising height (`reveal`), and breaks it into pieces by itself: nothing to do. Joints can be shown and
hidden by a stage of the look's `construction` (`show`, `hide`), so a roof or a scaffold on a joint of its own can come later or go.

**The look**: `packages/folk/src/halls/look.ts` (`hall(…)`) turns a few facts into the `UnitLook`; each race has its file beside it.
What stays lying when a building has fallen is a model too, one for each size of footprint: `<name>2`, `<name>3`, `<name>4`, named by the race's
`rubble: '<name>'` there (`saltrubble` in brinehold.py).
"""
import math
import os
import bpy
import numpy as np
from mathutils import Euler, Matrix
from brush import curve, ease, mix, rgb, span
from glb import write as write_glb
import close
import picture
from paint import OWNER, darker, lighter, stuff
from paint import bark, bone, brick, feather, glass, glow, leather, metal, plaster, thatch, water, wood
from paint import cloth as cloth_paint, rope as rope_paint, stone as stone_paint
from shape import Shape, UP, arch, at, ball, boulder, box, chain, cloth, cut_out, dot, lathe, noise, plank, ring, rope, round_
from shape import sheet, stone, strewn, together, tube, unit

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(HERE, '..', '..', 'public')
TRYING = os.environ.get('FOLK_OUT')
MODELS = TRYING or os.path.join(PUBLIC, 'models', 'folk')
RELIEFS = TRYING or os.path.join(PUBLIC, 'textures', 'folk')
DRAFT = bool(os.environ.get('HALLS_DRAFT'))

# the most texels a metre, so that a small part of a small building is not finer than all beside it
FINEST = 360
# (what is painted is painted at this size, and made smaller)
SHEET = 1024 if DRAFT else 2048


def maker_of(buildings):
	"""The decorator of a race's buildings, which keeps them in `buildings` by their names"""
	def building(size=1024):
		def keep(make):
			buildings[make.__name__] = (make, size)
			return make
		return keep
	return building


def wave(t, times=1, phase=0.0):
	"""Back and forth, `times` in the clip (whole, so that it ends as it began), from -1 to 1"""
	return math.sin((t * times + phase) * 2 * math.pi)


class Hanging:
	"""A row of joints from a top to a foot, for what bends: `on` of a part, its poses by `waving`"""
	def __init__(self, names, top, foot):
		self.names = names
		self.top, self.foot = np.asarray(top, 'f8'), np.asarray(foot, 'f8')

	def __call__(self, points):
		"""How much each joint moves each point"""
		way = self.foot - self.top
		many = len(self.names)
		along = np.clip((points - self.top) @ way / (way @ way), 0, 1) * many - 0.5
		first = np.clip(np.floor(along), 0, many - 1).astype(int)
		part = np.clip(along - first, 0, 1)
		out = np.zeros((len(points), many))
		rows = np.arange(len(points))
		out[rows, first] += 1 - part
		out[rows, np.minimum(first + 1, many - 1)] += part
		return dict(zip(self.names, out.T))

	def waving(self, t, much=9.0, times=2, phase=0.0, side=0.35, lean=0.0):
		"""Its poses as the wind goes down it: `much` degrees a joint, `side`ways a share of that; `lean`: blown so far one way"""
		poses = {}
		for i, name in enumerate(self.names):
			strength = much * (0.35 + 0.65 * i / max(len(self.names) - 1, 1))
			back = wave(t, times, phase - i * 0.17) * strength + lean
			poses[name] = dict(turn=(back, wave(t, 1, phase + 0.3 - i * 0.12) * strength * side, 0))
		return poses


class Part:
	"""A shape painted once, and every place it stands in"""
	def __init__(self, form, made_of, places, ons, team, fine, number):
		self.form, self.stuff, self.places, self.ons = form, made_of, [np.array(place) for place in places], ons
		self.team, self.fine, self.number = team, fine, number

	def mirrored(self, copy):
		return np.linalg.det(self.places[copy][:3, :3]) < 0


class Building:
	def __init__(self, name, size=1024):
		self.name, self.size = name, min(size, SHEET)
		self.parts = []
		self.joints = {'root': (None, (0.0, 0.0, 0.0))}
		self.points = {}
		self.clips = []
		self.hangings = []

	# ---------------------------------------------------------------- what it is made of
	def put(self, form, made_of, on='root', team=False, fine=1.0, mirror=False):
		"""A part, or a list of them (each its own tone). `on`: the joint or the hanging it goes with. `mirror`: and its image on the other side"""
		places = [Matrix.Identity(4)] + ([Matrix.Diagonal((-1, 1, 1, 1))] if mirror else [])
		for one in form if isinstance(form, (list, tuple)) else [form]:
			self.parts.append(Part(one, made_of, places, [on] * len(places), team, fine, len(self.parts)))
		return form

	def many(self, forms, made_of, places, on='root', team=False, fine=1.0, mirror=False):
		"""One of `forms` (a shape, or some kinds of it) at each place (`at`, `round_`), each kind painted once. `on`: a joint, or a list, one a place"""
		forms = forms if isinstance(forms, (list, tuple)) else [forms]
		ons = list(on) if isinstance(on, (list, tuple)) else [on] * len(places)
		if mirror:
			places = list(places) + [Matrix.Diagonal((-1, 1, 1, 1)) @ place for place in places]
			ons = ons * 2
		for i, form in enumerate(forms):
			mine = places[i::len(forms)]
			if mine:
				self.parts.append(Part(form, made_of, mine, ons[i::len(forms)], team, fine, len(self.parts)))

	# ---------------------------------------------------------------- what moves it
	def joint(self, name, place, on='root'):
		self.joints[name] = (on, tuple(float(v) for v in place))
		return name

	def hanging(self, name, top, foot, many=4, on='root'):
		"""A row of `many` joints from `top` to `foot`"""
		names = []
		for i in range(many):
			place = np.asarray(top, 'f8') + (np.asarray(foot, 'f8') - top) * i / many
			names.append(self.joint('%s.%d' % (name, i), place, names[-1] if names else on))
		self.hangings.append(Hanging(names, top, foot))
		return self.hangings[-1]

	def waving(self, t, much=9.0, times=2, side=0.35, lean=0.0):
		"""The poses of every hanging it has, each a little behind the last"""
		poses = {}
		for i, hanging in enumerate(self.hangings):
			poses.update(hanging.waving(t, much, times, i * 0.37 % 1, side, lean))
		return poses

	def point(self, name, place, on='root'):
		self.points[name] = (on, tuple(float(v) for v in place))

	def clip(self, name, seconds, pose, steps=None):
		"""`pose(t)`, t from 0 to 1, gives the joints' poses; `steps`: how many of them are kept"""
		steps = steps or max(8, min(90, round(seconds * 14)))
		shares = np.linspace(0, 1, steps + 1)
		poses = [pose(float(t)) for t in shares]
		joints = list(dict.fromkeys(joint for each in poses for joint in each))
		tracks = {}
		for joint in joints:
			tracks[joint] = _track([each.get(joint, {}) for each in poses])
		self.clips.append((name, shares * seconds, tracks))

	# ---------------------------------------------------------------- made
	def write(self):
		laid = self._laid()
		mesh, corners, raster, texel = self._pictured(laid)
		tall = float(mesh['points'][:, 2].max())
		seen = picture.baked(self._stood(laid), SHEET // 2, tall)
		painted, relief, shines, known = picture.paint(self.parts, raster, corners, seen, tall, texel)
		for _ in range(int(math.log2(SHEET // self.size))):
			painted, relief, shines = picture.halved(painted), picture.halved(relief), picture.halved(shines)
			known = picture.halved(known.astype('f4')) > 0.5
		painted = picture.evened(painted, known)
		os.makedirs(MODELS, exist_ok=True)
		os.makedirs(RELIEFS, exist_ok=True)
		relief_file = os.path.join(RELIEFS, self.name + '_relief.webp')
		picture.saved(picture.halved(relief), relief_file, 86)
		temporary = os.path.join(bpy.app.tempdir, self.name + '.webp')
		file = os.path.join(MODELS, self.name + '.glb')
		shine = picture.saved(picture.halved(shines), temporary, 80) if shines.max() > 0.02 else None
		whole = write_glb(file, self.name, mesh, self.joints, self.points, self.clips, picture.saved(painted, temporary, 88), shine)
		many = sum(len(triangles) for triangles in mesh['triangles'].values())
		said = (self.name, many, len(self.parts), tall, self.dense, whole // 1024, os.path.getsize(relief_file) // 1024)
		print('HALL %s: %d triangles, %d parts, %.1f m tall, %d texels a metre, %d KB and %d of relief' % said, flush=True)

	def _laid(self):
		"""Of each part its triangles, the way out at their corners, where its copies' points are and which faces of each can be seen"""
		laid = []
		all_points, all_faces, still = [], [], []
		start = 0
		for part in self.parts:
			form = part.form
			mesh = form.mesh()
			mesh.calc_loop_triangles()
			many = len(mesh.loop_triangles)
			loops, faces = np.empty(many * 3, 'i4'), np.empty(many, 'i4')
			mesh.loop_triangles.foreach_get('loops', loops)
			mesh.loop_triangles.foreach_get('polygon_index', faces)
			bpy.data.meshes.remove(mesh)
			vertices = np.concatenate([np.array(face) for face in form.faces])
			copies = [form.points @ place[:3, :3].T + place[:3, 3] for place in part.places]
			laid.append(dict(part=part, loops=loops.reshape(-1, 3), faces=faces, vertices=vertices, ways=corner_ways(form), copies=copies))
			for copy, points in enumerate(copies):
				order = slice(None, None, -1) if part.mirrored(copy) else slice(None)
				all_points.append(points)
				all_faces += [tuple(i + start for i in face[order]) for face in form.faces]
				still += [part.ons[copy] == 'root'] * len(form.faces)
				start += len(points)
		seen = ~picture.hidden(np.concatenate(all_points), all_faces, still)
		begin = 0
		for entry in laid:
			many = len(entry['part'].form.faces)
			entry['shown'] = [seen[begin + copy * many:begin + (copy + 1) * many] for copy in range(len(entry['copies']))]
			begin += many * len(entry['copies'])
			counts = [shown.sum() for shown in entry['shown']]
			best = [i for i, count in enumerate(counts) if count == max(counts)]
			# (the copy its picture is made from: one of those most seen)
			entry['model'] = best[len(best) // 2]
			entry['used'] = np.any(entry['shown'], axis=0)
		return [entry for entry in laid if entry['used'].any()]

	def _pictured(self, laid):
		"""Every part its place in the picture; then the mesh as the file has it, and what the picture's texels are of"""
		islands = {False: [], True: []}
		for entry in laid:
			islands[entry['part'].team] += self._flattened(entry)
		self.dense = 0
		# (some of the owner's room left free, to even its cells with: `picture.evened`)
		x, y, wide, high = picture.TEAM
		for team, fields, most in ((False, picture.FREE, FINEST), (True, ((x, y, wide, high * 0.88),), FINEST * 1.6)):
			if not islands[team]:
				continue
			places, dense = picture.pack(islands[team], fields, SHEET, most * SHEET / 2048)
			self.dense = self.dense or round(dense * self.size / SHEET)
			for island, (x, y, turned) in zip(islands[team], (places[i] for i in range(len(places)))):
				spots = island.spots * dense * island.fine
				if turned:
					spots = np.stack([spots[:, 1], island.size[0] * dense * island.fine - spots[:, 0]], -1)
				island.piece['flat'][island.corners] = spots + (x, y)
		return self._joined(laid)

	def _flattened(self, entry):
		"""A part's islands"""
		part, loops = entry['part'], entry['loops']
		form = part.form
		flat, island_of = picture.lay_flat(form)
		entry['flat'], entry['island_of'] = np.zeros_like(flat), island_of
		face_of_loop = np.repeat(np.arange(len(form.faces)), [len(face) for face in form.faces])
		points = form.points[entry['vertices']]
		a, b, c = (points[loops[:, k]] for k in range(3))
		area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
		p, q, r = (flat[loops[:, k]] for k in range(3))
		area_flat = np.abs((q[:, 0] - p[:, 0]) * (r[:, 1] - p[:, 1]) - (r[:, 0] - p[:, 0]) * (q[:, 1] - p[:, 1])) / 2
		size = np.mean([np.linalg.norm(place[:3, :3], 2) for place in part.places])
		islands = []
		for which in np.unique(island_of[entry['used']]):
			of_it = (island_of == which) & entry['used']
			triangles = of_it[entry['faces']]
			if triangles.any():
				corners = np.nonzero(of_it[face_of_loop])[0]
				islands.append(picture.Island(entry, corners, flat, area[triangles].sum(), area_flat[triangles].sum(), part.fine * size))
		return islands

	def _joined(self, laid):
		points, normals, uvs, weights, surfaces = [], [], [], [], []
		names = close.names_of(self.parts)
		triangles = {'paint': [], 'gloss': []}
		corners = {name: [] for name in ('at', 'out', 'own', 'part', 'piece', 'island', 'spots')}
		start = 0
		for entry in laid:
			part, vertices, loops = entry['part'], entry['vertices'], entry['loops']
			for copy, on in enumerate(part.ons):
				ways = unit(entry['ways'] @ np.linalg.inv(part.places[copy][:3, :3]))
				spots = entry['copies'][copy][vertices]
				if copy == entry['model']:
					used = entry['used'][entry['faces']]
					whole = loops[used]
					corners['at'].append(spots[whole])
					corners['out'].append(ways[whole])
					corners['own'].append(part.form.own[vertices][whole])
					corners['spots'].append(entry['flat'][whole])
					corners['part'].append(np.full(len(whole), (part.number * 0.61803) % 1, 'f4'))
					corners['piece'].append(np.full(len(whole), part.number))
					corners['island'].append(entry['island_of'][entry['faces'][used]] + part.number * 100000)
				shown = loops[entry['shown'][copy][entry['faces']]]
				if not len(shown):
					continue
				points.append(spots)
				normals.append(ways)
				uvs.append(entry['flat'] / SHEET)
				weights.append(self._weights(on, spots))
				if names:
					surfaces.append(close.laid(part, vertices, names))
				glossy = getattr(part.stuff, 'shine', False)
				triangles['gloss' if glossy else 'paint'].append((shown[:, ::-1] if part.mirrored(copy) else shown) + start)
				start += len(spots)
		corners = {name: np.concatenate(values) for name, values in corners.items()}
		_, corners['island'] = np.unique(corners['island'], return_inverse=True)
		raster = picture.Raster(SHEET, corners['spots'])
		texel = _ways_on(corners)[raster.triangle]
		mesh = _merged(np.concatenate(points), np.concatenate(normals), np.concatenate(uvs), np.concatenate(weights), triangles, np.concatenate(surfaces) if names else None)
		if names:
			mesh['names'] = names
		return mesh, corners, raster, texel

	def _weights(self, on, spots):
		names = list(self.joints)
		out = np.zeros((len(spots), len(names)))
		if isinstance(on, str):
			out[:, names.index(on)] = 1
			return out
		for joint, much in on(spots).items():
			out[:, names.index(joint)] += much
		return out

	def _stood(self, laid):
		"""What the light is baked on, in the scene: one of each part, laid as the picture has it. Round it every other copy, and the ground"""
		points, faces, spots, others, other_faces = [], [], [], [], []
		start = other = 0
		for entry in laid:
			form = entry['part'].form
			for copy, placed in enumerate(entry['copies']):
				order = slice(None, None, -1) if entry['part'].mirrored(copy) else slice(None)
				if copy != entry['model']:
					others.append(placed)
					other_faces += [tuple(i + other for i in face[order]) for face in form.faces]
					other += len(placed)
					continue
				points.append(placed)
				begin = 0
				for face, used in zip(form.faces, entry['used']):
					if used:
						faces.append(tuple(i + start for i in face[order]))
						spots.append(entry['flat'][begin:begin + len(face)][order])
					begin += len(face)
				start += len(placed)
		flat = np.concatenate(spots) / SHEET
		flat[:, 1] = 1 - flat[:, 1]
		target = _standing(np.concatenate(points), faces)
		target.data.uv_layers.new(name='flat').data.foreach_set('uv', flat.astype('f4').reshape(-1))
		target.data.shade_smooth()
		if others:
			_standing(np.concatenate(others), other_faces)
		wide = 14
		_standing(np.array([(-wide, -wide, -0.005), (wide, -wide, -0.005), (wide, wide, -0.005), (-wide, wide, -0.005)]), [(0, 1, 2, 3)])
		return target


def _standing(points, faces):
	mesh = bpy.data.meshes.new('standing')
	mesh.from_pydata(points.tolist(), [], faces)
	thing = bpy.data.objects.new('standing', mesh)
	bpy.context.scene.collection.objects.link(thing)
	return thing


def _track(said):
	"""A joint's poses as rows: its moves, its turns (quaternions, never the long way round) and its sizes, each nothing where no pose says one"""
	moves = turns = sizes = None
	if any('move' in each for each in said):
		moves = np.array([each.get('move', (0, 0, 0)) for each in said], 'f8')
	if any('turn' in each for each in said):
		turns = [Euler([math.radians(a) for a in each.get('turn', (0, 0, 0))]).to_quaternion() for each in said]
		for before, after in zip(turns, turns[1:]):
			if before.dot(after) < 0:
				after.negate()
		turns = np.array([tuple(turn) for turn in turns])
	if any('grow' in each for each in said):
		sizes = np.array([np.broadcast_to(each.get('grow', 1), 3) for each in said], 'f8')
	return moves, turns, sizes


def corner_ways(form):
	"""The way out at each corner of each face: shared with the faces round it that meet it at less than its crease, the bigger the more"""
	vertices = np.concatenate([np.array(face) for face in form.faces])
	lengths = np.array([len(face) for face in form.faces])
	face_of = np.repeat(np.arange(len(lengths)), lengths)
	first = np.cumsum(lengths) - lengths
	area = np.zeros((len(lengths), 3))
	for k in range(1, lengths.max() - 1):
		here = np.nonzero(lengths > k + 1)[0]
		a, b, c = (form.points[vertices[first[here] + step]] for step in (0, k, k + 1))
		area[here] += np.cross(b - a, c - a)
	way = unit(area)
	# (every pair of corners that are in one place)
	_, place = np.unique(np.round(form.points, 4), axis=0, return_inverse=True)
	spot = place.reshape(-1)[vertices]
	order = np.argsort(spot, kind='stable')
	counts = np.bincount(spot)
	counts = counts[counts > 0]
	begin = np.cumsum(counts) - counts
	each = np.repeat(counts, counts)
	within = np.arange(each.sum()) - np.repeat(np.cumsum(each) - each, each)
	one = order[np.repeat(np.arange(len(order)), each)]
	other = order[np.repeat(np.repeat(begin, counts), each) + within]
	meets = (way[face_of[one]] * way[face_of[other]]).sum(1) > math.cos(math.radians(form.crease))
	out = np.zeros((len(vertices), 3))
	np.add.at(out, one[meets], area[face_of[other[meets]]])
	return unit(np.where(np.linalg.norm(out, axis=1, keepdims=True) < 1e-12, way[face_of], out))


def _ways_on(corners):
	"""How big a texel is on each triangle; the ways the picture's right and down run on it, kept in `corners`"""
	places, spots = corners['at'], corners['spots']
	e1, e2 = places[:, 1] - places[:, 0], places[:, 2] - places[:, 0]
	u1, v1 = (spots[:, 1] - spots[:, 0]).T
	u2, v2 = (spots[:, 2] - spots[:, 0]).T
	twice = u1 * v2 - u2 * v1
	twice = np.where(np.abs(twice) < 1e-9, 1e-9, twice)[:, None]
	corners['right'] = unit((e1 * v2[:, None] - e2 * v1[:, None]) / twice).astype('f4')
	corners['down'] = unit((e2 * u1[:, None] - e1 * u2[:, None]) / twice).astype('f4')
	area = np.linalg.norm(np.cross(e1, e2), axis=1)
	return np.sqrt(np.clip(area / np.abs(twice[:, 0]), 1e-8, 1)).astype('f4')


def _merged(points, normals, uvs, weights, triangles, surfaces=None):
	"""Corners that are alike in everything made one, each with the four joints that move it most"""
	weights = np.pad(weights, ((0, 0), (0, max(0, 4 - weights.shape[1]))))
	order = np.argsort(-weights, 1, kind='stable')[:, :4]
	most = np.take_along_axis(weights, order, 1)
	most[most < 0.02] = 0
	most = np.round(most / most.sum(1, keepdims=True) * 255).astype(int)
	most[:, 0] += 255 - most.sum(1)
	order[most == 0] = 0
	used = np.zeros(len(points), bool)
	kept = {}
	for name, some in triangles.items():
		some = np.concatenate(some) if some else np.zeros((0, 3), int)
		a, b, c = (points[some[:, k]] for k in range(3))
		kept[name] = some[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-9]
		used[kept[name].reshape(-1)] = True
	rows = np.concatenate([np.round(points * 5000), np.round(normals * 60), np.round(uvs * 16384), order, most] + ([] if surfaces is None else [surfaces]), 1).astype('i8')
	rows[~used] = 0
	_, first, back = np.unique(rows, axis=0, return_index=True, return_inverse=True)
	back = back.reshape(-1)
	triangles = {name: back[some] for name, some in kept.items()}
	kept = {} if surfaces is None else dict(surfaces=surfaces[first])
	return dict(points=points[first], normals=normals[first], uvs=uvs[first], joints=order[first], weights=most[first], triangles=triangles, **kept)
