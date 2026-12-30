/**
 * The scene that plays the duel on the hill (`/?duel`), and then goes home. `/?duel&t=62` starts it at its 62nd second, and `/?duel&place` shows the
 * hill alone, for whoever works on it
 */
import { cinematicScene } from '@v12-engine/client/app'
import type { GameMap } from '@v12-engine/engine'
import { game } from '../../game'
import { PEOPLES } from '../../ids'
import { maps } from '../../maps'
import { inTheDark } from '../../menu/stage/curtain'
import { goBack } from '../back'
import { ownCast } from '../kit/ownCast'
import { DUEL, KICKED, PLACE } from '.'
import { SIDES } from './places'

const asked = new URLSearchParams(location.search)

const PEOPLE: GameMap['players'] = [
	{ id: SIDES.salt, team: 1, controller: 'person', ...PEOPLES.brinehold },
	{ id: SIDES.kiln, team: 1, controller: 'nobody', ...PEOPLES.coldforge },
	{ id: SIDES.wind, team: 1, controller: 'nobody', ...PEOPLES.windhollow },
	{ id: SIDES.moth, team: 1, controller: 'nobody', ...PEOPLES.mothveil },
	{ id: SIDES.dread, team: 2, controller: 'nobody', ...PEOPLES.dreadmourn }
]

export const duelScene = cinematicScene({
	id: 'duel',
	name: 'The hill',
	game,
	map: async () => ({ ...(await maps.duel()), players: PEOPLE }),
	view: ownCast,
	cinematic: asked.get('place') === 'kicked' ? KICKED : asked.has('place') ? PLACE : DUEL,
	play: { letterbox: 2.39 },
	// (`&alone`: without the armies and the name, to look at the fight: it is there much sooner)
	params: { t: Number(asked.get('t') ?? 0), alone: asked.has('alone') },
	loading: inTheDark,
	then: goBack
})
