/**
 * A player's own units shown where they will be (`ConnectOptions.predict`, `session/predict.ts`): an order is seen at
 * once, the unit shown goes the way the host's takes, and comes back to it, with no jump, where the host says otherwise
 */
import {
	applyBuff,
	connect,
	loopback,
	type PlayerCommand,
	type RemoteSession,
	fighting,
	type Rules,
	type RuleSettingsInit,
	SessionHost,
	type Transport,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const PLAYER = 1
const FRAME = 1000 / 120
/** What it walks in a frame at its speed (4) */
const STEP = (4 * FRAME) / 1000

const game = (): Rules => {
	const rules = fixtureGame()
	rules.buffs = [
		...(rules.buffs ?? []),
		{ id: 'stunned', name: 'Stunned', harmful: true, duration: 1, stun: true },
		{ id: 'rooted', name: 'Rooted', harmful: true, duration: 1, root: true },
		{ id: 'slowed', name: 'Slowed', harmful: true, duration: 2, percent: { moveSpeed: -0.5 } }
	]
	return rules
}

interface Line {
	latency?: number
	jitter?: number
	loss?: number
}

/** A number between 0 and 1, the same each run */
function numbers(seed = 11): () => number {
	return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

async function online(line: Line = {}, options: { predict?: boolean; old?: 'host'; settings?: RuleSettingsInit } = {}) {
	const played = (): Rules => ({ ...game(), ...(options.settings && { settings: options.settings }) })
	const world = await testWorld(played(), { size: 64 })
	const hero = world.spawn('hero', PLAYER, { x: 20, z: 20 })
	const host = new SessionHost(world, { sendRate: 30 })
	const ends = () => loopback({ ...line, random: numbers() })
	const join = (server: Transport) => {
		if (options.old !== 'host') return host.connect(PLAYER, server)
		// a host of before: it does not know what it is asked
		const hears = server.onMessage.bind(server)
		server.onMessage = (handler) => hears((text) => void (text.startsWith('{"type":"predict"') || handler(text)))
		host.connect(PLAYER, server)
	}
	const [page, server] = ends()
	const joining = connect(page, { rules: played(), limits: { buffer: 1 }, ...(options.predict !== false && { predict: (_unit, def) => !!def.hero }) })
	join(server)
	let session!: RemoteSession
	void joining.then((made) => (session = made))
	for (let i = 0; i < 200 && !session; i++) await vi.advanceTimersByTimeAsync(5)
	host.start()

	const path = new Map<number, Vec2>()
	world.watch({ stepped: () => void path.set(world.tick, { x: hero.pos.x, z: hero.pos.z }) })
	const shown = () => session.predicted?.find(({ id }) => id === hero.id)
	/** The farthest it went in a frame since it was last asked, and where it was shown at which tick */
	let farthest = 0
	let seen: { at: number; x: number; z: number }[] = []
	let last: Vec2 | undefined
	const frame = () => {
		vi.advanceTimersByTime(FRAME)
		session.update(FRAME / 1000)
		const place = shown()
		if (!place) return (last = undefined)
		if (last) farthest = Math.max(farthest, Math.hypot(place.x - last.x, place.z - last.z))
		last = { x: place.x, z: place.z }
		seen.push({ at: session.predictedAt!, ...last })
		return last
	}
	const pass = (ms: number) => {
		for (let t = 0; t < ms; t += FRAME) frame()
	}
	const order = (type: string, point?: Vec2, more: object = {}) =>
		session.send({ type: 'order', entities: [hero.id], order: { type, ...(point && { point }) }, ...more } as PlayerCommand)
	/** How far what was shown was from where the host had it at the tick it was shown for: the most, and on average */
	const off = () => {
		let most = 0
		let sum = 0
		let count = 0
		for (const { at, x, z } of seen) {
			const a = path.get(Math.floor(at))
			const b = path.get(Math.floor(at) + 1)
			if (!a || !b) continue
			const d = Math.hypot(x - a.x - (b.x - a.x) * (at % 1), z - a.z - (b.z - a.z) * (at % 1))
			most = Math.max(most, d)
			sum += d
			count++
		}
		return { most, mean: sum / Math.max(count, 1) }
	}
	pass(600)
	farthest = 0
	seen = []
	return {
		world,
		hero,
		host,
		session,
		frame,
		pass,
		order,
		shown,
		off,
		apart: () => Math.hypot(shown()!.x - hero.pos.x, shown()!.z - hero.pos.z),
		jump: () => farthest,
		async again() {
			const [page, server] = ends()
			const resumed = session.resume(page)
			join(server)
			await vi.advanceTimersByTimeAsync(500)
			await resumed
		}
	}
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] })
})
afterEach(() => {
	vi.useRealTimers()
})

