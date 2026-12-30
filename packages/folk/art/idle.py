"""What each does while nothing is asked of it. Under it all he breathes (`clips.breathe`, or a beast's own rest); every seven to ten seconds
something happens: he looks a blade over, hoists his pack, an engine coughs, a bird stretches a wing. Two things in a lap, the pair and
their moments the unit's own, so no two kinds do the same at once (the client starts each somewhere else in the lap)"""
import math
from motion import *
from frame import Puppet

def env(x, a=.22, b=.22): return smooth(x / a) * (1 - smooth((x - 1 + b) / b))
def lerp(a, b, k): return tuple(x + (y - x) * k for x, y in zip(a, b))
def pulse(x, at, wide): return math.exp(-((x - at) / wide) ** 2)
sin = math.sin

# ---- people: (seconds, fn(p, b, x, e, t)) → what is changed; `x` goes 0 to 1 over it, `e` is how much of it there is
def admire(p, b, x, e, t):   # (the blade held up before the eyes, turned in the light)
	w = sin(x * 9) * .22; return dict(rh=lerp(p['rh'], (-.02, .62, .02), e), rw=lerp(p.get('rw', b['rw']), (-.30 + w, .22, .93), e), hed=add(p['hed'], (-6, -20, 6), e), cst=add(p['cst'], (-3, -8, 0), e))
def shoulder(p, b, x, e, t): # (it is laid over the shoulder, and he leans back to see how long this will take)
	return dict(rh=lerp(p['rh'], (.16, .34, -.02), e), rw=lerp(p.get('rw', b['rw']), (.10, -.80, .60), e), hed=add(p['hed'], (6 * sin(x * 6), 26 * sin(x * math.tau), 4), e), cst=add(p['cst'], (-5, 6 * sin(x * math.tau), 0), e), hip=add(p['hip'], (.03, 0, -.01), e))
def scan(p, b, x, e, t):     # (a hand over the eyes, one side and the other)
	return dict(lh=lerp(p['lh'], (-.18, .50, .44), e), lp=lerp(b['lp'], (1, .1, -.2), e), lfree=(1,), grip=((p.get('grip') or b['grip'])[0] * (1 - e),), hed=add(p['hed'], (2, 34 * sin(x * math.tau), 0), e), cst=add(p['cst'], (6, 12 * sin(x * math.tau), 0), e), spn=add(p['spn'], (3, 0, 0), e))
def stretch(p, b, x, e, t):  # (arms out, back bent, a long breath)
	return dict(rh=lerp(p['rh'], (.86, -.12, .36), e), lh=lerp(p['lh'], (.86, -.12, .40), e), cst=add(p['cst'], (-20, 5 * sin(x * 9), 0), e), spn=add(p['spn'], (-7, 0, 0), e), hed=add(p['hed'], (-12, 0, 9 * sin(x * 7)), e), hip=add(p['hip'], (0, .05, .015), e))
def hoist(p, b, x, e, t):    # (the pack is thrown higher on the back)
	h = pulse(x, .45, .07) - .6 * pulse(x, .60, .07); return dict(hip=add(p['hip'], (0, .02, -.05 * e + .07 * h)), cst=add(p['cst'], (13 * e - 10 * h, 0, 0)), rsh=(b['rsh'][0], b['rsh'][1] + 14 * e * (.4 + h)), lsh=(b['lsh'][0], b['lsh'][1] + 14 * e * (.4 + h)), lh=lerp(p['lh'], (.02, .34, -.10), e), hed=add(p['hed'], (-8, 0, 0), e))
def wipe(p, b, x, e, t):     # (the back of a hand across the brow, then shaken off)
	s = smooth((x - .30) / .25); f = pulse(x, .72, .05); return dict(lh=lerp(p['lh'], (-.42 + .50 * s + .3 * f, .46, .32 - .5 * f), e), lp=lerp(b['lp'], (1, .2, .1), e), hed=add(p['hed'], (-10, 16 - 26 * s, 6), e), cst=add(p['cst'], (-4, 6, 0), e))
