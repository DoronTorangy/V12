/**
 * Who gathers what (features-plan C5): a worker of some kinds of resource only (`harvester.ids`), and the game's
 * `canHarvest` hook over it, asked as it is told to and of what it goes on to by itself
 */
import { messageSent, resourcesDeposited } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	canHarvest,
	canPlaceStructure,
	createWorld,
	defineHook,
	gathers,
	loadWorld,
	saveWorld,
	type Rules,
	type UnitTypeDef,
	type World,
	underConstruction,
	deposit
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const fixture = fixtureGame()
const worker = fixture.units.find((def) => def.id === 'worker')!

/** The fixture game with a worker of gold alone, one of lumber alone, and a shrine that goes up on a gold mine */
const game: Rules = {
	...fixture,
	units: [
		...fixture.units,
		{
			...worker,
			id: 'miner',
			harvester: { capacity: 10, gatherTime: 1, ids: ['gold'] }
		},
		{
			...worker,
			id: 'chopper',
			builds: undefined,
			harvester: { capacity: 10, gatherTime: 1, ids: ['lumber'] }
		},
		// goes up on a gold mine, and takes in its gold
		{
			id: 'shrine',
			name: 'Shrine',
			kind: 'building',
			radius: 2,
			footprint: { w: 4, d: 4 },
			stats: { health: 800 },
			sight: 8,
			builtOn: 'gold',
			dropOff: ['gold'],
			gatherers: 3,
			buildTime: 10
		},
		// goes up on its own
		{ ...fixture.units.find((def) => def.id === 'supply')!, id: 'pyre', name: 'Pyre', buildsItself: true, buildTime: 10 },
		{ ...worker, id: 'summoner', builds: ['pyre', 'supply'] }
	] as UnitTypeDef[]
}

