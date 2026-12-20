/**
 * A game's maps from its map files (`mapsFrom`, master plan OG1): each by the name of its file, read; two files of one
 * name, and a file that cannot be read, said with the path
 */
import { createMap, mapsFrom, serializeMap } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'

const file = (name: string) => serializeMap(createMap({ name, width: 32, depth: 32, players: 2, game: 'maps-test' }))

describe('mapsFrom', () => {
	it('reads each file, named by its file without the folder and .vgmap.json', () => {
		const maps = mapsFrom({ './maps/field.vgmap.json': file('Field'), '../maps/hills.vgmap.json': file('Hills') })
		expect(Object.keys(maps)).toEqual(['field', 'hills'])
		expect(maps.field.name).toBe('Field')
		expect(maps.hills.width).toBe(32)
	})

	it('says which file cannot be read, and two files of one name', () => {
		expect(() => mapsFrom({ './maps/broken.vgmap.json': { width: 3 } })).toThrow(/^\.\/maps\/broken\.vgmap\.json: Map file/)
		expect(() => mapsFrom({ './a/field.vgmap.json': file('A'), './b/field.vgmap.json': file('B') })).toThrow(/two files are named "field"/)
	})

	it('given loaders, reads nothing until a map is asked for, then once, and names each by its file', async () => {
		const loaded: string[] = []
		const loader = (name: string) => async () => {
			loaded.push(name)
			return file(name)
		}
		const maps = mapsFrom({ './maps/field.vgmap.json': loader('Field'), '../maps/hills.vgmap.json': loader('Hills') })
		expect(Object.keys(maps)).toEqual(['field', 'hills'])
		expect(loaded).toEqual([])
		const first = await maps.hills()
		expect(first.name).toBe('Hills')
		expect(await maps.hills()).toBe(first)
		expect(loaded).toEqual(['Hills'])
		expect((await maps.field()).width).toBe(32)
	})

	it('takes a module whose default is the file (a lazy glob without `import: default`)', async () => {
		const maps = mapsFrom({ './maps/field.vgmap.json': async () => ({ default: file('Field') }) })
		expect((await maps.field()).name).toBe('Field')
	})

	it('says the path of a loaded file that cannot be read, and tries it again next time', async () => {
		let calls = 0
		const maps = mapsFrom({
			'./maps/broken.vgmap.json': async () => {
				calls++
				return calls === 1 ? { width: 3 } : file('Mended')
			}
		})
		await expect(maps.broken()).rejects.toThrow(/^\.\/maps\/broken\.vgmap\.json: Map file/)
		expect((await maps.broken()).name).toBe('Mended')
		expect(() => mapsFrom({ './a/field.vgmap.json': async () => file('A'), './b/field.vgmap.json': async () => file('B') })).toThrow(
			/two files are named "field"/
		)
		expect(() => mapsFrom({ './a/field.vgmap.json': async () => file('A'), './b/hills.vgmap.json': file('B') })).toThrow(/some are given and some loaded|some files are given/)
	})
})
