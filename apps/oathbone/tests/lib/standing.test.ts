/** The great scenery as the maps and the rules know it: `scenery.json` against the models there are, and what `setDown` shuts */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { environments } from '../../src/look/environments'
import scenery from '../../src/look/scenery.json'
import { fresh, setDown, sizeOf, wallAlong } from '../../scripts/maps/lib'

const MODELS = join(import.meta.dirname, '../../public/models')
const known = Object.entries(scenery as unknown as Record<string, { steps?: string[]; dead?: string }>)
const land = () => fresh({ id: 'trial', name: 'Trial', played: { width: 40, depth: 40 }, tile: 'meadow', environment: environments.harbor })

describe('scenery.json', () => {
	it('names only models that are there', () => {
		const missing = known
			.flatMap(([name, { steps = [], dead }]) => [name, ...steps, ...(dead ? [dead] : [])])
			.filter((name) => !existsSync(join(MODELS, `${name}.glb`)))
		expect(missing).toEqual([])
	})
	it('knows every step of a thing by itself too', () => {
		const names = new Set(known.map(([name]) => name))
		expect(known.flatMap(([, { steps = [] }]) => steps).filter((step) => !names.has(step))).toEqual([])
	})
})

describe('setDown', () => {
	const shutAt = (map: ReturnType<typeof land>, x: number, z: number) => map.pathing![Math.floor(z) * map.width + Math.floor(x)] !== 0
	it('shuts the cells along a house, turned as it is', () => {
		const { wide } = sizeOf('farmhouse_1')
		const map = land()
		setDown(map, 'farmhouse_1', { x: 50.5, z: 50.5 })
		expect(shutAt(map, 50.5 + wide / 2 - 0.6, 50.5)).toBe(true)
		expect(shutAt(map, 50.5, 50.5 + wide / 2 - 0.6)).toBe(false)
		const turned = land()
		setDown(turned, 'farmhouse_1', { x: 50.5, z: 50.5 }, { yaw: Math.PI / 2 })
		expect(shutAt(turned, 50.5 + wide / 2 - 0.6, 50.5)).toBe(false)
		expect(shutAt(turned, 50.5, 50.5 + wide / 2 - 0.6)).toBe(true)
	})
	it('lays pieces end to end along a line', () => {
		const pieces = wallAlong(
			land(),
			[
				{ x: 40, z: 40 },
				{ x: 58, z: 40 }
			],
			'farmhouse_1'
		)
		expect(pieces.map(({ at }) => at.x)).toEqual([43, 49, 55])
	})
})
