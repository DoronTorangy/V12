import { checkRules, composeGame, editDistance, createRegistry, type Game, isGame, type Rules, type ModDef } from '@v12-engine/engine'
import { clientLog } from './log'
import type { GameView } from './view'
import { type DeathLook, isAnimationFile, type ModelDef } from './looks'

/**
 * A game with its view fetched (`loadGame`): its rules and how it looks, as one thing. What the client's scenes, a
 * replay and a server's player are handed once a `Game` (`createGame`) is got ready in the page. The rules alone
 * (`rules`) are what a server runs: it never sees the view
 *
 * @beta
 */
export interface LoadedGame {
	/** The id of its rules (`Rules.id`): what a save, a replay and a server call it by */
	readonly id: string
	/** The game's rules, as the hosts run them (`Game.toRules()`) */
	readonly rules: Rules
	/** The game's view: how it looks and sounds on the screen */
	readonly view: GameView
	/**
	 * Its packs of content, by URL (`packs/<id>/pack.json`), fetched before its world is made and composed into it
	 * in this order (`mergePacks`, campaign plan RC6). None when left out
	 */
	readonly contentPacks?: readonly string[]
}

/** The games this page has, by id */
const games = new Map<string, LoadedGame>()
/** The mods this page has, by id: a game played with some is put together again by name (`melee+goldRush`) */
const mods = new Map<string, ModDef>()
/** Each game got ready in the page, once: its view fetched and checked */
const loading = new WeakMap<Game<unknown>, Promise<LoadedGame>>()

/**
 * Gets a game (`createGame`) ready to play in the page: its view fetched (`Game.toView()`), checked against its rules
 * as the game says (`GameInit.checkView`: a warning for each thing that does not fit when left out, an error with all of
 * them with `'throw'`), and the game registered, so that a replay or a server's welcome that names it finds it
 * (`gameById`). Once for a game: what `launch`, `appScenes` and `openEditor` do with the game they are given
 *
 * @beta
 */
export function loadGame(game: Game<unknown>): Promise<LoadedGame> {
	const known = loading.get(game)
	if (known) return known
	const made = game.toView().then((view) => {
		const loaded = loadedGame(game.toRules(), view as GameView, game.contentPacks, game.checkView)
		registerGame(loaded)
		return loaded
	})
	loading.set(game, made)
	// a fetch that failed is tried again the next time it is asked for
	made.catch(() => {
		if (loading.get(game) === made) loading.delete(game)
	})
	return made
}

/**
 * Rules and their view put together as a game, checked against each other (`checkGame`) as `check` says: what
 * `loadGame` makes. Not registered: `registerGame` does that
 *
 * @beta
 */
export function loadedGame(
	rules: Rules,
	view: GameView,
	contentPacks: readonly string[] = [],
	check: 'warn' | 'throw' | false = 'warn'
): LoadedGame {
	const game: LoadedGame = Object.freeze({
		id: rules.id,
		rules,
		view,
		...(contentPacks.length && { contentPacks: [...contentPacks] })
	})
	if (check) {
		const problems = checkGame(game)
		// what is only likely a slip (a unit nothing trains) is said, never thrown
		const errors = problems.filter((problem) => problem.level !== 'warning')
		if (errors.length && check === 'throw') {
			throw new Error(`The game "${game.id}" does not fit together:\n${errors.map((problem) => `- ${problem.message}`).join('\n')}`)
		}
		for (const problem of problems) clientLog.warn('game', `The game "${game.id}": ${problem.message}`, { game: game.id })
	}
	return game
}

/**
 * Something of a game's view that names what its rules do not have
 *
 * @beta
 */
export interface GameProblem {
	/** Where in the view: `units.looks`, `resources`, `icons.abilities` */
	where: string
	/** The id that is not the rules' */
	id: string
	/** What is wrong, with the id that was most likely meant */
	message: string
	/** Only likely a slip, said and never thrown: a unit with a cost that nothing makes (`checkRules`). An error when left out @beta */
	level?: 'error' | 'warning'
}

/**
 * What of a game's view does not fit its rules: a look for a unit type the rules do not have, an icon for an ability
 * that is not there, a resource nobody has. Ids are text to the compiler unless they are named (`defineIds`), so a slip in
 * one would otherwise show as a unit drawn as a box, or not at all. Nothing for a game whose rules cannot be read:
 * making a world of it says what is wrong with those
 *
 * @beta
 */
