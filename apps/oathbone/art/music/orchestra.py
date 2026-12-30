"""
The players: single notes and phrases out of recordings (`raw/`, whose they are is in `raw/sources.json`), and the hall they are heard in.

`notes.json` says of each instrument which recordings are its notes, and which pitch each truly has (measured by `measure.py`, for the names
in the titles are now and then an octave off). A note that was not recorded is the nearest one, played a little faster or slower. A note
longer than its recording is bowed again under itself.

A `Score` is a piece: things are laid into it at their second, near or far. Each goes twice: as it is, and into the hall.
"""
import json
import os
import subprocess
import sys
from functools import lru_cache

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
# (time, filters and loudness are the sounds' own: `../sounds/synth.py`)
sys.path.append(os.path.join(HERE, '..', 'sounds'))
from synth import RATE, both, eased, highs, lows, steps, through

RAW = os.path.join(HERE, 'raw')
FFMPEG = os.environ.get('FFMPEG', '/opt/homebrew/bin/ffmpeg')
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

# what the piece being made has taken: recordings by their number (`build.py` empties it before each)
taken: set[str] = set()


def midi(note):
	"""`Bb3` as a number; a number stays one. 60 is the C in the middle"""
	if not isinstance(note, str):
		return float(note)
	up = {'#': 1, 'b': -1}.get(note[1], 0)
	return 12 * (int(note[2 if up else 1:]) + 1) + NAMES[note[0]] + up


# ---- recordings

