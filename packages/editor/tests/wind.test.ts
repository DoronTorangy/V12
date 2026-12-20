/**
 * The Look panel's Wind (W1): a toggle, then where it blows, how strong and its gusts, each a step of the history; set
 * in code too. The wind itself is the client's
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { LookStore, lookSettingWords, type LookStoreHost } from '#editor/editor/lookSettings'
import { MapEditor } from '#editor/editor/MapEditor'

describe('the Look panel’s Wind', () => {
	const game: Rules = { id: 'windy', name: 'Windy', units: [], abilities: [] }
	function store() {
		const map = createMap({ width: 16, depth: 16 })
		const editor = new MapEditor(map, createRegistry(game))
		const client = { edit: (change: (editor: MapEditor) => void) => change(editor) } as LookStoreHost
		return { map, editor, store: new LookStore(client, () => map.environment ?? {}) }
	}

	it('is a toggle, then where it blows, how strong and its gusts, each a step of the history', () => {
		const { map, editor, store: look } = store()
		expect(look.listIn('Wind')).toEqual([expect.objectContaining({ id: 'wind', kind: 'toggle' })])
		look.set('wind', true)
		expect(map.environment?.wind).toEqual({ around: 90, strength: 0.4 })
		expect(look.listIn('Wind').map((def) => def.id)).toEqual(['wind', 'windAround', 'windStrength', 'windGusts'])
		look.set('windAround', 200)
		look.set('windStrength', 3)
		expect(map.environment?.wind).toEqual({ around: 200, strength: 1 })
		editor.undo()
		expect(map.environment?.wind?.strength).toBe(0.4)
		look.set('wind', false)
		expect(map.environment).toBeUndefined()
		expect(lookSettingWords('Wind')).toContain('gusts')
	})

	it('is set in code too', () => {
		const { map, editor } = store()
		editor.look.setWind({ strength: 0.8 })
		expect(map.environment?.wind).toEqual({ around: 90, strength: 0.8 })
		editor.look.setWind({ gusts: 0 })
		expect(map.environment?.wind).toEqual({ around: 90, strength: 0.8, gusts: 0 })
		editor.look.setWind(undefined)
		expect(map.environment?.wind).toBeUndefined()
	})
})
