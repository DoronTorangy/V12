/**
 * Debris (item 55): what breaks apart on the screen flies away from what broke it. How the pieces go is worked out
 * here; physics takes it from there, and only on the screen
 */
import { describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { fracture } from '#client/client/render/debris'
import { ENEMY, PLAYER, order, run, testWorld } from './helpers'

/** Numbers from 0 to 1 that go round, the same every time */
const steady = () => {
	let i = 0
	return () => (((i++ * 0.618) % 1) + 1) % 1
}

describe('a model cut into pieces', () => {
	/** The middles of the triangles of two lumps far apart, ten triangles each */
	const lumps = () => {
		const middles: number[] = []
		for (const x of [0, 50]) for (let i = 0; i < 10; i++) middles.push(x + i * 0.1, i * 0.05, 0)
		return middles
	}

	it('puts every triangle in a piece, and no more pieces than asked', () => {
		const pieces = fracture(lumps(), 6, steady())
		expect(pieces).toHaveLength(20)
		expect(Math.max(...pieces)).toBeLessThan(6)
		expect(new Set(pieces).size).toBe(6)
	})

	it('keeps what is close together in one piece, and what is far apart in others', () => {
		const pieces = fracture(lumps(), 2, steady())
		expect(new Set(pieces.slice(0, 10)).size).toBe(1)
		expect(new Set(pieces.slice(10)).size).toBe(1)
		expect(pieces[0]).not.toBe(pieces[10])
	})

	it('makes no more pieces than there are triangles, and nothing of nothing', () => {
		expect(new Set(fracture([0, 0, 0, 1, 0, 0, 2, 0, 0], 10, steady())).size).toBe(3)
		expect(fracture([], 4)).toHaveLength(0)
	})
})

describe('a death, on the screen', () => {
	it('says where the killer stood, when the player sees it', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 11.5, z: 10 })
		enemy.health = 1
		run(world, 0.1)
		order(world, [soldier], { type: 'attack', target: enemy.id })
		run(world, 3, () => !enemy.alive)
		const death = session.snapshot().events.find((event) => event.type === 'death' && event.id === enemy.id)
		expect(death).toMatchObject({ type: 'death', id: enemy.id, from: { x: soldier.pos.x, z: soldier.pos.z } })

		// removed by the rules, nobody killed it: from nowhere
		const lone = world.spawn('soldier', ENEMY, { x: 12, z: 12 })
		run(world, 0.1)
		world.kill(lone)
		run(world, 0.1)
		const alone = session.snapshot().events.find((event) => event.type === 'death' && event.id === lone.id)
		expect(alone).toMatchObject({ type: 'death', id: lone.id, attack: false })
		expect(alone).not.toHaveProperty('from', expect.anything())
	})
})
