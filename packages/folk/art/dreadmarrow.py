"""
The Dreadmarrow: what came through the gates. The great ones (`skarneth`, `dreadhulk`, the heroes) stand, tall and lean and burnt, in armour that grew
out of them; the common ones have arms, claws and a burning look, and end in smoke. Modelled in clay (`clay.py`), in the stuffs of `demon.py`,
moved by clips of their own (`demonclips.py`). What they hold is in `demongear.py`. Here is the first of them; the common ones are in
`dreadbrood.py`, the other great ones and those who serve them in `dreadlords.py`.
"""
import math

import numpy as np

import demonclips
import dreadbrood
import dreadlords
from brush import mix, span
from clay import clouds
from demon import Demon, burning, charred, grown, horn, lamed, leaf, toothed
from demonparts import arm_bones, bony_limb, charred_relief, claws, burning_limb, cold_fire, eyes, fingers, lids, old_cloth, rags, skin_of_wing
from form import V, tube
from model import unit

people = {**dreadbrood.people, **dreadlords.people}


def person(make):
	people[make.__name__] = make
	return make


# ------------------------------------------------------------ the first of them
@person
def skarneth():
	"""Skarneth the Promisemaker: he keeps every bargain to the letter. Tall and burnt, one wing left to him, a pale cold fire behind his head, and never in a hurry"""
	k = Demon('skarneth', size=2048 if demonclips.FULL else 1024, ankle=.34, shin=.50, thigh=.50, hipwide=.125, waist=.13, belly=.21, chest=.33, neck=.12, head=.29, shoulder=.325, collar=.115, upper=.39, fore=.41, hand=.23, foot=.30, toe=.15, arm=62, stoop=.17, crane=.10, feet=.06, wide=.78, deep=.80)
	m, r = k.m, k.rig
	k.move('lowerleg', .160, -.150, .86)
	k.move('foot', .185, .130, .34)
	k.move('toes', .190, -.075, .070)
	for s, x in (('.l', 1), ('.r', -1)):
		r.ends['toes' + s] = type(r['hips'])((x * .195, -.28, .03))
	hips, spine, chest, neck, head = (k.J(j) for j in ('hips', 'spine', 'chest', 'neck', 'head'))
	shoulder, elbow, wrist = (k.J(j + '.l') for j in ('upperarm', 'lowerarm', 'hand'))
	hip, knee, hock, toes = (k.J(j + '.l') for j in ('upperleg', 'lowerleg', 'foot', 'toes'))
	eye = head + V(0, -.074, .158)
	k.joint('lids', 'head', tuple(eye), tuple(eye + V(0, -.05, 0)))
	k.joint('tailroot', 'hips', tuple(hips + V(0, .07, -.02)), tuple(hips + V(0, .25, -.10)))

	body(k, hips, spine, chest, neck, head, shoulder, elbow, wrist, hip, knee, hock, toes)
	face(k, head, eye)
	wing(k, chest)
	tail(k, hips)
	hands(k)
	mantle(k, hips)
	cold_fire(k, head + V(0, .170, .120), high=1.50, wide=.25, spread=1.75)
	k.has_talk = True
	return k.done([('vow_cleaver', 'handslot.r')], demonclips.lord(r))


