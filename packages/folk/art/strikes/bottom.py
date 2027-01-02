"""The five who shoot: an iron on a line, a bow, two barrels, a long rifle, and a mouth"""
import nocked

from .say import FROM, HOME, TO, Who, other, swing


def thrown(clip, taken, slot='handslot.r'):
	"""What he throws is gone from his hand from the blow until `taken`, when he has the next"""
	# (told as much earlier as a shot is seen late, or the hand is down by then)
	clip.marks = [('hit', clip.hit - nocked.LATE)]
	clip.leaves = lambda c, poses: c.sizes.update({slot: nocked.gone(c, len(poses), taken)})


# ---- Harrow: an iron as long as he is; it leaves with his shoulder, his hip and his back foot
def whalebane(model):
	a = Who(model, .35, heavy=1.3, jolt=1)
	over = dict(wind=dict(rh=(.50, -.50, .36), rw=(-.06, .95, .24), rfree=(0,), lh=(.10, .90, .22), turn=-46, bow=-10, H=(.02, -.18, -.04), L=(0, .04, .10, 0), R=(0, -.06, 0, 0)), land=dict(rh=(.04, .96, .30), rw=(0, .90, .40), lh=(.60, -.30, -.20), turn=26, bow=20, H=(0, .28, -.10), L=(0, .36, 0, 0), R=(0, -.06, 0, 40)), through=dict(rh=(-.10, .80, -.34), rw=(0, .90, -.30), turn=36, bow=30, H=(0, .32, -.16)), tail=.80, hold=.22, w=.48, hang=.80, th=.08, home=.68)
	a.chain(over,
		# (from the hip, flat, under whatever they hold up)
		dict(wind=dict(rh=(.70, -.40, -.14), rw=(-.20, .97, .06), lh=(.10, .70, -.10), turn=-52, bow=14, tilt=-10, H=(.04, -.14, -.16), L=(0, .0, 0, 0)), land=dict(rh=(.30, .94, -.10), rw=(-.10, 1, .05), lh=(.66, -.20, .0), turn=22, bow=14, tilt=6, H=(0, .22, -.16), L=(0, .32, 0, 0), R=(0, -.04, 0, 34)), through=dict(rh=(-.40, .74, -.04), turn=44, bow=14, H=(-.02, .24, -.18)), tail=.80, hold=.22, w=.48, hang=.80, th=.08, home=.68),
		# (two steps, off the ground, and it is the whole man that is thrown)
		dict(wind=dict(rh=(.46, -.60, .46), rw=(-.08, .92, .38), lh=(.14, .84, .46), turn=-54, bow=-22, tilt=0, H=(.02, -.10, .10), L=(0, .30, .26, -10), R=(0, -.10, 0, 20), jaw=(20,)), land=dict(rh=(.0, .98, .26), rw=(0, .92, .36), lh=(.66, -.50, -.20), turn=36, bow=30, H=(0, .42, -.08), L=(0, .50, 0, 0), R=(0, .0, .12, 50)), through=dict(rh=(-.20, .70, -.50), turn=52, bow=48, H=(0, .48, -.28), R=(.06, -.10, .22, 60), jaw=(6,)), tail=1.05, hold=.34, w=.52, hang=.82, th=.10, home=.70, jolt=3))
	for clip, taken in zip(a.made, (.72, .72, .98)): thrown(clip, taken)
	# Run Through: flat and hard, and he stays stretched after it
	a.cast('Cast_Q', .35, {**over['wind'], 'H': (.02, -.22, -.14), 'bow': -4, 'turn': -56}, {**over['land'], 'rh': (.0, 1.0, .10), 'rw': (0, 1, .06), 'bow': 32, 'H': (0, .40, -.28), 'L': (0, .52, 0, 0), 'R': (0, -.10, 0, 46)}, dict(rh=(-.06, .98, -.04), bow=36, H=(0, .44, -.32)), tail=.62, hold=.30, jolt=3)
	thrown(a.made[-1], .74)
	# Sea Legs: under it, over a shoulder, and up
	a.acts('Cast_W', .56, .10, (.08, dict(rh=(.40, .30, -.20), rw=(-.5, .5, .7), lh=(.20, .60, -.50), bow=60, gaze=(.2,), H=(0, .16, -.30), L=(.03, .20, 0, 0), R=(0, -.10, 0, 40), flip=30)), (.20, dict(H=(0, .16, -.16), L=(.02, .10, .30, 0), R=(.02, .0, .30, 0), bow=80, flip=210)), (.31, dict(flip=345, H=(0, .10, -.38), L=(.04, .20, 0, 0), R=(.04, -.16, 0, 40), bow=40)), (.36, dict(flip=360, gaze=(1,), bow=26)), (.56, dict(rh=(.44, .24, -.62), lh=(.32, .42, -.66), rw=(.02, .60, .80), bow=0, H=(0, 0, 0), L=(0, 0, 0, 0), R=(0, 0, 0, 0))), jolt=0)
	# The Barrel: thrown under his arm, and the line paid out after it through the other hand
	a.cast('Cast_E', .30, dict(rh=(.60, -.46, -.30), rw=(-.10, .97, .20), rfree=(0,), lh=(.40, .30, -.50), turn=-40, bow=20, H=(0, -.14, -.16)), dict(rh=(.16, .96, .10), rw=(0, .96, .28), lh=(.30, -.20, -.40), turn=20, bow=14, H=(0, .18, -.10), L=(0, .28, 0, 0), R=(0, -.04, 0, 30)), dict(rh=(.10, .90, .16), turn=26),
		then=((.28, dict(rh=(.10, .70, -.10), lh=(.10, .74, -.06), turn=0, bow=-12, H=(0, -.14, -.20), L=(.03, .24, 0, -8), R=(.03, -.20, 0, 0))), (.44, dict(rh=(.20, .30, -.20), lh=(.06, .80, -.04), turn=-20, bow=-18, H=(0, -.20, -.24)))), tail=.84, hold=.10, jolt=0, home=.80)
	thrown(a.made[-1], .78)
	# The Last Iron: weighed in the hand, looked along, and then there is nothing else of him left
	a.acts('Cast_R', 1.55, .70, (.20, dict(rh=(.40, .40, .10), rw=(-.10, .90, .40), rfree=(0,), lh=(.14, .70, .10), bow=6, turn=-10, look=(0, 0, 12))), (.48, dict(rh=(.50, -.64, .40), rw=(-.08, .95, .28), lh=(.10, .92, .30), turn=-60, bow=-24, look=(0, 0, 0), H=(.02, -.26, -.06), L=(0, .0, .16, 0), R=(0, -.14, 0, 0), jaw=(10,))), (.60, dict(rh=(.50, -.70, .46), turn=-63, bow=-28, H=(.02, -.22, .0), L=(0, .30, .24, -10))),
		(.70, dict(rh=(.0, 1.0, .24), rw=(0, .94, .30), lh=(.66, -.50, -.20), turn=38, bow=34, H=(0, .50, -.22), L=(0, .62, 0, 0), R=(0, -.16, 0, 52), jaw=(32,))), (.80, dict(rh=(-.20, .74, -.50), turn=54, bow=52, H=(0, .56, -.36))), (1.10, dict(bow=54, jaw=(8,))), (1.55, HOME), jolt=5)
	thrown(a.made[-1], 1.30)
	# and hand over hand along the rope
	a.acts('Cast_R2', .70, .10, (.10, dict(rh=(.06, .96, .10), rw=(-.5, .3, .8), lh=(.10, .60, -.10), turn=30, bow=30, H=(0, .24, .08), L=(0, .30, .30, 10), R=(0, -.30, .20, 60))), (.24, dict(rh=(.30, .0, -.20), lh=(.0, .98, .10), turn=-34, bow=40, H=(0, .30, .20), L=(0, -.20, .40, 60), R=(0, .34, .40, 20))), (.40, dict(rh=(.04, .98, .0), lh=(.40, -.10, -.20), turn=34, bow=30, H=(0, .24, -.10), L=(.02, .30, 0, 0), R=(.02, -.16, 0, 40))), (.70, HOME), jolt=0)
	thrown(a.made[-1], .46); a.made[-1].sizes = {}
	a.made[-1].leaves = lambda c, poses: c.sizes.update({'handslot.r': [nocked.smooth((i / c.fps - .46) / nocked.GROWS) for i in range(len(poses))]})
	a.made[-1].marks = [('hit', .10)]
	return a


