"""
Those who have risen from the dead: it is their body, but nobody is in it. Nothing breathes, nothing is held up that hangs by itself, and what moves
does so by jerks, in the wrong order: the hips before the head, the head last or never. They begin as their own `Death_A` left them, whether that is
on the back or on the face, and what they let go of comes back into the hand. These clips are for play too (`<id>.dead.glb`)
"""
import math
from motion import Clip, add, keys
from .player import act, lasting, made_by, striding


def pulse(x, at, sharp=60):
	"""A twitch, once a lap, where `at` is"""
	return max(0, math.cos((x - at) / 2)) ** sharp


def hanging(w):
	"""How they stand: one shoulder down, the head fallen to a side, the feet not as anybody sets them"""
	pose = dict(hip=(.035, -.03, -.10), hipr=(7, 9, 5), spn=(13, -7, 7), cst=(17, -11, 9), hed=(6, 16, 27), rsh=(0, -13), lsh=(0, 5), grip=(0,), rfree=(1,), lfree=(1,), rh=(.16, .20, -.93), lh=(.34, -.10, -.84), rp=(.8, -.5, 0), lp=(1, -.2, 0),
		lf=(.05, .13, 0), rf=(.07, -.15, 0), lfr=(0, -16, 0), rfr=(4, 38, 0))
	if w.full['r']: pose.update(rfree=(0,), rh=(.20, .22, -.88), rpoint=(1, .14, .94, -.30))
	return pose


def dead_idle(w):
	"""Swaying a little, as a thing sways that is hung up. Twice in a while something in it pulls"""
	def more(x, held):
		jerk, small = pulse(x, 2.1, 160), pulse(x, 4.7, 220)
		return dict(hip=add(held['hip'], (.016 * math.sin(x), .010 * math.sin(x * 2), 0)), cst=add(held['cst'], (2 * math.sin(x), 3 * math.sin(x) + 9 * small, -5 * jerk)), hed=add(held['hed'], (3 * math.sin(x) - 13 * jerk, 4 * math.sin(x) + 17 * small, 5 * math.sin(x) - 20 * jerk)),
			lh=add(held['lh'], (.05 * jerk, .06 * math.sin(x) + .10 * small, .12 * jerk)), rsh=(0, held['rsh'][1] + 10 * jerk))
	return lasting(w, 'Idle_Dead', 7.0, hanging(w), more, deep=0)


def carried_on(w, name, long, pose, more, **steps):
	"""A walk of the dead: the hands as they hang, nothing breathes"""
	return striding(w, name, long, pose, more, deep=0, hands=False, **steps)


def dead_walk(w):
	"""The one leg goes, the other is drawn after it; the head falls from side to side with it, always a little late"""
	hang = hanging(w)
	pose = {k: hang[k] for k in ('hed', 'rsh', 'lsh', 'grip', 'rfree', 'lfree', 'rh', 'lh', 'rp', 'lp', *(('rpoint',) if 'rpoint' in hang else ()))}
	def more(x, said):
		late = math.sin(x - .9)
		fall = max(0, math.sin(x + .5))
		return dict(hip=add(said['hip'], (.045 * math.sin(x + .3), 0, -.045 * fall)), spn=add(said['spn'], (4, 0, 8 * math.sin(x + .3))), cst=add(said['cst'], (8 + 6 * fall, -6, 9 * math.sin(x + .1))), hed=(10 + 9 * math.sin(x * 2 - .8), 14 + 5 * late, 16 + 15 * late),
			lh=add(hang['lh'], (0, .16 * math.sin(x - 1.2), 0)), rh=add(hang['rh'], (0, .07 * math.sin(x + 2.2), 0)))
	return carried_on(w, 'Walking_Dead', 1.7, pose, more, reach=.50, stand=.64, crouch=.11, bounce=.03, lift=.10, lean=14, sway=14, twist=10, wide=.05, heel=22, limp=.88, roll=8)


def dead_walk_stiff(w):
	"""The other kind: the knees do not bend any more. Chest first, the arms half before it, the face to the sky"""
	pose = dict(hed=(-32, -8, -14), rsh=(0, 10), lsh=(0, 12), grip=(0,), rfree=(1,), lfree=(1,), rh=(.24, .56, -.56), lh=(.20, .66, -.40), rp=(1, -.4, 0), lp=(1, -.4, 0))
	if w.full['r']: pose.update(rfree=(0,), rpoint=(1, .12, .96, .10), rh=(.24, .46, -.66))
	def more(x, said):
		return dict(hipr=add(said['hipr'], (-9, 0, 5 * math.sin(x))), spn=add(said['spn'], (-4, 0, 4 * math.sin(x))), cst=add(said['cst'], (-9, 9 * math.sin(x), -5 * math.sin(x))), hed=(-32 + 5 * math.sin(x * 2), -8 + 7 * math.sin(x - .8), -14 + 6 * math.sin(x - .8)), hip=add(said['hip'], (.05 * math.sin(x + .2), 0, .02)),
			lh=add(pose['lh'], (0, 0, .07 * math.sin(x * 2 - .7))), rh=add(pose['rh'], (0, 0, .05 * math.sin(x * 2 - 1.1))))
	return carried_on(w, 'Walking_Dead_2', 1.5, pose, more, reach=.44, stand=.60, crouch=.0, bounce=.010, lift=.06, lean=0, sway=16, twist=13, wide=.09, heel=8, roll=9)


