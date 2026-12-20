import { readFileSync } from 'node:fs'
import type { Rules } from '#engine/game'
import { composeGame } from '#engine/mods'
import { checkPackSchema, PackError, packFromJson, type PackMod } from '#engine/packs'
// the pack's schema, in the server's bundle: a server reads packs where a page fetches it with them
import packSchema from '../pack.schema.json'

/*
 * A server's packs of content (campaign plan RC6): read from its files, in the order they are named, and composed
 * into the game before any room is made. The host's packs are the game's: a player whose page has others is told as
 * they join (the welcome names the game, `melee+<pack>`, and its hash).
 */

/**
 * The packs of content of a server, read from their files (`packs/<id>/pack.json`) in the order named: that order is
 * the game's, as a page's `createGame({ contentPacks })` is
 *
 * @beta
 */
export function readPacks(files: readonly string[]): PackMod[] {
	return files.map((file) => {
		const text = readFileSync(file, 'utf8')
		const pack = packFromJson(text, file)
		const wrong = checkPackSchema(JSON.parse(text), packSchema)
		if (wrong) throw new PackError(`${file}: ${wrong}`)
		return pack
	})
}

/**
 * A server's game with its packs of content composed in (`readPacks`, `composeGame`): the game as is with none
 *
 * @beta
 */
export function mergePackFiles(game: Rules, files: readonly string[]): Rules {
	return files.length ? composeGame(game, readPacks(files)) : game
}
