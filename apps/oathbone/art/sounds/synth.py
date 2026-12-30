"""
The ground everything here stands on: time, noise, filters, envelopes, rooms and loudness, over numpy alone.

A sound is an array of samples from -1 to 1 at `RATE` a second: one column for what is heard from a place in the world, two for music
and ambience. `dice` is a random generator of the take's own, so that a sound comes out the same every time it is made.
"""
import numpy as np

RATE = 44100
TAU = 2 * np.pi


# ---- time

def steps(seconds):
	"""How many samples so many seconds are"""
	return max(1, int(round(seconds * RATE)))


def times(seconds):
	return np.arange(steps(seconds)) / RATE


def length(sound):
	return len(sound) / RATE


def lay(base, sound, at=0.0, gain=1.0):
	"""Adds a sound onto a longer one, `at` seconds in; what would run over the end is left off"""
	start = steps(at) if at > 0 else 0
	if start >= len(base):
		return base
	end = min(len(base), start + len(sound))
	base[start:end] += sound[:end - start] * gain
	return base


def mixed(*layers):
	"""Layers over one another, as long as the longest: each a sound, or (sound, seconds in, gain)"""
	parts = []
	for layer in layers:
		if isinstance(layer, tuple):
			sound, at, gain = (*layer, 1.0)[:3]
		else:
			sound, at, gain = layer, 0.0, 1.0
		parts.append((sound, at, gain))
	total = max(int(round(at * RATE)) + len(sound) for sound, at, _ in parts) if parts else 1
	base = np.zeros((total,) + parts[0][0].shape[1:])
	for sound, at, gain in parts:
		lay(base, sound, at, gain)
	return base


# ---- envelopes

def curve(seconds, points, power=1.0):
	"""A line through (second, height) points; `power` bends every stretch of it"""
	at, height = zip(*points)
	line = np.interp(times(seconds), at, height)
	return line ** power


def fading(seconds, half):
	"""Falls by half every `half` seconds"""
	return 0.5 ** (times(seconds) / half)


def swell(seconds, peak=0.5, sharp=2.0):
	"""Up to its height at `peak` (a share of the whole) and down again, round on both sides"""
	at = times(seconds) / max(seconds, 1e-6)
	rising = np.clip(at / peak, 0, 1)
	falling = np.clip((1 - at) / (1 - peak), 0, 1)
	return (np.sin(np.minimum(rising, falling) * np.pi / 2)) ** sharp


def wander(dice, seconds, every, low=0.0, high=1.0):
	"""A slow random line between two heights, a new one to go to every so many seconds, round at the corners"""
	count = int(seconds / every) + 4
	marks = dice.uniform(low, high, count)
	at = times(seconds) / every
	index = at.astype(int)
	part = at - index
	part = part * part * (3 - 2 * part)
	return marks[index] * (1 - part) + marks[index + 1] * part


def eased(sound, start=0.002, end=0.02):
	"""No click at either end"""
	sound = sound.copy()
	first = min(steps(start), len(sound))
	last = min(steps(end), len(sound))
	up = np.sin(np.linspace(0, np.pi / 2, first)) ** 2
	down = np.cos(np.linspace(0, np.pi / 2, last)) ** 2
	if sound.ndim == 2:
		up = up[:, None]
		down = down[:, None]
	sound[:first] *= up
	sound[len(sound) - last:] *= down
	return sound


# ---- noise and filters

def noise(dice, seconds):
	return dice.standard_normal(steps(seconds)) * 0.33


def lows(cut, steep=2.0):
	"""Keeps what is under `cut` Hz; `steep` 1 is 6 dB an octave, 2 is 12"""
	return lambda hz: 1 / np.sqrt(1 + (hz / cut) ** (2 * steep))


def highs(cut, steep=2.0):
	return lambda hz: 1 / np.sqrt(1 + (cut / np.maximum(hz, 1e-3)) ** (2 * steep))


def band(middle, octaves):
	"""Keeps what is within so many octaves of the middle, round at the sides"""
	return lambda hz: np.exp(-0.5 * (np.log2(np.maximum(hz, 1e-3) / middle) / (octaves / 2)) ** 2)


def bumps(*peaks, floor=0.0):
	"""Several bands at once, each (middle, octaves, height): the body of a thing, or the shape of a mouth"""
	return lambda hz: floor + sum(height * band(middle, octaves)(hz) for middle, octaves, height in peaks)


def both(*curves):
	def gain(hz):
		out = 1.0
		for one in curves:
			out = out * one(hz)
		return out
	return gain


def through(sound, gain):
	"""A sound through a filter: `gain` says how much of each frequency is kept"""
	size = 1 << int(np.ceil(np.log2(len(sound) + 4096)))
	hz = np.fft.rfftfreq(size, 1 / RATE)
	keep = gain(hz)
	if sound.ndim == 2:
		keep = keep[:, None]
	return np.fft.irfft(np.fft.rfft(sound, size, axis=0) * keep, size, axis=0)[:len(sound)]


WINDOW = 1024
HOP = 256


