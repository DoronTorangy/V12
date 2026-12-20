import { checkPackSchema, composeGame, PackError, packFromJson, type PackMod } from '@v12-engine/engine'
import { layFiles } from './files/viewFile'
import { type LoadedGame, registerGame } from './game'
import type { GameView } from './view'

/*
 * A game's packs of content in the page (campaign plan RC6, `createGame({ contentPacks })`): fetched before its world is
 * made, checked against the pack's schema (fetched with them: a game without packs carries none of it), and composed
 * into the game in the order named; their looks laid over its view.
 */

/** A game with its packs, made once a game: every game of it got ready in the page plays the same */
const made = new WeakMap<LoadedGame, Promise<LoadedGame>>()

/**
 * A game with its packs of content composed in (`LoadedGame.contentPacks`): the rules as `composeGame` makes them of the packs
 * (`melee+gnomes`, known to the page by that id), the view with their looks laid over it. The game as it is with
 * none. `progress` is told of each pack fetched. Throws `PackError` for a pack that is not one, saying which and where
 *
 * @beta
 */
export function mergePacks(
	game: LoadedGame,
	progress?: (done: number, total: number) => void,
	fetchText: (url: string) => Promise<string> = fetchPack
): Promise<LoadedGame> {
	if (!game.contentPacks?.length) return Promise.resolve(game)
	let making = made.get(game)
	if (!making) {
		making = compose(game, game.contentPacks, progress, fetchText)
		made.set(game, making)
		// a pack that could not be had is tried again the next time
		making.catch(() => made.delete(game))
	}
	return making
}

async function compose(
	game: LoadedGame,
	urls: readonly string[],
	progress: ((done: number, total: number) => void) | undefined,
	fetchText: (url: string) => Promise<string>
): Promise<LoadedGame> {
	let done = 0
	progress?.(0, urls.length)
	const [texts, schema] = await Promise.all([
		Promise.all(
			urls.map(async (url) => {
				const text = await fetchText(url)
				progress?.(++done, urls.length)
				return text
			})
		),
		import('@v12-engine/engine/schemas/pack.schema.json').then((module) => (module as { default: object }).default)
	])
	const mods: PackMod[] = texts.map((text, at) => {
		const mod = packFromJson(text, urls[at])
		const wrong = checkPackSchema(mod.pack, schema)
		if (wrong) throw new PackError(`${urls[at]}: ${wrong}`)
		return mod
	})
	// their looks over the game's, as a looks.json is laid (the file's reader fetched only for a pack that has some)
	let view: GameView = game.view
	const looked = mods.filter((mod) => mod.pack.looks)
	if (looked.length) {
		const { LOOKS_FILE } = await import('./looksFile')
		for (const mod of looked) view = layFiles(view, [[LOOKS_FILE, mod.pack.looks]])
	}
	const rules = composeGame(game.rules, mods)
	const named: LoadedGame = Object.freeze({ id: rules.id, rules, view })
	// a replay or a server's welcome that names the game with its packs finds it
	registerGame(named)
	return named
}

/** A pack's file, as the page has it */
async function fetchPack(url: string): Promise<string> {
	const answer = await fetch(url)
	if (!answer.ok) throw new PackError(`${url}: could not be had (${answer.status} ${answer.statusText})`)
	return answer.text()
}
