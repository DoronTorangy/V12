/** What a match of The Red Centuries is looked back on by: told once it is over, and not before */
import { createWorldFromMap, heroState } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { expect, it } from 'vitest'
import { PLACES } from '../src/centuries/heroes/index'
import { tithefield } from '../src/centuries/maps/tithefield'
import { begin, heroOfPlayer } from '../src/centuries/match'
import { SIDES } from '../src/centuries/numbers'
import { report } from '../src/centuries/report'
import { courseOf, NOTED, scoredBy } from '../src/centuries/score'
import { CORE } from '../src/centuries/units'
import { game, match, meet, THEM, US } from './centuriesMatch'

it('counts the damage done to heroes and all the gold made, what was spent of it too', async () => {
	const { world, us, them } = await match()
	meet(world, us, them, 3)
	const before = them.health
	world.damage(them, 100, us)
	expect(scoredBy(world, US).dealt).toBe(Math.round(before - them.health))
	expect(scoredBy(world, THEM).dealt).toBe(0)
	const purse = world.player(US).resources
	run(world, 1)
	const made = scoredBy(world, US).earned
	purse.gold += 400
	run(world, 1)
	purse.gold -= 300
	run(world, 1)
	expect(scoredBy(world, US).earned).toBeGreaterThanOrEqual(made + 400)
	expect(scoredBy(world, US).earned).toBeLessThan(made + 500)
	world.dispose()
})

it('tells everybody’s match to both sides when a core has fallen, and lets both see it', async () => {
	const { world, us } = await match()
	run(world, NOTED + 2)
	expect(report(world, US).match.over).toBeUndefined()
	const core = [...world.entities.values()].find(({ def, owner }) => def.id === CORE && world.player(owner).team !== world.player(us.owner).team)!
	world.kill(core, us)
	run(world, 0.5)
	expect(world.winner).not.toBeNull()
	for (const seat of [US, THEM]) {
		const { over } = report(world, seat).match
		expect(Object.keys(over!.heroes).map(Number).sort()).toEqual([...world.index.with(heroState)].map(({ owner }) => owner).sort())
		expect(over!.course).toEqual(courseOf(world))
		expect(over!.course.sworn.length).toBeGreaterThan(1)
	}
	expect(new Set(world.reveals.map(({ team }) => team)).size).toBe(2)
	world.dispose()
})

it('draws nobody for a seat whom another of that side has picked', async () => {
	const [first, second] = SIDES.sworn.seats
	// (everybody made for the second seat but one is taken by the others: that one is left)
	const jungle = PLACES.jungle.map(({ unit }) => unit.id)
	const others = SIDES.sworn.seats.filter((seat) => seat !== second)
	const world = await createWorldFromMap({ map: tithefield(), rules: game, seed: 5 })
	begin(world, Object.fromEntries(others.map((seat, i) => [seat, { hero: jungle[i] }])))
	expect(heroOfPlayer(world, first)!.def.id).toBe(jungle[0])
	expect(heroOfPlayer(world, second)!.def.id).toBe(jungle[4])
	world.dispose()
})
