"""
What was recorded: the files in `raw/`, fetched from https://freesound.org or taken out of packs from https://itch.io, and how a recipe takes
stretches out of them.

`raw/recordings.json` says of each whose it is, what it is called and under which licence. A recipe names a recording by its number there;
which recordings went into which sound, and which seconds of them, is kept in `raw/used.json` as the sounds are built, and the table in
`public/CREDITS.md` is made from the two (`credits.py`): nobody writes it by hand. Of a long recording only what is used lies here, at the
seconds it had in the whole of it (`kept`, `cut.py`): for another stretch, fetch the whole again and cut anew.

The recordings themselves are not in the repository, only what is known of them. To build a sound again, fetch those that are missing first
(from where each `file` says, some 40 MB when all are):

  <python with numpy> raw.py [number…]
"""
import json
import os
import subprocess
import sys
import time
import zipfile
from functools import lru_cache

import numpy as np

from synth import RATE, eased, highs, length, steps, through

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDER = os.path.join(HERE, 'raw')
FFMPEG = os.environ.get('FFMPEG', '/opt/homebrew/bin/ffmpeg')

# an mp3 is made of frames of so many samples
FRAME = 1152

# what the sound being made has taken: of each recording, from which second to which (`build.py` empties it before each)
taken: dict[str, list[tuple[float, float]]] = {}


@lru_cache(maxsize=1)
def recordings():
	with open(os.path.join(FOLDER, 'recordings.json')) as file:
		return json.load(file)


@lru_cache(maxsize=12)
def _whole(name):
	"""A recording in two columns; silence where it was cut away"""
	path = os.path.join(FOLDER, f'{name}.mp3')
	cut = recordings().get(name, {}).get('kept')
	if not cut:
		return samples(['-i', path])
	heard = samples(['-i', path], cut['hertz'])
	whole = np.zeros((max(first + count for first, count in cut['frames']) * FRAME, 2), '<f4')
	at = 0
	for first, count in cut['frames']:
		part = heard[at:at + count * FRAME]
		whole[first * FRAME:first * FRAME + len(part)] = part
		at += count * FRAME
	# (what the encoder put before the sound: a player takes it off a whole file by itself)
	whole = whole[cut['skip']:]
	if cut['hertz'] == RATE:
		return whole
	return samples(['-f', 'f32le', '-ac', '2', '-ar', str(cut['hertz']), '-i', '-'], RATE, whole.tobytes())


def samples(source, rate=RATE, given=None):
	command = [FFMPEG, '-hide_banner', '-loglevel', 'error', *source, '-f', 'f32le', '-ac', '2', '-ar', str(rate), '-']
	heard = subprocess.run(command, input=given, capture_output=True, check=True)
	return np.frombuffer(heard.stdout, '<f4').reshape(-1, 2)


def one_column(sound):
	"""Both ears as one; where they would cancel each other out, the louder of them"""
	left, right = sound[:, 0], sound[:, 1]
	together = (left + right) / 2
	if np.sum(together ** 2) > 0.3 * max(np.sum(left ** 2), np.sum(right ** 2)):
		return together
	return left if np.sum(left ** 2) > np.sum(right ** 2) else right


def stretch(name, at, seconds, wide=False):
	"""So many seconds of a recording from `at` on, its loudest at 1. `wide`: in two columns"""
	name = str(name)
	taken.setdefault(name, []).append((round(max(at, 0), 3), round(max(at, 0) + seconds, 3)))
	whole = _whole(name)
	start = steps(at) if at > 0 else 0
	part = whole[start:start + steps(seconds)].astype(float)
	assert len(part) > 0, f'recording {name} is over before {at} s'
	sound = part if wide else one_column(part)
	sound = through(sound, highs(28, 2))
	return sound / (np.abs(sound).max() + 1e-9)


