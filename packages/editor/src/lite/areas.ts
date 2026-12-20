/** What of the screen a box or a lasso holds: `parts/picking.ts`'s own, kept apart from what picks */
import type { ScreenRect } from '@v12-engine/client/common'

/**
 * Whether a point of the screen is in a box, or in a lasso (its corners in order, the last joined to the first: inside
 * where a line from it crosses the edges an odd number of times)
 */
export function insideArea(area: ScreenRect | readonly { x: number; y: number }[], x: number, y: number): boolean {
	if (!Array.isArray(area)) {
		const box = area as ScreenRect
		return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height
	}
	const corners = area as readonly { x: number; y: number }[]
	let inside = false
	for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
		const a = corners[i]
		const b = corners[j]
		if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
	}
	return inside
}
