"""
The blows and gestures of the heroes of The Red Centuries (`strikes/`): three blows of an attack that follow on one another, a gesture for each
ability, all of each hero's own. A file of clips alone beside the model, as the clips of films are (`acting.py`), so a model is not made again for
them and the campaign, which does not ask for the file, knows nothing of it:

  blender --background --factory-startup --python packages/folk/art/moves.py -- [tidesworn … | top | jungle | middle | bottom | support | all] [gather]

- `folk/<id>.moves.glb`: `Strike_1`, `Strike_2`, `Strike_3`, `Cast_Q` … `Cast_R` (`Cast_R2`: pressed again), laid on the model by `ModelDef.clipsFile`
- `src/moves.json` (`gather`): how long each is and when it lands. Which ability plays which: the mode's own (`apps/oathbone/src/centuries/look/moves.ts`)

To look at them: `strikes/shown.py`.
"""
import importlib
import json
import os
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import numpy as np

import dress
from acting import OUT, File, people, read

TOLD = os.path.join(HERE, '..', 'src', 'moves.json')
PLACES = ('top', 'jungle', 'middle', 'bottom', 'support')


def heroes():
	"""id → what makes their clips, place by place"""
	found = {}
	for place in PLACES:
		if os.path.exists(os.path.join(HERE, 'strikes', place + '.py')):
			for name, make in importlib.import_module('strikes.' + place).heroes.items(): found[name] = (place, make)
	return found


class Moves(File):
	"""(what leaves a hand in them is made small: `nocked.py`)"""
	def clip(self, clip):
		super().clip(clip)
		if clip.marks: self.moves[-1]['extras']['marks'] = [[what, round(at, 3)] for what, at in clip.marks]
		if clip.mask: self.moves[-1]['extras']['mask'] = clip.mask
		for joint, sizes in clip.sizes.items():
			if joint not in self.names: continue
			said = self.moves[-1]
			times = self.put(np.arange(len(sizes), dtype='<f4') / clip.fps, 'SCALAR', 5126, span=True)
			said['samplers'].append(dict(input=times, output=self.put(np.repeat(np.array(sizes, '<f4')[:, None], 3, 1).round(3), 'VEC3', 5126)))
			said['channels'].append(dict(sampler=len(said['samplers']) - 1, target=dict(node=self.names.index(joint), path='scale')))


def make(name, how, out=OUT):
	dress.STATE['dry'] = True
	model = people()[name][1]()
	who = how(model)
	file = Moves(model.rig)
	for clip in who.made:
		if getattr(clip, 'leaves_as', None): clip.leaves = clip.leaves_as
		clip.bake(who.mover)
		file.clip(clip)
	size = file.write(os.path.join(out, name + '.moves.glb'))
	print('moves', name, len(who.made), 'clips', round(size / 1024), 'KB', flush=True)


def gather():
	told = {}
	for name in heroes():
		path = os.path.join(OUT, name + '.moves.glb')
		if not os.path.exists(path): continue
		file, _ = read(path)
		told[name] = {clip['name']: {'seconds': clip['extras']['seconds'], **({'hit': round(dict(clip['extras']['marks'])['hit'], 3)} if 'marks' in clip['extras'] else {}), **({'mask': clip['extras']['mask']} if 'mask' in clip['extras'] else {})} for clip in file['animations']}
	with open(TOLD, 'w') as out: out.write(json.dumps(told, indent='\t') + '\n')


def main(said):
	failed = []
	for name, (place, how) in heroes().items():
		if not {name, place, 'all'} & set(said): continue
		try: make(name, how)
		except Exception:
			traceback.print_exc()
			failed.append(name)
	if failed: print('NOT MADE', *failed)
	if 'gather' in said: gather()


if __name__ == '__main__': main(sys.argv[sys.argv.index('--') + 1:])