def thump(p, b, x, e, t):    # (what he holds is struck upon the ground: twice)
	k = max(pulse(x, .40, .05), pulse(x, .62, .05)); u = max(pulse(x, .30, .06), pulse(x, .52, .06)); return dict(rh=add(p['rh'], (.02, .06, .26 * u - .10 * k), 1), cst=add(p['cst'], (3 * k - 4 * u, 0, 0)), hed=add(p['hed'], (-7 * u + 6 * k, 8, 0), 1), hip=add(p['hip'], (0, 0, -.025 * k)))
def beat(p, b, x, e, t):     # (blade on shield: three times)
	k = sum(pulse(x, a, .045) for a in (.32, .50, .68)); return dict(lh=lerp(p['lh'], (-.02, .72, -.10), e), rh=lerp(p['rh'], (.18 - .26 * k, .60, .06), e), rw=lerp(p.get('rw', b['rw']), (-.70, .45, .55), e), hed=add(p['hed'], (-8 + 6 * k, 0, 0), e), cst=add(p['cst'], (6 * k, 5 * k, 0), e), hip=add(p['hip'], (0, .02, -.02 * k), e))
def sight(p, b, x, e, t):    # (the barrel raised a little and looked along, then the breech looked into)
	return dict(rh=add(p['rh'], (-.04, .10, .22), e), rw=lerp(p.get('rw', b['rw']), (-.12, .86, .42), e), hed=add(p['hed'], (12 * sin(x * 5), -14 + 22 * smooth((x - .5) / .1), -8), e), cst=add(p['cst'], (-3, -6, 0), e))
def pray(p, b, x, e, t):     # (the staff is lifted, and answers)
	return dict(rh=lerp(p['rh'], (.20, .60, .22 + .06 * sin(x * 14)), e), lh=lerp(p['lh'], (.30 + .16 * sin(x * 7), .66, .10 + .14 * math.cos(x * 7)), e), hed=add(p['hed'], (-16, 6 * sin(x * 6), 0), e), cst=add(p['cst'], (-9, 0, 0), e), hip=add(p['hip'], (0, 0, .016), e))
def conjure(p, b, x, e, t):  # (something small is turned about in an open hand)
	return dict(lh=lerp(p['lh'], (.04 + .06 * sin(x * 16), .58, -.10 + .06 * math.cos(x * 16)), e), hed=add(p['hed'], (13, 14, 5), e), cst=add(p['cst'], (5, 6, 0), e))
def spin(p, b, x, e, t):     # (it is spun about the hand, once and once again)
	a = smooth((x - .25) / .5) * 2 * math.tau; q = lerp(p.get('rw', b['rw']), (sin(a) * .5, math.cos(a), sin(a)), e if .24 < x < .76 else 0) if e > .9 else p.get('rw', b['rw']); return dict(rh=lerp(p['rh'], (.34, .66, -.10), e), rw=q, hed=add(p['hed'], (0, -12, 0), e), hip=add(p['hip'], (.03 * sin(x * math.tau), 0, 0), e), hipr=add(p['hipr'], (0, 8 * sin(x * math.tau), 0), e))
def crouch(p, b, x, e, t):   # (down on the haunches, and the wind is smelt)
	return dict(hip=add(p['hip'], (0, .06, -.17), e), spn=add(p['spn'], (12, 0, 0), e), cst=add(p['cst'], (8, 14 * sin(x * math.tau), 0), e), hed=add(p['hed'], (-24 + 3 * sin(x * 44) * (x > .3), 30 * sin(x * math.tau), 0), e), rh=lerp(p['rh'], (.34, .46, -.78), e), lh=lerp(p['lh'], (.46, .30, -.66), e))
