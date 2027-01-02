"""The five who throw what they have from afar: a bell under water, a mortar, a crook, a mirror, and a debt"""
from .say import FROM, HOME, TO, Who, other, swing

# ---- Vaela: everything she does is done under water: slow back, and then a wave
def krakenbride(model):
	a = Who(model, .40, heavy=1.5, jolt=0)
	a.chain(
		# (the bell, swung up at the end of her arm until it speaks)
		dict(wind=dict(rh=(.56, -.34, -.30), rw=(.10, .50, .86), rp=(.8, -.6, -.2), lh=(.10, .56, -.20), turn=-34, bow=4, H=(.02, -.12, -.05), R=(0, -.06, 0, 0)), land=dict(rh=(.10, .92, .16), rw=(0, -.30, .95), turn=16, bow=10, H=(0, .18, -.03), L=(0, .22, 0, 0), R=(0, 0, 0, 24), lh=(.50, .0, -.50)), through=dict(rh=(.02, .84, .36), rw=(0, -.62, .78), turn=24, bow=2, H=(0, .20, .0)), tail=.84, hold=.28, w=.50, hang=.78, th=.08),
		# (the other hand, from behind her, like something thrown back into the sea)
		dict(wind=dict(lh=(.66, -.40, .20), lp=(1, -.6, .2), rh=(.40, .50, -.20), turn=42, bow=-10, tilt=8, H=(-.02, -.12, .0)), land=dict(lh=(.06, .96, .10), turn=-20, bow=18, tilt=-2, H=(0, .18, -.06), R=(0, .26, 0, 0), L=(0, -.04, 0, 26)), through=dict(lh=(-.22, .82, -.12), turn=-32, bow=22), tail=.84, hold=.26, w=.50, hang=.80, th=.08),
		# (the bell up in both hands, and rung down)
		dict(wind=dict(rh=(.16, .20, .88), rw=(0, .30, .95), rp=(1, 0, 0), lh=(.10, .26, .84), lp=(1, 0, 0), turn=0, tilt=0, bow=-22, H=(0, -.08, .08), L=(0, 0, 0, 20), R=(0, 0, 0, 24)), land=dict(rh=(.06, .92, -.06), rw=(0, -.50, .86), lh=(.30, .84, -.04), bow=30, H=(0, .20, -.16), L=(.02, .30, 0, 0), R=(0, -.04, 0, 34), jaw=(20,)), through=dict(rh=(.06, .78, -.34), lh=(.50, .66, -.30), bow=38), tail=1.05, hold=.40, home=.66, w=.52, hang=.82, th=.08, jolt=4))
	# Blackwater: both hands push, as at a door with a sea behind it
	a.cast('Cast_Q', .25, dict(rh=(.50, -.10, .0), rw=(.1, .1, 1), lh=(.50, -.10, .0), turn=-10, bow=-12, H=(0, -.12, -.06)), dict(rh=(.24, .92, .04), lh=(.20, .94, .04), turn=6, bow=20, H=(0, .24, -.10), L=(0, .34, 0, 0), R=(0, -.04, 0, 34)), dict(bow=25, H=(0, .27, -.13)), tail=.52, hold=.24)
	# Grasp: an open hand low down, and it closes and comes up
	a.cast('Cast_W', .25, dict(lh=(.16, .80, -.50), lp=(1, 0, -.4), rh=(.60, .10, -.50), turn=-22, bow=30, H=(0, .02, -.18)), dict(lh=(.14, .72, .50), turn=-16, bow=-4, H=(0, .06, .03)), dict(lh=(.10, .50, .78), bow=-16, turn=-10, look=(-6, 0, 0)), tail=.56, hold=.26)
	# Ink Cloud: a sleeve drawn all the way round her
	a.cast('Cast_E', .25, dict(lh=(-.60, .46, -.20), lp=(1, .2, -.3), rh=(.40, .30, .10), turn=-52, bow=12, H=(0, -.04, -.10)), dict(lh=(.30, .88, .02), turn=8, bow=8, H=(0, .06, -.04)), dict(lh=(.96, .0, .20), rh=(.70, -.10, .0), turn=56, bow=0), tail=.56, hold=.24)
	# The Kraken Rises: she lifts what cannot be lifted, and lets go of it
	a.acts('Cast_R', 1.20, .50, (.14, dict(rh=(.40, .60, -.60), rw=(.1, .3, .9), lh=(.40, .60, -.64), lp=(1, 0, -.2), rp=(1, 0, -.2), bow=44, H=(0, .04, -.24))), (.38, dict(rh=(.56, .20, .80), lh=(.56, .20, .80), bow=-26, H=(0, -.04, .10), L=(0, 0, 0, 24), R=(0, 0, 0, 28), jaw=(22,))), (.43, dict(bow=-29, rh=(.56, .14, .84), lh=(.56, .14, .84))),
		(.50, dict(rh=(.30, .88, -.10), rw=(0, .5, .86), lh=(.30, .88, -.10), bow=30, H=(0, .18, -.16), L=(.03, .26, 0, 0), R=(.02, -.04, 0, 30))), (.60, dict(rh=(.34, .70, -.52), lh=(.34, .70, -.52), bow=44, H=(0, .18, -.24), jaw=(6,))), (.84, dict(bow=40)), (1.20, HOME), jolt=5)
	# and again: the whole of her from one side over to the other, as the arm goes
	a.acts('Cast_R2', 1.15, .55, (.22, dict(rh=(.60, -.10, .66), rw=(.30, -.10, .95), lh=(-.10, .40, .84), lp=(1, 0, .2), turn=-40, bow=-14, tilt=-10, H=(.04, -.08, .06), jaw=(16,))), (.44, dict(turn=-46, bow=-18)), (.55, dict(rh=(.20, .92, -.10), rw=(-.10, .60, .80), lh=(.50, .76, -.16), turn=10, bow=28, tilt=6, H=(0, .18, -.14), L=(.03, .28, 0, 0), R=(0, -.04, 0, 30))), (.66, dict(rh=(-.10, .80, -.44), lh=(.76, .40, -.40), turn=34, bow=38, H=(0, .18, -.20), jaw=(4,))), (.86, dict(bow=34)), (1.15, HOME), jolt=5)
	return a


