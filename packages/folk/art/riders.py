"""
Who rides among the Windhollow, each a horse (`steed.py`) and a person in one model, and the horse alone:
- `hornrider`: their line on horseback, a lance with the names of the dead tied under its blade
- `hornrider_hessa`: Hessa, the captain at the headland (chapter 1), with a curved blade
- `steppehorse`: the horse without anybody, for camps and films
"""
import math
import numpy as np
from mathutils import Vector
from brush import noise, rgb, span
from dress import Kin, creases, knuckles
from form import V, foot_fn, plate, rows, tube
from frame import Thing
from model import unit
from motion import keys, smooth
from rig import Rig
from stuff import bone, border, cloth, drape, fur, leather, metal, metres, ribbon, stitches, strands, studs
import riding
import steed
import steppe
import trinkets
import written
from riding import Mounted, Ride, Steed, held, pulse, wave

# how high over the ground those who ride are made: standing on the saddle's height, over the horse, so that the light on either is its own
LIFT = 1.36
HIDE, HIDEDARK, HIDELIGHT = '#6e4a34', '#3e2a24', '#9a6e4a'
WRAP = '#97805c'
BONE = '#b8a47c'
SKIN = '#bd7a52'


# ------------------------------------------------------------------ how who rides moves
class Weapon:
	"""What is in the right hand, by how it is carried and how it strikes: moments of a pose"""
	def __init__(self, rest, run, first, second, cheer):
		self.rest, self.run, self.first, self.second, self.cheer = rest, run, first, second, cheer


LANCE = Weapon(
	rest=dict(rh=(.40, .34, -.62), rw=(.06, .10, 1), rp=(.7, -.8, -.4), rfree=(.1,)),
	run=dict(rh=(.36, .16, -.66), rw=(-.02, 1, .16), rp=(.6, -1, .1), rfree=(0,)),
	# (from over the shoulder, down)
	first=(dict(rh=(.42, -.22, .52), rw=(-.04, 1, -.12), rp=(1, -.5, .1), cst=(-10, -26, 0), spn=(-4, -10, 0)), dict(rh=(.44, -.32, .58), rw=(-.02, 1, -.06), cst=(-13, -30, 0)), dict(rh=(.10, .88, -.08), rw=(-.04, 1, -.62), rp=(1, -.3, .3), cst=(24, 20, 4), spn=(12, 8, 0)),
		dict(rh=(.12, .84, -.16), rw=(-.04, 1, -.66), cst=(26, 18, 4))),
	# (from the hip, level, the whole of them behind it)
	second=(dict(rh=(.52, -.60, -.42), rw=(-.06, 1, -.02), rp=(.7, -1, .1), cst=(2, -34, 0), spn=(2, -12, 0)), dict(rh=(.54, -.68, -.40), rw=(-.06, 1, 0), cst=(0, -38, 0)), dict(rh=(.16, .90, -.36), rw=(-.10, 1, -.26), rp=(.9, -.6, .1), cst=(20, 28, 0), spn=(10, 10, 0)),
		dict(rh=(.18, .84, -.40), rw=(-.10, 1, -.28), cst=(20, 24, 0))),
	cheer=(dict(rh=(.34, .10, .86), rw=(.05, .10, 1)), dict(rh=(.36, .16, .52), rw=(.10, .20, 1))))
BLADE = Weapon(
	rest=dict(rh=(.44, .34, -.70), rw=(.10, .86, .62), rp=(.7, -.8, -.4), rfree=(.1,)),
	run=dict(rh=(.62, .10, -.42), rw=(.42, .30, .90), rp=(.8, -.9, .1), rfree=(0,)),
	first=(dict(rh=(.34, -.16, .84), rw=(.10, -.70, .70), rp=(1, -.4, .2), cst=(-12, -24, 0), spn=(-5, -10, 0)), dict(rh=(.34, -.24, .88), rw=(.05, -.90, .50), cst=(-15, -28, 0)), dict(rh=(.42, .84, -.02), rw=(.10, 1, -.20), rp=(1, -.3, .3), cst=(22, 16, 8), spn=(12, 6, 0)),
		dict(rh=(.46, .30, -.88), rw=(.30, .10, -1), cst=(30, 26, 10))),
	second=(dict(rh=(-.42, .52, .34), rw=(-.90, -.10, .50), rp=(.6, .4, -.6), cst=(4, 30, 0), spn=(2, 12, 0)), dict(rh=(-.48, .46, .38), rw=(-.95, -.30, .40), cst=(3, 34, 0)), dict(rh=(.30, .92, -.08), rw=(.35, 1, -.06), rp=(1, -.3, .1), cst=(16, -8, 4), spn=(8, -4, 0)),
		dict(rh=(.92, .06, -.10), rw=(.90, -.50, .10), cst=(8, -34, 6))),
	cheer=(dict(rh=(.26, .10, .94), rw=(.05, .14, 1)), dict(rh=(.32, .20, .56), rw=(.20, .30, 1))))
# the left hand on the reins, over the bone of the saddle
REINS = dict(lh=(-.34, .56, -.70), lw=(-.3, 1, .4), lp=(.8, -.5, -.6), lfree=(.25,))
SIT = dict(hipr=(4, 0, 0), spn=(2, 0, 0), cst=(4, 0, 0), hed=(-3, 0, 0), **REINS)


