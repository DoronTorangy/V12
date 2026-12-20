/**
 * Snapshots as changes (item 23): numbers rounded for the wire, what changed since what the player has, rebuilt on
 * their side with the very objects of what did not change, events once each through a lossy line, and a budget of
 * bandwidth in a large fight
 */
import { entityDied } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	applyDelta,
	constructionSite,
	productionQueue,
	connect,
	type Delta,
	diffFrames,
	type EntityState,
	type Frame,
	LocalSession,
	loopback,
	quantize,
	SessionHost,
	type Snapshot
} from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const entity = (fields: Partial<EntityState> = {}): EntityState => ({
	id: 1,
	type: 'soldier',
	owner: 1,
	x: 10,
	z: 10,
	facing: 0,
	health: 100,
	visible: true,
	...fields
})
const frame = (tick: number, entities: EntityState[], rest: Partial<Snapshot> = {}): Frame => ({
	snapshot: { tick, outcome: 'playing', entities, players: [], projectiles: [], missiles: [], items: [], reveals: [], events: [], ...rest },
	fog: { revealed: true, visible: [], explored: [] },
	camps: [],
	team: 1
})
/** As the wire takes it */
const wire = (delta: Omit<Delta, 'events'>): Delta => JSON.parse(JSON.stringify({ ...delta, events: [] }))

describe('numbers for the wire', () => {
	it('are rounded to what is worth drawing, and what is alive keeps its last point', () => {
		const state = quantize(entity({ x: 10.123456, z: 3.000001, facing: 1.234567, health: 0.3, mana: 49.9 }))
		expect(state.x * 256).toBe(Math.round(state.x * 256))
		expect(Math.abs(state.x - 10.123456)).toBeLessThan(1 / 256)
		expect(Math.abs(state.facing - 1.234567)).toBeLessThan(Math.PI / 128)
		expect([state.health, state.mana]).toEqual([1, 49])
	})

	it('send what is under way by hundredths: a site, a queue and a building turning into another', () => {
		// the components say what is the same (`Component.same`): a change under a hundredth is no change to send
		expect(constructionSite.same!(0.451, 0.454)).toBe(true)
		expect(constructionSite.same!(0.451, 0.456)).toBe(false)
		const queue = (progress: number) => ({ queue: [{ kind: 'unit' as const, id: 'soldier', progress }], rally: { x: 1, z: 2 } })
		expect(productionQueue.same!(queue(0.301), queue(0.304))).toBe(true)
		expect(productionQueue.same!(queue(0.301), queue(0.31))).toBe(false)
		expect(productionQueue.same!(queue(0.3), { ...queue(0.3), rally: { x: 1, z: 3 } })).toBe(false)
		expect(productionQueue.same!({ upgrade: 0.2, upgradeTo: 'keep' }, { upgrade: 0.203, upgradeTo: 'keep' })).toBe(true)
	})
})

