/**
 * A game launched into a page of someone else's, as a game developer does it: the stylesheet, a game, its world
 * (melee on the dev sandbox's, `sandbox.ts`), and `launch`. The page (`launch.html`) has things of its own around the game, which the game leaves alone: its font, its
 * text field, its scrolling. Open it at /launch.html while the dev server runs; /launch.html?worker plays the same
 * with its simulation in a worker
 */
import { launch } from '@v12-engine/client'
import '@v12-engine/client/styles.css'
// the theme's typefaces, for the game: the page's own font stays Georgia
import '@v12-engine/client/fonts.css'
import { meleeGame } from '#example/games/melee/game'
import { PLAYER, sandboxGame } from './sandbox'

// `launch.html?worker`: the simulation in a worker, off the page's thread (S54). The game's world is then the
// worker's (`game.worker.ts`); everything else is as it is in the page's thread, saves and the pause menu among it
const inWorker = new URLSearchParams(location.search).has('worker')

const game = launch({
	target: '#game',
	game: meleeGame,
	player: PLAYER,
	...(inWorker
		? { worker: new Worker(new URL('./game.worker.ts', import.meta.url), { type: 'module' }) }
		: { world: ({ rules }) => sandboxGame(rules) }),
	debug: true,
	saves: true,
	// its own name in front of what it keeps in the browser: apart from the app's
	storagePrefix: 'launch-example',
	leave: { label: 'End', run: () => game.dispose() }
})

// the page's own buttons, outside the game
document.querySelector('#restart')?.addEventListener('click', () => game.restart())
document.querySelector('#end')?.addEventListener('click', () => game.dispose())
// for the console
Object.assign(window, { launched: game })
