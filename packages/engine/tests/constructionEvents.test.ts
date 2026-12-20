/**
 * Construction in the session (effects plan E1): how a type goes up (`builder`, `self`, `instant`), a type's own rate
 * for its builders, and what the screens are told: a site put down with its build time, built, called off; an upgrade
 * started, called off, and its progress for everyone who sees the building
 */
import { describe, expect, it, vi } from 'vitest'
import {
	constructionOf,
	LocalSession,
	type UnitTypeDef,
	upgradeBuildingCommand,
	underConstruction,
	constructionSite,
	upgradeOf,
	worked,
	messageSent,
	moving,
	setAnchored
} from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const NEUTRAL = 0

const told = (session: LocalSession, ...types: string[]) => session.snapshot().events.filter((event) => types.includes(event.type))

/** A type of the test world's, said otherwise for a test and put back */
function changed(world: Awaited<ReturnType<typeof testWorld>>, id: string, change: Partial<UnitTypeDef>): () => void {
	const def = world.registry.unit(id) as UnitTypeDef
	const before = { ...def }
	Object.assign(def, change)
	return () => {
		for (const key of Object.keys(change)) delete (def as unknown as Record<string, unknown>)[key]
		Object.assign(def, before)
	}
}

describe("the blows of a builder's hammer", () => {
	it('are counted in the order, so that a save and a replay keep them', async () => {
		const world = await testWorld(fixtureGame())
		world.player(PLAYER).resources.gold = 5000
		world.player(PLAYER).resources.lumber = 5000
		const worker = world.spawn('worker', PLAYER, { x: 20, z: 20 })
		const blows: number[] = []
		world.events.on(worked, () => blows.push(world.tick))
		order(world, [worker], { type: 'build', unitType: 'supply', point: { x: 24, z: 20 } })
		run(world, 6)
		const building = worker.orders[0]
		expect(blows.length).toBeGreaterThan(1)
		expect((building?.state as { hammer?: number }).hammer).toEqual(expect.any(Number))
	})
})

describe('a builder on its way to the site', () => {
	it('held up among workers at work round it, walks through them on a second try', async () => {
		const world = await testWorld(fixtureGame())
		world.player(PLAYER).resources.gold = 5000
		world.player(PLAYER).resources.lumber = 5000
		const worker = world.spawn('worker', PLAYER, { x: 20, z: 20 })
		// a ring of workers standing at their work round it, as round a mine: in the way of whoever walks
		const ring = Array.from({ length: 12 }, (_, i) => {
			const angle = (i / 12) * Math.PI * 2
			const other = world.spawn('worker', PLAYER, { x: 20 + Math.cos(angle) * 1, z: 20 + Math.sin(angle) * 1 })
			setAnchored(world, other, true)
			return other
		})
		world.step()
		order(world, [worker], { type: 'build', unitType: 'supply', point: { x: 30, z: 20 } })
		run(world, 15, () => !!(worker.orders[0]?.state as { building?: number } | undefined)?.building)
		expect((worker.orders[0]?.state as { building?: number } | undefined)?.building, 'the site put down').toBeDefined()
		// it is one of the crowd again once there
		expect(worker.get(moving)!.ghost).toBe(false)
		for (const other of ring) expect(other.get(moving)!.ghost).toBe(false)
	})

	it.each([
		// `moveTo` calls a walk stalled under 3 cells from its point arrived, and a build goes on from 3 cells of the site's
		// edge, 0.15 further than that point: a walk ending in between was neither there nor stuck, and walked again for ever
		// (the Bay's farm at (30, 24), its builder at (34.5, 24) across the cliff)
		{ wood: 2, siteX: 26, ends: 'too far off to build' },
		// nearer, it put the site down across the wood, taking it for units in the way, and never got to work on it
		{ wood: 1, siteX: 26, ends: 'near enough to put the site down' },
		{ wood: 2, siteX: 28, ends: 'further off' }
	])('gives up on a site across a wood it cannot walk round, its walk ending $ends', async ({ wood, siteX }) => {
		const world = await testWorld(fixtureGame())
		world.player(PLAYER).resources.gold = 5000
		// a glade shut in by the wood, the builder outside it
		for (let x = 24 - wood; x < 40 + wood; x++)
			for (let z = 10 - wood; z < 30 + wood; z++) if (x < 24 || x >= 40 || z < 10 || z >= 30) world.spawn('tree', NEUTRAL, { x: x + 0.5, z: z + 0.5 })
		const worker = world.spawn('worker', PLAYER, { x: 16, z: 20 })
		const message = vi.fn()
		world.events.on(messageSent, ({ message: said }) => message(said.key))
		world.step()
		order(world, [worker], { type: 'build', unitType: 'supply', point: { x: siteX, z: 20 } })
		run(world, 30, () => worker.orders.length === 0)
		expect(worker.orders, 'the order given up').toEqual([])
		expect(message).toHaveBeenCalledWith('cannotReachSite')
		expect([...world.entities.values()].filter((entity) => entity.def.id === 'supply')).toEqual([])
		expect(worker.get(moving)!.ghost).toBe(false)
	})
})

