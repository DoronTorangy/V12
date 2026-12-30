"""
What a building is made of, seen from close: pictures that repeat (planks, laid stones, thatch), one set for all of a game's models, which the
client lays over the building's own picture, in colour and in relief: 200 to 600 texels a metre, whatever the size of the hall. The hall's own
picture keeps what is large: its light, its dirt, the colour of each stone. A stuff says which it is laid over with:

  from close import over
  timber = over(wood('#6d5138'), 'wood')                     # its grain along x, as `wood` has it
  post = over(wood('#6d5138', along='z'), 'wood')            # a `tube` or a `lathe`: by itself along its length
  door = over(wood('#6d5138', along='z'), 'wood', along='z')  # a `box` of upright boards
  wall = over(stone_paint('#888'), 'masonry', 2.8, 2.7)      # one picture is 2.8 m across and 2.7 down

A stuff that says nothing is as it was, and so is the file of a building without any. The game names the pictures (`GameView.world.surfaces`):
one that names none draws the hall without. How they are drawn, what there is and how a new one is made:
`apps/oathbone/art/scenery/SURFACES.md`.

A surface lies by where a corner is on its part as that was made, in metres (`flat` where the shape has it, else `own`). A part whose `own` is no
longer in metres (one made 0 to 1 for a pattern) takes `across` and `down` in that measure.
"""
import numpy as np

# what a file's numbers are counted in: so many to one width of a picture
PER = 1024
# (a short says 32 pictures: a longer way over them begins again after so many)
STRETCH = 16
# how many metres one picture is, along its grain and across it, where a stuff does not say
METRES = {
	'wood': (2.0, 1.0), 'end': (0.5, 0.5), 'masonry': (2.8, 2.72), 'brick': (2.04, 1.92), 'stone': (2.0, 2.0), 'plaster': (2.0, 2.0),
	'thatch': (1.68, 1.68), 'shingles': (2.08, 1.92), 'iron': (1.0, 1.0), 'weave': (0.4, 0.4),
	'silk': (0.9, 0.9), 'bark': (1.4, 0.7), 'hide': (0.8, 0.8), 'felt': (0.6, 0.6), 'bone': (0.6, 0.6), 'slag': (2.8, 2.72), 'reef': (1.0, 1.0), 'horn': (0.5, 0.5),
}
AXES = {'x': 0, 'y': 1, 'z': 2}
# drawn along the picture, so along the length of what is made of lines round and along (hair lies down, as thatch does)
LONG = {'wood', 'bark', 'silk', 'bone', 'horn'}
# (the rings of a sawn end are laid on by themselves where wood ends)
END = 'end'


def over(made, name, across=None, down=None, along=None):
	"""
	A stuff laid over with the surface `name`: one picture is `across` metres along its grain or its courses, `down` metres the other way.
	`along`: the axis of the part's own the grain or the courses run on, x where not said (as `box` and `plank` lie). What is made of lines round
	and along (`tube`, `lathe`, `sheet`) needs none: what has a grain (`LONG`) runs the length of it, courses run round
	"""
	usual = METRES.get(name, (1.0, 1.0))
	made.surface = (name, across or usual[0], down or usual[1], None if along is None else AXES[along])
	return made


def surface_of(made):
	return getattr(made, 'surface', None)


def names_of(parts):
	"""The surfaces a building's parts are laid over with, each once: what its file's numbers count"""
	names = {surface_of(part.stuff)[0] for part in parts if surface_of(part.stuff)}
	return sorted(names | {END} if 'wood' in names else names)


def laid(part, vertices, names):
	"""Each corner of a part's faces on its surface: across and down in `PER`s of a picture, which one, and 0. None: -1"""
	out = np.zeros((len(vertices), 4), '<i2')
	out[:, 2] = -1
	surface = surface_of(part.stuff)
	if not surface:
		return out
	name, across, down, axis = surface
	form = part.form
	# (each part on a stretch of the picture of its own, so that no two planks side by side are the same)
	shift = np.array([(part.number * 0.61803) % 1, (part.number * 0.75488) % 1])
	places = np.zeros((len(vertices), 2), 'f8')
	which = np.full(len(vertices), names.index(name))
	groups = {}
	first = 0
	for face in form.faces:
		here = slice(first, first + len(face))
		first += len(face)
		if form.flat is not None and axis is None:
			looks, ends = 0, len(face) > 4
			spots = form.flat[here]
			spots = spots[:, ::-1] if name in LONG and not ends else spots
		else:
			grain = axis or 0
			aside = [each for each in range(3) if each != grain]
			own = form.own[list(face)]
			way = np.abs(sum(np.cross(own[k] - own[0], own[k + 1] - own[0]) for k in range(1, len(own) - 1)))
			# (which way it looks on its part: along the grain it is a cut end; else the grain runs on it, and it goes down by the axis it does not look along)
			looks = int(np.argmax(way))
			ends = looks == grain
			spots = own[:, aside] if ends else own[:, (grain, aside[1] if looks == aside[0] else aside[0])]
		if ends and name == 'wood':
			middle = (spots.min(0) + spots.max(0)) / 2
			places[here] = (spots - middle) / METRES[END] + 0.5
			which[here] = names.index(END)
			looks = 'end'
		else:
			places[here] = spots / (across, down) + shift
		groups.setdefault((looks, *(places[here].min(0) // STRETCH)), []).append(here)
	# (whole pictures taken off, so that the numbers stay small: off every `STRETCH` of a long wall)
	for slices in groups.values():
		rows = np.concatenate([np.arange(each.start, each.stop) for each in slices])
		places[rows] -= np.floor(places[rows].min(0))
	most = np.abs(places).max() * PER
	if most > 32767:
		raise ValueError('part %d is %.0f pictures of %s long: its `own` is not in metres, or its picture is too small' % (part.number, most / PER, name))
	out[:, :2] = np.round(places * PER)
	out[:, 2] = which
	return out
