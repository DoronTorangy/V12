/**
 * Economy, tech, items and heroes with hooks where they decide (item 71): what something requires, upgrades that do
 * more than stats, deposits, supply, upkeep, buying, picking up and putting down, experience, points, learning, loot,
 * what was made, and how fast structures go up
 */
import { messageSent, resourcesDeposited, supplyOf } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	buy,
	canLearn,
	createItem,
	createWorld,
	defineHook,
	dropOnGround,
	type Rules,
	type RuleSettingsInit,
	grantXp,
	LocalSession,
	pickUp,
	requirementRefusal,
	unlockRefusal,
	type UnitTypeDef,
	type World,
	slotsOf,
	underConstruction,
	productionOf,
	heroOf,
	heroOfState,
	heroesPack
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** The fixture game, its archers asking for an altar and with a shop that sells its items */
function fixture(): Rules {
	const game = fixtureGame()
	game.units.find((def) => def.id === 'archer')!.requires = ['altar']
	const shop: UnitTypeDef = {
		...game.units.find((def) => def.id === 'altar')!,
		id: 'shop',
		name: 'Shop',
		trains: undefined,
		revives: undefined,
		sells: ['sword', 'potion']
	}
	return { ...game, units: [...game.units, shop] }
}

/** A fixture world with rules and changes of a test's own, rich enough to buy anything */
const worldWith = (rules: RuleSettingsInit = {}, game: Partial<Rules> = {}) =>
	createWorld({
		terrain: flatTerrain(64),
		rules: { ...fixture(), ...game, settings: rules },
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 5000, lumber: 5000 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 5000, lumber: 5000 } }
		]
	})

/** Every message the player was told from now on, by key */
function told(world: World) {
	const keys: string[] = []
	world.events.on(messageSent, ({ player, message }) => player === PLAYER && keys.push(message.key))
	return keys
}

const train = (world: World, building: number, unitType: string) => world.issue({ type: 'train', player: PLAYER, building, unitType })

describe('what something requires', () => {
	it('is the requirement hook’s to change, and the player’s screen is told what it decided', async () => {
		const world = await worldWith()
		const barracks = world.spawn('barracks', PLAYER, { x: 20, z: 20 })
		world.spawn('supply', PLAYER, { x: 30, z: 20 })
		world.spawn('hall', PLAYER, { x: 40, z: 40 })
		const session = new LocalSession(world, PLAYER)
		run(world, 0.2)
		// soldiers locked until the game says, archers free of their altar
		let soldiersLocked = true
		world.hooks.add(
			defineHook({
				hook: 'requirement',
				id: 'test.locks',
				run(_world, event) {
					if (event.id === 'soldier' && soldiersLocked) event.cancel({ key: 'lockedForNow' })
					if (event.id === 'archer') event.cancelled = false
				}
			})
		)
		expect(unlockRefusal(world, PLAYER, 'unit', 'soldier', [])?.key).toBe('lockedForNow')
		const unlocks = session.snapshot().players.find((player) => player.id === PLAYER)!.own!.unlocks!
		expect(unlocks.soldier).toMatchObject({ key: 'lockedForNow' })
		expect(unlocks.archer).toBeNull()
		// the screen's rule, on what it was told
		expect(requirementRefusal(['altar'], { tech: [], unlocks }, 'archer')).toBeUndefined()
		expect(requirementRefusal([], { tech: [], unlocks }, 'soldier')?.key).toBe('lockedForNow')

		const said = told(world)
		train(world, barracks.id, 'soldier')
		train(world, barracks.id, 'archer')
		run(world, 0.1)
		expect(said).toContain('lockedForNow')
		expect(productionOf(barracks)!.queue.map((item) => item.id)).toEqual(['archer'])
		soldiersLocked = false
		train(world, barracks.id, 'soldier')
		run(world, 0.1)
		expect(productionOf(barracks)!.queue.map((item) => item.id)).toEqual(['archer', 'soldier'])
	})
})