describe('a frame as changes', () => {
	it('carries what came, what changed field by field, and what went', () => {
		const a = entity({ id: 1 })
		const b = entity({
			id: 2,
			buffs: ['slow'],
			own: { hidden: false, order: 'move', orders: 1, passive: false, fighting: false, waypoints: [] }
		})
		const c = entity({ id: 3 })
		const before = frame(1, [a, b, c].map(quantize))
		const after = frame(2, [a, { ...b, x: 12, buffs: undefined, own: { ...b.own!, order: null, orders: 0 } }, entity({ id: 4 })].map(quantize))
		const delta = wire(diffFrames(before, after))
		expect(delta.added.map((added) => added.id)).toEqual([4])
		expect(delta.removed).toEqual([3])
		expect(delta.changed).toEqual([[2, { x: 12 * 256 }, ['buffs'], { order: null, orders: 0 }]])
		// nothing else of the frame changed: nothing else goes
		expect(delta.rest).toEqual({})

		const rebuilt = applyDelta(before, delta)
		const [first, second, fourth] = rebuilt.snapshot.entities
		// what did not change is the very object it was
		expect(first).toBe(before.snapshot.entities[0])
		expect(second).toMatchObject({ id: 2, x: 12, own: { order: null, orders: 0, waypoints: [] } })
		expect(second.buffs).toBeUndefined()
		expect(fourth.id).toBe(4)
	})

	it('finds each entity of the base however the list moved: many gone in a row, one come between, the order turned round', () => {
		const list = Array.from({ length: 40 }, (_, i) => quantize(entity({ id: i + 1, x: i })))
		const before = frame(1, list)
		// ten gone in a row (past what is looked ahead), one come in the middle, one changed after them, a hall a keep now
		const moved = { ...list[25], x: 99 }
		const hall = quantize(entity({ id: 40, type: 'hall' }))
		const after = [...list.slice(0, 5), quantize(entity({ id: 41 })), ...list.slice(15, 25), moved, ...list.slice(26, 39), { ...hall, type: 'keep' }]
		const withHall = frame(1, [...list.slice(0, 39), hall])
		const delta = wire(diffFrames(withHall, frame(2, after)))
		expect(delta.added.map((added) => added.id)).toEqual([41, 40])
		expect(delta.removed.sort((a, b) => a - b)).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 40])
		expect(delta.changed).toEqual([[26, { x: 99 * 256 }]])
		const byId = (entities: EntityState[]) => [...entities].sort((a, b) => a.id - b.id)
		expect(byId(applyDelta(withHall, delta).snapshot.entities)).toEqual(byId(after))
		// the same list backwards: nothing changed, nothing goes
		const turned = wire(diffFrames(before, frame(2, [...list].reverse())))
		expect([turned.added, turned.changed, turned.removed]).toEqual([[], [], []])
	})

	it('sends a building that became another type whole, and everything without a base', () => {
		const before = frame(1, [entity({ type: 'hall' })])
		const after = frame(2, [entity({ type: 'keep' })])
		const delta = wire(diffFrames(before, after))
		expect(delta.removed).toEqual([1])
		expect(delta.added.map((added) => added.type)).toEqual(['keep'])
		expect(Object.keys(wire(diffFrames(undefined, after)).rest)).toContain('players')
	})

	it('sends a list or an object that changed in part as what changed in it, rebuilt the same (RV41)', () => {
		const own = { hidden: false, order: null, orders: 0, passive: false, fighting: false, waypoints: [] }
		const abilities = [
			{ id: 'heal', level: 1, cooldown: 0, autocast: true },
			{ id: 'innerFire', level: 1, cooldown: 0, autocast: false },
			{ id: 'slow', level: 1, cooldown: 0, autocast: true }
		]
		const player = (id: number, gold: number) =>
			({
				id,
				name: `P${id}`,
				team: id,
				color: [1, 0, 0],
				neutral: false,
				defeated: false,
				relation: 'self',
				own: { resources: { gold, lumber: 50 }, supplyUsed: 10 }
			}) as const
		const before = frame(1, [entity({ own: { ...own, abilities } })], { players: [player(1, 500), player(2, 300)] as never })
		const cast = abilities.map((ability, i) => (i === 0 ? { ...ability, cooldown: 0.7333333333333333 } : ability))
		const after = frame(2, [entity({ own: { ...own, abilities: cast } })], { players: [player(1, 480), player(2, 300)] as never })
		const delta = wire(diffFrames(before, after))
		// one ability of three, its cooldown alone; one player of two, its gold alone
		expect(delta.changed).toEqual([[1, {}, 0, 0, 0, { abilities: { $patch: { 0: { $patch: { cooldown: 0.7333333333333333 } } } } }]])
		expect(delta.rest).toEqual({})
		expect(delta.restPatch).toEqual({ players: { $patch: { 0: { $patch: { own: { $patch: { resources: { $patch: { gold: 480 } } } } } } } } })
		const rebuilt = applyDelta(before, delta)
		expect(rebuilt).toEqual(after)
		// what the patch did not reach is the very object it was
		expect(rebuilt.snapshot.entities[0].own!.abilities![1]).toBe(before.snapshot.entities[0].own!.abilities![1])
		expect(rebuilt.snapshot.players[1]).toBe(before.snapshot.players[1])
		expect(before.snapshot.players[0].own!.resources.gold).toBe(500)
	})

	it('sends whole what changed all through, a list of another length, a key gone, and the fog', () => {
		const before = frame(
			1,
			[
				entity({ own: { hidden: false, order: null, orders: 0, passive: false, fighting: false, waypoints: [{ x: 1, z: 1 }], goal: { x: 1, z: 2 } } })
			],
			{
				score: { a: 1, b: 2 } as never
			}
		)
		const after = frame(
			2,
			[
				entity({
					own: {
						hidden: false,
						order: null,
						orders: 0,
						passive: false,
						fighting: false,
						waypoints: [
							{ x: 1, z: 1 },
							{ x: 2, z: 2 }
						],
						goal: { x: 3, z: 4 }
					}
				})
			],
			{
				score: { a: 1 } as never
			}
		)
		after.fog = { revealed: false, visible: [0], explored: [0] }
		before.fog = { revealed: false, visible: [1], explored: [0] }
		const delta = wire(diffFrames(before, after))
		expect(delta.changed).toEqual([
			[
				1,
				{},
				0,
				{
					waypoints: [
						{ x: 1, z: 1 },
						{ x: 2, z: 2 }
					],
					goal: { x: 3, z: 4 }
				}
			]
		])
		expect(delta.rest.fog).toEqual(after.fog)
		expect(delta.restPatch).toEqual({ score: { $patch: {}, $unset: ['b'] } })
		expect(applyDelta(before, delta)).toEqual(after)
	})
})

