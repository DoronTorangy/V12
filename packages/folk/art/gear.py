"""What they hold and carry, each a file of its own (`gear.<name>`): its grip at the origin, standing up, its front to -Y, a blade's edge to +X.
A look holds it (`hold`), so an ability, an upgrade or a cinematic can swap it, throw it or put it down. Its file is mirrored across X (`Model.write`):
the client mirrors what is held"""
import math
import numpy as np
from model import Model
from form import *
from stuff import *
EEL = '#4a4150'

makers = {}
def gear(fn): makers[fn.__name__] = fn; return fn
def make(name, size=512): m = Model(name, None, size); makers[name](m); return m

def haft(m, low, high, r=.018, paint=None, bend=0.0, share=None, sides=7, fine=.7, wide=1.0, steps=None, table=None):
	paint = paint or (lambda c: wrapped(c, EEL)); pts = [(bend * math.sin(t * math.pi), 0, low + (high - low) * t) for t in np.linspace(0, 1, 7)]
	return m.surf(tube(pts, table or [(0, r * .9 * wide, r * .9), (.5, r * 1.05 * wide, r * 1.05), (1, r * .9 * wide, r * .9)]), sides, steps or 2, paint, None, fine=fine, off=(0, 0, None), share=share)

def wrapped(c, base, wide=.020):
	leather(c, base); c.flat(); q = np.mod(c.y + c.x * .25, wide) / wide; c.high = c.high + .003 * np.sin(q * math.pi) ** .5; c.lay(rgb(base) * .25, np.exp(-((q - .0) / .10) ** 2) + np.exp(-((q - 1) / .10) ** 2)); return c

def knob(m, z, rows_, paint, sides=8, fine=1.0, share=None, at=(0, 0)):
	"""Turned: rows (height, radius) about the haft"""
	t = np.array(rows_, 'f8'); fn = lambda u, v: (lambda w, r: np.stack([at[0] + np.cos(np.asarray(u) * math.tau) * r, at[1] + np.sin(np.asarray(u) * math.tau) * r, z + w], -1))(np.interp(v, np.linspace(0, 1, len(t)), t[:, 0]), np.interp(v, np.linspace(0, 1, len(t)), t[:, 1]))
	m.surf(fn, sides, len(t) - 1, paint, None, fine=fine, off=(at[0], at[1], z + t[:, 0].mean()), share=share)

def edged(c, base, dark, spine, much=1.0, wide=.015, worn=1.0, light=None):
	"""A blade: its flat darker, a bright ground edge along its outline, nicked"""
	metal(c, base, much=much, worn=worn, dark=dark); d = -within(c.x, c.y, c.outline); k = c.cover(d - wide); c.lay(light or np.minimum(rgb(base) * 1.30 + .06, 1), k * .8); c.lay(rgb(dark) * .6, np.exp(-((d - wide * 1.12) / (wide * .16)) ** 2) * .7); c.high = c.high + .003 * ease(d / wide); q, _ = far(c.x, c.y, curve(spine, 6)); c.lay('#ffffff', np.exp(-(q / .006) ** 2) * .30); c.lay(rgb(dark), np.exp(-(q / .030) ** 2) * .25); return d

# ------------------------------------------------------------------ what most of them are made with
from windhollow import FELT, SAFFRON, RUST, TURQ, BRONZE, BRONZEDARK, HIDE, INKW, IVORY, hornpaint, ramhorn, scales, diamonds

def ball(m, at, r, paint, us=10, vs=7, fine=1.2, share=None, part='body', team=False):
	r = (r, r, r) if np.isscalar(r) else r; at = V(*at)
	def fn(u, v): a, b = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8') * math.pi; return np.stack([at[0] + np.sin(a) * np.sin(b) * r[0] * -1, at[1] + np.cos(a) * np.sin(b) * r[1], at[2] + np.cos(b) * r[2]], -1)
	return m.surf(fn, us, vs, paint, None, fine=fine, off=tuple(at), share=share, part=part, team=team)
def along(m, pts, table, paint, sides=7, steps=8, front=(0, -1, 0), fine=1.0, share=None, square=2.0, both=False, team=False):
	return m.surf(tube(pts, table, front, square=square), sides, steps, paint, None, fine=fine, share=share, both=both, team=team)
def horned(m, pts, r, paint, tip=.08, flat=1.0, **more): return along(m, pts, [(0, r, r * flat), (.3, r * .92, r * .92 * flat), (.7, r * .58, r * .58 * flat), (1, r * tip, r * tip * flat)], paint, **more)
def bound(m, z, r, high, paint, sides=9, fine=1.2, share=None): knob(m, z, [(0, r * .93), (high * .12, r * 1.08), (high * .5, r * 1.15), (high * .88, r * 1.08), (high, r * .93)], paint, sides, fine, share)
def turned(metal_, dark, line=None):
	def paint(c): metal(c, metal_, dark=dark); c.flat(); [c.lay(rgb(dark) * .5, np.exp(-((c.v - q) / .035) ** 2) * .8) for q in (.22, .78)]; line and c.lay(line, np.exp(-((c.v - .5) / .10) ** 2) * .9)
	return paint
