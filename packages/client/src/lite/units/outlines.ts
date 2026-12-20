/**
 * The lines around units and buildings (`kit.outline`, `kit.hover`, `GameView.units.select`): the client's
 * `Outlines` (`client/render/outlines.ts`) as far as entities go, on the renderer's outline layer.
 *
 * As the client's: every ask on a thing is kept, the one asked for last shows (selected, and the pointer over it:
 * the pointer's line), and taking it off shows the one before again; the pointer's is one outline that moves
 * (`hover`); what is selected is outlined as the game's view says of each entity (`select`), and no longer once it
 * is not; a look that pulses breathes from half its width to all of it over its round. A way of drawing a line (its
 * colour, its width, whether it is seen through what hides it, its pulse) is one style of the renderer's
 * (`renderer.outlines.style`), made the first time it is asked for and kept: the renderer has `OUTLINE_STYLES` of
 * them at once, and a look asked for past those is drawn in the last one made (a game has a handful).
 *
 * A doodad of the scenery (`{ doodad: id }`: lifted out of its chunk onto a copy of its own while it is) and an item
 * on the ground (`{ item: id }`) are outlined as an entity is, by the views that draw them (`OutlinedThings`). A look's
 * `style: 'glow'` (Babylon's `HighlightLayer`, its inner glow off) is a style of the renderer's that glows out from the
 * silhouette as far as four times its width, fading, not a line (`OutlineLook.glow` of `@v12-engine/render`).
 *
 * Unlike the client's: a unit of parts is outlined too (the client's layers took a model's own meshes), and one drawn
 * as a baked copy is outlined as it is (the client gave it a skeleton of its own for the line). A glow that pulses
 * swells and thins as a line does (the client's brightened and dimmed).
 */
import { type Outline, OUTLINE_STYLES, type Renderer } from '@v12-engine/render'
import type { EntityView } from '#client/client/GameState'
import type { OutlineLook } from '#client/client/looks'

/** The outline of what the pointer is over, when its look does not say: pale gold, two pixels (the client's) */
const USUAL_COLOR: readonly [number, number, number] = [1, 0.85, 0.4]
const USUAL_WIDTH = 2
/** Seconds a round of the pulse takes where the look says only that it pulses */
const USUAL_PULSE = 1.2
/** The least of its width a pulsing line thins to, as a share */
const THINNEST = 0.5

/** An outline put on something: changed, or taken off (the client's `OutlineHandle`) */
export interface UnitOutlineHandle {
	set(look: OutlineLook): void
	remove(): void
	readonly removed: boolean
}

/** What draws the line: the units' view, as far as the outlines ask it */
export interface OutlinedUnits {
	outline(id: number, style: Outline | undefined): void
}

/** What draws the line round a doodad of the scenery (`SceneryView`) and an item on the ground (`GroundItemsView`): none, not outlined */
export interface OutlinedThings {
	doodads?(): OutlinedUnits | undefined
	items?(): OutlinedUnits | undefined
}

/** What an outline is drawn around (the client's `OutlineTarget`): an entity by its id, a doodad of the scenery, an item on the ground */
export type OutlineTarget = number | { doodad: number } | { item: number }

/** A target as one word: the entries' key */
const keyOf = (target: OutlineTarget): string => (typeof target === 'number' ? `e:${target}` : 'doodad' in target ? `d:${target.doodad}` : `i:${target.item}`)

interface Entry {
	look: OutlineLook
	removed: boolean
}

interface Style {
	outline: Outline
	width: number
	/** Seconds a round of its pulse, 0 for a steady one */
	pulse: number
}

/** How a line is drawn, as one word: what a style is kept by (the client's `layerKey`, a glow drawn as a line) */
export const outlineKey = (look: OutlineLook): string => {
	const color = look.color ?? USUAL_COLOR
	const pulse = look.pulse === true ? USUAL_PULSE : look.pulse || 0
	return `${look.style === 'glow' ? 'glow' : 'line'}:${color.join(',')}:${look.width ?? USUAL_WIDTH}:${look.throughWalls ? 'through' : 'hidden'}:${pulse}`
}

/** How wide a pulsing line is, `time` seconds in (the client's `breathe`) */
export const pulsedWidth = (width: number, pulse: number, time: number): number =>
	pulse > 0 ? width * (THINNEST + (1 - THINNEST) * (0.5 + 0.5 * Math.sin((time / pulse) * Math.PI * 2))) : width

export class UnitOutlines {
	/** Every ask, by what it is on (`keyOf`), the latest last */
	private readonly entries = new Map<string, Entry[]>()
	private readonly styles = new Map<string, Style>()
	private last?: Style
	private time = 0
	/** The one outline of the pointer's, and what it is on */
	private hovering?: { key: string; handle: UnitOutlineHandle }
	/** The outlines of what is selected, by the entity: none where the look declined it */
	private readonly ofSelection = new Map<number, UnitOutlineHandle | undefined>()

