/**
 * What a console shows of the log (S24): lines said again and again folded into one with a count, filtered by level,
 * part and words; and an error's stack read as places in the project's code, to open
 */
import type { LogEntry } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { categoriesOf, codeFile, countLevels, filterLog, foldRepeats, sourcesOf, stackFrames } from '#client/client/logView'

const said = (level: LogEntry['level'], category: string, message: string, fields?: Record<string, unknown>, time = 0): LogEntry => ({
	level,
	category,
	message,
	time,
	...(fields && { fields })
})

describe('a console', () => {
	const entries = [
		said('info', 'editor', 'The view is kept on 1'),
		said('warn', 'assets', 'a model did not load', { model: 'a.glb' }, 1),
		said('warn', 'assets', 'a model did not load', { model: 'a.glb' }, 2),
		said('warn', 'assets', 'a model did not load', { model: 'b.glb' }, 3),
		said('error', 'page', 'boom', { error: { name: 'Error', message: 'boom' } }),
		said('debug', 'game', 'a wave starts', { wave: 2 })
	]

	it('folds a line said again right after itself into one, with a count, the last of them standing for all', () => {
		const rows = foldRepeats(entries)
		expect(rows.map((row) => [row.entry.message, row.count])).toEqual([
			['The view is kept on 1', 1],
			['a model did not load', 2],
			['a model did not load', 1],
			['boom', 1],
			['a wave starts', 1]
		])
		expect(rows[1].entry.time).toBe(2)
		expect(rows[1].at).toBe(1)
	})

	it('shows the levels that are on, one part or every one, and the words found in a line', () => {
		const rows = foldRepeats(entries)
		const all = new Set(['debug', 'info', 'warn', 'error'] as const)
		expect(filterLog(rows, { levels: new Set(['warn', 'error'] as const) })).toHaveLength(3)
		expect(filterLog(rows, { levels: all, category: 'assets' })).toHaveLength(2)
		expect(filterLog(rows, { levels: all, words: 'b.glb' }).map((row) => row.entry.fields)).toEqual([{ model: 'b.glb' }])
		expect(filterLog(rows, { levels: all, words: 'MODEL load' })).toHaveLength(2)
	})

	it('shows what one game said alone, or the page’s own, and knows where something was said (RV104)', () => {
		const mixed = [...entries, { ...said('info', 'game', 'the field is ready'), game: 'td' }, { ...said('warn', 'game', 'no such unit'), game: 'melee' }]
		const rows = foldRepeats(mixed)
		const all = new Set(['debug', 'info', 'warn', 'error'] as const)
		expect(sourcesOf(mixed)).toEqual([null, 'td', 'melee'])
		expect(filterLog(rows, { levels: all, source: 'td' }).map((row) => row.entry.message)).toEqual(['the field is ready'])
		expect(filterLog(rows, { levels: all, source: null })).toHaveLength(5)
		// with a level too: what melee warned of
		expect(filterLog(rows, { levels: new Set(['warn'] as const), source: 'melee' })).toHaveLength(1)
	})

	it('counts each level, and knows the parts that said something', () => {
		expect(countLevels(entries)).toEqual({ debug: 1, info: 1, warn: 3, error: 1 })
		expect(categoriesOf(entries)).toEqual(['editor', 'assets', 'page', 'game'])
	})
})

describe('a stack', () => {
	it('is read as places in the project’s code, as Chrome and Firefox write it', () => {
		const stack = [
			'Error: boom',
			'    at wave (http://localhost:3000/src/games/td/rules.ts?t=1712:42:7)',
			'    at http://localhost:3000/node_modules/.vite/deps/solid-js.js?v=1:10:2',
			'    at tick (http://localhost:3000/@fs/Users/me/game/packages/engine/src/world.ts:120:3)',
			'spawn@http://localhost:3000/src/games/td/waves.ts:9:12'
		].join('\n')
		expect(stackFrames(stack).map(({ file, line }) => file && `${file}:${line}`)).toEqual([
			undefined,
			'src/games/td/rules.ts:42',
			undefined,
			'/Users/me/game/packages/engine/src/world.ts:120',
			'src/games/td/waves.ts:9'
		])
	})

	it('leaves out what is not the project’s: the dependencies, Vite’s own, what is no script', () => {
		expect(codeFile('http://localhost:3000/node_modules/x/index.js')).toBeUndefined()
		expect(codeFile('http://localhost:3000/@vite/client')).toBeUndefined()
		expect(codeFile('http://localhost:3000/models/a.glb')).toBeUndefined()
		expect(codeFile('/src/main.tsx')).toBe('src/main.tsx')
	})
})
