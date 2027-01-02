"""The five of the woods: a herd's father on four legs, a fire, a spinner on eight, a mantis, and a mother"""
from .say import FROM, HOME, TO, Who, other, swing

# ---- Bram: the weight of an ox goes into it from behind, and a hoof comes down with every blow
def herdfather(model):
	a = Who(model, .45, heavy=1.7, jolt=5)
	a.chain(
		swing('R', 'L', w=.52, hang=.82, tail=.95, hold=.30, wind=dict(H=(.05, -.14, -.02), **{'fore.l': (.04, .05, .22), 'fore.lr': (30, 0, 0)}), land=dict(rw=(.05, 1, .06), bow=12, H=(0, .18, -.08), **{'fore.l': (.06, .26, 0), 'fore.lr': (0, 0, 0)}), through=dict(H=(-.05, .20, -.10), tilt=9)),
		swing('UL', 'DR', w=.52, hang=.82, tail=.98, hold=.32, wind=dict(H=(-.05, -.14, .03), **{'fore.r': (.04, .04, .26), 'fore.rr': (34, 0, 0), 'fore.l': (0, 0, 0)}), land=dict(bow=20, H=(0, .20, -.10), **{'fore.r': (.06, .28, 0), 'fore.rr': (0, 0, 0)}), through=dict(H=(.05, .22, -.14), bow=32)),
		# (both forelegs off the ground, and everything he has comes down)
		swing('U', 'D', w=.54, hang=.84, tail=1.10, hold=.44, home=.66, jolt=10, wind=dict(rh=(.16, .04, .90), H=(0, -.20, .20), hipr=(-22, -10, 0), bow=-16, jaw=(18,), **{'fore.l': (0, .16, .58), 'fore.r': (0, .06, .48), 'fore.lr': (60, 0, 0), 'fore.rr': (50, 0, 0), 'rump': (10, 0, 0)}),
			land=dict(H=(0, .22, -.14), hipr=(8, -10, 0), bow=38, jaw=(26,), **{'fore.l': (.05, .24, 0), 'fore.r': (.05, .20, 0), 'fore.lr': (0, 0, 0), 'fore.rr': (0, 0, 0), 'rump': (-10, 0, 0)}), through=dict(rh=(-.02, .84, -.44), bow=48, H=(0, .22, -.20), jaw=(8,))))
	# Antler Toss: he lowers his head, digs in, and throws it back over himself
	a.cast('Cast_Q', .25, dict(rh=(.40, .0, -.40), rw=(.5, -.3, .8), grip=(0,), lh=(.60, -.10, -.50), lfree=(1,), gaze=(0,), bow=44, look=(34, 0, 0), H=(0, .02, -.20), **{'fore.l': (.05, .10, 0), 'fore.r': (.05, -.10, 0)}), dict(bow=-20, look=(-34, 0, 8), H=(0, .26, .10), hipr=(-10, -12, 0), lh=(.80, .10, .10), rh=(.70, .0, .10), jaw=(26,), **{'fore.l': (.04, .26, .12), 'fore.r': (.04, .10, .06)}), dict(bow=-28, look=(-38, 0, 12)), tail=.52, hold=.20, jolt=3)
	# Grave Moss: one hoof, twice as hard as it needs to be
	a.cast('Cast_W', .25, dict(rh=(.50, .20, .20), rw=(.1, -.1, 1), grip=(0,), lh=(.40, .50, .10), lfree=(1,), hipr=(-14, -10, 0), bow=-8, tilt=8, H=(.06, -.12, .10), **{'fore.l': (.02, .20, .56), 'fore.lr': (56, 0, 0)}), dict(hipr=(8, -16, 0), bow=22, tilt=-4, H=(0, .14, -.14), lh=(.40, .40, -.60), rh=(.50, .44, -.20), **{'fore.l': (.04, .28, 0), 'fore.lr': (0, 0, 0)}), dict(bow=27, H=(0, .14, -.18), lh=(.46, .40, -.66)), tail=.55, hold=.26, jolt=9)
	# Gather the Horn: the post high, its bells shaken, and he calls
	a.acts('Cast_E', 1.05, .25, (.12, dict(rh=(.30, .20, .30), rw=(0, -.1, 1), grip=(0,), lh=(.30, .50, -.10), lfree=(1,), bow=10)), (.25, dict(rh=(.34, .14, .92), rw=(.22, .0, 1), lh=(.16, .36, .34), lp=(1, 0, .3), bow=-20, look=(-10, 0, 0), jaw=(36,), H=(0, 0, .04))), (.35, dict(rw=(-.28, .06, 1))), (.45, dict(rw=(.26, .0, 1), bow=-24)), (.55, dict(rw=(-.22, .05, 1))), (.68, dict(rw=(.10, 0, 1), jaw=(20,))), (1.05, HOME), jolt=0)
	# Stampede: up on his hind legs with the post over him, and it falls toward those who are meant
	a.acts('Cast_R', 1.25, .60, (.30, {'rh': (.30, .06, .94), 'rw': (.10, -.10, 1), 'grip': (0,), 'lh': (.66, .10, .44), 'lfree': (1,), 'hipr': (-30, -14, 0), 'bow': -14, 'H': (0, -.20, .32), 'fore.l': (0, .20, .80), 'fore.r': (0, .06, .66), 'fore.lr': (70, 0, 0), 'fore.rr': (60, 0, 0), 'rump': (14, 0, 0), 'jaw': (20,)}),
		(.48, {'H': (0, -.22, .36), 'hipr': (-33, -14, 0), 'fore.l': (0, .06, .66), 'fore.r': (0, .22, .82), 'jaw': (36,), 'rh': (.30, .0, .96)}), (.60, {'rh': (.06, .98, .06), 'rw': (-.02, 1, .10), 'lh': (.70, -.30, -.20), 'hipr': (8, -10, 0), 'bow': 22, 'H': (0, .22, -.16), 'fore.l': (.05, .24, 0), 'fore.r': (.05, .10, 0), 'fore.lr': (0, 0, 0), 'fore.rr': (0, 0, 0), 'rump': (-8, 0, 0)}),
		(.70, dict(bow=28, H=(0, .24, -.20))), (.92, dict(bow=24, jaw=(16,))), (1.25, HOME), jolt=9)
	return a