def grip(colour=EEL, wide=.020): return lambda c: wrapped(c, colour, wide)
def gleaming(colour): return lambda c: (c.lay(colour, 1), put(c, 'glow', .3, 1))
def grain(colour): return lambda c: (wood(c, colour), c.lay(rgb(colour) * .45, span(np.abs(c.v - .5), .44, .5) * .6))
def hanging(m, at, long, wide, paint, sway=.03, out=(0, -1, 0), team=False, share=None, lean=0.0):
	"""A ribbon tied on, both its sides seen"""
	at = V(*at); fn = lambda u, v: np.stack([at[0] + (np.asarray(u) - .5) * wide * (1 + .25 * np.asarray(v)) + lean * np.asarray(v) + sway * np.sin(np.asarray(v) * 5.0) * .6, at[1] - sway * np.sin(np.asarray(v) * 6.5 + 1) * np.asarray(v) + .006 * np.cos((np.asarray(u) - .5) * 6), at[2] - long * (np.asarray(v) - .04 * np.abs(np.asarray(u) - .5) * np.asarray(v) * 4)], -1)
	m.surf(fn, 2, 6, paint, None, team=team, fine=1.0, both=True, off=(at[0], at[1] + 1, at[2]), share=share)
def grey(more=None): return lambda c: (cloth(c, '#b8b8b8', weave=0, shade=.4), c.flat(), c.lay('#55555c', span(c.edge('lr'), .010, .003) * .8), more and more(c))


# ------------------------------------------------------------------ Coldforge
# ------------------------------------------------------------------ Windhollow
def dried(c, much=1.0):
	"""Blood that was wiped off with grass, and what of it dried where the wipe did not reach"""
	x, y = metres(c)
	c.lay('#4a231e', span(noise(x, y, .060, c.seed + 51, 3), .54, .66) * span(c.y, .30, .62) * .75 * much)
	c.lay('#5c4636', span(noise(x, y, .035, c.seed + 52, 3), .60, .76) * .45 * much)
@gear
def stone_pick(m):
	"""A ram's horn and a wedge of flint, lashed to a branch"""
	haft(m, -.32, .52, .020, grain('#6e523f'), .012); haft(m, -.10, .10, .0235, grip(HIDE, .018), sides=8, fine=1.1); bound(m, -.34, .023, .05, turned(BRONZE, BRONZEDARK)); knob(m, .42, [(0, .023), (.02, .036), (.08, .040), (.14, .036), (.16, .024)], lambda c: (leather(c, HIDE), c.flat(), [ribbon(c, [(-c.wide * .5, c.tall * a), (c.wide * .5, c.tall * b)], .010, '#d8c49a', .05) for a, b in ((.1, .5), (.5, .9), (.5, .1), (.9, .5))]), 9)
	horned(m, [(.015, 0, .50), (.13, 0, .520), (.24, 0, .475), (.32, 0, .375)], .036, hornpaint, steps=10, fine=1.4); m.poly([(-.02, .455), (-.02, .545), (-.10, .565), (-.185, .580), (-.215, .515), (-.190, .430), (-.10, .445)], .040, lambda c: (edged(c, '#7f7a74', '#454c55', [(-.03, .50), (-.18, .505)], wide=.018, light='#b9b2a6'), cracks(c, '#7f7a74', None, .05, .03)), spine=[(-.03, .50), (-.17, .505)], ridge=.014, fine=1.3)

@gear
def horn_cleaver(m):
	"""A bronze slab with a wave to its edge, on a grip of horn"""
	along(m, [(-.016, 0, -.115), (.004, 0, -.05), (0, 0, .03), (.004, 0, .10)], [(0, .026, .030), (.2, .021, .021), (.6, .021, .023), (1, .020, .024)], lambda c: (hornpaint(c),), 8, 6, fine=1.2); ball(m, (-.022, 0, -.125), (.030, .028, .024), turned(BRONZE, BRONZEDARK), 8, 5); bound(m, .085, .026, .045, turned(BRONZE, BRONZEDARK, TURQ))
	def blade(c):
		edged(c, '#8d877e', '#453e3b', [(0, .14), (.02, .45), (.03, .74)], wide=.022, light='#cbc3b4'); ribbon(c, [(-.036, .18), (-.042, .40), (-.050, .66)], .010, RUST, .2); ramhorn(c, .030, .56, .045, RUST, .011); [c.line([(.0 + s * .02, .24 + i * .055), (.05 + s * .02, .255 + i * .055), (.08, .235 + i * .055)], .006, '#453e3b', -.001, .8) for i in range(4) for s in (0,)]; gem(c, -.002, .175, .016, .018, TURQ, BRONZE, .005); dried(c)
	m.poly([(-.030, .125), (.040, .125), (.062, .20), (.115, .27), (.135, .38), (.128, .47), (.160, .56), (.178, .67), (.150, .77), (.070, .735), (.020, .770), (-.050, .800), (-.095, .770), (-.062, .70), (-.070, .58), (-.052, .50), (-.060, .36), (-.045, .24)], .020, blade, spine=[(0, .13), (.01, .40), (.03, .72)], ridge=.008, fine=1.6)

