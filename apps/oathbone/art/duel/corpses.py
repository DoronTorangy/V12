"""
The dead of the hill: the folk of all five peoples as they lie at the end of a clip, still for good, wet, muddy and bloody.

  blender --background --factory-startup --python apps/oathbone/art/duel/corpses.py -- <name… | all>

Then their lighter levels: `npm run lod -- apps/oathbone/public/models/duel` (from the root)
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

from gltf import euler, posed
from wet import make

SWORD, SHIELD = 'handslot.r', 'handslot.l'

#: name → who, and how he lies: the clip he lies at the end of, what fell out of his hands, turns laid over the clip's, how far he is rolled over
DEAD = {
	'salt_1': ('shoalguard', {'holds': [('shoal_blade', SWORD), ('shell_shield', SHIELD)]}),
	'salt_2': ('reefpiker', {'clip': 'Lie_Dead', 'nudge': {'upperarm.r': (0, 0, 40), 'head': (0, 50, 0)}}),
	'salt_3': ('barbcaster', {'clip': 'Collapsed'}),
	'salt_4': ('clawtide', {'over': 168}),
	'salt_5': ('deepcaller', {'over': 180, 'nudge': {'upperleg.l': (-20, 0, 12)}}),
	'kiln_1': ('glazewarden', {'holds': [('glaze_pestle', SWORD), ('kiln_door', SHIELD)]}),
	'kiln_2': ('kilnback', {'clip': 'Lie_Dead', 'over': 25, 'nudge': {'upperarm.l': (0, 0, -35)}}),
	'kiln_3': ('shardrunner', {'clip': 'Executed'}),
	'kiln_4': ('ashraker', {'holds': [('ash_rake', SWORD)], 'over': 178}),
	'wind_1': ('gustcleaver', {'holds': [('horn_cleaver', SWORD), ('hide_targe', SHIELD)]}),
	'wind_2': ('hawkflint', {'over': 172, 'nudge': {'upperarm.r': (0, 30, 40), 'lowerleg.l': (30, 0, 0)}}),
	'wind_3': ('flockhand', {'clip': 'Collapsed'}),
	'wind_4': ('drumcaller', {'nudge': {'upperarm.l': (0, 0, -50), 'head': (0, -45, 0)}}),
	'moth_1': ('duskneedle', {'holds': [('crescent_bow', SHIELD)]}),
	'moth_2': ('silkreaver', {'nudge': {'upperarm.r': (0, 0, 45), 'upperleg.l': (0, 0, 14)}}),
	'moth_3': ('veildancer', {'over': 180}),
	'moth_4': ('gloomstitch', {'over': 30}),
	'dread_1': ('marrowhand', {}),
	'dread_2': ('spitejaw', {'nudge': {'tailroot': (-75, 0, 0), 'tail.2': (0, 0, 25), 'tail.3': (0, 0, 25)}}),
	'dread_3': ('fleshhook', {'over': 176}),
	'dread_4': ('rendling', {}),
	'dread_5': ('goreram', {}),
	'dread_6': ('dreadhulk', {})
}
#: The large ones, on a larger picture
GREAT = ('dread_5', 'dread_6')


def lie(pieces, over=0):
	"""Rolled so many degrees over (180: on his face), his middle over 0, what he lies on on the ground and a little in it"""
	roll = np.eye(4)
	roll[:3, :3] = euler((0, 0, over))
	pieces = [piece.by(roll) for piece in pieces]
	points = np.concatenate([piece.points[np.unique(piece.faces)] for piece in pieces])
	low = np.percentile(points[:, 1], 3 if over else 2)
	middle = (points.min(0) + points.max(0)) / 2
	for piece in pieces:
		piece.points = piece.points - [middle[0], low + 0.015, middle[2]]
	return pieces


def dead(unit, clip='Death_A', holds=(), nudge=None, over=0):
	"""He himself; and what he held, which lies as it fell however he is rolled"""
	him = lie(posed(unit, clip, 1, (), nudge), over)
	if not holds:
		return him
	both = posed(unit, clip, 1, holds, nudge)
	things = both[len(him):]
	lowest = min(piece.points[:, 1].min() for piece in things)
	for piece in things:
		piece.points = piece.points - [0, lowest + 0.02, 0]
	return him + things


if __name__ == '__main__':
	asked = sys.argv[sys.argv.index('--') + 1:]
	for i, (name, (unit, how)) in enumerate(DEAD.items()):
		if name in asked or 'all' in asked:
			great = name in GREAT
			make(f'dead_{name}', dead(unit, **how), most=15000 if great else 11000, seed=i + 1, blood=0.35 + (i * 37 % 10) / 22, reach=0.3 if great else 0.17)
