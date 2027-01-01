"""
The painted pictures of The Red Centuries: the 40 items, the vows, what the heroes do that the campaign has no picture of, and what is on them
(`public/images/centuries/{items,abilities,buffs}/<id>.webp`, 256 dots a side). Made as the folk's are, by the same brush (`packages/folk/art/icons`).

  blender --background --factory-startup --python apps/oathbone/art/centuries/make.py -- [rustblade … | items | abilities | buffs | vows | all] [sheet=<file.png>] [draft]

What each shows is said in `ideas/`; the things that were made for them alone are in `wares.py`. `src/centuries/look/icons.ts` says which picture is whose.
"""
import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OURS = os.path.join(HERE, '..', '..')
FOLK = os.path.join(OURS, '..', '..', 'packages', 'folk', 'art', 'icons')
os.environ.setdefault('FOLK_ICONS', os.path.join(OURS, 'public', 'images', 'centuries'))
sys.dont_write_bytecode = True
sys.path.insert(0, HERE)
sys.path.insert(0, FOLK)
folks = importlib.import_module('make')

import wares  # noqa: E402,F401 (more props)

# (the folk's own pictures are not painted again: only what is said here is known)
folks.IDEAS = []
for file in sorted(os.listdir(os.path.join(HERE, 'ideas'))):
	if file.endswith('.py'):
		said = importlib.util.spec_from_file_location('centuries_' + file[:-3], os.path.join(HERE, 'ideas', file))
		said.loader.exec_module(importlib.util.module_from_spec(said))

if __name__ == '__main__': folks.main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['all'])