# ---- Ilka: drawn, and gone; her hand is at the quiver before it has landed
def skyquiver(model):
	a = Who(model, .28, heavy=.6, jolt=0)
	bow, rig = nocked.BOWS['eagle_bow'], model.rig
	def strung(clip, taken=None, nock=None): clip.leaves = lambda c, poses: nocked.shoots(rig, bow, c, poses, taken, nock)
	AT = dict(lh=(.86, .36, .05), lw=(0, 0, 1), lp=(.2, -.3, -1), rh=(-.58, .58, .06), rw=(0, .2, 1), rfree=(.2,), rp=(1, .1, .3))
	PULL = dict(lh=(.97, .22, .10), rh=(.02, .30, .13), rp=(1, -.3, .25))
	GONE = dict(rh=(.44, -.06, .20), rfree=(1,), lh=(.98, .22, .06))
	TAKE = dict(rh=(.14, -.10, .50), rp=(.7, .2, .7), rw=(0, 0, 1), rfree=(.8,), lh=(.66, .56, -.20), lw=(-.2, .2, .9))
	def shot(name, hit, start, end, nock, pull, gone, tail=.66, after=TAKE, taken=.02, at=.36, mask=None):
		"""The hand comes to the string, draws, lets go; and is at the quiver again, if more are to follow"""
		p = a.after(start, nock); q = a.after(p, pull); r = a.after(q, gone); moments = [(0, start), (hit * at, p), (hit * .84, q), (hit, a.after(q, dict(rh=(.05, .26, .13)))), (hit + .05, r), (hit + .20, a.after(r, dict(turn=r['turn'][0] + 3)))]
		if after: moments.append((hit + tail * .62, a.after(r, after)))
		moments.append((hit + tail, end))
		clip = a.clip(name, hit + tail, hit, moments, 0, mask); strung(clip, taken, hit * at + .01); return clip
	ready = a.after(a.rest, dict(AT, turn=-50, rh=(-.20, .40, .20), H=(0, 0, -.02)))
	# (upright and quick)
	shot('Strike_1', .28, a.rest, ready, dict(AT, turn=-74, H=(0, 0, -.03)), dict(PULL, turn=-78), GONE)
	# (low, the bow on its side: an arrow sent under the first)
	shot('Strike_2', .28, ready, ready, dict(AT, turn=-66, bow=22, lw=(-.80, .0, .60), H=(0, .10, -.24), L=(.02, .20, 0, 0), R=(.02, -.12, 0, 26)), dict(PULL, lw=(-.90, .0, .44), turn=-72, bow=26), dict(GONE, rh=(.50, -.16, .0), bow=20), tail=.66)
	# (stepped back and leaned back into, held for a breath, and she is pushed by it)
	shot('Strike_3', .28, ready, a.rest, dict(AT, turn=-78, bow=0, lw=(0, 0, 1), H=(0, -.16, -.10), L=(0, .06, 0, 0), R=(.04, -.34, 0, 0)), dict(lh=(.96, .20, .20), rh=(.10, .20, .14), rp=(1, -.3, .25), turn=-86, tilt=-16, H=(0, -.22, -.14)), dict(GONE, rh=(.66, -.30, .24), lh=(.96, .20, .0), turn=-92, tilt=-8, H=(0, -.26, -.10), L=(0, .10, .10, -10)), tail=.90, after=dict(H=(0, -.10, -.02), L=(0, 0, 0, 0), R=(0, -.10, 0, 0), tilt=0))
	# Fanquill: the bow flat, several between her fingers
	shot('Cast_Q', .25, a.rest, a.rest, dict(AT, lw=(-1, .05, .10), turn=-58, bow=10, H=(0, -.06, -.12)), dict(lh=(.94, .30, -.04), rh=(.06, .30, -.04), lw=(-1, .05, .06), turn=-66, H=(0, -.10, -.16)), dict(rh=(.80, -.10, .0), rfree=(1,), turn=-50, bow=14), tail=.50, after=None)
	# Updraft: into the ground at their feet, and her hand lifts what comes out
	shot('Cast_W', .25, a.rest, a.rest, dict(AT, turn=-70, tilt=10, bow=10, lh=(.84, .34, -.20), H=(0, .02, .04)), dict(PULL, lh=(.92, .22, -.24), turn=-74, tilt=14), dict(GONE, rh=(.70, .30, .50), tilt=-6), tail=.58, after=dict(rh=(.60, .30, .84), turn=-40, bow=-10, tilt=0))
	# Falcon Step: her arms are wings for as long as it takes
	a.acts('Cast_E', .56, .10, (.08, dict(rh=(.90, -.20, .36), lh=(.90, -.20, .36), lw=(.3, -.4, .9), bow=24, H=(0, .22, .14), L=(0, .30, .30, 20), R=(0, -.40, .24, 60))), (.20, dict(rh=(.92, -.34, .10), lh=(.92, -.34, .10), H=(0, .26, .26), bow=30, L=(0, .24, .44, 40), R=(0, -.46, .40, 70))), (.34, dict(H=(0, .10, -.22), bow=14, rh=(.60, .0, -.40), lh=(.60, .30, -.30), L=(.03, .24, 0, 0), R=(.03, -.16, 0, 36))), (.56, HOME), jolt=0)
	strung(a.made[-1])
	# Arrowfall: at the sky, until she can draw no further
	shot('Cast_R', .50, a.rest, a.rest, dict(AT, turn=-70, bow=6, H=(0, 0, -.14), look=(-4, 0, 0)), dict(PULL, lh=(.74, .18, .62), lw=(-.64, -.1, .77), rh=(-.02, .26, .0), turn=-78, tilt=-22, bow=-8, H=(0, -.14, -.08), R=(.04, -.24, 0, 0), look=(-20, 0, 0)), dict(rh=(.50, -.16, -.30), rfree=(1,), lh=(.74, .18, .66), look=(-26, 0, 0), H=(0, -.14, .02)), tail=.90, after=None, at=.30)
	return a


