/**
 * The map's look as this screen has it (design review C1): changed field by field or replaced whole, drawn by the
 * world's environment each time, and the layers whose bushes it says otherwise of laid again, only those
 */
import { describe, expect, it } from 'vitest'
import type { MapEnvironment } from '@v12-engine/engine'
import { MapLook } from '#client/client/game/mapLook'

function look(start?: MapEnvironment) {
	const applied: { environment: MapEnvironment; over: number | undefined }[] = []
	const laid: string[] = []
	const map = new MapLook(
		{ apply: (environment: MapEnvironment = {}, options) => void applied.push({ environment, over: options?.over }) },
		{ set: (layer) => void laid.push(layer) },
		{ ground: { cellLayers: { grass: [], flowers: [] } } },
		start
	)
	return { map, applied, laid }
}

describe('MapLook', () => {
	it('starts as the map is, or empty', () => {
		expect(look().map.now).toEqual({})
		expect(look({ sky: { kind: 'clear' } as never }).map.now).toEqual({ sky: { kind: 'clear' } })
	})

	it('changes a field over what it is, takes one back with undefined, and has the world draw it over the seconds said', () => {
		const { map, applied } = look({ sky: 'a' as never })
		map.set({ mist: 'm' as never }, { over: 2 })
		expect(map.now).toEqual({ sky: 'a', mist: 'm' })
		expect(applied).toEqual([{ environment: { sky: 'a', mist: 'm' }, over: 2 }])
		map.set({ sky: undefined })
		expect(map.now).toEqual({ mist: 'm' })
		expect(applied[1]).toEqual({ environment: { mist: 'm' }, over: undefined })
	})

	it('replaces the look whole, as the rules say it or as a cinematic puts it back', () => {
		const { map, applied } = look({ sky: 'a' as never })
		const before = map.now
		map.replace({ mist: 'm' as never }, { over: 1 })
		expect(map.now).toEqual({ mist: 'm' })
		map.replace(before)
		expect(map.now).toBe(before)
		expect(applied.map((each) => each.environment)).toEqual([{ mist: 'm' }, { sky: 'a' }])
	})

	it('lays again only the layers whose bushes changed', () => {
		const { map, laid } = look()
		map.set({ bushes: { grass: { density: 1 } as never, flowers: false } })
		expect(laid.sort()).toEqual(['flowers', 'grass'])
		laid.length = 0
		map.set({ bushes: { grass: { density: 1 } as never, flowers: { density: 2 } as never } })
		expect(laid).toEqual(['flowers'])
		laid.length = 0
		map.set({ sky: 'a' as never })
		expect(laid).toEqual([])
		map.set({ bushes: undefined })
		expect(laid.sort()).toEqual(['flowers', 'grass'])
	})
})
