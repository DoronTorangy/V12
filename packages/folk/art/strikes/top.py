"""The five who stand alone: an anchor, a king's sword, a pike, a jar with its lid, and a blade with two ends"""
from .say import FROM, HOME, TO, Who, other, swing

# ---- Orsen: he does not swing the anchor, he lets it go and follows it
def tidesworn(model):
	a = Who(model, .45, heavy=1.6, jolt=5)
	a.chain(
		# (dragged round low from behind him; he leans out against it)
		swing('DR', 'L', step=.26, w=.56, hang=.84, tail=.92, hold=.30, wind=dict(H=(.03, -.14, -.08), R=(.02, -.10, 0, 0)), land=dict(rh=(.02, .92, -.22), rw=(.05, 1, -.10), tilt=10), through=dict(rh=(-.50, .58, .14), tilt=13, H=(-.06, .10, -.12), R=(.03, .06, 0, 30))),
		# (it goes on round and over, and comes down on the other side)
		swing('UL', 'DR', step=.30, w=.52, hang=.80, tail=.95, hold=.32, wind=dict(H=(-.03, -.06, .03), L=(0, .04, 0, 0), R=(0, .10, 0, 8)), through=dict(H=(.05, .22, -.20), tilt=-12, L=(.02, .30, 0, 0))),
		# (over his head with all of him, off his heels, and into the ground)
		swing('U', 'D', step=.44, w=.52, hang=.84, tail=1.05, hold=.44, home=.66, jolt=9, wind=dict(rh=(.10, -.02, .84), rw=(.02, -.96, .10), bow=-34, H=(0, -.12, .08), L=(0, -.06, 0, 18), R=(0, -.06, 0, 26), jaw=(16,)),
			land=dict(bow=40, H=(0, .32, -.26), L=(.02, .46, 0, 0), R=(.02, -.06, 0, 40), jaw=(24,)), through=dict(rh=(-.02, .80, -.52), rw=(0, .98, -.06), bow=54, H=(0, .32, -.34), jaw=(4,))))
	# Breaker: thrown down ahead of him, and his hands come away from it
	a.cast('Cast_Q', .40, dict(rh=(.12, .0, .86), rw=(.02, -.90, .30), rp=(1, .2, 0), lp=(1, .3, 0), bow=-32, turn=-20, H=(0, -.14, .06), L=(0, .10, .22, 0), R=(0, -.06, 0, 10), jaw=(20,)),
		dict(rh=(.0, .94, -.20), rw=(0, .96, -.10), bow=42, turn=8, H=(0, .34, -.20), L=(.02, .50, 0, 0), R=(.02, -.06, 0, 40)), dict(rh=(.0, .90, -.50), rw=(0, 1, -.06), bow=54, H=(0, .34, -.32), jaw=(6,)), tail=.60, hold=.30, jolt=10)
	# Hawser: once round over his head, and the rope goes out after his arm; he braces for the weight on it
	a.acts('Cast_W', .95, .25, (.09, dict(rh=(.40, -.20, .70), rw=(.90, -.30, .30), grip=(0,), lh=(.40, .60, .10), turn=-46, bow=-10, H=(0, -.08, 0))), (.17, dict(rh=(.0, .10, .95), rw=(-.60, -.60, .60), turn=-20)),
		(.25, dict(rh=(.02, .96, .14), rw=(0, 1, .05), turn=40, bow=18, lh=(.60, -.30, -.10), H=(0, .24, -.12), L=(0, .34, 0, 0), R=(0, -.06, 0, 34))), (.33, dict(rh=(-.06, .90, .02), turn=46)),
		(.52, dict(rh=(.24, .46, -.18), rw=(.1, .9, .3), lh=(-.06, .62, -.14), lfree=(.2,), turn=-16, bow=-8, H=(0, -.12, -.20), R=(.04, -.16, 0, 0))), (.66, dict(H=(0, -.15, -.22), bow=-11)), (.95, HOME))
	# Stand Fast: the anchor set on its end before him, his chest open
	a.acts('Cast_E', .90, .25, (.10, dict(rh=(.16, .46, .22), rw=(0, .05, 1), grip=(0,), lh=(.40, .30, .0), lfree=(1,), bow=-10, H=(0, 0, .04))), (.25, dict(rh=(.34, .62, -.34), rw=(.02, .02, 1), lh=(.66, -.10, .36), lp=(1, -.4, -.6), bow=-20, look=(-8, 0, 0), H=(0, .02, -.12), L=(.10, .04, 0, 0), R=(.10, -.04, 0, 0), jaw=(34,))),
		(.40, dict(bow=-26, lh=(.72, -.16, .42))), (.62, dict(bow=-24, jaw=(28,))), (.90, HOME), jolt=6)
	# Highwater: from behind him, low, and up: as if the sea were lying on the flukes
	a.acts('Cast_R', 1.30, .50, (.22, dict(FROM['DR'], H=(.04, -.20, -.22), L=(0, .06, 0, 0), R=(.04, -.14, 0, 0), bow=30, turn=-70)), (.38, dict(rh=(.48, -.26, -.60), turn=-76, bow=33)),
		(.50, dict(rh=(.05, .92, .20), rw=(0, .70, .70), rp=(1, 0, 0), lp=(1, 0, -.2), turn=6, bow=4, H=(0, .26, -.04), L=(0, .40, 0, 0), R=(0, .02, 0, 30), jaw=(32,))),
		(.60, dict(rh=(.02, .44, .90), rw=(0, .20, 1), turn=14, bow=-24, H=(0, .24, .08), R=(0, .06, 0, 40))), (.90, dict(rh=(.02, .36, .92), bow=-28, jaw=(26,))), (1.10, dict(H=(0, .12, 0))), (1.30, HOME), jolt=4)
	return a


