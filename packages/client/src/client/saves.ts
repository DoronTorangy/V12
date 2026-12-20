import { type Store, indexedStore } from './store'
import { type KeptStorage, pageStorage } from './storage'
import {
	decodeSave,
	encodeSave,
	type Message,
	type Registry,
	SaveError,
	type SaveHeader,
	saveHeader,
	saveProblem,
	type SaveRefusal,
	saveWorld,
	type World,
	type WorldSave
} from '@v12-engine/engine'

/**
 * Games saved in this browser, to go on with later: the world as it was (`saveWorld`), where it was played (`scene`: a
 * scene of an app, or whatever a page calls the place it launches a game from) and what that was opened with, so that
 * loading it opens the same place from the save. In IndexedDB, as a world is too big for `localStorage`; in a
 * database of its own, apart from the editor's
 *
 * @beta
 */
export interface SavedGame<A extends object = Record<string, unknown>> {
	/** The save's id: the key it is kept under */
	id: string
	/** What the player called it, or what it was called for them: the mission and the time in it */
	name: string
	/**
	 * The game it is of, by id (`Rules.id`): two apps on one origin may have scenes of the same name, and a save
	 * is only listed by its own game. Saves from before it have none
	 */
	game?: string
	/** The scene it was played in, and what that was opened with, the save itself apart */
	scene: string
	/** What the scene was opened with, so that loading the save opens the same place */
	args: A
	/** Milliseconds since 1970 */
	at: number
	/** Seconds of the game it was saved at */
	seconds: number
	/**
	 * What the save says of how old it is (`saveHeader`: its format, its game's version of saves, the rules it was made
	 * with), kept beside it so that a list knows whether the game still loads it without reading the world. Saves from
	 * before it have none
	 */
	header?: SaveHeader
	/**
	 * A picture of the game as it was saved, for the lists of saves (campaign plan SV2): a small JPEG as a data URL, 320
	 * pixels wide. Kept with the summary, without the world. None where there was no screen to take it of
	 */
	picture?: string
	/**
	 * A checkpoint of a mission's rules (`world.checkpoint`, campaign plan SV3), not a save the player or the game
	 * made: one a mission, made again in its place (`checkpointId`), kept apart from the lists of saves. None for a save
	 */
	kind?: 'checkpoint'
	/** A checkpoint's words, as the rules gave them: what "Retry from …" says */
	label?: Message
	/** The world, as `encodeSave` writes it */
	save: string
}

/**
 * Why a save in a list is not one to load: the engine's reason, and its words for it, which are a developer's (`SaveError`)
 *
 * @beta
 */
export interface SaveProblem {
	/** Why the engine refused to load the save, see `SaveRefusal` */
	reason: SaveRefusal
	/** The engine's words for it, which are a developer's, not the player's */
	message: string
}

/**
 * A saved game without the world in it: what a list of them shows. `problem` is there for one the game no longer
 * loads (`listSaves`, asked with the game's registry): shown with why, not hidden
 *
 * @beta
 */
export type SavedGameSummary<A extends object = Record<string, unknown>> = Omit<SavedGame<A>, 'save'> & { problem?: SaveProblem }

/**
 * What a player is told of a save that is not loaded, as a message: the reason of a `SaveProblem`, or what loading it
 * threw (a `SaveError`, or anything else). The words are the client's (`wordsFor`), or the game's own under the same
 * key (`GameView.hud.messages`: `save.newer`, `save.noWay`, `save.rules`, `save.missing`, `save.ground`, `save.game`, `save.notASave`,
 * `save.failed`)
 *
 * @beta
 */
export const saveRefused = (why: SaveRefusal | unknown): Message => ({
	key: `save.${typeof why === 'string' ? why : why instanceof SaveError ? why.reason : 'failed'}`
})

/**
 * The saves kept in this browser when a game gives no store: a database of their own under the app's name
 * (`KeptStorage.database('saves')`, `storage` its runtime's; the page's when left out)
 *
 * @beta
 */
export const browserSaves = (storage: KeptStorage = pageStorage): Store<SavedGame> => indexedStore<SavedGame>('saves', 'saves', 'save', storage)

/**
 * Saves a world being played somewhere (`scene`), under a name, with what the place was opened with (plain data: what
 * cannot be kept, a save or a map handed over, is left out by whoever calls). What was saved
 *
 * @beta
 */
