/**
 * What the player's hands draw in the world on the renderer of our own, each the client's with its rules as they are
 * and its meshes the kit's shapes (`lite/kit`):
 * - `LiteSelectionRings` (`client/render/rings.ts`: `SelectionRings`): a ring under each of what is selected in the
 *   colour of whose it is, a paler one under what a box being dragged is over; laid as one of the ground's circles
 *   while the ground has room (sixteen), a copy of a torus past that, so as many as are selected;
 * - `LiteFormationRings` (`client/FormationGhosts.ts`): where each of a group would stand were a dragged order let go;
 * - `LitePlacementGhost` (`client/PlacementGhost.ts`): a building about to be put down, its own model seen through
 *   in the colour of whether it fits (a prop of the units' view: `GhostModels`), over its cells one by one; a box of
 *   its height for a type with no model, a unit's type, or while its model loads, as the client's;
 * - `OrderMarks`, in a file of its own (`orderMarks.ts`): the mark where an order was given, and what it points at;
 * - `LiteAimIndicator` (`client/AimIndicator.ts`): what an ability being aimed covers, the way hero arena games draw
 *   it: a ring for its reach, the ground it covers filled in.
 *
 * The marks for the player (the formation's rings, the aim) are drawn whatever is before them (`KitLook.overAll`).
 */
import { type AimShape, footprintOf, siteOf, type Terrain, type UnitTypeDef, type Vec2 } from '@v12-engine/engine'
import type { Indicator } from '#client/client/AimIndicator'
import type { EntityView, GameState } from '#client/client/GameState'
import type { GroundRing } from '#client/client/groundMaterial'
import type { PlacementLook, PlacementPreview } from '#client/client/PlacementGhost'
import type { ModelDef } from '#client/client/looks'
import type { RingLook } from '#client/client/render/kit'
import type { WhoseColors } from '#client/client/view'
import {
	box,
	disc,
	type KitCopy,
	type KitDraw,
	type KitLook,
	type KitPaint,
	type KitPlace,
	type KitRgb,
	type KitShapeSet,
	plane,
	torus
} from '../kit'

const RING_OWN: KitRgb = [0.2, 1, 0.25]
const RING_ENEMY: KitRgb = [1, 0.18, 0.15]
const RING_NEUTRAL: KitRgb = [1, 0.85, 0.2]
const RING_PREVIEW: KitRgb = [0.85, 1, 0.75]

/** The colour of a ring by whose it is (`rings.ts`: `ringColor`), in the game's colours where it says them (`GameView.units.whose`) */
export function ringColor(
	owner: { neutral?: boolean; color: KitRgb },
	of: { mine: boolean; shared: boolean; friend: boolean },
	whose: WhoseColors = NO_WHOSE
): KitRgb {
	if (owner.neutral) return whose.neutral ?? RING_NEUTRAL
	if (of.shared && !of.mine) return owner.color
	return of.friend ? (whose.own ?? RING_OWN) : (whose.enemy ?? RING_ENEMY)
}
const NO_WHOSE: WhoseColors = {}

/** The colour of whose an entity is, to the player */
export const whoseColor = (state: GameState, entity: EntityView, whose?: WhoseColors): KitRgb =>
	ringColor(state.player(entity.owner), { mine: state.isMine(entity), shared: state.mayCommand(entity), friend: state.isFriend(entity) }, whose)

/** How wide the ring round an entity is, across: a building's round its ground, a unit's a little wider than it */
export function ringSize(entity: EntityView): number {
	const fp = entity.def.footprint
	return fp ? Math.max(fp.w, fp.d) * 1.25 : entity.def.radius * 2 + 0.35
}

/** Copies of one shape, as many as are shown this frame: those made before used again, the rest taken away */
export class Pool {
	private readonly copies: KitCopy[] = []
	private used = 0

	constructor(private readonly set: KitShapeSet) {}

