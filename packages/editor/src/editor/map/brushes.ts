import {
	clamp,
	hashInts,
	smoothstep,
	MAP_NEUTRAL,
	type MapObject,
	MAX_LEVEL,
	type CellRect,
	type Vec2,
	WATER_DEEP,
	WATER_NONE,
	WATER_SHALLOW,
	DEFAULT_HEIGHTS,
	type MapEraseKind,
	BLOCKS_WALK
} from '@v12-engine/engine'
import { CLIFF_LOOKS_LAYER } from '@v12-engine/client/common'
import { type LayerName, mapLayer } from '#editor/editor/history'
import type { MapDocument } from './document'
import { type BrushOptions, type BrushTool, DEFAULT_ERASE, type EraseKind, type Facing, type PaintWhere } from './types'
import type { GroundArea } from './ground'
import type { BatchArea } from './many'
import type { MarkersArea } from './markers'
import type { ObjectsArea } from './objects'
import { around, fine, union } from './helpers'

/** A stroke of a brush while it goes on: the brush, where it was the step before, and what it brings the land to */
export interface Stroke {
	tool: BrushTool
	options: BrushOptions
	/** Height or level the stroke flattens or lifts to, decided where it starts */
	target: number
	last: Vec2 | null
	/** Where the step before was at each of the places the map's symmetry mirrors it to */
	lasts?: Vec2[]
}

/** Tools that change the height of the land bit by bit, as long as the brush is held down */
/** The four neighbours of a corner, in the order `erode` looks at them */
const NEIGHBOURS = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
] as const

const GRADUAL = new Set<BrushTool>(['raise', 'lower', 'smooth', 'flatten', 'setHeight', 'noise', 'terrace', 'erode'])
/** Tools that put things down or take them away: they work once per step of the brush, not per frame */
const STEPPED = new Set<BrushTool>(['scatter', 'erase'])
/** What a stroke of each brush is called in the history */
const BRUSH_NAMES: Record<BrushTool, string> = {
	raise: 'Raise the land',
	lower: 'Lower the land',
	smooth: 'Smooth the land',
	flatten: 'Flatten the land',
	setHeight: 'Set the height of the land',
	noise: 'Roughen the land',
	terrace: 'Terrace the land',
	erode: 'Erode the land',
	cliffUp: 'Raise a cliff',
	cliffDown: 'Lower a cliff',
	ramp: 'Make a ramp',
	unramp: 'Take a ramp away',
	deepWater: 'Dig a river',
	shallowWater: 'Make shallows',
	dry: 'Dry the land',
	paint: 'Paint the ground',
	fill: 'Fill with paint',
	flood: 'Flood the land',
	cells: 'Paint a layer of cells',
	pathing: 'Paint what is kept off the ground',
	scatter: 'Scatter',
	erase: 'Erase'
}
/** The layer each brush that sets cells writes to */
const BRUSH_LAYERS: Partial<Record<BrushTool, LayerName>> = {
	cliffUp: 'levels',
	cliffDown: 'levels',
	ramp: 'ramps',
	unramp: 'ramps',
	deepWater: 'water',
	shallowWater: 'water',
	dry: 'water',
	paint: 'tiles',
	fill: 'tiles',
	pathing: 'pathing'
}

/**
 * The brushes that draw on the ground under their footprint, as long as they are held: what clears what stands in
 * its way where it `clears` (`BrushOptions.clears`). Not scatter (it puts scenery down), erase (it takes it away
 * already), nor fill and flood (a click that spreads, no footprint)
 */
const CLEARING = new Set<BrushTool>([
	...GRADUAL,
	'cliffUp',
	'cliffDown',
	'ramp',
	'unramp',
	'deepWater',
	'shallowWater',
	'dry',
	'paint',
	'cells',
	'pathing'
])

/**
 * Whether a brush can clear what stands in its way as it draws (`BrushOptions.clears`): every brush that draws on the
 * ground under its footprint (the heights, cliffs and ramps, water, paint, a layer of cells, pathing). Not scatter,
 * erase, fill or flood
 *
 * @beta
 */
export const brushClears = (tool: BrushTool): boolean => CLEARING.has(tool)

/** Scenery a stroke that clears may take away, filed by the square of the map it stands in (`SCENERY_SQUARE`) */
interface Standing {
	kind: 'objects' | 'doodads'
	id: number
	x: number
	z: number
	object?: MapObject
}

/** How many cells across a square of the map a stroke that clears files the scenery by */
const SCENERY_SQUARE = 4

/**
 * The biggest a brush is on a map of a size, in cells from its middle: 16 up to 256 cells across, a sixteenth of the
 * longer side past that (32 on a map of 512, RV99)
 *
 * @beta
 */
export const maxBrushRadius = (width: number, depth: number): number => Math.max(16, Math.ceil(Math.max(width, depth) / 16))

/**
 * How much a brush works at a place, by how far it is from the middle: 1 in the middle, nothing past the edge, and in
 * between as soft as the brush is (see `BrushOptions.softness`). A square brush counts the distance along the axes
 */
