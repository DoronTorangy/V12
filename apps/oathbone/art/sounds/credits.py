"""
The recordings in the sounds, and whose they are: the table under "Sounds" in `public/CREDITS.md`, made anew by every build (`build.py`),
so that it says what is truly in the files. Which recordings are in which sound, and which seconds of them, is kept in `raw/used.json`.

  <python> credits.py          writes the table again, and says which files in `raw/` nothing uses any more
"""
import json
import os

import raw

HERE = os.path.dirname(os.path.abspath(__file__))
USED = os.path.join(raw.FOLDER, 'used.json')
CREDITS = os.path.join(HERE, '..', '..', 'public', 'CREDITS.md')
HEAD = '## Sounds'
LICENCES = {
	'CC0': '[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)',
	'BY 4.0': '[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)',
	'BY 3.0': '[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)',
}
SAID = """
Cut, layered and levelled by `art/sounds` from the recordings below of [Freesound](https://freesound.org) and of two CC0 packs from
[itch.io](https://itch.io); this table is made by `art/sounds/credits.py` from the recipes. Here and there a low thump under a blow was
made by code.
"""


def keep(measures, book):
	"""After a build: what went into the sounds that were made, beside what is known of the others"""
	used = {}
	if os.path.exists(USED):
		with open(USED) as file:
			used = json.load(file)
	for name in {one['name'] for one in measures}:
		used[name] = {}
		for one in measures:
			if one['name'] == name:
				for number, parts in one['recordings'].items():
					used[name].setdefault(number, []).extend(list(part) for part in parts)
		used[name] = {number: joined(used[name][number]) for number in sorted(used[name], key=int)}
	used = {name: used[name] for name in sorted(used) if name in book and used[name]}
	with open(USED, 'w') as file:
		lines = [f'\t{json.dumps(name)}: {json.dumps(numbers)}' for name, numbers in used.items()]
		file.write('{\n' + ',\n'.join(lines) + '\n}')
		file.write('\n')
	write(used)


def joined(parts):
	"""Stretches that lie over each other as one"""
	out = []
	for start, end in sorted(parts):
		if out and start <= out[-1][1]:
			out[-1][1] = max(out[-1][1], end)
		else:
			out.append([start, end])
	return out


def table(used):
	known = raw.recordings()
	sounds = {}
	for name, numbers in used.items():
		for number in numbers:
			sounds.setdefault(number, []).append(f'`{name}`')
	rows = [('Recording', 'By', 'Licence', 'In')]
	for number in sorted(sounds, key=int):
		one = known[number]
		title = one['title'].replace('|', '/').replace('[', '(').replace(']', ')')
		author = one['author'].replace('_', '\\_')
		rows.append((f'[{title}]({one["link"]})', author, LICENCES[one['licence']], ', '.join(sorted(sounds[number]))))
	lines = [f'| {" | ".join(row)} |' for row in rows]
	lines.insert(1, '| --- | --- | --- | --- |')
	return '\n'.join(lines)


def write(used):
	"""The part of the credits that is the sounds', in the place of the one there was"""
	with open(CREDITS) as file:
		text = file.read()
	before, _, rest = text.partition(HEAD + '\n')
	_, mark, after = rest.partition('\n## ')
	with open(CREDITS, 'w') as file:
		file.write(before.rstrip('\n') + f'\n\n{HEAD}\n{SAID}\n{table(used)}\n' + mark + after)


if __name__ == '__main__':
	with open(USED) as opened:
		now = json.load(opened)
	write(now)
	needed = {number for numbers in now.values() for number in numbers}
	there = {file[:-4] for file in os.listdir(raw.FOLDER) if file.endswith('.mp3')}
	print('not used any more:', ' '.join(sorted(there - needed)) or 'none')
	print('not known:', ' '.join(sorted(needed - set(raw.recordings()))) or 'none')
