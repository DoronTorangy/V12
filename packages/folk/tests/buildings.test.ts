/** What the five races build: all of it there, reachable from a hall and five workers, and each race's own trick with it working */
import { captureOf, type Entity, hasBuff, heroOf, productionOf, underConstruction, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { BASE_RULE, BUILDS, buildings, HALLS, packedIn, PLOTS, upgrades } from '../src/buildings/index'
import { FIGHTERS, type Folk, RACES, type Race, unitsOf } from '../src/roster'
import { game } from '../src/trial'

const races = Object.keys(RACES) as Race[]
let world: World
afterEach(() => world?.dispose())

/** A world in which player 1 is of a race, and has all the money there is */
async function start(race: Race): Promise<void> {
	world = await testWorld(game, {
		size: 64,
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: 1, name: 'Player', team: 1, color: [0, 0, 1], race, resources: { gold: 20000, lumber: 20000 } },
			{ id: 2, name: 'Enemy', team: 2, color: [1, 0, 0], race: 'coldforge' }
		]
	})
}
const put = (id: string, x: number, z = 32, owner = 1) => world.spawn(id, { at: { x, z }, owner })
const worker = (race: Race) => RACES[race].tiers[0][0]
const shell = (one: Entity) => one.buffs.find((buff) => buff.id === 'shelled')?.shield ?? 0
/** Seconds a worker, or some, take to put something up, from the moment it is put down */
async function raised(race: Race, id: string, workers: number): Promise<number> {
	await start(race)
	const them = Array.from({ length: workers }, (_, i) => put(worker(race), 20 + i, 28))
	order(world, them.slice(0, 1), { type: 'build', unitType: id, point: { x: 24, z: 32 } })
	const site = () => world.find({ type: id })[0]
	run(world, 20, () => !!site())
	if (workers > 1) order(world, them.slice(1), { type: 'construct', target: site().id })
	return run(world, 200, () => !underConstruction(site()))
}

describe('what a race builds', () => {
	for (const race of races) {
		const ids = [...HALLS[race], ...Object.values(PLOTS[race])].map(({ id }) => id)
		const of = (id: string) => buildings.find((one) => one.id === id)!

		it(`of the ${race} is twelve buildings, whose workers put up all but the later halls`, () => {
			expect(ids).toHaveLength(12)
			expect(BUILDS[race]).toEqual([ids[0], ...ids.slice(3)])
			for (const id of ids) {
				expect(of(id).race).toBe(race)
				expect(of(id).description, id).toMatch(/^[A-Z].*\.$/)
			}
			// everyone on the roster is trained somewhere, once
			expect(
				ids
					.slice(3)
					.concat(ids[0])
					.flatMap((id) => of(id).trains ?? [])
					.sort()
			).toEqual(unitsOf(race).sort())
			expect(upgrades.filter((upgrade) => upgrade.race === race)).toHaveLength(4)
		})

		it(`of the ${race} has no two on one key: in the workers' menu, or on a building's card`, async () => {
			await start(race)
			const keysOf = (all: { hotkey?: string }[]) => all.map((one) => one.hotkey)
			const menu = keysOf(BUILDS[race].map(of))
			expect(new Set(menu).size).toBe(menu.length)
			for (const id of ids) {
				const { trains = [], researches = [] } = of(id)
				const card = [
					...keysOf(trains.map((one) => world.registry.unit(one))),
					...keysOf(researches.map((one) => world.registry.upgrade(one))),
					...keysOf((of(id).abilities ?? []).map((one) => world.registry.ability(one)).filter((one) => one.target !== 'passive')),
					// rally, revive, upgrade
					'Y',
					'V',
					'U'
				]
				expect(card).not.toContain(undefined)
				expect(new Set(card).size, `${id}: ${card.join()}`).toBe(card.length)
			}
		})
	}

	it('opens tier by tier, and the altar calls a hero for each', async () => {
		await start('brinehold')
		const [hall, altar] = [put('tidehold', 20), put('kingsgrave', 30)]
		put('saltinghouse', 40)
		put('saltinghouse', 44)
		run(world, 0.1)
		const train = (type: string) => {
			world.issue({ type: 'train', player: 1, building: altar.id, unitType: type })
			run(world, 0.1)
			return productionOf(altar)!.queue.length
		}
		expect(train('tidesworn')).toBe(1)
		expect(train('krakenbride')).toBe(1)
		world.issue({ type: 'upgradeBuilding', player: 1, building: hall.id })
		run(world, 80, () => hall.def.id === 'brinekeep')
		expect(hall.def.id).toBe('brinekeep')
		const hero = world.find({ type: 'tidesworn' })[0]
		expect(heroOf(hero)).toBeDefined()
		expect(train('krakenbride')).toBe(1)
		expect(train('whalebane')).toBe(1)
	})
})

