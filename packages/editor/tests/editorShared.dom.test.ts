/**
 * Values two panels both follow (editor-panels B3): one of each key, read as a Solid accessor or `get`, changed with
 * `set`, followed with `subscribe`; kept in this browser with `keep`, written a moment after a change
 */
import { type LogEntry, rootLogger } from '@v12-engine/engine'
import { createEffect, createRoot } from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pageStorage } from '@v12-engine/client'
import { SharedValues } from '#editor/editor/shared'

afterEach(() => {
	vi.useRealTimers()
	localStorage.clear()
})

describe('editor.shared', () => {
	it('is one value per key, whatever initial says after the first time, set and followed', () => {
		const shared = new SharedValues(() => 'td')
		const wave = shared.shared('td.wave', 1)
		const same = shared.shared('td.wave', 99)
		expect(same()).toBe(1)
		expect(wave.key).toBe('td.wave')
		const heard: number[] = []
		const stop = wave.subscribe((value) => heard.push(value))
		same.subscribe((value) => heard.push(value * 10))
		wave.set(2)
		wave.set((was) => was + 1)
		wave.set(3)
		stop()
		wave.set(4)
		expect(same.get()).toBe(4)
		expect(heard).toEqual([2, 20, 3, 30, 40])
		expect(shared.keys()).toEqual(['td.wave'])
		expect(shared.has('td.wave')).toBe(true)
	})

	it('follows in Solid when read as a function', () => {
		const shared = new SharedValues(() => 'td')
		const filter = shared.shared('td.filter', 'all')
		const seen: string[] = []
		let dispose!: () => void
		createRoot((done) => {
			dispose = done
			createEffect(() => seen.push(filter()))
		})
		filter.set('mine')
		filter.set('mine')
		filter.set('theirs')
		dispose()
		filter.set('nobody')
		expect(seen).toEqual(['all', 'mine', 'theirs'])
	})

	it('is kept in this browser per game, written a moment after, and read back for the next editor', () => {
		vi.useFakeTimers()
		const shared = new SharedValues(() => 'td')
		const wave = shared.shared('td.wave', 1, { keep: true })
		const player = shared.shared('td.player', 'me')
		wave.set(5)
		player.set('you')
		expect(pageStorage.read('editor-shared:td')).toBeNull()
		vi.advanceTimersByTime(400)
		expect(JSON.parse(pageStorage.read('editor-shared:td')!)).toEqual({ 'td.wave': 5 })

		// the next editor of the game has it; another game does not
		expect(new SharedValues(() => 'td').shared('td.wave', 1, { keep: true })()).toBe(5)
		expect(new SharedValues(() => 'other').shared('td.wave', 1, { keep: true })()).toBe(1)
		// what was not kept starts as initial says
		expect(new SharedValues(() => 'td').shared('td.player', 'me')()).toBe('me')

		// kept from a later call on: written as it is
		const later = new SharedValues(() => 'td')
		const filter = later.shared('td.filter', 'all')
		filter.set('mine')
		later.shared('td.filter', 'all', { keep: true })
		later.flush()
		expect(JSON.parse(pageStorage.read('editor-shared:td')!)).toEqual({ 'td.wave': 5, 'td.filter': 'mine' })
	})

	it('says a follower that throws in the Console, and the others are still told', () => {
		const entries: LogEntry[] = []
		const stop = rootLogger.to((entry) => void entries.push(entry))
		const shared = new SharedValues(() => 'td')
		const wave = shared.shared('td.wave', 1)
		const heard: number[] = []
		wave.subscribe(() => {
			throw new Error('no such wave')
		})
		wave.subscribe((value) => heard.push(value))
		wave.set(2)
		stop()
		expect(heard).toEqual([2])
		expect(entries.map((entry) => entry.message)).toEqual(['what follows the shared value td.wave failed'])
	})
})