# ---- Fusewick: the mortar fires him as much as he fires it
def fusewick(model):
	a = Who(model, .35, heavy=.6, jolt=0)
	hip = dict(rh=(.24, .36, -.30), rw=(.10, -.40, .90), re=(-.10, .95, .36), turn=4, bow=12)
	kicked = dict(rh=(.34, .06, -.16), rw=(.10, -.80, .56), re=(-.10, .60, .80), bow=-20, H=(0, -.30, .20), L=(0, -.30, .22, 0), R=(0, -.34, .16, 30), jaw=(24,))
	a.chain(
		# (from the hip: it throws him back a step, both feet off the ground)
		dict(wind=dict(hip, H=(0, .06, -.20), L=(.02, .10, 0, 0)), land=dict(hip, H=(0, .10, -.18)), through=kicked, tail=.80, hold=.22, w=.40, hang=.80, th=.09, then=((.34, dict(H=(0, -.34, -.24), L=(.04, -.28, 0, 0), R=(.04, -.40, 0, 20), bow=10, jaw=(4,))),), home=.72),
		# (up at the sky: what goes up)
		dict(wind=dict(rh=(.24, .30, -.50), rw=(.10, -.96, .20), re=(-.06, .40, .92), turn=-6, bow=-12, H=(0, -.06, -.26), L=(.06, .08, 0, 0), R=(.06, -.12, 0, 0), look=(-10, 0, 0)), land=dict(H=(0, -.06, -.22)), through=dict(rh=(.26, .22, -.72), H=(0, -.08, -.46), bow=6, look=(-20, 0, 0)), tail=.80, hold=.20, w=.44, hang=.84, th=.07, then=((.32, dict(H=(0, -.02, .02), L=(.06, .08, 0, 12), R=(.06, -.12, 0, 12))),)),
		# (the big one: he digs in, and sits down)
		dict(wind=dict(rh=(.18, .40, -.16), rw=(.10, -.30, .95), re=(-.10, .97, .22), turn=8, bow=24, look=(0, 0, 10), H=(0, .10, -.30), L=(.08, .36, 0, 0), R=(.06, -.20, 0, 30)), land=dict(H=(0, .14, -.28)), through=dict(rh=(.40, -.06, -.06), rw=(.10, -.94, .30), re=(-.10, .34, .92), bow=-36, H=(0, -.44, -.50), L=(.14, .06, .34, -20), R=(.14, .0, .24, -10), look=(6, 0, 0), jaw=(34,)), tail=1.15, hold=.46, w=.46, hang=.86, th=.12, home=.70))
	# Squib: down on a knee, one eye shut
	a.cast('Cast_Q', .35, dict(rh=(.16, .36, -.06), rw=(.10, -.10, 1), re=(-.06, 1, .04), turn=6, bow=20, look=(0, 0, 14), H=(0, .0, -.40), L=(.02, .26, 0, 0), R=(.06, -.24, 0, 50)), dict(H=(0, .0, -.41)), dict(rh=(.20, .18, .02), re=(-.06, .80, .58), bow=0, H=(0, -.08, -.38)), tail=.52, w=.46, hang=.82, hold=.18, jolt=3)
	# Keg Toss: underhand, with everything to the knees, and he watches it go
	a.cast('Cast_W', .25, dict(rh=(.50, .10, -.40), lh=(.30, -.40, -.70), lp=(1, -.4, 0), lfree=(1,), grip=(0,), turn=30, bow=32, H=(0, -.08, -.26)), dict(lh=(.16, .86, .30), turn=-14, bow=-6, H=(0, .10, .06), L=(0, .10, 0, 20), R=(0, 0, 0, 30)), dict(lh=(.20, .50, .86), bow=-18, look=(-6, 0, 0), H=(0, .10, .16), L=(0, .10, .08, 30), R=(0, .0, .12, 40), jaw=(22,)), tail=.58, hold=.22)
	# Rocket Hop: at the ground between his feet
	a.acts('Cast_E', .80, .10, (.10, dict(rh=(.20, .46, -.20), rw=(.10, -.70, -.60), re=(-.06, .50, -.86), bow=24, H=(0, -.02, -.34), L=(.08, .06, 0, 0), R=(.08, -.08, 0, 0))), (.20, dict(rh=(.24, .40, .10), bow=-10, H=(0, -.10, .56), L=(.10, .16, .70, 20), R=(.12, -.10, .60, 40), jaw=(36,))), (.44, dict(rh=(.50, .10, .40), re=(-.2, .6, .7), rw=(.1, -.7, .6), H=(0, -.10, .46), L=(.16, .24, .66, 0), R=(.16, -.24, .56, 50), bow=6)), (.58, dict(H=(0, 0, -.42), bow=30, L=(.08, .06, 0, 0), R=(.08, -.08, 0, 20), jaw=(6,))), (.80, HOME), jolt=0)
	# The Grand Finale: it sits him down in the mud, and then he steers it with all of himself, tongue out
	wide = dict(L=(.16, .22, 0, 0), R=(.16, -.20, 0, 10))
	a.acts('Cast_R', 2.60, .50, (.24, dict(rh=(.20, .34, -.40), rw=(.10, -.40, .90), re=(-.08, .92, .38), bow=34, H=(0, .06, -.44), jaw=(4,), **wide)), (.42, dict(bow=38, H=(0, .08, -.50))), (.50, dict(re=(-.08, .94, .30), H=(0, .10, -.46))), (.60, dict(rh=(.38, .0, -.10), rw=(.10, -.90, .40), re=(-.10, .44, .88), bow=-34, H=(0, -.34, -.24), L=(.18, .0, .10, -14), jaw=(36,))),
		(.90, dict(rh=(.24, .30, -.34), rw=(.10, -.50, .86), re=(-.08, .86, .50), bow=6, H=(0, -.08, -.26), L=(.16, .12, 0, 0), jaw=(16,))), (1.25, dict(tilt=14, turn=16, H=(-.06, -.06, -.26), look=(0, 0, 12))), (1.65, dict(tilt=-14, turn=-14, H=(.06, -.06, -.28), look=(0, 0, -12))), (2.0, dict(tilt=10, turn=10, H=(-.04, -.06, -.24), look=(0, 0, 8))), (2.60, HOME), jolt=0)
	return a


