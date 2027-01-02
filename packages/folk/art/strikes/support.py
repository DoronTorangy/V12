"""The five who stand behind: a potter, a moth, one who fishes, a drum, and a liar"""
from .say import FROM, HOME, TO, Who, other, swing

# ---- Oma: she has swatted grandsons with that paddle
def glazemother(model):
	a = Who(model, .45, heavy=1.1, jolt=3)
	a.chain(
		# (the flat of it, smack)
		dict(wind=dict(rh=(.60, -.02, .50), rw=(.20, -.66, .72), rp=(1, -.4, 0), lh=(.30, .56, -.30), turn=-34, bow=-8, tilt=-6, H=(.04, -.09, .0), L=(0, .0, .08, 0)), land=dict(rh=(.06, .92, .0), rw=(-.20, .94, .28), turn=14, bow=16, H=(0, .14, -.07), L=(0, .22, 0, 0), R=(0, 0, 0, 20)), through=dict(rh=(-.28, .74, -.24), rw=(-.66, .70, -.20), turn=26, bow=18), tail=.82, hold=.24),
		# (and the back of it, before they have turned round)
		dict(wind=dict(rh=(-.36, .52, .10), rw=(-.90, .10, .40), rp=(.8, .2, .2), lh=(.60, .20, -.40), turn=34, bow=4, tilt=5, H=(-.03, -.06, -.02)), land=dict(rh=(.14, .94, .06), rw=(.0, .98, .20), turn=-2, bow=8, H=(0, .12, -.05), R=(0, .18, 0, 0)), through=dict(rh=(.72, .46, .26), rw=(.90, .10, .40), turn=-32, bow=0, tilt=-5), tail=.84, hold=.24),
		# (the plate: its rim, both feet behind it)
		dict(wind=dict(lh=(.40, -.06, .10), lw=(.10, -.30, .95), lp=(1, -.8, 0), rh=(.56, .40, -.40), rw=(.2, .2, .9), turn=40, bow=-8, tilt=0, H=(-.02, -.16, .0), R=(0, -.04, 0, 0)), land=dict(lh=(-.06, .98, .08), lw=(-.05, .30, .95), rh=(.70, -.30, -.10), turn=-32, bow=18, H=(0, .30, -.12), R=(0, .38, 0, 0), L=(0, -.06, 0, 30)), through=dict(lh=(-.08, .96, .14), lw=(-.05, .0, 1), turn=-38, bow=12, H=(0, .32, -.14)), tail=1.05, hold=.38, home=.68, jolt=7))
	# Potsherd: round from her hip, flat, as one skims a stone
	a.cast('Cast_Q', .25, dict(lh=(-.46, .42, -.24), lw=(-.20, .30, .93), lp=(1, .2, -.2), rh=(.60, .0, -.40), turn=-50, bow=18, H=(0, -.08, -.14)), dict(lh=(.24, .94, .02), turn=6, bow=12, H=(0, .18, -.08), L=(0, .26, 0, 0), R=(0, 0, 0, 30)), dict(lh=(.86, .44, .16), turn=40, bow=6), tail=.52, hold=.22, jolt=0)
	# Second Skin: a hand drawn over them, like glaze over a bowl
	a.cast('Cast_W', .25, dict(rh=(.10, .54, .44), rw=(-.6, .2, .76), lh=(.20, .50, -.50), bow=2, turn=10, H=(0, -.02, .03)), dict(rh=(.20, .86, .10), rw=(-.3, .9, .3), turn=-8, bow=12, look=(4, 0, 10), H=(0, .06, -.04)), dict(rh=(.50, .74, -.30), rw=(.2, .9, -.3), turn=-20, bow=18), tail=.62, th=.20, hold=.34, jolt=0)
	# Firewall: the edge of the paddle along the ground, and up it comes
	a.cast('Cast_E', .25, dict(rh=(.70, .10, -.30), rw=(.60, .30, -.70), lh=(.40, .56, -.20), turn=-44, bow=24, H=(.03, -.04, -.20)), dict(rh=(.06, .92, -.30), rw=(-.10, .90, -.40), turn=6, bow=28, H=(0, .14, -.20), L=(.03, .24, 0, 0)), dict(rh=(-.40, .60, .40), rw=(-.50, .30, .80), turn=40, bow=-4, H=(0, .10, .02)), tail=.62, th=.14, hold=.30, jolt=2)
	# Second Firing: the great plate over her head, and she looks up at it as at the door of a kiln
	a.acts('Cast_R', 1.30, .40, (.16, dict(rh=(.30, .50, -.56), rw=(-.3, .6, .7), lh=(.16, .56, -.54), lw=(0, .5, .8), bow=34, H=(0, 0, -.20))), (.40, dict(rh=(.34, .20, .86), rw=(-.4, .0, .9), lh=(.14, .20, .92), lw=(0, -.80, .60), lp=(1, 0, .2), bow=-22, look=(-12, 0, 0), H=(0, .02, .07), L=(0, 0, 0, 22), R=(0, 0, 0, 22), jaw=(18,))), (.56, dict(bow=-27)), (.86, dict(bow=-25, lh=(.20, .14, .92), H=(0, .02, .04))), (1.30, HOME), jolt=2)
	return a


