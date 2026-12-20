import { createSignal } from 'solid-js'
import type { EditorClient } from './EditorClient'
import {
	type DockMode,
	type DockSide,
	type EditorLayoutPreset,
	type KeptLayout,
	keptLayout,
	keptLayouts,
	LAYOUT_PRESETS,
	parseLayout
} from './layout'
import type { KeptRecord } from './kept'
import { type EditorPanel, type EditorPanelDef, panelFits } from './panels'

/**
 * Where a panel is now: closed, open in the layout, open behind another's tab, over the scene, or floating on its own
 *
 * @beta
 */
export type DockPanelState = 'closed' | 'open' | 'behind' | 'over' | 'floating'

/**
 * The editor's dock: its panels opened from the rails, pinned into the layout or shown over the scene, moved, tabbed
 * and floated by the one who uses it, and by code. The editor's own are in `EDITOR_PANELS` (`hierarchy`, `place`,
 * `terrain`, `markers`, `inspector`, `look`, `map`, `data`, `content`, `problems`, `history`, `cinematic`), around `scene`
 *
 * @beta
 */
export interface EditorDock {
	/** The panels open now, by id: in the layout, floating, or over the scene */
	panels(): string[]
	/** Every panel there is, open or not: the editor's own, the game's, and those added */
	all(): readonly EditorPanelDef[]
	/** The handle of a panel that is open (`EditorPanel`): what it shows, its title and its badge. None while it is closed */
	panel(id: string): EditorPanel | undefined
	/** Where a panel is now */
	stateOf(id: string): DockPanelState
	/** The rail a panel's icon is on */
	sideOf(id: string): DockSide
	/** Opens a panel (or brings it to the front, open already): the way it opens, or as said (`over`) */
	open(id: string, options?: { over?: boolean }): void
	/** Closes a panel: it leaves the layout, or is put away from over the scene */
	close(id: string): void
	/** What a click on its icon does: opens it, brings it to the front, or closes it */
	toggle(id: string): void
	/** Whether a side has a panel of its rail open: in the layout, behind another's tab, or over the scene */
	sideOpen(side: DockSide): boolean
	/** What the bar's buttons for a side do: its panels put away, or back (those put away last, or the first of its rail) */
	toggleSide(side: DockSide): void
	/** Brings a panel to the front, if it is behind another's tab */
	focus(id: string): void
	/** Whether a panel opens docked into the layout (pinned) or over the scene */
	pinned(id: string): boolean
	/** Pins a panel into the layout, or has it open over the scene: now too, when it is open */
	pin(id: string, pinned: boolean): void
	/** Has a panel float on its own, over everything */
	float(id: string): void
	/**
	 * Puts a panel's icon on a rail (it opens on that side from then on), before the icon of another panel there
	 * (`before`), or last: the rails' order is kept with the layout
	 */
	move(id: string, side: DockSide, before?: string): void
	/** The whole layout as plain data (`KeptLayout`), to keep or hand over; and putting one in place */
	layout(): unknown
	/** Puts a layout in place as `layout` gave it; a layout that cannot be read is replaced by the starting preset */
	setLayout(layout: unknown): void
	/** Back to the layout the editor starts with (`EditorOptions.layout`, the scene alone without) */
	reset(): void
	/** The layouts by name: the editor's own (`LAYOUT_PRESETS`), the game's, and those the one who uses it kept */
	readonly layouts: {
		list(): { id: string; name: string; own: boolean }[]
		/** Puts one in place */
		use(id: string): void
		/** Keeps the layout as it is under a name: over the one of that name, if there is one */
		save(name: string): void
		/** Forgets one that was kept */
		remove(id: string): void
	}
	/** A panel of its own, or one in the place of the editor's of that id: gives back what takes it away */
	add(panel: EditorPanelDef): () => void
	/** Takes a panel away for good, one of the editor's own too: its icon goes with it */
	remove(id: string): void
}

/**
 * How big a panel opens when it does not say: pixels wide at a side, high at the bottom
 *
 * @internal
 */
export const DOCK_SIZES: Readonly<Record<DockSide, number>> = { left: 290, right: 340, bottom: 280 }

/** What the dock does (`EditorDock`), bound to it */
const BOUND = [
	'panels',
	'all',
	'panel',
	'stateOf',
	'sideOf',
	'open',
	'close',
	'toggle',
	'sideOpen',
	'toggleSide',
	'focus',
	'pinned',
	'pin',
	'float',
	'move',
	'layout',
	'setLayout',
	'reset',
	'add',
	'remove'
] as const satisfies readonly (keyof EditorDock)[]

