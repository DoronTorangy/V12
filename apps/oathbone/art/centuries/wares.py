"""Things made for the pictures of The Red Centuries alone, each a function of its name (`props.py` of the folk's icons has the shapes and the stuffs), in metres, its front to who looks"""
import math

import numpy as np

from brush import curve
from props import baked, box, chain, lathe, lump, makers, net, pipe, placed, prop, rope, rounded, shines, slab, stuff
from things import around, random, ringed


def studs(thing, material, rows, big=.03, reach=.5, seed=1):
	"""Heads of nails on what is turned to who looks: `rows` of (height, how many)"""
	import bpy
	from mathutils import Vector
	from mathutils.bvhtree import BVHTree
	bpy.context.view_layer.update()
	tree = BVHTree.FromObject(thing, bpy.context.evaluated_depsgraph_get())
	made = []
	for z, many in rows:
		for x in np.linspace(-reach, reach, many):
			hit, out, _, _ = tree.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))
			if not hit: continue
			one = lathe([(0, big * .9), (big * .7, big * .6), (big, 0), (big * .9, -big * .4)], material, 14)
			out = out if out.y < 0 else -out
			one.rotation_mode, one.rotation_quaternion, one.location = 'QUATERNION', out.to_track_quat('Z', 'Y'), hit
			made.append(one)
	return made


# ================================================================ parts
@prop
def bow(strings=1, of='horn', glow=None, drawn=.30, tone=None):
	"""A short horn bow that stands on its end, its back to the left. `strings`: how many run over it"""
	line = curve([(.42, 0, 1.16, .35), (.16, 0, 1.06, .7), (-.16, 0, .66, 1.1), (-.20, 0, .22, 1.25), (-.10, 0, 0, 1.0), (-.20, 0, -.22, 1.25), (-.16, 0, -.66, 1.1), (.16, 0, -1.06, .7), (.42, 0, -1.16, .35)], 6)
	made = [pipe([tuple(p) for p in line], .085, stuff(of, **(tone or {})))]
	made += rope([(-.10 + .085 * math.cos(a), .085 * math.sin(a), -.20 + .40 * a / 50) for a in np.linspace(0, 50, 110)], .020, stuff('leather'), 1)
	for z in (.62, -.62): made += rope([(-.15 + .10 * math.cos(a), .10 * math.sin(a), z - .05 + .1 * a / 19) for a in np.linspace(0, 19, 50)], .016, stuff('bronze'), 1)
	thread = shines(glow, 5) if glow else stuff('silk', base='#f2e8d0', other='#d8c8a0')
	for k in range(strings):
		t = 0 if strings == 1 else k / (strings - 1)
		made.append(pipe([(.36 - t * .30, 0, 1.13 - t * .22), (.36 + drawn - t * .52, 0, 0), (.36 - t * .30, 0, -1.13 + t * .22)][:: 2 if strings > 1 or not drawn else 1], .014 if strings > 1 else .018, thread))
	return made, dict(string=(.36 + drawn, 0, 0), grip=(-.1, 0, 0))


@prop
def barb():
	"""The head of an arrow that does not come out again"""
	head = slab([(0, .95), (-.17, .45), (-.44, -.18), (-.50, -.52), (-.26, -.26), (-.11, -.30), (-.10, -.45), (.10, -.45), (.11, -.30), (.26, -.26), (.50, -.52), (.44, -.18), (.17, .45)], .16, stuff('iron'), .004, rough=.004)
	baked(head, lambda p: np.stack([p[:, 0], p[:, 1] * np.clip(1.15 - np.abs(p[:, 0]) * 2.3, .05, 1), p[:, 2]], -1))
	made = [head, pipe([(0, 0, .80, .4), (0, 0, .1, 1), (0, 0, -.45, 1.2)], .07, stuff('iron')), pipe([(0, 0, -.4), (0, 0, -2.0)], .085, stuff('wood'))]
	made += rope([(.10 * math.cos(a), .10 * math.sin(a), -.78 + .34 * a / 40) for a in np.linspace(0, 40, 90)], .020, stuff('hide', base='#b89a6a'), 1)
	return made, dict(tip=(0, 0, .95))


@prop
def fang(blood=True):
	"""A leech's tooth as long as a finger, in a cap of iron"""
	line = curve([(.10, 0, .62, 1.05), (.16, 0, .30, 1.0), (.10, 0, -.10, .80), (-.10, 0, -.50, .48), (-.42, 0, -.82, .03)], 8)
	made = [pipe([tuple(p) for p in line], .25, stuff('bone'))]
	made += [lathe([(.25, -.12), (.31, -.10), (.32, .10), (.27, .20), (.12, .28), (0, .29)], stuff('bronze'), 40, (.09, 0, .62), (0, -8, 0), .006), ringed(.13, .035, stuff('bronze'), (.04, 0, 1.00))]
	made += rope([(.04, 0, 1.12), (.25, .05, 1.35), (.70, .1, 1.5), (1.3, .1, 1.45)], .030, stuff('leather')) + rope([(.04, 0, 1.12), (-.20, .05, 1.35), (-.65, .1, 1.5), (-1.3, .1, 1.45)], .030, stuff('leather'))
	if blood: made.append(lump([((-.30, -.06, -.70), (.07, .07, .08)), ((-.16, -.10, -.50), (.09, .05, .14)), ((-.02, -.14, -.22), (.05, .05, .22)), ((-.42, -.01, -.86), (.055, .055, .10))], stuff('blood'), .012, 4))
	return made, dict(tip=(-.42, 0, -.88))


@prop
def rod(heat=14.0):
	"""A rod of burnt wood with a coal shut in its iron claws"""
	made = [pipe([(.03, 0, -1.5, 1.1), (-.02, 0, -.7, .95), (.03, 0, 0, 1.0), (0, 0, .5, 1.15)], .085, stuff('charred', heat=3.0))]
	made.append(lump([((0, 0, .88), .25), ((.10, -.08, .95), .18), ((-.10, .02, .80), .18), ((.02, .05, 1.05), .15)], stuff('slag', cracks=2.6, heat=heat, gap=.10, scale=2.2), .018, 2, .03, .12))
	for a in around(4, .5): made.append(pipe([(math.cos(a) * .09, math.sin(a) * .09, .40, 1.2), (math.cos(a) * .34, math.sin(a) * .34, .66, 1.1), (math.cos(a) * .34, math.sin(a) * .34, .98, .9), (math.cos(a) * .12, math.sin(a) * .12, 1.26, .2)], .048, stuff('iron')))
	made.append(lathe([(.10, .30), (.15, .32), (.15, .44), (.10, .46)], stuff('iron'), 32))
	return made, dict(coal=(0, 0, .9))


@prop
def heart(of='flesh', tone=None, pipes=True):
	"""A great heart, cut out whole"""
	skin = stuff(of, **(tone or dict(base='#9a2c22', other='#5c1210', dark='#1c0404', edge='#e07a5c', wet=1.0, dents=.6, through=.3)))
	made = [lump([((-.20, 0, .20), (.42, .36, .36)), ((.24, 0, .24), (.36, .33, .34)), ((.02, -.02, -.10), (.44, .36, .36)), ((.10, 0, -.42), (.27, .25, .26)), ((.17, 0, -.66), (.13, .13, .14))], skin, .022, 6, .022, .16)]
	if pipes:
		tube = stuff('flesh', base='#c08a70', other='#8a3a30', dark='#3a0c0c', wet=1.0)
		dark = stuff('blood', base='#2a0404', other='#140202', edge=None)
		for line, big in (([(-.10, 0, .45, 1.1), (-.14, 0, .72, 1), (-.02, -.02, .98, .95), (.26, -.04, 1.04, .9)], .135), ([(.28, -.02, .48, 1.1), (.42, 0, .72, 1), (.62, 0, .84, .95)], .10), ([(-.38, -.02, .44, 1), (-.52, 0, .66, .95), (-.60, 0, .84, .9)], .085)):
			made.append(pipe(line, big, tube))
			made.append(lump([(tuple(line[-1][:3]), big * .74)], dark, .012, 1))
		for line in ([(-.30, -.33, .30, 1), (-.10, -.39, .05, .9), (.05, -.38, -.22, .7), (.14, -.27, -.52, .3)], [(.30, -.30, .30, 1), (.22, -.36, .05, .8), (.05, -.38, -.10, .5)], [(-.46, -.18, .10, .8), (-.28, -.32, -.12, .6), (-.10, -.34, -.36, .2)]):
			made.append(pipe(line, .026, stuff('flesh', base='#d8a080', other='#a86048', wet=1.0)))
	return made, dict(top=(0, 0, 1.0))


