/**
 * One picture of a map for everything that shows one (X2): the ground drawn one way for the minimap and the lists
 * (`groundPicture`), and a list's pictures kept by what the map is known by, so that a list of twenty draws them once
 */
import { createMap, createRegistry, type Rules, mapTerrain } from '@v12-engine/engine'
import { describe, expect, it, vi } from 'vitest'
import { groundPicture, mapPicture } from '#client/client/mapPicture'
import { keptMapPicture, keptMapPictures, mapPictureUrl } from '#client/client/mapPictureUrl'
import { tileColors } from '#client/client/groundColors'

const game: Rules = { id: 'pictures', name: 'Pictures', units: [], abilities: [] }
const registry = createRegistry(game)

describe('the ground of a picture of a map', () => {
	it('is the lists’ (a colour a cell, flat) and the minimap’s (relief, more pixels a cell) from one drawing', () => {
		const map = createMap({ width: 8, depth: 8 })
		const terrain = mapTerrain(map)
		const colors = tileColors(registry, undefined, map.tileset)
		const flat = groundPicture(terrain, colors)
		expect([flat.width, flat.height]).toEqual([8, 8])
		// what a picture of a map draws its ground with
		const whole = mapPicture(map, registry, { regions: false, paths: false, starts: false, footprints: false })
		expect(whole.pixels).toEqual(flat.pixels)
		const fine = groundPicture(terrain, colors, { resolution: 2, relief: true })
		expect([fine.width, fine.height]).toEqual([16, 16])
		// on flat ground relief changes nothing
		expect([...fine.pixels.slice(0, 4)]).toEqual([...flat.pixels.slice(0, 4)])
	})

	it('is drawn of a part of the map alone as that part is in the whole', () => {
		const map = createMap({ width: 8, depth: 8 })
		const terrain = mapTerrain(map)
		terrain.heights.forEach((_, i) => (terrain.heights[i] = (i * 7) % 5))
		const colors = tileColors(registry, undefined, map.tileset)
		const whole = groundPicture(terrain, colors, { resolution: 2, relief: true })
		const part = groundPicture(terrain, colors, { resolution: 2, relief: true, area: { x: 3, z: 1, width: 2, depth: 4 } })
		expect([part.width, part.height]).toEqual([4, 8])
		// its top row is the far side of the part, 8 - 1 - 4 cells down from the far side of the map
		const row = (at: number) => [...whole.pixels.slice((at * 16 + 6) * 4, (at * 16 + 10) * 4)]
		expect([...part.pixels]).toEqual(Array.from({ length: 8 }, (_, at) => row(6 + at)).flat())
	})
})

describe('a list’s pictures of maps', () => {
	it('are kept by their key: asked again, not drawn again, and found by the key alone', () => {
		const map = createMap({ width: 8, depth: 8 })
		const made = vi.spyOn(document, 'createElement')
		const before = keptMapPictures()
		const first = mapPictureUrl(map, registry, {}, 48, {}, 'browser:a:1')
		const drawn = made.mock.calls.length
		expect(mapPictureUrl(map, registry, {}, 48, {}, 'browser:a:1')).toBe(first)
		expect(made.mock.calls.length).toBe(drawn)
		expect(keptMapPictures()).toBe(before + 1)
		expect(keptMapPicture('browser:a:1', 48)).toBe(first)
		// another size or time is another picture
		expect(keptMapPicture('browser:a:1', 64)).toBeUndefined()
		expect(keptMapPicture('browser:a:2', 48)).toBeUndefined()
		// without a key: drawn each time, kept never
		mapPictureUrl(map, registry, {}, 48)
		expect(made.mock.calls.length).toBeGreaterThan(drawn)
		expect(keptMapPictures()).toBe(before + 1)
		made.mockRestore()
	})
})
