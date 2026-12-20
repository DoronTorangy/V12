/**
 * The views a player saves to come back to (`saveView`, `recallView`: `camera.save.N`, `camera.recall.N`): where the
 * view was, how far, turned and tilted, and nothing of a cinematic's lens
 */
import { describe, expect, it } from 'vitest'
import { LiteGameClient as GameClient } from '#client/lite/client/LiteGameClient'
import type { CinematicPose } from '#client/client/RtsCamera'

describe('a saved view', () => {
	it('is where the view was, how far, turned and tilted; gone back to by its number; none under another', () => {
		let pose: CinematicPose = { x: 10, z: 12, distance: 30, yaw: 0.5, pitch: 0.9, fov: 40 }
		const set: CinematicPose[] = []
		const camera = { pose: () => pose, setPose: (to: CinematicPose) => set.push(to) }
		const client = Object.assign(Object.create(GameClient.prototype), { camera, savedViews: new Map() }) as GameClient
		client.saveView(2)
		pose = { x: 50, z: 60, distance: 20, yaw: 0, pitch: 0.7 }
		expect(client.recallView(2)).toBe(true)
		expect(set).toEqual([{ x: 10, z: 12, distance: 30, yaw: 0.5, pitch: 0.9 }])
		expect(client.recallView(3)).toBe(false)
		expect(set).toHaveLength(1)
	})
})