@prop
def coat(of='leather', spikes=0, nails=True, tone=None, bands='iron', seed=2):
	"""A coat of hide, full of nails; `spikes`: thorns through it, how many"""
	made, spots = makers['plate_of'](of=of, tone=tone, bands=bands)
	front = made[0]
	if nails: made += studs(front, stuff('iron', edge='#ffffff'), [(.52 - i * .19, 7 if i % 2 else 6) for i in range(7)], .036, .40)
	if spikes:
		import bpy
		from mathutils import Vector
		from mathutils.bvhtree import BVHTree
		bpy.context.view_layer.update()
		tree, r, horn = BVHTree.FromObject(front, bpy.context.evaluated_depsgraph_get()), random(seed), stuff('horn', base='#8a7a50', other='#c8b888')
		for i in range(spikes):
			x, z = ((i * .618) % 1 - .5) * 1.02, .62 - 1.25 * (i + .5) / spikes
			hit, out, _, _ = tree.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))
			if not hit: continue
			out = (out if out.y < 0 else -out) + Vector((x * 1.3, 0, .25))
			out.normalize()
			long = r.uniform(.26, .44)
			made.append(pipe([(*(hit - out * .03), 1.5), (*(hit + out * long * .45), .8), (*(hit + out * long + Vector((0, 0, .06))), .04)], .060, horn))
	return made, spots


@prop
def cloak(colour='#b8a4c4', other='#6a5480', eyes=True, fur='#e8dcc8', seed=4):
	"""A cloak that hangs from nobody's shoulders, a moth's eyes on it, a collar of down"""
	u, v = np.meshgrid(np.linspace(-1, 1, 130), np.linspace(0, 1, 90))
	wide = np.interp(v, (0, .10, .22, .6, 1), (.20, .40, .50, .66, .86))
	fold = .075 * np.sin(u * 17 + np.sin(v * 3) * .8) * np.clip(v * 1.5, 0, 1)
	places = np.stack([u * wide + .03 * np.sin(v * 9 + u * 4), -np.cos(u * 1.3) * (.26 + v * .12) + fold, .80 - v * 1.62 + .09 * u * u - .06 * np.cos(u * 12) * (v > .97) - .10 * np.clip(np.abs(u) - .55, 0, 1) * (1 - v)], -1)
	made = [rounded(net(places, stuff('cloth', base=colour, other=other, dark='#241a30', edge='#f0e4f0', sheen=.8), thick=.02), 0, 1, .008, .12)]
	r = random(seed)
	fluff = stuff('cloth', base=fur, other='#b8a898', edge=None, sheen=1.0)
	made.append(lump([((math.sin(a) * .34, -math.cos(a) * .27 + .02, .76 + r.uniform(-.05, .07) + .05 * abs(math.sin(a))), r.uniform(.07, .125)) for a in np.linspace(-2.4, 2.4, 34)], fluff, .018, 2, .07, .05))
	if eyes:
		for side in (-1, 1):
			for of, by, y in (('#f0e0b8', 1.0, 0), ('#241430', .68, -.014), ('#e0a84a', .34, -.026)): made.append(lump([((side * .37, -.35 + y, -.22), (.150 * by, .030, .165 * by))], stuff('cloth', base=of, other=of, edge=None, sheen=.6), .010, 2))
	made.append(lathe([(0, .05), (.07, .04), (.09, 0), (.08, -.02)], stuff('bronze'), 32, (0, -.36, .64), (90, 0, 0)))
	return made, dict(clasp=(0, -.4, .64), middle=(0, -.3, 0))


# ================================================================ boots
@prop
def worn_boot(of='leather', plates=False, ropes=None, tone=None, wing=None, sand=False):
	"""One boot, its toe to the left: `plates` of iron over it, `ropes` wound about it, a `wing` at its heel"""
	hide, dark, iron = stuff(of, **(tone or {})), stuff('leather', base='#3a2418', other='#26160e'), stuff('iron')
	foot = [((.30, 0, .13), (.14, .12, .12), (.12, 0, .17), (.16, .13, .15), (-.10, 0, .17), (.17, .15, .15), (-.27, 0, .15), (.16, .15, .13), (-.38, 0, .14), (.14, .14, .125)),
		((.26, 0, .20), (.145, .13, .12), (.27, 0, .48), (.15, .14, .10), (.25, 0, .76), (.185, .17, .10), (.24, 0, .96), (.205, .19, .06))]
	made = [lump(foot, hide, .016, 5, .022, .12, 1)]
	made.append(lump([((-.39, 0, .025), (.15, .150, .04), (-.2, 0, .025), (.15, .158, .04), (.10, 0, .025), (.14, .130, .04), (.32, 0, .025), (.13, .13, .04)), ((.32, 0, -.03), (.13, .12, .07))], dark, .012, 3))
	if plates:
		for k, (x, z, big) in enumerate(((-.45, .13, .155), (-.34, .165, .172), (-.21, .195, .180), (-.07, .225, .182))): made.append(lump([((x, 0, z), (.085, big * .98, big * .78))], iron, .012, 3, .004, .05))
		for z, wide in ((.40, .175), (.56, .19), (.72, .205), (.88, .222)): made.append(lathe([(wide, -.085), (wide + .03, -.07), (wide + .045, .05), (wide + .02, .085)], iron, 48, (.255, 0, z), (0, -3, 0), .004, .05, .95))
		made += [lathe([(0, .03), (.025, .02), (.03, 0)], stuff('bronze'), 14, (.20, -.215 - k * .012, .40 + k * .16), (90, 0, 0)) for k in range(4)]
	else:
		for x, z, r, tilt in ((.262, .42, .165, 4), (.245, .88, .212, 3)): made.append(lathe([(r - .01, -.035), (r + .016, -.03), (r + .016, .03), (r - .01, .035)], dark, 40, (x, 0, z), (0, tilt, 0), .004, .05, .92))
	if ropes:
		line = [(.26 + (.175 + .012 * a / 10) * math.cos(a), (.165 + .012 * a / 10) * math.sin(a), .28 + .055 * a / math.tau * 1.5) for a in np.linspace(0, math.tau * 6, 150)]
		made += rope(line, .030, stuff('hide', **ropes), 3)
		made += rope([(.05, -.15, .28), (-.12, -.20, .20), (-.20, -.18, .05), (-.24, -.16, -.03)], .030, stuff('hide', **ropes), 3)
	if wing:
		down = stuff('cloth', base=wing, other='#8a6a40', edge=None, stretch=(1, 1, 5), sheen=.6)
		for k in range(6):
			long = .78 - k * .09
			one = slab([(0, 0), (.07, .12), (.085, long * .7), (.02, long), (-.06, long * .72), (-.05, .1)], .018, down, .004, (.38, -.18 - k * .012, .46 - k * .045), (0, 34 + k * 15, 0), .004)
			made.append(one)
	return made, dict(toe=(-.5, -.1, .06), sole=(-.1, -.1, 0), top=(.24, 0, .96), heel=(.4, 0, .1))