def body(k, hips, spine, chest, neck, head, shoulder, elbow, wrist, hip, knee, hock, toes):
	clay = k.clay(.0085)
	top = neck[2]
	trunk_bones = [(0, 'hips'), (.30, 'spine'), (.62, 'chest'), (1, 'chest')]
	# the trunk: a cage of ribs over a waist drawn in to the spine
	clay.ball(hips + V(0, .010, .005), (.120, .085, .095), 'hips', .05)
	clay.muscle([hips + V(0, .015, 0), spine + V(0, .012, .06), chest + V(0, .0, .0)], [.078, .066, .085], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .06, flat=((0, 1, 0), .85))
	clay.ball(chest + V(0, .008, .13), (.176, .130, .210), 'chest', .05, ((1, 0, 0), (0, .97, .22), (0, -.22, .97)))
	clay.muscle([chest + V(.012, -.105, .25), chest + V(.072, -.125, .20), chest + V(.150, -.060, .17)], [.030, .046, .030], 'chest', .04, both=True)
	clay.muscle([chest + V(.03, .10, .30), chest + V(.10, .115, .16), chest + V(.085, .085, -.02)], [.040, .055, .030], 'chest', .05, both=True)
	for number in range(6):
		drop = .165 - number * .052
		wide = .150 - .006 * abs(number - 1) - .010 * max(number - 3, 0)
		clay.muscle([chest + V(.022, .118, drop + .05), chest + V(wide * .86, .070, drop + .035), chest + V(wide, -.010, drop), chest + V(wide * .74, -.088, drop - .045), chest + V(.030, -.118 + .010 * number, drop - .035 - .006 * number)], [.010, .013, .0125, .012, .008], 'chest' if number < 4 else 'spine', .013, both=True)
	# (the belly's cords, the crest of the hip)
	clay.muscle([chest + V(.026, -.095, -.03), spine + V(.028, -.070, .05), hips + V(.030, -.078, .02)], [.020, .019, .014], trunk_bones[::-1], .018, both=True)
	clay.muscle([hips + V(.055, -.075, .015), hips + V(.108, -.030, .060), hips + V(.080, .070, .055)], [.014, .022, .018], 'hips', .02, both=True)
	# (his backbone stands out of him)
	for number, t in enumerate(np.linspace(0, 1, 13)):
		z = hips[2] + .02 + (top - hips[2] - .02) * t
		y = np.interp(z, [hips[2], spine[2] + .06, chest[2] + .12, top], [.098, .082, .128, .062])
		joint = 'hips' if z < spine[2] else 'spine' if z < chest[2] else 'chest'
		clay.ball((0, y, z), (.017, .024, .015), joint, .014)
	# (the slab that carries the shoulders: from the breast and from the back out to the arm)
	clay.muscle([chest + V(.06, -.02, .235), chest + V(.18, -.01, .245), shoulder + V(-.01, .0, .005)], [.098, .094, .078], [(0, 'chest'), (.7, 'chest'), (1, 'shoulder.l')], .06, both=True)
	# the neck: long, all cords
	clay.muscle([chest + V(0, -.01, .28), neck + V(0, .006, .02), head + V(0, .035, .09)], [.075, .050, .048], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .05)
	clay.muscle([chest + V(.018, -.075, .285), neck + V(.030, -.052, .035), head + V(.050, .010, .075)], [.011, .014, .012], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .012, both=True)
	clay.muscle([shoulder + V(-.02, .02, .02), neck + V(.075, .035, -.035), head + V(.030, .055, .075)], [.028, .032, .018], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .04, both=True)
	clay.muscle([chest + V(.016, -.092, .265), chest + V(.10, -.075, .292), shoulder + V(.01, -.025, .035)], [.010, .012, .012], 'chest', .014, both=True)
	# the arms: long and dry, every muscle drawn
	clay.ball(shoulder + V(.012, 0, -.015), (.086, .086, .094), 'upperarm.l', .045, both=True)
	arm = [shoulder + V(-.04, 0, .0), shoulder + (elbow - shoulder) * .35, elbow, elbow + (wrist - elbow) * .30, wrist]
	clay.muscle(arm, [.070, .066, .046, .056, .034], arm_bones('.l'), .04, both=True)
	way = unit(elbow - shoulder)
	clay.muscle([shoulder + way * .10 + V(0, -.028, .0), shoulder + way * .22 + V(0, -.036, .0), elbow + V(0, -.018, .02)], [.026, .042, .018], 'upperarm.l', .02, both=True)
	clay.muscle([shoulder + way * .08 + V(0, .030, 0), shoulder + way * .20 + V(0, .036, 0), elbow + V(0, .024, .0)], [.028, .039, .020], 'upperarm.l', .02, both=True)
	fore = unit(wrist - elbow)
	clay.muscle([elbow + V(.018, -.012, .0), elbow + fore * .14 + V(.026, -.010, .0), wrist + V(.008, 0, 0)], [.028, .035, .013], 'lowerarm.l', .02, both=True)
	clay.ball(elbow + V(0, .030, -.004), (.018, .026, .022), 'lowerarm.l', .02, both=True)
	# the legs: a beast's, that stands on its toes
	leg = [(0, 'hips'), (.10, 'upperleg.l'), (.42, 'upperleg.l'), (.56, 'lowerleg.l'), (1, 'lowerleg.l')]
	clay.muscle([hip + V(-.01, .0, .02), hip + (knee - hip) * .40 + V(.006, -.020, 0), knee, knee + (hock - knee) * .35 + V(0, .012, 0), hock], [.094, .096, .058, .056, .036], leg, .05, both=True)
	clay.muscle([hip + V(.03, -.035, -.06), hip + (knee - hip) * .5 + V(.022, -.050, 0), knee + V(.008, -.028, .035)], [.030, .044, .020], 'upperleg.l', .03, both=True)
	clay.muscle([hip + V(-.02, .06, -.02), hip + (knee - hip) * .5 + V(0, .040, 0), knee + V(0, .035, .0)], [.045, .042, .022], 'upperleg.l', .03, both=True)
	clay.ball(knee + V(0, -.026, .005), (.030, .026, .036), 'lowerleg.l', .02, both=True)
	clay.muscle([knee + V(0, .035, -.03), knee + (hock - knee) * .32 + V(.004, .062, 0), hock + V(0, .020, .06)], [.028, .044, .013], 'lowerleg.l', .025, both=True)
	clay.muscle([knee + V(0, -.020, -.04), hock + V(0, -.012, .02)], [.020, .014], 'lowerleg.l', .02, both=True)
	# (from the hock down: one long bone, then the toes)
	clay.muscle([hock + V(0, .012, .01), hock + (toes - hock) * .5 + V(0, .004, 0), toes + V(0, .01, .012)], [.042, .036, .048], [(0, 'foot.l'), (1, 'foot.l')], .03, both=True)
	clay.muscle([hock + V(0, .030, .02), toes + V(0, .050, .03)], [.016, .014], 'foot.l', .02, both=True)
	k.toes = []
	for turn, long in ((-.55, .86), (-.05, 1.0), (.45, .88)):
		go = V(math.sin(turn), -math.cos(turn), 0)
		first, second, end = toes + go * .10 * long + V(0, 0, .010), toes + go * .17 * long + V(0, 0, -.006), toes + go * .235 * long + V(0, 0, -.036)
		clay.muscle([toes + V(0, .01, .0), first, second, end], [.032, .027, .023, .019], [(0, 'foot.l'), (.3, 'toes.l'), (1, 'toes.l')], .02, both=True)
		clay.ball(first + V(0, 0, .010), .025, 'toes.l', .014, both=True)
		k.toes.append((end, unit(go + V(0, 0, -.25)), V(0, 0, 1)))
	spur = toes + V(-.012, .10, -.020)
	clay.muscle([toes + V(0, .02, .02), spur], [.026, .016], 'foot.l', .02, both=True)
	k.spur = [(spur, unit(V(-.05, 1, -.35)), V(0, 0, 1))]
	armour(clay, k, hips, chest, shoulder, elbow, wrist, hip, knee, hock)

	def paint(c):
		on = c.on('plate')
		charred(c, 1.0, 0, 1.0, .5, .55)
		first = charred_relief(c)
		plates = grown(c, on, 3, wide=.0035, glow=.9)
		# (its upper edge lies dark under the mantle)
		c.lay('#24222b', on * span(c.p[..., 2], chest[2] + .19, chest[2] + .25) * .92)
		heart = np.exp(-((c.p[..., 0] / .012) ** 2)) * span(c.n[..., 1], .2, -.4) * span(c.p[..., 2], chest[2] - .02, chest[2] + .05) * span(c.p[..., 2], chest[2] + .28, chest[2] + .20)
		burning(c, heart * (.55 + .45 * clouds(c.p, .03, 4, 2)) * 1.2)
		# (and down his back, between the knuckles of it)
		back = np.exp(-((c.p[..., 0] / .017) ** 2)) * span(c.n[..., 1], .1, .5) * span(c.p[..., 2], hips[2], hips[2] + .10) * span(c.open, .75, .35)
		burning(c, back * 1.1)
		c.relief(mix(first, plates, on), 1.0)

	clay.skin(paint, 5000, fine=1.0, share='body')
	for s, x in (('.l', 1), ('.r', -1)):
		flip = lambda ends: [(e * V(x, 1, 1), g * V(x, 1, 1), u) for e, g, u in ends]
		claws(k, flip(k.toes), .125, .019, 'toes' + s, .28, 'talon')
		claws(k, flip(k.spur), .085, .014, 'foot' + s, .30, 'talon')
	spikes(k, chest, spine, hips, shoulder, elbow, wrist, knee, hock)


