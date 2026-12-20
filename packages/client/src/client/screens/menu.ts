import { type Accessor, createSignal } from 'solid-js'
import type { WorldSave } from '@v12-engine/engine'
import type { GameClientApi } from '#client/client/clientApi'

/**
 * A line of the pause menu: what it says, and what it does
 *
 * @beta
 */
export interface MenuEntry {
	/** The id of the line the menu shows and `run` is called with */
	id: string
	/** The words of the line */
	label: string
	/** What it does. The menu stays open unless it closes it (`client.menu.close()`) */
	run: (client: GameClientApi) => void
	/** Not to be pressed now */
	disabled?: boolean
}

/**
 * The pause menu as the game wants it (`GameView.hud.menu`): lines of its own, and whether the client's are there too
 *
 * @beta
 */
export interface MenuLook {
	/** Lines of the game's own, after the client's Resume, Settings, Keys, Saves, Score, the pause and Give up, and before Leave */
	entries?: MenuEntry[] | ((client: GameClientApi) => MenuEntry[])
	/** Whether the client's own lines are there (Resume, Settings, Keys, Saves, Pause the game, Give up, Restart, Leave). Yes when left out */
	standard?: boolean
	/** Whether Esc opens it. Yes when left out: a game that wants Esc for itself says no, and opens it in code */
	onEscape?: boolean
}

/**
 * What the pause menu shows: its lines, or one of the screens it opens
 *
 * @beta
 */
export type MenuPage = 'main' | 'settings' | 'keys' | 'saves' | 'surrender' | 'score'

/**
 * What the place the game is played in lets the menu do: leave it, start it over. Said by what mounts the game
 *
 * @beta
 */
export interface MenuControls {
	/** What the game is called where it is played (the scene's name) */
	name?: string
	/** What the place the game is played in lets the player do to leave it: the line's label and what it does */
	leave?: { label: string; run: () => void }
	/** Starts the game over, from a saved world when one is given; absent where the place cannot */
	restart?: (from?: WorldSave) => void
}

/**
 * The pause menu (`client.menu`): open or not, which of its screens it shows, and its lines. Opening it holds a game
 * played in this page, as nothing goes on while the player is away from it; one played with others goes on. What the
 * HUD's part `menu` draws, and a game's own in its place is given
 *
 * @beta
 */
export interface PauseMenu {
	/** Whether the menu is open */
	readonly open: Accessor<boolean>
	/** Which of its screens is shown now: `main` for its lines */
	readonly page: Accessor<MenuPage>
	/** Whether opening it holds the game: one played in this page */
	readonly pauses: boolean
	/** Its lines, in order: the client's and the game's */
	entries(): MenuEntry[]
	/** Does what a line does, as a click on it does: a game's own is given the client */
	run(entry: MenuEntry): void
	/** Opens the menu, holding the game if it is played in this page */
	show(): void
	/** Closes the menu, letting a held game go on */
	close(): void
	/** Opens the menu when it is closed and closes it when it is open */
	toggle(): void
	/** Goes to one of its screens: its settings, the keys, its saves, the score, or back to its lines (`main`) */
	go(page: MenuPage): void
	/** Says what the place the game is played in lets it do (leave, restart): what mounts the game does */
	setScene(scene: MenuControls): void
	/** What the place the game is played in lets it do, as it said: for the HUD's parts that leave or start over. A signal */
	readonly scene: Accessor<MenuControls>
	/** Out of the game, as the menu's Leave does: whether there is a way out */
	leave(): boolean
}

/**
 * The lines of giving up and pausing (`client.endings`): a pause of one's own on a server, with how many are left; the
 * game going on, from a pause a player asked for; and Give up, which asks first (the page `surrender`)
 */
