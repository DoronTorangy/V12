import { createSignal } from 'solid-js'

/*
 * The HUD's layout, as an immediate-mode GUI lets one have it: every part of the HUD and every panel of the game's own
 * is a section the player moves, scales, collapses and locks (in the layout mode, Alt+Shift+L, or with Alt held), kept for the
 * next game of the same kind. Where a section is, is how far it was moved from where the HUD puts it, so the HUD's
 * own placing (and a window of another size) still holds. The game sets what may move and where things start
 * (`GameView.hud.layout`); code reads and changes all of it (`client.layout`).
 */

/**
 * What may be done with a section, and where it starts: what the game says (`GameView.hud.layout`)
 *
 * @beta
 */
export interface SectionSettings {
	/** Moved by the player. True when left out */
	movable?: boolean
	/** Folded away to a tab. True when left out */
	collapsible?: boolean
	/** Made bigger or smaller. True when left out */
	scalable?: boolean
	/** Kept where it is until unlocked, by the player or code */
	locked?: boolean
	/** Where it starts, moved from the HUD's own place, in pixels, and how big */
	dx?: number
	/** Pixels it is moved down from the HUD's own place */
	dy?: number
	/** Its size as a share of the HUD's, 1 as drawn */
	scale?: number
	/** Whether it starts folded away to a tab */
	collapsed?: boolean
}

/**
 * How a game sets its sections: by id, or worked out for each in code
 *
 * @beta
 */
export type LayoutSpec = Record<string, SectionSettings> | ((id: string) => SectionSettings | undefined)

/**
 * Where a section is and how it is, now
 *
 * @beta
 */
export interface SectionState {
	/** Moved this far from the HUD's own place, in CSS pixels */
	dx: number
	/** Pixels it is moved down, in CSS pixels */
	dy: number
	/** 1 as the HUD draws it */
	scale: number
	/** The point it is scaled about, in pixels from the page's top left, as it is before being moved */
	ox: number
	/** The point's y it is scaled about, in pixels from the page's top */
	oy: number
	/** Whether it is folded away to a tab */
	collapsed: boolean
	/** Whether the player cannot move it until it is unlocked */
	locked: boolean
	/** Where its tab is while it is folded away, in pixels from the HUD's top left: where it was when folded */
	tab?: { x: number; y: number }
}

/**
 * A section's state with what may be done with it
 *
 * @beta
 */
export interface Section extends SectionState {
	/** The section's id, which a layout names it by */
	id: string
	/** Whether the player may move it */
	movable: boolean
	/** Whether the player may fold it away to a tab */
	collapsible: boolean
	/** Whether the player may make it bigger or smaller */
	scalable: boolean
}

const MIN_SCALE = 0.5
const MAX_SCALE = 2

const fresh = (): SectionState => ({ dx: 0, dy: 0, scale: 1, ox: 0, oy: 0, collapsed: false, locked: false })

/**
 * A box on the screen, in CSS pixels
 *
 * @beta
 */
export interface Box {
	/** The box's left edge, in CSS pixels */
	left: number
	/** The box's top edge, in CSS pixels */
	top: number
	/** The box's right edge, in CSS pixels */
	right: number
	/** The box's bottom edge, in CSS pixels */
	bottom: number
}

/**
 * How far to move a box that is being moved by (`dx`, `dy`), for it to snap: an edge within `reach` of an edge of
 * the screen (kept `margin` in), or of another box (next to it, or lined up with it), goes to it
 *
 * @beta
 */
export function snap(
	moving: Box,
	dx: number,
	dy: number,
	others: readonly Box[],
	view: { width: number; height: number },
	options: { reach?: number; margin?: number } = {}
): { dx: number; dy: number } {
	const reach = options.reach ?? 8
	const margin = options.margin ?? 10
	const at = { left: moving.left + dx, right: moving.right + dx, top: moving.top + dy, bottom: moving.bottom + dy }
	// what each edge of the box could go to, along x and along y
	const xs = [margin, view.width - margin]
	const ys = [margin, view.height - margin]
	for (const other of others) {
		xs.push(other.left, other.right, other.left - margin / 2, other.right + margin / 2)
		ys.push(other.top, other.bottom, other.top - margin / 2, other.bottom + margin / 2)
	}
	const nearest = (edges: number[], targets: number[]) => {
		let best = 0
		let distance = reach + 1
		for (const edge of edges) {
			for (const target of targets) {
				const d = target - edge
				if (Math.abs(d) < distance) {
					distance = Math.abs(d)
					best = d
				}
			}
		}
		return distance <= reach ? best : 0
	}
	return { dx: dx + nearest([at.left, at.right], xs), dy: dy + nearest([at.top, at.bottom], ys) }
}

/**
 * The layout of the HUD while a game is on (see the top of this file). The client has one: `client.layout`
 *
 * @beta
 */
export class HudLayout {
	private readonly states = new Map<string, SectionState>()
	private readonly listeners = new Set<(id: string | undefined) => void>()
	/**
	 * What the HUD reads to follow changes. The truth is the plain fields: a Solid signal written outside a flush
	 * reads as it was until the flush, and what is told of a change (`onChange`) must read it as it is
	 */
	private readonly version = createSignal(0)
	private isEditing = false