# ================================================================ used up
@prop
def loaf():
	"""A round of dark bread, cut crosswise before it was baked: it is red inside"""
	crust = stuff('wood', base='#8a5228', other='#5a3016', dark='#2a1208', edge='#e0b070', rough=.7, stretch=(1, 1, 1), dents=.7)
	crumb = stuff('blood', base='#b0201a', other='#6a0c0a', edge='#ff7a60', rough=.35, dents=1.0)
	body = lump([((0, 0, 0), (.80, .76, .40)), ((.05, 0, .12), (.62, .60, .36))], crust, .020, 5, .030, .18, 2)
	def split(p):
		near = np.full(len(p), 9.0)
		for way in (.5, .5 + math.pi / 2):
			along, off = p[:, 0] * math.cos(way) + p[:, 1] * math.sin(way), -p[:, 0] * math.sin(way) + p[:, 1] * math.cos(way)
			near = np.minimum(near, np.abs(off) / np.maximum(.115 * np.sqrt(np.clip(1 - (along / .66) ** 2, 0, 1)), 1e-3))
		deep = np.clip(1.15 - near, 0, 1) ** .5 * (p[:, 2] > 0)
		lip = np.exp(-((near - 1.45) / .35) ** 2) * (p[:, 2] > 0)
		return p + np.stack([p[:, 0] * 0, p[:, 1] * 0, lip * .05 - deep * .20], -1)
	baked(body, split)
	return [body, lump([((0, 0, .02), (.72, .68, .335))], crumb, .020, 3, .020, .07)], dict(cut=(0, 0, .4))


@prop
def chalice(liquid='blood', of='gold'):
	"""A heavy cup, full to its edge"""
	metal = stuff(of, base='#d8a03a', other='#9a6420') if of == 'gold' else stuff(of)
	made = [lathe([(0, -.86), (.40, -.86), (.42, -.80), (.28, -.72), (.10, -.62), (.08, -.40), (.15, -.32), (.15, -.26), (.08, -.18), (.16, -.06), (.42, .10), (.52, .38), (.55, .70), (.50, .71), (.47, .55)], metal, 72, rough=.005)]
	made += [ringed(.545, .035, metal, (0, 0, .68), (90, 0, 0)), ringed(.50, .022, metal, (0, 0, .24), (90, 0, 0)), lathe([(0, .59), (.49, .585)], stuff(liquid), 48, rough=.006, lumps=.2)]
	for a in around(8, .2): made.append(lump([((math.cos(a) * .535, math.sin(a) * .535, .46), (.06, .06, .075))], stuff('blood', base='#b8201a', other='#7a0c0a', edge='#ff9a80'), .010, 2))
	made.append(lump([((.30, -.44, .68), (.07, .05, .05)), ((.33, -.45, .50), (.032, .03, .17)), ((.33, -.46, .31), (.045, .04, .06))], stuff(liquid), .012, 3))
	return made, dict(wine=(0, 0, .6))


@prop
def pouch(colour='#7a5a38', inside='#d8e8e0'):
	"""A little bag, its mouth open, a heap of dust in it"""
	hide = stuff('hide', base=colour, other='#4a3420', dents=.8)
	made = [lathe([(0, -.55), (.30, -.54), (.50, -.34), (.53, -.05), (.40, .22), (.27, .34), (.34, .46), (.46, .56), (.43, .57), (.30, .46)], hide, 60, rough=.035, lumps=.18)]
	made += rope([(.31 * math.cos(a), .31 * math.sin(a), .33 + .006 * a) for a in np.linspace(0, 12.6, 60)], .026, stuff('hide', base='#d0b078'), 2)
	made.append(lump([((0, 0, .46), (.30, .30, .15)), ((.05, 0, .58), (.17, .17, .10))], stuff('cloth', base=inside, other='#a8c0b8', edge=None, sheen=.6), .018, 3, .02, .05))
	return made, dict(mouth=(0, 0, .6))


# ================================================================ great ones
@prop
def broken_crown(of='gold'):
	"""Two halves of a crown, apart"""
	made, metal = [], stuff(of, base='#d8a03a', other='#8a5a1c')
	for side in (-1, 1):
		parts = []
		angles = np.linspace(-math.pi / 2 + .10, math.pi / 2 - .10, 24) if side > 0 else np.linspace(math.pi / 2 + .10, 3 * math.pi / 2 - .10, 24)
		band = np.array([[(math.cos(a) * .62, math.sin(a) * .62, z + .03 * math.sin(a * 9)) for a in angles] for z in (-.13, .13)])
		parts.append(net(band, metal, thick=.06))
		for a in angles[2::5]: parts.append(pipe([(math.cos(a) * .62, math.sin(a) * .62, .08, 1.7), (math.cos(a) * .66, math.sin(a) * .66, .34, 1.0), (math.cos(a) * .72, math.sin(a) * .72, .58, .1)], .055, metal))
		for z in (-.13, .13): parts.append(pipe([(math.cos(a) * .63, math.sin(a) * .63, z) for a in angles], .035, metal))
		for one in parts: placed(one, (side * .17, 0, -.02), (0, side * 15, 0))
		made += parts
	return made, {}


@prop
def noose():
	"""A rope with a loop in it, and everybody knows what for"""
	hemp = stuff('hide', base='#c8a870', other='#8a6a40', dark='#3a2614', edge='#f0dcb0', grain=1.8)
	loop = [(.02, 0, .28), (-.34, -.02, .02), (-.44, -.02, -.42), (-.22, 0, -.80), (.06, .01, -.88), (.34, 0, -.76), (.50, .02, -.38), (.36, .02, .04), (.04, 0, .28)]
	made = rope(loop, .068, hemp) + rope([(.02, .02, .2), (.01, .01, .9), (.04, 0, 1.5), (.02, 0, 2.6)], .068, hemp)
	line = [(.02 + .125 * math.cos(a), .125 * math.sin(a), .26 + .64 * a / (math.tau * 6.5)) for a in np.linspace(0, math.tau * 6.5, 190)]
	return [*made, *rope(line, .052, hemp)], dict(loop=(.03, 0, -.3))


@prop
def saw():
	"""A surgeon's saw made for bigger things: teeth, a back of iron, a grip of bone"""
	teeth, xs = [], np.linspace(-1.30, .42, 15)
	for a, b in zip(xs, xs[1:]): teeth += [(a, -.17), (a + (b - a) * .30, -.33)]
	blade = slab([(.50, .17), (-1.18, .20), (-1.34, .10), *teeth, (.42, -.17), (.52, -.10)], .035, stuff('steel', dark='#4a1c10'), .002, rough=.002)
	made = [blade, pipe([(-1.30, 0, .17, 1), (.55, 0, .20, 1.1)], .055, stuff('iron'))]
	made.append(lump([((.58, 0, .10), (.13, .10, .14), (.72, 0, .0), (.10, .09, .10), (.98, 0, -.16), (.09, .085, .09), (1.16, 0, -.30), (.115, .10, .115)), ((1.20, 0, -.18), (.10, .09, .09))], stuff('bone'), .014, 4, .008, .1))
	made += [lathe([(0, .03), (.045, .02), (.05, -.02)], stuff('bronze'), 20, at, (90, 0, 0)) for at in ((.56, -.10, .12), (.70, -.095, .03))]
	return made, dict(teeth=(-.5, 0, -.3))


@prop
def razor():
	"""A crooked knife, its edge inside the bow"""
	out = curve([(-.06, .0), (-.24, .36), (-.22, .78), (.06, 1.16), (.58, 1.36)], 8)
	inner = curve([(.58, 1.36), (.22, 1.02), (.09, .66), (.12, .28), (.10, 0)], 8)
	blade = slab([tuple(p) for p in out] + [tuple(p) for p in inner][1:], .07, stuff('steel'), .003, rough=.002)
	made = [blade, lathe([(0, -.05), (.13, -.05), (.15, 0), (.13, .05), (0, .05)], stuff('bronze'), 32, (.02, 0, -.03), squash=.6)]
	made.append(pipe([(.02, 0, -.06, .9), (.03, 0, -.35, 1.15), (-.01, 0, -.62, .95), (-.10, 0, -.80, 1.3)], .085, stuff('tarred')))
	made += rope([(.02 + .10 * math.cos(a), .10 * math.sin(a), -.14 - .34 * a / 44) for a in np.linspace(0, 44, 90)], .018, stuff('leather', base='#8a2a20', other='#5a1410'), 1)
	return made, dict(tip=(.58, 0, 1.36), edge=(.09, -.03, .66))


