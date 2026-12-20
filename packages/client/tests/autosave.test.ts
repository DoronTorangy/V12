/**
 * Saves the game makes by itself and the quick save (campaign plan SV1): every so many seconds of the game, not of the
 * wall's clock, under names used again in turn; the quick save made again in its place and opened by its key
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { madeByItself, QUICK_SAVE, quickLoad, saveInPlace, startAutosave } from '#client/client/autosave'
import type { SavedGameSummary } from '#client/client/saves'
import type { SavesController } from '#client/client/screens/saves'

/** Saves kept in a list, each made at the seconds of the game it is told */
function fakeSaves(seconds: () => number) {
	let list: SavedGameSummary[] = []
	let made = 0
	const opened: string[] = []
	const saves: SavesController = {
		list: () => list,
		said: () => '',
		canSave: () => true,
		defaultName: () => 'Game',
		problem: () => undefined,
		refresh: async () => {},
		save: async (name) => {
			const saved = { id: `s${++made}`, name: name ?? 'Game', scene: 'play', args: {}, at: made, seconds: seconds() }
			list = [saved, ...list]
			return saved
		},
		load: async (id) => void opened.push(id),
		remove: async (id) => void (list = list.filter((saved) => saved.id !== id))
	}
	return { saves, names: () => list.map((saved) => saved.name), opened }
}

/** Lets what the saves did, a step at a time, be done */
const settle = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve()
}

describe('a game that saves by itself', () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => vi.useRealTimers())

	it('saves every so many seconds of the game, not of the clock, under names used again in turn', async () => {
		let time = 0
		const { saves, names } = fakeSaves(() => time)
		const stop = startAutosave(saves, { every: 60, atStart: true, keep: 2 }, () => time)
		await settle()
		expect(names()).toEqual(['Autosave 1'])
		// the wall's clock goes on, the game's does not (paused): nothing more
		await vi.advanceTimersByTimeAsync(120_000)
		expect(names()).toEqual(['Autosave 1'])
		time = 61
		await vi.advanceTimersByTimeAsync(1000)
		expect(names()).toEqual(['Autosave 2', 'Autosave 1'])
		time = 125
		await vi.advanceTimersByTimeAsync(1000)
		// the oldest made again in its place: two kept
		expect(names()).toEqual(['Autosave 1', 'Autosave 2'])
		stop()
		time = 500
		await vi.advanceTimersByTimeAsync(5000)
		expect(names()).toHaveLength(2)
	})

	it('does not save at the start of a game loaded from a save, and waits a whole time from it', async () => {
		let time = 200
		const { saves, names } = fakeSaves(() => time)
		const stop = startAutosave(saves, { atStart: true }, () => time, 1000, true)
		await vi.advanceTimersByTimeAsync(1000)
		expect(names()).toEqual([])
		time = 499
		await vi.advanceTimersByTimeAsync(1000)
		expect(names()).toEqual([])
		time = 500
		await vi.advanceTimersByTimeAsync(1000)
		expect(names()).toEqual(['Autosave 1'])
		stop()
	})
})

describe('the quick save', () => {
	it('is made again in its place, opened by its key, and listed first with the autosaves', async () => {
		const { saves, names, opened } = fakeSaves(() => 0)
		expect(await quickLoad(saves)).toBe('There is no quick save')
		await saves.save('Before the bridge')
		await saveInPlace(saves, QUICK_SAVE)
		await saveInPlace(saves, QUICK_SAVE)
		expect(names().filter((name) => name === QUICK_SAVE)).toHaveLength(1)
		await quickLoad(saves)
		expect(opened).toEqual([saves.list().find((saved) => saved.name === QUICK_SAVE)!.id])
		await saves.save('Autosave 1')
		await saves.save('Later')
		expect(madeByItself(saves.list()).map((saved) => saved.name)).toEqual([QUICK_SAVE, 'Autosave 1', 'Later', 'Before the bridge'])
	})
})