def moving(sound, gain):
	"""A sound through a filter that changes as it goes: `gain(hz, seconds)`, both as grids"""
	size = len(sound)
	padded = np.concatenate([np.zeros(WINDOW), sound, np.zeros(WINDOW * 2)])
	count = (len(padded) - WINDOW) // HOP
	window = np.sqrt(np.hanning(WINDOW + 1)[:-1])
	index = np.arange(WINDOW)[None, :] + HOP * np.arange(count)[:, None]
	frames = np.fft.rfft(padded[index] * window, axis=1)
	hz = np.fft.rfftfreq(WINDOW, 1 / RATE)[None, :]
	seconds = np.maximum((np.arange(count) * HOP - WINDOW / 2) / RATE, 0)[:, None]
	frames = np.fft.irfft(frames * gain(np.maximum(hz, 1.0), seconds), WINDOW, axis=1) * window
	out = np.zeros(len(padded))
	# (the frames overlap four deep: each quarter of them is laid down whole)
	for quarter in range(4):
		part = frames[quarter::4].reshape(-1)
		start = quarter * HOP
		out[start:start + len(part)] += part[:len(out) - start]
	return out[WINDOW:WINDOW + size] / 2


def band_at(middle, octaves):
	"""For `moving`: a band whose middle (a function of the second) moves"""
	return lambda hz, second: np.exp(-0.5 * (np.log2(hz / middle(second)) / (octaves / 2)) ** 2)


# ---- tones

def sung(hz):
	"""A sine whose pitch is a line of Hz, sample by sample"""
	return np.sin(TAU * np.cumsum(hz) / RATE)


def modes(seconds, partials, dice=None, wobble=0.0):
	"""What rings when a thing is struck: each partial (Hz, loudness, seconds to fall by half)"""
	at = times(seconds)
	out = np.zeros(len(at))
	for hz, loud, half in partials:
		if hz > RATE * 0.45:
			continue
		if dice is not None and wobble:
			hz = hz * (1 + dice.normal(0, wobble))
			loud = loud * dice.uniform(0.6, 1.3)
		out += loud * np.sin(TAU * hz * at) * 0.5 ** (at / half)
	return out


def driven(sound, amount):
	"""Pushed until it warms and flattens at the top, as loud as it was at its quietest"""
	return np.tanh(sound * amount) / np.tanh(max(amount, 1e-6))


# ---- rooms

# (seconds to die away low, middle and high; seconds until its first echo; how far apart the ears are)
ROOMS = {
	'near': (0.18, 0.16, 0.1, 0.004),
	'yard': (0.5, 0.42, 0.22, 0.012),
	'hall': (2.4, 2.1, 1.0, 0.022),
	'cave': (3.4, 2.4, 0.8, 0.03),
	'valley': (3.0, 1.9, 0.5, 0.085),
	'sky': (5.5, 4.4, 2.0, 0.04)
}
_rooms = {}


def _answer(room, side):
	"""What a room says to a click: echoes, then a tail whose highs die first"""
	key = (room, side)
	if key in _rooms:
		return _rooms[key]
	low, middle, high, first = ROOMS[room]
	dice = np.random.default_rng([len(room), sum(map(ord, room)), side])
	seconds = low * 1.15 + first
	at = times(seconds)
	tail = np.zeros(len(at))
	for fall, keep in ((low, lows(320, 1.5)), (middle, band(1000, 3.2)), (high, highs(2600, 1.5))):
		tail += through(dice.standard_normal(len(at)), keep) * 10 ** (-3 * at / fall)
	tail *= np.clip((at - first) / (0.01 + first), 0, 1)
	tail /= np.sqrt(np.sum(tail ** 2))
	for _ in range(7):
		echo = steps(first * dice.uniform(1, 4.5))
		tail[min(echo, len(tail) - 1)] += dice.choice([-1, 1]) * dice.uniform(0.08, 0.2)
	_rooms[key] = tail
	return tail


def folded(sound, answer):
	"""One sound through another (convolved), its tail kept"""
	total = len(sound) + len(answer) - 1
	size = 1 << int(np.ceil(np.log2(total)))
	return np.fft.irfft(np.fft.rfft(sound, size) * np.fft.rfft(answer, size), size)[:total]


def in_room(sound, room, wet=0.25, keep=None):
	"""A sound in a room, its tail after it. Two columns stay two, each ear with echoes of its own. `keep`: at most so long"""
	if sound.ndim == 2:
		tails = [folded(sound[:, side], _answer(room, side + 1)) for side in (0, 1)]
		tail = np.stack(tails, axis=1)
	else:
		tail = folded(sound, _answer(room, 0))
	out = tail * wet
	out[:len(sound)] += sound
	if keep is not None:
		out = eased(out[:steps(keep)], 0, min(0.3, keep * 0.4))
	return out


def panned(sound, side):
	"""One column made two: from -1 (left) to 1 (right), as loud wherever it stands"""
	angle = (np.clip(side, -1, 1) + 1) * np.pi / 4
	return np.stack([sound * np.cos(angle), sound * np.sin(angle)], axis=1) * np.sqrt(2)


# ---- how loud