def armour(clay, k, hips, chest, shoulder, elbow, wrist, hip, knee, hock):
	"""Plates that grew out of him, one over another, each drawn out to a point"""
	arm = unit(elbow - shoulder)
	# the breast: a plate each side, split down the middle where he burns
	cut = lambda q: np.maximum.reduce([q[..., 1] + .18, np.abs(q[..., 2] - .28) - .62 + .35 * np.abs(q[..., 0] - .45), .085 - q[..., 0], q[..., 0] - .93])
	clay.shell(chest + V(0, .004, .13), (.178, .142, .215), .013, 'chest', cut, .006, ((1, 0, 0), (0, .97, .22), (0, -.22, .97)), both=True)
	# the shoulders: three, the lowest first, the topmost swept up off him
	out = V(.66, -.08, .75)
	for number, (start, long, radius, wide, rise) in enumerate(((.16, .30, .082, 88, .022), (.02, .30, .098, 92, .034))):
		leaf(k, shoulder + arm * start, shoulder + arm * (start + long), out, (radius, radius * .84), wide, 'upperarm.l', lamed(1.0), rise=rise, share='pauldron', broad=.34, hook=.03 + .02 * number, across=8)
	collar(k, chest, shoulder)
	# the forearm, two, that end over the back of the hand; the shin and the thigh
	fore, shin, thigh = wrist - elbow, hock - knee, knee - hip
	leaf(k, elbow + fore * .02, elbow + fore * .66, V(.55, .30, .75), (.043, .036), 88, 'lowerarm.l', lamed(.9), rise=.014, hook=.012, lines=6)
	leaf(k, elbow + fore * .46, elbow + fore * 1.02, V(.55, .30, .75), (.036, .030), 84, 'lowerarm.l', lamed(.5), rise=.014, hook=.016)
	leaf(k, knee - shin * .06, knee + shin * .60, V(.16, -1, .1), (.050, .042), 84, 'lowerleg.l', lamed(.9), rise=.012, hook=.010, share='greave', lines=6)
	leaf(k, knee + shin * .44, knee + shin * 1.0, V(.16, -1, .1), (.044, .034), 76, 'lowerleg.l', lamed(.5), rise=.012, hook=.014, share='greave')
	leaf(k, hip + thigh * .06, hip + thigh * .58, V(.85, -.52, 0), (.086, .074), 62, 'upperleg.l', lamed(.7), rise=.018, hook=.014, share='cuisse', lines=6)
	leaf(k, hip + thigh * .42, hip + thigh * .90, V(.72, -.68, 0), (.074, .056), 60, 'upperleg.l', lamed(.5), rise=.018, hook=.016, share='cuisse')
	# (a girdle of them over the hips)
	for turn, long in ((.62, .20), (1.25, .25), (1.95, .22)):
		out = V(math.sin(turn), -math.cos(turn), 0)
		leaf(k, hips + V(0, .01, .085), hips + V(0, .01, .085 - long), out, (.108, .150), 36, 'hips', lamed(.6), rise=.03, hook=.02, share='tasset', across=4, broad=.45)