async function worldWith(): Promise<World> {
	const world = await createWorld({
		terrain: flatTerrain(48),
		rules: game,
		seed: 1,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
	world.spawn('hall', PLAYER, { x: 20, z: 20 })
	return world
}

const harvest = (world: World, worker: number, target: number) =>
	world.issue({ type: 'order', player: PLAYER, entities: [worker], order: { type: 'harvest', target } })

describe('who gathers what', () => {
	it('a worker of some kinds gathers those and nothing else, and the player is told', async () => {
		const world = await worldWith()
		const mine = world.spawn('mine', NEUTRAL, { x: 30, z: 20 })
		const tree = world.spawn('tree', NEUTRAL, { x: 14, z: 20 })
		const miner = world.spawn('miner', PLAYER, { x: 24, z: 24 })
		const chopper = world.spawn('chopper', PLAYER, { x: 24, z: 25 })
		const told: string[] = []
		world.events.on(messageSent, ({ player, message }) => player === PLAYER && told.push(message.key))
		world.step()
		expect([
			canHarvest(world, miner, mine),
			canHarvest(world, miner, tree),
			canHarvest(world, chopper, tree),
			canHarvest(world, chopper, mine)
		]).toEqual([true, false, true, false])
		harvest(world, miner.id, tree.id)
		harvest(world, chopper.id, mine.id)
		world.step()
		expect([miner.currentOrder?.type, chopper.currentOrder?.type]).toEqual([undefined, undefined])
		expect(told).toEqual(['cannotGather', 'cannotGather'])
		harvest(world, miner.id, mine.id)
		harvest(world, chopper.id, tree.id)
		run(world, 30, () => world.player(PLAYER).resources.gold > 1000 && world.player(PLAYER).resources.lumber > 1000)
		expect(world.player(PLAYER).resources.gold).toBeGreaterThan(1000)
		expect(world.player(PLAYER).resources.lumber).toBeGreaterThan(1000)
		expect([gathers(miner.def, 'gold'), gathers(miner.def, 'lumber'), gathers(world.registry.unit('worker'), 'lumber')]).toEqual([true, false, true])
	})

	it('is the canHarvest hook’s to refuse, saying why, and what is refused is passed over for the next one', async () => {
		const world = await worldWith()
		const near = world.spawn('mine', NEUTRAL, { x: 28, z: 20 })
		const far = world.spawn('mine', NEUTRAL, { x: 20, z: 32 })
		// the mine next to the hall is not the player's to gather
		world.hooks.add(
			defineHook({
				hook: 'canHarvest',
				id: 'test.cursed',
				run(_world, event) {
					if (event.source === near) {
						event.cancelled = true
						event.reason = { key: 'cursed' }
					}
				}
			})
		)
		const worker = world.spawn('worker', PLAYER, { x: 24, z: 24 })
		const told: string[] = []
		world.events.on(messageSent, ({ player, message }) => player === PLAYER && told.push(message.key))
		world.step()
		harvest(world, worker.id, near.id)
		world.step()
		expect(told).toEqual(['cursed'])
		harvest(world, worker.id, far.id)
		far.get(deposit)!.amount = 5
		run(world, 40, () => !far.alive)
		// the far one used up: the near one, full and closer than any, is not gone on to
		run(world, 10)
		expect(far.alive).toBe(false)
		expect(near.get(deposit)!.amount).toBe(near.def.resource!.amount)
		expect(worker.currentOrder?.init.target).not.toBe(near.id)
	})
})

describe('a building on a resource', () => {
	it('goes up only on a resource of its kind, of its very ground, and nothing else goes up there', async () => {
		const world = await worldWith()
		const mine = world.spawn('mine', NEUTRAL, { x: 34, z: 20 })
		const shrine = world.registry.unit('shrine')
		expect(canPlaceStructure(world, shrine, mine.pos, PLAYER)).toBe(true)
		expect(canPlaceStructure(world, shrine, { x: mine.pos.x + 1, z: mine.pos.z }, PLAYER)).toBe(false)
		expect(canPlaceStructure(world, shrine, { x: 10, z: 36 }, PLAYER)).toBe(false)
		const built = world.spawn('shrine', PLAYER, mine.pos)
		expect([mine.get(deposit)!.under, built.on]).toEqual([built.id, mine.id])
		expect(canPlaceStructure(world, shrine, mine.pos, ENEMY)).toBe(false)
		expect(canPlaceStructure(world, world.registry.unit('supply'), mine.pos, PLAYER)).toBe(false)
		// and when it falls the mine is free again, its ground its own
		world.kill(built)
		expect(mine.get(deposit)!.under).toBeUndefined()
		expect(canPlaceStructure(world, shrine, mine.pos, ENEMY)).toBe(true)
		expect(canPlaceStructure(world, world.registry.unit('supply'), mine.pos, PLAYER)).toBe(false)
	})

	it('makes the resource its owner’s alone, gathered from round it and handed in on the spot, so many at once', async () => {
		const world = await worldWith()
		const mine = world.spawn('mine', NEUTRAL, { x: 34, z: 20 })
		world.spawn('shrine', PLAYER, mine.pos)
		const theirs = world.spawn('worker', ENEMY, { x: 30, z: 28 })
		expect(canHarvest(world, theirs, mine)).toBe(false)
		const miners = [0, 1, 2, 3].map((i) => world.spawn('miner', PLAYER, { x: 26 + i, z: 26 }))
		for (const miner of miners) expect(canHarvest(world, miner, mine)).toBe(true)
		world.step()
		const deposits: { x: number; z: number }[] = []
		world.events.on(resourcesDeposited, ({ entity }) => deposits.push({ x: entity.pos.x, z: entity.pos.z }))
		world.issue({ type: 'order', player: PLAYER, entities: miners.map((miner) => miner.id), order: { type: 'harvest', target: mine.id } })
		run(world, 20)
		// three at work round it, none inside, every load handed in where it was gathered, the fourth waiting its turn
		expect(miners.filter((miner) => miner.hidden)).toHaveLength(0)
		expect(mine.get(deposit)!.occupants).toBe(3)
		expect(deposits.length).toBeGreaterThan(6)
		for (const at of deposits) expect(Math.max(Math.abs(at.x - mine.pos.x), Math.abs(at.z - mine.pos.z))).toBeLessThan(3.5)
		expect(world.player(PLAYER).resources.gold).toBeGreaterThan(1000)
	})

	it('is clicked for the resource under it: a right-click on it sends its owner’s workers to gather there', async () => {
		const world = await worldWith()
		const mine = world.spawn('mine', NEUTRAL, { x: 34, z: 20 })
		const built = world.spawn('shrine', PLAYER, mine.pos)
		const miner = world.spawn('miner', PLAYER, { x: 28, z: 26 })
		const theirs = world.spawn('worker', ENEMY, { x: 30, z: 28 })
		world.step()
		const smart = (player: number, unit: { id: number }) =>
			world.issue({ type: 'smart', player, entities: [unit.id], point: { x: built.pos.x, z: built.pos.z }, target: built.id, queue: false })
		smart(PLAYER, miner)
		world.step()
		expect(miner.currentOrder).toMatchObject({ type: 'harvest', init: { target: mine.id } })
		// not for whoever may not gather there
		smart(ENEMY, theirs)
		world.step()
		expect(theirs.currentOrder?.type).not.toBe('harvest')
	})

	it('goes down with the resource used up, and is kept by a save', async () => {
		const world = await worldWith()
		const mine = world.spawn('mine', NEUTRAL, { x: 34, z: 20 })
		const built = world.spawn('shrine', PLAYER, mine.pos)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(loaded.get(mine.id)!.get(deposit)!.under).toBe(built.id)
		expect(loaded.get(built.id)!.on).toBe(mine.id)
		const miner = world.spawn('miner', PLAYER, { x: 28, z: 26 })
		mine.get(deposit)!.amount = 10
		world.step()
		world.issue({ type: 'order', player: PLAYER, entities: [miner.id], order: { type: 'harvest', target: mine.id } })
		run(world, 20, () => !mine.alive)
		expect([mine.alive, built.alive]).toEqual([false, false])
	})
})

describe('a building that goes up on its own', () => {
	it('leaves its builder free once put down, goes up as with one builder, and takes no help', async () => {
		const world = await worldWith()
		const summoner = world.spawn('summoner', PLAYER, { x: 30, z: 30 })
		const helper = world.spawn('summoner', PLAYER, { x: 31, z: 31 })
		world.step()
		world.issue({ type: 'order', player: PLAYER, entities: [summoner.id], order: { type: 'build', unitType: 'pyre', point: { x: 34, z: 34 } } })
		run(world, 10, () => [...world.entities.values()].some((entity) => entity.def.id === 'pyre'))
		const pyre = [...world.entities.values()].find((entity) => entity.def.id === 'pyre')!
		run(world, 0.5)
		expect(summoner.currentOrder).toBeUndefined()
		world.issue({ type: 'order', player: PLAYER, entities: [helper.id], order: { type: 'construct', target: pyre.id } })
		world.step()
		expect(helper.currentOrder?.type).not.toBe('construct')
		// done in its build time, by itself
		run(world, 9)
		expect(underConstruction(pyre)).toBeDefined()
		run(world, 1.5)
		expect(underConstruction(pyre)).toBeUndefined()
		expect(pyre.health).toBe(pyre.maxHealth)
	})
})