@gear
def hide_targe(m):
	"""Round, of hide on willow, its field the owner's colour, a ram's horns about the boss"""
	R, z0 = .34, .0; dish = lambda r, a, by=0: np.stack([np.sin(a) * r * R, -.070 - .085 * (1 - r ** 2) - by, z0 + np.cos(a) * r * R], -1)
	face = lambda c: (leather(c, '#b0b0b0'), c.flat(), [c.lay('#505056', np.exp(-((np.abs(np.mod(c.u * 8 + .5, 1) - .5)) / .022) ** 2) * span(c.v, .05, .2) * .8)], [c.lay('#f0f0f0', np.exp(-((c.v - .45 - .22 * np.abs(np.mod(c.u * 8, 1) - .5)) / .035) ** 2) * .8), c.lay('#44444a', np.exp(-((c.v - .54 - .22 * np.abs(np.mod(c.u * 8, 1) - .5)) / .02) ** 2) * .7)])
	m.surf(lambda u, v: dish(.26 + .60 * np.asarray(v), np.asarray(u) * math.tau), 24, 4, face, None, team=True, fine=1.3, off=(0, .5, z0), both=True, inside=lambda c: (wood(c, '#7a5838'), c.flat(), ribbon(c, [(-c.wide * .5, c.tall * .5), (c.wide * .5, c.tall * .5)], .03, HIDE, .1)))
	def rim(c): fur(c, IVORY, '#ffffff', size=.022) if 0 else metal(c, BRONZE, dark=BRONZEDARK, worn=1); c.flat(); border(c, 'tb', .009, BRONZE, high=.004); q = np.mod(c.u * 24, 1) - .5; d = np.hypot(q * c.wide / 24, (c.v - .5) * c.tall); c.lay(BRONZEDARK, np.exp(-((d - .013) / .004) ** 2) * .8); c.lay('#cbbb9a', c.cover(d - .010) * .8)
	m.surf(lambda u, v: dish(.84 + .16 * np.asarray(v), np.asarray(u) * math.tau, .012), 24, 2, rim, None, fine=1.2, off=(0, .5, z0), both=True, rim=.022, rims='b')
	boss = lambda u, v: (lambda a, b: np.stack([np.sin(a) * np.sin(b) * .108, -.135 - np.cos(b) * .080, z0 + np.cos(a) * np.sin(b) * .108], -1))(np.asarray(u) * math.tau, .001 + np.asarray(v) * math.pi * .52)
	m.surf(boss, 14, 5, lambda c: (metal(c, BRONZE, dark=BRONZEDARK, worn=1), c.flat(), c.lay(TURQ, span(c.v, .34, .30)), c.lay('#e4dccb', bump(c.u, c.v, .9, .16, .10, .07) * .8), metal(c, '#8d877e', np.exp(-((c.v - .38) / .05) ** 2), dark=BRONZEDARK), c.lay(BRONZEDARK, np.exp(-((c.v - .92) / .04) ** 2) * .7)), None, fine=1.4, off=(0, 0, z0))
	for s in (-1, 1): horned(m, [(s * .070, -.150, z0 + .085), (s * .150, -.180, z0 + .150), (s * .235, -.170, z0 + .110), (s * .255, -.165, z0 + .015), (s * .215, -.185, z0 - .055), (s * .165, -.200, z0 - .040)], .040, hornpaint, steps=14, fine=1.1, share='horn', front=(0, -1, 0))

@gear
def gale_javelin(m):
	"""Light ash, a leaf of bronze, vanes so that it spins"""
	haft(m, -.74, .62, .013, lambda c: (wood(c, '#927657'), [ribbon(c, [(-c.wide * .5, c.tall * q), (c.wide * .5, c.tall * q)], .014, x) for q, x in ((.30, TURQ), (.32, RUST), (.80, TURQ), (.82, RUST))]), sides=7, fine=1.0); haft(m, -.09, .10, .0165, grip(HIDE, .014), sides=7, fine=1.0); knob(m, .56, [(0, .014), (.02, .023), (.08, .021), (.11, .013)], turned(BRONZE, BRONZEDARK, TURQ), 8)
	m.poly([(-.012, .64), (-.052, .735), (-.044, .83), (0, 1.00), (.044, .83), (.052, .735), (.012, .64)], .014, lambda c: (edged(c, '#8d877e', '#453e3b', [(0, .65), (0, .98)], wide=.013, light='#cbc3b4'), ribbon(c, [(0, .67), (0, .86)], .008, TURQ, .3, taper=(0, .5))), spine=[(0, .65), (0, .98)], ridge=.010, fine=1.6)
	for i in range(3): a = i / 3 * math.tau; m.poly([(.010, -.70), (.052, -.735), (.056, -.66), (.040, -.56), (.010, -.49)], .004, lambda c: (c.lay('#c4c4c4', 1), c.lay('#4c4c54', np.exp(-(np.mod((c.y - c.x * .8) * 60, 1) - .5) ** 2 / .02) * .5), c.lay('#4c4c54', span(c.y, -.69, -.72) * .8)), axes=((math.cos(a), math.sin(a), 0), (0, 0, 1)), team=True, share='vane', fine=.9)
	hanging(m, (.012, -.018, .56), .22, .030, grey(), sway=.02, team=True)