def ways(rig, weapon=LANCE):
	"""Who sits on it, and all the clips there are"""
	actor = Mounted(rig, **{**SIT, **weapon.rest})
	base = {name: actor.base[name] for name in ('hip', 'hipr', 'spn', 'cst', 'hed', 'rh', 'lh', 'rw', 'lw', 'rp', 'lp', 'rfree', 'lfree', 'lf', 'rf')}

	def add(name, by): return tuple(a + b for a, b in zip(actor.base[name], by))

	def resting(t, long):
		p = t / long
		breath = math.sin(math.tau * p * round(long / 3.4) - .5)
		pull = held(t, 2.5, 4.7, .3)
		look = held(t, 6.4, 9.0, .5)
		pat = held(t, 10.6, 13.0, .5)
		return {'hip': (0, 0, .004 * breath), 'spn': add('spn', (.8 * breath - 5 * pull + 7 * pat, 0, 1.6 * math.sin(math.tau * p))), 'cst': add('cst', (1.2 * breath - 6 * pull + 9 * pat, -10 * look + 6 * pat, 0)),
			'hed': add('hed', (1.2 * breath + 4 * pull + 8 * pat, -34 * look + 6 * pat, 0)), 'lh': add('lh', (.05 * pull - .02 * pat, -.18 * pull + .20 * pat + .02 * math.sin(t * 13) * pat, .10 * pull + .06 * pat)),
			'rh': add('rh', (0, 0, .008 * breath))}

	def galloping(p):
		"""Up off the saddle, over the neck, the back still while the horse goes under it"""
		return {**weapon.run, 'hip': (0, .07, .085 - .070 * math.cos(math.tau * (p - .86))), 'hipr': (24 + 4 * wave(p, 1, .30), 0, 0), 'spn': (10 - 2 * wave(p, 1, .35), 0, 0), 'cst': (9 - 3 * wave(p, 1, .40), -8, 0), 'hed': (-31 + 2 * wave(p, 1, .45), 7, 0),
			'lh': (-.30, .66 + .05 * wave(p, 1, .4), -.62 + .06 * wave(p, 1, .45)), 'rh': tuple(a + b * wave(p, 1, .5) for a, b in zip(weapon.run['rh'], (0, .015, .045))), 'level': (.75,)}

	def ambling(p):
		return {'hip': (.006 * wave(p, 1, .1), .010 * wave(p, 2, .2), .006 * wave(p, 2, .3)), 'hipr': (4 + 1.6 * wave(p, 2, .25), 0, -1.5 * wave(p, 1, .1)), 'spn': (2 - 1.4 * wave(p, 2, .3), 0, 1.6 * wave(p, 1, .1)), 'cst': (4, 2.5 * wave(p, 1, .3), 0), 'hed': (-3 + 1.2 * wave(p, 2, .35), 0, 0),
			'rh': add('rh', (0, .02 * wave(p, 2, .3), .012 * wave(p, 2, .35)))}

	def reared(t, long=2.1, high=1.0):
		k = held(t, .30, 1.42, .30) * high
		land = pulse(t, 1.50, .14) * high
		return {'hip': (0, .06 * k, .05 * k - .05 * land), 'hipr': (4 + 20 * k + 6 * land, 0, 0), 'spn': (2 + 12 * k + 8 * land, 0, 0), 'cst': (4 + 14 * k + 10 * land, 0, 0), 'hed': (-3 - 24 * k - 6 * land, 0, 0), 'lh': add('lh', (0, .16 * k, .14 * k)), 'rh': add('rh', (.34 * k, -.06 * k, .22 * k)), 'level': (.55,)}

	def shied(t):
		k = held(t, .16, 1.35, .22)
		first = pulse(t, .34, .13)
		return {'hip': (-.05 * first, .02 * k, .02 * k), 'hipr': (4 + 12 * k, 0, -10 * first), 'spn': (2 + 8 * k, 0, -16 * first), 'cst': (4 + 8 * k, 16 * first, -12 * first), 'hed': (-3 - 12 * k, -28 * first + 34 * held(t, .6, 1.4, .25), 0),
			'lh': add('lh', (0, .10 * k, .04 * k)), 'rh': add('rh', (.40 * first, -.05 * k, .30 * first))}

	def struck(t):
		k = pulse(t, .10, .09) + .4 * pulse(t, .24, .09)
		return {'hip': (0, -.03 * k, 0), 'spn': add('spn', (-12 * k, 0, 8 * k)), 'cst': add('cst', (-14 * k, 16 * k, 6 * k)), 'hed': add('hed', (12 * k, -16 * k, 8 * k)), 'rh': add('rh', (.20 * k, -.10 * k, .14 * k))}

	# (over its neck, once over in the air, and down on the back; one knee up, one arm out)
	limp = dict(hipr=(0, 0, 0), spn=(-4, 0, 6), cst=(-4, 0, 6), hed=(-8, 30, 10), rh=(.86, .02, -.30), lh=(.70, .14, .50), rfree=(1,), lfree=(1,), lf=(.20, .10, .10), rf=(.10, -.02, 0), lfr=(24, 34, 0), rfr=(20, 30, 0), lk=(.5,), rk=(.3,))
	fall_ = keys((0, {**base, 'sits': (1,), 'fly': (0, 0, 0), 'flyr': (0, 0, 0)}), (.14, dict(cst=(-20, 14, 6), spn=(-10, 0, 4), hed=(-12, -10, 0), rh=(.60, .10, .10), rfree=(1,), sits=(1,))),
		(.40, dict(sits=(1,), hipr=(26, 0, 0), spn=(18, 0, 0), cst=(26, 0, 0), hed=(-10, 0, 0), lh=(.10, .80, .10), rh=(.40, .70, .20), lfree=(1,), hip=(0, .10, .12), fly=(-.02, .16, -.10), flyr=(26, 0, 6))),
		(.54, dict(sits=(0,), fly=(-.12, .60, .02), flyr=(74, 6, 8), hip=(0, 0, 0), lf=(.10, -.30, .10), rf=(.16, .10, .24), hipr=(4, 0, 0))), (.74, dict(fly=(-.26, 1.02, -.52), flyr=(158, 12, 6), spn=(24, 0, 0), cst=(30, 0, 0), hed=(30, 0, 0), rh=(.70, .60, .20), lh=(.60, .70, .30), rf=(.20, .40, .40), lf=(.10, .20, .30))),
		(.94, dict(fly=(-.36, 1.30, -1.25), flyr=(262, 14, 2))), (1.02, dict(fly=(-.37, 1.36, -1.305), flyr=(272, 15, 0), **limp)), (1.14, dict(fly=(-.38, 1.44, -1.25), flyr=(266, 16, 0))), (1.28, dict(fly=(-.39, 1.48, -1.315), flyr=(270, 17, 0), rh=(.86, -.04, -.30), lh=(.74, -.02, .46))),
		(2.3, dict(hed=(-8, 44, 14), lf=(.30, .04, .04))))

	def drowned(t):
		"""Torn off the horse's back, over and over, hands up out of the water, then not"""
		off = smooth((t - .24) / .26)
		beat = t * 8.5
		down = smooth((t - 1.9) / 1.3)
		return {'sits': (1 - off,), 'fly': (1.75 * smooth(t / 1.4) * off, -.55 * smooth(t / 1.8), -.42 * off + .16 * math.sin(t * 3.1) - 1.75 * down), 'flyr': (120 * smooth((t - .3) / 1.0) + 150 * smooth((t - 1.3) / 1.8), 70 * math.sin(t * 1.3), 90 * smooth((t - .2) / .6)),
			'rh': (.60 + .20 * math.sin(beat), .30 * math.cos(beat), .62 + .24 * math.sin(beat * .7)), 'lh': (.60 + .20 * math.cos(beat), .34 * math.sin(beat + 1), .56 + .28 * math.cos(beat * .8)), 'rfree': (1,), 'lfree': (1,), 'spn': (-10 + 16 * math.sin(t * 5), 0, 8 * math.sin(t * 4)), 'cst': (-8 + 16 * math.sin(t * 5.4), 0, 0),
			'hed': (-22, 20 * math.sin(t * 4), 0), 'lf': (.10, .28 * math.sin(beat) * off, .20), 'rf': (.10, -.28 * math.sin(beat) * off, .20), 'lfr': (26, 10, 0), 'rfr': (26, 10, 0)}

	def blow(name, long, hit, moments, horse):
		ready, drawn, lands, follows = moments
		still = {name: base[name] for name in ('hipr', 'spn', 'cst', 'hed', 'hip', 'rh', 'rw', 'rp', 'rfree')}
		said = keys((0, still), (hit * .62, {**ready, 'rfree': (0,), 'hip': (0, -.02, .06)}), (hit * .78, {**drawn, 'hip': (0, -.03, .08)}), (hit, {**lands, 'hip': (0, .07, .05), 'hipr': (12, 0, 0), 'hed': (-14, -8, 0)}), (hit + .14, {**follows, 'hip': (0, .07, .02)}), (hit + .34, {**follows, 'hipr': (10, 0, 0)}), (long, still))
		under = keys(*horse)
		return Ride(name, long, lambda t: {**under(t), **said(t)}, hit=hit)

	zero = riding.ZERO
	first = blow('Melee_1H_Attack_Chop', 1.30, .50, weapon.first, [(0, zero), (.26, {'go': (0, -.13, .03), 'steed': (-13, -3, 0), 'crest': (-10, 0, 0), 'skull': (18, 0, 0), 'fore.l': (0, .10, .24), 'fore.lr': (66, 0, 0), 'fore.r': (0, .02, .08), 'fore.rr': (30, 0, 0), 'ear.l': (-30, 0, 0), 'ear.r': (-30, 0, 0)}),
		(.38, {'steed': (-15, -3, 0), 'fore.l': (0, .24, .22)}), (.50, {'go': (0, .19, -.09), 'steed': (5, 5, 0), 'withers': (3, 0, 0), 'crest': (14, 6, 0), 'skull': (-8, 8, 0), 'fore.l': (.03, .30, 0), 'fore.lr': (0, 0, 0), 'fore.r': (.02, .16, 0), 'fore.rr': (0, 0, 0), 'hind.l': (0, -.04, 0), 'hind.lr': (20, 0, 0), 'hind.r': (0, .06, 0)}),
		(.84, {'go': (0, .17, -.06), 'crest': (4, 4, 0)}), (1.06, {'fore.l': (0, .14, .08), 'fore.r': (0, .05, .02), 'hind.l': (0, 0, .03)}), (1.30, zero)])
	second = blow('Melee_1H_Attack_Slice_Diagonal', 1.20, .44, weapon.second, [(0, zero), (.24, {'go': (.05, -.10, -.06), 'steed': (-3, -9, 0), 'withers': (0, -5, 0), 'crest': (-6, 8, 0), 'skull': (12, 4, 0), 'fore.r': (.06, -.04, .06), 'ear.l': (-30, 0, 0), 'ear.r': (-30, 0, 0)}),
		(.44, {'go': (-.03, .15, -.05), 'steed': (2, 9, 0), 'withers': (0, 6, 0), 'crest': (8, 8, 0), 'skull': (0, 10, 0), 'bit': (14, 0, 0), 'fore.r': (.10, .18, 0), 'fore.l': (.02, .04, 0), 'hind.r': (0, -.02, 0), 'hind.rr': (22, 0, 0)}), (.78, {'go': (-.03, .13, -.04), 'bit': (0, 0, 0)}),
		(.98, {'fore.r': (.04, .08, .08), 'hind.rr': (0, 0, 0)}), (1.20, zero)])

	def cheered(t):
		a, b = weapon.cheer
		pose = keys((0, base), (.42, {**a, 'rfree': (0,), 'cst': (-6, -8, 0), 'hed': (-14, 0, 0)}), (.72, b), (1.02, a), (1.32, b), (1.60, a), (2.1, base))(t)
		k = held(t, .30, 1.42, .30)
		return {**pose, 'hipr': (4 + 10 * k, 0, 0), 'spn': (2 + 6 * k, 0, 0), 'lh': add('lh', (0, .10 * k, .08 * k))}

	clips = [riding.idle(rider=resting), riding.running(rider=galloping), riding.walking(rider=ambling), first, second, riding.flinching(rider=struck), riding.dying(rider=fall_), riding.rearing(rider=reared), riding.shying(rider=shied), riding.swept(rider=drowned),
		riding.rearing('Cheer', high=.52, rider=cheered)]
	return actor, clips


