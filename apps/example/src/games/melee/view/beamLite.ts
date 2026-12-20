import type { ShotContext, ShotDrawing } from '@v12-engine/client'
import type { LiteRenderKit } from '@v12-engine/client/lite'
import { drawBeamsWith } from './beam'

/** A cylinder a unit tall along y, six sides, 0.18 across */
function rod(): { positions: Float32Array; normals: Float32Array; indices: Uint32Array } {
	const sides = 6
	const radius = 0.09
	const positions: number[] = []
	const normals: number[] = []
	const indices: number[] = []
	for (let i = 0; i <= sides; i++) {
		const angle = (i / sides) * Math.PI * 2
		const [x, z] = [Math.cos(angle), Math.sin(angle)]
		positions.push(x * radius, -0.5, z * radius, x * radius, 0.5, z * radius)
		normals.push(x, 0, z, x, 0, z)
	}
	for (let i = 0; i < sides; i++) {
		const at = i * 2
		indices.push(at, at + 1, at + 2, at + 2, at + 1, at + 3)
	}
	return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices) }
}

/**
 * The beam (`beam.ts`): a copy of one rod of the kit's, unlit and seen through,
 * between where the shot left and where it is. The kit it is handed is the renderer's (`LiteRenderKit`)
 */
drawBeamsWith((color) => (shot: ShotContext): ShotDrawing => {
	const { from } = shot
	const kit = shot.kit as unknown as LiteRenderKit
	const copy = kit.draw
		.shape('melee beam', rod, { unlit: true, seenThrough: true, bothSides: true })
		.add({ x: from.x, y: from.y, z: from.z, scale: [1, 0.01, 1] }, { colour: color, alpha: 0.75 })
	return {
		move(at) {
			const dx = at.x - from.x
			const dy = at.y - from.y
			const dz = at.z - from.z
			const length = Math.hypot(dx, dy, dz)
			// from where it left to where it is: the rod stood on its side, between the two
			copy.set({
				x: (from.x + at.x) / 2,
				y: (from.y + at.y) / 2,
				z: (from.z + at.z) / 2,
				pitch: Math.acos(Math.max(-1, Math.min(1, dy / Math.max(length, 1e-6)))),
				yaw: Math.atan2(dx, dz),
				scale: [1, Math.max(length, 0.01), 1]
			})
		},
		dispose() {
			copy.remove()
		}
	}
})
