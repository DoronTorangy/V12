"""More things for the icons (`props.py` has the shapes and stuffs): each a function of its name, a few lines, in metres, its front to who looks"""
import math

import numpy as np
from mathutils import Vector

from brush import curve
from props import baked, box, chain, lathe, lump, net, pipe, placed, prop, rope, rounded, shines, slab, stuff


def around(many, first=0.0, share=1.0): return [first + i / many * math.tau * share for i in range(many)]


def random(seed): return np.random.RandomState(seed)


def ringed(radius, thick, material, at=(0, 0, 0), turn=(0, 0, 0), squash=1.0):
	line = [(math.cos(a) * radius, 0, math.sin(a) * radius * squash) for a in np.linspace(0, math.tau, 33)]
	return placed(pipe(line, thick, material, 'ring'), at, turn)


# ================================================================ of the body
@prop
def skull(of='bone', jaw=8, glow=None, horns=0.0, crown=False, teeth=True, tone=None):
	"""A skull that looks a little to the left. `jaw`: how far open, degrees. `glow`: the light in its eyes. `horns`: how long"""
	bone, dark = stuff(of, **(tone or {})), stuff('slag', cracks=0, glow=None, base='#0c0808', other='#080606')
	made = [lump([((0, .10, .22), (.40, .46, .38)), ((0, -.16, .16), (.34, .26, .28)), ((0, -.26, -.10), (.20, .16, .17)), ((0, -.33, -.20), (.155, .10, .07)),
		((-.27, -.20, -.06), (.10, .13, .055), (-.35, .02, -.02), (.05, .12, .04)), ((.27, -.20, -.06), (.10, .13, .055), (.35, .02, -.02), (.05, .12, .04)),
		((-.17, -.36, .12), (.13, .07, .045)), ((.17, -.36, .12), (.13, .07, .045)), ((0, -.40, .03), (.045, .05, .10))], bone, .016, 4, .012, .15, 3)]
	for side in (-1, 1): made.append(lump([((side * .155, -.385, .01), (.105, .07, .085))], dark, .014, 2))
	made.append(lump([((-.03, -.435, -.115), (.034, .04, .055)), ((.03, -.435, -.115), (.034, .04, .055))], dark, .010, 1))
	under = [lump([((-.27, .02, -.12), (.05, .08, .10), (-.23, -.12, -.33), (.055, .08, .06), (-.10, -.34, -.40), (.07, .06, .07), (.10, -.34, -.40), (.07, .06, .07), (.23, -.12, -.33), (.055, .08, .06), (.27, .02, -.12), (.05, .08, .10))], bone, .016, 3, .008)]
	if teeth:
		for k in range(8):
			a = (k - 3.5) / 3.5 * 1.05
			made.append(lump([((math.sin(a) * .135, -.30 - math.cos(a) * .125, -.265), (.019, .017, .040))], bone, .008, 2))
			under.append(lump([((math.sin(a) * .125, -.28 - math.cos(a) * .115, -.325), (.018, .016, .036))], bone, .008, 2))
	for one in under:
		one.location, one.rotation_euler = (0, 0, 0), (math.radians(jaw), 0, 0)
	made += under
	if glow:
		for side in (-1, 1): made.append(lump([((side * .155, -.42, .01), (.032, .03, .032))], shines(glow, 14), .012, 1))
	if horns:
		for side in (-1, 1): made.append(pipe([(side * .28, 0, .40, 1.2), (side * .50, 0, .56, 1), (side * .70, -.06, .52 + .28 * horns, .7), (side * .66, -.14, .62 + .62 * horns, .1)], .085, stuff('horn')))
	if crown:
		made += crown_of('iron', .41, (0, .04, .34))
	return made, dict(left=(-.155, -.46, .01), right=(.155, -.46, .01), mouth=(0, -.46, -.30), top=(0, 0, .6))


def crown_of(of, wide, at, spikes=9, tall=.30):
	metal = stuff(of)
	made = [lathe([(wide * .98, -.05), (wide * 1.04, -.05), (wide * 1.06, .06), (wide * 1.0, .06)], metal, 60, at, rough=.006, lumps=.1)]
	for i, a in enumerate(around(spikes, .2)):
		high = tall * (1 if i % 2 else .66)
		x, y = math.cos(a) * wide * 1.03, math.sin(a) * wide * 1.03
		made.append(pipe([(at[0] + x, at[1] + y, at[2] + .02, 1.5), (at[0] + x * 1.03, at[1] + y * 1.03, at[2] + high * .5, 1.0), (at[0] + x * 1.12, at[1] + y * 1.12, at[2] + high, .1)], .042, metal))
	return made


@prop
def crown(of='iron', wet=False):
	made = crown_of(of, .5, (0, 0, 0), 9, .52)
	if wet: made.append(lump([((-.2, -.52, .0), (.10, .03, .06)), ((-.24, -.53, -.10), (.03, .02, .10)), ((.1, -.53, .02), (.14, .03, .04)), ((.14, -.54, -.12), (.025, .02, .12))], stuff('blood'), .014, 3))
	return made, dict(top=(0, 0, .5))


@prop
def ribs(of='bone', heart=None, heat=9.0, broken=0, spread=1.0):
	"""A breast laid open: ribs, and what is behind them (`heart`: a stuff)"""
	bone = stuff(of)
	made = [pipe([(0, .30, -.85, 1), (0, .36, -.3, 1), (0, .34, .3, .9), (0, .28, .75, .8)], .075, bone), pipe([(0, -.40, .42, 1.3), (0, -.47, .05, 1), (0, -.44, -.22, .5)], .060, bone)]
	for i in range(7):
		z, wide = .52 - i * .17, (.36, .48, .56, .60, .60, .56, .46)[i] * spread
		for side in (-1, 1):
			end = i < 5 and not (broken and (i * 2 + side) % broken == 0)
			line = [(0, .32, z, 1), (side * wide * .62, .30, z + .05, 1.05), (side * wide, 0, z - .06, 1), (side * wide * .82, -.30, z - .16, .95)]
			if end: line.append((side * .05, -.44, z - .20 + .03 * i, .8))
			else: line[-1] = (*line[-1][:3], .45)
			made.append(pipe(line, .042, bone))
	if heart:
		skin = stuff(heart) if heart != 'ember' else stuff('slag', cracks=2.4, heat=heat, gap=.10, scale=2.4)
		made.append(lump([((-.06, 0, .10), (.19, .16, .18)), ((.10, 0, .14), (.15, .14, .15)), ((0, -.02, -.10), (.13, .12, .16)), ((.02, 0, -.24), (.05, .05, .07)), ((.03, .02, .30), (.06, .06, .12))], skin, .018, 4, .012, .1))
	return made, dict(heart=(0, -.1, .08))


@prop
def eye(iris='#c8901c', skin='flesh', lids=.5, slit=False, veins=1.0, wet=True, tone=None):
	"""One eye, close: `lids` how far open"""
	from posters import Nodes, tint
	n = Nodes('eyeball')
	where = n.add('TexCoord', out=3)
	x, y, z = n.add('SeparateXYZ', Vector=where).node.outputs
	far = n.sum('SQRT', n.sum('ADD', n.sum('MULTIPLY', x, x), n.sum('MULTIPLY', z, z)))
	off = n.sum('SQRT', n.sum('ADD', n.sum('MULTIPLY', n.sum('MULTIPLY', x, x), 9.0 if slit else 1.0), n.sum('MULTIPLY', n.sum('MULTIPLY', z, z), .5 if slit else 1.0)))
	white = n.mix(n.sum('MULTIPLY', n.clouds(n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(3, 3, 12)), 1.6, 8.0, .48, .60), veins), tint('#d8ccb8'), tint('#a02a1c'))
	lines = n.clouds(n.add('CombineXYZ', X=n.sum('MULTIPLY', n.sum('ARCTAN2', z, x), 5.0), Y=n.sum('MULTIPLY', far, 2.0), Z=0.0), 2.0, 5.0, .30, .70)
	ring = n.mix(lines, tint(iris, 1.4), tint(iris, .25))
	colour = n.mix(n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=far, From_Min=.30, From_Max=.265), white, ring)
	colour = n.mix(n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=n.sum('ABSOLUTE', n.sum('SUBTRACT', far, .285)), From_Min=.030, From_Max=.0), colour, tint('#0c0604'))
	colour = n.mix(n.add('MapRange', interpolation_type='SMOOTHSTEP', Value=off, From_Min=.125, From_Max=.105), colour, tint('#020202'))
	ball = lathe([(0, -.60), (.30, -.52), (.52, -.30), (.60, 0), (.52, .30), (.30, .52), (0, .60)], n.done(n.add('BsdfPrincipled', Base_Color=colour, Roughness=.08, Coat_Weight=1.0)), 64)
	rounded(ball, 0, 1)
	flesh = stuff(skin, dents=.6, grain=1.2, **(tone or {}))
	made = [ball]
	for up in (1, -1):
		rows = []
		for k, (by, thick) in enumerate(((0, 0), (.05, .05), (.20, .07), (.42, .03), (.70, .10), (1.05, .05), (1.5, .05))):
			row = []
			for u in np.linspace(-1, 1, 40):
				edge = lids * .56 * max(0, 1 - abs(u) ** 2.2) * (1 if up > 0 else .62)
				zz = up * (edge + by) + .10 * u * (1 - by * .5)
				xx = u * (.70 + by * .8)
				deep = -math.sqrt(max(.01, .66 ** 2 - min(xx * xx + zz * zz * .8, .42))) - thick * 1.3 + max(0, math.hypot(xx, zz) - .62) * .30
				row.append((xx, deep, zz))
			rows.append(row)
		made.append(rounded(net(np.array(rows), flesh, thick=.05), 0, 2, .02, .14, 3))
	return made, dict(iris=(0, -.6, 0))


@prop
def jaws(of='flesh', open_=.55, tone=None, tongue=True):
	"""A mouth one looks into: two rows of long teeth, a throat"""
	bone, flesh = stuff('bone'), stuff(of, wet=1.0, dents=.7, **(tone or dict(base='#6a2420', other='#421416', dark='#120404')))
	r = random(7)
	made = []
	for up in (1, -1):
		rim = [(math.sin(a) * .74, -.05 - math.cos(a) * .16, up * (open_ * math.cos(a) + .10)) for a in np.linspace(-1.45, 1.45, 12)]
		made.append(pipe([(*p, 1) for p in rim], .15, flesh))
		made.append(pipe([(x * 1.18, y + .12, z + up * .16, 1.2) for x, y, z in rim], .17, stuff('charred' if of == 'charred' else of, dents=.8, **({} if of == 'charred' else (tone or {})))))
		for i, a in enumerate(np.linspace(-1.2, 1.2, 9)):
			long = (.34 if i % 2 else .22) * r.uniform(.8, 1.2) * (1 - .25 * abs(a))
			x, z = math.sin(a) * .72, up * (open_ * math.cos(a) + .04)
			made.append(pipe([(x, -.18, z + up * .05, 1.1), (x * .97, -.22, z - up * long * .5, .8), (x * .93, -.18, z - up * long, .08)], .062, bone, 'tooth'))
	made.append(net(np.array([[(math.cos(a) * w, y, math.sin(a) * w * open_ * 1.3) for a in around(24)] for w, y in ((.80, .0), (.66, .35), (.44, .8), (.2, 1.3), (.01, 1.6))]), stuff(of, wet=1.0, base='#4a1010', other='#2a0808', dark='#080202'), True))
	if tongue: made.append(lump([((0, .5, -open_ * .55), (.24, .2, .09), (.02, .1, -open_ * .62), (.22, .2, .08), (.06, -.22, -open_ * .52), (.15, .16, .055))], flesh, .02, 5, .01, .06))
	return made, dict(throat=(0, .6, 0), drip=(.1, -.2, -open_ * .4))