# ---- Sylie: hardly there; the blade goes and she goes along with it
def palewing(model):
	a = Who(model, .40, heavy=.6, jolt=0)
	a.chain(
		swing('UR', 'DL', step=.18, w=.48, hang=.78, tail=.78, hold=.20, th=.075, wind=dict(H=(.02, -.06, .05), L=(0, 0, 0, 20), R=(0, 0, 0, 26)), land=dict(bow=6), through=dict(bow=14, H=(-.03, .18, -.05), R=(0, .06, 0, 46))),
		# (from below, and it lifts her)
		swing('L', 'UR', step=.14, w=.48, hang=.78, tail=.82, hold=.24, th=.085, wind=dict(rh=(-.40, .44, -.24), rw=(-.90, .04, -.20), H=(-.02, -.05, -.12)), land=dict(bow=0, H=(0, .16, .10), L=(0, .14, .05, 40), R=(0, .0, .06, 50)), through=dict(H=(.02, .20, .26), L=(0, .12, .18, 50), R=(.02, -.16, .22, 64), bow=-16)),
		# (once round in the air, and down with her wings after her)
		dict(wind=dict(FROM['UL'], H=(0, -.04, -.12), spin=20), land=dict(rh=(.0, .92, -.10), rw=(0, .92, .30), turn=6, bow=24, spin=-320, H=(0, .22, .02), L=(0, .28, .06, 20), R=(0, -.16, .10, 56)), through=dict(rh=(.20, .70, -.50), rw=(.40, .80, -.40), turn=-16, bow=34, spin=-360, H=(0, .24, -.26), L=(.02, .30, 0, 0), R=(0, -.20, 0, 50)), tail=1.0, hold=.34, w=.38, hang=.56, th=.09, home=.70))
	_faced(a.made[-1])
	# Bone Needle: between two fingers, from beside her ear
	a.cast('Cast_Q', .25, dict(grip=(0,), rh=(.50, .10, -.60), lh=(.34, -.06, .50), lp=(1, -.3, .1), lfree=(.6,), turn=28, bow=-6, H=(0, -.08, .03), L=(0, .06, .06, 0)), dict(lh=(.0, .98, .10), turn=-26, bow=10, H=(0, .18, -.04), R=(0, .24, 0, 0), L=(0, 0, 0, 34)), dict(lh=(-.06, .96, .02), turn=-32), tail=.48, hold=.22)
	# Moonwell: a ring drawn with the tip of it, as one stirs water to see it settle
	a.acts('Cast_W', .80, .25, (.09, dict(rh=(.46, .44, -.10), rw=(.50, .56, -.66), turn=-22, bow=14, H=(0, .0, -.08))), (.17, dict(rh=(.20, .76, -.04), rw=(.10, .80, -.60), turn=0, bow=18)), (.25, dict(rh=(-.16, .66, -.06), rw=(-.40, .66, -.64), turn=20, bow=20, H=(0, .06, -.12))), (.34, dict(rh=(.0, .46, .0), rw=(-.10, .50, -.84), turn=4)), (.46, dict(rh=(.24, .42, .40), rw=(.30, .30, .80), turn=-6, bow=-10, H=(0, 0, .05))), (.80, HOME), jolt=0)
	# The Moth Lantern: what she has in her two hands, she opens, and breathes on
	a.acts('Cast_E', .92, .25, (.13, dict(grip=(0,), rh=(.06, .46, .06), rw=(.9, -.1, .4), lh=(.06, .46, .0), lfree=(1,), rfree=(.4,), lp=(1, -.2, -.3), bow=18, look=(10, 0, 0))), (.25, dict(rh=(.20, .76, .20), lh=(.14, .78, .16), bow=8, look=(0, 0, 0), jaw=(10,), H=(0, .08, .02))), (.44, dict(rh=(.50, .74, .36), lh=(.44, .78, .36), bow=-4, H=(0, .06, .06), L=(0, 0, 0, 24), R=(0, 0, 0, 28))), (.92, HOME), jolt=0)
	# Moonrise: straight up, on her toes, and then a road of it
	a.acts('Cast_R', 1.20, .30, (.12, dict(rh=(.20, .50, -.50), rw=(.2, .5, -.8), bow=24, H=(0, 0, -.18))), (.30, dict(rh=(.10, .16, .96), rw=(0, .0, 1), grip=(0,), lh=(.50, .30, .50), lfree=(1,), bow=-14, look=(-10, 0, 0), H=(0, 0, .22), L=(-.02, .02, .14, 52), R=(-.02, -.06, .10, 58))), (.46, dict(H=(0, 0, .26), L=(-.02, .02, .18, 54), R=(-.02, -.08, .15, 60))), (.70, dict(rh=(.06, .90, .30), rw=(0, .90, .40), lh=(.70, .10, .20), bow=6, look=(0, 0, 0), H=(0, .10, -.04), L=(0, .18, 0, 0), R=(0, -.04, 0, 30))), (.86, dict(rh=(.06, .90, .26))), (1.20, HOME), jolt=0)
	return a


