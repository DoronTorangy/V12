/**
 * The lines around units and buildings (`kit.outline`, `kit.hover`, `GameView.units.select`): the client's
 * `Outlines` (`client/render/outlines.ts`) as far as entities go, on the renderer's outline layer.
 *
 * As the client's: every ask on a thing is kept, the one asked for last shows (selected, and the pointer over it:
 * the pointer's line), and taking it off shows the one before again; the pointer's is one outline that moves
 * (`hover`), coming on what it is moved to and going from what it was on in a tenth of a second each, so that a pointer
 * drawn over a crowd does not flicker from one to the next (two styles of its own, the coming and the going); what is selected is outlined as the game's view says of each entity (`select`), and no longer once it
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
/** Seconds the pointer's line takes to come and to go */
const HOVER_FADE = 0.1
/** The least of its width a pulsing line thins to, as a share */
const THINNEST = 0.5
/** A unit that only stands before the shape of another (`UnitOutlines.shapes`): its own is drawn with no strength */
const COVER: OutlineLook = { color: [0, 0, 0], width: 0, style: 'behind' }
const NOBODY: ReadonlySet<number> = new Set()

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
const keyOf = (target: OutlineTarget): string =>
	typeof target === 'number' ? `e:${target}` : 'doodad' in target ? `d:${target.doodad}` : `i:${target.item}`

interface Entry {
	look: OutlineLook
	removed: boolean
	/** Drawn in a style of its own, not its look's: the pointer's */
	style?: Style
}

interface Style {
	outline: Outline
	width: number
	/** Seconds a round of its pulse, 0 for a steady one */
	pulse: number
}

/** The pointer's line on one thing: coming, whole or going */
interface Hovering {
	key: string
	id: number
	entry: Entry
	style: Style
	/** How much of it is there, 0 to 1 */
	share: number
	going: boolean
}