# ---- Torrun: an old man with a stick, and the stick is a mast, and the weather is tied to it
def stormshepherd(model):
	a = Who(model, .40, heavy=1.1, jolt=1)
	a.chain(
		# (the crook tipped forward over his shoulder, as one reaches a lamb)
		dict(wind=dict(rh=(.50, -.04, .34), rw=(.14, -.60, .80), lh=(.16, .70, .0), turn=-36, bow=-10, H=(.02, -.12, -.03), R=(0, -.04, 0, 0)), land=dict(rh=(.10, .88, .20), rw=(-.04, .84, .54), lh=(.56, -.06, -.40), turn=18, bow=18, H=(0, .18, -.08), L=(0, .26, 0, 0), R=(0, 0, 0, 26)), through=dict(rh=(.06, .84, .06), rw=(-.04, .96, .28), bow=24), tail=.80, hold=.24, w=.50, hang=.80),
		# (round, and from the side: the hook of it catches the wind)
		swing('L', 'R', step=.22, tail=.84, hold=.24, wind=dict(rw=(-.80, -.30, .60), lh=(.50, .10, -.40)), land=dict(lh=(.60, -.10, -.30)), through=dict(rh=(.80, .30, .20), rw=(.90, .0, .40), turn=-50, lh=(.30, .60, -.10))),
		# (lifted, and its butt comes down: the sky answers that)
		dict(wind=dict(rh=(.28, .40, .74), rw=(.04, -.10, 1), lh=(.24, .46, .50), lp=(1, 0, .2), turn=-6, bow=-16, H=(0, -.04, .08), L=(0, 0, 0, 20), R=(0, 0, 0, 24), look=(-8, 0, 0)), land=dict(rh=(.20, .66, -.16), rw=(.02, .05, 1), lh=(.76, .20, .50), bow=20, H=(0, .12, -.24), L=(.03, .24, 0, 0), R=(.03, -.06, 0, 30), jaw=(22,)), through=dict(rh=(.20, .66, -.22), lh=(.80, .06, .66), bow=16), tail=1.0, hold=.40, home=.68, w=.50, hang=.82, jolt=6))
	# Forklight: he shows it where: up, and there
	a.acts('Cast_Q', .78, .25, (.14, dict(lh=(.20, .10, .98), lp=(1, 0, .2), rh=(.50, .20, -.30), turn=20, bow=-12, look=(-14, 0, 0))), (.18, dict(bow=-14)), (.25, dict(lh=(.0, .98, .10), turn=-16, bow=18, look=(0, 0, 0), H=(0, .16, -.08), L=(0, .24, 0, 0), R=(0, 0, 0, 26))), (.36, dict(lh=(-.04, .97, .0), bow=22)), (.50, dict(turn=-20)), (.78, HOME), jolt=3)
	# Headwind: the staff crosswise, and he leans on the wind with both arms
	a.cast('Cast_W', .25, dict(rh=(.44, .24, .0), rw=(-.90, .10, .30), lh=(.40, .24, .0), bow=-10, H=(0, -.14, -.05)), dict(rh=(.34, .84, .10), rw=(-.94, .10, .24), lh=(.34, .86, .10), bow=26, H=(0, .26, -.14), L=(0, .40, 0, 0), R=(0, -.10, 0, 40), jaw=(18,)), dict(bow=32, H=(0, .30, -.18)), tail=.55, hold=.28)
	# Skybreak: a rod is set, and he steps off from it
	a.cast('Cast_E', .25, dict(rh=(.30, .50, .70), rw=(0, .10, 1), lh=(.20, .54, .50), bow=-8, H=(0, 0, .05)), dict(rh=(.06, .84, -.12), rw=(0, .02, 1), lh=(.14, .82, .10), bow=34, H=(0, .18, -.24), L=(.03, .30, 0, 0)), dict(rh=(.20, .60, -.10), lh=(.70, .10, .50), bow=-4, H=(0, -.06, -.06), L=(0, .04, 0, 0), look=(-10, 0, 0)), tail=.60, th=.20, hold=.34, jolt=3)
	# Tempest: the crook goes round over his head, and the sky goes with it
	a.acts('Cast_R', 1.35, .50, (.12, dict(rh=(.22, .10, .90), rw=(1, .1, .3), lh=(.60, .30, .10), bow=-12, look=(-10, 0, 0))), (.21, dict(rh=(.14, .24, .92), rw=(0, 1, .3), turn=14)), (.30, dict(rh=(.06, .14, .94), rw=(-1, .1, .3), turn=0)), (.38, dict(rh=(.20, .04, .94), rw=(0, -.9, .5), turn=-14, bow=-18, H=(0, -.04, .07))), (.50, dict(rh=(.24, .56, .10), rw=(.03, .05, 1), lh=(.76, .10, .70), lp=(1, 0, 0), turn=0, bow=8, H=(0, .10, -.18), L=(.05, .22, 0, 0), R=(.04, -.06, 0, 20), jaw=(32,))), (.64, dict(bow=-10, lh=(.70, .0, .84), look=(-16, 0, 0))), (.98, dict(bow=-14, jaw=(24,))), (1.35, HOME), jolt=5)
	return a


