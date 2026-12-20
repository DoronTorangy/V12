/**
 * The lite twin of `shotLooks.dom.test.ts`: melee's spirit tower draws its shot its own way on the renderer of our own
 * too (`beamLite.ts`, fetched with melee's lite view): a copy of a rod of the kit's from where the shot left to where it
 * is, placed as the kit places a copy (`composeInto`), and taken away once the drawing goes
 */
import { composeInto } from '@v12-engine/client/lite-views'
import { describe, expect, it } from 'vitest'
import '#example/games/melee/view/beamLite'
import { undeadLooks } from '#example/games/melee/view/undeadLooks'

interface Place {
	x: number
	y: number
	z: number
	yaw?: number
	pitch?: number
	roll?: number
	scale?: readonly number[]
}

/** The kit's shapes as far as the beam asks of them: each copy's place, and whether it was taken away */
function kitDraw() {
	const copies: { place: Place; removed: boolean }[] = []
	return {
		copies,
		draw: {
			shape: () => ({
				add(place: Place) {
					const copy = { place, removed: false }
					copies.push(copy)
					return { set: (next: Place) => void (copy.place = next), remove: () => void (copy.removed = true) }
				}
			})
		}
	}
}

/** A point of the rod through its copy's place, as the kit composes it */
function through(place: Place, p: number[]): number[] {
	const m = new Float32Array(16)
	const [sx, sy, sz] = place.scale ?? [1, 1, 1]
	composeInto(m, 0, place.x, place.y, place.z, place.yaw ?? 0, place.pitch ?? 0, place.roll ?? 0, sx, sy, sz)
	return [0, 1, 2].map((k) => p[0] * m[k] + p[1] * m[4 + k] + p[2] * m[8 + k] + m[12 + k])
}

describe('attack shots (shotLooks.dom.test.ts)', () => {
	it('of melee’s spirit tower are a beam from where it left to where the shot is', () => {
		const { draw, copies } = kitDraw()
		const from = { x: 0, y: 4, z: 0 }
		const drawing = undeadLooks.spiritTower.shot!.draw!({ projectile: { id: 1 } as never, from, kit: { draw } as never })
		drawing.move({ x: 3, y: 2, z: 4 }, { yaw: 0, pitch: 0 })
		expect(copies).toHaveLength(1)
		// its ends where the shot left and where it is
		const ends = [
			[0, -0.5, 0],
			[0, 0.5, 0]
		].map((end) => through(copies[0].place, end))
		const near = (a: number[], b: { x: number; y: number; z: number }) => Math.hypot(a[0] - b.x, a[1] - b.y, a[2] - b.z) < 1e-3
		expect((near(ends[0], from) && near(ends[1], { x: 3, y: 2, z: 4 })) || (near(ends[1], from) && near(ends[0], { x: 3, y: 2, z: 4 }))).toBe(true)
		drawing.dispose()
		expect(copies[0].removed).toBe(true)
	})
})