def alone(rig):
	"""The clips of a horse with nobody on it"""
	return Steed(rig), [riding.idle(), riding.grazing(), riding.walking(), riding.running(), riding.running(.56, 'Bolt', 1.12, head=15), riding.panic(), riding.cowering(), riding.flinching(), riding.dying(), riding.rearing(), riding.shying(), riding.swept(), riding.rearing('Cheer', high=.52)]


# ------------------------------------------------------------------ who rides
def seated(name, woman=False, **build):
	"""A person of the folk made over a horse: their joints hang from its body"""
	k = Kin(name, woman=woman, ankle=.10 + LIFT, **build)
	r = k.rig
	for s in ('.l', '.r'):
		toes = r.joints['toes' + s]
		toes[1].z = LIFT + .035
		r.ends['toes' + s].z = LIFT + .030
	people = dict(r.joints)
	r.joints.clear()
	r.joints['root'] = people.pop('root')
	steed.joints(r)
	for joint, (parent, at) in people.items():
		r.joints[joint] = ('steed' if joint == 'hips' else parent, at)
	r.moved = ('steed', 'hips')
	k.m.tall = 2.35
	# (how tall the rider alone is: what is laid on a body goes by it)
	k.m.stands = 1.9
	k.m.sits = True
	return k


def riderless(name):
	k = Thing(name, 1.9)
	r = steed.joints(k.rig)
	r.joints['hips'] = ('steed', Vector(steed.SEAT))
	r.ends['hips'] = Vector(steed.SEAT) + Vector((0, 0, .1))
	r.joints['head'] = ('skull', Vector((0, -.96, 1.60)))
	r.ends['head'] = Vector((0, -.96, 1.80))
	r.moved = ('steed', 'hips')
	return k