@prop
def arm(of='flesh', wrap=None, cuts=0, holes=0, tone=None):
	"""A forearm that lies across: cut, wrapped, or eaten"""
	skin = stuff(of, **(tone or {}))
	made = [lump([((-1.3, 0, 0), (.3, .17, .17), (-.6, 0, .02), (.3, .20, .21), (.1, 0, 0), (.3, .16, .17), (.7, 0, -.01), (.2, .12, .13), (.95, 0, -.01), (.16, .10, .15), (1.3, 0, 0), (.2, .09, .17))], skin, .02, 6, .012, .1)]
	r = random(3)
	for i in range(cuts):
		x = -.55 + i * .34
		made.append(lump([((x - .07, -.175, .13), (.022, .04, .03), (x, -.20, 0), (.040, .035, .06), (x + .06, -.165, -.14), (.02, .04, .03))], stuff('blood'), .010, 2))
	if wrap: made += rope([(x, math.cos(x * 24) * .215, math.sin(x * 24) * .215) for x in np.linspace(-.75, .35, 90)], .030, stuff(wrap), 1)
	return made, dict(cut=(-.2, -.2, 0), end=(.95, 0, 0))


@prop
def ball(of='shell', size=.5, glow=None, heat=4.0, **more):
	"""Something round: a pearl, a stone, a drop"""
	skin = shines(glow, heat) if glow else stuff(of, **more)
	return [lump([((0, 0, 0), size)], skin, size * .07, 4, .004 if glow else .012, .15)], dict(face=(0, -size, 0))


@prop
def crystals(of='ice', many=11, wide=.7, tall=1.0, seed=2, **more):
	"""Edged crystals out of one root: salt, glass, ice"""
	r, made, skin = random(seed), [], stuff(of, **more)
	for i in range(many):
		a, lean = r.uniform(0, math.tau), r.uniform(.05, .75) * (i > 0)
		way = Vector((math.cos(a) * lean, math.sin(a) * lean * .7, 1)).normalized()
		long, big = tall * r.uniform(.35, .8) * (1.25 if i == 0 else 1), wide * r.uniform(.10, .19)
		one = lathe([(0, 0), (big, .02), (big * 1.08, long * .72), (0, long)], skin, 6)
		one.data.shade_flat()
		one.rotation_mode, one.rotation_quaternion = 'QUATERNION', way.to_track_quat('Z', 'Y')
		one.location = (math.cos(a) * wide * .22 * lean, math.sin(a) * wide * .2 * lean, -.05)
		made.append(one)
	return made, dict(top=(0, 0, tall * .9))


@prop
def shackles(of='rust', broken=False):
	"""Two irons and what is between them"""
	metal = stuff(of)
	made = []
	for side in (-1, 1):
		made += [placed(lathe([(.30, -.13), (.36, -.13), (.37, 0), (.36, .13), (.30, .13), (.29, 0), (.30, -.13)], metal, 48, rough=.006), (side * .62, 0, -.10), (0, side * 14, 0)), box((.10, .16, .30), metal, (side * .98, -.02, -.02), (0, side * 14, 0), .02, .006)]
	ends = ([(-.32, -.05, -.02), (-.15, -.12, -.30), (-.05, -.10, -.62)], [(.32, -.05, -.02), (.2, -.1, -.35), (.22, -.12, -.75)]) if broken else ([(-.32, -.05, -.02), (0, -.12, -.36), (.32, -.05, -.02)],)
	for line in ends: made += chain(line, .16, metal)
	return made, {}


@prop
def whorl(of='shell', tone=None):
	"""A great snail's shell that winds in on itself, its mouth to who looks"""
	skin = stuff(of, **{**dict(cracks=0), **(tone or {})})
	line = []
	for t in np.linspace(0, 1, 150):
		a = t * math.tau * 2.9 + 1.2
		big = math.exp(-2.6 * t)
		line.append((math.cos(a) * .62 * big, -.30 * t, math.sin(a) * .62 * big, big * (1 + .05 * math.sin(t * 150))))
	made = [lump([tuple(part for x, y, z, big in line for part in ((x, y, z), max(.05, .40 * big)))], skin, .022, 4, .018, .14)]
	at, way = Vector(line[0][:3]), Vector(line[0][:3]) - Vector(line[2][:3])
	turn = way.to_track_quat('Z', 'Y')
	for one in (lathe([(.40, -.02), (.50, .10), (.53, .14), (.44, .12), (.30, -.02), (.12, -.22), (0, -.3)], stuff(of, base='#d8b8a0', other='#a87c6c', cracks=0), 48, rough=.012, lumps=.2),):
		one.rotation_mode, one.rotation_quaternion, one.location = 'QUATERNION', turn, at
		made.append(one)
	for i in range(2, 56, 5):
		p, big = Vector(line[i][:3]), line[i][3]
		out = Vector((p.x, -.5 * big, p.z)).normalized()
		made.append(pipe([(*(p + out * .34 * big), 1), (*(p + out * .62 * big), .1)], .075 * big, skin))
	return made, {}


@prop
def pot(of='clay', lid=False, tone=None, handles=True):
	"""A pot with a belly"""
	skin = stuff(of, **(tone or {}))
	made = [lathe([(0, -.62), (.26, -.62), (.30, -.56), (.52, -.20), (.56, .06), (.46, .34), (.26, .48), (.24, .58), (.33, .66), (.27, .66), (.19, .55)], skin, 72, rough=.008, lumps=.2)]
	if handles: made += [pipe([(s * .27, 0, .56, .9), (s * .58, 0, .58, 1), (s * .66, 0, .34, 1), (s * .49, 0, .18, 1.1)], .055, skin) for s in (-1, 1)]
	if lid: made += [lathe([(.34, .66), (.30, .74), (.12, .82), (.07, .86), (.10, .94), (0, .97)], skin, 48)]
	return made, dict(mouth=(0, 0, .62))


# ================================================================ of the war
@prop
def helmet(of='iron', dent=False, plume=True, tone=None):
	"""A soldier's helmet with a bar over the nose; `dent`: somebody hit it"""
	metal = stuff(of, **(tone or {}))
	bowl = lathe([(.44, -.42), (.47, -.40), (.46, -.10), (.45, .10), (.40, .30), (.28, .46), (.12, .55), (.0, .57)], metal, 72, squash=1.12, rough=.008, lumps=.12)
	made = [bowl, lathe([(.45, -.05), (.49, -.05), (.49, .05), (.45, .05)], stuff('bronze'), 72, squash=1.12)]
	if dent: baked(bowl, lambda p: p + np.exp(-(((p - np.array([-.18, -.42, .24])) ** 2).sum(1) / .035))[:, None] * np.array([(.10, .24, -.12)]))
	dark = stuff('slag', cracks=0, glow=None, base='#0a0808', other='#050404')
	for side in (-1, 1): made.append(lump([((side * .16, -.45, -.14), (.11, .07, .05))], dark, .012, 2))
	made.append(slab([(-.045, .05), (.045, .05), (.035, -.32), (0, -.38), (-.035, -.32)], .05, stuff('bronze'), .008, (0, -.53, -.02)))
	made.append(slab([(-.035, -.05), (.035, -.05), (.03, -.50), (-.03, -.50)], .04, dark, .008, (0, -.49, .06)))
	if plume: made.append(pipe([(0, -.30, .50, .6), (0, 0, .66, 1.3), (0, .35, .55, 1.2), (0, .55, .20, .8), (0, .62, -.2, .3)], .085, stuff('hide', base='#6a2a20', other='#3a1612')))
	return made, dict(dent=(-.2, -.5, .25), top=(0, 0, .6), eyes=(0, -.52, -.14))


@prop
def shield(of='wood', rim='iron', split=False, boss=True, tone=None, paint=None):
	"""A round shield of boards, its rim and boss of iron; `split`: broken in two"""
	made, r = [], random(5)
	wood_ = stuff(of, **(tone or {}))
	for i in range(7):
		x0, x1 = -.78 + i * .2229, -.78 + (i + 1) * .2229 - .008
		zs = lambda x: math.sqrt(max(.0, .78 ** 2 - x * x))
		cut = -.05 + .5 * (x0 + .1) if split else None
		line = [(x, zs(x)) for x in np.linspace(x0, x1, 5)]
		foot = [(x, -zs(x)) for x in np.linspace(x1, x0, 5)]
		if split:
			for part, off in ((line + [(x1, cut + r.uniform(-.08, .08)), ((x0 + x1) / 2, cut + r.uniform(-.16, .16)), (x0, cut + r.uniform(-.08, .08))], .07), (foot + [(x0, cut + r.uniform(-.08, .08)), (x1, cut + r.uniform(-.08, .08))], -.07)):
				made.append(slab(part, .07, wood_, .006, (off * .5, r.uniform(-.02, .02), off), (0, off * 60, 0), .004, seed=i + 1))
		else: made.append(slab(line + foot, .07, wood_, .006, (0, r.uniform(-.01, .01), 0), rough=.004, seed=i + 1))
	metal = stuff(rim)
	if not split: made.append(ringed(.78, .045, metal))
	else: made += [placed(pipe([(math.cos(a) * .78, 0, math.sin(a) * .78) for a in np.linspace(lo, hi, 20)], .045, metal), (o * .5, 0, o), (0, o * 60, 0)) for lo, hi, o in ((-.1, 2.75, .07), (3.1, 6.0, -.07))]
	if boss: made.append(lathe([(.25, 0), (.26, .03), (.20, .06), (.17, .12), (.09, .19), (0, .21)], metal, 48, (0, -.04, 0), (90, 0, 0)))
	return made, dict(boss=(0, -.25, 0))


@prop
def arrow(of='wood', head='iron', feather='#c8b890', long=1.5, barbed=False):
	"""An arrow, its point up"""
	made = [pipe([(0, 0, 0), (0, 0, long)], .022, stuff(of))]
	tip = [(0, .30), (-.075, .06), (-.10, -.06), (-.03, 0), (.03, 0), (.10, -.06), (.075, .06)] if barbed else [(0, .28), (-.065, .06), (-.03, 0), (.03, 0), (.065, .06)]
	made.append(slab(tip, .035, stuff(head), .004, (0, 0, long - .02)))
	down = stuff('cloth', base=feather, other='#7a6a50', edge=None, stretch=(1, 1, 5))
	for turn in (0, 120, 240): made.append(slab([(.02, .04), (.10, -.02), (.105, .24), (.02, .34)], .008, down, .002, (0, 0, .06), (0, 0, turn), .003))
	return made, dict(tip=(0, 0, long + .28), tail=(0, 0, 0))


@prop
def banner(of='cloth', tone=None, torn=True, pole='wood'):
	"""A torn banner on its pole, the wind in it"""
	u, v = np.meshgrid(np.linspace(0, 1, 60), np.linspace(0, 1, 50))
	ragged = .10 * np.sin(v * 19) + .07 * np.sin(v * 43 + 1)
	long = 1.30 + (ragged - .35 * np.abs(v - .5) * -1 if torn else 0)
	x = u * long
	places = np.stack([x + .04, .16 * np.sin(u * 6.5 + v * 1.6) * u ** .6, .95 - v * .95 + .10 * np.sin(u * 4) * u - .22 * u * u], -1)
	made = [rounded(net(places, stuff(of, **(tone or {})), thick=.012), 0, 1, .012, .12), pipe([(0, 0, -1.9), (0, 0, 1.15)], .040, stuff(pole)), pipe([(0, 0, 1.12, 1.3), (0, 0, 1.26, 1.5), (0, 0, 1.55, .05)], .05, stuff('iron'))]
	made += [ringed(.055, .016, stuff('leather'), (0, 0, z), (90, 0, 0)) for z in (.92, .48, .04)]
	return made, dict(top=(0, 0, 1.5), cloth=(.6, 0, .4))


