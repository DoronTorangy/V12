/** The heroes of Book I and their abilities, tested with no page: each ability cast in a small world and what it did */
import { type Entity, hasBuff, heroOf, learn, setHeroLevel, statsOf, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { lightHearth } from '../src/game/systems/hearth'
import { ledgerNamed, tideAsked, treated } from '../src/game/units/heroes'
import { ENEMY, PLAYER, rules, UNIT } from '../src/rules'

let world: World
afterEach(() => world?.dispose())

/** A hero of the player's at a level, with an ability learned (and its mana full) */
async function heroWith(type: string, ability: string, level = 1): Promise<Entity> {
	world = await testWorld(rules, { size: 64 })
	const hero = world.spawn(type, PLAYER, { x: 30, z: 30 })
	setHeroLevel(world, hero, Math.max(level, 6))
	expect(learn(world, hero, ability)).toBe(true)
	hero.mana = 1000
	return hero
}

const cast = (hero: Entity, ability: string, at: { target?: Entity; point?: { x: number; z: number } } = {}) =>
	order(world, [hero], { type: 'cast', ability, ...(at.target && { target: at.target.id }), point: at.point ?? at.target?.pos ?? hero.pos })

/** What the world said of an event over some seconds */
function heard<T>(event: { id: string; payload?: T }, seconds: number): T[] {
	const got: T[] = []
	const off = world.events.on(event as never, (payload: T) => got.push(payload))
	run(world, seconds)
	off?.()
	return got
}

describe('Edrin', () => {
	it('has no attack, and never gains one', async () => {
		const edrin = await heroWith(UNIT.edrin, 'fieldDressing')
		expect(edrin.def.attacks ?? []).toEqual([])
		expect(heroOf(edrin)).toBeDefined()
	})

	it('Field Dressing heals over six seconds, more for one who stands still, and a foe treated is said', async () => {
		const edrin = await heroWith(UNIT.edrin, 'fieldDressing')
		const still = world.spawn(UNIT.kinsman, PLAYER, { x: 31, z: 30 })
		still.health = 10
		cast(edrin, 'fieldDressing', { target: still })
		run(world, 7)
		// a sixth of 120 a second, half again standing still: all of it back (60 hp)
		expect(still.health).toBeGreaterThan(55)

		const rider = world.spawn(UNIT.kinsman, ENEMY, { x: 32, z: 30 })
		rider.health = 10
		cast(edrin, 'fieldDressing', { target: rider })
		const said = heard(treated, 2)
		expect(said).toEqual([{ healer: edrin.id, patient: rider.id, hostile: true }])
	})

	it('Triage heals the three most hurt near him, the worst most', async () => {
		const edrin = await heroWith(UNIT.edrin, 'triage')
		const hurt = [5, 20, 40, 50].map((hp, i) => {
			const each = world.spawn(UNIT.warden, PLAYER, { x: 31 + i * 0.8, z: 31 })
			each.health = hp
			return each
		})
		cast(edrin, 'triage')
		run(world, 1)
		const [worst, second, third, fourth] = hurt
		expect(worst.health - 5).toBeGreaterThan(second.health - 20)
		expect(third.health).toBeGreaterThan(40)
		expect(fourth.health).toBe(50)
	})

	it('No Harm: nothing in the ring attacks or is attacked', async () => {
		const edrin = await heroWith(UNIT.edrin, 'noHarm')
		const raider = world.spawn(UNIT.warden, ENEMY, { x: 31, z: 31 })
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 30.5, z: 31 })
		cast(edrin, 'noHarm')
		run(world, 0.5)
		expect(hasBuff(raider, 'noHarm')).toBe(true)
		order(world, [raider], { type: 'attack', target: kinsman.id })
		run(world, 3)
		expect(kinsman.health).toBe(kinsman.maxHealth)
	})

	it('The Ledger names an ally who dies in his sight, and heals those near', async () => {
		const edrin = await heroWith(UNIT.edrin, 'theLedger', 6)
		const dying = world.spawn(UNIT.kinsman, PLAYER, { x: 33, z: 30 })
		const near = world.spawn(UNIT.kinsman, PLAYER, { x: 34, z: 30 })
		near.health = 10
		cast(edrin, 'theLedger')
		run(world, 0.5)
		expect(hasBuff(edrin, 'theLedger')).toBe(true)
		const named: unknown[] = []
		world.events.on(ledgerNamed, (payload) => named.push(payload))
		world.kill(dying)
		run(world, 0.5)
		expect(named).toEqual([{ edrin: edrin.id, dead: dying.id }])
		expect(near.health).toBeGreaterThan(10)
	})
})

