/**
 * The lite twin of `groundLast.test.ts`: the ground on the renderer of our own (`lite/ground/GroundView`), drawn by
 * the test renderer (`@v12-engine/render/testing`). The ground is drawn after every other opaque thing (its material's
 * order `last`), the rest in the order they were made, and wins the pixels at its own depth (every pass of the
 * renderer tests `less-equal`, so nearer or equal); a second ground on the same renderer (the editor's beside the
 * game's) is drawn last too, and one let go of leaves the other's order as it was.
 */
import { flatTerrain } from '@v12-engine/engine/testing'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { GroundWorks } from '#client/client/groundWorks'
import { GroundView } from '#client/lite/ground/GroundView'
import { UnitParts, PART_SHADOWS } from '#client/lite/units/parts'

async function stage() {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [16, 30, -4], target: [16, 0, 16] })
	// something opaque made before the ground and something after: the order they were made in is Lite's
	const parts = new UnitParts(renderer, 16, PART_SHADOWS)
	const before = parts.body([{ shape: 'box', size: [1, 1, 1], offset: [16, 0.5, 16], color: [1, 0, 0] }])
	const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
	parts.stand(before, true, undefined, '')
	parts.follow(before, identity)
	const ground = new GroundView(renderer, flatTerrain(32), undefined, new GroundWorks())
	await ground.texturesReady
	const after = parts.body([{ shape: 'sphere', size: [1, 1, 1], offset: [14, 0.5, 14], color: [0, 1, 0] }])
	parts.stand(after, true, undefined, '')
	parts.follow(after, identity)
	const frame = () => {
		parts.flush()
		renderer.frame()
	}
	const isGround = (batch: TestBatch) => batch.material.kind.name.startsWith('ground')
	return { renderer, ground, frame, isGround }
}

describe('the ground drawn last (groundLast.test.ts: drawGroundLast)', () => {
	it('draws the ground after the rest of the opaque, the rest in their order, and wins its own depth', async () => {
		const { renderer, frame, isGround } = await stage()
		frame()
		const order = renderer.drawOrder().filter((each): each is TestBatch => 'material' in each && !each.material.blend)
		const grounds = order.filter(isGround)
		expect(grounds.length).toBeGreaterThan(0)
		// every ground after everything else that hides
		const firstGround = order.findIndex(isGround)
		expect(order.slice(firstGround).every(isGround)).toBe(true)
		expect(firstGround).toBeGreaterThan(0)
		// the rest in the order they were made
		const rest = order.slice(0, firstGround)
		expect(rest.map((batch) => batch.made)).toEqual([...rest.map((batch) => batch.made)].sort((a, b) => a - b))
		for (const ground of grounds) expect(ground.material.order).toBe('last')
	})

	it('keeps the order while another ground is on the renderer (the editor’s and the game’s on one), and as one goes', async () => {
		const { renderer, ground, frame, isGround } = await stage()
		const second = new GroundView(renderer, flatTerrain(16), undefined, new GroundWorks())
		await second.texturesReady
		frame()
		const hiding = () => renderer.drawOrder().filter((each): each is TestBatch => 'material' in each && !each.material.blend)
		const order = hiding()
		const firstGround = order.findIndex(isGround)
		expect(order.slice(firstGround).every(isGround)).toBe(true)
		ground.dispose()
		frame()
		const left = hiding()
		expect(left.some(isGround)).toBe(true)
		expect(left.slice(left.findIndex(isGround)).every(isGround)).toBe(true)
		second.dispose()
		frame()
		expect(hiding().some(isGround)).toBe(false)
		expect(hiding().length).toBeGreaterThan(0)
	})
})
