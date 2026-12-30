"""How each takes a blow (`Hit_A`): no two the same. The sailor sets his shield, the runner is spun about, the brute is only made angry.
Short, its worst within a tenth of a second, and never waited for: the client plays it between a unit's own blows and lets the next one
take over from it (`GameView.feel`, `reaction`), so it says itself early and leaves quietly.

Of a person: how long, then what is added to how he stands: at the worst of it, and as he comes out of it. Turns in degrees (over
forward, about to his left, over to a side), places in legs and arms. Of a beast or an engine: the same of its own joints"""
from motion import *

def d(**said): return said
PEOPLE = dict(
	# ---- brinehold: braced, as on a deck
	netmender=(.50, d(hip=(.04, -.10, -.07), cst=(-16, -22, 8), hed=(-18, 26, 10), lh=(-.10, .30, .62), lf=(0, -.14, 0)), d(hip=(.02, -.06, -.04), cst=(10, -8, 0), hed=(14, -10, 0), lh=(-.05, .16, .30))),
	shoalguard=(.42, d(hip=(0, -.09, -.14), spn=(12, 0, 0), cst=(12, -24, 0), hed=(16, 14, 0), lh=(-.24, .16, .24), rf=(0, -.18, 0)), d(hip=(0, .03, -.05), cst=(-2, -10, 0), hed=(-6, 4, 0), lh=(-.08, .16, .08))),
	barbcaster=(.46, d(hip=(-.07, -.08, -.03), hipr=(0, 14, 0), cst=(-10, 28, -12), hed=(-6, -34, 0), rh=(.10, -.12, .16)), d(hip=(-.03, 0, -.02), cst=(6, 8, 4), hed=(6, -6, 0), rh=(0, .05, -.06))),
	reefpiker=(.44, d(hip=(.02, -.16, -.09), hipr=(-6, 0, 0), spn=(14, 0, 0), cst=(18, 10, 6), hed=(-14, 0, -12), rf=(.02, -.22, 0)), d(hip=(0, -.05, -.02), cst=(-6, 4, 0), hed=(10, 0, 0))),
	pearlseer=(.56, d(hip=(.03, -.08, .01), spn=(-8, 0, 0), cst=(-24, 6, 10), hed=(-26, 0, 16), lh=(.30, .10, .52), rh=(.10, -.04, .10)), d(hip=(0, .02, -.05), cst=(12, 0, -4), hed=(20, 0, -6), lh=(.06, .14, .14))),
	clawtide=(.46, d(hip=(.14, -.04, -.13), hipr=(0, 0, 9), cst=(8, 0, 16), hed=(20, 0, 10), rh=(-.30, .24, .34), lh=(-.30, .24, .34)), d(hip=(-.05, 0, -.03), hipr=(0, 0, -4), cst=(-8, 0, -6), rh=(.12, .06, .10), lh=(.12, .06, .10))),
	deepcaller=(.62, d(hip=(-.03, -.06, -.12), spn=(20, 0, 0), cst=(26, -8, -8), hed=(26, -10, -10), lh=(-.34, .20, .06)), d(hip=(0, -.03, -.05), cst=(8, 14, 4), hed=(-14, 26, 8), lh=(-.12, .10, .06))),
	tidesworn=(.40, d(hip=(.03, -.04, -.04), cst=(-6, 18, -6), hed=(-4, 30, -12), rh=(.06, .04, .06)), d(cst=(5, -8, 2), hed=(8, -18, 4), hip=(0, .04, -.02))),
	# ---- coldforge: jarred, cracked, angrier for it
	ashraker=(.52, d(hip=(0, -.05, -.18), spn=(16, 0, 0), cst=(22, 0, -6), hed=(30, 0, 14), lh=(-.20, .26, .72)), d(hip=(0, -.02, -.08), cst=(8, 6, 0), hed=(-10, 18, 0), lh=(-.10, .14, .34))),
	shardrunner=(.38, d(hip=(.10, -.18, -.10), hipr=(0, -38, 8), cst=(6, -34, 12), hed=(0, 40, 0), rh=(.24, -.10, .20), lh=(.20, -.20, .34), lf=(.04, -.24, .05)), d(hip=(.04, -.06, -.10), hipr=(0, -8, 0), cst=(14, -4, 0), hed=(-14, 6, 0))),
	slagbarrel=(.54, d(hip=(0, -.13, .02), spn=(-8, 0, 0), cst=(-20, -6, -6), hed=(16, 0, -14), rh=(.08, .02, .20), lf=(.04, .10, .10)), d(hip=(0, -.04, -.11), spn=(8, 0, 0), cst=(14, 0, 4), hed=(-10, 0, 6))),
	embermaw=(.44, d(hip=(-.05, -.08, -.07), cst=(-10, -26, 0), hed=(-20, -44, 18), jaw=(30,), rh=(.18, .02, .16)), d(cst=(8, 12, 0), hed=(12, 24, -6), jaw=(14,), hip=(0, .08, -.06))),
	emberwright=(.50, d(hip=(.05, -.12, -.04), hipr=(0, 12, 0), cst=(-12, 20, 14), hed=(-10, -16, 20), lh=(.44, -.10, .30)), d(hip=(.02, -.02, -.04), cst=(16, 6, 0), hed=(18, 0, 4), lh=(-.10, .24, .10))),
	kilnback=(.48, d(hip=(.03, -.03, -.05), hipr=(0, 0, 5), cst=(4, 8, 10), hed=(18, 10, 8)), d(hip=(-.02, .02, -.01), cst=(-9, -4, -4), hed=(-14, -4, 0), rh=(.10, .06, .12), lh=(.10, .06, .12))),
	glazewarden=(.42, d(hip=(-.02, -.07, -.10), hipr=(0, 10, 0), cst=(6, 30, 0), hed=(10, -28, 0), lh=(-.16, .10, .32), rh=(.06, -.18, .04)), d(hip=(0, .05, -.05), cst=(8, -14, 0), hed=(-4, 12, 0), lh=(-.04, .16, .02), rh=(0, -.06, 0))),
	pyrecantor=(.60, d(hip=(0, -.05, .02), spn=(-12, 0, 0), cst=(-22, 0, 0), hed=(-34, 0, 0), jaw=(22,), lh=(.40, -.06, .40), rh=(.12, -.06, .12)), d(hip=(0, 0, -.06), cst=(12, 0, 0), hed=(22, 0, 0), lh=(.10, .10, .10))),
	cinderhart=(.42, d(hip=(-.04, -.06, -.06), cst=(10, -20, -10), hed=(22, -6, -18), lh=(-.02, .10, .10)), d(hip=(0, .05, -.03), cst=(-8, 10, 2), hed=(-16, 6, 4), jaw=(12,))),
	# ---- windhollow: given ground as grass does
	flockhand=(.54, d(hip=(-.10, -.14, -.05), hipr=(0, 0, -10), cst=(-12, 16, -18), hed=(-8, -20, -14), rh=(.26, -.06, .26), lh=(.34, .02, .36), rf=(-.02, -.20, 0)), d(hip=(-.04, -.05, -.05), cst=(12, 0, 6), hed=(10, 8, 4))),
	gustcleaver=(.44, d(hip=(.05, -.08, -.08), hipr=(0, -16, 0), cst=(2, -34, 6), hed=(4, 34, 6), lh=(-.10, .18, .20), rh=(.14, -.10, .12)), d(hip=(0, .06, -.05), hipr=(0, 4, 0), cst=(10, 10, 0), hed=(-10, -6, 0))),
	kitelancer=(.40, d(hip=(.02, -.24, .05), hipr=(-10, 0, 0), spn=(10, 0, 0), cst=(8, 0, 0), hed=(-10, 0, 0), lh=(.36, .06, .30), lf=(0, -.22, .12), rf=(0, -.26, .08)), d(hip=(0, -.14, -.12), cst=(12, 0, 0), hed=(-14, 0, 0), lf=(0, -.12, 0), rf=(0, -.12, 0))),
	hawkflint=(.48, d(hip=(.03, -.07, -.04), cst=(-14, 14, 14), hed=(8, 22, 26), rh=(.04, -.10, .08)), d(hip=(.01, -.02, -.04), cst=(6, -6, -2), hed=(6, -14, -8))),
	drumcaller=(.58, d(hip=(.07, -.05, -.03), hipr=(0, 18, 6), cst=(-4, 24, 16), hed=(10, 20, 22), lh=(.24, .20, .44)), d(hip=(-.05, -.02, -.04), hipr=(0, -10, -4), cst=(6, -14, -10), hed=(6, -16, -14), lh=(.08, .08, .16))),
	cragtalon=(.42, d(hip=(0, -.14, .04), cst=(-22, 0, 8), hed=(-24, 18, 0), jaw=(34,), rh=(.46, -.14, .62), lh=(.46, -.14, .62)), d(hip=(0, .02, -.10), cst=(16, 0, -4), hed=(14, -10, 0), jaw=(10,), rh=(.18, .02, .14), lh=(.18, .02, .14))),
	galesinger=(.60, d(hip=(-.04, -.10, .03), hipr=(0, -24, 0), cst=(-14, -30, -10), hed=(-12, 30, -10), lh=(.50, -.16, .20), rh=(.16, -.10, .20)), d(hip=(0, -.02, -.02), hipr=(0, 10, 0), cst=(6, 14, 6), hed=(8, -14, 4), lh=(.16, .06, .10))),
	stormshepherd=(.44, d(hip=(0, -.10, -.03), spn=(4, 0, 0), cst=(-10, -10, 0), hed=(26, 0, 0), lf=(0, .08, .06)), d(hip=(0, .03, -.07), cst=(12, 4, 0), hed=(-14, 0, 0))),
	# ---- mothveil: not there to be hit twice
	silkspinner=(.50, d(hip=(0, -.12, -.16), spn=(18, 0, 0), cst=(18, 12, 0), hed=(20, 0, -8), lh=(-.26, .34, .44), rh=(-.10, .10, .20)), d(hip=(0, -.05, -.07), cst=(0, 10, 0), hed=(-8, 26, 0), lh=(-.08, .16, .20))),
	gloomstitch=(.38, d(hip=(-.12, -.10, -.20), hipr=(0, 20, -8), spn=(16, 0, 0), cst=(16, 24, -8), hed=(-24, -34, 0), rh=(.10, -.16, .16), lh=(.20, .06, .18)), d(hip=(-.05, .02, -.13), cst=(12, 4, 0), hed=(-14, -4, 0))),
	veildancer=(.48, d(hip=(.10, -.10, .02), hipr=(0, -46, 6), cst=(-14, -40, 12), hed=(-10, 50, 12), lh=(.30, -.16, .50), rf=(.02, .10, .12)), d(hip=(.03, -.02, -.05), hipr=(0, 14, 0), cst=(6, 16, -4), hed=(4, -14, 0), lh=(.08, 0, .16))),
	duskneedle=(.42, d(hip=(.05, -.16, -.10), hipr=(0, -12, 0), cst=(-4, 28, 16), hed=(8, -30, 14), rh=(.16, -.10, .26), rf=(0, -.20, 0)), d(hip=(.02, -.04, -.08), cst=(10, 0, 0), hed=(-8, -4, 0))),
	lampkeeper=(.58, d(hip=(0, -.07, -.05), spn=(10, 0, 0), cst=(16, -20, 14), hed=(20, -24, 20), lh=(-.06, .30, .70)), d(hip=(0, -.02, -.02), cst=(-8, 6, -4), hed=(-12, 12, -6), lh=(.04, .16, .30))),
	thornmantle=(.44, d(hip=(0, -.10, .08), cst=(-26, 10, 0), hed=(-18, 30, 16), jaw=(18,), rh=(-.10, .10, .56), lh=(-.10, .10, .56)), d(hip=(0, .04, -.08), cst=(12, -4, 0), hed=(10, -20, -8), rh=(.08, .14, .16), lh=(.08, .14, .16))),
	hushweaver=(.62, d(hip=(.02, -.10, .05), hipr=(0, 8, 0), spn=(-6, 0, 0), cst=(-12, 12, -20), hed=(4, 0, -28), lh=(.24, .10, -.16)), d(hip=(0, -.03, .02), cst=(4, -6, 8), hed=(6, 0, 14), lh=(.06, .06, .10))),
	# ---- the heroes: it is noticed, and remembered
	krakenbride=(.52, d(hip=(.02, -.05, .02), cst=(-14, 20, 12), hed=(-10, 30, 14), lh=(.24, .08, .40)), d(cst=(8, -6, 0), hed=(14, -12, -4), lh=(.08, .16, .10))),
	whalebane=(.40, d(hip=(0, -.06, -.06), cst=(-6, -14, 4), hed=(12, 18, 0)), d(cst=(12, 4, 0), hed=(-10, -6, 0))),
	glazemother=(.60, d(hip=(.03, 0, 0), hipr=(-6, 0, 9), cst=(-4, 0, -8), hed=(-6, 0, -10)), d(hip=(-.02, 0, 0), hipr=(3, 0, -6), cst=(2, 0, 5), hed=(4, 0, 6))),
	fusewick=(.38, d(hip=(0, -.14, .06), cst=(-26, 0, 14), hed=(-22, 24, -16), lf=(0, -.10, .14)), d(hip=(0, .05, -.10), cst=(16, 0, -8), hed=(20, -8, 8))),
	skyquiver=(.36, d(hip=(-.10, -.08, -.10), hipr=(0, -16, 0), cst=(-4, -22, -10), hed=(4, 34, 8), rf=(.05, -.20, 0)), d(hip=(-.03, 0, -.04), cst=(4, 6, 2), hed=(-6, -6, 0))),
	herdfather=(.54, d(hip=(0, -.05, .02), spn=(-6, 0, 0), cst=(-12, 16, 6), hed=(-20, -20, 14)), d(cst=(12, -6, 0), hed=(24, 6, -6))),
	silkreaver=(.38, d(hip=(.03, -.08, -.10), spn=(10, 0, 0), cst=(10, -20, 10), hed=(-20, 24, -10), rump=(-14, 0, 0)), d(hip=(0, .02, .03), cst=(-8, 6, 0), hed=(8, -6, 0), rump=(8, 0, 0))),
	duskregent=(.62, d(hip=(0, -.04, .02), cst=(-10, -30, 4), hed=(-4, 44, 6), lh=(-.10, .30, .56)), d(cst=(4, 8, 0), hed=(4, -10, 0), lh=(-.04, .16, .20))),
	palewing=(.44, d(hip=(-.03, -.08, .03), cst=(-8, -16, -6), hed=(-14, -28, -8), lh=(.26, -.06, .20)), d(hip=(0, .03, -.03), cst=(6, 8, 0), hed=(10, 14, 0), lh=(.06, .04, .06))))

