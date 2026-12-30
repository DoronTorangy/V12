"""
A picture of each people, to stand for them wherever a race is shown (`apps/oathbone/public/images/peoples/<people>.webp`, and `<people>.small.webp`):
its hero in
front, two of its ordinary people behind, before a hint of where they live. (The small faces of the HUD are `icons/ideas/faces.py`.)

  blender --background --factory-startup --python packages/folk/art/posters.py -- [brinehold … | all] [draft] [size=.4] [samples=40] [out=<folder>]
  [only=tidesworn] [see=face]

`PEOPLES` says all there is to say of a picture: who, where, in which pose, what light. The people themselves are our models, made as fine as a picture wants
them (`finery.py`) and kept until their files change, so after a rework one command makes them all again.
`draft`: small and rough, to look at a pose. `only`: one of them alone. `see`: `face`, or `hands`, near.
Places are metres: x to the right in the picture, y away from who looks, z up.
"""
import functools
import math
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import bpy
import numpy as np
from mathutils import Matrix, Vector

import finery
import wear
from brush import blur, rgb, span

PICTURES = os.path.join(HERE, '..', '..', '..', 'apps', 'oathbone', 'public', 'images', 'peoples')
WIDE, HIGH = 1200, 1600

PEOPLES = {
	'brinehold': dict(
		cast=[
			# the king: both hands on the haft, the anchor over them, his weight on one leg, his chin down and his eyes half shut
			dict(who='tidesworn', dyed=False, at=(.10, 0), turn=18, size=1.04, sizes={'head': 1.20, 'hand.l': .93, 'hand.r': .93},
				 roll={'handslot.r': 50}, slide={'handslot.r': .06}, plain=['anchor_maul'], near=dict(dims={'cape': .82}), stirs={'cape': .035}, pose=dict(
				hip=(-.07, 0, -.02), hipr=(0, -8, -5), spn=(3, 2, 4), cst=(6, -4, 4), hed=(7, -8, -5), lids=(12, 0, 0),
				rh=(.16, .60, -.30), rw=(.36, .08, 1), rp=(1, -.4, -.7), grip=(1,), at=(0, -.26), lfree=(0,), lp=(1, -.2, -.6),
				lf=(.10, .18, 0), rf=(.04, -.04, 0), lfr=(0, 24, 0), rfr=(0, 14, 0))),
			# who holds the wall: the blade upright before the shoulder, the shell let down so far that the face is seen
			dict(who='shoalguard', dyed=False, at=(-.84, 1.15), turn=28, size=1.02, up=.10, near=dict(weather=.62), scar=((-.16, .20), (-.10, -.02)), pose=dict(
				hip=(.03, 0, -.04), hipr=(2, -10, 2), spn=(3, 2, 0), cst=(6, 2, -2), hed=(7, -18, 4), rh=(.30, .56, -.36), rw=(.16, .02, 1), rp=(1, -.7, -.5),
				lh=(.06, .52, -.78), lw=(.05, .05, 1), lp=(1, -.4, -.3))),
			# who hunts what is bigger than a boat: the harpoon at the ready, and no friend of yours
			dict(who='barbcaster', dyed=False, at=(.77, 1.15), turn=-28, size=1.02, up=.12, near=dict(weather=.60),
				scar=((.10, .24), (.15, .02), (.13, -.20)), pose=dict(
				hip=(.04, 0, -.03), hipr=(0, 6, 3), spn=(3, 0, -2), cst=(7, 0, -2), hed=(2, 24, -4), rh=(.20, .42, -.62), rw=(.55, .75, .55), rp=(1, -.5, -.6), grip=(1,))),
		],
		owner='#1f5a62', key='#ffdfba', rim='#79e0dc', fill='#2a5a66', fog='#2b6a70', back='ribs', air='spray', foot=.30, lights=dict(legs=48, low=80),
		wet=.7, soaked=.9, drops=1.0, salt=.45, rust=.22, green=.35, bare=.15, iron='#23282a',
		tone=dict(owner=(.62, 1.1), metal=(.62, .85), cloth=(.33, .55), hide=(.45, .45), hair=(.44, .9), skin=(.60, 1.0), wet=(.42, .8), rest=(.40, .55))),
	'dreadmarrow': dict(
		cast=[
			# the Promisemaker: in no hurry. The jaw that is his blade over his shoulder, the other hand open: come and ask
			dict(who='skarneth', dyed=False, at=(-.05, 0), turn=12, size=1.0, sizes={'head': 1.18}, face=False, hair=False, without=['halo'], pose=dict(
				hip=(-.05, 0, -.05), hipr=(0, -10, -3), spn=(3, 2, 2), cst=(6, 2, 3), nck=(2, 0, 0), hed=(2, -6, -5), rh=(.36, .40, -.50), rw=(.30, .04, 1),
					rp=(.9, -.6, -.4), rfree=(0,),
				lh=(.16, .56, -.60), lfree=(1,), lp=(.9, -.5, -.4))),
			# what crawls before him
			dict(who='fleshhook', dyed=False, at=(-.70, -.45), turn=16, size=.86, up=.0, face=False, hair=False, clip='Idle_A', moment=.3,
				near=dict(dims={'jaw': .9}), pose=dict(nck=(4, 6, 0), hed=(4, 24, 8))),
			# and whom it killed, up again
			dict(who='shoalguard.unburied', dyed=False, at=(.76, .16), turn=-20, size=1.0, up=.04, near=dict(weather=1.0, weave=1, flush=.2, char=.35), pose=dict(
				hip=(.05, 0, -.06), hipr=(4, 10, 5), spn=(6, 0, -5), cst=(10, 4, -6), hed=(-10, 6, 4), rh=(.34, .22, -.80), rw=(.25, .85, -.25), rp=(1, -.7, -.5),
				lh=(.10, .46, -.78), lw=(.05, .05, 1), lp=(1, -.4, -.3))),
		],
		owner='#7a2c22', key='#ffe2cc', rim='#ff6a2c', fill='#30242a', fog='#7a2812', back='ash', air='cinders', foot=.40, camera=dict(at=1.57,
			sees=2.56), lights=dict(legs=60, faces=(16, 4, 24), far=2600, rim=420, rim2=300),
		char=1.0, wet=.25, weave=0, dirt='#2a2020', rust=.35, iron='#181618', bare=.2, glow=3.6,
		tone=dict(owner=(.36, 1.0), metal=(.60, .85), cloth=(.36, .7), hide=(.45, .7), hair=(.45, .9), skin=(.55, .9), wet=(.6, .9), rest=(.56, 1.05))),
	'coldforge': dict(
		cast=[
			# the mother of her people: the brand stands on its point before her, both hands on it, and she will not step aside
			dict(who='cinderhart', dyed=False, at=(.04, 0), turn=12, size=1.04, sizes={'head': 1.10}, near=dict(weather=.45, dims={'cape': .8}),
				stirs={'cape': .035}, slide={'handslot.r': .21}, pose=dict(
				hip=(-.06, 0, -.02), hipr=(0, -6, -4), spn=(2, 2, 3), cst=(3, -2, 3), hed=(8, -6, -5), lids=(10, 0, 0),
				rh=(-.26, .58, -.52), rw=(-.04, .08, -1), rp=(1, -.3, -.5), rfree=(0,), grip=(1,), at=(0, -.13), lfree=(0,), lp=(1, -.3, -.5),
				lf=(.08, .16, 0), rf=(.05, -.05, 0), lfr=(0, 22, 0), rfr=(0, 16, 0))),
			# a kiln that walks
			dict(who='kilnback', dyed=False, at=(-.82, 1.25), turn=26, size=.98, up=.14, face=False, near=dict(dims={'head': .45}), pose=dict(
				hip=(.02, 0, -.08), hipr=(4, -6, 0), spn=(4, 0, 0), cst=(8, 0, -2), hed=(10, -12, 5), rh=(.40, .56, -.50), rw=(.25, .10, 1), lh=(.36, .40, -.74),
					lw=(.05, .9, .25))),
			# who blows doors in
			dict(who='slagbarrel', dyed=False, at=(.67, .34), turn=-10, size=.96, up=.06, near=dict(weather=.9), pose=dict(
				hip=(.04, 0, -.04), hipr=(2, 6, 3), spn=(2, 0, -2), cst=(5, 0, -2), hed=(3, 6, -4), rh=(-.12, .44, -.66), rw=(-.58, .32, .72))),
		],
		owner='#a8532a', key='#ffd9b0', rim='#ff8a34', fill='#3a2a28', fog='#a8420f', back='furnace', air='sparks', foot=.35, camera=dict(at=1.38,
			sees=2.12), lights=dict(legs=30, rim=440, key=255, faces=(3.5, 4, 13)),
		wet=.05, dirt='#3a2c26', rust=.35, iron='#1c1a1a', bare=.25, glow=7.0,
		tone=dict(owner=(.62, 1.0), metal=(.40, .85), cloth=(.38, .8), hide=(.40, .75), hair=(.40, .95), skin=(.66, 1.0), wet=(.55, .9), rest=(.55, .8))),
	'windhollow': dict(
		cast=[
			# the head of the herds, his crook beside him like a gatepost
			dict(who='stormshepherd', dyed=False, at=(-.02, 0), turn=26, size=1.0, sizes={'head': 1.10}, near=dict(weather=.55,
				dims={'hips': .45, 'upperleg': .55, 'cape': .5}), slide={'handslot.r': -.10}, pose=dict(
				hip=(.05, 0, -.03), hipr=(0, -4, 4), spn=(4, -3, -3), cst=(6, -4, -3), hed=(6, -14, 4), lids=(3, 0, 0),
				rh=(.30, .56, -.34), rw=(.10, .03, 1), rp=(1, -.5, -.6), rfree=(0,), lh=(.20, .16, -.92), lfree=(1,), lp=(1, -.7, -.1),
				lf=(.06, .02, 0), rf=(.10, .16, 0), lfr=(0, 16, 0), rfr=(0, 26, 0))),
			dict(who='gustcleaver', dyed=False, at=(-.88, 1.15), turn=26, size=1.0, up=.12, near=dict(weather=.9), scar=((.12, .22), (.10, .0), (.18, -.18)), pose=dict(
				hip=(.03, 0, -.05), hipr=(2, -8, 2), spn=(3, 2, 0), cst=(6, 2, -2), hed=(8, -14, 4), rh=(.36, .52, -.30), rw=(.20, .05, 1), rp=(1, -.7, -.5),
				lh=(.10, .50, -.72), lw=(.05, .05, 1), lp=(1, -.4, -.3))),
			dict(who='skyquiver', dyed=False, at=(.85, .95), turn=-26, size=1.02, up=.16, near=dict(weather=.6), pose=dict(
				hip=(.04, 0, -.03), hipr=(0, 6, 3), spn=(2, 0, -2), cst=(4, 0, -2), hed=(4, 22, -4), lh=(.22, .52, -.44), lw=(-.10, .10, 1), lp=(1, -.5, -.4),
					rh=(.20, .40, -.70), rfree=(.3,))),
		],
		owner='#b08a3e', key='#ffe9c4', rim='#d8e4ee', fill='#3c4248', fog='#7a7352', back='storm', air='rain', foot=.45, flush=.30, lights=dict(legs=14,
			key=290, rim=290), camera=dict(at=1.46, sees=2.40),
		wet=.45, soaked=.5, drops=.6, dirt='#5a4c3a', rust=.30, iron='#2a2826', bare=.15, glow=5.0,
		tone=dict(owner=(.62, 1.0), metal=(.62, .85), cloth=(.36, .8), hide=(.34, .8), hair=(.38, .9), skin=(.56, .62), wet=(.5, .9), rest=(.42, .8))),
	'mothveil': dict(
		cast=[
			# the whitest thing in the wood
			dict(who='palewing', dyed=False, at=(.05, 0), turn=14, size=1.12, sizes={'head': 1.10},
				near=dict(weather=.14, flush=.5, dyes={'hair': '#f0ece4'}), pose=dict(
				hip=(-.05, 0, -.02), hipr=(0, -10, -4), spn=(2, 2, 3), cst=(3, 2, 3), hed=(10, -8, -6), lids=(8, 0, 0), lf=(.06, .16, 0), rf=(.05, -.05, 0),
				rh=(.14, .56, -.52), rw=(.34, .06, 1), rp=(1, -.4, -.6), grip=(1,), at=(0, -.20), lp=(1, -.2, -.6),
				held_up={'cape.fore.l': (0, 0, -16), 'cape.fore.r': (0, 0, 16)})),
			dict(who='duskregent', dyed=False, at=(-.62, .40), turn=22, size=.86, up=.0, near=dict(weather=.6, flush=.5, dyes={'hair': '#a8a0ae'}), pose=dict(
				hip=(.02, 0, -.03), spn=(3, 0, 0), cst=(7, 0, -2), hed=(-3, -14, 3), lids=(10, 0, 0), rh=(.36, .52, -.30), rw=(.08, .05, 1), rfree=(0,),
					lh=(.10, .56, -.40), lfree=(.7,))),
			dict(who='duskneedle', dyed=False, at=(.76, .36), turn=-24, size=1.06, up=.04, near=dict(weather=.6, flush=.6), pose=dict(
				hip=(.04, 0, -.03), hipr=(0, 6, 3), cst=(4, 0, -2), hed=(4, 20, -4), lh=(.22, .52, -.42), lw=(-.10, .10, 1), lp=(1, -.5, -.4),
					rh=(.20, .40, -.70), rfree=(.3,))),
		],
		owner='#6a56a8', key='#fff0d6', rim='#c4a0ff', fill='#3a2a55', fog='#6c3f9c', back='lanterns', air='dust', foot=.45, lights=dict(legs=0, key=230,
			rim=420, rim2=330, low=110, faces=(5.5, 14, 13)), camera=dict(at=1.44, sees=2.36),
		wet=.10, dirt='#5a5266', rust=.05, iron='#2c2834', bare=.10, glow=6.0,
		tone=dict(owner=(.62, 1.0), metal=(.62, .85), cloth=(.30, 1.0), hide=(.32, .9), hair=(.95, .9), skin=(.62, .9), wet=(.45, .9), rest=(.32, 1.0))),
}

