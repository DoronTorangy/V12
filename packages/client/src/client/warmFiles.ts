/*
 * A game's files fetched ahead of it (LD3, `app.warm`), with no canvas and no client: into the browser's cache, or what is
 * kept between visits (`GameView.files.keepFiles`), from which the game then has them at once. Nothing of Babylon here.
 */
import type { GameMap, Rules } from '@v12-engine/engine'
import { Assets, KeptFiles } from './assets'
import { scopedSounds, scopedTypes, typesOfMap, type UnitLookup } from './lookFiles'
import { modelsOfLook } from './lookModels'
import { preloadOf } from './sounds'
import { type GameView, soundsOf } from './view'

/** Files fetched at once: what the page is doing goes on beside them */
const AT_ONCE = 4

/** What to fetch of a game: its view, its map, its rules */
export interface WarmedGame {
	view: GameView
	map?: GameMap
	rules: Pick<Rules, 'units' | 'startingBase'>
	/** Where its files are, as the game is told (`GameClientOptions.assets`) */
	assets?: { base?: string } | Assets | undefined
}

/** What is said to `warmFiles`: the map as a scene has it, which may be made from what it is opened with, or none at all */
export interface WarmedScene extends Omit<WarmedGame, 'map'> {
	map?: GameMap | 'none' | ((args: never) => GameMap | Promise<GameMap>) | undefined
	args: object
}

/** The addresses of the files a game wants first (`GameView.files.preload`): the models and sounds of what its map has */
export async function filesToWarm(game: WarmedGame, assets: Assets): Promise<string[]> {
	const { view, map, rules } = game
	await assets.ready
	const defs = new Map(rules.units.map((def) => [def.id, def]))
	const unit: UnitLookup = (type) => defs.get(type)
	const start = rules.startingBase && 'hall' in rules.startingBase ? rules.startingBase : undefined
	const seeds = typesOfMap(map, start)
	const later = new Set(view.files?.later)
	const asked = view.files?.preload
	const scope = typeof asked === 'object' ? new Set(asked) : asked === 'all' || !seeds.size ? undefined : scopedTypes(seeds, unit)
	const models = Object.entries(view.units?.looks ?? {}).flatMap(([type, look]) =>
		later.has(type) || (scope && !scope.has(type)) ? [] : modelsOfLook(look, (src) => ({ src, scale: 1 }))
	)
	const { now } = preloadOf(soundsOf(view), view.sounds?.preload ?? (scope && scopedSounds(view, scope, unit)))
	const sounds = now.flatMap((name) => {
		const count = assets.soundCount(name)
		return Array.from({ length: count }, (_, take) => assets.soundUrl(name, count > 1 ? take + 1 : undefined))
	})
	return [...new Set([...models.map((model) => assets.modelUrl(model.src)), ...sounds])]
}

/** Fetches a game's files ahead (`filesToWarm`), a few at a time. Settles once all are there or did not come: what did not, the game says as it loads it */
export async function warmFiles(scene: WarmedScene): Promise<void> {
	if (scene.map === 'none') return
	const map = typeof scene.map === 'function' ? await scene.map(scene.args as never) : scene.map
	const game: WarmedGame = { view: scene.view, rules: scene.rules, assets: scene.assets, ...(map && { map }) }
	const given = game.assets
	const assets = given instanceof Assets ? given : new Assets(game.view.files?.assets, given?.base)
	if (game.view.files?.keepFiles && !assets.kept) assets.kept = new KeptFiles(game.view.files.keepFiles)
	const files = await filesToWarm(game, assets)
	let next = 0
	const fetcher = async () => {
		while (next < files.length) {
			const file = files[next++]!
			await assets
				.fetchFile(file)
				.then((response) => response.arrayBuffer())
				.catch(() => undefined)
		}
	}
	await Promise.all(Array.from({ length: AT_ONCE }, fetcher))
}
