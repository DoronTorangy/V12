"""What the recipes of this folder share"""
from stage import framed

DARK = '#0c0908'


def lies(c, made, way=(-8, 6), fill=.86, roll=0, at=(.5, .5), light='neutral', lift=1.3, glow=None, haze=None, samples=36, much=1.0, air=.75, **lamps):
	"""Shows something whole, as large as `fill` of the picture; what is said of no name here is said of its lamps"""
	return c.show(framed(made, way, fill, at, roll, light, lamps={**dict(key_=140, rim_=260), **lamps}, samples=samples), lift=lift, glow=glow, haze=haze, much=much, air=air)
