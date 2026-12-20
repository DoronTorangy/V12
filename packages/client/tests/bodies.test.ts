/**
 * A unit picked by its body: an upright capsule as tall as its look, seen on the screen, so that a click on a tall
 * unit's head takes it, and the one nearest the camera where two stand one behind the other
 */
import { describe, expect, it } from 'vitest'
import { bodyAt, type Projector } from '#client/client/game/bodies'

/** A camera looking along +z: x to the right, y up the screen (10 pixels a unit), z the depth */
const project: Projector = (x, y, z) => ({ x: 400 + x * 10, y: 300 - y * 10, z: z / 100 })
const flat = () => 0
const right = { x: 1, z: 0 }

describe('a body under the pointer', () => {
	const tall = { id: 1, pos: { x: 0, z: 10 }, radius: 0.5 }
	const behind = { id: 2, pos: { x: 0, z: 30 }, radius: 0.5 }
	const span = (body: { id: number }) => (body.id === 1 ? { bottom: 0, top: 6 } : { bottom: 0, top: 2 })

	it('is taken at its head, its middle and its feet, not beside it', () => {
		for (const y of [300, 270, 241]) expect(bodyAt(400, y, [tall], span, flat, project, right)?.id).toBe(1)
		expect(bodyAt(412, 270, [tall], span, flat, project, right)).toBeUndefined()
		expect(bodyAt(400, 220, [tall], span, flat, project, right)).toBeUndefined()
	})

	it('is the nearest to the camera of those it is over, and stands on the ground and over its altitude', () => {
		expect(bodyAt(400, 290, [behind, tall], span, flat, project, right)?.id).toBe(1)
		const flying = { id: 3, pos: { x: 20, z: 10 }, radius: 0.5 }
		const high = () => ({ bottom: 4, top: 6 })
		expect(bodyAt(600, 300, [flying], high, flat, project, right)).toBeUndefined()
		expect(bodyAt(600, 250, [flying], high, flat, project, right)?.id).toBe(3)
		expect(bodyAt(600, 230, [flying], high, () => 2, project, right)?.id).toBe(3)
	})
})
