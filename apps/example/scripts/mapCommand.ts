/**
 * Maps from the command line in the repository (`npm run map …`): the client's map command (`@v12-engine/editor/map-command`,
 * what `v12 map` runs in a project) with the example's game and its maps' folder. See the command for what it does.
 *
 * Options go after `--`, which npm keeps for itself otherwise: `npm run map -- picture a.vgmap.json a.png --scale 4`
 */
import { join, resolve } from 'node:path'
import { mapCommand, type MapScript } from '@v12-engine/editor/map-command'
import { melee } from '../src/games/melee'
import { bayGenerator } from '../src/games/melee/bay'
import { meleeView } from '../src/games/melee/view'

export type { MapScript }

const root = resolve(import.meta.dirname, '..')

/** Runs a command, given what comes after `npm run map`. Returns the exit code */
export function main(args: string[], load: (path: string) => Promise<unknown>): Promise<number> {
	return mapCommand(args, {
		games: { melee: { module: melee, view: meleeView, generators: { bay: bayGenerator } } },
		mapsOf: (game) => join(root, 'src/games', game, 'maps'),
		load,
		name: 'npm run map',
		root
	})
}
