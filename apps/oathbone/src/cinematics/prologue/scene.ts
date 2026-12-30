/**
 * The scene that plays the prologue (`/?opening`: the title's board "The Red Centuries", and the first visit), and then goes home.
 * `/?opening&t=95` starts it at its 95th second, for whoever works on it
 */
import { cinematicScene } from '@v12-engine/client/app'
import type { GameMap } from '@v12-engine/engine'
import { game } from '../../game'
import { PEOPLES } from '../../ids'
import { maps } from '../../maps'
import { missionLoading } from '../../menu/loading'
import { goBack } from '../back'
import { ownCast } from '../kit/ownCast'
import { PROLOGUE } from '../prologue'
import { stage, YEARS } from './land'
import { KILN, SALT, WIND } from './players'

/** The three peoples of the war as the film's own players, each in its colour; and the fourth, who is not in it yet */
const PEOPLE: GameMap['players'] = [
	{ id: SALT, team: 1, controller: 'person', ...PEOPLES.brinehold },
	{ id: KILN, team: 2, controller: 'nobody', ...PEOPLES.coldforge },
	{ id: WIND, team: 3, controller: 'nobody', ...PEOPLES.windhollow },
	{ id: 4, team: 4, controller: 'nobody', ...PEOPLES.mothveil }
]

export const prologueScene = cinematicScene({
	id: 'opening',
	name: 'The Red Centuries',
	game,
	map: async () => ({ ...(await maps.prologue()), players: PEOPLE }),
	// the land dies as mud here, not as the demons' black
	view: (view) => ownCast({ ...view, world: { ...view.world, wither: YEARS } }),
	// nobody settles here: the film brings its own people, and writes the years into the land
	onStart: (world) => {
		stage.world = world
	},
	cinematic: PROLOGUE,
	play: { letterbox: 2.39 },
	params: { t: Number(new URLSearchParams(location.search).get('t') ?? 0) },
	loading: missionLoading(
		'opening',
		'The Red Centuries',
		'Before the first chapter. Three peoples live round one plain, and there is not enough of it. The war for it is older than anybody who fights in it.'
	),
	then: goBack
})
