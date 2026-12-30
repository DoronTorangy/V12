"""What the Dreadmarrow hold: grown, not made, and none of it quite dead. Its grip at the origin, standing up, a blade's edge to +X, its front to -Y (`gear.py`)"""
import math

import numpy as np

from brush import noise, span
from clay import Clay, clouds, web
from demon import AMBER, AMBERHOT, burning, horned, toothed
from form import V, tube
from model import unit


class Held:
	"""(what the shapes of `demon` ask for, of a thing in the hand)"""
	def __init__(self, m):
		self.m = m


def spine_paint(seed=0, ember=.7):
	"""Bone burnt grey, pitted, sinew drying on it, a glow in its deepest pits"""
	def paint(c):
		c.lay('#8b7f74')
		c.lay('#3c3236', span(clouds(c.p, .07, seed, 3), .40, .75) * .85)
		c.lay('#c9bda6', span(c.bend, .10, .75) * .75)
		c.lay('#171116', span(-c.bend, .08, .70) * .90)
		grain = np.abs(clouds(c.p, .016, seed + 2, 2, stretch=(1, 1, 4)) - .5)
		lines = np.exp(-((grain / .03) ** 2))
		c.lay('#2a2125', lines * .5)
		pits = span(clouds(c.p, .020, seed + 4, 2), .66, .78)
		c.lay('#0f0a0e', pits * .8)
		c.lay('#171116', span(c.open, .45, .15) * .8)
		if ember:
			burning(c, web(c.p, .10, seed + 6, .05) * span(clouds(c.p, .2, seed + 7, 2), .50, .62) * ember)
		c.relief(-lines * .0012 - pits * .003, 1.0)
	return paint


def vow_cleaver(m):
	"""Skarneth's: a long jaw without a skull, that chews when nobody is looking. It has one eye"""
	from demon import horn
	from demonparts import eyes
	k = Held(m)
	k.m.tall = 1.8
	clay = Clay(m, .0095, 'cleaver', mirror=False)
	# the haft: a backbone
	line = [V(-.01, 0, -.46), V(.0, 0, -.22), V(.0, 0, .0), V(.004, 0, .22), V(.0, 0, .40)]
	clay.muscle(line, [.015, .017, .0175, .018, .026], 'root', .02)
	for t in np.linspace(-.44, .36, 15):
		if abs(t) > .075:
			clay.ball((.0, .004, t), (.025, .027, .015), 'root', .010)
	# the blade: a jaw as long as an arm, hooked, with holes in it
	back = [V(-.02, 0, .36), V(-.075, 0, .56), V(-.085, 0, .82), V(-.040, 0, 1.08), V(.050, 0, 1.30), V(.175, 0, 1.44)]
	clay.muscle(back, [.036, .040, .038, .036, .028, .010], 'root', .03, flat=((0, 1, 0), .62))
	edge = [V(.03, 0, .40), V(.045, 0, .60), V(.040, 0, .84), V(.070, 0, 1.06), V(.130, 0, 1.24), V(.185, 0, 1.42)]
	clay.muscle(edge, [.030, .036, .034, .032, .024, .010], 'root', .03, flat=((0, 1, 0), .40))
	clay.ball((-.015, 0, .50), (.070, .026, .085), 'root', .03)
	clay.muscle([V(-.03, 0, .72), V(.02, 0, .74)], [.022, .018], 'root', .02, flat=((0, 1, 0), .5))
	clay.muscle([V(-.03, 0, .97), V(.03, 0, .99)], [.022, .018], 'root', .02, flat=((0, 1, 0), .5))
	clay.muscle([V(.03, 0, 1.18), V(.08, 0, 1.15)], [.018, .014], 'root', .02, flat=((0, 1, 0), .5))
	for z in (.62, .80, .92):
		clay.ball((-.115, 0, z), (.020, .016, .030), 'root', .02)
	# the socket of its eye
	for y in (-1, 1):
		clay.ball((-.012, y * .022, .505), (.040, .014, .034), 'root', .012)
		clay.hollow_ball((-.012, y * .040, .505), (.024, .018, .017), .006)
	clay.skin(spine_paint(3), 2100, fine=1.0, share='blade')
	eyes(k, (-.012, -.020, .505), (.022, .014, .016), 0, bones=None, mirror=False, share='eye')
	eyes(k, (-.012, .006, .505), (.022, -.028, .016), 0, bones=None, mirror=False, share='eye')
	# the teeth: along the edge, longer to the hook
	rail = tube([tuple(p) for p in edge], [(0, .01, .01), (1, .01, .01)], front=(0, -1, 0))
	for number, t in enumerate(np.linspace(.06, .93, 15)):
		at, way = rail.at(t), rail.way(t)
		out = unit(np.cross(V(0, 1, 0), way))
		out = out * (1 if out[0] > 0 else -1)
		long = (.075 + .045 * math.sin(number * 2.1)) * (1.15 if number % 3 == 1 else .85)
		horn(k, [at + out * .010, at + out * (.02 + long * .5) + way * long * .12, at + out * (.015 + long) - way * long * .22], .0125, None, toothed, mirror=False, share='tooth', flat=.6, sides=6, lines=5, fine=1.2)
	for z, long in ((.60, .13), (.78, .16), (.96, .12)):
		at = V(np.interp(z, [.56, .82, 1.08], [-.095, -.105, -.06]), 0, z)
		horn(k, [at + V(.02, 0, 0), at + V(-long * .5, 0, long * .30), at + V(-long * .85, 0, long)], .015, None, horned, mirror=False, share='spur', sides=6, lines=6)
	horn(k, [V(-.01, 0, -.44), V(-.015, 0, -.52), V(.02, 0, -.62)], .020, None, horned, mirror=False, share='foot', sides=6, lines=6)
	# (a strap of someone, where he holds it)
	def strap(c):
		from stuff import leather, metres
		leather(c, '#5a3a34')
		c.flat()
		x, y = metres(c)
		turn = np.abs(np.mod((y + x * .35) / .022, 1) - .5) * 2
		c.lay('#1c1012', span(turn, .70, .98) * .9)
		c.high = c.high + .003 * (1 - turn)
	m.surf(tube([(.0, 0, -.085), (.0, 0, .0), (.0, 0, .085)], [(0, .021, .021), (.5, .0225, .0225), (1, .021, .021)]), 8, 4, strap, None, fine=.8, off=(0, 0, None))
	# (as long as he is to the shoulder, and thicker than a blade has to be: it is a jaw)
	m.pieces = [dict(piece, p=piece['p'] * V(1.16, 1.32, 1.16)) for piece in m.pieces]


