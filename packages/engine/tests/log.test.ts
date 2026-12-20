/**
 * The log (ship-plan S1): what a world, a server and whoever else says about what it does, as entries of plain data
 * that go to whoever asked, and never a part of the game itself
 */
import { gameOver } from '@v12-engine/engine'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
	createLogRing,
	errorFields,
	type Rules,
	type LogEntry,
	Logger,
	logLine,
	rootLogger,
	saveWorld
} from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'

const game: Rules = { id: 'log-test', name: 'Log test', units: [] }

describe('a logger', () => {
	it('gives its entries to whoever asked, until told to stop', () => {
		const logger = new Logger()
		const heard: LogEntry[] = []
		const stop = logger.to((entry) => heard.push(entry))
		logger.warn('assets', 'a model did not load', { model: 'units/lich.glb' })
		stop()
		logger.warn('assets', 'another did not')
		expect(heard).toHaveLength(1)
		expect(heard[0]).toMatchObject({ level: 'warn', category: 'assets', message: 'a model did not load', fields: { model: 'units/lich.glb' } })
		expect(typeof heard[0].time).toBe('number')
	})

	it('says nothing under its level, and passes the rest up to the one it was made under', () => {
		const top = new Logger({ level: 'warn' })
		const part = top.child({ level: 'debug' })
		const atTop: string[] = []
		const atPart: string[] = []
		top.to((entry) => atTop.push(entry.message))
		part.to((entry) => atPart.push(entry.message))
		part.debug('part', 'a detail')
		part.error('part', 'a failure')
		// the part hears all of its own; the top only what matters enough there
		expect(atPart).toEqual(['a detail', 'a failure'])
		expect(atTop).toEqual(['a failure'])
		expect(part.says('debug')).toBe(true)
		expect(top.says('info')).toBe(false)
	})

	it('adds what it is the logger of, and keeps what an entry already says', () => {
		const top = new Logger()
		const heard: LogEntry[] = []
		top.to((entry) => heard.push(entry))
		const part = top.child(() => ({ game: 'td', tick: 12, fields: { server: 'eu-1' } }))
		part.info('waves', 'the third wave', { wave: 3 })
		expect(heard[0]).toMatchObject({ game: 'td', tick: 12, fields: { server: 'eu-1', wave: 3 } })
		// an entry made elsewhere, passed on as it is
		part.pass({ level: 'info', category: 'waves', message: 'from another game', game: 'melee', tick: 99, time: 1 })
		expect(heard[1]).toMatchObject({ game: 'melee', tick: 99 })
	})

	it('is never the reason something fails: a sink that throws is let go', () => {
		const logger = new Logger()
		const heard: string[] = []
		logger.to(() => {
			throw new Error('the sink broke')
		})
		logger.to((entry) => heard.push(entry.message))
		expect(() => logger.info('part', 'first')).not.toThrow()
		logger.info('part', 'second')
		expect(heard).toEqual(['first', 'second'])
	})

	it('keeps the last entries for a panel to show', () => {
		const ring = createLogRing(3)
		const logger = new Logger()
		logger.to(ring.sink)
		const live: string[] = []
		const stop = ring.onEntry((entry) => live.push(entry.message))
		for (const message of ['one', 'two', 'three', 'four']) logger.info('part', message)
		stop()
		logger.info('part', 'five')
		expect(ring.entries().map((entry) => entry.message)).toEqual(['three', 'four', 'five'])
		expect(live).toEqual(['one', 'two', 'three', 'four'])
		ring.clear()
		expect(ring.entries()).toEqual([])
	})

	it('writes an entry as a line, and an error as plain data', () => {
		expect(logLine({ level: 'warn', category: 'server', message: 'slow', game: 'td', tick: 120, fields: { ms: 40 }, time: 0 })).toBe(
			'warn [server] tick 120 of td: slow {"ms":40}'
		)
		expect(logLine({ level: 'info', category: 'client', message: 'ready', time: 0 })).toBe('info [client] ready')
		const fields = errorFields(new TypeError('not a number'))
		expect(fields).toMatchObject({ name: 'TypeError', message: 'not a number' })
		expect(typeof fields.stack).toBe('string')
		expect(JSON.parse(JSON.stringify(fields))).toEqual(fields)
		expect(errorFields('just words')).toEqual({ name: 'Error', message: 'just words' })
	})
})