# ---- Malcor: he does not exert himself; the other hand stays behind his back
def duskregent(model):
	a = Who(model, .38, heavy=.7, jolt=0)
	back = dict(lh=(-.30, -.36, -.62), lp=(1, -.7, 0), lfree=(.5,))
	a.chain(
		# (a turn of the wrist)
		dict(wind=dict(rh=(.40, .44, .18), rw=(.30, -.50, .80), turn=-16, bow=-4, H=(0, -.03, 0), **back), land=dict(rh=(.14, .92, .08), rw=(-.05, .95, .30), turn=6, bow=3, H=(0, .05, 0)), through=dict(rh=(.06, .90, .04), rw=(-.50, .84, .14), turn=10), tail=.72, hold=.24, w=.44, hang=.84, th=.07),
		# (and back again, as one waves off a servant)
		dict(wind=dict(rh=(-.34, .56, .20), rw=(-.80, .10, .60), turn=22, bow=0, look=(-4, 0, 0), **back), land=dict(rh=(.20, .90, .10), rw=(.10, .95, .25), turn=-4), through=dict(rh=(.64, .62, .20), rw=(.90, .36, .30), turn=-26, bow=-4, look=(-6, 0, -6)), tail=.76, hold=.24, w=.44, hang=.84, th=.08),
		# (a small circle, drawn with care, and through the middle of it)
		dict(wind=dict(rh=(.44, .50, .44), rw=(.30, -.30, .90), turn=-20, bow=-6, lh=(.10, .50, .10), lp=(1, 0, 0), lfree=(1,), H=(0, -.08, .03)), land=dict(rh=(.02, .98, .06), rw=(0, 1, .04), lh=(.60, -.40, .10), turn=24, bow=12, H=(0, .22, -.08), L=(0, .34, 0, 0), R=(0, -.04, 0, 30)), through=dict(bow=14, lh=(.70, -.46, .20)), tail=.96, hold=.40, w=.46, hang=.84, th=.06, home=.70))
	# Splinter: dealt, like a card
	a.cast('Cast_Q', .25, dict(lh=(-.40, .44, .16), lp=(1, .3, 0), lfree=(1,), turn=-22, bow=2), dict(lh=(.20, .94, .10), turn=12, bow=8, H=(0, .10, -.03), L=(0, .14, 0, 0)), dict(lh=(.56, .78, .16), turn=22), tail=.48, hold=.22)
	# Mirror Court: a curtain, drawn aside with both hands
	a.cast('Cast_W', .25, dict(rh=(.02, .60, .20), rw=(0, .10, 1), lh=(.02, .60, .16), lp=(1, 0, 0), rp=(1, 0, 0), bow=6, H=(0, .04, -.03)), dict(rh=(.64, .66, .24), lh=(.64, .66, .24), bow=-4), dict(rh=(.92, .30, .30), rw=(.30, .0, 1), lh=(.92, .30, .30), bow=-12, H=(0, -.05, .03), look=(-6, 0, 0)), tail=.60, hold=.28, th=.10)
	# Enthrall: the hand of one who works a puppet, and then the strings are pulled
	a.cast('Cast_E', .25, dict(lh=(.26, .66, .40), lp=(1, 0, .4), lfree=(.4,), turn=-8, bow=-2), dict(lh=(.10, .94, .24), turn=-18, bow=10, look=(0, 0, 12), H=(0, .08, -.02)), dict(lh=(.10, .56, .46), turn=-6, bow=-6, look=(-4, 0, 16), H=(0, -.04, 0)), th=.24, hold=.38, tail=.66)
	# Eclipse: two halves of a sky, and he puts them together
	a.acts('Cast_R', 1.30, .50, (.24, dict(rh=(.94, .10, .34), rw=(.3, 0, 1), lh=(.94, .10, .34), lp=(1, 0, -.1), rp=(1, 0, -.1), lfree=(1,), bow=-16, H=(0, 0, .05), look=(-10, 0, 0))), (.38, dict(rh=(.84, .0, .60), lh=(.84, .0, .60), bow=-21)), (.50, dict(rh=(.06, .66, .42), rw=(0, .1, 1), lh=(.06, .62, .30), bow=10, H=(0, .06, -.06), look=(6, 0, 0))), (.70, dict(rh=(.06, .60, .06), lh=(.06, .58, -.06), bow=16, H=(0, .06, -.09))), (.96, dict(bow=12)), (1.30, HOME), jolt=2)
	return a


