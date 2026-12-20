import type { Layer } from '#engine/defs'
import { attackStat } from '#engine/attacks'
import { distSq, type Vec2 } from '#engine/math'
import type { EntityState } from '#engine/session/protocol'
import type { AiView } from './view'
import { CELL } from './reach'

/*
 * The threat map: where the strength is (AI plan, A4). An **influence map**, the standard idea written plainly: a
 * coarse grid over the map where each cell holds the strength of the friendly units and of the enemy units that can
 * reach it. A brain's questions about places become reads of a few cells: "is my expansion in danger" is the enemy
 * strength at its cell, "where is it safe" is where the net is friendly, "where are they raiding" is the hot cells
 * near what is mine. It is cheap to make (one pass over what is in sight, each unit painted onto the cells it reaches)
 * and made only when something asks, once a think (`AiView.threat`): the view is of one think, and so is this.
 *
 * Reach is the unit's range, and a little more for its speed: what it could be hitting within a moment. Strength is
 * painted in full within range and fades to nothing at the edge of reach. Two layers are kept, for what a unit can
 * hit: `ground` holds the strength of what reaches things on the ground, `air` of what reaches things in the air, so
 * that gryphons over footmen read as safe in the air and a tower reads on both. Built from what is in sight only;
 * `remembered: true` adds the enemy structures seen before and out of sight (their towers), which may be gone
 */

/** Seconds of movement that count towards a unit's reach: what it could be hitting within a moment */
const SPREAD = 1.5

/**
 * How much of a unit's strength a cell `d` away gets, for an attack reaching `range` (its size in): all of it within, fading
 * to nothing over `spread` past it
 */
function reachWeight(d: number, range: number, spread: number): number {
	const half = CELL / 2
	const reach = range + spread
	const fade = reach - range
	if (d <= range + half) return 1
	return fade > 0 && d < reach + half ? (reach + half - d) / fade : 0
}

/**
 * What the threat map reads at a place: the strength of the friendly units (one's own and allies') and of the enemy
 * units (rivals' and creeps') that can reach it, and the difference
 *
 * @beta
 */
export interface Threat {
	/** The strength of one's own and allies' units that reach the place */
	friendly: number
	/** The strength of rivals' and creeps' units that reach it */
	enemy: number
	/** `friendly - enemy`: above 0 where one's own side is stronger */
	net: number
}

/**
 * A cell of the threat map with what it reads (`ThreatMap.hot`, `cells`)
 *
 * @beta
 */
export interface ThreatCell extends Threat {
	/** The middle of the cell */
	at: Vec2
	/** The cell's column on the grid, counted from 0 */
	col: number
	/** The cell's row on the grid, counted from 0 */
	row: number
}

/**
 * What a read of the map is for: the layer the thing asked about is on (`ground` when left out: what can reach things
 * on the ground), and whether the enemy structures remembered and out of sight count too (a tower seen before)
 *
 * @beta
 */
export interface ThreatQuery {
	/** The layer the thing asked about is on; `ground` when left out */
	layer?: Layer
	/** Whether enemy structures remembered but out of sight count too */
	remembered?: boolean
}

const ZERO: Threat = Object.freeze({ friendly: 0, enemy: 0, net: 0 })

/** The two grids of one reading: what can reach the ground, what can reach the air */
interface Grids {
	friendly: Record<Layer, Float64Array>
	enemy: Record<Layer, Float64Array>
}

/**
 * Where the strength is, on a coarse grid over the map (`AiView.threat`, `Brain.threat`): `at(point)` reads a place,
 * `around(point, radius)` the worst cell near it, `hot()` the cells where the enemy is strongest near what is one's
 * own, `cells()` every cell with something in it (for a drawing of it). Made from the view's picture when first asked,
 * once a think; all zeros for no point, or one off the map, so that a question about "the first base known" needs no
 * guard
 *
 * @beta
 */
export class ThreatMap {
	/** Cells across and down, and the side of one */
	readonly cols: number
	/** How many cells down the grid has */
	readonly rows: number
	/** The side of a cell in cells of the map */
	readonly cell = CELL
	private seen: Grids | undefined
	private withRemembered: Grids | undefined

	constructor(
		/** The picture it is made from */
		readonly view: AiView
	) {
		const { terrain } = view.session
		this.cols = Math.max(1, Math.ceil(terrain.width / CELL))
		this.rows = Math.max(1, Math.ceil(terrain.depth / CELL))
	}

	/** The grids of a reading, made when first asked */
	private grids(remembered: boolean): Grids {
		if (remembered) return (this.withRemembered ??= this.build(true))
		return (this.seen ??= this.build(false))
	}

	/** One pass over the picture: each fighter painted onto the cells it reaches, on the layers it can hit */
	private build(remembered: boolean): Grids {
		const size = this.cols * this.rows
		const grids: Grids = {
			friendly: { ground: new Float64Array(size), air: new Float64Array(size) },
			enemy: { ground: new Float64Array(size), air: new Float64Array(size) }
		}
		const { view } = this
		for (const entity of view.mine) this.paint(grids.friendly, entity)
		for (const entity of view.allies) this.paint(grids.friendly, entity)
		const hostile = remembered ? view.hostile.known() : view.hostile
		for (const entity of hostile) this.paint(grids.enemy, entity)
		return grids
	}