# ---- Ashka: a flame: it licks up, it falls, it goes round
def cinderhart(model):
	a = Who(model, .40, heavy=.9, jolt=1)
	a.chain(
		swing('DR', 'UL', step=.26, w=.48, hang=.76, tail=.74, hold=.18, wind=dict(H=(.02, -.10, -.16)), land=dict(H=(0, .18, -.02), bow=4), through=dict(H=(-.02, .24, .08), rh=(-.20, .42, .78), R=(0, .04, 0, 40))),
		swing('UL', 'DR', step=.30, w=.46, hang=.76, tail=.78, hold=.20, wind=dict(H=(-.02, -.08, .08), L=(0, .02, .08, 10)), through=dict(H=(.03, .24, -.20), R=(0, .0, 0, 44))),
		# (round on her heel, off the ground, and the sword last of all)
		dict(wind=dict(FROM['L'], H=(0, -.04, -.18), turn=54), land=dict(rh=(.04, .92, -.10), rw=(0, .96, .20), grip=(1,), turn=10, bow=28, spin=-330, H=(0, .22, -.12), L=(0, .34, 0, 0), R=(0, -.10, 0, 40)), through=dict(rh=(.0, .80, -.42), rw=(.1, .94, .30), turn=-6, bow=38, spin=-360, H=(0, .24, -.24)), tail=1.0, hold=.36, w=.36, hang=.52, th=.07, home=.66, jolt=4))
	_turned(a.made[-1])
	# Heartfire: her chest opens, and what is in it comes out through her hand for as long as it will
	a.acts('Cast_Q', 1.90, .25, (.12, dict(rh=(.60, -.20, -.20), rw=(.60, -.50, -.20), grip=(0,), lh=(.10, .30, .04), lfree=(1,), turn=-20, bow=-16)), (.25, dict(lh=(.0, .96, .06), lp=(.8, .1, -.8), rh=(.76, -.34, -.10), turn=-34, bow=14, jaw=(20,))), (.70, dict(lh=(-.10, .96, .02), turn=-24, bow=17)), (1.15, dict(lh=(.14, .95, .06), turn=-40, bow=14)), (1.60, dict(lh=(.0, .96, .02), turn=-30, bow=17)), (1.90, HOME), jolt=0, mask='upper')
	# Burnt Quills: a handful of feathers, thrown like a fan that opens
	a.cast('Cast_W', .25, dict(lh=(-.50, .40, .20), lp=(1, .2, .3), lfree=(1,), grip=(0,), rh=(.60, .0, -.50), rw=(.6, -.3, -.5), turn=-46, bow=6, H=(0, -.06, -.06)), dict(lh=(.36, .90, .12), turn=10, bow=12, H=(0, .14, -.04), L=(0, .20, 0, 0)), dict(lh=(.92, .20, .24), turn=42, bow=6), tail=.48, hold=.18)
	# Cinder Leap: nothing but a knee and an arm, and she is gone
	a.acts('Cast_E', .66, .10, (.10, dict(rh=(.60, -.50, -.20), rw=(.50, -.80, .0), grip=(0,), lh=(.30, .80, .30), lfree=(1,), bow=30, turn=-18, H=(0, .30, .16), L=(0, .44, .50, 10), R=(0, -.40, .22, 60))), (.24, dict(H=(0, .34, .34), bow=20, lh=(.66, .50, .40), L=(0, .50, .52, 0), R=(0, -.44, .40, 66))), (.40, dict(H=(0, .16, -.24), bow=26, lh=(.50, .60, -.40), L=(.02, .36, 0, 0), R=(.02, -.10, 0, 40))), (.66, HOME), jolt=0)
	# The Phoenix's Fire: she goes down to an ember, and there is a fire where she was
	a.acts('Cast_R', 1.15, .40, (.22, dict(rh=(.16, .50, -.60), rw=(-.6, .5, .4), grip=(0,), lh=(.10, .50, -.56), lfree=(1,), bow=62, gaze=(.3,), H=(0, .0, -.52), L=(.04, .04, 0, 0), R=(.04, -.10, 0, 30))), (.31, dict(bow=68, H=(0, .0, -.56))), (.40, dict(rh=(.66, .06, .72), rw=(.4, -.1, .9), lh=(.66, .06, .72), bow=-30, gaze=(1,), H=(0, .06, .32), L=(.02, .0, .32, 40), R=(.02, -.10, .28, 46), jaw=(28,))), (.62, dict(rh=(.74, .02, .62), lh=(.74, .02, .62), H=(0, .06, .26), L=(.02, .0, .25, 40), R=(.02, -.10, .22, 46))), (.80, dict(H=(0, .06, -.18), bow=8, L=(.04, .10, 0, 0), R=(.04, -.10, 0, 20), rh=(.80, .10, .10), lh=(.80, .10, .10), jaw=(6,))), (1.15, HOME), jolt=0)
	return a