def dead_run(w):
	"""They run as if they were falling all the time: the trunk far before the legs, the arms trailing"""
	pose = dict(rsh=(0, -4), lsh=(0, 8), grip=(0,), rfree=(1,), lfree=(1,), rp=(1, -.2, .2), lp=(1, -.2, .2))
	if w.full['r']: pose.update(rfree=(0,), rpoint=(1, .35, .90, -.05))
	def more(x, said):
		return dict(hed=(-26 + 10 * math.sin(x * 2 - .6), 9 * math.sin(x - .8), 14 + 11 * math.sin(x - .8)), cst=add(said['cst'], (8, 7 * math.sin(x), 7 * math.sin(x))), lh=(.42, -.42 + .20 * math.sin(x), -.66), rh=(.38, -.16 - .16 * math.sin(x), -.78), hip=add(said['hip'], (.03 * math.sin(x), 0, -.04 * max(0, math.sin(x)))))
	return carried_on(w, 'Running_Dead', .74, pose, more, reach=1.15, stand=.42, crouch=.16, bounce=.055, lift=.22, lean=42, sway=14, twist=15, wide=.05, heel=48, kick=.10, limp=.35, roll=9)


# ---- rising
def fell(w):
	"""How `Death_A` left them, and whether that is on the back"""
	death = w.death
	pose = {**w.base, **death.fn(death.long)}
	return pose, pose['hipr'][0] < 0


def rises(w, name, long, *moments, take):
	"""`take`: (from, to) when what was dropped comes back to the hand"""
	start, _ = fell(w)
	# (somebody broad lies a little way in the ground as `Death_A` leaves them: they come out of it as they stir, not all at once)
	moments = [(at, {**pose, 'floor': (min(i, 1),)}) for i, (at, pose) in enumerate(moments)]
	clip = act(w, name, long, *moments, start={**{k: v for k, v in start.items() if k in w.base}, 'floor': (0,)}, end=hanging(w), deep=0, loose=False, marks=[('stirs', moments[0][0]), ('stands', long * .84)])
	clip.takes = take
	return clip


def held_still(*moments, shake=0):
	"""Every pose is reached and then held a moment, as a thing that moves by jerks does: (second reached, how long held, pose)"""
	out = []
	for at, wait, pose in moments:
		out.append((at, pose))
		if wait: out.append((at + wait, pose))
	return out


def rise_by_chest(w):
	"""As if a string were tied to the breastbone (who lies on the back) or to the belt (who lies on the face), and somebody pulled at it, three times"""
	start, back = fell(w)
	limp = dict(rh=(.50, -.30, -.60), lh=(.54, -.34, -.56), rp=(1, 0, 0), lp=(1, 0, 0), grip=(0,), rfree=(1,), lfree=(1,))
	if back:
		arch = dict(limp, hip=add(start['hip'], (0, .10, .05)), hipr=(-72, 10, 0), spn=(-16, 0, 0), cst=(-26, 0, 0), hed=(-46, 14, 10))
		half = dict(limp, hip=(.02, -.46, -.62), hipr=(-52, 6, 0), spn=(-14, 0, 0), cst=(-26, 0, 0), hed=(-54, 8, 14), lf=(.12, .22, 0), rf=(.12, .0, 0), lfr=(0, 30, 0), rfr=(0, 38, 0), rh=(.30, -.60, -.60), lh=(.32, -.62, -.56))
		stands = dict(limp, hip=(.02, .0, -.16), hipr=(-26, 4, 0), spn=(-14, 0, 4), cst=(-22, 0, 4), hed=(-52, 0, 18), lf=(.08, .16, 0), rf=(.10, -.10, 0), lfr=(0, 10, 0), rfr=(0, 38, 0), rh=(.24, -.50, -.76), lh=(.26, -.52, -.74))
	else:
		arch = dict(limp, hip=(0, .16, -.74), hipr=(98, -4, 0), spn=(12, 0, 0), cst=(8, 0, 0), hed=(24, 14, 8), rh=(.40, .30, -.40), lh=(.42, .30, -.40))
		half = dict(limp, hip=(0, .0, -.42), hipr=(104, 0, 0), spn=(22, 0, 0), cst=(16, 0, 0), hed=(34, 8, 14), rf=(.08, -.34, 0), lf=(.08, -.16, 0), rfr=(50, 28, 0), lfr=(40, 14, 0), rhang=(1,), lhang=(1,))
		stands = dict(limp, hip=(.02, -.10, -.12), hipr=(84, 0, 0), spn=(26, 0, 0), cst=(20, 0, 0), hed=(36, 0, 18), rf=(.08, -.12, 0), lf=(.07, .10, 0), rfr=(4, 38, 0), lfr=(0, -10, 0), rhang=(1,), lhang=(1,))
	over = dict(hanging(w), rhang=(0,), lhang=(0,), cst=(30, -8, 10), spn=(18, -5, 6), hed=(34, 10, 24), hip=(.03, -.02, -.15))
	snap = dict(hanging(w), cst=(12, -13, 9), hed=(-6, 20, 34))
	return rises(w, 'Rise_Dead_1', 4.6, *held_still((.40, .35, dict(start, cst=add(start['cst'], (-7, 4, 0)), hed=add(start['hed'], (-6, 0, 0)))), (1.05, .45, arch), (1.95, .40, half), (2.75, .45, stands), (3.45, .12, over), (3.86, .1, snap)), take=(1.6, 2.6))