/** A fight of a hundred soldiers a side, everything in sight, played over a host for `seconds` */
async function fight(seconds: number, options: Parameters<typeof loopback>[0] = {}) {
	const world = await testWorld(fixtureGame(), { size: 96 })
	world.fog.setRevealed(1, true)
	for (let i = 0; i < 100; i++) {
		world.spawn('soldier', PLAYER, { x: 30 + (i % 10) * 1.2, z: 30 + Math.floor(i / 10) * 1.2 })
		world.spawn('soldier', ENEMY, { x: 52 + (i % 10) * 1.2, z: 30 + Math.floor(i / 10) * 1.2 })
	}
	const side = (owner: number) => [...world.entities.values()].filter((entity) => entity.owner === owner).map((entity) => entity.id)
	world.issue({ type: 'attack', player: PLAYER, entities: side(PLAYER), point: { x: 60, z: 34 } })
	world.issue({ type: 'attack', player: ENEMY, entities: side(ENEMY), point: { x: 30, z: 34 } })
	const deaths: number[] = []
	world.events.on(entityDied, ({ entity }) => deaths.push(entity.id))
	const host = new SessionHost(world)
	const [client, server] = loopback(options)
	host.connect(PLAYER, server)
	const session = await connect(client, { rules: fixtureGame() })
	const whole = new LocalSession(world, PLAYER)
	let wholeBytes = 0
	const seen: number[] = []
	const sentBefore = server.bytesSent
	for (let t = 0; t < seconds; t += 0.05) {
		host.update(0.05)
		wholeBytes += JSON.stringify(whole.snapshot()).length
		await new Promise((resolve) => setTimeout(resolve, (options.latency ?? 0) + 1))
		for (const snapshot of session.update(0.05)) for (const event of snapshot.events) if (event.type === 'death') seen.push(event.id)
	}
	return { world, session, deaths, seen, perSecond: (server.bytesSent - sentBefore) / seconds, wholePerSecond: wholeBytes / seconds }
}

