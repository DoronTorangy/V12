import type { SavedGameSummary } from './saves'
import type { SavesController } from './screens/saves'

/*
 * Saves the game makes by itself, and the player's one key save (campaign plan SV1): every so many seconds of the
 * game, kept under a few names that are used again in turn, and the quick save on its key, loaded again on another
 */

/**
 * A game that saves by itself (`GameScene.saves.autosave`, `SaveControls.autosave`): every `every` seconds of the
 * game (not of the clock on the wall: a paused game does not save), once as it starts with `atStart`, kept as `keep`
 * saves named `Autosave 1`, `Autosave 2`… the oldest made again in its place
 *
 * @beta
 */
export interface AutosaveOptions {
	/** Seconds of the game between two: 300 when left out */
	every?: number
	/** Saved once as the game starts too (not a game loaded from a save) */
	atStart?: boolean
	/** How many are kept: 3 when left out */
	keep?: number
}

/**
 * What the saves the game makes by itself are called, the `n`th of them: `Autosave 1`
 *
 * @beta
 */
export const autosaveName = (n: number): string => `Autosave ${n}`

/**
 * What the player's one key save is called (the `game.quickSave` key, F5): made again in its place each time
 *
 * @beta
 */
export const QUICK_SAVE = 'Quick save'

/** The newest save of a name, or nothing */
const newest = (list: readonly SavedGameSummary[], name: string): SavedGameSummary | undefined =>
	list.filter((saved) => saved.name === name).sort((a, b) => b.at - a.at)[0]

/** Saves the game under a name, and takes away the ones that had it before: one save of a name at a time */
export async function saveInPlace(saves: SavesController, name: string): Promise<SavedGameSummary | undefined> {
	if (!saves.canSave()) return undefined
	await saves.refresh()
	const before = saves.list().filter((saved) => saved.name === name)
	const saved = await saves.save(name)
	if (saved) for (const old of before) await saves.remove(old.id)
	return saved
}

/** Opens the newest quick save; the words of why not, or nothing when it is being opened */
export async function quickLoad(saves: SavesController): Promise<string | undefined> {
	await saves.refresh()
	const saved = newest(saves.list(), QUICK_SAVE)
	if (!saved) return 'There is no quick save'
	return saves.load(saved.id)
}

/**
 * Saves the game by itself as the options say, looking every `check` milliseconds at the seconds of the game (`seconds`).
 * Gives back what stops it
 *
 * @internal
 */
export function startAutosave(saves: SavesController, options: AutosaveOptions, seconds: () => number, check = 1000, loaded = false): () => void {
	const every = options.every && options.every > 0 ? options.every : 300
	const keep = Math.max(1, Math.floor(options.keep ?? 3))
	let made = 0
	let busy = false
	// a game loaded from a save goes on from where it was: its next autosave is a whole `every` from there
	let next = options.atStart && !loaded ? 0 : seconds() + every
	const look = () => {
		if (busy || seconds() < next || !saves.canSave()) return
		busy = true
		next = seconds() + every
		const name = autosaveName((made++ % keep) + 1)
		void saveInPlace(saves, name).finally(() => (busy = false))
	}
	const timer = setInterval(look, check)
	look()
	return () => clearInterval(timer)
}

/**
 * Saves in the order a list of them shows them: the quick save, then the autosaves, newest first, then the rest as
 * they were (newest first)
 *
 * @internal
 */
export function madeByItself(list: readonly SavedGameSummary[]): SavedGameSummary[] {
	const rankOf = (saved: SavedGameSummary) => (saved.name === QUICK_SAVE ? 0 : /^Autosave( \d+)?$/.test(saved.name) ? 1 : 2)
	const own = (rank: number) => list.filter((saved) => rankOf(saved) === rank)
	return [...own(0), ...own(1).sort((a, b) => b.at - a.at), ...own(2)]
}