# ---- Aldrec: no more of him moves than thirty years of drill have left; the other hand lies behind his back
BEHIND = dict(lh=(-.34, -.34, -.62), lp=(1, -.7, 0), lfree=(.6,))
def aldrec(model):
	a = Who(model, .50, heavy=1.2, jolt=2)
	a.chain(
		swing('R', 'L', step=.20, w=.44, hang=.86, tail=1.0, hold=.36, wind=dict(rh=(.80, -.20, .04), rw=(.80, -.58, .05), rfree=(0,), turn=-40, **BEHIND), land=dict(rw=(.1, 1, 0), bow=3), through=dict(rh=(-.48, .64, .0), rw=(-.92, .30, .02), bow=4, tilt=0)),
		swing('L', 'UR', step=.24, w=.46, hang=.86, tail=1.0, hold=.36, wind=dict(rh=(-.52, .50, .20), rw=(-.80, -.50, .10), rfree=(0,), turn=40, **BEHIND), land=dict(bow=2), through=dict(rh=(.74, .36, .46), rw=(.66, .20, .76), turn=-30, bow=-4, tilt=0)),
		# (the headsman: both hands, straight up, a breath, straight down)
		swing('U', 'D', step=.40, w=.46, hang=.88, tail=1.15, hold=.50, home=.66, jolt=6, wind=dict(rh=(.08, .20, .92), rw=(0, -.30, 1), rfree=(0,), grip=(1,), at=(0, -.20), turn=-4, bow=-14, H=(0, -.02, .05)), land=dict(grip=(1,), bow=30, H=(0, .28, -.20), L=(0, .42, 0, 0)), through=dict(rh=(.0, .80, -.46), rw=(0, 1, .02), bow=42, H=(0, .28, -.28))))
	# Keelcut: as wide as his arm and the sword are long, one foot going round with it
	a.cast('Cast_Q', .70, dict(FROM['DR'], rh=(.66, -.44, -.30), rw=(.62, -.78, -.10), rfree=(0,), lh=(.10, .70, -.20), turn=-74, bow=12, H=(.04, -.16, -.14), R=(.04, -.12, 0, 0)), dict(rh=(.10, .96, -.16), rw=(.2, 1, 0), lh=(.60, -.10, -.20), turn=10, bow=18, H=(0, .18, -.20), L=(.06, .22, 0, 0)),
		dict(rh=(-.56, .60, .04), rw=(-.90, .20, .10), lh=(.70, -.44, -.10), turn=74, bow=14, H=(-.04, .18, -.20), R=(.08, .18, 0, 20)), tail=.72, w=.52, hang=.86, th=.08, hold=.34, jolt=3)
	# Drowned Lung: an open hand, and then it closes upward
	a.cast('Cast_W', .40, dict(lh=(.10, .70, -.56), lp=(1, 0, -.4), lfree=(1,), turn=-14, bow=14), dict(lh=(.20, .86, .36), lp=(1, 0, .2), turn=-22, bow=-8, H=(0, .06, .02), jaw=(18,)), dict(lh=(.24, .74, .62), bow=-12, jaw=(22,)), tail=.55, hold=.30)
	# King's Word: the sword up before his face, as to a guard that is still there
	a.cast('Cast_E', .30, dict(rh=(.06, .40, .0), rw=(0, .06, 1), rfree=(0,), lh=(.44, .0, -.80), bow=4), dict(rh=(.24, .30, .92), rw=(.02, .05, 1), lh=(.70, .30, -.20), lp=(1, -.4, -.3), turn=-12, bow=-12, look=(-4, 0, 0), L=(0, .16, 0, 0), H=(0, .06, .03), jaw=(22,)), dict(rh=(.26, .24, .96), bow=-15), tail=.60, hold=.32)
	# On Your Knees: the point set down before him, both hands on it, and he looks along them
	a.cast('Cast_R', .60, dict(rh=(.06, .44, .66), rw=(0, .10, -1), rp=(1, 0, .2), rfree=(0,), lh=(.04, .42, .74), lp=(1, 0, .2), bow=-14, H=(0, 0, .05)), dict(rh=(.02, .70, .0), rw=(0, .60, -.80), lh=(.02, .68, .10), bow=26, look=(-6, 0, 0), H=(0, .08, -.24), L=(.02, .20, 0, 0), R=(.02, -.10, 0, 34), jaw=(20,)),
		dict(rh=(.02, .70, -.10), lh=(.02, .68, .0), bow=32, H=(0, .08, -.28), jaw=(4,)), tail=.95, w=.5, hang=.84, hold=.60, home=.78, jolt=6)
	return a