def collar(k, chest, shoulder):
	"""A mantle of plates, thick as slates on a roof, from his neck over both shoulders and down his back: it is what is seen of him from above"""
	neck = chest + V(0, .015, .300)
	for row, (many, start, long, drop, wide, lift) in enumerate(((5, .120, .350, .125, .125, .030), (5, .080, .245, .055, .105, .066))):
		for number in range(many):
			# (from beside the breast round to behind; the middle of the back has the last)
			turn = math.radians(62 + number * 118 / (many - 1) - (12 if row else 0))
			way = V(math.sin(turn), -math.cos(turn), 0)
			broad = 1.0 + .30 * math.sin(turn) ** 2
			over = V(0, 0, .035 * math.sin(turn) ** 2)
			root = neck + way * V(start * 1.15, start * .80, 0) + V(0, 0, lift - .02)
			tip = neck + way * V((start + long) * broad, (start + long) * .82, 0) + V(0, 0, lift - drop) + over
			middle = number == many - 1 and row == 0
			# (a plate stands off its line by its roundness: laid that much lower it rests on him)
			up = unit(way * .28 + V(0, 0, 1))
			root, tip = root - up * wide * .74, tip - up * wide * .92
			leaf(k, root, tip, up, (wide * .92, wide * 1.10), 58, 'chest', lamed(1.0, rings=5, veins=1.0), lift=.004, rise=.012, hook=.018, mirror=not middle, share='slate', across=5, lines=6, broad=.45, point=.8, fine=1.0)