@gear
def wind_staff(m):
	"""A hoop bent from willow, a web across it, chimes and feathers under"""
	along(m, [(.012, 0, -.72), (-.010, .004, -.36), (.008, 0, 0), (-.006, 0, .32), (0, 0, .54)], [(0, .013, .013), (.3, .019, .019), (.6, .021, .021), (1, .024, .024)], grain('#76573f'), 8, 9); haft(m, -.09, .11, .0245, grip(HIDE, .018), sides=8, fine=1.1); bound(m, .47, .028, .10, turned(BRONZE, BRONZEDARK, TURQ))
	R, z = .180, .735; ring = [(math.sin(a) * R, 0, z - math.cos(a) * R) for a in np.linspace(0, math.tau, 21)]
	along(m, ring, [(0, .018, .018), (1, .018, .018)], lambda c: (wood(c, '#6e523f'), c.flat(), [ribbon(c, [(-c.wide * .5, c.tall * (q - .012)), (c.wide * .5, c.tall * (q + .012))], .014, x, .1) for q, x in zip(np.linspace(.04, .96, 13), [RUST, TURQ, SAFFRON] * 5)]), 7, 22, (0, -1, 0), 1.1)
	pts = [(math.sin(a) * R * .97, z + math.cos(a) * R * .97) for a in np.linspace(0, math.tau, 8, endpoint=False)]
	for i in range(4): (x0, z0), (x1, z1) = pts[i], pts[i + 4]; along(m, [(x0, 0, z0), (x1, 0, z1)], [(0, .0035, .0035), (1, .0035, .0035)], lambda c: cloth(c, '#e8d8b0', weave=0), 4, 1, fine=.4, share='thread')
	ball(m, (0, 0, z), (.050, .026, .050), lambda c: (metal(c, TURQ, dark='#4e4540', much=.5), c.lay('#e4dccb', bump(c.u, c.v, .5, .35, .10, .12))), 12, 7); along(m, [(math.sin(a) * .056, 0, z - math.cos(a) * .056) for a in np.linspace(0, math.tau, 15)], [(0, .012, .010), (1, .012, .010)], turned(BRONZE, BRONZEDARK), 5, 14, (0, -1, 0), .8)
	feather = lambda c: (bone(c, IVORY), c.lay('#4a3430', span(c.y, .0, -.02) * 0 + span(c.v, .62, .70)), c.lay('#8a7258', np.exp(-(c.x_ if hasattr(c, 'x_') else (c.u - .5)) ** 2 / .002) * .6))
	for s, x, l in ((-1, -.115, .17), (0, .0, .0), (1, .115, .17)):
		if s: hanging(m, (x, -.004, z - .150), l + .05, .042, lambda c: (c.lay(IVORY, 1), c.lay('#4a3430', span(c.v, .66, .72)), c.lay('#a08a6a', np.exp(-((c.u - .5) / .05) ** 2) * .8), c.lay('#b8a488', np.exp(-(np.mod(c.v * 14 - np.abs(c.u - .5) * 3, 1) - .5) ** 2 / .02) * .45)), sway=.012, share='feather')
	hanging(m, (.040, -.028, .49), .30, .046, grey(), team=True)

@gear
def storm_crook(m):
	"""A shepherd's crook for a flock of clouds: a horn wound on itself, a blade down its back, the sky's stone within"""
	haft(m, -.58, .50, .023, grain('#65493a'), .008, sides=8); haft(m, -.38, .12, .027, grip(HIDE, .024), sides=8, fine=1.0); ball(m, (0, 0, -.60), (.036, .036, .044), turned(BRONZE, BRONZEDARK), 9, 6); bound(m, .14, .029, .05, turned(BRONZE, BRONZEDARK)); bound(m, .40, .032, .12, turned(BRONZE, BRONZEDARK, TURQ))
	a = np.linspace(0, 5.9, 20); cx, cz = .150, .905; r = .235 - .024 * a; spiral = [(0, 0, .46), (-.030, 0, .60), (-.068, 0, .74)] + [(cx - math.cos(q - .45) * k, 0, cz + math.sin(q - .45) * k) for q, k in zip(a, r)]
	along(m, spiral, [(0, .034, .034), (.2, .044, .044), (.5, .044, .044), (.8, .032, .032), (1, .008, .008)], lambda c: (bone(c, '#a8916e'), c.flat(), (lambda q: (c.lay('#5a4030', np.exp(-(q / .13) ** 2) * .75 + np.exp(-((q - 1) / .13) ** 2) * .75), setattr(c, 'high', c.high + .005 * np.sin(q * math.pi) ** .6)))(np.mod(c.v * 30, 1)), c.lay('#3a2a26', span(c.v, .86, 1.0) * .85)), 8, 30, (0, -1, 0), 1.6)
	def blade(c): edged(c, '#8d877e', '#453e3b', [(-.09, .62), (-.15, .85), (-.06, 1.10), (.12, 1.18)], wide=.016, light='#cbc3b4'); ribbon(c, [(-.115, .72), (-.125, .88), (-.075, 1.04), (.03, 1.135)], .009, TURQ, .3, taper=(.3, .3))
	m.poly([(-.045, .575), (-.105, .640), (-.200, .700), (-.165, .765), (-.190, .880), (-.250, .960), (-.170, .995), (-.110, 1.095), (-.090, 1.200), (-.010, 1.150), (.110, 1.185), (.250, 1.165), (.150, 1.125), (.040, 1.090), (-.040, 1.010), (-.075, .900), (-.075, .780)], .022, blade, spine=[(-.08, .66), (-.125, .85), (-.06, 1.05), (.08, 1.14)], ridge=.007, fine=1.7)
	ball(m, (cx, 0, cz), (.058, .050, .058), lambda c: (metal(c, '#4fd0d8', dark='#1c5a78', much=.4), c.lay('#e8ffff', bump(c.u, c.v, .5, .35, .10, .12)), [c.line([(c.wide * a, c.tall * .2), (c.wide * (a + .05), c.tall * .5), (c.wide * (a - .02), c.tall * .55), (c.wide * (a + .04), c.tall * .85)], .006, '#ffffff', 0, .9, (.2, .2), 0) for a in (-.3, 0, .3)], put(c, 'glow', .7, 1)), 12, 8)
	hanging(m, (-.035, -.030, .46), .36, .070, grey(lambda c: c.lay('#f0f0f0', np.exp(-((c.v - .8) / .03) ** 2) * .8)), team=True, lean=-.04)

# ------------------------------------------------------------------ Mothveil







# ------------------------------------------------------------------ what flies: one long, its point to -Y


def flying(m, of):
	"""What was drawn standing, its point up, laid down to point ahead, its middle at the origin and one long: how the client takes a shot"""
	of(m); p = np.concatenate([q['p'] for q in m.pieces]); lo, long = p[:, 2].min(), np.ptp(p[:, 2]); turn = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], -1)
	for q in m.pieces: q['p'], q['n'] = turn((q['p'] - V(0, 0, lo + long / 2)) / long), turn(q['n'])

# ------------------------------------------------------------------ a pike, a scatter gun, a long rifle, a pair of needles

