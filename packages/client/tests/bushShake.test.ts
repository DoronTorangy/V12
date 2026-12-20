/** Bushes and tall grass shaken by who is in them (`BushShake`): who steps in, and who is found standing there */
import { describe, expect, it } from 'vitest'
import { BushShake } from '../src/client/bushShake'
import type { CellWalker } from '../src/client/cellLayerViews'

const walker = (id: number, moving: boolean): CellWalker => ({ id, x: id * 4, z: 0, moving, own: true })

describe('the shake of bushes', () => {
	it('hears of one walking in, kicked and rustled, at once', () => {
		const shake = new BushShake()
		const entered: number[] = []
		shake.update(1 / 60, [walker(1, true)], (each) => entered.push(each.id))
		expect(entered).toEqual([1])
		expect(shake.active).toBe(1)
	})

	it('parts them quietly round those found standing in them: no rustle as a scene of units in tall grass opens', () => {
		const shake = new BushShake()
		const entered: number[] = []
		const standing = [walker(1, false), walker(2, false), walker(3, false)]
		shake.update(1 / 60, standing, (each) => entered.push(each.id))
		expect(entered).toEqual([])
		// they still part the grass round them
		expect(shake.active).toBe(3)
		// one of them walks on, still in them: not a step in either
		shake.update(1 / 60, [walker(1, true), ...standing.slice(1)], (each) => entered.push(each.id))
		expect(entered).toEqual([])
	})
})
