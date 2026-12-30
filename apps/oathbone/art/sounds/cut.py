"""
Cuts the recordings in `raw/` down to what the sounds use of them (`raw/used.json`), a little to either side, without encoding anything
anew: whole frames of the mp3 are kept or left out, and `raw/recordings.json` says which (`kept`: the first of each run and how many, at
how many samples a second, and how many of those the encoder put before the sound). `raw.py` lays them back at the seconds they had.

  <python> cut.py <folder with the whole recordings, <number>.mp3>
"""
import json
import math
import os
import sys

import raw
from credits import joined, USED

RATES = (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320)
HERTZ = (44100, 48000, 32000)
# (an mp3 frame may take from the ones before it: the first of a run may be broken, and must not be one that is used)
ASIDE = 0.3
# shorter than this, a recording stays whole
SHORT = 3.0


def frames(data):
	"""Where each frame of an mp3 (MPEG 1, layer 3) begins and ends"""
	at = 0
	if data[:3] == b'ID3':
		at = 10 + (data[6] << 21 | data[7] << 14 | data[8] << 7 | data[9])
	found = []
	while at + 4 <= len(data):
		if data[at] != 0xFF or data[at + 1] & 0xFE != 0xFA:
			at += 1
			continue
		size = 144000 * RATES[data[at + 2] >> 4] // HERTZ[data[at + 2] >> 2 & 3] + (data[at + 2] >> 1 & 1)
		found.append((at, at + size))
		at += size
	return found


def cut(path, out, parts):
	"""The frames round `parts` (seconds) of one recording. Gives what `raw.py` must know of it, or None where it stays whole"""
	with open(path, 'rb') as file:
		data = file.read()
	found = frames(data)
	hertz = HERTZ[data[found[0][0] + 2] >> 2 & 3]
	second = hertz / raw.FRAME
	first = data[found[0][0]:found[0][1]]
	tagged = b'Xing' in first or b'Info' in first
	if tagged:
		found = found[1:]
	wanted = joined([[start - ASIDE, end + ASIDE] for start, end in parts])
	if len(found) / second < SHORT or sum(end - start for start, end in wanted) > 0.92 * len(found) / second:
		with open(out, 'wb') as file:
			file.write(data)
		return None
	skip = 1105 if tagged else 0
	kept = []
	with open(out, 'wb') as file:
		for start, end in wanted:
			one = max(0, int(start * second + skip / raw.FRAME))
			last = min(len(found), math.ceil(end * second + skip / raw.FRAME))
			if last > one:
				kept.append([one, last - one])
				file.write(b''.join(data[a:b] for a, b in found[one:last]))
	return {'frames': kept, 'hertz': hertz, 'skip': skip}


def main(whole):
	with open(USED) as file:
		used = json.load(file)
	known = raw.recordings()
	parts = {}
	for numbers in used.values():
		for number, stretches in numbers.items():
			parts.setdefault(number, []).extend(stretches)
	for number in sorted(parts, key=int):
		known[number].pop('kept', None)
		done = cut(os.path.join(whole, f'{number}.mp3'), os.path.join(raw.FOLDER, f'{number}.mp3'), parts[number])
		if done:
			known[number]['kept'] = done
	with open(os.path.join(raw.FOLDER, 'recordings.json'), 'w') as file:
		lines = [f'\t{json.dumps(number)}: {json.dumps(known[number], ensure_ascii=False)}' for number in sorted(known, key=int) if number in parts]
		file.write('{\n' + ',\n'.join(lines) + '\n}\n')
	size = sum(os.path.getsize(os.path.join(raw.FOLDER, f'{number}.mp3')) for number in parts)
	print(f'{len(parts)} recordings, {size / 1e6:.1f} MB')


if __name__ == '__main__':
	main(sys.argv[1])