@lru_cache(maxsize=160)
def recording(number):
	"""A recording in two columns, its loudest at 1"""
	path = os.path.join(RAW, f'{number}.mp3')
	command = [FFMPEG, '-hide_banner', '-loglevel', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-']
	heard = np.frombuffer(subprocess.run(command, capture_output=True, check=True).stdout, '<f4').reshape(-1, 2)
	return heard / (np.abs(heard).max() + 1e-9)


def take(number):
	taken.add(str(number))
	return recording(str(number))


def resampled(sound, rate):
	"""Played faster (over 1) or slower, higher or lower with it"""
	if abs(rate - 1) < 1e-5:
		return sound
	size = max(2, int(round(len(sound) / rate)))
	return np.fft.irfft(np.fft.rfft(sound, axis=0)[:size // 2 + 1], size, axis=0) / rate


def steady(sound):
	"""How loud the loudest quarter second of it is, as a share"""
	power = np.mean(sound ** 2, axis=1) if sound.ndim == 2 else sound ** 2
	window = steps(0.25)
	if len(power) <= window:
		return np.sqrt(power.mean()) + 1e-9
	total = np.concatenate([[0], np.cumsum(power)])
	return np.sqrt(((total[window:] - total[:-window]) / window).max()) + 1e-9


def begun(sound, share=0.03):
	"""Without the silence before it"""
	level = np.abs(sound).max(axis=1)
	return sound[max(0, int(np.argmax(level > level.max() * share)) - steps(0.004)):]


def phrase(number, at=0.0, seconds=None, shift=0.0, start=0.05, end=0.3, cut=None):
	"""
	Some seconds out of a recording as they are: what somebody sang or played. `shift`: so many half tones higher (faster) or lower (slower).
	`cut`: nothing under so many Hz (a room's rumble, a breath on the microphone)
	"""
	sound = take(number)
	first = steps(at) if at > 0 else 0
	part = sound[first:first + steps(seconds)] if seconds else sound[first:]
	assert len(part) > 100, f'recording {number} is over before {at} s'
	part = resampled(part, 2 ** (shift / 12))
	if cut:
		part = through(part, highs(cut, 2))
	return eased(part / steady(part) * 0.1, start, end)


# ---- notes

@lru_cache(maxsize=1)
def table():
	with open(os.path.join(HERE, 'notes.json')) as file:
		return json.load(file)


def note(player, pitch, seconds, soft=True, attack=0.12, release=0.5, dark=None, dice=None, again=None):
	"""
	One note of an instrument, about as loud whatever it is. `soft`: how it was played, where there are both. `dark`: what is over so many Hz
	is turned down. `again`: seconds after which it is bowed anew (none: as long as the recording lasts)
	"""
	pitch = midi(pitch)
	kept = [one for one in table()[player] if one.get('soft', soft) == soft] or table()[player]
	near = sorted(kept, key=lambda one: abs(one['pitch'] - pitch))
	best = [one for one in near if abs(one['pitch'] - pitch) < abs(near[0]['pitch'] - pitch) + 0.6]
	chosen = best[int(dice.integers(len(best)))] if dice is not None and len(best) > 1 else best[0]
	rate = 2 ** ((pitch - chosen['pitch']) / 12)
	whole = begun(take(chosen['id']))
	# (of a short note no more is turned than is heard of it)
	need = steps((seconds + release) * rate + 0.2)
	sound = resampled(whole[:need].astype(float), rate) / _level(chosen['id']) * 0.1
	if chosen.get('rings'):
		# struck or plucked: it dies by itself
		body = sound[:steps(seconds + release)]
		body = eased(body.copy(), 0.001, min(release, len(body) / RATE * 0.8))
	else:
		body = _held(sound, seconds + release, again)
		body = eased(body, attack, min(release, len(body) / RATE * 0.6))
	return through(body, lows(dark, 1.0)) if dark else body


@lru_cache(maxsize=2000)
def _level(number):
	return steady(recording(number).astype(float))


def _held(sound, seconds, again):
	"""As long as asked: where the recording ends sooner, another bow comes in under the last one"""
	level = np.sqrt(np.convolve(np.mean(sound ** 2, axis=1), np.ones(steps(0.15)) / steps(0.15), 'same'))
	good = np.nonzero(level > level.max() * 0.35)[0]
	last = good[-1] if len(good) else len(sound)
	whole = steps(seconds)
	longest = min(last, steps(again)) if again else last
	if whole <= longest:
		return sound[:whole].copy()
	over = min(steps(0.7), longest // 3)
	out = np.zeros((whole + longest, 2))
	up = np.sin(np.linspace(0, np.pi / 2, over))[:, None]
	at = 0
	first = True
	while at < whole:
		part = sound[:longest].copy()
		if not first:
			part[:over] *= up
		part[-over:] *= up[::-1]
		out[at:at + longest] += part
		at += longest - over
		first = False
	return out[:whole]


def struck(number, at=0.0, seconds=3.0, shift=0.0, fade=0.5, cut=30):
	"""A blow out of a recording, landing at once"""
	sound = take(number)
	first = steps(at) if at > 0 else 0
	part = begun(sound[first:first + steps(seconds + 0.3)], 0.12)[:steps(seconds)]
	part = through(resampled(part, 2 ** (shift / 12)), highs(cut, 2))
	return eased(part / (np.abs(part).max() + 1e-9) * 0.5, 0.001, len(part) / RATE * fade)


# ---- the hall

@lru_cache(maxsize=8)
def hall(seconds=3.6, bright=3800, key=1):
	"""The answer of a large room of stone: nothing for a moment, then more and more echoes, the high ones gone first"""
	dice = np.random.default_rng(key)
	size = steps(seconds * 1.25)
	at = np.arange(size) / RATE
	out = np.zeros((size, 2))
	for side in (0, 1):
		for low, high, lasts in ((30, 250, 1.05), (250, 1000, 1.0), (1000, bright, 0.72), (bright, 12000, 0.36)):
			hiss = through(dice.standard_normal(size), both(highs(low, 2), lows(high, 2)))
			out[:, side] += hiss * 10 ** (-3 * at / (seconds * lasts)) * (0.55 if low == bright else 1)
	out *= np.minimum(1, at / 0.045)[:, None]
	late = np.zeros((steps(0.028), 2))
	out = np.concatenate([late, out])
	return out / np.sqrt(np.sum(out ** 2, axis=0).mean())


def _folded(sound, answer):
	size = 1 << int(np.ceil(np.log2(len(sound) + len(answer))))
	return np.fft.irfft(np.fft.rfft(sound, size, axis=0) * np.fft.rfft(answer, size, axis=0), size, axis=0)[:len(sound) + len(answer)]


def sided(sound, side, wide=1.0):
	"""Moved to the left (-1) or the right (1), and narrower where asked"""
	if sound.ndim == 1:
		sound = np.stack([sound, sound], axis=1)
	middle = sound.mean(axis=1, keepdims=True)
	sound = middle + (sound - middle) * wide
	angle = (np.clip(side, -1, 1) + 1) * np.pi / 4
	return sound * np.array([np.cos(angle), np.sin(angle)]) * np.sqrt(2)


class Score:
	"""
	A piece of so many seconds. `lay` puts a sound into it: how loud (`gain`, 1 is a player close by), where (`side`), and how much of it is
	the hall's (`far`: 0 none, 1 more hall than player). `line` plays a tune
	"""

	def __init__(self, seconds, dice, beat=1.0, room=3.6, bright=3800):
		self.seconds = seconds
		self.dice = dice
		self.beat = beat
		self.room = (room, bright)
		self.near = np.zeros((steps(seconds), 2))
		self.away = np.zeros((steps(seconds), 2))

	def lay(self, sound, at, gain=1.0, side=0.0, far=0.4, wide=0.8):
		start = steps(at) if at > 0 else 0
		if start >= len(self.near):
			return self
		sound = sided(sound, side, wide)[:len(self.near) - start] * gain
		self.near[start:start + len(sound)] += sound * (1 - 0.65 * far)
		self.away[start:start + len(sound)] += sound * far * 0.9
		return self

	def play(self, player, pitch, at, seconds, gain=1.0, side=0.0, far=0.4, **how):
		"""One note, nobody quite on time"""
		late = float(self.dice.normal(0, 0.012))
		return self.lay(note(player, pitch, seconds, dice=self.dice, **how), max(0, at + late), gain * float(1 + self.dice.normal(0, 0.05)), side, far)

	def chord(self, player, pitches, at, seconds, gain=1.0, far=0.45, spread=0.5, stagger=0.0, **how):
		"""Several at once, from the left to the right as they are high, one after the other by `stagger` seconds"""
		count = len(pitches)
		for i, pitch in enumerate(pitches):
			side = spread * (2 * i / (count - 1) - 1) if count > 1 else 0
			self.play(player, pitch, at + i * stagger, seconds - i * stagger, gain / count ** 0.5, side, far, **how)
		return self

	def line(self, player, tune, at, gain=1.0, side=0.0, far=0.4, move=0, tie=0.16, swell=0.18, **how):
		"""
		A tune: (note, beats), None for a rest. Each note runs `tie` seconds into the next, and is a little louder towards the middle of the
		line. Gives the second at which it is over
		"""
		total = sum(beats for _, beats in tune)
		gone = 0.0
		first = True
		for pitch, beats in tune:
			if pitch is None:
				first = True
			else:
				bow = np.sin(np.pi * (gone + beats / 2) / total)
				given = {'attack': 0.22 if first else 0.09, 'release': 0.35, **how}
				self.play(player, midi(pitch) + move, at + gone * self.beat, beats * self.beat + tie - 0.1, gain * (1 - swell + 2 * swell * bow), side, far, **given)
				first = False
			gone += beats
		return at + total * self.beat

	def done(self):
		"""The players and the hall together. What rings on when the piece is over is faded, so that it ends in nothing"""
		tail = _folded(self.away, hall(*self.room))[:len(self.near)]
		return self.near + tail


# ---- what the demons make of it

def rotten(sound, down=5.0, dice=None, drift=0.35, dull=2600):
	"""
	The same music gone bad: slower and lower by `down` half tones, never quite in tune (`drift` half tones up and down), a second one of
	itself beside it that has drifted elsewhere, and dull
	"""
	dice = dice or np.random.default_rng(7)
	out = None
	for turn, gain in ((0, 0.75), (1, 0.55)):
		seconds = len(sound) / RATE * 2 ** ((down + 1) / 12)
		knots = np.arange(0, seconds + 6, 2.3)
		off = np.interp(np.arange(steps(seconds)) / RATE, knots, dice.normal(0, drift, len(knots)) - turn * 0.3)
		at = np.cumsum(2 ** ((off - down) / 12))
		at = at[at < len(sound) - 2]
		one = np.stack([np.interp(at, np.arange(len(sound)), sound[:, side]) for side in (0, 1)], axis=1)
		one = through(one, lows(dull, 1.2))
		if out is None:
			out = one * gain
		else:
			size = min(len(out), len(one))
			out = out[:size] + one[:size, ::-1] * gain
	return out
