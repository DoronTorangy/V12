/**
 * The missions' films, each played by itself in a scene of its own (`/?film-causeway-wall`): the mission's map as the war has not
 * yet touched it, and the film's own people on it. Nothing is baked: it is the film the mission plays
 */
import { cinematicScene, type GameScene } from '@v12-engine/client/app'
import { game } from '../game'
import { maps } from '../maps'
import { inTheDark } from '../menu/stage/curtain'
import { FILMS_SCENE } from './back'
import { FILMS, filmScene } from './films'
import { ownCast } from './kit/ownCast'

const from = Number(new URLSearchParams(location.search).get('t') ?? 0)

export const filmScenes: readonly GameScene[] = FILMS.flatMap(({ films }) => films).flatMap((entry) => {
	const { name, of } = entry
	if (!of) return []
	return cinematicScene({
		...filmScene(entry),
		name,
		game,
		map: async () => structuredClone(await maps[of.mission]()),
		view: ownCast,
		// (the mission's rules stay away: nobody comes, nobody counts)
		onStart: () => {},
		cinematic: of.film,
		params: { t: from, ...of.params },
		loading: inTheDark,
		then: { scene: { id: FILMS_SCENE } }
	})
})