def roar(p, b, x, e, t):     # (chest out, both arms wide, and it tells everyone)
	return dict(cst=add(p['cst'], (-16 + 2 * sin(x * 60), 0, 0), e), spn=add(p['spn'], (-5, 0, 0), e), hed=add(p['hed'], (-20, 8 * sin(x * 9), 0), e), jaw=(b['jaw'][0] + 26 * e,), rh=lerp(p['rh'], (.84, .22, -.05), e), lh=lerp(p['lh'], (.84, .22, -.05), e), hip=add(p['hip'], (0, 0, -.05), e))
def clean(p, b, x, e, t):    # (a blade or a claw is drawn past the mouth, the head moving over it)
	return dict(lh=lerp(p['lh'], (-.26 + .22 * sin(x * 11), .44, .24), e), lw=lerp(p.get('lw', b['lw']), (-.6, .3, .75), e), hed=add(p['hed'], (12, -8 + 12 * sin(x * 11 + 1), 10), e), cst=add(p['cst'], (3, -5, 0), e), jaw=(b['jaw'][0] + 8 * e * (1 + sin(x * 30)) / 2,))
def roll(p, b, x, e, t):     # (the shoulders are rolled, the neck cracked)
	a = x * math.tau * 2; return dict(rsh=(b['rsh'][0] + 9 * e * sin(a), b['rsh'][1] + 11 * e * math.cos(a)), lsh=(b['lsh'][0] + 9 * e * sin(a + 1), b['lsh'][1] + 11 * e * math.cos(a + 1)), hed=add(p['hed'], (0, 0, 24 * sin(x * math.tau)), e), cst=add(p['cst'], (-9 + 5 * sin(a), 13 * sin(a), 9 * math.cos(a)), e), hip=add(p['hip'], (.05 * sin(a), 0, -.02), e), rh=add(p['rh'], (.16, .04, .20 + .08 * sin(a)), e))
def tap(p, b, x, e, t):      # (a foot that will not wait)
	k = abs(sin(x * 19)) * e; return dict(rf=add(p.get('rf', b['rf']), (0, .04 * e, 0)), rfr=add(p.get('rfr', b['rfr']), (-16 * k, 0, 0)), lh=lerp(p['lh'], (.30, .10, -.44), e), lp=lerp(b['lp'], (1, -.3, 0), e), hed=add(p['hed'], (4, 20, 8), e), hipr=add(p['hipr'], (0, 0, 3), e))
def drink(p, b, x, e, t):    # (a gourd to the mouth)
	k = env((x - .25) / .5) if .25 < x < .75 else 0; return dict(lh=lerp(p['lh'], (-.30, .48, .22 + .04 * k), e), lp=lerp(b['lp'], (1, .1, -.1), e), hed=add(p['hed'], (-22 * k, 4, 0), e), cst=add(p['cst'], (-9 * k, 0, 0), e))

