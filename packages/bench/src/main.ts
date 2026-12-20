/**
 * The page of the fight to measure with (`bench.html`): `?n=` footmen a side (300), `?worker=1` for the simulation in
 * a worker (S54), the page's thread without, `?quality=low` (or medium, high) for how much is asked of the graphics card,
 * `?bushes=1` for a third of the ground in bushes (tall grass to draw, and to hide in), `?scenario=battle` for the
 * battle of effects plan H1 (`n` a side, dying and topped up) instead of the fight that does not die
 */
import { launch } from '@v12-engine/client'
import '@v12-engine/client/styles.css'
import '@v12-engine/client/fonts.css'
import { meleeGame } from 'example/src/games/melee/game'
import { battleStart, benchMap, benchStart, RED } from './scenario'

const params = new URLSearchParams(location.search)
const each = Number(params.get('n') ?? 300)
const battle = params.get('scenario') === 'battle'

const launched = launch({
	target: '#bench',
	game: meleeGame,
	map: benchMap({ bushes: params.has('bushes') }),
	player: RED,
	seed: 7,
	debug: true,
	storagePrefix: 'bench',
	// in a worker, the game's start is the worker's (`bench.worker.ts`), told how many; in the page's thread, here
	...(params.has('worker')
		? { worker: new Worker(new URL('./bench.worker.ts', import.meta.url), { type: 'module' }), workerArgs: { each, battle } }
		: { onStart: (world) => (battle ? battleStart : benchStart)(world, each) })
})
void launched.ready.then((game) => {
	const quality = params.get('quality')
	if (quality) game.settings.set('quality', quality)
	Object.assign(window, { game })
})
