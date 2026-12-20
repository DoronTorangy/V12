/**
 * The Black Dragon (`src/examples/showcase/dragon`), tested with no page: its abilities, the brain that plays it, and
 * the tuning the example's card changes while it fights
 */
import { abilityCast, createWorldFromMap, damaged, type Entity, entityDied, hasBuff, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { ENEMY, PLAYER, UNIT } from '../src/examples/common/units'
import { TREE } from '../src/examples/nature/grass'
import { RTS } from '../src/examples/rts/data'
import { DRAGON_BUFF } from '../src/examples/showcase/dragon/abilities'
import { dragonBrain } from '../src/examples/showcase/dragon/brain'
import { dragonCharge, dragonExample, dragonReset, LAIR } from '../src/examples/showcase/dragon/index'
import { defaultTuning, DRAGON_DIALS, type DragonTuning, tuneDragon, tuningOf } from '../src/examples/showcase/dragon/tuning'
import { DRAGON_ABILITY, DRAGON_UNIT } from '../src/examples/showcase/dragon/units'
import { game } from '../src/game'

/** The example's world: started as its page starts it, or bare (nothing on its field, nobody playing the dragon) */
async function worldOf(started: boolean): Promise<World> {
	const map = await dragonExample.map!()
	const world = await createWorldFromMap({ map, rules: game.toRules(), seed: 1 })
	if (started) await dragonExample.start!(world, { map, player: PLAYER })
	return world
}

const dragonOf = (world: World): Entity => [...world.units.values()].find((unit) => unit.alive && unit.def.id === DRAGON_UNIT.showcaseDragon)!

/** A command of the example's sent as its card sends it */
const send = (world: World, command: object): void => world.issue({ ...command, player: PLAYER } as never)
const tune = (world: World, setting: keyof DragonTuning, value: number): void => send(world, tuneDragon.make({ setting, value }))

/** What the dragon did over a fight the party charged into: the abilities it cast, its shots that landed, the orders it was on */
async function fight(seconds: number, prepare: (world: World) => void = () => {}) {
	const world = await worldOf(true)
	const dragon = dragonOf(world)
	const casts: string[] = []
	let shots = 0
	const orders = new Set<string>()
	world.events.on(abilityCast, ({ caster, ability }) => caster === dragon && casts.push(ability.id))
	world.events.on(damaged, (hit) => hit.source === dragon && hit.attack && shots++)
	prepare(world)
	send(world, dragonCharge.make({}))
	for (let quarter = 0; quarter < seconds * 4 && dragon.alive; quarter++) {
		run(world, 0.25)
		if (dragon.orders[0]) orders.add(dragon.orders[0].type)
	}
	return { world, casts, shots, orders }
}

describe('the dragon’s abilities', () => {
	/** The dragon alone on its field, facing south, and so many footmen in a column before it, the first nearest */
	async function column(count: number) {
		const world = await worldOf(false)
		const dragon = world.spawn(DRAGON_UNIT.showcaseDragon, { at: LAIR, owner: ENEMY, facing: Math.PI })
		const footmen = Array.from({ length: count }, (_, i) => world.spawn(UNIT.footman, { at: { x: LAIR.x, z: LAIR.z - 6 - i * 1.1 }, owner: PLAYER }))
		for (const footman of footmen) world.issue({ type: 'stop', player: PLAYER, entities: [footman.id] })
		// (a moment for each side to see the other: an order at what its player does not know of is refused)
		run(world, 0.2)
		return { world, dragon, footmen }
	}
	const cast = (world: World, dragon: Entity, ability: string, at: { x: number; z: number }, target?: Entity) =>
		world.issue({ type: 'cast', player: ENEMY, entities: [dragon.id], ability, point: { x: at.x, z: at.z }, ...(target && { target: target.id }) })

	it('its fire sets who it hits alight, and three more standing behind them', async () => {
		const { world, dragon, footmen } = await column(6)
		world.issue({ type: 'attack', player: ENEMY, entities: [dragon.id], point: { ...footmen[0]!.pos }, target: footmen[0]!.id })
		// one shot: the time it takes to wind up and fly
		run(world, 1.3)
		const alight = footmen.filter((footman) => hasBuff(footman, DRAGON_BUFF.scorched))
		expect(alight).toContain(footmen[0])
		expect(alight).toHaveLength(4)
	})

	it('Execution carries its target off and kills it, whatever its health', async () => {
		const { world, dragon } = await column(0)
		const knight = world.spawn(UNIT.knight, { at: { x: LAIR.x, z: LAIR.z - 6 }, owner: PLAYER })
		const deaths: Entity[] = []
		world.events.on(entityDied, ({ entity, killer }) => killer === dragon && deaths.push(entity))
		run(world, 0.2)
		cast(world, dragon, DRAGON_ABILITY.dragonExecution, knight.pos, knight)
		run(world, 1)
		expect(hasBuff(knight, DRAGON_BUFF.seized)).toBe(true)
		run(world, 2)
		expect(deaths).toEqual([knight])
	})

	it('Wing Shield wraps it for a few seconds, then throws back who stands close', async () => {
		const { world, dragon } = await column(0)
		const close = world.spawn(UNIT.footman, { at: { x: LAIR.x + 3, z: LAIR.z }, owner: PLAYER })
		const away = () => Math.hypot(close.pos.x - dragon.pos.x, close.pos.z - dragon.pos.z)
		const before = away()
		cast(world, dragon, DRAGON_ABILITY.dragonWingShield, dragon.pos)
		run(world, 0.5)
		expect(hasBuff(dragon, DRAGON_BUFF.wingShield)).toBe(true)
		// the farthest it is thrown as the wings open (it walks back at the dragon after)
		let thrown = 0
		for (let tenth = 0; tenth < 50; tenth++) {
			run(world, 0.1)
			thrown = Math.max(thrown, away())
		}
		expect(hasBuff(dragon, DRAGON_BUFF.wingShield)).toBe(false)
		expect(thrown).toBeGreaterThan(before + 3)
	})

	it('Hell on Earth burns the trees down and hurts the buildings in its circle', async () => {
		const { world, dragon } = await column(0)
		const at = { x: LAIR.x, z: LAIR.z - 9 }
		const trees = [-2, 0, 2].map((dx) => world.spawn(TREE, { at: { x: at.x + dx + 0.5, z: at.z + 2.5 }, owner: 0 }))
		const farm = world.spawn(RTS.farm, { at: { x: at.x, z: at.z - 2 }, owner: PLAYER })
		cast(world, dragon, DRAGON_ABILITY.dragonHellOnEarth, at)
		// its wind-up, the eight seconds it burns, and the trees it lit burning down
		run(world, 40)
		expect(trees.filter((tree) => tree.alive)).toEqual([])
		expect(farm.health).toBeLessThan(farm.maxHealth)
	})
})

describe('the dragon’s brain', () => {
	it('shoots, steps back from who comes close, calls its brood, burns the ground and carries someone off', async () => {
		const { casts, shots, orders } = await fight(60)
		expect(shots).toBeGreaterThan(5)
		expect(orders).toContain('move')
		for (const ability of [DRAGON_ABILITY.dragonCallBrood, DRAGON_ABILITY.dragonHellOnEarth, DRAGON_ABILITY.dragonExecution])
			expect(casts).toContain(ability)
	})

	it('wraps itself in its wings when it is crowded', async () => {
		const world = await worldOf(false)
		const dragon = world.spawn(DRAGON_UNIT.showcaseDragon, { at: LAIR, owner: ENEMY })
		// four at its sides, close enough to crowd it
		for (const [dx, dz] of [
			[3, 0],
			[-3, 0],
			[0, 3],
			[0, -3]
		] as const)
			world.spawn(UNIT.footman, { at: { x: LAIR.x + dx, z: LAIR.z + dz }, owner: PLAYER })
		const casts: string[] = []
		world.events.on(abilityCast, ({ caster, ability }) => caster === dragon && casts.push(ability.id))
		world.computers.seat(ENEMY, { brain: dragonBrain })
		run(world, 3)
		expect(casts[0]).toBe(DRAGON_ABILITY.dragonWingShield)
	})

	it('casts nothing that is switched off', async () => {
		const { casts, shots } = await fight(45, (world) => {
			for (const ability of ['callsBrood', 'hellOnEarth', 'execution', 'wingShield'] as const) tune(world, ability, 0)
		})
		expect(casts).toEqual([])
		expect(shots).toBeGreaterThan(5)
	})

	it('stands its ground when it is not to keep its distance', async () => {
		const { orders, shots } = await fight(30, (world) => tune(world, 'keepsAway', 0))
		expect(orders).not.toContain('move')
		expect(shots).toBeGreaterThan(5)
	})
})

describe('the dragon’s tuning', () => {
	it('is changed by its command: a switch by 0 or 1, a dial within its bounds, anything else left alone', async () => {
		const world = await worldOf(true)
		expect(tuningOf(world)).toEqual(defaultTuning())
		tune(world, 'execution', 0)
		tune(world, 'distance', 99)
		tune(world, 'finishShots', -4)
		send(world, tuneDragon.make({ setting: 'nothing', value: 1 }))
		run(world, 0.1)
		expect(tuningOf(world)).toEqual({
			...defaultTuning(),
			execution: false,
			distance: DRAGON_DIALS.distance.max,
			finishShots: DRAGON_DIALS.finishShots.min
		})
	})

	it('is kept as the fight is started again, the dragon whole and a new one', async () => {
		const world = await worldOf(true)
		const first = dragonOf(world)
		tune(world, 'hellOnEarth', 0)
		send(world, dragonCharge.make({}))
		run(world, 20)
		send(world, dragonReset.make({}))
		run(world, 0.1)
		const again = dragonOf(world)
		expect(again).not.toBe(first)
		expect(again.health).toBe(again.maxHealth)
		expect(tuningOf(world)).toEqual({ ...defaultTuning(), hellOnEarth: false })
	})
})
