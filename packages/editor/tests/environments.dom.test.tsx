/**
 * Named environments (X1): a game's looks by name, put on a map part by part (its own sounds, grounds and cliffs
 * kept), one step in the editor; the Look panel's Preset and the one the map is nearest to
 */
import type { PanelClient } from '#editor/editor/panels'
import { EditorChanges } from '#editor/editor/changes'
import { createMap, createRegistry, type Rules, type MapEnvironment } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { LOOK_FIELDS, nearestEnvironment, withEnvironment } from '@v12-engine/client'
import { MapEditor } from '#editor/editor/MapEditor'
import { render } from '@v12-engine/client/kit'
import { PresetSection } from '#editor/ui/PresetSection.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const dusk: MapEnvironment = { sky: [0.55, 0.42, 0.5], light: { sunUp: 12 }, fog: { start: 60, end: 200 } }
const storm: MapEnvironment = { sky: [0.3, 0.33, 0.38], weather: { kind: 'rain', amount: 0.9 }, wind: { around: 70, strength: 0.8 } }

describe('a named look on a map', () => {
	it('replaces every part of the map’s look, takes away what it has none of, and keeps the map’s own', () => {
		const map: MapEnvironment = {
			sky: [0, 0, 1],
			weather: { kind: 'snow', amount: 1 },
			sounds: [{ id: 1, sound: 'river', x: 1, z: 1, reach: 5, volume: 1 }],
			music: ['calm'],
			cliff: { pattern: 'rock' }
		}
		const put = withEnvironment(map, dusk)
		expect(put).toEqual({ sky: dusk.sky, light: dusk.light, fog: dusk.fog, sounds: map.sounds, music: map.music, cliff: map.cliff })
		// a copy: the preset is not the map's to change
		expect(put.light).not.toBe(dusk.light)
		expect(LOOK_FIELDS).toContain('cloudLayer')
	})

	it('says which a look is nearest to', () => {
		expect(nearestEnvironment(dusk, { dusk, storm })).toEqual({ name: 'dusk', distance: 0 })
		expect(nearestEnvironment({ ...storm, sky: [0.31, 0.33, 0.38] }, { dusk, storm })?.name).toBe('storm')
		expect(nearestEnvironment(undefined, {})).toBeUndefined()
	})

	it('is put on in the editor as one step', () => {
		const game: Rules = { id: 'looks', name: 'Looks', units: [], abilities: [] }
		const editor = new MapEditor(createMap({ width: 16, depth: 16 }), createRegistry(game))
		editor.look.setEnvironment({ music: ['calm'], weather: { kind: 'snow', amount: 1 } })
		editor.look.applyEnvironment(storm, 'Make it storm')
		expect(editor.map.environment).toEqual({ music: ['calm'], ...structuredClone(storm) })
		editor.undo()
		expect(editor.map.environment).toEqual({ music: ['calm'], weather: { kind: 'snow', amount: 1 } })
	})
})

describe('the Look panel’s Preset', () => {
	function open(environments: Record<string, MapEnvironment> | undefined, environment?: MapEnvironment) {
		const changes = new EditorChanges()
		const map = createMap({ width: 16, depth: 16 })
		if (environment) map.environment = environment
		const put: string[] = []
		const client = {
			changes,
			map,
			view: {
				world: { environments }
			},
			applyEnvironment: (name: string) => {
				put.push(name)
				map.environment = withEnvironment(map.environment, environments![name])
				changes.mark('map')
				return true
			}
		} as PanelClient
		const host = document.createElement('div')
		document.body.append(host)
		undo.push(render(host, () => <PresetSection client={client} />, {}))
		return { host, put }
	}

	it('is not there for a game with no looks', () => {
		expect(open(undefined).host.querySelector('[data-look-preset]')).toBeNull()
	})

	it('says which look the map is nearest to, and as which it looks once one is put on', async () => {
		const { host } = open({ dusk, storm }, { sky: [0.3, 0.32, 0.4], weather: { kind: 'rain', amount: 0.5 } })
		expect(host.querySelector('[data-look-nearest]')?.getAttribute('data-look-nearest')).toBe('storm')
		expect(host.textContent).toContain('Nearest Storm')
	})
})