	get shown(): number {
		return this.used
	}

	next(place: KitPlace, paint: KitPaint): void {
		const copy = this.copies[this.used]
		if (copy) {
			copy.set(place)
			copy.paint(paint)
		} else this.copies.push(this.set.add(place, paint))
		this.used++
	}

	/** The frame's copies are all said: those past them go. Then the next frame starts over */
	end(): void {
		while (this.copies.length > this.used) this.copies.pop()!.remove()
		this.used = 0
	}

	clear(): void {
		this.used = 0
		this.end()
	}
}

/** The ground's circles, by name (`GroundView.rings`) */
interface Circles {
	set(name: string, ring: GroundRing | null): boolean
}

/** What the rings read of the game */
export interface RingsHost {
	readonly state: GameState
	readonly terrain: Terrain
	/** The game's ring for an entity, where it decides one (`GameView.units.ring`) */
	ringLook?(entity: EntityView): RingLook | undefined
	/** The colour of the ring under what a box would select, where the game says (`GameView.fx.marks.preview`) */
	readonly preview?: KitRgb
	/** The game's colours of whose a thing is (`GameView.units.whose`) */
	whose?(): WhoseColors | undefined
}

export class LiteSelectionRings {
	private readonly pool: Pool
	private readonly onGround = new Set<string>()
	private readonly at: Vec2 = { x: 0, z: 0 }
	private readonly seen = new Set<string>()
	private readonly wanted: { name: string; entity: EntityView; colour: KitRgb; size: number }[] = []

	constructor(
		private readonly host: RingsHost,
		private readonly ground: Circles,
		draw: KitDraw | undefined
	) {
		// the client's ring: a torus a unit across, sized a copy; drawn as it is where the ground has no room for it
		this.pool = new Pool(
			draw ? draw.shape('selection-ring', () => torus({ diameter: 1, thickness: 0.09, tessellation: 40 }), { unlit: true, capacity: 64 }) : NO_SET
		)
	}

	/** How many rings are copies of the torus this frame, the ground having no room for them */
	get copies(): number {
		return this.shownCopies
	}

	private shownCopies = 0

	/** A frame: a ring under each selected entity, a paler one under each a box would add, where each is drawn between two ticks */
	frame(alpha: number, selected: readonly number[], previewed: readonly number[]): void {
		const { state, terrain } = this.host
		const { seen, wanted } = this
		seen.clear()
		wanted.length = 0
		for (const id of selected) {
			const entity = state.get(id)
			if (!entity || entity.hidden) continue
			const look = this.host.ringLook?.(entity)
			if (look?.hidden) continue
			const colour = look?.color ?? whoseColor(state, entity, this.host.whose?.())
			seen.add(`ring:${id}`)
			wanted.push({ name: `ring:${id}`, entity, colour, size: look?.size ?? ringSize(entity) })
		}
		for (const id of previewed) {
			const entity = state.get(id)
			// (already selected ones have a ring)
			if (!entity || entity.hidden || seen.has(`ring:${id}`)) continue
			seen.add(`preview:${id}`)
			wanted.push({ name: `preview:${id}`, entity, colour: this.host.preview ?? RING_PREVIEW, size: ringSize(entity) })
		}
		// those gone since the last frame let go of the ground's room, before the rest ask for it
		for (const name of this.onGround)
			if (!seen.has(name)) {
				this.ground.set(name, null)
				this.onGround.delete(name)
			}
		for (const { name, entity, colour, size } of wanted) {
			const { x, z } = entity.at(alpha, this.at)
			if (this.ground.set(name, { x, z, radius: size / 2, width: Math.min(Math.max(size * 0.07, 0.08), 0.3), color: colour })) {
				this.onGround.add(name)
				continue
			}
			this.onGround.delete(name)
			this.pool.next({ x, y: terrain.heightAt(x, z) + 0.06, z, scale: [size, 1, size] }, { colour })
		}
		this.shownCopies = this.pool.shown
		this.pool.end()
	}