def _faced(clip):
	was = clip.fn
	def fn(t):
		p = was(t)
		if t > clip.hit + .09: p['spin'] = (0,)
		return p
	clip.fn = fn


# ---- Ondrel: every blow is a cast of the line, and the line has something on it
def deepcaller(model):
	a = Who(model, .40, heavy=1.2, jolt=1)
	a.chain(
		# (overhead, the rod bending after his wrists)
		dict(wind=dict(rh=(.34, -.06, .66), rw=(.10, -.90, .30), rp=(1, -.3, 0), lh=(.20, .60, .10), turn=-16, bow=-16, H=(0, -.14, .03), R=(0, -.06, 0, 0)), land=dict(rh=(.14, .90, .30), rw=(-.02, .70, .72), turn=8, bow=14, H=(0, .18, -.07), L=(0, .26, 0, 0), R=(0, 0, 0, 30), lh=(.50, -.10, -.50)), through=dict(rh=(.12, .88, .04), rw=(-.02, .98, .10), bow=22), tail=.82, hold=.28, w=.50, hang=.80, th=.08),
		# (sidearm, low over the water)
		dict(wind=dict(rh=(.66, -.26, -.10), rw=(.70, -.66, .10), lh=(.16, .60, -.20), turn=-50, bow=14, tilt=-8, H=(.04, -.10, -.14)), land=dict(rh=(.24, .92, -.04), rw=(.10, .98, .06), turn=12, bow=14, tilt=4, H=(0, .16, -.14), L=(0, .24, 0, 0), lh=(.60, .0, -.40)), through=dict(rh=(-.42, .76, .10), rw=(-.80, .56, .20), turn=42, bow=10), tail=.84, hold=.26, w=.50, hang=.80, th=.08),
		# (he has it; feet against the boards, and he heaves)
		dict(wind=dict(rh=(.10, .78, -.44), rw=(0, .96, .20), lh=(.06, .84, -.24), lp=(1, -.3, -.3), turn=0, tilt=0, bow=40, H=(0, .10, -.24), L=(.04, .26, 0, 0), R=(.03, -.10, 0, 0)), land=dict(rh=(.14, .56, .40), rw=(0, .10, 1), lh=(.10, .60, .56), bow=-14, H=(0, -.20, -.14), jaw=(24,)), through=dict(rh=(.18, .20, .66), rw=(0, -.60, .80), lh=(.14, .26, .80), bow=-34, H=(0, -.30, -.18), L=(.04, .24, .08, -20)), tail=1.05, hold=.40, home=.68, w=.50, hang=.80, th=.09, jolt=3))
	# Long Line: all of the rod, out; then he leans on it
	a.cast('Cast_Q', .35, dict(rh=(.40, -.30, .66), rw=(.10, -.96, .0), lh=(.10, .84, .20), turn=-36, bow=-22, H=(0, -.20, -.02), R=(0, -.10, 0, 0)), dict(rh=(.06, .96, .24), rw=(-.02, .84, .54), lh=(.60, -.30, -.10), turn=20, bow=26, H=(0, .32, -.16), L=(0, .46, 0, 0), R=(0, -.10, 0, 44)), dict(rh=(.04, .96, .0), rw=(-.02, 1, .0), bow=32),
		then=((.34, dict(rh=(.14, .60, .0), rw=(0, .70, .70), lh=(.10, .62, .16), turn=0, bow=-8, H=(0, -.06, -.18))),), tail=.78, hold=.18, home=.80, jolt=0)
	# Undertow: the butt of the rod in the ground, stirred, and drawn along
	a.acts('Cast_W', .84, .25, (.10, dict(rh=(.46, .44, .20), rw=(.20, -.50, .84), lh=(.60, .50, -.50), lp=(1, 0, -.3), turn=-26, bow=24, H=(0, .04, -.20))), (.18, dict(rh=(.20, .60, .16), rw=(-.10, -.40, .90), lh=(.20, .86, -.50), turn=0)), (.25, dict(lh=(-.14, .80, -.40), turn=22, bow=28, H=(0, .10, -.22), L=(.03, .20, 0, 0))), (.42, dict(lh=(.60, .74, -.10), turn=-20, bow=10, H=(0, .06, -.10))), (.84, HOME), jolt=0)
	# Diving Bell: a hand over them, closed from above
	a.acts('Cast_E', .62, .10, (.08, dict(lh=(.20, .60, .70), lp=(1, 0, .4), bow=-6, H=(0, 0, .04))), (.20, dict(lh=(.14, .86, .10), bow=18, H=(0, .06, -.14), look=(4, 0, 0))), (.32, dict(lh=(.14, .84, -.10), bow=22)), (.62, HOME), jolt=0, mask='upper')
	# Open the Sluice: a wheel as tall as he is, rusted shut; it gives
	a.acts('Cast_R', 1.40, .50, (.14, dict(grip=(0,), rh=(.50, .50, .50), rw=(.2, .2, .96), lh=(.40, .60, -.50), lfree=(1,), turn=-20, tilt=-10, bow=10, H=(.05, 0, -.06))), (.32, dict(rh=(.50, .50, .56), turn=-24, tilt=-14, bow=12, jaw=(14,))), (.50, dict(rh=(.06, .80, -.50), rw=(-.3, .7, .6), lh=(.30, .60, .80), turn=18, tilt=14, bow=18, H=(-.05, .08, -.20), jaw=(28,))), (.66, dict(rh=(.50, .50, .44), rw=(.2, .0, 1), lh=(.50, .60, -.40), turn=-16, tilt=-10, H=(.05, .04, -.10))), (.82, dict(rh=(.10, .80, -.44), rw=(-.3, .7, .6), lh=(.30, .60, .80), turn=18, tilt=14, H=(-.05, .08, -.20))), (1.0, dict(rh=(.84, .10, .10), rw=(.3, 0, 1), lh=(.84, .10, .30), turn=0, tilt=0, bow=-18, H=(0, 0, 0), jaw=(10,))), (1.40, HOME), jolt=3)
	return a