def skin(c, tone=SKIN, red='#b0452f'):
	from stuff import skin as flesh
	flesh(c, tone, red)


def soft_boots(k, colour=HIDE, wrap=WRAP, lifted_by=LIFT):
	"""Boots of hide with no heel, bound to the knee"""
	low = Rig(ankle=.10, shin=.385, thigh=.39, hipwide=.115, foot=.21, toe=.08)
	shape = foot_fn(low, 1.12, 1.0, 1.0, .5)
	lifted = lambda u, v: np.asarray(shape(u, v)) + V(0, 0, lifted_by)

	def sole(c):
		leather(c, colour)
		c.lay('#2c1e1c', span(np.abs(c.u - .5), .34, .38))
		c.flat()
		c.line([(-c.wide * .3, c.tall * .30), (0, c.tall * .42), (c.wide * .3, c.tall * .30)], .016, wrap, .002, .9, (0, 0))

	def shaft(c):
		leather(c, colour)
		c.flat()
		for i in range(6):
			at = c.tall * (.20 + i * .135)
			for lean in (-1, 1):
				ribbon(c, [(-c.wide * .5, at + lean * .022), (c.wide * .5, at - lean * .022)], .014, wrap, .15, high=.004)
		border(c, 't', .030, HIDELIGHT, .9)
	k.greave(shaft, (.56, 1), size=1.10, by=.014, top=.020, foot=.008)
	k.m.surf(lifted, 10, [0, .05, .15, .3, .45, .6, .75, .9, 1], sole, ('foot.l', 'toes.l'), mirror=True, fine=.9, off=(k.rig['foot.l'].x, None, LIFT + .03))


def painted_arm(tone, bands=True):
	"""Bare, scarred, bars of yellow round it"""
	return steppe.bare(tone, ((.36, .016), (.43, .010)) if bands else ())


def old_bone(c, on):
	"""Bone that has been out in all weathers for years, where `on` says there is some: stained in its cracks, chipped"""
	x, y = metres(c)
	c.lay('#8a7250', on * span(noise(x, y, .030, c.seed + 31, 3), .46, .74) * .65)
	c.lay('#4c382a', on * span(noise(x, y * .3, .007, c.seed + 32, 2), .68, .84) * .55)


def rib(c, line, wide, tone=BONE):
	"""One rib laced on hide: its shadow, itself, and what the years did to it"""
	d, _ = c.line(line, wide * 1.25, '#33211b', .005, .8, (.05, .4))
	was = c.colour.copy()
	c.line(line, wide, tone, .003, 1, (.15, .5))
	old_bone(c, np.clip(np.abs(c.colour - was).sum(-1) * 4, 0, 1))
	c.high = c.high + .009 * span(d, wide * .6, .002)


def ribbed_plate(k, tone=BONE, colour=HIDE):
	"""A coat of hide with the ribs of some beast laced on it, no two alike"""
	def paint(c):
		leather(c, colour)
		c.front((0, 0, 0), both=True)
		for i, (long, drop) in enumerate(((.150, .000), (.158, .004), (.118, -.003), (.146, .006), (.104, .000))):
			z = k.nk - .085 - i * .060
			rib(c, [(.020, z), (long * .6, z + .012), (long, z - .010 - drop), (long + .018, z - .034 - drop)], .020 - .002 * (i % 2), tone)
			c.line([(0, z - .010), (0, z + .012)], .008, written.STORMDARK, .002, .9, (0, 0), 0)
		c.flat()
	return paint


