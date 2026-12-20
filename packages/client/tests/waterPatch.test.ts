/**
 * The water's normals worked out over a patch of the ground (master plan OD1: a stroke of a brush moves the water's mesh
 * in place rather than making all of it again): the same as all of them worked out again
 */
import { createMap, mapTerrain, updateMapTerrain, WATER_DEEP } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { waterNormals } from '#client/client/groundLooks'

describe('the water lit over a patch', () => {
	it('is as when all of it is worked out again', () => {
		const map = createMap({ width: 40, depth: 40, tileset: [] })
		for (let z = 5; z < 35; z++) for (let x = 5; x < 35; x++) map.water[z * 40 + x] = WATER_DEEP
		const terrain = mapTerrain(map)
		const vertexOf = new Int32Array(terrain.vertsX * terrain.vertsZ).fill(-1)
		let count = 0
		for (let v = 0; v < vertexOf.length; v++) vertexOf[v] = count++
		const normals = waterNormals(terrain, vertexOf, count)
		// a hill raised under the water, as a brush would
		for (let iz = 15; iz <= 20; iz++) for (let ix = 15; ix <= 20; ix++) map.ground[iz * terrain.vertsX + ix] += 2
		updateMapTerrain(map, terrain, { x: 14, z: 14, width: 8, depth: 8 })
		const all = waterNormals(terrain, vertexOf, count)
		expect(all).not.toEqual(normals)
		// over the patch and as far round it as the blur reaches, into what it was
		waterNormals(terrain, vertexOf, count, { normals, x0: 10, z0: 10, x1: 26, z1: 26 })
		for (let i = 0; i < all.length; i++) expect(normals[i]).toBeCloseTo(all[i], 6)
	})
})
