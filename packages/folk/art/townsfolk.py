"""
Who lives there and cannot fight: the children and a mother of the Coldforge, three from the harbour of the Brinehold. For missions and
cinematics alone: they are in no roster, and nothing on them takes an owner's colour. Made with the same kit as the fighters, simply: a small picture, a few thousand triangles.
Those of the kilns are cold: the clay of their faces has begun to split, they wear what their parents wore, cut down, and hold what heat there is.
Those of the harbour have been wet for a year; when it falls (`refugee`, a state of theirs) they have a blanket somebody gave them.

Their clips: `Idle_A`, `Walking_A`, `Running_A`, `Hit_A`, `Death_A` and `Cower` (down on the haunches, arms over the head, for as long as it is
played). The mother sits on her heels in `Idle_A` and rocks the small one in her arms; `Stand` is how she waits on her feet.
"""
import math
import numpy as np
import coldforge
import brine
import brinehold
import kiln
import states
from beast import egg
from brush import bump, noise, rgb, span
from clips import STAND, common
from dress import Kin, Pal, creases, knuckles, said_twice
from face import draw as painted
from motion import Actor, Clip, add, smooth
from stuff import border, cloth, drape, leather, metal, metres, skin, stitches, strands
from form import V, ragged
from meld import clear, even
import trinkets

PICTURE = 512
# Which states (`states.STATES`) are made for those who cannot fight too: a people that has another for its own adds the name here
STATES = ('refugee',)
people = {}


def person(race):
	def keep(make):
		people[make.__name__] = (race, make)
		return make
	return keep


# ------------------------------------------------------------------ how they move
def cower(actor, low=.50):
	"""Down, small, both arms over the head, and shaking. `low`: how far down, in legs"""
	long = 2.4
	def fn(t):
		p = t / long * math.tau
		shake = math.sin(p * 11) * (.6 + .4 * math.sin(p * 2))
		breath = math.sin(p * 2)
		look = max(0.0, math.sin(p)) ** 6
		return dict(
			hip=(.004 * shake, -.20 * low, -low - .010 * breath), hipr=(20, 0, 0), spn=(16, 0, 0), cst=(22 - 6 * look + breath, 1.2 * shake, 0),
				hed=(26 - 22 * look, 1.5 * shake, 0),
			rh=(-.12, .34, .46), lh=(-.12, .30, .50), rp=(1, .35, -.1), lp=(1, .35, -.1), rsh=(0, 14), lsh=(0, 14),
			lf=(.05, .06, 0), rf=(.05, -.16, 0), lfr=(18, 14, 0), rfr=(38, 14, 0))
	return Clip('Cower', long, fn, True)


def ways(rig, runs=None, walks=None, breath=None, low=.50, **stands):
	"""Empty hands and the clips of who does not fight"""
	rest = dict(hip=(0, 0, -.02), cst=(4, 0, 0), hed=(-3, 0, 0), rh=(.20, .10, -.92), lh=(.20, .14, -.92), **STAND)
	actor = Actor(rig, **{**rest, **stands})
	clips = common(actor, runs={'arms': .46, 'lean': 13, **(runs or {})}, walks={'arms': .26, **(walks or {})}, breath=breath or {})
	return actor, [*clips, cower(actor, low)]


# Hands of who is cold (from the shoulder, in arms: outward, ahead, up): one that shuts a blanket at the throat, one about the waist, one that hangs
SHUT = ((-.30, .47, -.17), (.55, -.25, -1))
ROUND = ((-.34, .46, -.52), (.8, -.35, -.7))
HANGS = ((.045, .10, -.95), (.3, -1, 0))


def waiting(rig, left=SHUT, right=HANGS, back=1, long=10.4, **stands):
	"""
	Who has lost all they had, and stands: the weight on one leg, the arms close, a hand that keeps the blanket shut, a shiver that comes and goes, and once
	in a while a look over the shoulder at what is behind (`back`: 1 to the left, -1 to the right). They walk and run as the others do, the arms nearer
	"""
	actor, clips = ways(rig, rh=HANGS[0], lh=HANGS[0], rfree=(1,), lfree=(1,), **stands)
	b = actor.base
	def fn(t):
		at = t / long
		p = at * math.tau
		breath = math.sin(p * 4)
		shake = math.sin(p * 46) * (.25 + .75 * max(0.0, math.sin(p * 2 + .8)) ** 2)
		look = back * smooth((at - .50) / .06) * (1 - smooth((at - .70) / .08))
		far = abs(look)
		weight = -back * (.050 + .010 * math.sin(p))
		out = dict(
			hip=add(b['hip'], (weight, 0, -.014 - .004 * breath)), hipr=add(b['hipr'], (0, 5 * look, -back * 3.5)),
			spn=add(b['spn'], (.6 * breath, 6 * look, back * 2.0)), cst=add(b['cst'], (1.4 * breath - 3 * far, 15 * look + .5 * shake, back * 1.6)),
			hed=add(b['hed'], (1.2 * math.sin(p * 4 - .7) - 7 * far, 40 * look + 5 * math.sin(p * 2 + 2) * (1 - far) + 1.0 * shake, 4 * look)),
			rsh=(4, 5 + 1.2 * shake), lsh=(4, 5 + 1.2 * shake))
		for side, (hand, elbow) in (('l', left), ('r', right)):
			out[side + 'h'] = add(hand, (.004 * shake, .006 * breath, .007 * shake + .010 * breath))
			out[side + 'p'] = elbow
		# (the leg that carries nothing: a step ahead, its knee loose)
		free, holds = ('r', 'l') if back < 0 else ('l', 'r')
		out[free + 'f'], out[free + 'fr'] = (.05, .15, 0), (0, 20, 0)
		out[holds + 'f'], out[holds + 'fr'] = (.00, -.05, 0), (0, 10, 0)
		return out
	return actor, [Clip('Idle_A', long, fn, True), *(clip for clip in clips if clip.name != 'Idle_A')]


