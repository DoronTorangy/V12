"""The heads of the heroes, each its own: sculpted (`sculpt`, `people`), laid in triangles (`head`), painted (`paint`, `looks`), with hair in locks (`hair`)"""

import os

# the picture of a hero, in dots a side: they are filmed from near (`FOLK_HERO`: less, while something is tried)
HERO = int(os.environ.get('FOLK_HERO') or 2048)


def hero(k, size, lift=.028, seed=1, glow=None):
	"""Puts his own head on `k` (a `dress.Kin` named as in `people.FACES`), and gives back the head and what his hair is made with"""
	from heads.hair import Hair
	from heads.head import put_on
	from heads.looks import LOOKS
	look = LOOKS[k.m.name]
	# (whoever's face changes with what became of them says it anew for each state)
	if callable(look): look = look()
	face = put_on(k, k.m.name, look, size, lift)
	return face, Hair(k, look, glow=glow, seed=seed) if look.hair else None
