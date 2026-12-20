/**
 * Moves through a crowd, as the test game's 100 footmen play them (ranks of ten, 1.5 apart): a unit sent through the
 * army gets there rather than give up and stand, and a formation of many stands whole, each in its place, rather than
 * stop short of it (owner's reports). A unit held up tries again (`MovementState.tries`) and gives up only after a
 * while; those of a formation swap places, pass them on and make each other room (`MovementState.formation`, `place`)
 */
import { describe, expect, it } from 'vitest'
import { type Entity, type Rules, type UnitTypeDef, type Vec2, type World, moving } from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'
import { hypot } from '#engine/exactMath'

const footman: UnitTypeDef = {
	id: 'footman',
	name: 'Footman',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 480, attackDamage: 12, attackSpeed: 1.25, attackRange: 0.5, armor: 10, moveSpeed: 4.05 },
	sight: 10,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }]
}
/** One that never fights: enemies of it stand about rather than come at it */
const peasant: UnitTypeDef = { id: 'peasant', name: 'Peasant', kind: 'unit', radius: 0.45, stats: { health: 200, moveSpeed: 4 }, sight: 6 }
const game: Rules = { id: 'crowd', name: 'Crowd', units: [footman, peasant] }

/** The test game's army field: 100 footmen in ranks of ten round the middle of a flat 64-cell field */
async function army(): Promise<{ world: World; units: Entity[] }> {
	const world = await testWorld(game, { size: 64 })
	const units: Entity[] = []
	for (let row = 0; row < 10; row++)
		for (let column = 0; column < 10; column++) units.push(world.spawn('footman', 1, { x: 25.25 + column * 1.5, z: 25.25 + row * 1.5 }))
	world.step()
	return { world, units }
}

const still = (units: Entity[]) => units.every((unit) => unit.get(moving)!.status !== 'moving')
const near = (a: Vec2, b: Vec2) => hypot(a.x - b.x, a.z - b.z)

describe('a unit sent through an army standing about', () => {
	// the army drawn up anew first (as a formation arrived stands, 1.25 apart), then one of it sent out through it. Each
	// of these gave up held up among the others (stalled 3 seconds: failed, stuck), 5 to 15 cells short: 6 of 120 such
	// trips did
	it.each([
		{ formation: 'square', from: 48, to: { x: 23.9, z: 19.96 } },
		{ formation: 'square', from: 34, to: { x: 21.39, z: 36.69 } },
		{ formation: 'square', from: 74, to: { x: 44.78, z: 34.04 } },
		{ formation: 'square', from: 90, to: { x: 35.21, z: 21.88 } },
		{ formation: 'rows', from: 63, to: { x: 24.21, z: 24.35 } },
		{ formation: 'rows', from: 41, to: { x: 40.32, z: 22.13 } }
	])('gets there: drawn up in $formation, the footman at $from', async ({ formation, from, to }) => {
		const { world, units } = await army()
		order(world, units, { type: 'move', point: { x: 32, z: 32 }, formation })
		run(world, 20, () => still(units))
		const walker = units[from]
		world.step()
		order(world, [walker], { type: 'move', point: to })
		run(world, 30, () => world.tick > 2 && walker.get(moving)!.status !== 'moving')
		expect(walker.get(moving)!.status).toBe('arrived')
		expect(near(walker.pos, to)).toBeLessThan(0.5)
		world.dispose()
	})
})

