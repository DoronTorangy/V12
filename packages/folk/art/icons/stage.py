"""
The small lit scenes the icons are taken from. A shot is said in plain words (`shot(…)`), so it can be kept: as long as nothing of it is said otherwise, painting it
again does not draw it again.

	shot([folk('tidesworn', clip='Melee_2H_Attack_Chop', at=.45, turn=30)], aim='tip', sees=1.2, way=(20, -10), light='brinehold')

What can stand in it: `folk` (one of the people, made as fine as a poster wants them, in any moment of their clips or in a pose of their own), `gear` (what they
hold, alone), `file` (any finished model of `public/models/folk`: beasts, halls, the things of the spells) and `thing` (made for the icons: `props.py`).
Places are metres: x to the right, y away from who looks, z up. Turns are degrees.
"""
import hashlib
import json
import math
import os
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(HERE, '..', 'halls'))

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Euler, Matrix, Vector

import finery
import portraits
import posters
import props
import rounder
import things  # noqa: F401 (more props)
from model import OUT

FINE = 512
KEPT = os.path.join(os.environ.get('FOLK_WORK') or tempfile.gettempdir(), 'v12-folk-icons')
SAMPLES = 40

# what each people is made of when seen near: as `posters.PEOPLES` has it, for all five
WORN = dict(relief=1.3, weave=1, bare=.12, tone=dict(owner=(.80, 1.05), metal=(.74, .9), cloth=(.62, .85), hide=(.66, .75), hair=(.70, .9), skin=(.80, 1.0), wet=(.75, .9), rest=(.72, .85)))
PEOPLES = dict(
	brinehold=dict(posters.PEOPLES['brinehold'], tone={**WORN['tone'], 'owner': (.75, 1.1)}),
	coldforge=dict(WORN, owner='#a8532a', dirt='#3a2c26', rust=.35, iron='#1c1a1a', glow=7.0),
	windhollow=dict(WORN, owner='#b08a3e', dirt='#5a4c3a', rust=.30, iron='#2a2826', glow=5.0),
	mothveil=dict(WORN, owner='#6a56a8', dirt='#5a5266', rust=.05, iron='#2c2834', glow=6.0),
	dreadmarrow=dict(WORN, owner='#7a2c22', dirt='#2a2020', rust=.25, iron='#181618', glow=9.0),
)
# the lights: the strong one from the upper left, two from behind in the colour of their people, a little from below
LIGHTS = dict(
	brinehold=dict(key='#f2e6cc', rim='#b4d8cc', other='#5f9484', fill='#2c4640'),
	coldforge=dict(key='#ffd9b0', rim='#ff8a34', other='#ff5a1c', fill='#3a2a28'),
	windhollow=dict(key='#ffe9c4', rim='#cfe2f0', other='#e8b45a', fill='#3c4248'),
	mothveil=dict(key='#fff0d6', rim='#b69aff', other='#ffcf80', fill='#352a55'),
	dreadmarrow=dict(key='#ffe2cc', rim='#ff7a3a', other='#c22a1c', fill='#30242a'),
	neutral=dict(key='#ffe8c8', rim='#cfd8e4', other='#c9955a', fill='#34302e'),
)


# ================================================================ what can be said
def folk(who, clip=None, at=0.0, turn=0, place=(0, 0, 0), size=1.0, pose=None, holds=None, **more):
	"""One of the folk as the posters show them: every hair, pores, scars. `own`: what they are made of otherwise than their people (`PEOPLES`)"""
	return dict(kind='folk', who=who, clip=clip, at=at, turn=turn, place=place, size=size, pose=pose or {}, holds=holds, more=more)


def gear(name, place=(0, 0, 0), turn=(0, 0, 0), size=1.0, people='neutral'):
	return dict(kind='gear', name=name, place=place, turn=turn, size=size, people=people)


def file(name, clip=None, at=0.0, place=(0, 0, 0), turn=(0, 0, 0), size=1.0, people=None, **more):
	"""A finished model. `round`: made rounder, for who is seen near (`rounder.py`); `own`: the colour of what takes its owner's"""
	return dict(kind='file', name=name, clip=clip, at=at, place=place, turn=turn, size=size, people=people, **more)


def thing(name, place=(0, 0, 0), turn=(0, 0, 0), size=1.0, **more):
	return dict(kind='thing', name=name, place=place, turn=turn, size=size, more=more)


# ================================================================ putting it there
def held_under(root, place, turn, size):
	root.location = place
	root.rotation_euler = Euler([math.radians(a) for a in turn])
	root.scale = (size,) * 3 if isinstance(size, (int, float)) else size
	return root


def children(things, name, place, turn, size):
	root = posters.put(name + ' stands')
	for one in things:
		if one.parent is None: one.parent = root
	return held_under(root, place, turn, size)


