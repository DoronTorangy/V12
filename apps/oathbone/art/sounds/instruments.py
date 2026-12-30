"""
The band. Only what this way of making sound does well: bowed strings many at a time, low; skins; plucked gut and struck wire; bells and
bowed iron; a choir with its mouth nearly shut; horns so far away that nobody can tell. Each plays one note and gives it back in one
column; `Score` puts it where it stands.
"""
import numpy as np
from matter import chime, drum, horn, iron, string, VOWELS
from synth import band, bumps, highs, in_room, lay, lows, noise, panned, RATE, steps, sung, TAU, through, times, wander
from tunes import hz

TABLE = 2048
_tables = {}


def table(kind, top):
	"""One turn of a wave, without anything the note could not carry: `kind` is how fast its partials die"""
	key = (kind, top)
	if key not in _tables:
		at = np.arange(TABLE) / TABLE
		wave = np.zeros(TABLE)
		for n in range(1, top + 1):
			wave += np.sin(TAU * n * at + n * n * 0.9) / n ** kind
		_tables[key] = np.append(wave, wave[0]) * 0.5
	return _tables[key]


def turned(line, kind):
	"""A wave from a table, at a pitch that is a line of Hz"""
	top = int(np.clip(11000 / line.max(), 1, 60))
	phase = np.cumsum(line) / RATE % 1.0 * TABLE
	index = phase.astype(int)
	wave = table(kind, top)
	return wave[index] + (wave[index + 1] - wave[index]) * (phase - index)


def held(seconds, rise, fall):
	"""The shape of a held note: up, a slow swell, away"""
	at = times(seconds + fall)
	up = np.clip(at / rise, 0, 1)
	down = np.clip((seconds + fall - at) / fall, 0, 1)
	return np.sin(up * np.pi / 2) ** 1.5 * np.sin(down * np.pi / 2) ** 1.5 * (0.86 + 0.14 * np.sin(np.pi * np.clip(at / seconds, 0, 1)))


# ---- held notes

def strings(dice, tone, seconds, rise=0.35, fall=0.6, players=7, dark=1.1):
	"""A section, bowed: everybody nearly together, nobody quite in tune"""
	shape = held(seconds, rise, fall)
	size = len(shape)
	at = np.arange(size) / RATE
	out = np.zeros(size)
	for _ in range(players):
		sway = 0.0035 * np.sin(TAU * dice.uniform(4.6, 5.9) * at + dice.uniform(0, 6)) * np.clip(at / 0.5, 0, 1)
		drift = 0.003 * (wander(dice, seconds + fall, 0.4)[:size] - 0.5)
		line = tone * (1 + dice.normal(0, 0.0022) + sway + drift)
		out += turned(line, dark) * (0.8 + 0.2 * wander(dice, seconds + fall, 0.11)[:size])
	bow = through(noise(dice, seconds + fall), band(tone * 6, 2.5))[:size] * 0.1
	body = bumps((230, 1.2, 0.8), (480, 0.9, 0.9), (1100, 1.4, 0.45), (2600, 1.6, 0.34), floor=0.13)
	return through((out / players + bow) * shape, body)


def solo(dice, tone, seconds, rise=0.12, fall=0.35):
	"""One bow, close: the vibrato comes as the note is held"""
	return strings(dice, tone, seconds, rise, fall, 2, 1.0)


def choir(dice, tone, seconds, mouth='oo', rise=0.7, fall=1.1, singers=7):
	shape = held(seconds, rise, fall)
	size = len(shape)
	at = np.arange(size) / RATE
	out = np.zeros(size)
	for _ in range(singers):
		sway = 0.006 * np.sin(TAU * dice.uniform(4.4, 5.6) * at + dice.uniform(0, 6)) * np.clip(at / 0.8, 0, 1)
		drift = 0.006 * (wander(dice, seconds + fall, 0.5)[:size] - 0.5)
		out += turned(tone * (1 + dice.normal(0, 0.004) + sway + drift), 1.0)
	air = through(noise(dice, seconds + fall), band(1900, 2.4))[:size] * 0.12
	return through((out / singers + air) * shape, bumps(*VOWELS[mouth], floor=0.012)) * 1.5


def far_horns(dice, tone, seconds):
	return through(horn(dice, tone, seconds + 0.3, 0.75) + horn(dice, tone * 1.002, seconds + 0.3, 0.7), lows(2100, 1.2)) * 0.6


def flute(dice, tone, seconds):
	"""Bone or reed: a sine, its octave, and a good deal of breath"""
	shape = held(seconds, 0.05, 0.12)
	size = len(shape)
	at = np.arange(size) / RATE
	sway = 0.006 * np.sin(TAU * 5.2 * at) * np.clip((at - 0.25) / 0.4, 0, 1)
	line = tone * (1 + sway) * (1 - 0.03 * np.exp(-at / 0.02))
	breath = through(noise(dice, seconds + 0.12), band(tone * 2, 1.3))[:size]
	return (sung(line) * 0.42 + sung(line * 2) * 0.1 + sung(line * 3) * 0.04 + breath * 0.24) * shape


