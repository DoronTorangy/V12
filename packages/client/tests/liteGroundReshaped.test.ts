/**
 * The ground turned over and over with few frames between (a mission that floods its map cell by cell, turns its
 * environment for twenty minutes): the ground, its cliffs, the water and what stands on it made again and again, nothing
 * ever drawn of a geometry that was let go of (Lite's error 855, which the test renderer refuses too), and none left
 * behind on the card
 */
import { createMap, mapTerrain, updateMapTerrain, WATER_DEEP, WATER_NONE, WATER_SHALLOW } from '@v12-engine/engine'
import { createTestRenderer, type TestGeometry } from '@v12-engine/render/testing'
import { expect, it } from 'vitest'
import { GroundWorks } from '#client/client/groundWorks'
import { GroundView } from '#client/lite/ground/GroundView'

import { WaterfallView } from '#client/lite/water/WaterfallView'

it('a ground reshaped hundreds of times between and across frames draws nothing that is gone, and leaves nothing behind', async () => {
	const size = 64
	const map = createMap({ width: size, depth: size, tileset: [] })
	const terrain = mapTerrain(map)
	const renderer = createTestRenderer({ map: { width: size, depth: size } })
	Object.assign(renderer.camera, { position: [32, 40, -8], target: [32, 0, 32] })
	const ground = new GroundView(renderer, terrain, { colors: [[0.2, 0.3, 0.1]], textures: [] }, new GroundWorks())
	await ground.texturesReady
	const falls = new WaterfallView(renderer, terrain)
	await falls.ready
	const alive = () => renderer.recorded.geometries.filter((each) => !each.disposed).length
	let most = 0
	const steps = 300
	for (let step = 0; step < steps; step++) {
		// a flood that comes and goes, a hill that rises and sinks, cliffs beside them, each a patch of its own
		const x = 4 + ((step * 7) % 52)
		const z = 4 + ((step * 13) % 52)
		for (let dz = 0; dz < 4; dz++)
			for (let dx = 0; dx < 4; dx++) {
				const cell = (z + dz) * size + x + dx
				map.water[cell] = [WATER_DEEP, WATER_NONE, WATER_SHALLOW][step % 3]
				map.levels[cell] = step % 5 === 0 ? 1 : 0
			}
		const area = { x, z, width: 4, depth: 4 }
		updateMapTerrain(map, terrain, area)
		ground.update(step % 30 === 29 ? undefined : area)
		falls.groundChanged(area)
		if (step % 20 === 0) ground.setLooks({ colors: [[0.2, 0.3 + (step % 7) / 100, 0.1]], textures: [] })
		// a frame now and then: most of it is between two of them
		if (step % 10 !== 0) continue
		await new Promise((resolve) => setTimeout(resolve, 0))
		falls.frame(1 / 60)
		renderer.frame()
		expect(renderer.live().every((batch) => !(batch.geometry as TestGeometry).disposed)).toBe(true)
		if (step < steps / 2) most = Math.max(most, alive())
	}
	expect(most).toBeGreaterThan(0)
	expect(alive()).toBeLessThanOrEqual(most + 4)
	falls.dispose()
	ground.dispose()
}, 60_000)