# ---- Cobb: two barrels, no patience, and a belly to hold it against
def slagbarrel(model):
	a = Who(model, .22, heavy=.6, jolt=0)
	hip = dict(rh=(.24, .34, -.34), rw=(.10, -.24, .96), re=(-.10, .96, .20), turn=-2, bow=12, grip=(1,))
	a.chain(
		# (from the hip, and it turns him)
		dict(wind=dict(hip, H=(0, .02, -.10), L=(.03, .06, 0, 0)), land=dict(H=(0, .06, -.10)), through=dict(rh=(.36, .06, -.26), rw=(.10, -.70, .70), re=(-.16, .70, .70), turn=-26, bow=-12, H=(.03, -.14, -.02), jaw=(12,)), tail=.52, hold=.13, w=.44, hang=.84, th=.06),
		# (the other, out of the turn, with a step into it)
		dict(wind=dict(hip, rh=(.14, .40, -.20), turn=10, bow=18, H=(-.02, .08, -.14), R=(.04, .16, 0, 0)), land=dict(H=(-.02, .12, -.14)), through=dict(rh=(.20, .12, -.06), rw=(-.20, -.70, .70), re=(.14, .68, .72), turn=30, bow=-10, H=(-.04, -.10, -.02), jaw=(20,)), tail=.62, hold=.18, w=.44, hang=.84, th=.06),
		# (at the end of one arm, in their face; it nearly takes the arm)
		dict(wind=dict(rh=(.10, .80, .0), rw=(.05, -.10, 1), re=(-.05, 1, .05), grip=(0,), lh=(.50, -.10, -.40), turn=22, bow=16, H=(0, .16, -.12), L=(0, .24, 0, 0)), land=dict(H=(0, .20, -.12)), through=dict(rh=(.50, .20, .70), rw=(.10, -.90, -.10), re=(-.10, .0, 1), lh=(.80, .30, .10), turn=-40, bow=-22, H=(.03, -.20, -.04), L=(0, .0, .12, 0), R=(0, -.24, 0, 20), jaw=(34,)), tail=.86, hold=.28, w=.44, hang=.84, th=.07, home=.68))
	# Both at Once: it is not he that holds it
	a.cast('Cast_Q', .20, dict(hip, H=(0, .10, -.24), L=(.06, .22, 0, 0), R=(.06, -.16, 0, 20), bow=26), dict(H=(0, .14, -.22)), dict(rh=(.40, -.10, .04), rw=(.10, -.96, .20), re=(-.10, .24, .96), bow=-40, H=(0, -.44, .10), L=(.10, .10, .50, -30), R=(.10, -.20, .30, -10), jaw=(40,)), th=.09, hold=.20, then=((.34, dict(H=(0, -.30, -.44), L=(.10, -.06, 0, 0), R=(.10, -.34, 0, 10), bow=24)),), tail=.74, home=.80, jolt=0)
	# The Ladle: dipped, and poured out in a line from one side over to the other
	a.cast('Cast_W', .25, dict(grip=(0,), rh=(.50, .0, -.50), lh=(.66, .0, -.70), lp=(1, -.4, 0), lfree=(1,), turn=44, bow=20, H=(-.03, -.06, -.14)), dict(lh=(.20, .92, .02), turn=0, bow=14, H=(0, .10, -.06), L=(0, .14, 0, 0)), dict(lh=(-.50, .66, .14), turn=-40, bow=4), tail=.52, th=.12, hold=.24)
	# Load on the Run: broken open, and one after the other pushed in, without looking
	load = [(.18, dict(rh=(.24, .30, -.50), rw=(.10, -.76, .64), re=(-.14, .60, .78), grip=(0,), lh=(.20, .10, -.70), lfree=(.7,), turn=6, bow=12, look=(8, 0, 0)))]
	for i in range(4): load += [(.38 + i * .6, dict(lh=(.0, .46, -.14), lfree=(.3,))), (.45 + i * .6, dict(lh=(.0, .40, -.28), rh=(.24, .28, -.56))), (.62 + i * .6, dict(lh=(.24, .04, -.74), lfree=(.7,), rh=(.24, .30, -.50)))]
	a.acts('Cast_E', 2.80, None, *load[:-1], (2.45, dict(rh=(.20, .30, -.40), rw=(.10, -.24, .96), re=(-.30, .90, .20), lh=(.20, .60, -.20))), (2.80, HOME), jolt=0, mask='upper')
	# The Whole Keg: slapped on top, and he tells them so
	a.cast('Cast_R', .30, dict(rh=(.26, .36, -.40), rw=(.10, -.60, .80), re=(-.10, .80, .60), grip=(0,), lh=(.50, .0, .80), lp=(1, 0, .2), lfree=(1,), turn=16, bow=-16, H=(0, -.06, .08)), dict(lh=(.02, .56, -.10), bow=26, turn=-4, H=(0, .04, -.24), L=(.08, .10, 0, 0), R=(.08, -.08, 0, 0)), dict(bow=30), then=((.30, dict(rh=(.50, .20, .70), rw=(.10, -.90, .20), re=(.0, .1, 1), lh=(.80, .0, .40), bow=-24, H=(0, 0, .04), jaw=(40,), look=(-8, 0, 0))), (.58, dict(rh=(.50, .16, .76), jaw=(30,)))), tail=.95, hold=.14, home=.78, jolt=6)
	return a