/** Where a panel is when it is open, for its side */
const OPEN: DockPanelState[] = ['open', 'behind', 'over']

/**
 * What the dock's model asks of what draws it (`Dock.tsx`, over `dockview-core`): the panels docked into the layout or
 * floating, where each is, and putting them there. Which panel is where, pinned or over the scene, on which rail and in
 * what order, and which layout is kept is the model's (`DockModel`); a test hands it a host of its own
 *
 * @internal
 */
export interface DockHost {
	/** The panels in the layout or floating, by id (the scene too), less those sliding out */
	ids(): string[]
	/** Where a panel in the layout is: in front of its group, behind another's tab, or floating. Undefined while it is not there */
	where(id: string): 'open' | 'behind' | 'floating' | undefined
	/** Whether a panel is sliding out: closed already, to code */
	leaving(id: string): boolean
	/** A panel sliding out, slid back in */
	comeBack(id: string): void
	/**
	 * Docks a panel into the layout at its side: as a tab with one of its rail docked already, or beside the scene;
	 * sliding in when `slide` and it is alone in its group
	 */
	dock(id: string, side: DockSide, slide: boolean): void
	/** Takes a panel out of the layout: sliding out to its side when `animated` and it is the last of its group */
	undock(id: string, animated: boolean): void
	/** Brings a panel to the front of its group */
	activate(id: string): void
	/** Has a panel float on its own, over everything: taken out of the layout, or opened floating */
	float(id: string, side: DockSide): void
	/** The layout as plain data; and one put in place, false when it cannot be read or has no scene in it */
	save(): unknown
	/** Puts a layout in place from `save`; gives back false when it cannot be read or has no scene in it */
	restore(dock: unknown): boolean
	/** The scene alone in the layout */
	clear(): void
	/** Something the dock shows changed: which panels can be seen now */
	shown(): void
}

/**
 * What the dock's model is given of the editor
 *
 * @internal
 */
export type DockClient = Pick<EditorClient, 'panels' | 'played' | 'startLayout' | 'layouts' | 'say' | 'changes' | 'runtime'>

/**
 * The editor's dock as state (D10): which panel is open where, pinned into the layout or over the scene, the rails'
 * sides and order, how big the panels over the scene are, the layout kept and those kept by name. What needs
 * `dockview-core` is its host's (`DockHost`), attached once the dock is drawn: until then nothing is docked. It is
 * `editor.dock` while the dock is drawn
 *
 * @internal
 */
export class DockModel implements EditorDock {
	private host: DockHost | undefined
	/** The panels whose rail, or way of opening, is not the one they come with */
	private readonly sides = new Map<string, DockSide>()
	private readonly modes = new Map<string, DockMode>()
	/** The panels' icons in the order they were dragged into, by id: empty while nothing was (the order they come in) */
	private order: string[] = []
	/** The panel open over the scene, by side: one at a time for each */
	private readonly overNow = createSignal<Partial<Record<DockSide, string>>>({})
	private readonly sizesNow = createSignal<Record<DockSide, number>>({ ...DOCK_SIZES })
	/** The panels of each side the bar's button put away, to bring back */
	private readonly putAway: Partial<Record<DockSide, string[]>> = {}
	/** Where the layouts kept under names are, and they */
	/** Where the layout is kept, and those kept under names */
	private readonly kept: KeptRecord<KeptLayout | undefined>
	private readonly keptNamed: KeptRecord<Record<string, KeptLayout>>
	private named: Record<string, KeptLayout>

	constructor(
		private readonly client: DockClient,
		/** Where the layout is kept */
		readonly key: string,
		/** The handle of each panel drawn now: what draws them knows (the editor's panels ask it, once it is attached) */
		private readonly handles: (id: string) => EditorPanel | undefined = (id) => client.panels.handle(id)
	) {
		this.kept = keptLayout(key)
		this.keptNamed = keptLayouts(key.replace('editor-layout:', 'editor-layouts:'))
		this.named = this.keptNamed.read(client.runtime.storage)
		// what the dock does works handed on alone, as it always did (`const { open } = editor.dock`)
		const self = this as unknown as Record<string, unknown>
		for (const name of BOUND) self[name] = (self[name] as (...args: unknown[]) => unknown).bind(this)
	}

	/** The panel open over the scene, by side */
	over(): Partial<Record<DockSide, string>> {
		return this.overNow[0]()
	}

