/**
 * One Solid on a page (editor package plan S2): while a page is developed, `launch` says once in the log when the
 * Solid it runs is not the one the page's components run (two copies, which break reactivity with no error), and says
 * nothing where there is one
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Logger } from '@v12-engine/engine'
import { checkSolid, claimSolid, resetSolidCheck } from '#client/client/solidCheck'

const TOKEN = '__v12Solid'
const page = window as unknown as Record<string, unknown>

/** A log that keeps what was warned */
function logging() {
	const warned: string[] = []
	const log = new Logger()
	log.to((entry) => void (entry.level === 'warn' && warned.push(entry.message)))
	return { log, warnings: () => warned }
}

beforeEach(() => resetSolidCheck())
afterEach(() => resetSolidCheck())

describe('one Solid on the page', () => {
	it('says nothing where the Solid that claimed the page is the one that runs', () => {
		const { log, warnings } = logging()
		claimSolid()
		expect(checkSolid(log)).toBe(true)
		expect(checkSolid(log)).toBe(true)
		expect(warnings()).toEqual([])
	})

	it('claims the page itself where nothing has', () => {
		const { log, warnings } = logging()
		expect(page[TOKEN]).toBeUndefined()
		expect(checkSolid(log)).toBe(true)
		expect(page[TOKEN]).toBeDefined()
		expect(warnings()).toEqual([])
	})

	it('says so once, with the fix, where another Solid claimed the page', () => {
		const { log, warnings } = logging()
		// another copy of Solid: its own `createSignal`, another function
		page[TOKEN] = () => undefined
		expect(checkSolid(log)).toBe(false)
		expect(checkSolid(log)).toBe(false)
		expect(warnings()).toHaveLength(1)
		expect(warnings()[0]).toContain('npm ls solid-js')
	})

	it('checks nothing in a built page', () => {
		const { log, warnings } = logging()
		page[TOKEN] = () => undefined
		expect(checkSolid(log, false)).toBe(true)
		expect(warnings()).toEqual([])
	})
})