	constructor(
		/** Where the layout is kept between games, by the kind of game: none to keep nothing */
		private readonly storageKey: string | undefined,
		/** What the game says about its sections */
		private readonly spec?: LayoutSpec,
		/** Where it was kept before, read when there is nothing where it is kept now */
		private readonly legacyKey?: string
	) {
		this.load()
	}

	/** Whether the layout mode is on: every section shows its box, to move, scale, fold and lock */
	editing(): boolean {
		this.version[0]()
		return this.isEditing
	}

	/** Turns the layout mode on or off */
	edit(on = !this.isEditing): void {
		this.isEditing = on
		this.notify(undefined)
	}

	/** A section as it is now, with what the game lets be done with it. Read inside the HUD, it updates as it changes */
	get(id: string): Readonly<Section> {
		this.version[0]()
		const settings = this.settingsOf(id)
		const state = this.states.get(id) ?? this.startOf(id)
		return {
			id,
			...state,
			movable: settings.movable !== false,
			collapsible: settings.collapsible !== false,
			scalable: settings.scalable !== false
		}
	}

	/** Every section that was moved, scaled, folded or locked, by id */
	all(): Record<string, Readonly<SectionState>> {
		this.version[0]()
		return Object.fromEntries(this.states)
	}

	/**
	 * Changes a section: where it is, how big, folded, locked. What the game does not allow is left as it is. `keep:
	 * false` does not keep it for the next game yet: while it is dragged, kept once it is let go of
	 */
	set(id: string, change: Partial<SectionState>, options: { keep?: boolean } = {}): void {
		const now = this.get(id)
		const next: SectionState = { ...(this.states.get(id) ?? this.startOf(id)), ...change }
		if (!now.movable) {
			next.dx = now.dx
			next.dy = now.dy
		}
		if (!now.scalable) next.scale = now.scale
		if (!now.collapsible) next.collapsed = now.collapsed
		next.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next.scale))
		this.states.set(id, next)
		if (options.keep !== false) this.save()
		this.notify(id)
	}

	/** Keeps the layout for the next game of the same kind, as it is now: after a drag (see `set`) */
	keep(): void {
		this.save()
	}

	/** Moves a section by so much more, as the player drags it. Not while it is locked */
	moveBy(id: string, dx: number, dy: number): void {
		const now = this.get(id)
		if (now.locked) return
		this.set(id, { dx: now.dx + dx, dy: now.dy + dy })
	}

	/** Locks a section against moves, or unlocks it with `false` */
	lock(id: string, locked = true): void {
		this.set(id, { locked })
	}

	/** Folds a section away to a tab, or opens it with `false` */
	collapse(id: string, collapsed = true): void {
		this.set(id, { collapsed })
	}

	/** Back to where the game starts it, one section or all of them */
	reset(id?: string): void {
		if (id === undefined) this.states.clear()
		else this.states.delete(id)
		this.save()
		this.notify(id)
	}

	/** Calls back when a section changes (with its id), or the layout mode or all of it (with none), until what this gives back is called */
	onChange(listener: (id: string | undefined) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/** The whole layout as plain data, to keep or send somewhere */
	toJSON(): Record<string, SectionState> {
		return Object.fromEntries([...this.states].map(([id, state]) => [id, { ...state }]))
	}

	/** Puts a layout from `toJSON` in place of this one */
	fromJSON(layout: Record<string, Partial<SectionState>>): void {
		this.states.clear()
		for (const [id, state] of Object.entries(layout)) this.states.set(id, { ...fresh(), ...state })
		this.save()
		this.notify(undefined)
	}

	private settingsOf(id: string): SectionSettings {
		const { spec } = this
		return (typeof spec === 'function' ? spec(id) : spec?.[id]) ?? {}
	}

	private startOf(id: string): SectionState {
		const settings = this.settingsOf(id)
		return {
			...fresh(),
			dx: settings.dx ?? 0,
			dy: settings.dy ?? 0,
			scale: settings.scale ?? 1,
			collapsed: settings.collapsed ?? false,
			locked: settings.locked ?? false
		}
	}

	private notify(id: string | undefined): void {
		this.version[1]((value) => value + 1)
		for (const listener of this.listeners) listener(id)
	}

	private load(): void {
		if (!this.storageKey) return
		try {
			const kept = globalThis.localStorage?.getItem(this.storageKey) ?? (this.legacyKey ? globalThis.localStorage?.getItem(this.legacyKey) : null)
			if (!kept) return
			for (const [id, state] of Object.entries(JSON.parse(kept) as Record<string, Partial<SectionState>>))
				this.states.set(id, { ...fresh(), ...state })
		} catch {
			// a layout that cannot be read is no layout
		}
	}

	private save(): void {
		if (!this.storageKey) return
		try {
			globalThis.localStorage?.setItem(this.storageKey, JSON.stringify(this.toJSON()))
		} catch {
			// kept for this game only, then
		}
	}
}
