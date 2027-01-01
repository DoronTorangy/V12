/**
 * A tick's work spread over two frames (`LocalSession.spreadTicks`): the tick is run in one and told of in the next. The
 * game is the same tick for tick, what moves goes on as evenly as without it, and nothing is kept back where that would
 * show: a pause, frames as long as a tick, a game that ended on an error
 */
import { describe, expect, it } from 'vitest'
import { LocalSession, type Snapshot } from '@v12-engine/engine'
import { fixtureGame, testWorld as worldOf, worldHash } from '@v12-engine/engine/testing'

const PLAYER = 1
const game = fixtureGame()

async function walking(spread: boolean) {
	const world = await worldOf(game)
	const walker = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
	const session = new LocalSession(world, PLAYER)
	session.spreadTicks = spread
	world.issue({ type: 'order', player: PLAYER, entities: [walker.id], order: { type: 'move', point: { x: 40, z: 8 } } })
	let from = 8
	let to = 8
	/** A frame as the client has it: each snapshot taken over, then the walker drawn between the last two */
	const frame = (dt: number) => {
		const tick = world.tick
		const told = session.update(dt)
		for (const snapshot of told) {
			from = to
			to = snapshot.entities.find((entity) => entity.id === walker.id)!.x
		}
		return { told, ran: world.tick - tick, x: from + (to - from) * session.alpha }
	}
	return { world, session, frame }
}

describe('a tick’s work over two frames', () => {
	for (const rate of [120, 144, 240])
		it(`tells of each tick in the frame after it, at ${rate} frames a second`, async () => {
			const { world, frame } = await walking(true)
			for (let i = 0; i < rate; i++) frame(1 / rate)
			let both = 0
			const ticks: number[] = []
			for (let i = 0; i < rate * 2; i++) {
				const { told, ran } = frame(1 / rate)
				if (told.length && ran) both++
				ticks.push(...told.map((snapshot: Snapshot) => snapshot.tick))
			}
			expect(both).toBeLessThanOrEqual(3)
			// every tick is told of once, in order, none left out
			expect(ticks.length).toBeGreaterThanOrEqual(Math.floor(2 / world.dt) - 1)
			for (let i = 1; i < ticks.length; i++) expect(ticks[i]).toBe(ticks[i - 1] + 1)
		})

	it('tells of a tick in the frame it ran in at 90 frames a second and fewer, no frame behind', async () => {
		for (const rate of [30, 60, 75, 90]) {
			const plain = await walking(false)
			const spread = await walking(true)
			for (let i = 0; i < rate * 2; i++) {
				expect(spread.frame(1 / rate).x).toBe(plain.frame(1 / rate).x)
				expect(spread.session.owing).toBe(false)
			}
		}
	})

	it('goes over from the one to the other as the frames do, nothing drawn back', async () => {
		const { session, frame } = await walking(true)
		let last = 0
		let owed = 0
		for (const rate of [60, 120, 60])
			for (let i = 0; i < rate; i++) {
				const { x } = frame(1 / rate)
				expect(x).toBeGreaterThanOrEqual(last)
				last = x
				if (session.owing) owed++
				if (i > rate / 2 && rate === 60) expect(session.owing).toBe(false)
			}
		expect(owed).toBeGreaterThan(15)
	})

	it('runs the same game, tick for tick', async () => {
		const plain = await walking(false)
		const spread = await walking(true)
		for (let i = 0; i < 400; i++) {
			const dt = [1 / 120, 1 / 60, 1 / 144, 1 / 20][(i * 7) % 4]
			plain.frame(dt)
			spread.frame(dt)
			expect(spread.world.tick).toBe(plain.world.tick)
		}
		expect(worldHash(spread.world)).toBe(worldHash(plain.world))
	})

	it('draws what walks as evenly as without it, and never back', async () => {
		const worst = async (spread: boolean) => {
			const { frame } = await walking(spread)
			for (let i = 0; i < 120; i++) frame(1 / 120)
			let last = frame(1 / 120).x
			const steps: number[] = []
			for (let i = 0; i < 180; i++) {
				// (the clock of a browser's frames is a little off at each)
				const { x } = frame(1 / 120 + (i % 3) * 1e-4 - 1e-4)
				steps.push(x - last)
				last = x
			}
			const mean = steps.reduce((sum, step) => sum + step, 0) / steps.length
			expect(mean).toBeGreaterThan(0)
			expect(Math.min(...steps)).toBeGreaterThanOrEqual(0)
			return Math.max(...steps.map((step) => Math.abs(step - mean))) / mean
		}
		expect(await worst(true)).toBeLessThan((await worst(false)) + 0.1)
	})

	it('keeps nothing back where the game is paused, or its frames are as long as a tick', async () => {
		const { world, session, frame } = await walking(true)
		for (let i = 0; i < 120; i++) frame(1 / 120)
		while (!session.owing) frame(1 / 120)
		session.speed = 0
		const { told } = frame(1 / 120)
		expect(told.map(({ tick }) => tick)).toEqual([world.tick])
		expect(session.owing).toBe(false)
		expect(session.alpha).toBe(1)
		// a step of a paused game is told of at once
		session.advance()
		expect(frame(1 / 60).told.map(({ tick }) => tick)).toEqual([world.tick])
		session.speed = 1
		for (let i = 0; i < 60; i++) frame(world.dt)
		for (let i = 0; i < 20; i++) expect(frame(world.dt).told.at(-1)?.tick).toBe(world.tick)
	})
})
