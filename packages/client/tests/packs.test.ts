/**
 * A game's packs of content in the page (campaign plan RC6): fetched before its world is made, counted for the loading
 * screen, checked against the pack's schema, composed in the order named, their looks laid over the view, the game
 * known by the id it has with them; made once a game
 */
import { describe, expect, it } from 'vitest'
import { loadedGame, gameById, mergePacks } from '@v12-engine/client'
import { fixtureGame } from '@v12-engine/engine/testing'

const gnomes = {
	id: 'gnomes',
	version: '1.0.0',
	units: [{ id: 'tinker', name: 'Tinker', kind: 'unit', radius: 0.4, stats: { health: 150 }, sight: 9 }],
	looks: { tinker: { height: 1.4 } }
}
const tall = {
	id: 'tall',
	version: '1.0.0',
	requires: ['gnomes'],
	units: [{ id: 'tinker', name: 'Tall tinker', kind: 'unit', radius: 0.4, stats: { health: 300 }, sight: 9 }]
}
const files: Record<string, string> = {
	'/packs/gnomes/pack.json': JSON.stringify(gnomes),
	'/packs/tall/pack.json': JSON.stringify(tall),
	'/packs/wrong/pack.json': JSON.stringify({
		id: 'wrong',
		version: '1.0.0',
		units: [{ id: 'x', name: 'X', kind: 'unit', radius: 'wide', stats: { health: 1 }, sight: 1 }]
	})
}
const fetched: string[] = []
const fetchText = async (url: string) => (fetched.push(url), files[url])

describe('a game’s packs of content in the page', () => {
	it('are fetched and counted, composed in the order named, their looks laid over the view, the game known by its new id', async () => {
		const game = loadedGame({ ...fixtureGame(), id: 'packed' }, { units: { looks: {} } }, ['/packs/gnomes/pack.json', '/packs/tall/pack.json'], false)
		const told: [number, number][] = []
		const packed = await mergePacks(game, (done, total) => told.push([done, total]), fetchText)
		expect(told).toEqual([
			[0, 2],
			[1, 2],
			[2, 2]
		])
		expect(packed.id).toBe('packed+gnomes+tall')
		// the second, which requires the first, goes over it (two that change one thing and know nothing of each other do not go together, as mods)
		expect(packed.rules.units.find((unit) => unit.id === 'tinker')?.name).toBe('Tall tinker')
		expect(packed.view.units.looks?.tinker).toMatchObject({ height: 1.4 })
		expect(gameById('packed+gnomes+tall')).toBe(packed)
		// once a game: the same again, nothing fetched again
		const count = fetched.length
		expect(await mergePacks(game, undefined, fetchText)).toBe(packed)
		expect(fetched.length).toBe(count)
		// a game without packs is as it is
		const plain = loadedGame(fixtureGame(), { units: { looks: {} } }, [], false)
		expect(await mergePacks(plain)).toBe(plain)
	})

	it('refuse a pack that is not one, saying which and where, and try it again the next time', async () => {
		const game = loadedGame({ ...fixtureGame(), id: 'refused' }, { units: { looks: {} } }, ['/packs/wrong/pack.json'], false)
		await expect(mergePacks(game, undefined, fetchText)).rejects.toThrow('/packs/wrong/pack.json: units[0].radius: is a string, not number')
		const count = fetched.length
		await expect(mergePacks(game, undefined, fetchText)).rejects.toThrow()
		expect(fetched.length).toBe(count + 1)
	})
})