export function brushWeight(dx: number, dz: number, options: Pick<BrushOptions, 'radius' | 'shape' | 'softness'>): number {
	const d = options.shape === 'square' ? Math.max(Math.abs(dx), Math.abs(dz)) : Math.hypot(dx, dz)
	if (d > options.radius) return 0
	const softness = clamp(options.softness ?? 1, 0, 1)
	if (softness === 0) return 1
	// soft over the outer part of the brush: all of it at 1, none of it at 0
	return smoothstep(0, 1, (1 - d / options.radius) / softness)
}

/** Bumps of the land at a corner of the map, 0..1: the same at the same place, smooth from one corner to the next */
function roughness(ix: number, iz: number): number {
	const x = ix / 3
	const z = iz / 3
	const x0 = Math.floor(x)
	const z0 = Math.floor(z)
	const fx = smoothstep(0, 1, x - x0)
	const fz = smoothstep(0, 1, z - z0)
	const top = hashInts(x0, z0) + (hashInts(x0 + 1, z0) - hashInts(x0, z0)) * fx
	const bottom = hashInts(x0, z0 + 1) + (hashInts(x0 + 1, z0 + 1) - hashInts(x0, z0 + 1)) * fx
	return top + (bottom - top) * fz
}

/**
 * The brushes: a stroke over the map raises the land, cuts cliffs, lays water and paint, scatters and erases. Made with
 * the document, the ground, what stands on it, the markers (scattered doodads) and many things at once (the map's
 * symmetry). The stroke going on is its own: a change cancelled or undone lets go of it
 *
 * @beta
 */
export class BrushesArea {
	/** The stroke of a brush going on: let go of when a change is cancelled or undone */
	private stroke: Stroke | null = null
	/** The cells a quick drag of a brush has set so far, to work the terrain out over at once */
	private painted: CellRect | undefined
	/** Whether a cell of `painted` was set to what it was not: the ground worked out again only then */
	private paintedChanged = false

	constructor(
		/** The map document the brushes work on */
		readonly doc: MapDocument,
		private readonly ground: GroundArea,
		private readonly objects: ObjectsArea,
		private readonly markers: MarkersArea,
		private readonly batch: BatchArea
	) {
		doc.whenLetGo(() => {
			this.stroke = null
			this.standing = undefined
		})
	}

	// ---- brushes

	/** A stroke is one operation, from where the brush goes down to where it is lifted */
	beginStroke(tool: BrushTool, point: Vec2, options: BrushOptions): void {
		if (this.stroke) this.endStroke()
		// a fill is one click: it fills the patch it is on, and that is the whole of it, all the mirrors one step
		if (tool === 'fill') {
			this.doc.run(BRUSH_NAMES.fill, () => {
				for (const mirror of this.batch.mirrors({ ...point, facing: 0 })) this.fill(mirror, options.tile)
			})
			return
		}
		// and so is a flood
		if (tool === 'flood') {
			this.doc.run(BRUSH_NAMES.flood, () => {
				for (const mirror of this.batch.mirrors({ ...point, facing: 0 })) this.flood(mirror, options.height ?? 1)
			})
			return
		}
		this.doc.history.begin(tool === 'cells' && options.cellLayer === CLIFF_LOOKS_LAYER ? 'Paint a look of the cliffs' : BRUSH_NAMES[tool])
		const { map } = this.doc
		let target = 0
		if (tool === 'flatten') target = this.ground.groundAt(point.x, point.z)
		else if (tool === 'cliffUp' || tool === 'cliffDown') {
			const level = map.levels[this.ground.cellAt(point.x, point.z)]
			target = clamp(level + (tool === 'cliffUp' ? 1 : -1), 0, MAX_LEVEL)
		} else if (tool === 'setHeight') target = options.height ?? 1
		this.stroke = { tool, options, target, last: null }
		this.continueStroke(point, 1 / 30)
	}

	/** Whether a brush stroke is going on: begun and not yet ended */
	get stroking(): boolean {
		return this.stroke !== null
	}

	/** One step of the brush where the pointer is, `dt` seconds after the last one */
	continueStroke(point: Vec2, dt: number): void {
		const stroke = this.stroke
		if (!stroke) return
		const { tool, options } = stroke
		const last = stroke.last
		const step = Math.max(options.radius * 0.5, 0.5)
		if (STEPPED.has(tool) && last && Math.hypot(point.x - last.x, point.z - last.z) < step) return
		stroke.last = { x: point.x, z: point.z }
		if (tool === 'fill' || tool === 'flood') return
		// what is rolled for this step's places, the same for each of the symmetry's (`rollAt`)
		this.stepSeed = Math.floor(this.doc.rng.next() * 0x7fffffff)
		// the same where the map is kept fair, each from where it was the step before: by which of the symmetry's places it
		// is (two that come out one at the middle are one stroke there, not paired with another's last place)
		const at = { ...point, facing: 0 }
		const mirrors = [at, ...this.batch.mirrorMaps().map((map) => map(at))]
		const before = stroke.lasts
		stroke.lasts = mirrors
		mirrors.forEach((mirror, i) => {
			if (mirrors.slice(0, i).some((other) => Math.hypot(other.x - mirror.x, other.z - mirror.z) < 0.01)) return
			this.strokeAt(stroke, mirror, i === 0 ? (last ?? undefined) : before?.[i], dt)
		})
	}

