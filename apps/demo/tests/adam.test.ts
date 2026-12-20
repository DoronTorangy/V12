/** Adam's kit, tested with no page: each ability does what its card says */
import { type Entity, fighting, hasBuff, moving, type World } from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { ADAM_ABILITY, ADAM_BUFF, ADAM_TUNING } from '../src/adam'
import { game, PLACES, TARGETS, UNIT, YOU } from '../src/game'

let world: World
afterEach(() => world?.dispose())

const cast = (caster: Entity, ability: string) => world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability })
const adamAt = (x: number, z: number) => world.spawn(UNIT.adam, { at: { x, z }, owner: YOU })
const dummyAt = (x: number, z: number) => world.spawn(UNIT.dummy, { at: { x, z }, owner: TARGETS })
const lost = (unit: Entity) => unit.maxHealth - unit.health

describe('the demo', () => {
	it('fits together (check)', async () => {
		expect((await game.check()).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('starts with Adam, the dummies and the sparring knights on the empty field', async () => {
		world = await testWorld(game, { size: 48 })
		await game.toStart()?.(world, { map: await game.loadMap() })
		const of = (type: string) => [...world.units.values()].filter((each) => each.def.id === type)
		expect(of(UNIT.adam)).toHaveLength(1)
		expect(of(UNIT.dummy)).toHaveLength(PLACES.dummies.length + PLACES.line.length)
		expect(of(UNIT.sparring)).toHaveLength(PLACES.sparring.length)
	})
})

describe('Adam', () => {
	it('Rend: his attacks make the struck bleed', async () => {
		world = await testWorld(game)
		const adam = adamAt(10, 10)
		const dummy = dummyAt(11.5, 10)
		adam.order('attack', dummy)
		run(world, 5, () => hasBuff(dummy, ADAM_BUFF.adamBleeding))
		expect(hasBuff(dummy, ADAM_BUFF.adamBleeding)).toBe(true)
	})

	it('Cleaving Blow: his swing ready at once, and the next blow hits harder and spends it', async () => {
		world = await testWorld(game)
		const adam = adamAt(10, 10)
		const dummy = dummyAt(11.5, 10)
		adam.order('attack', dummy)
		run(world, 5, () => lost(dummy) > 0)
		const plain = lost(dummy)
		cast(adam, ADAM_ABILITY.adamCleavingBlow)
		run(world, 0.1)
		expect(hasBuff(adam, ADAM_BUFF.adamCleaving)).toBe(true)
		expect(adam.get(fighting)!.cooldown).toBeLessThan(0.2)
		run(world, 2, () => !hasBuff(adam, ADAM_BUFF.adamCleaving))
		expect(hasBuff(adam, ADAM_BUFF.adamCleaving)).toBe(false)
		expect(lost(dummy) - plain).toBeGreaterThan(ADAM_TUNING.cleave.damage)
	})

	it('Iron Hide: far less damage taken, slower, and no attacking or casting while it lasts', async () => {
		world = await testWorld(game)
		const adam = adamAt(10, 10)
		const dummy = dummyAt(11.5, 10)
		cast(adam, ADAM_ABILITY.adamIronHide)
		run(world, 0.1)
		expect(hasBuff(adam, ADAM_BUFF.adamHidden)).toBe(true)
		adam.order('attack', dummy)
		run(world, 2.5)
		expect(lost(dummy)).toBe(0)
		cast(adam, ADAM_ABILITY.adamBerserk)
		run(world, 0.7)
		expect(hasBuff(adam, ADAM_BUFF.adamBerserking)).toBe(false)
		// once it is over, he swings again
		run(world, 3, () => lost(dummy) > 0)
		expect(lost(dummy)).toBeGreaterThan(0)
	})

	it('Iron Hide: 60% less damage, 40% slower', async () => {
		world = await testWorld(game)
		const hidden = adamAt(10, 10)
		const bare = adamAt(10, 20)
		cast(hidden, ADAM_ABILITY.adamIronHide)
		run(world, 0.1)
		for (const each of [hidden, bare]) world.damage(each, 500, undefined, { damageType: 'physical' })
		expect(lost(hidden) / lost(bare)).toBeCloseTo(0.4, 1)
		hidden.order('move', { x: 30, z: 10 })
		run(world, 0.3)
		expect(hidden.get(moving)!.speed).toBeCloseTo(adamSpeed() * 0.6)
	})

	it('Bull Rush: faster running at an enemy, then a dash at it that stuns it and throws who is in the way behind him', async () => {
		world = await testWorld(game)
		const adam = adamAt(10, 10)
		const target = dummyAt(10, 24)
		const inTheWay = dummyAt(10, 17)
		cast(adam, ADAM_ABILITY.adamBullRush)
		run(world, 0.1)
		adam.order('attack', target)
		run(world, 0.5)
		expect(hasBuff(adam, ADAM_BUFF.adamCharging)).toBe(true)
		expect(adam.get(moving)!.speed).toBeCloseTo(adamSpeed() * (1 + ADAM_TUNING.rush.moveSpeed))
		run(world, 4, () => hasBuff(target, ADAM_BUFF.adamStunned))
		expect(hasBuff(target, ADAM_BUFF.adamStunned)).toBe(true)
		expect(hasBuff(adam, ADAM_BUFF.adamRushing)).toBe(false)
		run(world, 1.5)
		// thrown over him: behind him now, on the side he came from
		expect(inTheWay.pos.z).toBeLessThan(adam.pos.z)
	})

	it('Bull Rush: running away from an enemy is no faster', async () => {
		world = await testWorld(game)
		const adam = adamAt(10, 20)
		dummyAt(10, 26)
		cast(adam, ADAM_ABILITY.adamBullRush)
		run(world, 0.1)
		adam.order('move', { x: 10, z: 5 })
		run(world, 0.5)
		expect(hasBuff(adam, ADAM_BUFF.adamCharging)).toBe(false)
	})

	it('Berserk: 250% faster attacks, and stuns and slows take nothing', async () => {
		world = await testWorld(game)
		const adam = adamAt(10, 10)
		const knight = world.spawn(UNIT.sparring, { at: { x: 11.2, z: 10 }, owner: TARGETS })
		cast(adam, ADAM_ABILITY.adamBerserk)
		run(world, 0.7)
		expect(hasBuff(adam, ADAM_BUFF.adamBerserking)).toBe(true)
		// the knight's every third blow stuns, every blow slows
		knight.order('attack', adam)
		let held = false
		run(world, 5, () => {
			held ||= hasBuff(adam, 'demoBashed') || hasBuff(adam, 'demoHamstrung')
			return false
		})
		expect(held).toBe(false)
		expect(lost(adam)).toBeGreaterThan(0)
	})
})

/** Adam's own move speed */
const adamSpeed = () => game.toRules().units.find((each) => each.id === UNIT.adam)!.stats.moveSpeed!
