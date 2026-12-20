import { type AreaShape, areaShapeOf, inShape, shapeArea, type Vec2 } from '@v12-engine/engine'
import { type CollectionId, named } from '#editor/editor/map/collections'
import { placeMirrored } from './markers'
import { AREA_KINDS, type AreaFor, type Tool, type ToolHost, type ToolPointer } from './types'

/** How close to the edge of the selected region a press has to be to take hold of the edge, in cells */
const EDGE = 0.8
/** What a click without a drag marks out: a region of this size around the point */
const CLICKED_SIZE = 4
/** Less than this across, a drag is taken for a click */
const DRAGGED = 0.5

/**
 * Which edges of a rectangle a press took hold of: -1 the low side, 1 the high side, 0 neither. Of a polygon, the corner
 * it took hold of, by its place among them
 */
interface Edges {
	x: -1 | 0 | 1
	z: -1 | 0 | 1
	corner?: number
}

type Drag =
	/** Marking out a new region, from where the press was */
	| { kind: 'new'; from: Vec2 }
	/** Moving a region by where it was taken */
	| { kind: 'move'; id: number; from: Vec2; shape: AreaShape; moved: boolean }
	/** Making a region bigger or smaller by its edges */
	| { kind: 'resize'; id: number; edges: Edges; shape: AreaShape }

/**
 * What the tool marks out, picks, moves and resizes: the regions of the map, or the places of the mist, the weather
 * or the clouds (`AreaFor`), each by its id. One way for all of them, so that there are not two tools
 */
interface Areas {
	/** Which kind they are: what the map's symmetry marks out again with one (`placeMirrored`) */
	readonly kind: CollectionId
	/** The one picked */
	readonly picked: number | null
	pick(id: number | null): void
	/** The shape of one, as it lies on the map: none for an area over a region that is not there */
	shape(id: number): AreaShape | undefined
	/** Whether one can be moved and resized here: an area over a region moves with the region */
	movable(id: number): boolean
	/** The one a point is in, the smallest when it is in several */
	at(point: Vec2): number | undefined
	what(id: number): string
	add(shape: AreaShape): number | null
	setShape(id: number, shape: AreaShape): void
}

/** How big a shape is: what a click picks when it is in several */
const shapeSize = shapeArea

/** The regions of the map, as the tool sees them: new ones play a cinematic where the tool was picked with one (ED4) */
const regionsOf = (host: ToolHost, cinematic?: string): Areas => ({
	kind: 'regions',
	get picked() {
		return host.tool.region
	},
	pick: (id) => host.selection.pick(id === null ? null : { region: id }),
	shape: (id) => host.doc.markers.region(id)?.shape,
	movable: () => true,
	at: (point) => host.doc.markers.regionAt(point)?.id,
	what: (id) => host.doc.markers.region(id)?.name ?? 'a region',
	add: (shape) => host.doc.markers.addRegion(shape, undefined, cinematic === undefined ? undefined : { id: cinematic })?.id ?? null,
	setShape: (id, shape) => host.doc.markers.setRegionShape(id, shape)
})

/** The places of the mist, the weather or the cloud layer, as the tool sees them: by their ids */
const areasOf = (host: ToolHost, kind: AreaFor): Areas => {
	const of = AREA_KINDS[kind]
	const area = (id: number) => host.doc.look.item(of, id)
	const shape = (id: number) => {
		const found = area(id)
		return found && areaShapeOf(found.shape, host.doc.map.regions)
	}
	return {
		kind: of,
		get picked() {
			return host.tool.area
		},
		pick: (id) => host.selection.pick(id === null ? null : named(of, id)),
		shape,
		movable: (id) => {
			const found = area(id)
			return !!found && !('region' in found.shape)
		},
		at: (point) => {
			let best: number | undefined
			let bestSize = Infinity
			for (const { id } of host.doc.look.items(of)) {
				const where = shape(id)
				if (!where || !inShape(where, point)) continue
				const size = shapeSize(where)
				if (size < bestSize) {
					best = id
					bestSize = size
				}
			}
			return best
		},
		what: (id) => area(id)?.name ?? `${kind} ${id}`,
		// new mist is half thick; the weather and the clouds are the layer's
		add: (where) => host.doc.look.add(of, (of === 'mistAreas' ? { shape: where, density: 0.5 } : { shape: where }) as never).id,
		setShape: (id, where) => host.doc.look.set(of, id, { shape: where })
	}
}

/**
 * Marks out regions of the map, and areas of other kinds (`AreaFor`: mist and weather in places) the same way: a drag on the
 * ground makes one, of the shape picked; a press inside one picks it, and a drag moves it; a drag on the edge of the
 * one picked makes it bigger or smaller. Each is one step of the history
 */
export class RegionTool implements Tool {
	readonly cursor = 'target'
	private drag: Drag | null = null
	/** The corners of a polygon being marked out, a click each, on the map: closed by a click on the first */
	private corners: Vec2[] | null = null

	constructor(private readonly host: ToolHost) {}

	get busy(): boolean {
		return this.drag !== null || this.corners !== null
	}