	dispose(): void {
		for (const name of this.onGround) this.ground.set(name, null)
		this.onGround.clear()
		this.pool.clear()
	}
}

/** The set that draws nothing: the rings where there is no kit (a test of the hands) */
const NO_COPY: KitCopy = { set() {}, paint() {}, remove() {}, on: () => () => {} }
export const NO_SET: KitShapeSet = { add: () => NO_COPY, count: 0, reshape() {}, dispose() {} }

/** A mark for the player: its colour as it is, seen through, whatever is before it */
export const MARK: KitLook = { unlit: true, seenThrough: true, bothSides: true, overAll: true }

const FORMATION: KitRgb = [0.3, 1, 0.45]
/** How far above the ground the formation's rings are drawn, not to flicker in it */
const FORMATION_LIFT = 0.12

export class LiteFormationRings {
	private readonly pool: Pool
	private count = 0

	constructor(
		draw: KitDraw,
		private readonly terrain: Terrain,
		/** Their colour: the game's ring marks, or the client's */
		private readonly colour: KitRgb = FORMATION
	) {
		this.pool = new Pool(draw.shape('formation-ghost', () => torus({ diameter: 1, thickness: 0.16, tessellation: 24 }), MARK))
	}

	/** How many rings are shown now */
	get shown(): number {
		return this.count
	}

	/** Draws these and puts the rest away; none puts them all away */
	show(ghosts: readonly { at: Vec2; radius: number }[] | undefined): void {
		const list = ghosts ?? []
		for (const { at, radius } of list)
			this.pool.next(
				{ x: at.x, y: this.terrain.heightAt(at.x, at.z) + FORMATION_LIFT, z: at.z, scale: [radius * 2, 1, radius * 2] },
				{ colour: this.colour, alpha: 0.9 }
			)
		this.count = list.length
		this.pool.end()
	}

	dispose(): void {
		this.pool.clear()
	}
}

const FITS: KitRgb = [0.25, 1, 0.35]
const BLOCKED: KitRgb = [1, 0.2, 0.15]

/** What a placement ghost draws a building's own model with: the units' view's props (`UnitsView.prop`, `tint`, `hide`) */
export interface GhostModelHost {
	/** A type's model, where its look has one */
	modelOf(type: string): ModelDef | undefined
	prop(
		model: ModelDef,
		at: { x: number; z: number }
	): Promise<{ readonly id: number; place(at: { x: number; z: number }): void; remove(): void } | undefined>
	/** Its colour laid over it whole */
	tint(id: number, colour: readonly [number, number, number]): void
	hide(id: number, hidden: boolean): void
}

/**
 * The see-through models of the types being placed (the client's `PlacementGhost.modelOf`): a prop of the units' view a
 * type, made the first time it is shown (a box stands for it meanwhile), its look's materials blended at the ghost's
 * opacity, its colour laid over it whole; hidden while another or none is shown, let go of with the ghost
 */
export class GhostModels {
	private readonly made = new Map<string, Awaited<ReturnType<GhostModelHost['prop']>> | null | 'loading'>()
	private shown?: { id: number; colour: string }
	private disposed = false

	constructor(
		private readonly host: GhostModelHost,
		private readonly opacity: number
	) {}