@prop
def hammer(head='iron', of='wood', long=1.15):
	"""A smith's hammer, its head up"""
	return [box((.62, .28, .28), stuff(head), (0, 0, long), bevel=.035, rough=.01), box((.10, .32, .32), stuff('rust'), (0, 0, long), bevel=.012, rough=.004), pipe([(0, 0, -.1, 1.15), (0, 0, .4, .9), (0, 0, long + .18, .95)], .055, stuff(of)),
		*rope([(.058 * math.cos(a), .058 * math.sin(a), -.05 + .30 * a / 40) for a in np.linspace(0, 40, 80)], .012, stuff('leather'), 1)], dict(head=(-.33, 0, long), hand=(0, 0, 0))


@prop
def planks(many=5, hole=False, nails=True, turn=0, of='wood', broken=0.0):
	"""Boards side by side, one new among the old; `hole`: what is behind one sees through it"""
	r, made = random(9), []
	for i in range(many):
		z = (i - (many - 1) / 2) * .30
		tone = dict(base='#a07a4c', other='#7a5a34') if i == 1 else dict()
		long = 2.6 - (r.uniform(0, broken) if broken else 0)
		if hole and i in (many // 2, many // 2 - 1):
			for side in (-1, 1): made.append(slab([(side * 1.4, .14), (side * 1.4, -.14), (side * r.uniform(.30, .5), -.14), (side * r.uniform(.22, .34), -.05), (side * r.uniform(.36, .52), .03), (side * r.uniform(.24, .4), .14)], .08, stuff(of, stretch=(.5, 5, 5)), .006, (0, 0, z), seed=i + 1))
			continue
		made.append(box((long, .08, .285), stuff(of, stretch=(.5, 5, 5), **tone), (r.uniform(-.1, .1), r.uniform(-.015, .015), z), (0, r.uniform(-1.5, 1.5), 0), .008, .006, .2, i + 1))
		if nails:
			for x in (-.62, .62): made.append(lathe([(0, .02), (.035, .018), (.042, .0), (.03, -.01)], stuff('iron'), 16, (x, -.05, z + r.uniform(-.05, .05)), (90, 0, 0)))
	return made, dict(hole=(0, 0, 0))


@prop
def sack(of='hide', gold=True):
	"""A tied sack that leans, what is in it running out"""
	made = [lump([((0, 0, .34), (.44, .36, .36)), ((.04, 0, .62), (.30, .26, .24)), ((.05, 0, .84), (.12, .11, .10)), ((.07, 0, 1.0), (.20, .16, .07))], stuff(of, dents=.8), .022, 5, .035, .18, 2)]
	made += rope([(.05 + .135 * math.cos(a), .125 * math.sin(a), .86 + .012 * a / 6) for a in np.linspace(0, 19, 60)], .024, stuff('hide', base='#b89a6a'), 2)
	return made, dict(neck=(.05, 0, .86), foot=(0, -.3, 0))


@prop
def axe(of='wood', head='iron', long=1.5):
	"""A woodman's axe, its edge to the left"""
	blade = [(.10, .16), (-.05, .15), (-.24, .30), (-.36, .34), (-.43, .10), (-.43, -.12), (-.36, -.34), (-.22, -.24), (-.05, -.14), (.10, -.15)]
	thing = slab(blade, .12, stuff(head), .006, (0, 0, long), rough=.004)
	baked(thing, lambda p: np.stack([p[:, 0], p[:, 1] * np.clip(1.05 + p[:, 0] * 2.1, .06, 1), p[:, 2]], -1))
	return [thing, pipe([(.06, 0, -.1, 1.2), (0, 0, .4, .95), (.03, 0, long + .20, 1)], .050, stuff(of))], dict(edge=(-.43, 0, long), hand=(0, 0, 0))


@prop
def logs(many=6):
	"""Cut trunks, their ends to who looks"""
	made, r = [], random(2)
	from posters import Nodes, tint
	n = Nodes('rings')
	where = n.add('TexCoord', out=3)
	x, y, _ = n.add('SeparateXYZ', Vector=n.add('VectorMath', operation='ADD', i0=where, i1=n.add('VectorMath', operation='SCALE', i0=n.add('TexNoise', out=1, Vector=where, Scale=3.0), Scale=.10))).node.outputs
	far = n.sum('SQRT', n.sum('ADD', n.sum('MULTIPLY', x, x), n.sum('MULTIPLY', y, y)))
	lines = n.sum('MULTIPLY_ADD', n.sum('SINE', n.sum('MULTIPLY', far, 120.0)), .5, .5)
	cut = n.done(n.add('BsdfPrincipled', Base_Color=n.mix(n.sum('MULTIPLY', lines, .7), tint('#c89a62'), tint('#8a5a30')), Roughness=.8))
	bark = stuff('wood', base='#4a3828', other='#2e2218', dents=1.2, stretch=(4, 4, .5))
	for i, (x, z) in enumerate(((-.52, .24), (0, .24), (.52, .25), (-.26, .69), (.27, .70), (0, 1.13))[:many]):
		big, y = r.uniform(.235, .262), r.uniform(-.12, .10)
		made.append(lathe([(big * .97, -1.5), (big, -.8), (big, 0)], bark, 40, (x, y, z), (90, 0, 0), .02, .10))
		made.append(lathe([(big * .99, -.02), (big * .93, .012), (big * .5, .016), (0, .014)], cut, 40, (x, y, z), (90, r.uniform(0, 90), 0)))
	return made, dict(top=(0, 0, 1.4))


@prop
def lantern(of='iron', glow='#ffd890', strength=10.0, wrapped=False):
	"""A lantern that hangs: a cage, a flame in it"""
	metal = stuff(of)
	made = [lathe([(.30, -.52), (.34, -.50), (.34, -.42), (.27, -.40)], metal, 6), lathe([(.27, .34), (.36, .32), (.32, .42), (.12, .62), (.05, .68), (0, .68)], metal, 6), ringed(.12, .024, metal, (0, 0, .80))]
	for a in around(6): made.append(pipe([(math.cos(a) * .29, math.sin(a) * .29, -.42), (math.cos(a) * .31, math.sin(a) * .31, 0), (math.cos(a) * .29, math.sin(a) * .29, .36)], .024, metal))
	made.append(lump([((0, 0, -.16), (.09, .09, .10)), ((.01, 0, .02), (.055, .055, .13)), ((0, 0, .15), (.02, .02, .08))], shines(glow, strength), .014, 3))
	made.append(lathe([(0, -.42), (.11, -.42), (.10, -.24), (0, -.23)], stuff('wax'), 24))
	made.append(pipe([(0, 0, .90), (.03, 0, 1.4), (0, 0, 2.2)], .020, metal))
	if wrapped:
		u, v = np.meshgrid(np.linspace(0, math.tau, 90), np.linspace(0, 1, 40))
		wide = .40 + .035 * np.sin(u * 7 + v * 5) * v
		made.append(rounded(net(np.stack([np.cos(u) * wide, np.sin(u) * wide, .46 - v * (.72 + .12 * np.sin(u * 3))], -1), stuff('silk', base='#6a5a8a', other='#3c3258'), thick=.012), 0, 1, .02, .1))
		made += rope([(.41 * math.cos(a), .41 * math.sin(a), .30) for a in np.linspace(0, math.tau, 30)], .018, stuff('hide'), 2)
	return made, dict(flame=(0, -.05, 0), top=(0, 0, .8))


@prop
def candle(tall=.7, lit=True):
	made = [lathe([(0, -.35), (.20, -.35), (.185, -.1), (.18, tall - .35), (.13, tall - .33), (0, tall - .37)], stuff('wax'), 40, rough=.015, lumps=.10), pipe([(0, 0, tall - .38), (.01, 0, tall - .24)], .014, stuff('slag', cracks=0, glow=None))]
	made.append(lump([((-.17, -.06, tall - .45), (.03, .03, .10)), ((.10, -.15, tall - .52), (.03, .03, .16)), ((-.05, -.18, tall - .42), (.035, .03, .08)), ((0, 0, -.35), (.30, .30, .04))], stuff('wax'), .014, 3))
	return made, dict(wick=(0, 0, tall - .22))


@prop
def drum(tone=None):
	"""A war drum of hide, seen from above"""
	hide, wood_ = stuff('hide', base='#c8a878', other='#a07c50', sheen=0), stuff('wood', base='#5a3422', other='#3a2016')
	made = [lathe([(0, .50), (.66, .50), (.72, .485), (.74, .42), (.72, .34)], hide, 64, rough=.008, lumps=.2), lathe([(.70, .44), (.76, .1), (.72, -.35), (.58, -.62)], wood_, 64, rough=.012, lumps=.2)]
	for i in range(14):
		a, b = i / 14 * math.tau, (i + .5) / 14 * math.tau
		for q in (a, a + math.tau / 14): made.append(pipe([(math.cos(q) * .755, math.sin(q) * .755, .37), (math.cos(b) * .775, math.sin(b) * .775, 0), (math.cos(b) * .70, math.sin(b) * .70, -.45)], .016, stuff('hide', base='#d8c090')))
	made.append(ringed(.755, .035, stuff('leather'), (0, 0, .37), (90, 0, 0)))
	return made, dict(skin=(0, 0, .5))


@prop
def drumstick():
	return [pipe([(0, 0, 0, 1), (0, 0, 1.0, .8)], .040, stuff('bone')), lump([((0, 0, 1.06), (.12, .12, .14))], stuff('hide'), .014, 4, .01)], dict(tip=(0, 0, 1.18))


@prop
def horn(bands=True):
	"""A great horn one blows"""
	line = curve([(-1.0, 0, .55), (-.75, 0, .12), (-.25, 0, -.18), (.35, 0, -.10), (.85, 0, .35)], 8)
	n = len(line)
	made = [pipe([(*p, .16 + .84 * (i / n) ** 1.3) for i, p in enumerate(line)], .30, stuff('horn', stretch=(1.5, 5, 1.5)))]
	made += [placed(lathe([(.30, -.03), (.335, 0), (.35, .05), (.30, .06)], stuff('bronze'), 40), (.86, 0, .36), (0, 48, 0)), placed(lathe([(.27, -.02), (.0, -.10)], stuff('slag', cracks=0, glow=None, base='#0a0604', other='#060404'), 40), (.90, 0, .40), (0, 48, 0))]
	if bands:
		for t, big in ((.30, .115), (.62, .19)):
			i = int(t * n)
			way = line[i + 1] - line[i - 1]
			made.append(placed(lathe([(big, -.05), (big * 1.12, -.03), (big * 1.12, .03), (big, .05)], stuff('bronze'), 32), tuple(line[i]), (0, math.degrees(math.atan2(way[0], way[2])), 0)))
	made += rope([(-.62, -.05, .0), (-.2, -.12, -.75), (.3, -.1, -.55), (.30, -.05, -.30)], .025, stuff('leather'), 3)
	return made, dict(bell=(.95, 0, .45), mouth=(-1.0, 0, .55))


@prop
def ram(tone=None, glow=None):
	"""A ram's horned skull from the front: what a herd is led by"""
	bone, horn_ = stuff('bone', **(tone or {})), stuff('horn', **(tone or {}))
	dark = stuff('slag', cracks=0, glow=None, base='#0c0806', other='#080606')
	made = [lump([((0, .1, .30), (.26, .24, .22)), ((0, -.05, .05), (.20, .18, .26)), ((0, -.16, -.32), (.125, .13, .26)), ((0, -.20, -.58), (.10, .10, .07)), ((-.20, -.06, .14), (.07, .09, .07)), ((.20, -.06, .14), (.07, .09, .07))], bone, .014, 5, .01, .1)]
	for side in (-1, 1):
		made.append(lump([((side * .17, -.18, .10), (.055, .06, .07))], shines(glow, 12) if glow else dark, .012, 2))
		made.append(lump([((side * .045, -.29, -.46), (.028, .04, .09))], dark, .010, 1))
		spiral = []
		for t in np.linspace(0, 1, 30):
			a = t * 5.6 - .5
			far = .42 - .22 * t
			spiral.append((side * (.52 + math.cos(a + 2.4) * far + .26 * t), .10 - .38 * t, .26 + math.sin(a + 2.4) * far * -1, 1 - .86 * t ** 1.4))
		made.append(pipe(spiral, .135, horn_))
	return made, dict(eyes=(0, -.2, .1), top=(0, 0, .55), left=(-.17, -.24, .10), right=(.17, -.24, .10))


@prop
def hoof(of='hide'):
	"""A great cloven foot from below and before, coming down"""
	wool = stuff(of, base='#8a7452', other='#5a4630', dents=1.0)
	made = [lump([((0, .1, .35), (.24, .26, .2), (.02, .15, .9), (.20, .22, .3), (0, .3, 1.7), (.30, .32, .4))], wool, .03, 3, .05, .12, 2)]
	r = random(6)
	for _ in range(34):
		a = r.uniform(0, math.tau)
		x, y = math.cos(a) * .27, .1 + math.sin(a) * .28
		made.append(pipe([(x * .8, y, .62, 1), (x * 1.25, y * 1.1 - .03, .36, .9), (x * 1.32 + r.uniform(-.05, .05), y * 1.1, .10 + r.uniform(-.06, .08), .1)], .050, wool))
	for side in (-1, 1): made.append(lump([((side * .16, .0, .06), (.145, .26, .17), (side * .15, -.16, -.05), (.12, .19, .10))], stuff('horn', base='#3a2c22', other='#5c4832'), .018, 4, .012, .1))
	return made, dict(sole=(0, -.1, -.1))


@prop
def wheel(of='wood', spokes=9):
	"""A wain's wheel"""
	timber = stuff(of)
	made = [ringed(.92, .095, timber), ringed(.985, .040, stuff('rust')), lathe([(0, -.16), (.17, -.14), (.20, 0), (.17, .14), (.10, .20), (0, .20)], timber, 32, turn=(90, 0, 0)), lathe([(.205, -.05), (.22, 0), (.205, .05)], stuff('iron'), 32, turn=(90, 0, 0))]
	for a in around(spokes): made.append(pipe([(math.cos(a) * .15, 0, math.sin(a) * .15, .8), (math.cos(a) * .5, 0, math.sin(a) * .5, 1.05), (math.cos(a) * .9, 0, math.sin(a) * .9, .8)], .050, timber))
	return made, dict(hub=(0, -.2, 0))


@prop
def tooth_flags(many=6, colours=('#a83a24', '#c8902c', '#3a7a78', '#d8c8a4')):
	"""Strips of cloth on a line, the wind in them"""
	made = rope([(-1.6, 0, .55), (-.5, 0, .38), (.5, 0, .45), (1.6, 0, .80)], .022, stuff('hide', base='#c0a478'), 3)
	r = random(4)
	for i in range(many):
		x = -1.2 + i * 2.4 / (many - 1)
		top = .47 + .06 * x + .10 * x * x * .5
		u, v = np.meshgrid(np.linspace(0, 1, 16), np.linspace(0, 1, 40))
		wave = r.uniform(0, 6)
		places = np.stack([x + (u - .5) * .30 + v * v * .80, .14 * np.sin(v * 7 + wave) * v, top - v * (.95 - .45 * v) + .05 * np.sin(v * 9 + wave + u) + .04 * np.sin(u * 20) * (v > .94)], -1)
		made.append(rounded(net(places, stuff('cloth', base=colours[i % len(colours)], other=colours[i % len(colours)], sheen=.2), thick=.010), 0, 1, .012, .1))
	return made, {}


@prop
def feather(colour='#d8d2c4', other='#6a5e50', glow=None):
	"""One great feather, its quill down: split where the wind went through it, down at its foot"""
	u, v = np.meshgrid(np.linspace(-1, 1, 81), np.linspace(0, 1, 260))
	wide = .20 * np.clip(np.sin(np.clip(v * .96 + .04, 0, 1) ** .80 * math.pi), 0, 1) ** .55 * (1 + .03 * np.sin(v * 130 + np.abs(u) * 5))
	for at, side, deep in ((.30, 1, .75), (.47, -1, .85), (.60, 1, .6), (.74, -1, .7), (.82, 1, .5), (.12, -1, .6), (.17, 1, .7)):
		wide = wide * (1 - deep * np.exp(-((v - at) / .009) ** 2) * (u * side > 0) * np.abs(u))
	wide = wide * np.where(v < .10, .8 + .5 * np.sin(v * 900) ** 2, 1)
	places = np.stack([u * wide + .28 * v * v, -.05 * np.abs(u) + .10 * np.sin(v * 3), -.9 + v * 1.9 + np.abs(u) * wide * .75], -1)
	down = stuff('cloth', base=colour, other=other, edge=None, stretch=(1, 1, 5), sheen=.5, **(dict(cracks=2.0, glow=glow, heat=5.0) if glow else {}))
	return [net(places, down, thick=.012), pipe([(-.04, -.02, -1.25, 1), (0, -.02, -.9, 1), (.06, -.05, 0, .7), (.27, -.05, .95, .15)], .030, stuff('bone'))], dict(tip=(.28, 0, 1.0))


@prop
def bellows():
	"""A forge's bellows, wide open"""
	hide, wood_, iron = stuff('leather'), stuff('wood'), stuff('iron')
	made = []
	board = [(math.sin(a) * .52, math.cos(a) * .52 + .25) for a in np.linspace(-2.6, 2.6, 26)] + [(.10, -.72), (-.10, -.72)]
	for side in (-1, 1): made.append(slab(board, .07, wood_, .012, (0, side * .34, 0), (side * 14, 0, 0), .008))
	for i in range(5):
		t = (i - 2) / 2.4
		made.append(pipe([(math.sin(a) * (.50 - .06 * abs(t)), t * .36 * (1 + .4 * math.cos(a)) * .9, math.cos(a) * .50 + .25) for a in np.linspace(-2.7, 2.7, 24)], .085, hide))
	made.append(lathe([(.12, .1), (.13, -.1), (.07, -.45), (.05, -.8), (0, -.8)], iron, 32, (0, 0, -.62)))
	for side in (-1, 1): made.append(pipe([(0, side * .42, .72), (0, side * .52, 1.05, 1.1), (0, side * .56, 1.25, .9)], .055, wood_))
	return made, dict(nose=(0, 0, -1.45))


@prop
def coals(wide=1.4, heat=14.0, many=46, bones=False):
	"""A bed of coals"""
	r, made = random(12), []
	hot, cold = stuff('slag', cracks=3.2, heat=heat, gap=.13, scale=1.6), stuff('slag', cracks=2.0, heat=heat * .3, gap=.04, scale=1.6)
	for i in range(many):
		a, far = r.uniform(0, math.tau), math.sqrt(r.uniform(0, 1)) * wide * .5
		big = r.uniform(.08, .15) * wide / 1.4
		made.append(lump([((math.cos(a) * far, math.sin(a) * far * .7, .10 + .22 * (1 - far / wide * 2) * r.uniform(.3, 1)), tuple(big * r.uniform(.7, 1.2, 3)))], hot if far < wide * .36 else cold, big * .16, 1, big * .35, big * 1.4, i + 1))
	return made, dict(top=(0, 0, .3))


@prop
def crucible(glow='#fff0c0', strength=12.0):
	"""A smith's pot, what is in it white hot"""
	pot = stuff('clay', base='#5a4038', other='#38261f', cracks=2.0, glow='#ff7a28', heat=2.0)
	return [lathe([(0, -.62), (.34, -.60), (.46, -.35), (.52, .10), (.54, .42), (.58, .46), (.50, .47), (.46, .30)], pot, 56, rough=.015, lumps=.15),
		lathe([(0, .33), (.49, .32)], shines(glow, strength), 48, rough=.02, lumps=.2),
		*[pipe([(side * .50, 0, .20), (side * .78, 0, .28), (side * 1.4, -.1, .75)], .045, stuff('iron')) for side in (-1, 1)]], dict(top=(0, 0, .4))


@prop
def plate_of(of='iron', tone=None, bands='bronze', shine=False, holes=False, belts=0):
	"""A breastplate with a keel down its middle; `belts`: how many straps are buckled over it"""
	metal = stuff(of, **(tone or {}))
	u, v = np.meshgrid(np.linspace(-1, 1, 70), np.linspace(0, 1, 70))
	wide = np.interp(v, (0, .16, .34, .62, .86, 1), (.34, .50, .58, .50, .42, .50))
	deep = np.interp(v, (0, .3, .5, .8, 1), (.26, .40, .38, .30, .36))
	high = .75 - v * 1.45 + .16 * np.abs(u) ** 1.6 * (v < .3) * (1 - v / .3) * 1.4
	chest = .07 * np.exp(-((u / .75) ** 2 + ((v - .34) / .22) ** 2)) + .055 * np.clip(1 - np.abs(u) / .16, 0, 1) * np.sin(np.clip(v * 1.05, 0, 1) * math.pi) ** .5
	places = np.stack([np.sin(u * 1.42) * wide, -np.cos(u * 1.42) * deep - chest, high], -1)
	if holes:
		r = random(8)
		keep = net(places, metal, thick=.035)
		thing = rounded(keep, 0, 1, .012, .14)
	else: thing = rounded(net(places, metal, thick=.035), 0, 1, .006, .14)
	made = [thing]
	for row in (0, 69): made.append(pipe([(*(p + np.array((0, -.01, 0))),) for p in places[row][::3]], .030, stuff(bands)))
	for k in range(belts):
		row = 26 + k * 17
		ring = places[row] + np.array((0, -.035, 0))
		made.append(net(np.stack([ring + np.array((0, 0, z)) for z in (-.055, .055)]), stuff('tarred'), thick=.03))
		at = ring[44]
		made += [box((.15, .04, .15), stuff('bronze'), tuple(at + np.array((0, -.03, 0))), (0, 0, 24), .02, .003), box((.09, .05, .08), stuff('tarred'), tuple(at + np.array((0, -.035, 0))), (0, 0, 24), .01, .002)]
		made += [lump([(tuple(ring[i] + np.array((0, -.02, 0))), (.022, .02, .022))], stuff('bronze'), .008, 1) for i in (8, 17, 26, 35, 54, 63)]
	for side in (-1, 1): made.append(pipe([(side * .30, -.10, .80, 1), (side * .32, .06, .98, 1.1), (side * .30, .3, .85, 1)], .060, stuff('leather')))
	if holes:
		dark = stuff('slag', cracks=0, glow=None, base='#0a0c06', other='#060804')
		for _ in range(11):
			i, j = r.randint(12, 58), r.randint(12, 58)
			p = places[i, j]
			made.append(lump([(tuple(p + np.array((0, .005, 0))), (r.uniform(.03, .095), .035, r.uniform(.03, .10)))], dark, .010, 1, .02, .05, i))
	return made, dict(heart=(.12, -.42, .25), middle=(0, -.4, 0))


@prop
def gravestone(cracked=True, sign=True):
	"""A leaning stone over turned earth"""
	stone = stuff('stone', cracks=1.6 if cracked else 0, gap=.03)
	made = [slab([(-.42, -.6), (.42, -.6), (.44, .35), (.36, .62), (.20, .78), (0, .84), (-.20, .78), (-.36, .62), (-.44, .35)], .20, stone, .025, (0, 0, .25), (4, 7, 6), .015)]
	dark = stuff('stone', base='#1c1816', other='#141010', edge=None)
	# (their sign: an eye that is shut, a ring with a stroke across it and one under it)
	if sign: made += [pipe([(.05 + math.cos(t) * .17, -.125, .66 + math.sin(t) * .17) for t in np.linspace(0, math.tau, 25)], .030, dark), box((.46, .03, .06), dark, (.05, -.12, .66), (4, 7, 6), .01, .003), box((.06, .03, .30), dark, (.06, -.12, .34), (4, 7, 6), .01, .003)]
	r = random(3)
	made.append(lump([((r.uniform(-.9, .9), r.uniform(-.7, .1), -.36 + r.uniform(-.04, .06)), tuple(r.uniform(.10, .24, 3))) for _ in range(40)], stuff('mud'), .03, 2, .05, .10))
	return made, dict(foot=(0, -.3, -.3))


@prop
def shovel():
	return [pipe([(0, 0, 0), (0, 0, 1.6)], .045, stuff('wood')), pipe([(-.17, 0, 1.62), (.17, 0, 1.62)], .045, stuff('wood')),
		slab([(-.24, .05), (.24, .05), (.25, -.35), (.13, -.58), (0, -.66), (-.13, -.58), (-.25, -.35)], .04, stuff('rust'), .01, bend=lambda x, z: (0, 2.0 * x * x, 0)), lathe([(.05, -.1), (.065, 0), (.06, .30), (.05, .32)], stuff('rust'), 20)], dict(blade=(0, 0, -.3))


@prop
def hourglass(of='bone', sand='blood', full=.7):
	"""Two skulls' worth of time: `sand` runs down"""
	from posters import Nodes
	n = Nodes('glass')
	glass = n.done(n.add('MixShader', i0=n.add('Fresnel', IOR=1.35), i1=n.add('BsdfTransparent', Color=(.86, .84, .80, 1)), i2=n.add('BsdfGlossy', Roughness=.08)))
	bulb = [(.05, 0), (.10, .06), (.32, .26), (.40, .48), (.34, .72), (.20, .84)]
	made = [lathe([(r, s * z) for r, z in (bulb if s > 0 else bulb)], glass, 48) for s in (1, -1)]
	red = stuff(sand)
	made += [lathe([(0, .02), (.08, .05), (.30, .27), (.365, .27 + .30 * full), (.0, .24 + .30 * full)], red, 40, rough=.008), lathe([(0, -.44), (.10, -.50), (.28, -.66), (.30, -.78), (0, -.80)], red, 40, rough=.008), pipe([(0, 0, .05), (0, 0, -.5)], .012, red)]
	for z in (.88, -.88): made.append(lathe([(0, -.06), (.50, -.06), (.52, 0), (.50, .06), (0, .06)], stuff('iron' if of == 'iron' else 'wood', base='#3a2822'), 40, (0, 0, z), rough=.01))
	for a in around(4, .6): made.append(pipe([(math.cos(a) * .44, math.sin(a) * .44, -.85, 1.6), (math.cos(a) * .42, math.sin(a) * .42, -.6, .9), (math.cos(a) * .42, math.sin(a) * .42, .6, .9), (math.cos(a) * .44, math.sin(a) * .44, .85, 1.6)], .042, stuff(of)))
	return made, dict(neck=(0, 0, 0))


@prop
def parchment(signed=True, writing=True, curl=.5):
	"""A sheet with writing, its ends rolled"""
	from posters import Nodes, tint
	n = Nodes('written')
	where = n.add('TexCoord', out=3)
	x, _, z = n.add('SeparateXYZ', Vector=where).node.outputs
	base = n.mix(n.clouds(where, 2.4, 8.0, .35, .7), tint('#c8ae7c'), tint('#8a6a40'))
	base = n.mix(n.sum('MULTIPLY', n.clouds(where, 9.0, 8.0, .5, .7), .5), base, tint('#4a3018'))
	if writing:
		rows = n.sum('GREATER_THAN', n.sum('SINE', n.sum('MULTIPLY', z, 46.0)), .30)
		marks = n.sum('GREATER_THAN', n.add('TexNoise', Vector=n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(26.0, 1.0, 14.0)), Scale=1.0, Detail=4.0), .47)
		inside = n.sum('MULTIPLY', n.sum('LESS_THAN', n.sum('ABSOLUTE', x), .46), n.sum('GREATER_THAN', z, -.22))
		base = n.mix(n.sum('MULTIPLY', n.sum('MULTIPLY', rows, marks), n.sum('MULTIPLY', inside, .85)), base, tint('#1c100a'))
	skin = n.done(n.add('BsdfPrincipled', Base_Color=base, Roughness=.8))
	u, v = np.meshgrid(np.linspace(-1, 1, 40), np.linspace(-1, 1, 90))
	places = np.stack([u * (.60 + .015 * np.sin(v * 23) + .01 * np.sin(v * 51)), .05 * np.sin(u * 2 + v), v * .85], -1)
	made = [rounded(net(places, skin, thick=.012), 0, 1, .012, .3)]
	for s in (1, -1): made.append(lathe([(.0, -.66), (.10, -.64), (.105, 0), (.10, .64), (0, .66)], stuff('hide', base='#b8986a', other='#8a6a44', stretch=(1, 1, 1)), 28, (0, -.06, s * .88), (0, 90, 0), .012, .15))
	if signed: made.append(lump([((.12, -.03, -.48), (.13, .02, .11)), ((.05, -.03, -.34), (.026, .016, .06)), ((.11, -.03, -.32), (.026, .016, .07)), ((.17, -.03, -.33), (.026, .016, .06)), ((.23, -.03, -.38), (.024, .016, .05)), ((-.01, -.03, -.46), (.05, .016, .026)), ((.14, -.03, -.68), (.018, .016, .09))], stuff('blood'), .010, 2))
	return made, dict(sign=(.12, -.05, -.45))


