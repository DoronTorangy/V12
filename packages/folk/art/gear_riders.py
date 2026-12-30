"""What the riders of the Windhollow hold (`riders.py`): made as the rest is in `gear.py`, which takes them in with its own"""
import math
import numpy as np
from brush import noise, rgb, span
from form import V
from gear import along, edged, grip, haft, hanging, knob
from stuff import bone, cloth, metal, metres, wood
import written

makers = {}


def gear(fn):
	makers[fn.__name__] = fn
	return fn


IRON, IRONDARK = '#b4b0a8', '#4a4648'


def bound_in_hide(m, low, high, r):
	haft(m, low, high, r, grip('#6e4a34', .016), sides=7, fine=.9)


@gear
def name_lance(m):
	"""Longer than who carries it: ash wood, a leaf of dark iron, and under it the names"""
	haft(m, -.92, 1.02, .0150, lambda c: (wood(c, '#8a6644'), c.lay('#4a3226', span(c.v, .86, 1.0) * .6)), sides=6, fine=.8)
	bound_in_hide(m, -.16, .16, .0195)
	knob(m, -.955, [(0, .001), (.05, .012), (.075, .018), (.10, .015)], lambda c: metal(c, IRON, dark=IRONDARK), 6)
	knob(m, .955, [(0, .015), (.015, .024), (.055, .022), (.095, .016), (.11, .010)], lambda c: (cloth(c, written.STORM, weave=.2), c.lay(written.STORMDARK, np.exp(-((np.mod(c.v * 4, 1) - .5) / .16) ** 2) * .6)), 8, share='binding')
	spine = [(0, 1.04), (0, 1.40)]

	def blade(c):
		edged(c, IRON, IRONDARK, spine, wide=.016, light='#efece0')
		c.lay('#6a4a38', span(noise(*metres(c), .045, 4, 3), .60, .85) * .35)
	m.poly([(-.014, 1.03), (-.030, 1.075), (-.060, 1.120), (-.050, 1.24), (-.028, 1.35), (0, 1.43), (.028, 1.35), (.050, 1.24), (.060, 1.120), (.030, 1.075), (.014, 1.03)], .014, blade, spine=spine, ridge=.011, fine=1.5)
	for i, (z, long, wide, lean, own) in enumerate(((.985, .46, .066, .10, False), (.975, .36, .058, -.10, False), (.955, .42, .070, .02, True))):
		paint = written.named('#b0b0b0', '#565656', words=False) if own else written.named()
		hanging(m, (.012 * (1 if lean > 0 else -1), -.016 + .014 * i, z), long, wide, paint, sway=.034, team=own, lean=lean, share='own' if own else 'name')


@gear
def captain_blade(m):
	"""One edge, curved like a rib, its back hooked near the point; a strip on its ring"""
	haft(m, -.115, .085, .0165, grip('#5a3a2a', .014), sides=7, fine=1.0)
	knob(m, -.150, [(0, .001), (.006, .018), (.024, .024), (.042, .014)], lambda c: bone(c, '#e2d3ac'), 8)
	spine = [(-.006, .11), (.010, .38), (.060, .66), (.150, .90)]

	def blade(c):
		edged(c, '#bdb8ac', IRONDARK, spine, wide=.017, light='#f6f2e4')
		c.line([(.004, .16), (.018, .38), (.064, .62)], .009, written.STORM, .001, .8, (.2, .5))
	m.poly([(-.026, .100), (.030, .100), (.050, .30), (.092, .52), (.158, .73), (.232, .905), (.262, 1.00), (.185, .955), (.105, .86), (.075, .83), (.040, .845), (.045, .77), (.006, .62), (-.024, .40), (-.034, .22)], .014, blade, spine=spine, ridge=.008, fine=1.6)
	along(m, [(-.075, 0, .100), (-.030, 0, .088), (.035, 0, .092), (.090, 0, .125)], [(0, .006, .008), (.3, .014, .016), (.7, .014, .016), (1, .005, .006)], lambda c: bone(c, '#d6c49a'), 7, 7, fine=1.0)
	hanging(m, (-.004, .016, -.140), .28, .044, written.named(line=.016), sway=.022, lean=-.05)
	hanging(m, (.006, -.004, -.140), .21, .040, written.named('#b0b0b0', '#565656', words=False), sway=.020, team=True, lean=.05)


@gear
def rider_axe(m):
	"""For who strikes from a saddle: a long thin haft, a bearded head of dark iron, a hook of horn behind it"""
	haft(m, -.26, .60, .0150, lambda c: (wood(c, '#7a5638'), c.lay('#4a3226', span(c.v, .80, 1.0) * .6)), sides=6, fine=.8)
	bound_in_hide(m, -.18, .10, .0195)
	knob(m, -.285, [(0, .001), (.006, .017), (.022, .022), (.038, .013)], lambda c: bone(c, '#b8a47c'), 7)
	spine = [(.02, .52), (.12, .50)]

	def blade(c):
		edged(c, '#a8a49c', IRONDARK, spine, wide=.020, light='#efece0')
		c.lay('#6a4a38', span(noise(*metres(c), .045, 4, 3), .58, .85) * .40)
	m.poly([(-.024, .475), (-.024, .580), (.040, .590), (.100, .625), (.170, .650), (.186, .560), (.180, .450), (.150, .345), (.112, .330), (.108, .420), (.060, .470)], .018, blade, spine=spine, ridge=.010, fine=1.5)
	along(m, [(-.010, 0, .535), (-.070, 0, .545), (-.125, 0, .515), (-.150, 0, .455)], [(0, .020, .022), (.4, .017, .018), (.8, .010, .010), (1, .002, .002)], lambda c: bone(c, '#97805c'), 6, 5, fine=1.0)
	knob(m, .455, [(0, .017), (.012, .023), (.045, .022), (.058, .016)], lambda c: (cloth(c, written.STORM, weave=.2), c.lay(written.STORMDARK, np.exp(-((np.mod(c.v * 4, 1) - .5) / .16) ** 2) * .6)), 7, share='binding')
	hanging(m, (.004, .018, .450), .30, .050, written.named(line=.016), sway=.022, lean=-.06, share='name')
	hanging(m, (-.004, -.016, .450), .22, .044, written.named('#b0b0b0', '#565656', words=False), sway=.020, team=True, lean=.05, share='own')