# the camera: how high it stands, how far off, what it looks at, and how much it sees (metres, from the top of the picture to its foot)
CAMERA = dict(high=1.15, far=8.0, at=1.42, sees=2.30, lens=85, stop=2.6)


# ================================================================ small things
def linear(colour):
	c = np.asarray(rgb(colour))
	return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def tint(colour, much=1.0): return (*(linear(colour) * much).tolist(), 1.0)


def put(thing, data=None, at=(0, 0, 0)):
	"""An object of `data` into the scene"""
	made = bpy.data.objects.new(thing, data)
	made.location = at
	bpy.context.scene.collection.objects.link(made)
	return made


def look(thing, at, way='-Z', up='Y'):
	thing.rotation_euler = (Vector(at) - thing.location).to_track_quat(way, up).to_euler()


def only_seen(thing):
	"""Seen by the camera, and nothing else knows of it"""
	for how in ('diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(thing, 'visible_' + how, False)


class Nodes:
	"""A material said in a few lines"""
	def __init__(self, name):
		self.material = bpy.data.materials.new(name)
		self.material.use_nodes = True
		self.tree = self.material.node_tree
		self.tree.nodes.clear()

	def add(self, kind, out=0, **said):
		"""A node: its settings by their names, its inputs by theirs (a space is `_`), or `i0`, `i1` … by their place"""
		node = self.tree.nodes.new('ShaderNode' + kind)
		inputs = {}
		for name, value in said.items():
			if name[0] == 'i' and name[1:].isdigit(): inputs[int(name[1:])] = value
			elif name.replace('_', ' ') in node.inputs: inputs[name.replace('_', ' ')] = value
			else: setattr(node, name, value)
		for name, value in inputs.items(): self.join(value, node.inputs[name])
		return node.outputs[out]

	def join(self, value, socket):
		if isinstance(value, bpy.types.NodeSocket): self.tree.links.new(value, socket)
		else: socket.default_value = value

	def sum(self, how, a, b=0.0, c=0.0): return self.add('Math', operation=how, i0=a, i1=b, i2=c)

	def clouds(self, where, scale, detail=6.0, low=.4, high=.7, seed=0.0, rough=.6):
		"""0 to 1, in patches"""
		noise = self.add('TexNoise', Vector=self.add('VectorMath', operation='ADD', i0=where, i1=(seed, seed * .7, -seed)),
			Scale=scale, Detail=detail, Roughness=rough)
		return self.add('MapRange', interpolation_type='SMOOTHSTEP', Value=noise, From_Min=low, From_Max=high)

	def mix(self, much, a, b, how='MIX'):
		node = self.tree.nodes.new('ShaderNodeMix')
		node.data_type, node.blend_type = 'RGBA', how
		self.join(much, node.inputs[0])
		self.join(a, node.inputs[6])
		self.join(b, node.inputs[7])
		return node.outputs[2]

	def done(self, surface):
		out = self.tree.nodes.new('ShaderNodeOutputMaterial')
		self.join(surface, out.inputs['Surface'])
		return self.material


# ================================================================ what they are made of
def image(name, red, green=None, blue=None, fine=False):
	"""A sheet for Blender: rows from the top down here, from the foot up there"""
	high, wide = red.shape
	dots = np.ones((high, wide, 4), 'f4')
	for i, one in enumerate((red, green, blue)): dots[..., i] = red if one is None else one
	made = bpy.data.images.new(name, wide, high, alpha=False, float_buffer=fine)
	made.colorspace_settings.name = 'Non-Color'
	made.pixels.foreach_set(dots[::-1].reshape(-1))
	made.update()
	return made


def drawn(name, sheets, race):
	"""The sheets of one of them as pictures: its colours (the owner's laid in, metal dulled), its relief, and what it is made of"""
	colour = np.clip(sheets['colour'], 0, 1)
	light = colour @ np.array((.3, .59, .11), 'f4')
	owner = sheets['owner'] > .5
	if owner.any():
		# (as the game lays it on worn cloth, `teamPainted`: what is grey takes it, a stain keeps its own colour)
		laid = np.clip(rgb(race['owner']) * (light / .66)[..., None], 0, 1)
		own = .34 + .66 * span(1 - colour.min(-1) / np.maximum(colour.max(-1), .001), .30, .55)
		colour = np.where(owner[..., None], laid + (colour - laid) * own[..., None], colour)
	# (hair, or anything else, in a colour of its own: `dyes`, stuff → colour)
	for stuff, own in race.get('dyes', {}).items():
		part = np.clip(sheets[stuff], 0, 1)[..., None]
		among = float((light * part[..., 0]).sum() / max(part.sum(), 1))
		colour = colour + (np.clip(rgb(own) * (.35 + .65 * light / max(among, .02))[..., None], 0, 1) - colour) * part
	grey = (colour @ np.array((.3, .59, .11), 'f4'))[..., None]
	# (they were painted to be told apart from far away: near, in the dark, that is too gay. Each stuff is dulled in its own measure: how light, how much colour)
	left = np.ones(light.shape, 'f4')
	sheets = dict(sheets, owner=sheets['owner'] * np.clip(sheets['cloth'], 0, 1))
	value, hue = np.zeros(light.shape, 'f4'), np.zeros(light.shape, 'f4')
	for stuff in ('metal', 'skin', 'hair', 'wet', 'owner', 'hide', 'cloth', 'rest'):
		part = left if stuff == 'rest' else left * np.clip(sheets[stuff], 0, 1)
		value += part * race['tone'][stuff][0]
		hue += part * race['tone'][stuff][1]
		left = left - part
	# (the shadows of the drawing are violet: here the light has its own)
	turn, much, _ = wear.hue(colour)
	violet = span(np.abs(turn - .70), .16, .08) * np.clip(1 - sheets['skin'], 0, 1)
	hue = hue * (1 - .75 * violet)
	colour = linear(grey + (colour - grey) * hue[..., None]) * value[..., None]
	colour = np.clip(colour, 0, 1) ** (1 / 2.2)
	rough = np.full(light.shape, .82, 'f4')
	for stuff, how in (('cloth', .96), ('hide', .74), ('hair', .52), ('skin', .56), ('metal', .40), ('wet', .10)):
		rough = rough + (how - rough) * np.clip(sheets[stuff], 0, 1)
	# (where dirt stays, and what is rubbed: what stands up a hair over what is round it)
	corner = span(sheets['open'], .60, .22) if 'open' in sheets else np.zeros(light.shape, 'f4')
	deep = blur(sheets['high'], 5.0 * len(light) / 2048) - sheets['high']
	edge = span(sheets['high'] - blur(sheets['high'], 3.0 * len(light) / 2048), .0002, .0013)
	return dict(colour=image(name + ' colour', colour[..., 0], colour[..., 1], colour[..., 2]), high=image(name + ' high', sheets['high'], fine=True),
		made=image(name + ' made', sheets['metal'], sheets['skin'], rough), more=image(name + ' more', sheets['cloth'], sheets['hair'], sheets['wet']),
		light=image(name + ' light', sheets['shine'], sheets['there'], sheets.get('smoke')), use=image(name + ' use', corner, edge, span(deep, .0002, .0014)))


def features(n, where, face, scar=()):
	"""What is told by where it is on a face: how near an eye it is, the nose, an ear (0 to 1 each), and on a scar; all none for who has no face to show"""
	if not face: return dict(eye=0.0, nose=0.0, ear=0.0, ball=0.0, scar=0.0, brow=0.0)
	high = face['high']
	def near(spot, full, none):
		off = n.add('VectorMath', out=1, operation='DISTANCE', i0=where, i1=spot)
		return n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=off, From_Min=none * high, From_Max=full * high)
	def either(spots, full, none): return n.sum('MAXIMUM', *(near(spot, full, none) for spot in spots))
	found = dict(eye=either(face['eyes'], .07, .17), ball=either(face['eyes'], .10, .13), nose=near(face['nose'], .03, .13), ear=either(face['ears'], .10, .24))
	# (lines lie across the forehead, and nowhere else so deep)
	up = n.add('SeparateXYZ', Vector=where).node.outputs[2]
	eye = face['eyes'][0][2]
	found['brow'] = n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=up, From_Min=eye + .09 * high, From_Max=eye + .20 * high)
	# (a scar: a line said in heads from between the eyes, to their left and up, looked at from the front)
	off = 1.0
	flat = n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(1, 0, 1))
	shaken = n.add('TexNoise', out=1, Vector=where, Scale=90.0, Detail=2.0)
	flat = n.add('VectorMath', operation='ADD', i0=flat, i1=n.add('VectorMath', operation='MULTIPLY', i0=shaken, i1=(.006, 0, .003)))
	for one, two in zip(scar, scar[1:]):
		a, b = (Vector((x * high + .003, 0, face['eyes'][0][2] + z * high + .0015)) for x, z in (one, two))
		way = b - a
		by = n.add('VectorMath', operation='SUBTRACT', i0=flat, i1=a)
		along = n.add('Clamp', Value=n.sum('DIVIDE', n.add('VectorMath', out=1, operation='DOT_PRODUCT', i0=by, i1=way), way.length_squared))
		here = n.add('VectorMath', operation='SCALE', i0=way, Scale=along)
		off = n.sum('MINIMUM', off, n.add('VectorMath', out=1, operation='DISTANCE', i0=by, i1=here))
	found['scar'] = n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=off, From_Min=.0036, From_Max=.0010) if scar else 0.0
	return found


