"""
Writes `src/look/scenery.json`: what the rules and the map scripts know of the great scenery. Sizes are read from the models; steps, fires, how a thing
falls and where it keeps people off are said here. `scripts/maps/lib/standing.ts` and `src/game/lib/fall.ts` read it.

  python3 apps/oathbone/art/scenery/standing.py
"""
import glob
import json
import os
import struct

from about_ruins import ABOUT
from list import said as words_of

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'models', 'harrowfell'))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'look', 'scenery.json'))

# what a thing's middle step is called
MIDDLE = ('_burning', '_broken')
# (a model's front is -y as it is made and +z on a map; x goes over to -x. Boxes and fires here are said as on a map)
HOUSES = {'farmhouse_1': (7.0, 4.6), 'farmhouse_2': (6.6, 5.2), 'farmhouse_3': None, 'barn_1': None, 'mill_1': None}

# how each comes down, where it is not a house that crumbles
FALLS = {
	'mill_1': 'topple', 'lamp_tower': 'slide', 'gallow_tower_1': 'topple', 'gallow_tower_2': 'topple', 'gallow_hall': 'cave', 'gallow_chapel': 'cave', 'gallow_gate': 'cave',
	'fish_market': 'cave', 'town_bridge': 'cave', 'harbor_palace': 'cave', 'white_hall': 'cave', 'silk_walk': 'cave', 'silk_stairs': 'cave', 'lantern_ship': 'sink',
	'cold_window': 'cave', 'cold_column': 'topple', 'great_furnace': 'cave', 'clay_organ': 'cave', 'cold_gate': 'cave', 'water_stairs': 'cave', 'terrace_wall': 'slide',
	'rib_tower': 'topple', 'bone_wall': 'crumble', 'sea_door': 'cave', 'promise_wall': 'crumble', 'long_bridge': 'cave', 'kin_cliff': 'slide',
}
# boxes nobody walks in, where the whole foot is not one: x, z, wide, deep. An empty list is walked through
BLOCKS = {
	'gallow_wall': [[0, 0, 6, 2.2]], 'gallow_wall_broken': [[2.2, 0, 1.7, 2.2], [-2.3, 0, 1.4, 2.2]], 'gallow_wall_ruin': [],
	'gallow_gate': [[-3.3, 0, 3.4, 3.8], [3.3, 0, 3.4, 3.8]], 'gallow_gate_broken': [[-3.3, 0, 3.4, 3.8], [3.3, 0, 3.4, 3.8]], 'gallow_gate_ruin': [[-3.3, 0, 3.2, 3.4], [3.3, 0, 3.2, 3.4]],
	'town_bridge': [], 'town_bridge_burning': [], 'town_bridge_ruin': [], 'silk_walk': [], 'silk_stairs': [], 'water_stairs': [], 'long_bridge': [],
	'fish_market': [[x, z, 1.2, 1.2] for x in (-5.2, -1.75, 1.75, 5.2) for z in (-3.1, 3.1)], 'terrace_stairs': [], 'cold_gate': [[-3.9, 0, 2.6, 2.4], [3.9, 0, 2.6, 2.4]],
	'cold_wall_broken': [[-2.0, 0, 2, 1.2], [2.4, 0, 1.2, 1.2]], 'cold_wall_ruin': [], 'cold_window_ruin': [[-2.4, 0, 1.4, 1.4], [2.4, 0, 1.4, 1.4]],
	'last_door': [[-4.4, 0, 2.8, 2.8], [4.4, 0, 2.8, 2.8]], 'dead_hedge_1': None, 'bone_stair': [], 'sea_door': None,
}
ROADS = {'town_bridge': 0.5, 'long_bridge': 0.0}
DEAD = {f'{tree}_{k}': f'{tree}_{k}_dead' for tree in ('flat_tree', 'moth_tree', 'wind_pine') for k in (1, 2, 3)}