describe('how they build', () => {
	it('is quicker by far with more of the kiln, no quicker for the coast, and quickest on the grass', async () => {
		const took: Record<string, number> = {}
		took.one = await raised('coldforge', 'slagpit', 1)
		took.three = await raised('coldforge', 'slagpit', 3)
		took.pool = await raised('brinehold', 'pressyard', 1)
		took.pools = await raised('brinehold', 'pressyard', 3)
		took.wind = await raised('windhollow', 'bloodingring', 1)
		expect(took.three).toBeLessThan(took.one * 0.5)
		expect(took.pools).toBe(took.pool)
		expect(took.wind).toBeLessThan(took.one * 0.75)
	})

	it('keeps a Netmender out of reach in the pool, and lets a Silkspinner go at once', async () => {
		await start('brinehold')
		const mender = put('netmender', 21, 29)
		order(world, [mender], { type: 'build', unitType: 'saltinghouse', point: { x: 24, z: 32 } })
		run(world, 6)
		expect(hasBuff(mender, 'submerged')).toBe(true)
		world.dispose()
		await start('mothveil')
		const spinner = put('silkspinner', 21, 29)
		order(world, [spinner], { type: 'build', unitType: 'larderweb', point: { x: 24, z: 32 } })
		run(world, 6)
		expect(world.find({ type: 'larderweb' })).toHaveLength(1)
		expect(spinner.orders).toHaveLength(0)
		run(world, 40)
		expect(underConstruction(world.find({ type: 'larderweb' })[0])).toBeUndefined()
	})
})

