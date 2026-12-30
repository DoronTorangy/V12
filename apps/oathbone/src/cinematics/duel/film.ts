/**
 * The hill (`design/duel.md`): one of the four peoples against what came for all of them, three against it, and two armies; then the name of the game
 * in iron. Its parts: the clocks (`times.ts`), who fights (`cast.ts`), what their blows set off (`blows.ts`), the bones they kick about (`skulls.ts`), the storm (`storm.ts`), the armies
 * (`armies.ts`), where it is seen from (`shots.ts`), the name (`title.ts`)
 */
import type { Cinematic } from '@v12-engine/client'
import { makeFilm, quietSkip } from '../kit'
import { armies } from './armies'
import { blows } from './blows'
import { fighters } from './cast'
import { duelEffects } from './effects'
import { C } from './places'
import { horn } from './horn'
import { shots } from './shots'
import { skulls } from './skulls'
import { storm } from './storm'
import { BLACK, END, keepsTime, TITLE } from './times'
import { ironTitle } from './title'

/** The seconds shown behind the black before it begins: one with each of them in it, one with each army */
const WARM = [1, 9, 15, 43, 62, 68, 90, 120, 128, 136]

export const hill: Cinematic = async (cut, params) => {
	const film = makeFilm(cut, { seconds: END, from: Number(params?.t) || 0, friends: [] })
	keepsTime(film)
	quietSkip(film)
	cut.stage.screen?.set({ fade: { color: [0, 0, 0], opacity: 1 } })
	const [cast] = await Promise.all([
		fighters(film),
		skulls(film),
		horn(film),
		...(params?.alone ? [] : [armies(film), ironTitle(film, TITLE, { until: END })])
	])
	storm(film)
	blows(film, cast)
	shots(film, cast)
	film.fade(BLACK - 0.02, BLACK, 0, 1)
	film.fade(TITLE - 0.02, TITLE, 1, 0)
	film.set(0, () => cut.audio.music('duel-score', { crossfade: 0 }))
	film.grade(0, { saturation: 0.82, contrast: 1.1, bloom: 0.35, vignette: 0.3, exposure: 1.02 })
	await film.warm(params?.alone ? [1, 43, 62] : WARM, Object.keys(duelEffects), C)
	await film.play()
}