	/** A unit's strength onto the cells within its reach: in full within its range, fading to nothing at the edge */
	private paint(side: Record<Layer, Float64Array>, entity: EntityState): void {
		if (entity.health <= 0) return
		const { view } = this
		const def = view.def(entity)
		const attacks = def.attacks
		if (!attacks?.length) return
		const strength = view.strength.of(entity)
		if (!(strength > 0)) return
		const stats = view.strength.statsOf(entity, def)
		// how far it reaches each layer: the farthest of its attacks that hit there, -1 for none
		let ground = -1
		let air = -1
		for (const attack of attacks) {
			const { targets } = attack
			const range = attackStat(stats, attack, 'range')
			if (!targets || targets.some((entry) => entry !== 'air')) ground = Math.max(ground, range)
			if (targets?.includes('air')) air = Math.max(air, range)
		}
		if (ground < 0 && air < 0) return
		const spread = stats.moveSpeed * SPREAD
		const far = Math.max(ground, air) + def.radius + spread
		const c0 = this.col(entity.x - far)
		const c1 = this.col(entity.x + far)
		const r0 = this.row(entity.z - far)
		const r1 = this.row(entity.z + far)
		for (let r = r0; r <= r1; r++) {
			for (let c = c0; c <= c1; c++) {
				// the nearest point of the cell to the unit: a cell it stands in or touches with its range is within it in full
				const nx = Math.max(c * CELL, Math.min(entity.x, (c + 1) * CELL))
				const nz = Math.max(r * CELL, Math.min(entity.z, (r + 1) * CELL))
				const d = Math.sqrt(distSq({ x: nx, z: nz }, entity))
				const index = r * this.cols + c
				if (ground >= 0) side.ground[index] += strength * reachWeight(d, ground + def.radius, spread)
				if (air >= 0) side.air[index] += strength * reachWeight(d, air + def.radius, spread)
			}
		}
	}

	private col(x: number): number {
		return Math.min(this.cols - 1, Math.max(0, Math.floor(x / CELL)))
	}

	private row(z: number): number {
		return Math.min(this.rows - 1, Math.max(0, Math.floor(z / CELL)))
	}

	/** Whether a point is on the map */
	private onMap(point: Vec2): boolean {
		const { terrain } = this.view.session
		return point.x >= 0 && point.z >= 0 && point.x < terrain.width && point.z < terrain.depth
	}

	private read(grids: Grids, layer: Layer, index: number): Threat {
		const friendly = grids.friendly[layer][index]
		const enemy = grids.enemy[layer][index]
		return { friendly, enemy, net: friendly - enemy }
	}

	/**
	 * What reaches a place: the friendly and the enemy strength at its cell, on a layer (`ground` when left out). All
	 * zeros for no point or one off the map
	 */
	at(point: Vec2 | undefined, query: ThreatQuery = {}): Threat {
		if (!point || !this.onMap(point)) return ZERO
		const grids = this.grids(!!query.remembered)
		return this.read(grids, query.layer ?? 'ground', this.row(point.z) * this.cols + this.col(point.x))
	}

	/** The worst cell within a distance of a point: the one the most enemy strength reaches. Zeros off the map */
	around(point: Vec2 | undefined, radius: number, query: ThreatQuery = {}): Threat {
		if (!point || !this.onMap(point)) return ZERO
		const grids = this.grids(!!query.remembered)
		const layer = query.layer ?? 'ground'
		let worst = ZERO
		const c0 = this.col(point.x - radius)
		const c1 = this.col(point.x + radius)
		const r0 = this.row(point.z - radius)
		const r1 = this.row(point.z + radius)
		for (let r = r0; r <= r1; r++) {
			for (let c = c0; c <= c1; c++) {
				const found = this.read(grids, layer, r * this.cols + c)
				if (found.enemy > worst.enemy || (worst === ZERO && found.friendly > 0)) worst = found
			}
		}
		return worst
	}

	/**
	 * Where the enemy is strongest near what is one's own: the cells that enemy strength reaches and that hold a unit or
	 * building of the player's (an ally's with `owner`), the hottest first. A raid at an expansion reads here while the
	 * main is quiet
	 */
	hot(query: ThreatQuery & { owner?: number } = {}): ThreatCell[] {
		const grids = this.grids(!!query.remembered)
		const layer = query.layer ?? 'ground'
		const own = query.owner === undefined ? this.view.mine : this.view.all.ofOwner(query.owner)
		const held = new Set<number>()
		for (const entity of own) held.add(this.row(entity.z) * this.cols + this.col(entity.x))
		const cells: ThreatCell[] = []
		// in the grid's order, so that equals come out the same every time
		for (let index = 0; index < this.cols * this.rows; index++) {
			if (!held.has(index)) continue
			const found = this.read(grids, layer, index)
			if (found.enemy > 0) cells.push(this.cellOf(index, found))
		}
		return cells.sort((a, b) => b.enemy - a.enemy)
	}

	/** Every cell that any strength reaches on a layer, in the grid's order: for a drawing of the map */
	cells(query: ThreatQuery = {}): ThreatCell[] {
		const grids = this.grids(!!query.remembered)
		const layer = query.layer ?? 'ground'
		const cells: ThreatCell[] = []
		for (let index = 0; index < this.cols * this.rows; index++) {
			const found = this.read(grids, layer, index)
			if (found.friendly > 0 || found.enemy > 0) cells.push(this.cellOf(index, found))
		}
		return cells
	}

	private cellOf(index: number, found: Threat): ThreatCell {
		const col = index % this.cols
		const row = Math.floor(index / this.cols)
		return { ...found, at: { x: (col + 0.5) * CELL, z: (row + 0.5) * CELL }, col, row }
	}

	/** Whether a reading has been made this think: for the timing and the debug tools */
	get built(): boolean {
		return this.seen !== undefined || this.withRemembered !== undefined
	}
}
