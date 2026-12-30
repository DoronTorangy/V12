"""
What the face of a hero does by itself. He has two joints for it, which any clip may turn, said in its pose:

	jaw=(degrees,)          the lower jaw with its lip, its teeth and the beard: 0 shut, 14 speaking loudly, 26 shouting
	lids=(degrees, 0, 0)    both upper lids: 0 as he looks, `SHUT` closed, less than nothing: eyes wide open

He blinks while he stands (`Idle_A`) and speaks, shuts his eyes when he is struck and when he dies. And he has a clip `talk`: his rest, with the
jaw going in phrases, the head and the free hand with it. The client plays it by itself for whoever says a line, in the portrait box and in
a cinematic (docs/ui/portraits.md); a cinematic may play it on a unit as any other clip.
"""
import math
from motion import Clip, add, smooth

# how far the lids turn until they are closed, in degrees
SHUT = 46
# a clip that comes round sooner than this has no blink: it would be seen to be the same one
LEAST = 2.5
BLINK = .24


def seed_of(name): return sum(ord(letter) * (place + 3) for place, letter in enumerate(name)) % 97 / 97


def bell(t, at, wide): return math.exp(-((t - at) / wide) ** 2)


def blinks(name, long):
	"""When he blinks in a lap of `long` seconds: every three to five seconds, now and then twice at once"""
	seed, times, t = seed_of(name), [], .7 + 1.4 * seed_of(name[::-1])
	while t < long - BLINK:
		times.append(t)
		if len(times) % 3 == 2: times.append(t + .34)
		t += 2.9 + 1.9 * ((seed * 7.3 + len(times) * .618) % 1)
	return [at for at in times if at < long - BLINK]


def closed(times, t):
	"""How far the lids are down at `t`: down fast, up slower"""
	much = 0.0
	for at in times:
		x = (t - at) / BLINK
		if 0 < x < 1: much = max(much, smooth(x / .35) * (1 - smooth((x - .50) / .50)))
	return much


def talk(name, actor, clips):
	"""A clip `talk`, from his rest: three phrases, a breath between them"""
	rest = next(c for c in clips if c.name == 'Idle_A')
	seed, long, base = seed_of(name), rest.long, actor.base
	phrases = ((.02, .36), (.42, .60), (.68, .95))
	def fn(t, was=rest.fn):
		pose = dict(was(t))
		x = t / long
		voice = sum(smooth((x - a) / .03) * (1 - smooth((x - b + .04) / .04)) for a, b in phrases)
		turn = lambda times, shift=0.0: math.sin(math.tau * (times * x + shift + seed))
		syllable = max(0.0, .55 * turn(21) + .45 * turn(13, .2) + .22)
		stress = sum(bell(x, at, .035) for at in (.10, .27, .47, .74, .88))
		pose['jaw'] = (tuple(base.get('jaw', (0,)))[0] + voice * (2 + 12 * syllable + 4 * stress),)
		head = pose.get('hed', base.get('hed', (0, 0, 0)))
		pose['hed'] = add(head, (5 * stress * voice + 1.5 * turn(5) * voice, 5 * turn(2) * voice, 3 * turn(3, .3) * voice))
		if 'lh' in pose: pose['lh'] = add(pose['lh'], (.03 * stress, .12 * stress + .05 * voice, .16 * stress + .05 * voice))
		return pose
	return Clip('talk', long, fn, loop=True)


def own(name, clips):
	"""His lids, in every clip that is long enough to have a blink in it, or that hurts"""
	for clip in clips:
		if clip.name == 'Hit_A': lids = lambda t, long=clip.long: SHUT * smooth(t / .06) * (1 - smooth((t - long * .55) / (long * .3)))
		elif clip.name.startswith('Death'): lids = lambda t, long=clip.long: SHUT * smooth((t / long - .30) / .30)
		elif clip.loop and clip.long >= LEAST: lids = lambda t, times=blinks(name, clip.long): SHUT * closed(times, t)
		else: continue
		clip.fn = lambda t, was=clip.fn, lids=lids: {**was(t), 'lids': (lids(t), 0, 0)}