/** How a line is drawn, as one word: what a style is kept by (the client's `layerKey`, a glow drawn as a line) */
export const outlineKey = (look: OutlineLook): string => {
	const color = look.color ?? USUAL_COLOR
	const pulse = look.pulse === true ? USUAL_PULSE : look.pulse || 0
	return `${look.style ?? 'line'}:${color.join(',')}:${look.width ?? USUAL_WIDTH}:${look.throughWalls ? 'through' : 'hidden'}:${pulse}`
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
	/** The pointer's line on what it is over, and on what it was over a moment ago; the styles they take in turn */
	private readonly hovering: Hovering[] = []
	private readonly hoverStyles: Style[] = []
	/** What the pointer's line was last asked on, and how */
	private hoverKey = ''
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
		this.put(id, entry)
		return {
			set: (next) => {
				if (entry.removed) return
				entry.look = next
				this.show(id)
			},
			remove: () => this.take(id, entry),
			get removed() {
				return entry.removed
			}
		}
	}

	private put(key: string, entry: Entry): void {
		const stack = this.entries.get(key) ?? []
		stack.push(entry)
		this.entries.set(key, stack)
		this.show(key)
	}

	private take(key: string, entry: Entry): void {
		if (entry.removed) return
		entry.removed = true
		const left = (this.entries.get(key) ?? []).filter((each) => each !== entry)
		if (left.length) this.entries.set(key, left)
		else this.entries.delete(key)
		this.show(key)
	}

	/**
	 * The pointer over an entity (`kit.hover`): outlined alone, as the look says; nothing for none. Its line comes and goes
	 * with the frames (`frame`), in a tenth of a second
	 */
	hover(id: number | undefined, look: OutlineLook | undefined): void {
		const key = look && id !== undefined ? `${id}:${outlineKey(look)}` : ''
		if (key === this.hoverKey) return
		this.hoverKey = key
		const { hovering } = this
		for (const each of hovering) each.going = each.key !== key
		if (!look || id === undefined || hovering.some((each) => each.key === key)) return
		// (one line comes and one goes: of two going, the fainter is let go of at once)
		while (hovering.length >= 2) this.unhover(hovering[0].share <= hovering[1].share ? 0 : 1)
		const style = this.hoverStyle(look)
		const entry: Entry = { look, removed: false, style }
		hovering.push({ key, id, entry, style, share: 0, going: false })
		style.outline.width = 0
		this.put(keyOf(id), entry)
	}

	private unhover(at: number): void {
		const [gone] = this.hovering.splice(at, 1)
		this.take(keyOf(gone.id), gone.entry)
	}

	/** One of the pointer's two styles, the one not in use, set to a look: a shared one where the renderer has none left */
	private hoverStyle(look: OutlineLook): Style {
		let style = this.hoverStyles.find((each) => !this.hovering.some((line) => line.style === each))
		if (!style) {
			if (this.count >= OUTLINE_STYLES) return this.styleFor(look)
			this.hoverStyles.push((style = this.made(look)))
		}
		const { outline } = style
		const [r, g, b] = look.color ?? USUAL_COLOR
		outline.colour[0] = r
		outline.colour[1] = g
		outline.colour[2] = b
		outline.through = !!look.throughWalls
		outline.glow = look.style === 'glow'
		outline.behind = look.style === 'behind'
		style.width = look.width ?? USUAL_WIDTH
		style.pulse = look.pulse === true ? USUAL_PULSE : look.pulse || 0
		return style
	}

	/** How many of the renderer's styles are taken */
	private get count(): number {
		return this.styles.size + this.hoverStyles.length
	}

	/** Units drawn as their own shape where something hides them (`shapes`), each by its look: any outline asked for on one shows in its place */
	private readonly shapesOf = new Map<number, OutlineLook>()

	/**
	 * The units to draw the shapes of where something stands before them (`SeeThrough.shaped`), in the colour of each, so
	 * strong, and those `beside` them, drawn over by no shape of another and with none of their own; those of before and
	 * not among them are no longer
	 */
	shapes(
		units: ReadonlySet<number>,
		strength: number,
		colour: (id: number) => readonly [number, number, number],
		beside: ReadonlySet<number> = NOBODY
	): void {
		const { shapesOf } = this
		for (const id of shapesOf.keys())
			if (!units.has(id) && !beside.has(id)) {
				shapesOf.delete(id)
				this.show(keyOf(id))
			}
		for (const id of units) {
			if (shapesOf.has(id) && shapesOf.get(id) !== COVER) continue
			shapesOf.set(id, { color: [...colour(id)], width: strength, style: 'behind' })
			this.show(keyOf(id))
		}
		for (const id of beside) {
			if (shapesOf.get(id) === COVER) continue
			shapesOf.set(id, COVER)
			this.show(keyOf(id))
		}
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
		const { hovering } = this
		for (let i = hovering.length - 1; i >= 0; i--) {
			const line = hovering[i]
			line.share = Math.min(Math.max(line.share + ((line.going ? -1 : 1) * dt) / HOVER_FADE, 0), 1)
			if (line.going && line.share === 0) this.unhover(i)
			else if (this.hoverStyles.includes(line.style)) line.style.outline.width = pulsedWidth(line.style.width, line.style.pulse, this.time) * line.share
		}
		for (const style of this.styles.values()) if (style.pulse > 0) style.outline.width = pulsedWidth(style.width, style.pulse, this.time)
	}

	/** An entity gone from the game: its outlines with it (a handle on it finds itself removed) */
	forget(id: number): void {
		const key = keyOf(id)
		for (const entry of this.entries.get(key) ?? []) entry.removed = true
		this.entries.delete(key)
		this.ofSelection.delete(id)
		this.shapesOf.delete(id)
		for (let i = this.hovering.length - 1; i >= 0; i--) if (this.hovering[i].id === id) this.hovering.splice(i, 1)
		this.units.outline(id, undefined)
	}

	/** A thing drawn as its latest outline says, or with none: by the view that draws it */
	private show(key: string): void {
		const stack = this.entries.get(key)
		const id = Number(key.slice(2))
		const top = stack?.[stack.length - 1]
		const look = top?.look ?? (key[0] === 'e' ? this.shapesOf.get(id) : undefined)
		const style = (top?.style ?? (look && this.styleFor(look)))?.outline
		const view = key[0] === 'e' ? this.units : key[0] === 'd' ? this.things.doodads?.() : this.things.items?.()
		view?.outline(id, style)
	}

	/** The style a look is drawn by, made the first time */
	private styleFor(look: OutlineLook): Style {
		const key = outlineKey(look)
		let style = this.styles.get(key)
		if (style) return style
		// (no style left to make: the last one made stands for it)
		if (this.count >= OUTLINE_STYLES && this.last) return this.last
		style = this.made(look)
		this.styles.set(key, style)
		this.last = style
		return style
	}

	private made(look: OutlineLook): Style {
		const colour = look.color ?? USUAL_COLOR
		const width = look.width ?? USUAL_WIDTH
		return {
			outline: this.renderer.outlines.style({
				colour: [colour[0], colour[1], colour[2]],
				width,
				through: !!look.throughWalls,
				glow: look.style === 'glow',
				behind: look.style === 'behind'
			}),
			width,
			pulse: look.pulse === true ? USUAL_PULSE : look.pulse || 0
		}
	}

	/** The styles given back, with the renderer */
	dispose(): void {
		for (const style of this.styles.values()) style.outline.remove()
		for (const style of this.hoverStyles) style.outline.remove()
		this.styles.clear()
		this.hoverStyles.length = 0
		this.entries.clear()
		this.ofSelection.clear()
		this.hovering.length = 0
		this.hoverKey = ''
	}
}