describe('how a building goes up', () => {
	it('is with builders, on its own, or at once', () => {
		expect(constructionOf({})).toBe('builder')
		expect(constructionOf({ buildsItself: true })).toBe('self')
		expect(constructionOf({ construction: 'instant', buildsItself: true })).toBe('instant')
	})

	it('tells the screens a site was put down, with its build time, and when it is built', async () => {
		const world = await testWorld(fixtureGame())
		world.player(PLAYER).resources.gold = 5000
		world.player(PLAYER).resources.lumber = 5000
		const worker = world.spawn('worker', PLAYER, { x: 20, z: 20 })
		const session = new LocalSession(world, PLAYER)
		order(world, [worker], { type: 'build', unitType: 'supply', point: { x: 24, z: 20 } })
		run(world, 3)
		const [started] = told(session, 'constructionStarted') as { id: number; buildTime: number }[]
		expect(started.buildTime).toBeGreaterThan(0)
		run(world, 120, () => !world.get(started.id)?.has(constructionSite))
		expect(told(session, 'built')).toEqual([{ type: 'built', id: started.id }])
	})

	it('is whole at once when its type says so, and its builder is free', async () => {
		const world = await testWorld(fixtureGame())
		const restore = changed(world, 'supply', { construction: 'instant' })
		try {
			world.player(PLAYER).resources.gold = 5000
			world.player(PLAYER).resources.lumber = 5000
			const worker = world.spawn('worker', PLAYER, { x: 20, z: 20 })
			const session = new LocalSession(world, PLAYER)
			order(world, [worker], { type: 'build', unitType: 'supply', point: { x: 24, z: 20 } })
			run(world, 3)
			const supply = [...world.entities.values()].find((entity) => entity.def.id === 'supply')!
			expect(underConstruction(supply)).toBeUndefined()
			expect(supply.health).toBe(supply.maxHealth)
			expect(told(session, 'constructionStarted', 'built').map((event) => event.type)).toEqual(['built'])
			expect(worker.orders.length).toBe(0)
		} finally {
			restore()
		}
	})

	it('goes as fast as its type’s own rate says for its builders', async () => {
		const speed = async (rate?: UnitTypeDef['buildRate']) => {
			const world = await testWorld(fixtureGame())
			const restore = changed(world, 'supply', rate ? { buildRate: rate } : {})
			try {
				const supply = world.spawn('supply', PLAYER, { x: 24, z: 20 }, { underConstruction: { buildTime: 10 } })
				const worker = world.spawn('worker', PLAYER, { x: 21, z: 20 })
				order(world, [worker], { type: 'construct', target: supply.id } as never)
				run(world, 4)
				return underConstruction(supply)?.progress ?? 1
			} finally {
				restore()
			}
		}
		const usual = await speed()
		const twice = await speed((builders) => builders * 2)
		expect(twice).toBeGreaterThan(usual * 1.5)
	})

	it('tells the screens it was called off, and it dies for that reason', async () => {
		const world = await testWorld(fixtureGame())
		const supply = world.spawn('supply', PLAYER, { x: 24, z: 20 }, { underConstruction: true })
		const session = new LocalSession(world, PLAYER)
		world.issue({ type: 'cancelConstruction', player: PLAYER, building: supply.id } as never)
		run(world, 0.1)
		expect(told(session, 'constructionCancelled', 'death').map((event) => [event.type, (event as { reason?: string }).reason])).toEqual([
			['constructionCancelled', undefined],
			['death', 'cancelled']
		])
	})
})

describe('an upgrade', () => {
	it('is told as it starts and is called off, and how far along it is to everyone who sees it', async () => {
		const world = await testWorld(fixtureGame())
		world.player(PLAYER).resources.gold = 5000
		world.player(PLAYER).resources.lumber = 5000
		const hall = world.spawn('hall', PLAYER, { x: 24, z: 24 })
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		world.spawn('soldier', ENEMY, { x: 30, z: 24 })
		world.issue({ ...upgradeBuildingCommand.make({ building: hall.id }), player: PLAYER } as never)
		run(world, 5)
		expect(told(mine, 'upgradeStarted')).toMatchObject([{ id: hall.id, to: 'keep' }])
		const seen = theirs.snapshot().entities.find((entity) => entity.id === hall.id)
		expect(upgradeOf(seen!)?.to).toBe('keep')
		expect(upgradeOf(seen!)?.progress).toBeGreaterThan(0)
		world.issue({ type: 'cancelTrain', player: PLAYER, building: hall.id, index: 0 } as never)
		run(world, 0.1)
		expect(told(mine, 'upgradeCancelled')).toMatchObject([{ id: hall.id, to: 'keep' }])
	})
})