def stuff(name, sheets, race, face=None, scar=(), combed=False):
	"""
	The material of one of them: what the drawing says, and what can only be seen near: pores, threads, scratches, dirt, rust, salt, drops.
	`face`: where its parts are (`finery.face_of`). `combed`: single hairs lie over the locks, which are their shadow then
	"""
	n = Nodes(name)
	pictures = drawn(name, sheets, race)
	where = n.add('Attribute', out=1, attribute_name='rest')
	read = lambda key, how='Linear': n.add('TexImage', image=pictures[key], interpolation=how, extension='EXTEND')
	parted = lambda key: n.add('SeparateColor', Color=read(key)).node.outputs
	times = lambda *all_: functools.reduce(lambda a, b: n.sum('MULTIPLY', a, b), all_)
	plus = lambda *all_: functools.reduce(lambda a, b: n.sum('ADD', a, b), all_)
	less = lambda a: n.sum('SUBTRACT', 1.0, a)
	metal, skin, rough = parted('made')
	cloth, hair, wet = parted('more')
	shine, there, smoke = parted('light')
	corner, edge, deep = parted('use')
	at = features(n, where, face, scar)
	base = n.add('Gamma', Color=read('colour'), Gamma=2.2)
	bare = less(n.sum('MAXIMUM', skin, wet))
	darker = lambda much, by: n.mix(much, base, n.mix(1.0, base, by, 'MULTIPLY'))
	# ---- flesh: blood where it is thin, weather, dirt that stays in every line
	base = darker(times(skin, n.clouds(where, 21.0, 5.0, .40, .75, 2.0), .8), tint('#d8a694'))
	base = darker(times(skin, n.clouds(where, 34.0, 5.0, .48, .70, 9.0), .5), tint('#9a8f80'))
	red = n.sum('MINIMUM', plus(times(at['eye'], .75), times(at['nose'], .50), times(at['ear'], .7)), 1.0)
	base = darker(times(skin, red, n.clouds(where, 60.0, 4.0, .20, .65, 6.0), race.get('flush', 1.0)), tint('#b04a38'))
	base = darker(times(skin, deep, .9), tint('#4a332a'))
	base = darker(times(skin, n.clouds(where, 330.0, 2.0, .60, .74, 4.0), .45), tint('#7a5a4a'))
	base = n.mix(times(skin, at['scar'], .8), base, tint('#b98474', .62))
	# (`weather`: a life out of doors on a face that was drawn young: burnt in patches, soot and salt rubbed into it, tired about the eyes, run down by rain)
	weather = race.get('weather', 0)
	if weather:
		base = darker(times(skin, weather, .55), tint('#c09a86'))
		base = darker(times(skin, n.clouds(where, 17.0, 7.0, .40, .62, 27.0), .85 * weather), tint('#7a5c4a'))
		base = darker(times(skin, n.clouds(where, 62.0, 6.0, .50, .66, 33.0), .75 * weather), tint('#5c463a'))
		base = darker(times(skin, at['eye'], .80 * weather), tint('#6e4c4a'))
		ran = n.clouds(n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(85.0, 85.0, 9.0)), 1.0, 4.0, .54, .68, 37.0)
		base = darker(times(skin, ran, .60 * weather), tint('#55443a'))
	# ---- dirt in clouds, and where two things meet; metal gone green where it was wet longest
	dirt = times(n.clouds(where, 5.0, 9.0, .44, .72), plus(times(bare, .50), .25))
	dirt = n.sum('MINIMUM', plus(dirt, times(corner, plus(times(bare, .5), .35)), times(deep, bare, .45)), 1.0)
	base = n.mix(dirt, base, n.mix(1.0, base, tint(race.get('dirt', '#6b5a48'), .8), 'MULTIPLY'))
	turned = times(n.sum('MAXIMUM', n.clouds(where, 13.0, 8.0, .50, .66, 7.0), times(corner, .7)), metal, race.get('green', 0))
	base = n.mix(turned, base, tint(race.get('verdigris', '#3f7f74'), .45))
	# ---- what was laid over iron has gone in flakes: at the corners first, and in patches; rust and salt sit where water stood
	flaked = n.sum('MAXIMUM', n.clouds(where, 9.0, 12.0, .555, .575, 21.0, .68), times(corner, n.clouds(where, 40.0, 6.0, .42, .52, 8.0)))
	flaked = times(flaked, metal, race.get('bare', 0))
	base = n.mix(flaked, base, n.mix(n.clouds(where, 60.0, 6.0, .45, .70, 4.0), tint(race.get('iron', '#2a2826')), tint('#4a3224')))
	runs = n.clouds(n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(60.0, 60.0, 7.0)), 1.0, 5.0, .50, .72, 13.0)
	rust = n.sum('MAXIMUM', times(corner, n.clouds(where, 28.0, 7.0, .36, .56, 15.0)), times(runs, n.clouds(where, 6.0, 4.0, .48, .64, 16.0)))
	rust = times(rust, metal, race.get('rust', .8))
	base = n.mix(rust, base, n.mix(n.clouds(where, 120.0, 5.0, .35, .7), tint('#4a2413'), tint('#8a4a22')))
	salt = times(n.sum('MAXIMUM', deep, times(corner, .8)), n.clouds(where, 24.0, 8.0, .50, .62, 17.0), bare, plus(times(metal, .9), .1), race.get('salt', 0))
	base = n.mix(times(salt, .75), base, tint('#b3b0a2', .8))
	# ---- edges rubbed bright, and scratches; cloth and leather only paler where they are worn
	rubbed = times(edge, n.clouds(where, 30.0, 6.0, .36, .56, 5.0), plus(times(metal, .85), times(bare, .15)))
	lines = lambda way, seed: n.clouds(n.add('VectorMath', operation='MULTIPLY', i0=where, i1=way), 1.0, 3.0, .67, .72, seed, .5)
	scratched = times(n.sum('MAXIMUM', lines((260.0, 260.0, 9.0), 1.0), lines((14.0, 14.0, 300.0), 3.0)), metal)
	rubbed = n.sum('MAXIMUM', rubbed, times(scratched, .55))
	base = n.mix(rubbed, base, n.mix(.45, n.mix(1.0, base, (2.6, 2.6, 2.6, 1.0), 'MULTIPLY'), tint('#a8a49a')))
	soft = times(bare, less(metal), less(hair))
	base = n.mix(times(n.clouds(where, 7.0, 9.0, .52, .74, 23.0), soft, .16), base, n.mix(.5, base, tint('#8d877a', .7)))
	metal = times(metal, less(n.sum('MINIMUM', plus(times(turned, .9), rust, times(salt, .8)), 1.0)))
	# ---- the threads: two ways across each other, some thicker than others
	if race.get('weave', 1):
		x, y, z = n.add('SeparateXYZ', Vector=n.add('VectorMath', operation='ADD', i0=where, i1=n.add('VectorMath', operation='SCALE',
			i0=n.add('TexNoise', out=1, Vector=where, Scale=22.0, Detail=2.0), Scale=.010))).node.outputs
		over = n.sum('MULTIPLY', n.sum('SINE', times(plus(x, y), 1250.0)), n.sum('SINE', times(z, 1250.0)))
		woven = times(over, n.clouds(where, 45.0, 4.0, .25, .60, 3.0), soft, less(times(less(cloth), .7)))
	else: woven = 0.0
	base = n.mix(n.sum('MAXIMUM', times(woven, -.5), 0.0), base, n.mix(1.0, base, (.45, .45, .45, 1.0), 'MULTIPLY'))
	dim = n.add('Attribute', out=2, attribute_name='dim') if race.get('dims') else 0.0
	if race.get('dims'): base = n.mix(dim, base, n.mix(1.0, base, (.05, .05, .055, 1.0), 'MULTIPLY'))
	if combed: base = n.mix(times(hair, .72), base, n.mix(1.0, base, (.16, .13, .12, 1.0), 'MULTIPLY'))
	# ---- wet: in patches, from the hem up, and drops that stand on what takes no water
	damp = times(n.clouds(where, 4.0, 5.0, .40, .62, 3.0), race.get('wet', 0))
	tall = n.add('SeparateXYZ', Vector=n.add('NewGeometry')).node.outputs[2]
	tall = plus(tall, times(n.clouds(where, 7.0, 6.0, .2, .8, 31.0), .34))
	soaked = n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=tall, From_Min=.98, From_Max=.48)
	soaked = times(soaked, soft, race.get('soaked', 0))
	base = n.mix(soaked, base, n.mix(1.0, base, (.32, .33, .34, 1.0), 'MULTIPLY'))
	cells = n.tree.nodes.new('ShaderNodeTexVoronoi')
	n.join(where, cells.inputs['Vector'])
	n.join(125.0, cells.inputs['Scale'])
	size = n.add('SeparateColor', Color=cells.outputs['Color']).node.outputs[0]
	big = n.add('MapRange', Value=size, From_Min=.64, From_Max=1.0, To_Min=0.0, To_Max=.44)
	off = n.sum('DIVIDE', cells.outputs['Distance'], plus(big, .0001))
	drops = n.add('MapRange', interpolation_type='SMOOTHERSTEP', Value=off, From_Min=1.0, From_Max=.35)
	drops = times(drops, n.sum('GREATER_THAN', big, .02), n.clouds(where, 9.0, 3.0, .38, .52, 41.0))
	drops = times(drops, less(times(cloth, .85)), less(skin), less(hair), less(wet), race.get('drops', 0))
	base = n.mix(times(drops, .35), base, n.mix(1.0, base, (.5, .5, .5, 1.0), 'MULTIPLY'))
	worn = times(n.sum('SUBTRACT', n.clouds(where, 38.0, 8.0, .25, .75, 11.0), .45), .34)
	rough = plus(times(rough, less(times(damp, plus(times(metal, .35), .06)))), times(worn, bare))
	rough = plus(rough, times(n.sum('MINIMUM', plus(turned, dirt, flaked, rust, salt), 1.0), .30))
	# (skin is oily on the nose and over the brows, dry on the cheeks)
	rough = n.sum('SUBTRACT', rough, times(skin, n.clouds(where, 30.0, 4.0, .40, .70, 14.0), .14))
	if weather: rough = plus(rough, times(skin, .14 * weather))
	rough = n.sum('SUBTRACT', rough, times(soaked, .34))
	rough = n.add('Clamp', Value=n.sum('MAXIMUM', rough, times(wet, less(at['ball']), .42)), Min=.05, Max=1.0)
	# ---- its relief as it was painted, then what is finer than any drawing
	bump = n.add('Bump', Height=read('high', 'Cubic'), Strength=1.0, Distance=race.get('relief', 1.3))
	dented = times(n.add('TexNoise', Vector=where, Scale=15.0, Detail=3.0), metal)
	dented = plus(dented, times(n.clouds(where, 30.0, 3.0, .60, .72, 19.0), metal, -.35), times(rust, .10))
	bump = n.add('Bump', Height=dented, Strength=.75, Distance=.010, Normal=bump)
	if face:
		# (pores and the net of fine lines between them; across the forehead and under the eyes they run together into wrinkles)
		pores = n.add('TexVoronoi', Vector=where, Scale=520.0, feature='SMOOTH_F1')
		across = n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(26.0, 26.0, 210.0))
		folds = n.sum('ABSOLUTE', n.sum('SUBTRACT', n.add('TexNoise', Vector=across, Scale=1.0, Detail=2.0), .5))
		folds = n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=folds, From_Min=0.0, From_Max=.055)
		folds = times(folds, n.sum('MINIMUM', plus(times(at['brow'], .9), times(at['eye'], .8), .12 + .55 * weather), 1.0))
		bump = n.add('Bump', Height=times(plus(folds, times(at['scar'], -1.3)), skin), Strength=.8, Distance=.0016, Normal=bump)
		bump = n.add('Bump', Height=times(pores, skin), Strength=.55, Distance=.0009, Normal=bump)
		base = darker(times(skin, less(folds), .30, plus(at['brow'], at['eye'], weather)), tint('#6b4a3c'))
	# (`char`: skin that has been in the fire: split in fine cracks, blistered, soot in it)
	char = race.get('char', 0)
	if char:
		splits = []
		for scale, thin, seed in ((26.0, .030, 61.0), (70.0, .045, 67.0)):
			ridge = n.add('TexNoise', Vector=n.add('VectorMath', operation='ADD', i0=where, i1=(seed, seed, seed)), Scale=scale, Detail=5.0, Roughness=.62)
			splits.append(n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=n.sum('ABSOLUTE', n.sum('SUBTRACT', ridge, .5)), From_Min=0.0, From_Max=thin))
		whole = n.sum('MULTIPLY', *splits)
		blisters = n.clouds(where, 130.0, 3.0, .52, .72, 71.0)
		bump = n.add('Bump', Height=times(plus(whole, times(blisters, .5)), char), Strength=.9, Distance=.0026, Normal=bump)
		base = darker(times(less(whole), char, .8), tint('#2a201e'))
		base = darker(times(n.clouds(where, 12.0, 8.0, .42, .64, 73.0), char, .5), tint('#4a3e3c'))
		rough = n.sum('SUBTRACT', rough, times(blisters, char, .30))
	grain = times(n.add('TexNoise', Vector=where, Scale=420.0, Detail=3.0), plus(times(bare, .9), .1))
	along = n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(620.0, 620.0, 26.0))
	lock = times(n.add('TexNoise', Vector=along, Scale=1.0, Detail=3.0), hair, 3.0)
	bump = n.add('Bump', Height=plus(grain, times(woven, .38), lock), Strength=.60, Distance=.0013, Normal=bump)
	bump = n.add('Bump', Height=drops, Strength=1.0, Distance=.0022, Normal=bump)
	if race.get('dims'): soaked, damp, metal = (times(one, less(dim)) for one in (soaked, damp, metal))
	coat = plus(times(wet, plus(times(at['ball'], .8), .2)), times(damp, metal, .30), times(soaked, .25), drops)
	body = n.add('BsdfPrincipled', Base_Color=base, Metallic=times(metal, less(drops)), Roughness=rough, Normal=bump,
		Specular_IOR_Level=times(n.sum('SUBTRACT', .5, times(soft, .28)), less(dim)),
		Subsurface_Weight=times(skin, .75), Subsurface_Radius=(1.0, .30, .14), Subsurface_Scale=plus(.004, times(at['ear'], .014), times(at['nose'], .006)),
		Sheen_Weight=times(cloth, .10, less(dim)), Sheen_Roughness=.6, Coat_Weight=n.sum('MINIMUM', coat, 1.0), Coat_Roughness=.05)
	if sheets['shine'].max() > 0:
		body = n.add('AddShader', i0=body, i1=n.add('Emission', Color=base, Strength=times(shine, race.get('glow', 6.0))))
	if 'smoke' in sheets:
		# (smoke: thin, torn into clouds, and lit by what glows in it)
		thin = times(there, n.clouds(where, 11.0, 6.0, .30, .70, 51.0), race.get('smoke', .75))
		dark = n.add('BsdfPrincipled', Base_Color=base, Roughness=1.0, Specular_IOR_Level=0.0)
		if sheets['shine'].max() > 0: dark = n.add('AddShader', i0=dark, i1=n.add('Emission', Color=base, Strength=times(shine, race.get('glow', 6.0))))
		dark = n.add('MixShader', i0=thin, i1=n.add('BsdfTransparent'), i2=dark)
		body = n.add('MixShader', i0=n.sum('GREATER_THAN', smoke, .5), i1=body, i2=dark)
		there = n.sum('MAXIMUM', there, smoke)
	if sheets['there'].min() < .99:
		body = n.add('MixShader', i0=n.sum('GREATER_THAN', there, .4), i1=n.add('BsdfTransparent'), i2=body)
	return n.done(body)


