"""
The book of all there is to make: each sound a function that says how it goes, by the name the game asks for it.

	@sound(takes=4)
	def bow(dice): ...

makes `bow_1.mp3` to `bow_4.mp3`, each from dice of its own; a recipe that asks for it (`def bow(dice, take)`) is told which take it is,
from 0 on, so that it can choose another recording for each. `loud` is how loud the loudest 0.4 s of it is, in LUFS (-18 when nothing is
said): what is big is made a little louder than what is small, and how loud each plays in the game is `src/look/sounds.ts`'s.
"""
import inspect
from dataclasses import dataclass
from typing import Callable

LOUD = -18.0


@dataclass
class Entry:
	name: str
	make: Callable
	takes: int
	loud: float | None
	loop: bool
	# how it is written: `sound`, `ambience` or `music`
	kind: str

	def made(self, dice, take):
		"""One take of it (`take` from 0 on)"""
		asks = len(inspect.signature(self.make).parameters)
		return self.make(dice, take) if asks > 1 else self.make(dice)


BOOK: dict[str, Entry] = {}


def entry(kind, takes, loud, loop, name):
	def keep(make):
		said = name or make.__name__.strip('_').replace('_', '-')
		assert said not in BOOK, f'{said} is there twice'
		BOOK[said] = Entry(said, make, takes, loud, loop, kind)
		return make
	return keep


def sound(takes=1, loud=LOUD, loop=False, name=None):
	return entry('sound', takes, loud, loop, name)


def ambience(loud=-24.0, name=None):
	"""A loop for behind the game, in two columns"""
	return entry('ambience', 1, loud, True, name)


def music(loud=-20.0, name=None):
	"""A piece in two columns, its loudness that of the whole"""
	return entry('music', 1, loud, False, name)
