"""
What leaves the hand. A bow's string gives as it is drawn, an arrow is taken from the quiver, laid on it and gone with the shot; a thrown
thing is gone from the hand until the next is taken. Which of the folk do so is told by what they hold (`BOWS`, `THROWN`), so their own files
say nothing of it. It is all written into their model and its clips as joints that are placed, turned and sized (`Clip.loose`,
`Clip.sizes`): the client has nothing to know about it.

When it happens is told by the marks of the clip that shoots: `taken` (the next is in the hand), `nocked` (it is on the string) and `hit` (it is gone).
"""
import numpy as np
from mathutils import Vector
from motion import FPS, smooth

BIGGER = 1.14          # as much as what is held is (`build.py`)
STRING, ARROW = 'slot.string', 'slot.arrow'
LAID = .052            # how far over the grip the arrow lies: on the fist
BESIDE = .026          # and how far to the side of the bow
QUIVER = Vector((.30, .16, -1)).normalized()   # which way an arrow points in the quiver, from the chest
TWANG = (1, -.22, .11, -.05, .02, 0)           # how a string that is let go swings, frame by frame
GROWS = .07            # seconds the next takes to come into the hand
LATE = .02             # a shot is seen this many seconds after the rules let it go: a throw is told as much earlier, or the hand is down by then

# (`half`: how far from the grip the string's ends are; `back`: how far behind it, toward who holds it, the string is; `long`: how long the shaft of its arrow is)
BOWS = dict(
	crescent_bow=dict(half=.66, back=.128, line='#f4f0ff', arrow='needle', long=.76),
	eagle_bow=dict(half=.93, back=.128, line='#e8f8ff', arrow='kited', long=.84))
# what is thrown, and the clips that throw it
THROWN = dict(gale_javelin=('Throw',), gale_ring=('Throw',), whale_lance=('Throw', 'Ultimate'))
# (the marks of the heroes' own clips, `feats.py`)
HEROES = {('skyquiver', 'Ultimate'): dict(taken=.30, nocked=.56), ('whalebane', 'Ultimate'): dict(taken=1.30)}

def fitted(model):
	"""Gives a model what goes with the thing it holds: called once it has its clips (`Kin.done`)"""
	for held, at in model.held:
		if held in BOWS: strung(model, BOWS[held])
		if held in THROWN: thrown(model, at, THROWN[held])

def moments(model, clip):
	"""When the next is taken and nocked in a clip; its marks for these are taken off it, they are not the client's"""
	said = {**dict(clip.marks), **HEROES.get((model.name, clip.name), {})}
	clip.marks = [(name, at) for name, at in clip.marks if name not in ('taken', 'nocked')]
	return said.get('taken'), said.get('nocked')

# ------------------------------------------------------------------ what is thrown

def thrown(model, slot, clips):
	for clip in model.clips:
		taken, _ = moments(model, clip)
		if clip.name not in clips: continue
		clip.marks = [('hit', clip.hit - LATE)]
		clip.leaves = lambda clip, poses, taken=taken: clip.sizes.update({slot: gone(clip, len(poses), taken)})

def gone(clip, count, taken):
	"""How big what is thrown is in the hand at every frame: whole until it leaves, then nothing until the next is taken"""
	last = int(clip.hit * clip.fps)
	return [1.0 if i <= last else smooth((i / clip.fps - taken) / GROWS) for i in range(count)]

# ------------------------------------------------------------------ a bow

def strung(model, bow):
	"""The string and the arrow drawn into the model, each on a joint of its own"""
	import gear
	rig = model.rig
	turn, slot = rig.turns['handslot.l'], rig['handslot.l']
	on_bow = lambda x, y, z: slot + turn @ Vector((x, y, z)) * BIGGER
	rig.joints[STRING] = ('hand.l', on_bow(bow['back'], 0, LAID))
	rig.joints[ARROW] = ('hand.r', rig['handslot.r'])

	half = bow['half']
	def string(m, x):
		gear.along(m, [(x + bow['back'], 0, -half), (x + bow['back'], 0, LAID), (x + bow['back'], 0, half)], [(0, .0036, .0036), (1, .0036, .0036)], gear.gleaming(bow['line']), 4, [0, (half + LAID) / (2 * half), 1], fine=.4)
	def given(p):
		# (its ends stay on the bow, its middle goes with the hand, and what is between lies straight)
		up = (p - np.array(slot)) @ np.array(turn @ Vector((0, 0, 1))) / BIGGER
		much = np.clip(np.where(up > LAID, (half - up) / (half - LAID), (half + up) / (half + LAID)), 0, 1)
		return {STRING: much, 'handslot.l': 1 - much}
	drawn_in(model, string, slot, turn, given)
	drawn_in(model, lambda m, x: getattr(gear, bow['arrow'])(m, (x, 0, 0), low=.02, high=bow['long'], share='nocked'), rig['handslot.r'], rig.turns['handslot.r'], ARROW)
	for clip in model.clips:
		taken, nocked = moments(model, clip)
		clip.leaves = lambda clip, poses, taken=taken, nocked=nocked: shoots(rig, bow, clip, poses, taken, nocked)

def drawn_in(model, draw, at, turn, bones):
	"""A thing of `gear`'s way of drawing, as a piece of a model: it is drawn far off to the side, where nothing of the body shades it, and brought to its joint"""
	aside, before = 6.0, len(model.pieces)
	draw(model, aside)
	about = np.array(turn.to_matrix())
	for piece in model.pieces[before:]:
		piece['p'] = (piece['p'] - np.array((aside, 0, 0))) * BIGGER @ about.T + np.array(at)
		piece['n'] = piece['n'] @ about.T
		piece['bones'] = bones

def shoots(rig, bow, clip, poses, taken, nocked):
	"""Where the string's middle is in a clip, and where and how big the arrow: only a clip with these marks draws the bow"""
	turn, unturned = rig.turns['handslot.l'], rig.turns['handslot.l'].inverted()
	off = rig['handslot.l'] - rig['hand.l']
	spot = lambda x, y, z: Vector((x, y, z)) * BIGGER
	middle = spot(bow['back'], 0, LAID)
	fallen = clip.loose.get('handslot.l')
	draws = nocked is not None
	loosed = int(clip.hit * clip.fps) if draws else 0
	string, arrow, sizes = [], [], []
	for i, (world, place) in enumerate(poses):
		t = i / clip.fps
		hand, other = world['hand.l'], world['hand.r']
		held, at = fallen[i] if fallen else (turn, off)
		rest = at + held @ middle
		given = rest
		if draws:
			pulled = hand.inverted() @ (place['handslot.r'] - place['hand.l'])
			if i <= loosed: given = rest.lerp(pulled, smooth((t - nocked) / .05 + .5))
			elif i - loosed < len(TWANG): given = rest + (was - rest) * TWANG[i - loosed]
		if i <= loosed: was = given
		string.append((held @ unturned, given))

		way = world['chest'] @ QUIVER
		if draws:
			over = place['hand.l'] + hand @ (off + turn @ spot(0, BESIDE, LAID))
			on = smooth((t - taken - .04) / max(nocked - taken - .06, .01))
			way = way.lerp((over - place['handslot.r']).normalized(), on).normalized()
		points = (rig.turns['handslot.r'] @ Vector((0, 0, 1))).rotation_difference(way)
		arrow.append((other.inverted() @ points, rig['handslot.r'] - rig['hand.r']))
		sizes.append(smooth((t - taken) / GROWS) if draws and i <= loosed else 0.0)
	clip.loose = {**clip.loose, STRING: string, ARROW: arrow}
	clip.sizes = {ARROW: sizes}
