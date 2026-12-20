/**
 * The Look panel's Weather (W2): its kind's look where the map says nothing, the map's written over it; only how much
 * for a kind of the game's own drawn in code. The weather as drawn is the game's: here the ready-made rain (`presetWeather`)
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { LookStore, lookSettingWords, type LookStoreHost } from '#editor/editor/lookSettings'
import { MapEditor } from '#editor/editor/MapEditor'
import { presetWeather } from '@v12-engine/client'

describe('the Look panel’s Weather', () => {
	const game: Rules = { id: 'wet', name: 'Wet', units: [], abilities: [] }
	function store(sounds: string[] = []) {
		const map = createMap({ width: 16, depth: 16 })
		const editor = new MapEditor(map, createRegistry(game))
		const client = { edit: (change: (editor: MapEditor) => void) => change(editor) } as LookStoreHost
		return {
			map,
			editor,
			store: new LookStore(client, () => map.environment ?? {}, { sounds: () => sounds, weatherLook: (kind) => presetWeather()[kind] })
		}
	}

	it('shows its kind’s look where the map says nothing, and writes the map’s over it', () => {
		const { map, store: look } = store(['rain', 'storm'])
		expect(look.listIn('Weather')).toEqual([])
		map.environment = { weather: { kind: 'rain', amount: 0.5 } }
		expect(look.listIn('Weather').map((def) => def.id)).toEqual([
			'weatherAmount',
			'weatherOwnWay',
			'weatherColor',
			'weatherOpacity',
			'weatherSize',
			'weatherSpeed',
			'weatherSplashes',
			'weatherSwing',
			'weatherSettle',
			'weatherSound'
		])
		expect(look.get('weatherColor')).toBe('#bfcce6')
		expect(look.get('weatherSplashes')).toBe(0.5)
		look.set('weatherSound', 'storm')
		look.set('weatherOwnWay', true)
		look.set('weatherTilt', 30)
		expect(map.environment.weather).toEqual({ kind: 'rain', amount: 0.5, sound: 'storm', direction: { around: 90, tilt: 30 } })
		expect(look.listIn('Weather').map((def) => def.id)).toContain('weatherVolume')
		const sound = look.listIn('Weather').find((def) => def.id === 'weatherSound')!
		expect(sound.kind === 'choice' && sound.options.map((option) => option.value)).toEqual(['', 'rain', 'storm'])
		look.set('weatherOwnWay', false)
		expect(map.environment.weather?.direction).toBeUndefined()
		expect(lookSettingWords('Weather')).toContain('splashes')
	})

	it('has only how much for a kind of the game’s own drawn in code', () => {
		const { map, store: look } = store()
		map.environment = { weather: { kind: 'ash', amount: 0.5 } }
		expect(look.listIn('Weather').map((def) => def.id)).toEqual(['weatherAmount'])
	})
})