	/** How big the panels over the scene are, by side */
	sizes(): Record<DockSide, number> {
		return this.sizesNow[0]()
	}

	/** A side's panel over the scene made bigger or smaller: kept with the layout at the next change */
	setSize(side: DockSide, size: number): void {
		this.sizesNow[1]({ ...this.sizes(), [side]: size })
	}

	/** Whether a panel is open over the scene */
	isOver(id: string): boolean {
		return Object.values(this.over()).includes(id)
	}

	/** Nothing over the scene any more (one went back to it): true when something was */
	clearOver(): boolean {
		if (!Object.keys(this.over()).length) return false
		this.overNow[1]({})
		return true
	}

	private modeOf(id: string): DockMode {
		return this.modes.get(id) ?? ((this.client.panels.get(id)?.over ?? this.sideOf(id) === 'bottom') ? 'over' : 'docked')
	}

	/**
	 * What draws the dock, attached: the layout kept from last time put in place, as long as it can be read and has the
	 * scene in it, or the
	 * layout the editor starts with
	 */
	attach(host: DockHost): void {
		this.host = host
		const kept = this.kept.read(this.client.runtime.storage)
		if (!kept || !this.useKept(kept)) this.usePreset(this.startPreset())
		this.keep()
	}

	/** What drew the dock is gone */
	detach(): void {
		this.host = undefined
	}

	/** The layout kept as it is now (at `key`) */
	keep(): void {
		if (this.host) this.kept.write(this.layout(), this.client.runtime.storage)
	}

	/** Something of the layout changed: kept, shown, and the rails told */
	changed(): void {
		this.keep()
		this.host?.shown()
		this.client.changes.mark('dock')
	}

	/** A panel dragged to another side of the scene: its icon is on that rail from then on. False when it was there already */
	movedTo(id: string, side: DockSide): boolean {
		if (!this.client.panels.has(id) || this.sideOf(id) === side) return false
		this.sides.set(id, side)
		return true
	}

	/** A panel taken away for good (`editor.panels.remove`): closed, and what was said of it forgotten */
	forget(id: string): void {
		if (this.stateOf(id) !== 'closed') this.shut(id, false)
		this.sides.delete(id)
		this.modes.delete(id)
		this.changed()
	}

	/** Closes a panel: sliding out to its side when `animated` and it is the last of its group, at once otherwise */
	private shut(id: string, animated: boolean): void {
		if (id === 'scene' || this.host?.leaving(id)) return
		if (this.isOver(id)) this.overNow[1](Object.fromEntries(Object.entries(this.over()).filter((entry) => entry[1] !== id)))
		else this.host?.undock(id, animated)
		this.changed()
	}

	/** The layout the editor starts with: the game's (`EditorOptions.layout`), or the scene alone */
	private startPreset(): EditorLayoutPreset {
		const said = this.client.startLayout
		if (typeof said === 'object') return said
		return LAYOUT_PRESETS.find((preset) => preset.id === said) ?? (said ? this.client.layouts.get(said) : undefined) ?? LAYOUT_PRESETS[0]
	}

	private presets(): EditorLayoutPreset[] {
		const own = this.startPreset()
		// the game's start, the editor's own, then those added (an extension's)
		const all = LAYOUT_PRESETS.some((preset) => preset.id === own.id) ? [...LAYOUT_PRESETS] : [own, ...LAYOUT_PRESETS]
		return [...all, ...this.client.layouts.list().filter((preset) => !all.some((each) => each.id === preset.id))]
	}

	/** One of the editor's layouts put in place: the scene, and the panels it names docked around it */
	private usePreset(preset: EditorLayoutPreset): void {
		const host = this.host
		if (!host) return
		host.clear()
		this.sides.clear()
		this.modes.clear()
		this.overNow[1]({})
		this.sizesNow[1]({ ...DOCK_SIZES })
		for (const id of preset.docked) {
			if (!this.client.panels.has(id)) continue
			if (this.modeOf(id) !== 'docked') this.modes.set(id, 'docked')
			host.dock(id, this.sideOf(id), false)
		}
		host.activate('scene')
	}

	/** A kept layout put in place. False when the dock cannot read it */
	private useKept(kept: KeptLayout): boolean {
		if (!this.host?.restore(kept.dock)) return false
		this.sides.clear()
		this.modes.clear()
		this.order = kept.order ?? []
		for (const [id, side] of Object.entries(kept.sides)) this.sides.set(id, side)
		for (const [id, mode] of Object.entries(kept.modes)) this.modes.set(id, mode)
		this.overNow[1]({})
		this.sizesNow[1]({ ...DOCK_SIZES, ...kept.sizes })
		return true
	}

