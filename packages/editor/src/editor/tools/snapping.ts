import type { Vec2 } from '@v12-engine/engine'

/**
 * Whether a placement or a drag snaps right now: the handles' setting (Snap in the toolbar), the other way round while
 * Ctrl (⌘ on a Mac) is held. Everything that snaps asks this, so they all agree
 */
export function snapsNow(setting: boolean, ctrl: boolean): boolean {
	return setting !== ctrl
}

/** A point put on the grid: the nearest crossing of its lines, `grid` apart. With no grid (0), where it is */
export function onGrid(point: Vec2, grid: number): Vec2 {
	if (!(grid > 0)) return point
	// `+ 0` keeps a rounded -0 from showing as one
	return { x: Math.round(point.x / grid) * grid + 0, z: Math.round(point.z / grid) * grid + 0 }
}
