/**
 * The tech tree: what a unit, a building or a level of research requires, a hall upgraded where it stands into a keep
 * that still counts as a hall, and the tech lost with the building that gave it
 */
import { messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { constructionSite, type Rules, LocalSession, productionOf, techOf, upgradesOf, type World } from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/**
 * The fixture game with a tree of its own: archers need an altar, a shop needs a keep, the keep goes on to a castle
 * (a third tier), and the armour upgrade's second level needs a keep
 */
function game(): Rules {
	const fixture = fixtureGame()
	const unit = (id: string) => fixture.units.find((def) => def.id === id)!
	unit('archer').requires = ['altar']
	unit('worker').builds = [...unit('worker').builds!, 'shop']
	unit('keep').upgradesTo = 'castle'
	fixture.upgrades![0].requires = [[], ['keep']]
	const shop = { ...unit('supply'), id: 'shop', name: 'Shop', supplyGiven: undefined, requires: ['keep'] }
	const castle = {
		...unit('keep'),
		id: 'castle',
		name: 'Castle',
		stats: { health: 2500, armor: 10 },
		provides: ['hall', 'keep'],
		upgradesTo: undefined
	}
	return { ...fixture, units: [...fixture.units, shop, castle] }
}

/** What the player was told, by key and the units named */
type Told = { key: string; units?: string[] }

const setup = async () => {
	const world = await testWorld(game())
	const hall = world.spawn('hall', PLAYER, { x: 12, z: 24 })
	world.spawn('supply', PLAYER, { x: 12, z: 32 })
	const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
	const worker = world.spawn('worker', PLAYER, { x: 18, z: 28 })
	const messages: Told[] = []
	world.events.on(messageSent, ({ player, message }) => {
		if (player === PLAYER)
			messages.push({ key: message.key, ...(message.params?.units !== undefined && { units: message.params.units as string[] }) })
	})
	run(world, 0.1)
	return { world, hall, barracks, worker, messages }
}

const gold = (world: World) => world.player(PLAYER).resources.gold

describe('tech tree', () => {
	it('units need their buildings', async () => {
		const { world, barracks, messages } = await setup()
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'archer' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(0)
		expect(messages).toEqual([{ key: 'requires', units: ['altar'] }])
		expect(gold(world)).toBe(1000)

		const altar = world.spawn('altar', PLAYER, { x: 32, z: 24 }, { underConstruction: true })
		run(world, 0.1)
		// not while it is being built
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'archer' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(0)
		altar.remove(constructionSite)
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'archer' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(1)
	})

	it('buildings need their buildings', async () => {
		const { world, worker, messages } = await setup()
		order(world, [worker], { type: 'build', unitType: 'shop', point: { x: 30, z: 34 } })
		run(world, 10, () => world.tick > 5 && worker.orders.length === 0)
		expect(messages).toEqual([{ key: 'requires', units: ['keep'] }])
		expect([...world.entities.values()].some((e) => e.def.id === 'shop')).toBe(false)
		expect(gold(world)).toBe(1000)
	})

	it('a hall is upgraded where it stands, and a keep still counts as a hall', async () => {
		const { world, hall, worker } = await setup()
		const mine = world.spawn('mine', NEUTRAL, { x: 12, z: 12 })
		world.step()
		order(world, [worker], { type: 'harvest', target: mine.id })
		hall.health = 1000
		world.issue({ type: 'upgradeBuilding', player: PLAYER, building: hall.id })
		world.issue({ type: 'upgradeBuilding', player: PLAYER, building: hall.id })
		run(world, 0.1)
		expect(productionOf(hall)!.queue).toHaveLength(1)
		// the keep's price, once
		expect(gold(world)).toBe(1000 - 300)
		expect(techOf(world, PLAYER).has('keep')).toBe(false)

		const before = gold(world)
		// the keep's build time, 40 seconds
		run(world, 41)
		expect(hall.def.id).toBe('keep')
		// what it was missing, it is still missing: 500 of the hall's 1500, out of the keep's 2000
		expect(hall.maxHealth).toBe(2000)
		expect(hall.health).toBe(1500)
		expect([...techOf(world, PLAYER)].sort()).toEqual(['barracks', 'hall', 'keep', 'supply'])
		// the worker never noticed: it went on bringing gold to it
		expect(gold(world)).toBeGreaterThan(before + 50)
		expect(world.player(PLAYER).supplyCap).toBe(20)

		world.issue({ type: 'upgradeBuilding', player: PLAYER, building: hall.id })
		run(world, 41)
		expect(hall.def.id).toBe('castle')
		// and no further
		world.issue({ type: 'upgradeBuilding', player: PLAYER, building: hall.id })
		run(world, 0.1)
		expect(productionOf(hall)!.queue).toHaveLength(0)
	})

	it('a keep that may become a castle or a citadel turns into the one named, the first where none is (GP6)', async () => {
		const both = game()
		const keep = both.units.find((def) => def.id === 'keep')!
		const castle = both.units.find((def) => def.id === 'castle')!
		keep.upgradesTo = ['castle', 'citadel']
		both.units.push({ ...castle, id: 'citadel', name: 'Citadel', buildTime: 30 })
		const world = await testWorld(both)
		world.player(PLAYER).resources.gold = 5000
		world.player(PLAYER).resources.lumber = 5000
		const keeps = [world.spawn('keep', PLAYER, { x: 12, z: 24 }), world.spawn('keep', PLAYER, { x: 40, z: 40 })]
		run(world, 0.1)
		expect(upgradesOf(keeps[0].def)).toEqual(['castle', 'citadel'])
		// what it cannot turn into is no upgrade at all
		world.issue({ type: 'upgradeBuilding', player: PLAYER, building: keeps[0].id, into: 'barracks' })
		run(world, 0.1)
		expect(productionOf(keeps[0])!.queue).toHaveLength(0)
		world.issue({ type: 'upgradeBuilding', player: PLAYER, building: keeps[0].id, into: 'citadel' })
		world.issue({ type: 'upgradeBuilding', player: PLAYER, building: keeps[1].id })
		run(world, 0.1)
		expect(productionOf(keeps[0])!.queue.map((item) => item.id)).toEqual(['citadel'])
		expect(productionOf(keeps[1])!.queue.map((item) => item.id)).toEqual(['castle'])
		run(world, 45)
		expect(keeps.map((each) => each.def.id)).toEqual(['citadel', 'castle'])
		expect(techOf(world, PLAYER).has('citadel')).toBe(true)
	})

	it('cancelling an upgrade gives the gold back', async () => {
		const { world, hall } = await setup()
		world.issue({ type: 'upgradeBuilding', player: PLAYER, building: hall.id })
		run(world, 5)
		world.issue({ type: 'cancelTrain', player: PLAYER, building: hall.id, index: 0 })
		run(world, 0.1)
		expect(gold(world)).toBe(1000)
		expect(hall.def.id).toBe('hall')
	})

	it('research needs a higher tier for its higher levels', async () => {
		const { world, hall, barracks, messages } = await setup()
		world.issue({ type: 'research', player: PLAYER, building: barracks.id, upgrade: 'armour' })
		// its research time, 20 seconds
		run(world, 21)
		expect(world.player(PLAYER).upgrades.get('armour')).toBe(1)
		world.issue({ type: 'research', player: PLAYER, building: barracks.id, upgrade: 'armour' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(0)
		expect(messages.at(-1)).toEqual({ key: 'requires', units: ['keep'] })

		world.issue({ type: 'upgradeBuilding', player: PLAYER, building: hall.id })
		run(world, 41)
		world.issue({ type: 'research', player: PLAYER, building: barracks.id, upgrade: 'armour' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(1)
	})

	it('losing the building takes the tech with it', async () => {
		const { world, barracks } = await setup()
		const altar = world.spawn('altar', PLAYER, { x: 32, z: 24 })
		run(world, 0.1)
		world.kill(altar)
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'archer' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(0)
	})

	it('tells the player what they have, and nobody else', async () => {
		const { world } = await setup()
		world.spawn('soldier', ENEMY, { x: 20, z: 30 })
		const mine = new LocalSession(world, PLAYER).snapshot()
		expect(mine.players.find((p) => p.id === PLAYER)!.own!.tech.sort()).toEqual(['barracks', 'hall', 'supply'])
		expect(mine.players.find((p) => p.id === ENEMY)!.own).toBeUndefined()
	})
})
