/**
 * A game's own fields on a map (`MapFieldDef`): which are for an object by its type (listed, or by a test of the
 * type), for a camp, a region, the map and its players; those a component brings; what a choice offers; what a thing
 * is handed (the default for what was not set, a region, point or path by its name rather than its id); the things of a
 * kind the game keeps in a map's data
 */
import { createMap, createRegistry, defineComponent, type Rules, type MapFieldDef, type UnitTypeDef } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	campFields,
	defineMapField,
	fieldOptions,
	fieldValues,
	mapCampData,
	mapFields,
	mapObjectData,
	mapPlayerData,
	mapRegionData,
	mapThings,
	objectFields,
	playerFields,
	reachedByDefault,
	regionFields,
	targetName
} from '#engine/mapFields'

const unit = (id: string, extra: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 10 },
	sight: 5,
	...extra
})
const tower = unit('tower', { kind: 'building', footprint: { w: 2, d: 2 } })
const gold = unit('gold', { kind: 'resource', footprint: { w: 3, d: 3 } })
const tree = unit('tree', { kind: 'resource', footprint: { w: 1, d: 1 } })

const wave = defineMapField({ id: 'wave', name: 'Wave', kind: 'number', for: ['tower'], default: 1, min: 1 })
const onlyBuildings = defineMapField({ id: 'armed', name: 'Armed', kind: 'toggle', for: (def) => def.kind === 'building', default: true })
const respawn = defineMapField({ id: 'respawn', name: 'Respawn', kind: 'number', for: 'camp', default: 30 })
const mood = defineMapField({ id: 'mood', name: 'Mood', kind: 'choice', for: 'region', options: ['calm', { value: 'wild', label: 'Wild' }] })
const lives = defineMapField({ id: 'lives', name: 'Lives', kind: 'number', for: 'map', default: 20 })
const handicap = defineMapField({ id: 'handicap', name: 'Handicap', kind: 'number', for: 'player', default: 0 })
const gate = defineMapField({ id: 'gate', name: 'Gate', kind: 'region', for: ['tower'] })
const route = defineMapField({ id: 'route', name: 'Route', kind: 'path', for: ['tower'] })
const spot = defineMapField({ id: 'spot', name: 'Spot', kind: 'point', for: ['tower'] })

const guarded = defineComponent<{ level: number }>({ id: 'mapfields-test.guarded', default: () => ({ level: 1 }),
	field: { name: 'Guard', kind: 'number', for: ['tower'], default: 2 } })

const module: Rules = {
	id: 'fields',
	name: 'Fields',
	units: [tower, gold, tree, unit('knight')],
	components: [guarded],
	editor: { fields: [wave, onlyBuildings, respawn, mood, lives, handicap, gate, route, spot] }
}
const registry = createRegistry(module)

