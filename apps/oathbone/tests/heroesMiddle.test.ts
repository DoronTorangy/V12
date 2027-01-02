/** The heroes of the middle place, one against one */
import { applyBuff, checkRules, damaged, type Entity, hasBuff, illusion, laneMinion, statsOf, type World } from '@v12-engine/engine'
import { checkDeterminism, order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { middle } from '../src/centuries/heroes/middle'
import { cast, everyAbilityWorks, game, match, meet, THEM, US } from './centuriesMatch'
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

	it('leaves arms that are as strong as they are learnt, and are hers', async () => {
		const { world, us, them } = await match('krakenbride', 'tidesworn')
		meet(world, us, them, 5)
		cast(world, us, 'krakenrise', them)
		run(world, 1.5)
		const arms = all(world, 'rc.krakenarm')
		expect(arms).toHaveLength(5)
		expect(arms[0].maxHealth).toBe(280 + 270)
		expect(arms[0].health).toBe(arms[0].maxHealth)
		run(world, 11)
		expect(all(world, 'rc.krakenarm')).toHaveLength(0)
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

	it('has whoever Malcor’s Eclipse finds run from him and hit softer', async () => {
		const { world, us, them } = await match('duskregent', 'tidesworn')
		meet(world, us, them, 3)
		const from = them.pos.x
		cast(world, us, 'eclipse', them)
		run(world, 1.7)
		expect(them.pos.x).toBeGreaterThan(from + 2)
		expect(hasBuff(them, 'rc.benighted')).toBe(true)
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
		['duskregent', 'skarneth']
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
					order(world, [one], { type: 'cast', ability: id, ...aim }, true)
				}
			return world
		}
		// (from a moment with rockets in the air and images up, and from one with the dead up)
		for (const from of [60, 100]) expect(await checkDeterminism(make, { ticks: 400, from, rules: game })).toEqual({ twice: null, fromSave: null })
	})
})