@prop
def glassknife():
	"""A dagger struck from black glass, its edge never straight"""
	r, left, right = random(6), [], []
	for t in np.linspace(0, 1, 11):
		by = .25 * (1 - t ** 2.2) + .012
		left.append((-by * r.uniform(.80, 1.06), .12 + t * 1.35))
		right.append((by * r.uniform(.80, 1.06), .12 + t * 1.35))
	from props import solid
	glass = stuff('ice', base='#141230', other='#2a2460', dark='#06040c', edge='#d8b8ff', rough=.06, dents=.15, grain=.1, cracks=1.5, glow='#5a40ff', heat=2.5, gap=.025)
	def fill(made):
		rim = [made.verts.new((x, 0, z)) for x, z in [*left, *right[::-1]]]
		n = len(left)
		for y in (-.085, .07):
			ridge = [made.verts.new(((left[i][0] + right[i][0]) / 2 + r.uniform(-.05, .05), y * (1 - (i / n) ** 2), left[i][1])) for i in range(n)]
			for i in range(n - 1):
				made.faces.new((rim[i], rim[i + 1], ridge[i + 1], ridge[i]))
				made.faces.new((rim[2 * n - 1 - i], rim[2 * n - 2 - i], ridge[i + 1], ridge[i]))
	blade = solid('glass', fill, glass, smooth=False)
	made = [blade, pipe([(-.34, 0, .03, .5), (-.18, 0, .10, 1), (.18, 0, .10, 1), (.34, 0, .03, .5)], .06, stuff('iron')), pipe([(0, 0, .1, 1), (0, 0, -.25, 1.15), (0, 0, -.52, .9)], .072, stuff('tarred')), lump([((0, 0, -.60), (.11, .09, .10))], stuff('iron'), .012, 2)]
	made += rope([(.085 * math.cos(a), .085 * math.sin(a), -.44 + .46 * a / 44) for a in np.linspace(0, 44, 90)], .016, stuff('leather'), 1)
	return made, dict(tip=(0, 0, 1.45), middle=(0, -.1, .7))


@prop
def spike(hot=True):
	"""A nail as long as an arm, four-sided, driven in"""
	metal = stuff('iron', base='#7a8088', other='#50565e', dark='#1c2228')
	rows = [(1.00, .15), (.6, .15), (0, .135), (-.5, .105), (-1.0, .05)]
	shaft = net(np.array([[(math.cos(a) * r * 1.3, math.sin(a) * r * 1.3, z) for a in around(4, .5)] for z, r in rows]), metal, True)
	shaft.data.shade_flat()
	rounded(shaft, .012)
	return [shaft, lathe([(0, .94), (.30, .95), (.37, 1.02), (.35, 1.12), (.20, 1.20), (0, 1.22)], metal, 9, rough=.022, lumps=.2)], dict(head=(0, 0, 1.1), point=(0, 0, -.9))


@prop
def lens():
	"""A glass in a ring of bronze, with a handle"""
	from posters import Nodes
	n = Nodes('glass')
	glass = n.done(n.add('MixShader', i0=n.add('Fresnel', IOR=1.45), i1=n.add('BsdfTransparent', Color=(1, .82, .60, 1)), i2=n.add('BsdfGlossy', Roughness=.05)))
	made = [lathe([(0, .06), (.35, .045), (.56, 0), (.35, -.045), (0, -.06)], glass, 64, turn=(90, 0, 0)), ringed(.58, .075, stuff('bronze')), ringed(.655, .030, stuff('iron'))]
	for a in around(8): made.append(lump([((math.cos(a) * .66, -.03, math.sin(a) * .66), (.055, .05, .055))], stuff('bronze'), .010, 2))
	made.append(pipe([(0, 0, -.68, 1.2), (0, 0, -.85, .8), (0, 0, -1.15, 1.2), (0, 0, -1.45, .9), (0, 0, -1.58, 1.3)], .080, stuff('tarred')))
	made.append(lathe([(.09, -.05), (.14, 0), (.09, .05)], stuff('bronze'), 32, (0, 0, -.74)))
	return made, dict(glass=(0, -.05, 0))


@prop
def winder():
	"""A drum on its axle, a chain wound about it, a crank, a hook that hangs"""
	wood_, iron = stuff('wood'), stuff('iron', dark='#4a2414')
	made = [lathe([(.0, -.56), (.24, -.56), (.24, .56), (0, .56)], wood_, 40, turn=(0, 90, 0))]
	for s in (-1, 1): made += [lathe([(0, -.05), (.52, -.05), (.56, 0), (.52, .05), (0, .05)], wood_, 48, (s * .58, 0, 0), (0, 90, 0), .01), lathe([(.53, -.06), (.585, -.05), (.585, .05), (.53, .06)], iron, 48, (s * .58, 0, 0), (0, 90, 0))]
	line = [(-.40 + .80 * a / (math.tau * 4), math.cos(a) * .33, math.sin(a) * .33) for a in np.linspace(0, math.tau * 4, 90)]
	made += chain(line, .24, iron) + chain([(.10, -.36, .05), (.12, -.38, -.5), (.10, -.36, -.98)], .24, iron)
	made += [pipe([(-.9, 0, 0), (.95, 0, 0)], .06, iron), pipe([(.92, 0, 0), (.96, -.02, .46)], .05, iron), pipe([(.90, -.02, .46), (1.26, -.02, .46)], .065, wood_)]
	hook = curve([(.10, -.36, -.96, 1), (.11, -.36, -1.14, 1.1), (-.08, -.36, -1.36, 1.1), (-.32, -.36, -1.24, .8), (-.34, -.36, -1.02, .05)], 6)
	made.append(pipe([tuple(p) for p in hook], .058, iron))
	return made, {}


@prop
def needle(thread='#f4e0b0', gold=True, glow=None):
	"""A great needle and the thread in its eye"""
	metal = stuff('gold', dents=.1, base='#e8b04a') if gold else stuff('bone')
	made = [pipe([(0, 0, -1.3, .05), (0, 0, -.9, .6), (0, 0, .2, 1), (0, 0, .72, 1.05)], .085, metal), pipe([(0, 0, .70, 1), (-.10, 0, .84, .9), (-.11, 0, 1.06, .9), (0, 0, 1.22, 1), (.11, 0, 1.06, .9), (.10, 0, .84, .9), (0, 0, .70, 1)], .060, metal)]
	silk = shines(glow, 5) if glow else stuff('silk', base=thread, other=thread)
	made.append(pipe([(-1.2, .3, .25), (-.7, .28, .62), (-.25, .18, .98), (0, 0, .96), (.30, -.16, .84), (.52, -.10, .42), (.22, -.14, .05), (-.20, -.10, -.18), (-.42, .05, -.52), (-.12, .16, -.80), (.45, .1, -.78), (1.2, 0, -.95)], .040, silk))
	return made, dict(eye=(0, 0, .96), point=(0, 0, -1.3))


@prop
def links(of='gold', many=2, tone=None):
	"""Two heavy rings through each other"""
	made = []
	for k in range(many):
		side = k * 2 - 1
		metal = stuff(of, **((tone or [{}, {}])[k]))
		made.append(ringed(.52, .105, metal, (side * .36, 0, side * -.10), (24 * side, side * 22, 30 * side)))
	return made, dict(between=(0, -.2, 0))


