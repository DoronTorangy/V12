"""
Which note a recording holds: the names in a title are now and then an octave or a half tone off, so each is measured. Gives the pitch as a
midi number with its fraction (69 is an A of 440 Hz), from the steady part of the sound
"""
import numpy as np


def pitch_line(sound, rate, low=30.0, high=1800.0, window=0.09, hop=0.03):
	"""For every `hop` seconds: (second, midi number, how sure from 0 to 1, how loud in dB). YIN, by its own difference function"""
	size = int(window * rate)
	most = int(rate / low)
	least = max(2, int(rate / high))
	frame = size + most
	out = []
	for start in range(0, max(1, len(sound) - frame), int(hop * rate)):
		part = sound[start:start + frame]
		loud = 20 * np.log10(np.sqrt(np.mean(part ** 2)) + 1e-9)
		if loud < -70:
			continue
		# difference of the window to itself, moved by each lag: from the correlation and the energies
		width = 1 << int(np.ceil(np.log2(frame + size)))
		cross = np.fft.irfft(np.fft.rfft(part, width) * np.conj(np.fft.rfft(part[:size], width)), width)[:most]
		total = np.concatenate([[0], np.cumsum(part ** 2)])
		energy = total[size:size + most] - total[:most]
		differs = np.maximum(energy[0] + energy - 2 * cross, 0)
		mean = differs[1:] * np.arange(1, most) / np.maximum(np.cumsum(differs[1:]), 1e-12)
		mean = np.concatenate([[1], mean])
		range_ = mean[least:]
		under = np.nonzero(range_ < 0.15)[0]
		if len(under):
			at = under[0]
			while at + 1 < len(range_) and range_[at + 1] < range_[at]:
				at += 1
		else:
			at = int(np.argmin(range_))
		lag = at + least
		if 0 < lag < most - 1:
			a, b, c = mean[lag - 1], mean[lag], mean[lag + 1]
			bend = a - 2 * b + c
			exact = lag + (0.5 * (a - c) / bend if abs(bend) > 1e-12 else 0)
		else:
			exact = lag
		out.append((start / rate, 69 + 12 * np.log2(rate / exact / 440), 1 - min(1, mean[lag]), loud))
	return np.array(out).reshape(-1, 4)


def held(sound, rate, **how):
	"""The one note of a sound that holds one: its midi number, and how sure"""
	line = pitch_line(sound, rate, **how)
	if not len(line):
		return None, 0
	line = line[line[:, 3] > line[:, 3].max() - 14]
	sure = line[line[:, 2] > 0.7]
	if len(sure) < 3:
		return None, 0
	return float(np.median(sure[:, 1])), float(len(sure) / len(line))
