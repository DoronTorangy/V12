"""
Writes `notes.json`: which recording is which note of which instrument, by its own pitch.

  <python> measure.py

`PLAYERS` says which numbers belong to whom, and how they were played. A recording whose pitch cannot be told for sure is left out, and said
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
sys.path.insert(0, HERE)

from orchestra import RAW, RATE, recording, steady, steps
from pitch import held

# (player, first number, last number, played softly, dies by itself, lowest and highest Hz it can be)
PLAYERS = [
	('cello', 372814, 372827, True, False, 50, 900),
	('cello', 372828, 372840, False, False, 50, 900),
	('cello-short', 372762, 372774, True, False, 50, 900),
	('cello-short', 372775, 372787, False, False, 50, 900),
	('cello-shake', 372841, 372852, True, False, 50, 900),
	('cello-shake', 372853, 372865, False, False, 50, 900),
	('viola', 374439, 374451, True, False, 100, 1500),
	('viola', 374452, 374464, False, False, 100, 1500),
	('violin', 374577, 374587, True, False, 150, 2600),
	('violin', 374588, 374598, False, False, 150, 2600),
	('bass', 373100, 373113, True, False, 28, 300),
	('bass', 373114, 373127, False, False, 28, 300),
	('fiddle', 373748, 373762, True, False, 150, 2600),
	('horn', 373241, 373251, True, False, 40, 900),
	('horn', 373252, 373260, False, False, 40, 900),
	('mute-horn', 373170, 373178, True, False, 40, 900),
	('bassoon', 372689, 372709, True, False, 40, 900),
	('clarinet', 372924, 372931, True, False, 100, 1800),
	('clarinet', 372932, 372942, False, False, 100, 1800),
	('harp', 373554, 373576, True, True, 28, 2600),
	('tuba', 374249, 374257, True, False, 28, 500),
	('flute', 373270, 373288, True, False, 200, 2600),
	('organ', 373708, 373737, True, False, 28, 2600),
	('timpani', 373917, 373936, True, True, 50, 260),
	('roll', 373937, 373946, True, False, 50, 260),
	('erhu', 467476, 467484, True, False, 200, 1600)
]


def main():
	out = {}
	for player, first, last, soft, rings, low, high in PLAYERS:
		for number in range(first, last + 1):
			if not os.path.exists(os.path.join(RAW, f'{number}.mp3')):
				continue
			sound = recording(str(number))
			mono = sound.mean(axis=1)
			pitch, sure = held(mono[:steps(6)], RATE, low=low, high=high, window=max(0.05, 2.5 / low), hop=0.08)
			# (the sampled notes are in tune: one that seems not to be was not understood)
			if pitch is None or sure < 0.4 or (player != 'erhu' and abs(pitch - round(pitch)) > 0.2):
				print('left out', player, number, pitch, round(sure, 2))
				continue
			level = np.abs(sound).max(axis=1)
			lasts = np.nonzero(level > level.max() * 0.1)[0]
			quiet = 20 * np.log10(np.sqrt(np.mean(mono[-steps(0.1):] ** 2)) / steady(mono) + 1e-9)
			one = {'id': str(number), 'pitch': round(pitch, 2), 'soft': soft, 'seconds': round((lasts[-1] - lasts[0]) / RATE, 1), 'under': round(float(quiet))}
			if rings:
				one['rings'] = True
			out.setdefault(player, []).append(one)
	for player, notes in out.items():
		notes.sort(key=lambda one: one['pitch'])
		print(player, ' '.join(f"{one['pitch']:.2f}{'' if one['soft'] else 'f'}({one['seconds']}s)" for one in notes))
	with open(os.path.join(HERE, 'notes.json'), 'w') as file:
		file.write('{\n' + ',\n'.join(f'\t{json.dumps(player)}: [\n' + ',\n'.join('\t\t' + json.dumps(one) for one in notes) + '\n\t]' for player, notes in out.items()) + '\n}\n')


if __name__ == '__main__':
	main()
