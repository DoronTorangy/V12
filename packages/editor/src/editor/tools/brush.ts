import type { Vec2 } from '@v12-engine/engine'
import { brushClears, maxBrushRadius } from '#editor/editor/MapEditor'
import type { Tool, ToolHost, ToolPointer } from './types'

const MIN_RADIUS = 0.5

/** Makes the brush bigger or smaller by so much, within what a brush can be on the map (the editor's keys for it) */
export function sizeBrush(host: Pick<ToolHost, 'tool' | 'doc' | 'changes'>, by: number): void {
	const { brush } = host.tool
	const { width, depth } = host.doc.map
	brush.radius = Math.min(Math.max(brush.radius + by, MIN_RADIUS), maxBrushRadius(width, depth))
	host.changes.mark('tool')
}

/**
 * How strong a brush can be made, and the step its keys take (EQ5): what its slider goes over
 *
 * @internal
 */
export const BRUSH_STRENGTH = { min: 0.5, max: 12, step: 0.5 } as const

/** Makes the brush stronger or weaker by so many steps, within what a brush can be (the editor's keys for it: ; and ') */
export function strengthenBrush(host: Pick<ToolHost, 'tool' | 'changes'>, steps: number): void {
	const { brush } = host.tool
	const { min, max, step } = BRUSH_STRENGTH
	brush.strength = Math.min(Math.max(Math.round((brush.strength + steps * step) / step) * step, min), max)
	host.changes.mark('tool')
}

/**
 * Takes the height of the land under the pointer for the brush (RV99): the height Set height brings the land to
 * (and Flatten becomes Set height at it, as flattening to a height picked is), or the height a Flood fills up to, the
 * land's cliffs and all. False where the brush has no height or the pointer is off the map
 */
export function pickBrushHeight(host: ToolHost, at: Vec2 | null): boolean {
	const { picked } = host.tool
	if (picked.kind !== 'brush' || !at || !['setHeight', 'flatten', 'flood'].includes(picked.brush)) return false
	const { doc } = host
	const flood = picked.brush === 'flood'
	const height = flood ? doc.brushes.landAt(at.x, at.z) : doc.ground.groundAt(at.x, at.z)
	host.tool.brush.height = Math.round(height * 100) / 100
	if (picked.brush === 'flatten') host.setTool({ kind: 'brush', brush: 'setHeight' })
	host.changes.mark('tool')
	host.say(`${flood ? 'Floods up to' : 'Sets the land to'} ${host.tool.brush.height}`)
	return true
}

/**
 * Takes what is under the pointer for the brush (the eyedropper: Ctrl (⌘)+click, or I): the height for the brushes that
 * have one (`pickBrushHeight`), the tile for paint and fill, the value of the layer of cells for the cells brush (a
 * look of the cliffs for theirs), what is kept off the cell for pathing. False where the brush takes nothing or the
 * pointer is off the map
 */
export function pickUnderBrush(host: ToolHost, at: Vec2 | null): boolean {
	if (pickBrushHeight(host, at)) return true
	const { picked } = host.tool
	if (picked.kind !== 'brush' || !at) return false
	const { map } = host.doc
	const cx = Math.floor(at.x)
	const cz = Math.floor(at.z)
	if (cx < 0 || cz < 0 || cx >= map.width || cz >= map.depth) return false
	const c = cz * map.width + cx
	const { brush } = host.tool
	if (picked.brush === 'paint' || picked.brush === 'fill') {
		const tile = map.tiles[c]
		if (!tile) return (host.say('No paint here'), true)
		brush.tile = tile
		host.say(`Paints ${map.tileset[tile - 1] ?? tile}`)
	} else if (picked.brush === 'cells' && brush.cellLayer) {
		brush.cellValue = map.cells?.[brush.cellLayer]?.[c] ?? 0
		host.say(brush.cellValue ? `Paints ${brush.cellValue}` : 'Takes it away')
	} else if (picked.brush === 'pathing') {
		brush.pathing = map.pathing?.[c] ?? 0
	} else return false
	host.changes.mark('tool')
	return true
}

/** The game's layers of cells drawn as grass or bushes (`EditorFoliageStyles.isFoliage`): what a brush that clears cuts */
function foliageLayers(host: ToolHost): string[] {
	const { styles } = host
	if (!styles) return []
	return styles
		.layers()
		.filter((layer) => styles.isFoliage(layer.id))
		.map((layer) => layer.id)
}

/** What a brush does with Shift held: the other way (lower for raise, a cliff down for up) */
const REVERSED: Partial<Record<string, string>> = { raise: 'lower', lower: 'raise', cliffUp: 'cliffDown', cliffDown: 'cliffUp' }

/** A brush over the ground: it works for as long as the button is held, and the stroke is one operation */
export class StrokeTool implements Tool {
	readonly cursor = 'target'
	private painting = false

	constructor(private readonly host: ToolHost) {}

	get busy(): boolean {
		return this.painting
	}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { picked: tool } = host.tool
		if (tool.kind !== 'brush' || !pointer.ground) return
		// Ctrl (⌘)+click: the eyedropper, nothing painted (Alt with the button turns the view)
		if (pointer.ctrl && pickUnderBrush(host, pointer.ground)) return
		// Shift: the other way, for the stroke
		const brush = (pointer.shift && REVERSED[tool.brush]) || tool.brush
		// Clear scenery and grass, where the editor's settings have it: the trees, doodads and grass under the brush go too
		const clears = !!host.prefs?.clearUnderBrush && brushClears(brush as typeof tool.brush)
		const clearCells = clears ? foliageLayers(host) : undefined
		host.doc.brushes.beginStroke(brush as typeof tool.brush, pointer.ground, { ...host.tool.brush, ...(clears && { clears, clearCells }) })
		// painted with: first among the tiles painted with last
		if (brush === 'paint' || brush === 'fill') host.recentTiles?.used(host.tool.brush.tile)
		this.painting = true
		host.changed()
	}

	pointerUp(): void {
		if (!this.painting) return
		this.painting = false
		this.host.doc.brushes.endStroke()
		this.host.changed(true)
	}

	frame(ground: Vec2 | null, dt: number): { point: Vec2; radius: number } | void {
		const { host } = this
		const { radius } = host.tool.brush
		host.screen.showBrush(ground, radius, host.tool.brush.shape)
		if (!this.painting || !ground) return
		host.doc.brushes.continueStroke(ground, dt)
		return { point: ground, radius }
	}

	cancel(): void {
		const { host } = this
		host.screen.showBrush(null, 0)
		if (!this.painting) return
		// the stroke so far is taken back
		this.painting = false
		host.doc.cancel()
		host.changed(true)
	}
}
