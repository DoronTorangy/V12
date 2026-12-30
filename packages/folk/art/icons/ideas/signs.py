"""
The small signs of the interface: what lies in the purse, the plates round the chart, what a tooltip counts. They are seen 18 to 24 dots high on a dark board, so each is one bright
thing, cut out, with nothing behind it
"""
import numpy as np

from ideas import sign as cut
from stage import framed, thing

# (tarnished, as all metal on this land is)
sign = lambda kind, name: cut(kind, name, colour=.70)
LAMPS = dict(key_=190, rim_=260, fill_=34)


def one(c, made, way=(-14, 8), fill=.92, at=(.5, .5), **lamps): return c.show(framed(made, way, fill, at, lamps={**LAMPS, **lamps}), lift=1.3)


# ================================================================ the purse
@sign('resources', 'gold')
def gold(c):
	"""A heap of it"""
	one(c, thing('nuggets'), (0, 26), key_=150)


@sign('resources', 'lumber')
def lumber(c):
	"""A stack of logs, with their ends to who looks"""
	one(c, thing('logs', many=6), (16, 10), .96, key_=230)


@sign('resources', 'supply')
def supply(c):
	"""A haunch on its bone"""
	one(c, thing('sign_meat'), (0, 4))


# ================================================================ the plates round the chart
@sign('hud', 'ping')
def ping(c):
	"""Whoever hears the bell looks up"""
	one(c, thing('bell', turn=(0, 16, 0)))


@sign('hud', 'terrain')
def terrain(c):
	"""A mountain"""
	one(c, thing('sign_peak'), (0, 0))


@sign('hud', 'allyColors')
def allyColors(c):
	"""Two banners, of two owners"""
	one(c, [thing('shield', (-.42, .2, .16), (0, 0, 10), .86, tone=dict(base='#c03a22', other='#8a2414', edge='#f09078')), thing('shield', (.42, -.1, -.16), (0, 0, -10), .86, tone=dict(base='#2c80b8', other='#1c5684', edge='#90ccf0'))], (0, 0))


@sign('hud', 'formation')
def formation(c):
	"""Three abreast, one before them"""
	one(c, [thing('helmet', at, (0, 0, 0), .92, of='steel', plume=False) for at in ((-.72, .5, .36), (.72, .5, .36), (0, -.3, -.42))], (0, 10))


@sign('hud', 'chat')
def chat(c):
	"""A word"""
	one(c, thing('sign_speech'), (0, 0))


@sign('hud', 'sound')
def sound(c):
	"""A horn, and it is blown"""
	one(c, thing('horn', turn=(0, -8, 0)), fill=.78, at=(.42, .56))
	for i, wide in enumerate((.16, .30)): c.line([(.80 + i * .06, .16 - i * .06), (.88 + i * .06, .28), (.86 + i * .06, .42 + i * .05)], .022, '#ffe8b0', 1.0, 'lay')


@sign('hud', 'muted')
def muted(c):
	"""The horn, struck through"""
	one(c, thing('horn', turn=(0, -8, 0)))
	c.line([(.14, .10), (.88, .90)], .075, '#2a0805', 1.0, 'lay')
	c.line([(.15, .11), (.87, .89)], .046, '#e03a20', 1.0, 'lay')


@sign('hud', 'settings')
def settings(c):
	"""A toothed wheel"""
	one(c, thing('cog'), (-10, 6))


@sign('hud', 'allies')
def allies(c):
	"""Two swords that lie across each other and do not strike"""
	one(c, [thing('sword', (.02, 0, 0), (0, 40, 0), wide=.15), thing('sword', (-.02, .1, 0), (0, -40, 0), wide=.15)], (0, 0))


@sign('hud', 'fullscreen')
def fullscreen(c): one(c, thing('sign_corners', outward=True), (0, 0))


@sign('hud', 'fullscreenOff')
def fullscreenOff(c): one(c, thing('sign_corners', outward=False), (0, 0))


@sign('hud', 'idle')
def idle(c):
	"""A shovel that nobody holds"""
	one(c, thing('shovel', turn=(0, 38, 0), size=(1.5, 1.5, 1)), (0, 0))


@sign('hud', 'save')
def save(c):
	"""Written down, and the book shut"""
	one(c, thing('book', turn=(0, 8, 0), open_=False), (-30, 12))