export function checkGame(game: { rules: Rules; view: GameView }): GameProblem[] {
	const { rules, view } = game
	const problems: GameProblem[] = []
	const of = (list: readonly { id: string }[] | undefined) => (list ?? []).map((def) => def.id)
	const units = of(rules.units)
	const abilities = of(rules.abilities)
	const buffs = of(rules.buffs)
	const items = of(rules.items)
	const check = (where: string, given: object | undefined, known: string[], what: string) => {
		for (const id of Object.keys(given ?? {})) {
			if (known.includes(id)) continue
			const meant = nearest(id, known)
			problems.push({ where, id, message: `${where} has "${id}", which is no ${what} of its rules${meant ? `. Did you mean "${meant}"?` : ''}` })
		}
	}
	check('view.units.looks', view.units.looks, units, 'unit type')
	check('view.hud.resources', view.hud?.resources, of(rules.resources), 'resource')
	check('view.hud.icons.units', view.hud?.icons?.units, units, 'unit type')
	check('view.hud.icons.portraits', view.hud?.icons?.portraits, units, 'unit type')
	check('view.hud.icons.abilities', view.hud?.icons?.abilities, abilities, 'ability')
	check('view.hud.icons.charged', view.hud?.icons?.charged, abilities, 'ability')
	check('view.hud.icons.items', view.hud?.icons?.items, items, 'item')
	check('view.fx.abilities.looks', view.fx?.abilities?.looks, [...abilities, ...buffs], 'ability or buff')
	check('view.sounds.types', view.sounds?.types, units, 'unit type')
	check('view.sounds.abilities', view.sounds?.abilities, abilities, 'ability')
	if (view.hud?.heroStats) {
		let stats: readonly string[] | undefined
		try {
			stats = createRegistry(rules).statKeys
		} catch {
			// rules that cannot be read say so themselves, when a world is made of them
		}
		if (stats) {
			for (const id of view.hud.heroStats) {
				if (stats.includes(id)) continue
				const meant = nearest(id, stats)
				problems.push({
					where: 'view.hud.heroStats',
					id,
					message: `view.hud.heroStats has "${id}", which is no stat of its rules${meant ? `. Did you mean "${meant}"?` : ''}`
				})
			}
		}
	}
	// and the rules against themselves: ids that name nothing, effects nothing handles, requirements in a loop (`checkRules`)
	for (const problem of checkRules(rules))
		problems.push({ where: `rules.${problem.where}`, id: problem.id, message: problem.message, level: problem.level })
	return problems
}

/**
 * What a model file holds, as far as it is known (`checkLooks`): a field left out is not
 * known, and nothing is said of what it would check
 *
 * @beta
 */
export interface ModelFacts {
	/** The clips of the file, by name */
	animations?: readonly string[]
	/** The named meshes of the file, which `ModelDef.node` and `hide` name. Not told of a model that is one mesh */
	parts?: readonly string[]
	/** The nodes of the file, bones too, which `PointDef.at` and `ModelDef.hold` name */
	nodes?: readonly string[]
}

/**
 * The facts of the models in the manifest of `@v12-engine/assets` (its `manifest.json`), by their path under `models/`:
 * what `checkLooks` takes
 *
 * @beta
 */
export function modelFactsOf(manifest: {
	groups: Record<string, { files: Record<string, { kind?: string; animations?: string[]; parts?: string[]; nodes?: string[] }> }>
}): Record<string, ModelFacts> {
	const facts: Record<string, ModelFacts> = {}
	for (const group of Object.values(manifest.groups))
		for (const [path, file] of Object.entries(group.files)) {
			if (file.kind !== 'model' || !path.startsWith('models/')) continue
			facts[path.slice('models/'.length)] = {
				animations: file.animations ?? [],
				...(file.parts && { parts: file.parts }),
				...(file.nodes && { nodes: file.nodes })
			}
		}
	return facts
}

/**
 * What of a game's looks names a clip, a part or a node its model does not have: a clip in `animations`, `casts` or a
 * death, a `node` or `hide` that is no part of the file, a point or a held model at a node there is none of. Wrong, any
 * of them is drawn as if not said, without a word. A model without facts is left alone, as is a field the facts do not
 * tell. Each as a `GameProblem`, `where` naming the look: `view.units.looks.knight.model.animations.walk`
 *
 * @beta
 */
