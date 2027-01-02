/** How the computers play The Red Centuries (`src/centuries/brain`): whole matches' beginnings on the Tithefield, without a screen */
import { createWorldFromMap, fighting, type World } from '@v12-engine/engine'
import { checkDeterminism, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { lanesOf, laneOfSeat } from '../src/centuries/brain/lanes'
import { SKILL } from '../src/centuries/brain/skill'
import { known } from '../src/centuries/brain/spells'
import { vowDrawn } from '../src/centuries/client/draft'
import { HEROES, PLACES } from '../src/centuries/heroes/index'
import { tithefield } from '../src/centuries/maps/tithefield'
import { begin, heroOfPlayer, SEATS } from '../src/centuries/match'
import { rules } from '../src/centuries/rules'

/** A match of computers, but for a seat left to somebody who does nothing */
async function bots(seed: number, empty = 0): Promise<World> {
	const world = await createWorldFromMap({ map: tithefield(), rules: rules.toRules(), seed })
	begin(world, Object.fromEntries(SEATS.map((seat) => [seat, { vow: vowDrawn((seat - 1) % 5, () => 0) }])))
	for (const seat of SEATS) if (seat !== empty) world.computers.seat(seat)
	return world
}
const sideOfSeat = (seat: number) => (seat < 6 ? 'sworn' : 'forsworn')
const JUNGLERS = [2, 7]

/** Those with a lane of their own who are not on it */
const astray = (world: World, but = 0): number[] =>
	SEATS.filter((seat) => {
		const lane = laneOfSeat(lanesOf(world, sideOfSeat(seat)), seat)
		const hero = heroOfPlayer(world, seat)!
		return seat !== but && lane && hero.alive && lane.measure(hero.pos).off > 9
	})

describe('The computers of The Red Centuries', () => {
	it('stand on their own lanes at 1:30, whoever sits at the player’s seat', async () => {
		for (const empty of [0, 3]) {
			const world = await bots(5, empty)
			run(world, 29)
			// before the first wave too: by their towers
			expect(astray(world, empty)).toEqual([])
			run(world, 61)
			expect(astray(world, empty)).toEqual([])
			world.dispose()
		}
	}, 60_000)

	it('has junglers who hunt and then gank before 6:00, and nobody who stands idle', async () => {
		const world = await bots(4)
		const ganked = new Set<number>()
		const still = new Map<number, { x: number; z: number; since: number }>()
		let longest = 0
		for (let second = 0; second < 360; second++) {
			run(world, 1)
			for (const seat of SEATS) {
				const hero = heroOfPlayer(world, seat)!
				const doing = world.computers.get(seat)?.computer.inspect?.() as { ganks?: string } | undefined
				if (doing?.ganks) ganked.add(seat)
				const was = still.get(seat)
				const busy = !hero.alive || hero.orders.length > 0 || (hero.get(fighting)?.swing ?? 0) > 0
				if (!was || busy || Math.hypot(hero.pos.x - was.x, hero.pos.z - was.z) > 0.2) still.set(seat, { x: hero.pos.x, z: hero.pos.z, since: second })
				else if (second > 75) longest = Math.max(longest, second - was.since)
			}
		}
		expect([...ganked].sort()).toEqual(JUNGLERS)
		expect(longest).toBeLessThan(12)
		world.dispose()
	}, 90_000)

	it('plays a seed the same way twice', async () => {
		const { twice } = await checkDeterminism(() => bots(9), { ticks: 3000, from: 2900, rules: rules.toRules() })
		expect(twice).toBeNull()
	}, 90_000)

	it('knows a use for every ability, and plays better the harder it is', () => {
		const all = HEROES.flatMap(({ unit }) => unit.hero!.learns)
		expect(all.filter((id) => !known.has(id))).toEqual([])
		expect(Object.keys(PLACES)).toHaveLength(5)
		expect(SKILL.easy.reaction).toBeGreaterThan(SKILL.normal.reaction)
		expect(SKILL.normal.reaction).toBeGreaterThan(SKILL.hard.reaction)
	})
})
