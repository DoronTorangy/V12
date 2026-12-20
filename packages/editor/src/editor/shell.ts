import { createSignal } from 'solid-js'
import type { Replay, WorldSave } from '@v12-engine/engine'
import type { EditorMenuItem } from './options'
import type { Reference } from './references'

/**
 * The dialogs of the editor's interface, by id, with what each is opened with (`undefined` for those opened with
 * nothing): the maps to open, the editor's settings, the name of a layout to keep, a new map made by the game's
 * generator, the browser's storage, a template's name, a picture of the view, a prefab to rename (and tag) or copy under another name, and what to replace
 * something with
 *
 * @beta
 */
export interface ShellDialogs {
	/** The dialog of the maps to open, opened with nothing */
	open: undefined
	/** The editor's settings dialog, opened with nothing */
	settings: undefined
	/** The dialog for the name a layout is kept under, opened with nothing */
	layout: undefined
	/** The dialog for a new map made by the game's generator, opened with nothing */
	generate: undefined
	/** The dialog of the browser's storage the editor keeps, opened with nothing */
	storage: undefined
	/** The name to keep the map open now as a template under (File › Save as template) */
	'template-name': undefined
	/** A picture of the view: its scale, its kind, its name among the map's files (View › A picture of the view) */
	'view-picture': undefined
	/** What the prefab-name dialog is for: a prefab renamed (and tagged), or copied under another name */
	'prefab-name': { purpose: 'rename' | 'duplicate' | 'variant'; name: string }
	/** What the Replace with dialog is for: what is replaced, on the selection or everywhere */
	replace: { ref: Reference; where: 'selection' | 'everywhere' }
}

/** Which dialog @beta */
export type ShellDialogId = keyof ShellDialogs

/** What `openDialog` is given after the id: nothing for a dialog opened with nothing @beta */
export type ShellDialogArgs<K extends ShellDialogId> = ShellDialogs[K] extends undefined ? [] : [args: ShellDialogs[K]]

/**
 * What is open in the editor's interface, apart from its panels (those are the dock's): a dialog, the list of keys, the
 * tour, the command palette, the tuning box. Owned by the page that draws the editor and handed to it, so that a
 * headless editor has the same state and nothing reads it. Each is a signal inside: what draws them follows it
 *
 * @beta
 */
export class ShellState {
	private readonly dialogOpen = createSignal<ShellDialogId | undefined>(undefined)
	private readonly naming = createSignal<ShellDialogs['prefab-name'] | undefined>(undefined)
	private readonly replacingNow = createSignal<ShellDialogs['replace'] | undefined>(undefined)
	private readonly shortcuts = createSignal(false)
	private readonly tour = createSignal(false)
	private readonly palette = createSignal(false)
	private readonly tuning = createSignal(false)
	private readonly focus = createSignal<string | undefined>(undefined)
	/** The folds of the panels drawn, for `revealFold` to find */
	readonly folds = new FoldAnchors()

	/** The dialog that is open, if one is */
	get dialog(): ShellDialogId | undefined {
		return this.dialogOpen[0]()
	}

	/**
	 * What the prefab-name dialog was opened with, and what the Replace with dialog was: kept after they close, for the
	 * dialog to show while it goes
	 */
	get prefabNaming(): ShellDialogs['prefab-name'] | undefined {
		return this.naming[0]()
	}
	/** What the Replace with dialog was last opened with, if it ever was */
	get replacing(): ShellDialogs['replace'] | undefined {
		return this.replacingNow[0]()
	}

	/** Opens a dialog (the one open is replaced) */
	open<K extends ShellDialogId>(id: K, ...args: ShellDialogArgs<K>): void {
		if (id === 'prefab-name') this.naming[1](args[0] as ShellDialogs['prefab-name'])
		if (id === 'replace') this.replacingNow[1](args[0] as ShellDialogs['replace'])
		this.dialogOpen[1](() => id)
	}

	/** Closes the dialog that is open */
	close(): void {
		this.dialogOpen[1](undefined)
	}

