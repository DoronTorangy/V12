/**
 * Melee's worker, for the page that launches it with its simulation off the page's thread (`launch.html?worker`,
 * S54). What a game's worker file is: the game's rules, and how its world is made, which `launch` is given as `world`
 * when the world is the page's
 */
import { serveWorld } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { PLAYER, sandboxGame } from './sandbox'

serveWorld(melee, {
	world: ({ rules }) => sandboxGame(rules),
	player: () => PLAYER,
	// hot reload: the page's game took a new version, and the worker has none of its own. The game imported anew, as the
	// dev server has it now (only ever asked for there)
	reload: (version) =>
		import(/* @vite-ignore */ `../games/melee/index.ts?t=${version}`).then((module: typeof import('#example/games/melee/index')) => module.melee)
})