def spikes(k, chest, spine, hips, shoulder, elbow, wrist, knee, hock):
	"""What stands off him: along the back, from the shoulders, the elbows, the knees, the heels"""
	for number, (z, long) in enumerate(((chest[2] + .27, .15), (chest[2] + .19, .19), (chest[2] + .10, .17), (chest[2] + .01, .13), (spine[2] + .10, .10), (spine[2] + .02, .08))):
		y = np.interp(z, [hips[2], spine[2] + .06, chest[2] + .12, chest[2] + .33], [.098, .082, .128, .070])
		horn(k, [(0, y - .01, z), (0, y + long * .55, z + long * .20), (0, y + long, z + long * .75)], .017, 'chest' if z > chest[2] else 'spine', mirror=False, share='spike', sides=6, lines=5)
	for out, up, back, long, wide in ((.075, .100, .010, .34, .034), (.100, .055, -.055, .23, .025), (.080, .060, .075, .25, .026)):
		at = shoulder + V(out, back, up)
		horn(k, [at - V(.03, 0, .02), at + V(long * .42, back * .6, long * .18), at + V(long * .72, back * 1.4, long * .72)], wide, 'shoulder.l', share='spike', sides=6, lines=5)
	way = unit(elbow - wrist)
	horn(k, [elbow + V(0, .03, 0) - way * .03, elbow + way * .09 + V(.012, .065, .0), elbow + way * .21 + V(.02, .075, .02)], .021, 'lowerarm.l', share='spike', sides=6, lines=5)
	for t, long in ((.22, .11), (.42, .085), (.60, .065)):
		at = elbow + (wrist - elbow) * t + V(.030, .032, .022)
		horn(k, [at - V(.012, .015, .01), at + V(.35, .55, .40) * long + way * long * .3, at + V(.40, .70, .50) * long + way * long * .9], .012, 'lowerarm.l', share='spike', sides=5, lines=4)
	horn(k, [knee + V(0, -.035, .0), knee + V(.004, -.085, .035), knee + V(.006, -.105, .125)], .021, 'lowerleg.l', share='spike', sides=6, lines=5)
	horn(k, [hock + V(0, .020, .015), hock + V(0, .080, .040), hock + V(0, .115, .110)], .017, 'foot.l', share='spike', sides=6, lines=5)


