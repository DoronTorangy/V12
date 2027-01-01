"""
Makes what stands on the field of The Red Centuries (`public/models/centuries/<id>.glb`, their reliefs in `public/textures/centuries`), with the
kit of the folk's halls (`packages/folk/art/halls/kit.py` says how a thing is made):

  B=/Applications/Blender.app/Contents/MacOS/Blender
  $B --background --factory-startup --python apps/oathbone/art/centuries/build.py -- <id … | all>
  $B --background --factory-startup --python apps/oathbone/art/centuries/build.py -- --view <out.png> [views=three,play] <id …>

`HALLS_DRAFT=1` for a quick small picture. Then `npm run lod -- apps/oathbone/public/models/centuries` for the lighter copies.
"""
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(HERE, '..', '..', 'public')
FOLK = os.path.normpath(os.path.join(HERE, '..', '..', '..', '..', 'packages', 'folk', 'art'))
sys.path[:0] = [HERE, os.path.join(FOLK, 'halls'), FOLK]
sys.dont_write_bytecode = True

import bpy
import kit

kit.MODELS = os.path.join(PUBLIC, 'models', 'centuries')
kit.RELIEFS = os.path.join(PUBLIC, 'textures', 'centuries')


def seen(out, wanted):
	import view

	def found(name, kind):
		file = name + ('.glb' if kind == 'models' else '_relief.webp')
		places = (os.path.join(PUBLIC, kind, 'centuries', file), os.path.join(FOLK, '..', 'public', kind, 'folk', file))
		return next((place for place in places if os.path.exists(place)), None)
	view.found = found
	view.main([*wanted, out])


def main(wanted):
	if wanted and wanted[0] == '--view':
		return seen(wanted[1], wanted[2:])
	from props import buildings as props
	from standing import buildings as standing
	for name, (make, size) in {**standing, **props}.items():
		if not {name, 'all'} & set(wanted):
			continue
		began = time.time()
		bpy.ops.wm.read_factory_settings(use_empty=True)
		building = kit.Building(name, size)
		make(building)
		building.write()
		print('made in %.0f s' % (time.time() - began), flush=True)


if __name__ == '__main__':
	main(sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else ['all'])