	/** The ids of the panels that are open now */
	panels(): string[] {
		return [...(this.host?.ids() ?? []), ...Object.values(this.over())]
	}

	/** Every panel there is, in the order the rails keep */
	all(): readonly EditorPanelDef[] {
		const all = this.client.panels.list()
		const { order } = this
		if (!order.length) return all
		// those dragged into an order first by it, the rest after them, as they come
		const rank = (id: string) => {
			const at = order.indexOf(id)
			return at < 0 ? order.length + all.findIndex((def) => def.id === id) : at
		}
		return all.sort((a, b) => rank(a.id) - rank(b.id))
	}

	/** The handle of an open panel, or `undefined` while it is closed */
	panel(id: string): EditorPanel | undefined {
		return this.handles(id)
	}

	/** The rail a panel's icon is on: where it was moved, else the panel's own side, else `right` */
	sideOf(id: string): DockSide {
		return this.sides.get(id) ?? this.client.panels.get(id)?.side ?? 'right'
	}

	/** Where a panel is now: closed, open, behind another's tab, over the scene or floating */
	stateOf(id: string): DockPanelState {
		if (this.isOver(id)) return 'over'
		if (!this.host || this.host.leaving(id)) return 'closed'
		return this.host.where(id) ?? 'closed'
	}

	/** Opens a panel, or brings it to the front when it is open; `over` opens it over the scene instead of in the layout */
	open(id: string, options: { over?: boolean } = {}): void {
		const def = this.client.panels.get(id)
		const host = this.host
		if (!host || !def || !panelFits(def, this.client)) return
		// sliding out: back the way it came
		if (host.leaving(id)) {
			host.comeBack(id)
			return this.changed()
		}
		if (this.stateOf(id) !== 'closed') return this.focus(id)
		const mode = options.over === undefined ? this.modeOf(id) : options.over ? 'over' : 'docked'
		if (mode === 'over') this.overNow[1]({ ...this.over(), [this.sideOf(id)]: id })
		else host.dock(id, this.sideOf(id), true)
		this.changed()
	}

	/** Closes a panel: out of the layout, or put away from over the scene */
	close(id: string): void {
		this.shut(id, true)
	}

	/** Closes a panel at once, without sliding out: one there is no more room for (a panel of Play here, once it stops) */
	closeNow(id: string): void {
		this.shut(id, false)
	}

	/**
	 * Play here started or stopped (`editor.played` as it is now): the panels there are no longer room for closed at once,
	 * and as it starts, those of Play here that were open as it last stopped (`kept`) opened by themselves
	 */
	playChanged(kept: readonly string[] = []): void {
		for (const id of this.panels()) {
			const def = this.client.panels.get(id)
			if (def && !panelFits(def, this.client)) this.closeNow(id)
		}
		for (const id of kept) if (this.client.panels.get(id)?.when === 'play') this.open(id)
	}

	/** The panels of Play here open now: what opens by itself as it starts again, once it stops */
	playOpen(): string[] {
		return this.panels().filter((id) => this.client.panels.get(id)?.when === 'play' && this.stateOf(id) !== 'closed')
	}

	/** Opens a panel that is closed, brings it to the front when it is behind, and closes it when it is open in front */
	toggle(id: string): void {
		const state = this.stateOf(id)
		if (state === 'closed') this.open(id)
		else if (state === 'behind') this.focus(id)
		else this.close(id)
	}

	/** Whether a side has a panel of its rail open */
	sideOpen(side: DockSide): boolean {
		return this.client.panels.list().some((def) => this.sideOf(def.id) === side && OPEN.includes(this.stateOf(def.id)))
	}

	/** Puts away the open panels of a side, or brings them back */
	toggleSide(side: DockSide): void {
		const ids = this.client.panels
			.list()
			.map((def) => def.id)
			.filter((id) => this.sideOf(id) === side)
		if (this.sideOpen(side)) {
			const open = ids.filter((id) => OPEN.includes(this.stateOf(id)))
			// the one shown of each group last, so that it is the one shown again
			this.putAway[side] = [...open.filter((id) => this.stateOf(id) === 'behind'), ...open.filter((id) => this.stateOf(id) !== 'behind')]
			for (const id of open) this.close(id)
			return
		}
		const back = (this.putAway[side] ?? []).filter((id) => this.client.panels.has(id))
		for (const id of back.length ? back : ids.slice(0, 1)) this.open(id)
	}