def _turned(clip, whole=-360):
	"""One who has gone all the way round is where they began: the turn is not wound back on the way home"""
	was = clip.fn
	def fn(t):
		p = was(t)
		if t > clip.hit + .07: p['spin'] = (0,)
		return p
	clip.fn = fn


# ---- Vesh: eight feet and two hooks, and she never has all of them on the ground
def silkreaver(model):
	a = Who(model, .35, heavy=.7, jolt=0)
	leg = lambda s: {'one.' + s: (-.10, .46, .06), 'one.%sr' % s: (-20, 0, 0)}
	up = lambda s: {'one.' + s: (.10, .06, .80), 'one.%sr' % s: (-50, 0, 0)}
	down = lambda s: {'one.' + s: (0, 0, 0), 'one.%sr' % s: (0, 0, 0)}
	first = dict(wind=dict(rh=(.84, -.10, .30), rw=(.45, -.45, .76), lh=(.20, .60, -.30), turn=-44, bow=-4, H=(.04, -.16, .04), **up('l')), land=dict(rh=(-.02, .90, -.04), rw=(-.70, .70, .0), lh=(.70, .0, -.10), lw=(.4, -.4, .8), turn=14, bow=18, H=(0, .22, -.08), **leg('l')), through=dict(rh=(-.46, .60, -.30), rw=(-.90, .20, -.30), turn=38, bow=24, H=(-.03, .26, -.12)), tail=.62, hold=.13, w=.48, hang=.76, th=.05)
	second = {k: other(v) if isinstance(v, dict) else v for k, v in first.items()}
	second['wind'] = {**second['wind'], 'H': (-.04, -.06, .02), **down('l')}
	a.chain(first, {**second, 'tail': .66},
		# (up on the back six; the two in front and both hooks come down together)
		dict(wind=dict(rh=(.70, .0, .66), rw=(.4, -.5, .8), lh=(.70, .0, .66), lw=(.4, -.5, .8), turn=0, bow=-12, H=(0, -.24, .26), hipr=(-16, 0, 0), rump=(18, 0, 0), jaw=(20,), **up('l'), **up('r')), land=dict(rh=(-.10, .90, -.12), rw=(-.5, .85, -.1), lh=(-.10, .90, -.12), lw=(-.5, .85, -.1), bow=26, hipr=(16, 0, 0), rump=(-10, 0, 0), H=(0, .34, -.18), **leg('l'), **leg('r')), through=dict(rh=(-.34, .66, -.44), rw=(-.8, .5, -.2), lh=(-.34, .66, -.44), lw=(-.8, .5, -.2), bow=34, H=(0, .36, -.22), jaw=(6,)), tail=.86, hold=.26, w=.50, hang=.80, jolt=4))
	# Drawn Blades: crossed, and drawn apart through whoever is between
	a.cast('Cast_Q', .15, dict(rh=(-.44, .50, .10), rw=(-.70, .10, .70), lh=(-.44, .54, .0), lw=(-.70, .10, .70), bow=14, H=(0, -.08, -.10)), dict(rh=(.30, .90, -.04), rw=(.30, .95, .0), lh=(.30, .90, -.04), lw=(.30, .95, .0), bow=20, H=(0, .30, -.14), **leg('l'), **leg('r')), dict(rh=(.92, .10, .0), rw=(.95, -.20, .1), lh=(.92, .10, .0), lw=(.95, -.20, .1), bow=10), tail=.44, hold=.16)
	# Cocoon: her hands go round each other three times, and throw what they have wound
	a.acts('Cast_W', .78, .25, (.07, dict(rh=(.10, .56, .22), lh=(.10, .56, -.16), rw=(-.9, .2, .2), lw=(-.9, .2, .2), rp=(1, 0, 0), lp=(1, 0, 0), H=(0, -.08, .0), bow=-4)), (.12, dict(rh=(.10, .40, -.02), lh=(.10, .72, .02))), (.17, dict(rh=(.10, .56, -.16), lh=(.10, .56, .22), H=(0, -.14, .04), bow=-10)), (.25, dict(rh=(.08, .96, .06), lh=(.08, .96, .06), rw=(-.3, .9, .3), lw=(-.3, .9, .3), bow=20, H=(0, .20, -.10), **leg('l'))), (.36, dict(bow=24, rh=(.20, .92, .0), lh=(.20, .92, .0))), (.78, HOME), jolt=0)
	# Webline: a thread, and she is at the end of it
	a.acts('Cast_E', .60, .10, (.10, dict(rh=(.0, .98, .20), rw=(-.1, .9, .4), lh=(.60, -.30, -.10), lw=(.5, -.5, .6), turn=34, bow=16, H=(0, .10, -.06), **up('r'))), (.20, dict(rh=(.0, .60, .02), lh=(.0, .80, .10), lw=(-.1, .9, .4), turn=-6, bow=34, H=(0, .34, .10), rump=(14, 0, 0), **up('l'))), (.36, dict(rh=(.10, .40, -.20), lh=(.10, .50, -.10), H=(0, .20, -.14), bow=20, rump=(0, 0, 0), **leg('l'), **leg('r'))), (.60, HOME), jolt=0)
	# The Red Thread: she folds over herself, everything of hers crossed, and springs
	a.cast('Cast_R', .30, dict(rh=(-.40, .44, .30), rw=(-.5, .0, .9), lh=(-.40, .48, .22), lw=(-.5, .0, .9), bow=40, gaze=(1,), H=(0, -.22, -.34), rump=(26, 0, 0), **up('l'), **up('r')), dict(rh=(.80, .50, .30), rw=(.5, .5, .7), lh=(.80, .50, .30), lw=(.5, .5, .7), bow=6, H=(0, .30, .22), rump=(-12, 0, 0), jaw=(34,), **leg('l'), **leg('r')), dict(rh=(.94, .10, .30), lh=(.94, .10, .30), bow=-10, H=(0, .30, .06)), tail=.70, hold=.30, jolt=3)
	return a


