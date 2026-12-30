"""
Blender's shader nodes said as sums: a `Value` is what a node gives, `+ - * /` make the nodes for it. `paints.py` is written in this.
Colours are numbers as they are written (sRGB), never turned into light: what is baked is a picture, not a surface.
"""
import bpy


def rgb(code):
	return tuple(int(code[i:i + 2], 16) / 255 for i in (1, 3, 5))


class Value:
	def __init__(self, brush, socket, is_vector=False):
		self.brush, self.socket, self.is_vector = brush, socket, is_vector

	def _sum(self, how, other, swapped=False):
		a, b = (other, self) if swapped else (self, other)
		return self.brush.sum(how, a, b)

	def __add__(self, other): return self._sum('ADD', other)
	def __radd__(self, other): return self._sum('ADD', other, True)
	def __sub__(self, other): return self._sum('SUBTRACT', other)
	def __rsub__(self, other): return self._sum('SUBTRACT', other, True)
	def __mul__(self, other): return self._sum('MULTIPLY', other)
	def __rmul__(self, other): return self._sum('MULTIPLY', other, True)
	def __truediv__(self, other): return self._sum('DIVIDE', other)
	def __pow__(self, other): return self._sum('POWER', other)


class Brush:
	"""One material's nodes being laid"""

	# whether joints, courses and grain are left out of what is painted: a surface that repeats is laid over it (`close.py`)
	close = False

	def __init__(self, material):
		self.tree = material.node_tree
		self.kept = {}

	def node(self, kind, **settings):
		made = self.tree.nodes.new(kind)
		for name, value in settings.items():
			setattr(made, name, value)
		return made

	def give(self, socket, value):
		"""A number, a triple, a colour's code or a `Value` into a node's socket"""
		if isinstance(value, Value):
			self.tree.links.new(value.socket, socket)
			return
		if isinstance(value, str):
			value = rgb(value)
		default = getattr(socket, 'default_value', None)
		if hasattr(default, '__len__'):
			value = (value,) * 3 if isinstance(value, (int, float)) else tuple(value)
			socket.default_value = (*value[:3], 1) if len(default) == 4 else value[:3]
		else:
			socket.default_value = value

	def sum(self, how, a, b):
		vector = any(isinstance(each, (str, tuple)) or (isinstance(each, Value) and each.is_vector) for each in (a, b))
		if not vector:
			made = self.node('ShaderNodeMath', operation=how)
			self.give(made.inputs[0], a)
			self.give(made.inputs[1], b)
			return Value(self, made.outputs[0])
		made = self.node('ShaderNodeVectorMath', operation=how)
		self.give(made.inputs[0], a)
		self.give(made.inputs[1], b)
		return Value(self, made.outputs[0], True)

	def maths(self, how, *of):
		made = self.node('ShaderNodeMath', operation=how)
		for socket, value in zip(made.inputs, of):
			self.give(socket, value)
		return Value(self, made.outputs[0])

	def smallest(self, a, b): return self.maths('MINIMUM', a, b)
	def largest(self, a, b): return self.maths('MAXIMUM', a, b)
	def size(self, a): return self.maths('ABSOLUTE', a)
	def wave(self, a): return self.maths('SINE', a)
	def part(self, a): return self.maths('FRACT', a)
	def whole(self, a): return self.maths('FLOOR', a)
	def way_round(self, y, x): return self.maths('ARCTAN2', y, x)

	def dot(self, a, b):
		made = self.node('ShaderNodeVectorMath', operation='DOT_PRODUCT')
		self.give(made.inputs[0], a)
		self.give(made.inputs[1], b)
		return Value(self, made.outputs['Value'])

	def length(self, a):
		made = self.node('ShaderNodeVectorMath', operation='LENGTH')
		self.give(made.inputs[0], a)
		return Value(self, made.outputs['Value'])

	def span(self, value, low, high):
		"""0 under `low`, 1 over `high`, eased between (either way round)"""
		made = self.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
		flipped = not isinstance(low, Value) and not isinstance(high, Value) and low > high
		if flipped:
			low, high = high, low
		self.give(made.inputs['Value'], value)
		self.give(made.inputs['From Min'], low)
		self.give(made.inputs['From Max'], high)
		out = Value(self, made.outputs[0])
		return 1 - out if flipped else out

	def mix(self, a, b, share):
		plain = not any(isinstance(each, (str, tuple)) or (isinstance(each, Value) and each.is_vector) for each in (a, b))
		if plain:
			made = self.node('ShaderNodeMix', data_type='FLOAT')
			sockets = made.inputs[0], made.inputs[2], made.inputs[3], made.outputs[0]
		else:
			made = self.node('ShaderNodeMix', data_type='VECTOR')
			sockets = made.inputs[0], made.inputs[4], made.inputs[5], made.outputs[1]
		self.give(sockets[0], share)
		self.give(sockets[1], a)
		self.give(sockets[2], b)
		return Value(self, sockets[3], not plain)

	def ramp(self, value, *stops):
		"""A colour by a number: (at, colour) after (at, colour)"""
		made = self.node('ShaderNodeValToRGB')
		stops = sorted(stops)
		points = made.color_ramp.elements
		points[0].position, points[1].position = stops[0][0], stops[-1][0]
		inner = [points.new(at) for at, _ in stops[1:-1]]
		for point, (_, colour) in zip([points[0], *inner, points[len(points) - 1]], stops):
			point.color = (*(rgb(colour) if isinstance(colour, str) else colour), 1)
		self.give(made.inputs[0], value)
		return Value(self, made.outputs[0], True)

	def split(self, vector):
		made = self.node('ShaderNodeSeparateXYZ')
		self.give(made.inputs[0], vector)
		return tuple(Value(self, made.outputs[k]) for k in range(3))

	def join(self, x, y, z=0.0):
		made = self.node('ShaderNodeCombineXYZ')
		for socket, value in zip(made.inputs, (x, y, z)):
			self.give(socket, value)
		return Value(self, made.outputs[0], True)

	# ---- patterns, `size` metres from one to the next, `stretch` longer that way
	def _place(self, at, size, stretch):
		return at * tuple(1 / (size * long) for long in stretch)

	def clouds(self, at, size, stretch=(1, 1, 1), detail=3.0, rough=0.55, bend=0.0):
		made = self.node('ShaderNodeTexNoise')
		self.give(made.inputs['Vector'], self._place(at, size, stretch))
		self.give(made.inputs['Scale'], 1.0)
		self.give(made.inputs['Detail'], detail)
		self.give(made.inputs['Roughness'], rough)
		self.give(made.inputs['Distortion'], bend)
		return Value(self, made.outputs[0])

	def bent(self, at, size, much):
		"""Places pushed about, for a pattern that should not lie straight"""
		made = self.node('ShaderNodeTexNoise')
		self.give(made.inputs['Vector'], self._place(at, size, (1, 1, 1)))
		self.give(made.inputs['Scale'], 1.0)
		return at + (Value(self, made.outputs[1], True) - (0.5, 0.5, 0.5)) * much

	def cells(self, at, size, stretch=(1, 1, 1), feature='F1', uneven=1.0):
		"""Cells: how far to the middle of the nearest (`F1`) or to the edge between two (`DISTANCE_TO_EDGE`), and a number for each cell"""
		made = self.node('ShaderNodeTexVoronoi', feature=feature)
		self.give(made.inputs['Vector'], self._place(at, size, stretch))
		self.give(made.inputs['Scale'], 1.0)
		self.give(made.inputs['Randomness'], uneven)
		if feature != 'F1':
			return Value(self, made.outputs['Distance'])
		return Value(self, made.outputs['Distance']), self.split(Value(self, made.outputs['Color'], True))[0]

	def bricks(self, at, wide, high, gap=0.06, soft=0.6):
		"""Courses in x and y: how much a place is of the gap between, and a number for each brick"""
		made = self.node('ShaderNodeTexBrick')
		self.give(made.inputs['Vector'], at)
		self.give(made.inputs['Color1'], (0, 0, 0))
		self.give(made.inputs['Color2'], (1, 1, 1))
		self.give(made.inputs['Mortar'], (0.5, 0.5, 0.5))
		for name, value in (('Scale', 1.0), ('Mortar Size', gap), ('Mortar Smooth', soft), ('Bias', 0.0), ('Brick Width', wide), ('Row Height', high)):
			self.give(made.inputs[name], value)
		return Value(self, made.outputs['Factor']), self.split(Value(self, made.outputs['Color'], True))[0]

	# ---- where a place is, and what is round it
	def once(self, name, make):
		if name not in self.kept:
			self.kept[name] = make()
		return self.kept[name]

	def attribute(self, name, output='Vector'):
		def make():
			made = self.node('ShaderNodeAttribute', attribute_name=name)
			return Value(self, made.outputs[output], output != 'Fac')
		return self.once(name, make)

	@property
	def place(self):
		return self.once('place', lambda: Value(self, self.node('ShaderNodeNewGeometry').outputs['Position'], True))

	@property
	def out(self):
		"""The way it faces"""
		return self.once('out', lambda: Value(self, self.node('ShaderNodeNewGeometry').outputs['Normal'], True))

	@property
	def lies(self):
		"""Where it lies on its material: another stretch of it for each part"""
		return self.once('lies here', lambda: self.attribute('lies') + self.attribute('apart'))

	@property
	def plainly(self):
		"""Where it lies on its part, from the part's own start"""
		return self.attribute('lies')

	@property
	def own(self):
		"""A number of each part, 0 to 1"""
		return self.once('own number', lambda: self.split(self.attribute('own'))[0])

	@property
	def cut(self):
		"""1 on a cut end"""
		return self.once('cut end', lambda: self.split(self.attribute('own'))[1])

	def open(self, reach, inside=False, samples=12):
		"""How much of what is round a place is open, 0 to 1"""
		made = self.node('ShaderNodeAmbientOcclusion', samples=samples, inside=inside)
		self.give(made.inputs['Distance'], reach)
		return Value(self, made.outputs['AO'])

	def edge(self, radius):
		"""1 along an edge that stands out or a corner that goes in"""
		round_ = self.node('ShaderNodeBevel', samples=3)
		self.give(round_.inputs['Radius'], radius)
		return self.span(1 - self.dot(Value(self, round_.outputs[0], True), self.out), 0.01, 0.16)

	def relief(self, height):
		"""The way it faces with a height in metres on it"""
		made = self.node('ShaderNodeBump')
		self.give(made.inputs['Strength'], 1.0)
		self.give(made.inputs['Distance'], 1.0)
		self.give(made.inputs['Height'], height)
		return Value(self, made.outputs[0], True)