	/** One step of a stroke at one place, from where it was the step before */
	private strokeAt(stroke: Stroke, point: Vec2, last: Vec2 | undefined, dt: number): void {
		const { tool, options } = stroke
		const step = Math.max(options.radius * 0.5, 0.5)
		if (GRADUAL.has(tool)) {
			// what stands in the way first: the ground the step works out again covers the cells cleared
			this.clearAt(stroke, point)
			this.shape(stroke, point, dt)
		} else if (tool === 'scatter') this.scatter(point, options)
		else if (tool === 'erase') this.erase(point, options.radius, options.erase)
		else {
			// a quick drag jumps: paint the way in between too, so a road has no gaps
			const distance = last ? Math.hypot(point.x - last.x, point.z - last.z) : 0
			const steps = Math.min(Math.ceil(distance / step), 200)
			for (let i = 1; i < steps; i++) {
				const t = i / steps
				this.setCells(stroke, { x: last!.x + (point.x - last!.x) * t, z: last!.z + (point.z - last!.z) * t }, false)
			}
			this.setCells(stroke, point)
		}
	}

	/** Ends the stroke and commits it as one operation of the history; does nothing when none is going on */
	endStroke(): void {
		if (!this.stroke) return
		this.stroke = null
		this.taken = undefined
		this.standing = undefined
		this.doc.history.commit()
	}

	/**
	 * The scenery a stroke that clears may take away, filed by squares of the map (`SCENERY_SQUARE`): made once a stroke,
	 * at its first step that clears, so a step looks at the few squares under the brush and not at every tree. What a
	 * step takes away is taken out of it
	 */
	private standing: Map<number, Standing[]> | undefined

	/** The scenery of the map filed by squares (`standing`), made now where the stroke has none yet */
	private sceneryNow(): Map<number, Standing[]> {
		if (this.standing) return this.standing
		const { map, registry } = this.doc
		const columns = Math.ceil(map.width / SCENERY_SQUARE)
		const filed = new Map<number, Standing[]>()
		const file = (each: Standing) => {
			const key = Math.floor(each.z / SCENERY_SQUARE) * columns + Math.floor(each.x / SCENERY_SQUARE)
			const square = filed.get(key)
			if (square) square.push(each)
			else filed.set(key, [each])
		}
		// trees: what can be felled, or what the game's erase brush takes as trees (today's: a resource of one cell). Not
		// a mine, a building, a unit
		const trees = this.eraseKinds.find((kind) => kind.id === 'trees') ?? DEFAULT_ERASE.find((kind) => kind.id === 'trees')!
		const scenery = new Map<string, boolean>()
		const isScenery = (type: string) => {
			let is = scenery.get(type)
			if (is === undefined) {
				const def = registry.units.has(type) ? registry.unit(type) : undefined
				is = !!def && (!!def.fellable || trees.takes(def))
				scenery.set(type, is)
			}
			return is
		}
		for (const object of map.objects) if (isScenery(object.type)) file({ kind: 'objects', id: object.id, x: object.x, z: object.z, object })
		// doodads, but a bridge or a gate: what is walked over or shut is no scenery
		for (const doodad of map.doodads) if (!doodad.bridge && !doodad.gate) file({ kind: 'doodads', id: doodad.id, x: doodad.x, z: doodad.z })
		return (this.standing = filed)
	}

	/**
	 * Clears what stands in the way of a step of a stroke that `clears`, under the brush's footprint at a point (its
	 * shape and size): the scenery taken away, the cells of its `clearCells` set to nothing (not the layer the cells
	 * brush paints). Inside the stroke's step of the history. Whether a cell changed: the ground is worked out again
	 * over the brush by the step that called it
	 */
	private clearAt(stroke: Stroke, point: Vec2): boolean {
		const { options, tool } = stroke
		if (!options.clears || !CLEARING.has(tool)) return false
		const { map } = this.doc
		const reach = Math.max(options.radius, 0.5)
		const square = options.shape === 'square'
		// the scenery whose place is under the brush, from the squares it reaches
		const filed = this.sceneryNow()
		const columns = Math.ceil(map.width / SCENERY_SQUARE)
		const objects: Standing[] = []
		const doodads: number[] = []
		for (let sz = Math.floor((point.z - reach) / SCENERY_SQUARE); sz <= Math.floor((point.z + reach) / SCENERY_SQUARE); sz++) {
			for (let sx = Math.floor((point.x - reach) / SCENERY_SQUARE); sx <= Math.floor((point.x + reach) / SCENERY_SQUARE); sx++) {
				if (sx < 0 || sz < 0 || sx >= columns) continue
				const squareOf = filed.get(sz * columns + sx)
				if (!squareOf) continue
				for (let i = squareOf.length - 1; i >= 0; i--) {
					const each = squareOf[i]
					const dx = each.x - point.x
					const dz = each.z - point.z
					if ((square ? Math.max(Math.abs(dx), Math.abs(dz)) : Math.hypot(dx, dz)) > reach) continue
					if (each.kind === 'objects') objects.push(each)
					else doodads.push(each.id)
					squareOf[i] = squareOf[squareOf.length - 1]
					squareOf.pop()
				}
			}
		}
		if (objects.length) {
			const gone = new Set<number>()
			for (const each of objects) {
				this.doc.history.touch('objects', each.id, each.object)
				gone.add(each.id)
			}
			map.objects = map.objects.filter((object) => !gone.has(object.id))
			this.doc.changed()
		}
		if (doodads.length) this.markers.removeDoodads(doodads)
		// the grass and bushes under it, but what the cells brush paints
		let cleared = false
		for (const layer of options.clearCells ?? []) {
			if (tool === 'cells' && layer === options.cellLayer) continue
			const cells = map.cells?.[layer]
			if (!cells) continue
			let kept = false
			for (const c of this.cellsIn(point, options.radius, options.shape)) {
				if (!cells[c]) continue
				// the layer kept as it was before the stroke, once: only the part that changed is the step's in the end
				if (!kept) this.doc.history.layer(`cells:${layer}`)
				kept = true
				cells[c] = 0
				cleared = true
			}
		}
		return cleared
	}

