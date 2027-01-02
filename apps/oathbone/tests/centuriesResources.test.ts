/** What the heroes of The Red Centuries pay with (`src/centuries/resources.ts`): energy, what fighting builds up, shells, nothing; and that nobody buys mana who has none */
import {
	castStarted,
	changePool,
	createItem,
	createWorldFromMap,
	damaged,
	type Entity,
	giveItem,
	hasBuff,
	notReady,
	poolOf,
	reviveHero,
	type World
} from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { waysOf } from '../src/centuries/brain'
import { numbersOf, partOf } from '../src/centuries/client/kit'
import { barrelsOf } from '../src/centuries/heroes/cobb'
import { HEROES, PLACES } from '../src/centuries/heroes/index'
import { items } from '../src/centuries/items'
import { begin, heroOfPlayer } from '../src/centuries/match'
import { BUILT, partLeft, resourceOf } from '../src/centuries/resources'
import { rules } from '../src/centuries/rules'
import { laneMap } from '../src/centuries/maps/lane'
import { cast, match, meet, THEM, US } from './centuriesMatch'

const schemeOf = (id: string) => resourceOf(partOf(id).unit).scheme
const SCHEMES = {
	aldrec: 'none',
	veildancer: 'energy',
	silkreaver: 'energy',
	cinderhart: 'built',
	reefpiker: 'built',
	slagbarrel: 'shells'
} as const
const ready = (world: World, hero: Entity, ability: string) => notReady(world, hero, world.registry.ability(ability)) === undefined
const calm = (us: Entity) => us.abilities.forEach((state) => (state.cooldown = 0))

describe('the roster', () => {
	it('has every hero a passive, and six who have something else than mana, in four ways', () => {
		for (const { unit, abilities } of HEROES) expect(abilities.find(({ id }) => id === unit.hero!.innate)?.target, unit.id).toBe('passive')
		const others = HEROES.filter(({ unit }) => schemeOf(unit.id) !== 'mana').map(({ unit }) => [unit.id, schemeOf(unit.id)])
		expect(Object.fromEntries(others)).toEqual(SCHEMES)
		expect(Object.keys(PLACES)).toHaveLength(5)
	})
	it('has no hero whose abilities cost what they have not', () => {
		for (const { unit, abilities } of HEROES)
			for (const { id, manaCost, cost = {} } of abilities) {
				if (schemeOf(unit.id) !== 'mana')
					expect(
						[manaCost ?? 0].flat().every((much) => !much),
						`${unit.id} ${id}`
					).toBe(true)
				for (const pool of Object.keys(cost)) expect(Object.keys(unit.pools ?? {}), `${unit.id} ${id}`).toContain(pool)
			}
	})
	it('says it where the heroes are told of, and no mana among the numbers of who has none', () => {
		for (const id of Object.keys(SCHEMES)) expect(numbersOf(partOf(id), 5).some(({ id }) => id.startsWith('mana'))).toBe(false)
		expect(numbersOf(partOf('skyquiver'), 5).some(({ id }) => id === 'mana')).toBe(true)
	})
})

describe('mana, to who has none', () => {
	it('is in nothing the computers and the shop would have them buy', () => {
		for (const id of Object.keys(SCHEMES))
			for (const way of waysOf.get(id)!)
				for (const item of way) expect(items.find((one) => one.id === item)?.bonus?.stats?.mana, `${id} ${item}`).toBeUndefined()
	})
	it('comes from no item, and to who has it from the same one', async () => {
		const { world, us, them } = await match('veildancer', 'skyquiver')
		const before = them.maxMana
		for (const hero of [us, them]) giveItem(world, hero, createItem(world, 'rc.blackwaterphial'))
		run(world, 0.2)
		expect(us.maxMana).toBe(0)
		expect(them.maxMana).toBe(before + 300)
		world.dispose()
	})
})

describe('energy', () => {
	it.each([
		['veildancer', 'moontails', 60],
		['silkreaver', 'drawnblades', 50]
	])('is spent by %s, is back by ten a second up to 200, and without enough of it nothing is cast', async (hero, ability, much) => {
		const { world, us, them } = await match(hero, 'tidesworn')
		meet(world, us, them, 3)
		order(world, [them], { type: 'hold' })
		expect(poolOf(us, 'energy')).toBe(200)
		cast(world, us, ability, them)
		run(world, 3, () => poolOf(us, 'energy') < 199)
		expect(poolOf(us, 'energy')).toBeCloseTo(200 - much, -1)
		const left = poolOf(us, 'energy')
		order(world, [us], { type: 'hold' })
		run(world, 2)
		expect(poolOf(us, 'energy')).toBeCloseTo(left + 20, 0)
		changePool(world, us, 'energy', -200)
		calm(us)
		expect(ready(world, us, ability)).toBe(false)
		changePool(world, us, 'energy', much)
		expect(ready(world, us, ability)).toBe(true)
		run(world, 25)
		expect(poolOf(us, 'energy')).toBe(200)
		world.dispose()
	})
})