def cradling(rig):
	"""Both arms about the small one: sitting on her heels, walking, running, and bent over it"""
	arms = dict(rh=(-.12, .52, -.34), lh=(-.20, .46, -.46), rp=(.9, -.3, -.8), lp=(.9, -.3, -.8), rw=(-1, .3, .1), lw=(-1, .3, .1))
	actor, clips = ways(rig, runs=dict(hands=False), walks=dict(hands=False), cst=(8, 0, 0), hed=(12, 14, 0), **arms)
	idle = next(clip for clip in clips if clip.name == 'Idle_A')
	idle.name = 'Stand'
	# (the knees on the ground, the feet flat behind her)
	heels = dict(hip=(0, -.14, -.78), hipr=(4, 0, 0), lf=(.02, -.66, .03), rf=(.02, -.66, .03), lfr=(140, 4, 0), rfr=(140, 4, 0), lk=(.10,), rk=(.10,))
	lap = 6.4
	def sits(t):
		p = t / lap * math.tau
		rock = math.sin(p * 2)
		up = max(0.0, math.sin(p - .6)) ** 8
		return dict(heels, spn=(4, 2 * rock, 2.4 * rock), cst=(8 + math.sin(p * 2 + .5), 3 * rock, 2.0 * rock), hed=(8 - 14 * up, 14 - 30 * up, 3 * rock))
	def bends(t):
		p = t / 2.4 * math.tau
		shake = math.sin(p * 11)
		return dict(heels, spn=(20, .6 * shake, 0), cst=(26 + math.sin(p * 2), 1.0 * shake, 0), hed=(30, 1.2 * shake, 0))
	kept = [clip for clip in clips if clip.name != 'Cower']
	return actor, [Clip('Idle_A', lap, sits, True), *kept, Clip('Cower', 2.4, bends, True)]


# ------------------------------------------------------------------ the children of the kilns
CHILD = dict(
	ankle=.070, shin=.215, thigh=.215, hipwide=.074, head=.205, shoulder=.140, collar=.050, upper=.165, fore=.150, hand=.090, foot=.130, toe=.048,
	lengths=dict(waist=.075, belly=.100, chest=.180, neck=.018))
# (a child's face is a small one low on a round head: big eyes, hardly a nose, full cheeks)
SMALL = dict(much=1.0, eyes=-.055, tip=-.018, mouthy=-.022, jaw=.92, nose=.52, snub=.030, chin=.62, cheek=.9, jowl=1.12, brow=.35, bridge=.6, bones=.92,
	wide=1.05, gap=1.04, nosew=.95, mouthw=.86)
YOUNG = dict(hollow=0.0, shadow=-.30, frown=-2.1, tail=-.060, mouth=.8, thick=.75, eye=1.22)


def shawl_out(least, most):
	"""How far a shawl stands off the trunk: far enough beside it that the arms come out from under it"""
	return lambda u, v: least + (most + .050 * np.sin(np.clip(u, 0, 1) * math.pi) ** 2) * v


def blanket(colour, stripe, patches=2):
	"""Woven thick, long ago, for somebody else: its stripes nearly gone, darned, singed, its end in threads"""
	def paint(c):
		kiln.felt(c, colour, 4, .8, patches)
		x, y = metres(c)
		worn = span(noise(x, y, .05, c.seed + 3, 3), .34, .56)
		for at, wide in ((.62, .016), (.70, .008), (.82, .022)):
			c.lay(stripe, c.cover(np.abs(c.y - c.tall * at) - wide / 2) * .75 * worn)
		c.lay(kiln.SOOT, span(noise(x, y, .09, c.seed, 3), .52, .80) * .55)
		c.flat()
		kiln.frayed(c, .035)
	return paint


def cold(c, tone, blush):
	"""The skin of a child of the kilns: warm clay, chapped, the first cracks in it"""
	skin(c, tone, blush)
	c.flat()
	x, y = metres(c)
	near, _ = kiln.shards(x, y, .055, c.seed)
	here = span(noise(x, y, .08, c.seed + 5, 2), .46, .58)
	c.lay('#3a2624', span(near, .0022, .0007) * here * .8)
	c.lay(kiln.SOOT, span(noise(x, y, .06, c.seed + 6, 3), .50, .76) * .45)


def dirty(face, brow, eyes=(.142, .505)):
	"""Laid over a painted face: `brow` the colour of its cracks. Soot, two tracks through it where tears ran, chapped cheeks; the cracks begin at the temples"""
	def draw(c, hd):
		painted(c, hd, **face)
		hd.on(c)
		x, y = metres(c)
		ahead = span(-c.out[..., 1], -.05, .3)
		soot = span(noise(x, y, .055, 9, 3), .44, .70) * ahead * (1 - bump(c.x, c.y, *eyes, .10, .05))
		track = np.exp(-((c.x - eyes[0] - .010 * np.sin(c.y * 30)) / .012) ** 2) * span(c.y, .46, .42) * span(c.y, .12, .22)
		c.lay('#44383a', soot * .55 * (1 - track))
		c.lay('#c4604c', bump(c.x, c.y, .20, .34, .07, .06) * ahead * .35)
		near, _ = kiln.shards(x, y, .040, 4)
		c.lay(brow, span(near, .0020, .0006) * span(np.abs(c.x), .15, .26) * .85)
		kiln.burns(c, span(near, .0014, .0004) * span(np.abs(c.x), .17, .27) * span(noise(x, y, .05, 12, 2), .52, .62))
	return draw


def kiln_child(name, build, face, shape, blanket_, scarf, tunic, legs, soft=False):
	"""What all three have on: a grown man's shirt cut down, rags about arms and legs, a blanket about the shoulders, a scarf over it. `soft`: a round face, of the women's table"""
	k = Kin(name, .64 * build, .70 * build, belly=.012, neck=.8, size=PICTURE, **CHILD)
	tone, blush = face['skin'], face['red']
	k.trunk(kiln_felt(tunic, 4), .9)
	k.robe(coldforge.P, k.hp + .05, k.hp - .19, (.158 * build, .143 * build), kiln_felt(tunic, 4, 2, .05), folds=4, fold_=.014, name='hem', across=9, down=5,
		off=.008, hem=False, rip=.34)
	k.belt(lambda c: (kiln.rags(c, kiln.LINEN, .020), c.lay('#4a3a30', .25)), high=.030, by=.014)
	k.arm(kiln_felt(tunic, 0), .74 * build, (.40, .78), lines=4)
	k.arm(lambda c: cold(c, tone, blush), .60 * build, (.76, 1), lines=3)
	kiln.bindings(k, 'arm', (.80, .99), lambda c: kiln.rags(c, kiln.LINEN, .022), .62 * build, 3, .007, share='bound', fine=1.0)
	k.fist(lambda c: (cold(c, tone, blush), knuckles(c), c.lay(kiln.SOOT, span(c.v, .5, 1) * .45)), .56)
	k.leg(kiln_felt(legs, 0), .72 * build, lines=5)
	kiln.bindings(k, 'leg', (.48, .97), lambda c: kiln.rags(c, kiln.LINEN, .032), .72 * build, 5, .010, share='puttee', fine=1.0)
	k.foot(lambda c: (kiln.rags(c, '#75675a', .034), c.lay(kiln.SOOT, span(c.v, .4, 1) * .55)), .84)
	k.over(lambda u: k.nk + .035, lambda u: k.nk - .165 - .045 * np.cos(u * math.pi) ** 2 - .035 * ragged(u * 2, 3), shawl_out(.022, .036), blanket_, 11, 5,
	both=True,
		bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), rim=.010)
	k.cape(coldforge.P, k.hp - .16, (.110, .195), (.085, .155), blanket_, top=k.nk - .01, team=False, trimmed=False, down=7, across=6, many=3, rip=.30)
	k.over(lambda u: k.nk + .062, lambda u: k.nk - .045 - .015 * ragged(u * 3, 5), lambda u, v: .036 + .026 * np.sin(v * math.pi), scarf, 10, 5, both=True,
		bones=('neck', 'chest'), rim=.010)
	k.woman = soft
	k.head(dirty({**YOUNG, **face}, '#3a2624'), .236, **{**SMALL, **shape})
	return k