export function checkLooks(view: Pick<GameView, 'units'>, models: Readonly<Record<string, ModelFacts>>): GameProblem[] {
	const problems: GameProblem[] = []
	const say = (where: string, id: string, what: string, known: readonly string[]) => {
		const meant = nearest(id, known)
		problems.push({ where, id, message: `${where} is "${id}", which is no ${what} of its model${meant ? `. Did you mean "${meant}"?` : ''}` })
	}
	const clip = (where: string, id: string | undefined, facts: ModelFacts) => {
		if (id !== undefined && facts.animations && !facts.animations.includes(id) && !isAnimationFile(id)) say(where, id, 'clip', facts.animations)
	}
	const look = (at: string, model: ModelDef) => {
		const facts = models[model.src]
		if (!facts) return
		for (const [kind, id] of Object.entries(model.animations ?? {})) clip(`${at}.animations.${kind}`, id, facts)
		// an empty name is no clip: the ability goes off without a gesture, and is said so
		for (const [ability, id] of Object.entries(model.casts ?? {})) if (id !== '') clip(`${at}.casts.${ability}`, id, facts)
		if (model.node !== undefined && facts.parts && !facts.parts.includes(model.node)) say(`${at}.node`, model.node, 'part', facts.parts)
		model.hide?.forEach((id, index) => {
			if (facts.parts && !facts.parts.includes(id)) say(`${at}.hide[${index}]`, id, 'part', facts.parts)
		})
		// a place is a point of the model or, when the file's nodes are known, one of them
		const places = new Set([...Object.keys(model.points ?? {}), ...(facts.nodes ?? [])])
		const place = (where: string, id: string | undefined, onlyPoints: boolean) => {
			if (id === undefined || !facts.nodes || places.has(id)) return
			say(where, id, onlyPoints ? 'node' : 'point or node', [...places])
		}
		for (const [name, point] of Object.entries(model.points ?? {})) place(`${at}.points.${name}.at`, point.at, true)
		model.hold?.forEach((held, index) => place(`${at}.hold[${index}].at`, held.at, false))
		model.lights?.forEach((light, index) => place(`${at}.lights[${index}].at`, light.at, false))
	}
	for (const [type, visual] of Object.entries(view.units.looks ?? {})) {
		if (!visual) continue
		const at = `view.units.looks.${type}`
		if (visual.model) look(`${at}.model`, visual.model)
		for (const [name, model] of Object.entries(visual.looks ?? {})) look(`${at}.looks.${name}`, model)
		if (typeof visual.baked === 'object' && visual.baked.model) look(`${at}.baked.model`, visual.baked.model)
		// a death clip is the model's
		const death: DeathLook | undefined = visual.death
		const facts = visual.model && models[visual.model.src]
		if (facts && death && typeof death === 'object') {
			clip(`${at}.death.clip`, death.clip, facts)
			for (const [how, each] of Object.entries(death.how ?? {})) clip(`${at}.death.how.${how}.clip`, each.clip, facts)
		}
	}
	return problems
}

/** The id of a list closest to one that is not in it, when one is close enough to have been meant */
function nearest(id: string, known: readonly string[]): string | undefined {
	let best: string | undefined
	let least = Math.max(2, Math.floor(id.length / 3)) + 1
	for (const other of known) {
		const distance = editDistance(id.toLowerCase(), other.toLowerCase())
		if (distance < least) {
			least = distance
			best = other
		}
	}
	return best
}

/**
 * Has the page know a game by its id, in the place of one of the same id
 *
 * @beta
 */
export function registerGame(game: LoadedGame): void {
	games.set(game.id, game)
}

/**
 * Has the page forget a game. Whether it knew it
 *
 * @internal
 */
export function unregisterGame(id: string): boolean {
	return games.delete(id)
}

/**
 * Has the page know a mod by its id, for games played with it to be put together again by name
 *
 * @beta
 */
export function registerMod(mod: ModDef): void {
	mods.set(mod.id, mod)
}

/**
 * The games the page knows, in the order they were defined
 *
 * @internal
 */
export const knownGames = (): LoadedGame[] => [...games.values()]

/**
 * The game that goes by an id: one the page knows, or one of them with mods on it (`melee+goldRush`, as
 * `composeGame` names it), put together again the same, with the look of the game under the mods. Nothing for a game
 * or a mod the page does not have
 *
 * @beta
 */
export function gameById(id: string): LoadedGame | undefined {
	const known = games.get(id)
	if (known) return known
	const [base, ...modIds] = id.split('+')
	const game = games.get(base)
	if (!game || modIds.length === 0) return undefined
	const used = modIds.map((modId) => mods.get(modId))
	if (used.some((mod) => !mod)) return undefined
	return { id, rules: composeGame(game.rules, used as ModDef[]), view: game.view }
}

/**
 * A game with mods on it: its rules composed with them (`composeGame`), its look as it was. Not registered: it is found by its name anyway, once the mods are known
 *
 * @internal
 */
export function mergeMods(game: LoadedGame, used: ModDef[]): LoadedGame {
	if (used.length === 0) return game
	const rules = composeGame(game.rules, used)
	return { id: rules.id, rules, view: game.view }
}

/**
 * The rules of every game the page knows, by id: what `connect` takes to play whatever game a host says it runs.
 * Read as it is asked, so games defined later are in it
 *
 * @beta
 */
export const knownRules = (): Record<string, Rules> => Object.fromEntries([...games].map(([id, game]) => [id, game.rules]))

/**
 * A game as a host of the page is given it, got ready: a `Game` (`createGame`) loaded (`loadGame`), or one loaded
 * already (`LoadedGame`) registered as it is
 *
 * @internal
 */
export function readyGame(game: Game<unknown> | LoadedGame): Promise<LoadedGame> {
	if (isGame(game)) return loadGame(game)
	registerGame(game)
	return Promise.resolve(game)
}

/**
 * What a game a host is given is called: a `Game`'s name, a loaded one's rules' name
 *
 * @internal
 */
export const gameName = (game: Game<unknown> | LoadedGame): string => (isGame(game) ? game.name : game.rules.name)