describe('the trick of', () => {
	it('Brinehold: a shell on what stands, that a Bloodpool grows back', async () => {
		await start('brinehold')
		const [far, near] = [put('pressyard', 10, 10), put('pressyard', 40)]
		put('bloodpool', 46)
		run(world, 1)
		expect(shell(near)).toBeGreaterThan(200)
		for (const one of [far, near]) world.damage(one, 200, undefined, { damageType: 'true' })
		expect(near.health).toBe(near.maxHealth)
		const left = shell(far)
		run(world, 8)
		expect(shell(far)).toBeCloseTo(left)
		expect(shell(near)).toBeGreaterThan(left + 100)
	})

	it('Coldforge: a building stoked works faster, and burns for it', async () => {
		await start('coldforge')
		const [cold, hot] = [put('slagpit', 12), put('slagpit', 40)]
		put('cinderstore', 12, 12)
		const bellows = put('bellows', 46)
		run(world, 0.1)
		for (const pit of [cold, hot]) world.issue({ type: 'train', player: 1, building: pit.id, unitType: 'shardrunner' })
		world.issue({ type: 'autocast', player: 1, entities: [bellows.id], ability: 'stoke', enabled: false })
		run(world, 0.1)
		order(world, [bellows], { type: 'cast', ability: 'stoke', target: hot.id })
		run(world, 10)
		expect(hasBuff(hot, 'stoked')).toBe(true)
		const done = (pit: Entity) => productionOf(pit)!.queue[0].progress
		expect(done(hot)).toBeGreaterThan(done(cold) * 1.35)
		run(world, 12)
		expect(hot.health / hot.maxHealth).toBeCloseTo(1 - BASE_RULE.stoke.burns, 1)
		expect(cold.health).toBe(cold.maxHealth)
	})

	it('Coldforge: a Bellows stokes what is at work by itself', async () => {
		await start('coldforge')
		const pit = put('slagpit', 40)
		put('ashhall', 20)
		put('bellows', 46)
		run(world, 0.1)
		world.issue({ type: 'train', player: 1, building: pit.id, unitType: 'shardrunner' })
		run(world, 2)
		expect(hasBuff(pit, 'stoked')).toBe(true)
	})

	it('Windhollow: all but the hall pack up, walk, and are pitched as whole as they were', async () => {
		await start('windhollow')
		const [tent, store] = [put('bloodingring', 20), put('carrioncart', 12)]
		expect(world.registry.unit('hidehall').abilities ?? []).not.toContain('packup')
		world.damage(tent, tent.maxHealth / 2, undefined, { damageType: 'true' })
		run(world, 0.2)
		order(world, [tent, store], { type: 'cast', ability: 'packup' })
		run(world, 5)
		expect(world.find({ type: 'bloodingring' })).toHaveLength(0)
		const wains = world.find({ type: 'packwain' })
		expect(wains.map((wain) => packedIn(wain)?.type).sort()).toEqual(['bloodingring', 'carrioncart'])
		// it feeds on the way
		expect(world.player(1).supplyCap).toBe(10)
		const wain = wains.find((one) => packedIn(one)?.type === 'bloodingring')!
		order(world, [wain], { type: 'cast', ability: 'pitch', point: { x: 45, z: 40 } })
		run(world, 25, () => world.find({ type: 'bloodingring' }).length > 0)
		const pitched = world.find({ type: 'bloodingring' })[0]
		expect(pitched.pos.x).toBeGreaterThan(43)
		expect(pitched.health / pitched.maxHealth).toBeCloseTo(0.5, 1)
	})

	it('Windhollow: the wind of a Howling Mast makes one alone of the herd', async () => {
		await start('windhollow')
		const [alone, kept] = [put('gustcleaver', 10, 10), put('gustcleaver', 40)]
		put('howlingmast', 44)
		run(world, 2)
		expect([hasBuff(alone, 'strayed'), hasBuff(kept, 'strayed')]).toEqual([true, false])
	})

	it('Mothveil: what stands by a Blind Lantern is not seen but from close by', async () => {
		await start('mothveil')
		const [lit, bare] = [put('needlehouse', 30), put('needlehouse', 30, 50)]
		const lantern = put('blindlantern', 36)
		const [far, near] = [put('shardrunner', 22, 32, 2), put('shardrunner', 22, 50, 2)]
		order(world, [far, near], { type: 'hold' })
		run(world, 1)
		expect(world.isVisibleTo(bare, 2)).toBe(true)
		expect(world.isVisibleTo(lit, 2)).toBe(false)
		expect(world.isVisibleTo(lantern, 2)).toBe(false) // out of their sight, not faded
		order(world, [far], { type: 'move', point: { x: 26.5, z: 32 } })
		run(world, 3)
		expect(world.isVisibleTo(lit, 2)).toBe(true)
	})
})

describe('a tower', () => {
	it.each(['gibbetlight', 'slagspout', 'impaler', 'watchingtree', 'gazingskull'])('%s shoots who comes near', async (id) => {
		await start(races.find((race) => PLOTS[race].tower.id === id)!)
		put(id, 30)
		const foe = put('kilnback', 35, 32, 2)
		order(world, [foe], { type: 'hold' })
		run(world, 6)
		expect(foe.health).toBeLessThan(foe.maxHealth)
	})
})

describe('a markstone', () => {
	it('is held by whoever stands by it: seen from, paid by, and mended by', async () => {
		await start('windhollow')
		const stone = world.spawn('markstone', { at: { x: 30, z: 30 }, owner: 0, name: 'northstone' })
		const guard = put('gustcleaver', 33, 30)
		guard.health = 200
		const gold = world.player(1).resources.gold
		run(world, BASE_RULE.markstone.time + 12)
		expect(captureOf(world, 'northstone')?.owner).toBe(1)
		expect(stone.owner).toBe(1)
		expect(world.player(1).resources.gold).toBeGreaterThan(gold)
		expect(guard.health).toBeGreaterThan(220)
	})
})

describe('an engine', () => {
	it('takes a building down that a bolt hardly scratches', async () => {
		await start('brinehold')
		const hits = (id: Folk) => {
			const [foe, wall] = [put(id, 20), put('cinderstore', 24, 32, 2)]
			world.damage(wall, 100, foe, { attack: true })
			const lost = wall.maxHealth - wall.health
			world.kill(wall)
			return lost
		}
		expect(FIGHTERS.conchbreaker.role).toBe('siege')
		expect(hits('conchbreaker')).toBeGreaterThan(hits('barbcaster') * 2)
	})
})