describe('research', () => {
	it('does more than stats in code, to the units there are and to those that come, for the units a function picks', async () => {
		const given: string[] = []
		const upgrades = (fixtureGame().upgrades ?? []).map((def) =>
			def.id === 'armour'
				? {
						...def,
						researchTime: 1,
						effects: [{ stats: { attackDamage: 7 }, units: (unit: { id: string }) => unit.id === 'soldier' }],
						apply: (_world: World, entity: { def: { id: string } }, level: number) => void given.push(`${entity.def.id}@${level}`)
					}
				: def
		)
		const world = await worldWith({}, { upgrades })
		const barracks = world.spawn('barracks', PLAYER, { x: 30, z: 30 })
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const archer = world.spawn('archer', PLAYER, { x: 12, z: 10 })
		const damage = [soldier, archer].map((unit) => world.registry.unit(unit.def.id).stats.attackDamage)
		world.issue({ type: 'research', player: PLAYER, building: barracks.id, upgrade: 'armour' })
		run(world, 1.5)
		expect(world.player(PLAYER).upgrades.get('armour')).toBe(1)
		expect(given).toEqual(expect.arrayContaining(['soldier@1', 'archer@1']))
		const later = world.spawn('soldier', PLAYER, { x: 14, z: 10 })
		expect(given).toContain(`soldier@1`)
		expect(given.filter((entry) => entry === 'soldier@1')).toHaveLength(2)
		const { statsOf } = await import('@v12-engine/engine')
		expect(statsOf(world, later).attackDamage).toBe(damage[0]! + 7)
		expect(statsOf(world, archer).attackDamage).toBe(damage[1])
	})
})

describe('the economy', () => {
	it('takes deposits as the game says, and supply and upkeep by its rules', async () => {
		const world = await worldWith({
			// summons and the like: soldiers take no supply here
			supply: { of: (_world, entity) => (entity.def.id === 'soldier' ? 0 : supplyOf(entity.def)) },
			economy: { upkeep: () => ({ tier: 9, name: 'Test upkeep', income: 1 }) }
		})
		world.hooks.add(defineHook({ hook: 'beforeDeposit', id: 'test.double', run: (_world, event) => void (event.amount *= 2) }))
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const mine = world.spawn('mine', NEUTRAL, { x: 30, z: 20 })
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const worker = world.spawn('worker', PLAYER, { x: 25, z: 22 })
		const deposits: number[] = []
		world.events.on(resourcesDeposited, ({ amount }) => deposits.push(amount))
		// a tick for the worker to see the mine: what nobody has seen cannot be gathered from
		world.step()
		world.issue({ type: 'order', player: PLAYER, entities: [worker.id], order: { type: 'harvest', target: mine.id } })
		run(world, 30, () => deposits.length > 0)
		expect(deposits[0]).toBe(2 * world.registry.unit('worker').harvester!.capacity)
		expect(hall.alive).toBe(true)
		run(world, 0.2)
		// the worker's supply, not the soldier's
		expect(world.player(PLAYER).supplyUsed).toBe(world.registry.unit('worker').supply ?? 0)
		expect(new LocalSession(world, PLAYER).snapshot().players.find((player) => player.id === PLAYER)!.own!.upkeep.name).toBe('Test upkeep')
	})

	it('raises structures as fast as its rules say', async () => {
		const quick = await worldWith({ production: { buildRate: () => 10 } })
		const plain = await worldWith()
		const raise = (world: World) => {
			const site = world.spawn('supply', PLAYER, { x: 20, z: 20 }, { underConstruction: true })
			underConstruction(site)!.builders = 1
			world.step()
			return underConstruction(site)?.progress ?? 1
		}
		expect(raise(quick)).toBeCloseTo(raise(plain) * 10)
	})
})