	/** Whether the list of every key is shown (`?`) */
	get shortcutsShown(): boolean {
		return this.shortcuts[0]()
	}
	set shortcutsShown(shown: boolean) {
		this.shortcuts[1](shown)
	}

	/** Whether the tour of the editor is going on (Help › A tour of the editor) */
	get tourShown(): boolean {
		return this.tour[0]()
	}
	set tourShown(shown: boolean) {
		this.tour[1](shown)
	}

	/** Whether the command palette (Ctrl+K) is open. Closed, what it was opened with (`openPalette`) goes */
	get paletteOpen(): boolean {
		return this.palette[0]()
	}
	set paletteOpen(open: boolean) {
		if (!open) {
			this.paletteQuery = ''
			this.palettePanel = undefined
			this.paletteFrom = undefined
		}
		this.palette[1](open)
	}

	/** What the command palette starts with typed (`>` for what the editor does alone, Ctrl+Shift+P) */
	paletteQuery = ''
	/** The panel the keyboard was in as the palette opened: its own come first (`EditorSearch.find`'s `first`) */
	palettePanel?: string
	/** What had the keyboard as the palette opened, in a panel: given it back before what is picked is done (the panel's keys ask for it) */
	paletteFrom?: HTMLElement

	/**
	 * Opens the command palette, with `query` typed, from where the keyboard is: in a panel, that panel's come first and
	 * the keyboard goes back to it before what is picked is done
	 */
	openPalette(query = '', from: Element | null = typeof document === 'undefined' ? null : document.activeElement): void {
		const panel = from?.closest<HTMLElement>('[data-panel-root]')
		this.paletteQuery = query
		this.palettePanel = panel?.dataset.panelRoot
		this.paletteFrom = from instanceof HTMLElement && panel ? from : undefined
		this.palette[1](true)
	}

	/**
	 * Picks a tool of the strip by its id there, while the strip of tools is drawn (`EditorClient.pickStripTool`): set by
	 * the strip, taken away as it goes
	 */
	strip?: (id: string) => boolean

	/** Whether the tuning of a game played here (its tunables, a scenario saved) is open over it: shut until asked */
	get tuningOpen(): boolean {
		return this.tuning[0]()
	}
	set tuningOpen(open: boolean) {
		this.tuning[1](open)
	}

	/** The file the Assets panel shows first, picked: what `openAssets` was asked for before the panel was open */
	get assetsFocus(): string | undefined {
		return this.focus[0]()
	}
	set assetsFocus(file: string | undefined) {
		this.focus[1](file)
	}
}

/** What the person says of a map's file that changed on disk: load theirs, keep mine, or save this one as another file @beta */
export type ConflictChoice = 'theirs' | 'mine' | 'copy'

/**
 * What the editor asks of the page that draws it: the one object its interface gives it (`EditorOptions.shell`), in the
 * place of functions set one by one after it is made. A page that cannot do one of these leaves it out
 * (`headlessShell` says why not), a game's page that does it its own way gives its own
 *
 * @beta
 */