def hairs(name, whose):
	"""The material of single hairs: the colour of the lock they lie on, each lighter or darker, the light running along them.
	`whose`: of whom the sheets are laid out already"""
	n = Nodes(name)
	base = n.add('Gamma', Color=n.add('TexImage', image=bpy.data.images[whose + ' colour'], extension='EXTEND'), Gamma=2.2)
	tone = n.add('Attribute', out=2, attribute_name='tone')
	by = n.sum('MULTIPLY_ADD', n.sum('POWER', tone, 1.6), 1.25, .42)
	base = n.mix(1.0, base, n.add('CombineColor', Red=by, Green=n.sum('MULTIPLY', by, .97), Blue=n.sum('MULTIPLY', by, .90)), 'MULTIPLY')
	where = n.add('Attribute', out=1, attribute_name='rest')
	base = n.mix(n.clouds(where, 9.0, 5.0, .45, .75, 3.0), base, n.mix(1.0, base, tint('#8a7458'), 'MULTIPLY'))
	return n.done(n.add('BsdfPrincipled', Base_Color=base, Roughness=.48, Specular_IOR_Level=.35))


# ================================================================ who is in it
def mesh(name, made, places, ways, material):
	if not np.isfinite(places).all(): raise ValueError(f'{name}: {(~np.isfinite(places)).any(axis=1).sum()} points are nowhere')
	data = bpy.data.meshes.new(name)
	faces = made['faces']
	data.vertices.add(len(places))
	data.vertices.foreach_set('co', places.astype('f4').reshape(-1))
	# (a triangle is written as four corners, its last one twice: what is modelled in clay is all triangles)
	# (and mirrored, wound the other way, its first two are the same)
	faces = np.where((faces[:, 0] == faces[:, 1])[:, None], faces[:, [1, 2, 3, 3]], faces)
	four = np.ones(faces.shape, bool)
	four[:, 3] = faces[:, 3] != faces[:, 2]
	corners = faces[four]
	data.loops.add(len(corners))
	data.loops.foreach_set('vertex_index', corners.astype('i4'))
	data.polygons.add(len(faces))
	data.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(four.sum(1))[:-1]]).astype('i4'))
	spots = data.uv_layers.new(name='spots')
	at = made['spots'][corners]
	spots.uv.foreach_set('vector', np.stack([at[:, 0], 1 - at[:, 1]], 1).astype('f4').reshape(-1))
	data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', made['places'].astype('f4').reshape(-1))
	if 'dim' in made: data.attributes.new('dim', 'FLOAT', 'POINT').data.foreach_set('value', made['dim'].astype('f4'))
	if 'tone' in made: data.attributes.new('tone', 'FLOAT', 'POINT').data.foreach_set('value', made['tone'].astype('f4'))
	data.materials.append(material)
	data.update(calc_edges=True)
	# (a face that names a point twice, or a way that is no number, does not fail in Blender: it takes the whole program down)
	data.validate(clean_customdata=False)
	data.shade_smooth()
	# (laid down as they are: `normals_split_custom_set_from_vertices` works them out anew for every corner and died in it, now and then,
	# on sound meshes of this size)
	data.attributes.new('custom_normal', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', sound_ways(name, data, ways).reshape(-1))
	return put(name, data)


def sound_ways(name, data, ways):
	"""Which way each point faces: as it was told, and as the surface itself does where that is no way at all"""
	ways = ways.astype('f4')
	lengths = np.linalg.norm(ways, axis=1)
	lost = ~np.isfinite(lengths) | (lengths < 1e-6)
	if lost.any():
		print(f'WAYS {name}: {lost.sum()} of {len(ways)} points faced nowhere')
		own = np.empty(len(ways) * 3, 'f4')
		data.vertex_normals.foreach_get('vector', own)
		ways[lost] = own.reshape(-1, 3)[lost]
	return ways / np.maximum(np.linalg.norm(ways, axis=1, keepdims=True), 1e-9)


def without_cloth(thing):
	"""A weapon without the strip that hangs from it: in the game it swings, here it would stand out like a board"""
	owner = thing['sheets']['owner']
	at = np.clip((thing['spots'] * len(owner)).astype(int), 0, len(owner) - 1)
	hangs = owner[at[:, 1], at[:, 0]] > .5
	return dict(thing, faces=thing['faces'][~hangs[thing['faces']].any(axis=1)])


def lacking(made, joints):
	"""Somebody without what hangs on `joints` (what their names begin with)"""
	hangs = sum(hanging(made, name) for name in joints) > .5
	return dict(made, faces=made['faces'][~hangs[made['faces']].any(axis=1)])


def hanging(made, name):
	"""How far each point hangs on the joints whose names begin with `name`, 0 to 1"""
	return made['weights'][:, [own.startswith(name) for own in made['names']]].sum(1)


def stirred(made, places, ways, joints):
	"""Cloth that hung as straight as a board: in folds, and its edge uneven.
	`joints`: what the names of its joints begin with → how far it goes out, in metres"""
	places, ways, rest = places.copy(), ways.copy(), made['places']
	for name, much in joints.items():
		weight = hanging(made, name)
		if not (weight > .05).any(): raise ValueError(f'nothing hangs on {name}')
		hangs = rest[weight > .5]
		down = np.clip((hangs[:, 2].max() - rest[:, 2]) / max(np.ptp(hangs[:, 2]), .01), 0, 1)
		x, y, z = rest.T
		slow = np.sin(z * 7.3 + 2.1 * np.sin(x * 5.1 + 1.0)) + .55 * np.sin(z * 17.0 + x * 11.0 + 2.0)
		deep = np.sin(x * 19.0 + 1.4 * np.sin(z * 4.7)) + .45 * np.sin(x * 41.0 + z * 9.0)
		by = (weight * down ** .7 * much)[:, None]
		places += by * np.stack([slow * .8 + .12 * np.sin(z * 31.0 + x * 5.0), deep, .20 * np.sin(x * 23.0 + 1.0)], 1)
		ways[weight > .3] = 0
	return places, ways


def person(said, race):
	"""One of the cast, posed, with what they hold. Gives where their eyes are. `near`: what is otherwise on them than on their people"""
	race = dict(race, **said.get('near', {}))
	made = finery.dressed(said['who'], said.get('dyed', True))
	if 'without' in said: made = lacking(made, said['without'])
	body = finery.Body(said['who'], made)
	stood = body.stands(said['pose'], said.get('clip'), said.get('moment', 0.0), said.get('wind', 0.0))
	sizes = said.get('sizes', {})
	places, ways = finery.posed(made, body, stood, sizes)
	if 'stirs' in said: places, ways = stirred(made, places, ways, said['stirs'])
	face = finery.face_of(made, body) if said.get('face', True) else None
	combed = None
	if said.get('hair', True):
		places = finery.rooted(made, places)
		combed = finery.strands(made, places, ways, face)
	# (`dims`: what lies in the dark though the light would find it, by its joints, 0 to 1)
	if race.get('dims'): made = dict(made, dim=np.clip(sum(hanging(made, name) * much for name, much in race['dims'].items()), 0, 1))
	things = [mesh(said['who'], made, places, ways, stuff(said['who'], made['sheets'], race, face, said.get('scar', ()), bool(combed)))]
	if combed: things.append(mesh(said['who'] + ' hair', *combed, hairs(said['who'] + ' hair', said['who'])))
	for name, slot in said.get('holds', body.held):
		thing = finery.held(name)
		if name in said.get('plain', ()): thing = without_cloth(thing)
		# (a haft is round: it may lie turned in the hand by `roll` degrees, and be held `slide` metres lower)
		rolled = np.array(Matrix.Rotation(math.radians(said.get('roll', {}).get(slot, 0)), 3, 'Z'))
		lower = np.array((0, 0, said.get('slide', {}).get(slot, 0)))
		turned = dict(thing, places=thing['places'] @ rolled.T + lower, ways=thing['ways'] @ rolled.T)
		things.append(mesh(name, thing, *finery.in_hand(turned, body, stood, slot, sizes), stuff(name, thing['sheets'], race)))
	root = put(said['who'] + ' stands', at=(*said['at'], said.get('up', 0.0)))
	root.rotation_euler.z = math.radians(said['turn'])
	root.scale = (said['size'],) * 3
	for thing in things: thing.parent = root
	bpy.context.view_layer.update()
	spots = {'face': ('head', (0, -.10, body.rig.headhigh * .5)), 'hands': ('handslot.r', (0, 0, 0)),
		'left': ('handslot.l', (0, 0, 0)), 'chest': ('chest', (0, -.15, .1))}
	return {key: root.matrix_world @ finery.middle(body, stood, joint, off) for key, (joint, off) in spots.items() if joint in stood[1]}


# ================================================================ where they are
def sheet(name, wide, high, at, material):
	"""A flat thing that looks at the camera"""
	data = bpy.data.meshes.new(name)
	data.from_pydata([(-wide / 2, 0, -high / 2), (wide / 2, 0, -high / 2), (wide / 2, 0, high / 2), (-wide / 2, 0, high / 2)], [], [(0, 1, 2, 3)])
	data.uv_layers.new(name='spots').uv.foreach_set('vector', (0, 0, 1, 0, 1, 1, 0, 1))
	data.materials.append(material)
	made = put(name, data, at)
	only_seen(made)
	return made


def mist(name, colour, strength, much, at, wide=9.0, high=5.0, scale=.9, seed=0.0, low=0.0, top=1.0, stretch=1.7):
	"""A bank of fog: thick at its foot, gone at its top, in clouds"""
	n = Nodes(name)
	spot = n.add('SeparateXYZ', Vector=n.add('TexCoord', out=2)).node.outputs
	where = n.add('VectorMath', operation='MULTIPLY', i0=n.add('TexCoord', out=3), i1=(1.0, 1.0, stretch))
	clouds = n.clouds(where, scale, 7.0, .34, .74, seed, .55)
	rise = n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=spot[1], From_Min=top, From_Max=low)
	sides = n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=spot[0], From_Min=0.0, From_Max=.18)
	sides = n.sum('MULTIPLY', sides, n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=spot[0], From_Min=1.0, From_Max=.82))
	thick = n.sum('MULTIPLY', n.sum('MULTIPLY', n.sum('MULTIPLY', clouds, rise), sides), much)
	sheet(name, wide, high, at, n.done(n.add('MixShader', i0=thick, i1=n.add('BsdfTransparent'), i2=n.add('Emission', Color=tint(colour), Strength=strength))))