describe('items', () => {
	async function shopWorld() {
		const world = await worldWith()
		const shop = world.spawn('shop', PLAYER, { x: 20, z: 20 })
		const hero = world.spawn('hero', PLAYER, { x: 22, z: 22 })
		run(world, 0.1)
		return { world, shop, hero }
	}

	it('are bought at what the game says, or not at all', async () => {
		const { world, shop, hero } = await shopWorld()
		let refuse = false
		world.hooks.add(
			defineHook({
				hook: 'beforeBuy',
				id: 'test.discount',
				run(_world, event) {
					event.cost = { gold: 1 }
					if (refuse) {
						event.cancelled = true
						event.reason = { key: 'notForYou' }
					}
				}
			})
		)
		const gold = world.player(PLAYER).resources.gold
		expect(buy(world, shop, 'potion', PLAYER, hero)).toBe(true)
		expect(world.player(PLAYER).resources.gold).toBe(gold - 1)
		const said = told(world)
		refuse = true
		expect(buy(world, shop, 'potion', PLAYER, hero)).toBe(false)
		run(world, 0.05)
		expect(said).toContain('notForYou')
	})

	it('are picked up and put down as the game allows, and keep state of their own', async () => {
		const { world, hero } = await shopWorld()
		world.hooks.add(defineHook({ hook: 'beforePickUp', id: 'test.cursed', run: (_world, event) => void (event.cancelled = event.item === 'sword') }))
		world.hooks.add(
			defineHook({ hook: 'beforeDrop', id: 'test.bound', run: (_world, event) => void (event.cancelled = event.item.data?.bound === true) })
		)
		const sword = dropOnGround(world, createItem(world, 'sword'), hero.pos)
		const potion = dropOnGround(world, createItem(world, 'potion'), hero.pos)
		expect(pickUp(world, hero, sword.id)).toBe(false)
		expect(pickUp(world, hero, potion.id)).toBe(true)
		const carried = slotsOf(hero)!.find((item) => item?.item === 'potion')!
		carried.data = { bound: true }
		world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'drop', item: carried.id, point: { x: 23, z: 22 } } })
		run(world, 1)
		expect(slotsOf(hero)!.some((item) => item?.id === carried.id)).toBe(true)
	})

	it('drop from what dies as its code decides', async () => {
		const world = await worldWith(
			{},
			{
				units: fixture().units.map((def) =>
					def.id === 'creep'
						? {
								...def,
								drops: (_world: World, _entity: unknown, killer?: { def: { id: string } }) => (killer?.def.id === 'hero' ? ['sword'] : [])
							}
						: def
				)
			}
		)
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 10 })
		const soldier = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
		const one = world.spawn('creep', ENEMY, { x: 30, z: 30 })
		const two = world.spawn('creep', ENEMY, { x: 32, z: 30 })
		world.damage(one, 1e6, hero)
		world.damage(two, 1e6, soldier)
		run(world, 0.1)
		expect(world.items.map((item) => item.item)).toEqual(['sword'])
	})
})

describe('heroes', () => {
	it('get experience, points and abilities as the game says', async () => {
		const world = await worldWith({}, { packs: [heroesPack({ pointsForLevel: (level) => (level === 2 ? 2 : 1) })] })
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 12, z: 10 })
		world.hooks.add(defineHook({ hook: 'beforeXp', id: 'test.slayer', run: (_world, event) => void (event.from && (event.amount *= 2)) }))
		grantXp(world, hero, 10)
		expect(heroOf(hero)!.xp).toBe(10)
		const before = heroOf(hero)!.xp
		world.damage(enemy, 1e6, hero)
		run(world, 0.1)
		const worth = world.settings.heroes.killXp(world, enemy)
		expect(heroOf(hero)!.xp).toBe(before + worth * 2)
		grantXp(world, hero, world.settings.heroes.xpForLevel(2))
		expect(heroOf(hero)!.level).toBeGreaterThanOrEqual(2)
		// a point at level 1, two at level 2
		expect(heroOf(hero)!.points).toBeGreaterThanOrEqual(3)

		const ability = hero.def.hero!.learns[0]
		expect(canLearn(world, hero, ability)).toBe(true)
		world.hooks.add(defineHook({ hook: 'canLearn', id: 'test.locked', run: (_world, event) => void (event.cancelled = true) }))
		expect(canLearn(world, hero, ability)).toBe(false)
		const learnable = heroOfState(new LocalSession(world, PLAYER).snapshot().entities.find((entity) => entity.id === hero.id)!)!.learnable!
		expect(learnable.every((entry) => !entry.available)).toBe(true)
	})
})

describe('what was made', () => {
	it('is the produced hook’s to hear of, the unit made with it', async () => {
		const world = await worldWith()
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		// room for them
		world.spawn('supply', PLAYER, { x: 32, z: 20 })
		// the supply they give is counted on the next tick
		run(world, 0.2)
		const made: string[] = []
		world.hooks.add(
			defineHook({ hook: 'produced', id: 'test.made', run: (_world, event) => void made.push(`${event.kind}:${event.id}:${event.unit?.def.id}`) })
		)
		train(world, hall.id, 'worker')
		run(world, 30, () => made.length > 0)
		expect(made).toEqual(['unit:worker:worker'])
	})
})