	/** Brings an open panel behind another's tab to the front */
	focus(id: string): void {
		this.host?.activate(id)
	}

	/** Whether a panel is pinned in the layout and not shown over the scene */
	pinned(id: string): boolean {
		return this.modeOf(id) === 'docked'
	}

	/** Pins a panel into the layout or has it open over the scene */
	pin(id: string, pinned: boolean): void {
		if (!this.client.panels.has(id)) return
		const open = this.stateOf(id) !== 'closed'
		if (open) this.shut(id, false)
		this.modes.set(id, pinned ? 'docked' : 'over')
		if (open) this.open(id)
		this.changed()
	}

	/** Has a panel float on its own, over everything */
	float(id: string): void {
		const host = this.host
		if (!host || !this.client.panels.has(id)) return
		if (this.isOver(id)) this.close(id)
		host.float(id, this.sideOf(id))
		this.changed()
	}

	/** Puts a panel's icon on a rail, before the icon of panel `before`, or last */
	move(id: string, side: DockSide, before?: string): void {
		if (!this.client.panels.has(id) || before === id) return
		// in order: every icon as it is now, this one taken out and put back where it was dropped
		if (before !== undefined || this.sideOf(id) === side) {
			const now = this.all()
				.map((def) => def.id)
				.filter((each) => each !== id)
			const at = before === undefined ? -1 : now.indexOf(before)
			if (at < 0) {
				// last on its rail: after the last icon there is on it
				const last = now.map((each) => this.sideOf(each) === side).lastIndexOf(true)
				now.splice(last + 1, 0, id)
			} else now.splice(at, 0, id)
			this.order = now
		}
		if (this.sideOf(id) !== side) {
			const open = this.stateOf(id) !== 'closed'
			if (open) this.shut(id, false)
			this.sides.set(id, side)
			if (open) this.open(id)
		}
		this.changed()
	}

	/** The whole layout as plain data, to keep or hand over */
	layout(): KeptLayout {
		return {
			dock: this.host?.save() ?? {},
			sides: Object.fromEntries(this.sides),
			modes: Object.fromEntries(this.modes),
			sizes: this.sizes(),
			...(this.order.length && { order: this.order })
		}
	}

	/** Puts a layout in place from plain data as `layout` gave it */
	setLayout(layout: unknown): void {
		const kept = parseLayout(JSON.stringify(layout))
		if (!kept || !this.useKept(kept)) this.usePreset(this.startPreset())
		this.changed()
	}

	/** Puts the starting layout back */
	reset(): void {
		this.order = []
		this.usePreset(this.startPreset())
		this.changed()
	}

	/** The layouts that can be used: the presets and those the person kept, with `use`, `save` and `remove` */
	readonly layouts = {
		list: (): { id: string; name: string; own: boolean }[] => [
			...this.presets().map((preset) => ({ id: preset.id, name: preset.name, own: false })),
			...Object.keys(this.named)
				.sort()
				.map((name) => ({ id: `own:${name}`, name, own: true }))
		],
		use: (id: string): void => {
			const kept = id.startsWith('own:') ? this.named[id.slice(4)] : undefined
			const preset = this.presets().find((each) => each.id === id)
			if (kept) {
				if (!this.useKept(kept)) this.usePreset(this.startPreset())
			} else if (preset) this.usePreset(preset)
			else return
			this.changed()
		},
		save: (name: string): void => {
			const called = name.trim()
			if (!called || !this.host) return
			this.named = { ...this.named, [called]: this.layout() }
			this.keptNamed.write(this.named, this.client.runtime.storage)
			this.client.say(`The layout is kept as "${called}": Window, Layouts`)
		},
		remove: (id: string): void => {
			const { [id.replace(/^own:/, '')]: _gone, ...rest } = this.named
			this.named = rest
			this.keptNamed.write(Object.keys(this.named).length ? this.named : undefined, this.client.runtime.storage)
			this.client.changes.mark('dock')
		}
	}

	/** Adds a panel to the editor; gives back what takes it away */
	add(panel: EditorPanelDef): () => void {
		return this.client.panels.add(panel)
	}

	/** Takes a panel away by its id; the scene is never taken away */
	remove(id: string): void {
		if (id !== 'scene') this.client.panels.remove(id)
	}
}