	/** Raises, lowers, smooths or flattens the land under the brush */
	private shape(stroke: Stroke, point: Vec2, dt: number): void {
		if (stroke.tool === 'erode') return this.erode(stroke, point, dt)
		const { map } = this.doc
		const { options } = stroke
		const { radius, strength } = options
		const vx = map.width + 1
		this.doc.history.layer('ground')
		const z0 = Math.max(Math.floor(point.z - radius), 0)
		const z1 = Math.min(Math.ceil(point.z + radius), map.depth)
		const x0 = Math.max(Math.floor(point.x - radius), 0)
		const x1 = Math.min(Math.ceil(point.x + radius), map.width)
		// smoothing reads the heights as they were before this step: those under the brush and a corner round them only
		const before = stroke.tool === 'smooth' ? this.heightsAround(x0 - 1, z0 - 1, x1 + 1, z1 + 1) : undefined
		for (let iz = z0; iz <= z1; iz++) {
			for (let ix = x0; ix <= x1; ix++) {
				const weight = brushWeight(ix - point.x, iz - point.z, options)
				if (weight <= 0) continue
				const v = iz * vx + ix
				let h = map.ground[v]
				const toward = (target: number) => (target - h) * Math.min(weight * strength * dt, 1)
				if (stroke.tool === 'raise') h += strength * weight * dt
				else if (stroke.tool === 'lower') h -= strength * weight * dt
				else if (stroke.tool === 'flatten' || stroke.tool === 'setHeight') h += toward(stroke.target)
				// bumps that stay where they are under the brush: the same at the same place, whichever way it goes
				else if (stroke.tool === 'noise') {
					// the same bumps where the map's symmetry puts this corner again: by the first of its places
					const [cx, cz] = this.canonical(ix, iz)
					h += strength * weight * dt * (roughness(cx, cz) * 2 - 1)
				} else if (stroke.tool === 'terrace') {
					const step = Math.max(options.step ?? 1, 0.1)
					h += toward(Math.round(h / step) * step)
				} else {
					let sum = 0
					let count = 0
					for (let dz = -1; dz <= 1; dz++) {
						for (let dx = -1; dx <= 1; dx++) {
							const x = ix + dx
							const z = iz + dz
							if (x < 0 || z < 0 || x > map.width || z > map.depth) continue
							sum += before!.heights[(z - before!.z) * before!.width + x - before!.x]
							count++
						}
					}
					h += (sum / count - h) * Math.min(weight * strength * dt, 1)
				}
				map.ground[v] = clamp(h, this.heights[0], this.heights[1])
			}
		}
		// the corners under the brush: the cells around them
		this.doc.groundChanged(around(point, radius + 1))
	}

	/**
	 * Weathers the land under the brush (thermal erosion): each corner gives its lowest neighbour (of the four) part of
	 * what it stands over it beyond the slope the land holds (`talus`), as fast as the strength says and the brush is
	 * there, reading the heights as they were before the step. What one loses the other gains: the land is kept, as
	 * much of it. The same strokes make the same land
	 */
	private erode(stroke: Stroke, point: Vec2, dt: number): void {
		const { map } = this.doc
		const { options } = stroke
		const { radius, strength } = options
		const talus = Math.max(options.talus ?? 0.5, 0)
		const vx = map.width + 1
		this.doc.history.layer('ground')
		const z0 = Math.max(Math.floor(point.z - radius), 0)
		const z1 = Math.min(Math.ceil(point.z + radius), map.depth)
		const x0 = Math.max(Math.floor(point.x - radius), 0)
		const x1 = Math.min(Math.ceil(point.x + radius), map.width)
		const before = this.heightsAround(x0 - 1, z0 - 1, x1 + 1, z1 + 1)
		const at = (x: number, z: number) => before.heights[(z - before.z) * before.width + x - before.x]
		for (let iz = z0; iz <= z1; iz++) {
			for (let ix = x0; ix <= x1; ix++) {
				const weight = brushWeight(ix - point.x, iz - point.z, options)
				if (weight <= 0) continue
				const h = at(ix, iz)
				// its lowest neighbour, the first of equals in a fixed order
				let lowest = h
				let lx = ix
				let lz = iz
				for (const [dx, dz] of NEIGHBOURS) {
					const x = ix + dx
					const z = iz + dz
					if (x < 0 || z < 0 || x > map.width || z > map.depth) continue
					const other = at(x, z)
					if (other < lowest) {
						lowest = other
						lx = x
						lz = z
					}
				}
				const over = h - lowest - talus
				if (over <= 0) continue
				// half of it at most (the two meet at the slope it holds), as much of that as the brush gives this step
				const moved = (over / 2) * Math.min(weight * strength * dt, 1)
				map.ground[iz * vx + ix] -= moved
				map.ground[lz * vx + lx] += moved
			}
		}
		this.doc.groundChanged(around(point, radius + 2))
	}

