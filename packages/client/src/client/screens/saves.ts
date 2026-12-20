import type { AutosaveOptions } from '#client/client/autosave'
import { type Accessor, createSignal } from 'solid-js'
import { type GameSession, type Logger, type Message, type Registry, type SaveRefusal, updateSave, type WorldSave } from '@v12-engine/engine'
import { clientLog } from '#client/client/log'
import { type MessageWords, wordsFor } from '#client/client/messages'
import type { Words } from '#client/client/language'
import {
	deleteSave,
	listSaves,
	loadCheckpoint,
	loadSave,
	type SavedGame,
	type SavedGameSummary,
	saveCheckpoint,
	saveGame,
	saveRefused
} from '#client/client/saves'
import type { Store } from '#client/client/store'

/**
 * What the saves of a place are made from: where they are listed from, opened to, and (for a game being played) taken from
 *
 * @beta
 */
export interface SavesOptions {
	/** The places whose saves are listed, by name: a scene of an app, or what a page calls where its game is played */
	scenes: readonly string[]
	/** The game as its saves are checked against: asked when a list is, so that it is made no sooner */
	registry: () => Registry
	/** The game's own words for why a save is not loaded (`GameView.hud.messages`): the client's without */
	messages?: Record<string, MessageWords>
	/** What a message says in the player's language (`client.words`): over `messages`, which it stands in for */
	words?: Pick<Words, 'message'>
	/** Opens a saved game: the place it was played in, what that was opened with, and the world as it was saved */
	open: (scene: string, args: Record<string, unknown>, from: WorldSave) => void
	/**
	 * The game being played, where there is one to save: its session (one played in the page is saved; one behind a
	 * wire is the server's to save), the place it is played in and what that was opened with, and what a new save is
	 * called before the player says otherwise
	 */
	/** `seconds`: how long the game has gone on, for the name a save is given (0 when left out) */
	playing?: {
		session: () => GameSession
		scene: string
		args: object
		name: () => string
		seconds?: () => number
		/** A picture of the game now, for the save to keep (`SavedGame.picture`): none where there is no screen */
		picture?: () => Promise<string | undefined>
	}
	/** Where the saves are kept: the browser's when left out (`Store`) */
	store?: Store<SavedGame>
	/** Where what goes wrong is said. The client's log when left out */
	log?: Logger
}

/**
 * What saving needs of where the game is played: the place it is played in, what that was opened with, and what a
 * save is called. Given to the client as it is made (`GameClientOptions.saves`), which makes its saves of it
 * (`client.saves`)
 *
 * @beta
 */
export interface SaveControls {
	/**
	 * The place the game is played in, by name, that its saves are kept under and listed by: a scene of an app, or what
	 * a page calls it
	 */
	slot: string
	/** What the place was opened with, kept with a save: plain data */
	args: object
	/** What a new save is called, before the player says otherwise: the mission, the time in it */
	name: () => string
	/** Opens a saved game: the place it was played in, what that was opened with, and the world as it was saved */
	open: (slot: string, args: Record<string, unknown>, from: WorldSave) => void
	/** Where the saves are kept, in place of this browser (`Store`) */
	store?: Store<SavedGame>
	/** The game saves by itself, every so many seconds of it (`AutosaveOptions`) */
	autosave?: AutosaveOptions
}

/**
 * The saved games of a place: listed, loaded, deleted, and (while a game is played there) made. What the HUD's saves
 * window and a campaign's menu show (`client.saves`, `CampaignController.saves`)
 *
 * @beta
 */
export interface SavesController {
	/** The games saved, newest first: one the game no longer loads is among them, with why (`problem`) */
	readonly list: Accessor<SavedGameSummary[]>
	/** What the last thing done came to, in words: "Saved: The crossing, 4:07", or why it could not be. Empty after a list */
	readonly said: Accessor<string>
	/** Whether the game being played can be saved here */
	canSave(): boolean
	/** What a save is called when no name is given: the place's name and the time in the game */
	defaultName(): string
	/**
	 * Why a save is not one to load, in words for a player (the game's, or the client's): from its header, or from
	 * having been opened and refused. Nothing for one that loads
	 */
	problem(saved: SavedGameSummary): string | undefined
	/** Reads the list again */
	refresh(): Promise<void>
	/** Saves the game being played, under a name or the usual one. What was saved, or nothing when it could not be (`said` says why) */
	save(name?: string): Promise<SavedGameSummary | undefined>
	/**
	 * Opens a saved game: brought up to what the game reads now first, so that one that cannot be loaded says why here
	 * and what is being played goes on. Gives the words when it could not be, nothing when it is being opened
	 */
	load(id: string): Promise<string | undefined>
	/** Deletes a saved game, and reads the list again */
	remove(id: string): Promise<void>
	/**
	 * The rules' last checkpoint of the mission played here (`world.checkpoint`, campaign plan SV3), as the saves' store
	 * keeps it: the one this game made, or (the page opened again) one an earlier game of it made. Nothing where there is none
	 */
	readonly checkpoint?: Accessor<{ label: Message; save: WorldSave } | undefined>
	/**
	 * Keeps each checkpoint the rules make in the store as they make it, looking every `check` milliseconds; gives back
	 * what stops it. The client does it for the game it plays
	 *
	 * @internal
	 */
	keepCheckpoints?(check?: number): () => void
}

