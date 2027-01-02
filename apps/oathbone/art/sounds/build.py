"""
Makes the sounds and the music of Oathbone (`public/sounds`), from the functions in the book (`book.py`). Most of them are cut and
layered from recordings (`recorded*.py`, the files in `raw/`); the music and what no recording has are made by numpy:

  /Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13 apps/oathbone/art/sounds/build.py [name or kind …]

(any Python with numpy does; Blender brings one.) With no names, everything. Each is written with ffmpeg as `<name>_<take>.mp3`, or
`<name>.mp3` where there is one; music in `music/`. `sounds.json` says how many takes there are of each, as the client asks. How each
measures is written beside it to the folder of the variable `MEASURES`, when that is set (`judge.py` reads it).
"""
import json
import os
import subprocess
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
# (one process a sound: numpy's own threads would only stand in each other's way)
os.environ.setdefault('OMP_NUM_THREADS', '1')
os.environ.setdefault('VECLIB_MAXIMUM_THREADS', '1')

import numpy as np

import ambiences
import answers
import breaking
import brinehold
import buildings
import credits
import coldforge
import dead
import duel
import effects
import fights
import interface
import kingdoms
import mothveil
import packs
import pieces
import recorded
import ruins
import windhollow
import raw
import story
from book import BOOK
from synth import RATE, balanced, eased, length, limited, loudness, steady_loudness, trimmed

OUT = os.path.join(HERE, '..', '..', 'public', 'sounds')
BEATS = os.path.join(HERE, '..', '..', 'src', 'look', 'breaking.json')
FFMPEG = os.environ.get('FFMPEG', '/opt/homebrew/bin/ffmpeg')
# what `art/music/build.py` makes and is played as a sound: listed with the others, one take of each
PLAYED = {'victory': 1, 'defeat': 1}
# (the client loops an mp3 from this far in to this far from its end, round the silence its encoder leaves)
EDGE = 0.05
QUALITY = {'sound': ['-q:a', '4'], 'ambience': ['-b:a', '128k'], 'music': ['-b:a', '160k']}


def file_of(entry, take):
	if entry.kind == 'music':
		return os.path.join(OUT, 'music', f'{entry.name}.mp3')
	return os.path.join(OUT, f'{entry.name}_{take}.mp3' if entry.takes > 1 else f'{entry.name}.mp3')


def finished(entry, raw):
	"""As loud as the book says, nothing over the ceiling, no click at an end"""
	steady = entry.kind != 'sound' or entry.loop
	sound = raw if entry.loop else trimmed(raw)
	if not steady:
		sound = balanced(sound)
	# (None: as loud as it was made, for the parts of one piece)
	for _ in range(3 if entry.loud is not None else 0):
		heard = steady_loudness(sound) if steady else loudness(sound)
		sound = limited(sound * 10 ** ((entry.loud - heard) / 20))
	sound = limited(sound)
	if not entry.loop:
		return eased(sound, 0.0005, min(0.05, length(sound) * 0.15))
	edge = int(EDGE * RATE)
	return np.concatenate([sound[-edge:], sound, sound[:edge]])


def written(sound, path, kind):
	columns = 1 if sound.ndim == 1 else 2
	samples = (np.clip(sound, -1, 1) * 32767).astype('<i2').tobytes()
	command = [FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', str(columns), '-i', '-', '-map_metadata', '-1']
	subprocess.run([*command, '-c:a', 'libmp3lame', *QUALITY[kind], path], input=samples, check=True)


def make(name, take):
	entry = BOOK[name]
	raw.taken.clear()
	dice = np.random.default_rng(zlib.crc32(f'{name} {take}'.encode()))
	sound = finished(entry, entry.made(dice, take - 1))
	assert np.isfinite(sound).all(), f'{name} is not a number somewhere'
	path = file_of(entry, take)
	written(sound, path, entry.kind)
	peak = np.abs(sound).max()
	measured = {
		'name': name,
		'take': take,
		'kind': entry.kind,
		'columns': 1 if sound.ndim == 1 else 2,
		'steady': entry.kind != 'sound' or entry.loop,
		'path': os.path.normpath(path),
		'seconds': round(length(sound), 2),
		'peak': round(20 * np.log10(peak), 1),
		'lufs': round(steady_loudness(sound) if entry.kind != 'sound' else loudness(sound), 1),
		'asked': entry.loud,
		'crest': round(20 * np.log10(peak / np.sqrt(np.mean(sound ** 2))), 1),
		'recordings': {name: sorted(set(raw.taken[name])) for name in sorted(raw.taken)}
	}
	return measured


def main(asked):
	os.makedirs(os.path.join(OUT, 'music'), exist_ok=True)
	unknown = [one for one in asked if one not in BOOK and one not in QUALITY]
	assert not unknown, f'no such sound: {", ".join(unknown)}'
	chosen = [entry for entry in BOOK.values() if not asked or entry.name in asked or entry.kind in asked]
	jobs = [(entry.name, take) for entry in chosen for take in range(1, entry.takes + 1)]
	with ProcessPoolExecutor(max_workers=2) as pool:
		measures = list(pool.map(make, *zip(*jobs)))
	with open(os.path.join(OUT, 'sounds.json'), 'w') as file:
		takes = {entry.name: entry.takes for entry in BOOK.values() if entry.kind != 'music'} | PLAYED
		json.dump(dict(sorted(takes.items())), file, indent='\t')
		file.write('\n')
	credits.keep(measures, BOOK)
	with open(BEATS, 'w') as file:
		json.dump(breaking.said(), file, indent='\t')
		file.write('\n')
	if os.environ.get('MEASURES'):
		for one in measures:
			with open(os.path.join(os.environ['MEASURES'], f'{one["name"]}_{one["take"]}.json'), 'w') as file:
				json.dump(one, file)
	size = sum(os.path.getsize(one['path']) for one in measures)
	print(f'{len(measures)} files of {len(chosen)} sounds, {size / 1e6:.1f} MB')


if __name__ == '__main__':
	main(sys.argv[1:])
