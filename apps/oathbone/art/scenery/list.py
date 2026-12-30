"""
Writes the list of the scenery, `public/models/harrowfell/README.md`: what each file holds is read from the file, what it is for from `ABOUT`.

  python3 apps/oathbone/art/scenery/list.py
"""
import glob
import json
import os
import re
import struct

from about_dyke import ABOUT as DYKE
from about_moth_kiln import ABOUT as MOTH_AND_KILN
from about_ruins import ABOUT as RUINS

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'models', 'harrowfell'))

# by theme: the names' beginnings (or a whole name), and what they are for
ABOUT = {
	'Coast': {
		'old_king': 'tide-worn statues of kings: 1 whole with a trident, 2 sunk to the chest, 3 only the head',
		'causeway': 'an old stone road through the shallows, in pieces 4 m long that join along x; the origin is the water line',
		'harbor_wall': 'the harbour wall in pieces that join along x',
		'harbor_gate': 'the gate between two towers, its leaves open with the clip',
		'lighthouse': 'the lighthouse; its lamp is at 12.65 m',
		'lamp_post': 'a post with a lantern that swings',
		'fisher_house': 'houses of fishers: thatch with nets, a boat for a roof, slate with a shed',
		'net_loft': 'a loft on stilts where nets are kept',
		'wreck': 'a ship in four parts: bow, ribs, mast with its torn sail, stern',
		'rowboat': 'a boat with its oars, and one with its side out',
		'powder_raft': 'a raft loaded with powder, rocks on the water',
		'dock': 'a landing in pieces that join: straight, corner, end, stairs, and one worn',
		'mooring_post': 'posts to tie a boat to: one, and three bound',
		'net_rack': 'a net hung to dry',
		'fish_rack': 'fish hung to dry',
		'crab_pots': 'crab pots, one and a heap',
		'barrel': 'a barrel, a stack of them',
		'crate': 'a crate, a stack of them',
		'rope_coil': 'a coil of rope',
		'buoy': 'a buoy with a bell, rocks on the water',
		'sea_arch': 'an arch of rock standing in the sea',
		'sea_stack': 'stacks of rock standing in the sea',
		'wind_pine': 'pines bent by the wind from the sea',
		'sea_grass': 'reeds and dune grass',
		'shell': 'a spiral shell as big as a cart, an open one with its pearl, a handful',
		'coral': 'red arms, yellow pipes, a violet fan',
		'kelp': 'kelp cast up, kelp standing',
		'driftwood': 'a trunk, a branch, a heap',
		'whale': 'ribs one walks through, a skull',
	},
	'War and meeting': {
		'ring_stone': "the Meetstone's circle: a great stone for each people, its sign alight",
		'seat': 'the seats of the four courts',
		'banner': 'the banners of the four peoples',
		'standard_torn': 'torn standards left in the ground',
		'tent': 'tents of an army',
		'campfire': 'a fire in a ring of stones',
		'cook_pot': 'a pot over embers',
		'brazier': 'an iron basket of fire',
		'fallen_arms': 'shields, swords and helms left where they fell',
		'arrows': 'arrows stuck in the ground',
		'palisade': 'a wall of stakes in pieces that join, and one broken through',
		'spikes': 'stakes against riders',
		'siege_ladder': 'a ladder with hooks',
		'cart_wheel': 'a wheel left lying',
		'cart': 'a cart',
		'burnt_cart': 'a cart that burnt',
		'grave': 'graves: a carved stone, a cairn with a sword, a mound',
		'bones': 'bones of a man, of a beast',
		'signpost': 'a signpost with three boards',
		'bridge': 'bridges of rope, stone and wood, along x',
		'ruin': 'mossy ruins: arch, wall, stairs, floor, a column whole, broken and fallen',
	},
	'High grass': {
		'dead_giant': 'the great dead tree with the ribbons and flags of the wind people, hollow at its front',
		'standing_stone': 'carved standing stones',
		'yurt': 'round tents of the plain people',
		'kite': 'a kite in the air on its string, the peg at the origin: it is up there by itself, nobody need raise it',
		'prayer_flags': 'a string of flags between two poles',
		'fence': 'a fence that joins along x',
		'fence_gate': 'its gate',
		'flat_tree': 'flat-crowned trees of the plain',
		'hay': 'a stack, bales',
		'hide_frame': 'a painted hide on its frame',
		'cairn': 'stones piled by travellers',
		'nest_pole': "a great bird's nest on a pole",
		'wind_chimes': 'chimes on a bent pole',
		'antlers': 'a pile of antlers',
		'milestone': 'a stone with the miles',
		'flowers': 'drifts of flowers: poppies, bells, yarrow, heather',
		'thorn_bush': 'thorn bushes',
	},
	'Things of the menu': {
		'menu_signpost': 'a weathered post with five boards that carry words',
		'war_table': 'a table with a map of the land',
		'lever': 'a lever to pull',
		'ship_wheel': "a ship's wheel on its stand",
		'slider': 'sliders as things: a bead on a rail, a weight on a chain',
		'bell_post': 'a bell with a rope to pull',
		'iron_gate': 'a locked gate',
		'board': 'boards on chains, long, middle and small, empty for words',
		'hanging_board': 'a board let down on its chains',
		'book_stand': 'an open book on a stand, a leaf that turns',
		'chest': 'a chest that opens',
		'lantern': 'a lantern to light: its glass is the material `lamp`',
		'stone_tablet': 'a tablet, empty for words',
		'plaque': 'plaques of stone and wood in three sizes, empty for words',
		'candles': 'candles burnt down',
		'scrolls': 'scrolls',
	},
	'Life': {
		'gull': 'a gull: glides, beats its wings',
		'crow': 'a crow',
		'moths': 'a cloud of moths',
		'butterfly': 'a butterfly',
		'fish': 'a fish: `move` is one leap out of the water, which is at 0',
		'crab': 'a crab, goes sideways',
		'hare': 'a hare',
		'deer': 'a deer with antlers',
		'sheep': 'a sheep',
		'lizard': 'a small lizard',
		'frog': 'a frog',
	},
	'Far away': {
		'far_mountains': 'ranges of mountains for the horizon',
		'far_stacks': 'stacks in the sea',
		'far_harbor': 'the town of the salt people on its cliff',
		'far_kilns': 'the kilns of the mountain people',
		'far_tents': 'a camp of the wind people on its hill',
		'far_palepalace': 'the great tree of the moth people',
	},
	'For films': {
		'breaker': 'the great breaker, one wave at three moments on the same points: rising, curling, falling. Its hollow face looks to the front, z 0 is the water, its ends sink under it so that two may overlap',
	},
}
ABOUT.update(MOTH_AND_KILN)
ABOUT.update(RUINS)
ABOUT.update(DYKE)


