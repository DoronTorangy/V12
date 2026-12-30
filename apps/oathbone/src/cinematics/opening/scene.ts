/**
 * The scene that plays the opening (`/?opening`), and then goes home. `/?opening&t=95` starts it at its 95th second, for whoever
 * works on it
 */
import { cinematicScene } from '@v12-engine/client/app'
import type { GameMap } from '@v12-engine/engine'
import { game } from '../../game'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../ids'
import { maps } from '../../maps'
import { ownCast } from '../kit/ownCast'
import { OPENING } from '../opening'

/** The four courts, as the film's own players: the map is a mission's too, and seats only two */
const COURTS: GameMap['players'] = [
	{ id: PLAYER, name: 'Brinehold', team: 1, color: [0.16, 0.5, 0.82], controller: 'person' },
	{ id: ALLY, name: 'Windhollow', team: 2, color: [0.93, 0.76, 0.26], controller: 'nobody' },
	{ id: ENEMY, name: 'Coldforge', team: 3, color: [0.9, 0.33, 0.1], controller: 'nobody' },
	{ id: RIVAL, name: 'Mothveil', team: 4, color: [0.56, 0.36, 0.9], controller: 'nobody' }
]

export const openingScene = cinematicScene({
	id: 'opening',
	name: 'The Breaking',
	game,
	map: async () => ({ ...(await maps.meeting()), players: COURTS }),
	// nobody settles here: the film brings its own people
	onStart: () => {},
	view: ownCast,
	cinematic: OPENING,
	play: { letterbox: 2.39 },
	params: { t: Number(new URLSearchParams(location.search).get('t') ?? 0) },
	then: { scene: { id: 'home' } }
})