/** One who stands there, whatever comes */
const stands = (world: World, x: number, z: number) => {
	const one = world.spawn('soldier', PLAYER, { x, z })
	world.issue({ type: 'order', player: PLAYER, entities: [one.id], order: { type: 'hold' } })
}

const LINES: [string, Line][] = [
	['80 ms there and back', { latency: 40 }],
	['160 ms, late and lossy', { latency: 80, jitter: 30, loss: 0.05 }]
]

describe.each(LINES)('a unit its player predicts, over %s', (_name, line) => {
	it('sets out in the next frame or two, and ends where the host has it', async () => {
		const { order, frame, pass, shown, apart, off, jump } = await online(line)
		const from = { ...shown()! }
		order('move', { x: 30, z: 26 })
		let waited = 0
		while (Math.hypot(shown()!.x - from.x, shown()!.z - from.z) < 0.02) {
			frame()
			waited += FRAME
			expect(waited).toBeLessThan(35)
		}
		pass(5000)
		expect(Math.hypot(shown()!.x - 30, shown()!.z - 26)).toBeLessThan(0.3)
		expect(apart()).toBeLessThan(0.02)
		expect(off().mean).toBeLessThan(0.1)
		expect(jump()).toBeLessThan(STEP * 2)
	})

	it('turns as it is told to, five times a second', async () => {
		const { order, pass, apart, off, jump } = await online(line)
		const random = numbers(5)
		for (let i = 0; i < 50; i++) {
			order('move', { x: 12 + random() * 20, z: 12 + random() * 20 })
			pass(200)
		}
		pass(6000)
		expect(off().mean).toBeLessThan(0.2)
		// (two orders are on their way at a time over the longer line: each late by its own)
		expect(off().most).toBeLessThan(line.jitter ? 1.3 : 0.5)
		expect(jump()).toBeLessThan(STEP * 2.5)
		expect(apart()).toBeLessThan(0.02)
	})

	it('stops when stunned on its way, goes back to where it was held, and where it was told meanwhile once let go', async () => {
		const { order, pass, world, hero, apart, jump } = await online(line)
		order('move', { x: 40, z: 20 })
		pass(1000)
		applyBuff(world, hero, 'stunned')
		pass(700)
		expect(apart()).toBeLessThan(0.05)
		order('move', { x: 20, z: 30 })
		pass(100)
		expect(apart()).toBeLessThan(0.05)
		pass(8000)
		expect(hero.pos.z).toBeGreaterThan(29)
		expect(apart()).toBeLessThan(0.02)
		expect(jump()).toBeLessThan(STEP * 3)
	})

	it('goes as slowly as the host has it', async () => {
		const { order, pass, world, hero, off, apart, jump } = await online(line)
		order('move', { x: 40, z: 20 })
		pass(1000)
		applyBuff(world, hero, 'slowed')
		pass(1500)
		expect(off().most).toBeLessThan(0.6)
		pass(8000)
		expect(apart()).toBeLessThan(0.02)
		expect(jump()).toBeLessThan(STEP * 2)
	})

	it('does not stir while it is rooted as it is told to go, and goes once it is let go', async () => {
		const { order, pass, world, hero, shown, apart } = await online(line)
		const from = { ...shown()! }
		applyBuff(world, hero, 'rooted')
		pass(300)
		order('move', { x: 30, z: 20 })
		pass(400)
		expect(Math.hypot(shown()!.x - from.x, shown()!.z - from.z)).toBeLessThan(0.02)
		pass(6000)
		expect(hero.pos.x).toBeGreaterThan(29)
		expect(apart()).toBeLessThan(0.02)
	})

	it('is where a blink put it at once, and is shown nowhere between', async () => {
		const { order, frame, pass, world, hero, shown } = await online(line)
		order('move', { x: 40, z: 20 })
		pass(500)
		world.place(hero, { x: 45, z: 45 })
		for (let t = 0; t < 1000; t += FRAME) {
			frame()
			const { z } = shown()!
			expect(z < 23 || z > 40).toBe(true)
		}
		expect(shown()!.z).toBeGreaterThan(40)
	})

	it('goes round one that stands in its way with no jump', async () => {
		const { order, pass, world, apart, off, jump } = await online(line)
		const other = world.spawn('soldier', 2, { x: 26, z: 20 })
		Object.assign(other, { def: { ...other.def, attacks: undefined } })
		order('move', { x: 32, z: 20 })
		pass(6000)
		expect(off().most).toBeLessThan(0.9)
		expect(jump()).toBeLessThan(STEP * 2.5)
		expect(apart()).toBeLessThan(0.05)
	})

	it('goes up to an enemy it is told to attack, and stands by it', async () => {
		const { session, pass, world, hero, apart, jump } = await online(line)
		const foe = world.spawn('hall', 2, { x: 32, z: 20 })
		pass(500)
		session.send({ type: 'smart', entities: [hero.id], point: { x: 32, z: 20 }, target: foe.id })
		pass(6000)
		expect(hero.orders[0]?.type).toBe('attack')
		expect(apart()).toBeLessThan(0.05)
		expect(jump()).toBeLessThan(STEP * 2)
	})

	it('comes to a halt when told to stop or hold', async () => {
		const { session, order, pass, hero, apart, off } = await online(line)
		order('move', { x: 40, z: 20 })
		pass(800)
		session.send({ type: 'stop', entities: [hero.id] })
		pass(1000)
		expect(apart()).toBeLessThan(0.02)
		order('move', { x: 40, z: 20 })
		pass(800)
		order('hold')
		pass(1000)
		expect(apart()).toBeLessThan(0.02)
		expect(off().mean).toBeLessThan(0.1)
	})

	it('goes from one queued place to the next without a stop', async () => {
		const { order, pass, apart, off } = await online(line)
		order('move', { x: 25, z: 20 })
		order('move', { x: 25, z: 26 }, { queue: true })
		pass(5000)
		expect(apart()).toBeLessThan(0.02)
		expect(off().most).toBeLessThan(0.6)
	})

	it('is let go when it dies, and the orders on their way with it', async () => {
		const { order, pass, world, hero, shown, frame } = await online(line)
		order('move', { x: 40, z: 20 })
		pass(600)
		world.kill(hero)
		order('move', { x: 10, z: 20 })
		for (let t = 0; t < 1500; t += FRAME) frame()
		const place = shown()
		if (place) expect(Math.hypot(place.x - hero.pos.x, place.z - hero.pos.z)).toBeLessThan(0.05)
	})

	it('goes on after the connection was made anew', async () => {
		const { order, pass, again, apart, shown, frame } = await online(line)
		order('move', { x: 30, z: 20 })
		pass(500)
		await again()
		pass(4000)
		expect(apart()).toBeLessThan(0.02)
		const from = { ...shown()! }
		order('move', { x: 20, z: 20 })
		for (let i = 0; i < 4; i++) frame()
		expect(Math.hypot(shown()!.x - from.x, shown()!.z - from.z)).toBeGreaterThan(0.02)
		pass(4000)
		expect(apart()).toBeLessThan(0.02)
	})
})