# ---- Maren: the point never leaves whoever she looks at
def reefpiker(model):
	a = Who(model, .40, jolt=2)
	back = dict(rh=(.42, -.26, -.44), rw=(-.34, .92, .14), at=(0, .50), turn=-16, H=(0, -.15, -.06), L=(0, -.05, 0, 0))
	out = dict(rh=(.08, .70, -.12), rw=(-.16, .90, .42), at=(0, .16), turn=22, bow=18, H=(0, .30, -.16), L=(.01, .24, 0, 0), R=(0, -.05, 0, 30))
	a.chain(
		dict(wind=back, land=out, through=dict(rh=(.07, .72, -.14), H=(0, .33, -.18)), tail=.72, hold=.16, w=.55, hang=.82),
		# (drawn back over her shoulder, and down past the shield)
		dict(wind=dict(rh=(.46, -.16, .40), rw=(-.22, .96, -.06), rp=(1, -.4, .3), lp=(.6, -.2, -1), at=(0, .50), turn=-26, bow=-10, H=(0, -.12, .03), L=(0, -.02, 0, 0)), land=dict(rh=(.06, .74, .26), rw=(-.10, .96, -.30), at=(0, .18), turn=26, bow=24, H=(0, .24, -.06), L=(.01, .26, 0, 0), R=(0, -.02, 0, 34)), through=dict(rh=(.05, .74, .16), bow=29), tail=.76, hold=.18),
		# (one hand, all of the shaft, all of her behind it)
		dict(wind=dict(rh=(.40, -.44, -.30), rw=(-.28, .95, .12), at=(0, .46), lh=(.10, .80, .0), turn=-44, bow=4, H=(0, -.24, -.14), L=(0, -.02, 0, 0), R=(0, -.06, 0, 0)), land=dict(rh=(-.04, 1.0, .06), rw=(-.02, 1, .03), grip=(0,), lh=(.70, -.50, .10), lfree=(1,), turn=46, bow=26, H=(0, .44, -.30), L=(.02, .52, 0, 0), R=(.02, -.18, 0, 44)), through=dict(rh=(-.05, 1.0, .0), H=(0, .47, -.33), bow=28), tail=.98, hold=.30, w=.52, hang=.84, jolt=4))
	a.cast('Cast_Q', .30, dict(back, rh=(.42, -.44, -.36), turn=-40, H=(0, -.26, -.16), R=(0, -.08, 0, 0)), dict(out, rh=(.02, .92, -.04), rw=(-.06, 1, .10), at=(0, -.10), turn=40, bow=28, H=(0, .50, -.34), L=(.02, .60, 0, 0), R=(.02, -.18, 0, 46)), dict(rh=(.02, .94, -.06), H=(0, .54, -.36)), tail=.62, hold=.28, jolt=4)
	# Dead Reef: the pike upright before her, and she draws in behind it
	a.acts('Cast_W', .85, .12, (.12, dict(rh=(.10, .44, -.20), rw=(0, -.42, 1), at=(0, .34), bow=26, turn=14, H=(0, -.04, -.30), L=(.04, .0, 0, 0), look=(14, 0, 0))), (.34, dict(bow=31, H=(0, -.04, -.35))), (.52, dict(rh=(.14, .52, -.16), rw=(0, .15, 1), bow=-12, H=(0, 0, .02), look=(-4, 0, 0))), (.85, HOME), jolt=3)
	# Vault: the pike into the ground ahead, and all of her goes up and round it
	a.acts('Cast_E', .78, .10, (.10, dict(rh=(.10, .90, -.30), rw=(0, .55, -.84), at=(0, .30), turn=10, bow=22, H=(0, .16, -.20), L=(0, .20, 0, 0))), (.24, dict(rh=(.14, .70, -.50), rw=(0, .10, -1), bow=30, tilt=22, turn=34, H=(.14, .0, .46), L=(.16, .30, .86, 20), R=(.10, .0, .80, 40), flip=12)),
		(.36, dict(rh=(.34, .10, -.70), rw=(.10, -.50, -.80), bow=6, tilt=10, H=(.06, .06, .40), L=(.06, .44, .60, 0), R=(.06, -.10, .66, 50), flip=0)), (.48, dict(rh=(.44, .10, -.40), rw=(-.2, .9, .2), at=(0, .46), turn=-10, bow=24, tilt=0, H=(0, .06, -.34), L=(.04, .14, 0, 0), R=(.04, -.12, 0, 24))), (.78, HOME), jolt=0)
	# The Gap at Saltmarsh: a line in the mud with the point, right across, and she is behind it
	a.cast('Cast_R', .40, dict(rh=(.30, .20, -.44), rw=(.78, .50, -.50), at=(0, .30), turn=-44, bow=18, H=(0, -.04, -.14)), dict(rh=(.10, .56, -.40), rw=(-.30, .88, -.50), turn=28, bow=30, H=(0, .14, -.22), L=(.04, .20, 0, 0)), dict(rh=(.06, .50, -.40), rw=(-.90, .40, -.40), turn=58, bow=28, H=(0, .14, -.24)), then=((.36, dict(rh=(.36, .04, -.52), rw=(-.30, .92, .20), at=(0, .46), turn=0, bow=10, H=(0, .0, -.20), R=(.02, -.08, 0, 0), jaw=(24,))),), tail=.74, th=.08, jolt=2)
	return a