# ---- Ebbe: nothing is struck but on the beat
def drumcaller(model):
	a = Who(model, .35, heavy=.9, jolt=4)
	knees = dict(H=(0, .04, -.16), L=(.06, .08, 0, 0), R=(.05, -.06, 0, 0))
	a.chain(
		# (the left palm on the drum; what it says goes out ahead)
		dict(wind=dict(lh=(.44, .24, .56), lp=(1, -.2, .2), lfree=(1,), rh=(.56, .30, -.30), turn=12, bow=-8, H=(0, -.02, .05), L=(0, 0, .08, 10)), land=dict(lh=(.10, .62, -.44), turn=-8, bow=16, **knees), through=dict(lh=(.30, .76, -.10), bow=8, H=(0, .04, -.08)), tail=.66, hold=.20, w=.46, hang=.82),
		# (the staff's foot, on the other beat)
		dict(wind=dict(rh=(.44, .40, .24), rw=(.06, -.10, 1), lh=(.50, .20, .10), turn=-14, bow=-6, H=(.02, 0, .05), R=(0, .04, .12, 10), L=(0, 0, 0, 0)), land=dict(rh=(.42, .56, -.34), rw=(.0, .10, 1), turn=8, bow=14, **{**knees, 'R': (.05, .12, 0, 0)}), through=dict(rh=(.40, .58, -.10), rw=(0, .30, .95), bow=8, H=(0, .04, -.07)), tail=.68, hold=.20, w=.46, hang=.82),
		# (both, and his heels)
		dict(wind=dict(rh=(.60, .10, .70), rw=(.3, -.1, .95), lh=(.60, .10, .80), turn=0, bow=-22, H=(0, -.04, .14), L=(.02, 0, .10, 30), R=(.02, 0, .10, 34), jaw=(22,)), land=dict(rh=(.30, .66, -.36), rw=(.0, .2, 1), lh=(.14, .66, -.50), bow=28, H=(0, .08, -.28), L=(.10, .10, 0, 0), R=(.10, -.06, 0, 0), jaw=(30,)), through=dict(rh=(.74, .40, .10), rw=(.3, .1, 1), lh=(.80, .40, .10), bow=6, H=(0, .06, -.16), jaw=(12,)), tail=.96, hold=.30, w=.48, hang=.82, th=.14, home=.68, jolt=9))
	# Thunderskin: the sound of it pushed at them with both arms
	a.cast('Cast_Q', .25, dict(rh=(.84, .0, .20), rw=(.4, 0, .9), lh=(.84, .0, .20), lfree=(1,), bow=-14, H=(0, -.10, .03)), dict(rh=(.16, .90, .0), rw=(0, .2, 1), lh=(.06, .92, .0), bow=22, H=(0, .20, -.16), L=(.03, .32, 0, 0), R=(.02, -.06, 0, 30), jaw=(28,)), dict(bow=26, H=(0, .22, -.19)), tail=.52, hold=.24, jolt=6)
	# Quickbeat: one, two, three, and the knees with it
	a.acts('Cast_W', .98, .25, (.04, dict(lh=(.40, .36, .20), lfree=(1,))), (.11, dict(lh=(.12, .62, -.44), bow=10, H=(0, .02, -.12))), (.18, dict(lh=(.44, .34, .40), bow=-4, H=(0, 0, .04))), (.25, dict(lh=(.12, .62, -.44), bow=12, H=(0, .02, -.14))), (.35, dict(lh=(.44, .34, .50), bow=-6, H=(0, 0, .05), rh=(.50, .40, .10))), (.46, dict(lh=(.12, .62, -.44), rh=(.50, .50, -.40), bow=16, H=(0, .02, -.18), jaw=(20,))), (.62, dict(lh=(.60, .40, .30), bow=0, H=(0, 0, -.02))), (.98, HOME), jolt=0)
	# Names Spoken: a hand on his heart, and the hand held out
	a.cast('Cast_E', .25, dict(lh=(-.30, .34, -.16), lp=(1, .1, -.5), lfree=(.7,), bow=20, look=(16, 0, 0), H=(0, 0, -.05)), dict(lh=(.16, .88, .10), bow=4, look=(0, 0, 0), H=(0, .08, -.02), L=(0, .12, 0, 0), jaw=(14,)), dict(lh=(.30, .84, .24), bow=-4), tail=.64, th=.16, hold=.34, jolt=0)
	# The Rest: one beat; and then everybody hears that there is not another
	a.acts('Cast_R', 1.45, .30, (.18, dict(rh=(.60, .10, .76), rw=(.3, -.1, .95), lh=(.60, .10, .84), lfree=(1,), bow=-24, H=(0, -.02, .12), L=(.02, 0, 0, 26), R=(.02, 0, 0, 30))), (.30, dict(rh=(.34, .66, -.40), rw=(0, .1, 1), lh=(.12, .64, -.50), bow=34, H=(0, .06, -.32), L=(.10, .10, 0, 0), R=(.10, -.06, 0, 0), jaw=(34,))), (.50, dict(rh=(.96, .10, .16), rw=(.2, 0, 1), lh=(.96, .10, .16), bow=-10, H=(0, .02, -.14), jaw=(4,), look=(-4, 0, 0))), (1.05, dict(rh=(.96, .08, .18), lh=(.96, .08, .18), bow=-12)), (1.45, HOME), jolt=10)
	return a


