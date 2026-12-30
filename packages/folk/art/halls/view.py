"""
Looks at buildings as they are made: a sheet of each from the front, three quarters, the back, near by at a person's eyes, the play camera and
its outline in black, with one of the folk beside it:

  blender --background --factory-startup --python packages/folk/art/halls/view.py -- <id …> <out.png>
  … -- [views=play] [size=900] [team=c03030] <id …> <out.png>

Several ids make a row each. `views`: any of front,three,back,near,play,black,top. `night=1`: dark, to see what shines. `t=.3`: that far into `Idle_A`
(`clip=Work`: another). `lift=1.2`: held up that far, `close=.4`: from that much of the way, for what is small. Reads from FOLK_OUT where
that is set, and `public/` for what is not there.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True

import bpy
import numpy as np
from mathutils import Vector

PUBLIC = os.path.join(HERE, '..', '..', 'public')
TRYING = os.environ.get('FOLK_OUT')
# (each: from how far round the front, degrees; how high, degrees; how far, in heights; its lens)
VIEWS = {
	'front': (0, 8, 34), 'three': (38, 20, 34), 'back': (205, 24, 34), 'near': (-32, 2, 55), 'play': (0, 52, 34), 'black': (38, 20, 34), 'top': (0, 89, 34)
}


def found(name, kind):
	"""Where a file is: what is being tried first"""
	file = name + ('.glb' if kind == 'models' else '_relief.webp')
	places = ([os.path.join(TRYING, file)] if TRYING else []) + [os.path.join(PUBLIC, kind, 'folk', file)]
	return next((place for place in places if os.path.exists(place)), None)


def owned(image, colour):
	"""The owner's colour in the cells that take it (`TEAM_CELLS` of picture.py), as the client lays it"""
	wide, high = image.size
	pixels = np.empty(wide * high * 4, 'f4')
	image.pixels.foreach_get(pixels)
	pixels = pixels.reshape(high, wide, 4)
	cell = np.s_[:high // 4, :wide // 2]
	lightness = pixels[cell][..., :3] @ np.array((0.3, 0.59, 0.11), 'f4')
	pixels[cell][..., :3] = np.clip(lightness[..., None] / max(lightness.mean(), 0.01) * np.array(colour, 'f4'), 0, 1)
	image.pixels.foreach_set(pixels.reshape(-1))
	image.update()


def loaded(name, colour):
	before = set(bpy.data.objects)
	images = set(bpy.data.images)
	bpy.ops.import_scene.gltf(filepath=found(name, 'models'))
	things = [thing for thing in bpy.data.objects if thing not in before]
	pictures = [image for image in bpy.data.images if image not in images]
	for image in pictures:
		if not image.name.split('.')[0].endswith('_shine') and image.size[0]:
			owned(image, colour)
	relief = found(name, 'textures')
	for thing in things:
		for slot in thing.material_slots:
			_dressed(slot.material, relief)
	return things


def _dressed(material, relief):
	nodes, links = material.node_tree.nodes, material.node_tree.links
	face = next(node for node in nodes if node.type == 'BSDF_PRINCIPLED')
	gloss = material.name.startswith('gloss')
	face.inputs['Roughness'].default_value = 0.28 if gloss else 0.95
	face.inputs['Specular IOR Level'].default_value = 0.5 if gloss else 0.0
	face.inputs['Emission Strength'].default_value *= 250
	if relief:
		picture = nodes.new('ShaderNodeTexImage')
		picture.image = bpy.data.images.load(relief, check_existing=True)
		picture.image.colorspace_settings.name = 'Non-Color'
		# (its green runs down the picture, as the client reads it: Blender's runs up)
		apart, joined, turned = nodes.new('ShaderNodeSeparateColor'), nodes.new('ShaderNodeCombineColor'), nodes.new('ShaderNodeMath')
		turned.operation = 'SUBTRACT'
		turned.inputs[0].default_value = 1
		bumped = nodes.new('ShaderNodeNormalMap')
		links.new(picture.outputs['Color'], apart.inputs[0])
		links.new(apart.outputs[1], turned.inputs[1])
		for i, output in enumerate((apart.outputs[0], turned.outputs[0], apart.outputs[2])):
			links.new(output, joined.inputs[i])
		links.new(joined.outputs[0], bumped.inputs['Color'])
		links.new(bumped.outputs['Normal'], face.inputs['Normal'])


def lamps(night):
	world = bpy.data.worlds.new('sky')
	bpy.context.scene.world = world
	world.use_nodes = True
	world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.68, 0.9, 1)
	world.node_tree.nodes['Background'].inputs[1].default_value = 0.05 if night else 0.62
	sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
	sun.data.energy = 0.12 if night else 2.7
	sun.data.color = (1, 0.93, 0.8)
	sun.data.angle = 0.03
	sun.rotation_euler = (math.radians(42), 0, math.radians(-38))
	bpy.context.scene.collection.objects.link(sun)
	ground = bpy.data.meshes.new('ground')
	ground.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)])
	paint = bpy.data.materials.new('ground')
	paint.use_nodes = True
	face = paint.node_tree.nodes['Principled BSDF']
	face.inputs['Base Color'].default_value = (0.10, 0.17, 0.06, 1)
	face.inputs['Roughness'].default_value = 1
	ground.materials.append(paint)
	thing = bpy.data.objects.new('ground', ground)
	bpy.context.scene.collection.objects.link(thing)
	return thing