PEOPLE = dict(
	netmender=((wipe, 2.4), (hoist, 1.8)), shoalguard=((beat, 2.2), (shoulder, 3.2)), barbcaster=((sight, 2.6), (tap, 2.4)), reefpiker=((roll, 2.2), (scan, 3.0)), pearlseer=((pray, 3.2), (conjure, 2.8)), clawtide=((roar, 2.0), (clean, 2.8)), deepcaller=((conjure, 3.0), (crouch, 3.0)), tidesworn=((shoulder, 3.4), (roll, 2.4)), krakenbride=((thump, 2.2), (conjure, 3.2)), whalebane=((admire, 3.0), (drink, 2.8)),
	ashraker=((hoist, 1.8), (wipe, 2.4)), shardrunner=((crouch, 2.6), (clean, 2.2)), slagbarrel=((drink, 2.6), (sight, 2.6)), embermaw=((roar, 2.0), (crouch, 2.8)), emberwright=((conjure, 3.0), (pray, 2.8)), kilnback=((roll, 2.4), (roar, 2.4)), glazewarden=((beat, 2.4), (roll, 2.6)), pyrecantor=((pray, 3.6), (stretch, 3.0)), cinderhart=((admire, 3.2), (shoulder, 3.0)), glazemother=((beat, 2.4), (stretch, 3.2)), fusewick=((sight, 2.4), (tap, 1.8)),
	flockhand=((stretch, 3.0), (hoist, 1.8)), gustcleaver=((beat, 2.2), (roll, 2.6)), kitelancer=((spin, 2.0), (scan, 2.8)), hawkflint=((sight, 3.0), (scan, 3.2)), drumcaller=((thump, 1.8), (drink, 2.8)), cragtalon=((clean, 2.6), (stretch, 2.4)), galesinger=((conjure, 2.8), (pray, 3.0)), stormshepherd=((thump, 2.0), (shoulder, 3.4)), skyquiver=((scan, 3.2), (stretch, 2.8)), herdfather=((roar, 2.6), (thump, 2.0)),
	silkspinner=((wipe, 2.2), (tap, 2.4)), gloomstitch=((crouch, 2.6), (admire, 2.6)), veildancer=((spin, 2.0), (stretch, 3.0)), duskneedle=((crouch, 2.8), (roll, 2.4)), lampkeeper=((conjure, 3.0), (thump, 1.8)), thornmantle=((clean, 3.0), (crouch, 3.2)), hushweaver=((pray, 3.2), (conjure, 3.0)), palewing=((admire, 3.0), (stretch, 3.4)), silkreaver=((clean, 2.8), (spin, 1.8)), duskregent=((admire, 3.6), (conjure, 3.0)))

# ---- beasts and engines: turns of their joints, over what they do at rest
def put(p, **more): return {k.replace('_', '.'): add(p.get(k.replace('_', '.'), (0,) * len(v)), v) for k, v in more.items()}
def snort(p, x, e, t): k = sin(t * 26) * math.exp(-((x - .45) / .16) ** 2); return put(p, neck=(-20 * e, 0, 12 * k), head=(-18 * e, 18 * k, 20 * k), jaw=(12 * e,), chest=(-2 * e, 0, 2 * k), hip=(0, -.03 * e, .02 * e))
def stamp(p, x, e, t): k = pulse(x, .35, .07) + pulse(x, .62, .07); return put(p, fore_l=(0, .08 * k, .24 * k), fore_lr=(52 * k, 0, 0), neck=(12 * e - 14 * k, 0, 0), head=(8 * e, 0, 0), hip=(0, 0, -.02 * e), hips=(2 * e - 4 * k, 0, 0), tail=(0, 22 * sin(t * 9) * e, 0))
def hide(p, x, e, t): return put(p, neck=(34 * e, 0, 0), head=(38 * e, 0, 0), hip=(0, .06 * e, -.26 * e), hips=(1.6 * sin(t * 30) * pulse(x, .75, .08), 0, 0))
def glide(p, x, e, t): return put({**p, **{j: lerp(p[j], (0, 0, 0), e) for j in ('fore.l', 'fore.r', 'foretip.l', 'foretip.r') if j in p}}, hip=(.5 * sin(x * math.tau) * e, .25 * e, -.22 * e * sin(x * math.pi)), hips=(12 * e * math.cos(x * math.pi), 26 * sin(x * math.tau) * e, 30 * sin(x * math.tau) * e), head=(-8 * e, 20 * sin(x * math.tau) * e, 0))
def shake(p, x, e, t): k = sin(t * 34) * math.exp(-((x - .5) / .20) ** 2); return put(p, hips=(-14 * e, 0, 12 * k), head=(12 * e, 16 * k, 18 * k), hip=(0, -.10 * e, .12 * e))
def puff(p, x, e, t): k = pulse(x, .30, .08) - .5 * pulse(x, .48, .08); return put(p, hip=(0, 0, .16 * smooth(x / .4) * (1 - smooth((x - .5) / .5)) - .05 * k), bag=(3 * k, 0, 5 * sin(t * 9) * e), pot=(9 * sin(t * 7) * e, 0, 7 * sin(t * 6) * e), hips=(-2 * k, 0, 0))
def survey(p, x, e, t): return put(p, hips=(5 * e, 34 * sin(x * math.tau) * e, 0), pot=(6 * e, 0, 8 * math.cos(x * math.tau) * e), hip=(.12 * sin(x * math.tau) * e, 0, -.05 * e))
def stalks(p, x, e, t): return put(p, neck=(-22 * e, 26 * sin(x * math.tau) * e, 0), head=(-14 * e, 18 * sin(x * math.tau + .6) * e, 12 * sin(x * 8) * e), fronts=(-9 * e, 0, 0), shell=(3 * sin(t * 6) * e, 0, 0))
def burp(p, x, e, t): k = pulse(x, .5, .06); return put(p, shell=(9 * e - 20 * k, 0, 4 * sin(t * 22) * pulse(x, .6, .1)), neck=(14 * e - 20 * k, 0, 0), head=(6 * e, 0, 0), hip=(0, 0, -.03 * e + .05 * k))
def shudder(p, x, e, t): k = sin(t * 38) * math.exp(-((x - .4) / .22) ** 2); return put(p, hips=(2.6 * k, 0, 3.6 * k), hip=(0, 0, .03 * abs(k)))
def aim(joint, up, side=0): return lambda p, x, e, t: put(p, **{joint: (up * e * (1 + .12 * sin(x * 16)), side * sin(x * math.tau) * e, 0)}, hips=(-.8 * e, side * .2 * sin(x * math.tau) * e, 0))
def tense(p, x, e, t): k = env(x, .55, .10); return put(p, horn_l=(0, -7 * k, 0), horn_r=(0, 7 * k, 0), bow=(-5 * k, 7 * sin(x * math.tau) * e, 0), hips=(.8 * sin(t * 34) * pulse(x, .93, .05), 0, 0))
BEASTS = dict(harborshell=((hide, 3.0), (snort, 2.0)), thunderram=((snort, 1.8), (stamp, 2.0)), gloomstag=((stamp, 2.0), (snort, 1.8)), brinewing=((glide, 3.2), (shake, 1.6)), stormroc=((shake, 1.8), (glide, 3.4)), lullwing=((glide, 2.8), (shake, 1.6)), slagdrifter=((puff, 2.4), (survey, 3.4)), sporelobber=((stalks, 3.4), (burp, 1.8)),
	conchbreaker=((aim('barrel', -13, 0), 2.8), (shudder, 1.4)), kilnhurler=((shudder, 1.6), (aim('arm', 15), 2.2)), boltwain=((tense, 2.8), (shudder, 1.4)))