describe('who does not ask for it', () => {
	it('is told nothing more, and sees none predicted', async () => {
		const world = await testWorld(game())
		world.spawn('hero', PLAYER, { x: 20, z: 20 })
		const host = new SessionHost(world)
		const [page, server] = loopback()
		const said: string[] = []
		const send = server.send.bind(server)
		server.send = (text) => (said.push(text), send(text))
		const joining = connect(page, { rules: game() })
		host.connect(PLAYER, server)
		await vi.advanceTimersByTimeAsync(50)
		const session = await joining
		host.update(0.1)
		vi.advanceTimersByTime(50)
		session.update(0.1)
		expect(session.predicted).toBeUndefined()
		expect(said.some((text) => text.includes('"motion"'))).toBe(false)
		host.dispose()
	})

	it('is as it was with a host that does not know of it', async () => {
		const { order, pass, session, hero } = await online({ latency: 40 }, { old: 'host' })
		order('move', { x: 24, z: 20 })
		pass(3000)
		expect(session.predicted).toEqual([])
		expect(session.snapshot().entities.find(({ id }) => id === hero.id)!.x).toBeGreaterThan(23.5)
	})
})

it('tells how units move only to who may command them', async () => {
	const world = await testWorld(game())
	const mine = world.spawn('hero', PLAYER, { x: 20, z: 20 })
	const theirs = world.spawn('hero', 2, { x: 30, z: 20 })
	const host = new SessionHost(world)
	const said: { type: string; motion?: { units: { id: number }[] } }[] = []
	let hears: (text: string) => void = () => {}
	host.connect(PLAYER, {
		send: (text) => void said.push(JSON.parse(text)),
		onMessage: (handler) => void (hears = handler),
		onClose: () => {},
		close: () => {}
	})
	hears(JSON.stringify({ type: 'predict', units: [mine.id, theirs.id, 'x', null] }))
	hears(JSON.stringify({ type: 'ack', tick: 0 }))
	host.update(0.1)
	expect(said.at(-1)?.motion?.units.map(({ id }) => id)).toEqual([mine.id])
	host.dispose()
})