def kiln_felt(tone, folds=4, patches=0, foot=0.0):
	def paint(c):
		kiln.felt(c, tone, folds, .75, patches)
		c.lay(kiln.SOOT, span(noise(*metres(c), .08, c.seed + 4, 3), .54, .82) * .45)
		c.flat()
		if foot: kiln.frayed(c, foot)
	return paint


def wrapped_scarf(tone):
	"""A scarf wound twice: its turns lie over each other"""
	def paint(c):
		kiln.felt(c, tone, 0, .7)
		c.flat()
		for q in (.22, .48, .74): kiln.fold(c, [(0, q), (.5, q + .07), (1, q - .03)], .010, .85, tone)
		c.lay(kiln.SOOT, span(noise(*metres(c), .06, c.seed + 2, 3), .55, .80) * .4)
	return paint


def ends_of_scarf(k, scarf, side=1):
	"""One end of the scarf, that hangs before them at one side and swings"""
	x = .062 * side
	k.tail('scarf', 'chest', [(x, k.yn - .110, k.nk + .02), (x * 1.5, k.yn - .145, k.nk - .09), (x * 1.6, k.yn - .150, k.nk - .22)], .060, scarf, down=6, rip=.35)


@person('coldforge')
def kiln_child_1():
	"""A girl of the kilns, the eldest: hair hacked short so it would not catch, a chin that has decided not to shake; she carries the ember for the other two in a cracked cup"""
	face = dict(skin='#a5745c', red='#a8503e', dark='#4a2826', brow='#2a1c1e', iris='#7a5638', lip='#8a5046', freckles=.4)
	scarf = wrapped_scarf('#8a4c3e')
	k = kiln_child('kiln_child_1', .96, face, dict(nose=.50), blanket('#6b5a52', '#a89a88'), scarf, '#6f6259', '#544a48', True)
	hair = lambda c: (strands(c, '#2c2326', '#6e5a56', 12), c.lay(kiln.SOOT, .15))
	k.cap(hair, [(0, .78), (.12, .70), (.20, .50), (.30, .34), (.5, .16), (1, .06)], .085, us=(0, .10, .20, .30, .45, .65, .85, 1), vs=(0, .2, .45, .7, 1))
	for i, (x, y, z, l) in enumerate(((-.28, -.10, .62, .30), (.30, -.06, .62, .22), (.10, -.30, .84, .20), (-.16, -.28, .82, .26), (.24, .26, .52, .34),
		(-.20, .32, .50, .30), (.0, .38, .52, .38), (.32, .12, .60, .28))):
		k.lock([(x, y, z), (x * 1.18, y * 1.15, z - l * .5), (x * 1.10, y * 1.20 + .02, z - l)], .080, hair, mirror=False, share='tuft', flat=.5, sides=5, lines=3)
	ends_of_scarf(k, scarf)
	# (the cup, on a string about her neck)
	at = (0, k.yn - .165, k.nk - .20)
	k.tube([(-.05, k.yn - .12, k.nk + .01), at], [(0, .004, .004), (1, .004, .004)], lambda c: c.lay('#7d6a58', 1), 'chest', 4, 2, share='string', fine=.5,
		mirror=True)
	trinkets.turned(k, at, [(-.050, .001), (-.048, .024), (-.020, .036), (.018, .040), (.020, .030), (-.004, .001)],
		lambda c: (kiln.glazed(c, '#8f8479'), c.lay('#3a2422', span(c.v, .80, .84)), kiln.burns(c, span(c.v, .84, .92) * .8, 0, .7)), 'chest', 10, 1.4)
	return k.done([], ways(k.rig))


@person('coldforge')
def kiln_child_2():
	"""A boy, thin and quick, soot to the eyes, one of them blacked; his hair stands up as he slept on it"""
	face = dict(skin='#94664f', red='#93453a', dark='#3f2224', brow='#4e3226', iris='#a86f38', lip='#7e443a', eye=1.10, thick=1.1, freckles=.6, hollow=.35)
	scarf = wrapped_scarf('#6a6e72')
	k = kiln_child('kiln_child_2', .88, face, dict(jaw=.80, nose=.70, chin=.80, jowl=.96, wide=.96, mouthw=1.0), blanket('#5f5f52', '#94886f', 3), scarf,
		'#655850', '#4a4144')
	hair = lambda c: strands(c, '#54382c', '#9a7a62', 12)
	k.cap(hair, [(0, .74), (.12, .72), (.20, .54), (.30, .40), (.5, .20), (1, .10)], .085, us=(0, .10, .20, .30, .45, .65, .85, 1), vs=(0, .2, .45, .7, 1))
	for x, back, up, lean in ((-.16, -.18, .90, -.12), (.02, -.24, .94, .05), (.18, -.14, .90, .16), (-.10, .10, 1.0, -.10), (.12, .12, 1.0, .14),
		(.0, .30, .86, .02), (-.24, .16, .80, -.14), (.26, .18, .78, .12)):
		k.lock([(x, back, up), (x + lean * .6, back + .06, up + .15), (x + lean * 1.5, back + .20, up + .24)], .110, hair, mirror=False, share='tuft', flat=.5,
			sides=5, lines=3)
	ends_of_scarf(k, scarf, -1)
	# (a satchel that was his father's, too big; a knife he should not have)
	k.satchel(1.15, .13, .12, .06, '#544036', '#6b5044', '#7d7672', band=True)
	return k.done([], ways(k.rig))