def marrow_needle(m):
	"""The Bonewright's: a leg bone and a horn, ground to a needle as long as a man; through its eye goes what holds a soul in, and it shines"""
	from demon import horn
	k = Held(m)
	k.m.tall = 1.9
	clay = Clay(m, .0085, 'needle', mirror=False)
	clay.muscle([V(0, 0, -.62), V(.006, 0, -.30), V(0, 0, .0), V(-.004, 0, .34), V(0, 0, .66)], [.017, .015, .0165, .015, .022], 'root', .02)
	clay.ball((.018, 0, .70), (.026, .024, .030), 'root', .02)
	clay.ball((-.018, 0, .70), (.026, .024, .030), 'root', .02)
	# (its eye: two bones that part and meet)
	for side in (1, -1):
		clay.muscle([V(side * .014, 0, .72), V(side * .056, 0, .84), V(side * .050, 0, .98), V(side * .008, 0, 1.10)], [.016, .017, .016, .015], 'root', .015)
	clay.muscle([V(0, 0, 1.08), V(.004, 0, 1.24), V(0, 0, 1.42)], [.020, .014, .004], 'root', .02)
	clay.skin(spine_paint(21, .4), 1500, fine=1.0, share='needle')
	horn(k, [V(0, 0, -.60), V(.004, 0, -.74), V(-.02, 0, -.92)], .017, None, horned, mirror=False, share='foot', sides=6, lines=7)
	for z, turn in ((.62, .4), (.55, 2.6), (.48, 4.4)):
		out = V(math.cos(turn), math.sin(turn), 0)
		horn(k, [V(0, 0, z) + out * .008, V(0, 0, z + .03) + out * .05, V(0, 0, z + .09) + out * .07], .010, None, toothed, mirror=False, share='thorn', sides=5, lines=4)

	def thread(c):
		c.flat()
		c.lay(AMBER)
		c.lay(AMBERHOT, span(np.abs(c.u - .5), .30, .05))
		c.shines(1.0)

	turns = np.linspace(0, 1, 60)
	wound = [(math.sin(t * math.tau * 7) * (.012 + .040 * math.sin(math.pi * min(t * 1.4, 1))), math.cos(t * math.tau * 7) * .026, .70 + .40 * t) for t in turns]
	m.surf(tube(wound, [(0, .0045, .0045), (1, .0035, .0035)]), 4, 64, thread, None, share='thread', fine=.5)
	loose = [(.050, .0, .90), (.12, .02, .86), (.15, .01, .70), (.11, -.02, .52), (.13, -.01, .36)]
	m.surf(tube(loose, [(0, .0045, .0045), (1, .0015, .0015)]), 4, 12, thread, None, share='thread', fine=.5)


