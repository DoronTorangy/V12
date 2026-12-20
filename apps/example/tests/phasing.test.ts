/**
 * Phasing in the melee game as it is played (items-and-spells plan, phase 2): its units, its navigation, its rules. A
 * oathbreaker under a buff that phases walks straight through a block of footmen, who stay where they stood; without it
 * he goes round them or shoves them. And a barracks still stops him
 */
import { describe, expect, it } from 'vitest'
import { applyBuff, type Rules } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { order, PLAYER, run, standDown, testWorld } from './helpers'

const game: Rules = { ...melee, buffs: [...(melee.buffs ?? []), { id: 'test.phase', name: 'Phase', phasing: true }] }

async function cross(phasing: boolean) {
	const world = await testWorld(undefined, { game })
	const footmen = []
	for (let row = 0; row < 4; row++)
		for (let column = 0; column < 3; column++) footmen.push(world.spawn('footman', PLAYER, { x: 24 + column * 0.9, z: 22.6 + row * 0.9 }))
	const oathbreaker = world.spawn('oathbreaker', PLAYER, { x: 16, z: 24 })
	standDown(world, [...footmen, oathbreaker])
	run(world, 0.5)
	const spots = footmen.map((unit) => ({ x: unit.pos.x, z: unit.pos.z }))
	if (phasing) applyBuff(world, oathbreaker, 'test.phase')
	const line = oathbreaker.pos.z
	order(world, [oathbreaker], { type: 'move', point: { x: 34, z: line } })
	let off = 0
	run(world, 10, () => {
		off = Math.max(off, Math.abs(oathbreaker.pos.z - line))
		return false
	})
	const pushed = Math.max(...footmen.map((unit, i) => Math.hypot(unit.pos.x - spots[i].x, unit.pos.z - spots[i].z)))
	const left = Math.hypot(oathbreaker.pos.x - 34, oathbreaker.pos.z - line)
	world.dispose()
	return { off, pushed, left }
}

describe('phasing in the melee game', () => {
	it('walks a hero straight through a block of footmen, who stay where they stood', async () => {
		const plain = await cross(false)
		const through = await cross(true)
		expect(plain.off + plain.pushed).toBeGreaterThan(0.5)
		expect(through.off).toBeLessThan(0.05)
		expect(through.pushed).toBeLessThan(0.05)
		expect(through.left).toBeLessThan(0.6)
	})

	it('is stopped by a barracks all the same', async () => {
		const world = await testWorld(undefined, { game })
		const barracks = world.spawn('barracks', PLAYER, { x: 26, z: 24 })
		const oathbreaker = world.spawn('oathbreaker', PLAYER, { x: 18, z: 24 })
		standDown(world, [oathbreaker])
		run(world, 0.2)
		applyBuff(world, oathbreaker, 'test.phase')
		order(world, [oathbreaker], { type: 'move', point: { x: 34, z: 24 } })
		let inside = 0
		run(world, 12, () => {
			const { rect } = barracks
			if (Math.abs(oathbreaker.pos.x - rect.x) < rect.hw - 0.05 && Math.abs(oathbreaker.pos.z - rect.z) < rect.hd - 0.05) inside++
			return false
		})
		expect(inside).toBe(0)
		expect(Math.hypot(oathbreaker.pos.x - 34, oathbreaker.pos.z - 24)).toBeLessThan(0.6)
		world.dispose()
	})
})