def said(name):
	"""The theme and the words of a model: the longest beginning that fits"""
	fits = [(start, theme) for theme, words in ABOUT.items() for start in words if re.fullmatch(f'{start}(s|_.*)?', name)]
	if not fits:
		return 'Others', ''
	start, theme = max(fits, key=lambda fit: len(fit[0]))
	return theme, ABOUT[theme][start]


def read(path):
	with open(path, 'rb') as file:
		file.seek(12)
		long = struct.unpack('<I', file.read(4))[0]
		file.seek(20)
		return json.loads(file.read(long))


def placed(gltf):
	"""Where each node with something in it stands (none here is turned at rest)"""
	inner = {child for node in gltf['nodes'] for child in node.get('children', [])}
	waiting = [(index, (0, 0, 0)) for index in range(len(gltf['nodes'])) if index not in inner]
	while waiting:
		index, at = waiting.pop()
		node = gltf['nodes'][index]
		at = tuple(a + b for a, b in zip(at, node.get('translation', (0, 0, 0))))
		waiting += [(child, at) for child in node.get('children', [])]
		if 'mesh' in node:
			yield node, at


def row(path):
	name = os.path.basename(path)[:-4]
	gltf = read(path)
	low, high, triangles = [1e9] * 3, [-1e9] * 3, 0
	for node, at in placed(gltf):
		for piece in gltf['meshes'][node['mesh']]['primitives']:
			box = gltf['accessors'][piece['attributes']['POSITION']]
			size = node.get('scale', (1, 1, 1))
			low = [min(a, b * s + c) for a, b, s, c in zip(low, box['min'], size, at)]
			high = [max(a, b * s + c) for a, b, s, c in zip(high, box['max'], size, at)]
			triangles += gltf['accessors'][piece['indices']]['count'] // 3
	clips = ', '.join(f"`{clip['name']}`" for clip in gltf.get('animations', []))
	skinned = bool(gltf.get('skins'))
	parts = '' if skinned else ', '.join(f"`{node['name']}`" for node in gltf['nodes'] if node.get('name') not in (None, name))
	sways = 'sways' if any('sway' in material.get('extras', {}) for material in gltf.get('materials', [])) else ''
	theme, words = said(name)
	size = f'{high[0] - low[0]:.1f} × {high[2] - low[2]:.1f} × {high[1]:.1f}'
	return theme, f'| `{name}` | {size} | {triangles} | {words} | {"; ".join(each for each in (clips, sways) if each)} | {parts} |'


def main():
	rows = {}
	for path in sorted(glob.glob(os.path.join(MODELS, '*.glb'))):
		if '.lod' not in path:
			theme, text = row(path)
			rows.setdefault(theme, []).append(text)
	lines = [
		'# The scenery of this game',
		'',
		'Made by `art/scenery` (`build.py`; this list by `list.py`). Metres: across × deep × high above the origin, which is at the foot. The front is −Y in',
		"Blender: on a map, a doodad turned by π shows it to the play camera. What sways moves in the map's wind by itself; clips are played by whoever puts the",
		'thing there (`MapDoodad.animation`). Parts are nodes that turn about their own origin, or empty ones that mark a place.',
	]
	for theme in [*ABOUT, 'Others']:
		if theme in rows:
			lines += ['', f'## {theme}', '', '| Name | Size | Triangles | What it is for | Moves | Parts |', '| --- | --- | --- | --- | --- | --- |', *rows[theme]]
	with open(os.path.join(MODELS, 'README.md'), 'w') as file:
		file.write('\n'.join(lines) + '\n')
	print(sum(map(len, rows.values())), 'models')


if __name__ == '__main__':
	main()
