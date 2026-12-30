"""
Makes every model of the group `wilds` as a GLB, or those named:

  blender --background --factory-startup --python packages/assets/art/build.py -- [pictures] [pine_1 oak_2 ...]

(`pictures` paints the leaves and the bark again first: `paint.py`). Trees and bushes are made with their lighter levels here,
the same tree of fewer pieces; `npm run lod -- <file>...` makes those of the logs and stumps, whose names it says last. Then
`npm run index -w @v12-engine/assets`. In an open Blender: `import build; build.make()`, and `look.stage(...)` lays them out to be seen.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path: sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import ground, paint, trees
from kit import Model

OUT = os.path.join(HERE, '..', 'groups', 'wilds', 'models', 'wilds')
LEVELLED = ('pine', 'fir', 'oak', 'bare', 'bush')

def make(only=()):
	os.makedirs(OUT, exist_ok=True)
	made, others = [], []
	for maker in [*trees.trees(), *ground.wood(), *ground.plants()]:
		Model.level = 0
		model = maker()
		if only and model.name not in only: continue
		counts, size = [model.triangles], model.write(OUT)
		if model.name.startswith(LEVELLED):
			for Model.level in (1, 2):
				lighter = maker()
				counts.append(lighter.triangles); lighter.write(OUT)
			Model.level = 0
		elif model.triangles > 300: others.append(model.name)
		print('WILDS', model.name, *counts, 'triangles', size // 1024, 'KB')
		made.append(model)
	print('LEVELS TO MAKE', *others)
	return made

if __name__ == '__main__':
	named = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
	if 'pictures' in named: paint.paint()
	make([name for name in named if name != 'pictures'])