# ---- Corm: short legs under a great weight; what he does, his belly does
def glazewarden(model):
	a = Who(model, .45, heavy=1.5, jolt=5)
	a.chain(
		# (the pestle, as into a mortar)
		dict(wind=dict(rh=(.56, .20, .70), rw=(.10, -.40, .90), rp=(1, 0, 0), lh=(.40, .60, -.40), turn=-22, bow=-14, tilt=-9, H=(.05, -.10, .02), L=(0, .02, .16, 0)), land=dict(rh=(.14, .92, -.22), rw=(-.10, .96, -.20), turn=18, bow=24, tilt=8, H=(0, .16, -.14), L=(.02, .24, 0, 0), R=(0, 0, 0, 20)), through=dict(rh=(.10, .82, -.46), rw=(-.10, .92, -.40), bow=32, H=(0, .17, -.20)), tail=.86, hold=.26),
		# (the door, edge on, with his belly after it)
		dict(wind=dict(lh=(.34, .10, -.20), lw=(.30, .0, 1), lp=(1, -1, 0), rh=(.66, .50, -.30), turn=34, bow=4, tilt=6, H=(-.05, -.14, -.05), R=(0, .02, .14, 0)), land=dict(lh=(-.14, .98, .06), lw=(-.10, .10, 1), rh=(.74, -.20, -.30), turn=-36, bow=12, tilt=-8, H=(.03, .30, -.08), R=(.02, .36, 0, 0), L=(0, -.06, 0, 24)), through=dict(lh=(-.20, .96, .12), turn=-44, bow=8, H=(.03, .34, -.12)), tail=.86, hold=.26),
		# (up on his toes, both arms, and down with the whole jar)
		dict(wind=dict(rh=(.60, .10, .80), rw=(.10, -.10, 1), lh=(.50, .10, .78), lw=(0, .0, 1), rp=(1, 0, 0), lp=(1, 0, 0), turn=0, bow=-26, H=(0, -.08, .16), L=(0, .0, .12, 30), R=(0, .02, .10, 34), jaw=(20,)), land=dict(rh=(.20, .90, -.30), rw=(0, .96, -.20), lh=(.20, .92, -.06), lw=(0, .96, .10), bow=36, H=(0, .28, -.22), L=(.06, .32, 0, 0), R=(.06, .24, 0, 0)), through=dict(rh=(.20, .78, -.50), lh=(.20, .88, -.18), bow=46, H=(0, .28, -.32)), tail=1.05, hold=.40, home=.66, jolt=11))
	# Lid: the kiln door over his head in both hands, and flat on the ground
	a.cast('Cast_Q', .35, dict(lh=(.10, .20, .88), lw=(0, -.70, .70), rh=(.20, .16, .86), rw=(.1, -.6, .8), bow=-26, tilt=6, H=(0, -.12, .06), L=(0, .0, 0, 18), R=(0, .0, 0, 18)), dict(lh=(.0, .96, -.06), lw=(0, 1, .10), rh=(.40, .76, -.20), rw=(-.2, .9, -.2), bow=44, tilt=0, H=(0, .30, -.24), L=(.06, .36, 0, 0), R=(.06, .20, 0, 0)), dict(lh=(.0, .94, -.22), lw=(0, 1, .10), bow=54, H=(0, .30, -.34)), tail=.60, hold=.30, jolt=12)
	# Glazeguard: three knocks on his own door, from behind it
	a.acts('Cast_W', .80, .12, (.06, dict(lh=(-.10, .70, -.10), lw=(0, .05, 1), rh=(.66, .50, .0), rw=(-.3, .3, .9), bow=8, H=(0, -.02, -.10))), (.12, dict(rh=(.16, .86, -.04), rw=(-.80, .30, .50), bow=14)), (.20, dict(rh=(.50, .60, .06), rw=(-.4, .3, .9))), (.27, dict(rh=(.16, .86, -.04), rw=(-.80, .30, .50), bow=16, H=(0, -.02, -.16))), (.36, dict(rh=(.52, .56, .0), rw=(-.3, .4, .9))), (.50, dict(bow=20, H=(0, -.02, -.20))), (.80, HOME), jolt=4)
	# Roll: he draws his head in and tips over
	a.acts('Cast_E', 1.10, .30, (.16, dict(rh=(.30, .30, .0), lh=(.20, .40, .10), rw=(0, .2, 1), lw=(0, .2, 1), bow=-16, H=(0, -.14, -.16), R=(0, -.06, 0, 0))), (.30, dict(rh=(.10, .60, -.10), lh=(.0, .60, .0), bow=40, H=(0, .10, .02), L=(0, .0, .10, 20), R=(0, .0, .12, 40), look=(30, 0, 0), flip=40)), (.52, dict(H=(0, .10, .10), L=(0, .10, .30, 0), R=(0, .10, .30, 0), flip=250)), (.64, dict(flip=360, bow=34, H=(0, .06, -.20), L=(.06, .10, 0, 0), R=(.06, .0, 0, 0))), (.78, dict(bow=10, look=(0, 0, 0))), (1.10, dict(HOME_TURNED)), jolt=0)
	# Taken In: he opens, and he closes
	a.cast('Cast_R', .20, dict(rh=(.96, .20, .20), rw=(.50, .30, .80), lh=(.96, .20, .20), lw=(.3, .2, .9), bow=-22, H=(0, -.06, .04), jaw=(30,), look=(-8, 0, 0)), dict(rh=(-.06, .76, -.10), rw=(-.50, .30, .80), lh=(-.20, .84, -.04), lw=(0, .1, 1), bow=30, H=(0, .20, -.14), L=(.06, .24, 0, 0), R=(.06, .10, 0, 0), jaw=(4,)), dict(bow=38, H=(0, .18, -.22)), tail=.70, hold=.36, jolt=7)
	return a