# ---- Whist: it does not strike; it makes a small movement, and somebody is hurt
def fan(k, late=0.0):
	out = {}
	for i in range(3):
		for side, x in (('.l', 1), ('.r', -1)): out['fan%d%s' % (i + 1, side)] = (10 * k, 0, x * (12 * k + 5 * i * k)); out['fantip%d%s' % (i + 1, side)] = (26 * k, 0, x * 5 * late)
	return out
def liarmouth(model):
	a = Who(model, .35, heavy=1.2, jolt=0)
	one = dict(wind=dict(rh=(.30, .40, .40), rp=(1, -.3, .2), lh=(.50, .30, -.50), turn=-14, bow=-4, tilt=-6, look=(0, 0, 14), H=(.03, -.07, .03), **fan(-.5)), land=dict(rh=(.06, .96, .0), turn=12, bow=10, tilt=2, H=(0, .12, -.02), jaw=(10,), **fan(.5)), through=dict(rh=(.20, .88, .30), turn=8, bow=4, look=(0, 0, 20), **fan(.3)), tail=.76, hold=.24, w=.46, hang=.80, th=.10)
	two = {k: other(v) if isinstance(v, dict) else v for k, v in one.items()}
	a.chain(one,
		# (the other hand, from below, and it pulls)
		{**two, 'wind': {**two['wind'], 'lh': (.50, .30, -.66), 'bow': 10}, 'land': {**two['land'], 'lh': (-.06, .96, -.10)}, 'through': dict(lh=(.10, .50, .30), turn=-20, bow=-8, H=(0, .0, .05), **fan(-.2))},
		# (its two hands at its mouth, as one calls over water; and there is a second mouth)
		dict(wind=dict(rh=(.10, .44, .30), lh=(.10, .44, .30), rp=(1, 0, 0), lp=(1, 0, 0), turn=0, tilt=0, bow=-18, look=(0, 0, 0), H=(0, -.14, .06), jaw=(2,), **fan(-1.0)), land=dict(rh=(.34, .60, .34), lh=(.34, .60, .34), bow=24, H=(0, .22, -.06), jaw=(40,), **fan(1.2)), through=dict(rh=(.56, .56, .30), lh=(.56, .56, .30), bow=30, H=(0, .25, -.08), **fan(1.4)), tail=1.0, hold=.38, home=.68, w=.50, hang=.82, th=.08))
	# Hush: a finger where its lips are; then the quiet is pushed over to you
	a.acts('Cast_Q', .76, .25, (.13, dict(rh=(-.16, .44, .36), rp=(1, .1, -.4), lh=(.60, .10, -.50), bow=6, look=(4, 0, 10), jaw=(0,), **fan(-.4))), (.18, dict(bow=4)), (.25, dict(rh=(.06, .96, .10), bow=14, look=(0, 0, 0), H=(0, .14, -.03), **fan(.6))), (.38, dict(rh=(.06, .94, .02), bow=16)), (.76, HOME), jolt=0)
	# Whisper: come here; nearer; and it is at their ear
	a.acts('Cast_W', .95, .35, (.12, dict(lh=(.16, .84, .10), lp=(1, -.3, -.2), turn=-10, bow=4, look=(0, 0, 14), **fan(.2))), (.22, dict(lh=(.10, .50, .34), turn=4, bow=0)), (.35, dict(lh=(.04, .44, .44), rh=(.10, .80, -.06), turn=14, bow=24, tilt=10, look=(0, 0, 24), H=(-.03, .20, -.06), jaw=(14,), **fan(.9))), (.46, dict(jaw=(4,))), (.56, dict(jaw=(14,))), (.66, dict(jaw=(4,), bow=20)), (.95, HOME), jolt=0)
	# Borrowed Face: a hand drawn down over its own
	a.acts('Cast_E', .70, .10, (.10, dict(rh=(-.14, .40, .58), rp=(1, .1, .1), lh=(.60, .10, -.60), bow=14, look=(14, 0, 0), **fan(-.8))), (.28, dict(rh=(-.10, .44, .10), bow=10, look=(18, 0, 8))), (.40, dict(rh=(.50, .50, -.10), bow=-12, look=(-8, 0, -14), **fan(.9))), (.70, HOME), jolt=0, mask='upper')
	# What You Really Are: it takes hold of nothing with both hands, and tears it from top to bottom
	a.acts('Cast_R', 1.30, .40, (.18, dict(rh=(.02, .50, .50), lh=(.02, .50, .50), rp=(1, 0, .2), lp=(1, 0, .2), bow=22, H=(0, .04, -.08), look=(8, 0, 0), **fan(-1.1))), (.32, dict(rh=(.0, .48, .54), lh=(.0, .48, .54), bow=26)), (.40, dict(rh=(.92, .26, .30), lh=(.92, .26, .30), bow=-20, H=(0, .02, .14), look=(-8, 0, 0), jaw=(40,), **fan(1.5))), (.58, dict(rh=(.94, .06, .10), lh=(.94, .06, .10), bow=-26, **fan(1.9))), (.90, dict(jaw=(28,), look=(-8, 8, 12), **fan(1.5))), (1.30, HOME), jolt=3)
	return a


heroes = dict(glazemother=glazemother, palewing=palewing, deepcaller=deepcaller, drumcaller=drumcaller, liarmouth=liarmouth)