def rise_by_limbs(w):
	"""An arm slaps on the ground, then the other. The trunk is pushed up from them, turned the wrong way; one knee, one foot. The head hangs behind until all
	else stands, and is thrown up"""
	start, back = fell(w)
	hang = hanging(w)
	arms = dict(rworld=(1, -.44, .12, .04), lworld=(0, .44, .12, .04), rp=(1, .7, .6), lp=(1, .7, .6), grip=(0,), rfree=(1,), lfree=(1,))
	if back:
		slap = dict(arms, rworld=(1, -.46, -.70, .04), hed=add(start['hed'], (0, -20, 0)), cst=add(start['cst'], (0, -12, 0)))
		both = dict(slap, lworld=(1, .46, -.66, .04), cst=(-14, 8, 0), hed=(-30, 0, 0))
		up_ = dict(both, hip=(0, -.40, -.80), hipr=(-36, -20, 8), spn=(6, -18, 0), cst=(4, -26, 0), hed=(-44, 20, 18), rworld=(1, -.44, -.62, .04), lworld=(1, .42, -.60, .04), lf=(.12, .20, 0), rf=(.14, .06, 0), lfr=(0, 34, 0), rfr=(0, 40, 0))
	else:
		slap = dict(arms, rworld=(1, -.40, .62, .04), hed=add(start['hed'], (0, -30, 0)), cst=add(start['cst'], (0, 10, 0)))
		both = dict(slap, lworld=(1, .40, .60, .04), cst=(-10, 0, 0), hed=(20, 0, 10))
		up_ = dict(both, hip=(0, .06, -.72), hipr=(62, 14, 8), spn=(-6, 16, 0), cst=(-8, 22, 0), hed=(38, -20, 16), rworld=(1, -.36, .60, .04), lworld=(1, .36, .56, .04), rkneel=(1, 12), lkneel=(1, 10), rfr=(96, 10, 0), lfr=(96, 10, 0))
	knee = dict(hip=(0, -.06, -.54), hipr=(22, 10, 10), spn=(20, 0, 10), cst=(24, -8, 10), hed=(40, 0, 20), rkneel=(1, 14), lkneel=(0, 10), rfr=(86, 14, 0), lf=(.08, .30, 0), lfr=(0, -18, 0), rworld=(0, -.4, 0, .1), lworld=(1, .34, .34, .05), rh=(.40, -.24, -.78), rp=(1, 0, 0), lp=(1, .3, .4), grip=(0,))
	half = dict(knee, hip=(.03, .04, -.26), rkneel=(0, 14), rf=(.09, -.22, 0), rfr=(30, 34, 0), lworld=(0, .34, .34, .1), lh=(.40, -.30, -.72), hipr=(26, 8, 8), spn=(24, 0, 8), cst=(30, -6, 8), hed=(46, 0, 14))
	last = dict(hang, rworld=(0, -.4, 0, .3), lworld=(0, .4, 0, .3), hed=(44, 6, 10), cst=(28, -8, 9))
	thrown = dict(hang, hed=(-26, 18, 36), cst=(4, -12, 9))
	return rises(w, 'Rise_Dead_2', 5.4, *held_still((.45, .45, slap), (1.10, .35, both), (1.75, .50, up_), (2.65, .45, knee), (3.45, .25, half), (4.05, .30, last), (4.55, .05, thrown)), take=(2.2, 3.1))


