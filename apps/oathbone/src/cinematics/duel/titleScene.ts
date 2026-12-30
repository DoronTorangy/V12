/** The scene that plays only the end of "The Hill", the name in iron (`/?ironname`), for whoever works on it; `/?ironname&t=1.2` from its second 1.2 */
import { cinematicScene } from '@v12-engine/client/app'
import type { Cut } from '@v12-engine/client'
import { game } from '../../game'
import { maps } from '../../maps'
import { ownCast } from '../kit/ownCast'
import { makeFilm } from '../kit'
import { ironTitle } from './title'

/** Black before it, as it follows in the film */
const BEFORE = 1

async function alone(cut: Cut, { t = 0 }: { t?: number } = {}): Promise<void> {
	const film = makeFilm(cut, { seconds: BEFORE + 11, from: t })
	film.fade(0, BEFORE, 1, 1)
	film.fade(BEFORE, BEFORE + 0.02, 1, 0)
	await ironTitle(film, BEFORE)
	await film.play()
}

export const ironNameScene = cinematicScene({
	id: 'ironname',
	name: 'Oathbone',
	game,
	map: async () => maps.proving(),
	onStart: () => {},
	view: ownCast,
	cinematic: alone,
	play: { letterbox: 2.39 },
	params: { t: Number(new URLSearchParams(location.search).get('t') ?? 0) },
	then: { scene: { id: 'home' } }
})