	/** What `heightsAround` copies into: kept from step to step, grown as a wider brush needs */
	private around = new Float32Array(0)

	/**
	 * The heights of the corners of a part of the map (kept within it), copied: what the smooth brush reads as it
	 * changes them. A brush's part, not the whole map (1 MB at 512, every frame)
	 */
	private heightsAround(fromX: number, fromZ: number, toX: number, toZ: number): { heights: Float32Array; x: number; z: number; width: number } {
		const { map } = this.doc
		const vx = map.width + 1
		const x = Math.max(fromX, 0)
		const z = Math.max(fromZ, 0)
		const width = Math.min(toX, map.width) - x + 1
		const depth = Math.min(toZ, map.depth) - z + 1
		if (this.around.length < width * depth) this.around = new Float32Array(width * depth)
		for (let row = 0; row < depth; row++) {
			const from = (z + row) * vx + x
			this.around.set(map.ground.subarray(from, from + width), row * width)
		}
		return { heights: this.around, x, z, width }
	}

	/** Cliffs, ramps, water and paint: set per cell under the brush */
	private setCells(stroke: Stroke, point: Vec2, update = true): void {
		const { map } = this.doc
		const { tool, options } = stroke
		const layer: LayerName | undefined = tool === 'cells' ? (options.cellLayer ? `cells:${options.cellLayer}` : undefined) : BRUSH_LAYERS[tool]
		if (tool === 'cells' && !layer) return
		if (layer) this.doc.history.layer(layer)
		const cells = (tool === 'cells' || tool === 'pathing') && layer ? mapLayer(map, layer) : undefined
		const cellValue =
			tool === 'pathing'
				? Math.max(0, Math.min(BLOCKS_WALK, Math.round(options.pathing ?? BLOCKS_WALK)))
				: Math.max(0, Math.min(255, Math.round(options.cellValue ?? 1)))
		// what a cell is set to, and whether that changed it: a brush held still, or over what it paints already, works
		// nothing out again
		const put = (layer: { [c: number]: number }, c: number, value: number) => {
			if (layer[c] === value) return
			layer[c] = value
			this.paintedChanged = true
		}
		for (const c of this.cellsIn(point, options.radius, options.shape)) {
			switch (tool) {
				case 'cliffUp':
					put(map.levels, c, Math.max(map.levels[c], stroke.target))
					break
				case 'cliffDown':
					put(map.levels, c, Math.min(map.levels[c], stroke.target))
					break
				case 'ramp':
					put(map.ramps, c, 1)
					break
				case 'unramp':
					put(map.ramps, c, 0)
					break
				case 'deepWater':
					put(map.water, c, WATER_DEEP)
					break
				case 'shallowWater':
					put(map.water, c, WATER_SHALLOW)
					break
				case 'dry':
					put(map.water, c, WATER_NONE)
					break
				case 'paint':
					if (this.paintsHere(c, options.where)) put(map.tiles, c, options.tile)
					break
				case 'cells':
				case 'pathing':
					put(cells!, c, cellValue)
					break
			}
		}
		// and what stands in the way, where the stroke clears it
		if (this.clearAt(stroke, point)) this.paintedChanged = true
		// every point of a quick drag paints, and the ground is worked out once, over all of them
		this.painted = union(this.painted, around(point, Math.max(options.radius, 0.5) + 1))
		if (!update) return
		if (this.paintedChanged) this.doc.groundChanged(this.painted)
		this.painted = undefined
		this.paintedChanged = false
	}

	/** Things on the free cells under the brush, some more than others, each turned its own way: a forest */
	private scatter(point: Vec2, options: BrushOptions): void {
		if (options.doodads?.length) return this.scatterDoodads(point, options, options.doodads)
		if (!this.doc.registry.units.has(options.scatter)) return
		const density = clamp(options.strength, 0.05, 1)
		let planted = false
		for (const c of this.cellsIn(point, options.radius)) {
			const x = (c % this.doc.map.width) + 0.5
			const z = Math.floor(c / this.doc.map.width) + 0.5
			// thinner towards the edge
			const edge = Math.hypot(x - point.x, z - point.z) / Math.max(options.radius, 1)
			// as at the cell's mirrored places: a forest kept fair grows the same on every side
			const roll = this.rollAt(x, z)
			if (roll(1) > density * (1 - edge * edge * 0.6)) continue
			const look = options.looks.length ? options.looks[Math.floor(roll(2) * options.looks.length)] : undefined
			const scale = options.variance ? Math.round((1 + (roll(3) * 2 - 1) * options.variance) * 100) / 100 : 1
			if (this.objects.place(options.scatter, MAP_NEUTRAL, { x, z }, roll(4) * Math.PI * 2, { look, scale })) planted = true
		}
		if (planted) this.doc.changed()
	}