def main(given):
	said = dict(entry.split('=', 1) for entry in given if '=' in entry)
	*names, out = [entry for entry in given if '=' not in entry]
	views = said.get('views', 'front,three,back,near,play,black').split(',')
	size = int(said.get('size', 520))
	colour = [int(said.get('team', '2a5fd0')[i:i + 2], 16) / 255 for i in (0, 2, 4)]
	bpy.ops.wm.read_factory_settings(use_empty=True)
	scene = bpy.context.scene
	scene.render.engine = 'BLENDER_EEVEE'
	scene.eevee.taa_render_samples = 24
	scene.render.resolution_x = scene.render.resolution_y = size
	scene.view_settings.view_transform = 'Standard'
	scene.render.image_settings.file_format = 'PNG'
	ground = lamps('night' in said)
	black = bpy.data.materials.new('black')
	black.use_nodes = True
	black.node_tree.nodes.clear()
	onto = black.node_tree.nodes.new('ShaderNodeOutputMaterial')
	black.node_tree.links.new(black.node_tree.nodes.new('ShaderNodeEmission').outputs[0], onto.inputs[0])
	black.node_tree.nodes['Emission'].inputs[0].default_value = (0, 0, 0, 1)
	camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
	scene.collection.objects.link(camera)
	scene.camera = camera
	rows = []
	for name in names:
		things = loaded(name, colour)
		_posed(things, said)
		for thing in things:
			if thing.parent is None:
				thing.location.z += float(said.get('lift', 0))
		bpy.context.view_layer.update()
		bodies = [thing for thing in things if thing.type == 'MESH' and thing.name.startswith('body')]
		corners = np.array([thing.matrix_world @ Vector(corner) for thing in bodies for corner in thing.bound_box])
		low, high = corners.min(0), corners.max(0)
		person = loaded('shoalguard', colour)
		for thing in person:
			if thing.parent is None:
				thing.location.x += high[0] + 0.9
				thing.location.y += low[1] * 0.6
		tiles = []
		for view in views:
			ground.hide_render = view == 'black'
			scene.view_layers[0].material_override = black if view == 'black' else None
			_aimed(camera, view, low, high, float(said.get('close', 1)))
			file = os.path.join(bpy.app.tempdir, 'tile.png')
			scene.render.filepath = file
			strength = scene.world.node_tree.nodes['Background'].inputs[1]
			before = strength.default_value
			strength.default_value = 1.0 if view == 'black' else before
			bpy.ops.render.render(write_still=True)
			strength.default_value = before
			picture = bpy.data.images.load(file, check_existing=False)
			pixels = np.empty(size * size * 4, 'f4')
			picture.pixels.foreach_get(pixels)
			bpy.data.images.remove(picture)
			tiles.append(pixels.reshape(size, size, 4))
		rows.append(tiles)
		for thing in things + person:
			bpy.data.objects.remove(thing)
	_together(rows, size, out)


def _posed(things, said):
	"""At a moment of a clip"""
	wanted = said.get('clip', 'Idle_A')
	for thing in things:
		if thing.type != 'ARMATURE' or not thing.animation_data:
			continue
		for track in thing.animation_data.nla_tracks:
			track.mute = True
		action = next((action for action in bpy.data.actions if action.name.startswith(wanted)), None)
		if action is None:
			continue
		thing.animation_data.action = action
		if hasattr(thing.animation_data, 'action_slot') and action.slots:
			thing.animation_data.action_slot = action.slots[0]
		first, last = action.frame_range
		bpy.context.scene.frame_set(int(first + (last - first) * float(said.get('t', 0))))


def _aimed(camera, view, low, high, close):
	round_, up, lens = VIEWS[view]
	middle = Vector(((low[0] + high[0]) / 2 + 0.3, (low[1] + high[1]) / 2, high[2] * 0.46))
	reach = max(high[0] - low[0] + 1.6, high[2] * 1.12, 3.2)
	camera.data.angle = math.radians(lens)
	far = reach / 2 / math.tan(math.radians(lens / 2)) * (0.86 if view == 'near' else 1.16)
	a, b = math.radians(round_ - 90), math.radians(up)
	way = Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)))
	place = middle + way * far
	if view == 'near':
		place.z = 1.8
	if close != 1:
		middle = Vector((low + high) / 2)
		place = middle + (place - middle) * close
	camera.location = place
	camera.rotation_euler = (middle - place).to_track_quat('-Z', 'Y').to_euler()


def _together(rows, size, out):
	most = max(len(row) for row in rows)
	across = 3 if len(rows) == 1 and most > 3 else most
	if len(rows) == 1:
		rows = [rows[0][i:i + across] for i in range(0, most, across)]
	sheet = np.ones((len(rows) * size, across * size, 4), 'f4')
	for r, row in enumerate(rows):
		for c, tile in enumerate(row):
			y = (len(rows) - 1 - r) * size
			sheet[y:y + size, c * size:(c + 1) * size] = tile
	image = bpy.data.images.new('sheet', sheet.shape[1], sheet.shape[0], alpha=False)
	image.pixels.foreach_set(sheet.reshape(-1))
	image.filepath_raw = os.path.abspath(out)
	image.file_format = 'PNG'
	image.save()
	print('VIEW', os.path.abspath(out), flush=True)


if __name__ == '__main__':
	main(sys.argv[sys.argv.index('--') + 1:])