@prop
def shroud(colour='#e0d8c8', other='#a89c8c', thread='#a81e1a'):
	"""A folded grave cloth, torn and sewn together again"""
	u, v = np.meshgrid(np.linspace(-1, 1, 110), np.linspace(-1, 1, 110))
	ragged = .05 * np.sin(u * 21 + 1) + .03 * np.sin(u * 47)
	places = np.stack([u * (.82 + .05 * np.sin(v * 11)) + .04 * np.sin(v * 5), .07 * np.sin(u * 7 + v * 2.5) + .05 * np.sin(v * 9 - u * 3) - .16 * np.cos(u * 1.4), v * .88 + ragged * (v < -.9)], -1)
	made = [rounded(net(places, stuff('cloth', base=colour, other=other, dark='#4a3c30', edge='#fffaf0'), thick=.025), 0, 1, .012, .15)]
	dark, silk = stuff('cloth', base='#2a201c', other='#1a1210', edge=None), stuff('cloth', base=thread, other='#7a100e', edge='#ff7a68')
	seam = curve([(-.62, 0, .70), (-.30, 0, .34), (-.10, 0, .10), (.22, 0, -.22), (.58, 0, -.66)], 8)
	y = lambda x, z: .07 * math.sin(x / .82 * 7 + z / .88 * 2.5) + .05 * math.sin(z / .88 * 9 - x / .82 * 3) - .16 * math.cos(x / .82 * 1.4)
	made.append(pipe([(x, y(x, z) - .012, z) for x, _, z in seam], .022, dark))
	for i in range(3, len(seam) - 2, 4):
		x, _, z = seam[i]
		for s in (-1, 1): made.append(pipe([(x - .15, y(x - .15, z - .13 * s) - .03, z - .13 * s, .7), (x, y(x, z) - .075, z, 1), (x + .15, y(x + .15, z + .13 * s) - .03, z + .13 * s, .7)], .030, silk))
	return made, dict(seam=(0, -.2, 0))


@prop
def skipper(glow='#7ae8ff'):
	"""A flat stone with a sign cut in it that shines"""
	stone = lump([((0, 0, 0), (.72, .52, .17)), ((-.25, .05, .02), (.45, .42, .16)), ((.3, -.03, -.01), (.42, .38, .15))], stuff('stone', base='#5a6a70', other='#38464c', edge='#c8dce0'), .018, 6, .03, .22)
	light = shines(glow, 7)
	flat = lambda pts: pipe([(x, y, .185 - .10 * (x * x + y * y)) for x, y in pts], .026, light)
	return [stone, flat([(-.42, 0), (.42, 0)]), *[flat([(x - .10, -.20), (x + .06, 0), (x - .10, .20)]) for x in (-.18, .06, .30)]], dict(face=(0, 0, .2))


# ================================================================ what the heroes have
@prop
def coil():
	"""A ship's rope, laid in rings, its end free"""
	hemp = stuff('hide', base='#c8a870', other='#8a6a40', dark='#3a2614', edge='#f0dcb0', grain=1.8)
	line = [((.62 - .012 * a / math.tau) * math.cos(a), .05 * math.sin(3 * a) - .10 * a / math.tau, (.62 - .012 * a / math.tau) * math.sin(a)) for a in np.linspace(.4, math.tau * 4.1, 110)]
	return rope(line, .085, hemp), {}


@prop
def sherd(staples=0, glow=None, glaze='#3a7a9a', ragged=5):
	"""A piece of a great pot, glazed, its edges broken; `staples`: how many hold the crack in it"""
	r = random(ragged)
	rim = [(math.cos(a) * .78 * r.uniform(.72, 1.1), math.sin(a) * .95 * r.uniform(.78, 1.08)) for a in around(9)]
	bend = lambda x, z: (0, .55 * x * x + .12 * z * z, 0)
	glazed = stuff('ice', base=glaze, other='#1c4258', dark='#0c1a24', edge='#e8f4f0', rough=.12, dents=.3, through=.0, **(dict(cracks=1.6, glow=glow, heat=9.0, gap=.05) if glow else {}))
	made = [slab(rim, .13, stuff('clay', base='#a85a34'), .006, rough=.01, bend=bend), slab([(x * .93, z * .93) for x, z in rim], .05, glazed, .006, (0, -.075, 0), rough=.004, bend=bend)]
	if staples:
		crack = [(-.10 + .09 * math.sin(k * 2.3), -.80 + k * 1.6 / 9) for k in range(10)]
		made.append(pipe([(x, -.10 + .55 * x * x + .12 * z * z, z) for x, z in crack], .020, stuff('tarred', base='#0c0806', other='#0c0806', edge=None)))
		for k in range(staples):
			z = -.56 + k * 1.12 / max(1, staples - 1)
			made.append(pipe([(-.34, .02, z - .04), (-.34, -.19, z - .04), (.16, -.19, z + .05), (.16, .02, z + .05)], .042, stuff('gold')))
	return made, {}


@prop
def lid():
	"""The lid of a great jar, a knob on it"""
	clay = stuff('clay', base='#b8643a', other='#7a3a22')
	return [lathe([(0, -.06), (.86, -.06), (.92, 0), (.88, .08), (.62, .17), (.30, .24), (.12, .28), (.10, .36), (.20, .44), (.20, .54), (.10, .62), (0, .63)], clay, 64, rough=.012), lathe([(.90, -.02), (.945, 0), (.90, .05)], stuff('iron'), 64), lathe([(.61, .175), (.64, .20), (.58, .21)], stuff('ice', base='#3a8aa8', through=0), 64)], dict(knob=(0, 0, .55))


@prop
def scythe(teeth=8):
	"""The arm of something that waits: a long hooked blade of horn, toothed on its inside"""
	line = curve([(.10, 0, -1.2, 1.2), (-.10, 0, -.55, 1.3), (-.06, 0, .15, 1.15), (.28, 0, .72, .85), (.86, 0, .98, .08)], 10)
	shell = stuff('horn', base='#4c5a2c', other='#8a9a4c', dark='#141a0a', edge='#e4f0a8', rough=.3)
	made = [pipe([tuple(p) for p in line], .15, shell)]
	for k in range(teeth):
		p = line[int((.22 + .60 * k / teeth) * len(line))]
		q = line[int((.22 + .60 * k / teeth) * len(line)) + 2]
		way = np.array([q[2] - p[2], 0, -(q[0] - p[0])]) / (math.hypot(q[0] - p[0], q[2] - p[2]) or 1)
		made.append(pipe([(p[0] + way[0] * .08, 0, p[2] + way[2] * .08, 1), (p[0] + way[0] * .34, 0, p[2] + way[2] * .34 + .05, .05)], .055, stuff('bone')))
	return made, dict(tip=(.86, 0, .98))


@prop
def barrels(hot=False):
	"""The mouths of two barrels, side by side, looked into"""
	iron, made = stuff('iron', base='#6a6460', rough=.35), []
	for s in (-1, 1):
		tube = lathe([(.30, -1.3), (.33, -1.3), (.33, .06), (.37, .07), (.37, .22), (.25, .22), (.245, .10), (.24, -.9), (0, -.95)], iron, 56, (s * .37, 0, 0), (90, 0, 0), .003)
		made.append(tube)
		if hot: made.append(lathe([(0, 0), (.235, 0)], shines('#ff7a20', 7), 32, (s * .37, .35, 0), (90, 0, 0)))
	made += [box((.13, .5, .30), stuff('bronze'), (0, .20, .0)), box((.16, 1.1, .16), iron, (0, .55, .30)), box((.16, 1.1, .16), iron, (0, .55, -.30))]
	return made, dict(one=(-.37, -.2, 0), other=(.37, -.2, 0))


