import { gameScene, mapPlayScene, randomMapScene, replayScene, replaysScene, sceneRef } from '@v12-engine/client/app'
import { meleeGame } from '#example/games/melee/game'
import { melee } from '#example/games/melee/index'
import { meleeView } from '#example/games/melee/view/index'
import { seatComputers } from './seats'
import { meleeLoaded } from './melee'

/*
 * The showcase: the library's ready-made scenes, each on melee, so the example shows what a game gets from them
 * (OG4): a random map, the Bay, a custom map, the replays
 */

/** Melee on a map its generator makes, set as the player likes: played as a map of the editor's is */
export const randomMap = randomMapScene({ id: 'random-map', name: 'Melee, a random map', game: meleeLoaded, play: sceneRef('map') })

/** Melee on the Bay, the map it ships (`Rules.maps`), the computer playing the other starts */
export const bayGame = gameScene({
	id: 'bay',
	name: 'Melee on the Bay',
	game: meleeGame,
	map: () => structuredClone(melee.maps![0]),
	onStart: seatComputers,
	exit: { label: 'Scenes', scene: sceneRef('scenes') },
	saves: { name: () => 'Melee on the Bay' }
})

/** Melee on a map made by the generator or kept in this browser: the first player with a start is you, the computer plays the rest */
export const mapScene = mapPlayScene({
	id: 'map',
	name: 'Custom map',
	rules: melee,
	view: meleeView,
	editor: 'editor',
	saves: { name: () => 'Melee on a map of your own', autosave: { every: 300, atStart: true, keep: 3 } },
	onStart: seatComputers
})

/** The games played in this browser, to watch again (`scenes/showcase.ts`): played by the games the page knows (`./games`) on this renderer */
export const replays = replaysScene()
export const replay = replayScene()
