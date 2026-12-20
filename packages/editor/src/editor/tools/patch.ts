import type { AreaShape, Vec2 } from '@v12-engine/engine'
import { cellsIn, patchCells } from '@v12-engine/engine'
import type { SelectHow } from '#editor/editor/foliageStyles'
import { polygonOf } from './region'
import type { Tool, ToolHost, ToolPointer } from './types'

/** How near the first corner of a polygon a click closes it, in cells */
const CLOSE = 0.8
/** Less than this across, a drag is taken for a click */
const DRAGGED = 0.5

/** How a press changes the selection: Shift adds, Alt takes away */
const howOf = (pointer: Pick<ToolPointer, 'shift' | 'alt'>): SelectHow => (pointer.alt ? 'subtract' : pointer.shift ? 'add' : 'replace')

/**
 * Picks cells of a layer of grass or bushes to change together (the Terrain panel's Patch tool, `editor.styles`): a
 * rectangle or a circle dragged out, a polygon clicked out corner by corner (closed on its first), the patch under the
 * pointer (`wand`: the cells that touch, of its style or of any), or every cell of the style under it (`style`). Shift
 * adds to what is picked, Alt takes away; a click on the ground with nothing dragged lets go. Again where the map's
 * symmetry says. The selection is no part of the map: nothing here is a step of the history
 */
export class PatchTool implements Tool {
	readonly cursor = 'target'
	private drag: { from: Vec2; how: SelectHow } | null = null
	/** The corners of a polygon being clicked out, and how it changes the selection */
	private corners: { points: Vec2[]; how: SelectHow } | null = null

	constructor(private readonly host: ToolHost) {}

	get busy(): boolean {
		return this.drag !== null || this.corners !== null
	}

	private get picked() {
		const { picked } = this.host.tool
		return picked.kind === 'patch' ? picked : undefined
	}

	pointerDown(pointer: ToolPointer): void {
		const tool = this.picked
		const { ground } = pointer
		if (!tool || !ground) return
		if (this.corners) {
			const { points } = this.corners
			if (points.length >= 3 && Math.hypot(ground.x - points[0].x, ground.z - points[0].z) <= CLOSE) this.closePolygon()
			else {
				points.push({ x: ground.x, z: ground.z })
				this.host.screen.showRegionDraft(polygonOf([...points, ground]))
			}
			return
		}
		const how = howOf(pointer)
		if (tool.shape === 'wand' || tool.shape === 'style') {
			this.pick(this.cellsUnder(ground, tool.shape, !tool.any), how)
			return
		}
		if (tool.shape === 'polygon') {
			this.corners = { points: [{ x: ground.x, z: ground.z }], how }
			this.host.screen.showRegionDraft(polygonOf([ground, ground]))
			return
		}
		this.drag = { from: ground, how }
	}

	pointerMove(pointer: ToolPointer): void {
		const { ground } = pointer
		if (!ground) return
		if (this.corners) this.host.screen.showRegionDraft(polygonOf([...this.corners.points, ground]))
		else if (this.drag) this.host.screen.showRegionDraft(this.drawn(this.drag.from, ground))
	}

	pointerUp(pointer: ToolPointer): void {
		const { drag } = this
		if (!drag) return
		this.drag = null
		this.host.screen.showRegionDraft(null)
		const to = pointer.ground ?? drag.from
		// a click with nothing dragged: lets go of what was picked, unless it adds or takes away
		if (Math.hypot(to.x - drag.from.x, to.z - drag.from.z) < DRAGGED) {
			if (drag.how === 'replace') this.host.styles?.clearSelection()
			return
		}
		this.pick(this.cellsOf(this.drawn(drag.from, to)), drag.how)
	}

	/** The polygon clicked out: its cells picked */
	private closePolygon(): void {
		const corners = this.corners!
		this.corners = null
		this.host.screen.showRegionDraft(null)
		this.pick(this.cellsOf(polygonOf(corners.points)), corners.how)
	}