@gear
def hawk_rifle(m):
	"""Along +X: as long as she is tall, its stock carved to a hawk's head, a glass to see by"""
	def stock(c): wood(c, '#6b4a38'); c.flat(); d = -within(c.x, c.y, c.outline); trim(c, d, .007, BRONZE); gem(c, -.385, -.005, .013, .013, TURQ, BRONZE, .005); [c.line([(-.33 + i * .03, -.075 + i * .010), (-.30 + i * .03, -.035 + i * .008)], .006, IVORY, 0, .9) for i in range(4)]; ramhorn(c, -.10, .005, .018, IVORY, .005)
	m.poly([(-.36, -.135), (-.40, -.075), (-.455, -.060), (-.420, -.015), (-.39, .035), (-.32, .040), (-.22, .018), (-.05, .042), (.20, .042), (.56, .040), (.70, .036), (.70, .008), (.40, -.010), (.12, -.022), (.01, -.028), (-.018, -.095), (-.055, -.095), (-.056, -.032), (-.16, -.045), (-.26, -.095)], .044, stock, spine=[(-.36, -.04), (-.18, -.010), (.0, .010), (.35, .015), (.66, .022)], ridge=.010, bevel=.009, fine=1.5)
	along(m, [(-.06, 0, .054), (.40, 0, .054), (.80, 0, .054), (1.10, 0, .054)], [(0, .024, .024), (.10, .022, .022), (.50, .017, .017), (.93, .0145, .0145), (.95, .022, .022), (1, .020, .020)], lambda c: (metal(c, '#6b6660', dark='#2c2a30', worn=1), c.flat(), [metal(c, BRONZE, span(np.abs(c.v - q), .012, .009), dark=BRONZEDARK) for q in (.12, .30, .48, .64, .97)]), 8, [0, .1, .3, .5, .75, .93, .95, 1], (0, 0, 1), 1.2)
	along(m, [(-.10, 0, .118), (.02, 0, .118), (.10, 0, .118), (.24, 0, .118)], [(0, .024, .024), (.08, .024, .024), (.12, .018, .018), (.62, .018, .018), (.70, .026, .026), (1, .028, .028)], lambda c: (metal(c, BRONZE, dark=BRONZEDARK), c.flat(), c.lay(TURQ, span(np.abs(c.v - .4), .10, .09) * .8), [c.lay(BRONZEDARK, np.exp(-((c.v - q) / .012) ** 2)) for q in (.11, .30, .50, .69)]), 9, [0, .08, .12, .40, .62, .70, 1], (0, 0, 1), 1.2)
	for x, s in ((-.104, -1), (.243, 1)): ball(m, (x, 0, .118), (.006, .024, .024), lambda c: (c.lay('#2c6a80', 1), c.lay('#c8fbff', bump(c.u % .5, c.v, .25, .35, .10, .12)), put(c, 'glow', .4, 1)), 9, 4, .8, share='glass')
	for x in (-.02, .17): along(m, [(x, 0, .066), (x, 0, .104)], [(0, .009, .012), (1, .009, .012)], turned(BRONZE, BRONZEDARK), 5, 1, (1, 0, 0), .6, share='mount')
	horned(m, [(-.03, -.022, .055), (-.035, -.052, .070), (-.055, -.060, .110)], .011, turned(BRONZE, BRONZEDARK), steps=4); along(m, [(-.050, 0, -.024), (-.028, 0, -.078), (.030, 0, -.078), (.048, 0, -.020)], [(0, .0055, .0055), (1, .0055, .0055)], turned(BRONZE, BRONZEDARK), 5, 6, (0, -1, 0), .6)
	along(m, [(.36, 0, .022), (.46, 0, .022)], [(0, .029, .031), (1, .029, .031)], grip(HIDE, .014), 8, 1, (0, 0, 1), .9); hanging(m, (.41, -.026, .010), .20, .036, grey(), team=True)
	for i, x in enumerate((.39, .43)): hanging(m, (x, .026, .010), .15 + i * .03, .030, lambda c: (c.lay(IVORY, 1), c.lay('#4a3430', span(c.v, .66, .72)), c.lay('#a08a6a', np.exp(-((c.u - .5) / .05) ** 2) * .8)), sway=.010, share='feather')


def bronze_ring(m):
	"""Ground sharp all round but where it is held"""
	n = 28; R, r0 = .225, .165
	def band(u, v): a = (np.asarray(u, 'f8') * .82 + .09 - .25) * math.tau; q = np.asarray(v, 'f8') * math.tau; w = (R - r0) / 2; return np.stack([-(R - w + np.cos(q) * w) * np.cos(a) , np.sin(q) * .013, (R - w + np.cos(q) * w) * np.sin(a) + r0], -1)
	m.surf(band, n, 6, lambda c: (metal(c, '#8d877e', dark='#453e3b', worn=1), c.lay('#cbc3b4', span(np.cos(c.v * math.tau), .55, .9)), c.lay('#4a2a20', np.exp(-((np.cos(c.v * math.tau) - .35) / .10) ** 2) * .7), [c.lay(TURQ, np.exp(-(((np.mod(c.u * 7, 1) - .5) * .9) ** 2 / .006 + (np.cos(c.v * math.tau) + .35) ** 2 / .09)))]), None, fine=1.5, off=(0, 0, None), wide=1.0)
	m.surf(tube([(math.sin(a) * -(R - .030), 0, r0 - math.cos(a) * (R - .030)) for a in np.linspace(-.62, .62, 7)], [(0, .020, .020), (.5, .023, .023), (1, .020, .020)], front=(0, -1, 0)), 8, 7, grip(HIDE, .014), None, fine=1.2)
	for s in (-1, 1): knobat = (math.sin(.62) * (R - .03) * s, 0, r0 - math.cos(.62) * (R - .03)); ball(m, knobat, .030, turned(BRONZE, BRONZEDARK, TURQ), 8, 5, share='knob')