# ---- Ghesh: nothing, nothing, nothing, and then it has already happened
def thornmantle(model):
	a = Who(model, .35, heavy=.5, jolt=0)
	folded = lambda s: {s + 'h': (.10, .28, .18), s + 'p': (1, -.7, -.3)}
	first = dict(wind=dict(folded('r'), lh=(.24, .30, .0), turn=-20, bow=-8, tilt=-6, H=(.02, -.08, -.04)), land=dict(rh=(.0, 1.0, -.04), turn=24, bow=20, H=(0, .18, -.08), L=(0, .22, 0, 0), R=(0, 0, 0, 24)), through=dict(rh=(-.16, .62, -.22), turn=30, bow=16, H=(0, .18, -.10)), tail=.58, hold=.10, w=.34, hang=.84, th=.07)
	a.chain(first,
		# (the other, from above, and it stays in)
		dict(wind=dict(lh=(.34, .10, .78), lp=(1, -.2, .2), rh=(.20, .30, .0), turn=22, bow=-10, tilt=8, H=(-.02, -.06, .02)), land=dict(lh=(-.04, .94, -.20), turn=-22, bow=26, tilt=-4, H=(0, .18, -.14), R=(0, .30, 0, 0), L=(0, -.04, 0, 20)), through=dict(lh=(-.10, .78, -.56), turn=-30, bow=34, H=(0, .18, -.18)), tail=.64, hold=.16, w=.34, hang=.84, th=.06),
		# (both out, both shut, and what they have shut on is pulled in to be looked at)
		dict(wind=dict(rh=(.92, -.06, .40), lh=(.92, -.06, .40), rp=(1, -.6, .1), lp=(1, -.6, .1), turn=0, tilt=0, bow=-18, H=(0, -.16, .08), L=(0, .0, .10, 20), jaw=(20,)), land=dict(rh=(-.04, .96, .04), lh=(-.04, .96, .04), bow=26, H=(0, .30, -.14), L=(0, .44, 0, 0), R=(0, -.04, 0, 40)), through=dict(rh=(-.06, .50, .10), lh=(-.06, .50, .10), bow=12, H=(0, .22, -.16), look=(10, 0, 16), jaw=(28,)), tail=.90, hold=.34, w=.42, hang=.84, th=.10))
	# Scythe Snap: off the ground, and both at once
	a.acts('Cast_Q', .62, .15, (.08, dict(rh=(.50, .10, .66), lh=(.50, .10, .66), bow=-6, H=(0, .0, -.14))), (.15, dict(rh=(-.08, .96, -.14), lh=(-.08, .96, -.14), bow=36, H=(0, .34, .16), L=(0, .30, .26, 20), R=(0, -.30, .16, 60))), (.24, dict(rh=(-.30, .70, -.46), lh=(-.30, .70, -.46), bow=42, H=(0, .36, -.22), L=(0, .48, 0, 0), R=(0, -.10, 0, 40))), (.36, dict(H=(0, .34, -.26))), (.62, HOME), jolt=0)
	# Dead Branch: his arms go up, crooked, and he is a tree
	a.acts('Cast_W', 1.10, .50, (.20, dict(rh=(.50, .20, .60), lh=(.20, .40, .30), rp=(1, .2, -.6), lp=(1, -.2, -.8), bow=-4, tilt=6, H=(.03, 0, .06))), (.50, dict(rh=(.56, .06, .80), lh=(.34, .30, .88), rp=(1, .3, -.2), lp=(1, .2, .2), bow=-10, tilt=10, turn=14, look=(8, 0, 20), H=(.06, 0, .13), L=(-.02, -.06, 0, 0), R=(-.04, .06, 0, 0))), (.80, dict(rh=(.56, .06, .81))), (1.10, HOME), jolt=0)
	# Shed Husk: a shudder, his back splits, and he is out of it and low
	a.acts('Cast_E', .62, .10, (.06, dict(bow=40, rh=(.30, .30, -.40), lh=(.30, .30, -.40), look=(20, 0, 0), H=(0, .06, -.06))), (.12, dict(tilt=12, turn=10)), (.17, dict(tilt=-12, turn=-10)), (.26, dict(tilt=0, turn=0, bow=-20, look=(-10, 0, 0), rh=(.90, -.10, .20), lh=(.90, -.10, .20), H=(0, .16, .12))), (.40, dict(bow=30, rh=(.60, .50, -.50), lh=(.60, .50, -.50), H=(0, .10, -.34), L=(.08, .14, 0, 0), R=(.08, -.10, 0, 30))), (.62, HOME), jolt=0)
	# Thicket: both into the earth, and he tears it up
	a.acts('Cast_R', 1.15, .40, (.13, dict(rh=(.44, .10, .84), lh=(.44, .10, .84), bow=-20, H=(0, -.06, .08))), (.24, dict(rh=(.14, .74, -.62), lh=(.14, .74, -.62), bow=52, H=(0, .14, -.36), L=(.08, .24, 0, 0), R=(.06, -.06, 0, 30))), (.31, dict(bow=56, H=(0, .14, -.39))), (.40, dict(rh=(.62, .44, .56), lh=(.62, .44, .56), bow=-14, H=(0, .10, .04), jaw=(34,))), (.50, dict(rh=(.74, .16, .74), lh=(.74, .16, .74), bow=-24)), (.78, dict(rh=(.72, .20, .68), lh=(.72, .20, .68), jaw=(20,))), (1.15, HOME), jolt=3)
	return a