function endingEntries(client: GameClientApi, close: () => void, setPage: (page: MenuPage) => void): MenuEntry[] {
	const endings = client.endings
	if (!endings) return []
	const entries: MenuEntry[] = []
	const left = endings.pausesLeft()
	if (endings.paused()?.player !== undefined) entries.push({ id: 'goOn', label: client.words.text('ui.menu.goOn'), run: () => endings.resume() })
	else if (endings.online && client.session.observer !== true)
		entries.push({
			id: 'pause',
			label: client.words.text('ui.menu.pause', { left }),
			disabled: !endings.canPause(),
			run: () => (endings.pause(), close())
		})
	if (endings.canSurrender()) entries.push({ id: 'surrender', label: client.words.text('ui.menu.surrender'), run: () => setPage('surrender') })
	return entries
}

/**
 * The pause menu of a game (see `PauseMenu`)
 *
 * @internal
 */
export function createPauseMenu(client: GameClientApi): PauseMenu {
	const [open, setOpen] = createSignal(false)
	const [page, setPage] = createSignal<MenuPage>('main')
	const [scene, setScene] = createSignal<MenuControls>({})
	// a game whose pace is this player's to hold: played in this page, in its thread or in a worker of it
	const local = client.session.can.pace
	/** The pace the game had as the menu opened, to go back to, and the player's own then (`client.pace`) */
	let held: number | undefined
	let heldPace: number | undefined
	/** What holds the world on the screen frozen while the game is held (`client.freeze`) */
	let unfreeze: (() => void) | undefined
	const hold = (on: boolean) => {
		if (!local) return
		if (on && held === undefined) {
			held = local.speed
			heldPace = client.pace
			local.speed = 0
			client.sounds?.paused?.(true)
			// the picture stands still with the game: units, effects, weather, all where they are
			unfreeze = client.freeze?.()
		} else if (!on && held !== undefined) {
			// at the player's pace, set again while it was held (the settings), where that is what it went at
			local.speed = held === heldPace ? (client.pace ?? held) : held
			held = undefined
			client.sounds?.paused?.(false)
			unfreeze?.()
			unfreeze = undefined
		}
	}
	const close = () => {
		setOpen(false)
		setPage('main')
		hold(false)
	}
	const show = () => {
		setOpen(true)
		hold(true)
	}
	const menu: PauseMenu = {
		open,
		page,
		pauses: !!local,
		entries() {
			const look = client.view.hud?.menu
			// in the player's language: the client's lines by their keys, the game's own and the way out by their words
			const { words } = client
			const said = (entry: MenuEntry): MenuEntry => ({ ...entry, label: words.text(entry.label) })
			const own = (typeof look?.entries === 'function' ? look.entries(client) : (look?.entries ?? [])).map(said)
			if (look?.standard === false) return own
			const { leave, restart } = scene()
			return [
				{ id: 'resume', label: words.text('ui.menu.resume'), run: () => close() },
				{ id: 'settings', label: words.text('ui.menu.settings'), run: () => setPage('settings') },
				{ id: 'keys', label: words.text('ui.menu.keys'), run: () => setPage('keys') },
				...(client.saves ? [{ id: 'saves', label: words.text('ui.menu.saves'), run: () => setPage('saves') }] : []),
				// the score as it stands, where the game counts one and its look keeps the line
				...(client.score?.counted && client.score.look.menu !== false
					? [{ id: 'score', label: words.text('ui.menu.score'), run: () => setPage('score') }]
					: []),
				...endingEntries(client, close, setPage),
				...own,
				...(restart ? [{ id: 'restart', label: words.text('ui.menu.restart'), run: () => (close(), restart()) }] : []),
				...(leave ? [{ id: 'leave', label: words.text(leave.label), run: () => (close(), leave.run()) }] : [])
			]
		},
		run: (entry) => entry.run(client),
		show,
		close,
		toggle: () => (open() ? close() : show()),
		go: (to) => setPage(to),
		setScene,
		scene,
		leave() {
			const { leave } = scene()
			if (!leave) return false
			close()
			leave.run()
			return true
		}
	}
	return menu
}
