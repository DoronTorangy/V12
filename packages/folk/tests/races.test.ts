/** The five races: a full roster each, and a strength and a constraint that are really there */
import { hasBuff, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { UNSEEN } from '../src/heroes'
import { abilities, heroAbilities } from '../src/index'
import { RULE } from '../src/races'
import { FIGHTERS, FOLK, type Folk, RACES, type Race, tierOf, units, unitsOf } from '../src/roster'
import { game } from '../src/trial'

let world: World
afterEach(() => world?.dispose())
const start = async () => (world = await testWorld(game, { size: 64 }))
const put = (id: Folk, owner: 1 | 2, x: number, z = 32) => world.spawn(id, { at: { x, z }, owner })

describe('a roster', () => {
	for (const race of Object.keys(RACES) as Race[])
		it(`of the ${race} has ten units over three tiers and three heroes, with a worker, a flyer, an engine and magic`, () => {
			const army = unitsOf(race).filter((id) => tierOf(id))
			expect(army).toHaveLength(10)
			expect(new Set(army.map(tierOf))).toEqual(new Set([1, 2, 3]))
			const roles = army.map((id) => FIGHTERS[id].role)
			for (const role of ['worker', 'line', 'shooter', 'caster', 'siege', 'flyer'] as const) expect(roles, role).toContain(role)
			expect(RACES[race].heroes.map((id) => FIGHTERS[id].role)).toEqual(['hero', 'hero', 'hero'])
			// what flies can be shot down by the first tier of every race
			expect(army.filter((id) => tierOf(id) === 1).some((id) => units.find((unit) => unit.id === id)?.attacks?.[0].targets?.includes('air'))).toBe(
				true
			)
			for (const id of army) expect(units.find((unit) => unit.id === id)?.race, id).toBe(race)
		})

	it('is of 50 units, fifteen heroes, two who are called and four of the riders, and every ability is somebody’s', () => {
		expect(new Set(FOLK).size).toBe(50 + 15 + 2 + 4)
		const used = new Set(FOLK.flatMap((id) => FIGHTERS[id].abilities ?? []))
		expect(
			[...abilities, ...heroAbilities]
				.map((ability) => ability.id)
				.filter((id) => !UNSEEN.includes(id))
				.sort()
		).toEqual([...used].sort())
	})
})

it('throw what bursts at the other side alone: a friend in the middle of it is not hurt', async () => {
	await start()
	// (a building, which hits nobody back)
	const [gun, friend, foe] = [put('kilnhurler', 1, 20), put('shardrunner', 1, 28), world.spawn('saltinghouse', { at: { x: 30, z: 32 }, owner: 2 })]
	const whole = foe.health
	order(world, [friend], { type: 'hold' })
	order(world, [gun], { type: 'attack', target: foe.id })
	run(world, 25, () => foe.health < whole)
	expect(foe.health).toBeLessThan(whole)
	expect(friend.health).toBe(friend.maxHealth)
})

describe('Brinehold', () => {
	it('wear a shell that takes the first blows', async () => {
		await start()
		const guard = put('shoalguard', 1, 20)
		run(world, 0.1)
		world.damage(guard, 50, undefined, { damageType: 'true' })
		expect(guard.health).toBe(guard.maxHealth)
		world.damage(guard, 50, undefined, { damageType: 'true' })
		expect(guard.health).toBeCloseTo(guard.maxHealth - (100 - guard.maxHealth * RULE.shell.part), 0)
	})

	it('grow it back near the tide, and only there', async () => {
		await start()
		const [alone, kept] = [put('shoalguard', 1, 8), put('shoalguard', 1, 40)]
		put('pearlseer', 1, 44)
		run(world, 0.1)
		for (const unit of [alone, kept]) world.damage(unit, 60, undefined, { damageType: 'true' })
		run(world, RULE.shell.after + 2)
		const shell = (unit: typeof alone) => unit.buffs.find((buff) => buff.id === 'shelled')?.shield
		expect(shell(kept)).toBeCloseTo(kept.maxHealth * RULE.shell.part)
		expect(shell(alone)).toBeCloseTo(alone.maxHealth * RULE.shell.part - 60)
	})
})

describe('Coldforge', () => {
	it('strike faster the longer they fight', async () => {
		await start()
		const [runner, post] = [put('shardrunner', 1, 30), put('harborshell', 2, 32.6)]
		order(world, [runner], { type: 'attack', target: post.id })
		run(world, 12)
		expect(runner.buffs.find((buff) => buff.id === 'heated')?.stacks).toBe(RULE.heat.most)
	})

	it('are healed by their workers and nobody else', async () => {
		await start()
		const [runner, worker, healer] = [put('shardrunner', 1, 30), put('ashraker', 1, 31), put('lampkeeper', 1, 28)]
		world.damage(runner, 200, undefined, { damageType: 'true' })
		const hurt = runner.health
		world.heal(runner, 50, healer)
		expect(runner.health).toBe(hurt)
		world.heal(runner, 50, worker)
		expect(runner.health).toBe(hurt + 50)
	})

	it('are patched by a worker left standing by them', async () => {
		await start()
		const runner = put('shardrunner', 1, 30)
		put('ashraker', 1, 31.5)
		world.damage(runner, 200, undefined, { damageType: 'true' })
		run(world, 15)
		expect(runner.health).toBeGreaterThan(runner.maxHealth - 80)
	})
})

describe('Windhollow', () => {
	it('land the first blow after a run much harder', async () => {
		await start()
		const blows: number[] = []
		const herd = [put('gustcleaver', 1, 14), put('gustcleaver', 1, 14, 34), put('gustcleaver', 1, 14, 30)]
		const post = put('kilnback', 2, 30)
		let health = post.health
		order(world, herd.slice(0, 1), { type: 'attackMove', point: { x: 40, z: 32 } })
		order(world, herd.slice(1), { type: 'move', point: { x: 26, z: 38 } })
		run(world, 9, () => {
			if (post.health < health) blows.push(health - post.health)
			health = post.health
			return blows.length > 2
		})
		expect(blows[0] / blows[1]).toBeCloseTo(RULE.charge.times, 1)
	})

	it('are weaker away from the herd', async () => {
		await start()
		const alone = put('gustcleaver', 1, 10)
		const herd = [put('gustcleaver', 1, 40), put('gustcleaver', 1, 42), put('gustcleaver', 1, 44)]
		run(world, 1)
		expect(hasBuff(alone, 'strayed')).toBe(true)
		for (const unit of herd) expect(hasBuff(unit, 'strayed')).toBe(false)
	})
})

describe('Mothveil', () => {
	it('fade on the move, strike harder out of it, and are seen again', async () => {
		await start()
		const [stitch, post] = [put('gloomstitch', 1, 6), put('kilnback', 2, 50)]
		order(world, [stitch], { type: 'attackMove', point: { x: 60, z: 32 } })
		run(world, 2)
		expect(hasBuff(stitch, 'veiled')).toBe(true)
		expect(world.isVisibleTo(stitch, post.owner)).toBe(false)
		const blows: number[] = []
		let health = post.health
		run(world, 12, () => {
			if (post.health < health) blows.push(health - post.health)
			health = post.health
			return blows.length > 1
		})
		expect(blows[0] / blows[1]).toBeCloseTo(RULE.veil.times, 1)
		expect(hasBuff(stitch, 'veiled')).toBe(false)
		expect(world.isVisibleTo(stitch, post.owner)).toBe(true)
	})

	it('are found by who sees the unseen', async () => {
		await start()
		const stitch = put('gloomstitch', 1, 8)
		put('emberwright', 2, 31)
		order(world, [stitch], { type: 'move', point: { x: 60, z: 32 } })
		run(world, 3)
		expect(hasBuff(stitch, 'veiled')).toBe(true)
		expect(world.isVisibleTo(stitch, 2)).toBe(false)
		run(world, 6, () => world.isVisibleTo(stitch, 2))
		expect(world.isVisibleTo(stitch, 2)).toBe(true)
	})

	it('are hurt more by magic', async () => {
		await start()
		const stitch = put('gloomstitch', 1, 20)
		world.damage(stitch, 100, undefined, { damageType: 'magic' })
		expect(stitch.maxHealth - stitch.health).toBeCloseTo(100 * RULE.burnt)
	})
})

describe('those with magic', () => {
	// (who mends, and who needs a body for it, is looked at elsewhere)
	const others = ['pearlmend', 'rekiln', 'lamplight', 'rouse']
	const casters = FOLK.filter((id) =>
		FIGHTERS[id].abilities?.some((name) => abilities.find((ability) => ability.id === name)?.autocast && !others.includes(name))
	)
	for (const id of casters)
		it(`${id} casts by itself in a fight, on an attack march too`, async () => {
			await start()
			const caster = put(id, 1, 20)
			for (let i = 0; i < 6; i++) put('kilnback', 2, 31, 29.5 + i * 1.2)
			const own = FIGHTERS[id].abilities!.find((name) => abilities.find((ability) => ability.id === name)?.autocast)!
			const line = [put('harborshell', 1, 25), put('harborshell', 1, 25, 29)]
			order(world, [caster, ...line], { type: 'attackMove', point: { x: 40, z: 32 } })
			const cooling = () => caster.abilities.some((state) => state.id === own && state.cooldown > 0)
			run(world, 25, cooling)
			expect(cooling()).toBe(true)
			// and the march goes on after
			run(world, 1)
			expect(caster.alive ? caster.orders[0]?.type : 'attackMove').toBe('attackMove')
		})
})