export interface EditorShell {
	/** Opens a menu at a point of the screen. Nothing happens on a right click where it does nothing */
	openMenu(at: { x: number; y: number }, items: EditorMenuItem[]): void
	/** Opens a dialog of the editor's (`ShellDialogs`): the page may draw it as it likes, or give another */
	openDialog<K extends ShellDialogId>(id: K, ...args: ShellDialogArgs<K>): void
	/** Asks whether changes that are not saved may be lost: the kit's question, not the browser's. Yes, without a page to ask */
	confirmDiscard(): Promise<boolean>
	/** Asks for a map file to open: the page's file dialog, then the file is opened by the editor */
	pickFile(): void
	/** Asks for files to take in (models, pictures, sounds): the page's file dialog, then the editor imports them (`importFiles`) */
	pickAssets(): void
	/**
	 * Says something for a moment, over the editor, and lets it go by itself (a file taken in, what went wrong with it):
	 * the kit's toast, with a button where `action` is given (Undo). Said in the status line where the page gives none
	 */
	toast?(message: string, options?: { tone?: 'default' | 'success' | 'danger'; seconds?: number; action?: { label: string; run: () => void } }): void
	/**
	 * Plays the map here, as the bar's Play does; from a save, a test point's (`plays.playFrom`), where one is given, the
	 * game played here started again from it. Left out where the page cannot play it over the editor
	 */
	playHere?(from?: WorldSave): void
	/** Ends the game played here, back to the map as it was. Left out with `playHere` */
	stop?(): void
	/**
	 * Plays a replay of the map back here, in the game's place (`plays.watchReplay`), with its bar: in the place of a game
	 * played here, and stopped as one is. Left out with `playHere`
	 */
	watchReplay?(replay: Replay, name: string): void
	/** The way out of the editor, when the page gave one: what the File menu's last line says and does */
	leave?: { label: string; tip?: string; run: () => void }
	/**
	 * The map's file changed on disk since it was opened: the person says what to keep. Nothing is saved, and the status
	 * line says why, where the page asks nobody (`undefined`)
	 */
	resolveConflict(file: string): Promise<ConflictChoice | undefined>
	/**
	 * Shows a fold of a panel (`Fold`) by its title, once the panel is open: opened, scrolled to and marked for a
	 * moment. What the search does with a setting
	 */
	revealFold(fold: string): void
	/** The element of the page the editor is drawn in: what fills the screen (`toggleFullScreen`). The whole page when left out */
	element?(): HTMLElement | undefined
}

/**
 * The shell of an editor with no page: it opens its dialogs in the state (`ShellState`) where nothing reads them, asks
 * nobody, plays nothing and shows no fold
 *
 * @internal
 */
export function headlessShell(state: ShellState): EditorShell {
	return {
		openMenu: () => {},
		openDialog: (id, ...args) => state.open(id, ...args),
		confirmDiscard: async () => true,
		pickFile: () => {},
		pickAssets: () => {},
		resolveConflict: async () => undefined,
		revealFold: () => {}
	}
}

/** A fold drawn now: its element, and what opens it */
export interface FoldAnchor {
	element: HTMLElement
	open(): void
}

/**
 * The folds of the panels drawn, by title (`Fold` adds each as it is made and takes it away as it goes): what a shell's
 * `revealFold` finds them in. A fold asked for before its panel was drawn is shown as soon as it is, for a moment
 */
export class FoldAnchors {
	private readonly anchors = new Map<string, FoldAnchor[]>()
	private asked?: { fold: string; timer: ReturnType<typeof setTimeout> }

	/** How long a fold asked for waits for its panel to be drawn */
	static readonly WAIT = 2000

	/** Adds a fold drawn now; the call it returns takes it away */
	add(fold: string, anchor: FoldAnchor): () => void {
		this.anchors.set(fold, [...(this.anchors.get(fold) ?? []), anchor])
		if (this.asked?.fold === fold) this.show(anchor)
		return () => {
			const left = (this.anchors.get(fold) ?? []).filter((each) => each !== anchor)
			if (left.length) this.anchors.set(fold, left)
			else this.anchors.delete(fold)
		}
	}

	/** Shows the fold of that title: now if it is drawn, else when it is */
	reveal(fold: string): void {
		this.forget()
		const anchor = this.anchors.get(fold)?.[0]
		if (anchor) return this.show(anchor)
		this.asked = { fold, timer: setTimeout(() => this.forget(), FoldAnchors.WAIT) }
	}

	/** Stops waiting for a fold */
	forget(): void {
		if (this.asked) clearTimeout(this.asked.timer)
		this.asked = undefined
	}

	private show(anchor: FoldAnchor): void {
		this.forget()
		anchor.open()
		anchor.element.scrollIntoView({ block: 'start' })
		anchor.element.dataset.found = ''
		// the mark is the page's, so it goes even if the editor does not outlive it
		setTimeout(() => delete anchor.element.dataset.found, 1500)
	}
}