@person('coldforge')
def kiln_child_3():
	"""The smallest: a soldier's quilted cap with the flaps tied under the chin, the scarf twice about the neck, a doll of rags tied to the belt"""
	face = dict(skin='#b28466', red='#b8604c', dark='#5a3632', brow='#6a5040', iris='#5a6a6e', lip='#9a5a4c', eye=1.32)
	scarf = wrapped_scarf('#8f7a56')
	k = kiln_child('kiln_child_3', 1.10, face, dict(jaw=1.10, nose=.40, chin=.50, wide=1.14, jowl=1.20), blanket('#7d6a54', '#5a3c34'), scarf, '#7a6c60',
		'#5a4f4c', True)
	def quilted(c):
		kiln.felt(c, '#5f4c4a', 0, .6)
		c.flat()
		x, y = metres(c)
		seam = np.minimum(np.abs(np.mod((x + y) / .05, 1) - .5), np.abs(np.mod((x - y) / .05, 1) - .5))
		c.lay('#33282a', np.exp(-(seam / .08) ** 2) * .75)
		c.high = c.high - .003 * np.exp(-(seam / .12) ** 2)
		wool = span(noise(x, y, .045, 6, 3), .66, .70)
		c.lay('#a1968a', wool)
		kiln.frayed(c, .02)
	k.cap(quilted, [(0, .72), (.14, .68), (.21, .30), (.28, .06), (.36, .10), (.5, .06), (1, -.02)], .115, us=(0, .10, .18, .24, .30, .40, .55, .75, 1),
		vs=(0, .2, .45, .7, 1), rim=.018)
	ends_of_scarf(k, scarf)
	# (the doll: a knot for a head, a strip of blanket for the rest, one ember-red stitch for a heart)
	joints = k.rig.chain('doll', 'hips', [(.13, k.yn - .12, k.hp + .02), (.145, k.yn - .14, k.hp - .07), (.15, k.yn - .14, k.hp - .16)], stiff=.12, thick=.02,
		weight=1.5)
	rag = lambda c: (kiln.rags(c, '#a08c78', .020), stitches(c, [(-.006, c.tall * .4), (.008, c.tall * .5)], '#b5482c', .006, .004))
	k.tube([(.14, k.yn - .145, k.hp - .01), (.15, k.yn - .15, k.hp - .08), (.15, k.yn - .15, k.hp - .15)],
		[(0, .012, .012), (.10, .028, .026), (.26, .026, .024), (.34, .014, .014), (.55, .030, .020), (1, .034, .016)], rag, tuple(joints), 8, 8, share='doll',
		fine=1.4)
	return k.done([], ways(k.rig))


@person('coldforge')
def kiln_mother():
	"""She has not put the small one down since the ovens went cold: a plait coming undone, one blanket for both of them, her own coat round its feet"""
	tone, blush = '#9c6f5a', '#8f4438'
	k = Kin('kiln_mother', .94, .98, True, belly=.014, size=PICTURE)
	gown = kiln_felt('#6d5048', 5)
	k.trunk(gown, .8)
	k.robe(coldforge.P, k.hp + .06, k.hp - .30, (.240, .220), kiln_felt('#6d5048', 5, 3, .06), folds=5, fold_=.020, name='hem', across=11, down=6, off=.010,
		hem=False, rip=.30)
	k.belt(lambda c: kiln.rags(c, kiln.LINEN, .026), high=.050, by=.018)
	k.arm(kiln_felt('#857668', 0), 1.10, (.40, .80), lines=5)
	k.arm(lambda c: cold(c, tone, blush), .92, (.76, 1), lines=3)
	kiln.bindings(k, 'arm', (.78, .98), lambda c: kiln.rags(c, kiln.LINEN, .028), .95, 3, .009, share='bound', fine=1.0)
	k.fist(lambda c: (cold(c, tone, blush), knuckles(c)), .80)
	k.leg(kiln_felt('#4f4648', 0), 1.06, lines=8)
	kiln.bindings(k, 'leg', (.54, .98), lambda c: kiln.rags(c, kiln.LINEN, .042), 1.02, 5, .013, share='puttee', fine=1.0)
	k.foot(lambda c: (kiln.rags(c, '#6a5c52', .045), c.lay(kiln.SOOT, span(c.v, .4, 1) * .5)), 1.05)
	shawl = blanket('#66504c', '#9a8a74', 3)
	k.over(lambda u: k.nk + .040, lambda u: k.nk - .20 - .08 * np.cos(u * math.pi) ** 2 - .05 * ragged(u * 2, 4), shawl_out(.026, .042), shawl, 12, 6, both=True,
		bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), rim=.014)
	k.cape(coldforge.P, k.nk - .66, (.165, .265), (.125, .195), shawl, top=k.nk - .02, team=False, trimmed=False, down=8, across=7, many=3, rip=.28)
	face = dict(skin=tone, red='#a04a3c', dark='#42262a', brow='#2a1c1e', iris='#7e5c3c', lip='#84483e', eye=1.02, frown=-2.2, tail=-.10, browhigh=.010, thick=.8,
		mouth=.9, look='droop', bags=1.0, age=.55, shadow=.5, hollow=.8)
	k.head(dirty(face, '#33211f'), .240, much=.8, jaw=.90, nose=.98, cheek=1.12, chin=.90, bones=1.15, wide=.96)
	hair = lambda c: (strands(c, '#30262a', '#7e6a64', 14), c.lay(kiln.SOOT, .12))
	k.cap(hair, [(0, .80), (.12, .70), (.20, .48), (.32, .34), (.5, .18), (1, .08)], .085, us=(0, .10, .20, .30, .45, .65, .85, 1), vs=(0, .2, .45, .7, 1))
	k.braid('plait', [(.10, .26, .30), (.30, .12, -.16), (.36, -.30, -.55), (.30, -.44, -1.05)], .110, '#30262a', '#7e6a64', '#7d6a58')
	for x, y, z, l in ((-.27, -.18, .68, .50), (.25, -.24, .72, .36), (-.20, .28, .40, .34), (.30, .0, .56, .40)):
		k.lock([(x, y, z), (x * 1.15, y * 1.1, z - l * .5), (x * 1.05, y * 1.1 - .02, z - l)], .040, hair, mirror=False, share='stray', flat=.5, sides=5, lines=4)
	bundle(k)
	return k.done([], cradling(k.rig))