	/** The shape new regions get: what the region tool was picked with */
	private get kind(): AreaShape['kind'] {
		const { picked: tool } = this.host.tool
		return tool.kind === 'region' || tool.kind === 'area' ? tool.shape : 'rect'
	}

	/** What is marked out: the regions, or the areas of the kind the tool was picked for */
	private get areas(): Areas {
		const { picked: tool } = this.host.tool
		return tool.kind === 'area' ? areasOf(this.host, tool.for) : regionsOf(this.host, tool.kind === 'region' ? tool.cinematic : undefined)
	}

	pointerDown(pointer: ToolPointer): void {
		const { host, areas } = this
		const { ground } = pointer
		if (!ground) return
		// a polygon being marked out: a corner more, or closed on its first
		if (this.corners) {
			const first = this.corners[0]
			if (this.corners.length >= 3 && Math.hypot(ground.x - first.x, ground.z - first.z) <= EDGE) this.closePolygon()
			else {
				this.corners.push({ x: ground.x, z: ground.z })
				host.screen.showRegionDraft(draftOf(this.corners, ground))
			}
			return
		}
		const picked = areas.picked
		const selected = picked === null ? undefined : areas.shape(picked)
		const edges = selected && areas.movable(picked!) && edgesAt(selected, ground)
		if (selected && edges) {
			this.drag = { kind: 'resize', id: picked!, edges, shape: { ...selected } }
			host.doc.begin('Resize')
			return
		}
		const under = areas.at(ground)
		if (under !== undefined) {
			areas.pick(under)
			const shape = areas.shape(under)!
			// an area over a region is picked, but moves with the region, not by hand
			this.drag = areas.movable(under) ? { kind: 'move', id: under, from: ground, shape: { ...shape }, moved: false } : null
			return
		}
		areas.pick(null)
		if (this.kind === 'polygon') {
			this.corners = [{ x: ground.x, z: ground.z }]
			host.screen.showRegionDraft(draftOf(this.corners, ground))
			return
		}
		this.drag = { kind: 'new', from: ground }
	}

	/** The polygon marked out made a region (or an area), its middle the middle of its corners, one step */
	private closePolygon(): void {
		const { host, areas } = this
		const corners = this.corners!
		this.corners = null
		host.screen.showRegionDraft(null)
		const shape = polygonOf(corners)
		const made = placeMirrored(host, areas.kind, () => areas.add(shape) ?? undefined)
		if (made === undefined) return
		areas.pick(made)
		host.changed()
	}

	pointerMove(pointer: ToolPointer): void {
		const { drag, host, areas } = this
		const { ground } = pointer
		if (this.corners && ground) {
			host.screen.showRegionDraft(draftOf(this.corners, ground))
			return
		}
		if (!drag || !ground) return
		if (drag.kind === 'new') {
			host.screen.showRegionDraft(this.drawn(drag.from, ground))
			return
		}
		if (drag.kind === 'move') {
			const dx = ground.x - drag.from.x
			const dz = ground.z - drag.from.z
			if (!drag.moved) {
				if (Math.hypot(dx, dz) < DRAGGED) return
				drag.moved = true
				host.doc.begin('Move')
			}
			areas.setShape(drag.id, { ...drag.shape, x: drag.shape.x + dx, z: drag.shape.z + dz })
			host.changed()
			return
		}
		areas.setShape(drag.id, resized(drag.shape, drag.edges, ground))
		host.changed()
	}

	pointerUp(pointer: ToolPointer): void {
		const { drag, host, areas } = this
		this.drag = null
		host.screen.showRegionDraft(null)
		if (!drag) return
		if (drag.kind === 'move') {
			if (drag.moved && host.doc.commit(`Move ${areas.what(drag.id)}`)) host.changed()
			return
		}
		if (drag.kind === 'resize') {
			if (host.doc.commit(`Resize ${areas.what(drag.id)}`)) host.changed()
			return
		}
		const to = pointer.ground ?? drag.from
		// a click: one of a size to start from, around the point
		const clicked = Math.hypot(to.x - drag.from.x, to.z - drag.from.z) < DRAGGED
		const shape = clicked ? this.around(drag.from) : this.drawn(drag.from, to)
		// and again where the map's symmetry says, one step (RV100)
		const made = placeMirrored(host, areas.kind, () => areas.add(shape) ?? undefined)
		if (made === undefined) return
		areas.pick(made)
		host.changed()
	}

	/** The shape a drag from one point to another marks out: a rectangle between them, or a circle around the first */
	private drawn(from: Vec2, to: Vec2): AreaShape {
		if (this.kind === 'circle') return { kind: 'circle', x: from.x, z: from.z, radius: Math.hypot(to.x - from.x, to.z - from.z) }
		return {
			kind: 'rect',
			x: (from.x + to.x) / 2,
			z: (from.z + to.z) / 2,
			width: Math.abs(to.x - from.x),
			depth: Math.abs(to.z - from.z)
		}
	}

	private around(point: Vec2): AreaShape {
		if (this.kind === 'circle') return { kind: 'circle', x: point.x, z: point.z, radius: CLICKED_SIZE / 2 }
		return { kind: 'rect', x: point.x, z: point.z, width: CLICKED_SIZE, depth: CLICKED_SIZE }
	}