	/** A type's model where it stands, in a colour: false where it has none to show (yet) */
	show(type: string, at: { x: number; z: number }, colour: readonly [number, number, number]): boolean {
		let made = this.made.get(type)
		if (made === undefined) {
			const model = this.host.modelOf(type)
			this.made.set(type, (made = model ? 'loading' : null))
			if (model) {
				const alpha = Math.min(Math.max(this.opacity, 0.01), 0.999)
				void this.host.prop({ ...model, material: { '*': { alpha, backFaces: false } } }, at).then(
					(prop) => {
						if (this.disposed) return prop?.remove()
						this.made.set(type, prop ?? null)
						if (prop && this.shown?.id !== prop.id) this.host.hide(prop.id, true)
					},
					() => this.made.set(type, null)
				)
			}
		}
		if (!made || made === 'loading') {
			this.hide()
			return false
		}
		if (this.shown && this.shown.id !== made.id) this.hide()
		made.place(at)
		const key = colour.join()
		if (this.shown?.id !== made.id) {
			this.host.hide(made.id, false)
			this.shown = { id: made.id, colour: '' }
		}
		if (this.shown.colour !== key) {
			this.host.tint(made.id, colour)
			this.shown.colour = key
		}
		return true
	}

	/** Whether a model is shown now */
	get showing(): boolean {
		return !!this.shown
	}

	hide(): void {
		if (this.shown) this.host.hide(this.shown.id, true)
		this.shown = undefined
	}

	dispose(): void {
		this.disposed = true
		for (const made of this.made.values()) if (made && made !== 'loading') made.remove()
		this.made.clear()
		this.shown = undefined
	}
}

export class LitePlacementGhost implements PlacementPreview {
	private readonly body: Pool
	private readonly whole: Pool
	private readonly cells: Pool
	private readonly models?: GhostModels

	constructor(
		draw: KitDraw,
		private readonly terrain: Terrain,
		/** How tall a type stands, as its look says: 2 where it says nothing */
		private readonly heightOf: (type: string) => number | undefined,
		private readonly look: PlacementLook = {},
		/** What draws a building's own model: none, the box for every type */
		models?: GhostModelHost
	) {
		if (models && look.model !== false) this.models = new GhostModels(models, look.opacity ?? 0.45)
		// lit, for the building's shape to show; glowing a little in its colour
		this.body = new Pool(draw.shape('placement-ghost', () => box({ size: 1 }), { seenThrough: true }))
		// the ground it takes, a flat box a hair above the ground; and its cells one by one, the colour of each its own
		this.whole = new Pool(draw.shape('placement-cells', () => box({ size: 1 }), { unlit: true, seenThrough: true }))
		this.cells = new Pool(
			draw.shape('placement-cell', () => box({ width: 0.92, height: 0.04, depth: 0.92 }), { unlit: true, seenThrough: true, capacity: 64 })
		)
	}

	/** How many shapes it shows now: the building, its ground, its cells */
	get shown(): number {
		return this.count
	}

	private count = 0

	private lay(cells: readonly { x: number; z: number; blocked: boolean }[]): void {
		for (const { x, z, blocked } of cells)
			this.cells.next(
				{ x: x + 0.5, y: this.terrain.heightAt(x + 0.5, z + 0.5) + 0.05, z: z + 0.5 },
				{ colour: blocked ? (this.look.blocked ?? BLOCKED) : (this.look.fits ?? FITS), alpha: 0.45 }
			)
	}

	private done(): void {
		this.count = this.body.shown + this.whole.shown + this.cells.shown + (this.models?.showing ? 1 : 0)
		this.body.end()
		this.whole.end()
		this.cells.end()
	}