describe('Anneth', () => {
	it.each([
		['readTide', 'read'],
		['ebb', 'ebb'],
		['floodCall', 'flood']
	])('%s asks the tide (%s), where she cast it', async (ability, how) => {
		const anneth = await heroWith(UNIT.anneth, ability, 6)
		cast(anneth, ability, { point: { x: 34, z: 32 } })
		const asked = heard(tideAsked, 2)
		expect(asked).toHaveLength(1)
		expect(asked[0]).toMatchObject({ how, player: PLAYER })
		if (how !== 'read') expect(asked[0]).toMatchObject({ x: 34, z: 32 })
	})

	it('Sea-Fog hides her group', async () => {
		const anneth = await heroWith(UNIT.anneth, 'seaFog')
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 34, z: 32 })
		cast(anneth, 'seaFog', { point: { x: 34, z: 32 } })
		run(world, 2)
		expect(hasBuff(kinsman, 'seaFog')).toBe(true)
	})
})

describe('Tomas', () => {
	it('Rally arms the Kinsmen in his sight at once, and none farther off', async () => {
		const tomas = await heroWith(UNIT.tomas, 'rally')
		const near = world.spawn(UNIT.kinsman, PLAYER, { x: 33, z: 30 })
		const far = world.spawn(UNIT.kinsman, PLAYER, { x: 60, z: 60 })
		cast(tomas, 'rally')
		run(world, 1)
		expect(near.def.id).toBe(UNIT.warden)
		expect(far.def.id).toBe(UNIT.kinsman)
	})

	it.each([
		['shieldwall', 'shieldwall'],
		['holdTheLine', 'holdTheLine']
	])('%s puts its buff on the allies near', async (ability, buff) => {
		const tomas = await heroWith(UNIT.tomas, ability)
		const warden = world.spawn(UNIT.warden, PLAYER, { x: 32, z: 31 })
		cast(tomas, ability)
		run(world, 1)
		expect(hasBuff(warden, buff)).toBe(true)
	})

	it('Boarding Charge runs through and knocks down who stands where it ends', async () => {
		const tomas = await heroWith(UNIT.tomas, 'boardingCharge', 6)
		const rider = world.spawn(UNIT.warden, ENEMY, { x: 38, z: 30 })
		cast(tomas, 'boardingCharge', { point: { x: 38, z: 30 } })
		run(world, 2, () => hasBuff(rider, 'downed'))
		expect(hasBuff(rider, 'downed')).toBe(true)
	})
})