@gear
def gale_ring(m):
	"""It sings, and comes back"""
	bronze_ring(m)
	hanging(m, (.15, -.004, .02), .20, .036, grey(), team=True, sway=.025)
	hanging(m, (.13, .006, .01), .15, .030, grey(), team=True, sway=.02)
# ------------------------------------------------------------------ a pestle, a kiln's door, a censer, a fan, a spindle
@gear
def gale_fan(m):
	"""A fan of eleven long blades, silk between them, open as wide as she can reach"""
	n = 11; A = 1.12
	def leaf(u, v): a = (np.asarray(u, 'f8') * 2 - 1) * A; v = np.asarray(v, 'f8'); R = .16 + .62 * v; fold = .014 * np.cos(np.asarray(u, 'f8') * (n - 1) * math.tau) * (.3 + v); return np.stack([np.sin(a) * R, fold, np.cos(a) * R], -1)
	def silk_(c): cloth(c, '#b3a284', weave=0); c.flat(); c.lay('#8b7e6a', span(c.v, .75, .0)); c.lay('#4e4540', span(c.v, .20, .0)); c.lay('#b08336', np.exp(-((c.v - .955) / .03) ** 8)); c.lay('#6a4a37', np.exp(-((c.v - .89) / .012) ** 4)); [c.line([(x0 * c.wide + math.cos(a) * s * (1 - a / 9), c.tall * .58 + math.sin(a) * s * (1 - a / 9)) for a in np.linspace(0, 6.6, 20)], .016, q, .002, .95, (.1, .3), 2) for x0, s, q in ((-.34, .075, '#f8fbff'), (-.10, .10, '#4e4540'), (.14, .085, '#f8fbff'), (.36, .07, '#4e4540'))]; z = np.abs(np.mod(c.u * (n - 1) + .5, 1) - .5); wood(c, '#9a6c44', c.cover((z - .055) * .06) * span(c.v, .97, .95))
	m.surf(leaf, 20, 5, silk_, None, both=True, fine=1.4, off=(0, 9, .5), rim=.010, rims='tb'); m.surf(lambda u, v: leaf(u, np.asarray(v, 'f8') * .0 - .24 * (1 - np.asarray(v, 'f8'))), 10, 1, lambda c: (wood(c, '#76573f'), c.lay('#4a2c1c', np.exp(-((np.mod(c.u * (n - 1) + .5, 1) - 0) / .1) ** 2) * .8)), None, both=True, fine=1.0, off=(0, 9, .5))
	for s in (-1, 1): along(m, [(0, 0, -.10), (math.sin(A * s) * .40, 0, math.cos(A) * .40), (math.sin(A * s) * .80, 0, math.cos(A) * .80)], [(0, .020, .014), (.5, .022, .014), (1, .026, .016)], turned(BRONZE, BRONZEDARK, TURQ), 6, 4, fine=1.0, share='guard')
	haft(m, -.13, .06, .026, grip(RUST, .014), sides=8); ball(m, (0, 0, .03), (.040, .034, .040), turned(BRONZE, BRONZEDARK, TURQ), 9, 6); hanging(m, (0, 0, -.13), .34, .055, grey(), team=True, sway=.03); hanging(m, (.03, .01, -.13), .26, .04, lambda c: (c.lay('#b08336', 1),), sway=.02)


# ------------------------------------------------------------------ more that flies: a wagon's bolt, a pot of slag, a pod of spores
def wagon_bolt(m):
	along(m, [(0, 0, 0), (0, 0, .78)], [(0, .020, .020), (.5, .025, .025), (1, .018, .018)], lambda c: (wood(c, '#8a5a34'), [ribbon(c, [(-c.wide * .5, c.tall * q), (c.wide * .5, c.tall * q)], .018, col) for q, col in ((.24, '#c23a22'), (.30, '#f0e2c0'), (.86, '#3a2c2a'))]), 7, 2, fine=1.1)
	m.poly([(-.016, .74), (-.080, .70), (-.052, .80), (0, 1.0), (.052, .80), (.080, .70), (.016, .74)], .030, lambda c: edged(c, '#c9ccd2', '#5a5a68', [(0, .74), (0, .97)], wide=.014), spine=[(0, .74), (0, .97)], ridge=.014, fine=1.5)
	for i in range(3): a = i / 3 * math.tau; s, q = math.sin(a), math.cos(a); along(m, [(s * .020, q * .020, .24), (s * .075, q * .075, .13), (s * .070, q * .070, .0)], [(0, .006, .004), (.4, .040, .004), (1, .022, .003)], lambda c: (strands(c, '#f4ead4', '#c23a22', 6), c.lay('#c23a22', span(c.v, .55, .9))), 6, 3, (q, -s, 0), .9, share='vane')

# ------------------------------------------------------------------ the heroes'

def bent_away(m):
	"""A bow is drawn bending toward +X; in the hand -X is ahead of who holds it, so it is turned about: the string is on his side, the horns on theirs"""
	about = np.array((-1, -1, 1))
	m.pieces = [dict(p, p=p['p'] * about, **({'n': p['n'] * about} if p.get('n') is not None else {})) for p in m.pieces]