@prop
def shells(many=2):
	"""Cartridges, as thick as a thumb: red paper, a foot of brass"""
	made = []
	for k in range(many):
		x, turn = (k - (many - 1) / 2) * .62, (k - (many - 1) / 2) * 16
		for one in (lathe([(0, -.70), (.27, -.70), (.29, -.66), (.27, -.60), (.25, -.58), (.25, -.24), (0, -.24)], stuff('gold', dents=.2), 44), lathe([(.24, -.26), (.242, .62), (.20, .68), (0, .66)], stuff('hide', base='#b02a1c', other='#7a160e', edge='#ff9a70'), 44, rough=.006), lathe([(.245, .30), (.25, .30), (.25, .36), (.245, .36)], stuff('gold'), 44)):
			made.append(placed(one, (x, k * .05, 0), (0, turn, 0)))
	return made, {}


@prop
def bullet():
	"""One bullet, its point up, grooves round its foot"""
	return [lathe([(0, -.70), (.30, -.70), (.32, -.66), (.32, -.50), (.28, -.47), (.28, -.42), (.32, -.39), (.32, -.24), (.28, -.21), (.28, -.16), (.32, -.13), (.32, .10), (.28, .42), (.19, .70), (.08, .88), (0, .92)], stuff('bronze', base='#d8a050', rough=.22, dents=.15), 64)], dict(tip=(0, 0, .92))


@prop
def trap():
	"""An iron trap, open: two toothed jaws, a plate between them"""
	iron, made = stuff('rust', base='#7a5a44', edge='#e8d8c8'), []
	for s in (-1, 1):
		arc = [(math.cos(a) * .86, s * math.sin(a) * .62, .10 + math.sin(a) * .36) for a in np.linspace(0, math.pi, 30)]
		made.append(pipe(arc, .062, iron))
		for a in np.linspace(.28, math.pi - .28, 9):
			p = (math.cos(a) * .86, s * math.sin(a) * .62, .10 + math.sin(a) * .36)
			made.append(pipe([(*p, 1), (p[0] * .90, p[1] * .86, p[2] + .25, .05)], .062, stuff('steel')))
	made += [lathe([(0, .05), (.26, .05), (.28, 0), (0, 0)], stuff('iron'), 40, (0, 0, .06)), box((2.1, .16, .07), iron, (0, 0, .02)), *chain([(1.0, 0, .05), (1.25, -.3, .02), (1.1, -.75, .02)], .24, iron)]
	return made, {}


@prop
def lure(glow='#6af0e0'):
	"""The light that something in the deep holds out before its mouth"""
	line = curve([(.80, .1, -1.1, 1.6), (.72, .05, -.30, 1.1), (.42, 0, .42, .8), (-.05, 0, .62, .6), (-.36, 0, .36, .5), (-.40, 0, .10, .5)], 9)
	skin = stuff('dead', base='#3a4a50', other='#1c2a34', edge='#9ac4c0')
	made = [pipe([tuple(p) for p in line], .095, skin), lump([((-.40, 0, -.10), .20), ((-.40, 0, -.24), .17)], shines(glow, 7), .014, 3)]
	for a in around(6): made.append(pipe([(-.40 + .10 * math.cos(a), .10 * math.sin(a), .10, 1), (-.40 + .27 * math.cos(a), .27 * math.sin(a), -.08, .8), (-.40 + .24 * math.cos(a), .24 * math.sin(a), -.36, .1)], .030, skin))
	return made, dict(light=(-.40, 0, -.16))


@prop
def bone(tone=None, cracks=0):
	"""The thigh of something very large"""
	knuckle = stuff('bone', **(tone or {}))
	made = [lump([((0, 0, -.78), (.17, .15, .16), (0, 0, -.50), (.125, .12, .12), (0, 0, .50), (.125, .12, .12), (0, 0, .78), (.17, .15, .16)), ((-.18, 0, .92), (.20, .17, .20)), ((.19, 0, .90), (.19, .16, .19)), ((-.18, 0, -.92), (.19, .16, .19)), ((.18, 0, -.90), (.20, .17, .20))], knuckle, .015, 8, .010, .2)]
	return made, {}


@prop
def bars(many=5):
	"""Iron bars, and what holds them"""
	iron = stuff('iron', base='#54504e', dark='#4a2414')
	made = [pipe([(x, 0, -1.2), (x, 0, 1.2)], .078, iron) for x in np.linspace(-.80, .80, many)]
	made += [box((2.0, .13, .20), iron, (0, -.05, z)) for z in (-.78, .78)]
	made += [lathe([(0, .05), (.06, .04), (.075, 0)], stuff('rust'), 20, (x, -.12, z), (90, 0, 0)) for x in np.linspace(-.80, .80, many) for z in (-.78, .78)]
	return made, {}


@prop
def husk():
	"""What something has crept out of: split down its back, empty"""
	skin = stuff('wax', base='#c8c088', other='#8a8a50', dark='#3a3a1c', edge='#fffce0', through=.8)
	made = []
	for s in (-1, 1):
		made.append(slab([(s * .06, 1.05), (s * .34, .92), (s * .46, .55), (s * .40, .10), (s * .46, -.40), (s * .28, -.90), (s * .06, -1.1), (s * .16, -.5), (s * .10, 0), (s * .18, .5)], .06, skin, .01, rough=.02, bend=lambda x, z: (0, .55 * abs(x) ** 1.4, 0)))
		for k in range(3): made.append(pipe([(s * .40, .1, .40 - k * .36, 1), (s * .82, 0, .58 - k * .42, .8), (s * 1.02, -.1, .20 - k * .46, .1)], .055, skin))
		made.append(pipe([(s * .15, 0, .98, 1), (s * .28, -.05, 1.30, .6), (s * .55, -.1, 1.42, .1)], .035, skin))
	made += [pipe([(-.38, -.02 + .03 * k, z), (-.14, -.10, z + .03)], .02, skin) for k, z in enumerate((.6, .3, 0, -.3))]
	return made, {}


@prop
def coal(size=.5, heat=11.0, ring=False, glow='#ff5a1c', seed=0):
	"""A lump that burns in its cracks; `ring`: a weight for a drowned man's feet"""
	made = [lump([((0, 0, 0), size), ((size * .2, -size * .1, size * .15), size * .86)], stuff('slag', glow=glow, heat=heat, cracks=1.5, gap=.07, scale=1.4), .016, 3, .02, .2, seed)]
	if ring: made += [lathe([(size * .30, 0), (size * .32, .12), (size * .20, .16), (0, .16)], stuff('iron'), 32, (0, 0, size * .93)), ringed(size * .36, .07, stuff('iron'), (0, 0, size * 1.45))]
	return made, {}


@prop
def bentpole():
	"""A pike with somebody's weight on it: bent like a bow, its foot in the ground"""
	line = curve([(-.80, 0, -1.0), (-.78, 0, -.35), (-.55, 0, .35), (-.02, 0, .82), (.62, 0, .92)], 12)
	made = [pipe([tuple(p) for p in line], .075, stuff('wood', base='#8a6238')), slab([(.60, 1.04), (1.16, .88), (.60, .78), (.70, .92)], .07, stuff('steel'), .004)]
	made += rope([(-.56 + .05 * math.sin(a) + .13 * a / 30, .09 * math.cos(a), .32 + .15 * a / 30 + .08 * math.sin(a)) for a in np.linspace(0, 30, 70)], .024, stuff('leather', base='#a83a2a'), 1)
	return made, {}


@prop
def tooth():
	"""One tooth, root and all"""
	line = curve([(.10, 0, .80, .75), (.06, 0, .40, 1.05), (.02, 0, .05, 1.0), (-.06, 0, -.40, .62), (-.26, 0, -.84, .04)], 8)
	return [pipe([tuple(p) for p in line], .24, stuff('bone', base='#f0dcb0', other='#c8a070'))], {}