@prop
def mask(of='bone', mouth=True, glow=None, cracked=False, tone=None, seams=False):
	"""A face with nobody behind it"""
	skin = stuff(of, **{**dict(cracks=1.7 if cracked or seams else 0, gap=.03), **(dict(glow='#ffc860', heat=1.6) if seams else {}), **(tone or {})})
	u, v = np.meshgrid(np.linspace(-1, 1, 110), np.linspace(-1, 1, 130))
	wide = .46 * np.sqrt(np.clip(1 - (v * .98) ** 2, 0, 1)) ** .75 * np.interp(v, (-1, 0, 1), (.80, 1, 1.02))
	x, z = u * wide, v * .66
	deep = -.34 * np.sqrt(np.clip(1 - (u * .97) ** 2, 0, 1)) * np.clip(1 - np.abs(v) ** 3.4, 0, 1) ** .5
	nose = -.15 * np.exp(-(x / .055) ** 2) * np.interp(z, (-.16, -.09, .12, .22), (0, 1, .45, 0))
	brow = -.05 * np.exp(-((z - .20 - .05 * np.abs(x) * 3) / .045) ** 2) * np.exp(-((np.abs(x) - .17) / .13) ** 2)
	hole = lambda cx, cz, rx, rz: np.exp(-((((np.abs(x) - cx) / rx) ** 2 + ((z - cz + .12 * (np.abs(x) - cx)) / rz) ** 2) ** 2))
	cheek = -.035 * np.exp(-(((np.abs(x) - .22) / .09) ** 2 + ((z + .06) / .09) ** 2))
	eyes = hole(.165, .10, .092, .046)
	lips = -.03 * np.exp(-((z + .30) / .05) ** 2 - (x / .11) ** 2)
	places = np.stack([x, deep + nose + brow + cheek + lips + .10 * eyes, z], -1)
	made = [rounded(net(places, skin, thick=.03), 0, 1, .005, .1)]
	dark = shines(glow, 9) if glow else stuff('slag', cracks=0, glow=None, base='#080606', other='#040404')
	for side in (-1, 1): made.append(lump([((side * .165, -.300, .10), (.074, .055, .030))], dark, .009, 1))
	if mouth: made.append(lump([((0, -.345, -.30), (.095, .05, .020 if mouth is True else mouth))], stuff('slag', cracks=0, glow=None, base='#080606', other='#040404'), .009, 1))
	return made, dict(left=(-.165, -.36, .10), right=(.165, -.36, .10), mouth=(0, -.38, -.30))


