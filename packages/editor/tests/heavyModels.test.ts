/**
 * A model of the map over the size budget with no lighter levels (`heavyModelProblems`): said once for each, at its
 * first doodad, with how many stand; not for a light model, or one with its levels beside it
 */
import type { MapDoodad } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { heavyModelProblems, HEAVY_MODEL_RULE } from '#editor/editor/parts/checks'

const MB = 1024 * 1024
const doodad = (id: number, model: string): MapDoodad => ({ id, model, x: id, z: id, scale: 1, rotation: 0 }) as unknown as MapDoodad

describe('heavy models', () => {
	it('are told once, at the first doodad of the model, with how many stand and what to do', () => {
		const problems = heavyModelProblems(
			[doodad(1, 'trees/oak.glb'), doodad(2, 'trees/oak.glb'), doodad(3, 'rocks/big.glb')],
			[
				{ src: 'trees/oak.glb', size: 4.2 * MB },
				{ src: 'rocks/big.glb', size: 5 * MB }
			]
		)
		expect(problems).toHaveLength(2)
		expect(problems[0]).toMatchObject({ rule: HEAVY_MODEL_RULE, about: { doodad: 1 } })
		expect(problems[0].message).toContain('trees/oak.glb is 4.2 MB')
		expect(problems[0].message).toContain('all 2 of its doodads')
		expect(problems[1].message).toContain('its doodad is drawn')
		expect(problems[1].message).toContain('Make lighter levels')
	})

	it('are not told for a light model, or one with its levels beside it, or one that is not in the project', () => {
		const problems = heavyModelProblems(
			[doodad(1, 'light.glb'), doodad(2, 'heavy.glb'), doodad(3, 'gone.glb')],
			[
				{ src: 'light.glb', size: 1 * MB },
				{ src: 'heavy.glb', size: 9 * MB },
				{ src: 'heavy.lod1.glb', size: 2 * MB }
			]
		)
		expect(problems).toEqual([])
	})
})