# ---- Skarneth: a creditor; the fingers say how much, the blade says when
def skarneth(model):
	a = Who(model, .40, heavy=1.2, jolt=0)
	a.chain(
		# (one finger, flicked, and the name is struck from a list)
		dict(wind=dict(lh=(.22, .46, .20), lp=(1, -.2, .2), turn=-14, bow=4, tilt=-4, look=(4, 0, 10), H=(0, -.03, -.02)), land=dict(lh=(.10, .94, .08), turn=-22, bow=10, H=(0, .08, -.03)), through=dict(lh=(.34, .86, .18), turn=-10, bow=6), tail=.84, hold=.30, w=.46, hang=.84, th=.06),
		# (the cleaver lifted by its own weight, pointed)
		dict(wind=dict(rh=(.60, .0, .20), rw=(.20, -.60, .80), rfree=(0,), turn=-34, bow=-6, tilt=0, H=(0, -.08, .02), wing=(0, 8, 0)), land=dict(rh=(.10, .92, .04), rw=(-.04, 1, .04), turn=20, bow=14, H=(0, .14, -.06), L=(0, .22, 0, 0), wing=(0, -8, 0)), through=dict(rh=(.04, .86, -.16), rw=(-.10, .96, -.24), bow=18), tail=.92, hold=.32, w=.50, hang=.82, th=.07, jolt=2),
		# (the account is closed: the palm, the shoulder, the wing after it)
		dict(wind=dict(lh=(.56, -.20, .30), lp=(1, -.6, 0), rh=(.50, .20, -.40), rfree=(.35,), turn=44, bow=-10, H=(0, -.14, -.02), wing=(0, 26, 0), wingmid=(0, 18, 0)), land=dict(lh=(-.04, .98, .06), turn=-30, bow=26, H=(0, .26, -.14), R=(0, .36, 0, 0), L=(0, -.06, 0, 30), jaw=(22,), wing=(0, -22, 0), wingmid=(0, -16, 0), wingtip=(0, -12, 0)), through=dict(lh=(-.06, .96, .0), bow=30, turn=-36), tail=1.10, hold=.44, home=.68, w=.52, hang=.84, jolt=3))
	# Cold Clause: the blade drawn up along a line that only he sees
	a.cast('Cast_Q', .25, dict(rh=(.56, -.10, -.66), rw=(.10, .60, -.70), rfree=(0,), turn=-30, bow=22, H=(0, -.04, -.10)), dict(rh=(.14, .90, .0), rw=(.0, 1, .20), turn=14, bow=6, H=(0, .18, -.04), L=(0, .26, 0, 0)), dict(rh=(.06, .50, .84), rw=(.0, .30, .95), bow=-12, turn=18, H=(0, .18, .04)), tail=.58, hold=.24, th=.08, jolt=2)
	# Fair Bargain: a palm held out; and it shuts
	a.cast('Cast_W', .25, dict(lh=(.30, .50, -.50), lp=(1, -.3, -.5), turn=-8, bow=10), dict(lh=(.24, .90, .0), turn=-22, bow=18, look=(6, 0, 16), H=(0, .10, -.06)), dict(lh=(.16, .60, .14), bow=6, look=(0, 0, 20), turn=-14), th=.26, hold=.40, tail=.66)
	# Open Gate: cut, top to bottom, and the edge of it taken in his hand
	a.cast('Cast_E', .25, dict(rh=(.24, .26, .84), rw=(.0, .0, 1), rfree=(0,), bow=-14, H=(0, 0, .05), lh=(.20, .60, .10)), dict(rh=(.14, .90, -.12), rw=(0, .96, -.20), bow=18, H=(0, .12, -.10)), dict(rh=(.30, .66, -.50), rw=(.2, .7, -.7), lh=(.86, .50, .20), lp=(1, 0, 0), turn=26, bow=10), tail=.62, th=.14, hold=.30, jolt=2)
	# Nobody Leaves: all of him opens
	a.acts('Cast_R', 1.45, .50, (.20, dict(rh=(.20, .44, -.40), lh=(.20, .44, -.40), rfree=(0,), rw=(-.4, .6, .5), bow=34, H=(0, .0, -.16), wing=(0, 30, 0), wingmid=(0, 24, 0))), (.34, dict(bow=38, H=(0, 0, -.19))), (.50, dict(rh=(.90, .10, .50), rw=(.60, -.10, .80), lh=(.90, .10, .50), bow=-20, H=(0, .04, .10), look=(4, 0, 0), jaw=(34,), wing=(-10, -36, 0), wingmid=(0, -26, 0), wingtip=(0, -20, 0))), (.66, dict(rh=(.86, .04, .64), lh=(.86, .04, .64), bow=-25)), (1.02, dict(jaw=(20,), bow=-22)), (1.45, HOME), jolt=3)
	return a


heroes = dict(krakenbride=krakenbride, fusewick=fusewick, stormshepherd=stormshepherd, duskregent=duskregent, skarneth=skarneth)