export async function saveGame<A extends object>(
	/** The world, or a save of it made already (a game in a worker's, `session.can.saves.save()`) */
	world: World | WorldSave,
	scene: string,
	args: A,
	name: string,
	store: Store<SavedGame<A>> = browserSaves() as Store<SavedGame<A>>,
	options: { picture?: string } = {}
): Promise<SavedGameSummary<A>> {
	const save = 'registry' in world ? saveWorld(world) : world
	const saved: SavedGame<A> = {
		id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
		name,
		game: save.game,
		scene,
		args: structuredClone(args),
		at: Date.now(),
		seconds: Math.round(save.tick / save.tickRate),
		header: saveHeader(save),
		...(options.picture && { picture: options.picture }),
		save: encodeSave(save)
	}
	await store.write(saved)
	const { save: _, ...summary } = saved
	return summary
}

/**
 * The games saved in this browser, newest first: all of them, or those of some scenes, of a game. Asked with the
 * game's registry (`session.registry`, `createRegistry(rules)`) and not its id alone, each says whether the game still
 * loads it (`SavedGameSummary.problem`): one saved by a newer version of the game, or by a version the game has no
 * step from (`Rules.saves`), is listed with why. That is as far as a save's header tells: what only the whole
 * save says is found as it is loaded (`updateSave`, `loadWorld`), which throws a `SaveError` with the same reasons
 *
 * @beta
 */
export async function listSaves(
	scenes?: readonly string[],
	game?: string | Registry,
	store: Store<SavedGame> = browserSaves()
): Promise<SavedGameSummary[]> {
	const registry = typeof game === 'object' ? game : undefined
	const id = registry ? registry.game : (game as string | undefined)
	// the store's heads when it keeps them apart: no world is read to show a list
	const all = (await (store.heads ? store.heads() : store.list())) as SavedGame[]
	return all
		.filter((saved) => saved.kind !== 'checkpoint')
		.filter((saved) => !scenes || scenes.includes(saved.scene))
		.filter((saved) => !id || saved.game === undefined || saved.game === id)
		.sort((a, b) => b.at - a.at)
		.map(({ save: _, ...summary }) => {
			const refused = registry && summary.header && saveProblem(summary.header, registry)
			return refused ? { ...summary, problem: { reason: refused.reason, message: refused.message } } : summary
		})
}

/**
 * A saved game, to open: where it was played, what that was opened with, and the world as it was saved (`from`)
 *
 * @beta
 */
export async function loadSave<A extends object = Record<string, unknown>>(
	id: string,
	store: Store<SavedGame<A>> = browserSaves() as Store<SavedGame<A>>
): Promise<{ scene: string; args: A; from: WorldSave } | undefined> {
	const saved = await store.read(id)
	if (!saved) return undefined
	return { scene: saved.scene, args: saved.args, from: decodeSave(saved.save) }
}

/**
 * Where a mission's checkpoint is kept in the store: one a mission, by its game, its scene and what that was opened
 * with (a campaign's mission is a scene opened with the mission's id), the next one made in its place
 *
 * @beta
 */
export const checkpointId = (scene: string, args: object, game?: string): string => `checkpoint:${game ?? ''}:${scene}:${JSON.stringify(args)}`

/**
 * Keeps the rules' checkpoint of a mission in the saves' store (campaign plan SV3), in place of the one before it: so
 * that "Retry from" finds it after the page was opened again (`loadCheckpoint`)
 *
 * @beta
 */
export async function saveCheckpoint(
	checkpoint: { label: Message; save: WorldSave },
	scene: string,
	args: object,
	store: Store<SavedGame> = browserSaves()
): Promise<void> {
	const { label, save } = checkpoint
	await store.write({
		id: checkpointId(scene, args, save.game),
		kind: 'checkpoint',
		label,
		name: 'Checkpoint',
		game: save.game,
		scene,
		args: structuredClone(args) as Record<string, unknown>,
		at: Date.now(),
		seconds: Math.round(save.tick / save.tickRate),
		header: saveHeader(save),
		save: encodeSave(save)
	})
}

/**
 * The checkpoint a mission's rules made last, as the store keeps it (`saveCheckpoint`): nothing where there is none, or
 * where the game, asked with its registry, no longer loads it
 *
 * @beta
 */
export async function loadCheckpoint(
	scene: string,
	args: object,
	game: Registry,
	store: Store<SavedGame> = browserSaves()
): Promise<{ label: Message; save: WorldSave } | undefined> {
	const saved = await store.read(checkpointId(scene, args, game.game))
	if (saved?.kind !== 'checkpoint' || !saved.label) return undefined
	if (saved.header && saveProblem(saved.header, game)) return undefined
	return { label: saved.label, save: decodeSave(saved.save) }
}

/**
 * Removes the save with that id from `store`, the browser's saves when left out
 *
 * @beta
 */
export const deleteSave = async (id: string, store: Store<SavedGame> = browserSaves()): Promise<void> => store.remove(id)