	show(def: UnitTypeDef, point: Vec2, fits: boolean, blocked?: readonly boolean[]): void {
		const fp = footprintOf(def)
		const site = siteOf(def, point)
		const ground = this.terrain.heightAt(site.x, site.z)
		const colour = (fits ? this.look.fits : this.look.blocked) ?? (fits ? FITS : BLOCKED)
		const height = (this.heightOf(def.id) ?? 2) * 0.6
		// a building's own model (a unit's type put down in the editor is a character's: the box for it)
		const modelled = def.kind !== 'unit' && !!this.models?.show(def.id, site, colour)
		if (!modelled)
			this.body.next(
				{ x: site.x, y: ground + height / 2 + 0.05, z: site.z, scale: [fp.w, height, fp.d] },
				{ colour, glow: [colour[0] * 0.35, colour[1] * 0.35, colour[2] * 0.35], alpha: this.look.opacity ?? 0.45 }
			)
		if (this.look.cells !== false) {
			if (blocked?.length === fp.w * fp.d) {
				// cell by cell: those in the way in the colour of in the way; the rest in the colour of the whole, unless it is
				// the cells alone that keep it out (then they fit: they are not why)
				const rest = fits || blocked.some(Boolean)
				this.lay(
					blocked.map((cellBlocked, i) => ({ x: site.cellX + (i % fp.w), z: site.cellZ + Math.floor(i / fp.w), blocked: cellBlocked || !rest }))
				)
			} else this.whole.next({ x: site.x, y: ground + 0.04, z: site.z, scale: [fp.w, 0.04, fp.d] }, { colour, alpha: 0.35 })
		}
		this.done()
	}

	showLine(def: UnitTypeDef, pieces: readonly { point: Vec2; fits: boolean }[]): void {
		// the pieces' cells, each in the colour of whether it fits; no building over them (a line of ghosts would hide them)
		this.models?.hide()
		const fp = footprintOf(def)
		const cells: { x: number; z: number; blocked: boolean }[] = []
		for (const { point, fits } of pieces) {
			const site = siteOf(def, point)
			for (let z = 0; z < fp.d; z++) for (let x = 0; x < fp.w; x++) cells.push({ x: site.cellX + x, z: site.cellZ + z, blocked: !fits })
		}
		this.lay(cells)
		this.done()
	}

	hide(): void {
		this.models?.hide()
		if (this.count) this.done()
	}

	dispose(): void {
		this.models?.dispose()
		this.body.clear()
		this.whole.clear()
		this.cells.clear()
	}
}

const AIM: KitRgb = [0.45, 0.85, 1]
/** How far above the ground the aim is drawn, not to flicker in it; how thick its lines are; how long a piece of a path is */
const AIM_LIFT = 0.14
const EDGE = 0.07
const PIECE = 2
const QUARTER = Math.PI / 2

export class LiteAimIndicator {
	private readonly ring: Pool
	private readonly circle: Pool
	private readonly disc: Pool
	private readonly strip: Pool
	private readonly side: Pool
	/** Fans, by how wide they open: the angle is in the shape */
	private readonly fans = new Map<number, Pool>()
	private readonly edge: { colour: KitRgb; alpha: number }
	private readonly fill: { colour: KitRgb; alpha: number }

	constructor(
		private readonly draw: KitDraw,
		private readonly terrain: Terrain,
		/** Its colour: the game's (`GameView.fx.marks.aim`), or the client's */
		private readonly colour: KitRgb = AIM
	) {
		this.edge = { colour, alpha: 0.9 }
		this.fill = { colour, alpha: 0.16 }
		this.ring = new Pool(draw.shape('aim-range', () => torus({ diameter: 1, thickness: 0.012, tessellation: 96 }), MARK))
		this.circle = new Pool(draw.shape('aim-circle', () => torus({ diameter: 1, thickness: 0.03, tessellation: 64 }), MARK))
		this.disc = new Pool(draw.shape('aim-disc', () => disc({ radius: 0.5, tessellation: 64 }), MARK))
		// (a path's strips and their edges: one square, painted as a fill or as an edge)
		this.strip = new Pool(draw.shape('aim-strip', () => plane({ size: 1 }), MARK))
		this.side = new Pool(draw.shape('aim-side', () => plane({ size: 1 }), MARK))
	}

	/** How many shapes it shows now */
	get shown(): number {
		return this.count
	}

	private count = 0

	private y(x: number, z: number): number {
		return this.terrain.heightAt(x, z) + AIM_LIFT
	}

	/** Draws it. `pointer` is where on the ground the player points, when that is on the ground */
	show(indicator: Indicator | undefined, pointer: Vec2 | null, colour: KitRgb = this.colour): void {
		if (indicator) {
			this.paint(colour, 1)
			this.lay(indicator, pointer)
		}
		this.end()
	}