@prop
def bell(of='bronze', tone=None):
	metal = stuff(of, **(tone or {}))
	return [lathe([(.66, -.55), (.62, -.60), (.60, -.50), (.44, -.10), (.38, .20), (.30, .42), (.12, .52), (0, .53)], metal, 72, rough=.006), ringed(.62, .040, metal, (0, 0, -.55), (90, 0, 0)), ringed(.46, .020, metal, (0, 0, -.08), (90, 0, 0)), ringed(.39, .020, metal, (0, 0, .18), (90, 0, 0)), ringed(.14, .045, metal, (0, 0, .64)),
		lump([((0, 0, -.72), (.12, .12, .12)), ((0, 0, -.5), (.03, .03, .2))], stuff('iron'), .014, 2)], dict(rim=(0, -.6, -.55))


@prop
def moth(colour='#c8b490', other='#6a5478', glow=None, up=20):
	"""A great moth, its wings open"""
	made = [lump([((0, 0, .30), (.09, .09, .10)), ((0, 0, .12), (.13, .13, .16)), ((0, 0, -.20), (.10, .10, .26))], stuff('hide', base='#b8a890', other='#8a7868', sheen=.8), .014, 4, .03, .06)]
	down = stuff('cloth', base=colour, other=other, edge=None, sheen=.8, stretch=(1, 1, 1), dents=.2)
	pale, dark = stuff('cloth', base='#f0e4c8', other='#d0b890', edge=None, sheen=.6), stuff('cloth', base='#241828', other='#180e1c', edge=None)
	for side in (-1, 1):
		fore = [(.05, .10), (.10, .34), (.50, .72), (.98, .84), (1.08, .72), (.98, .40), (.84, .10), (.50, -.02), (.2, .0)]
		hind = [(.05, .06), (.40, .04), (.78, -.02), (.80, -.30), (.62, -.60), (.42, -.66), (.18, -.36)]
		for shape, y in ((fore, 0), (hind, .03)):
			line = np.array(curve(shape, 6, True)) * (side, 1)
			made.append(slab(line, .022, down, .004, (0, y, 0), (0, 0, side * -up), .006, lumps=.05))
		for x, z, big in ((.72, .46, .105), (.52, -.26, .085)):
			for of, by, y in ((pale, 1.0, -.030), (dark, .62, -.042), (pale, .22, -.052)):
				made.append(placed(lathe([(0, 0), (big * by, 0), (big * by, -.012)], of, 28, (0, 0, 0)), (side * x * math.cos(math.radians(up)), y - x * math.sin(math.radians(up)) * 1.0, z), (90, 0, side * -up)))
		made.append(pipe([(side * .04, -.05, .38, 1), (side * .16, -.10, .62, .8), (side * .34, -.12, .76, .3)], .018, stuff('hide', base='#d8c8a8')))
	return made, dict(head=(0, -.1, .35), wing=(.7, -.2, .4))


