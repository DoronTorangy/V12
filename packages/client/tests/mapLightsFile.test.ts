/**
 * Lights standing on a map (lights-plan L3): kept with the map through its file. Their checks are the client's (its
 * `lookRules.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import { createMap, parseMap, serializeMap } from '@v12-engine/engine'
import type { MapLightSource } from '@v12-engine/client'

const LAMP: MapLightSource = {
	id: 1,
	name: 'gate lamp',
	x: 10,
	z: 12,
	height: 3,
	color: [1, 0.7, 0.4],
	range: 9,
	when: { from: 20, to: 6 },
	flicker: 0.1
}

describe('map lights', () => {
	it('are kept with the map through its file', () => {
		const map = { ...createMap({ width: 32, depth: 32, game: 'lamps' }), environment: { lights: [LAMP] } }
		expect(parseMap(JSON.parse(JSON.stringify(serializeMap(map)))).environment?.lights).toEqual([LAMP])
	})
})
