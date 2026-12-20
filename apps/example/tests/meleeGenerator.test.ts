/**
 * Melee's generator (world plan G4): a map it makes is a game the computer plays, from each start to the other
 */
import { describe, expect, it } from 'vitest'
import {
	checkMap,
	createRegistry,
	createWorldFromMap,
	dist,
	generateMap,
	symmetricPlaces,
	MAP_CREEPS,
	MAP_NEUTRAL,
	WATER_NONE,
	deposit
} from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'

const registry = createRegistry(melee)

describe('a melee map made by its generator', () => {
	it('has a mine by each start, more guarded, camps and woods, and the starts reach each other', () => {
		const { map, problems } = generateMap(melee.generator!, { seed: 12, width: 112, depth: 112, players: 2, symmetry: 'half' }, registry)
		expect(problems.filter((problem) => problem.error)).toEqual([])
		expect(problems.map((problem) => problem.rule)).not.toContain('starts-apart')
		const mines = map.objects.filter((object) => object.type === 'goldmine' && object.owner === MAP_NEUTRAL)
		// one at each start, and two more, each mirrored: a half turn makes two of each
		expect(mines).toHaveLength(2 + 2 * 2)
		for (const player of map.players)
			expect(
				mines.some((mine) => Math.hypot(mine.x - player.start!.x, mine.z - player.start!.z) < 14),
				`a mine by ${player.name}`
			).toBe(true)
		expect(map.camps.length).toBeGreaterThanOrEqual(2)
		expect(map.objects.filter((object) => object.type === 'tree').length).toBeGreaterThan(200)
		expect(checkMap(map, registry).filter((problem) => problem.error)).toEqual([])
	})

	it('guards every mirrored place with the same creeps', () => {
		for (const seed of [3, 12, 21]) {
			const { map } = generateMap(
				melee.generator!,
				{ seed, width: 128, depth: 128, players: 2, symmetry: 'both', params: { camps: 0.006, mines: 4 } },
				registry
			)
			expect(map.camps.length, `seed ${seed}`).toBeGreaterThanOrEqual(4)
			for (const camp of map.camps) {
				const units = camp.units.join()
				const twins = symmetricPlaces('both', map.width, map.depth, camp.x, camp.z)
				for (const place of twins) {
					const twin = map.camps.find((other) => Math.abs(other.x - place.x) < 1e-6 && Math.abs(other.z - place.z) < 1e-6)
					if (twin) expect(twin.units.join(), `seed ${seed}: ${camp.x},${camp.z}`).toBe(units)
				}
			}
		}
	})

	it('puts no mine in the water, and the starts reach each other, whatever the seed', () => {
		for (let seed = 1; seed <= 12; seed++) {
			const { map, problems } = generateMap(melee.generator!, { seed, width: 128, depth: 128, players: 2, params: { water: 0.3 } }, registry)
			const vx = map.width
			for (const mine of map.objects.filter((object) => object.type === 'goldmine'))
				for (let dz = -2; dz < 2; dz++)
					for (let dx = -2; dx < 2; dx++)
						expect(map.water[(mine.z + dz) * vx + mine.x + dx], `seed ${seed}: the mine at ${mine.x}, ${mine.z}`).toBe(WATER_NONE)
			expect(
				problems.map((problem) => problem.rule),
				`seed ${seed}`
			).not.toContain('starts-apart')
		}
	})

	it('is played by the computer on both sides for 600 ticks: each mines its own mine, and nothing breaks', async () => {
		for (const [seed, symmetry] of [
			[5, 'x'],
			[9, 'half']
		] as const) {
			const { map } = generateMap(melee.generator!, { seed, width: 96, depth: 96, players: 2, symmetry }, registry)
			const world = await createWorldFromMap({ map, rules: melee, seed: 1 })
			const [a, b] = map.players
			// each side's hall, put there by its race
			const halls = [...world.entities.values()].filter((entity) => entity.def.id === 'townhall')
			expect(halls.map((hall) => hall.owner).sort(), `seed ${seed}`).toEqual([a.id, b.id].sort())
			world.computers.seat(a.id, { enemyBases: [b.start!], settings: { army: { firstAttack: 300, attackEvery: 120 } } })
			world.computers.seat(b.id, { enemyBases: [a.start!], settings: { army: { firstAttack: 300, attackEvery: 120 } } })
			const mines = [...world.entities.values()].filter((entity) => entity.def.id === 'goldmine')
			// the mine by each start: the closest to it
			const own = [a, b].map((player) => mines.reduce((best, mine) => (dist(mine.pos, player.start!) < dist(best.pos, player.start!) ? mine : best)))
			const before = own.map((mine) => mine.get(deposit)!.amount)
			for (let tick = 0; tick < 600; tick++) world.step()
			own.forEach((mine, i) => expect(mine.get(deposit)!.amount, `seed ${seed}: ${map.players[i].name}'s mine`).toBeLessThan(before[i]))
			// the creeps are still about: nothing of theirs was made at a start
			expect([...world.entities.values()].some((entity) => entity.owner === MAP_CREEPS)).toBe(true)
			world.dispose()
		}
	}, 120000)
})