	/**
	 * Lays the ground of a shape beside what was laid since the last `end`, as aimed from `from` to `to` (around `to`, or
	 * from `from` the way of `to`), in a colour at an opacity (1 as made: its fill and its edges together): what the
	 * screen draws of abilities' areas (`LiteAbilityScreen`), every colour on one of these, each copy painted its own
	 */
	drawArea(area: AimShape, from: Vec2, to: Vec2, colour: KitRgb = this.colour, opacity = 1): void {
		this.paint(colour, opacity)
		this.area(area, from, to)
	}

	private paint(colour: KitRgb, opacity: number): void {
		this.edge.colour = this.fill.colour = colour
		this.edge.alpha = 0.9 * opacity
		this.fill.alpha = 0.16 * opacity
	}

	/** What was laid since the last `end` is the frame's: the copies past it taken away, and the next frame starts over */
	end(): void {
		this.count = this.ring.shown + this.circle.shown + this.disc.shown + this.strip.shown + this.side.shown
		for (const fan of this.fans.values()) {
			this.count += fan.shown
			fan.end()
		}
		this.ring.end()
		this.circle.end()
		this.disc.end()
		this.strip.end()
		this.side.end()
	}

	private lay(indicator: Indicator, pointer: Vec2 | null): void {
		const { from, range, area } = indicator
		if (range) this.ring.next({ x: from.x, y: this.y(from.x, from.z), z: from.z, scale: [range * 2, 1, range * 2] }, this.edge)
		// a game's own way of aiming draws its own pieces (`Targeting.indicator`)
		if (indicator.pieces) {
			for (const piece of indicator.pieces(pointer) ?? []) {
				const heading = piece.heading ?? 0
				this.area(piece, piece.at, { x: piece.at.x + Math.sin(heading), z: piece.at.z + Math.cos(heading) })
			}
			return
		}
		if (!area) return
		// where it points: no farther than it reaches, for what cannot go farther
		let to = indicator.at === 'caster' ? from : pointer
		if (!to) return
		const gap = Math.hypot(to.x - from.x, to.z - from.z)
		if (indicator.clamp && range && gap > range) to = { x: from.x + ((to.x - from.x) / gap) * range, z: from.z + ((to.z - from.z) / gap) * range }
		this.area(area, from, to)
	}

	private edgeCircle(x: number, z: number, radius: number): void {
		this.circle.next({ x, y: this.y(x, z), z, scale: [radius * 2, 1, radius * 2] }, this.edge)
	}

	/** A strip of a path, `length` long and `width` out on either side, its middle at a place, laid the way `heading` says */
	private stripAt(x: number, z: number, length: number, width: number, heading: number, edged = true): void {
		const dx = Math.sin(heading)
		const dz = Math.cos(heading)
		this.strip.next({ x, y: this.y(x, z), z, pitch: QUARTER, yaw: heading, scale: [width * 2, length, 1] }, this.fill)
		if (!edged) return
		for (const aside of [width, -width]) {
			const [ex, ez] = [x + dz * aside, z - dx * aside]
			this.side.next({ x: ex, y: this.y(ex, ez), z: ez, pitch: QUARTER, yaw: heading, scale: [EDGE, length, 1] }, this.edge)
		}
	}

	private fan(angle: number): Pool {
		let fan = this.fans.get(angle)
		if (!fan)
			this.fans.set(
				angle,
				(fan = new Pool(this.draw.shape(`aim-fan-${angle}`, () => disc({ radius: 1, tessellation: 48, arc: angle / (Math.PI * 2) }), MARK)))
			)
		return fan
	}