def glow(name, colour, strength, at, wide, high):
	"""Light in the air, far behind"""
	n = Nodes(name)
	off = n.add('VectorMath', operation='SUBTRACT', i0=n.add('TexCoord', out=2), i1=(.5, .5, 0))
	near = n.add('MapRange', interpolation_type='SMOOTHERSTEP', Value=n.add('VectorMath', out=1, operation='LENGTH', i0=off), From_Min=.5, From_Max=0.0)
	near = n.sum('MULTIPLY', near, n.sum('ADD', .55, n.sum('MULTIPLY', n.clouds(n.add('TexCoord', out=3), .8, 6.0, .3, .75, 5.0), .45)))
	shine = n.add('Emission', Color=tint(colour), Strength=n.sum('MULTIPLY', near, strength))
	sheet(name, wide, high, at, n.done(n.add('AddShader', i0=n.add('BsdfTransparent'), i1=shine)))


def pipe(name, points, thick, material, sharp=False):
	"""Something long and bent (`sharp`: broken from point to point); `points`: x, y, z, how thick there (1 is `thick`)"""
	line = bpy.data.curves.new(name, 'CURVE')
	line.dimensions, line.bevel_depth, line.bevel_resolution, line.use_fill_caps = '3D', thick, 4, True
	path = line.splines.new('POLY' if sharp else 'NURBS')
	path.points.add(len(points) - 1)
	for point, (x, y, z, r) in zip(path.points, points): point.co, point.radius = (x, y, z, 1), r
	if not sharp: path.use_endpoint_u, path.order_u, path.resolution_u = True, 4, 16
	line.materials.append(material)
	return put(name, line)


