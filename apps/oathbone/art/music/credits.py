"""
The recordings in the music, and whose they are: the table under "Music" in `public/CREDITS.md`, made anew from what the last build put into
each piece (`built.json`). What is known of each recording, and when its licence was read on its own page, is in `raw/sources.json`.

  <python> credits.py          writes the table, and says which files in `raw/` nothing uses, and which are in a piece and not known
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw')
SOURCES = os.path.join(RAW, 'sources.json')
BUILT = os.path.join(HERE, 'built.json')
CREDITS = os.path.join(HERE, '..', '..', 'public', 'CREDITS.md')
HEAD = '## Music'
LICENCES = {
	'CC0': '[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)',
	'BY 4.0': '[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)'
}
SAID = """
Composed for this game and played by `art/music` out of the recordings below of [Freesound](https://freesound.org): single notes, voices,
drums, iron. They are cut, tuned, slowed and laid over each other. This table is made by `art/music/credits.py` from the pieces.

The woman's voice in several pieces: vocal sample by Katarina Rose (womb\\_affliction on Freesound), CC BY 4.0, changed: slowed, lowered, cut.
"""


def main():
	with open(BUILT) as file:
		pieces = json.load(file)['pieces']
	with open(SOURCES) as file:
		sources = json.load(file)
	where = {}
	for name, one in pieces.items():
		for number in one['from']:
			where.setdefault(number, set()).add(f'`{name}`')
	missing = sorted(set(where) - set(sources), key=int)
	assert not missing, f'nothing is known of {missing}'
	rows = ['| Recording | By | Licence | In |', '| --- | --- | --- | --- |']
	for number in sorted(where, key=int):
		one = sources[number]
		title = one['title'].replace('|', '/').replace('[', '(').replace(']', ')')
		pieces_ = sorted(where[number])
		among = ', '.join(pieces_) if len(pieces_) <= 6 else f'{len(pieces_)} pieces'
		rows.append(f"| [{title}]({one['link']}) | {one['author'].replace('_', chr(92) + '_')} | {LICENCES[one['licence']]} | {among} |")
	with open(CREDITS) as file:
		text = file.read()
	before, _, rest = text.partition(HEAD + '\n')
	_, mark, after = rest.partition('\n## ')
	with open(CREDITS, 'w') as file:
		file.write(before.rstrip('\n') + f'\n\n{HEAD}\n{SAID}\n' + '\n'.join(rows) + '\n' + mark + after)
	print(len(where), 'recordings in', len(pieces), 'pieces')
	there = {file[:-4] for file in os.listdir(RAW) if file.endswith('.mp3')}
	print('not in any piece:', len(there - set(where)))


if __name__ == '__main__':
	main()
