/**
 * The opening of the game, "The Breaking": the story of `design/game.md` (sections 1 and 2) told in the 63 shots of `design/opening.md`,
 * on the map `meeting`, to the score's beats (`look/breaking.json`). Made with the films' kit (`kit.ts`); its parts are in `opening/`
 */
import type { Cinematic } from '@v12-engine/client'
import score from '../look/breaking.json'
import { maps } from '../maps'
import { makeFilm, quietSkip } from './kit'
import { after } from './opening/after'
import { asking } from './opening/asking'
import { gather, RING } from './opening/cast'
import { dawn } from './opening/dawn'
import { fight, PACE } from './opening/fight'
import { lands } from './opening/lands'
import { weather } from './opening/weather'

/** The id the scene and the menus play it by */
export const OPENING = 'opening.breaking'

/** The seconds shown behind the black before it begins (one in each place it cuts to), and the effects of its great moments */
const WARM = [4, 7, 10, 13, 16, 19, 22, 25, 34, 41, 48, 56, 70, 96, 104, 112, 120, 126, 133, 147.5, 150, 156, 164, 170, 176, 185, 198, 62]
const EFFECTS = [
	'spark-burst',
	'hit-steel',
	'dust',
	'impact-ring',
	'ground-crack',
	'rubble-fall',
	'thud-slag',
	'skybreak',
	'lightning',
	'shockwave',
	'veil-dust',
	'thread-drawn',
	'iron-hit',
	'dies-moth',
	'sunburst',
	'essence',
	'campfire',
	'embers',
	'splash',
	'wave-hit',
	'mist',
	'sea-spray',
	'glow'
]

const breaking: Cinematic = async (cut, params) => {
	const film = makeFilm(cut, { seconds: score.seconds, from: Number(params?.t) || 0, friends: [] })
	film.pace(...PACE)
	quietSkip(film)
	// black while its people are fetched: the map as the scene first shows it is not the film's first picture
	cut.stage.screen?.set({ fade: { color: [0, 0, 0], opacity: 1 } })
	const land = await maps.meeting()
	const cast = await gather(film, land)
	await lands(film, land)
	weather(film)
	dawn(film, cast)
	asking(film, cast)
	fight(film, cast)
	after(film, cast)
	// (every far place the film cuts to, and every effect of its blows, once behind the black)
	await film.warm(WARM, EFFECTS, RING)
	await film.play()
}

export const opening: Record<string, Cinematic> = { [OPENING]: breaking }
