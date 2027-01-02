/** The items of The Red Centuries: how they are made, and what only each of them does */
import { applyBuff, buy, type Entity, hasBuff, inventorySlots, shieldOf, statsOf, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { items } from '../src/centuries/items'
import { heroOfPlayer } from '../src/centuries/match'
import { SIDES } from '../src/centuries/numbers'
import { SHOP } from '../src/centuries/units'
import { cast, match, meet, US } from './centuriesMatch'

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
