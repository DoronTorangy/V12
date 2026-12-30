"""
Makes the scenery of the game, one theme, some of it or all:

  blender --background --factory-startup --python apps/oathbone/art/scenery/build.py -- <name… | theme… | all | names>

A theme is a file here whose `THINGS` are its makers, by the names of the files they write (`public/models/harrowfell/<name>.glb`).
Then the lighter levels: `npm run lod -- <files>` (from the root). `names` lists what there is. `sheet.py` shows it.
"""
import importlib
import os
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

THEMES = ('coast', 'war', 'grass', 'moth', 'kiln', 'menu', 'life', 'far', 'sea', 'dyke', 'war_dead', 'graves', 'herd', 'farms', 'strays', 'white_street', 'gallowmere', 'lantern_harbor', 'dead_land', 'last_door', 'cold_halls', 'kinfall', 'bone_fortress', 'prologue', 'uncharted')


def themes():
	found = [name for name in THEMES if os.path.exists(os.path.join(HERE, name + '.py'))]
	made = {}
	for name in found:
		try:
			made[name] = importlib.import_module(name).THINGS
		except Exception as error:
			# (somebody is in the middle of writing it: the other themes go on)
			print(f'SCENERY theme {name} left out: {error!r}', flush=True)
	return made


def make(wanted):
	"""Makes them in the order they are asked for, each on its own: what fails is said, and the rest goes on. How many failed"""
	found = themes()
	makers = {name: maker for things in found.values() for name, maker in things.items()}
	order = []
	for each in wanted:
		order += list(makers) if each == 'all' else list(found[each]) if each in found else [each]
	failed = 0
	for name in dict.fromkeys(order):
		try:
			makers[name](name).finish()
		except Exception:
			failed += 1
			print(f'SCENERY {name} FAILED\n{traceback.format_exc()}', flush=True)
	return failed


if __name__ == '__main__':
	named = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
	if 'names' in named:
		for theme, things in themes().items():
			print(theme + ':', ' '.join(things))
	else:
		known = {'all', *(known_themes := themes()), *(name for things in known_themes.values() for name in things)}
		unknown = [name for name in named if name not in known]
		if unknown:
			raise SystemExit(f'There is no {", ".join(unknown)}')
		sys.exit(1 if make(named) else 0)
