/**
 * The Material panel's model (docs/editor/look.md#materials): what the look says of one material changed field by field, a field taken out, a material and the model's `material` taken out with the
 * last; the file's materials listed with the meshes drawn with each. The panel drawn: `materialPanel.dom.test.tsx`
 */
import { describe, expect, it } from 'vitest'
import type { ModelDef } from '@v12-engine/client'
import type { LooksFile } from '@v12-engine/client/looks-file'
import type { ModelAnatomy } from '@v12-engine/client/common'
import { materialRows, withLookModel, withMaterialDef } from '#editor/editor/materialModel'

const knight: ModelDef = { src: 'knight.glb', scale: 1 }

describe('what a look says of a material, changed', () => {
	it('lays the fields given over it, takes out one given as nothing, and the rest with the last', () => {
		const red = withMaterialDef(knight, 'armor', { color: [1, 0, 0] })
		expect(red.material).toEqual({ armor: { color: [1, 0, 0] } })
		const shining = withMaterialDef(red, 'armor', { emissive: [0, 0, 1] })
		expect(shining.material?.armor).toEqual({ color: [1, 0, 0], emissive: [0, 0, 1] })
		expect(withMaterialDef(shining, 'armor', { color: undefined }).material?.armor).toEqual({ emissive: [0, 0, 1] })
		const plain = withMaterialDef(shining, 'armor', null)
		expect(plain).toEqual(knight)
		expect('material' in plain).toBe(false)
		expect(withMaterialDef(withMaterialDef(red, '*', { roughness: 0.5 }), 'armor', null).material).toEqual({ '*': { roughness: 0.5 } })
	})

	it('goes into the type’s entry of the looks file, the rest of it kept', () => {
		const file: LooksFile = { knight: { height: 2 }, archer: { height: 1 } }
		expect(withLookModel(file, 'knight', knight)).toEqual({ knight: { height: 2, model: knight }, archer: { height: 1 } })
	})
})

/** A file of two materials, one on a cape and one on a body and a helmet */
const anatomy = {
	tree: [
		{
			index: 0,
			name: 'root',
			kind: 'node',
			children: [
				{ index: 1, name: 'Body', kind: 'mesh', mesh: { index: 0, name: 'Body', primitives: [{ material: 0 }] }, children: [] },
				{ index: 2, name: 'Helmet', kind: 'mesh', mesh: { index: 1, name: 'Helmet', primitives: [{ material: 0 }] }, children: [] },
				{ index: 3, name: 'Cape', kind: 'mesh', mesh: { index: 2, name: 'Cape', primitives: [{ material: 1 }] }, children: [] }
			]
		}
	],
	materials: [
		{ index: 0, name: 'armor' },
		{ index: 1, name: 'cloth' }
	]
} as unknown as ModelAnatomy

describe('the materials listed', () => {
	it('are every one first, then the file’s with the meshes drawn with each, then what the look names that the file has not', () => {
		const rows = materialRows(anatomy, { ...knight, material: { cloth: { color: [1, 1, 1] }, gone: {} } })
		expect(rows.map((row) => [row.name, row.meshes, row.said])).toEqual([
			['*', [], false],
			['armor', ['Body', 'Helmet'], false],
			['cloth', ['Cape'], true],
			['gone', [], true]
		])
	})
})