def bundle(k):
	"""The small one in her arms, wound in a blanket, asleep: its face to the light"""
	y, z = k.yn - .235, k.ch + .055
	wound = blanket('#94836f', '#7a4234', 1)
	k.tube([(-.175, y + .055, z - .060), (-.10, y + .010, z - .035), (.02, y, z), (.12, y + .010, z + .045), (.165, y + .020, z + .070)],
		[(0, .020, .020), (.12, .062, .058), (.45, .088, .082), (.80, .080, .078), (1, .050, .050)], wound, 'chest', 10, 7, front=(0, -1, .5), share='bundle')
	def asleep(c):
		skin(c, '#bd8a6e', '#b85a48')
		c.flat()
		x, high = c.u - .5, c.v
		for side in (1, -1):
			c.lay('#4a2426', np.exp(-(((high - .47 - 1.6 * (x - side * .060) ** 2 * 12) / .012) ** 2)) * span(np.abs(x - side * .060), .036, .028) * .9)
			c.lay('#c4604c', bump(x, high, side * .085, .58, .035, .06) * .55)
		c.lay('#a84c3e', bump(x, high, 0, .67, .020, .016) * .9)
		c.lay('#ffd8b8', bump(x, high, 0, .56, .012, .030) * .7)
		c.lay('#7a4a3a', span(high, .24, .16) * .8)
	head = np.array((.185, y - .008, z + .098))
	h, at = k.hd.h, k.hd.at
	inside = tuple((head - np.array((at.x, at.y, at.z))) / h)
	egg(k, inside, (.062 / h, .066 / h, .066 / h), asleep, 'chest', us=10, vs=8, share='small face', mirror=False)
	hood = (inside[0] + .030, inside[1] + .085, inside[2] + .040)
	egg(k, hood, (.078 / h, .064 / h, .080 / h), wound, 'chest', us=10, vs=7, share='small hood', mirror=False)


# ------------------------------------------------------------------ the harbour
def windbitten(face, burnt='#8f4a3e'):
	"""A face (its table of colours): salt dried on it and the wind gone over it. Fled (`refugee`), it is dirty too"""
	def draw(c, hd):
		painted(c, hd, **face)
		c.flat()
		x, y = metres(c)
		eyes = 1 - bump(c.x, c.y, .142, .505, .10, .05)
		c.lay(burnt, span(noise(x, y, .040, 5, 3), .48, .74) * bump(c.x, c.y, .24, .36, .13, .12) * .45)
		c.lay(brine.SALT, span(noise(x, y, .022, 7, 4), .62, .80) * .35 * eyes)
		if brine.now('refugee'): c.lay('#3a322e', span(noise(x, y, .060, 9, 4), .52, .74) * .55 * eyes)
	return draw


# (rows close together where an arm comes out of a shoulder: with few of them it is a box)
UPPER = (0, .025, .055, .09, .14, .20, .28, .38, .50, .64, .80, 1)


def salt_villager(name, build, tone, blush, shirt, trousers, sash, woman=False, bare_feet=False, hem=.30, sleeve=None, **rig):
	"""What the three have on: a shirt with its sleeves rolled, trousers bound at the calf, a rope for a belt. All of it has been wet too often, and all of it was cut
	for somebody who ate. `build`: how wide, how deep, how thick in the limbs; `hem`: how far the shirt hangs below the hips; `sleeve`: its paint on the arms, if another"""
	k = Kin(name, build[0], build[1], woman, size=PICTURE, bulk=.35, **rig)
	# (they are no soldiers, and nobody is to look for them from above: none of the light that lies on those, and warm browns, for the land's own light is cold)
	k.lift = .12
	def bare(c):
		skin(c, tone, blush)
		c.flat()
		x, y = metres(c)
		c.lay('#5a4c42', span(noise(x, y, .05, 5, 3), .42, .72) * .70)
		# (the cords and the bones of it)
		c.lay((.62, .52, .54), np.exp(-(np.abs(np.mod(c.u * 3 + .2, 1) - .5) / .13) ** 2) * span(c.v, .15, .5) * .45, 'times')
	limb = build[2]
	k.trunk(shirt, .8)
	k.belt(brine.ropeturns(sash, .018), high=.044 * limb, by=.026)
	if not woman:
		tail = lambda c: (shirt(c), brine.frayed(c, .05, '#4f473c'))
		hanging(k, tail, k.hp + .035, k.hp - hem)
	k.arm(lambda c: ((sleeve or shirt)(c), brine.frayed(c, .03, '#6b6252')), 1.08 * limb, (0, .62), bulge=.86, lines=list(UPPER))
	k.arm(bare, .92 * limb, (.54, 1), lines=6)
	k.fist(lambda c: (skin(c, tone, blush), c.flat(), knuckles(c), c.lay('#5f5148', span(noise(*metres(c), .03, 5, 3), .5, .8) * .5)), .92 * limb, grip='l')
	def trews(c):
		brine.canvas(c, trousers, patches=1)
		creases(c, (.25, .45, .65, .85), trousers, .024)
		brine.frayed(c, .04, '#5d5548')
	k.leg(trews, 1.10 * limb, (0, .76), 0 if woman else .12, lines=8)
	k.leg(bare, .90 * limb, (.72, 1), lines=4)
	k.foot(bare if bare_feet else brine.bandage('#5f574c'), 1.06 * limb)
	return k