describe('a formation of many', () => {
	/** Seconds until the group has stood still for 3 of them, after which where each stands */
	const settle = (world: World, group: Entity[]) => {
		let calm = 0
		return run(world, 60, () => {
			calm = still(group) ? calm + 1 : 0
			return calm > 3 * world.tickRate
		})
	}

	// circles and squares of rings 1.25 apart: the last to come found the way in shut by those that came first, and
	// stopped short (3 cells off, after 3 seconds), or on another's place: up to 43 of 100 places left empty
	it.each([
		{ count: 100, formation: 'circle', to: { x: 52, z: 32 } },
		{ count: 100, formation: 'square', to: { x: 14, z: 50 } },
		{ count: 50, formation: 'circle', to: { x: 14, z: 50 } },
		{ count: 20, formation: 'square', to: { x: 52, z: 32 } }
	])('stands whole, each in its place: $count in a $formation', async ({ count, formation, to }) => {
		const { world, units } = await army()
		const group = units.slice(0, count)
		order(world, group, { type: 'move', point: to, formation })
		world.step()
		const places = group.map((unit) => ({ ...unit.orders[0]!.init.point! }))
		settle(world, group)
		const empty = places.filter((place) => !group.some((unit) => near(unit.pos, place) < 0.5))
		expect(empty).toEqual([])
		expect(group.filter((unit) => unit.get(moving)!.status === 'failed')).toEqual([])
		world.dispose()
	})

	// the army, as it stands or drawn up in another formation first: every unit at a place of its own (within 0.35,
	// where it would go back to it), each place taken, within 30 seconds
	it.each([
		{ count: 100, formation: 'square', to: { x: 50, z: 46 }, first: undefined },
		{ count: 100, formation: 'square', to: { x: 18, z: 14 }, first: 'circle' },
		{ count: 100, formation: 'circle', to: { x: 46, z: 14 }, first: 'square' },
		{ count: 50, formation: 'circle', to: { x: 50, z: 46 }, first: 'square' },
		{ count: 75, formation: 'square', to: { x: 14, z: 32 }, first: 'circle' }
	])('stands even, a unit at each place: $count in a $formation (first in a $first)', async ({ count, formation, to, first }) => {
		const { world, units } = await army()
		const group = units.slice(0, count)
		if (first) {
			order(world, group, { type: 'move', point: { x: 32, z: 32 }, formation: first })
			settle(world, group)
		}
		order(world, group, { type: 'move', point: to, formation })
		world.step()
		const places = group.map((unit) => ({ ...unit.orders[0]!.init.point! }))
		const seconds = settle(world, group)
		const at = group.map((unit) => places.findIndex((place) => near(unit.pos, place) <= 0.35))
		expect(at.filter((place) => place < 0)).toEqual([])
		expect(new Set(at).size).toBe(count)
		expect(group.filter((unit) => unit.get(moving)!.status === 'failed')).toEqual([])
		expect(seconds).toBeLessThan(30)
		world.dispose()
	})

	/**
	 * A group on a 96-cell field, in ranks of ten or scattered over 36 cells (a seeded draw), sent 22 cells off, a way
	 * the draw gives, as `scratch/sq/measure.test.ts` measured them
	 */
	async function field(count: number, start: 'grid' | 'scattered' | 'after', formation: string, seed: number) {
		const world = await testWorld(game, { size: 96, seed })
		let state = (seed * 7919 + count) >>> 0
		const draw = () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32
		const group: Entity[] = []
		for (let i = 0; i < count; i++)
			group.push(
				world.spawn(
					'footman',
					1,
					start === 'scattered'
						? { x: 30 + draw() * 36, z: 30 + draw() * 36 }
						: { x: 41.25 + (i % 10) * 1.5 + draw() * 0.1, z: 41.25 + Math.floor(i / 10) * 1.5 }
				)
			)
		world.step()
		if (start === 'after') {
			order(world, group, { type: 'move', point: { x: 48, z: 48 }, formation: formation === 'square' ? 'circle' : 'square' })
			settle(world, group)
		}
		const angle = draw() * Math.PI * 2
		return { world, group, to: { x: 48 + Math.cos(angle) * 22, z: 48 + Math.sin(angle) * 22 } }
	}

	// each of these left places empty, a unit 0.5 to 0.9 off any: held up between two at their places nearer it (passed
	// on only 0.5 nearer), or head on with another of the formation on its way, or walked back aside and stopped short
	it.each([
		{ count: 50, start: 'grid', formation: 'circle', seed: 1 },
		{ count: 50, start: 'grid', formation: 'square', seed: 3 },
		{ count: 50, start: 'after', formation: 'circle', seed: 2 },
		{ count: 100, start: 'grid', formation: 'circle', seed: 1 },
		{ count: 150, start: 'grid', formation: 'square', seed: 2 },
		{ count: 150, start: 'scattered', formation: 'square', seed: 1 }
	] as const)('every place taken: $count from $start in a $formation (seed $seed)', async ({ count, start, formation, seed }) => {
		const { world, group, to } = await field(count, start, formation, seed)
		order(world, group, { type: 'move', point: to, formation })
		world.step()
		const places = group.map((unit) => ({ ...unit.orders[0]!.init.point! }))
		const seconds = settle(world, group)
		const at = group.map((unit) => places.findIndex((place) => near(unit.pos, place) <= 0.35))
		expect(at.filter((place) => place < 0)).toEqual([])
		expect(new Set(at).size).toBe(count)
		expect(group.filter((unit) => unit.get(moving)!.status === 'failed')).toEqual([])
		expect(seconds).toBeLessThan(30)
		world.dispose()
	})

	it.each(['circle', 'square'])('goes on the same from a save taken on the way: a %s', async (formation) => {
		const make = async () => {
			const { world, units } = await army()
			order(world, units, { type: 'move', point: { x: 52, z: 32 }, formation })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 600, from: 150, rules: game, every: 60 })
		expect(report.twice).toBeNull()
		expect(report.fromSave).toBeNull()
	})
})

describe('a unit held up', () => {
	/** A peasant in the middle of a ring of others, 1.1 apart: no way out but through them */
	async function penned(owner: number, anchored: boolean) {
		const world = await testWorld(game, { size: 64 })
		const walker = world.spawn('peasant', 1, { x: 32, z: 32 })
		const ring = Array.from({ length: 12 }, (_, i) =>
			world.spawn('peasant', owner, { x: 32 + Math.cos((i / 12) * Math.PI * 2) * 1.8, z: 32 + Math.sin((i / 12) * Math.PI * 2) * 1.8 })
		)
		if (anchored) order(world, ring, { type: 'hold' })
		world.step()
		order(world, [walker], { type: 'move', point: { x: 50, z: 32 } })
		return { world, walker }
	}

	it('by enemies standing about, tries again, and gives up only after a while', async () => {
		const { world, walker } = await penned(2, false)
		// held up 3 seconds (once it stopped edging on), it would have given up by now
		run(world, 10)
		expect(walker.get(moving)!.status).toBe('moving')
		expect(walker.get(moving)!.tries).toBeGreaterThan(0)
		const seconds = run(world, 30, () => walker.get(moving)!.status !== 'moving')
		expect(walker.get(moving)!.status).toBe('failed')
		expect(walker.get(moving)!.stuck).toBe(true)
		expect(10 + seconds).toBeGreaterThan(15)
		world.dispose()
	})

	it('by others holding their ground, gives up at once: trying again is no good', async () => {
		const { world, walker } = await penned(1, true)
		const seconds = run(world, 20, () => world.tick > 2 && walker.get(moving)!.status !== 'moving')
		expect(walker.get(moving)!.status).toBe('failed')
		expect(walker.get(moving)!.tries).toBeUndefined()
		expect(seconds).toBeLessThan(8)
		world.dispose()
	})
})