def broken_oath(m):
	"""What the Promisebound was knighted with. He has not let go of it. It is rusted, notched, and snapped off a hand short of its point"""
	from stuff import leather, metres
	outline = [(-.030, .10), (.030, .10), (.028, .40), (.019, .43), (.027, .47), (.025, .66), (.013, .78), (.017, .70), (-.004, .745), (-.012, .71), (-.026, .66), (-.027, .50), (-.018, .47), (-.028, .43)]

	def blade(c):
		c.lay('#7d7a7c')
		c.lay('#3c3438', span(noise(c.x, c.y, .10, 31, 4), .42, .75) * .8)
		c.lay('#7a4428', span(noise(c.x, c.y, .055, 32, 4), .54, .70) * .8)
		c.lay('#d8d8d8', span(np.abs(c.x), .019, .025) * .55)
		c.lay('#221a1e', np.exp(-((c.x / .0055) ** 2)) * span(c.y, .70, .60) * .8)
		c.high = c.high - .003 * np.exp(-((c.x / .006) ** 2))
		c.lay('#1a0f10', span(c.y, .64, .74) * .8)
		burning(c, np.exp(-(((c.y - .665 - .02 * np.sin(c.x * 160)) / .010) ** 2)) * .9)
		c.metal = c.metal + .5

	m.poly(outline, .013, blade, share='blade')

	def iron(c):
		c.flat()
		x, y = metres(c)
		c.lay('#5a565a')
		c.lay('#6e3e26', span(noise(x, y, .03, 33, 3), .48, .70) * .8)
		c.lay('#a8a4a2', span(np.abs(c.u - .5), .08, .0) * .5)
		c.metal = c.metal + .5

	def grip(c):
		leather(c, '#4a3026')
		c.flat()

	m.surf(tube([(0, 0, -.10), (0, 0, .10)], [(0, .015, .013), (.5, .017, .015), (1, .015, .013)]), 7, 3, grip, None, share='grip', fine=.8)
	m.surf(tube([(-.115, 0, .085), (-.05, 0, .098), (.05, 0, .098), (.125, 0, .112)], [(0, .015, .012), (.5, .011, .012), (1, .015, .012)], front=(0, 0, 1)), 6, 7, iron, None, share='guard', fine=1.0)
	m.surf(tube([(0, 0, -.150), (0, 0, -.140), (0, 0, -.115), (0, 0, -.092), (0, 0, -.088)], [(0, .004, .004), (.25, .024, .017), (.6, .027, .019), (1, .012, .012)]), 8, 5, iron, None, share='pommel', fine=1.0)