	/** The shape a drag marks out: a rectangle between its ends, or a circle round where it began */
	private drawn(from: Vec2, to: Vec2): AreaShape {
		if (this.picked?.shape === 'circle') return { kind: 'circle', x: from.x, z: from.z, radius: Math.hypot(to.x - from.x, to.z - from.z) }
		return { kind: 'rect', x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, width: Math.abs(to.x - from.x), depth: Math.abs(to.z - from.z) }
	}

	/** The cells of a shape, and of it again where the map's symmetry says */
	private cellsOf(shape: AreaShape): number[] {
		const { map } = this.host.doc
		return this.mirrored(cellsIn(map, shape))
	}

	/** The patch under a point (`wand`) or every cell of its style (`style`), and of the places the map's symmetry says */
	private cellsUnder(point: Vec2, shape: 'wand' | 'style', sameValue: boolean): number[] {
		const tool = this.picked!
		const { map } = this.host.doc
		const cells = map.cells?.[tool.layer]
		const cell = cellAt(map, point)
		if (cell === undefined || !cells) return []
		if (shape === 'style') {
			const value = cells[cell]
			const out: number[] = []
			for (let c = 0; c < cells.length; c++) if (cells[c] === value && value !== 0) out.push(c)
			return out
		}
		// each place of the symmetry its own patch
		const out = new Set<number>()
		for (const at of [point, ...this.mirrorsOf(point)]) {
			const start = cellAt(map, at)
			if (start === undefined || out.has(start)) continue
			for (const each of patchOf(map, tool.layer, start, sameValue)) out.add(each)
		}
		return [...out]
	}

	/** Where the map's symmetry puts a point again (none where it has none) */
	private mirrorsOf(point: Vec2): Vec2[] {
		return this.host.doc.batch.mirrorMaps().map((mirror) => mirror({ ...point, facing: 0 }))
	}

	/** Cells, and the cells the map's symmetry puts them at again */
	private mirrored(cells: number[]): number[] {
		const mirrors = this.host.doc.batch.mirrorMaps()
		if (!mirrors.length) return cells
		const { map } = this.host.doc
		const out = new Set(cells)
		for (const mirror of mirrors)
			for (const cell of cells) {
				const at = mirror({ x: (cell % map.width) + 0.5, z: Math.floor(cell / map.width) + 0.5, facing: 0 })
				const other = cellAt(map, at)
				if (other !== undefined) out.add(other)
			}
		return [...out]
	}

	private pick(cells: number[], how: SelectHow): void {
		const tool = this.picked
		if (!tool) return
		this.host.styles?.select(tool.layer, cells, how)
		const picked = this.host.styles?.selection.size ?? 0
		this.host.say(picked ? `${picked} ${picked === 1 ? 'cell' : 'cells'} picked` : 'Nothing picked')
	}

	escape(): boolean {
		if (this.corners) {
			this.corners = null
			this.host.screen.showRegionDraft(null)
			return true
		}
		if (!this.host.styles?.selection.size) return false
		this.host.styles.clearSelection()
		return true
	}

	cancel(): void {
		this.drag = null
		this.corners = null
		this.host.screen.showRegionDraft(null)
	}
}

/** The cell of a map a point is in: none off the map */
function cellAt(map: { width: number; depth: number }, point: Vec2): number | undefined {
	const x = Math.floor(point.x)
	const z = Math.floor(point.z)
	return x < 0 || z < 0 || x >= map.width || z >= map.depth ? undefined : z * map.width + x
}

/** The patch of a layer of a map a cell is in */
function patchOf(map: { width: number; depth: number; cells?: Record<string, Uint8Array> }, layer: string, cell: number, sameValue: boolean): number[] {
	const cells = map.cells?.[layer]
	return cells ? patchCells({ width: map.width, depth: map.depth, cells: { [layer]: cells } }, layer, cell, { sameValue }) : []
}