describe("a world's log", () => {
	it('says which game and which tick an entry is from', async () => {
		const world = await testWorld(game)
		const heard: LogEntry[] = []
		world.log.to((entry) => heard.push(entry))
		run(world, 1)
		world.log.info('waves', 'a second in')
		expect(heard[0]).toMatchObject({ game: 'log-test', tick: world.tick, category: 'waves' })
		expect(world.tick).toBeGreaterThan(0)
		world.dispose()
	})

	it('is under the logger the world was made with, or the root one', async () => {
		const servers = new Logger()
		const heard: LogEntry[] = []
		servers.to((entry) => heard.push(entry))
		const world = await testWorld(game, { log: servers })
		world.log.warn('game', 'said in the world')
		expect(heard.map((entry) => entry.message)).toEqual(['said in the world'])
		world.dispose()

		const atRoot: LogEntry[] = []
		const stop = rootLogger.to((entry) => atRoot.push(entry))
		const other = await testWorld(game)
		// under the level the root says: it stays the world's own
		other.log.debug('game', 'a detail')
		other.log.error('game', 'a failure')
		stop()
		expect(atRoot.map((entry) => entry.message)).toEqual(['a failure'])
		other.dispose()
	})

	it('says as much as the game asks for (Rules.log)', async () => {
		const world = await testWorld({ ...game, log: { level: 'warn' } })
		const heard: string[] = []
		world.log.to((entry) => heard.push(entry.message))
		world.log.info('game', 'not said')
		world.log.warn('game', 'said')
		expect(heard).toEqual(['said'])
		world.dispose()
	})

	it('changes nothing in the game: the same world, listened to or not', async () => {
		const worker: Rules = {
			...game,
			units: [{ id: 'worker', name: 'Worker', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 3 }, sight: 8 }]
		}
		const play = async (listen: boolean) => {
			const world = await testWorld(worker, { seed: 7 })
			if (listen) world.log.to(() => {})
			world.spawn('worker', 1, { x: 10, z: 10 })
			for (let i = 0; i < 30; i++) {
				world.log.info('game', `tick ${i}`, { chance: i })
				world.step()
			}
			const save = JSON.stringify(saveWorld(world))
			world.dispose()
			return save
		}
		expect(await play(true)).toBe(await play(false))
		// and nothing of the log is in a save
		expect(await play(true)).not.toContain('"chance"')
	})

	it('lets more than one thing hear every event as it goes out', async () => {
		const world = await testWorld(game)
		const first: PropertyKey[] = []
		const second: PropertyKey[] = []
		const stopFirst = world.events.tap((type) => first.push(type))
		world.events.tap((type) => second.push(type))
		world.events.emit(gameOver, { winner: 1 })
		world.step()
		stopFirst()
		world.events.emit(gameOver, { winner: 1 })
		world.step()
		expect(first.filter((type) => type === 'gameOver')).toHaveLength(1)
		expect(second.filter((type) => type === 'gameOver')).toHaveLength(2)
		world.dispose()
	})
})

describe('the engine', () => {
	it('says what it has to say through the log, and never the console', () => {
		const source = join(import.meta.dirname, '../src')
		const files = (folder: string): string[] =>
			readdirSync(folder).flatMap((name) => {
				const path = join(folder, name)
				return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : []
			})
		const offenders = files(source)
			// the one place that writes to the console: the sink that is asked to
			.filter((file) => !file.endsWith('/src/log.ts'))
			.filter((file) => /\bconsole\.(log|info|warn|error|debug)\(/.test(readFileSync(file, 'utf8')))
			.map((file) => file.slice(source.length + 1))
		expect(offenders).toEqual([])
	})
})