def about(path):
	"""How large a model is, from what its file says of its points: (least, most), its lighter levels left out"""
	with open(path, 'rb') as file:
		data = file.read(1 << 20)
	gltf = json.loads(data[20 : 20 + struct.unpack('<I', data[12:16])[0]])
	low, high = [1e9] * 3, [-1e9] * 3

	def walk(index, at):
		node = gltf['nodes'][index]
		here = [a + b for a, b in zip(at, node.get('translation', (0, 0, 0)))]
		size = node.get('scale', (1, 1, 1))
		if 'mesh' in node:
			for part in gltf['meshes'][node['mesh']]['primitives']:
				box = gltf['accessors'][part['attributes']['POSITION']]
				for k in range(3):
					low[k] = min(low[k], here[k] + box['min'][k] * size[k])
					high[k] = max(high[k], here[k] + box['max'][k] * size[k])
		for child in node.get('children', ()):
			walk(child, here)

	for root in gltf['scenes'][0]['nodes']:
		walk(root, (0, 0, 0))
	return low, high


def fires_of(wide, deep, high):
	"""Where a house burns: out of its roof in two places, out of a window at its front"""
	return [[round(x * wide, 2), round(y * high, 2), round(z * deep, 2), size] for x, y, z, size in ((-0.2, 0.72, 0.02, 1.0), (0.22, 0.62, -0.12, 0.8), (0.05, 0.3, 0.36, 0.55))]


def main():
	names = sorted(os.path.basename(path)[:-4] for path in glob.glob(os.path.join(MODELS, '*.glb')) if '.lod' not in path)
	out = {}
	for name in names:
		if words_of(name)[0] not in ABOUT and name not in DEAD:
			continue
		ruin = f'{name}_ruin'
		steps = None
		if ruin in names and not name.endswith(MIDDLE):
			middle = next((name + each for each in MIDDLE if name + each in names), name)
			steps = [name, middle, ruin]
		whole = next((name.removesuffix(each) for each in (*MIDDLE, '_ruin') if name.endswith(each)), name)
		if not steps and whole == name and name not in BLOCKS and name not in OWN and name not in DEAD:
			continue
		low, high = about(os.path.join(MODELS, name + '.glb'))
		if whole in OWN and OWN[whole]:
			wide, deep = OWN[whole]
		else:
			wide, deep = 2 * max(high[0], -low[0]) - 0.8, 2 * max(high[2], -low[2]) - 0.8
		said = dict(wide=round(wide, 2), deep=round(deep, 2), high=round(high[1], 2))
		if steps:
			said['steps'] = [f'harrowfell/{each}' for each in steps]
			if name + '_burning' in names:
				said['fires'] = fires_of(wide, deep, high[1])
			if whole in FALLS:
				said['fall'] = FALLS[whole]
		if name in DEAD:
			if DEAD[name] not in names:
				continue
			out[f'harrowfell/{name}'] = dict(**said, dead=f'harrowfell/{DEAD[name]}')
			continue
		boxes = BLOCKS.get(name, BLOCKS.get(whole) if not name.endswith('_ruin') else None)
		if boxes is None:
			# (one climbs over the edge of what is left of a house)
			much = 0.72 if name.endswith('_ruin') else 1.0
			boxes = [[0, 0, round(wide * much, 2), round(deep * much, 2)]]
		said['blocks'] = boxes
		if whole in ROADS:
			said['road'] = ROADS[whole]
		out[f'harrowfell/{name}'] = said
	lines = [f'\t{json.dumps(name)}: {json.dumps(said)}' for name, said in out.items()]
	with open(OUT, 'w') as file:
		file.write('{\n' + ',\n'.join(lines) + '\n}\n')
	print(f'{len(out)} things in {OUT}')


# a thing's foot (wide, deep) where what stands out of it is not to count; None: as its file says
OWN = {
	**HOUSES,
	**{f'harbor_house_{k}': (5.4, 6.4) for k in (1, 2, 3)}, 'fish_market': (11.6, 7.6), 'lamp_tower': (10.0, 10.0), 'harbor_palace': (17.6, 9.0), 'lantern_ship': (16.0, 5.4),
	'gallow_wall': (6.0, 2.2), 'gallow_gate': (9.6, 4.0), 'gallow_tower_1': (6.2, 6.2), 'gallow_tower_2': (5.6, 5.6), 'gallow_hall': (12.6, 6.8), 'gallow_chapel': (6.4, 9.4), 'gallow_house_1': (6.8, 5.0), 'gallow_house_2': (5.8, 4.6),
	'cold_wall': (6.0, 1.2), 'cold_window': (6.0, 1.4), 'cold_column': (2.0, 2.0), 'great_furnace': (9.4, 9.4), 'cold_gate': (10.0, 2.4), 'last_door': (12.0, 3.2),
	'terrace_wall': (6.0, 1.2),
}

if __name__ == '__main__':
	main()
