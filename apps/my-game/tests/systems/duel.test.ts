/** The Moot's ways, tested with no page (`book-two.md` §5 "Duel ring", T18): the ring's rules, the yield, the sick */
import { createMap, createWorldFromMap, learn, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { duelEnded, duelResult, sickCamp, sickLeft, startDuel } from '../../src/game/systems/duel'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

async function tor(): Promise<World> {
	const map = createMap({ width: 64, depth: 64, game: 'warden', name: 'Moot test' })
	map.regions.push({ id: 900, name: 'ring', shape: { kind: 'circle', x: 32, z: 32, radius: 8 } })
	world = await createWorldFromMap({ map, rules, seed: 11 })
	return world
}

describe('the duel', () => {
	it('lets only the champions strike each other, and ends when one is beaten to a fifth', async () => {
		await tor()
		const tomas = world.spawn(UNIT.tomas, PLAYER, { x: 31, z: 32 })
		const rook = world.spawn(UNIT.rook, ENEMY, { x: 33, z: 32 })
		const meddler = world.spawn(UNIT.warden, PLAYER, { x: 33, z: 34 })
		startDuel(world, 'ring', tomas, rook)
		const ended: { result: string }[] = []
		world.events.on(duelEnded, (payload) => ended.push(payload))
		const rookHp = rook.health
		order(world, [meddler], { type: 'attack', target: rook.id })
		run(world, 4)
		// the Warden's blows did not land: whatever Rook lost was Tomas's doing, and Rook struck nobody but Tomas
		expect(meddler.health).toBe(meddler.maxHealth)
		order(world, [tomas], { type: 'attack', target: rook.id })
		order(world, [rook], { type: 'attack', target: tomas.id })
		run(world, 120, () => ended.length > 0)
		expect(ended).toHaveLength(1)
		const loser = ended[0].result === 'won' ? rook : tomas
		expect(loser.alive).toBe(true)
		// a fifth when he yielded, and what he has got back since
		expect(loser.health / loser.maxHealth).toBeGreaterThanOrEqual(0.2)
		expect(loser.health / loser.maxHealth).toBeLessThan(0.25)
		expect(duelResult(world)).toBe(ended[0].result)
		expect(rookHp).toBeGreaterThan(0)
	})
})

describe('the sick', () => {
	it('are one fewer each time Edrin dresses one', async () => {
		await tor()
		const sick = [0, 1, 2].map((i) => world.spawn(UNIT.herder, ENEMY, { x: 20 + i * 2, z: 20 }))
		for (const each of sick) each.health = 20
		sickCamp(world, sick)
		const edrin = world.spawn(UNIT.edrin, PLAYER, { x: 20, z: 23 })
		learn(world, edrin, 'fieldDressing')
		run(world, 0.5)
		expect(sickLeft(world)).toBe(3)
		for (const each of sick) {
			const left = sickLeft(world)
			edrin.mana = edrin.maxMana
			order(world, [edrin], { type: 'cast', ability: 'fieldDressing', target: each.id, point: each.pos })
			run(world, 8, () => sickLeft(world) < left)
			// Field Dressing's five seconds before the next
			run(world, 5)
		}
		expect(sickLeft(world)).toBe(0)
	})
})