	/** Doodads on the ground under the brush, some more than others, each turned its own way and a little bigger or smaller */
	private scatterDoodads(point: Vec2, options: BrushOptions, models: string[]): void {
		const density = clamp(options.strength, 0.05, 1)
		// not on top of each other: one to a cell, and not where one is (the cells taken worked out once a stroke)
		const taken = (this.taken ??= new Set(this.doc.map.doodads.map((doodad) => Math.floor(doodad.z) * this.doc.map.width + Math.floor(doodad.x))))
		for (const c of this.cellsIn(point, options.radius)) {
			if (taken.has(c)) continue
			// as at the cell's mirrored places: whether, which and how big the same on every side of a map kept fair, and
			// where in the cell and which way it faces mirrored as the cell is
			const mx = (c % this.doc.map.width) + 0.5
			const mz = Math.floor(c / this.doc.map.width) + 0.5
			const roll = this.rollAt(mx, mz)
			const [cx, cz] = this.canonical(mx, mz)
			const { x, z, facing } = this.mirroredFrom(mx, mz, {
				x: Math.floor(cx) + 0.2 + roll(5) * 0.6,
				z: Math.floor(cz) + 0.2 + roll(6) * 0.6,
				facing: roll(4) * Math.PI * 2
			})
			const edge = Math.hypot(x - point.x, z - point.z) / Math.max(options.radius, 1)
			if (roll(1) > density * 0.5 * (1 - edge * edge * 0.6)) continue
			const model = models[Math.floor(roll(2) * models.length)]
			const size = options.variance ? fine(1 + (roll(3) * 2 - 1) * options.variance) : 1
			this.markers.addDoodad(model, { x, z }, { yaw: fine(facing), scale: [size, size, size] })
			taken.add(c)
		}
	}

	/** What is rolled at a step of a stroke (`rollAt`), drawn from the map's random once a step */
	private stepSeed = 0
	/** The cells a doodad stands on, worked out once a stroke of the scatter brush */
	private taken: Set<number> | undefined

	/**
	 * The first of the places the map's symmetry puts a point at (`BatchArea.mirrorMaps`), by x then z: the same for
	 * all of them, so what is worked out from it is the same at each. The point itself with no symmetry
	 */
	private canonical(x: number, z: number): [number, number] {
		let best: [number, number] = [x, z]
		for (const map of this.batch.mirrorMaps()) {
			const there = map({ x, z, facing: 0 })
			const tx = Math.round(there.x * 1000) / 1000
			const tz = Math.round(there.z * 1000) / 1000
			if (tx < best[0] - 1e-6 || (Math.abs(tx - best[0]) <= 1e-6 && tz < best[1] - 1e-6)) best = [tx, tz]
		}
		return best
	}

	/**
	 * What is worked out at the first of a point's places by the map's symmetry (`canonical`), a place and the way it
	 * faces, taken to the point's own: mirrored or turned as the symmetry takes that place to this one
	 */
	private mirroredFrom(x: number, z: number, at: Facing): Facing {
		const [cx, cz] = this.canonical(x, z)
		if (Math.abs(cx - x) < 1e-3 && Math.abs(cz - z) < 1e-3) return at
		for (const map of this.batch.mirrorMaps()) {
			const there = map({ x: cx, z: cz, facing: 0 })
			if (Math.abs(there.x - x) < 1e-3 && Math.abs(there.z - z) < 1e-3) return map(at)
		}
		return at
	}

	/** Numbers 0..1 for a place at this step, each by its `salt`: the same at each of its places by the map's symmetry */
	private rollAt(x: number, z: number): (salt: number) => number {
		const [cx, cz] = this.canonical(x, z)
		const key = hashInts(Math.round(cx * 4), Math.round(cz * 4) ^ this.stepSeed)
		return (salt) => hashInts(Math.floor(key * 0x7fffffff), salt)
	}

	/** What the erase brush can be set to take besides everything and camps: the game's, or today's */
	get eraseKinds(): readonly MapEraseKind[] {
		return this.doc.registry.module?.editor?.erase ?? DEFAULT_ERASE
	}

	/** The lowest and the highest the ground is raised to: the game's, or -4 to 16 */
	get heights(): readonly [number, number] {
		return this.doc.registry.module?.editor?.heights ?? DEFAULT_HEIGHTS
	}

	/**
	 * Takes away what is under the brush of its kind: everything (camps and doodads too), the things and camps and no
	 * doodad (`things`), doodads alone, camps alone, or a kind of the game's
	 */
	private erase(point: Vec2, radius: number, kind: EraseKind = 'everything'): void {
		const { map, registry } = this.doc
		const near = (p: Vec2) => Math.hypot(p.x - point.x, p.z - point.z) <= radius
		const isKind = (object: MapObject) => {
			if (kind === 'everything' || kind === 'things') return true
			if (kind === 'camps' || kind === 'doodads' || !registry.units.has(object.type)) return false
			return !!this.eraseKinds.find((each) => each.id === kind)?.takes(registry.unit(object.type))
		}
		const inside = (object: MapObject) => near(object) && isKind(object)
		const takesCamps = kind === 'everything' || kind === 'things' || kind === 'camps'
		// the scenery, which the scatter brush plants: its own step, within the stroke
		if (kind === 'everything' || kind === 'doodads') this.markers.removeDoodads(map.doodads.filter(near).map((doodad) => doodad.id))
		const objects = map.objects.filter((object) => !inside(object))
		const camps = takesCamps ? map.camps.filter((camp) => !near(camp)) : map.camps
		if (objects.length === map.objects.length && camps.length === map.camps.length) return
		for (const object of map.objects) if (inside(object)) this.doc.history.touch('objects', object.id, object)
		if (takesCamps) for (const camp of map.camps) if (near(camp)) this.doc.history.touch('camps', camp.id, camp)
		map.objects = objects
		map.camps = camps
		this.doc.changed()
	}