@prop
def mushrooms(many=6, of='pale'):
	"""Pale caps on thin stalks"""
	made, r = [], random(5)
	cap = stuff(of, base='#b8a4c0', other='#6a4a78', dark='#2c1c38')
	for x, y, high, big in ((-.05, -.15, .62, .34), (.42, .05, .85, .26), (-.45, 0, .50, .24), (.18, -.40, .30, .18), (-.28, -.38, .24, .15), (.62, -.25, .32, .15))[:many]:
		made.append(pipe([(x * .8, y, -.35, 1.3), (x, y, high * .3, .9), (x * 1.08, y, high, 1.0)], big * .22, stuff(of)))
		made.append(lathe([(out * big, up * big) for out, up in ((0, .62), (.42, .54), (.80, .26), (1.0, -.05), (.94, -.10), (.70, .0), (.2, .06))], cap, 44, (x * 1.08, y, high), (r.uniform(-14, 14), r.uniform(-14, 14), 0), .006, .05))
	return made, dict(caps=(0, -.2, .7))


@prop
def spore_ball(glow='#b8f070'):
	"""A puffball that is about to burst"""
	skin = stuff('pale', base='#a89a6a', other='#6a5a48', dark='#241c14', cracks=1.9, glow=glow, heat=5.0, gap=.06)
	r = random(4)
	parts = [((0, 0, 0), (.62, .60, .56))]
	for _ in range(20):
		way = Vector(r.normal(0, 1, 3)).normalized()
		parts.append((tuple(way * .54), r.uniform(.08, .15)))
	made = [lump(parts, skin, .022, 4, .02, .12)]
	for i in range(6): made.append(pipe([(math.cos(i) * .3, math.sin(i) * .3, -.45, 1.2), (math.cos(i) * .55, math.sin(i) * .4, -.75, .8), (math.cos(i * 1.1) * .95, math.sin(i) * .5, -.92, .3)], .06, stuff('wood', base='#4a4030')))
	return made, dict(burst=(-.1, -.5, .3))