@gear
def eagle_bow(m):
	"""As long as she is: two horns end to end, an eagle's wing along each, the sky's stone at its middle"""
	from windhollow import BRONZE, BRONZEDARK, RUST, TURQ, SAFFRON, IVORY, HIDE, SKYDARK, SKY, feathers
	haft(m, -.10, .10, .022, grip(RUST, .016), sides=8, fine=1.1)
	limb = lambda c: (bone(c, '#a8916e'), c.flat(), c.lay('#5a4030', np.exp(-((np.mod(c.v * 17, 1) - .0) / .13) ** 2) * .6 * span(c.v, .15, .25)), c.lay('#3a2a26', span(c.v, .82, 1)), [metal(c, BRONZE, np.exp(-((c.v - q) / .022) ** 4), dark=BRONZEDARK) for q in (.06, .44, .74)])
	wing = lambda c: (feathers(c, IVORY, SKY, .050), c.lay(SKYDARK, span(-within(c.x, c.y, c.outline), .035, .010) * .8))
	for s in (-1, 1):
		along(m, [(0, 0, s * .08), (.085, 0, s * .26), (.090, 0, s * .50), (-.030, 0, s * .74), (-.140, 0, s * .88), (-.120, 0, s * 1.00), (-.060, 0, s * 1.05)], [(0, .024, .022), (.2, .028, .040), (.55, .022, .040), (.85, .014, .026), (1, .004, .006)], limb, 7, 16, (0, -1, 0), 1.5, share='limb'); ball(m, (.012, 0, s * .11), (.034, .030, .024), turned(BRONZE, BRONZEDARK), 8, 5, share='cap')
		m.poly([(.075, s * .20), (.170, s * .30), (.195, s * .44), (.170, s * .45), (.215, s * .60), (.165, s * .58), (.180, s * .76), (.110, s * .70), (.085, s * .84), (.030, s * .70), (.095, s * .48)], .012, wing, spine=[(.09, s * .25), (.12, s * .70)], ridge=.004, fine=1.5, share='wing' if s > 0 else 'wing2')
	ball(m, (.044, 0, 0), (.030, .034, .036), lambda c: (metal(c, SKY, dark='#4e4540', much=.4), c.lay('#ffffff', bump(c.u, c.v, .5, .35, .10, .14)), put(c, 'glow', .5, 1)), 9, 7); hanging(m, (.02, -.020, -.12), .34, .060, grey(), team=True)
	bent_away(m)
def kited(m, at=(0, 0, 0), low=0.0, high=.80, share='kited', tip=True, lean=0.0):
	from windhollow import BRONZE, BRONZEDARK, RUST, SAFFRON, IVORY, SKYDARK
	x, y, z = at; q = lambda t: (x + lean * t, y, z + t); along(m, [q(low), q(high)], [(0, .008, .008), (1, .008, .008)], lambda c: wood(c, '#927657'), 5, 1, fine=.6, share=share + ' shaft')
	if tip: m.poly([(-.012, high - .05), (-.050, high - .02), (0, high + .14), (.050, high - .02), (.012, high - .05)], .012, lambda c: edged(c, '#8d877e', '#453e3b', [(0, high), (0, high + .1)], wide=.010, light='#cbc3b4'), at=at, ridge=.006, fine=1.3)
	for a in (0, 1): m.poly([(0, low + .02), (.050, low - .03), (.056, low + .16), (0, low + .23), (-.056, low + .16), (-.050, low - .03)], .004, lambda c: (cloth(c, IVORY, weave=0), c.lay(SKYDARK, span(c.y, low + .06, low + .02)), c.lay(SAFFRON, np.exp(-((c.y - low - .08) / .010) ** 4))), at=(x + lean * low, y, z), axes=((math.cos(a * 1.57), math.sin(a * 1.57), 0), (0, 0, 1)), share=share + ' vane', fine=1.0)
def kite_arrow(m):
	"""A kite's tail streaming behind it"""
	kited(m, low=-.40, high=.40); hanging(m, (0, 0, -.38), .55, .060, grey(), team=True); hanging(m, (0, .01, -.38), .38, .040, lambda c: cloth(c, '#b08336'), out=(0, 1, 0))
@gear
def kite_quiver(m):
	"""A case of painted felt, nine of them standing in it, their tails loose"""
	from windhollow import BRONZE, BRONZEDARK, RUST, SAFFRON, IVORY, TURQ, HIDE, ramhorn
	along(m, [(.10, .02, -.42), (0, .02, .12)], [(0, .001, .001), (.03, .060, .050), (.5, .080, .062), (.97, .096, .074), (1, .090, .068)], lambda c: (cloth(c, RUST, weave=.2), c.flat(), leather(c, HIDE, span(np.abs(c.v - .5), .36, .39)), [metal(c, BRONZE, np.exp(-((c.v - q) / .018) ** 4), dark=BRONZEDARK) for q in (.13, .87)], ramhorn(c, 0, c.tall * .5, .050, IVORY, .010)), 11, [0, .03, .3, .6, .97, 1], (0, -1, 0), 1.3)
	for i, (x, y) in enumerate(((-.05, .0), (0, -.02), (.05, .01), (-.025, .045), (.03, .05))): kited(m, (x, .02 + y - .01, .50 + (i % 3) * .035), low=-.02, high=.0 - .42, tip=False, lean=-.18) if 0 else kited(m, (x - .04, y + .02, .10 + (i % 3) * .035), low=0, high=-.30, tip=False, share='q%d' % (i % 2))
	hanging(m, (-.03, .10, .12), .42, .060, grey(), team=True, out=(0, 1, 0))