	private *cellsIn(point: Vec2, radius: number, shape: BrushOptions['shape'] = 'round'): Generator<number> {
		const { width, depth } = this.doc.map
		// a brush smaller than a cell still takes the cell it is on
		const reach = Math.max(radius, 0.5)
		for (let z = Math.max(Math.floor(point.z - reach), 0); z <= Math.min(Math.floor(point.z + reach), depth - 1); z++) {
			for (let x = Math.max(Math.floor(point.x - reach), 0); x <= Math.min(Math.floor(point.x + reach), width - 1); x++) {
				const dx = x + 0.5 - point.x
				const dz = z + 0.5 - point.z
				if ((shape === 'square' ? Math.max(Math.abs(dx), Math.abs(dz)) : Math.hypot(dx, dz)) <= reach) yield z * width + x
			}
		}
	}

	/** Whether the ground of a cell is as steep and as high as a paint brush says it may paint */
	private paintsHere(c: number, where: PaintWhere | undefined): boolean {
		if (!where) return true
		const { width } = this.doc.map
		const x = (c % width) + 0.5
		const z = Math.floor(c / width) + 0.5
		const slope = (this.doc.terrain.slopeAt(x, z) * 180) / Math.PI
		const height = this.doc.terrain.heightAt(x, z)
		return (
			slope >= (where.minSlope ?? -Infinity) &&
			slope <= (where.maxSlope ?? Infinity) &&
			height >= (where.minHeight ?? -Infinity) &&
			height <= (where.maxHeight ?? Infinity)
		)
	}

	/**
	 * Fills the patch a point is on with paint: the cells around it, one to the next, that have the same paint and
	 * are on the same level, as far as they go. Part of the operation `beginStroke` makes: it does not commit
	 */
	/**
	 * How high the land of a cell is, cliffs and all (the middle of its corners' ground, and its level): what a flood
	 * goes by, and what the height under the pointer is picked as for one
	 */
	landAt(x: number, z: number): number {
		const { map } = this.doc
		const cx = clamp(Math.floor(x), 0, map.width - 1)
		const cz = clamp(Math.floor(z), 0, map.depth - 1)
		const row = map.width + 1
		const v = cz * row + cx
		const ground = (map.ground[v] + map.ground[v + 1] + map.ground[v + row] + map.ground[v + row + 1]) / 4
		return ground + map.levels[cz * map.width + cx] * map.cliffHeight
	}

	/**
	 * Water over the land lower than `height`, as far as it goes from the cell of a point, cell by cell to the sides
	 * (RV99): deep where the land is a unit or more below, shallow above that. Nothing where the cell is not that low
	 */
	private flood(point: Vec2, height: number): void {
		const { map } = this.doc
		const { width, depth } = map
		const low = (c: number) => this.landAt(c % width, Math.floor(c / width)) < height
		const start = this.ground.cellAt(point.x, point.z)
		if (!low(start)) return
		this.doc.history.layer('water')
		const seen = new Uint8Array(width * depth)
		seen[start] = 1
		const queue = [start]
		let x0 = width
		let z0 = depth
		let x1 = 0
		let z1 = 0
		while (queue.length) {
			const c = queue.pop()!
			const x = c % width
			const z = (c - x) / width
			map.water[c] = height - this.landAt(x, z) >= 1 ? WATER_DEEP : WATER_SHALLOW
			x0 = Math.min(x0, x)
			z0 = Math.min(z0, z)
			x1 = Math.max(x1, x)
			z1 = Math.max(z1, z)
			for (const [nx, nz] of [
				[x - 1, z],
				[x + 1, z],
				[x, z - 1],
				[x, z + 1]
			]) {
				if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue
				const n = nz * width + nx
				if (seen[n] || !low(n)) continue
				seen[n] = 1
				queue.push(n)
			}
		}
		this.doc.groundChanged({ x: x0, z: z0, width: x1 - x0 + 1, depth: z1 - z0 + 1 })
	}