describe('a game’s fields on a map', () => {
	it('are the object’s by its type: those that list it, those whose test says yes, and a component’s under its id', () => {
		const ids = (type: string) => objectFields(registry, type).map((field) => field.id)
		expect(ids('tower')).toEqual(['wave', 'armed', 'gate', 'route', 'spot', 'mapfields-test.guarded'])
		expect(ids('knight')).toEqual([])
		// a type the game does not have has none
		expect(ids('dragon')).toEqual([])
	})

	it('are a camp’s, a region’s, the map’s and the players’ by what they are for', () => {
		expect(campFields(registry)).toEqual([respawn])
		expect(regionFields(registry)).toEqual([mood])
		expect(mapFields(registry)).toEqual([lives])
		expect(playerFields(registry)).toEqual([handicap])
	})

	it('offer a choice as values with their labels, a word being its own label, from data or worked out from the game', () => {
		expect(fieldOptions(registry, mood)).toEqual([
			{ value: 'calm', label: 'calm' },
			{ value: 'wild', label: 'Wild' }
		])
		const worked: MapFieldDef = {
			id: 'kind',
			name: 'Kind',
			kind: 'choice',
			for: 'map',
			options: (from) => [from.game, 'b']
		}
		expect(fieldOptions(registry, worked).map((option) => option.value)).toEqual(['fields', 'b'])
		expect(fieldOptions(registry, { id: 'x', name: 'X', kind: 'choice', for: 'map' })).toEqual([])
	})

	it('hand over what was set and the default for what was not, and what is kept that is no field now', () => {
		expect(fieldValues([wave, onlyBuildings], { wave: 4, old: 'kept' })).toEqual({ wave: 4, armed: true, old: 'kept' })
		expect(fieldValues([wave], undefined)).toEqual({ wave: 1 })
		// set to false is set: the default does not take its place
		expect(fieldValues([onlyBuildings], { armed: false })).toEqual({ armed: false })
		// a field with no default and nothing set is not there
		expect(fieldValues([mood], {})).toEqual({})
	})

	it('hand over a region, point or path by its name, kept by its id; none for one the map has not any more', () => {
		const map = createMap({ name: 'Fields', width: 16, depth: 16 })
		map.regions.push({ id: 3, name: 'yard', shape: { kind: 'circle', x: 4, z: 4, radius: 2 } })
		map.points.push({ id: 5, name: 'door', x: 1, z: 1, facing: 0 })
		map.paths.push({
			id: 7,
			name: 'road',
			width: 1,
			points: [
				{ x: 0, z: 0 },
				{ x: 5, z: 5 }
			]
		})
		expect(targetName(map, 'region', 3)).toBe('yard')
		expect(targetName(map, 'point', 5)).toBe('door')
		expect(targetName(map, 'path', 7)).toBe('road')
		expect(targetName(map, 'region', 99)).toBeUndefined()
		const values = fieldValues([gate, spot, route], { gate: 3, spot: 5, route: 7 }, map)
		expect(values).toEqual({ gate: 'yard', spot: 'door', route: 'road' })
		expect(fieldValues([gate], { gate: 99 }, map)).toEqual({ gate: undefined })
		// with no map, the id is as it was kept
		expect(fieldValues([gate], { gate: 3 })).toEqual({ gate: 3 })
	})

	it('hand the game an object’s, a camp’s, a region’s and a player’s own, with the defaults', () => {
		const map = createMap({ name: 'Fields', width: 16, depth: 16 })
		expect(mapObjectData(registry, { id: 1, type: 'tower', owner: 1, x: 2, z: 2, data: { wave: 3 } } as never, map)).toMatchObject({
			wave: 3,
			armed: true
		})
		expect(mapCampData(registry, { id: 1, x: 1, z: 1, radius: 2, units: [] } as never, map)).toEqual({ respawn: 30 })
		expect(
			mapRegionData(registry, { id: 1, name: 'r', shape: { kind: 'circle', x: 1, z: 1, radius: 1 }, data: { mood: 'wild' } } as never, map)
		).toEqual({ mood: 'wild' })
		expect(mapPlayerData(registry, { id: 1, name: 'P', team: 1, color: [1, 1, 1] } as never, map)).toEqual({ handicap: 0 })
	})

	it('reach what is mined by default, not what is cut: a resource two cells big or more', () => {
		expect(reachedByDefault(gold)).toBe(true)
		expect(reachedByDefault(tree)).toBe(false)
		expect(reachedByDefault(tower)).toBe(false)
	})

	it('read the things of a kind kept in a map’s data, and leave out what is no thing', () => {
		const data = {
			clearings: [{ id: 1, x: 2, z: 3, name: 'glade' }, { id: 'two', x: 0, z: 0 }, 'text', null, { id: 3, x: 4 }, { id: 4, x: 1, z: 1 }]
		}
		expect(mapThings({ data }, 'clearings').map((thing) => thing.id)).toEqual([1, 4])
		expect(mapThings({ data }, 'nothing')).toEqual([])
		expect(mapThings({ data: { clearings: 'not a list' } }, 'clearings')).toEqual([])
	})
})
