"""Fields over a plane, as arrays: what is inside of an outline, how far from its edge, noise. All of it numpy, which Blender brings"""
import struct
import zlib

import numpy as np


class Plane:
	"""A rectangle of the plane as an array: rows from the bottom up, `step` apart"""

	def __init__(self, x0, y0, x1, y1, step):
		self.x0, self.y0, self.step = x0, y0, step
		self.wide, self.high = int(round((x1 - x0) / step)) + 1, int(round((y1 - y0) / step)) + 1
		self.x = x0 + np.arange(self.wide) * step
		self.y = y0 + np.arange(self.high) * step

	@property
	def grid(self):
		return np.meshgrid(self.x, self.y)

	def filled(self, pieces):
		"""What is inside of any of the pieces (each a closed outline)"""
		out = np.zeros((self.high, self.wide), bool)
		for piece in pieces:
			low, high = piece.min(0), piece.max(0)
			c0, c1 = max(int((low[0] - self.x0) / self.step), 0), min(int((high[0] - self.x0) / self.step) + 2, self.wide)
			r0, r1 = max(int((low[1] - self.y0) / self.step), 0), min(int((high[1] - self.y0) / self.step) + 2, self.high)
			if c1 <= c0 or r1 <= r0:
				continue
			x, y = np.meshgrid(self.x[c0:c1], self.y[r0:r1])
			inside = np.zeros(x.shape, bool)
			before = np.roll(piece, 1, 0)
			for (ax, ay), (bx, by) in zip(before, piece):
				if ay != by:
					inside ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
			out[r0:r1, c0:c1] |= inside
		return out

	def at(self, field, x, y):
		"""A field at places between its points"""
		u, v = np.clip((x - self.x0) / self.step, 0, self.wide - 1.001), np.clip((y - self.y0) / self.step, 0, self.high - 1.001)
		i, j = u.astype(int), v.astype(int)
		fu, fv = u - i, v - j
		return (field[j, i] * (1 - fu) + field[j, i + 1] * fu) * (1 - fv) + (field[j + 1, i] * (1 - fu) + field[j + 1, i + 1] * fu) * fv


def nearest(mask):
	"""How many points away the nearest true one is (jump flooding)"""
	high, wide = mask.shape
	rows, columns = np.mgrid[0:high, 0:wide].astype('i4')
	far = 1 << 14
	r, c = np.where(mask, rows, -far), np.where(mask, columns, -far)
	best = np.where(mask, 0, 2 * far * far).astype('i8')
	step = 1 << int(np.ceil(np.log2(max(high, wide)))) - 1
	while step:
		for dr in (-step, 0, step):
			for dc in (-step, 0, step):
				if (not dr and not dc) or abs(dr) >= high or abs(dc) >= wide:
					continue
				a, b = slice(max(dr, 0), high + min(dr, 0)), slice(max(dc, 0), wide + min(dc, 0))
				a_, b_ = slice(max(-dr, 0), high + min(-dr, 0)), slice(max(-dc, 0), wide + min(-dc, 0))
				r1, c1 = r[a_, b_], c[a_, b_]
				d = (r1 - rows[a, b]).astype('i8') ** 2 + (c1 - columns[a, b]).astype('i8') ** 2
				nearer = d < best[a, b]
				best[a, b] = np.where(nearer, d, best[a, b])
				r[a, b] = np.where(nearer, r1, r[a, b])
				c[a, b] = np.where(nearer, c1, c[a, b])
		step //= 2
	return np.sqrt(best)


def blurred(field, sigma):
	"""Smoothed by a bell of so many points"""
	reach = int(np.ceil(sigma * 3))
	bell = np.exp(-0.5 * (np.arange(-reach, reach + 1) / sigma) ** 2)
	bell /= bell.sum()
	for axis in (0, 1):
		padded = np.pad(field, [(reach, reach) if a == axis else (0, 0) for a in (0, 1)], 'edge')
		out = np.zeros_like(field, 'f4')
		for i, weight in enumerate(bell):
			out += weight * (padded[i:i + field.shape[0]] if axis == 0 else padded[:, i:i + field.shape[1]])
		field = out
	return field


def edge_distance(mask, step, soft=1.4):
	"""How far inside of the outline each point is (below 0 outside), in the plane's own measure"""
	return blurred((nearest(~mask) - nearest(mask)).astype('f4') + np.where(mask, -0.5, 0.5), soft) * step


def noise(x, y, seed, z=0.0):
	"""Smooth noise between -1 and 1 over arrays of places"""
	i, j, k = np.floor(x).astype('i8'), np.floor(y).astype('i8'), np.floor(z).astype('i8') if isinstance(z, np.ndarray) else int(np.floor(z))
	fx, fy, fz = x - i, y - j, z - k

	def value(a, b, c):
		h = (a * 374761393 + b * 668265263 + c * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
		h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
		return ((h ^ (h >> 16)) & 0xFFFF) / 32767.5 - 1

	ease = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
	fx, fy, fz = ease(fx), ease(fy), ease(fz)
	plane = lambda c: (value(i, j, c) * (1 - fx) + value(i + 1, j, c) * fx) * (1 - fy) + (value(i, j + 1, c) * (1 - fx) + value(i + 1, j + 1, c) * fx) * fy
	low = plane(k)
	return low if isinstance(z, float) and fz == 0 else low * (1 - fz) + plane(k + 1) * fz


def rough(x, y, seed, octaves=4, z=0.0):
	"""Noise over noise, each finer and fainter"""
	out, much, total = 0.0, 1.0, 0.0
	for octave in range(octaves):
		out = out + noise(x * 2**octave, y * 2**octave, seed + octave * 17, z * 2**octave if isinstance(z, np.ndarray) else z) * much
		total += much
		much *= 0.5
	return out / total


def write_png(path, picture):
	"""An array (rows from the top, 1 or 3 channels, 0 to 255) as a picture"""
	picture = np.asarray(picture, 'u1')
	if picture.ndim == 2:
		picture = picture[:, :, None]
	high, wide, channels = picture.shape
	raw = np.zeros((high, 1 + wide * channels), 'u1')
	raw[:, 1:] = picture.reshape(high, -1)
	chunk = lambda name, data: struct.pack('>I', len(data)) + name + data + struct.pack('>I', zlib.crc32(name + data))
	with open(path, 'wb') as file:
		file.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', wide, high, 8, {1: 0, 3: 2}[channels], 0, 0, 0)))
		file.write(chunk(b'IDAT', zlib.compress(raw.tobytes(), 6)) + chunk(b'IEND', b''))
