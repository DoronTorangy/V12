"""Shows what is made in the open Blender: a collection of its own laid out in rows, lit as a map is, seen as from a game's camera"""
from kit import *

def stage(models, name='V12 wilds', across=6, gap=3.8, deep=4.2):
	old = bpy.data.collections.get(name)
	if old:
		for thing in list(old.objects): bpy.data.objects.remove(thing, do_unlink=True)
		bpy.data.collections.remove(old)
	home = bpy.data.collections.new(name)
	bpy.context.scene.collection.children.link(home)
	for i, m in enumerate(models): m.show(home, ((i % across) * gap, -(i // across) * deep, 0))
	return home

def picture(home, path, across, rows, gap=3.8, deep=4.2, size=(1500, 1000), ground='#6d6a3c', up=52, zoom=1.0, high=1.4):
	"""A picture of it, in a scene of its own so the open one is left as it is"""
	scene = bpy.data.scenes.get('V12 look') or bpy.data.scenes.new('V12 look')
	for c in list(scene.collection.children): scene.collection.children.unlink(c)
	for o in list(scene.collection.objects): bpy.data.objects.remove(o, do_unlink=True)
	scene.collection.children.link(home)
	bpy.ops.mesh.primitive_plane_add
	mesh = bpy.data.meshes.new('ground')
	mesh.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)])
	soil = bpy.data.materials.get('ground ' + ground) or bpy.data.materials.new('ground ' + ground)
	soil.use_nodes = True
	soil.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*(c ** 2.2 for c in rgb(ground)), 1)
	soil.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
	mesh.materials.append(soil)
	scene.collection.objects.link(bpy.data.objects.new('ground', mesh))
	sun = bpy.data.lights.new('sun', 'SUN'); sun.energy, sun.angle, sun.color = 3.6, 0.03, (1, 0.95, 0.86)
	lamp = bpy.data.objects.new('sun', sun); lamp.rotation_euler = (math.radians(42), math.radians(8), math.radians(-40)); scene.collection.objects.link(lamp)
	scene.world = bpy.data.worlds.get('V12 sky') or bpy.data.worlds.new('V12 sky')
	scene.world.use_nodes = True
	scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.68, 0.9, 1)
	scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.75
	lens = bpy.data.cameras.new('view'); lens.type = 'PERSP'; lens.lens = 60
	eye = bpy.data.objects.new('view', lens); scene.collection.objects.link(eye); scene.camera = eye
	middle = Vector(((across - 1) * gap / 2, -(rows - 1) * deep / 2, high))
	far = max(across * gap, rows * deep * 1.35 * size[0] / size[1] * 0.75) * 1.72 / zoom
	tilt = math.radians(up)
	eye.location = middle + Vector((0, -math.cos(tilt), math.sin(tilt))) * far
	eye.rotation_euler = (middle - eye.location).to_track_quat('-Z', 'Y').to_euler()
	scene.render.engine = 'BLENDER_EEVEE'
	scene.view_settings.view_transform = 'Standard'
	scene.render.resolution_x, scene.render.resolution_y = size
	scene.render.filepath = path
	scene.render.image_settings.file_format = 'PNG'
	bpy.ops.render.render(write_still=True, scene=scene.name)