	/** The ground a shape covers, as aimed from `from` to `to`: around `to`, or from `from` the way of `to` */
	private area(area: AimShape, from: Vec2, to: Vec2): void {
		if (area.shape === 'circle') {
			this.edgeCircle(to.x, to.z, area.radius)
			this.disc.next({ x: to.x, y: this.y(to.x, to.z), z: to.z, pitch: QUARTER, scale: [area.radius * 2, area.radius * 2, 1] }, this.fill)
			return
		}
		if (area.shape === 'ring') {
			// its two edges: what is in the middle is not covered
			this.edgeCircle(to.x, to.z, area.radius)
			if (area.radius - area.width > 0.05) this.edgeCircle(to.x, to.z, area.radius - area.width)
			return
		}
		const gap = Math.hypot(to.x - from.x, to.z - from.z)
		if (gap < 0.05) return
		const heading = Math.atan2(to.x - from.x, to.z - from.z)
		const dx = Math.sin(heading)
		const dz = Math.cos(heading)
		if (area.shape === 'cone') {
			// the fan opens from the x axis on: turned so that its middle lies the way it points
			this.fan(area.angle).next(
				{
					x: from.x,
					y: this.y(from.x, from.z),
					z: from.z,
					pitch: QUARTER,
					yaw: heading - QUARTER + area.angle / 2,
					scale: [area.length, area.length, 1]
				},
				this.fill
			)
			return
		}
		if (area.shape === 'arc') {
			// a stretch of a ring around `from`, its middle the way it points: laid out in pieces along its curve
			const pieces = Math.max(Math.ceil((area.angle * area.radius) / PIECE), 1)
			const each = area.angle / pieces
			const chord = 2 * area.radius * Math.sin(each / 2)
			for (let i = 0; i < pieces; i++) {
				const angle = heading - area.angle / 2 + (i + 0.5) * each
				this.stripAt(from.x + Math.sin(angle) * area.radius, from.z + Math.cos(angle) * area.radius, area.width, chord / 2, angle, false)
			}
			return
		}
		if (area.shape === 'rect' || area.shape === 'cross') {
			// around where it points: a rectangle the way it is aimed, or two of them crossing square an eighth off it
			const turns = area.shape === 'rect' ? [heading] : [heading + Math.PI / 4, heading - Math.PI / 4]
			for (const turn of turns) this.bar(to, area.length, area.width, turn)
			return
		}
		// a path: laid out piece by piece along the ground it crosses, with an edge on either side and one across its end
		const { length, width } = area
		const pieces = Math.ceil(length / PIECE)
		const each = length / pieces
		for (let i = 0; i < pieces; i++) {
			const along = (i + 0.5) * each
			this.stripAt(from.x + dx * along, from.z + dz * along, each, width, heading)
		}
		const [ex, ez] = [from.x + dx * length, from.z + dz * length]
		this.side.next({ x: ex, y: this.y(ex, ez), z: ez, pitch: QUARTER, yaw: heading, scale: [width * 2, EDGE, 1] }, this.edge)
	}

	/** A bar `length` long and `width` out on either side, its middle at a place, in pieces along the ground, edged at both ends */
	private bar(at: Vec2, length: number, width: number, heading: number): void {
		const dx = Math.sin(heading)
		const dz = Math.cos(heading)
		const pieces = Math.max(Math.ceil(length / PIECE), 1)
		const each = length / pieces
		for (let i = 0; i < pieces; i++) {
			const along = (i + 0.5) * each - length / 2
			this.stripAt(at.x + dx * along, at.z + dz * along, each, width, heading)
		}
		for (const end of [length / 2, -length / 2]) {
			const [ex, ez] = [at.x + dx * end, at.z + dz * end]
			this.side.next({ x: ex, y: this.y(ex, ez), z: ez, pitch: QUARTER, yaw: heading, scale: [width * 2, EDGE, 1] }, this.edge)
		}
	}

	dispose(): void {
		for (const pool of [this.ring, this.circle, this.disc, this.strip, this.side, ...this.fans.values()]) pool.clear()
	}
}