def w(side, up, tip=0, back=0):
	"""Both wings: `up` at the shoulder, `tip` at the wrist"""
	return {k: v for s, x in (('.l', 1), ('.r', -1)) for k, v in (('fore' + s, (0, x * back, x * -(up + side * x))), ('foretip' + s, (0, 0, x * -tip)), ('hind' + s, (0, 0, x * -up * .5)))}
BEASTS = dict(
	# (into its shell, and out to see who it was)
	harborshell=(.60, {'hip': (0, -.02, -.10), 'hips': (3, 0, -3), 'neck': (34, 0, 0), 'head': (30, 0, 0), 'jaw': (6, 0, 0)}, {'hip': (0, 0, -.03), 'neck': (-10, 14, 0), 'head': (-12, 16, 0), 'jaw': (20, 0, 0)}),
	thunderram=(.46, {'hip': (.05, -.10, -.04), 'hips': (-4, 0, 6), 'neck': (16, -22, 0), 'head': (24, -14, 16)}, {'hip': (0, .05, 0), 'neck': (10, 10, 0), 'head': (16, 10, -10), 'jaw': (10, 0, 0)}),
	gloomstag=(.44, {'hip': (-.08, -.12, .05), 'hips': (-10, 5, -4), 'neck': (-24, 24, 0), 'head': (-10, 24, -10), 'jaw': (14, 0, 0), 'fore.l': (0, .06, .18)}, {'hip': (-.02, -.02, -.04), 'hips': (3, 0, 0), 'neck': (8, 6, 0), 'head': (10, 0, 0)}),
	brinewing=(.52, {'hip': (.10, -.10, -.16), 'hips': (10, -14, 26), 'head': (12, 0, 0), **w(16, 34, 26)}, {'hip': (-.02, 0, .04), 'hips': (-6, 4, -10), **w(-6, -14, -14)}),
	stormroc=(.46, {'hip': (-.06, -.22, .10), 'hips': (-34, 0, -12), 'head': (20, 20, 0), **w(-8, 58, 30, 16)}, {'hip': (0, -.08, -.08), 'hips': (8, 0, 4), 'head': (-14, -8, 0), **w(0, -30, -20)}),
	lullwing=(.56, {'hip': (.12, .02, -.24), 'hips': (16, 26, 16), 'head': (24, 0, 0), **w(0, 70, 34)}, {'hip': (.05, 0, .02), 'hips': (-6, 8, -4), **w(0, -20, -16)}),
	slagdrifter=(.62, {'hip': (.07, -.12, -.06), 'hips': (-10, 14, 13), 'bag': (14, 0, -14), 'pot': (18, 0, -10)}, {'hip': (-.03, .03, .05), 'hips': (5, -8, -7), 'bag': (-7, 0, 8), 'pot': (-10, 0, 7)}),
	sporelobber=(.60, {'hip': (0, -.05, -.02), 'fronts': (10, 0, 0), 'shell': (-10, 0, 11), 'neck': (54, -8, 0), 'head': (32, 0, 0)}, {'shell': (6, 0, -5), 'neck': (18, 18, 0), 'head': (4, 12, 0)}),
	conchbreaker=(.50, {'hip': (.03, -.07, .03), 'hips': (-5, 2, 5), 'barrel': (-9, 0, 0)}, {'hip': (-.01, .02, 0), 'hips': (2.5, -1, -3), 'barrel': (5, 0, 0)}),
	kilnhurler=(.58, {'hip': (-.04, -.03, .02), 'hips': (-3, -3, -6), 'arm': (12, 0, 0)}, {'hip': (.02, 0, 0), 'hips': (1.5, 1, 3.5), 'arm': (-6, 0, 0)}),
	boltwain=(.44, {'hip': (.02, -.10, 0), 'hips': (-7, 4, 2), 'bow': (6, -9, 0), 'horn.l': (0, -8, 0), 'horn.r': (0, 8, 0)}, {'hip': (0, .02, .01), 'hips': (3, -2, -1.5), 'bow': (-3, 5, 0)}))

def own(name, actor, clips):
	"""His `Hit_A` in place of the one of his kind"""
	human = name in PEOPLE; said = {**PEOPLE, **BEASTS}.get(name)
	if not said: return
	long, worst, after = said; b = actor.base; joints = actor.rig.names; feet = ('fore.l', 'fore.r', 'hind.l', 'hind.r')
	for i, c in enumerate(clips):
		if c.name != 'Hit_A': continue
		# (a beast's joints it has not are not said: a wing's of one that has it otherwise)
		names = [k for k in {**worst, **after} if human or k in ('hip', *feet) or k in joints]; at = lambda k: tuple(b[k]) if k in b else (0,) * len({**after, **worst}[k])
		if not human: rest = c.fn(0); at = lambda k: tuple(rest[k]) if k in rest else tuple(b.get(k, (0, 0, 0)))
		pose = lambda of, much=1: {k: add(at(k), of.get(k, (0,) * len(at(k))), much) for k in names}
		clips[i] = Clip('Hit_A', long, keys((0, pose({})), (min(.085, long * .2), pose(worst)), (min(.085, long * .2) + .05, pose(worst, .92)), (long * .62, pose(after)), (long, pose({}))), wind=c.wind)