@prop
def splint(base='#6a40d8'):
	"""A long piece of dark glass, struck off a larger one"""
	from props import solid
	glass = stuff('ice', base=base, other='#2a1670', dark='#0c0630', edge='#f4e8ff', rough=.10, dents=.2, grain=.1, through=.1)
	def fill(made):
		rim = [made.verts.new((x, 0, z)) for x, z in ((0, 1.2), (.17, .55), (.24, -.10), (.12, -.62), (-.03, -.95), (-.17, -.50), (-.21, .05), (-.12, .62))]
		front, back = made.verts.new((.04, -.14, -.05)), made.verts.new((0, .12, -.05))
		for a, b in zip(rim, rim[1:] + rim[:1]):
			made.faces.new((a, b, front))
			made.faces.new((b, a, back))
	return [solid('glass', fill, glass, smooth=False)], {}


@prop
def ladle():
	"""A founder's ladle, tipped, full of what is still liquid"""
	iron = stuff('iron', base='#54504e')
	bowl = lathe([(0, -.46), (.34, -.40), (.54, -.20), (.60, .10), (.66, .12), (.64, .17), (.54, .15), (.48, -.16), (.30, -.33), (0, -.38)], iron, 56, rough=.006)
	slag = lathe([(0, .05), (.55, .05)], shines('#ff8a2a', 6), 48)
	made = [bowl, slag, pipe([(.58, 0, .10, 1), (.90, 0, .30, .8), (2.3, 0, .70, .8)], .075, iron)]
	for one in made: placed(one, (0, 0, 0), (0, -38, 0))
	return made, {}


# ================================================================ what the traders in the jungle have
def flask(profile, full, liquid, strength=2.5, cork=None, glass='#ccd6c6'):
	"""A bottle turned to a shape, filled up to the height `full` with what shines a little. `cork`: (how far out, from, to)"""
	from posters import Nodes
	n = Nodes('glass')
	clear = n.done(n.add('MixShader', i0=n.add('Fresnel', IOR=1.4), i1=n.add('BsdfTransparent', Color=(.84, .88, .84, 1)), i2=n.add('BsdfGlossy', Roughness=.06)))
	inside, last = [(0, profile[0][1] + .04)], None
	for r, z in profile:
		if z >= full:
			if last: inside.append((np.interp(full, (last[1], z), (last[0], r)) * .90, full))
			break
		if r > 0: inside.append((r * .90, max(z, profile[0][1] + .04)))
		last = (r, z)
	inside.append((0, full))
	made = [lathe(profile, clear, 64), lathe(inside, stuff('blood', base=liquid, other=liquid, dark=liquid, edge=None, cracks=1.6, glow=liquid, heat=strength, gap=.16), 56, rough=.006)]
	if cork: made.append(lathe([(0, cork[1]), (cork[0], cork[1]), (cork[0] * 1.12, cork[2] - .05), (cork[0] * .8, cork[2]), (0, cork[2])], stuff('wood', base='#a07a50', other='#7a5834'), 28, rough=.01))
	return made


@prop
def square_bottle(liquid='#e01810'):
	"""Short, broad and four-sided, red wax run down over its cork"""
	made = flask([(0, -.62), (.62, -.62), (.68, -.52), (.68, .12), (.58, .28), (.24, .38), (.20, .62), (.28, .66), (.28, .74), (.20, .74)], .10, liquid, 3.0)
	def four(p):
		a = np.arctan2(p[:, 1], p[:, 0])
		out = np.clip((np.hypot(p[:, 0], p[:, 1]) - .26) / .3, 0, 1)
		by = 1 + out * (np.minimum(1 / np.maximum(np.abs(np.cos(a - .42)), np.abs(np.sin(a - .42))), 1.28) - 1.06)
		return np.stack([p[:, 0] * by, p[:, 1] * by, p[:, 2]], -1)
	for one in made: baked(one, four)
	wax = stuff('wax', base='#b01812', other='#7c0c0a', dark='#2c0404', edge='#ff8a70')
	made.append(lump([((0, 0, .84), (.24, .24, .16)), ((.13, -.20, .68), (.07, .06, .17)), ((-.12, -.21, .72), (.06, .05, .12)), ((.02, -.24, .60), (.055, .05, .20)), ((-.23, -.08, .66), (.05, .06, .14))], wax, .014, 4))
	return made, dict(middle=(0, -.6, -.25))


@prop
def tall_flask(liquid='#18a8ff'):
	"""Broad at its foot and narrow at its neck, as tall as a hand, in a cage of silver wire"""
	made = flask([(0, -.95), (.56, -.95), (.62, -.86), (.56, -.66), (.36, -.06), (.17, .46), (.14, .84), (.20, .88), (.20, .95), (.13, .95)], .12, liquid, 3.5, (.14, .84, 1.16))
	wire = stuff('steel')
	made += [ringed(.165, .028, wire, (0, 0, .56), (90, 0, 0)), ringed(.63, .035, wire, (0, 0, -.84), (90, 0, 0))]
	for a in around(5, .3): made.append(pipe([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((.65, -.84), (.60, -.66), (.395, -.06), (.20, .46), (.18, .56))], .022, wire))
	return made, dict(middle=(0, -.5, -.5))


@prop
def hare_bottle(liquid='#a8f070'):
	"""A little bottle of oil, its stopper a hare's head of bone, the ears laid back by the wind"""
	made = flask([(0, -.95), (.30, -.95), (.50, -.80), (.56, -.56), (.48, -.28), (.24, -.06), (.18, .06), (.24, .10), (.24, .17), (.16, .17)], -.34, liquid, 3.0)
	bone = stuff('bone', base='#ecdcb8', other='#c8a878')
	made.append(lump([((0, 0, .16), (.15, .15, .10), (.02, 0, .34), (.19, .17, .17), (-.10, 0, .46), (.20, .17, .17), (-.32, 0, .38), (.11, .11, .10)), ((-.14, -.10, .36), (.12, .09, .10))], bone, .014, 5))
	for y, lean, long in ((-.09, .30, 1.0), (.10, .12, .94)):
		made.append(lump([((.0, y, .56), (.07, .05, .07), (.06 + lean * .45, y, .56 + .38 * long), (.115, .05, .13), (.10 + lean, y, .56 + .80 * long), (.085, .045, .10), (.14 + lean * 1.25, y, .56 + 1.0 * long), (.03, .03, .05))], bone, .014, 5))
		if y < 0: made.append(pipe([(.035, y - .05, .66, .5), (.06 + lean * .45, y - .055, .56 + .38, 1.2), (.10 + lean, y - .045, .56 + .78, .5)], .045, stuff('flesh', base='#c88a70', other='#a0604c')))
	made.append(lump([((-.16, -.155, .50), (.045, .035, .05))], stuff('blood', base='#140a08', other='#140a08', edge='#ffffff'), .008, 2))
	made += rope([(.21 * math.cos(a), .21 * math.sin(a), -.03 + a * .007) for a in np.linspace(0, 12, 60)], .024, stuff('hide', base='#d0a860'), 2)
	return made, dict(middle=(0, -.5, -.6))