describe('Sera', () => {
	it('Raise the Dyke puts a dyke segment where she points, in 3 seconds', async () => {
		const sera = await heroWith(UNIT.sera, 'raiseDyke')
		cast(sera, 'raiseDyke', { point: { x: 33.3, z: 30.7 } })
		run(world, 2)
		const dykes = () => [...world.units.values()].filter((each) => each.def.id === UNIT.dyke)
		expect(dykes()).toHaveLength(0)
		run(world, 2)
		expect(dykes()).toHaveLength(1)
		expect(dykes()[0].pos).toMatchObject({ x: 33.5, z: 30.5 })
	})

	it.each([
		['pump', 'pump'],
		['survey', 'survey']
	])('%s asks the tide (%s), round her', async (ability, how) => {
		const sera = await heroWith(UNIT.sera, ability)
		cast(sera, ability)
		const asked = heard(tideAsked, 2)
		expect(asked[0]).toMatchObject({ how, x: sera.pos.x, z: sera.pos.z })
	})

	it('The Works halves what the builds in her sight have left', async () => {
		const sera = await heroWith(UNIT.sera, 'theWorks', 6)
		world.player(PLAYER).resources.timber = 500
		world.player(PLAYER).resources.stone = 500
		// a granary stands only in a Hearth's light
		lightHearth(world, PLAYER, { x: 26, z: 30 })
		order(world, [sera], { type: 'build', unitType: UNIT.granary, point: { x: 34.5, z: 30.5 } })
		run(world, 3)
		const granary = [...world.units.values()].find((each) => each.def.id === UNIT.granary)!
		expect(granary).toBeDefined()
		const site = (await import('@v12-engine/engine')).underConstruction(granary)!
		const before = site.progress
		cast(sera, 'theWorks')
		run(world, 0.5)
		expect(site.progress).toBeGreaterThan(before + (1 - before) / 2 - 0.05)
	})
})

describe('Caddoc', () => {
	it('Discipline: allies near him wear its armour, and lose it away from him', async () => {
		const caddoc = await heroWith(UNIT.caddoc, 'discipline')
		const near = world.spawn(UNIT.watchman, PLAYER, { x: 33, z: 30 })
		const far = world.spawn(UNIT.watchman, PLAYER, { x: 55, z: 55 })
		run(world, 1)
		expect(hasBuff(near, 'discipline')).toBe(true)
		expect(hasBuff(far, 'discipline')).toBe(false)
		expect(caddoc.alive).toBe(true)
	})

	it('Torch: an enemy building fired at its fiercest at once', async () => {
		const { burning } = await import('../src/game/systems/fire')
		const caddoc = await heroWith(UNIT.caddoc, 'torch')
		const hut = world.spawn(UNIT.hut, ENEMY, { x: 32, z: 32 })
		run(world, 0.5)
		const before = hut.health
		cast(caddoc, 'torch', { target: hut })
		run(world, 3, () => !!hut.get(burning))
		expect(hut.health, 'the torch struck').toBeLessThan(before)
		expect(hut.get(burning)?.strength).toBe(4)
	})

	it('Thornwald Line: the men near him close up, armoured and slower', async () => {
		const caddoc = await heroWith(UNIT.caddoc, 'thornwaldLine')
		const man = world.spawn(UNIT.watchman, PLAYER, { x: 32, z: 30 })
		const before = statsOf(world, man).armor
		cast(caddoc, 'thornwaldLine')
		run(world, 1)
		expect(hasBuff(man, 'thornwaldLine')).toBe(true)
		expect(statsOf(world, man).armor).toBe(before + 20)
	})

	it('No Quarter: his side’s blows doubled, and the Ledger does not count while it runs, and says so', async () => {
		const { ledgerOf } = await import('../src/game/systems/ledger')
		const caddoc = await heroWith(UNIT.caddoc, 'noQuarter', 6)
		const man = world.spawn(UNIT.watchman, PLAYER, { x: 32, z: 30 })
		const hit = statsOf(world, man).attackDamage
		cast(caddoc, 'noQuarter')
		run(world, 1)
		expect(hasBuff(man, 'noQuarter')).toBe(true)
		expect(statsOf(world, man).attackDamage).toBeCloseTo(hit * 2)
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 34, z: 30 })
		world.kill(kinsman)
		run(world, 0.2)
		expect(ledgerOf(world).named).toBe(0)
		// and after it, the Ledger counts again
		run(world, 15)
		world.kill(world.spawn(UNIT.kinsman, PLAYER, { x: 34, z: 30 }))
		run(world, 0.2)
		expect(ledgerOf(world).named).toBe(1)
	})
})