def old_wood(colour='#2c2620', other='#1d3432'):
	n = Nodes('old wood')
	where = n.add('TexCoord', out=3)
	rough = n.add('TexNoise', Vector=n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(9.0, 9.0, 1.6)), Scale=2.2, Detail=9.0)
	base = n.mix(n.clouds(where, 2.0, 7.0), tint(colour), tint(other))
	return n.done(n.add('BsdfPrincipled', Base_Color=base, Roughness=.62, Normal=n.add('Bump', Height=rough, Strength=.9, Distance=.06)))


def ribs(race):
	"""The ribs of a great ship, wrecked and long rotten, one behind another like the arches of a church"""
	wood = old_wood()
	r = np.random.RandomState(4)
	arch = [(.0, -.55, 1.25), (1.0, -.50, 1.2), (1.75, .25, 1.1), (1.95, 1.35, 1.0), (1.72, 2.40, .9), (1.12, 3.15, .8), (.35, 3.55, .7)]
	for i in range(7):
		y, wide = 3.0 + i * 1.3, .98 - i * .055
		for side in (-1, 1):
			kept = 7 if r.rand() < .45 else r.randint(5, 7)
			pipe('rib', [(side * x * wide + r.uniform(-.05, .05), y + r.uniform(-.10, .10), z * wide, thick) for x, z, thick in arch[:kept]], .11, wood)
	for side, x, z in ((-1, 1.98, 1.1), (1, 2.0, .7), (-1, 1.75, 2.35), (1, 1.70, 2.45)):
		pipe('wale', [(side * x * (1.02 - (y - 3) * .042) + r.uniform(-.04, .04), y, z + r.uniform(-.06, .06), 1) for y in np.linspace(2.6, 11, 7)], .055, wood)


def shines(name, colour, strength):
	n = Nodes(name)
	return n.done(n.add('Emission', Color=tint(colour), Strength=strength))


