"""
The painted pictures of what stands on the field of The Red Centuries (`public/images/icons/centuries/<id>.webp`), as the folk's buildings have theirs
(`packages/folk/art/icons`). Again after a model was made anew:

  blender --background --factory-startup --python apps/oathbone/art/centuries/icons.py -- <id … | all> [sheet=<file.png>]
"""
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.normpath(os.path.join(HERE, '..', '..', 'public'))
ICONS = os.path.normpath(os.path.join(HERE, '..', '..', '..', '..', 'packages', 'folk', 'art', 'icons'))
sys.path[:0] = [ICONS, os.path.join(ICONS, '..'), os.path.join(ICONS, '..', 'halls')]
sys.dont_write_bytecode = True

import make
import portraits
import stage
import textures
import view
from ideas import ICONS as KNOWN, icon
from stage import file, shot

# (the painters look for a model under `models/folk`: ours, under that name)
AS = tempfile.mkdtemp()
for kind in ('models', 'textures'):
	os.makedirs(os.path.join(AS, kind, 'folk'))
	for name in os.listdir(os.path.join(PUBLIC, kind, 'centuries')):
		os.symlink(os.path.join(PUBLIC, kind, 'centuries', name), os.path.join(AS, kind, 'folk', name))
# (the wreck is one of the campaign's boats, with the picture of leaves beside it)
for theirs, name in (('rowboat_broken.glb', 'wreck.glb'), ('greens.webp', 'greens.webp')):
	shutil.copy(os.path.join(PUBLIC, 'models', 'harrowfell', theirs), os.path.join(AS, 'models', 'folk', name))
stage.OUT = portraits.OUT = os.path.join(AS, 'models', 'folk')
view.PUBLIC, view.TRYING = AS, None

# deep, the pale sky, the mist at its foot, the light in it
WARM, COLD, GREY, RED, GREEN = (
	('#0d0804', '#7c5c34', '#4e3c28', '#ffb04a'), ('#04070f', '#45618c', '#34465e', '#7fbaff'), ('#0b0b0b', '#625c50', '#4a4440', '#ffd890'),
	('#0e0304', '#7a2c20', '#4c2420', '#ff6a3a'), ('#040b0a', '#3f6a60', '#3a5650', '#8affe0')
)
# (from how far round, how high one looks, how much of it is seen; and whose light: of the folk's lights the nearest)
SEEN = dict(
	sworn_tower1=(22, 10, .96, WARM, 'neutral'), sworn_tower2=(-26, 10, .96, WARM, 'neutral'), sworn_gate=(24, 12, .95, WARM, 'neutral'), sworn_core=(-16, 10, .95, WARM, 'neutral'),
	forsworn_tower1=(22, 10, .96, COLD, 'brinehold'), forsworn_tower2=(-26, 10, .96, COLD, 'brinehold'), forsworn_gate=(24, 12, .95, COLD, 'brinehold'),
	forsworn_core=(-16, 10, .95, COLD, 'brinehold'), shop=(28, 12, .95, WARM, 'neutral'), last_door_broken=(-24, 8, .95, GREY, 'neutral'), last_door_lit=(18, 6, .95, RED, 'dreadmourn'),
	oathbone=(10, 4, 1.0, WARM, 'neutral'), altar=(-22, 22, .95, GREY, 'neutral'), iron_mast=(20, 6, .98, COLD, 'brinehold'), harbour_lantern=(16, 6, .96, WARM, 'neutral'),
	dusk_lamp=(20, 8, .95, GREEN, 'mothveil'), watch_candle_1=(18, 8, .96, WARM, 'neutral'), watch_candle_2=(18, 8, .96, GREEN, 'brinehold'), burr_trap=(20, 34, .95, GREY, 'neutral'),
	wreck=(28, 30, 1.0, COLD, 'brinehold'), staple_shard=(16, 14, .95, WARM, 'coldforge'), dead_tree=(14, 8, .95, GREY, 'neutral')
)
OWNER = dict(sworn='windhollow', forsworn='brinehold', shop='windhollow')


def painted(name, side, high, much, tone, light):
	people = OWNER.get(name.split('_')[0])

	def paint(c):
		c.depth(tone[0], tone[1], (.62 if side > 0 else .38, .42), .58)
		c.glow((.5, .46), .40, tone[1], .55)
		c.smoke([(.5, .3), (.62, .15), (.46, -.06)], (.03, .13), tone[2], .6, 3)
		c.show(shot(file(name, people=people), 'middle', -much * 1.14, (side, high), light=light, lamps=dict(key_=150, rim_=330, fill_=34)), lift=1.4, air=1.15, edge=.8)
		c.rim(tone[3], .6)
		c.smoke([(-.1, .96), (.5, .92), (1.1, .97)], .07, tone[2], .6, 2)
		c.motes(tone[3], 16, .006, .9, 3)
	icon('centuries', name, 'centuries', colour=.84)(paint)


for name_, seen_ in SEEN.items():
	painted(name_, *seen_)


def main(said):
	options = dict(one.split('=', 1) for one in said if '=' in one)
	wanted = {one for one in said if '=' not in one}
	made = []
	out = os.path.join(PUBLIC, 'images', 'icons', 'centuries')
	os.makedirs(out, exist_ok=True)
	for (kind, name), (_, paint) in KNOWN.items():
		if kind == 'centuries' and wanted & {name, 'all'}:
			made.append(paint())
			textures.write(made[-1], os.path.join(out, name + '.webp'), 86)
			print('ICON', name, flush=True)
	if 'sheet' in options:
		make.sheet(made, options['sheet'])


if __name__ == '__main__':
	main(sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else ['all'])