	escape(): boolean {
		const { areas } = this
		// a polygon being marked out: let go of
		if (this.corners) {
			this.corners = null
			this.host.screen.showRegionDraft(null)
			return true
		}
		if (areas.picked === null) return false
		areas.pick(null)
		return true
	}

	cancel(): void {
		const { drag, host } = this
		this.drag = null
		this.corners = null
		host.screen.showRegionDraft(null)
		// what a move or a resize had done so far is put back
		if (drag && (drag.kind === 'resize' || (drag.kind === 'move' && drag.moved))) {
			host.doc.cancel()
			host.changed()
		}
	}
}

/** How far a point is from the outline of a shape, inside or out */
export function distanceToEdge(shape: AreaShape, point: Vec2): number {
	if (shape.kind === 'circle') return Math.abs(Math.hypot(point.x - shape.x, point.z - shape.z) - shape.radius)
	if (shape.kind === 'polygon') {
		let least = Infinity
		const { points } = shape
		for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
			const a = { x: shape.x + points[j].x, z: shape.z + points[j].z }
			const b = { x: shape.x + points[i].x, z: shape.z + points[i].z }
			const dx = b.x - a.x
			const dz = b.z - a.z
			const t = Math.min(Math.max(((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0), 1)
			least = Math.min(least, Math.hypot(point.x - (a.x + dx * t), point.z - (a.z + dz * t)))
		}
		return least
	}
	const dx = Math.abs(point.x - shape.x) - shape.width / 2
	const dz = Math.abs(point.z - shape.z) - shape.depth / 2
	// outside: how far from the nearest of it; inside: how far from the nearest side
	if (dx > 0 || dz > 0) return Math.hypot(Math.max(dx, 0), Math.max(dz, 0))
	return Math.min(-dx, -dz)
}

/** Which edges of a shape a point is on, as far as a hand can tell. Nothing when it is on none */
export function edgesAt(shape: AreaShape, point: Vec2): Edges | undefined {
	if (shape.kind === 'circle') {
		const off = Math.abs(Math.hypot(point.x - shape.x, point.z - shape.z) - shape.radius)
		return off <= EDGE ? { x: 1, z: 1 } : undefined
	}
	// a polygon is changed by its corners, one at a time: the nearest within reach
	if (shape.kind === 'polygon') {
		let corner: number | undefined
		let nearest = EDGE
		shape.points.forEach((p, i) => {
			const d = Math.hypot(point.x - shape.x - p.x, point.z - shape.z - p.z)
			if (d <= nearest) {
				nearest = d
				corner = i
			}
		})
		return corner === undefined ? undefined : { x: 0, z: 0, corner }
	}
	const left = shape.x - shape.width / 2
	const right = shape.x + shape.width / 2
	const near = shape.z - shape.depth / 2
	const far = shape.z + shape.depth / 2
	// within the reach of the edges at all
	if (point.x < left - EDGE || point.x > right + EDGE || point.z < near - EDGE || point.z > far + EDGE) return undefined
	const x = Math.abs(point.x - left) <= EDGE ? -1 : Math.abs(point.x - right) <= EDGE ? 1 : 0
	const z = Math.abs(point.z - near) <= EDGE ? -1 : Math.abs(point.z - far) <= EDGE ? 1 : 0
	return x || z ? { x, z } : undefined
}

/** A shape with the edges taken hold of where the pointer is now, the others where they were */
export function resized(shape: AreaShape, edges: Edges, point: Vec2): AreaShape {
	if (shape.kind === 'circle') return { ...shape, radius: Math.hypot(point.x - shape.x, point.z - shape.z) }
	if (shape.kind === 'polygon') {
		const corner = edges.corner ?? -1
		return { ...shape, points: shape.points.map((p, i) => (i === corner ? { x: point.x - shape.x, z: point.z - shape.z } : p)) }
	}
	let left = shape.x - shape.width / 2
	let right = shape.x + shape.width / 2
	let near = shape.z - shape.depth / 2
	let far = shape.z + shape.depth / 2
	if (edges.x < 0) left = point.x
	if (edges.x > 0) right = point.x
	if (edges.z < 0) near = point.z
	if (edges.z > 0) far = point.z
	return { kind: 'rect', x: (left + right) / 2, z: (near + far) / 2, width: Math.abs(right - left), depth: Math.abs(far - near) }
}

/**
 * A polygon of corners on the map: its middle the middle of the corners, each corner from it
 *
 * @beta
 */
export function polygonOf(corners: readonly Vec2[]): AreaShape {
	const x = corners.reduce((sum, corner) => sum + corner.x, 0) / corners.length
	const z = corners.reduce((sum, corner) => sum + corner.z, 0) / corners.length
	return { kind: 'polygon', x, z, points: corners.map((corner) => ({ x: corner.x - x, z: corner.z - z })) }
}

/** What a polygon being marked out is drawn as: its corners so far and the pointer, closed */
const draftOf = (corners: readonly Vec2[], pointer: Vec2): AreaShape => polygonOf([...corners, pointer])