def furnace(race):
	"""The mouth of a great furnace, its iron teeth, and chains before it"""
	iron = old_wood('#1f1a18', '#2a2320')
	arch = [(-2.0, -.6), (-2.05, .8), (-1.85, 2.0), (-1.1, 2.9), (0, 3.25), (1.1, 2.9), (1.85, 2.0), (2.05, .8), (2.0, -.6)]
	for i, thick in enumerate((.34, .26, .20)): pipe('mouth', [(x * (1.12 - i * .13), 5.2 + i * .5, z * (1.08 - i * .09), 1) for x, z in arch], thick, iron)
	for x in np.linspace(-1.3, 1.3, 6): pipe('tooth', [(x, 6.4, z, 1 - .5 * (z > 2.4)) for z in np.linspace(-.5, 2.75 - abs(x) * .55, 5)], .055, iron)
	glow('fire', race['fog'], 3.4, (.1, 7.4, .9), 5.2, 4.6)
	glow('its heart', race['rim'], 1.5, (.1, 7.3, .5), 3.6, 2.8)
	r = np.random.RandomState(8)
	for x in (-1.75, -1.15, 1.25, 1.95):
		foot = r.uniform(1.5, 2.3)
		pipe('chain', [(x + .03 * math.sin(z * 9), 3.4 + r.uniform(-.3, .3), z, 1) for z in np.linspace(foot, 4.6, 14)], .022, iron)


