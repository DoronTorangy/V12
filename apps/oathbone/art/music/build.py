"""
Makes the music: `public/sounds/music/<name>.mp3`.

  <python with numpy> build.py [name…]        the pieces of the game
  <python with numpy> build.py --candidates [moment…]   the ways to choose from, for `listen.html` (not in the repository)

Every piece is as loud as its kind: LEVEL for what one hears while playing, more for a fight. How loud it came out, how it ends and begins,
and which recordings are in it is written to `built.json`: from it `credits.py` knows whom to thank.
"""
import json
import os
import subprocess
import sys
import tempfile
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
sys.path.insert(0, HERE)

import numpy as np

import orchestra
from orchestra import FFMPEG, RATE, both, eased, highs, lows, steps, through

OUT = os.path.join(HERE, '..', '..', 'public', 'sounds', 'music')
LISTEN = os.path.join(HERE, 'listen')
BUILT = os.path.join(HERE, 'built.json')
LEVEL = -20.0
FIGHT = -17.0
RATE_OUT = '128k'


def measured(path):
	"""Loudness (LUFS), its range and the true peak, by ffmpeg's own meter (EBU R128)"""
	said = subprocess.run(['nice', FFMPEG, '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
	end = said[said.rindex('Summary:'):]
	number = lambda key: float(end.split(key, 1)[1].split()[0])
	return number('I:'), number('LRA:'), number('Peak:')


def limited(sound, ceiling=0.8):
	"""Turns down for a moment what goes over the ceiling, looking 5 ms ahead"""
	peak = np.abs(sound).max(axis=1)
	need = np.minimum(1, ceiling / np.maximum(peak, 1e-9))
	hop = 64
	count = len(need) // hop + 1
	coarse = np.array([need[i * hop:(i + 1) * hop].min() if i * hop < len(need) else 1 for i in range(count)])
	ahead = 4
	padded = np.pad(coarse, ahead, mode='edge')
	least = np.min([padded[i:i + count] for i in range(2 * ahead + 1)], axis=0)
	out = least.copy()
	back = 1 - np.exp(-hop / (0.18 * RATE))
	for i in range(1, count):
		out[i] = min(least[i], out[i - 1] + (1 - out[i - 1]) * back)
	smooth = np.convolve(np.pad(out, 2, mode='edge'), np.ones(5) / 5, 'valid')
	smooth = np.minimum(smooth, 1)
	return sound * np.interp(np.arange(len(sound)), np.arange(count) * hop + hop / 2, smooth)[:, None]


def written(sound, path):
	with tempfile.NamedTemporaryFile(suffix='.wav') as wave:
		raw = (np.clip(sound, -1, 1) * 32767).astype('<i2').tobytes()
		subprocess.run(['nice', FFMPEG, '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '2', '-i', '-', wave.name], input=raw, check=True)
		subprocess.run(['nice', FFMPEG, '-y', '-loglevel', 'error', '-i', wave.name, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', RATE_OUT, path], check=True)


def tilt(hz):
	"""Less of what small speakers only rattle with, and more of the bows, breath and skin that tell where one is"""
	low = 0.68 + 0.32 / (1 + (75 / np.maximum(hz, 1)) ** 4)
	high = 1 + 0.75 / (1 + (1100 / np.maximum(hz, 1)) ** 2)
	return low * high


def mastered(sound, level, path):
	"""Clean below, not sharp above, begun and ended in nothing, and as loud as asked. Gives what was measured of the file itself"""
	sound = through(sound, both(highs(34, 2), lows(14500, 2), tilt))
	sound = eased(sound, 0.03, min(2.5, len(sound) / RATE / 6))
	sound = sound / (np.sqrt(np.mean(sound ** 2)) + 1e-9) * 0.08
	gain = 1.0
	for _ in range(3):
		written(limited(sound * gain), path)
		loud, spread, peak = measured(path)
		if abs(loud - level) < 0.25:
			break
		gain *= 10 ** ((level - loud) / 20)
	done = limited(sound * gain)
	power = np.abs(np.fft.rfft(done.mean(axis=1))) ** 2
	hz = np.fft.rfftfreq(len(done), 1 / RATE)
	share = lambda low, high: round(float(power[(hz >= low) & (hz < high)].sum() / power.sum()), 2)
	edge = lambda part: round(float(20 * np.log10(np.sqrt(np.mean(part ** 2)) + 1e-6)), 1)
	return {
		'seconds': round(len(sound) / RATE, 1),
		'loudness': loud,
		'range': spread,
		'peak': peak,
		'begins': edge(done[:steps(0.05)]),
		'ends': edge(done[-steps(0.05):]),
		# how much of it lies under 80 Hz, under 250, under 1000, and over
		'where': [share(0, 80), share(80, 250), share(250, 1000), share(1000, 20000)],
		'bytes': os.path.getsize(path)
	}


def make(name, recipe, level, path):
	orchestra.taken.clear()
	sound = recipe(np.random.default_rng(zlib.crc32(name.encode())))
	assert np.isfinite(sound).all(), f'{name}: not a number in it'
	found = mastered(sound, level, path)
	found['about'] = ' '.join((recipe.__doc__ or '').split())
	found['from'] = sorted(orchestra.taken, key=int)
	print(f"{name}: {found['seconds']} s, {found['loudness']} LUFS, range {found['range']}, peak {found['peak']}, edges {found['begins']} / {found['ends']} dB, lies {found['where']}", flush=True)
	return found


def main():
	names = sys.argv[1:]
	built = json.load(open(BUILT)) if os.path.exists(BUILT) else {}
	if names[:1] == ['--candidates']:
		from candidates import FIRST
		os.makedirs(LISTEN, exist_ok=True)
		mine = built.setdefault('candidates', {})
		for moment, ways in FIRST.items():
			for letter, recipe in ways:
				name = f'{moment}-{letter}'
				if names[1:] and moment not in names[1:] and name not in names[1:]:
					continue
				mine[name] = make(name, recipe, FIGHT if 'battle' in moment else LEVEL, os.path.join(LISTEN, f'{name}.mp3'))
				save(built)
		return
	from pieces import CALLS, PIECES
	mine = built.setdefault('pieces', {})
	for name in list(mine):
		if name not in PIECES:
			del mine[name]
	for name, piece in PIECES.items():
		if names and name not in names:
			continue
		mine[name] = make(name, piece['play'], piece.get('level', LEVEL), os.path.join(OUT, '..' if name in CALLS else '', f'{name}.mp3'))
		save(built)
	save(built)
	print(f"{len(mine)} pieces, {sum(one['seconds'] for one in mine.values()) / 60:.1f} minutes, {sum(one['bytes'] for one in mine.values()) / 1e6:.1f} MB")


def save(built):
	with open(BUILT, 'w') as file:
		json.dump(built, file, indent='\t', sort_keys=True)
		file.write('\n')


if __name__ == '__main__':
	main()
