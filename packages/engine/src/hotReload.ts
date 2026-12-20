import { defineEngineEvent } from './events'
import { createRegistry, type Rules } from './game'
import { redefinitions, restoreRedefinitions } from './gameData'
import { rootLogger } from './log'
import type { ModDef } from './mods'
import type { World } from './world'

/**
 * A world took a new version of its game while it ran (`reloadGame`, hot reload): what the rules hear
 * (`world.events.on(gameReloaded, …)`), and every screen (`GameView.on`), to make again what it made of the old one
 *
 * @beta
 */
export const gameReloaded = defineEngineEvent<{ game: string }>({ id: 'core.gameReloaded', replicate: 'everyone' })

/**
 * Puts a new version of a world's game into it while it runs, as a game's files are saved during development (hot
 * reload): its unit types, abilities, buffs, items, upgrades and races, the code of their effects and of its orders,
 * and its rules. What `world.redefine` changed while it ran stays over them, and its units take their types as they
 * are now. What the world was made of otherwise (its systems, hooks, components, resources) is not: a change to those
 * wants a new game, which is said (`hotRules` loads the page again for one). Throws for another game, or a module that is no game (as `createRegistry`)
 *
 * @beta
 */
export function reloadGame(world: World, game: Rules): void {
	const { registry } = world
	if (game.id !== registry.game) throw new Error(`The world plays "${registry.game}", not "${game.id}"`)
	registry.takeFrom(createRegistry(game))
	// what was changed while it ran, over the new version (looked at, not made: a world nothing was changed of has none)
	if (world.states.has(redefinitions)) restoreRedefinitions(registry, world.state(redefinitions))
	world.retype()
	// the score's stats, as the new version counts them
	world.score.listen()
	// what the game does of its own as it takes a new version: what it made of the old one, made again
	try {
		game.onReload?.(world)
	} catch (error) {
		world.log.error('game', `${game.id}'s onReload threw: ${error instanceof Error ? error.message : String(error)}`)
	}
	world.log.info(
		'game',
		`Took a new version of ${game.name ?? game.id}: its definitions and rules (its systems and hooks are the game's as it began)`
	)
	world.events.emit(gameReloaded, { game: game.id })
}

/**
 * What a module's `import.meta.hot` gives for hot reload, as Vite has it: what loads the page again
 *
 * @beta
 */
export interface HotContext {
	/** Asks Vite to load the page again, with the reason given; called when a new module cannot be taken by the running game */
	invalidate(message?: string): void
}

/** What of a game a running world keeps as it was made (`reloadGame`): a new version that changes any loads the page again */
const NOT_RELOADED = [
	'systems',
	'withoutSystems',
	'hooks',
	'withoutHooks',
	'components',
	'resources'
] as const satisfies readonly (keyof Rules)[]

/**
 * What a part of a game is, in words, to tell a new version's from the old: its code by its source, its data by its
 * values, so that a module evaluated again with the same code is the same
 */
function shapeOf(value: unknown, depth = 0, seen = new Set<object>()): string {
	if (typeof value === 'function') return `f:${String(value)}`
	if (value === null || typeof value !== 'object') return value === undefined ? 'u' : JSON.stringify(value)
	if (seen.has(value) || depth > 8) return '…'
	seen.add(value)
	const shape = Array.isArray(value)
		? `[${value.map((each) => shapeOf(each, depth + 1, seen)).join(',')}]`
		: `{${Object.keys(value)
				.sort()
				.map((key) => `${key}:${shapeOf((value as Record<string, unknown>)[key], depth + 1, seen)}`)
				.join(',')}}`
	seen.delete(value)
	return shape
}

/** Who hears of a new version of a game's rules or of a mod: the client, which tells the games and editors of the page */
const listeners = new Set<(game: Rules) => void>()
const modListeners = new Set<(mod: ModDef) => void>()

/**
 * Hears of every new version of a game's rules taken in the page (`hotRules`). Returns what stops it
 *
 * @beta
 */
export function onNewGameVersion(listener: (game: Rules) => void): () => void {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

/**
 * Hears of every new version of a mod taken in the page (`hotMod`). Returns what stops it
 *
 * @beta
 */
export function onNewModVersion(listener: (mod: ModDef) => void): () => void {
	modListeners.add(listener)
	return () => modListeners.delete(listener)
}

/**
 * A mod's module's new version, taken while it runs (hot reload), as `hotRules` takes a game's: at its end,
 *
 *     if (import.meta.hot) import.meta.hot.accept((module) => hotMod(import.meta.hot, goldRush, module?.goldRush))
 *
 * The mod given is made the new one in place, and every game of the page played with it is made again of its parts as
 * they are now (`recompose`) and takes that. What does not go (no new module, another mod, mods that no longer go
 * together) loads the page again
 *
 * @beta
 */
export function hotMod(hot: HotContext | undefined, current: ModDef, next: unknown): void {
	const mod = next as ModDef | undefined
	if (!mod || typeof mod !== 'object' || mod.id !== current.id) return hot?.invalidate(`${current.id}: its module is not there as it was`)
	try {
		replaceIn(current, mod)
		for (const listener of modListeners) listener(current)
	} catch (error) {
		rootLogger.warn('game', `The mod ${current.id}'s new version could not be taken while it runs: the page loads again`, { error: String(error) })
		hot?.invalidate()
	}
}

/**
 * Puts what `next` has into `current`, in its place: everything that holds `current` has the new version
 *
 * @beta
 */
export function replaceIn(current: object, next: object): void {
	for (const key of Object.keys(current)) if (!(key in next)) delete (current as Record<string, unknown>)[key]
	Object.assign(current, next)
}

/**
 * A game's entry module's new version, taken while it runs (hot reload). At the module's end, the call to Vite written
 * out as it is (Vite finds a module that takes its own new versions by it):
 *
 *     if (import.meta.hot) import.meta.hot.accept((module) => hotRules(import.meta.hot, melee, module?.melee))
 *
 * As it or a file it reads (its units, its `data.json`) is saved in the dev server, the module given is made the new
 * one in place, so that what holds it has the new one, and the games and editors of the page playing it take its
 * definitions and rules (`reloadGame`, through `onNewGameVersion`). What does not go loads the page again, saying why
 * (`hot.invalidate(reason)`): no new module, another game, a component defined another way, or a change to what a
 * running world keeps as it was made (its `systems`, `hooks`, `components`, `resources`, and `withoutSystems` and
 * `withoutHooks`, compared by their code and values). No client is pulled into the rules, which a server reads too
 *
 * @public
 */
export function hotRules(hot: HotContext | undefined, current: Rules, next: unknown): void {
	const game = next as Rules | undefined
	if (!game || typeof game !== 'object' || game.id !== current.id) return hot?.invalidate(`${current.id}: its module is not there as it was`)
	// what a running world keeps as it was made: changed, only a new game has it
	const kept = NOT_RELOADED.filter((key) => shapeOf(current[key]) !== shapeOf(game[key]))
	if (kept.length) return hot?.invalidate(`${current.id}: its ${kept.join(', ')} changed, which a running game does not take`)
	try {
		replaceIn(current, game)
		for (const listener of listeners) listener(current)
	} catch (error) {
		rootLogger.warn('game', `${current.id}'s new version could not be taken while it runs: the page loads again`, { error: String(error) })
		hot?.invalidate()
	}
}
