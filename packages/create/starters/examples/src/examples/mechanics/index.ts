/**
 * The core mechanics' examples on the rules' side: their list entries, maps and starts, and what they add to the game
 * (`ExampleCategory`). Each example is a file of its own here: its units, its commands and its start
 */
import type { Game } from '@v12-engine/engine'
import type { ExampleCategory } from '../define'
import { battle, charge, resetBattle } from './battle'
import { damage, fire, plated, resetDamage, sorceress, warded } from './damage'
import { cross, crossbowman, flyIn, flying, gryphon, resetFlying } from './flying'
import { formations, march, scatter } from './formations'
import { climb, highGround, resetHighGround, underCliff } from './highGround'
import { crate, maze, newMaze, run } from './maze'
import { ordersExample, raid, resetOrders, resume, stopAll } from './orders'
import { selection } from './selection'
import { fellTrees, resetWood, walkPath, woodPath } from './woodPath'

export { ranks } from './battle'

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		for (const unit of [crate, plated, warded, sorceress, gryphon, crossbowman]) game.unit(unit)
		for (const command of [
			charge,
			resetBattle,
			march,
			scatter,
			run,
			newMaze,
			climb,
			underCliff,
			resetHighGround,
			walkPath,
			fellTrees,
			resetWood,
			raid,
			stopAll,
			resume,
			resetOrders,
			fire,
			resetDamage,
			cross,
			flyIn,
			resetFlying
		])
			game.command(command)
	},
	examples: [battle, selection, formations, maze, ordersExample, highGround, woodPath, damage, flying]
}