def grief_maul(m):
	"""The Dreadhulk's: a thigh bone, and on the end of it a clump of the skulls it has opened, run together in its own heat"""
	from demon import horn
	from demonparts import spike_of_bone
	k = Held(m)
	k.m.tall = 2.6
	clay = Clay(m, .0170, 'maul', mirror=False)
	clay.muscle([V(.02, 0, -.72), V(.0, 0, -.34), V(0, 0, 0), V(-.01, 0, .50), V(0, 0, 1.06)], [.046, .036, .036, .044, .070], 'root', .04)
	clay.ball((.040, .02, -.76), (.052, .050, .050), 'root', .03)
	clay.ball((-.030, -.02, -.76), (.052, .050, .050), 'root', .03)
	clay.ball((0, 0, 1.32), (.20, .19, .25), 'root', .06)
	spots = []
	for number in range(11):
		turn = number * 2.399
		z = 1.12 + .44 * (number / 10)
		round_ = .235 * math.sqrt(max(1 - ((z - 1.32) / .34) ** 2, .1))
		out = V(math.cos(turn), math.sin(turn), .5 * (z - 1.32) / .2)
		out = unit(out)
		at = V(math.cos(turn) * round_, math.sin(turn) * round_, z)
		size = .108 + .020 * math.sin(number * 3.7)
		spots.append((at, out, size))
		across = unit(np.cross(V(0, 0, 1), out))
		up = np.cross(out, across)
		clay.ball(at, (size, size * 1.12, size * 1.05), 'root', .025, (across, out, up))
		clay.muscle([at + out * size * .75 - up * size * .55, at + out * size * .62 - up * size * 1.15], [size * .52, size * .40], 'root', .03)
		for side in (1, -1):
			clay.hollow_ball(at + out * size * 1.02 + across * side * size * .40 + up * size * .02, (size * .27, size * .30, size * .25), .008, (across, out, up))
		clay.hollow_ball(at + out * size * 1.10 - up * size * .34, (size * .10, size * .24, size * .16), .006, (across, out, up))
		clay.hollow_ball(at + out * size * 1.05 - up * size * .92, (size * .38, size * .22, size * .085), .006, (across, out, up))
	bone = spine_paint(41, .5)

	def paint(c):
		bone(c)
		# (what is in there looks out)
		lit = np.zeros(c.p.shape[:-1])
		for at, out, size in spots:
			across = unit(np.cross(V(0, 0, 1), out))
			up = np.cross(out, across)
			for side in (1, -1):
				socket = at + out * size * .92 + across * side * size * .40 + up * size * .02
				lit = np.maximum(lit, span(np.linalg.norm(c.p - socket, axis=-1), size * .27, size * .10))
		c.lay('#0c0708', span(lit, .0, .4) * .9)
		burning(c, lit * .9)
		c.lay('#3a1a18', span(clouds(c.p, .16, 43, 3), .52, .72) * span(c.p[..., 2], 1.0, 1.15) * .55)

	clay.skin(paint, 3400, fine=.8, share='maul')
	for number, (turn, z, long) in enumerate(((.5, 1.50, .24), (2.0, 1.28, .26), (3.3, 1.46, .22), (4.4, 1.20, .24), (5.5, 1.36, .28), (1.2, 1.10, .20))):
		out = unit(V(math.cos(turn), math.sin(turn), (z - 1.30) * 1.6))
		foot = V(0, 0, z) + out * .20
		horn(k, [foot, foot + out * long * .6 + V(0, 0, .02), foot + out * long * 1.15 - V(0, 0, .03)], .040, None, spike_of_bone, mirror=False, share='maul spike', sides=7, lines=6, fine=.8, root=.9)
	horn(k, [V(0, 0, 1.54), V(.02, 0, 1.70), V(-.02, 0, 1.90)], .046, None, spike_of_bone, mirror=False, share='maul spike', sides=7, lines=6, fine=.8)

	def wrapped(c):
		from stuff import leather, metres
		leather(c, '#4a2c28')
		c.flat()
		x, y = metres(c)
		turn = np.abs(np.mod((y + x * .3) / .05, 1) - .5) * 2
		c.lay('#160c0e', span(turn, .72, .98) * .9)
		c.high = c.high + .005 * (1 - turn)

	m.surf(tube([(0, 0, -.22), (0, 0, 0), (0, 0, .24)], [(0, .046, .046), (.5, .047, .047), (1, .050, .050)]), 9, 5, wrapped, None, fine=.6, share='wrapping', off=(0, 0, None))