@prop
def thorns(drip=True, tone=None):
	"""A thorned bough, bent"""
	bark = stuff('wood', base='#4a3a48', other='#2c2230', edge='#a890b0', stretch=(3, 3, 3), **(tone or {}))
	line = curve([(-1.4, 0, -.75), (-.7, -.1, -.1), (0, 0, .15), (.7, .1, .10), (1.4, 0, .75)], 10)
	made = [pipe([(*p, 1) for p in line], .115, bark)]
	r = random(6)
	for i in range(4, len(line) - 3, 3):
		way = line[i + 1] - line[i - 1]
		out = np.cross(way / np.linalg.norm(way), (math.sin(i * 2.4) * .6, -1, math.cos(i * 1.7) * .4))
		out = out / np.linalg.norm(out) * (1 if (i // 3) % 2 else -1)
		p, long = line[i], r.uniform(.42, .62)
		made.append(pipe([(*(p + out * .05), 1.4), (*(p + out * long * .5 + way * .6), .75), (*(p + out * long + way * 2.2), .04)], .068, stuff('horn', base='#a88a98', other='#5a3c58')))
	return made, dict(tip=(-.2, -.1, .6))


@prop
def cocooned(face=True):
	"""Somebody spun into silk, drawn up: their knees, a shoulder and a face press against it from inside"""
	from mathutils.bvhtree import BVHTree
	import bpy
	body = lump([((0, .05, .78), (.23, .25, .27)), ((0, -.17, .74), (.10, .08, .13)), ((0, -.23, .73), (.035, .05, .07)), ((-.26, 0, .42), (.17, .20, .17), (.26, 0, .42), (.17, .20, .17)), ((0, .08, .15), (.30, .24, .36)),
		((.24, 0, .38), (.10, .12, .10), (.33, -.16, .10), (.085, .09, .09), (.10, -.30, .22), (.07, .08, .07)), ((-.14, -.02, -.30), (.18, .18, .16), (-.20, -.36, .02), (.13, .13, .13), (-.12, -.08, -.55), (.09, .10, .10)),
		((.14, .02, -.30), (.18, .18, .16), (.17, -.30, -.12), (.13, .13, .13), (.12, -.02, -.66), (.09, .10, .10)), ((0, .02, -.72), (.13, .13, .20)), ((0, .04, 1.10), (.10, .10, .22)), ((0, .04, 1.4), (.03, .03, .3)), ((0, .02, -.98), (.05, .05, .18))],
		stuff('silk', base='#cfc4d8', other='#8c80a4', dark='#30263f', dents=.7, grain=1.4, stretch=(1, 1, 6)), .016, 9, .016, .10, 3)
	bpy.context.view_layer.update()
	seen = bpy.context.evaluated_depsgraph_get()
	tree = BVHTree.FromObject(body, seen)
	made, thread, r = [body], stuff('silk', base='#f4eefc', other='#d0c4e0', dark='#6a5c88'), random(5)
	for i in range(30):
		first, z, slope = r.uniform(0, math.tau), r.uniform(-.80, 1.05), r.uniform(-.30, .30)
		line = []
		for a in np.linspace(0, math.tau * 1.15, 60):
			way = Vector((math.cos(a + first), math.sin(a + first), 0))
			height = z + slope * math.sin(a)
			hit = tree.ray_cast(way * 2 + Vector((0, 0, height)), -way)[0]
			if hit: line.append((*(hit + way * .012), 1))
		if len(line) > 8: made.append(pipe(line, r.choice((.008, .012, .020)), thread))
	for i in range(7):
		a = r.uniform(0, math.tau)
		hit = tree.ray_cast(Vector((math.cos(a) * 2, math.sin(a) * 2, r.uniform(-.6, .9))), -Vector((math.cos(a), math.sin(a), 0)))[0]
		if hit: made.append(pipe([(*hit, 1.6), (*(hit + Vector((math.cos(a) * .7, .1, .3))), .6), (*(hit + Vector((math.cos(a) * 1.8, .3, 1.1))), .5)], .010, thread))
	return made, dict(face=(0, -.3, .74), knee=(-.2, -.5, .02), hand=(.10, -.38, .22))


@prop
def loom(cloth='silk', tone=None, needle=True):
	"""Threads on a frame, half of them woven"""
	wood_ = stuff('wood', base='#4c3a48', other='#2e2430')
	made = [box((.10, .12, 2.1), wood_, (s * .80, 0, 0), bevel=.02) for s in (-1, 1)] + [pipe([(-.95, 0, z), (.95, 0, z)], .060, wood_) for z in (-.82, .82)]
	thread = stuff(cloth, **(tone or {}))
	for x in np.linspace(-.66, .66, 34): made.append(pipe([(x, -.02, -.8), (x + .01, 0, .8)], .008, thread))
	u, v = np.meshgrid(np.linspace(-1, 1, 136), np.linspace(0, 1, 110))
	places = np.stack([u * .67, -.02 + .018 * np.cos(u * 68 * math.pi / 2) * np.sign(np.sin(v * 55 * math.pi)), -.74 + v * .86], -1)
	made.append(net(places, thread, thick=.014))
	if needle: made.append(pipe([(-.72, -.08, .22, .3), (-.3, -.10, .16, 1), (.35, -.08, .20, 1.1), (.62, -.05, .24, .4)], .030, stuff('bone')))
	return made, dict(edge=(0, 0, .12))


@prop
def spool(tone=None, glow=None):
	"""Silk on a bobbin"""
	wood_ = stuff('wood', base='#4c3a48', other='#2e2430')
	silk = stuff('silk', **{**dict(base='#e8e0f8', other='#b8a8dc'), **(tone or {})})
	made = [lathe([(0, z), (.42, z), (.44, z + .04), (.42, z + .10), (0, z + .10)], wood_, 40) for z in (-.62, .52)] + [lathe([(0, -.56), (.28, -.56), (.36, 0), (.28, .54), (0, .54)], silk, 48)]
	made += [pipe([(math.cos(a) * (.30 + .07 * math.cos((a / 90 * 2 - 1) * 1.4)), math.sin(a) * (.30 + .07 * math.cos((a / 90 * 2 - 1) * 1.4)), -.52 + a / 90 * 1.04) for a in np.linspace(0, 90, 700)], .016, silk)]
	made.append(pipe([(.30, -.2, .1), (.8, -.3, .3), (1.2, -.2, -.3), (2.0, 0, .2)], .014, silk))
	return made, {}


@prop
def vial(liquid='#8ac83a', strength=3.0, of='glass', skull_=False):
	"""A flask with something in it that shines"""
	from posters import Nodes
	n = Nodes('glass')
	glass = n.done(n.add('MixShader', i0=n.add('Fresnel', IOR=1.4), i1=n.add('BsdfTransparent', Color=(.80, .84, .78, 1)), i2=n.add('BsdfGlossy', Roughness=.06)))
	inside = lump([((0, 0, -.20), (.38, .38, .33))], stuff('blood', base=liquid, other=liquid, dark='#101808', edge=None, cracks=1.6, glow=liquid, heat=strength, gap=.14), .02, 2)
	return [lathe([(0, -.60), (.28, -.58), (.46, -.36), (.46, -.12), (.32, .12), (.14, .24), (.12, .50), (.18, .54), (.18, .60), (.12, .60)], glass, 56), inside, lathe([(0, .48), (.11, .48), (.12, .72), (.08, .78), (0, .78)], stuff('wood', base='#8a6a48'), 24),
		*rope([(.15 * math.cos(a), .15 * math.sin(a), .34 + a * .008) for a in np.linspace(0, 16, 60)], .018, stuff('hide', base='#a88a5a'), 2)], dict(middle=(0, -.4, -.2))


@prop
def mortar():
	"""A stone bowl, a pestle, a sprig of wormwood"""
	made = [lathe([(0, -.45), (.30, -.45), (.34, -.36), (.28, -.28), (.46, .0), (.56, .26), (.50, .28), (.40, .06), (0, -.10)], stuff('stone', base='#5c566a', other='#3a3448'), 56, rough=.015), pipe([(.05, -.05, .0, 1.5), (.35, 0, .55, 1.0), (.62, 0, 1.05, 1.2)], .080, stuff('bone'))]
	leaf, r = stuff('cloth', base='#7a9a5a', other='#4a6a3c', edge='#c8d8a0'), random(2)
	for s in range(3):
		stem = curve([(-.1 + s * .05, -.1, .1), (-.35 - s * .1, -.2, .45), (-.62 + s * .16, -.25, .82)], 6)
		made.append(pipe(stem, .016, leaf))
		for i, p in enumerate(stem[1:]):
			for side in (-1, 1): made.append(slab([(0, 0), (.07, .09), (.06, .20), (0, .34), (-.05, .20), (-.06, .09)], .012, leaf, .004, tuple(p), (r.uniform(-30, 10), side * r.uniform(45, 75), r.uniform(-20, 20)), .004))
	made.append(lump([((.02, -.02, .10), (.36, .34, .06))], stuff('blood', base='#5a8a2c', other='#3c6418', dark='#142008'), .016, 2, .02, .1))
	return made, dict(bowl=(0, -.1, .15))


@prop
def shoe(of='silk'):
	"""A soft shoe that makes no sound: felt, moth's wool, a ribbon"""
	felt = stuff('hide', base='#5c4c78', other='#3c3054', sheen=.8)
	made = [lump([((.30, 0, .14), (.13, .12, .13), (.05, 0, .15), (.15, .125, .13), (-.22, 0, .10), (.15, .13, .09), (-.50, 0, .09), (.08, .08, .06), (-.62, 0, .16), (.03, .03, .03)), ((.28, 0, .2), (.14, .125, .1), (.27, 0, .42), (.135, .13, .08))], felt, .015, 5, .010, .08)]
	r = random(3)
	fluff = stuff('cloth', base='#f0e8dc', other='#c8bcd0', edge=None, sheen=1.0)
	made.append(lump([((.27 + math.cos(a) * .15, math.sin(a) * .15, .47 + r.uniform(-.03, .03)), r.uniform(.05, .085)) for a in np.linspace(0, math.tau, 22)], fluff, .014, 2, .04, .05))
	made += [pipe([(-.05 + x, -.15, .18 + z), (.03 + x, -.05, .30 + z), (.09 + x, .1, .30 + z)], .020, stuff(of)) for x, z in ((-.12, -.02), (0, .03), (.12, .10))]
	return made, dict(sole=(-.1, 0, 0))


@prop
def furnace(heat=9.0, door=True):
	"""A furnace's mouth, open"""
	brick, iron = stuff('clay', base='#5a3a2e', other='#3a2822'), stuff('iron')
	made, r = [], random(3)
	for ring, big in enumerate((.74, .98)):
		for i, a in enumerate(np.linspace(-.35, math.pi + .35, 13 + ring * 3)):
			made.append(box((.22, .34, .20), brick, (math.cos(a) * big, r.uniform(-.03, .03), math.sin(a) * big), (0, -math.degrees(a), 0), .02, .012, .12, i + 1 + ring * 20))
	made.append(net(np.array([[(math.cos(a) * w, y, math.sin(a) * w) for a in around(30)] for w, y in ((.68, 0), (.66, .5), (.4, .9), (.01, 1.0))]), stuff('slag', cracks=2.2, heat=heat, gap=.12), True))
	for z in (-.42,): made.append(box((2.4, .4, .18), stuff('stone', base='#3a3230', other='#241e1c'), (0, 0, z), (0, 0, 0), .02, .012))
	if door: made.append(placed(slab([(math.cos(a) * .72, math.sin(a) * .72) for a in np.linspace(-.3, math.pi + .3, 20)], .06, iron, .01), (1.35, -.55, 0), (0, 0, 70)))
	return made, dict(fire=(0, .2, 0), foot=(0, -.2, -.3))


@prop
def gate():
	"""An arch of bone and stone with nothing behind it"""
	stone, bone = stuff('stone', base='#3a3634', other='#242020'), stuff('bone', base='#a89878', other='#6a5440')
	made, r = [], random(9)
	for i, a in enumerate(np.linspace(0, math.pi, 13)): made.append(box((.30, .36, .27), stone, (math.cos(a) * .72, 0, .42 + math.sin(a) * .85), (0, -math.degrees(a), 0), .03, .02, .15, i + 1))
	for s in (-1, 1):
		for k in range(5): made.append(box((.34, .40, .27), stone, (s * (.74 + r.uniform(-.02, .02)), 0, .28 - k * .28), (0, r.uniform(-3, 3), r.uniform(-6, 6)), .03, .02, .15, k + 30))
		made.append(pipe([(s * .95, -.1, -.9, 1.5), (s * 1.20, -.15, .2, 1.1), (s * 1.0, -.2, 1.2, .8), (s * .45, -.25, 1.75, .1)], .10, bone))
	return made, dict(within=(0, 0, .3))


@prop
def womb(of='flesh'):
	"""Skin stretched, and a small clawed hand that pushes at it from inside"""
	parts = [((0, .55, 0), (1.15, .70, 1.05))]
	palm = Vector((.02, -.20, .02))
	parts.append((tuple(palm), (.17, .10, .17)))
	for i, a in enumerate((-.75, -.28, .15, .55, 1.25)):
		way = Vector((math.sin(a), -.10, math.cos(a)))
		long = (.44, .52, .52, .44, .36)[i]
		parts.append((tuple(palm + way * .12), .060, tuple(palm + way * long * .6 + Vector((0, -.05, 0))), .052, tuple(palm + way * long + Vector((0, -.03, 0))), .034))
	skin = stuff(of, base='#a8584a', other='#7a3230', dark='#2c0a0c', wet=1.0, through=.5, dents=.35)
	made = [lump(parts, skin, .022, 14, .01, .15)]
	r = random(4)
	for _ in range(12):
		a, line = r.uniform(0, math.tau), []
		x, z = math.cos(a) * 1.0, math.sin(a) * .9
		for t in np.linspace(0, 1, 6):
			px, pz = x * (1 - .68 * t) + r.uniform(-.06, .06), z * (1 - .68 * t) + r.uniform(-.06, .06)
			deep = .55 - .70 * math.sqrt(max(.02, 1 - (px / 1.17) ** 2 - (pz / 1.07) ** 2))
			line.append((px, deep - .005, pz, 1.2 - t))
		made.append(pipe(line, .022, stuff('blood', base='#4a1020', other='#300818')))
	return made, dict(palm=(0, -.3, 0))


@prop
def jar():
	"""What is kept from rotting: a heart in a jar"""
	from posters import Nodes
	n = Nodes('glass')
	glass = n.done(n.add('MixShader', i0=n.add('Fresnel', IOR=1.35), i1=n.add('BsdfTransparent', Color=(.78, .84, .66, 1)), i2=n.add('BsdfGlossy', Roughness=.08)))
	flesh = stuff('flesh', base='#7a2c28', other='#4a1418', wet=1.0, dents=.7)
	made = [lathe([(0, -.70), (.46, -.70), (.50, -.62), (.50, .45), (.40, .58), (.40, .64)], glass, 56), lathe([(0, .62), (.46, .62), (.47, .74), (.40, .78), (0, .78)], stuff('rust'), 48, rough=.008)]
	made.append(lump([((-.07, 0, .02), (.22, .18, .20)), ((.12, 0, .08), (.17, .16, .17)), ((0, 0, -.20), (.15, .14, .18)), ((.02, 0, -.36), (.06, .06, .08)), ((-.06, 0, .24), (.055, .055, .12)), ((.10, 0, .28), (.06, .06, .12)), ((.22, 0, .22), (.045, .045, .08))], flesh, .016, 3, .012, .08))
	made += rope([(.415 * math.cos(a), .415 * math.sin(a), .57 + a * .004) for a in np.linspace(0, 13, 60)], .020, stuff('hide', base='#8a6a48'), 2)
	return made, dict(heart=(0, -.3, 0))


@prop
def cauldron():
	"""An iron pot, hide boiling in it"""
	made = [lathe([(0, -.62), (.32, -.60), (.60, -.32), (.70, .05), (.64, .34), (.72, .40), (.70, .46), (.58, .42)], stuff('iron'), 64, rough=.012), lathe([(0, .30), (.60, .30)], stuff('mud', base='#7a5a34', other='#4a3420'), 48, rough=.03, lumps=.12)]
	made += [ringed(.16, .030, stuff('rust'), (s * .74, 0, .22)) for s in (-1, 1)]
	u, v = np.meshgrid(np.linspace(-1, 1, 40), np.linspace(0, 1, 60))
	places = np.stack([u * (.42 - .08 * np.sin(v * 9)), -.10 - .62 * np.sin(np.clip(v * 1.5, 0, 1) * math.pi * .5) + .04 * np.sin(u * 5 + v * 4), .32 + .24 * np.sin(np.clip(v * 2.0, 0, 1) * math.pi) - 1.0 * np.clip(v - .42, 0, 1)], -1)
	made.append(rounded(net(places, stuff('leather', base='#9a6a3c', other='#6a4424'), thick=.05), 0, 1, .02, .15))
	return made, dict(top=(0, 0, .4))


@prop
def spur():
	"""A great shod hoof's iron: a horseshoe with its nails"""
	iron = stuff('iron')
	line = [(math.sin(a) * (.62 - .10 * abs(a) / 2.6), 0, math.cos(a) * .72) for a in np.linspace(-2.55, 2.55, 40)]
	inner = [(x * .60, 0, z * .62 - .02) for x, _, z in line]
	thing = slab([(x, z) for x, _, z in line] + [(x, z) for x, _, z in inner[::-1]], .13, iron, .012, rough=.006)
	made = [thing]
	for a in (-1.9, -1.35, -.8, .8, 1.35, 1.9):
		x, z = math.sin(a) * .47, math.cos(a) * .57
		made.append(box((.085, .05, .085), stuff('bronze'), (x, -.075, z), (0, math.degrees(a), 0), .012, .003))
	return made, {}


@prop
def yoke():
	"""Two bells on one collar: who hears one is near the other"""
	made = rope([(-.95, .1, .55), (-.62, 0, .72), (0, -.05, .80), (.62, 0, .72), (.95, .1, .55)], .070, stuff('leather'), 3)
	for x, big, tilt in ((-.42, .62, 10), (.42, .62, -10)):
		for one in bell()[0]:
			one.scale = (big,) * 3
			spot = Vector(one.location) * big
			one.location = (x + spot.x, -.05 + spot.y, .24 + spot.z)
			made.append(one)
	made += [ringed(.075, .020, stuff('iron'), (x, -.05, .70)) for x in (-.42, .42)]
	return made, {}


@prop
def tent_pole():
	"""A tent's peg, driven, its rope taut"""
	made = [pipe([(.10, 0, 1.0, 1.35), (.06, 0, .5, 1.1), (-.02, 0, -.2, .8)], .11, stuff('horn')), lump([((.10, 0, 1.0), (.17, .15, .08))], stuff('horn'), .015, 3)]
	made += rope([(.02, -.1, .72), (.16, -.12, .66), (.13, .1, .68), (-.6, .3, 1.35), (-1.9, .8, 2.5)], .052, stuff('hide', base='#c8a878'), 3)
	r = random(8)
	made.append(lump([((-1.2, 0, -.30), (.6, .6, .2), (1.2, 0, -.30), (.6, .6, .2))] + [((r.uniform(-.4, .4), r.uniform(-.35, .2), -.14 + r.uniform(-.03, .05)), r.uniform(.05, .13)) for _ in range(20)], stuff('mud', base='#6a5434', other='#4a3a22', wet=.2), .03, 3, .05, .12))
	return made, dict(head=(.1, 0, 1.08))


@prop
def book(open_=True):
	"""An old book written by hand: open, or shut with a clasp"""
	if not open_:
		skin, brass = stuff('leather', base='#7a2e20', other='#4a1c14'), stuff('bronze')
		made = [box((1.06, .10, 1.40), skin, (0, y, 0), (0, 0, 0), .03, .006) for y in (-.19, .19)] + [box((.12, .46, 1.40), skin, (-.52, 0, 0), (0, 0, 0), .05, .006), box((.96, .28, 1.30), stuff('hide', base='#e0cda0', other='#b89a6a', stretch=(.4, 30, .4)), (.01, 0, 0), (0, 0, 0), .01, .003)]
		made += [box((.20, .13, .20), brass, (x, -.19, z), (0, 0, 0), .03, .004) for x in (-.42, .43) for z in (-.60, .60)]
		made += [lump([((0, -.25, 0), (.17, .07, .17))], brass, .014, 2, .01), box((.16, .50, .12), brass, (.52, 0, .0), (0, 0, 0), .03, .004)]
		return made, {}
	from posters import Nodes, tint
	n = Nodes('page')
	where = n.add('TexCoord', out=3)
	base = n.mix(n.clouds(where, 3.0, 8.0, .35, .7), tint('#d0b888'), tint('#9a7a4c'))
	rows = n.sum('GREATER_THAN', n.sum('SINE', n.sum('MULTIPLY', n.add('SeparateXYZ', Vector=where).node.outputs[1], 62.0)), .35)
	marks = n.sum('GREATER_THAN', n.add('TexNoise', Vector=n.add('VectorMath', operation='MULTIPLY', i0=where, i1=(30.0, 16.0, 1.0)), Scale=1.0, Detail=4.0), .46)
	page = n.done(n.add('BsdfPrincipled', Base_Color=n.mix(n.sum('MULTIPLY', n.sum('MULTIPLY', rows, marks), .85), base, tint('#1c100a')), Roughness=.85))
	made = []
	for s in (-1, 1):
		u, v = np.meshgrid(np.linspace(0, 1, 40), np.linspace(-1, 1, 40))
		high = .20 * np.sin(u ** .7 * math.pi) ** .8 + .06
		made.append(net(np.stack([s * u * .82, v * .58, high], -1), page, thick=.012))
		for k in range(1, 6): made.append(net(np.stack([s * u * (.82 + .006 * k), v * (.58 + .004 * k), high * (1 - k * .15)], -1), stuff('hide', base='#c8ae80', other='#a08858'), thick=.012))
		made.append(box((.90, 1.26, .05), stuff('leather', base='#4a2a20', other='#2e1812'), (s * .45, 0, .0), (0, 0, 0), .015, .006))
	return made, dict(page=(.3, 0, .25))


@prop
def boards_crossed():
	"""Two charred boards nailed over each other"""
	made = [box((2.0, .10, .34), stuff('wood', base='#4a3426', other='#2a1c14', stretch=(.5, 5, 5)), (0, s * .055, 0), (0, s * 45, 0), .015, .014, .16, i + 1) for i, s in enumerate((-1, 1))]
	for x, z in ((0, 0), (-.10, .09), (.10, -.08)): made.append(lathe([(0, .05), (.055, .045), (.07, .0), (.05, -.02)], stuff('iron'), 20, (x, -.12, z), (90, 0, 0)))
	return made, dict(middle=(0, -.12, 0))


@prop
def cog():
	"""An iron wheel with teeth, and a smaller one that runs in it"""
	made = []
	for big, x, z, teeth, turn in ((.62, -.18, -.10, 12, 0), (.36, .66, .52, 8, 14)):
		line = []
		for i in range(teeth):
			for off, far in ((-.30, 1), (-.20, 1.22), (.20, 1.22), (.30, 1)):
				a = (i + off) / teeth * math.tau + math.radians(turn)
				line.append((math.cos(a) * big * far, math.sin(a) * big * far))
		made.append(slab(line, .20, stuff('iron' if big > .5 else 'bronze'), .014, (x, 0, z), rough=.008))
		made.append(lathe([(big * .60, -.02), (big * .72, .02), (big * .74, .0)], stuff('rust'), 48, (x, -.10, z), (90, 0, 0)))
		made.append(lathe([(0, .16), (big * .20, .14), (big * .26, .02), (big * .3, 0)], stuff('steel'), 32, (x, -.10, z), (90, 0, 0)))
	return made, {}


@prop
def tree(dead=True):
	"""A bare tree"""
	bark, r, made = stuff('wood', base='#4a3c30', other='#2e2620', stretch=(4, 4, .6)), random(11), []
	def bough(at, way, long, thick, deep):
		line = [at]
		for _ in range(4):
			way = (way + Vector(r.normal(0, .20, 3)) + Vector((0, 0, .06))).normalized()
			line.append(line[-1] + way * long / 4)
		made.append(pipe([(*p, 1 - .5 * i / 4) for i, p in enumerate(line)], thick, bark))
		if deep:
			for k in range(3 if deep > 1 else 2):
				side = Vector((r.uniform(-1, 1), r.uniform(-.5, .5), r.uniform(.1, .7))).normalized()
				bough(line[2 + k % 3], (way * .5 + side).normalized(), long * r.uniform(.5, .7), thick * .52, deep - 1)
	bough(Vector((0, 0, -1)), Vector((.05, 0, 1)), 1.7, .14, 3)
	for a in around(5, .3): made.append(pipe([(0, 0, -.8, 1.4), (math.cos(a) * .25, math.sin(a) * .2, -.98, 1), (math.cos(a) * .55, math.sin(a) * .4, -1.08, .3)], .08, bark))
	return made, {}


@prop
def bust(of='hide', tone=None, hood=True):
	"""Somebody from the shoulders up, a hood over a face that lies in shadow"""
	cloth_ = stuff('cloth', **(tone or {}))
	dark = stuff('slag', cracks=0, glow=None, base='#0a0808', other='#050404')
	return [lump([((0, .05, .30), (.34, .36, .40)), ((0, .10, .58), (.24, .28, .20)), ((0, .05, -.10), (.28, .26, .24)), ((-.46, .05, -.36), (.26, .24, .22), (.46, .05, -.36), (.26, .24, .22)), ((0, .05, -.75), (.66, .32, .4))], cloth_, .022, 5, .03, .18),
		lump([((0, -.24, .26), (.205, .10, .27))], dark, .016, 3), pipe([(math.sin(a) * .245, -.27 - .05 * math.cos(a), .27 + math.cos(a) * .32) for a in np.linspace(-2.7, 2.7, 24)], .055, cloth_)], dict(face=(0, -.36, .28))


@prop
def bone_pile(skulls=3):
	r, made = random(4), []
	for i in range(18):
		a = Vector((r.uniform(-.9, .9), r.uniform(-.4, .4), r.uniform(-.1, .25)))
		way = Vector((r.uniform(-1, 1), r.uniform(-.4, .4), r.uniform(-.3, .3))).normalized() * .36
		made.append(lump([(tuple(a - way), .060, tuple(a - way * .7), .036, tuple(a + way * .7), .036, tuple(a + way), .060)], stuff('bone'), .012, 2))
	return made, {}


@prop
def brickwall(glow='#ff6a20', brick='#7a3a24'):
	"""A wall, broken along its top; `glow`: the fire in its joints, if there is one"""
	r = random(6)
	made = []
	for row in range(6):
		for i in range(-3, 4):
			x = i * .46 + (row % 2) * .23
			if row == 5 and r.random() < .5 or row == 4 and r.random() < .15: continue
			tone = r.uniform(.75, 1.15)
			made.append(box((.43, .30, .22), stuff('clay', base=toned(brick, tone), other=toned(brick, .5), grain=1.5), (x + r.uniform(-.02, .02), r.uniform(-.04, .04), -.62 + row * .25), (r.uniform(-3, 3), r.uniform(-3, 3), r.uniform(-4, 4)), .03, .012))
	made.append(box((3.0, .16, 1.30), stuff('clay', glow=glow, cracks=3.0, gap=.2, heat=9) if glow else stuff('mud', base='#5a5248', other='#3c362e', wet=0), (0, .02, -.10), (0, 0, 0), .01, .002))
	return made, dict(top=(0, 0, .8))


def toned(colour, by):
	return '#' + ''.join('%02x' % max(0, min(255, round(int(colour[i:i + 2], 16) * by))) for i in (1, 3, 5))


# ================================================================ the small signs: one plain thing each, cut or cast
def cast(outline, of='bronze', thick=.16, **more): return slab(outline, thick, stuff(of, **more), .02, rough=.008)


@prop
def sign_sun(of='gold'):
	"""A sun off somebody's shield"""
	rays = []
	for i in range(24):
		a, far = i / 24 * math.tau, 1.0 if i % 2 == 0 else .62
		rays.append((math.sin(a) * far, math.cos(a) * far))
	return [cast(rays, of), lump([((0, -.12, 0), (.46, .14, .46))], stuff(of), .02, 2, .004)], {}


@prop
def sign_moon(of='silk'):
	"""A sickle moon"""
	# (the outer edge from one horn round the left to the other, and the inner one back)
	out = [(math.cos(a) * .95, math.sin(a) * .95) for a in np.radians(np.linspace(62, 298, 44))]
	horn, foot = out[0], out[-1]
	back = [(.52 + math.cos(a) * .78, math.sin(a) * .78) for a in np.radians(np.linspace(256, 104, 34))]
	return [cast([*out, *[p for p in back if abs(p[1]) < abs(foot[1]) - .04]], of, .22)], {}


@prop
def sign_bolt(of='gold'):
	"""Lightning, as a smith cuts it"""
	return [cast([(.20, 1.0), (-.52, -.10), (-.08, -.06), (-.30, -1.0), (.54, .22), (.08, .18), (.62, 1.0)], of, .22)], {}


@prop
def sign_corners(outward=True, of='bronze'):
	"""Four iron corners: of a thing that is to be larger, or smaller"""
	made = []
	for sx in (-1, 1):
		for sz in (-1, 1):
			shape = [(0, 0), (-.62, 0), (-.62, -.20), (-.34, -.20), (-.62, -.48), (-.48, -.62), (-.20, -.34), (-.20, -.62), (0, -.62)]
			if not outward: shape = [(-.62 - x, -.62 - z) for x, z in shape]
			flat = [(sx * (x + .95), sz * (z + .95)) for x, z in shape]
			made.append(cast(flat if sx * sz > 0 else flat[::-1], of, .18))
	return made, {}


@prop
def sign_heart():
	"""A heart, fresh"""
	meat, pale = stuff('blood', base='#b81a14', other='#8a0c0c'), stuff('flesh', base='#c86a5c', other='#8a3a34')
	made = [lump([((-.30, 0, .22), (.44, .34, .42)), ((.34, .02, .14), (.40, .32, .42)), ((-.10, -.06, -.16), (.48, .34, .44)), ((-.16, 0, -.52), (.26, .22, .34)), ((-.24, 0, -.80), (.13, .11, .14))], meat, .03, 5, .02, .2)]
	made += [pipe([(.02, 0, .40, 1), (.06, 0, .86, 1.1), (-.20, 0, 1.06, 1), (-.52, 0, .92, .9)], .150, pale), pipe([(.40, .05, .40, 1), (.52, .05, .84, 1)], .12, stuff('flesh', base='#5a6a9a', other='#3a4470')), pipe([(-.44, .05, .44, 1), (-.62, .05, .66, 1)], .10, pale)]
	made += [pipe([(.06, -.34, .30, 1), (-.02, -.40, -.05, .8), (-.14, -.34, -.45, .3)], .035, pale), pipe([(-.02, -.39, -.05, .8), (.20, -.33, -.25, .3)], .028, pale)]
	return made, {}


@prop
def sign_meat():
	"""A haunch, roasted, on its bone"""
	meat = stuff('flesh', base='#8a4c30', other='#54261a', dark='#22100a', edge='#c89870', wet=.4, dents=1.1, grain=1.4, stretch=(1, 1, 4))
	made = [lump([((.18, 0, .22), (.52, .40, .48)), ((-.10, 0, -.06), (.40, .32, .36)), ((-.34, 0, -.30), (.22, .18, .20))], meat, .025, 5, .03, .16)]
	bone = stuff('bone', base='#f0e4c8', other='#d0b88c')
	made.append(pipe([(-.30, 0, -.26), (-.62, 0, -.56), (-.86, 0, -.78)], .085, bone))
	made.append(lump([((-.96, 0, -.78), (.12, .10, .11)), ((-.84, 0, -.92), (.12, .10, .11))], bone, .02, 3))
	return made, {}


@prop
def sign_peak():
	"""A mountain with snow on it"""
	r = random(4)
	made = [slab([(-1.1, -.7), (-.62, .12), (-.44, .0), (-.02, .92), (.22, .46), (.36, .60), (1.1, -.7)], .5, stuff('stone', base='#8a8478', other='#5a564e'), .01, rough=.05, lumps=.3)]
	made.append(slab([(-.24, .46), (-.02, .95), (.20, .50), (.10, .34), (.02, .46), (-.08, .28), (-.14, .42)], .60, stuff('silk'), .01, rough=.02))
	return made, {}


@prop
def sign_speech():
	"""A plate cut like a word that is said"""
	round_ = [(math.sin(a) * 1.0, .18 + math.cos(a) * .72) for a in np.linspace(math.radians(208), math.radians(208 + 335), 44)]
	made = [cast([*round_, (-.78, -.98)], 'bone', .18)]
	made += [lump([((x, -.12, .18), (.13, .10, .13))], stuff('iron', base='#2a2624'), .02, 2) for x in (-.44, 0, .44)]
	return made, {}
