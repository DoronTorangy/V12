/** The items of The Red Centuries: how they are made, and what only each of them does */
import { applyBuff, buy, type Entity, hasBuff, inventorySlots, shieldOf, statsOf, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { items } from '../src/centuries/items'
import { heroOfPlayer } from '../src/centuries/match'
import { SIDES } from '../src/centuries/numbers'
import { SHOP } from '../src/centuries/units'
import { HERO_IDS } from '../src/centuries/heroes/index'
import { TRADES } from '../src/centuries/trades'
import { cast, match, meet, THEM, US } from './centuriesMatch'

/** Buys things at home, whatever they cost */
function give(world: World, hero: Entity, ...ids: string[]): void {
	const side = world.player(hero.owner).team === SIDES.sworn.team ? SIDES.sworn : SIDES.forsworn
	const shop = [...world.entities.values()].find(({ def, owner }) => def.id === SHOP && owner === side.keeper)!
	world.place(hero, { x: shop.pos.x + (side === SIDES.sworn ? 2 : -2), z: shop.pos.z })
	world.step()
	for (const id of ids) {
		world.player(hero.owner).resources.gold = 9000
		expect(buy(world, shop, id, hero.owner, hero), id).toBe(true)
	}
	world.step()
}
const use = (world: World, hero: Entity, item: string, at: object = {}) =>
	order(world, [hero], { type: 'cast', item: hero.get(inventorySlots)!.find((slot) => slot?.item === item)!.id, ...at } as never)
const strike = (world: World, by: Entity, at: Entity, amount = 100) => {
	const before = at.health
	world.damage(at, amount, by, { damageType: 'true', attack: true })
	return before - at.health
}

describe('The items', () => {
	it('are forty, the great ones of exactly two parts each and dearer than both', () => {
		// (Hangman's Boots are two in the shop: what they give is chosen there)
		// (and seven more are the traders' in the jungle)
		expect(items.filter(({ tags }) => !tags?.includes('trader'))).toHaveLength(41)
		const priced = new Map(items.map(({ id, cost }) => [id, cost.gold!]))
		const great = items.filter(({ tier, group }) => tier === 'legendary' && !group)
		expect(great).toHaveLength(22)
		for (const { id, from, cost } of great) {
			expect(from, id).toHaveLength(2)
			expect(cost.gold, id).toBeGreaterThan(from!.reduce((sum, part) => sum + priced.get(part)!, 0))
		}
	})

	it('have the Moth Shroud stop one ability whole, and the next one come through', async () => {
		const { world, us, them } = await match('tidesworn', 'skyquiver')
		give(world, them, 'rc.mothshroud')
		meet(world, us, them, 2.5)
		order(world, [them], { type: 'hold' })
		run(world, 0.5)
		expect(hasBuff(them, 'rc.shroud')).toBe(true)
		const health = them.health
		cast(world, us, 'breaker', them)
		run(world, 0.6, () => !hasBuff(them, 'rc.shroud'))
		expect(hasBuff(them, 'rc.shroud.spent')).toBe(true)
		expect(them.health).toBeGreaterThanOrEqual(health)
		us.abilities.find(({ id }) => id === 'breaker')!.cooldown = 0
		run(world, 0.7)
		const after = them.health
		cast(world, us, 'breaker', them)
		run(world, 0.8)
		expect(them.health).toBeLessThan(after)
		world.dispose()
	})

	it('send a third of what hurts a friend to who tied them', async () => {
		const { world, us, them } = await match()
		const friend = world.spawn('palewing', US, { x: 50, z: 24 })
		applyBuff(world, friend, 'rc.linked', undefined, us)
		const health = us.health
		expect(strike(world, them, friend, 90)).toBeCloseTo(60)
		expect(health - us.health).toBeCloseTo(30)
		world.dispose()
	})

	it('let nobody skip who was just hurt by a hero, and hold who is chained', async () => {
		const { world, us, them } = await match('skyquiver', 'tidesworn')
		give(world, us, 'rc.skipstone')
		meet(world, us, them, 5)
		order(world, [them], { type: 'hold' })
		strike(world, them, us, 10)
		const from = us.pos.x
		use(world, us, 'rc.skipstone', { point: { x: 30, z: 22 } })
		run(world, 0.3)
		expect(Math.abs(us.pos.x - from)).toBeLessThan(2)
		order(world, [us], { type: 'hold' })
		run(world, 3)
		const again = us.pos.x
		use(world, us, 'rc.skipstone', { point: { x: 30, z: 22 } })
		run(world, 0.3)
		expect(Math.abs(us.pos.x - again)).toBeGreaterThan(4)
		applyBuff(world, us, 'rc.chained', undefined, them)
		const held = us.pos.x
		cast(world, us, 'falconstep', them)
		run(world, 0.5)
		expect(Math.abs(us.pos.x - held)).toBeLessThan(3)
		world.dispose()
	})

	it('keep two candles of each player alight, until blind dust puts them out', async () => {
		const { world, us, them } = await match()
		give(world, us, 'rc.watchcandle', 'rc.watchcandle', 'rc.watchcandle')
		give(world, them, 'rc.blinddust')
		const lit = () => [...world.units.values()].filter((one) => one.alive && one.def.id === 'rc.candle')
		meet(world, us, them, 30)
		for (let i = 0; i < 3; i++) {
			use(world, us, 'rc.watchcandle', { point: { x: us.pos.x + i, z: us.pos.z + 2 } })
			run(world, 1.2)
		}
		expect(lit()).toHaveLength(2)
		run(world, 2)
		expect(world.isVisibleTo(lit()[0], SIDES.forsworn.team)).toBe(false)
		world.place(them, { x: us.pos.x + 4, z: 22 })
		use(world, them, 'rc.blinddust')
		run(world, 0.5)
		expect(lit()).toHaveLength(0)
		// with a lantern in the bag they are of the kind that sees farther
		give(world, us, 'rc.drownedlantern', 'rc.watchcandle')
		run(world, 0.6)
		use(world, us, 'rc.watchcandle', { point: { x: us.pos.x + 1, z: us.pos.z + 2 } })
		run(world, 1.2)
		expect([...world.units.values()].filter((one) => one.alive && one.def.id === 'rc.candle.far')).toHaveLength(1)
		world.dispose()
	})

	it('burn whom an ability hits for three seconds, and no longer', async () => {
		const { world, us, them } = await match('krakenbride', 'tidesworn')
		give(world, us, 'rc.pyrelens')
		meet(world, us, them, 6)
		order(world, [them], { type: 'hold' })
		world.damage(them, 50, us, { damageType: 'magic', ability: 'blackwater' })
		expect(hasBuff(them, 'rc.pyre.burn')).toBe(true)
		run(world, 2.5)
		expect(hasBuff(them, 'rc.pyre.burn')).toBe(true)
		// (its own burning is no ability, and lights nothing)
		run(world, 1)
		expect(hasBuff(them, 'rc.pyre.burn')).toBe(false)
		world.dispose()
	})

	it('echo an ability and not an item’s prick, and not again for ten seconds', async () => {
		const { world, us, them } = await match('krakenbride', 'tidesworn')
		give(world, us, 'rc.echoskull')
		meet(world, us, them, 6)
		const spell = (ability: string) => {
			const before = them.health
			world.damage(them, 60, us, { damageType: 'true', ability })
			return before - them.health
		}
		expect(spell('rc.pyre')).toBeCloseTo(60)
		expect(spell('blackwater')).toBeGreaterThan(70)
		expect(spell('blackwater')).toBeCloseTo(60)
		world.dispose()
	})

	it('soak in black water: a third of the magic resist gone, for everybody', async () => {
		const { world, us, them } = await match('krakenbride', 'tidesworn')
		give(world, us, 'rc.blackwaterphial')
		const resist = statsOf(world, them).magicResist
		world.damage(them, 10, us, { damageType: 'magic', ability: 'blackwater' })
		expect(statsOf(world, them).magicResist).toBeCloseTo(resist * 0.67)
		world.dispose()
	})

	it('split a hard blow on through whoever stands behind', async () => {
		const { world, us, them } = await match('skyquiver', 'tidesworn')
		give(world, us, 'rc.kingsplitter')
		meet(world, us, them, 4)
		const behind = world.spawn('palewing', THEM, { x: them.pos.x + 2, z: 22 })
		const beside = world.spawn('palewing', THEM, { x: them.pos.x, z: 26 })
		world.step()
		const before = [behind.health, beside.health]
		world.damage(them, 200, us, { damageType: 'physical', attack: true })
		expect([behind.health, beside.health]).toEqual(before)
		world.damage(them, 200, us, { damageType: 'physical', attack: true, crit: true })
		expect(behind.health).toBeLessThan(before[0] - 20)
		expect(beside.health).toBe(before[1])
		world.dispose()
	})

	it('drive five nails in, and pin with the fifth', async () => {
		const { world, us, them } = await match('skyquiver', 'tidesworn')
		give(world, us, 'rc.siegenail')
		meet(world, us, them, 5)
		order(world, [them], { type: 'hold' })
		const armor = statsOf(world, them).armor
		order(world, [us], { type: 'attack', target: them.id })
		run(world, 10, () => hasBuff(them, 'rc.pinned'))
		expect(hasBuff(them, 'rc.pinned')).toBe(true)
		expect(them.buffs.find(({ id }) => id === 'rc.nailed')!.stacks).toBe(5)
		expect(statsOf(world, them).armor).toBeCloseTo(armor * 0.85, 1)
		world.dispose()
	})

	it('raise a wave where somebody fell', async () => {
		const { world, us, them } = await match('krakenbride', 'tidesworn')
		give(world, us, 'rc.drownedcrown')
		meet(world, us, them, 6)
		const falls = world.spawn('shoalguard', THEM, { x: them.pos.x + 1.5, z: 22 })
		world.step()
		const before = them.health
		world.damage(falls, 9999, us, { damageType: 'true', ability: 'blackwater' })
		run(world, 0.6)
		expect(them.health).toBeLessThan(before - 50)
		world.dispose()
	})

	it('toll when a hero hurts who wears the bell, and then rest', async () => {
		const { world, us, them } = await match('tidesworn', 'skyquiver')
		give(world, us, 'rc.gravebell')
		meet(world, us, them, 3)
		const speed = statsOf(world, them).attackSpeed
		strike(world, them, us, 10)
		expect(statsOf(world, them).attackSpeed).toBeLessThan(speed * 0.85)
		run(world, 2.7)
		strike(world, them, us, 10)
		expect(hasBuff(them, 'rc.tolled')).toBe(false)
		world.dispose()
	})

	it('drag in who is still near as the chain ends, and nobody who got away', async () => {
		for (const [apart, dragged] of [
			[6, true],
			[12, false]
		] as const) {
			const { world, us, them } = await match('tidesworn', 'skyquiver')
			give(world, us, 'rc.chainwinder')
			meet(world, us, them, 6)
			for (const one of [us, them]) order(world, [one], { type: 'hold' })
			run(world, 0.5)
			use(world, us, 'rc.chainwinder', { target: them.id })
			run(world, 1, () => hasBuff(them, 'rc.chained'))
			expect(hasBuff(them, 'rc.chained')).toBe(true)
			world.place(them, { x: us.pos.x + apart, z: 22 })
			for (const one of [us, them]) order(world, [one], { type: 'hold' })
			run(world, 3.6)
			expect(them.pos.x - us.pos.x < 3, `from ${apart}`).toBe(dragged)
			world.dispose()
		}
	})

	it('pull a needle’s thread from the one who is helped to another', async () => {
		const { world, us } = await match('palewing', 'tidesworn')
		give(world, us, 'rc.mercyneedle')
		const [first, second] = [world.spawn('skyquiver', US, { x: 50, z: 24 }), world.spawn('tidesworn', US, { x: 53, z: 24 })]
		world.place(us, { x: 48, z: 22 })
		world.step()
		for (const one of [first, second]) one.health = one.maxHealth / 3
		const before = second.health
		world.heal(first, 100, us)
		world.step()
		expect(second.health - before).toBeGreaterThan(45)
		const again = second.health
		world.heal(first, 100, us)
		world.step()
		expect(second.health - again).toBeLessThan(5)
		// a shield pulls one as well
		run(world, 3.1)
		const third = second.health
		applyBuff(world, first, 'rc.stitched', undefined, us)
		world.step()
		expect(second.health - third).toBeGreaterThan(60)
		world.dispose()
	})

	it('swing who ties themselves to a friend’s side', async () => {
		const { world, us } = await match('glazemother', 'tidesworn')
		give(world, us, 'rc.oathlink')
		const friend = world.spawn('skyquiver', US, { x: 57, z: 22 })
		world.place(us, { x: 50, z: 22 })
		world.step()
		use(world, us, 'rc.oathlink', { target: friend.id })
		run(world, 0.8)
		expect(hasBuff(friend, 'rc.linked')).toBe(true)
		expect(friend.pos.x - us.pos.x).toBeLessThan(2)
		world.dispose()
	})

	it('have the horn’s herd ram once each', async () => {
		const { world, us, them } = await match('tidesworn', 'skyquiver')
		give(world, us, 'rc.herdhorn')
		meet(world, us, them, 1.8)
		order(world, [them], { type: 'hold' })
		use(world, us, 'rc.herdhorn')
		run(world, 0.2)
		expect(hasBuff(us, 'rc.herded') && hasBuff(us, 'rc.ramming')).toBe(true)
		order(world, [us], { type: 'attack', target: them.id })
		run(world, 3, () => hasBuff(them, 'rc.rammed'))
		expect(hasBuff(them, 'rc.rammed')).toBe(true)
		expect(hasBuff(us, 'rc.ramming')).toBe(false)
		world.dispose()
	})

	it('make the dark ready again for who brings a hero down', async () => {
		const { world, us, them } = await match('silkreaver', 'skyquiver')
		give(world, us, 'rc.nightglass')
		meet(world, us, them, 20)
		use(world, us, 'rc.nightglass')
		run(world, 0.3)
		const glass = us.get(inventorySlots)!.find((slot) => slot?.item === 'rc.nightglass')!
		expect(glass.state!.cooldown).toBeGreaterThan(20)
		world.damage(them, 99999, us, { damageType: 'true', attack: true })
		world.step()
		expect(glass.state!.cooldown).toBe(0)
		world.dispose()
	})

	it('have a crow show a hero, and oil bite who is nearly down', async () => {
		const { world, us, them } = await match('skyquiver', 'tidesworn')
		meet(world, us, them, 8)
		applyBuff(world, them, 'rc.crowed', undefined, us)
		world.place(them, { x: 100, z: 22 })
		run(world, 0.5)
		expect(world.isVisibleTo(them, SIDES.sworn.team)).toBe(true)
		applyBuff(world, us, 'rc.whetted', undefined, us)
		expect(strike(world, us, them, 50)).toBeCloseTo(50)
		them.health = them.maxHealth * 0.4
		expect(strike(world, us, them, 50)).toBeCloseTo(60)
		world.dispose()
	})

	it('wear down: saws by what is left, wounds that heal less, a crown that adds to all', async () => {
		const { world, us, them } = await match('skyquiver', 'tidesworn')
		const power = () => statsOf(world, us).abilityPower
		give(world, us, 'rc.cinderrod')
		expect(power()).toBe(25)
		give(world, us, 'rc.drownedcrown')
		expect(power()).toBeCloseTo(112.5)
		them.health = them.maxHealth / 2
		const healed = () => {
			const before = them.health
			world.heal(them, 100)
			return them.health - before
		}
		expect(healed()).toBeCloseTo(100)
		applyBuff(world, them, 'rc.wounded', undefined, us)
		world.step()
		expect(healed()).toBeCloseTo(60)
		world.dispose()
	})

	it('pull a rope tight under a third of health, and stop for bread when a hero strikes', async () => {
		const { world, us, them } = await match()
		give(world, us, 'rc.gallowsrope', 'rc.bloodbread')
		meet(world, us, them, 20)
		us.health = us.maxHealth * 0.5
		use(world, us, 'rc.bloodbread')
		run(world, 0.3)
		expect(hasBuff(us, 'rc.fed')).toBe(true)
		strike(world, them, us, us.maxHealth * 0.25)
		run(world, 0.1)
		expect(hasBuff(us, 'rc.fed')).toBe(false)
		expect(shieldOf(us)).toBeGreaterThan(200)
		world.dispose()
	})

	it('pour no wine before level ten', async () => {
		for (const level of [9, 10]) {
			const { world, us } = await match('tidesworn', 'skyquiver', level)
			give(world, us, 'rc.oathwine')
			use(world, us, 'rc.oathwine')
			run(world, 0.4)
			expect(hasBuff(heroOfPlayer(world, US)!, 'rc.oathwine')).toBe(level >= 10)
			world.dispose()
		}
	})
})

describe('Who a hero is', () => {
	it('is said of every one', () => {
		expect(Object.keys(TRADES).sort()).toEqual([...HERO_IDS].sort())
	})

	it('decides what they make of an item, and keeps what keeps them alive whole', async () => {
		const gains = async (hero: string, ...carried: string[]) => {
			const { world, us } = await match(hero, hero === 'tidesworn' ? 'skyquiver' : 'tidesworn')
			const before = statsOf(world, us)
			give(world, us, ...carried)
			const after = statsOf(world, us)
			world.dispose()
			return Object.fromEntries(
				['attackDamage', 'critChance', 'abilityPower', 'armor', 'health', 'healShieldPower'].map((stat) => [stat, after[stat] - before[stat]])
			)
		}
		const all = ['rc.kingsplitter', 'rc.cinderrod', 'rc.gravebell']
		const [shot, mends, casts, stands] = [
			await gains('skyquiver', ...all),
			await gains('glazemother', ...all),
			await gains('krakenbride', ...all),
			await gains('tidesworn', ...all)
		]
		expect([shot.attackDamage, mends.attackDamage, casts.attackDamage, stands.attackDamage].map(Math.round)).toEqual([50, 25, 25, 35])
		expect([shot.critChance, mends.critChance]).toEqual([expect.closeTo(0.2), expect.closeTo(0.1)])
		expect([shot.abilityPower, mends.abilityPower, casts.abilityPower, stands.abilityPower]).toEqual([25, 25, 25, expect.closeTo(17.5)])
		for (const one of [shot, mends, casts, stands]) expect([one.armor, one.health]).toEqual([expect.closeTo(40), expect.closeTo(350)])
		const team = ['rc.oathlink', 'rc.herdhorn']
		expect([(await gains('glazemother', ...team)).healShieldPower, (await gains('skyquiver', ...team)).healShieldPower]).toEqual([
			expect.closeTo(0.12),
			0
		])
	})

	it('keeps a support with a whole rack of blades well behind a marksman with the same', async () => {
		const second = async (hero: string) => {
			const { world, us, them } = await match(hero, 'tidesworn')
			give(world, us, 'rc.kingsplitter', 'rc.ninefoldstring', 'rc.marrowsaw', 'rc.throatcutter', 'rc.siegenail')
			meet(world, us, them, 1.8)
			order(world, [them], { type: 'hold' })
			order(world, [us], { type: 'attack', target: them.id })
			let dealt = 0
			run(world, 10, () => {
				dealt += them.maxHealth - them.health
				them.health = them.maxHealth
				us.health = us.maxHealth
				return false
			})
			world.dispose()
			return dealt / 10
		}
		const marksman = await second('skyquiver')
		for (const hero of ['glazemother', 'palewing', 'drumcaller']) expect((await second(hero)) / marksman, hero).toBeLessThan(0.45)
	})
})
