"""
The states of a unit: a second look of it, in a file of its own beside it (`shoalguard.unburied.glb`, `cinderhart.corrupted.glb`), made in the same
run as the unit itself, so that it follows whenever the unit is worked on again. It stands on the unit's own rig and has no clips: it is played with
the unit's (`Model.clip_files`). The look asks for one by its name (`stateModel` in `src/states.ts`).

A state is a function of the unit's finished `Model`, still in its rest: it gives back another `Model` on the same joints, not painted yet, or None for
whoever has no such state. It may take the unit's pieces and paint over them (`over`), or make the unit all over again.
"""
import traceback

import numpy as np

from model import Model

STATES = {}


def again(m, state, size=None):
	"""An empty model on the rig of `m`, for a state of it"""
	made = Model(m.name + '.' + state, m.rig, size or m.size)
	made.tall = m.tall
	made.held = m.held
	made.actor = m.actor
	return made


def over(m, state, how, keep=lambda piece: True, size=None, apart=lambda card: False):
	"""
	The unit's own pieces, each card painted as it was and then gone over: `how(card, c)` draws on the drawn `c` (a `Card`: its place on the body, the
	way it faces, its metal). `card` is what the model knows of it: its `share`d name (`card['said']`), whether it takes the owner's colour. `keep`: which
	of its pieces are still there. `apart`: which cards, drawn once for both sides of it, are to be drawn for each by itself (its right then lies at `x` < 0)
	"""
	made = again(m, state, size)
	names = {id(card): name for name, card in m.shared.items()}
	cards = {}

	def gone_over(card, right):
		def draw(c):
			card['paint'](c)
			# (what a race dyes its cloth with comes first too, not over what is done here)
			if card.get('dyes') and not card['team'] and not card.get('plain'):
				import wear
				wear.dyed(c, card['dyes'])
			c.flat()
			if right:
				other = np.array((-1, 1, 1), 'f4')
				c.place, c.out = c.place * other, c.out * other
			how(card, c)

		return draw

	for piece in m.pieces:
		if not keep(piece):
			continue
		was = piece['card']
		was['said'] = names.get(id(was), '')
		right = bool(apart(was)) and piece['p'][:, 0].mean() < -.005
		if (id(was), right) not in cards:
			card = dict(was, paint=gone_over(was, right), dyes=None, id=len(made.cards))
			made.cards.append(card)
			cards[id(was), right] = card
		made.pieces.append(dict(piece, card=cards[id(was), right]))
	return made


def of(m, only=None):
	"""Every state that `m` has, by its name (`only` some), painted, ready to be written"""
	out = {}
	for state, make in STATES.items():
		if only and state not in only:
			continue
		# (a state that cannot be made of somebody new is said, and does not keep the unit itself from being made)
		try:
			made = make(m)
		except Exception:
			print('STATE', state, 'of', m.name, 'failed', flush=True)
			traceback.print_exc()
			continue
		if made is None:
			continue
		made.name = m.name + '.' + state
		made.clip_files = [m.name + '.glb']
		made.clips = []
		made.paint()
		out[state] = made
	return out