def lightning(name, colour, at, wide, high, seed=21):
	"""Lightning far off, out of a cloud that is lit by it: a thread of many small bends, its branches thinner the further they go.
	Drawn as a picture, as soft as what is so far away"""
	r = np.random.RandomState(seed)
	down = 900
	across = round(down * wide / high)
	drawn = np.zeros((down, across), 'f4')

	def thread(start, end, bend, light, branches):
		points = np.array([start, end], 'f8')
		# (each stretch is broken in its middle, again and again, by less each time)
		while len(points) < 200:
			middles = (points[1:] + points[:-1]) / 2
			way = points[1:] - points[:-1]
			middles += np.stack([-way[:, 1], way[:, 0]], 1) * r.normal(0, bend, len(middles))[:, None]
			whole = np.empty((len(points) * 2 - 1, 2))
			whole[::2], whole[1::2] = points, middles
			points = whole
		t = np.linspace(0, len(points) - 1, 5000)
		x, y = (np.interp(t, np.arange(len(points)), points[:, i]) for i in (0, 1))
		weak = light * (1 - .80 * t / t[-1])
		inside = (x >= 1) & (x < across - 1) & (y >= 1) & (y < down - 1)
		np.maximum.at(drawn, (y[inside].astype(int), x[inside].astype(int)), weak[inside])
		for _ in range(branches):
			first = r.uniform(.12, .75)
			root = points[int(first * (len(points) - 1))]
			off = np.array((r.choice((-1, 1)) * r.uniform(.05, .20) * across, r.uniform(.07, .24) * down))
			thread(root, root + off, bend, light * (1 - .80 * first) * r.uniform(.30, .55), branches // 3)

	thread((.56 * across, -4), (.34 * across, .80 * down), .16, 1.0, 7)
	light = blur(drawn, 1.3) * 5.0 + blur(drawn, 6.0) * 2.2 + blur(drawn, 26.0) * 2.0
	# (the cloud it comes out of, lit from within)
	x, y = np.meshgrid(np.linspace(0, 1, across), np.linspace(0, 1, down))
	light += .16 * np.exp(-(((x - .55) / .24) ** 2 + ((y - .04) / .20) ** 2))
	light *= span(np.minimum(x, 1 - x), 0, .15) * span(1 - y, 0, .10)
	n = Nodes(name)
	seen = n.add('TexImage', image=image(name, np.clip(light / 4, 0, 1), fine=True), extension='EXTEND')
	cloud = n.sum('ADD', .45, n.sum('MULTIPLY', n.clouds(n.add('TexCoord', out=3), 1.1, 8.0, .30, .72, 9.0), .75))
	shine = n.add('Emission', Color=tint(colour), Strength=n.sum('MULTIPLY', n.sum('MULTIPLY', seen, cloud), 16.0))
	sheet(name, wide, high, at, n.done(n.add('AddShader', i0=n.add('BsdfTransparent'), i1=shine)))


def storm(race):
	"""Poles with hides and horns on a bare hill, and lightning a long way behind them"""
	wood = old_wood('#2a251c', '#33301f')
	r = np.random.RandomState(12)
	lightning('lightning', race['rim'], (1.25, 11.5, 2.4), 4.4, 6.4)
	glow('the last of the day', race['owner'], 1.3, (-.6, 12.2, 1.5), 8.0, 3.4)
	for x, y, high in ((-1.75, 4.2, 3.0), (1.55, 5.0, 2.7), (-.95, 6.5, 2.9), (2.4, 6.2, 3.1)):
		lean = r.uniform(-.16, .16)
		pipe('pole', [(x + lean * z, y, z, 1.1 - .15 * z) for z in np.linspace(-.4, high, 5)], .055, wood)
		for side in (-1, 1): pipe('horn', [(x + lean * high + side * q, y, high - .12 + .9 * q * q, 1 - 1.5 * q) for q in (0, .16, .32, .50)], .05, wood)


def lanterns(race):
	"""A wood of pale trunks by night, with small lamps hung in it, and moths about them"""
	bark = old_wood('#4a4452', '#322c40')
	r = np.random.RandomState(5)
	for i in range(17):
		y = 3.4 + i * .5
		x = (-1 if i % 2 else 1) * r.uniform(.75, 1.3 + i * .14)
		lean = r.uniform(-.10, .10)
		pipe('trunk', [(x + lean * z + .06 * math.sin(z * 2.1 + i), y, z, 1.35 - .15 * z) for z in np.linspace(-.6, 5.0, 8)], r.uniform(.07, .15), bark)
		if i % 3 == 0: pipe('bough', [(x + lean * 2.6, y, 2.6, 1), (x * .55, y - .2, 3.3, .7), (x * .1, y - .3, 3.35, .3)], .05, bark)
	warm = shines('lamp', race.get('lamps', '#ffd9a0'), 7.0)
	for x, y, z in ((-1.35, 3.6, 2.75), (1.45, 4.6, 2.9), (-.62, 6.2, 2.95), (.95, 7.6, 2.55), (-2.3, 7.0, 2.3), (2.35, 6.6, 2.0)):
		pipe('string', [(x, y, z + .1, 1), (x, y, z + 2.0, 1)], .006, bark)
		only_seen(pipe('lamp', [(x, y, z - .09, .5), (x, y, z - .03, 1), (x, y, z + .04, 1), (x, y, z + .10, .4)], .045, warm))
		glow('about the lamp', race.get('lamps', '#ffd9a0'), .55, (x, y + .05, z), .95, .95)


def ash(race):
	"""Dead ground: what stood there is stumps and spikes, and small eyes look out from between them"""
	burnt = old_wood('#17130f', '#1f1512')
	r = np.random.RandomState(31)
	for i in range(22):
		y, side = 3.2 + i * .38, -1 if i % 2 else 1
		x, high, lean = side * r.uniform(.7, 2.6), r.uniform(1.6, 3.9), r.uniform(-.28, .28)
		pipe('spike', [(x + lean * q * q * high, y, -.4 + (high + .4) * q, 1.25 - 1.2 * q) for q in np.linspace(0, 1, 6)], r.uniform(.05, .12), burnt)
	eyes = shines('eye', race.get('eyes', '#ffa21e'), 14.0)
	for _ in range(11):
		x, y, z = r.choice((-1, 1)) * r.uniform(.6, 2.2), r.uniform(4.0, 8.0), r.uniform(1.0, 2.3)
		for side in (-1, 1):
			middle = x + side * .055
			slit = [(middle - .022, y, z + side * .006, .3), (middle, y, z, 1), (middle + .022, y, z - side * .006, .3)]
			only_seen(pipe('eye', slit, .011, eyes))


BACKS = dict(ribs=ribs, furnace=furnace, storm=storm, lanterns=lanterns, ash=ash)


def specks(colour, strength, many, size, near, seed=2, tall=1.0):
	"""What hangs or falls in the air: drops, sparks, dust. The camera makes discs of those that are near"""
	r = np.random.RandomState(seed)
	n = Nodes('speck')
	bright = n.add('Emission', Color=tint(colour), Strength=strength)
	drop = bpy.data.meshes.new('speck')
	import bmesh
	ball = bmesh.new()
	bmesh.ops.create_icosphere(ball, subdivisions=2, radius=1)
	ball.to_mesh(drop)
	ball.free()
	drop.materials.append(n.done(n.add('MixShader', i0=.6, i1=n.add('BsdfTransparent'), i2=bright)))
	for _ in range(many):
		one = put('speck', drop, (r.uniform(-1.6, 1.6), r.uniform(*near), r.uniform(.3, 2.9)))
		by = size * r.uniform(.4, 1.0) ** 2
		one.scale = (by, by, by * tall)
		one.rotation_euler.y = .12
		only_seen(one)


# what is in the air of each: colour, how bright, how many, how big, how much longer than wide
AIR = dict(
	spray=('#bfe9e6', .7, 110, .0045, 2.6),
	sparks=('#ff8a2e', 9.0, 150, .0050, 1.6),
	rain=('#d9dcc0', .5, 260, .0022, 26.0),
	dust=('#e2d2ff', 1.6, 120, .0050, 1.0),
	cinders=('#c9402a', 3.0, 120, .0050, 1.2),
)


def air(race):
	colour, strength, many, size, tall = AIR[race['air']]
	specks(colour, strength, many, size, (-3.0, 2.8), tall=tall)


def lamp(name, colour, power, at, aims, size, spread=180):
	light = bpy.data.lights.new(name, 'AREA')
	light.shape, light.size, light.energy, light.color = 'DISK', size, power, tuple(linear(colour).tolist())
	light.spread = math.radians(spread)
	made = put(name, light, at)
	look(made, aims)
	made.visible_camera = False
	return made


def lit(race, faces):
	"""A strong soft light from the left that finds the faces and leaves their other half dark, the colour of their people
	from behind on both sides, and next to nothing else.
	`faces`: where they are, the hero's first: each has a small light of its own that comes in under a hat"""
	lights = {**dict(key=330, rim=330, rim2=230, fill=22, faces=(3.5, 18, 13), far=900, low=70, legs=0, shade=.42), **race.get('lights', {})}
	lamp('key', race['key'], lights['key'], (-2.9, -3.1, 2.75), (.15, .3, 1.40), .8, 100)
	lamp('rim', race['rim'], lights['rim'], (2.5, 2.9, 2.7), (0, 0, 1.45), .7, 120)
	lamp('rim on the other side', race['rim'], lights['rim2'], (-2.9, 3.1, 2.5), (-.2, .4, 1.4), .7, 120)
	# (into the cloak, from the front and low: its lining is cloth, not a hole)
	lamp('low', race['fill'], lights['low'], (1.1, -2.6, .75), (.10, .35, .95), .9, 70)
	# (and on the legs, which stand below all the others)
	if lights['legs']: lamp('legs', race['key'], lights['legs'], (-1.7, -3.2, .55), (.05, 0, .48), .6, 38)
	# (a pane between the strong light and who stands behind on its side: they get less of it)
	n = Nodes('pane')
	pane = sheet('pane', 1.15, 2.2, (-1.98, -.76, 1.95), n.done(n.add('BsdfTransparent', Color=(lights['shade'],) * 3 + (1.0,))))
	pane.visible_camera, pane.visible_shadow = False, True
	lamp('fill', race['fill'], lights['fill'], (3.0, -4.2, 1.2), (0, .4, 1.2), 3.0)
	for face, power in zip(faces, lights['faces']):
		side = .8 if face.x > .3 else -.75
		lamp('face', race['key'], power, (face.x + side, face.y - 1.9, face.z - .10), face - Vector((0, 0, .12)), .35, 24 if face is faces[0] else 44)
	lamp('far', race['fog'], lights['far'], (.5, 13, 4.2), (0, 4, 1.5), 3.0)


# ================================================================ the picture
def stage(small, samples):
	bpy.ops.wm.read_factory_settings(use_empty=True)
	scene = bpy.context.scene
	scene.render.engine = 'CYCLES'
	wanted = bpy.context.preferences.addons['cycles'].preferences
	try:
		wanted.compute_device_type = 'METAL'
		wanted.get_devices()
		for device in wanted.devices: device.use = device.type == 'METAL'
		scene.cycles.device = 'GPU'
		# (kernels made for one scene alone take longer to make than the picture)
		wanted.kernel_optimization_level = 'INTERSECT'
	except TypeError:
		scene.cycles.device = 'CPU'
	scene.cycles.samples = samples
	scene.cycles.use_adaptive_sampling = True
	scene.cycles.adaptive_threshold = .015
	scene.cycles.use_denoising = True
	scene.cycles.max_bounces = 6
	scene.cycles.transparent_max_bounces = 24
	scene.cycles.sample_clamp_indirect = 4.0
	scene.render.resolution_x, scene.render.resolution_y = round(WIDE * small), round(HIGH * small)
	scene.render.image_settings.file_format = 'OPEN_EXR'
	scene.render.image_settings.color_depth = '16'
	scene.world = bpy.data.worlds.new('air')
	scene.world.use_nodes = True
	return scene


def camera(scene, spots, see, own={}):
	CAMERA = {**globals()['CAMERA'], **own}
	eye = put('camera', bpy.data.cameras.new('camera'), (0, -CAMERA['far'], CAMERA['high']))
	aim, sees = Vector((0, 0, CAMERA['at'])), CAMERA['sees']
	if see: aim, sees = spots[see], .62
	eye.data.lens, eye.data.sensor_fit = CAMERA['lens'], 'VERTICAL'
	far = (aim - eye.location).length
	eye.data.sensor_height = eye.data.lens * sees / far
	eye.data.sensor_width = eye.data.sensor_height
	eye.data.dof.use_dof = True
	eye.data.dof.focus_distance = far if see else (spots['face'] - eye.location).length
	eye.data.dof.aperture_fstop = CAMERA['stop']
	look(eye, aim)
	scene.camera = eye


def developed(scene, raw, small, foot=.55):
	"""The picture out of what was seen: light that runs over a little, corners darker, a fine grain, and the film's own curve"""
	seen = bpy.data.images.load(raw)
	wide, high = seen.size
	dots = np.empty(wide * high * 4, 'f4')
	seen.pixels.foreach_get(dots)
	light = dots.reshape(high, wide, 4)[..., :3]
	bright = np.clip(light - 1.1, 0, 5)
	for size, much in ((4, .10), (16, .06), (60, .04)): light = light + blur(bright, size * small) * much
	x, y = np.meshgrid(np.linspace(-1, 1, wide), np.linspace(-1, 1, high))
	light = light * (1 - .62 * span(np.hypot(x * .92, y * .98), .62, 1.42))[..., None]
	# (its foot goes into the dark: a name can stand there)
	light = light * (1 - foot * span(-y, .62, 1.0))[..., None]
	light = light * (1 + np.random.RandomState(1).normal(0, .028, (high, wide, 1)))
	dots.reshape(high, wide, 4)[..., :3] = np.maximum(light, 0)
	dots.reshape(high, wide, 4)[..., 3] = 1
	seen.pixels.foreach_set(dots)
	scene.view_settings.view_transform = 'AgX'
	scene.view_settings.look = 'AgX - Medium High Contrast'
	scene.view_settings.exposure = 0
	scene.render.image_settings.file_format = 'PNG'
	scene.render.image_settings.color_mode = 'RGB'
	done = raw[:-4] + '.png'
	seen.save_render(done, scene=scene)
	return done


def make(people, opt):
	race = PEOPLES[people]
	small = float(opt.get('size', .3 if 'draft' in opt else 1))
	scene = stage(small, int(opt.get('samples', 24 if 'draft' in opt else 384)))
	scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = tint(race['fill'])
	scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .10
	cast = [person(said, race) for said in race['cast'] if opt.get('only', said['who']) == said['who']]
	spots = cast[0]
	lit(race, [found['face'] for found in cast])
	if 'only' not in opt:
		BACKS[race['back']](race)
		glow('far light', race['fog'], .50, (.7, 13, 2.9), 5.6, 6.0)
		mist('far fog', race['fog'], .20, .80, (0, 7.3, 1.2), 14, 6, .5, 1.0)
		mist('fog', race['fog'], .13, .65, (0, 2.4, 1.0), 9, 3.6, .8, 4.0)
		mist('between', race['fog'], .045, .62, (0, .66, 1.35), 7, 4.4, .55, 12.0, -.2, 1.25)
		mist('near fog', race['fog'], .08, .55, (0, .62, .6), 6, 2.0, 1.1, 9.0)
		air(race)
	camera(scene, spots, opt.get('see'), race.get('camera', {}))
	folder = opt.get('out') or PICTURES
	os.makedirs(folder, exist_ok=True)
	raw = os.path.join(bpy.app.tempdir, people + '.exr')
	scene.render.filepath = raw
	bpy.ops.render.render(write_still=True)
	done = developed(scene, raw, small, race.get('foot', .55))
	name = os.path.join(folder, people)
	if opt.get('out'):
		subprocess.run(['/opt/homebrew/bin/magick', done, name + opt.get('as', '') + '.png'], check=True)
	else:
		for path, wide in ((name + '.webp', WIDE), (name + '.small.webp', WIDE // 2)):
			subprocess.run(['/opt/homebrew/bin/magick', done, '-resize', str(wide), '-quality', '90', path], check=True)
	print('POSTER', people, folder, flush=True)


if __name__ == '__main__':
	said = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['all']
	options = dict(one.split('=', 1) if '=' in one else (one, True) for one in said if one not in PEOPLES)
	for people in PEOPLES:
		if people in said or 'all' in said: make(people, options)