def hood(k, colour=HIDE, rim='#8a6a4c', rimtip='#d8bc90'):
	"""A cap of hide edged with pelt, a plate of bone on the brow, horsehair on top and a tail of it down the back"""
	def cap(c):
		leather(c, colour)
		c.flat()
		for at in (.18, .44, .72):
			d, _ = c.line([(c.wide * (at - .5), 0), (c.wide * (at - .5), c.tall)], .006, HIDEDARK, .002, .8, (0, 0), 0)
			c.high = c.high - .004 * np.exp(-(d / .006) ** 2)
			stitches(c, [(c.wide * (at - .5) + .012, 0), (c.wide * (at - .5) + .012, c.tall)], WRAP)
	k.cap(cap, [(0, .82), (.12, .80), (.20, .56), (.27, .24), (.42, .12), (.62, .06), (1, .0)], .075, 1.05, fine=1.2, rim=.010, us=(0, .10, .19, .235, .32, .45, .60, .80, 1), vs=(0, .12, .28, .46, .64, .82, 1))
	k.cap(lambda c: (fur(c, rim, rimtip, size=.030), c.lay(rgb(rim) * .5, span(c.v, .3, .0) * .4)), [(0, .765), (.13, .75), (.21, .50), (.28, .16), (.42, .02), (.62, -.04), (1, -.08)], .150, .90, vs=(.60, .72, .86, 1), us=(0, .10, .19, .235, .32, .45, .60, .80, 1), fine=1.2, rims='tb')
	H = k.H

	def bones(c):
		bone(c, BONE)
		c.flat()
		border(c, 'tb', .005, '#8a6c48', .8)
		for s in (-1, 1):
			c.line([(s * c.wide * .07, c.tall * .25), (s * c.wide * .18, c.tall * .66), (s * c.wide * .30, c.tall * .30), (s * c.wide * .42, c.tall * .60)], .007, '#5a3a28', .002, .9, (.2, .2), 0)
	k.m.surf(plate([H(-.30, -.36, .88), H(-.17, -.49, .92), H(0, -.545, .945), H(.17, -.49, .92), H(.30, -.36, .88)], [(-.8, -.6, .2), (-.4, -.9, .3), (0, -1, .35), (.4, -.9, .3), (.8, -.6, .2)], tuple(w * k.hd.h for w in (.10, .17, .235, .17, .10)), (.006,) * 5), 3, 8, bones, 'head', both=True, rim=.010, rims='lrtb', fine=1.8, share='brow bone rider')
	crest(k, [(0, -.30, 1.04), (0, -.10, 1.13), (0, .16, 1.15), (0, .38, 1.02), (0, .52, .80)], (.06, .22, .30, .28, .14))
	horsetail(k, [(0, .40, 1.00), (0, .66, .98), (0, .86, .62), (0, .90, .05), (0, .88, -.55)])


def horsetail(k, points, wide=.15, colour='#33262a', light='#7c5a4c', tip=written.STORM):
	bones = k.rig.chain('plume', 'head', [k.H(*p) for p in points], stiff=.12, thick=.03, hang=1.0, drop=.4)

	def paint(c):
		strands(c, colour, light, 9)
		c.lay(tip, span(c.v, .62, .92) * .85)
		c.lay(written.STORM, np.exp(-((c.v - .17) / .035) ** 4))
	k.lock(points, wide, paint, tuple(bones) + ('head',), False, 'plume', flat=.7, lines=7, sides=6, front=(0, 1, 0), fine=1.0)


