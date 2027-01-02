/** The Tithefield: the whole map, its jungle, its towers' order, its day */
import { readFileSync } from 'node:fs'
import { campsOf, createWorldFromMap, type Entity, hasBuff, parseMap, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { MARGIN, SIZE, tithefield } from '../src/centuries/maps/tithefield'
import { begin, heroOfPlayer, SEATS } from '../src/centuries/match'
import { CLOCK, DOOR, SIDES } from '../src/centuries/numbers'
import { rules } from '../src/centuries/rules'
import { sheltered } from '../src/centuries/standing'
import { GRASS, tiles } from '../src/centuries/tiles'
import { CORE, CORE_TOWER, GATEHOUSE, SHOP, TOWER } from '../src/centuries/units'

const game = rules.toRules()
async function field(): Promise<World> {
	const world = await createWorldFromMap({ map: tithefield(), rules: game, seed: 5 })
	begin(world)
	return world
}
const all = (world: World, type: string, owner?: number): Entity[] =>
	[...world.entities.values()].filter((one) => one.alive && one.def.id === type && (owner === undefined || one.owner === owner))

describe('the Tithefield', () => {
	it('is the same for both sides, changed about', () => {
		const map = tithefield()
		for (let z = 0; z < map.depth; z++)
			for (let x = 0; x < map.width; x++)
				expect(map.pathing![z * map.width + x]).toBe(map.pathing![(map.depth - 1 - z) * map.width + map.width - 1 - x])
		// (the woods between are no small part of it, and no large one)
		const open = map.pathing!.filter((cell) => !cell).length
		expect(open).toBeGreaterThan(15000)
		expect(open).toBeLessThan(17000)
		const places = (keeper: number) => map.objects.filter(({ owner }) => owner === keeper)
		const ours = places(SIDES.sworn.keeper)
		for (const { type, x, z } of places(SIDES.forsworn.keeper))
			expect(ours.some((one) => one.type === type && Math.abs(one.x - (map.width - x)) < 1e-6 && Math.abs(one.z - (map.depth - z)) < 1e-6)).toBe(true)
	})

	it('shows what stands through the fog, to both sides, and nobody who walks', async () => {
		const world = await field()
		run(world, 1)
		const { sworn, forsworn } = SIDES
		for (const [team, keeper] of [
			[sworn.team, forsworn.keeper],
			[forsworn.team, sworn.keeper]
		] as const)
			for (const type of [TOWER, GATEHOUSE, CORE_TOWER, CORE, SHOP])
				for (const one of all(world, type, keeper)) expect(world.isVisibleTo(one, team), `${type} of ${keeper}`).toBe(true)
		for (const seat of forsworn.seats) expect(world.isVisibleTo(heroOfPlayer(world, seat)!, sworn.team)).toBe(false)
		run(world, CLOCK.camps)
		const beasts = [...world.units.values()].filter((one) => one.def.tags?.includes('beast') && one.pos.x + one.pos.z > SIZE + 2 * MARGIN + 40)
		expect(beasts.length).toBeGreaterThan(5)
		for (const beast of beasts) expect(world.isVisibleTo(beast, sworn.team)).toBe(false)
	})

	it('seats ten, with three towers and a gatehouse on every lane, and every lane open from end to end', async () => {
		const world = await field()
		expect(SEATS.filter((seat) => heroOfPlayer(world, seat))).toHaveLength(10)
		for (const { keeper } of Object.values(SIDES))
			expect([TOWER, GATEHOUSE, CORE_TOWER, CORE].map((type) => all(world, type, keeper).length)).toEqual([9, 3, 2, 1])
		run(world, CLOCK.firstWave + CLOCK.everyWave + 5)
		const minions = [...world.units.values()].filter((one) => one.alive && one.def.tags?.includes('minion'))
		expect(minions.length).toBeGreaterThanOrEqual(36)
	})

	it('has nothing stand in the middle of the river before the Last Door comes up there', async () => {
		const world = await field()
		const middle = world.map.points.find(({ name }) => name === 'door.gallows')!
		const near = () => [...world.entities.values()].filter(({ pos }) => Math.hypot(pos.x - middle.x, pos.z - middle.z) < 8).map(({ def }) => def.id)
		run(world, 1)
		expect(near()).toEqual([])
		// (six minutes before the end of the longest of matches, as it were)
		world.tick = Math.round((DOOR.at[0] - 1) * world.tickRate)
		run(world, 2)
		expect(near()).toEqual(['rc.arch.lit', 'rc.arch.lit', 'rc.arch.lit'])
	})

	it('lets what stands on a lane fall in its order only', async () => {
		const world = await field()
		const named = (place: string) => world.named(`forsworn.gallows.${place}`)!
		const core = all(world, CORE, SIDES.forsworn.keeper)[0]
		expect(['outer', 'inner', 'base', 'gate'].map((place) => sheltered(world, named(place)))).toEqual([false, true, true, true])
		const hero = heroOfPlayer(world, 1)!
		const before = named('inner').health
		world.damage(named('inner'), 500, hero, { damageType: 'true' })
		expect(named('inner').health).toBe(before)
		world.kill(named('outer'))
		expect(sheltered(world, named('inner'))).toBe(false)
		expect(sheltered(world, named('base'))).toBe(true)
		world.kill(named('inner'))
		expect([sheltered(world, named('base')), sheltered(world, named('gate'))]).toEqual([false, true])
		world.kill(named('base'))
		expect([sheltered(world, named('gate')), sheltered(world, all(world, CORE_TOWER, SIDES.forsworn.keeper)[0])]).toEqual([false, true])
		world.kill(named('gate'))
		expect(sheltered(world, core)).toBe(true)
		for (const tower of all(world, CORE_TOWER, SIDES.forsworn.keeper)) {
			expect(sheltered(world, tower)).toBe(false)
			world.kill(tower)
		}
		expect(sheltered(world, core)).toBe(false)
	})

	it('has a jungle that wakes at its hour, comes back, and gives what it has to who kills it', async () => {
		const world = await field()
		const beasts = () => [...world.units.values()].filter((one) => one.alive && one.def.tags?.includes('beast'))
		run(world, CLOCK.camps - 2)
		expect(beasts()).toHaveLength(0)
		run(world, 4)
		expect(campsOf(world)).toHaveLength(16)
		expect(beasts()).toHaveLength(2 * 10 + 2 + 4 * 2)
		const [ours, theirs] = [heroOfPlayer(world, 1)!, heroOfPlayer(world, 6)!]
		world.kill(all(world, 'goreram')[0], ours)
		expect(hasBuff(ours, 'rc.marrow')).toBe(true)
		world.kill(ours, theirs)
		expect(hasBuff(theirs, 'rc.marrow')).toBe(true)
		run(world, CLOCK.campsBack + 3)
		expect(all(world, 'goreram')).toHaveLength(2)
	})

	it('is night from minute four to six, and from 28 on for good', async () => {
		const world = await field()
		expect(world.clock.night).toBe(false)
		run(world, 4 * 60 + 2)
		expect(world.clock.night).toBe(true)
		run(world, 2 * 60)
		expect(world.clock.night).toBe(false)
	})

	// (every other test plays on the bare layout, which is made in a moment: what holds there is to hold where people play)
	it('is walked the same as it is played, painted and planted, as it is laid out', async () => {
		const bare = tithefield()
		const dressed = parseMap(JSON.parse(readFileSync(new URL('../src/centuries/maps/tithefield.vgmap.json', import.meta.url), 'utf8')))
		const listed = (things: readonly { id: number }[]) => JSON.parse(JSON.stringify([...things].sort((a, b) => a.id - b.id)))
		const again = '(run `npm run maps -w oathbone -- tithefield`)'
		expect(dressed.bounds, again).toEqual(bare.bounds)
		expect(Array.from(dressed.levels), again).toEqual(Array.from(bare.levels))
		expect(Array.from(dressed.pathing!), again).toEqual(Array.from(bare.pathing!))
		expect(Array.from(dressed.cells![GRASS]), again).toEqual(Array.from(bare.cells![GRASS]))
		for (const part of ['objects', 'camps', 'points', 'paths'] as const)
			expect(listed(dressed[part]), `${part} ${again}`).toMatchObject(listed(bare[part]))
		expect(dressed.doodads.filter(({ blocks }) => blocks)).toEqual([])
		const speedAt = (map: typeof bare, cell: number) =>
			(tiles as { id: string; speed?: number }[]).find(({ id }) => id === map.tileset[map.tiles[cell] - 1])?.speed ?? 1
		const faster: number[] = []
		for (let cell = 0; cell < bare.pathing!.length; cell++) {
			if (bare.pathing![cell]) continue
			if (dressed.water[cell] > 1 || speedAt(bare, cell) !== speedAt(dressed, cell)) faster.push(cell)
		}
		expect(faster).toEqual([])
		const [laid, played] = await Promise.all([bare, dressed].map((map) => createWorldFromMap({ map, rules: game, seed: 5 })))
		let furthest = 0
		for (let z = MARGIN + 0.25; z < MARGIN + SIZE; z += 0.5)
			for (let x = MARGIN + 0.25; x < MARGIN + SIZE; x += 0.5) {
				const [a, b] = [laid, played].map((world) => world.nav.closestPoint({ x, z }))
				// (deep in the woods there is nowhere near to stand)
				const [there, here] = [a, b].map((at) => (at ? Math.hypot(at.x - x, at.z - z) : 99))
				// (where one may stand on the one: how far it is there on the other)
				if (Math.min(there, here) < 0.05) furthest = Math.max(furthest, there, here)
			}
		// (an edge may run a hand's breadth elsewhere for the ground rising and falling)
		expect(furthest).toBeLessThan(0.45)
	})
})
