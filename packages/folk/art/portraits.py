"""
Where the face of one of the folk is: their finished model standing at rest, the middle of its head and how much of it is to be seen.
The pictures themselves are painted with the icons (`icons/ideas/faces.py`):

  blender --background --factory-startup --python packages/folk/art/icons/make.py -- faces

`FOLK_OUT` says where the models are read from (else `public/models/folk`).
"""
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import bpy
import numpy as np
from mathutils import Vector
from brush import mix, span
from model import OUT

# whose head is seen otherwise than by its size: how much higher than its middle one looks and how much one sees (both in what one would see)
SHOTS = dict(
	krakenarm=dict(size=.62, up=.22),
	slagdrifter=dict(size=.66, up=-.05),
	gloomstag=dict(size=.62, up=-.16),
	pyrecantor=dict(size=.60, up=-.17),
	pearlseer=dict(size=.74, up=-.12),
	emberwright=dict(size=.80, up=-.10),
	brinewing=dict(size=.82, up=.0),
	lampkeeper=dict(size=.90, up=-.04),
	sporelobber=dict(size=1.9, up=.20),
	duskneedle=dict(size=.80, up=-.04),
	silkspinner=dict(size=.86, up=-.04),
	gloomstitch=dict(size=.84, up=-.02),
	thornmantle=dict(size=.74, up=-.06),
	skarneth=dict(size=1.45, up=.12),
	fleshhook=dict(size=1.40, up=.02),
	motherrend=dict(size=1.35, up=.10),
	aldrec=dict(size=1.15, up=.14),
	goreram=dict(size=1.15, up=.02),
	dreadhulk=dict(size=1.15, up=.04),
	bonewright=dict(size=1.10, up=.04),
	marrowhand=dict(size=1.50, up=.04),
	painchoir=dict(size=1.45, up=-.02),
	spitejaw=dict(size=1.75, up=-.10),
	skinwing=dict(size=1.80, up=-.06),
	liarmouth=dict(size=1.25, up=.08),
	rendling=dict(size=1.75, up=-.05),
	promisebound=dict(size=1.30, up=.06),
	hornrider=dict(size=1.25, up=-.10),
	hornrider_hessa=dict(size=1.15, up=-.08),
	hornrider_kell=dict(size=1.15, up=-.08),
	steppehorse=dict(size=1.25, up=-.14),
)

# whose own colour is laid on what takes the owner's, as the game does it for those with `teamWorn` in their look (`art/LOOK.md`); the others stay pale
OWN = dict(coldforge=(.92, .36, .10), windhollow=(.92, .68, .20), mothveil=(.50, .40, .88))


def dye(image, colour):
	"""The bottom row of a picture of theirs (cells of 8 by 4) in `colour`: what is grey takes it, what has a colour of its own keeps that"""
	wide, high = image.size
	dots = np.empty(wide * high * 4, 'f4')
	image.pixels.foreach_get(dots)
	dots = dots.reshape(high, wide, 4)
	# (Blender counts rows from below)
	for x in range(8):
		cell = dots[:high // 4, x * wide // 8:(x + 1) * wide // 8, :3]
		light = cell @ np.array((.3, .59, .11), 'f4')
		laid = np.minimum(np.array(colour, 'f4') * (light / .66)[..., None], 1)
		keeps = .34 + .66 * span(1 - cell.min(-1) / np.maximum(cell.max(-1), .001), .30, .55)
		cell[:] = mix(laid, cell.copy(), keeps[..., None])
	image.pixels.foreach_set(dots.reshape(-1))
	image.update()


def links_of(image, things):
	"""Where a picture goes in the materials of `things`"""
	for material in {slot.material for o in things for slot in o.material_slots if slot.material and slot.material.use_nodes}:
		for link in material.node_tree.links:
			if link.from_node.type == 'TEX_IMAGE' and link.from_node.image == image and link.to_socket.name != 'Alpha': yield link


def shine_as_painted(tree, shader):
	"""Its picture of where it shines is white: the client lights the painting by it, so the light has the painting's own colour"""
	colour, light = shader.inputs['Base Color'], shader.inputs['Emission Color']
	shader.inputs['Emission Strength'].default_value = .8
	if not (colour.is_linked and light.is_linked):
		return
	both = tree.nodes.new('ShaderNodeVectorMath')
	both.operation = 'MULTIPLY'
	tree.links.new(colour.links[0].from_socket, both.inputs[0])
	tree.links.new(light.links[0].from_socket, both.inputs[1])
	tree.links.new(both.outputs[0], light)


def stand(name, own=None):
	"""Its model in its rest: the skeleton, and the places of what is drawn with what each hangs on most"""
	was = set(bpy.data.objects)
	bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, name + '.glb'))
	new = [o for o in bpy.data.objects if o not in was]
	rig = next(o for o in new if o.type == 'ARMATURE')
	for track in rig.animation_data.nla_tracks if rig.animation_data else (): track.mute = True
	idle = next((a for a in bpy.data.actions if a.name.startswith('Idle_A') and a.users), None)
	if idle:
		rig.animation_data_create()
		rig.animation_data.action = idle
		if idle.slots: rig.animation_data.action_slot = idle.slots[0]
		bpy.context.scene.frame_set(int(idle.frame_range[0]))
	# (what shines is written as next to nothing, for the client to say how much)
	for material in {slot.material for o in new for slot in o.material_slots if slot.material}:
		if material.name.startswith('lit') and material.use_nodes:
			for node in material.node_tree.nodes:
				if node.type == 'BSDF_PRINCIPLED':
					shine_as_painted(material.node_tree, node)
	if own:
		for image in {node.image for o in new for slot in o.material_slots if slot.material and slot.material.use_nodes for node in slot.material.node_tree.nodes if node.type == 'TEX_IMAGE' and node.image}:
			if '.shine' not in image.name and any(link.to_socket.name == 'Base Color' or link.to_node.type != 'BSDF_PRINCIPLED' for link in links_of(image, new)): dye(image, own)
	places, holders = [], []
	bpy.context.view_layer.update()
	seen = bpy.context.evaluated_depsgraph_get()
	for o in new:
		if o.type != 'MESH' or o.name.startswith('Icosphere'):
			o.hide_render = o.type == 'MESH'
			continue
		drawn = o.evaluated_get(seen)
		places += [drawn.matrix_world @ v.co for v in drawn.data.vertices]
		names = [g.name for g in o.vertex_groups]
		holders += [names[max(v.groups, key=lambda g: g.weight).group] if v.groups else '' for v in o.data.vertices]
	return new, rig, np.array(places), np.array(holders)


def head_of(rig, places, holders):
	"""The middle of what to look at, and how much of it is to be seen, in metres"""
	at = lambda bone: rig.matrix_world @ rig.pose.bones[bone].head
	if 'lids' in rig.pose.bones:
		eyes, neck = at('lids'), at('head')
		tall = (eyes - neck).length
		return Vector((neck.x, eyes.y, eyes.z)), tall * 3.7
	# (a beast's own: its skull)
	mine = next((places[holders == bone] for bone in ('head', 'skull') if (holders == bone).sum() > 30), places)
	low, high = np.percentile(mine, 6, axis=0), np.percentile(mine, 94, axis=0)
	return Vector((low + high) / 2), float(max(high[2] - low[2], (high[0] - low[0]) * .9)) * 1.6
