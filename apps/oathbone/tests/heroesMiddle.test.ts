/** The heroes of the middle place, one against one */
import { applyBuff, checkRules, damaged, type Entity, hasBuff, illusion, laneMinion, statsOf, type World } from '@v12-engine/engine'
import { checkDeterminism, order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { steered } from '../src/centuries/heroes/fusewick'
import { middle } from '../src/centuries/heroes/middle'
import { cast, draw, everyAbilityWorks, game, match, meet, THEM, US } from './centuriesMatch'
import { SIDES } from '../src/centuries/numbers'

const all = (world: World, type: string) => [...world.units.values()].filter((one) => one.alive && one.def.id === type)
const stacks = (one: Entity, buff: string) => one.buffs.find(({ id }) => id === buff)?.stacks ?? 0
const ready = (one: Entity) => {
	for (const ability of one.abilities) ability.cooldown = 0
	one.mana = one.maxMana
}
/** Somebody who stands there, whoever casts at them, and lifts no hand */
const still = (world: World, one: Entity) => {
	one.health = one.maxHealth
	applyBuff(world, one, 'rc.stunned', 60, one)
}
/** What a cast takes off somebody, blows between aside */
function costs(world: World, caster: Entity, ability: string, target: Entity, seconds = 1.5): number {
	let sum = 0
	const stop = world.events.on(damaged, ({ target: hurt, amount, attack }) => {
		if (hurt === target && !attack) sum += amount
	})
	target.health = target.maxHealth
	cast(world, caster, ability, target)
	run(world, seconds)
	stop()
	return sum
}

describe('The heroes of the middle place', () => {
	// (nobody has fallen where that one stands: it has a test of its own)
	everyAbilityWorks(middle, ['nobodyleft'])

	it('has Black Water hurt most at its far end', async () => {
		const { world, us, them } = await match('krakenbride', 'tidesworn')
		still(world, them)
		meet(world, us, them, 2)
		const near = costs(world, us, 'blackwater', them)
		ready(us)
		meet(world, us, them, 8.5)
		expect(costs(world, us, 'blackwater', them)).toBeGreaterThan(near * 1.25)
		world.dispose()
	})

	it('sends an arm after whoever Vaela has wet three times', async () => {
		const { world, us, them } = await match('krakenbride', 'tidesworn')
		still(world, them)
		meet(world, us, them, 6)
		const marks: number[] = []
		for (let i = 0; i < 3; i++) {
			ready(us)
			cast(world, us, 'blackwater', them)
			let struck = false
			run(world, 1, () => ((struck ||= all(world, 'rc.strikingarm').length > 0), false))
			marks.push(stacks(them, 'rc.wet'))
			expect(struck).toBe(i === 2)
		}
		expect(marks).toEqual([1, 2, 0])
		world.dispose()
	})

	it('has most attacks miss in the ink', async () => {
		const { world, us, them } = await match('krakenbride', 'tidesworn')
		meet(world, us, them, 1.6)
		order(world, [us], { type: 'hold' })
		let [hits, swings] = [0, 0]
		for (let i = 0; i < 20; i++) {
			us.health = us.maxHealth
			applyBuff(world, them, 'rc.inked', 3, us)
			order(world, [them], { type: 'attack', target: us.id })
			const before = us.health
			run(world, 2, () => us.health < before - 20)
			swings++
			if (us.health < before - 20) hits++
		}
		expect(hits).toBeGreaterThan(0)
		expect(hits).toBeLessThan(swings)
		world.dispose()
	})

	it('has the great arm fall along the line Vaela draws, and again, twice, whichever way she turns it', async () => {
		const { world, us, them } = await match('krakenbride', 'tidesworn')
		meet(world, us, them, 7)
		const side = world.spawn('gustcleaver', SIDES.forsworn.keeper, { x: 54.5, z: 27 })
		for (const one of [them, side]) still(world, one)
		us.abilities.forEach((one) => (one.cooldown = 0))
		const slam = (point: { x: number; z: number }, to?: { x: number; z: number }) => {
			if (to) draw(world, us, 'krakenrise', point, to)
			else order(world, [us], { type: 'cast', ability: 'krakenrise', point })
			let thrown = false
			const took = new Map<Entity, number>()
			for (const one of [them, side]) one.health = one.maxHealth
			const stop = world.events.on(damaged, ({ target, amount, ability }) => void (ability === 'krakenrise' && took.set(target, amount)))
			run(world, 1.7, () => ((thrown ||= hasBuff(them, 'rc.thrown')), false))
			stop()
			return { thrown, them: took.get(them) ?? 0, side: took.get(side) ?? 0 }
		}
		// from the root at x 54 toward them: who stands aside of the strip is not hurt
		const first = slam({ x: 54.5, z: 22 }, { x: 60, z: 22 })
		expect(first.thrown).toBe(true)
		expect(first.them).toBeGreaterThan(100)
		expect(first.side).toBe(0)
		expect(all(world, 'rc.greatarm')).toHaveLength(1)
		const root = { ...all(world, 'rc.greatarm')[0].pos }
		// turned a quarter: the other one
		const second = slam({ x: 54.5, z: 40 })
		expect(second.them).toBe(0)
		expect(second.side).toBeGreaterThan(50)
		const third = slam({ x: 70, z: 22 })
		expect(third.them).toBeGreaterThan(100)
		expect(all(world, 'rc.greatarm').map(({ pos }) => pos)).toEqual([root])
		// three, and no more
		expect(us.abilities.find(({ id }) => id === 'krakenrise')!.recast).toBeUndefined()
		run(world, 6)
		expect(all(world, 'rc.greatarm')).toHaveLength(0)
		world.dispose()
	})

	it('has Squib go off at the first it meets, from farther than he sees', async () => {
		const { world, us, them } = await match('fusewick', 'tidesworn')
		still(world, them)
		meet(world, us, them, 17)
		const [first] = [world.spawn('gustcleaver', SIDES.forsworn.keeper, { x: 56, z: 22 })]
		applyBuff(world, first, 'rc.stunned', 60, first)
		expect(costs(world, us, 'squib', them)).toBe(0)
		expect(first.health).toBeLessThan(first.maxHealth)
		world.kill(first)
		ready(us)
		expect(costs(world, us, 'squib', them)).toBeGreaterThan(100)
		world.dispose()
	})

	it('drops a charge with every fourth thing Fusewick does, where it went off', async () => {
		const { world, us, them } = await match('fusewick', 'tidesworn')
		still(world, them)
		// (out of his attacks' reach, which count too)
		meet(world, us, them, 12)
		for (let i = 0; i < 3; i++) {
			ready(us)
			cast(world, us, 'squib', them)
			run(world, 1)
			expect(stacks(us, 'rc.fuse')).toBe(i + 1)
			expect(all(world, 'rc.charge')).toHaveLength(0)
		}
		ready(us)
		cast(world, us, 'squib', them)
		run(world, 1.5, () => all(world, 'rc.charge').length > 0)
		const [charge] = all(world, 'rc.charge')
		expect(Math.abs(charge.pos.x - them.pos.x)).toBeLessThan(1)
		them.health = them.maxHealth
		run(world, 1.2)
		expect(them.maxHealth - them.health).toBeGreaterThan(40)
		// attacks count as well
		expect(stacks(us, 'rc.fuse')).toBe(0)
		meet(world, us, them, 5)
		order(world, [us], { type: 'attack', target: them.id })
		run(world, 9, () => all(world, 'rc.charge').length > 0)
		expect(all(world, 'rc.charge')).toHaveLength(1)
		world.dispose()
	})

	it('has one keg set off the next, each once', async () => {
		const { world, us, them } = await match('fusewick', 'tidesworn')
		still(world, them)
		meet(world, us, them, 6)
		const lost = costs(world, us, 'kegtoss', them, 2)
		expect(all(world, 'rc.keg')).toHaveLength(0)
		const one = 95 / (1 + statsOf(world, them).magicResist / 100)
		expect(lost).toBeGreaterThan(one * 2.5)
		expect(lost).toBeLessThan(one * 3.5)
		world.dispose()
	})

	it('has Rocket Hop hurt those he leaves, not himself', async () => {
		const { world, us, them } = await match('fusewick', 'tidesworn')
		still(world, them)
		meet(world, us, them, 1.5)
		const [from, health, theirs] = [us.pos.x, us.health, them.health]
		order(world, [us], { type: 'cast', ability: 'rockethop', point: { x: from - 6, z: 22 } })
		run(world, 1)
		expect(us.pos.x).toBeLessThan(from - 4)
		expect(us.health).toBeGreaterThanOrEqual(health)
		expect(them.health).toBeLessThan(theirs - 50)
		world.dispose()
	})

	it('has Fusewick steer his rocket round to somebody, and the fireworks go on past them', async () => {
		const { world, us, them } = await match('fusewick', 'tidesworn')
		meet(world, us, them, 12)
		const beyond = world.spawn('gustcleaver', SIDES.forsworn.keeper, { x: them.pos.x, z: 27 })
		for (const one of [them, beyond]) still(world, one)
		const from = { ...us.pos }
		// sent off to the side: he turns it from there
		order(world, [us], { type: 'cast', ability: 'grandfinale', point: { x: us.pos.x, z: 30 } })
		run(world, 0.7)
		expect(steered(world, us)).toBeDefined()
		const hurt: Entity[] = []
		world.events.on(damaged, ({ ability, target }) => void (ability === 'grandfinale' && hurt.push(target)))
		order(world, [us], { type: 'move', point: { x: 40, z: 22 } })
		for (let i = 0; i < 40 && steered(world, us); i++) {
			world.issue({ type: 'steer', player: US, ability: 'grandfinale', point: { ...them.pos } })
			run(world, 0.1)
		}
		// he could not walk meanwhile
		expect(us.pos.x).toBeCloseTo(from.x, 1)
		run(world, 1.2)
		expect(hurt.filter((one) => one === them).length).toBeGreaterThanOrEqual(2)
		expect(hasBuff(us, 'rc.steers')).toBe(false)
		world.dispose()
	})

	it('has the rocket go off when Fusewick presses again, and go out when he is stunned', async () => {
		const { world, us, them } = await match('fusewick', 'tidesworn')
		still(world, them)
		meet(world, us, them, 10)
		const fly = () => {
			ready(us)
			order(world, [us], { type: 'cast', ability: 'grandfinale', point: { ...them.pos } })
			run(world, 1)
			expect(steered(world, us)).toBeDefined()
		}
		fly()
		const before = them.health
		order(world, [us], { type: 'cast', ability: 'grandfinale' })
		run(world, 1.2)
		expect(steered(world, us)).toBeUndefined()
		expect(them.health).toBeLessThan(before - 50)
		fly()
		const then = them.health
		applyBuff(world, us, 'rc.stunned', 0.5, them)
		run(world, 1.5)
		expect(steered(world, us)).toBeUndefined()
		expect(them.health).toBeGreaterThanOrEqual(then)
		world.dispose()
	})

	it('runs lightning from Torrun to his rod with each ability, and from rod to rod by itself', async () => {
		const { world, us, them } = await match('stormshepherd', 'tidesworn')
		meet(world, us, them, 4)
		const aside = world.spawn('gustcleaver', SIDES.forsworn.keeper, { x: 56, z: 25.5 })
		for (const one of [them, aside]) still(world, one)
		const hurt: Entity[] = []
		world.events.on(damaged, ({ ability, target }) => void (ability === 'skybreak' && hurt.push(target)))
		const plant = (x: number, z: number) => order(world, [us], { type: 'cast', ability: 'skybreak', point: { x, z } })
		// beyond them: they stand between him and it
		plant(us.pos.x + 7, 22)
		run(world, 0.6)
		expect(hurt).toEqual([them])
		// any ability of his sends it through them again
		ready(us)
		order(world, [us], { type: 'cast', ability: 'headwind', point: { x: us.pos.x, z: 18 } })
		run(world, 0.6)
		expect(hurt).toEqual([them, them])
		// a second rod: the two strike whoever is between them, he need do nothing. And a third takes the first one's place
		world.place(them, { x: 80, z: 22 })
		hurt.length = 0
		ready(us)
		plant(56, 28)
		run(world, 0.6)
		world.place(aside, { x: (all(world, 'rc.stormrod')[0].pos.x + 56) / 2, z: 25 })
		hurt.length = 0
		run(world, 3)
		expect(hurt.filter((one) => one === aside).length).toBeGreaterThanOrEqual(2)
		ready(us)
		plant(52, 24)
		run(world, 0.6)
		expect(all(world, 'rc.stormrod')).toHaveLength(2)
		world.dispose()
	})

	it('has Forklight go into a rod and on from it, farther than it jumps by itself', async () => {
		const { world, us, them } = await match('stormshepherd', 'tidesworn')
		meet(world, us, them, 5)
		const beyond = world.spawn('gustcleaver', SIDES.forsworn.keeper, { x: them.pos.x + 9, z: 22 })
		for (const one of [them, beyond]) still(world, one)
		const shoot = () => {
			ready(us)
			const before = beyond.health
			cast(world, us, 'forklight', them)
			run(world, 1)
			return before - beyond.health
		}
		expect(shoot()).toBe(0)
		ready(us)
		order(world, [us], { type: 'cast', ability: 'skybreak', point: { x: them.pos.x + 3.3, z: 22 } })
		run(world, 0.6)
		expect(shoot()).toBeGreaterThan(40)
		world.dispose()
	})

	it('has Torrun’s storm stay where it broke until he sends it on', async () => {
		const { world, us, them } = await match('stormshepherd', 'tidesworn')
		still(world, them)
		meet(world, us, them, 12)
		cast(world, us, 'tempest', us)
		run(world, 1)
		const before = them.health
		world.place(us, { x: 40, z: 22 })
		run(world, 1)
		expect(them.health).toBeGreaterThanOrEqual(before)
		const [storm] = all(world, 'rc.stormeye')
		expect(storm.pos.x).toBeCloseTo(50, 0)
		order(world, [us], { type: 'cast', ability: 'tempest', point: { ...them.pos } })
		run(world, 2.5)
		expect(storm.pos.x).toBeCloseTo(them.pos.x, 0)
		expect(them.health).toBeLessThan(before - 40)
		run(world, 5)
		expect(all(world, 'rc.stormeye')).toHaveLength(0)
		expect(world.zones).toHaveLength(0)
		world.dispose()
	})

	it('has Malcor’s images look like him in a fight, and change places with him', async () => {
		const { world, us, them } = await match('duskregent', 'tidesworn')
		still(world, them)
		meet(world, us, them, 14)
		cast(world, us, 'mirrorcourt', us)
		run(world, 0.5)
		const images = all(world, 'rc.mirrorimage')
		expect(images).toHaveLength(2)
		expect(images[0].maxHealth).toBe(us.maxHealth)
		expect(images[0].has(illusion)).toBe(true)
		const [there, here] = [{ ...images[0].pos }, { ...us.pos }]
		order(world, [us], { type: 'cast', ability: 'mirrorcourt', point: there })
		run(world, 0.1)
		expect(Math.abs(us.pos.x - there.x) + Math.abs(us.pos.z - there.z)).toBeLessThan(0.6)
		expect(Math.abs(images[0].pos.x - here.x) + Math.abs(images[0].pos.z - here.z)).toBeLessThan(0.6)
		world.dispose()
	})

	it('marks whoever breaks an image, and nobody when its time is up', async () => {
		const { world, us, them } = await match('duskregent', 'tidesworn')
		meet(world, us, them, 6)
		order(world, [them], { type: 'hold' })
		cast(world, us, 'mirrorcourt', us)
		run(world, 0.5)
		const [first] = all(world, 'rc.mirrorimage')
		world.damage(first, 1e5, them)
		world.step()
		expect(hasBuff(them, 'rc.glassed')).toBe(true)
		run(world, 4.5)
		order(world, [us], { type: 'hold' })
		run(world, 8)
		expect(all(world, 'rc.mirrorimage')).toHaveLength(0)
		expect(hasBuff(them, 'rc.glassed')).toBe(false)
		world.dispose()
	})

	it('has Splinter split at the end of its way, and the images’ hurt nobody', async () => {
		const { world, us, them } = await match('duskregent', 'tidesworn')
		still(world, them)
		meet(world, us, them, 9)
		expect(costs(world, us, 'splinter', them, 1)).toBeGreaterThan(50)
		ready(us)
		cast(world, us, 'mirrorcourt', us)
		run(world, 0.5)
		cast(world, us, 'splinter', them)
		let [most, sent] = [0, 0]
		run(world, 1, () => {
			most = Math.max(most, world.missiles.length)
			sent = Math.max(sent, world.missiles.filter(({ effect }) => effect.effects?.length).length)
			return false
		})
		expect([most, sent]).toEqual([9, 3])
		world.dispose()
	})

	it('has a hero in Malcor’s thrall strike at a friend, and a minion fight for him and go home', async () => {
		const { world, us, them } = await match('duskregent', 'tidesworn')
		meet(world, us, them, 6)
		const friend = world.spawn('gustcleaver', SIDES.forsworn.keeper, { x: them.pos.x + 1.2, z: 22 })
		friend.set(laneMinion, { lane: world.map.paths[0].name, from: 1 })
		order(world, [them], { type: 'hold' })
		world.step()
		cast(world, us, 'enthrall', them)
		run(world, 2)
		expect(friend.health).toBeLessThan(friend.maxHealth)
		friend.health = friend.maxHealth
		world.place(them, { x: 90, z: 22 })
		// (wherever they pushed him to: in reach of no tower)
		world.place(friend, { x: 56, z: 22 })
		ready(us)
		cast(world, us, 'enthrall', friend)
		run(world, 1, () => friend.owner === US)
		expect(friend.owner).toBe(US)
		expect(friend.has(laneMinion)).toBe(false)
		run(world, 21, () => friend.owner !== US)
		run(world, 0.5)
		expect(friend.owner).toBe(SIDES.forsworn.keeper)
		expect(friend.has(laneMinion)).toBe(true)
		expect(friend.orders[0]?.type).toBe('attackPath')
		world.dispose()
	})

	it('closes Malcor’s two moons on a place: who is touched is slowed, who is where they meet flees, and the ends are open', async () => {
		/** What became of somebody who stood so far ahead of the middle and to its side */
		const stood = async (ahead: number, side: number) => {
			const { world, us, them } = await match('duskregent', 'tidesworn')
			meet(world, us, them, 6)
			still(world, them)
			const at = { ...them.pos }
			world.place(them, { x: at.x + ahead, z: at.z + side })
			const before = them.health
			order(world, [us], { type: 'cast', ability: 'eclipse', point: at })
			const first = { slowed: 0 }
			for (let t = 0; t < 2; t += 0.05) {
				run(world, 0.05)
				if (!first.slowed && hasBuff(them, 'rc.slowed')) first.slowed = t
			}
			const found = { lost: before - them.health, slowed: first.slowed, dark: hasBuff(them, 'rc.benighted') }
			run(world, 1.5)
			expect(all(world, 'rc.eclipse')).toHaveLength(0)
			world.dispose()
			return found
		}
		const [middle, left, right, end, off] = [await stood(0, 0), await stood(0, -4), await stood(0, 4), await stood(4.6, 0), await stood(0, 8)]
		expect(middle.dark).toBe(true)
		// the sides are found first, and by one moon alone
		for (const one of [left, right]) {
			expect(one.dark).toBe(false)
			expect(one.lost).toBeGreaterThan(50)
			expect(one.lost).toBeLessThan(middle.lost)
			expect(one.slowed).toBeLessThan(middle.slowed)
		}
		for (const one of [end, off]) expect(one).toEqual({ lost: expect.closeTo(0, -1), slowed: 0, dark: false })
	})

	it('has whoever stands where the moons meet run from Malcor', async () => {
		const { world, us, them } = await match('duskregent', 'tidesworn')
		meet(world, us, them, 3)
		order(world, [them], { type: 'hold' })
		cast(world, us, 'eclipse', them)
		run(world, 1.8)
		const from = them.pos.x
		expect(hasBuff(them, 'rc.terrified')).toBe(true)
		run(world, 1)
		expect(them.pos.x).toBeGreaterThan(from + 1)
		world.dispose()
	})

	it('leaves Skarneth’s gate open at both ends, for him and for anybody', async () => {
		const { world, us, them } = await match('skarneth', 'tidesworn')
		meet(world, us, them, 12)
		order(world, [them], { type: 'hold' })
		const from = { ...us.pos }
		order(world, [us], { type: 'cast', ability: 'opengate', point: { x: from.x + 5, z: 22 } })
		run(world, 0.5)
		const to = { ...us.pos }
		expect(all(world, 'rc.opengate')).toHaveLength(2)
		// where he came out he stays: nobody is taken who has not walked in
		run(world, 0.5)
		expect(us.pos.x).toBeCloseTo(to.x, 0)
		// out of it, in again, and he is where he was; and there he stays
		order(world, [us], { type: 'move', point: { x: to.x, z: to.z + 2 } })
		run(world, 0.7)
		order(world, [us], { type: 'move', point: to })
		run(world, 0.7)
		expect(us.pos.x).toBeCloseTo(from.x, 0)
		// an enemy after him too
		world.place(them, { x: to.x, z: to.z - 2 })
		order(world, [them], { type: 'move', point: to })
		run(world, 0.7)
		expect(them.pos.x).toBeLessThan(from.x + 1.5)
		// and then it is shut
		run(world, 2)
		expect(all(world, 'rc.opengate')).toHaveLength(0)
		world.dispose()
	})

	it('heals Skarneth with the third ability, one cast counting once', async () => {
		const { world, us, them } = await match('skarneth', 'tidesworn')
		still(world, them)
		meet(world, us, them, 4)
		us.health = 300
		cast(world, us, 'coldclause', them)
		run(world, 2.5)
		expect(stacks(them, 'rc.owes')).toBe(1)
		cast(world, us, 'fairbargain', them)
		run(world, 0.5)
		expect(stacks(them, 'rc.owes')).toBe(2)
		const [mine, theirs] = [us.health, them.health]
		expect(mine).toBeLessThan(400)
		cast(world, us, 'opengate', them)
		run(world, 0.4)
		expect(theirs - them.health).toBeGreaterThan(80)
		expect(us.health - mine).toBeGreaterThan((theirs - them.health) * 0.9)
		expect(stacks(them, 'rc.owes')).toBe(0)
		world.dispose()
	})

	it('has pale fire stay, for who walks into it later', async () => {
		const { world, us, them } = await match('skarneth', 'tidesworn')
		meet(world, us, them, 4)
		world.place(them, { x: 58, z: 26 })
		order(world, [them], { type: 'hold' })
		let burnt = 0
		world.events.on(damaged, ({ ability, amount }) => {
			if (ability === 'coldclause') burnt += amount
		})
		order(world, [us], { type: 'cast', ability: 'coldclause', point: { x: 60, z: 22 } })
		run(world, 1)
		expect(burnt).toBe(0)
		world.place(them, { x: 58, z: 22 })
		run(world, 0.3)
		expect(burnt).toBeGreaterThan(50)
		expect(hasBuff(them, 'rc.slowed')).toBe(true)
		world.dispose()
	})

	it('gives half of what a debtor does back to them, between two bargains too', async () => {
		const { world, us, them } = await match('skarneth', 'skarneth')
		meet(world, us, them, 5)
		for (const one of [us, them]) order(world, [one], { type: 'hold' })
		applyBuff(world, them, 'rc.bargained', undefined, us)
		applyBuff(world, us, 'rc.bargained', undefined, them)
		const [mine, theirs] = [us.health, them.health]
		world.damage(us, 200, them, { damageType: 'true' })
		expect(mine - us.health).toBeCloseTo(200)
		expect(theirs - them.health).toBeCloseTo(100)
		world.dispose()
	})

	it('leaves nobody behind: the dead near get up for Skarneth, a hero who fell there first', async () => {
		const { world, us, them } = await match('skarneth', 'skyquiver')
		meet(world, us, them, 6)
		// nobody lies here yet
		cast(world, us, 'nobodyleft', us)
		run(world, 1)
		expect(us.abilities.find(({ id }) => id === 'nobodyleft')!.cooldown).toBe(0)
		for (let i = 0; i < 8; i++) world.kill(world.spawn('gustcleaver', SIDES.forsworn.keeper, { x: 54 + i, z: 24 }), us)
		const power = statsOf(world, them).attackDamage
		world.kill(them, us)
		run(world, 0.2)
		cast(world, us, 'nobodyleft', us)
		run(world, 1)
		const [husk] = all(world, 'rc.farhusk')
		expect(husk.likeness).toEqual({ type: 'skyquiver', owner: US })
		expect(statsOf(world, husk).attackDamage).toBeCloseTo(power)
		const risen = all(world, 'rc.risen')
		expect(risen).toHaveLength(5)
		expect(risen[0].health).toBe(380 + 280)
		expect(risen[0].likeness?.type).toBe('gustcleaver')
		run(world, 10)
		expect(all(world, 'rc.farhusk')).toHaveLength(0)
		expect(all(world, 'rc.risen').length).toBeGreaterThan(0)
		expect(them.owner).toBe(THEM)
		world.dispose()
	})

	it('has rules that hold together', () => {
		const parts = middle.flatMap(({ unit, abilities, buffs, units = [] }) => [unit, ...abilities, ...buffs, ...units].map(({ id }) => id))
		const said = checkRules(game).map(({ message }) => message)
		expect(
			said.filter((message) => parts.some((id) => message.includes(`.${id} `) || message.includes(`.${id}.`) || message.includes(`"${id}"`)))
		).toEqual([])
	})

	it.each([
		['krakenbride', 'fusewick'],
		['duskregent', 'skarneth'],
		['stormshepherd', 'krakenbride']
	])('plays %s against %s the same twice, and from a save', async (ours, theirs) => {
		const make = async () => {
			const { world, us, them } = await match(ours, theirs)
			meet(world, us, them, 5)
			for (let i = 0; i < 4; i++) world.kill(world.spawn('gustcleaver', SIDES.forsworn.keeper, { x: 54 + i, z: 24 }), us)
			for (const [one, other] of [
				[us, them],
				[them, us]
			])
				for (const id of one.def.hero!.learns) {
					const def = world.registry.ability(id)
					const aim = def.target === 'none' ? {} : def.target === 'unit' ? { target: other.id } : { point: { x: other.pos.x, z: other.pos.z } }
					if (def.target === 'vector') draw(world, one, id, { ...other.pos }, { x: other.pos.x, z: other.pos.z + 3 }, true)
					else order(world, [one], { type: 'cast', ability: id, ...aim }, true)
				}
			return world
		}
		// (from a moment with rockets in the air and images up, and from one with the dead up)
		for (const from of [60, 100]) expect(await checkDeterminism(make, { ticks: 400, from, rules: game })).toEqual({ twice: null, fromSave: null })
	})
})