describe('a swing its player predicts', () => {
	/** The hero swinging at somebody beside it, so long before the blow */
	async function swinging(left: number) {
		const made = await online({ latency: 40 }, { settings: { combat: { swingCommit: () => 0.3, swingSlack: () => 3 } } })
		const { world, hero, frame, order } = made
		const target = world.spawn('worker', 2, { x: hero.pos.x + 1.4, z: hero.pos.z })
		target.health = target.maxHealth = 1e5
		made.pass(300)
		order('attack', undefined, { order: { type: 'attack', target: target.id } })
		const swing = () => hero.get(fighting)!.swing
		for (let i = 0; i < 1000 && !(swing() > 0 && swing() <= left); i++) frame()
		expect(swing()).toBeGreaterThan(0)
		return { ...made, target }
	}

	it.each(LINES)('goes round those in its way at its full speed as the host has it, over %s', async (_name, line) => {
		const { world, hero, order, pass, off, jump } = await online(line, { settings: { movement: { nimble: () => true, makesWay: () => false } } })
		for (const [x, z] of [
			[25, 19.6],
			[25, 20.6],
			[28, 21.4],
			[31, 20]
		])
			stands(world, x, z)
		// and one who comes the other way
		const walker = world.spawn('soldier', PLAYER, { x: 41, z: 20.3 })
		world.issue({ type: 'order', player: PLAYER, entities: [walker.id], order: { type: 'move', point: { x: 22, z: 20.3 } } })
		order('move', { x: 40, z: 20 })
		pass(7000)
		expect(Math.hypot(hero.pos.x - 40, hero.pos.z - 20)).toBeLessThan(0.3)
		expect(off().most).toBeLessThan(0.9)
		expect(jump()).toBeLessThan(STEP * 2.5)
	})

	it('stays where it is when told again to attack whom it swings at, who has stepped back a little', async () => {
		const { world, target, hero, order, pass, frame, shown } = await swinging(0.3)
		world.place(target, { x: hero.pos.x + 4, z: hero.pos.z })
		pass(60)
		const at = { ...shown()! }
		order('attack', undefined, { order: { type: 'attack', target: target.id } })
		// (until the blow is over the hero is not seen to move at all: a hair of a step cuts the swing on the screen)
		let most = 0
		for (let i = 0; i < 9; i++) {
			frame()
			most = Math.max(most, Math.hypot(shown()!.x - at.x, shown()!.z - at.z))
		}
		expect(most).toBeLessThan(0.005)
	})

	it('waits for a blow past calling off, and then goes, where the host has it', async () => {
		const { target, order, pass, off, jump, apart } = await swinging(0.3)
		const before = target.health
		order('move', { x: 12, z: 20 })
		pass(2500)
		expect(target.health).toBeLessThan(before)
		expect(off().most).toBeLessThan(0.25)
		expect(jump()).toBeLessThan(STEP * 3)
		expect(apart()).toBeLessThan(0.05)
	})
})