def alive(name, actor, clips):
	"""His `Idle_A` made a long lap (three of what it was, or so) with two things in it"""
	many = {**PEOPLE, **BEASTS}.get(name)
	if not many: return clips
	for c in clips:
		if c.name != 'Idle_A': continue
		was, one = c.fn, c.long; seed = sum(ord(q) * (i + 3) for i, q in enumerate(name)) % 97 / 97; laps = max(2, round(16.2 / one)); long = one * laps; gap = long / 2; a0 = 1.2 + 2.0 * seed; at = (a0, a0 + gap + (.6 if seed > .5 else -.6)); human = not isinstance(actor, Puppet); b = actor.base
		def fn(t, was=was, one=one):
			p = was(t % one)
			for (what, wide), a in zip(many, at):
				if a < t < a + wide:
					x = (t - a) / wide; e = env(x)
					if human:
						full = {**{k: b[k] for k in ('rh', 'lh', 'hed', 'cst', 'spn', 'hip', 'hipr')}, **p}; k = 1 - e * .8; full['hed'] = lerp(b['hed'], full['hed'], k); p = {**p, 'hed': full['hed'], **what(full, b, x, e, t)}
					else: p = {**p, **what(p, x, e, t)}
			return p
		c.fn, c.long = fn, long; c.fps = 30 if 'fore.l' in clips_joints(actor) and name in ('brinewing', 'stormroc', 'lullwing') else 15
	return clips
def clips_joints(actor): return actor.rig.names
