/**
 * The worker of the fight to measure with (`bench.html?worker=1`): the simulation off the page's thread (S54). What a
 * game's worker file is: the game's rules, and its code that runs on the world
 */
import { serveWorld } from '@v12-engine/engine'
import { melee } from 'example/src/games/melee/index'
import { battleStart, benchStart } from './scenario'

serveWorld(melee, {
	onStart: (world, { args }) => {
		const { each, battle } = args as { each: number; battle?: boolean }
		;(battle ? battleStart : benchStart)(world, each)
	}
})