def hanging(k, paint, top, low):
	"""The tail of a wet shirt: it does not swing, it clings to the thighs"""
	w, f, b, y0 = k.round_(k.hp + .02)
	def fn(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		a = u * math.pi
		fold_ = .010 * v * (np.cos(a * 7) + .6 * np.sin(a * 11 + 1))
		wide, ahead, behind = w + .012 + .012 * v + fold_, f + .012 + .014 * v + fold_, b + .012 + .004 * v + fold_
		s, c = np.sin(a), np.cos(a)
		return np.stack([s * wide, y0 - np.where(c > 0, c * ahead, c * behind), top + (low - top) * v * (1 - .24 * ragged(u * 2, 3))], -1)
	laid = fn if k.m.dry else clear(fn, [(k.torso.field, .012)] + [(even(g), .012) for g, _ in k.joins(('leg', 0))])
	k.m.surf(laid, 11, 5, paint, ('hips', 'upperleg.l', 'upperleg.r'), mirror=True, both=True, fine=1.1, off=(0, y0, None), share='shirt tail')


def muddied(k, high, much=.85):
	"""The road, up to `high` on all they have on, and splashed above it"""
	for card in k.m.cards:
		def draw(c, was=card['paint']):
			was(c)
			c.flat()
			x, y = metres(c)
			at = c.place[..., 2] + .16 * (noise(x, y, .10, c.seed + 31, 4) - .5)
			c.lay('#40352a', span(at, high + .05, high - .07) * much)
			c.lay('#544636', span(noise(x, y, .018, c.seed + 33, 3), .56, .70) * span(at, high + .20, high) * .7 * much)
		card['paint'] = draw


def mantle(k, paint, long, wide=1.0, front=.35, seed=0, name='blanket'):
	"""
	A blanket thrown round the shoulders, in one piece: from its edge before the neck once round and over its own beginning, down over the arms. `long`: how far
	its foot is under the neck, more at one side than the other; `front`: where its edge lies (radians to the left); `wide`: how much of a grown person they are
	"""
	arm = V(*k.rig['lowerarm.l']) - V(*k.rig['upperarm.l'])
	arm = arm / np.linalg.norm(arm)
	top, y0 = k.nk + .052 * wide, k.yn
	side, ahead, behind = k.sh[0] + .055 * wide, .150 * wide, .150 * wide
	drop = max(top - k.sh[2] - .075 * wide, .03)
	def fn(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		a = front + u * (math.tau + .55)
		s, c = np.sin(a), -np.cos(a)
		near = .072 * wide
		far = 1 / np.sqrt((s / side) ** 2 + (c / np.where(c < 0, ahead, behind)) ** 2)
		out = np.clip(v / .36, 0, 1)
		down = np.clip((v - .36) / .64, 0, 1)
		r = near + (far - near) * np.sin(out * math.pi / 2)
		z = top - drop * (1 - np.cos(out * math.pi / 2))
		# (over the arm it goes the way the arm goes, before and behind it straight down)
		reach = long * (1 + .20 * np.sin(a + .9) + .10 * np.sin(2 * a + seed) - .16 * ragged(u * 3, seed)) - drop
		along = np.abs(s) ** 3
		fall = down * np.maximum(reach, .05)
		fold = (np.sin(a * 5 + 1.3 + seed) + .7 * np.sin(a * 8.3 + 4) + .5 * np.sin(a * 13.1 + seed)) * .011 * wide * (.25 * out + down) * (1 - .4 * along)
		# (what lies over its own beginning lies on it)
		r = r + fold + .022 * span(u, .84, .93) + .05 * wide * down * (1 - along)
		x = s * r + np.sign(s) * arm[0] * fall * along
		return np.stack([x, y0 + c * r + arm[1] * fall * along, z - fall * (1 - along) + arm[2] * fall * along], -1)
	laid = fn if k.m.dry else clear(fn, [(k.torso.field, .030)] + [(even(f), .026) for f, _ in k.joins(('arm', 0))])
	def bones(p):
		held = span(np.abs(p[:, 0]), k.sh[0] * .70, k.sh[0] + .09 * wide) * .9
		return {'upperarm.l': held * (p[:, 0] > 0), 'upperarm.r': held * (p[:, 0] <= 0), 'chest': 1 - held}
	k.m.surf(laid, 34, [0, .10, .22, .34, .46, .60, .75, .88, 1], paint, bones, both=True, fine=1.3, share=name, off=(0, y0, None))
	# (its two corners, knotted before the neck)
	at = V(math.sin(front) * .085 * wide, y0 - .125 * wide, k.nk - .015)
	k.egg(tuple(at), (.034 * wide, .026 * wide, .028 * wide), paint, 'chest', us=8, vs=6, share='knot', mirror=False)
	for x, l in ((-.022, .10), (.030, .14)):
		k.tube([at, at + V(x, -.026, -l * .5) * wide, at + V(x * 1.8, -.012, -l) * wide], [(0, .010, .008), (.35, .020 * wide, .008), (1, .026 * wide, .005)], paint,
			'chest', 6, 4, share='corner', fine=1.2)


def wet_wool(tone, stripe):
	"""A blanket of the ships' stores: heavy with water, its stripe nearly gone, a corner burnt"""
	def paint(c):
		x, y = metres(c)
		brine.canvas(c, tone, 0, .8, tides=.5)
		# (folds that fall from the shoulders, no two alike)
		way = c.u * c.wide
		for size, much in ((.17, .55), (.075, .35)):
			fold_ = noise(way, y * .16, size, c.seed + 3, 2) - .5
			c.lay((.40, .38, .40), span(fold_, -.02, -.20) * much * span(c.v, .05, .4), 'times')
			c.lay('#b5ab97', span(fold_, .06, .24) * much * .45 * span(c.v, .1, .5))
			c.high = c.high + .012 * fold_ * span(c.v, .05, .5)
		c.lay(stripe, np.exp(-((c.v - .84) / .030) ** 4) * .60 * span(noise(x, y, .05, 3, 3), .62, .46))
		c.lay('#33302d', span(noise(x, y, .16, 5, 4), .60, .74) * span(c.v, .3, .9) * .70)
		c.flat()
		brine.holed(c, .35)
		brine.frayed(c, .045, '#4a4238')
	return paint


def load(k, tone, size=1.0, lean=.0):
	"""All of the house in one sheet, roped up, on the back"""
	o = V(.030 * size + lean, k.yn + .285 * size, k.ch + .13 * size)
	def sheet(u, v):
		a, b = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8') * math.pi
		lump = 1 + .08 * np.sin(a * 2 + 1.2) * np.sin(b * 2) + .06 * np.sin(a * 5 + b * 3) * np.sin(b) - .10 * np.exp(-((np.mod(a - .5,
			math.pi) - 1.5) / .16) ** 2) * np.sin(b)
		flat = np.sin(b) ** .8 * lump
		return np.stack([o[0] + np.sin(a) * flat * .185 * size, o[1] - np.cos(a) * flat * .125 * size, o[2] + (np.cos(b) * .20 - .025 * np.sin(b) ** 2) * size], -1)
	def paint(c):
		x, y = metres(c)
		brine.canvas(c, tone, 0, .8, patches=1, tides=.6)
		for at in (.18, .68): c.lay('#2f2923', np.exp(-(((c.u - at - .02 * np.sin(c.v * 9)) * c.wide) / .030) ** 2) * .6)
		for at in (.18, .68):
			d = (c.u - at - .02 * np.sin(c.v * 9)) * c.wide
			c.lay('#84745a', span(np.abs(d), .014, .010) * (.75 + .25 * np.sin(y * 260 + d * 200)))
		c.lay('#3a332c', span(noise(x, y, .10, c.seed + 5, 4), .50, .74) * .6)
	k.m.surf(sheet, 14, 10, paint, 'chest', fine=1.0, off=tuple(o), share='load')
	# (the sheet's four corners, tied over it)
	for x, y in ((-.05, .02), (.06, -.01), (.01, .06)):
		p = o + V(0, 0, .19 * size)
		k.tube([p, p + V(x, y, .045) * size, p + V(x * 2.0, y * 2.0, .035) * size],
			[(0, .016 * size, .016 * size), (.6, .030 * size, .012 * size), (1, .020 * size, .004)], paint, 'chest', 6, 3, share='ear of it', fine=1.0)
	trinkets.strap(k, brine.ropeturns('#84745a', .016), 1, .030 * size, .070 * size, share='rope of it')


def fled(k, tone, stripe, size=1.0, long=.40, front=.35, seed=0, sack='#5c4e3c', lean=.0):
	"""What somebody has on who got as far as the ships: a blanket that was handed to them, all of the house in one sheet, mud to the knee"""
	mantle(k, wet_wool(tone, stripe), long, size, front, seed)
	load(k, sack, size, lean)
	muddied(k, k.rig['lowerleg.l'].z + .02)


def in_state(state):
	"""Those of the harbour in another state (`states.STATES`), made all over again on their joints"""
	def made(m):
		if people.get(m.name, ('',))[0] != 'brinehold': return None
		was, brine.STATE['of'] = brine.STATE['of'], state
		try: other = said_twice(people[m.name][1])
		finally: brine.STATE['of'] = was
		for name, joint in m.rig.joints.items():
			if name in other.rig.joints: continue
			other.rig.joints[name] = joint
			other.rig.ends[name] = m.rig.end(name)
		return other
	return made


@person('brinehold')
def salt_villager_1():
	"""A fisher, forty years at it: a knitted cap, a short grey beard, a coil of rope that is never put down"""
	gone = brine.now('refugee')
	def shirt(c):
		brine.knit(c, '#5c5145')
		x, y = metres(c)
		c.lay('#3a332b', span(noise(x, y, .14, c.seed + 3, 4), .46, .74) * .55)
		c.flat()
		brine.holed(c, .3, .04)
	k = salt_villager('salt_villager_1', (.84, .84, .80), '#9a6f59', '#84493f', shirt, '#5f584d', '#84725a', waist=.90, neck=.78, stoop=.085, crane=.06,
		shoulder=.212)
	face = dict(skin='#b08670', red='#a5493b', dark='#46292a', brow='#8a857c', iris='#86a3a3', lip='#86574c', eye=.95, frown=-1.3, tail=-.05, thick=1.5, age=2.2,
		bags=2.0, hollow=2.3, shadow=.5, look='droop', stubble=.4, stubbled='#8a857c', light='#f0d8c4')
	k.head(windbitten(face), .250, much=.8, jaw=1.00, nose=1.35, nosew=1.35, chin=1.1, wide=.95, neck=.84, brow=1.3, bones=1.25)
	grey = brine.locks('#67635c', '#b9b3a6', 14)
	k.beard(grey, .16, .62, 'jaw')
	k.tache(grey, .17, .08, .050)
	def knitted(c):
		brine.knit(c, '#5f574b')
		c.lay('#35302a', span(noise(*metres(c), .06, 3, 3), .50, .76) * .6)
		c.lay(brine.SALT, span(noise(*metres(c), .03, 5, 4), .60, .78) * .4)
	k.cap(knitted, [(0, .76), (.2, .68), (.35, .52), (1, .36)], .085, 1.10, us=(0, .10, .20, .32, .50, .70, .85, 1), vs=(0, .2, .45, .7, 1), rim=.018)
	k.coil(1.45, .105, .020, '#7d6c54', z=k.hp + .02)
	k.pouch(-.60, .050, '#564b43')
	if gone:
		fled(k, '#665a48', '#5b4038', .92, .44, .30, 0)
	brine.finish(k)
	return k.done([], waiting(k.rig, spn=(7, 0, 0), cst=(11, 0, 0), hed=(5, 0, 0)))


@person('brinehold')
def salt_villager_2():
	"""An old woman of the quay, bent by nets: a kerchief, a shawl, and she has seen worse than you; not than this"""
	gone = brine.now('refugee')
	gown = lambda c: (brine.canvas(c, '#5e5348', 5, .8, patches=1), brine.frayed(c, .05, '#4a4744'))
	k = salt_villager('salt_villager_2', (.84, .86, .70), '#a07a64', '#84493f', gown, '#463c36', '#84725a', True,
		sleeve=lambda c: brine.canvas(c, '#5e5348', 0, .8, patches=1), neck=.80, stoop=.11, crane=.06, shoulder=.180, shin=.36, thigh=.36)
	k.robe(brinehold.P, k.hp + .03, .13, (.265, .245), gown, folds=6, fold_=.020, across=9, down=6, hem=False, rip=.24)
	k.panel(brinehold.P, lambda c: (brine.canvas(c, '#7c6c58', 2, patches=1), c.lay('#54332d', span(noise(*metres(c), .06, 5, 3), .62, .78) * .6)), .16,
		team=False, down=6)
	def shawl(c):
		x, y = metres(c)
		brine.knit(c, '#7d6c54')
		c.lay('#5d5348', span(noise(x, y, .10, 3, 3), .50, .78) * .6)
		brine.frayed(c, .06, '#5d5042')
	# (three-cornered: a point before her, one down her back, and short on the shoulders)
	if not gone:
		k.over(lambda u: k.nk + .035, lambda u: k.nk - .055 - .24 * np.abs(np.cos(u * math.pi)) ** 1.5 - .03 * ragged(u * 3, 2), .018, shawl, 12, 5)
	def furrows(c):
		lines = (
			[(.052, .330), (.100, .275), (.128, .205), (.120, .140)], [(.092, .200), (.104, .150), (.092, .100)], [(.215, .400), (.235, .310), (.205, .215)],
			[(.060, .700), (.125, .712), (.200, .690)], [(.040, .655), (.120, .664), (.210, .640)], [(.080, .420), (.145, .398), (.215, .425)],
		)
		for line in lines:
			c.line(line, .011, '#7d574c', .004, .75, (.25, .35))
			c.line([(x + .014, y + .008) for x, y in line], .009, '#e6cdb8', .004, .45, (.3, .4))
	face = dict(skin='#c09c88', red='#a5493b', dark='#4c3032', brow='#b5afa6', iris='#8a9da0', lip='#8f625a', eye=.92, frown=-1.2, tail=-.05, thick=.9, age=3.4,
		bags=1.9, hollow=2.0, mouth=.9, look='droop', under=furrows, light='#f6e2d2')
	k.head(windbitten(face), .240, much=.8, jaw=1.02, nose=1.45, hook=.030, chin=1.25, cheek=1.3, lips=.70, wide=.98, bones=1.15)
	k.cap(brine.locks('#8f8b84', '#cfcbc0', 12), [(0, .80), (.12, .68), (.22, .46), (1, .3)], .040, us=(0, .08, .16, .23, .35, 1), vs=(0, .5, .8, 1))
	def kerchief(c):
		x, y = metres(c)
		brine.canvas(c, '#6e4239', 0, patches=0)
		dots = np.hypot(np.mod(x / .040, 1) - .5, np.mod(y / .040 + .5 * np.floor(x / .040), 1) - .5)
		c.lay('#94856f', span(dots, .24, .17) * .45 * span(noise(x, y, .06, 3, 3), .62, .46))
		c.lay('#3b2e2d', span(noise(x, y, .09, 5, 3), .50, .76) * .6)
		brine.frayed(c, .03, '#8a7d6c')
	k.cap(kerchief, [(0, .93), (.12, .87), (.22, .58), (.30, .10), (.42, -.06), (1, -.22)], .110, us=(0, .08, .16, .23, .30, .42, .60, .80, 1),
		vs=(0, .2, .45, .7, 1), rim=.012)
	k.lock([(0, -.34, -.02), (.10, -.37, -.10), (.17, -.33, -.20)], .070, kerchief, share='knot of kerchief', flat=.5, sides=6, lines=3)
	if gone:
		fled(k, '#4f5a4e', '#7d5a48', .84, .46, -.45, 2.1, '#5a4c3c', -.05)
	else:
		brine.rings(k, 'names', k.spot(0, k.nk - .10, .050), 4, .13, 'chest', .10)
	brine.finish(k)
	return k.done([], waiting(k.rig, SHUT, ROUND, -1, 11.6, runs=dict(reach=.85, lean=10), walks=dict(reach=.52), low=.16, spn=(9, 0, 0), cst=(15, 0, 0),
		hed=(-6, 0, 0)))


@person('brinehold')
def salt_villager_3():
	"""A boy of the harbour, ten or so: barefoot, a man's striped shirt that nobody needs any more, his father's oilskin over it, a shell on a string"""
	gone = brine.now('refugee')
	def shirt(c):
		x, y = metres(c)
		brine.canvas(c, '#7f7158', 3, .7)
		stripe = np.abs(np.mod(c.v * c.tall / .055 + .15 * (noise(x, y, .08, 3, 2) - .5), 1) - .5) * .055
		c.lay('#4d5a5b', c.cover(stripe - .011) * .50 * span(noise(x, y, .06, 5, 3), .70, .52))
	small = dict(ankle=.076, shin=.232, thigh=.236, hipwide=.078, head=.225, shoulder=.142, collar=.052, upper=.182, fore=.165, hand=.100, foot=.150, toe=.054,
		lengths=dict(waist=.082, belly=.110, chest=.195, neck=.018))
	k = salt_villager('salt_villager_3', (.58, .64, .58), '#9a6d56', '#84493f', shirt, '#4d453c', '#84725a', bare_feet=True, hem=.16, neck=.72, **small)
	# (the oilskin was cut for a man: its shoulders hang over his, its foot is at his shins, its sleeves are turned back twice and still too long)
	coat = lambda c: (brine.oilskin(c, '#51473a', 3, .7, slate=0), brine.frayed(c, .03, '#6b6252'))
	k.over(lambda u: k.nk + .030, lambda u: k.hp + .02, lambda u, v: .030 + .020 * v, coat, 11, [0, .05, .10, .16, .24, .34, .46, .60, .80, 1], u=(.17, 1),
		share='coat', rims='tbl')
	k.robe(Pal(brine.bronze, *['#51473a'] * 6, lambda c, x, w: coat(c)), k.hp + .06, .17, (.215, .200), coat, folds=4, fold_=.014, name='coat', across=10, down=6,
		off=.040, open_=.17, hem=False, rip=.16)
	k.arm(coat, 1.05, (0, .97), lines=[0, .03, .07, .12, .18, .26, .36, .47, .55, .64, .76, .88, 1])
	k.cuff(lambda c: brine.canvas(c, '#655a48', 0), (.74, .97), 1.05, by=.014, flare=.006)
	face = dict(skin='#b18a74', red='#a5493b', dark='#432a29', brow='#2d2422', iris='#7d9c98', lip='#8a554a', eye=1.34, frown=-2.0, thick=.8, mouth=.75,
		look='droop' if gone else 'round', hollow=1.1, bags=1.3, shadow=.25, light='#f2dccb')
	k.head(windbitten(face), .256, **{**SMALL, 'eyes': -.042, 'jaw': .88, 'nose': .62, 'chin': .80, 'nosew': 1.10, 'mouthw': 1.00, 'jowl': .85})
	hair = brine.locks('#3a322d', '#867560', 12)
	k.cap(hair, [(0, .72), (.12, .72), (.20, .50), (.32, .30), (.5, .10), (1, -.04)], .075, us=(0, .10, .20, .30, .45, .65, .85, 1), vs=(0, .2, .45, .7, 1))
	for x, foot, lean in ((-.20, .60, -.05), (-.09, .57, .02), (.0, .63, -.02), (.09, .58, .05), (.20, .61, .07)):
		k.lock([(x, -.24, .98), (x + lean * .5, -.40, .84), (x + lean, -.395, foot)], .056, hair, mirror=False, share='curl', flat=.5, sides=5, lines=4, tip=.1)
	trinkets.pendant(k, (.0, k.yn - .088, k.nk - .06), brine.whalebone, .024, 'disc', 'shell')
	if gone:
		fled(k, '#6b5540', '#8a7c66', .66, .24, .55, 4.0, '#544a3c', .03)
	brine.finish(k, .30)
	return k.done([], waiting(k.rig, ROUND, ROUND, 1, 8.8, spn=(4, 0, 0), cst=(8, 0, 0), hed=(6, 0, 0)))


states.STATES['refugee'] = in_state('refugee')


# (who lives in the wood: a file of their own)
import mothfolk  # noqa: E402,F401