describe('a large fight over the wire', () => {
	it('fits a budget of bandwidth, far under whole snapshots', async () => {
		// long enough for the first to fall: a crowd spreads its blows over many (see `engagement.ts`)
		const { perSecond, wholePerSecond, deaths } = await fight(8)
		expect(deaths.length).toBeGreaterThan(0)
		// 200 units fighting in sight, 20 snapshots a second, as JSON: a budget to keep, and to lower with a binary format
		expect(perSecond).toBeLessThan(120_000)
		expect(perSecond / wholePerSecond).toBeLessThan(0.15)
	})

	it('loses snapshots on a lossy line, and still rebuilds what the player knows, every death told once', async () => {
		const { world, session, deaths, seen } = await fight(4, { latency: 5, jitter: 5, loss: 0.3 })
		// what the host sees the player knowing, rounded as the wire rounds it
		const truth = new Map(new LocalSession(world, PLAYER).snapshot().entities.map((entity) => [entity.id, quantize(entity)]))
		const rebuilt = session.snapshot().entities
		// the last snapshot may be a tick or two behind: what it has, it has right, apart from where things are now
		const sameIds = rebuilt.filter((entity) => truth.has(entity.id)).length
		expect(sameIds / Math.max(rebuilt.length, 1)).toBeGreaterThan(0.95)
		expect(new Set(seen).size).toBe(seen.length)
		expect(seen.length).toBeGreaterThanOrEqual(deaths.length - 10)
	})
})

describe('the characters sent, by what they carry (RV80)', () => {
	it('are counted field by field when the host is asked to, and add up to all it sent', async () => {
		const world = await testWorld(fixtureGame(), { size: 64 })
		world.fog.setRevealed(1, true)
		const ids = Array.from({ length: 10 }, (_, i) => world.spawn('soldier', PLAYER, { x: 10 + i, z: 10 }).id)
		world.issue({ type: 'order', player: PLAYER, entities: ids, order: { type: 'move', point: { x: 50, z: 50 } } })
		const counted = new SessionHost(world, { bytesByKey: true })
		const plain = new SessionHost(world)
		for (const host of [counted, plain]) {
			const [client, server] = loopback()
			host.connect(PLAYER, server)
			await connect(client, { rules: fixtureGame() })
		}
		counted.takeTiming()
		plain.takeTiming()
		for (let t = 0; t < 1; t += 0.05) {
			counted.update(0.05)
			plain.publish(0.05)
		}
		const timing = counted.takeTiming()
		expect(timing.bytes).toBeGreaterThan(0)
		const keys = timing.keys!
		// what moves, by field; what only the owner is told, by its own fields; the rest
		expect(keys['entity.x']).toBeGreaterThan(0)
		expect(keys['entity.z']).toBeGreaterThan(0)
		expect(Object.keys(keys).some((key) => key.startsWith('entity.own.'))).toBe(true)
		expect(keys.other).toBeGreaterThan(0)
		expect(Object.values(keys).reduce((sum, each) => sum + each, 0)).toBe(timing.bytes)
		// not asked: not counted
		expect(plain.takeTiming().keys).toBeUndefined()
		counted.dispose()
		plain.dispose()
		world.dispose()
	})
})

describe('a frame rebuilt a frame or two behind its base', () => {
	it('keeps the objects of the frame before for what did not change since', () => {
		const still = quantize(entity({ id: 1 }))
		const walker = quantize(entity({ id: 2, x: 5 }))
		const base = frame(1, [still, walker])
		// the frame before, made against the same base: the walker moved
		const latest = applyDelta(base, wire(diffFrames(base, frame(2, [still, quantize({ ...walker, x: 6 })]))))
		// the next, against the base still (the player's answer has not reached the host yet): the walker moved on
		const next = applyDelta(base, wire(diffFrames(base, frame(3, [still, quantize({ ...walker, x: 7 })]))), latest)
		expect(next.snapshot.entities[0]).toBe(latest.snapshot.entities[0])
		expect(next.snapshot.entities[1]).not.toBe(latest.snapshot.entities[1])
		expect(next.snapshot.entities[1].x).toBe(7)
		// and one that stopped where the frame before had it keeps that one's object
		const stopped = applyDelta(base, wire(diffFrames(base, frame(4, [still, quantize({ ...walker, x: 6 })]))), latest)
		expect(stopped.snapshot.entities[1]).toBe(latest.snapshot.entities[1])
	})
})