def stand_folk(said):
	more = dict(said['more'])
	race = race_of(said['who'])
	own = more.pop('own', {})
	race = {**race, **own, 'tone': {**race['tone'], **own.get('tone', {})}}
	cast = dict(who=said['who'], dyed=False, at=said['place'][:2], up=said['place'][2], turn=said['turn'], size=said['size'], pose=said['pose'], clip=said['clip'], moment=said['at'], **more)
	if said['holds'] is not None: cast['holds'] = said['holds']
	spots = posters.person(cast, race)
	found = {'head': spots.get('face'), 'face': spots.get('face'), 'hand': spots.get('hands'), 'left': spots.get('left'), 'chest': spots.get('chest')}
	# (the far end of what is in the hand)
	hand = spots.get('hands')
	if hand:
		for held in [o for o in bpy.data.objects if o.parent and o.parent.name.startswith(said['who'] + ' stands') and o.name.split('.')[0] in GEAR]:
			places = np.array([held.matrix_world @ v.co for v in held.data.vertices])
			far = places[np.argmax(np.linalg.norm(places - np.array(hand), axis=1))]
			found.setdefault('tip', Vector(far))
	# (as big as one's head is with what is on it)
	found['size'] = finery.Body(said['who'], finery.dressed(said['who'], False)).rig.headhigh * said['size'] * 2.4
	return {key: value for key, value in found.items() if value is not None}


def race_of(who):
	with open(os.path.join(HERE, '..', '..', 'src', 'folk.json')) as told: known = json.load(told)
	return PEOPLES[{**known.get('town', {}), **known['folk']}[who]['race']]


GEAR = set(finery.gear.makers)


def stand_gear(said):
	made = finery.held(said['name'])
	people = PEOPLES.get(said['people'], WORN | dict(owner='#8a7a5a', dirt='#4a4036', rust=.4, iron='#24221f'))
	mesh = posters.mesh(said['name'], made, made['places'], made['ways'], posters.stuff(said['name'], made['sheets'], people))
	root = children([mesh], said['name'], said['place'], said['turn'], said['size'])
	bpy.context.view_layer.update()
	places = np.array([mesh.matrix_world @ Vector(p) for p in made['places'][::7]])
	grip = root.matrix_world @ Vector((0, 0, 0))
	return dict(hand=grip, tip=Vector(places[np.argmax(np.linalg.norm(places - np.array(grip), axis=1))]), middle=Vector(places.mean(0)))


