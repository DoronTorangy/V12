"""
Writes `design/music.md`: every moment of the campaign, its piece, how long it is, how loud, and what it is made of.

  <python> table.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

from build import BUILT
from credits import SOURCES
from pieces import CHAPTERS, PIECES

TABLE = os.path.join(HERE, '..', '..', 'design', 'music.md')
SAID = """# The music

Made by `art/music`: `pieces.py` says which piece is for which moment, `themes.py` holds the tunes that come back, `candidates.py`, `early.py`,
`late.py` and `hill.py` how each piece is played. This table is written by `art/music/table.py`. What plays when in the game is `src/look/score.ts`.
To hear it: http://localhost:3527/art/music/listen.html

Every piece can go round: it comes out of silence and goes back into it. The calm is at -20 LUFS, a battle at -17.

**What comes back.** Ashka's loss (`LOSS`: it sinks, tries once more, and stays standing on the step before the last; in `last-calm` it finds
its last note). The Door (`DOOR`: an open fifth that closes by half a tone; in `test-door` it opens for a few seconds, in `last-dawn` it stays
open). Skarneth (`SKARNETH`: Ashka's tune with every step turned the other way). Each people has a tune and a key: Brinehold `TIDE` in D,
Coldforge `COALS` in C, Windhollow `GRASS` in G, Mothveil `MOTHS` in B.

**Silence is one of the pieces.** After the battle in chapter 3 nothing plays until the first hand moves. In chapter 11 the walk has almost
nothing for 26 seconds, then one voice.
"""


def main():
	with open(BUILT) as file:
		built = json.load(file)['pieces']
	with open(SOURCES) as file:
		sources = json.load(file)
	out = [SAID]
	for key, (title, about) in CHAPTERS.items():
		out.append(f'\n## {title}\n\n{about}\n\n| Piece | For | Length | From |\n| --- | --- | --- | --- |\n')
		for name, piece in PIECES.items():
			one = built.get(name)
			if piece['chapter'] != key or not one:
				continue
			whose = {}
			for number in one['from']:
				whose.setdefault(sources[number]['author'], []).append(number)
			made = ', '.join(f"{author} ({len(numbers)})" for author, numbers in sorted(whose.items(), key=lambda pair: -len(pair[1])))
			out.append(f"| `{name}` | {piece['for']} | {int(one['seconds'] // 60)}:{int(one['seconds'] % 60):02} | {made} |\n")
	out.append('\nThe numbers in brackets say how many recordings of theirs are in it; which ones, and their licences, is in `art/music/raw/sources.json` and `public/CREDITS.md`.\n')
	with open(TABLE, 'w') as file:
		file.write(''.join(out))
	print(TABLE)


if __name__ == '__main__':
	main()
