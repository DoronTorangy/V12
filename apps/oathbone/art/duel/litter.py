"""
What fell out of the hands of the dead, each thing on its own: shields and blades that lie flat (`flat_…`), and poles to be stuck in the ground by
whoever sets them there (`pole_…`: the end that is in the earth at 0, straight up)

  blender --background --factory-startup --python apps/oathbone/art/duel/litter.py -- <name… | all>
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

from gltf import still
from wet import make

#: name → the folk's own thing, and whether its upper end is the one in the earth (a pole's)
THINGS = {
	'flat_shell': ('shell_shield', False),
	'flat_targe': ('hide_targe', False),
	'flat_door': ('kiln_door', False),
	'flat_blade': ('shoal_blade', False),
	'flat_cleaver': ('horn_cleaver', False),
	'flat_maul': ('slag_maul', False),
	'flat_hook': ('spindle_hook', False),
	'flat_bow': ('eagle_bow', False),
	'pole_pike': ('reef_pike', True),
	'pole_lance': ('name_lance', True),
	'pole_javelin': ('gale_javelin', True),
	'pole_blade': ('shoal_blade', True),
	'pole_rake': ('ash_rake', False)
}


def main_ways(points):
	"""Its long way, its broad way, its thin way"""
	_, _, ways = np.linalg.svd(points - points.mean(0), full_matrices=False)
	return ways


def set_down(pieces, pole, over):
	points = np.concatenate([piece.points for piece in pieces])
	long, broad, thin = main_ways(points)
	if np.dot(long, [0, 1, 0]) < 0:
		long = -long
	if over:
		long = -long
	up, along = (long, broad) if pole else (thin, long)
	turn = np.eye(4)
	turn[:3, :3] = np.stack([np.cross(up, along), up, along])
	pieces = [piece.by(turn) for piece in pieces]
	points = np.concatenate([piece.points for piece in pieces])
	middle = (points.min(0) + points.max(0)) / 2
	for piece in pieces:
		piece.points = piece.points - [middle[0], points[:, 1].min() + (0 if pole else 0.015), middle[2]]
	return pieces


if __name__ == '__main__':
	asked = sys.argv[sys.argv.index('--') + 1:]
	for i, (name, (thing, over)) in enumerate(THINGS.items()):
		if name in asked or 'all' in asked:
			make(name, set_down(still(thing), name.startswith('pole'), over), size=512, most=3000, seed=i + 40, blood=0.45, reach=0.25 if name.startswith('pole') else 0.08)