@prop
def bark_cup():
	"""A mug that is a piece of a young tree, bark and all, a twig for its handle, still in leaf"""
	bark = stuff('wood', base='#8a6440', other='#55381f', dark='#1a0e06', edge='#d8b078', dents=1.3, stretch=(4, 4, .6))
	pale = stuff('wood', base='#e0b878', other='#b88a4c', dark='#5a3818', edge='#fff0c8', stretch=(1, 1, 1))
	made = [lathe([(0, -.72), (.56, -.72), (.60, -.60), (.54, -.10), (.58, .50), (.60, .60)], bark, 72, rough=.055, lumps=.14), lathe([(.57, .52), (.60, .63), (.52, .66), (.47, .60), (.46, .30)], pale, 64, rough=.008)]
	made.append(lathe([(0, .50), (.485, .50)], stuff('blood', base='#c87818', other='#8a4c0c', dark='#3a1c04', edge='#ffd890'), 48, rough=.01))
	twig = curve([(.50, -.10, .38, 1.2), (.92, -.14, .46, 1.1), (1.06, -.14, .08, 1.0), (.88, -.12, -.36, 1.0), (.50, -.08, -.42, 1.3)], 7)
	made += [pipe([tuple(p) for p in twig], .085, bark), pipe([(.94, -.14, .42, 1), (1.12, -.16, .66, .7), (1.16, -.18, .92, .3)], .05, bark)]
	leaf = stuff('cloth', base='#7ac23c', other='#4a8a24', edge='#d8f09a', dark='#1c3a0c')
	for at, turn, big in (((1.12, -.20, .68), (-16, 62, 0), 1.25), ((1.14, -.22, .78), (-12, -48, 0), 1.2), ((1.16, -.22, .90), (-10, 8, 0), 1.2), ((1.04, -.20, -.02), (-10, 112, 0), 1.0)):
		made.append(slab([(x * big, z * big) for x, z in ((0, 0), (.09, .10), (.11, .24), (0, .46), (-.11, .24), (-.09, .10))], .02, leaf, .004, at, turn, .005))
	for z in (-.40, .22): made += rope([(.60 * math.cos(a), .60 * math.sin(a), z + .01 * a) for a in np.linspace(0, 6.6, 50)], .032, stuff('hide', base='#c8a868'), 2)
	return made, dict(drink=(0, 0, .5))


@prop
def oil_can():
	"""A smith's can of brass: a broad foot, a long thin spout, a ring to hold it by"""
	brass, dark = stuff('bronze', base='#e0a040'), stuff('iron')
	made = [lathe([(0, -.56), (.62, -.56), (.66, -.50), (.62, -.42), (.60, -.20), (.44, .12), (.16, .34), (.15, .46), (.20, .48), (.18, .56), (0, .58)], brass, 64, rough=.008)]
	made += [ringed(.635, .035, dark, (0, 0, -.44), (90, 0, 0)), ringed(.16, .035, dark, (0, 0, .36), (90, 0, 0)), lathe([(0, .07), (.07, .05), (.09, 0), (.05, -.06), (0, -.07)], dark, 24, (0, 0, .64))]
	spout = curve([(-.36, 0, -.06, 1.7), (-.70, 0, .34, 1.15), (-1.02, 0, .62, .85), (-1.34, 0, .60, .62)], 8)
	made.append(pipe([tuple(p) for p in spout], .085, brass))
	made.append(pipe([tuple(p) for p in curve([(.44, 0, .14, 1), (.88, 0, .34, 1.1), (1.02, 0, -.02, 1.1), (.62, 0, -.34, 1)], 7)], .060, dark))
	made.append(lump([((-1.37, 0, .16), .105, (-1.37, 0, .30), .055, (-1.37, 0, .42), .012)], stuff('blood', base='#ffb818', other='#f08c08', dark='#a04c04', edge='#fff4c0', cracks=1, glow='#ffa010', heat=1.5, gap=.3), .012, 3))
	return made, dict(tip=(-1.38, 0, .58))


@prop
def salve_pot():
	"""A low pot of black clay, full of something darker than it, its lid leant against it: a moon on the lid"""
	clay = stuff('clay', base='#40366a', other='#282046', dark='#0a0814', edge='#b0a0e8', rough=.35)
	made = [lathe([(0, -.44), (.50, -.44), (.74, -.26), (.80, .02), (.72, .24), (.76, .32), (.70, .36), (.62, .30), (.60, .12)], clay, 72, rough=.01)]
	salve = stuff('blood', base='#241a52', other='#3c2a86', dark='#080414', edge='#c0a0ff', rough=.12)
	swirl = [(math.cos(a) * r, math.sin(a) * r * .95, .27 + .10 * (1 - r / .55)) for a, r in zip(np.linspace(0, 13, 70), np.linspace(.50, .03, 70))]
	made += [lump([((0, 0, .20), (.62, .62, .12))], salve, .018, 3), pipe([(*p, 1 - .3 * i / 70) for i, p in enumerate(swirl)], .070, salve)]
	lid = [lathe([(0, .10), (.50, .08), (.66, .02), (.68, -.06), (0, -.06)], clay, 64, rough=.006), lathe([(.57, .075), (.60, .10), (.63, .05)], stuff('steel'), 64)]
	moon = [(math.cos(a) * .36, math.sin(a) * .36) for a in np.linspace(.9, math.tau - .9, 26)] + [(.14 + math.cos(a) * .27, math.sin(a) * .27) for a in np.linspace(math.tau - 1.25, 1.25, 22)]
	for one in lid: placed(one, (.62, -.62, -.02), (66, 0, 22))
	made += lid
	made.append(placed(slab(moon, .05, stuff('silk', base='#f4ecff', other='#d0c0f8'), .005), (.65, -.745, .02), (-24, 0, 22)))
	return made, dict(salve=(0, 0, .35))


@prop
def crow_cage():
	"""A crow in a round cage that is too small for it"""
	import bpy
	from mathutils import Matrix
	iron = stuff('bronze', base='#c89850', other='#8a6430')
	made = []
	# (the bars before it are few: the bird is what is to be seen)
	for a in (math.radians(one - 90) for one in (-128, -84, -42, 42, 84, 128, 180)): made.append(pipe([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((.74, -.86), (.76, .20), (.66, .56), (.40, .84), (.06, .98))], .028, iron))
	made += [ringed(.75, .045, iron, (0, 0, z), (90, 0, 0)) for z in (-.84, .22)]
	made += [lathe([(0, -.95), (.82, -.95), (.84, -.88), (.78, -.84), (0, -.84)], stuff('wood', base='#7a5430'), 56, rough=.01), ringed(.15, .035, iron, (0, 0, 1.16)), lathe([(0, .08), (.10, .04), (.12, -.04), (0, -.06)], iron, 28, (0, 0, .99)), pipe([(-.72, 0, -.46), (.72, 0, -.46)], .040, stuff('wood'))]
	coat = stuff('horn', base='#0c0e18', other='#05060a', dark='#020204', edge='#4a5a94', rough=.38, dents=.3, stretch=(1, 1, 3))
	bird = len(made)
	horn = stuff('horn', base='#6a6258', other='#3c3630', edge='#f0e8d0')
	made.append(lump([((.16, 0, -.18), (.25, .22, .22), (-.04, 0, .06), (.27, .24, .26), (-.14, 0, .30), (.17, .16, .16), (-.20, 0, .46), (.18, .17, .17)), ((.34, 0, -.36), (.15, .12, .17))], coat, .014, 5, .012, .05))
	made.append(pipe([tuple(p) for p in curve([(-.32, 0, .47, 1.2), (-.48, 0, .45, .85), (-.64, 0, .36, .12)], 6)], .080, horn))
	for s in (-1, 1):
		for k in range(5): made.append(slab([(0, .08), (.08, 0), (.07, -.44 + k * .03), (0, -.60 + k * .05), (-.07, -.42 + k * .03), (-.08, 0)], .022, coat, .004, (.0 + k * .045, s * (.24 - k * .004), .14 - k * .075), (0, -38 - k * 4, 0), .005))
		made.append(lump([((-.27, s * .135, .51), (.045, .038, .048))], shines('#ff9a10', 1.6), .008, 2))
		made.append(pipe([(.06 + s * .05, s * .07, -.30, 1), (.02 + s * .05, s * .08, -.44, 1)], .030, horn))
	for k in range(3): made.append(slab([(0, 0), (.06, -.10), (.05, -.50), (-.05, -.50), (-.06, -.10)], .02, coat, .004, (.36, -.07 + k * .07, -.36), (0, -40, 0), .005))
	# (a large one: it stands on the same perch)
	bpy.context.view_layer.update()
	for one in made[bird:]: one.matrix_world = Matrix.Translation((.02, 0, -.46)) @ Matrix.Scale(1.20, 4) @ Matrix.Translation((.06, 0, .46)) @ one.matrix_world
	return made, dict(eye=(-.27, -.16, .51))
