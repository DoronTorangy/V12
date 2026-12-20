/**
 * The checks of what a map looks like (`LOOK_RULES`, design review E8b): the client's, run beside the engine's as the
 * editor does (`checkMap(map, registry, LOOK_RULES)`). Moved from the engine's map tests with the rules
 */
import { fake } from '#client/api/testing'
import { describe, expect, it } from 'vitest'
import { checkMap, createMap, createRegistry, mapText, parseMap, type GameMap, type Rules, presetTiles } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { LOOK_RULES, type MapFx, type MapLightSource } from '@v12-engine/client'

const fixture: Rules = { ...fixtureGame(), tiles: [...presetTiles] }
const registry = createRegistry(fixture)
const messages = (map: GameMap) => checkMap(map, registry, LOOK_RULES).map((problem) => `${problem.error ? 'error' : 'warning'}: ${problem.message}`)
const lamps = createRegistry(fake<Rules>({ id: 'lamps', name: 'Lamps', units: [] }))
const camp = createRegistry(fake<Rules>({ id: 'camp', name: 'Camp', units: [] }))
const LAMP: MapLightSource = { id: 1, x: 10, z: 10, name: 'lamp' }
const CAMPFIRE: MapFx = { id: 1, fx: 'fire', x: 10, z: 10, name: 'campfire' }

describe('the checks of what a map looks like', () => {
	it('find mist over a region that is not there, and mist whose top is not above its base', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.regions.push({ id: 1, name: 'swamp', shape: { kind: 'circle', x: 16, z: 16, radius: 3 } })
		map.environment = {
			mist: {
				ground: { base: 4, top: 2, density: 0.5 },
				areas: [
					{ id: 1, shape: { region: 'swamp' }, density: 0.5 },
					{ id: 2, shape: { region: 'bog' }, density: 0.5 },
					{ id: 3, shape: { kind: 'rect', x: 8, z: 8, width: 4, depth: 4 }, density: 0.5, base: 3, top: 1 }
				]
			}
		}
		const found = messages(map)
		expect(found).toContain("warning: The ground mist's top (2) is not above its base (4): none shows")
		expect(found).toContain('warning: Mist area 2 lies over the region "bog", which is not on the map')
		expect(found).toContain("warning: Mist area 3's top is not above its base: none shows")
		expect(found.filter((message) => message.includes('Mist area 1'))).toEqual([])
		map.environment.weather = {
			kind: 'rain',
			amount: 1,
			areas: [
				{ id: 1, shape: { region: 'swamp' } },
				{ id: 2, shape: { region: 'moor' } }
			]
		}
		const wet = messages(map)
		expect(wet).toContain('warning: Weather area 2 lies over the region "moor", which is not on the map')
		expect(wet.filter((message) => message.includes('Weather area 1'))).toEqual([])
		expect(checkMap(map, registry, LOOK_RULES).find((problem) => problem.rule === 'mist-heights' && problem.at)?.at).toEqual({
			kind: 'rect',
			x: 8,
			z: 8,
			width: 4,
			depth: 4
		})
	})

	it('keep borders of tiles in the file', () => {
		const map = createMap({ width: 16, depth: 16, tileset: registry.tileIds })
		map.environment = { transitions: [{ between: ['grass', 'sand'], texture: 'shore.png' }, { between: ['', 'marble'] }] }
		expect(parseMap(JSON.parse(mapText(map))).environment?.transitions).toEqual(map.environment.transitions)
	})

	it('draw borders only between tiles there are', () => {
		const map = createMap({ width: 16, depth: 16, tileset: registry.tileIds })
		map.environment = { transitions: [{ between: ['grass', 'sand'], texture: 'shore.png' }, { between: ['', 'marble'] }] }
		expect(checkMap(map, registry, LOOK_RULES).map((problem) => problem.message)).toContain(
			'A border is drawn between tiles there are none of: marble'
		)
		// the engine's alone say nothing of it
		expect(checkMap(map, registry).some((problem) => problem.rule === 'unknown-tile')).toBe(false)
	})

	it('of lights: on the map, reaching somewhere, a cone a cone, an id each', () => {
		const lights: MapLightSource[] = [
			LAMP,
			{ id: 2, x: 40, z: 5 },
			{ id: 3, x: 5, z: 5, range: 0 },
			{ id: 4, x: 5, z: 5, kind: 'spot', angle: 4 },
			{ id: 1, x: 6, z: 6 }
		]
		const map = { ...createMap({ width: 32, depth: 32, game: 'lamps' }), environment: { lights } }
		const rules = checkMap(map, lamps, LOOK_RULES)
			.filter((problem) => problem.rule?.startsWith('light-'))
			.map((problem) => [problem.rule, problem.about])
		expect(rules).toEqual([
			['light-past-edge', { light: 2 }],
			['light-range', { light: 3 }],
			['light-angle', { light: 4 }],
			['light-id', { light: 1 }]
		])
	})

	it('of effects: on the map, playing something, as big as something, an id each', () => {
		const effects: MapFx[] = [
			CAMPFIRE,
			{ id: 2, fx: 'smoke', x: 40, z: 5 },
			{ id: 3, fx: '', x: 5, z: 5 },
			{ id: 4, fx: 'mist', x: 5, z: 5, scale: 0 },
			{ id: 1, fx: 'fire', x: 6, z: 6 }
		]
		const map = { ...createMap({ width: 32, depth: 32, game: 'camp' }), environment: { fx: effects } }
		const rules = checkMap(map, camp, LOOK_RULES)
			.filter((problem) => problem.rule?.startsWith('effect-'))
			.map((problem) => [problem.rule, problem.about])
		expect(rules).toEqual([
			['effect-past-edge', { effect: 2 }],
			['effect-none', { effect: 3 }],
			['effect-scale', { effect: 4 }],
			['effect-id', { effect: 1 }]
		])
	})
})
