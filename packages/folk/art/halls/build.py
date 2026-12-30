"""
Makes the buildings of the folk (`public/models/folk/<id>.glb`, their reliefs in `public/textures/folk`). `kit.py` says how one is made:

  blender --background --factory-startup --python packages/folk/art/halls/build.py -- <id … | race … | all>
"""
import importlib
import os
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..')]
sys.dont_write_bytecode = True

import bpy
import kit

# (a file a race; `nobody` has what belongs to no race)
RACES = ('brinehold', 'coldforge', 'windhollow', 'mothveil', 'dreadmarrow', 'nobody')


def main(wanted):
	known, failed = {}, []
	for race in RACES:
		# (somebody else's race that does not read just now stops only itself)
		if os.path.exists(os.path.join(HERE, race + '.py')):
			try:
				known[race] = importlib.import_module(race).buildings
			except Exception as wrong:
				print('%s.py does not read: %s' % (race, wrong), flush=True)
				if race in wanted:
					raise
	for race, buildings in known.items():
		for name, (make, size) in buildings.items():
			if not {name, race, 'all'} & set(wanted):
				continue
			began = time.time()
			bpy.ops.wm.read_factory_settings(use_empty=True)
			building = kit.Building(name, size)
			try:
				make(building)
				building.write()
			except Exception:
				# (the rest are made all the same)
				failed.append(name)
				traceback.print_exc()
				continue
			print('made in %.0f s' % (time.time() - began), flush=True)
	if failed:
		sys.exit('not made: ' + ', '.join(failed))


if __name__ == '__main__':
	main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['all'])