# ---- Josk: everything before the shot is stillness, and he is not hurried after it either
def hawkflint(model):
	a = Who(model, .40, heavy=.8, jolt=0)
	aim = dict(rh=(.02, .42, -.02), rw=(.10, -.20, 1), re=(-.62, .78, .0), rp=(1, -.3, .1), lp=(.3, .1, -1), turn=-30, bow=2, look=(0, 0, 10), grip=(1,))
	lever = (.30, dict(rh=(.06, .36, -.24), rw=(.30, -.40, .86), re=(-.56, .76, .30), bow=4, H=(0, 0, 0), look=(8, 0, 0)))
	a.chain(
		# (standing; the kick goes into the shoulder and out at the heel)
		dict(wind=dict(aim, H=(0, .02, -.03)), land={}, through=dict(rh=(.06, .22, .04), re=(-.56, .72, .36), turn=-44, bow=-12, H=(0, -.14, -.05), R=(0, -.06, 0, 0)), tail=.90, hold=.15, w=.44, hang=.80, th=.05, then=(lever, (.46, dict(rh=(.02, .40, -.14), re=(-.60, .78, .14), rw=(.10, -.20, 1)))), home=.84),
		# (down to half a knee, under the smoke of the first)
		dict(wind=dict(aim, bow=8, H=(0, .0, -.26), L=(.03, .18, 0, 0), R=(.04, -.14, 0, 40)), land={}, through=dict(rh=(.06, .20, .02), re=(-.56, .74, .32), turn=-42, bow=-6, H=(0, -.10, -.28)), tail=.92, hold=.15, w=.44, hang=.80, th=.05, then=((.32, {**lever[1], 'H': (0, -.02, -.22)}), (.50, dict(rh=(.02, .40, -.14), re=(-.60, .78, .14), rw=(.10, -.20, 1)))), home=.84),
		# (feet wide, cheek down, a breath let go: and it throws the barrel up over his head)
		dict(wind=dict(aim, bow=12, look=(4, 0, 18), H=(0, .06, -.14), L=(.04, .30, 0, 0), R=(.05, -.24, 0, 10)), land={}, through=dict(rh=(.20, .02, .14), re=(-.40, .34, .84), rw=(.10, -.80, .40), turn=-62, bow=-26, look=(0, 0, 0), H=(0, -.28, -.10), L=(.04, .20, .08, -12), R=(.05, -.34, 0, 0)), tail=1.20, hold=.30, w=.40, hang=.80, th=.07, home=.74))
	kneel = dict(aim, bow=6, H=(0, .02, -.44), L=(.03, .26, 0, 0), R=(.08, -.30, 0, 58), look=(2, 0, 16))
	# Long Shot: on a knee; the barrel finds its height, stops
	a.cast('Cast_Q', .45, kneel, dict(rh=(.02, .42, -.01)), dict(rh=(.14, .10, .10), re=(-.50, .50, .70), rw=(.10, -.60, .70), turn=-52, bow=-18, look=(0, 0, 0), H=(0, -.20, -.40)), w=.40, hang=.80, th=.06, hold=.26, tail=.80, jolt=0)
	# The Blanket: a swirl of it over his shoulder, and he is a heap of leaves
	a.acts('Cast_W', .95, .25, (.12, dict(rh=(.40, .10, -.50), grip=(0,), lh=(-.40, .40, .50), lp=(1, .2, .2), lfree=(1,), turn=-26, bow=-6)), (.25, dict(lh=(.70, .30, .50), turn=20, bow=26, H=(0, 0, -.30), L=(.05, .14, 0, 0), R=(.06, -.14, 0, 40))), (.42, dict(lh=(.30, .50, -.40), turn=0, bow=44, H=(0, 0, -.50), look=(10, 0, 0))), (.62, dict(bow=46)), (.95, HOME), jolt=0)
	# Burr Trap: set down, not dropped
	a.cast('Cast_E', .25, dict(grip=(0,), rh=(.50, .0, -.30), rw=(.3, -.6, .8), lh=(.30, .30, -.50), lp=(1, -.4, 0), lfree=(1,), turn=6, bow=24, H=(0, .0, -.20)), dict(lh=(.06, .76, -.66), turn=-16, bow=46, H=(0, .10, -.46), L=(.05, .26, 0, 0), R=(.06, -.16, 0, 46)), dict(bow=50, H=(0, .10, -.49)), tail=.56, hold=.24)
	# One Breath: for a second and a half nothing of him moves but the end of the barrel
	a.acts('Cast_R', 2.45, 1.60, (.10, dict(aim, bow=10, H=(0, 0, -.24))), (.30, kneel), (.80, dict(re=(-.61, .78, .03), bow=8)), (1.25, dict(re=(-.63, .78, .0), bow=10, H=(0, .03, -.46))), (1.60, dict(re=(-.62, .78, .01))), (1.67, dict(rh=(.24, .0, .16), re=(-.36, .24, .90), rw=(.10, -.84, .30), turn=-64, bow=-30, look=(0, 0, 0), H=(0, -.34, -.36), L=(.05, .14, .12, -20), R=(.10, -.40, 0, 40))), (1.95, dict(bow=-26)), (2.45, HOME), jolt=0)
	return a