@gear
def tally_post(m):
	"""The gatepost the herds are counted at, a notch for every head of them, bound in bronze: it swings like the gate"""
	from windhollow import BRONZE, BRONZEDARK, RUST, SAFFRON, IVORY, TURQ, HIDE, hornpaint, ramhorn, felt
	haft(m, -.74, .46, .028, grain('#6a4430'), sides=8); haft(m, -.44, .12, .033, grip(HIDE, .026), sides=8, fine=1.0); ball(m, (0, 0, -.77), (.046, .046, .056), turned(BRONZE, BRONZEDARK), 9, 6); bound(m, .16, .036, .06, turned(BRONZE, BRONZEDARK, TURQ))
	def faces(c):
		wood(c, '#76573f'); c.flat(); W, H = c.wide, c.tall; q = np.mod(c.u * 14, 1) - .5; z = np.mod(c.v * 3, 1)
		for a, b in ((.24, .50), (.58, .84)): on = span(z, a, a + .02) * span(z, b, b - .02) * (np.abs(q) < .20); c.lay('#2c1810', on * .9); c.high = c.high - .005 * on; c.lay('#a88a68', np.exp(-((q - .26) / .05) ** 2) * span(z, a, a + .02) * span(z, b, b - .02) * .6)
		q = np.mod(c.u * 14 / 5, 1) - .5; c.line([(0, 0), (0, .001)], .001, IVORY); on = np.exp(-((q * .5 + (z - .37) * .9) / .022) ** 4) * span(z, .24, .26) * span(z, .50, .48); c.lay('#2c1810', on * .85)
		[metal(c, BRONZE, np.exp(-((c.v - q) / .024) ** 4), dark=BRONZEDARK) for q in (.02, .335, .665, .98)]; [c.dab((a - .5) * W, H * v, .012, .012, TURQ, 1) for a in np.linspace(.05, .95, 8) for v in (.335, .665)]
	along(m, [(0, 0, 1.16), (0, 0, .42)], [(0, .001, .001), (.01, .105, .105), (.33, .112, .112), (.35, .125, .125), (.66, .122, .122), (.68, .112, .112), (.98, .100, .100), (1, .001, .001)], faces, 10, [0, .01, .17, .33, .35, .5, .66, .68, .85, .98, 1], (0, -1, 0), 1.8, square=3.6)
	for s in (-1, 1): horned(m, [(s * .09, 0, 1.06), (s * .24, 0, 1.12), (s * .33, 0, 1.24), (s * .30, 0, 1.40)], .042, hornpaint, steps=8, share='horn'); horned(m, [(s * .10, 0, .72), (s * .22, 0, .74), (s * .29, 0, .82)], .032, hornpaint, steps=5, share='horn')
	hanging(m, (-.05, -.10, .44), .40, .085, grey(), team=True, lean=-.05); hanging(m, (.05, -.10, .44), .30, .065, lambda c: cloth(c, SAFFRON), lean=.06)

# what a hero sets down: each a thing of its own on the ground, its foot at nought
import brinegear
import kilngear
import mothgear
from brinegear import harpoon, lance, pearl
from kilngear import powder_keg, rocket, slagball, slagpot
from mothgear import dust_sac, long_needle as needle
# what flies: drawn standing, and written as a shot (`flying`) in this one place, so none of them can be left standing in the air
SHOTS = dict(harpoon=harpoon, lance=lance, pearl=pearl, slag=slagball, bomb=slagpot, rocket=rocket, keg=powder_keg, gale=gale_javelin, ring=bronze_ring, bolt=wagon_bolt, kite=kite_arrow, needle=needle, spore=dust_sac)
for _name, _drawn in SHOTS.items(): makers[_name + '_shot'] = lambda m, _drawn=_drawn: flying(m, _drawn)

# what a hero's spell sends or wraps: these the effects draw (`src/effects.ts`), so they lie the way they fly already
def laid(m, drawn, big=1.0):
	"""Its point ahead rather than up"""
	drawn(m); a = math.radians(90); s, c = math.sin(a), math.cos(a); turn_ = np.array(((1, 0, 0), (0, c, -s), (0, s, c)))
	m.pieces = [dict(p, p=(p['p'] @ turn_.T) * big, **({'n': p['n'] @ turn_.T} if p.get('n') is not None else {})) for p in m.pieces]
@gear
def lance_flight(m):
	"""Whalebane's, thrown flat"""
	laid(m, lance, big=1.5)
@gear
def arrow_flight(m):
	"""One of nine"""
	laid(m, kite_arrow, big=1.35)
@gear
def rocket_flight(m):
	"""One of the last volley"""
	laid(m, rocket, big=1.25)
@gear
def arrow_bed(m):
	"""What has come down of a sky full of them: they stand in the ground, all leaning from where they came"""
	rng = np.random.default_rng(7)
	for i in range(9):
		r, turn_ = 4.0 * math.sqrt((i + .6) / 9), i * 2.4 + rng.uniform(-.3, .3); x, y = r * math.cos(turn_), r * math.sin(turn_)
		before = len(m.pieces); kite_arrow(m); lean, way = math.radians(180 - rng.uniform(12, 26)), rng.uniform(-.35, .35); s, c = math.sin(lean), math.cos(lean); a, b = math.sin(way), math.cos(way)
		spin = np.array(((b, -a, 0), (a, b, 0), (0, 0, 1))) @ np.array(((1, 0, 0), (0, c, -s), (0, s, c))); big = 1.5
		m.pieces[before:] = [dict(p, p=(p['p'] @ spin.T) * big + np.array((x, y, .46)), **({'n': p['n'] @ spin.T} if p.get('n') is not None else {})) for p in m.pieces[before:]]

# ------------------------------------------------------------------ and what the Coldforge and the Dreadmarrow hold, each in a file of its own
import demongear
makers.update(demongear.makers)
makers.update(kilngear.makers)
makers.update(brinegear.makers)
makers.update(mothgear.makers)
# (and what the riders of the Windhollow hold)
import gear_riders
makers.update(gear_riders.makers)