def rise_whole(w):
	"""All of a piece, like a board that is lifted at one end: the heels stay (or the toes), nothing bends. It stops half way, and trembles. Then it stands, and
	only then everything in it gives way at once"""
	start, back = fell(w)
	sign = -1 if back else 1
	size = w.player.rig['hips'].z / w.player.rig.leg
	stiff = dict(spn=(0, 0, 0), cst=(0, 0, 0), hed=(0, 0, 0), rh=(.24, -.02, -.94), lh=(.24, -.02, -.94), rp=(1, -.1, 0), lp=(1, -.1, 0), grip=(0,), rfree=(1,), lfree=(1,), rworld=(0, 0, 0, 0), rk=(0,), lk=(0,))
	foot = .30 if back else -.45
	def board(angle, slid):
		"""`angle` from the ground, the feet so far (0 to 1) back under where he stood"""
		a = math.radians(angle)
		at = foot * (1 - slid)
		pitch = (90 - angle) * (-.75 if back else .85)
		return dict(stiff, hip=(0, at + sign * math.cos(a) * .97, math.sin(a) * size - size + (.10 if angle < 30 else .02) - .02), hipr=(sign * (90 - angle), 0, 0), lf=(.02, at, 0), rf=(.02, at, 0), lfr=(pitch, 8, 0), rfr=(pitch, 8, 0))
	trembling = [(2.05 + .07 * i, dict(board(38, .5), hed=(sign * -4 * (-1) ** i, 5 * (-1) ** (i // 2), 0), cst=(2 * (-1) ** i, 0, 0))) for i in range(9)]
	hang = hanging(w)
	low = dict(hang, hip=(.04, -.02, -.24), cst=(34, -10, 14), spn=(20, -6, 8), hed=(36, 8, 28), rh=(.20, .26, -.90), lh=(.30, .20, -.88))
	return rises(w, 'Rise_Dead_3', 4.8, *held_still((.55, .45, board(4, 0)), (1.45, 0, board(24, .3)), (1.95, 0, board(38, .5))), *trembling, *held_still((3.05, 0, board(72, .85)), (3.30, .45, board(90, 1)), (4.02, .10, low)), take=(2.7, 3.3))


WANTED = (dead_idle, dead_walk, dead_walk_stiff, dead_run, rise_by_chest, rise_by_limbs, rise_whole)


# ---- those with other legs than a person's
def beasts(w):
	"""Their own clips, played as the dead would: what they fell as goes backward by jerks, the head hangs"""
	own = {clip.name: clip for clip in w.own}
	hung = lambda pose, x: dict(pose, hed=(14 + 4 * math.sin(x), 14, 28 + 5 * math.sin(x)), cst=add(pose.get('cst', w.base['cst']), (12, -6, 8)), lh=(.34, .02, -.86), grip=(0,), lfree=(1,))
	rest, walk, run, death = own['Idle_A'], own['Walking_A'], own['Running_A'], own['Death_A']
	made = [Clip('Idle_Dead', 7.0, lambda t: hung(rest.fn(0), math.tau * t / 7.0), True)]
	for name, clip, slower in (('Walking_Dead', walk, 1.35), ('Walking_Dead_2', walk, 1.6), ('Running_Dead', run, 1.1)):
		long = clip.long * slower
		def go(t, clip=clip, slower=slower, long=long):
			x = math.tau * t / long
			pose = hung(clip.fn(t / slower), x)
			return dict(pose, hip=add(pose['hip'], (.05 * math.sin(x), 0, -.05 * max(0, math.sin(x)))))
		made.append(Clip(name, long, go, True, speed=clip.speed / slower, wind=clip.speed / slower))
	for name, stops in (('Rise_Dead_1', (0, .10, .34, .62, 1)), ('Rise_Dead_2', (0, .22, .50, .55, 1)), ('Rise_Dead_3', (0, .05, .12, .80, 1))):
		long = 4.6
		marks = []
		for i, stop in enumerate(stops): marks += [(.5 + i * .8 - (.35 if i else .5), dict(p=(stop,))), (.5 + i * .8, dict(p=(stop,)))]
		told = keys(*marks)
		def rise(t, told=told, long=long):
			back = 1 - told(min(t, 3.7))['p'][0]
			pose = death.fn(death.long * back * back)
			done = max(0, min(1, (t - 3.7) / .8))
			done = done * done * (3 - 2 * done)
			last = hung(rest.fn(0), 0)
			return {key: tuple(a + (b - a) * done for a, b in zip(pose[key], last[key])) if key in last and len(last[key]) == len(pose[key]) else pose[key] for key in pose} | {key: tuple(a + (b - a) * done for a, b in zip(w.base[key], last[key])) for key in last if key not in pose and key in w.base}
		clip = Clip(name, long, rise, marks=[('stirs', .9), ('stands', 3.8)])
		clip.takes = (1.6, 2.6)
		made.append(clip)
	return made


def clips(person): return beasts(person) if person.player.beast else made_by(person, WANTED)