def crest(k, points, high, colour='#33262a', tip=written.STORM):
	"""Horsehair that stands along the head from the brow to the nape, dyed at its ends"""
	line = np.array([k.H(*p) for p in points])
	centre = V(*k.H(0, .02, .50))
	h = k.hd.h

	def shape(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		at = np.stack([np.interp(v, np.linspace(0, 1, len(line)), line[:, i]) for i in range(3)], -1)
		across = u * 2 - 1
		tall = np.interp(v, np.linspace(0, 1, len(high)), high) * h * (1 + .16 * np.sin(v * 33) * np.sin(v * 13))
		out = at - centre
		out[..., 0] = 0
		out = unit(out)
		return at + out * (tall * (1 - np.abs(across) ** 1.8) - .012)[..., None] + V(1, 0, 0) * (.080 * h * np.sign(across) * np.abs(across) ** .7)[..., None]

	def paint(c):
		steed.strands_across(c, colour, '#8a6250')
		c.lay(tip, span(np.abs(c.u - .5), .20, .07) * .9)
	k.m.surf(shape, 6, 10, paint, 'head', fine=1.2)


def face_paint(kind, colour=written.STORM):
	"""War paint on a face, in its own measure: `band` across the eyes, `bars` down from them, `half`, `hand` over the mouth"""
	def under(c):
		X, Y = c.x, c.y
		rough = span(noise(X, Y, .05, 5, 2), .74, .50) * .88
		side = np.abs(X)
		if kind == 'band':
			c.lay(colour, span(np.abs(Y - .500 + .08 * side), .070, .052) * rough)
			c.lay('#33211f', span(np.abs(Y - .418 + .10 * side), .014, .006) * span(side, .06, .09) * rough)
		if kind == 'bars':
			for at in (.105, .165, .225):
				c.lay(colour, span(np.abs(side - at - .02 * (Y - .4)), .021, .013) * span(Y, .20, .25) * span(Y, .50, .45) * rough)
			c.lay('#33211f', span(np.abs(Y - .505), .060, .040) * span(side, .36, .30) * rough * .85)
		if kind == 'chin':
			for at in (0, .055):
				c.lay(colour, span(np.abs(side - at), .017, .010) * span(Y, .175, .150) * rough)
			c.lay(colour, span(np.abs(Y - .655), .016, .009) * span(side, .24, .20) * rough)
	return under


def scarf(k, colour=written.STORM, tail=True):
	"""Wound twice about the neck, loose, an end of it down the back"""
	def paint(c):
		cloth(c, colour, weave=.35, shade=.6)
		c.flat()
		for q, lean in ((.24, .10), (.50, -.07), (.74, .08)):
			at = c.v - q - lean * np.cos(c.u * math.pi)
			c.lay(written.STORMDARK, np.exp(-(at / .045) ** 2) * .85)
			c.lay('#d6bb84', np.exp(-((at + .09) / .05) ** 2) * .30)
			c.high = c.high - .008 * np.exp(-(at / .05) ** 2)
		c.lay('#8b7852', span(noise(*metres(c), .11, c.seed + 4, 4, .6), .34, .70) * .62)
	nk = k.nk
	k.over(lambda u: nk + .052 + .012 * np.cos(u * 5), lambda u: nk - .066 - .038 * np.cos(u * math.pi), lambda u, v: .020 + .032 * np.abs(np.sin(v * math.pi * 1.9 + .25 + .5 * np.sin(u * 4))) ** .8, paint, 10, 6, 1.2, .012, bones=('chest', 'neck'))
	if tail:
		k.tail('scarf', 'chest', [(.05, k.yn + .10, nk - .02), (.07, k.yn + .20, nk - .12), (.08, k.yn + .25, nk - .32), (.08, k.yn + .26, nk - .54)], .10, written.named(colour), front=(0, 1, 0), down=5, across=2, share='scarf tail')


def pelt_collar(k, colour='#8a6a4c', tip='#d6b88c'):
	trinkets.ruff(k, lambda c: fur(c, colour, tip, size=.036), 1.0, .09, .045, .085)


def shoulder_hide(k, bony=False, size=1.0):
	"""Hide over the shoulder in two layers, a rib sewn on its edge (a captain: two, and a row of teeth)"""
	def paint(c):
		leather(c, HIDE)
		c.flat()
		x, y = metres(c)
		c.lay(HIDELIGHT, span(noise(x, y, .06, c.seed + 5, 3), .50, .80) * .45)
		c.line([(-c.wide * .5, c.tall * .50), (0, c.tall * .54), (c.wide * .5, c.tall * .50)], .014, HIDEDARK, .008, .75, (0, 0))
		stitches(c, [(-c.wide * .5, c.tall * .46), (0, c.tall * .50), (c.wide * .5, c.tall * .46)], WRAP)
		for at in ((.24, .78) if bony else (.78,)):
			rib(c, [(-c.wide * .42, c.tall * at + .010), (0, c.tall * at - .010), (c.wide * .42, c.tall * at + .010)], .022)
		border(c, 'lrb', .008, HIDEDARK, .8)
	k.shoulder(paint, size, out=.86, up=.62, low=lambda s: 1.0 - .10 * np.abs(np.sin(s * 5)), wide=(.17, .23, .25, .23), long=1.5, fine=1.4, us=10, vs=6)


def breeches(k, colour='#5a4a44'):
	def paint(c):
		cloth(c, colour, weave=.3, shade=.6)
		creases(c, (.10, .18, .42, .52), colour, .020, .55)
		c.flat()
		# (where the saddle has rubbed them: hide sewn on)
		leather(c, HIDELIGHT, span(np.abs(c.u - .16), .15, .13) * span(c.v, .06, .09) * span(c.v, .52, .49))
	k.leg(paint, 1.06, (0, .64), .10)


def hands(k, tone=SKIN):
	def paint(c):
		skin(c, tone)
		knuckles(c)
		steppe.lived(c, .8, .35)
		if not getattr(c, 'finger', False):
			leather(c, HIDEDARK, span(c.v, .34, .28))
	k.fist(paint, 1.02)


def bracers(k):
	def paint(c):
		leather(c, HIDE)
		c.flat()
		for i in range(5):
			at = c.tall * (.14 + i * .18)
			ribbon(c, [(-c.wide * .5, at + .012 * math.sin(i * 5)), (c.wide * .5, at + .012 * math.sin(i * 5 + 1))], .010 + .003 * (i % 2), WRAP if i % 3 else HIDEDARK, .2, high=.004)
		rib(c, [(0, c.tall * .10), (0, c.tall * .90)], .024)
	k.cuff(paint, (.56, .97), 1.04, flare=.010, lines=4)


def tassets(k, share='tasset'):
	"""Hide over the thighs, cut in rags, that lies on the saddle"""
	def paint(c):
		leather(c, HIDELIGHT)
		c.flat()
		border(c, 'lrb', .012, HIDEDARK, .8)
		stitches(c, [(-c.wide * .32, c.tall * .1), (-c.wide * .32, c.tall * .9)], '#e8d8b0')
	k.hip(paint, 1.10, .30, .185, lambda s: 1 - .13 * np.abs(np.sin(s * 6 + 1)), by=.035, share=share, narrow=.82, bones=lambda p: {'hips': .25, 'upperleg.l': .75})
	k.hip(paint, .52, .26, .150, lambda s: 1 - .13 * np.abs(np.sin(s * 6 + 1)), by=.030, share=share, narrow=.85, bones=lambda p: {'hips': .20, 'upperleg.l': .80})


def belt(k):
	k.belt(lambda c: (leather(c, HIDEDARK), c.flat(), border(c, 'tb', .008, WRAP, .8), studs(c, [(c.wide * (a - .5), c.tall / 2) for a in (.3, .5, .7)], .012, BONE)), high=.075, by=.024)


def name_mantle(k, longs=((.80, .66, .74), (.70, .82, .62))):
	"""What a captain carries: the names of all who rode with them and do not any more, down the back from both shoulders"""
	for (s, x), long in zip((('.l', 1), ('.r', -1)), longs):
		at = (.135 * x, k.yn + .150, k.nk - .060)
		written.strips(k, 'mantle' + s, 'chest', at, long, .078, way=(.05 * x, .16, 0), spread=(.062 * x, 0, 0), front=(0, 1, 0), stiff=.04, share='mantle strip')
		written.knot(k, at, .034, 'chest', axis=(1, 0, 0), wide=.095, share='mantle knot')


def saddle_strips(k, own=True, longs=(.52, .40, .46)):
	"""The names behind the saddle, either side of the horse"""
	for s, x in (('.l', 1), ('.r', -1)):
		written.strips(k, 'names' + s, 'steed', (.236 * x, .315, 1.155), longs if x > 0 else longs[::-1], .062, way=(.10 * x, .06, 0), spread=(0, .060, 0), front=(x, 0, 0), team=1 if own else None, share='saddle strip')


def tail_tie(k):
	at = steed.V(0, .93, .845)
	written.knot(k, at, .044, ('dock.2',), axis=(0, .05, 1), wide=.034, share='tail knot')


def horn_strips(k):
	"""One on a horn, tied by who rides"""
	written.knot(k, (.140, -.850, 1.800), .042, 'skull', axis=(.4, .9, .1), wide=.020, share='thong knot')
	written.strips(k, 'hornname', 'skull', (.165, -.845, 1.775), (.30, .23), .040, spread=(0, .030, 0), front=(1, 0, 0), share='thong strip', joints=2, down=4)


def hornrider():
	"""Who rides in their line: a lean one in hide and laced ribs on a horned horse of the steppe, a long lance with the names of the dead under its blade"""
	k = seated('hornrider', wide=.98, deep=.98, waist=.94, chest=1.0, shoulder=.248, bulk=.85)
	steed.body(k, steed.DUN, marked=True, bridled=True)
	steed.war_paint(k, steed.DUN)
	steed.harness(k, None)
	k.trunk(ribbed_plate(k), 1.5)
	belt(k)
	tassets(k)
	k.arm(painted_arm(SKIN), .93, bulge=.86)
	bracers(k)
	hands(k)
	breeches(k)
	soft_boots(k)
	shoulder_hide(k, size=.98)
	k.head(dict(skin=SKIN, red='#b0452f', dark='#5a2a24', brow='#241a1c', iris='#5a4326', lip='#a0503f', frown=.75, stubble=.35, stubbled='#3a2a28', look='hooded', under=face_paint('band')), .252, cheek=1.35, jaw=1.02, nose=1.05, chin=1.05)
	steppe.face_wrap(k)
	hood(k)
	scarf(k)
	saddle_strips(k)
	horn_strips(k)
	tail_tie(k)
	written.strips(k, 'armname', 'upperarm.r', tuple(k.rig['upperarm.r'] + Vector((-.150, .02, -.20))), (.27, .20), .042, spread=(0, .034, 0), front=(-1, 0, 0), share='thong strip', joints=2, down=4)
	ridden_hard(k)
	return k.done([('name_lance', 'handslot.r')], ways(k.rig, LANCE))


def hornrider_hessa():
	"""Hessa, a captain of the riders: no helm, a crown of bone and small horns, the names of a whole company down her back, on an ash-grey horse with one horn broken"""
	k = seated('hornrider_hessa', woman=True, wide=1.0, deep=.98, bulk=.95, shoulder=.222)
	steed.body(k, steed.ASH, marked=True, bridled=True, broken=True)
	steed.war_paint(k, steed.ASH)
	steed.harness(k, None)
	k.trunk(ribbed_plate(k), 1.5)
	belt(k)
	tassets(k)
	tone = '#a9683f'
	k.arm(painted_arm(tone), .95, bulge=.86)
	bracers(k)
	hands(k, tone)
	breeches(k, '#4c4048')
	soft_boots(k)
	shoulder_hide(k, bony=True, size=1.02)
	k.head(dict(skin=tone, red='#a83c2c', dark='#4e241e', brow='#1c1416', iris='#c08a2e', lip='#8e4038', frown=.65, look='fox', eye=1.02, tilt=.06, under=face_paint('bars'), scar=[(.25, .62), (.21, .50), (.23, .36), (.19, .27)]), .246, cheek=1.35, jaw=1.0, chin=1.05, nose=1.0, gap=1.02)

	def hair(c):
		strands(c, '#2a1e20', '#7a5648', 13)
		c.lay('#b8aca4', np.exp(-((c.u - .20) / .035) ** 2) * .75)
	k.cap(hair, [(0, .86), (.10, .80), (.18, .58), (.26, .42), (.42, .14), (1, .04)], .070, fine=1.4)
	horsetail(k, [(0, .30, .92), (0, .60, .94), (0, .84, .58), (0, .90, .0), (0, .86, -.80)], .20, '#2a1e20', '#7a5648')
	bone_crown(k)
	pelt_collar(k, '#7c746c', '#cfc6b8')
	name_mantle(k)
	saddle_strips(k, longs=(.56, .46, .52))
	horn_strips(k)
	tail_tie(k)
	written.strips(k, 'armname', 'upperarm.r', tuple(k.rig['upperarm.r'] + Vector((-.150, .02, -.20))), (.30, .24), .042, spread=(0, .034, 0), front=(-1, 0, 0), share='thong strip', joints=2, down=4)
	ridden_hard(k)
	return k.done([('captain_blade', 'handslot.r')], ways(k.rig, BLADE))


def kell_dressed(k, lifted_by):
	"""Kell, the younger brother of Torrun, who laughs: a sleeveless hide coat worn open, a band of yellow round loose hair, the names on both arms because one was full"""
	tone = '#b87850'

	def coat(c):
		skin(c, tone)
		steppe.lived(c, .8)
		c.front((0, 0, 0), both=True)
		# (nothing on his ribs but skin)
		for i in range(4):
			down = k.nk - .19 - i * .034
			c.line([(.004, down - .010), (.040, down), (.085, down - .016)], .009, '#6e4434', .002, .55, (.3, .3))
			c.line([(.004, down + .001), (.040, down + .011), (.085, down - .005)], .006, '#d2a78a', .001, .40, (.3, .3))
		open_ = .030 + .10 * span(c.y, k.nk - .30, k.nk)
		leather(c, '#7c5638', span(np.abs(c.x), open_ - .004, open_ + .004))
		c.lay('#3a2822', np.exp(-((np.abs(c.x) - open_) / .007) ** 2) * .8)
		for at in (.12, .20, .28):
			c.line([(0, k.nk - at), (open_.max() * .6, k.nk - at + .008)], .007, WRAP, .002, .9, (0, .2), 0)
		c.flat()
		# (behind it is whole: one seam down the spine, sewn twice, and a hand somebody has set on it for luck)
		behind = span(c.out[..., 1], -.12, .02)
		leather(c, '#7c5638', behind)
		c.front((0, 0, 0), back=True)
		c.lay('#3a2822', np.exp(-(c.x / .005) ** 2) * .75)
		c.lay(WRAP, np.exp(-((np.abs(c.x) - .013) / .004) ** 2) * span(np.abs(np.mod(c.y / .034, 1) - .5), .34, .24) * .8)
		steppe.hand(c, .085, k.nk - .20, .062, written.STORM, .8, .25)
		c.flat()
	k.trunk(coat, 1.5)
	belt(k)
	tassets(k)
	k.arm(painted_arm(tone), .95, bulge=.90)
	bracers(k)
	hands(k, tone)
	breeches(k, '#5c5046')
	soft_boots(k, lifted_by=lifted_by)
	k.head(dict(skin=tone, red='#c4503a', dark='#5a2a24', brow='#3a2620', iris='#8a6a34', lip='#a85446', frown=-.25, mouth=1.35, look='merry', eye=1.05, tilt=.05, under=face_paint('chin'), scar=[(.27, .40), (.24, .33), (.25, .27)]), .250, cheek=1.25, jaw=.98, chin=1.0, nose=.95)

	def hair(c):
		strands(c, '#4a3026', '#a87c56', 12)
	k.cap(hair, [(0, .84), (.09, .78), (.17, .60), (.25, .36), (.42, .06), (1, -.10)], .085, fine=1.4)
	for x, out, foot in ((.20, .46, -.30), (.32, .50, -.52)):
		k.lock([(x, -.10 + x * .4, .62), (out, .02 + x * .4, .20), (out - .02, .10 + x * .4, foot)], .085, hair, 'head', True, 'kell lock', flat=.6, lines=6, fine=1.0)
	horsetail(k, [(0, .34, .78), (0, .60, .70), (0, .72, .30), (0, .70, -.20)], .17, '#4a3026', '#a87c56')
	k.cap(lambda c: (cloth(c, written.STORM, weave=.3), c.flat(), written.writing(c, line=.017), border(c, 'tb', .003, written.STORMDARK, .6)), [(0, .775), (.3, .73), (1, .60)], .135, .92, vs=(.68, .84, 1), us=(0, .12, .25, .40, .60, .80, 1), fine=1.4, rims='tb')
	written.strips(k, 'band', 'head', tuple(k.H(.10, .56, .62)), (.34, .27), .046, way=(.05, .10, 0), spread=(.04, 0, 0), front=(0, 1, 0), share='thong strip', joints=2, down=4)
	for s, x in (('.l', 1), ('.r', -1)):
		arm = k.rig['upperarm' + s]
		written.knot(k, (arm.x + .010 * x, arm.y, arm.z - .135), .058, 'upperarm' + s, axis=(0, 0, 1), wide=.030, share='arm knot')
		written.strips(k, 'armname' + s, 'upperarm' + s, (arm.x + .066 * x, arm.y + .02, arm.z - .150), (.32, .24, .28) if x > 0 else (.20, .27), .044, spread=(0, .032, 0), front=(x, 0, 0), team=2 if x > 0 else None, share='thong strip', joints=2, down=4)


KELL = dict(wide=.96, deep=.95, waist=.92, chest=1.0, shoulder=.238, bulk=.82)


def hornrider_kell():
	"""Kell, younger brother of Torrun, on the red horse nobody else could sit"""
	k = seated('hornrider_kell', **KELL)
	steed.body(k, steed.RED, marked=True, bridled=True)
	steed.war_paint(k, steed.RED)
	steed.harness(k, None)
	kell_dressed(k, LIFT)
	saddle_strips(k)
	horn_strips(k)
	tail_tie(k)
	ridden_hard(k)
	return k.done([('rider_axe', 'handslot.r')], ways(k.rig, BLADE))


def kell():
	"""Kell on foot, as he comes back from the river stone: the same coat, the same band, the same names"""
	import clips
	k = Kin('kell', **KELL)
	kell_dressed(k, 0)
	ridden_hard(k)
	return k.done([('rider_axe', 'handslot.r')], clips.swordsman(k.rig, lh=(.32, .16, -.86), lfree=(1,)))


def bone_crown(k):
	"""A band of hide round the brow, a plate of bone on it and four short horns"""
	k.cap(lambda c: (leather(c, HIDE), c.flat(), border(c, 'tb', .006, WRAP, .9)), [(0, .765), (.3, .72), (1, .60)], .110, .90, vs=(.64, .8, 1), us=(0, .12, .25, .40, .60, .80, 1), fine=1.4, rims='tb')
	H = k.H
	for x, z, long in ((.15, .86, .26), (.29, .82, .38)):
		line = [H(x, -.40 + x * .55, z - .06), H(x * 1.30, -.50 + x * .55, z + long * .45), H(x * 1.50, -.40 + x * .55, z + long)]
		k.m.surf(tube(line, [(0, .040 * k.hd.h, .046 * k.hd.h), (.3, .046 * k.hd.h, .050 * k.hd.h), (.7, .030 * k.hd.h, .032 * k.hd.h), (1, .003, .003)], front=(0, -1, 0)), 6, 5, lambda c: (bone(c, BONE), c.lay('#4a342a', span(c.v, .55, 1) * .75)), 'head', mirror=True, fine=1.0, share='crown horn')
	k.m.surf(plate([H(0, -.485, .955), H(0, -.52, .84), H(0, -.49, .72)], [(0, -1, .2), (0, -1, 0), (0, -1, -.1)], tuple(w * k.hd.h for w in (.13, .19, .07)), (.008,) * 3), 4, 4, lambda c: (bone(c, BONE), c.flat(), c.line([(0, c.tall * .15), (0, c.tall * .85)], .012, written.STORM, .002, .95, (.3, .5))), 'head', both=True, rim=.010, rims='lrtb', fine=1.8, share='brow bone rider')


def steppehorse():
	"""The horse of the steppe with nobody on it: no saddle, no paint"""
	k = riderless('steppehorse')
	steed.body(k, steed.DUN)
	ridden_hard(k)
	return k.done([], alone(k.rig))


def ridden_hard(k):
	"""Goes over every card at the end: the mud of the steppe from the hooves up, dust in every fold"""
	for card in k.m.cards:
		if card.get('plain'):
			continue
		painted = card is k.m.shared.get('war paint')

		def draw(c, was=card['paint'], own=card['team'], painted=painted):
			was(c)
			c.flat()
			if own and not painted:
				steppe.faded(c, 1.2)
			steppe.road(c, .62, .22, own, at=steed.over_all(c))
		card['paint'] = draw


people = {'hornrider': hornrider, 'hornrider_hessa': hornrider_hessa, 'hornrider_kell': hornrider_kell, 'kell': kell, 'steppehorse': steppehorse}
