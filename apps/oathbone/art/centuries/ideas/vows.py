"""The six vows, and the way home: each a colour of its own, for two of them hang on everybody's bar"""
from helps import lies
from ideas import icon
from stage import file, shot, thing


def vow(name): return icon('abilities', name, 'vows')


@vow('slip')
def slip(c):
	"""Over the fence before anybody saw it"""
	c.depth('#0c0a04', '#8a6c1c', (.5, .3), .6)
	lies(c, thing('planks', many=5, of='wood'), (0, 6), .96, at=(.5, .84), lift=1.2)
	c.swing([(.04, .84), (.14, .36), (.46, .13), (.76, .28), (.88, .62)], .20, '#ffd840', 1.0, .9, 2)
	c.core((.88, .60), .07, '#ffe878', 1.0)
	c.sparks((.88, .62), '#fff0a0', 34, .3, .007, -90, 150)


@vow('mend')
def mend(c):
	"""A heart that is warm again"""
	c.depth('#04100a', '#2a7a48', (.5, .5), .6)
	c.rays((.5, .48), '#b0ffb8', 12, .75, .5, 3)
	lies(c, thing('sign_heart'), (0, 2), .70, glow='#5ae088', lift=1.5)
	c.ring((.5, .5), .45, '#8affa8', .9, None, .016, 0, .3, 2)
	c.motes('#d0ffd0', 30, .009, .9, 2, (.5, .45), .45)


@vow('claim')
def claim(c):
	"""The beast is his who says so"""
	c.depth('#100602', '#a04a10', (.5, .3), .55)
	lies(c, thing('skull', horns=1.0, jaw=14), (0, 4), .86, at=(.5, .60), light='coldforge')
	c.beam((.5, -.1), (.5, .52), (.05, .09), '#ffb030', 1.0, .9)
	c.core((.5, .46), .10, '#ffc050', 1.0)
	c.sparks((.5, .48), '#ffd070', 50, .5, .008, -90, 180)


@vow('fetch')
def fetch(c):
	"""A door of light where the tower stands"""
	c.depth('#08041a', '#4a34b0', (.5, .5), .6)
	c.beam((.5, 1.0), (.5, -.1), (.20, .12), '#7a5aff', .8, .3)
	lies(c, file('meetstone', size=.3), (20, 6), .86, at=(.5, .50), light='mothveil')
	for y, wide, much in ((.84, .94, 1.0), (.62, .80, .8), (.40, .66, .6)): c.ring((.5, y), wide, '#b09aff', much, wide * .28, .022, 0, .4, int(y * 10), .04, .92)
	c.streaks((.5, .5), -90, '#d8ccff', 20, .6, .5, .8, 2)


@vow('hobble')
def hobble(c):
	"""A chain on both feet: no farther, and no harder"""
	c.depth('#0a0608', '#6a2c5a', (.5, .5), .6)
	lies(c, thing('shackles', of='rust'), (-10, 8), 1.30, roll=-38, lift=1.5, rim='#ff8ae0')
	c.smoke([(-.1, .9), (.5, .84), (1.1, .92)], .12, '#8a4a7a', .6, 3)


@vow('unbind')
def unbind(c):
	"""The same chain, and it held nobody"""
	c.depth('#040c14', '#3a88b0', (.5, .45), .6)
	c.rays((.5, .48), '#e0fbff', 14, .9, .7, 2, hole=.05)
	lies(c, thing('shackles', of='iron', broken=True), (-10, 8), 1.34, roll=38, lift=1.5)
	c.core((.5, .48), .06, '#c0f0ff', .9)
	c.sparks((.5, .48), '#e0faff', 50, .5, .008, tail=6)


@vow('recall')
def recall(c):
	"""A lamp in a window, and the way to it"""
	c.depth('#040a18', '#2a62b0', (.5, .45), .6)
	c.beam((.5, 1.0), (.5, -.1), (.17, .17), '#3a8aff', .75, .25)
	c.show(shot(thing('lantern', of='bronze', glow='#ffd890', strength=10), (0, 0, .02), 1.5, (12, 4), lamps=dict(key_=110)), lift=1.4)
	c.core((.5, .55), .07, '#ffcc78', .9)
	for y, wide, much in ((.90, .86, 1.0), (.90, .58, .7)): c.ring((.5, y), wide, '#8ac8ff', much, wide * .26, .020, 0, .3, 3)
	c.streaks((.5, .5), -90, '#b8e0ff', 22, .6, .4, .8, 5)
