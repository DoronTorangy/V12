/**
 * Measuring a map before anyone plays it: the way on foot between two places, the rush between starts, the narrowest
 * place on it, and what each start has, side by side, with what is not fair said
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, type Rules, MAP_NEUTRAL, measureMap, walkBetween, walkingTime } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

const registry = createRegistry(fixtureGame())
const object = (type: string, x: number, z: number, owner = MAP_NEUTRAL) => ({
	id: Math.floor(Math.random() * 1e9),
	type,
	owner,
	x,
	z,
	facing: 0,
	scale: 1
})

describe('the way on foot', () => {
	it('goes straight on open ground, around a cliff, through a ramp, and is nothing when there is no way', () => {
		const map = createMap({ width: 40, depth: 40 })
		expect(walkBetween(map, registry, { x: 5.5, z: 20.5 }, { x: 35.5, z: 20.5 })!.length).toBeCloseTo(30)
		// a cliff from the top nearly to the bottom: around its end
		for (let z = 0; z < 34; z++) map.levels[z * 40 + 20] = 1
		const around = walkBetween(map, registry, { x: 5.5, z: 20.5 }, { x: 35.5, z: 20.5 })!
		expect(around.length).toBeGreaterThan(40)
		expect(around.points.some((point) => point.z > 34)).toBe(true)
		// all the way: no way
		for (let z = 34; z < 40; z++) map.levels[z * 40 + 20] = 1
		expect(walkBetween(map, registry, { x: 5.5, z: 20.5 }, { x: 35.5, z: 20.5 })).toBeUndefined()
		// a ramp through it
		map.ramps[20 * 40 + 20] = 1
		expect(walkBetween(map, registry, { x: 5.5, z: 20.5 }, { x: 35.5, z: 20.5 })!.length).toBeCloseTo(30)
		expect(walkingTime(registry, 'soldier', 30)).toBeGreaterThan(0)
	})
})

describe('a report of a map', () => {
	it('gives the rush between starts, the narrowest place on it, and each start side by side', () => {
		const map = createMap({ width: 64, depth: 32 })
		map.players[0].start = { x: 8, z: 16 }
		map.players[1].start = { x: 56, z: 16 }
		// a wall of deep water with a gap 3 cells wide in the middle
		for (let z = 0; z < 32; z++) if (z < 15 || z > 17) map.water[z * 64 + 32] = 2
		map.objects.push({ ...object('mine', 8, 8), amount: 5000 }, { ...object('mine', 56, 6), amount: 2000 })
		for (let i = 0; i < 6; i++) map.objects.push(object('tree', 4.5 + i, 26.5))
		const report = measureMap(map, registry)
		expect(report.rushes).toEqual([{ from: 1, to: 2, length: expect.any(Number) }])
		expect(report.rushes[0].length!).toBeGreaterThan(47)
		expect(report.narrowest!.width).toBeLessThan(4)
		// at the gap
		expect(Math.abs(report.narrowest!.at.x - 32.5)).toBeLessThanOrEqual(1)
		const [one, two] = report.starts
		expect(one.mine?.amount).toBe(5000)
		expect(two.mine!.distance).toBeGreaterThan(one.mine!.distance)
		expect(one.trees).toBe(6)
		expect(two.trees).toBe(0)
		expect(report.unfair).toEqual([
			'Player 2 has a longer way to their nearest mine than Player 1: 12.8 against 10.8',
			'Player 1 has more gold in their nearest mine than Player 2: 5000 against 2000',
			'Player 1 has more trees near their start than Player 2: 6 against 0'
		])
	})

	it('has what the game measures of its own', () => {
		const game: Rules = {
			...fixtureGame(),
			editor: { measure: (map) => [{ name: 'The road', value: `${map.paths.length} paths` }] }
		}
		const report = measureMap(createMap({ width: 32, depth: 32 }), createRegistry(game))
		expect(report.game).toEqual([{ name: 'The road', value: '0 paths' }])
	})
})
