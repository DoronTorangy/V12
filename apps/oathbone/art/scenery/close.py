"""
Which of the repeating surfaces (`surfaces.py`) each paint is laid over with, and where a face lies on it. A thing so laid
(`Thing(close=True)`) has its own picture for what is large, painted without the joints and courses the surface has (`Brush.close`), and may
have a smaller one; the rest is in its file as an attribute of its points (`_SURFACE`), which the client reads (`lite/scenery/surfaces.ts`).
"""
import numpy as np

# what a file's numbers are counted in: so many to one width of a picture
PER = 1024
# (a short says 32 widths: a longer way over a picture begins again after so many)
STRETCH = 16

# a paint's surface, how many metres of it are one width of the picture across and down, and whether each part lies on a stretch of its own
PLAIN = {
	'wood': ('wood', 2.0, 1.0),
	'bark': ('bark', 1.4, 0.7),
	'sinew': ('bark', 1.8, 0.9),
	'stone': ('stone', 2.0, 2.0),
	'carved': ('stone', 2.0, 2.0),
	'plaster': ('plaster', 2.0, 2.0),
	'iron': ('iron', 1.0, 1.0),
	'canvas': ('weave', 0.4, 0.4),
	'cloth': ('weave', 0.4, 0.4),
	'rags': ('weave', 0.4, 0.4),
	'shroud': ('weave', 0.4, 0.4),
	'silk': ('silk', 0.9, 0.9),
	'wound': ('silk', 0.9, 0.9),
	'cocoon': ('silk', 0.7, 0.7),
	'threaded': ('weave', 0.35, 0.35),
	'canopy': ('weave', 0.8, 0.8),
	'hide': ('hide', 0.8, 0.8),
	'bone': ('bone', 0.6, 0.6),
	'coral': ('reef', 1.0, 1.0),
	'mire': ('earth', 1.5, 1.5),
	'mud': ('earth', 1.5, 1.5),
}
# those in courses go by the paint's own stones: (surface, stones across, courses down, the paint's own `wide` and `high`)
COURSED = {
	'masonry': ('masonry', 4, 8, 0.7, 0.34),
	'brick': ('brick', 6, 16, 0.34, 0.12),
	'shingles': ('shingles', 8, 8, 0.26, 0.24),
}
THATCH = ('thatch', 1.68, 1.68)
# those with a pattern on them, which only the thing's own picture has: it stays as large as it was
DRAWN = {'canopy', 'threaded'}
# laid round a frame from 0 to 1, not in metres: how long that is, is measured
SHARES = {'canopy', 'mire'}
END = ('end', 0.5, 0.5)
# a board: at least so wide and at most so thick; nailed at both its ends, so its picture goes a whole number of times into its length
BOARD = (0.13, 0.10)
NAMES = ['wood', 'board', 'end', 'masonry', 'brick', 'stone', 'plaster', 'thatch', 'shingles', 'iron', 'weave', 'silk', 'bark', 'hide', 'felt', 'bone', 'slag', 'reef', 'horn', 'earth']


def surface_of(paint):
	"""(name, metres across, metres down, whether each part has its own stretch) of a paint, or None"""
	kind = paint.kind.removeprefix('grim_')
	if paint.numbers.get('puddle'):
		return None
	if kind in PLAIN:
		return (*PLAIN[kind], True)
	if boarded(paint):
		return (*PLAIN['wood'], False)
	if kind in COURSED:
		name, across, down, wide, high = COURSED[kind]
		return name, across * paint.numbers.get('wide', wide), down * paint.numbers.get('high', high), False
	if kind == 'thatch':
		return (*THATCH, False)
	return None


def boarded(paint):
	"""Whether its shingles are so wide that they are boards: wood is laid over those, and the paint draws their joints itself"""
	return paint.kind.removeprefix('grim_') == 'shingles' and paint.numbers.get('wide', 0.26) > 0.6


def drawn(paint):
	"""Whether it has a pattern on it that only the thing's own picture has"""
	return paint.kind.removeprefix('grim_') in DRAWN or bool(paint.numbers.get('tracks'))


def takes_joints(paint):
	"""Whether its surface has its joints and courses, so that the paint leaves them out"""
	return surface_of(paint) is not None and not boarded(paint)


def measured(lies, places):
	"""How many metres one of `lies`'s own is, across and down: the middle of what each triangle says"""
	a, b = lies[:, 1, :2] - lies[:, 0, :2], lies[:, 2, :2] - lies[:, 0, :2]
	p, q = places[:, 1] - places[:, 0], places[:, 2] - places[:, 0]
	twice = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]
	good = np.abs(twice) > 1e-9
	if not good.any():
		return 1.0, 1.0
	a, b, p, q, twice = a[good], b[good], p[good], q[good], twice[good][:, None]
	across = np.linalg.norm((p * b[:, 1:] - q * a[:, 1:]) / twice, axis=1)
	down = np.linalg.norm((q * a[:, :1] - p * b[:, :1]) / twice, axis=1)
	return float(np.median(across)), float(np.median(down))


