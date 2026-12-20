/**
 * The cloud layer in the editor (S2): set field by field in code, its patches laid, changed and taken away, each a
 * step; the Look panel's Cloud layer as settings. The layer as drawn is the client's (its tests are there)
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { LookStore, lookSettingWords, type LookStoreHost } from '#editor/editor/lookSettings'
import { MapEditor } from '#editor/editor/MapEditor'

describe('the cloud layer in the editor', () => {
	const game: Rules = { id: 'cloudy', name: 'Cloudy', units: [], abilities: [] }
	const editorFor = () => new MapEditor(createMap({ width: 64, depth: 64 }), createRegistry(game))

	it('is set field by field in code, its patches laid, changed and taken away, each a step', () => {
		const editor = editorFor()
		editor.look.setCloudLayer({ height: 25 })
		expect(editor.map.environment?.cloudLayer).toEqual({ height: 25 })
		editor.markers.addRegion({ kind: 'circle', x: 20, z: 20, radius: 5 }, 'peak')
		expect(editor.look.add('cloudPatches', { shape: { region: 'peak' }, cover: 0.8 }).id).toBe(1)
		expect(editor.look.add('cloudPatches', { shape: { kind: 'rect', x: 90, z: 10, width: 8, depth: 8 } }).id).toBe(2)
		expect(editor.look.cloudPatches[1].shape).toEqual({ kind: 'rect', x: 64, z: 10, width: 8, depth: 8 })
		editor.look.set('cloudPatches', 1, { softness: 2 })
		expect(editor.look.cloudPatches[0]).toEqual({ id: 1, shape: { region: 'peak' }, cover: 0.8, softness: 2 })
		editor.look.remove('cloudPatches', [2])
		editor.look.remove('cloudPatches', [1])
		expect(editor.map.environment?.cloudLayer).toEqual({ height: 25 })
		editor.undo()
		expect(editor.look.cloudPatches).toHaveLength(1)
		editor.look.setCloudLayer(undefined)
		expect(editor.map.environment?.cloudLayer).toBeUndefined()
	})

	it('is the Look panel’s Cloud layer, as settings: on, then its own, searchable', () => {
		const editor = editorFor()
		const client = { edit: (change: (editor: MapEditor) => void) => change(editor) } as LookStoreHost
		const look = new LookStore(client, () => editor.map.environment ?? {})
		expect(look.listIn('Cloud layer').map((def) => def.id)).toEqual(['cloudLayer'])
		look.set('cloudLayer', true)
		expect(editor.map.environment?.cloudLayer).toEqual({ shadows: 0.4 })
		expect(look.listIn('Cloud layer').map((def) => def.id)).toEqual([
			'cloudLayer',
			'cloudLayerHeight',
			'cloudLayerScale',
			'cloudLayerCover',
			'cloudLayerOpacity',
			'cloudLayerShadows',
			'cloudLayerVolumetric',
			'cloudLayerColor',
			'cloudLayerOwnDrift',
			'cloudLayerSwing'
		])
		look.set('cloudLayerVolumetric', true)
		expect(look.listIn('Cloud layer').map((def) => def.id)).toContain('cloudLayerThickness')
		look.set('cloudLayerThickness', 8)
		expect(editor.map.environment?.cloudLayer).toEqual({ shadows: 0.4, volumetric: true, thickness: 8 })
		look.set('cloudLayerVolumetric', false)
		expect(editor.map.environment?.cloudLayer).toEqual({ shadows: 0.4, thickness: 8 })
		look.set('cloudLayerOwnDrift', true)
		look.set('cloudLayerDriftZ', 2)
		look.set('cloudLayerSwing', 6)
		expect(editor.map.environment?.cloudLayer).toEqual({ shadows: 0.4, thickness: 8, drift: { x: 1, z: 2 }, swing: { seconds: 30, amount: 6 } })
		look.set('cloudLayerSwing', 0)
		expect(editor.map.environment?.cloudLayer?.swing).toBeUndefined()
		expect(lookSettingWords('Cloud layer')).toContain('shadows')
	})
})
