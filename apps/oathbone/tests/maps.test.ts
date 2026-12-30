import { checkMap, type GameMap } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { finish, fresh, point, registry, sea } from '../scripts/maps/lib'
import workshop from '../scripts/maps/workshop'
import { environments } from '../src/look/environments'
import { tree } from '../src/look/trees'

const small = (): GameMap =>
	fresh({ id: 'small', name: 'Small', played: { width: 24, depth: 24 }, margin: 4, tile: 'meadow', environment: environments.meeting })

describe('the map library', () => {
	const map = workshop()

	it('gives a map the engine finds nothing wrong with', () => {
		expect(checkMap(map, registry()).filter((problem) => problem.error)).toEqual([])
	})

	it('gives the same map every time', () => {
		expect(workshop()).toEqual(map)
	})

	it('stands trees to fell behind a base, each drawn as one of the scenery', () => {
		const trees = map.objects.filter((each) => each.type === 'tree')
		expect(trees.length).toBeGreaterThan(100)
		for (const each of trees) expect(tree.looks).toHaveProperty([each.look!])
	})

	it('says which place cannot be walked to', () => {
		const island = small()
		point(island, 'near', { x: 8, z: 8 })
		point(island, 'isle', { x: 26, z: 26 })
		sea(island, (x, z) => (x + z > 30 && x + z < 42 ? 1 : 0), 1)
		expect(() => finish(island)).toThrow(/isle/)
	})

	it('says which name is missing', () => {
		expect(() => finish(small(), { names: ['gate'] })).toThrow(/gate/)
	})
})
