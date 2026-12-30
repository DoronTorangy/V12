/**
 * A scene fetched ahead of its opening (LD3): its code, the files of what its map has and not those of the rest, once;
 * a menu says which (`MenuDef.warm`), and `app.warm` the same in code. What fails is said, and fails nothing
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMap, type GameMap, type Rules } from '@v12-engine/engine'
import { gameScene, lazyScene, menuScene, startApp } from '@v12-engine/client/app'
import { Assets } from '#client/client/assets'
import { filesToWarm } from '#client/client/warmFiles'
import { lookedFor, scopedSounds, scopedTypes, typesOfMap } from '#client/client/lookFiles'
import type { GameView } from '#client/client/view'

vi.mock('#client/ui/loadGame', () => ({ loadGame: async () => ({}) }))

afterEach(() => {
	vi.unstubAllGlobals()
	document.body.replaceChildren()
})

const units = [
	{ id: 'hall', trains: ['worker'] },
	{ id: 'worker', builds: ['tower'], abilities: ['repair'] },
	{ id: 'tower', upgradesTo: 'keep' },
	{ id: 'keep' },
	{ id: 'dragon', abilities: ['breath'] }
] as unknown as Rules['units']
const rules = { id: 'tested', name: 'Tested', units, startingBase: { hall: 'hall', workers: { type: 'worker', count: 1 } } } as unknown as Rules
const model = (src: string) => ({ model: { src, scale: 1 } })
const view = {
	units: { looks: { hall: model('hall.glb'), worker: model('worker.glb'), tower: model('tower.glb'), keep: model('keep.glb'), dragon: model('dragon.glb') } },
	sounds: {
		click: 'click',
		victory: 'won',
		defeat: 'lost',
		music: ['song'],
		unit: {},
		building: {},
		types: { worker: { select: 'yes' }, dragon: { select: 'roar' } },
		abilities: { repair: 'hammer', breath: 'fire' }
	}
} as unknown as GameView
const unit = lookedFor({
	unit: (id) => {
		const found = units.find((def) => def.id === id)
		if (!found) throw new Error('none')
		return found
	}
})
const map = (): GameMap => {
	const made = createMap({ name: 'Tested', width: 8, depth: 8, players: 1, game: 'tested' })
	made.objects.push({ id: 1, type: 'hall', owner: 0, x: 2, z: 2, facing: 0, scale: 1 } as GameMap['objects'][number])
	return made
}

describe('what a game wants first', () => {
	it('is what the map has and all that that makes', () => {
		expect([...scopedTypes(['hall'], unit)].sort()).toEqual(['hall', 'keep', 'tower', 'worker'])
		// (one the game does not have is known as it is, and makes nothing)
		expect([...scopedTypes(['ghost'], unit)]).toEqual(['ghost'])
		const camped = map()
		camped.camps.push({ id: 1, x: 1, z: 1, units: ['dragon'] } as GameMap['camps'][number])
		expect([...typesOfMap(camped, { hall: 'hall', workers: { type: 'worker' }, units: [{ type: 'keep' }] })].sort()).toEqual(['dragon', 'hall', 'keep', 'worker'])
	})

	it('has the sounds of those, and the own sounds of the game', () => {
		const wanted = scopedSounds(view, scopedTypes(['hall'], unit), unit)
		for (const name of ['click', 'won', 'yes', 'hammer']) expect(wanted(name)).toBe(true)
		for (const name of ['roar', 'fire']) expect(wanted(name)).toBe(false)
		// a sound two have is had for the one on the map
		const shared = { ...view, sounds: { ...view.sounds, types: { worker: { select: 'grunt' }, dragon: { select: 'grunt' } } } } as GameView
		expect(scopedSounds(shared, new Set(['worker']), unit)('grunt')).toBe(true)
	})

	it('gives the files, all of them where the view says `all` or nothing is known of the map', async () => {
		const assets = new Assets(undefined, '/', async () => new Response('{}'))
		const files = await filesToWarm({ view, map: map(), rules }, assets)
		expect(files).toContain('/models/hall.glb')
		expect(files).toContain('/models/keep.glb')
		expect(files).not.toContain('/models/dragon.glb')
		const all = { ...view, files: { preload: 'all' as const } }
		expect(await filesToWarm({ view: all, map: map(), rules }, assets)).toContain('/models/dragon.glb')
		const none = { ...view, files: { preload: [] } }
		expect((await filesToWarm({ view: none, map: map(), rules }, assets)).filter((file) => file.endsWith('.glb'))).toEqual([])
		const later = { ...view, files: { later: ['keep'] } }
		expect(await filesToWarm({ view: later, map: map(), rules }, assets)).not.toContain('/models/keep.glb')
		expect(await filesToWarm({ view, rules: { ...rules, startingBase: undefined } as Rules }, assets)).toContain('/models/dragon.glb')
	})
})

describe('warming a scene', () => {
	function fetches() {
		const asked: string[] = []
		vi.stubGlobal('fetch', async (url: string) => {
			asked.push(String(url))
			return new Response('{}')
		})
		return asked
	}
	const played = () => gameScene({ id: 'play', game: { id: 'tested', rules, view } as never, map: map() })
	const target = () => document.body.appendChild(document.createElement('div'))

	it('fetches the code of a lazy scene and its files, once', async () => {
		const asked = fetches()
		const fetch = vi.fn(async () => played())
		const app = startApp({ target: target(), scenes: [lazyScene('play', 'Play', fetch)], guards: false })
		await app.warm('play')
		await app.warm({ id: 'play' })
		expect(fetch).toHaveBeenCalledOnce()
		expect(asked.filter((url) => url.endsWith('hall.glb'))).toHaveLength(1)
		expect(asked.some((url) => url.endsWith('dragon.glb'))).toBe(false)
		app.dispose()
	}, 30_000)

	it('says a scene the app has not, and of one that does not come it says so and fails nothing', async () => {
		fetches()
		const fetch = vi.fn(async (): Promise<never> => {
			throw new Error('no network')
		})
		const app = startApp({ target: target(), scenes: [lazyScene('play', 'Play', fetch)], guards: false })
		await expect(app.warm('nowhere')).rejects.toThrow('nowhere')
		await app.warm('play')
		// and asked again it tries again
		await app.warm('play')
		expect(fetch).toHaveBeenCalledTimes(2)
		app.dispose()
	}, 30_000)

	it('is what a menu says it leads to, as it is drawn; and what it names is checked', async () => {
		const asked = fetches()
		const home = menuScene({ id: 'home', name: 'Home', title: 'Home', buttons: [], warm: ['play'] })
		const app = startApp({ target: target(), scenes: [home, played()], start: 'home', guards: false })
		await expect.poll(() => asked.some((url) => url.endsWith('hall.glb')), { timeout: 20_000 }).toBe(true)
		app.dispose()
		expect(() => startApp({ target: target(), scenes: [home], start: 'home' })).toThrow('play')
	}, 30_000)
})