# ---- Mother Rend: she reaches for whoever it is as for a child that will not come
SKIRT = (.42, 1.10, 1.85, 2.62)
def opened(much, bent=None):
	"""The ribs she walks on, out and up by so many degrees"""
	import math
	bent = much * .8 if bent is None else bent
	return {n: v for i, at in enumerate(SKIRT) for side, k in (('.l', 1), ('.r', -1)) for n, v in (('rib%d%s' % (i + 1, side), (-math.cos(at) * much, 0, k * math.sin(at) * much)), ('ribfoot%d%s' % (i + 1, side), (math.cos(at) * bent, 0, -k * math.sin(at) * bent)))}
def motherrend(model):
	a = Who(model, .40, heavy=1.4, jolt=1)
	stab = lambda s: {'rib1.' + s: (-46, 0, 0), 'ribfoot1.' + s: (14, 0, 0)}
	drawn = lambda s: {'rib1.' + s: (-34, 0, 0), 'ribfoot1.' + s: (52, 0, 0)}
	flat = lambda s: {'rib1.' + s: (0, 0, 0), 'ribfoot1.' + s: (0, 0, 0)}
	first = dict(wind=dict(rh=(.90, -.16, .34), lh=(.16, .46, -.10), turn=-40, bow=-4, tilt=-6, H=(.04, -.07, .03), look=(0, 0, 14)), land=dict(rh=(.06, .96, .02), turn=14, bow=16, H=(0, .12, -.03), jaw=(16,)), through=dict(rh=(-.56, .60, -.10), lh=(.70, -.10, -.20), turn=46, bow=18, tilt=7, H=(-.04, .13, -.05)), tail=.88, hold=.26, w=.52, hang=.80, th=.08)
	second = {k: other(v) if isinstance(v, dict) else v for k, v in first.items()}
	a.chain(first,
		# (the other hand, and under it one of what she walks on)
		{**second, 'wind': {**second['wind'], 'rh': (.20, .40, -.20), 'lh': (.70, -.10, .70), **drawn('l')}, 'land': {**second['land'], 'lh': (.04, .96, -.06), **stab('l')}, 'through': {**second['through'], 'lh': (-.36, .70, -.44), 'bow': 24}, 'tail': .92},
		# (she stands up out of herself, and both hands and two legs come down)
		dict(wind=dict(rh=(.56, .02, .88), lh=(.56, .02, .88), turn=0, tilt=0, bow=-24, H=(0, -.12, .10), jaw=(24,), look=(0, 0, 0), **drawn('l'), **drawn('r')), land=dict(rh=(-.02, .92, -.14), lh=(-.02, .92, -.10), bow=34, H=(0, .18, -.10), jaw=(36,), **stab('l'), **stab('r')), through=dict(rh=(-.20, .72, -.46), lh=(-.20, .72, -.42), bow=44, H=(0, .18, -.14), jaw=(14,)), tail=1.05, hold=.38, home=.66, w=.52, hang=.82, jolt=4))
	# Ribstride: her head goes first, and the ribs take her after it
	a.acts('Cast_Q', .66, .10, (.10, dict(rh=(.50, .60, -.40), lh=(.50, .60, -.40), bow=30, H=(0, .16, -.08), **opened(13, 2))), (.22, dict(rh=(.70, -.30, -.30), lh=(.70, -.30, -.30), bow=38, H=(0, .24, -.06), **opened(20, 4))), (.38, dict(bow=16, rh=(.30, .80, .0), lh=(.30, .80, .0), **opened(-3, -2))), (.66, HOME), jolt=0)
	# With Child: a hand on what she carries, and the other offers it
	a.cast('Cast_W', .25, dict(lh=(-.02, .34, -.86), lp=(1, -.3, 0), rh=(.10, .40, -.60), bow=28, gaze=(.4,), tilt=-8, look=(10, 0, 0), womb=(0, 8, 7), H=(0, -.03, -.04)), dict(rh=(.14, .90, .04), rp=(.8, -.3, -.6), bow=-4, gaze=(1,), womb=(0, -6, -5), H=(0, .05, .03)), dict(rh=(.30, .86, .16), bow=-10, look=(-4, 0, 14)), tail=.62, hold=.28, jolt=0)
	# Heartscream: her hands over her face, and then her face
	a.acts('Cast_E', 1.05, .35, (.20, dict(rh=(-.06, .38, .42), lh=(-.06, .38, .42), rp=(1, .1, -.2), lp=(1, .1, -.2), bow=30, H=(0, -.05, -.07), gaze=(.3,))), (.28, dict(bow=34)), (.35, dict(rh=(.84, .20, .40), lh=(.84, .20, .40), bow=-14, gaze=(1,), H=(0, .10, .06), jaw=(40,), **opened(8, 5))), (.47, dict(look=(-4, 10, 8), bow=-20)), (.59, dict(look=(-4, -10, -8), rh=(.88, .10, .48), lh=(.88, .10, .48))), (.71, dict(look=(-2, 6, 4), jaw=(28,))), (1.05, HOME), jolt=3)
	# The Litter: she bears down, and all of her opens
	a.acts('Cast_R', 1.45, .50, (.18, dict(rh=(.14, .44, -.50), lh=(.14, .44, -.50), bow=40, H=(0, 0, .05), gaze=(.3,), womb=(0, 10, 8), **opened(-4, -4))), (.30, dict(womb=(0, -10, -9), tilt=5)), (.40, dict(womb=(0, 10, 9), tilt=-5, bow=44)), (.50, dict(rh=(.90, -.10, .10), lh=(.90, -.10, .10), bow=-32, tilt=0, gaze=(1,), H=(0, .02, -.13), jaw=(40,), womb=(0, 0, 0), **opened(19, 15))), (.62, dict(bow=-38, rh=(.90, -.20, .24), lh=(.90, -.20, .24), **opened(23, 18))), (1.0, dict(look=(0, 8, 8), jaw=(26,), bow=-30)), (1.45, HOME), jolt=3)
	return a


heroes = dict(herdfather=herdfather, cinderhart=cinderhart, silkreaver=silkreaver, thornmantle=thornmantle, motherrend=motherrend)
