/**
 * The dev sandbox's worker: its simulation off the page's thread (S54), so that a tick of a full map (2 ms of 5,800
 * entities, 30 times a second) is not a frame of the page's that came late. The sandbox's world made here
 * (`devWorld`), on melee with the sandbox's own commands; the page is told who sits where (`about`), which it cannot
 * look up in a world that is not its own. With mods, and for the browser specs, the sandbox is played in the page
 * (`scenes/dev.ts`)
 */
import { composeGame, serveWorld } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { devAbout, devWorld, type DevWorldArgs } from './devWorld'
import { sandboxTools } from './sandboxCommands'
import type { Ground } from './sandboxWorld'

/** The ground of the world made last: who plays it, and what the page is told of it */
let ground: Ground | undefined

serveWorld(composeGame(melee, [sandboxTools]), {
	world: async ({ rules, args }) => {
		ground = await devWorld(rules, (args ?? {}) as DevWorldArgs)
		return ground.world
	},
	player: () => ground!.human,
	about: () => devAbout(ground!),
	// hot reload: the page's game took a new version, and the worker has none of its own. The game imported anew, as the
	// dev server has it now (only ever asked for there)
	reload: (version) =>
		import(/* @vite-ignore */ `../games/melee/index.ts?t=${version}`).then((module: typeof import('#example/games/melee/index')) =>
			composeGame(module.melee, [sandboxTools])
		)
})
