import { batch, createSignal, type Signal } from 'solid-js'

/*
 * What of the editor changed, by what reads it (design review D5). One signal for each part of the editor that its
 * panels follow, where there was one "everything changed" counter: a panel says what it reads (`editor.changes.of('map',
 * 'selection')`) and runs again for that, not for a word on the status line or a menu opened. Each part says when it
 * changed (`mark`); what is said in the middle of an operation made over time (a drag) is said a few times a second,
 * and at once as it ends. Events with data, for what needs to know what changed, are on the bus (`editor.bus`).
 */

/**
 * A part of the editor that changes, and that what reads the editor follows:
 *
 * - `map`: the map, and its history (a step made, undone, done again)
 * - `selection`: what is selected, and what a tool picked among it
 * - `tool`: the tool picked and its options (the brush, what is put down, the symmetry, the measure)
 * - `status`: the status line, what the Console said that matters, and the problems found
 * - `prefs`: the editor's settings and its themes
 * - `view`: what the view shows (the overlays, full screen, the panels hidden)
 * - `dock`: where the panels are
 * - `registries`: what the editor has, by its registries: panels, menus, the search's sources, kinds, the Inspector's
 *   sections, icons, tools, layouts, keys, lanes
 * - `data`: the game's definitions as the editor changed them (`editor.data`)
 * - `inspected`: what the Inspector inspects that is not on the map (a part of a panel, a model)
 * - `assets`: the models and pictures of the project and the map
 * - `dialog`: the dialog open, and what it asks
 * - `files`: the game's own files, as the editor reads and writes them
 * - `play`: a game played from the editor
 *
 * @beta
 */
export type EditorChangeKind =
	'map' | 'selection' | 'tool' | 'status' | 'prefs' | 'view' | 'dock' | 'registries' | 'data' | 'inspected' | 'assets' | 'dialog' | 'files' | 'play'

/**
 * The parts of the editor that change, in order
 *
 * @internal
 */
export const EDITOR_CHANGE_KINDS: readonly EditorChangeKind[] = [
	'map',
	'selection',
	'tool',
	'status',
	'prefs',
	'view',
	'dock',
	'registries',
	'data',
	'inspected',
	'assets',
	'dialog',
	'files',
	'play'
]

/** How often what changes in the middle of an operation made over time is said, in milliseconds */
const WHILE_CHANGING = 100

/**
 * What of the editor changed (`editor.changes`): `of(...kinds)` is read by what follows those parts (a panel's
 * computation runs again when one of them changes), `on(kinds, listener)` hears of them outside Solid, `mark(kind)` is
 * what a part says as it changes
 *
 * @beta
 */
export class EditorChanges {
	private readonly signals = new Map<EditorChangeKind, Signal<number>>(EDITOR_CHANGE_KINDS.map((kind) => [kind, createSignal(0)]))
	private readonly listeners = new Set<{ kinds: ReadonlySet<EditorChangeKind>; listener: (kinds: ReadonlySet<EditorChangeKind>) => void }>()
	private readonly waiting = new Set<EditorChangeKind>()
	private later: ReturnType<typeof setTimeout> | undefined

	constructor(
		/** Whether an operation made over time is under way (a drag): what changes is said a few times a second then */
		private readonly changing: () => boolean = () => false,
		/** After every change said: the view woken, where it slept */
		private readonly said: () => void = () => {}
	) {}

	/**
	 * How many changes of these parts there were: read in a computation, it runs again when one of them changes. Read
	 * outside one, a number that moves when they do (what is drawn every frame compares it)
	 */
	of(...kinds: EditorChangeKind[]): number {
		let count = 0
		for (const kind of kinds) count += this.signals.get(kind)![0]()
		return count
	}

	/** Hears of changes of these parts, with which of them changed: for what is not drawn by Solid. Gives back what stops it */
	on(kinds: readonly EditorChangeKind[], listener: (changed: ReadonlySet<EditorChangeKind>) => void): () => void {
		const entry = { kinds: new Set(kinds), listener }
		this.listeners.add(entry)
		return () => this.listeners.delete(entry)
	}

	/** A part of the editor changed: what follows it reads it again (in the middle of a drag, a moment after) */
	mark(...kinds: EditorChangeKind[]): void {
		for (const kind of kinds) this.waiting.add(kind)
		if (this.changing()) {
			this.later ??= setTimeout(() => {
				this.later = undefined
				this.flush()
			}, WHILE_CHANGING)
			return
		}
		this.flush()
	}

	/** What changed and was waiting, said now */
	flush(): void {
		clearTimeout(this.later)
		this.later = undefined
		if (!this.waiting.size) return
		const changed = new Set(this.waiting)
		this.waiting.clear()
		batch(() => {
			for (const kind of changed) this.signals.get(kind)![1]((was) => was + 1)
		})
		this.said()
		for (const { kinds, listener } of [...this.listeners]) if ([...changed].some((kind) => kinds.has(kind))) listener(changed)
	}
}
