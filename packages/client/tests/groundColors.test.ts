/**
 * The colours of the unpainted ground are the game's (features-plan V7): lush, dry, dirt, rock and a bed by height and
 * slope, or a function of its own, for the ground, the minimap and pictures of maps; the water on them in the map's
 * colours of it
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, mapTerrain, WATER_DEEP } from '@v12-engine/engine'
import { cellColor, groundColor, groundColorOf } from '#client/client/groundColors'
import { mapPicture } from '#client/client/mapPicture'
import { fixtureGame } from '@v12-engine/engine/testing'

const SAND: [number, number, number] = [0.85, 0.75, 0.5]

describe('the colours of unpainted ground', () => {
	it('are the client’s grass where the game says nothing, and the game’s by height and slope where it does', () => {
		expect(groundColor(0, 0)).toEqual(groundColorOf()(0, 0))
		const desert = groundColorOf({ lush: SAND, dry: SAND, dirt: [0.7, 0.5, 0.3], rock: [0.6, 0.4, 0.3] })
		expect(desert(0, 0)).toEqual(SAND)
		// the steepest is rock
		expect(desert(1.2, 0)).toEqual([0.6, 0.4, 0.3])
		// or a function of the game's own
		expect(groundColorOf(() => [1, 0, 0])(0.3, 4)).toEqual([1, 0, 0])
	})

	it('colour the minimap and pictures of maps, and their water in the map’s colours', () => {
		const map = createMap({ width: 8, depth: 8 })
		map.water[0] = WATER_DEEP
		map.environment = { water: { deep: [0, 0, 0.5] } }
		const terrain = mapTerrain(map)
		expect(cellColor(terrain, 0, 0, 0, [], { water: map.environment.water })).toEqual([0, 0, 0.5])
		expect(cellColor(terrain, 4, 4, 0, [], { ground: { lush: SAND, dry: SAND } })).toEqual(SAND)
		const picture = mapPicture(map, createRegistry(fixtureGame()), { groundColors: { lush: SAND, dry: SAND }, starts: false, footprints: false })
		// the picture has z = 0 at its bottom
		const at = (x: number, z: number) => {
			const y = picture.height - 1 - z
			return [...picture.pixels.slice((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 3)]
		}
		expect(at(4, 4)).toEqual(SAND.map((v) => Math.round(v * 255)))
		expect(at(0, 0)).toEqual([0, 0, Math.round(0.5 * 255)])
	})
})
