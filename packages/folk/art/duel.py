"""
The duel's clips (`acts/duel.py`), and a quick look at it:

  blender --background --factory-startup --python packages/folk/art/duel.py -- bake [ashka skarneth …]
  blender --background --factory-startup --python packages/folk/art/duel.py -- look out.jpg 4.4 5.6 24 [yaw=0 pitch=8 far=6 at=ashka lens=40]

`bake` writes `folk/<id>.duel.glb`: a clip for each part of the fight, over the place on the ground where their hips are: the film has every
fighter go along those (`ground_under`). `tell`
writes what the film has to know of it (`apps/oathbone/src/cinematics/duel/fight.json`): the blows, and where everybody's feet and blades are.
`look` draws frames of it, with no cloth, on one sheet.
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import numpy as np
from mathutils import Matrix, Quaternion, Vector

import acting
from acts import duel
from acts.player import upright
from acts.stage import TICK, OnStage, Stage, clip_of

WHO = {'ashka': ('cinderhart', 1.0), 'skarneth': ('skarneth', duel.TALL), 'orsen': ('tidesworn', 1.04), 'sylie': ('palewing', 1.0)}
TOLD = os.path.join(HERE, '..', '..', '..', 'apps', 'oathbone', 'src', 'cinematics', 'duel', 'fight.json')


def fought(only=None):
	"""The stage with the whole fight told on it"""
	stage = Stage()
	halves = duel.halves()
	names = list(dict.fromkeys(name for _, _, cast in halves for name in cast))
	for name in names:
		model, size = WHO[name]
		cast = acting.cast(model)
		who = stage.fighter(name, cast.armed, size, foe='ashka' if name == 'skarneth' else 'skarneth')
		who.cast, who.model = cast, model
	for part, _, cast in halves: part(stage, *(stage.fighters[name] for name in cast))
	stage.prepare(duel.LONG + .5)
	return stage


def brand_at(who, t):
	"""Where what she had in her hand is while it is not: (turn, place) on the stage"""
	keys = getattr(who, 'brand', None)
	if not keys or not keys[0][0] < t < keys[-1][0]: return None
	def held(t):
		world, place = who.pose(t)
		return (world['handslot.r'] @ who.rig.turns.get('handslot.r', Quaternion())), place['handslot.r']
	def spot(key):
		if key[1] is None: return held(key[0])
		(east, south, up), (a, b, c) = key[1:]
		return Quaternion((0, 0, 1), c) @ Quaternion((0, 1, 0), b) @ Quaternion((1, 0, 0), a), Vector((-east, south, up))
	i = max(i for i, key in enumerate(keys) if key[0] <= t)
	k = (t - keys[i][0]) / (keys[i + 1][0] - keys[i][0])
	(q, p), (r, s) = spot(keys[i]), spot(keys[i + 1])
	at = p.lerp(s, k)
	if keys[i + 1][1] and i == 0: at.z += .5 * 4 * k * (1 - k)
	return q.slerp(r if q.dot(r) >= 0 else -r, k), at


EVERY = .1


def ground_under(who, t, first):
	"""
	Where on the ground somebody's hips are, in straight lines from tenth to tenth of a second, as `tell` writes it (rounded as there): the film has
	the model go along it, and its clip is what the body does over that place. So the model is always where the body is seen
	"""
	i = int((t - first) / EVERY + 1e-6)
	k = (t - first) / EVERY - i
	(a, b, _), (c, d, _) = (who.joint(first + (i + n) * EVERY, 'hips') for n in (0, 1))
	east, south = round(a, 2) * (1 - k) + round(c, 2) * k, round(b, 2) * (1 - k) + round(d, 2) * k
	return Vector((-east, south, 0)) / who.size


# ================================================================ into files
def bake(names):
	stage = fought()
	for name in names or stage.fighters:
		who = stage.fighters[name]
		parts = sorted(((clip, a, b) for clip, a, b, cast in duel.CLIPS if name in cast), key=lambda part: part[1])
		rig = who.rig
		# (one long clip, so that cloth goes on through all of it; then cut)
		first, last = parts[0][1], parts[-1][2]
		whole = clip_of(who, 'whole', first, last).bake(OnStage(who))
		# (the wrist that goes over)
		acting.unsnapped(whole)
		whole.frames = [(turns, at - ground_under(who, first + k / whole.fps, first)) for k, (turns, at) in enumerate(whole.frames)]
		made = acting.File(rig)
		for clip, a, b in parts:
			i, j = round((a - first) * whole.fps), round((b - first) * whole.fps)
			one = clip_of(who, clip, a, b)
			one.long, one.frames = (j - i) / whole.fps, whole.frames[i:j + 1]
			slot = rig.turns.get('handslot.r', Quaternion()), rig['handslot.r'] - rig['hand.r']
			if any(brand_at(who, a + k / whole.fps) for k in range(j - i + 1)):
				said = []
				for k in range(j - i + 1):
					t = a + k / whole.fps
					gone = brand_at(who, t)
					if not gone:
						said.append(slot)
						continue
					world, place = who.pose(t)
					back = world['hand.r'].inverted()
					said.append((back @ gone[0], back @ (gone[1] - place['hand.r']) / who.size))
				one.loose['handslot.r'] = said
			made.clip(one)
		print('duel', name, 'KB', round(made.write(os.path.join(acting.OUT, who.model + '.duel.glb')) / 1024), flush=True)


def tell():
	stage = fought()
	stage.missed()
	every = EVERY
	tracks = {}
	for name, who in stage.fighters.items():
		a, b = min(a for _, a, _, cast in duel.CLIPS if name in cast), max(b for _, _, b, cast in duel.CLIPS if name in cast)
		rows = []
		for i in range(int((b - a) / every) + 1):
			t = a + i * every
			spots = [who.joint(t, joint) for joint in ('hips', 'head', 'foot.l', 'foot.r')] + [who.grip(t, .1), who.grip(t, duel.BLADES[name])]
			rows.append([round(v, 2) for spot in spots for v in spot])
		tracks[name] = dict(model=who.model, size=who.size, **{'from': a, 'every': every, 'at': rows})
	clips = [dict(name=clip, **{'from': a, 'until': b}, who=list(cast)) for clip, a, b, cast in duel.CLIPS]
	with open(TOLD, 'w') as out: json.dump(dict(long=duel.LONG, clips=clips, events=stage.events(), tracks=tracks), out, separators=(',', ':'))
	print('told', len(stage.told), 'events', round(os.path.getsize(TOLD) / 1024), 'KB')


# ================================================================ a look
def mesh_of(path):
	"""Points, triangles, joints and weights of a model, as Blender has them (z up)"""
	file, raw = acting.read(path)
	kinds = {5120: '<i1', 5121: '<u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
	wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
	def read(i):
		said = file['accessors'][i]
		view = file['bufferViews'][said['bufferView']]
		kind, n = np.dtype(kinds[said['componentType']]), wide[said['type']]
		step = view.get('byteStride') or kind.itemsize * n
		start = view.get('byteOffset', 0) + said.get('byteOffset', 0)
		rows = np.lib.stride_tricks.as_strided(np.frombuffer(raw, np.uint8, offset=start)[:step * said['count']], (said['count'], kind.itemsize * n), (step, 1))
		values = rows.copy().view(kind).reshape(said['count'], n).astype(float)
		return values / {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[said['componentType']] if said.get('normalized') else values
	names = [file['nodes'][i]['name'] for i in file['skins'][0]['joints']] if file.get('skins') else None
	points, faces, joints, weights, paint, base = [], [], [], [], [], 0
	for number, part in enumerate(p for m in file['meshes'] for p in m['primitives']):
		at = read(part['attributes']['POSITION'])
		points.append(np.stack([at[:, 0], -at[:, 2], at[:, 1]], 1))
		faces.append(read(part['indices']).astype(int).reshape(-1, 3) + base)
		paint.append(np.full(len(faces[-1]), number))
		if names:
			joints.append(read(part['attributes']['JOINTS_0']).astype(int))
			weights.append(read(part['attributes']['WEIGHTS_0']))
		base += len(at)
	node = next((n for n in file['nodes'] if 'mesh' in n), {})
	whole = np.concatenate(points)
	if not names and 'scale' in node: whole = whole * np.array([node['scale'][0], node['scale'][2], node['scale'][1]])
	if not names and 'translation' in node: whole = whole + np.array([node['translation'][0], -node['translation'][2], node['translation'][1]])
	return dict(points=whole, faces=np.concatenate(faces), paint=np.concatenate(paint), names=names, joints=np.concatenate(joints) if names else None, weights=np.concatenate(weights) if names else None)


class Drawn:
	COLOURS = {'ashka': (.85, .42, .18), 'skarneth': (.42, .36, .50), 'orsen': (.25, .55, .60), 'sylie': (.88, .86, .95)}

	def __init__(self, bpy, name, who):
		self.who = who
		self.body = mesh_of(os.path.join(acting.OUT, who.model + '.lod1.glb'))
		slot = who.cast.model.held[0]
		self.gear = mesh_of(os.path.join(acting.OUT, slot[0] + '.glb'))
		self.objects = []
		for part, colour in ((self.body, self.COLOURS[name]), (self.gear, (1, .95, .5) if name != 'skarneth' else (.9, .25, .3))):
			mesh = bpy.data.meshes.new(name)
			mesh.from_pydata(part['points'].tolist(), [], part['faces'].tolist())
			paint = bpy.data.materials.new(name)
			paint.diffuse_color = (*colour, 1)
			mesh.materials.append(paint)
			mesh.shade_smooth()
			thing = bpy.data.objects.new(name, mesh)
			bpy.context.scene.collection.objects.link(thing)
			self.objects.append(thing)

	def show(self, t):
		who, rig, size = self.who, self.who.rig, self.who.size
		world, place = who.pose(t)
		world, place = dict(world), dict(place)
		turns, spots = [], []
		for joint in rig.names:
			if joint not in world:
				parent = rig.joints[joint][0]
				world[joint], place[joint] = world[parent], place[parent] + world[parent] @ ((rig[joint] - rig[parent]) * size)
		for joint in self.body['names']:
			m = np.array(world[joint].to_matrix()) * size
			turns.append(m)
			spots.append(np.array(place[joint]) - m @ np.array(rig[joint]))
		turns, spots = np.array(turns), np.array(spots)
		points, joints, weights = self.body['points'], self.body['joints'], self.body['weights']
		out = np.zeros_like(points)
		for k in range(joints.shape[1]):
			out += weights[:, k:k + 1] * (np.einsum('nij,nj->ni', turns[joints[:, k]], points) + spots[joints[:, k]])
		gone = brand_at(who, t)
		q, p = gone or (world['handslot.r'] @ rig.turns.get('handslot.r', Quaternion()), place['handslot.r'])
		gear = self.gear['points'] @ (np.array(q.to_matrix()) * size).T + np.array(p)
		for thing, at in zip(self.objects, (out, gear)):
			thing.data.vertices.foreach_set('co', at.astype('f4').ravel())
			thing.data.update()


def look(out, a, b, count, **how):
	import bpy
	import subprocess
	for thing in list(bpy.data.objects): bpy.data.objects.remove(thing)
	stage = fought()
	stage.missed()
	scene = bpy.context.scene
	scene.render.engine = 'BLENDER_WORKBENCH'
	shade = scene.display.shading
	shade.light, shade.color_type, shade.show_cavity, shade.show_shadows = 'STUDIO', 'MATERIAL', True, True
	scene.render.resolution_x, scene.render.resolution_y = int(how.get('wide', 480)), int(how.get('high', 270))
	scene.render.image_settings.file_format = 'JPEG'
	if scene.world is None: scene.world = bpy.data.worlds.new('w')
	scene.world.color = (.12, .13, .16)
	ground = bpy.data.meshes.new('ground')
	lines = [((x, y, 0), (x + 1, y, 0), (x + 1, y + 1, 0), (x, y + 1, 0)) for x in range(-12, 12) for y in range(-12, 12)]
	ground.from_pydata([p for quad in lines for p in quad], [], [(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3) for i in range(len(lines))])
	for shade_ in (.30, .36):
		paint = bpy.data.materials.new('ground')
		paint.diffuse_color = (shade_, shade_, shade_, 1)
		ground.materials.append(paint)
	ground.polygons.foreach_set('material_index', [(i // 24 + i % 24) % 2 for i in range(len(lines))])
	scene.collection.objects.link(bpy.data.objects.new('ground', ground))
	camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
	scene.collection.objects.link(camera)
	scene.camera = camera
	camera.data.angle = math.radians(float(how.get('lens', 50)))
	drawn = {name: Drawn(bpy, name, who) for name, who in stage.fighters.items()}
	folder = out + '.d'
	os.makedirs(folder, exist_ok=True)
	files = []
	for i in range(int(count)):
		t = a + (b - a) * i / max(count - 1, 1)
		seen = []
		for name, one in drawn.items():
			here = any(x - .01 <= t <= y + .01 for _, x, y, cast in duel.CLIPS if name in cast)
			for thing in one.objects: thing.hide_render = not here
			if here:
				one.show(t)
				seen.append(Vector(one.who.joint(t, 'chest')))
		on = how.get('at')
		middle = Vector(stage.fighters[on].joint(t, 'chest')) if on else sum(seen, Vector()) / len(seen)
		middle = Vector((-middle.x, middle.y, middle.z * .5 + .55))
		yaw, pitch = math.radians(float(how.get('yaw', 0))), math.radians(float(how.get('pitch', 8)))
		# (looking north: from the south, which is +y of the rigs, with east to the right)
		away = Vector((math.sin(yaw) * math.cos(pitch), math.cos(yaw) * math.cos(pitch), math.sin(pitch))) * float(how.get('far', 5.2))
		camera.location = middle + away
		camera.rotation_euler = (-away).to_track_quat('-Z', 'Y').to_euler()
		scene.render.filepath = os.path.join(folder, f'{i:03}.jpg')
		bpy.ops.render.render(write_still=True)
		files.append((scene.render.filepath, f'{t:.2f}'))
	said = []
	for file, t in files: said += ['-label', t, file]
	subprocess.run(['magick', 'montage', '-font', '/System/Library/Fonts/Supplemental/Arial.ttf', *said, '-background', '#222', '-fill', 'white', '-pointsize', '15', '-tile', f"{how.get('tile', 6)}x", '-geometry', '+2+2', out])


if __name__ == '__main__':
	what, *more = sys.argv[sys.argv.index('--') + 1:]
	if what == 'bake': bake(more)
	elif what == 'tell': tell()
	elif what == 'look':
		out, a, b, count, *rest = more
		look(out, float(a), float(b), int(count), **dict(one.split('=') for one in rest))