def hit(name, at, seconds, fade=0.4, pitch=1.0, share=0.12):
	"""
	A blow out of a recording: it is somewhere in the 0.2 s after `at`, and is cut so that it lands at once (where it first comes to `share`
	of its height). The last `fade` of it (a share) dies away. `pitch`: 0.5 is an octave down, and twice as long
	"""
	heard = stretch(name, at, seconds + 0.2)
	level = np.abs(through(heard, highs(90, 1)))
	near = level[:steps(0.2)]
	start = max(0, int(np.argmax(near > near.max() * share)) - steps(0.0015))
	sound = pitched(heard[start:start + steps(seconds)], pitch)
	sound = sound / (np.abs(sound).max() + 1e-9)
	return eased(sound, 0.0008, length(sound) * fade)


def swept(name, at, seconds, pitch=1.0, start=0.02, end=0.08):
	"""A stretch with no blow in it (air, a breath, a creak): in and out softly"""
	sound = pitched(stretch(name, at, seconds), pitch)
	sound = sound / (np.abs(sound).max() + 1e-9)
	return eased(sound, start, end)


def pitched(sound, rate):
	"""Played faster (over 1) or slower, higher or lower with it"""
	if abs(rate - 1) < 1e-6:
		return sound
	size = max(2, int(round(len(sound) / rate)))
	# (as many of its frequencies as there is room for, and the wave made again from them)
	return np.fft.irfft(np.fft.rfft(sound, axis=0)[:size // 2 + 1], size, axis=0) / rate


def quieted(sound, under=-45, less=0.12):
	"""What lies between the blows (a room, a wind, a recorder's hiss) turned down: all that stays `under` so many dB beside the loudest"""
	level = np.abs(sound) if sound.ndim == 1 else np.abs(sound).max(axis=1)
	window = steps(0.012)
	near = np.sqrt(np.convolve(level ** 2, np.ones(window) / window, 'same'))
	open_ = np.clip((20 * np.log10(near + 1e-9) - under) / 8 + 1, 0, 1)
	gain = less + (1 - less) * open_
	gain = np.convolve(gain, np.ones(window * 2) / (window * 2), 'same')
	return sound * (gain if sound.ndim == 1 else gain[:, None])


def fetch(name, folder=FOLDER):
	"""A recording from Freesound, of which only what is used is kept, or one out of a pack that was downloaded by hand"""
	from cut import frames
	known = recordings()[name]
	if 'member' in known:
		return unpacked(known, os.path.join(folder, f'{name}.mp3'))
	# (of a very long one its beginning was enough: so many bytes, `first`)
	part = ['-r', f'0-{known["first"] - 1}'] if 'first' in known else []
	data = subprocess.run(['curl', '-sSf', '--max-time', '120', *part, known['file']], capture_output=True, check=True).stdout
	cut = known.get('kept')
	if cut:
		found = frames(data)
		# (the first frame says how long the whole is, where there is one: it is no sound)
		found = found[1:] if cut['skip'] else found
		data = b''.join(data[start:end] for first, count in cut['frames'] for start, end in found[first:first + count])
	with open(os.path.join(folder, f'{name}.mp3'), 'wb') as file:
		file.write(data)


def unpacked(known, path):
	"""A file of an itch.io pack: the zip is downloaded from its page (`link`) into the folder the variable `PACKS` names"""
	packs = os.environ.get('PACKS')
	assert packs, f'set PACKS to the folder with {known["pack"]}, from {known["link"]}'
	with zipfile.ZipFile(os.path.join(packs, known['pack'])) as pack:
		wav = pack.read(known['member'])
	command = [FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '2', path]
	subprocess.run(command, input=wav, check=True)


def main(asked):
	missing = [name for name in asked or recordings() if not os.path.exists(os.path.join(FOLDER, f'{name}.mp3'))]
	for name in missing:
		fetch(name)
		print(name, recordings()[name]['title'], flush=True)
		time.sleep(0.5)
	print(f'{len(missing)} fetched')


if __name__ == '__main__':
	main(sys.argv[1:])