/** Minutes and seconds: 4:07 */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/**
 * The saved games of a place (see `SavesController`)
 *
 * @beta
 */
export function createSaves(options: SavesOptions): SavesController {
	const log = options.log ?? clientLog
	const [list, setList] = createSignal<SavedGameSummary[]>([])
	const [said, setSaid] = createSignal('')
	/** Saves that turned out not to load as they were opened, by id: what only the whole save says */
	const [refused, setRefused] = createSignal<Record<string, string>>({})
	const words = (message: Message) => options.words?.message(message) ?? wordsFor(message, options.registry(), options.messages)
	const refresh = async () => {
		setList(await listSaves(options.scenes, options.registry(), options.store).catch(() => []))
	}
	/** The game as it stands, where it is played in this page: in its thread, or in a worker of it (which saves when asked) */
	const world = () => {
		const session = options.playing?.session()
		return session?.can.saves
	}
	/** The mission's checkpoint: read from the store as the saves are made, and each one the rules make after */
	const [checkpoint, setCheckpoint] = createSignal<{ label: Message; save: WorldSave }>()
	const playing = options.playing
	if (playing)
		void loadCheckpoint(playing.scene, playing.args, options.registry(), options.store)
			.then((found) => found && !checkpoint() && setCheckpoint(found))
			.catch(() => {})
	const defaultName = () => {
		const playing = world()
		const name = options.playing?.name() ?? ''
		return playing ? `${name}, ${clock(options.playing?.seconds?.() ?? 0)}` : name
	}
	return {
		list,
		said,
		checkpoint,
		keepCheckpoints(check = 1000) {
			let kept: { label: Message; save: WorldSave } | undefined
			const look = () => {
				const made = world()?.checkpoint
				if (!made || made === kept || !playing) return
				kept = made
				setCheckpoint(made)
				saveCheckpoint(made, playing.scene, playing.args, options.store).catch((error) =>
					log.warn('saves', `a checkpoint was not kept: ${error instanceof Error ? error.message : String(error)}`)
				)
			}
			const timer = setInterval(look, check)
			return () => clearInterval(timer)
		},
		canSave: () => !!world(),
		defaultName,
		problem: (saved) => (saved.problem ? words(saveRefused(saved.problem.reason as SaveRefusal)) : refused()[saved.id]),
		refresh,
		async save(name) {
			const playing = world()
			if (!playing || !options.playing) {
				setSaid('This game is not played here: there is nothing to save')
				return undefined
			}
			try {
				// the world as it stands and a picture of it side by side: the picture waits for a frame of the game, at
				// its start (an autosave as it opens) the first one drawn
				const [save, picture] = await Promise.all([playing.save(), options.playing.picture?.().catch(() => undefined)])
				const saved = await saveGame(save, options.playing.scene, options.playing.args, name?.trim() || defaultName(), options.store, {
					...(picture && { picture })
				})
				setSaid(`Saved: ${saved.name}`)
				await refresh()
				return saved as SavedGameSummary
			} catch (error) {
				setSaid(error instanceof Error ? error.message : 'It could not be saved')
				return undefined
			}
		},
		async load(id) {
			const found = await loadSave(id, options.store).catch(() => undefined)
			if (!found) {
				const gone = words({ key: 'save.gone' })
				setSaid(gone)
				return gone
			}
			try {
				options.open(found.scene, found.args, updateSave(found.from, options.registry()))
				return undefined
			} catch (error) {
				const why = words(saveRefused(error))
				setRefused({ ...refused(), [id]: why })
				log.warn('saves', `a save was not loaded: ${error instanceof Error ? error.message : String(error)}`, { save: id })
				return why
			}
		},
		async remove(id) {
			await deleteSave(id, options.store).catch(() => undefined)
			await refresh()
		}
	}
}