describe('what fighting builds up', () => {
	it.each([
		['cinderhart', 'heat', 'rc.whitehot', 'burntquills'],
		['reefpiker', 'grit', 'rc.gritted', 'longthrust']
	])('grows for %s with blows given and taken, makes one ability harder, and is gone out of fights', async (hero, pool, buff, ability) => {
		const { world, us, them } = await match(hero, 'tidesworn')
		them.health = them.maxHealth
		expect(poolOf(us, pool)).toBe(0)
		world.damage(them, 10, us, { attack: true, damageType: 'true' })
		expect(poolOf(us, pool)).toBe(BUILT.blow)
		world.damage(us, 10, them, { attack: true, damageType: 'true' })
		expect(poolOf(us, pool)).toBe(BUILT.blow + BUILT.hurt.hero)
		// an ability is no blow
		world.damage(them, 10, us, { ability, damageType: 'true' })
		expect(poolOf(us, pool)).toBe(BUILT.blow + BUILT.hurt.hero)

		/** What the ability does, with so much built up */
		const does = async (much: number) => {
			const one = await match(hero, 'tidesworn')
			meet(one.world, one.us, one.them, 2.5)
			for (const each of [one.us, one.them]) order(one.world, [each], { type: 'hold' })
			changePool(one.world, one.us, pool, much)
			expect(hasBuff(one.us, buff)).toBe(much >= BUILT.spends)
			let hurt = 0
			one.world.events.on(damaged, ({ source, ability: by, amount }) => void (source === one.us && by === ability && (hurt += amount)))
			cast(one.world, one.us, ability, one.them)
			run(one.world, 1.2)
			const left = poolOf(one.us, pool)
			one.world.dispose()
			return { hurt, left }
		}
		const [plain, more] = [await does(0), await does(60)]
		expect(plain.hurt).toBeGreaterThan(0)
		expect(more.hurt / plain.hurt).toBeCloseTo(BUILT.harder, 1)
		expect(more.left).toBeLessThan(60)

		changePool(world, us, pool, 100)
		world.place(us, { x: 20, z: 22 })
		world.place(them, { x: 90, z: 22 })
		run(world, BUILT.idle - 1)
		expect(poolOf(us, pool)).toBe(100)
		run(world, 16)
		expect(poolOf(us, pool)).toBe(0)
		expect(hasBuff(us, buff)).toBe(false)
		world.dispose()
	})
	it('is gone for who fell', async () => {
		const { world, us } = await match('cinderhart', 'tidesworn')
		changePool(world, us, 'heat', 80)
		world.kill(us)
		run(world, 1)
		reviveHero(world, us, { x: 30, z: 22 })
		expect(poolOf(us, 'heat')).toBe(0)
		expect(hasBuff(us, 'rc.whitehot')).toBe(false)
		world.dispose()
	})
})

describe('nothing, and shells', () => {
	it('lets Aldrec cast as soon as he has waited', async () => {
		const { world, us } = await match('aldrec', 'tidesworn')
		expect([us.maxMana, partLeft(us)]).toEqual([0, undefined])
		for (const id of us.def.hero!.learns) expect(ready(world, us, id), id).toBe(true)
		world.dispose()
	})
	it('has Cobb fire both only with something in them', async () => {
		const { world, us, them } = await match('slagbarrel', 'tidesworn')
		meet(world, us, them, 3)
		run(world, 1)
		for (const each of [us, them]) order(world, [each], { type: 'hold' })
		expect(barrelsOf(us)).toBeGreaterThan(0)
		cast(world, us, 'bothatonce', them)
		run(world, 1, () => hasBuff(us, 'rc.loading'))
		expect(hasBuff(us, 'rc.loading')).toBe(true)
		calm(us)
		expect(ready(world, us, 'bothatonce')).toBe(false)
		expect(ready(world, us, 'loadontherun')).toBe(true)
		cast(world, us, 'loadontherun', them)
		run(world, 0.2)
		calm(us)
		expect(ready(world, us, 'bothatonce')).toBe(true)
		world.dispose()
	})
})

describe('the computers', () => {
	it.each(Object.keys(SCHEMES))(
		'cast with %s',
		async (hero) => {
			const world = await createWorldFromMap({ map: laneMap(), rules: rules.toRules(), seed: 3 })
			begin(world, { [US]: { hero }, [THEM]: { hero: 'tidesworn' } })
			for (const seat of [US, THEM]) world.computers.seat(seat)
			const used = new Set<string>()
			world.events.on(
				castStarted,
				({ caster, ability }) => void (caster.def.id === hero && caster.def.hero!.learns.includes(ability.id) && used.add(ability.id))
			)
			run(world, 240)
			expect(used.size).toBeGreaterThan(0)
			expect(heroOfPlayer(world, US)!.maxMana).toBe(0)
			world.dispose()
		},
		60_000
	)
})