def joined_up(lies, places, part_of):
	"""A ring's last piece goes from its end back to its beginning, the whole length in one step: there it goes on from the end instead"""
	step = np.linalg.norm(places - np.roll(places, -1, 1), axis=2).max(1)
	most, least = lies[..., 0].max(1), lies[..., 0].min(1)
	_, part = np.unique(part_of, return_inverse=True)
	first, end = np.full(part.max() + 1, np.inf), np.full(part.max() + 1, -np.inf)
	np.minimum.at(first, part, least)
	np.maximum.at(end, part, most)
	leaps = np.flatnonzero((most - least > np.maximum(step * 3, 0.1)) & (most - least > (end - first)[part] * 0.7))
	lies = lies.copy()
	for k in leaps:
		last = lies[k, :, 0].argmax()
		begun = lies[k, :, 0] < (most[k] + least[k]) / 2
		lies[k, begun, 0] = most[k] + np.linalg.norm(places[k, begun] - places[k, last], axis=1)
	return lies


def laid(paints, lies, apart, cut, part_of, places):
	"""
	Where triangles lie on their surfaces: for each its three corners' (across, down, which), in `PER`s. `paints`: each triangle's, `lies` and
	`apart` (n, 3, 3) its corners' places on its material, `cut` (n,) whether it is a cut end,
	`part_of` (n,) the part it is of, `places` (n, 3, 3) where the corners are
	"""
	lies = joined_up(lies, places, part_of)
	out = np.zeros((len(lies), 3, 3), 'f8')
	out[..., 2] = -1
	facing = np.abs(np.cross(lies[:, 1] - lies[:, 0], lies[:, 2] - lies[:, 0]))
	# (what lies flat on its paint, or nearly, is laid as it lies: x across, y down)
	flat = facing[:, 2] >= np.maximum(facing[:, 0], facing[:, 1]) * 0.98
	side = ~flat & (facing[:, 1] >= facing[:, 0])
	for paint in {id(each): each for each in paints}.values():
		surface = surface_of(paint)
		if not surface:
			continue
		name, across, down, own = surface
		mine = np.array([each is paint for each in paints])
		lying = lies[mine]
		if paint.kind in SHARES:
			for part in np.unique(part_of[mine]):
				of_it = part_of[mine] == part
				lying[of_it, :, :2] *= measured(lying[of_it], places[mine][of_it])
		x, y, z = (lying + (apart[mine] if own else 0)).transpose(2, 0, 1)
		is_flat, is_side = flat[mine][:, None], side[mine][:, None]
		u = np.where(is_flat | is_side, x, y)
		v = np.where(is_flat, y, z)
		place = np.stack([u / across, v / down, np.full(u.shape, NAMES.index(name))], -1)
		if name == 'wood':
			ends = cut[mine]
			middle = lies[mine]
			place[ends] = np.stack([middle[..., 1] / END[1] + 0.5, middle[..., 2] / END[2] + 0.5, np.full(u.shape, NAMES.index('end'))], -1)[ends]
		out[mine] = place
	for part in np.unique(part_of[(out[:, 0, 2] == NAMES.index('wood')) & np.array([not boarded(each) for each in paints])]):
		mine = part_of == part
		boards = mine & ~cut
		if not boards.any():
			continue
		at = lies[boards]
		long, wide, thick = np.ptp(at.reshape(-1, 3), 0)
		if wide < BOARD[0] or thick > BOARD[1] or not 0.5 < long < 6:
			continue
		out[boards, :, 0] = (at[..., 0] - at[..., 0].min()) / long * max(1, round(long / 1.1))
		out[boards, :, 2] = NAMES.index('board')
	return shifted(out, part_of, flat * 1 + side * 2)


def shifted(place, part_of, way):
	"""
	Whole widths taken off, so that the numbers stay small: off each part's cut ends, its top and its sides apart, which lie far from each
	other on a picture, and off every `STRETCH` widths of a long one
	"""
	least = place[:, :, :2].min(1)
	kinds, group = np.unique(np.column_stack([part_of, place[:, 0, 2], way, least // STRETCH]).astype(int), axis=0, return_inverse=True)
	group = group.reshape(-1)
	low = np.full((len(kinds), 2), np.inf)
	np.minimum.at(low, group, least)
	place[:, :, :2] -= np.floor(low)[group][:, None]
	return place