	constructor(
		private readonly renderer: Renderer,
		private readonly units: OutlinedUnits,
		private readonly things: OutlinedThings = {}
	) {}

	/** Whether anything outlines an entity (or a doodad, an item) now */
	outlined(target: OutlineTarget): boolean {
		return !!this.entries.get(keyOf(target))?.length
	}

	/** Outlines an entity, a doodad or an item as the look says, until the handle takes it off */
	outline(target: OutlineTarget, look: OutlineLook = {}): UnitOutlineHandle {
		const entry: Entry = { look, removed: false }
		const id = keyOf(target)
		const stack = this.entries.get(id) ?? []
		stack.push(entry)
		this.entries.set(id, stack)
		this.show(id)
		return {
			set: (next) => {
				if (entry.removed) return
				entry.look = next
				this.show(id)
			},
			remove: () => {
				if (entry.removed) return
				entry.removed = true
				const left = (this.entries.get(id) ?? []).filter((each) => each !== entry)
				if (left.length) this.entries.set(id, left)
				else this.entries.delete(id)
				this.show(id)
			},
			get removed() {
				return entry.removed
			}
		}
	}

	/** The pointer over an entity (`kit.hover`): outlined alone, as the look says; nothing for none */
	hover(id: number | undefined, look: OutlineLook | undefined): void {
		const key = look && id !== undefined ? `${id}:${outlineKey(look)}` : ''
		if (key === (this.hovering?.key ?? '')) return
		this.hovering?.handle.remove()
		this.hovering = look && id !== undefined ? { key, handle: this.outline(id, look) } : undefined
	}

	/**
	 * A frame: the pulses breathe, and what is selected is outlined as the game's view says (`GameView.units.select`:
	 * one look for all, or decided for each entity), what no longer is let go of
	 */
	frame(
		dt: number,
		selected?: Iterable<number>,
		declared?: OutlineLook | ((entity: EntityView) => OutlineLook | false | undefined),
		entity?: (id: number) => EntityView | undefined
	): void {
		this.time += dt
		if (declared && selected) {
			const now = selected instanceof Set ? (selected as Set<number>) : new Set(selected)
			for (const [id, handle] of this.ofSelection) {
				if (now.has(id)) continue
				handle?.remove()
				this.ofSelection.delete(id)
			}
			for (const id of now) {
				if (this.ofSelection.has(id)) continue
				const of = entity?.(id)
				const look = of ? (typeof declared === 'function' ? declared(of) : declared) : undefined
				this.ofSelection.set(id, look ? this.outline(id, look) : undefined)
			}
		} else if (this.ofSelection.size) {
			for (const handle of this.ofSelection.values()) handle?.remove()
			this.ofSelection.clear()
		}
		for (const style of this.styles.values()) if (style.pulse > 0) style.outline.width = pulsedWidth(style.width, style.pulse, this.time)
	}

	/** An entity gone from the game: its outlines with it (a handle on it finds itself removed) */
	forget(id: number): void {
		const key = keyOf(id)
		for (const entry of this.entries.get(key) ?? []) entry.removed = true
		this.entries.delete(key)
		this.ofSelection.delete(id)
		this.units.outline(id, undefined)
	}

	/** A thing drawn as its latest outline says, or with none: by the view that draws it */
	private show(key: string): void {
		const stack = this.entries.get(key)
		const top = stack?.[stack.length - 1]
		const style = top ? this.styleFor(top.look).outline : undefined
		const id = Number(key.slice(2))
		const view = key[0] === 'e' ? this.units : key[0] === 'd' ? this.things.doodads?.() : this.things.items?.()
		view?.outline(id, style)
	}

	/** The style a look is drawn by, made the first time */
	private styleFor(look: OutlineLook): Style {
		const key = outlineKey(look)
		let style = this.styles.get(key)
		if (style) return style
		// (no style left to make: the last one made stands for it)
		if (this.styles.size >= OUTLINE_STYLES && this.last) return this.last
		const colour = look.color ?? USUAL_COLOR
		const width = look.width ?? USUAL_WIDTH
		style = {
			outline: this.renderer.outlines.style({ colour: [colour[0], colour[1], colour[2]], width, through: !!look.throughWalls, glow: look.style === 'glow' }),
			width,
			pulse: look.pulse === true ? USUAL_PULSE : look.pulse || 0
		}
		this.styles.set(key, style)
		this.last = style
		return style
	}

	/** The styles given back, with the renderer */
	dispose(): void {
		for (const style of this.styles.values()) style.outline.remove()
		this.styles.clear()
		this.entries.clear()
		this.ofSelection.clear()
		this.hovering = undefined
	}
}
