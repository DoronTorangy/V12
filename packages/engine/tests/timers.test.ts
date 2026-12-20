/**
 * Timers (item 49): what a game sets to go off later is data in the world, counted in ticks, so it goes off at the
 * same tick on every machine and comes back from a save. The code is the game's, found by id
 */
import { describe, expect, it } from 'vitest'
import { createWorld, decodeSave, defineTimer, encodeSave, type Rules, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const fixture = fixtureGame()

/** What went off, at which tick, kept per world */
const fired = new WeakMap<World, string[]>()
const note = (world: World, line: string) => {
	if (!fired.has(world)) fired.set(world, [])
	fired.get(world)!.push(`${world.tick}: ${line}`)
}
const lines = (world: World) => fired.get(world) ?? []

const ring = defineTimer<{ bell: string }>({
	id: 'test.ring',
	run: (world, { bell }, { left }) => note(world, `${bell}${left === undefined ? '' : ` (${left} left)`}`)
})
const chain = defineTimer({
	id: 'test.chain',
	run: (world) => {
		note(world, 'chain')
		world.timers.after(0.1, ring, { bell: 'after chain' })
	}
})

/** Says its name, then does what it was told: sets another, or cancels some by id (its own with `self`) */
const act = defineTimer<{ name: string; set?: { seconds: number; name: string }; cancel?: number[]; self?: boolean }>({
	id: 'test.act',
	run: (world, data, { id }) => {
		note(world, data.name)
		if (data.set) world.timers.after(data.set.seconds, act, { name: data.set.name })
		for (const other of data.cancel ?? []) world.timers.cancel(other)
		if (data.self) world.timers.cancel(id)
	}
})

/** What a timer of the many (`wild`) does as it goes off, from its number and the tick alone: the world's and the model's the same */
interface Clock {
	tick: number
	after(ticks: number, n: number): number
	every(ticks: number, n: number, times?: number): number
	cancel(id: number): void
}
function wildly(clock: Clock, n: number, id: number, said: string[]): void {
	said.push(`${clock.tick}: ${n}`)
	const roll = (n * 2654435761 + clock.tick * 40503) >>> 0
	if (roll % 3 === 0) clock.after(roll % 9, n + 1000)
	if (roll % 7 === 0) clock.every(1 + (roll % 5), n + 2000, roll % 2 ? 1 + (roll % 4) : undefined)
	if (roll % 4 === 0) clock.cancel(1 + (roll % (id + 20)))
	if (roll % 11 === 0) clock.cancel(id)
}
const said = new WeakMap<World, string[]>()
const clockOf = (world: World): Clock => ({
	tick: world.tick,
	after: (ticks, n) => world.timers.after(ticks / world.tickRate, wild, { n }),
	every: (ticks, n, times) => world.timers.every(ticks / world.tickRate, wild, { times, data: { n } }),
	cancel: (id) => void world.timers.cancel(id)
})
const wild = defineTimer<{ n: number }>({ id: 'test.wild', run: (world, { n }, { id }) => wildly(clockOf(world), n, id, said.get(world)!) })

/** The timers as they were before the heap: every one waiting looked at for the first due, again after each that goes off */
function scanned(tick: number) {
	const list: { id: number; n: number; at: number; every?: number; times?: number }[] = []
	const out: string[] = []
	let next = 1
	const clock: Clock = {
		tick,
		after: (ticks, n) => list.push({ id: next, n, at: clock.tick + Math.max(1, ticks) }) && next++,
		every: (ticks, n, times) => list.push({ id: next, n, at: clock.tick + Math.max(1, ticks), every: Math.max(1, ticks), times }) && next++,
		cancel: (id) => {
			const index = list.findIndex((entry) => entry.id === id)
			if (index >= 0) list.splice(index, 1)
		}
	}
	const step = () => {
		for (;;) {
			let due: (typeof list)[number] | undefined
			for (const entry of list) if (entry.at <= clock.tick && (!due || entry.at < due.at || (entry.at === due.at && entry.id < due.id))) due = entry
			if (!due) break
			if (due.times === 1 || due.every === undefined) list.splice(list.indexOf(due), 1)
			else {
				due.at += due.every
				if (due.times !== undefined) due.times--
			}
			wildly(clock, due.n, due.id, out)
		}
		clock.tick++
	}
	return { clock, step, out, list }
}

const game: Rules = { ...fixture, id: 'test-timers', timers: [ring, chain, act, wild] }

async function setup() {
	return createWorld({
		terrain: flatTerrain(),
		rules: game,
		seed: 1,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
}

describe('timers', () => {
	it('go off once, the seconds later, counted in ticks', async () => {
		const world = await setup()
		const at = world.tick
		world.timers.after(0.5, ring, { bell: 'once' })
		run(world, 2)
		expect(lines(world)).toEqual([`${at + 0.5 * world.tickRate}: once (0 left)`])
	})

	it('repeat so many times, saying how many are left', async () => {
		const world = await setup()
		const at = world.tick
		const step = 0.2 * world.tickRate
		world.timers.every(0.2, ring, { times: 3, data: { bell: 'tick' } })
		run(world, 2)
		expect(lines(world)).toEqual([`${at + step}: tick (2 left)`, `${at + 2 * step}: tick (1 left)`, `${at + 3 * step}: tick (0 left)`])
	})

	it('repeat until cancelled, and say how long until the next time', async () => {
		const world = await setup()
		const id = world.timers.every(0.5, ring, { first: 0.1, data: { bell: 'forever' } })
		run(world, 0.15)
		expect(lines(world)).toHaveLength(1)
		// the next time is half a second after the first
		expect(world.timers.left(id)).toBeGreaterThan(0.4)
		expect(world.timers.left(id)).toBeLessThanOrEqual(0.5)
		run(world, 1)
		expect(lines(world)).toHaveLength(3)
		expect(world.timers.cancel(id)).toBe(true)
		expect(world.timers.has(id)).toBe(false)
		expect(world.timers.left(id)).toBeUndefined()
		run(world, 2)
		expect(lines(world)).toHaveLength(3)
	})

	it('go off in the order they are due, then the order they were set, and may set others', async () => {
		const world = await setup()
		const at = world.tick
		const ticks = (seconds: number) => at + Math.round(seconds * world.tickRate)
		world.timers.after(0.3, ring, { bell: 'b' })
		world.timers.after(0.2, chain)
		world.timers.after(0.3, ring, { bell: 'c' })
		run(world, 1)
		// the chain's own goes off with b and c, and after them: it was set last
		expect(lines(world)).toEqual([
			`${ticks(0.2)}: chain`,
			`${ticks(0.3)}: b (0 left)`,
			`${ticks(0.3)}: c (0 left)`,
			`${ticks(0.3)}: after chain (0 left)`
		])
	})

	it('come back from a save, and go off at the same tick as in the game they were saved from', async () => {
		const world = await setup()
		world.timers.after(1, ring, { bell: 'saved' })
		world.timers.every(0.4, ring, { times: 2, data: { bell: 'again' } })
		run(world, 0.3)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		run(world, 2)
		run(loaded, 2)
		expect(lines(loaded)).toEqual(lines(world))
		expect(lines(loaded)).toHaveLength(3)
	})

	it("are the game's: one it does not give cannot be set, as a save could not find it", async () => {
		const world = await setup()
		const stray = defineTimer({ id: 'test.stray', run: () => {} })
		expect(() => world.timers.after(1, stray)).toThrow(/Timer "test.stray" is not the game's/)
	})

	it('hold plain data only', async () => {
		const world = await setup()
		setDebugChecks(true)
		try {
			expect(() => world.timers.after(1, ring, { bell: new Map() as unknown as string })).toThrow(/Timer "test.ring": bell is a Map/)
		} finally {
			setDebugChecks(false)
		}
	})
})

describe('the order timers go off in', () => {
	it('is the order they were set, for those due at the same tick, whatever order they are due in otherwise', async () => {
		const world = await setup()
		const at = world.tick
		const ticks = (seconds: number) => at + Math.round(seconds * world.tickRate)
		// set in an order that is neither the order they are due in nor its reverse
		for (const [seconds, name] of [
			[0.3, 'a'],
			[0.1, 'b'],
			[0.3, 'c'],
			[0.2, 'd'],
			[0.1, 'e'],
			[0.3, 'f'],
			[0.2, 'g'],
			[0.1, 'h']
		] as const)
			world.timers.after(seconds, act, { name })
		run(world, 1)
		expect(lines(world)).toEqual([
			...['b', 'e', 'h'].map((name) => `${ticks(0.1)}: ${name}`),
			...['d', 'g'].map((name) => `${ticks(0.2)}: ${name}`),
			...['a', 'c', 'f'].map((name) => `${ticks(0.3)}: ${name}`)
		])
	})

	it('has one set while they go off wait for a later tick, after those set before it for that tick', async () => {
		const world = await setup()
		const at = world.tick
		const tick = 1 / world.tickRate
		// the least a timer waits is a tick: one set for no time at all goes off the tick after
		world.timers.after(2 * tick, act, { name: 'first', set: { seconds: 0, name: 'set by first' } })
		world.timers.after(2 * tick, act, { name: 'second', set: { seconds: tick, name: 'set by second' } })
		world.timers.after(3 * tick, act, { name: 'third' })
		run(world, 1)
		expect(lines(world)).toEqual([`${at + 2}: first`, `${at + 2}: second`, `${at + 3}: third`, `${at + 3}: set by first`, `${at + 3}: set by second`])
	})

	it('leaves out one cancelled by another that goes off at the same tick before it, not one that went off already', async () => {
		const world = await setup()
		const at = world.tick
		const ticks = (seconds: number) => at + Math.round(seconds * world.tickRate)
		const a = world.timers.after(0.2, act, { name: 'a' })
		// ids are counted from the last: b is a + 1, and so on
		world.timers.after(0.2, act, { name: 'b', cancel: [a, a + 2, a + 4] })
		world.timers.after(0.2, act, { name: 'c' })
		world.timers.after(0.2, act, { name: 'd' })
		world.timers.after(0.4, act, { name: 'e' })
		world.timers.after(0.4, act, { name: 'f' })
		run(world, 1)
		expect(lines(world)).toEqual([`${ticks(0.2)}: a`, `${ticks(0.2)}: b`, `${ticks(0.2)}: d`, `${ticks(0.4)}: f`])
		expect(world.timers.list()).toEqual([])
	})

	it('has one that repeats go off among the others by when it is next due and when it was set, until it cancels itself', async () => {
		const world = await setup()
		const at = world.tick
		const ticks = (seconds: number) => at + Math.round(seconds * world.tickRate)
		world.timers.after(0.4, act, { name: 'before' })
		const again = world.timers.every(0.2, act, { data: { name: 'again' } })
		world.timers.after(0.4, act, { name: 'after' })
		world.timers.every(0.2, act, { times: 2, data: { name: 'twice' } })
		world.timers.every(0.3, act, { first: 0.6, data: { name: 'stops', self: true } })
		run(world, 0.7)
		expect(lines(world)).toEqual([
			`${ticks(0.2)}: again`,
			`${ticks(0.2)}: twice`,
			`${ticks(0.4)}: before`,
			`${ticks(0.4)}: again`,
			`${ticks(0.4)}: after`,
			`${ticks(0.4)}: twice`,
			`${ticks(0.6)}: again`,
			`${ticks(0.6)}: stops`
		])
		// what is left waits in the order it was set
		expect(world.timers.list().map((entry) => entry.id)).toEqual([again])
		expect(world.timers.cancel(again)).toBe(true)
		expect(world.timers.cancel(again)).toBe(false)
		run(world, 1)
		expect(lines(world)).toHaveLength(8)
	})

	it('is what looking at every one waiting gave, with many that set and cancel others, through a save too', async () => {
		let world = await setup()
		const model = scanned(world.tick)
		said.set(world, [])
		for (let n = 0; n < 60; n++) {
			if (n % 3 === 0) for (const clock of [clockOf(world), model.clock]) clock.every(1 + (n % 7), n, n % 2 ? 2 + (n % 5) : undefined)
			else for (const clock of [clockOf(world), model.clock]) clock.after(n % 13, n)
		}
		const waitingIn = (of: World) =>
			of.timers.list().map(({ id, left, every, times }) => [id, Math.round(left * of.tickRate), every && Math.round(every * of.tickRate), times])
		for (let tick = 0; tick < 400; tick++) {
			// from outside a tick too: one set, one cancelled
			if (tick % 17 === 5) for (const clock of [clockOf(world), model.clock]) clock.after(tick % 6, 5000 + tick)
			if (tick % 23 === 7) for (const clock of [clockOf(world), model.clock]) clock.cancel(1 + ((tick * 31) % 90))
			// a loaded game goes on as the one saved would have
			if (tick === 150 || tick === 151 || tick === 300) {
				const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
				said.set(loaded, said.get(world)!)
				world = loaded
			}
			world.step()
			model.step()
			if (tick % 50 === 0)
				expect(waitingIn(world)).toEqual(model.list.map((entry) => [entry.id, entry.at - model.clock.tick, entry.every, entry.times]))
		}
		expect(said.get(world)!.length).toBeGreaterThan(500)
		expect(said.get(world)).toEqual(model.out)
		expect(waitingIn(world)).toEqual(model.list.map((entry) => [entry.id, entry.at - model.clock.tick, entry.every, entry.times]))
	})
})

describe('finding entities, for scripts', () => {
	it('by whose they are, their type and the area they are in, the living unless asked', async () => {
		const world = await setup()
		const a = world.spawn('soldier', PLAYER, { x: 5, z: 5 })
		const b = world.spawn('soldier', ENEMY, { x: 9, z: 5 })
		const c = world.spawn('worker', PLAYER, { x: 7, z: 5 })
		world.kill(c)
		expect(world.find({ type: 'soldier' })).toEqual([a, b])
		expect(world.find({ owner: PLAYER })).toEqual([a])
		expect(world.find({ owner: PLAYER, dead: true })).toEqual([a, c])
	})
})