def face(k, head, eye):
	"""Gaunt and well made, a great lord's: long, hollow in the cheek, the mouth closed on many teeth"""
	clay = k.clay(.0043, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.ball(at(0, .030, .205), (.076, .100, .084), 'head', .02)
	clay.muscle([at(0, -.040, .215), at(0, -.050, .150), at(0, -.058, .085)], [.058, .050, .034], 'head', .03)
	clay.muscle([at(.060, .005, .150), at(.056, -.040, .128), at(.030, -.072, .108)], [.018, .019, .012], 'head', .018, both=True)
	clay.muscle([at(.005, -.101, .171), at(.034, -.100, .186), at(.066, -.060, .197), at(.076, -.004, .200)], [.010, .0125, .012, .009], 'head', .012, both=True)
	clay.muscle([at(0, -.092, .180), at(0, -.107, .150), at(0, -.122, .120)], [.009, .0085, .0095], 'head', .012, flat=((1, 0, 0), .8))
	clay.ball(at(.009, -.108, .114), (.007, .010, .006), 'head', .008, both=True)
	clay.hollow_ball(at(.0055, -.122, .111), (.0028, .008, .004), .004, both=True)
	# (the sockets, the hollow cheeks, the temples)
	clay.hollow_ball(eye + V(.033, -.020, .001), (.0215, .020, .0115), .009, (unit(V(1, 0, .30)), V(0, 1, 0), unit(V(-.30, 0, 1))), both=True)
	clay.hollow_ball(at(.066, -.066, .082), (.027, .034, .034), .020, both=True)
	clay.hollow_ball(at(.088, -.030, .215), (.020, .030, .030), .022, both=True)
	# the mouth: a long thin smile, closed; behind it is hollow, for him to speak
	clay.ball(at(0, -.080, .078), (.034, .027, .017), 'head', .016)
	clay.muscle([at(0, -.1090, .0745), at(.020, -.1030, .0740), at(.040, -.080, .0760), at(.050, -.052, .0820)], [.0050, .0046, .0036, .0026], 'head', .006, both=True)
	clay.muscle([at(0, -.1055, .0590), at(.019, -.0995, .0600), at(.038, -.080, .0665), at(.048, -.054, .0745)], [.0052, .0046, .0032, .0024], 'jaw', .006, both=True)
	clay.muscle([at(.060, .010, .118), at(.055, -.012, .064), at(.030, -.066, .030), at(0, -.094, .018)], [.015, .0135, .0125, .013], [(0, 'head'), (.22, 'jaw'), (1, 'jaw')], .016, both=True)
	clay.ball(at(0, -.103, .014), (.013, .013, .017), 'jaw', .012)
	clay.ball(at(0, -.066, .046), (.030, .030, .012), 'jaw', .014)
	clay.hollow_ball(at(0, -.066, .0665), (.034, .040, .0065), .003)
	clay.hollow_line([at(0, -.115, .0668), at(.022, -.106, .0670), at(.042, -.080, .0710), at(.053, -.052, .0780)], [.0034, .0034, .0028, .0016], .002, both=True)
	# (what the hollow of his cheek ends on, and three sinews over it: without them one sees through him)
	clay.ball(at(0, -.012, .082), (.046, .038, .040), 'head', .010)
	for y, top, low in ((-.026, .112, .050), (-.044, .108, .050), (-.060, .100, .054)):
		clay.muscle([at(.055 + y * .10, y, top), at(.047 + y * .12, y - .004, (top + low) / 2), at(.047 + y * .10, y - .002, low)], [.0050, .0036, .0046], [(0, 'head'), (1, 'jaw')], .005, both=True)
	# (cords of the throat run up into it)
	clay.muscle([at(0, .040, .10), at(0, .030, .00)], [.050, .046], [(0, 'head'), (1, 'neck')], .02)
	clay.muscle([at(.020, -.050, .030), at(.022, -.010, -.010)], [.010, .012], [(0, 'jaw'), (1, 'neck')], .014, both=True)
	# (ridges over the skull, that run back into the horns)
	for x, y in ((.014, .006), (.040, .0)):
		clay.muscle([at(x * .8, -.092, .190), at(x * 1.1, -.070 + y, .250), at(x * 1.3, .010, .290), at(x * 1.2, .080, .275)], [.006, .0085, .0095, .006], 'head', .010, both=True)
	# (plates of his brow, that run on into the horns)
	cut = lambda q: np.maximum.reduce([q[..., 1] - .15, .30 - q[..., 2] + .35 * np.abs(q[..., 0] - .30), np.abs(q[..., 0] - .42) - .44])
	clay.shell(at(0, .025, .190), (.083, .108, .103), .007, 'head', cut, .004, both=True)

	def paint(c):
		x, y, z = np.abs(c.p[..., 0]), c.p[..., 1] - head[1], c.p[..., 2] - head[2]
		charred(c, 1.0, 2, 1.22, .35, .0)
		on = c.on('plate', .002)
		height = charred_relief(c) * .55
		# (dry grey skin over the bones of it; darker about the eyes and the mouth)
		c.lay('#7d7072', span(c.bend, .05, .7) * .55)
		c.lay('#5f5358', span(c.n[..., 1], -.2, -.9) * .35)
		socket = np.exp(-(((x - .034) / .030) ** 2) - ((z - .160) / .022) ** 2) * span(y, -.02, -.06)
		c.lay('#0d090d', socket * .80)
		c.lay('#c8560f', np.exp(-(((x - .034) / .021) ** 2) - ((z - .150) / .013) ** 2) * span(y, -.02, -.06) * .45, 'light')
		lips = np.exp(-(((z - .0665 - 4.2 * x ** 2) / .0046) ** 2)) * span(x, .056, .048) * span(y, -.05, -.08)
		c.lay('#0a0709', lips * .9)
		inside = span(c.open, .22, .05) * np.exp(-(((z - .066) / .016) ** 2)) * span(y, .0, -.02) * span(x, .045, .035)
		c.lay('#4a1206', inside * .7)
		c.shines(inside * .25)
		# (scars of the bargain: fine lines that burn low, from the eyes down)
		line = np.abs(x - (.040 - .30 * np.clip(.135 - z, 0, 1) + .004 * np.sin(z * 190)))
		tears = np.exp(-((line / .0016) ** 2)) * span(z, .036, .060) * span(z, .140, .128) * span(y, -.02, -.05)
		burning(c, tears * .62)
		plates = grown(c, on, 5, c.border('plate'), .0035)
		c.relief(mix(height, plates * .5, on), .9)

	clay.skin(paint, 3200, fine=5.2, share='face')
	eyes(k, eye + V(.0335, .0005, -.001), (.0150, .0135, .0112), .22)
	lids(k, eye)
	teeth(k, head)
	# the horns: out, up, and in again over his head, a cage for the fire
	great = [head + V(*p) for p in ((.045, -.005, .245), (.095, .020, .285), (.185, .045, .340), (.245, .050, .450), (.232, .030, .580), (.165, .000, .690), (.105, -.030, .745))]
	horn(k, great, .034, 'head', share='great horn', sides=10, lines=17, fine=2.2)
	second = [head + V(*p) for p in ((.066, .020, .215), (.110, .070, .225), (.150, .150, .205), (.150, .215, .130), (.120, .235, .045))]
	horn(k, second, .021, 'head', share='low horn', sides=7, lines=9, fine=1.6)
	for x, y, z, long, wide in ((.052, -.030, .272, .085, .011), (.022, -.052, .278, .065, .009), (.074, .035, .262, .070, .010)):
		foot = head + V(x, y, z)
		horn(k, [foot - V(0, -.01, .012), foot + V(x * .3, .010, long * .5), foot + V(x * .5, .045, long)], wide, 'head', share='crown', sides=6, lines=5)
	# (a beard of thorns along the jaw)
	for x, y, z, long in ((.054, -.018, .050, .045), (.044, -.050, .034, .055), (.029, -.078, .020, .065), (.011, -.096, .008, .080)):
		foot = head + V(x, y, z)
		horn(k, [foot + V(0, .004, .008), foot + V(x * .25, -.010, -long * .5), foot + V(x * .30, .002, -long)], .0070, 'jaw', share='thorn', sides=4, lines=4)


def teeth(k, head):
	"""Fine and many, a man's in their places and a pike's in their shape; they show, shut"""
	for upper in (True, False):
		for number in range(8):
			x = .0030 + number * .0052 + (0 if upper else .0024)
			y = -.1105 + (x / .045) ** 2 * .030
			z = (.0735 if upper else .0605) + 4.2 * x * x
			long = (.0145 if number in (2, 5) else .0112) * (-1 if upper else 1)
			at = head + V(x, y + .0035, z)
			horn(k, [at - V(0, 0, long * .35), at + V(0, -.0012, long * .45), at + V(0, .0006, long)], .0027, 'head' if upper else 'jaw', toothed, share='tooth', sides=4, lines=2, fine=.5)


def hands(k):
	"""The left open, courteous; the right shut on what he holds"""
	for s, side, curl, spread in (('.l', 1, (.10, .22, .34, .42), .75), ('.r', -1, .98, .10)):
		clay = k.clay(.0075, 'hand' + s, mirror=False)
		way, back = (V(*w) for w in k.rig.ways[s])
		hand = k.J('hand' + s)
		over = unit(np.cross(way, back)) * (1 if s == '.l' else -1)
		over = over * (1 if over[1] > 0 else -1)
		clay.muscle([hand - way * .055, hand + way * .05], [.025, .032], 'hand' + s, .03)
		ends = fingers(clay, hand, way, back, over, .185, spread, curl, .0128, 'hand' + s, thumb=True)

		def paint(c):
			charred(c, 1.0, 5, 1.0, .5, .0)
			c.relief(charred_relief(c), 1.0)

		clay.skin(paint, 900, fine=1.2, share='hand' + s)
		claws(k, ends, .115, .0125, 'hand' + s, .32)


def tail(k, hips):
	"""Long and thin, barbed, never quite still"""
	points = [hips + V(*p) for p in ((0, .06, -.02), (0, .22, -.10), (.02, .42, -.36), (.06, .62, -.72), (.14, .86, -1.02), (.28, 1.14, -1.14), (.46, 1.34, -1.05), (.58, 1.42, -.80), (.56, 1.40, -.56))]
	chain = k.rig.chain('tail', 'tailroot', [tuple(p) for p in points[1:]], stiff=.30, thick=.03, weight=.16, loose=.90)
	bones = ('tailroot',) + tuple(chain)

	def paint(c):
		c.flat()
		x, y = c.u * c.wide, c.v * c.tall
		c.lay('#3a3338')
		joint = np.abs(np.mod(c.v * 34, 1) - .5) * 2
		c.lay('#141016', span(joint, .55, .95) * .8)
		c.lay('#7d7076', np.exp(-(((c.u - .5) / .16) ** 2)) * span(joint, .7, .2) * .6)
		c.high = c.high + .004 * (1 - joint)

	k.m.surf(tube([tuple(p) for p in points], [(0, .078, .074), (.10, .064, .062), (.45, .041, .041), (.85, .020, .021), (1, .009, .009)], front=(0, .3, 1)), 8, 34, paint, bones, fine=1.0, share='tail', sharp=4)
	line = tube([tuple(p) for p in points], [(0, .01, .01), (1, .01, .01)], front=(0, .3, 1))
	for number, t in enumerate((.30, .42, .54, .66, .77, .87)):
		at, way = line.at(t), line.way(t)
		side = unit(np.cross(way, V(0, 0, 1)))
		up = np.cross(side, way)
		for x in (1, -1):
			long = .125 - .009 * number
			horn(k, [at - side * x * .004, at + side * x * long * .5 + up * long * .30 - way * long * .1, at + side * x * long * .85 + up * long * .55 - way * long * .75], .0140, chain[min(int(t * 7), 6)], mirror=False, share='barb', sides=5, lines=4, fine=.8)
	end, way = line.at(1.0), line.way(1.0)
	side = unit(np.cross(way, V(1, 0, 0)))
	for x in (1, -1):
		horn(k, [end - way * .04, end + way * .06 + side * x * .085, end + way * .30 + side * x * .055], .024, chain[-1], mirror=False, share='barb end', sides=6, lines=6)


def wing(k, chest):
	"""The one left to him stands out behind his left shoulder, half open, in rags: from above it is what tells him from all others; of the other there is a broken stump"""
	root = chest + V(.095, .105, .200)
	elbow, wrist = root + V(.34, .26, .34), root + V(.62, .20, 1.00)
	k.joint('wing', 'chest', tuple(root), tuple(elbow))
	k.joint('wingmid', 'wing', tuple(elbow), tuple(wrist))
	k.joint('wingtip', 'wingmid', tuple(wrist), tuple(wrist + V(.2, .2, .4)))
	horn(k, [root - V(.03, .05, .05), root + (elbow - root) * .5 + V(.02, .03, -.02), elbow], .046, 'wing', burning_limb, mirror=False, share='wing bone', tip=.62, sides=8, lines=8, fine=1.2)
	horn(k, [elbow - V(0, 0, .02), (elbow + wrist) / 2 + V(.02, .05, 0), wrist], .036, 'wingmid', burning_limb, mirror=False, share='wing bone', tip=.62, sides=8, lines=8, fine=1.2)
	horn(k, [elbow, elbow + V(.0, .06, .05), elbow + V(-.01, .10, .17)], .018, 'wing', mirror=False, share='spike', sides=6, lines=5)
	horn(k, [wrist - V(0, 0, .02), wrist + V(-.05, -.06, .09), wrist + V(-.02, -.16, .15)], .019, 'wingmid', mirror=False, share='spike', sides=6, lines=5)
	tips = [wrist + V(.26, .02, .66), wrist + V(.66, .16, .30), wrist + V(.78, .30, -.30), wrist + V(.50, .38, -.92), root + V(.40, .44, -.62)]
	hinges = [wrist, wrist, wrist, elbow + (wrist - elbow) * .45, root + V(.04, .06, -.06)]
	joints = ['wingtip', 'wingtip', 'wingtip', 'wingmid', 'wing']
	lines = []
	for number, (a, b) in enumerate(zip(hinges, tips)):
		bow = V(.05, .10, .05) if number < 4 else V(.02, .08, 0)
		chain = k.rig.chain('finger%d' % number, joints[number], [tuple(a + (b - a) * .35 + bow * .8), tuple(a + (b - a) * .70 + bow * .7), tuple(b)], stiff=.42, thick=.02, weight=.12)
		lines.append((a, a + (b - a) * .5 + bow, b, (joints[number], *chain)))
		if number < 4:
			horn(k, [a, a + (b - a) * .5 + bow, b, b + unit(b - a) * .06], .0125, lines[-1][3], bony_limb, mirror=False, share='ray', tip=.12, sides=5, lines=9, fine=.8)
	place = lambda line, v: (1 - v)[..., None] ** 2 * line[0] + (2 * v * (1 - v))[..., None] * (line[1] * 2 - (line[0] + line[2]) / 2) + (v ** 2)[..., None] * line[2]
	for number, (one, two) in enumerate(zip(lines[:-1], lines[1:])):
		def pane(u, v, one=one, two=two):
			u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
			reach = v * (.97 - .30 * np.sin(u * math.pi) ** .8)
			at = place(one, reach) * (1 - u)[..., None] + place(two, reach) * u[..., None]
			return at + V(-.1, .8, 0) * (np.sin(u * math.pi) * np.sin(np.clip(v, 0, 1) * math.pi * .9) * .045)[..., None]
		bones = tuple(dict.fromkeys(one[3] + two[3]))
		k.m.surf(pane, 6, 9, skin_of_wing(number), bones, fine=.9, off=(.5, -3, 1.6), sharp=5, share='pane %d' % number)
	stump = chest + V(-.095, .105, .200)
	k.joint('stump', 'chest', tuple(stump), tuple(stump + V(-.14, .24, .24)))
	horn(k, [stump - V(-.03, .05, .05), stump + V(-.07, .13, .09), stump + V(-.13, .22, .22)], .033, 'stump', bony_limb, mirror=False, share='wing bone', tip=.55, sides=8, lines=8)
	for turn in (0, 1.6, 3.0, 4.4):
		off = V(math.cos(turn) * .012, math.sin(turn) * .010, 0)
		horn(k, [stump + V(-.12, .205, .20) + off, stump + V(-.145, .245, .26) + off * 2.0, stump + V(-.16, .26, .30 + .05 * math.sin(turn * 2)) + off * 2.4], .010, 'stump', bony_limb, mirror=False, share='splinter', sides=4, lines=3)


def mantle(k, hips):
	"""What is left of a king's robe hangs from his hips, long, burnt to rags: his people's colour is still in it"""
	parts = [(0.0, .100, .86, (.122, .102)), (1.75, .150, .98, (.122, .102)), (-1.75, .150, .92, (.122, .102)), (2.65, .140, 1.10, (.118, .104)), (-2.65, .140, 1.04, (.118, .104))]
	rags(k, 'robe', hips + V(0, 0, .045), parts, old_cloth('#2b2430'), team=(0,))