def _ear(hz):
	"""What the ear makes of each frequency, by ITU-R BS.1770: little of the lowest, a little more of the high"""
	shelf = 1 + (10 ** (4 / 20) - 1) / (1 + (1500 / np.maximum(hz, 1e-3)) ** 3)
	return shelf / np.sqrt(1 + (38 / np.maximum(hz, 1e-3)) ** 4)


def loudness(sound, over=0.4):
	"""The loudest stretch (of 0.4 s) of a sound, in LUFS"""
	heard = through(sound if sound.ndim == 2 else sound[:, None], _ear)
	power = np.sum(heard ** 2, axis=1)
	window = steps(over)
	total = np.concatenate([[0], np.cumsum(np.concatenate([power, np.zeros(window)]))])
	mean = (total[window:] - total[:-window]) / window
	return -0.691 + 10 * np.log10(max(mean.max(), 1e-12))


def steady_loudness(sound):
	"""The loudness of a whole piece, in LUFS: its quiet stretches left out, as a meter does"""
	heard = through(sound if sound.ndim == 2 else sound[:, None], _ear)
	window = steps(0.4)
	power = np.sum(heard ** 2, axis=1)
	count = max(1, len(power) // window)
	blocks = np.array([power[i * window:(i + 1) * window].mean() for i in range(count)])
	said = -0.691 + 10 * np.log10(np.maximum(blocks, 1e-12))
	blocks = blocks[said > -70]
	if not len(blocks):
		return -70.0
	floor = -0.691 + 10 * np.log10(blocks.mean()) - 10
	loud = blocks[-0.691 + 10 * np.log10(np.maximum(blocks, 1e-12)) > floor]
	return -0.691 + 10 * np.log10(loud.mean())


def _strength(spectrum, hz, low, high):
	return np.sum(np.abs(spectrum[(hz >= low) & (hz < high)]) ** 2) + 1e-12


def balanced(sound):
	"""
	What a blow or a blast needs to be heard from small speakers too: its weight not over its body, the overtones of that weight made
	heard, and air on top. Only for what is mostly weight; a bell or a horn is as it was made
	"""
	mono = sound if sound.ndim == 1 else sound.mean(axis=1)
	spectrum = np.fft.rfft(mono)
	hz = np.fft.rfftfreq(len(mono), 1 / RATE)
	low = _strength(spectrum, hz, 20, 140)
	body = _strength(spectrum, hz, 180, 2200)
	air = _strength(spectrum, hz, 2800, 10000)
	if low < 0.5 * body:
		return sound
	less = max((1.4 * body / low) ** 0.5, 0.36)
	more = float(np.clip((0.09 * body / air) ** 0.5, 1, 3.2))
	weight = through(sound, lows(140, 2))
	top = through(sound, highs(2600, 1.5))
	peak = np.abs(weight).max() + 1e-9
	bent = weight / peak * 2.4
	overtones = through(np.tanh(bent + 0.35 * bent ** 2) * peak, both(highs(170, 2), lows(1200, 1)))
	return through(sound + weight * (less - 1) + top * (more - 1) + overtones * 0.55 * (1 - less), highs(32, 2))


CEILING = 0.76


def limited(sound, ceiling=CEILING):
	"""Nothing over the ceiling: a peak is turned down a moment before it comes, and let go slowly after"""
	peak = np.abs(sound) if sound.ndim == 1 else np.abs(sound).max(axis=1)
	if peak.max() <= ceiling:
		return sound
	block = 32
	count = int(np.ceil(len(peak) / block))
	padded = np.concatenate([peak, np.zeros(count * block - len(peak))])
	need = np.minimum(1, ceiling / np.maximum(padded.reshape(count, block).max(axis=1), 1e-9))
	# (the lowest of the blocks round each, so that the turn down is done as the peak arrives)
	ahead = np.concatenate([np.ones(3), need, np.ones(3)])
	held = np.min(np.stack([ahead[i:i + count] for i in range(7)]), axis=0)
	let_go = 0.5 ** (block / RATE / 0.05)
	gain = np.empty(count)
	level = 1.0
	for i in range(count):
		level = min(held[i], 1 - (1 - level) * let_go)
		gain[i] = level
	line = np.interp(np.arange(len(peak)), (np.arange(count) + 0.5) * block, gain)
	out = sound * (line if sound.ndim == 1 else line[:, None])
	return np.clip(out, -ceiling, ceiling)


def trimmed(sound, under=-62):
	"""Its end cut off where nothing is heard any more"""
	level = np.abs(sound) if sound.ndim == 1 else np.abs(sound).max(axis=1)
	loud = np.nonzero(level > level.max() * 10 ** (under / 20))[0]
	return sound[:loud[-1] + 1] if len(loud) else sound


def looped(sound, seam=1.5):
	"""A piece whose end runs into its start: its last `seam` seconds are laid under its first"""
	over = steps(seam)
	body = sound[:-over].copy()
	up = np.sin(np.linspace(0, np.pi / 2, over))
	down = np.cos(np.linspace(0, np.pi / 2, over))
	if sound.ndim == 2:
		up = up[:, None]
		down = down[:, None]
	body[:over] = body[:over] * up + sound[-over:] * down
	return body