def stand_file(said):
	name = said['name']
	halls = not os.path.exists(os.path.join(OUT, '..', '..', 'textures', 'folk', name + '_relief.webp'))
	if not halls:
		import view
		things = view.loaded(name, tuple(posters.linear(PEOPLES[said['people']]['owner'])) if said['people'] else (.35, .30, .24))
		for one in things: one.hide_render = one.type == 'MESH' and one.name.startswith('Icosphere')
		rig = next((o for o in things if o.type == 'ARMATURE'), None)
	else:
		before = set(bpy.data.objects)
		own = said.get('own') or portraits.OWN.get(said['people'])
		if rigged(name):
			_, rig, drawn, holders = portraits.stand(name, own)
			look = portraits.head_of(rig, drawn, holders)
		else:
			bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, name + '.glb'))
			rig = None
		things = [o for o in bpy.data.objects if o not in before]
	if rig and said['clip']:
		clip = next(a for a in bpy.data.actions if a.name.split('.')[0] == said['clip'] and a.users)
		rig.animation_data_create()
		rig.animation_data.action = clip
		if clip.slots: rig.animation_data.action_slot = clip.slots[0]
		first, last = clip.frame_range
		bpy.context.scene.frame_set(int(first + (last - first) * said['at']))
	for one in things:
		for slot in one.material_slots:
			for node in slot.material.node_tree.nodes if slot.material and slot.material.use_nodes else ():
				if node.type == 'BSDF_PRINCIPLED' and halls: node.inputs['Roughness'].default_value = .62
	if said.get('round'):
		bpy.context.view_layer.update()
		things += [one for one in rounder.round_all(things) if one not in things]
	root = children(things, name, said['place'], said['turn'], said['size'])
	bpy.context.view_layer.update()
	seen = bpy.context.evaluated_depsgraph_get()
	places = []
	for one in things:
		if one.type == 'MESH' and not one.hide_render: places += [np.array(one.evaluated_get(seen).matrix_world @ v.co) for v in one.evaluated_get(seen).data.vertices]
	places = np.array(places)
	low, high = np.percentile(places, 1, axis=0), np.percentile(places, 99, axis=0)
	found = dict(middle=Vector((low + high) / 2), top=Vector(places[places[:, 2].argmax()]), foot=Vector(((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, low[2])))
	found['size'] = float((high - low).max())
	if halls and rig: found.update(look=root.matrix_world @ look[0], looksize=look[1] * root.scale.x)
	if rig:
		for bone, key in (('head', 'head'), ('skull', 'head'), ('lids', 'face'), ('handslot.r', 'hand'), ('handslot.l', 'left'), ('chest', 'chest'), ('jaw', 'jaw')):
			if bone in rig.pose.bones: found[key] = rig.matrix_world @ rig.pose.bones[bone].head
	return found


def rigged(name):
	with open(os.path.join(OUT, name + '.glb'), 'rb') as glb: return b'"skins"' in glb.read(4_000_000)


def stand_thing(said):
	things, spots = props.make(said['name'], **said['more'])
	root = children(things, said['name'], said['place'], said['turn'], said['size'])
	bpy.context.view_layer.update()
	return {'middle': root.matrix_world @ Vector((0, 0, 0)), **{key: root.matrix_world @ Vector(at) for key, at in spots.items()}}


STANDS = dict(folk=stand_folk, gear=stand_gear, file=stand_file, thing=stand_thing)


# ================================================================ the light and the camera
def lit(kind, middle, size, more):
	"""The lamps stand about what is looked at, as far off as it is big: the light is the same on a ring and on a hall"""
	colours = {**LIGHTS[kind], **{k: v for k, v in more.items() if isinstance(v, str)}}
	power = {**dict(key_=95, rim_=230, other_=130, fill_=16, low_=0), **{k: v for k, v in more.items() if not isinstance(v, str)}}
	spots = dict(key=((-1.5, -1.7, 1.7), .7), rim=((1.7, 1.5, 1.3), .5), other=((-1.8, 1.7, .5), .5), fill=((1.6, -2.2, .1), 1.6), low=((.2, -1.2, -1.6), .8))
	way = Matrix.Rotation(more.get('turn', 0) and math.radians(more['turn']), 3, 'Z')
	for name, (at, wide) in spots.items():
		if not power[name + '_']: continue
		place = middle + way @ (Vector(at) * size)
		posters.lamp(name, colours.get(name, colours['other']), power[name + '_'] * size ** 2, place, middle, wide * size)
	air = bpy.context.scene.world.node_tree.nodes['Background']
	air.inputs['Color'].default_value = posters.tint(colours['fill'])
	air.inputs['Strength'].default_value = more.get('air', .42)


def stage(samples):
	scene = posters.stage(1, samples)
	scene.cycles.adaptive_threshold = .03
	scene.cycles.max_bounces = 4
	scene.render.film_transparent = True
	scene.render.resolution_x = scene.render.resolution_y = FINE
	scene.render.image_settings.color_mode = 'RGBA'
	return scene


def camera(scene, aim, sees, way, roll, lens, focus):
	eye = posters.put('camera', bpy.data.cameras.new('camera'))
	eye.data.lens, eye.data.sensor_fit, eye.data.sensor_width = lens, 'HORIZONTAL', 36
	side, up = (math.radians(a) for a in way)
	toward = Vector((math.sin(side) * math.cos(up), -math.cos(side) * math.cos(up), math.sin(up)))
	far = sees * lens / 36
	eye.location = aim + toward * far
	eye.rotation_euler = (toward.to_track_quat('Z', 'Y').to_matrix() @ Matrix.Rotation(math.radians(roll), 3, 'Z')).to_euler()
	eye.data.clip_start, eye.data.clip_end = far * .05, far * 20
	if focus:
		eye.data.dof.use_dof = True
		eye.data.dof.focus_distance = far
		eye.data.dof.aperture_fstop = focus * far / 3
	scene.camera = eye
	return eye


# ================================================================ taking it
def taken(what, aim=(0, 0, 0), sees=1.0, way=(0, 4), roll=0, lens=70, light='neutral', off=(0, 0), focus=0, lamps=None, samples=SAMPLES):
	"""
	What stands there, seen: its light (512 a side, linear), how much of each dot it covers, and where its spots are in the picture.
	`aim`: a place, or a spot of the first thing (or `(which, spot)`), moved by `off` (parts of the picture: right, up). `sees`: metres across (less than 0: times the first thing's size; `('looksize', 1)`: times that of its head).
	`way`: from how far round (degrees to the right) and how high one looks. `focus`: how soon what is nearer or further is blurred (0 never)
	"""
	said = dict(things=what, aim=aim, sees=sees, way=way, roll=roll, lens=lens, light=light, off=off, focus=focus, lamps=lamps, samples=samples)
	stamps = [stamp(one) for one in what]
	key = hashlib.sha1(repr((3, said, stamps)).encode()).hexdigest()[:20]
	path = os.path.join(KEPT, key + '.npz')
	if os.path.exists(path):
		os.utime(path)
		kept = np.load(path, allow_pickle=True)
		return dict(light=kept['light'].astype('f4'), there=kept['there'].astype('f4'), spots=kept['spots'].item())
	began = time.time()
	scene = stage(samples)
	found = [STANDS[one['kind']](one) for one in what]
	if isinstance(aim, str): middle = found[0][aim]
	elif isinstance(aim[1], str): middle = found[aim[0]][aim[1]]
	else: middle = Vector(aim)
	if isinstance(sees, tuple): sees = found[0][sees[0]] * sees[1]
	elif sees < 0: sees = -sees * found[0]['size']
	side, up = (math.radians(a) for a in way)
	right = Vector((math.cos(side), math.sin(side), 0))
	middle = middle - right * off[0] * sees - Vector((0, 0, off[1] * sees))
	lit(light, middle, sees, lamps or {})
	eye = camera(scene, middle, sees, way, roll, lens, focus)
	bpy.context.view_layer.update()
	raw = os.path.join(bpy.app.tempdir, 'icon.exr')
	scene.render.filepath = raw
	bpy.ops.render.render(write_still=True)
	image = bpy.data.images.load(raw)
	dots = np.empty(FINE * FINE * 4, 'f4')
	image.pixels.foreach_get(dots)
	dots = dots.reshape(FINE, FINE, 4)[::-1]
	there = np.clip(dots[..., 3], 0, 1)
	# (its light as if it were whole: the edge is mixed with what is behind it on the paper)
	light_ = dots[..., :3] / np.maximum(there, .02)[..., None]
	spots = {}
	for i, one in enumerate(found):
		for name, at in one.items():
			if name.endswith('size'): continue
			x, y, _ = world_to_camera_view(scene, eye, at)
			spots.setdefault(name, (x, 1 - y))
			spots[f'{name}.{i}'] = (x, 1 - y)
	os.makedirs(KEPT, exist_ok=True)
	np.savez_compressed(path, light=np.clip(light_, 0, 60).astype('f2'), there=there.astype('f2'), spots=np.array(spots, dtype=object))
	print('SHOT %s %.1f s' % (', '.join(str(one.get('who') or one.get('name')) for one in what), time.time() - began), flush=True)
	return dict(light=light_, there=there, spots=spots)


def stamp(one):
	"""What says that it has been made anew: a model's file, or how a thing of ours is written"""
	if one['kind'] == 'thing': return props.stamp(one['name'])
	about = os.stat(os.path.join(OUT, (one.get('who') or one['name']) + '.glb'))
	return about.st_size, int(about.st_mtime)


def shot(what, *said, **more):
	"""`taken`, where one thing alone is meant too"""
	return taken(what if isinstance(what, list) else [what], *said, **more)


def moved(seen, right, down):
	"""What was taken in the middle of its picture, laid elsewhere: parts of the picture"""
	by = round(down * FINE), round(right * FINE)
	def put(dots):
		out = np.zeros_like(dots)
		to = tuple(slice(max(0, b), FINE + min(0, b)) for b in by)
		of = tuple(slice(max(0, -b), FINE + min(0, -b)) for b in by)
		out[to] = dots[of]
		return out
	return dict(light=put(seen['light']), there=put(seen['there']), spots={name: (x + right, y + down) for name, (x, y) in seen['spots'].items()})


def framed(what, way=(0, 4), fill=.84, at=(.5, .5), roll=0, light='neutral', **more):
	"""A shot of all that stands there, whole: its middle at `at`, its longer side `fill` of the picture. Looked at from far off first, to see how big it is"""
	far = 7.0
	there = shot(what, (0, 0, 0), far, way, roll, light=light, samples=4)['there'] > .3
	rows, columns = np.flatnonzero(there.any(1)), np.flatnonzero(there.any(0))
	left, right, top, foot = columns[0] / FINE, (columns[-1] + 1) / FINE, rows[0] / FINE, (rows[-1] + 1) / FINE
	sees = max(right - left, foot - top) * far / fill
	side, up = (math.radians(a) for a in way)
	x, y = ((left + right) / 2 - .5) * far, (.5 - (top + foot) / 2) * far
	x, y = x * math.cos(math.radians(roll)) - y * math.sin(math.radians(roll)), x * math.sin(math.radians(roll)) + y * math.cos(math.radians(roll))
	aim = (round(x * math.cos(side), 3), round(x * math.sin(side), 3), round(y / max(math.cos(up), .3), 3))
	return shot(what, aim, round(sees, 3), way, roll, light=light, off=(at[0] - .5, .5 - at[1]), **more)