# ---- Grin: a neck, and a mouth at the end of it
def gape(k): return {'jaw': (4 + 30 * k,), 'side.l': (-16 * k, 34 * k, 0), 'side.r': (-16 * k, -34 * k, 0)}
def spitejaw(model):
	a = Who(model, .30, heavy=1.0, jolt=0)
	shut = gape(0)
	def chewed(clip, top=1.85):
		"""(the bag of it fills under its jaw, and is empty)"""
		clip.leaves = lambda c, poses: c.sizes.update({'sac': [1 + (top - 1) * (nocked.smooth(i / c.fps / (c.hit * .8)) if i / c.fps < c.hit else max(0, 1 - (i / c.fps - c.hit) / .07)) for i in range(len(poses))]})
	a.chain(
		# (straight, as a snake does)
		dict(wind=dict(nck=(-36, 0, 0), hed=(36, 0, 0), H=(0, -.10, -.06), bow=-6, tailroot=(-14, 0, 0), **shut), land=dict(nck=(38, 0, 0), hed=(-32, 0, 0), H=(0, .18, -.08), L=(0, .18, 0, 0), bow=8, tailroot=(14, 0, 0), **gape(1.0)), through=dict(nck=(46, 0, 0), hed=(-36, 0, 0), **gape(.7)), tail=.62, hold=.13, w=.46, hang=.80, th=.05),
		# (whipped from the side, and it goes on round)
		dict(wind=dict(nck=(-8, 50, 0), hed=(20, 26, 0), tailroot=(0, -24, 0), H=(.03, -.08, -.04), turn=12, tilt=8, **gape(.2)), land=dict(nck=(26, 0, 0), hed=(-22, 0, 0), tailroot=(0, 8, 0), H=(0, .14, -.06), R=(0, .20, 0, 0), turn=0, tilt=0, **gape(1.0)), through=dict(nck=(14, -44, 0), hed=(-10, -24, -14), tailroot=(0, 28, 0), turn=-12, tilt=-8, **gape(.5)), tail=.66, hold=.15, w=.46, hang=.80, th=.07),
		# (brought up from as far down as it has, with the feet leaving the ground)
		dict(wind=dict(nck=(-52, 0, 0), hed=(44, 0, 0), H=(0, -.16, -.24), bow=-18, turn=0, tilt=0, tailroot=(-26, 0, 0), L=(0, .06, 0, 0), **shut), land=dict(nck=(40, 0, 0), hed=(-38, 0, 0), H=(0, .30, .08), bow=16, L=(0, .30, .10, 20), R=(0, -.10, .10, 50), tailroot=(24, 0, 0), **gape(1.25)), through=dict(nck=(54, 0, 0), hed=(-30, 0, 0), H=(0, .34, -.22), bow=26, L=(0, .36, 0, 0), R=(0, -.04, 0, 40), **gape(.9)), tail=.92, hold=.30, w=.50, hang=.82, th=.09, home=.68))
	for clip, much in zip(a.made, (1.7, 1.7, 2.3)): chewed(clip, much)
	# Burning Teeth: it grinds them, twice, and there is a spark
	a.acts('Cast_Q', .70, .10, (.08, dict(nck=(-20, 0, 0), hed=(8, 0, 10), **gape(.9))), (.16, dict(nck=(-10, 0, 0), hed=(14, 0, -6), **shut)), (.25, dict(hed=(2, 0, -14), **gape(.7))), (.33, dict(hed=(14, 0, 4), **shut)), (.45, dict(nck=(-24, 0, 0), hed=(-4, 0, 0), **gape(1.1))), (.70, HOME), jolt=0, mask='upper')
	# Bile: swept from left to right, like a hose
	a.cast('Cast_W', .25, dict(nck=(-30, 44, 0), hed=(40, 14, 0), H=(.03, -.10, -.14), turn=10, bow=-8, tailroot=(-10, -20, 0), **shut), dict(nck=(30, 12, 0), hed=(-22, 4, 0), H=(0, .14, -.12), turn=2, bow=14, tailroot=(10, 6, 0), **gape(1.15)), dict(nck=(26, -38, 0), hed=(-18, -14, 0), turn=-14, tailroot=(0, 24, 0), **gape(.9)), th=.20, hold=.28, tail=.60)
	chewed(a.made[-1], 2.2)
	# On All Fours: it drops, and shakes itself
	a.acts('Cast_E', .60, .10, (.10, dict(bow=40, H=(0, .10, -.30), nck=(-30, 0, 0), hed=(0, 0, 0), rh=(.30, .50, -.84), lh=(.30, .50, -.84), L=(.04, .10, 0, 0), R=(.04, -.20, 0, 40), **gape(.8))), (.20, dict(tilt=10, tailroot=(0, 24, 0), hed=(0, 0, 14))), (.30, dict(tilt=-10, tailroot=(0, -24, 0), hed=(0, 0, -14), **gape(.3))), (.60, HOME), jolt=0)
	# Every Last Tooth: its mouth as wide as it goes, and then it snaps back to swallow
	a.cast('Cast_R', .30, dict(nck=(-50, 0, 0), hed=(40, 0, 0), H=(0, -.18, -.26), bow=-20, tailroot=(-26, 0, 0), **shut), dict(nck=(30, 0, 0), hed=(-34, 0, 0), H=(0, .28, -.10), bow=20, L=(0, .34, 0, 0), R=(0, -.06, 0, 30), tailroot=(20, 0, 0), **gape(1.5)), dict(nck=(36, 0, 0), **gape(1.6)),
		then=((.42, dict(nck=(-40, 0, 0), hed=(10, 0, 0), H=(0, -.14, -.10), bow=-16, L=(0, .04, 0, 0), R=(0, -.04, 0, 0), **gape(1.3))), (.50, dict(nck=(-26, 0, 0), hed=(20, 0, 0), **shut))), hold=.26, tail=.86, home=.82, jolt=2)
	return a


heroes = dict(whalebane=whalebane, skyquiver=skyquiver, slagbarrel=slagbarrel, hawkflint=hawkflint, spitejaw=spitejaw)
