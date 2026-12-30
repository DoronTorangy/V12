"""Pictures read into dots, rows from the top down: each once"""
import os

import bpy
import numpy as np

_read = {}


def read(path):
	if path not in _read:
		image = bpy.data.images.load(path)
		wide, high = image.size
		dots = np.empty(wide * high * 4, 'f4')
		image.pixels.foreach_get(dots)
		bpy.data.images.remove(image)
		_read[path] = dots.reshape(high, wide, 4)[::-1].copy()
	return _read[path]


def write(picture, path, quality=88):
	"""A picture (rows from the top, 0 to 1; a fourth colour is how much of it is there) as webp or png, by its name"""
	high, wide, colours = picture.shape
	clear = colours == 4
	settings = bpy.context.scene.render.image_settings
	kind = 'WEBP' if path.endswith('.webp') else 'PNG'
	settings.file_format, settings.quality = kind, quality
	settings.color_mode = 'RGBA' if clear else 'RGB'
	image = bpy.data.images.new('kept', wide, high, alpha=clear)
	image.alpha_mode = 'STRAIGHT' if clear else 'NONE'
	image.colorspace_settings.name = 'Non-Color'
	dots = np.clip(picture, 0, 1)[::-1].astype('f4')
	if not clear: dots = np.concatenate([dots, np.ones((high, wide, 1), 'f4')], -1)
	image.pixels.foreach_set(dots.reshape(-1))
	image.filepath_raw, image.file_format = path, kind
	image.save()
	bpy.data.images.remove(image)
