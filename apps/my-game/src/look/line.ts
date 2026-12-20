import { box, type KitShapeSet, type LiteRendererFactory, merged } from '@v12-engine/client'
import { DASH, dashesOf } from './lineDashes'

/*
 * The Compact's line on the ground on the renderer of the library's own (`line.ts`, shape for shape): a dashed
 * white mark along the map's path `line`, every dash a low box, all of them one shape and one draw. Drawn once,
 * from what the rules send (`warden.lineDrawn`)
 */

export const compactLine: LiteRendererFactory = (kit) => {
	let drawn: KitShapeSet | undefined
	return {
		sync(changes) {
			if (drawn) return
			for (const event of changes.events) {
				if (event.type !== 'game' || event.event !== 'warden.lineDrawn') continue
				const { points } = event.payload as { points: { x: number; z: number }[] }
				const dashes = dashesOf(points).map(({ from, to }) => {
					const length = Math.hypot(to.x - from.x, to.z - from.z)
					const [x, z] = [(from.x + to.x) / 2, (from.z + to.z) / 2]
					return {
						shape: box({ width: DASH.wide, height: 0.04, depth: length }),
						x,
						y: kit.terrain.heightAt(x, z) + 0.06,
						z,
						yaw: Math.atan2(to.x - from.x, to.z - from.z)
					}
				})
				if (!dashes.length) return
				drawn = kit.draw.once(merged(dashes))
				drawn.add(undefined, { colour: [0.92, 0.91, 0.86], glow: [0.35, 0.35, 0.33] })
				return
			}
		},
		frame() {},
		dispose() {
			drawn?.dispose()
			drawn = undefined
		}
	}
}