def drone(dice, tone, seconds, rough=0.4):
	"""One note for as long as it takes, never quite the same: strings, an octave of nothing, slow air"""
	low = strings(dice, tone, seconds, 2.0, 2.5, 5, 1.35)
	size = len(low)
	pulse = 0.7 + 0.3 * wander(dice, seconds + 3, 1.7)[:size]
	under = np.sin(TAU * tone * 0.5 * np.arange(size) / RATE) * held(seconds, 2.0, 2.5) * 0.09
	air = through(noise(dice, seconds + 3)[:size], band(tone * 9, 1.6)) * held(seconds, 2.0, 2.5) * rough * wander(dice, seconds + 3, 0.9)[:size] * 0.5
	return low * pulse + under + air


def bowed_iron(dice, tone, seconds):
	"""A bow on the edge of a plate: it wakes slowly and complains"""
	shape = held(seconds, seconds * 0.45, 1.2)
	size = len(shape)
	at = np.arange(size) / RATE
	out = np.zeros(size)
	for ratio, loud in ((1, 0.6), (2.76, 0.5), (4.07, 0.32), (5.4, 0.36), (7.3, 0.16), (8.93, 0.14)):
		if tone * ratio < 9000:
			out += loud * np.sin(TAU * tone * ratio * dice.uniform(0.997, 1.003) * at + dice.uniform(0, 6)) * wander(dice, seconds + 1.2, 0.28)[:size] ** 1.5
	return out * shape * 0.42


# ---- struck and plucked

def lyre(dice, tone, seconds=2.2):
	return string(dice, tone, max(seconds, 1.4), 0.42 * (220 / tone) ** 0.4, 0.68, 0.2)


def dulcimer(dice, tone, seconds=2.2):
	"""Two wires, a small hammer"""
	return (string(dice, tone * 1.0012, 2.0, 0.34, 0.84, 0.12) + string(dice, tone * 0.9988, 2.0, 0.34, 0.84, 0.12)) * 0.55


def bells(dice, tone, seconds=3.0):
	return chime(dice, tone, 3.4, 0.7)


def anvil(dice, tone, seconds=1.4):
	return iron(dice, tone, 0.22, 1.4)


def taiko(dice, tone=62, seconds=1.8):
	return drum(dice, tone, 1.8, 0.4, 0.35) * 1.2


def frame_drum(dice, tone=98, seconds=0.9):
	return drum(dice, tone, 0.9, 0.25, 0.55)


def rim(dice, tone=290, seconds=0.2):
	"""A finger on the edge of the skin"""
	return drum(dice, tone, 0.22, 0.1, 1.0) * 0.8


# ---- the score

class Score:
	"""A piece as it is being written: seconds long, every part laid dry on one of two sheets, and the hall added at the end"""

	def __init__(self, dice, seconds, tempo=60.0, tail=5.0):
		self.dice = dice
		self.seconds = seconds
		self.beat = 60 / tempo
		self.near = np.zeros((steps(seconds + tail), 2))
		self.far = np.zeros((steps(seconds + tail), 2))

	def put(self, sound, at, gain=1.0, side=0.0, far=0.3):
		"""A sound at a second of the piece. `side` from -1 to 1; `far`: how much of it is only heard by way of the hall"""
		if at < 0 or at >= len(self.near) / RATE:
			return
		two = sound if sound.ndim == 2 else panned(sound, side)
		lay(self.near, two, at, gain * (1 - far * 0.6))
		lay(self.far, two, at, gain * far)

	def line(self, player, tune, at, gain=1.0, side=0.0, far=0.3, late=0.012, tied=1.0, **how):
		"""A tune, from a second on: `late` is how far from the beat a hand may be, `tied` how much of its beats a note is held. The second it ends"""
		for note, long in tune:
			if note:
				seconds = long * self.beat
				strength = gain * self.dice.uniform(0.88, 1.06)
				self.put(player(self.dice, hz(note), seconds * tied, **how), max(0, at + self.dice.uniform(-late, late)), strength, side, far)
			at += long * self.beat
		return at

	def chord(self, player, notes, at, seconds, gain=1.0, far=0.4, wide=0.6, **how):
		"""Notes held together, spread from left (low) to right (high)"""
		for i, note in enumerate(notes):
			side = -wide + 2 * wide * i / max(len(notes) - 1, 1)
			self.put(player(self.dice, hz(note), seconds, **how), at + self.dice.uniform(0, 0.03), gain / len(notes) ** 0.6, side, far)

	def pattern(self, player, steps_, at, until, every, gain=1.0, side=0.0, far=0.25, **how):
		"""A beat over and over: `steps_` is one letter a step (`X` hard, `x` soft, `.` nothing), each `every` seconds"""
		i = 0
		while at < until - 1e-6:
			letter = steps_[i % len(steps_)]
			if letter != '.':
				loud = (1.0 if letter == 'X' else 0.5) * self.dice.uniform(0.85, 1.08)
				self.put(player(self.dice, **how), max(0, at + self.dice.normal(0, 0.004)), gain * loud, side, far)
			at += every
			i += 1

	def played(self, room='hall', wet=1.0):
		"""All of it, in its hall"""
		size = len(self.near)
		air = in_room(self.far, room, 1.0)[:size]
		return through(self.near + air * wet * 0.8, _tilt)


def _tilt(hz):
	"""The whole of it turned a little towards the light: skins and drones pile up below, and small speakers have nothing there"""
	low = 0.55 + 0.45 / (1 + (110 / np.maximum(hz, 1)) ** 3)
	high = 1 + 1.3 / (1 + (2200 / np.maximum(hz, 1)) ** 2)
	return low * high * highs(34, 2)(hz)