	/**
	 * Carves a road along a path of the map (`MapPath`, by its id): the land under it made as smooth along it as a road
	 * is (its heights along the middle averaged over `smooth` cells each way), level across it, eased into the land
	 * around over `bank` cells each side; its cells painted with `tile` where one is given. One step of the history.
	 * False for a path the map has not, or one of fewer than two points
	 */
	carvePath(id: number, options: { bank?: number; smooth?: number; tile?: number } = {}): boolean {
		const { map } = this.doc
		const path = map.paths.find((each) => each.id === id)
		if (!path || path.points.length < 2) return false
		const bank = Math.max(options.bank ?? 2, 0)
		const averaged = Math.max(options.smooth ?? 4, 0)
		const half = Math.max(path.width, 1) / 2
		const { points } = path
		// the path's segments, and how far along it each begins
		const starts: number[] = [0]
		for (let i = 1; i < points.length; i++) starts.push(starts[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z))
		const length = starts[starts.length - 1]
		const pointAt = (along: number): Vec2 => {
			let i = 0
			while (i < points.length - 2 && along > starts[i + 1]) i++
			const span = starts[i + 1] - starts[i] || 1
			const t = clamp((along - starts[i]) / span, 0, 1)
			return { x: points[i].x + (points[i + 1].x - points[i].x) * t, z: points[i].z + (points[i + 1].z - points[i].z) * t }
		}
		// the land along the middle every half cell, then averaged over `smooth` cells each way: the road's profile
		const STEP = 0.5
		const samples = Math.max(Math.ceil(length / STEP), 1)
		const raw: number[] = []
		for (let k = 0; k <= samples; k++) {
			const at = pointAt((k / samples) * length)
			raw.push(this.ground.groundAt(at.x, at.z))
		}
		const reach = Math.round(averaged / STEP)
		const profile = raw.map((_, k) => {
			let sum = 0
			let count = 0
			for (let j = Math.max(k - reach, 0); j <= Math.min(k + reach, samples); j++) {
				sum += raw[j]
				count++
			}
			return sum / count
		})
		const heightAlong = (along: number) => {
			const f = (clamp(along, 0, length) / (length || 1)) * samples
			const k = Math.min(Math.floor(f), samples - 1)
			return profile[k] + (profile[k + 1] - profile[k]) * (f - k)
		}
		// each corner of the map near enough: the nearest point of the path, how far from it, and how far along it
		const nearest = (x: number, z: number) => {
			let best = Infinity
			let along = 0
			for (let i = 0; i < points.length - 1; i++) {
				const a = points[i]
				const b = points[i + 1]
				const dx = b.x - a.x
				const dz = b.z - a.z
				const span = dx * dx + dz * dz || 1
				const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / span, 0, 1)
				const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t))
				if (d < best) {
					best = d
					along = starts[i] + t * Math.sqrt(span)
				}
			}
			return { distance: best, along }
		}
		const margin = half + bank + 1
		const x0 = Math.max(Math.floor(Math.min(...points.map((p) => p.x)) - margin), 0)
		const z0 = Math.max(Math.floor(Math.min(...points.map((p) => p.z)) - margin), 0)
		const x1 = Math.min(Math.ceil(Math.max(...points.map((p) => p.x)) + margin), map.width)
		const z1 = Math.min(Math.ceil(Math.max(...points.map((p) => p.z)) + margin), map.depth)
		const vx = map.width + 1
		this.doc.run('Carve the road', () => {
			this.doc.history.layer('ground')
			for (let iz = z0; iz <= z1; iz++) {
				for (let ix = x0; ix <= x1; ix++) {
					const { distance, along } = nearest(ix, iz)
					if (distance > half + bank) continue
					// on the road all of it; over the bank less and less, eased
					const weight = distance <= half ? 1 : 1 - smoothstep(0, 1, (distance - half) / (bank || 1))
					const v = iz * vx + ix
					map.ground[v] = clamp(map.ground[v] + (heightAlong(along) - map.ground[v]) * weight, this.heights[0], this.heights[1])
				}
			}
			if (options.tile !== undefined) {
				this.doc.history.layer('tiles')
				for (let cz = Math.max(z0, 0); cz < Math.min(z1, map.depth); cz++)
					for (let cx = Math.max(x0, 0); cx < Math.min(x1, map.width); cx++)
						if (nearest(cx + 0.5, cz + 0.5).distance <= half) map.tiles[cz * map.width + cx] = options.tile
			}
			this.doc.groundChanged({ x: x0, z: z0, width: x1 - x0 + 1, depth: z1 - z0 + 1 })
		})
		return true
	}

	private fill(point: Vec2, tile: number): void {
		const { map } = this.doc
		const { width, depth } = map
		const start = this.ground.cellAt(point.x, point.z)
		const from = map.tiles[start]
		const level = map.levels[start]
		if (from === tile) return
		this.doc.history.layer('tiles')
		const queue = [start]
		map.tiles[start] = tile
		let x0 = width
		let z0 = depth
		let x1 = 0
		let z1 = 0
		while (queue.length) {
			const c = queue.pop()!
			const x = c % width
			const z = (c - x) / width
			x0 = Math.min(x0, x)
			z0 = Math.min(z0, z)
			x1 = Math.max(x1, x)
			z1 = Math.max(z1, z)
			for (const [nx, nz] of [
				[x - 1, z],
				[x + 1, z],
				[x, z - 1],
				[x, z + 1]
			]) {
				if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue
				const n = nz * width + nx
				if (map.tiles[n] !== from || map.levels[n] !== level) continue
				map.tiles[n] = tile
				queue.push(n)
			}
		}
		this.doc.groundChanged({ x: x0, z: z0, width: x1 - x0 + 1, depth: z1 - z0 + 1 })
	}
}
