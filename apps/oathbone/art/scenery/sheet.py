"""
A picture of models laid out side by side with a person of 2.1 m between them, lit as a map is:

  blender --background --factory-startup --python apps/oathbone/art/scenery/sheet.py -- <out.png> <name…> [--across 5] [--up 35] [--turn 25] [--size 1600x1000]
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, '..', '..', 'public', 'models', 'harrowfell')
PERSON = os.path.join(HERE, '..', '..', '..', '..', 'packages', 'folk', 'public', 'models', 'folk', 'shoalguard.glb')


def asked():
	said = argparse.ArgumentParser()
	said.add_argument('out')
	said.add_argument('names', nargs='+')
	said.add_argument('--across', type=int, default=5)
	said.add_argument('--up', type=float, default=35)
	said.add_argument('--turn', type=float, default=25)
	said.add_argument('--size', default='1600x1000')
	said.add_argument('--gap', type=float, default=0.8)
	said.add_argument('--folder', default=MODELS)
	said.add_argument('--ground', default='0.21,0.17,0.10')
	return said.parse_args(sys.argv[sys.argv.index('--') + 1 :])


def brought(path):
	"""A file's things under one empty, and the box round them"""
	before = set(bpy.data.objects)
	bpy.ops.import_scene.gltf(filepath=path)
	new = [each for each in bpy.data.objects if each not in before]
	for each in new:
		if each.type == 'MESH' and each.name.startswith('Icosphere'):
			each.hide_render = True
	home = bpy.data.objects.new('home', None)
	bpy.context.scene.collection.objects.link(home)
	for each in new:
		if each.parent is None:
			each.parent = home
	bpy.context.view_layer.update()
	corners = [each.matrix_world @ Vector(corner) for each in new if each.type == 'MESH' and not each.hide_render for corner in each.bound_box]
	low = Vector([min(corner[k] for corner in corners) for k in range(3)])
	high = Vector([max(corner[k] for corner in corners) for k in range(3)])
	return home, low, high


def as_written():
	"""The colours as the game lights them: as they are written, no metal, nothing glossy"""
	for made in bpy.data.materials:
		if not made.use_nodes:
			continue
		for node in made.node_tree.nodes:
			if node.type == 'BSDF_PRINCIPLED':
				node.inputs['Specular IOR Level'].default_value = 0.0
				node.inputs['Roughness'].default_value = 1.0


def main():
	said = asked()
	scene = bpy.context.scene
	for thing in list(bpy.data.objects):
		bpy.data.objects.remove(thing, do_unlink=True)
	x, y, deepest, widest, placed = 0.0, 0.0, 0.0, 0.0, []
	files = [PERSON] + [os.path.join(said.folder, name + '.glb') for name in said.names]
	for index, path in enumerate(files):
		home, low, high = brought(path)
		if index and index % said.across == 0:
			x, y, deepest = 0.0, y - deepest - said.gap, 0.0
		size = high - low
		# (what hangs from its origin is hung up)
		home.location = (x - low.x, y - high.y, 0.3 - low.z if high.z < 0.3 and low.z < -0.3 else 0)
		x += size.x + said.gap
		widest, deepest = max(widest, x), max(deepest, size.y)
		placed.append((home.location.copy() + low, home.location.copy() + high))
	as_written()
	low = Vector([min(each[0][k] for each in placed) for k in range(3)])
	high = Vector([max(each[1][k] for each in placed) for k in range(3)])
	mesh = bpy.data.meshes.new('ground')
	mesh.from_pydata([(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [], [(0, 1, 2, 3)])
	soil = bpy.data.materials.new('soil')
	soil.use_nodes = True
	soil.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*(float(v) for v in said.ground.split(',')), 1)
	soil.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
	mesh.materials.append(soil)
	scene.collection.objects.link(bpy.data.objects.new('ground', mesh))
	sun = bpy.data.lights.new('sun', 'SUN')
	sun.energy, sun.angle, sun.color = 3.4, 0.03, (1, 0.95, 0.86)
	lamp = bpy.data.objects.new('sun', sun)
	lamp.rotation_euler = (math.radians(44), math.radians(6), math.radians(-38))
	scene.collection.objects.link(lamp)
	scene.world = bpy.data.worlds.new('sky')
	scene.world.use_nodes = True
	sky = scene.world.node_tree.nodes['Background']
	sky.inputs[0].default_value = (0.55, 0.68, 0.9, 1)
	sky.inputs[1].default_value = 0.8
	lens = bpy.data.cameras.new('eye')
	lens.lens = 70
	eye = bpy.data.objects.new('eye', lens)
	scene.collection.objects.link(eye)
	scene.camera = eye
	up, turn = math.radians(said.up), math.radians(said.turn)
	way = Vector((math.sin(turn) * math.cos(up), -math.cos(turn) * math.cos(up), math.sin(up)))
	eye.rotation_euler = way.to_track_quat('Z', 'Y').to_euler()
	scene.render.resolution_x, scene.render.resolution_y = (int(v) for v in said.size.split('x'))
	bpy.context.view_layer.update()
	corners = [value for a, b in placed for x in (a.x, b.x) for y in (a.y, b.y) for z in (0, b.z) for value in (x, y, z)]
	at, _ = eye.camera_fit_coords(bpy.context.evaluated_depsgraph_get(), corners)
	eye.location = Vector(at) + way * (high - low).length * 0.03
	scene.render.engine = 'BLENDER_EEVEE'
	scene.view_settings.view_transform = 'Standard'
	scene.render.filepath = os.path.abspath(said.out)
	scene.render.image_settings.file_format = 'PNG'
	bpy.ops.render.render(write_still=True)


main()
