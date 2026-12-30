"""
What each icon shows. `@icon('abilities', 'breaker', 'brinehold')` over a function that paints on an empty canvas; its first line says the idea in words.

Kinds of thing are told apart by their feel: what one does (an ability that is cast) is a moment with a slant and a burst of light; what is always so (passive) is a thing that lies
or stands there, calm, by lamplight; what is on somebody for the better has its light within, warm and whole; what is on them for the worse is sick, broken and lit from below in red or
green; what is found out (an upgrade) is a piece of work on a bench; a command is bare iron, bone and leather.

The HUD lays the key's letter on the upper left corner and numbers on the lower right one: nothing that matters is there.
"""
import zlib

from canvas import Canvas, Cut

ICONS = {}


def icon(kind, name, group, paper=Canvas, **finish):
	def keep(paint):
		def whole():
			sheet = paper(zlib.crc32(name.encode()) % 997)
			paint(sheet)
			return sheet.finished(**finish)
		ICONS[kind, name] = group, whole
		return paint
	return keep


def sign(kind, name, **finish):
	"""One of the small signs of the interface: a single bright thing, cut out"""
	return icon(kind, name, 'signs', Cut, **finish)
