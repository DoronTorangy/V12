/** The fifteen heroes: each does something nobody else does, and all of it works in a fight */
import { type Entity, hasBuff, illusion, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { heroAbilities } from '../src/index'
import { FIGHTERS, FOLK, type Folk, RACES, type Race } from '../src/roster'
import { game } from '../src/trial'

let world: World
afterEach(() => world?.dispose())
const start = async () => (world = await testWorld(game, { size: 64 }))
const put = (id: string, owner: 1 | 2, x: number, z = 32) => world.spawn(id, { at: { x, z }, owner })
const heroes = (Object.keys(RACES) as Race[]).flatMap((race): Folk[] => [...RACES[race].heroes])
const every = () => [...world.units.values()].filter((unit) => unit.alive)
/** A few to do it to, who only stand there */
const crowd = (id: Folk, x: number, count = 4) => Array.from({ length: count }, (_, i) => put(id, 2, x + (i % 2), 30.5 + i))
const still = (...units: Entity[]) => order(world, units, { type: 'hold' })
function cast(hero: Entity, ability: string, at: { target?: number; point?: { x: number; z: number } } = {}): void {
	for (const state of hero.abilities) state.autocast = false
	// (whom it is cast on has to have been seen)
	run(world, 0.1)
	hero.mana = hero.maxMana
	order(world, [hero], { type: 'cast', ability, ...at })
}
const lost = (unit: Entity) => unit.maxHealth - unit.health

describe('the heroes', () => {
	it('are three to a race, and no two do the same', () => {
		expect(heroes).toHaveLength(15)
		const all = FOLK.flatMap((id) => FIGHTERS[id].abilities ?? [])
		for (const id of heroes) {
			const own = FIGHTERS[id].abilities!
			expect(own, id).toHaveLength(3)
			for (const ability of own)
				expect(
					all.filter((other) => other === ability),
					ability
				).toHaveLength(1)
			// the last is what it is known by
			expect(heroAbilities.find((ability) => ability.id === own[2])?.tags, id).toContain('ultimate')
			// a little bigger than the rest, and worth more
			for (const other of FOLK) if (!heroes.includes(other)) expect(FIGHTERS[id].cost[0]).toBeGreaterThan(FIGHTERS[other].cost[0])
		}
	})

	for (const id of heroes)
		it(`${id} finds a use for all but mercy by itself, in a real fight`, async () => {
			await start()
			const hero = put(id, 1, 22)
			const [friends, foes]: [Folk[], Folk[]] = [
				['clawtide', 'clawtide', 'shoalguard', 'shoalguard', 'barbcaster'],
				['kilnback', 'kilnback', 'gustcleaver', 'gustcleaver', 'pyrecantor', 'hawkflint', 'gustcleaver', 'gustcleaver', 'gustcleaver']
			]
			const us = friends.map((one, i) => put(one, 1, 23, 29 + i * 1.6))
			const them = foes.map((one, i) => put(one, 2, 36 + (i % 3), 27 + i * 1.3))
			order(world, [hero, ...us], { type: 'attackMove', point: { x: 40, z: 32 } })
			order(world, them, { type: 'attackMove', point: { x: 10, z: 32 } })
			const used = new Set<string>()
			run(world, 45, () => {
				// (what is looked at is whether they think of it, not who wins)
				hero.health = Math.max(hero.health, hero.maxHealth * 0.5)
				hero.mana = hero.maxMana
				for (const state of hero.abilities) if (state.cooldown > 0) used.add(state.id)
				return used.size === 3
			})
			expect(used.size, [...used].join()).toBeGreaterThanOrEqual(2)
		})
})

describe('Brinehold’s', () => {
	it('Tidesworn dares them all, and the sea carries them off', async () => {
		await start()
		const [hero, friend] = [put('tidesworn', 1, 30), put('pearlseer', 1, 26)]
		const them = crowd('gustcleaver', 33)
		order(world, them, { type: 'attack', target: friend.id })
		cast(hero, 'standfast')
		run(world, 1)
		for (const one of them) expect(hasBuff(one, 'dared')).toBe(true)
		run(world, 3.5)
		still(...them)
		const shell = friend.buffs.find((buff) => buff.id === 'shelled')!
		shell.shield = 0
		const from = them.map((one) => one.pos.x)
		const { x } = hero.pos
		cast(hero, 'highwater', { point: { x: 38, z: 32 } })
		run(world, 2.5)
		expect(shell.shield).toBeGreaterThan(friend.maxHealth * 0.2)
		// (those who had got round him are out of its way)
		const ahead = them.filter((one, i) => from[i] > x && Math.abs(one.pos.z - 32) < 4)
		expect(ahead.length).toBeGreaterThan(1)
		for (const one of ahead) expect(!one.alive || one.pos.x - from[them.indexOf(one)] > 2).toBe(true)
	})

	it('Krakenbride has arms come up that fight, and go again', async () => {
		await start()
		const hero = put('krakenbride', 1, 30)
		const them = crowd('kilnback', 36, 2)
		still(...them)
		cast(hero, 'krakenrise', { point: { x: 36.5, z: 31 } })
		run(world, 1.5)
		const arms = () => every().filter((unit) => unit.def.id === 'krakenarm')
		expect(arms()).toHaveLength(6)
		const at = arms().map((arm) => ({ ...arm.pos }))
		const before = them.map(lost)
		order(world, [hero], { type: 'hold' })
		run(world, 6)
		expect(them.map(lost).reduce((a, b) => a + b)).toBeGreaterThan(before.reduce((a, b) => a + b) + 100)
		// (rooted where they came up)
		arms().forEach((arm, i) => expect(Math.abs(arm.pos.x - at[i].x)).toBeLessThan(0.4))
		run(world, 14)
		expect(arms()).toHaveLength(0)
	})

	it('Krakenbride’s ink takes the sight of who stands in it', async () => {
		await start()
		const hero = put('krakenbride', 1, 30)
		const [one] = [put('kilnback', 2, 36)]
		still(one)
		cast(hero, 'inkcloud', { point: { x: 36, z: 32 } })
		run(world, 2)
		expect(hasBuff(one, 'inked')).toBe(true)
	})

	it('Whalebane reels one in, and finishes who is nearly done', async () => {
		await start()
		const hero = put('whalebane', 1, 30)
		const [far, large] = [put('pyrecantor', 2, 38), put('kilnback', 2, 40, 35)]
		still(far, large)
		cast(hero, 'reelin', { target: far.id })
		run(world, 2)
		expect(far.pos.x).toBeLessThan(33)
		large.health = large.maxHealth * 0.3
		cast(hero, 'lastiron', { target: large.id })
		run(world, 3)
		expect(large.alive).toBe(false)
	})

	it('Whalebane’s lance goes through all in a row, worst through the large', async () => {
		await start()
		const hero = put('whalebane', 1, 28)
		const [small, large] = [put('shardrunner', 2, 33), put('kilnback', 2, 36)]
		still(small, large)
		cast(hero, 'runthrough', { point: { x: 34, z: 32 } })
		run(world, 1.5)
		expect(lost(small)).toBeGreaterThan(60)
		expect(lost(large)).toBeGreaterThan(lost(small))
	})
})

describe('Coldforge’s', () => {
	it('Cinderhart leaps among them, and rises once out of her own ashes', async () => {
		await start()
		const hero = put('cinderhart', 1, 28)
		const them = crowd('kilnback', 33, 3)
		still(...them)
		cast(hero, 'cinderleap', { point: { x: 32, z: 32 } })
		run(world, 1.2)
		expect(hero.pos.x).toBeGreaterThan(30.5)
		cast(hero, 'phoenixfire')
		run(world, 1.2)
		expect(hasBuff(hero, 'aflame')).toBe(true)
		const before = lost(them[0])
		world.damage(hero, 9999, them[0], { damageType: 'true' })
		run(world, 0.1)
		expect(hero.alive).toBe(true)
		expect(hero.health).toBeGreaterThan(hero.maxHealth * 0.3)
		expect(lost(them[0])).toBeGreaterThan(before + 100)
		run(world, 1.2)
		world.damage(hero, 9999, them[0], { damageType: 'true' })
		run(world, 0.1)
		expect(hero.alive).toBe(false)
	})

	it('Glazemother’s second firing mends what nothing else does, her glaze bursts, her wall stands in the way', async () => {
		await start()
		const hero = put('glazemother', 1, 30)
		const friend = put('shardrunner', 1, 32)
		const them = put('gustcleaver', 2, 33.2)
		still(them, friend)
		cast(hero, 'secondskin', { target: friend.id })
		run(world, 1)
		expect(hasBuff(friend, 'reskinned')).toBe(true)
		const was = lost(them)
		world.damage(friend, 260, them, { damageType: 'true' })
		run(world, 0.2)
		expect(hasBuff(friend, 'reskinned')).toBe(false)
		expect(lost(them)).toBeGreaterThan(was + 50)
		friend.health = 50
		world.heal(friend, 50, hero)
		expect(friend.health).toBe(50)
		cast(hero, 'secondfiring')
		run(world, 1)
		expect(friend.health).toBeGreaterThan(200)
		cast(hero, 'firewall', { point: { x: 37, z: 32 } })
		run(world, 1.5)
		const walls = () => [...world.entities.values()].filter((one) => one.def.id === 'kilnwall')
		expect(walls().length).toBeGreaterThanOrEqual(4)
		run(world, 8)
		expect(walls()).toHaveLength(0)
	})

	it('Fusewick’s kegs go off under whoever comes near, and he is gone when they get to him', async () => {
		await start()
		const hero = put('fusewick', 1, 28)
		cast(hero, 'kegtoss', { point: { x: 34, z: 32 } })
		run(world, 2)
		const kegs = () => every().filter((unit) => unit.def.id === 'powderkeg')
		expect(kegs()).toHaveLength(3)
		const one = put('kilnback', 2, 40)
		order(world, [one], { type: 'move', point: { x: 30.5, z: 32 } })
		run(world, 5)
		expect(kegs()).toHaveLength(0)
		expect(lost(one)).toBeGreaterThan(80)
		const from = hero.pos.x
		cast(hero, 'rockethop', { point: { x: 20, z: 32 } })
		run(world, 1.5)
		expect(from - hero.pos.x).toBeGreaterThan(4)
	})

	it('Fusewick’s crate comes down all over them', async () => {
		await start()
		const hero = put('fusewick', 1, 24)
		const them = crowd('kilnback', 33)
		still(...them)
		cast(hero, 'grandfinale', { point: { x: 33.5, z: 32 } })
		run(world, 5)
		expect(them.map(lost).filter((hurt) => hurt > 60).length).toBeGreaterThanOrEqual(3)
	})
})

describe('Windhollow’s', () => {
	it('Stormshepherd’s bolt leaps on, and the storm goes where he goes', async () => {
		await start()
		const hero = put('stormshepherd', 1, 28)
		const them = crowd('kilnback', 34)
		still(...them)
		cast(hero, 'forklight', { target: them[0].id })
		run(world, 2)
		expect(them.every((one) => lost(one) > 0)).toBe(true)
		const before = lost(them[3])
		cast(hero, 'tempest')
		run(world, 1.2)
		order(world, [hero], { type: 'move', point: { x: 34, z: 27 } })
		run(world, 4)
		expect(lost(them[3])).toBeGreaterThan(before + 60)
	})

	it('Skyquiver shoots nine at once, lifts them, and has it rain', async () => {
		await start()
		const hero = put('skyquiver', 1, 28)
		const them = crowd('kilnback', 34)
		still(...them)
		cast(hero, 'fanquill', { point: { x: 34, z: 32 } })
		run(world, 1.5)
		expect(them.filter((one) => lost(one) > 0).length).toBeGreaterThanOrEqual(3)
		cast(hero, 'updraft', { point: { x: 34.5, z: 32 } })
		run(world, 1)
		expect(them.some((one) => hasBuff(one, 'updrawn'))).toBe(true)
		run(world, 2)
		const before = them.map(lost)
		cast(hero, 'arrowfall', { point: { x: 34.5, z: 32 } })
		run(world, 6)
		them.forEach((one, i) => expect(!one.alive || lost(one) > before[i] + 100).toBe(true))
	})

	it('Herdfather throws one over his back, keeps the strayed in the herd, and lets the herds loose', async () => {
		await start()
		const [hero, stray] = [put('herdfather', 1, 30), put('gustcleaver', 1, 24)]
		const one = put('kilnback', 2, 32.4)
		still(one, stray)
		run(world, 0.5)
		expect(hasBuff(stray, 'strayed')).toBe(true)
		cast(hero, 'antlertoss', { target: one.id })
		run(world, 2.2)
		expect(one.pos.x).toBeLessThan(hero.pos.x)
		cast(hero, 'gatherhorn')
		run(world, 2)
		expect(hasBuff(stray, 'mustered')).toBe(true)
		expect(hasBuff(stray, 'strayed')).toBe(false)
		const row = Array.from({ length: 5 }, (_, i) => put('kilnback', 2, 42, 28 + i * 2))
		still(...row)
		cast(hero, 'stampede', { point: { x: 40, z: 32 } })
		run(world, 3.2)
		// all of them, and none by two rams at once
		for (const hit of row) {
			expect(lost(hit)).toBeGreaterThan(80)
			expect(lost(hit)).toBeLessThan(260)
		}
	})
})

describe('Mothveil’s', () => {
	it('Palewing’s light mends, and under the moon nobody dies', async () => {
		await start()
		const hero = put('palewing', 1, 30)
		const [friend, foe] = [put('gloomstitch', 1, 33), put('kilnback', 2, 50)]
		still(friend, foe)
		friend.health = 100
		cast(hero, 'moonwell', { point: { x: 33, z: 32 } })
		run(world, 4)
		expect(friend.health).toBeGreaterThan(140)
		cast(hero, 'moonrise')
		run(world, 1.2)
		world.damage(friend, 9999, foe, { damageType: 'true' })
		expect(friend.alive).toBe(true)
		run(world, 5)
		expect(friend.alive).toBe(true)
		expect(friend.health).toBeGreaterThan(friend.maxHealth * 0.18)
		world.damage(friend, 9999, foe, { damageType: 'true' })
		expect(friend.alive).toBe(false)
	})

	it('Silkreaver is on whoever she picks, spins them up, and is everywhere at once', async () => {
		await start()
		const hero = put('silkreaver', 1, 26)
		const them = crowd('kilnback', 33)
		still(...them)
		cast(hero, 'webline', { target: them[1].id })
		run(world, 1)
		expect(hero.pos.x).toBeGreaterThan(30)
		expect(lost(them[1])).toBeGreaterThan(50)
		cast(hero, 'cocoon', { target: them[2].id })
		run(world, 1)
		expect(hasBuff(them[2], 'cocooned')).toBe(true)
		const before = them.map(lost).reduce((a, b) => a + b)
		cast(hero, 'redthread')
		run(world, 1.2)
		run(world, 3)
		expect(them.map(lost).reduce((a, b) => a + b)).toBeGreaterThan(before + 500)
	})

	it('Duskregent steps out of the glass, takes one of theirs for a while, and puts out the light', async () => {
		await start()
		const hero = put('duskregent', 1, 28)
		const them = crowd('gustcleaver', 33)
		const other = put('tidesworn', 2, 33, 36)
		still(...them, other)
		cast(hero, 'mirrorcourt')
		run(world, 1)
		expect(every().filter((unit) => unit.has(illusion))).toHaveLength(2)
		cast(hero, 'enthrall', { target: them[0].id })
		run(world, 1.5)
		expect(them[0].owner).toBe(1)
		run(world, 17)
		expect(!them[0].alive || them[0].owner === 2).toBe(true)
		cast(hero, 'enthrall', { target: other.id })
		run(world, 2)
		expect(other.owner).toBe(2)
		const foes = crowd('kilnback', hero.pos.x + 3)
		still(...foes)
		cast(hero, 'eclipse')
		run(world, 1.5)
		expect(foes.every((one) => hasBuff(one, 'terrified') && hasBuff(one, 'benighted'))).toBe(true)
	})
})