def drowned_crownblade(m):
	"""The great sword of the kings of Brinehold. Orsen's is a copy, made from a painting of this one"""
	from stuff import leather, metres
	shape = [(-.046, .16), (.046, .16), (.050, .40), (.040, .62), (.046, .78), (.054, .96), (.050, 1.12), (.030, 1.28), (.0, 1.42), (-.030, 1.28), (-.050, 1.12), (-.054, .96), (-.043, .86), (-.036, .835), (-.046, .80), (-.040, .62), (-.050, .40)]

	def blade(c):
		c.lay('#7f9496')
		c.lay('#3e5456', span(noise(c.x, c.y * .4, .10, 51, 4), .42, .75) * .8)
		c.lay('#7a4a2c', span(noise(c.x, c.y * .5, .06, 52, 4), .56, .72) * .75)
		c.lay('#5f9484', span(noise(c.x, c.y, .035, 53, 3), .60, .76) * .7)
		half = np.interp(c.y, (.16, .40, .62, .96, 1.12, 1.28, 1.42), (.046, .050, .040, .054, .050, .030, .0))
		c.lay('#e4ecea', span(half - np.abs(c.x), .012, .005) * .75)
		groove = np.exp(-((np.abs(c.x) / .010) ** 2)) * span(c.y, 1.20, 1.10)
		c.lay('#1c2628', groove * .8)
		c.high = c.high - .004 * groove
		# (waves were cut down its middle, and light has got into them)
		wave = np.exp(-(((c.x - .0065 * np.sin(c.y * 60)) / .0024) ** 2)) * span(c.y, 1.16, 1.06) * span(c.y, .20, .24)
		burning(c, wave * (.45 + .55 * span(noise(c.x, c.y, .09, 54, 2), .4, .6)))
		c.metal = c.metal + .55

	m.poly(shape, .018, blade, share='blade')

	def brass(c):
		c.flat()
		x, y = metres(c)
		c.lay('#94703c')
		c.lay('#4a7a6a', span(noise(x, y, .030, 55, 4), .48, .70) * .85)
		c.lay('#e8c684', span(np.abs(c.u - .5), .09, .0) * .55)
		c.lay('#2a1c10', span(np.abs(c.v - .5), .47, .50) * .6)
		c.metal = c.metal + .6

	def grip(c):
		leather(c, '#2c3a3c')
		c.flat()
		x, y = metres(c)
		turn = np.abs(np.mod((y + x * .3) / .022, 1) - .5) * 2
		c.lay('#0e1416', span(turn, .72, .98) * .9)

	m.surf(tube([(0, 0, -.20), (0, 0, .13)], [(0, .015, .014), (.5, .018, .017), (1, .016, .015)]), 7, 4, grip, None, share='grip', fine=.8)
	# (its guard: two waves that break outward)
	for side in (1, -1):
		curl = [(0, 0, .145), (side * .08, 0, .150), (side * .155, 0, .185), (side * .195, 0, .245), (side * .180, 0, .290), (side * .148, 0, .280), (side * .150, 0, .250)]
		m.surf(tube(curl, [(0, .020, .017), (.4, .018, .014), (.8, .012, .010), (1, .003, .003)]), 7, 14, brass, None, share='guard', fine=1.1)
	m.surf(tube([(0, 0, -.275), (0, 0, -.262), (0, 0, -.235), (0, 0, -.205), (0, 0, -.192)], [(0, .004, .004), (.25, .026, .022), (.6, .032, .027), (1, .015, .015)]), 9, 6, brass, None, share='pommel', fine=1.1)

	def shell(c):
		c.flat()
		c.lay('#c4bba4')
		c.lay('#7a705e', span(np.abs(np.mod(c.u * 8, 1) - .5), .25, .5) * .8)
		c.lay('#14100e', span(c.v, .86, .97))

	for x, z, y, size in ((.030, .235, -.012, .019), (.048, .215, -.010, .014), (.022, .27, -.010, .011), (-.028, .52, -.010, .013), (-.018, .49, -.010, .010), (.030, .90, -.010, .012), (.0, .20, .012, .018), (-.02, .23, .010, .013), (.02, .70, .010, .013)):
		go = -1 if y < 0 else 1
		m.surf(tube([(x, y * .4, z), (x, y + go * size * .5, z), (x, y + go * size, z)], [(0, size, size), (.7, size * .62, size * .62), (1, size * .40, size * .40)], front=(0, 0, 1)), 7, 3, shell, None, share='barnacle', fine=1.0)


makers = {make.__name__: make for make in (vow_cleaver, marrow_needle, broken_oath, grief_maul, drowned_crownblade)}