@sign('hud', 'leave')
def leave(c):
	"""A gate, and light in it"""
	c.lay('#ffe0a0', np.clip((.24 - np.abs(c.x - .5)) * 40, 0, 1) * np.clip((c.y - .34) * 40, 0, 1) * np.clip((.86 - c.y) * 40, 0, 1))
	one(c, thing('gate'), (0, 4))


@sign('hud', 'legend')
def legend(c):
	"""A sheet with writing on it"""
	one(c, thing('parchment', turn=(0, 8, 0), signed=False), (0, 0), key_=130)


@sign('hud', 'day')
def day(c): one(c, thing('sign_sun'), (-10, 6))


@sign('hud', 'night')
def night(c): one(c, thing('sign_moon'), (-10, 6), key='#d8d0ff')


@sign('hud', 'quickCast')
def quickCast(c): one(c, thing('sign_bolt'), (-12, 4))


@sign('hud', 'objectives')
def objectives(c):
	"""A banner on its pole: there one is to go"""
	one(c, thing('banner', torn=False, tone=dict(base='#b8341e', other='#7a1c10')), (0, 0))


# ================================================================ what a tooltip counts
@sign('hud', 'mana')
def mana(c):
	"""A flask of it"""
	one(c, thing('vial', liquid='#4a9aff', strength=4.0))


@sign('hud', 'health')
def health(c): one(c, thing('sign_heart'), (0, 0))


@sign('hud', 'cooldown')
def cooldown(c):
	"""A glass, half run out"""
	one(c, thing('hourglass', sand='wax', full=.95), (0, 4), key_=260)


@sign('hud', 'range')
def range_(c):
	"""An arrow on its way"""
	one(c, thing('arrow', turn=(0, 45, 0), size=(3.4, 3.4, 1), of='bone', head='steel'), (0, 0), .90)


# ================================================================ what a unit is good at, beside its number (`stats/<the stat's id>`)
@sign('stats', 'attackDamage')
def attackDamage(c):
	"""A broad sword, used"""
	one(c, thing('sword', turn=(0, 45, 0), wide=.17), (0, 0), .96)


@sign('stats', 'attackSpeed')
def attackSpeed(c):
	"""A blade on its way down, and where it was a moment ago"""
	for i, seen in enumerate((.35, .65)): c.line([(.06 + i * .12, .52 + i * .06), (.20 + i * .10, .22 + i * .08), (.52 + i * .08, .08 + i * .08)], .030, '#ffd890', seen, 'lay')
	one(c, thing('axe', turn=(0, 52, 0)), (0, 0), .84, (.55, .55))


@sign('stats', 'attackRange')
def attackRange(c):
	"""An arrow on its way"""
	one(c, thing('arrow', turn=(0, 45, 0), size=(3.4, 3.4, 1), of='bone', head='steel'), (0, 0), .94)


@sign('stats', 'armor')
def armor(c):
	"""A shield, its boss to who strikes"""
	one(c, thing('shield', turn=(0, 0, 14)), (-12, 4), .94)


@sign('stats', 'magicResist')
def magicResist(c):
	"""A shield that something cold and bright breaks upon"""
	one(c, thing('shield', turn=(0, 0, 14), tone=dict(base='#5a4aa8', other='#2e2470', edge='#c8b8ff')), (-12, 4), .94)
	c.glow((.5, .5), .30, '#b8a0ff', .8, .08)


@sign('stats', 'manaRegen')
def manaRegen(c):
	"""A flask that fills by itself"""
	one(c, thing('vial', liquid='#4a9aff', strength=4.0), (-14, 8), .84, (.44, .54))
	c.line([(.84, .44), (.84, .14)], .055, '#8cc4ff', 1.0, 'lay')
	c.line([(.72, .27), (.84, .11), (.96, .27)], .055, '#8cc4ff', 1.0, 'lay')


@sign('stats', 'moveSpeed')
def moveSpeed(c):
	"""A boot"""
	one(c, thing('boot', mud=False), (-24, 9), .96)


@sign('stats', 'sight')
def sight(c):
	"""An eye, wide open"""
	one(c, thing('eye', lids=.62), (0, 0), 1.9)
	# (as much of the lids as an eye is wide: two arcs that meet at its corners)
	high = .30 * (1 - np.clip(np.abs(c.x - .5) / .48, 0, 1) ** 2)
	c.covered *= np.clip((high - np.abs(c.y - .5)) * 40, 0, 1)
