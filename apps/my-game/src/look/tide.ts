import type { AreaShape } from '@v12-engine/engine'
import { type KitShapeSet, type LiteRendererFactory, strip } from '@v12-engine/client'

/*
 * Where the water will stand, on the renderer of the library's own (`tide.ts`): what Read the Tide and Survey show
 * the player who cast them (`warden.tidePreview`), as lines on the ground round each stretch: blue where the sea
 * will be, gold where the Ebb gives land next. Gone after their seconds. A line is a strip a twelfth of a cell
 * wide lying on the ground, where Babylon's was a pixel wide at any distance
 */

/** How wide a line is on the ground, in cells */
const WIDE = 0.08

/** The outline of a shape, as points on the ground */
function outline(shape: AreaShape): { x: number; z: number }[] {
	if (shape.kind === 'circle')
		return Array.from({ length: 49 }, (_, i) => ({
			x: shape.x + Math.cos((i / 48) * Math.PI * 2) * shape.radius,
			z: shape.z + Math.sin((i / 48) * Math.PI * 2) * shape.radius
		}))
	if (shape.kind === 'rect') {
		const [hw, hd] = [shape.width / 2, shape.depth / 2]
		return [
			{ x: shape.x - hw, z: shape.z - hd },
			{ x: shape.x + hw, z: shape.z - hd },
			{ x: shape.x + hw, z: shape.z + hd },
			{ x: shape.x - hw, z: shape.z + hd },
			{ x: shape.x - hw, z: shape.z - hd }
		]
	}
	return [...shape.points, shape.points[0]].map((point) => ({ x: shape.x + point.x, z: shape.z + point.z }))
}

const SEA = [0.4, 0.65, 0.95] as const
const LAND = [0.95, 0.85, 0.35] as const

export const tidePreviews: LiteRendererFactory = (kit) => {
	const shown: { lines: KitShapeSet; left: number }[] = []
	return {
		sync(changes) {
			for (const event of changes.events) {
				if (event.type !== 'game' || event.event !== 'warden.tidePreview') continue
				const { shapes, seconds, how } = event.payload as { shapes: AreaShape[]; seconds: number; how: 'read' | 'survey' }
				for (const shape of shapes) {
					// a little over the ground, and over the water where there is some
					const points = outline(shape).map(({ x, z }) => ({
						x,
						y: Math.max(kit.terrain.heightAt(x, z), kit.terrain.waterHeightAt?.(x, z) ?? 0) + 0.25,
						z
					}))
					const lines = kit.draw.once(strip(points, WIDE), { unlit: true, bothSides: true })
					lines.add(undefined, { colour: how === 'read' ? SEA : LAND })
					shown.push({ lines, left: seconds })
				}
			}
		},
		frame(_alpha, dt) {
			for (let i = shown.length - 1; i >= 0; i--) {
				shown[i].left -= dt
				if (shown[i].left > 0) continue
				shown[i].lines.dispose()
				shown.splice(i, 1)
			}
		},
		dispose() {
			for (const each of shown) each.lines.dispose()
			shown.length = 0
		}
	}
}