# (head over heels is where it began)
HOME_TURNED = dict(rh=(.62, .42, -.50), lh=(.22, .74, -.36), rw=(.12, .60, .80), lw=(.04, .05, 1), bow=0, H=(0, 0, 0), L=(0, 0, 0, 0), R=(0, 0, 0, 0), look=(0, 0, 0))


# ---- Liss: nothing of hers stops; each cut is the beginning of a turn
def veildancer(model):
	a = Who(model, .35, heavy=.8, jolt=0)
	a.chain(
		swing('UR', 'DL', step=.26, w=.48, hang=.74, tail=.70, hold=.15, wind=dict(rw=(.70, -.50, .50), L=(0, .06, .10, 0), H=(.03, -.06, .04)), through=dict(H=(-.06, .20, -.10), tilt=16, R=(-.04, .16, 0, 34))),
		# (the other blade of it, from below, as she comes round)
		swing('DL', 'UR', step=.16, w=.46, hang=.74, tail=.74, hold=.16, wind=dict(rw=(-.40, .50, -.76), H=(-.03, -.06, -.14)), land=dict(rh=(.06, .84, .0), rw=(.50, -.70, .50), H=(0, .18, .0)), through=dict(rh=(.50, .34, .66), rw=(.80, -.50, .30), turn=-44, H=(.04, .18, .10), L=(0, .18, 0, 34), R=(0, .10, .10, 40), tilt=14)),
		# (all the way round on one foot, the haft at the length of her arm)
		dict(wind=dict(FROM['R'], turn=-66, spin=-30, H=(0, -.04, -.14), R=(0, .06, 0, 0)), land=dict(rh=(.20, .92, .0), rw=(.50, .86, .04), grip=(0,), lh=(.86, -.20, .30), lfree=(1,), turn=-6, bow=8, spin=300, H=(0, .16, .02), L=(0, .18, 0, 30), R=(.10, -.10, .34, 50)), through=dict(rh=(-.20, .84, -.04), rw=(-.70, .70, .0), turn=30, spin=372, tilt=12, H=(0, .18, -.16), R=(.10, .24, 0, 0)), tail=.92, hold=.26, w=.40, hang=.56, th=.09, then=((.42, dict(spin=360)),)))
	_round(a.made[-1])
	# Through: low, the haft trailing, and the cut is behind her when it is seen
	a.acts('Cast_Q', .58, .10, (.10, dict(rh=(.02, .90, -.10), rw=(-.30, .95, .0), turn=20, bow=34, H=(0, .36, -.34), L=(.02, .56, 0, 0), R=(.02, -.24, 0, 54), look=(-8, 0, 0))), (.20, dict(rh=(.78, -.10, -.10), rw=(.80, -.60, .10), grip=(0,), lh=(.50, .70, .10), turn=-50, H=(0, .38, -.36))), (.32, dict(rh=(.80, -.34, .06), rw=(.60, -.80, .10), bow=24)), (.58, HOME), jolt=0)
	# Drawn Veil: an arm across her face, and the haft goes round behind it
	a.acts('Cast_W', .62, .10, (.10, dict(rh=(.60, .10, .40), rw=(.70, .20, .70), grip=(0,), lh=(-.34, .56, .30), lp=(1, 0, .2), lfree=(1,), turn=-24, bow=-6)), (.24, dict(rh=(.50, -.20, .30), rw=(-.10, -.70, -.70), lh=(-.10, .50, .44), turn=-10)), (.38, dict(rh=(.60, .20, .10), rw=(.60, .60, -.40), lh=(.70, .40, .20), turn=10)), (.62, HOME), jolt=0, mask='upper')
	# Moon Tails: a bow, and both arms are flung open behind her
	a.cast('Cast_E', .25, dict(rh=(.10, .56, -.50), rw=(.90, .10, .30), bow=40, H=(0, -.06, -.28), L=(0, .06, 0, 0), look=(20, 0, 0), grip=(0,), lh=(.0, .56, -.50), lfree=(1,)), dict(rh=(.94, .02, .34), rw=(.90, -.30, .30), lh=(.94, .02, .34), bow=-22, H=(0, .04, .12), L=(0, .04, 0, 36), R=(0, .04, 0, 40), look=(-6, 0, 0)), dict(rh=(.90, -.26, .42), lh=(.90, -.26, .42), bow=-28, H=(0, .06, .16)), tail=.55, hold=.26)
	# The Only Dance: a curtsey to one alone, and the blade held out to them
	a.cast('Cast_R', .20, dict(rh=(.70, -.20, .20), rw=(.70, .10, .70), grip=(0,), lh=(.60, .10, .10), lfree=(1,), turn=-20, bow=-4, H=(0, -.04, .04)), dict(rh=(.84, -.30, -.10), rw=(.80, -.50, .20), lh=(.10, .94, .06), lp=(.7, -.2, -1), turn=-34, bow=16, H=(0, -.04, -.26), L=(0, .24, 0, 0), R=(-.10, -.20, 0, 44)), dict(bow=22, H=(0, -.04, -.32), lh=(.10, .96, .0)), then=((.38, dict(rh=(.10, .80, .0), rw=(-.10, 1, .05), lh=(.60, -.30, .30), turn=30, bow=10, H=(0, .20, -.14), L=(0, .30, 0, 0))),), tail=.86, home=.80)
	return a


def _round(clip):
	"""One who has gone all the way round stands as before: the last of the turn is not wound back"""
	was = clip.fn
	def fn(t):
		p = was(t)
		if t > clip.hit and p['spin'][0] < 372: p['spin'] = (360 + max(p['spin'][0] - 360, 0),)
		return p
	clip.fn = fn


heroes = dict(tidesworn=tidesworn, aldrec=aldrec, reefpiker=reefpiker, glazewarden=glazewarden, veildancer=veildancer)
