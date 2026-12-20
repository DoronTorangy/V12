import { type Rules, type HotContext, isMadeOf, type ModDef, onNewGameVersion, onNewModVersion, recompose, replaceIn } from '@v12-engine/engine'
import { clientLog } from './log'
import type { GameView } from './view'

/*
 * Hot reload (64): a game's files saved while it runs in the dev server, its rules and its looks taken by the games and
 * editors of the page as they are, without a new page. A game's entry module accepts itself (`hotRules`), and so does
 * its view's (`hotView`); what is live in the page of that game is told (`hotReload`).
 */

/**
 * What is live in the page of a game, to take a new version of it: a game played, an editor
 *
 * @beta
 */
export interface HotTarget {
	/** The game's id: with mods, the base's and theirs (`melee+goldRush`) */
	readonly game: string
	/** The game's rules it plays now, to know what they are made of (a base and mods, `composeGame`) */
	module?(): Rules | null | undefined
	/** Takes a new version of the game's rules: its definitions, the code of what they do, its rules */
	rules?(game: Rules): void
	/** Takes a new version of the game's view: what its types look like, sound like, are pictured as and say */
	view?(view: GameView): void
	/** Takes models' and textures' files that changed on disk (`hotFiles`): loaded anew, and everything drawn with them drawn again */
	files?(changed: ChangedFiles): void | Promise<void>
}

/**
 * The model and texture files that changed on disk, as the dev server tells (`plugin/gameFileEvents.ts`): each by its path
 * in its folder (`models/` or `textures/`, whether the game's own or the shared one), as `ModelDef.src` and a look's `texture`
 * say it
 *
 * @beta
 */
export interface ChangedFiles {
	/** The model files that changed, by path under `models/` */
	models: string[]
	/** The texture files that changed, by path under `textures/` */
	textures: string[]
}

const live = new Set<HotTarget>()

// a new version of a game's rules, or of a mod, taken by its module (`hotRules`, `hotMod`, the engine's: rules pull in
// no client): what is live of a game made of it takes it, made again of its parts where it is made of mods. Heard while
// something is live (the first `hotTarget` asks), not because this module was loaded
let hearing: (() => void) | undefined

/**
 * Everything live in the page made of a game or mod that has a new version takes its rules: the game itself, as it is;
 * a game made of it with mods, made again of its parts as they are now (`recompose`). Throws as making it again does
 */
function takeNewPart(part: Rules | ModDef): void {
	let told = 0
	for (const target of live) {
		const module = target.module?.()
		const plain = 'units' in part && target.game === part.id
		if (!plain && !(module && isMadeOf(module, part))) continue
		target.rules?.(plain ? (part as Rules) : recompose(module!))
		told++
	}
	clientLog.info('hot', `A new version of ${part.id}: ${told} live in the page took it`)
}

/**
 * Puts something live in the page among those told of a new version of its game. Returns what takes it out again
 *
 * @beta
 */
export function hotTarget(target: HotTarget): () => void {
	live.add(target)
	if (!hearing) {
		const offGames = onNewGameVersion((game) => takeNewPart(game))
		const offMods = onNewModVersion((mod) => takeNewPart(mod))
		hearing = () => {
			offGames()
			offMods()
		}
	}
	return () => {
		live.delete(target)
		if (live.size || !hearing) return
		hearing()
		hearing = undefined
	}
}

/**
 * Tells everything live in the page of a game of a new version of its rules, its view, or both: games played with mods
 * on it too, their view being the game's (`melee+goldRush` for `melee`)
 *
 * @beta
 */
export function hotReload(game: string, next: { rules?: Rules; view?: GameView }): void {
	let told = 0
	for (const target of live) {
		if (target.game !== game && !target.game.startsWith(`${game}+`)) continue
		if (next.rules) target.rules?.(next.rules)
		if (next.view) target.view?.(next.view)
		told++
	}
	clientLog.info('hot', `A new version of ${game}'s ${next.rules ? 'rules' : 'view'}: ${told} live in the page took it`)
}

/**
 * Tells everything live in the page that model and texture files changed on disk, as the dev server does when a `.glb` or a
 * picture of the project is saved: the models are loaded anew and everything drawn with them is drawn again, the ground
 * with a changed texture too. Settles once they all have. The editor's Vite plugin puts a call to it in every page of the dev
 * server (the library itself never asks the bundler: `import.meta.hot.on('v12:asset-files', hotFiles)`); a page without it
 * is told by code, a tool's own watcher
 *
 * @beta
 */
export async function hotFiles(changed: Partial<ChangedFiles>): Promise<void> {
	const files: ChangedFiles = { models: changed.models ?? [], textures: changed.textures ?? [] }
	if (!files.models.length && !files.textures.length) return
	let told = 0
	await Promise.all(
		[...live].map(async (target) => {
			if (!target.files) return
			told++
			try {
				await target.files(files)
			} catch (error) {
				clientLog.warn('hot', `${target.game} could not take the changed files`, { error: String(error) })
			}
		})
	)
	clientLog.info('hot', `${files.models.length} models and ${files.textures.length} textures changed: ${told} live in the page took them`)
}

/**
 * A game's view module's new version, taken while it runs, as `hotRules` takes its rules: at its end,
 *
 *     if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'melee', meleeView, module?.meleeView))
 *
 * What its types look like, are pictured as and say is taken by the games and editors of the page; the rest of a view
 * (its HUD, its parts) a new game takes
 *
 * @public
 */
export function hotView(hot: HotContext | undefined, game: string, current: GameView, next: unknown): void {
	if (!next || typeof next !== 'object') return hot?.invalidate(`${game}: its view is not there as it was`)
	try {
		replaceIn(current, next)
		hotReload(game, { view: current })
	} catch (error) {
		clientLog.warn('hot', `${game}'s new view could not be taken while it runs: the page loads again`, { error: String(error) })
		hot?.invalidate()
	}
}
