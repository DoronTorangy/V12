/** Where a film goes back to once it is over: the wall of films it was picked from (`menu/places/films.ts`), the title where it came by itself */
import type { CinematicSceneThen } from '@v12-engine/client/app'

export const FILMS_SCENE = 'cinematics'

let picked = false
/** The film about to be shown was picked from the wall */
export const pickedFromWall = (): void => void (picked = true)

export const goBack: CinematicSceneThen = (_outcome, goTo) => {
	goTo({ id: picked ? FILMS_SCENE : 'home' })
	picked = false
}
