/**
 * What is wrong with a map, before it is played (`checkMap`): the editor's checks and the game's (the example's maps
 * are gone over with them in the example's own `mapCheck.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import {
	checkMap,
	createMap,
	mapCells,
	mapTerrain,
	mapText,
	createRegistry,
	type GameMap,
	type Rules,
	MAP_NEUTRAL,
	parseMap,
	presetTiles,
	defineCellLayer,
	foliagePack
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

/** The fixture game, with the engine's tiles to paint (grass, sand...) */
const fixture: Rules = { ...fixtureGame(), tiles: [...presetTiles] }
const registry = createRegistry(fixture)
const messages = (map: GameMap) => checkMap(map, registry).map((problem) => `${problem.error ? 'error' : 'warning'}: ${problem.message}`)
const object = (type: string, x: number, z: number, extra = {}) => ({
	id: Math.floor(Math.random() * 1e9),
	type,
	owner: 1,
	x,
	z,
	facing: 0,
	scale: 1,
	...extra
})

describe('the checks of a map', () => {
	it('find what the game does not have, what is off the map, and what stands in deep water', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.objects.push(object('dragon', 5, 5), object('soldier', 40, 5), object('soldier', 10, 10))
		map.water[10 * 32 + 10] = 2
		const found = messages(map)
		expect(found).toContain('warning: "dragon" is no unit type of the game: it is left out')
		expect(found).toContain('error: Soldier stands off the map')
		expect(found).toContain('warning: Soldier stands in deep water')
	})

	it('find nothing wrong with a boat in deep water: what sails is meant to be there', () => {
		const boat = { id: 'boat', name: 'Boat', kind: 'unit' as const, radius: 1, naval: true, stats: { health: 100, moveSpeed: 3 }, sight: 8 }
		const sailing = createRegistry({ ...fixture, units: [...fixture.units, boat] })
		const map = createMap({ width: 32, depth: 32 })
		for (let z = 8; z < 16; z++) for (let x = 8; x < 16; x++) map.water[z * 32 + x] = 2
		map.objects.push(object('boat', 12, 12), object('soldier', 10, 10))
		const found = checkMap(map, sailing).map((problem) => problem.message)
		expect(found).not.toContain('Boat stands in deep water')
		expect(found).toContain('Soldier stands in deep water')
	})

	it('find a name used twice, a start view that is no camera, and regions outside the map', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.objects.push(object('soldier', 4.5, 4.5, { name: 'gate' }))
		map.points.push({ id: 1, name: 'gate', x: 8, z: 8, facing: 0 })
		map.players[0].camera = 'nowhere'
		map.regions.push({ id: 1, name: 'far', shape: { kind: 'rect', x: 40, z: 40, width: 4, depth: 4 } })
		map.regions.push({ id: 2, name: 'edge', shape: { kind: 'circle', x: 31, z: 16, radius: 3 } })
		const found = messages(map)
		expect(found).toContain('error: "gate" is the name of 2 things: the rules find only one')
		expect(found).toContain('warning: Player 1 starts looking from "nowhere", which is no camera of the map')
		expect(found).toContain('error: The region far is outside the map')
		expect(found).toContain('warning: The region edge goes past the edge of the map')
	})

	it('find starts that cannot walk to each other, and a mine nobody can walk to', () => {
		const map = createMap({ width: 48, depth: 48 })
		// a cliff all the way across: the two halves are cut off
		for (let z = 0; z < 48; z++) for (let x = 24; x < 48; x++) map.levels[z * 48 + x] = 1
		map.players[0].start = { x: 8, z: 24 }
		map.players[1].start = { x: 40, z: 24 }
		map.objects.push({ ...object('mine', 12, 12), owner: MAP_NEUTRAL })
		expect(messages(map)).toEqual([
			'warning: Player 1 cannot walk to every other start: a cliff, water or what is built is in the way',
			'warning: Player 2 cannot walk to every other start: a cliff, water or what is built is in the way'
		])
		// a ramp: the way is open
		for (let z = 20; z < 28; z++) for (let x = 22; x < 26; x++) map.ramps[z * 48 + x] = 1
		expect(messages(map)).toEqual([])
		// a mine on an island
		for (let z = 2; z < 22; z++)
			for (let x = 2; x < 22; x++) if (Math.hypot(x - 12, z - 12) > 6 && Math.hypot(x - 12, z - 12) < 8) map.water[z * 48 + x] = 2
		expect(messages(map)).toEqual(['warning: Nobody can walk to the Mine here'])
	})

	it('have the game say its own after', () => {
		const game: Rules = { ...fixture, id: 'test-checks', editor: { check: () => [{ message: 'No heroes', error: true }] } }
		const problems = checkMap(createMap({ width: 32, depth: 32 }), createRegistry(game))
		expect(problems.map((problem) => problem.message)).toEqual(['No heroes'])
	})
})

describe('the cells of a map', () => {
	it('say where one walks, steep slopes too when asked, and what is built on', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.objects.push({ ...object('supply', 10, 10), owner: 1 })
		// a steep bank: two corners raised
		for (const v of [20 * 33 + 20, 20 * 33 + 21]) map.ground[v] = 4
		map.water[5 * 32 + 5] = 2
		const plain = mapCells(map, registry)
		const steep = mapCells(map, registry, mapTerrain(map), true)
		expect(plain.open[5 * 32 + 5]).toBe(0)
		expect(plain.built[10 * 32 + 10] || plain.built[9 * 32 + 9]).toBe(1)
		expect(plain.open[19 * 32 + 20]).toBe(1)
		expect(steep.open[19 * 32 + 20]).toBe(0)
	})
})

describe('a problem (S31)', () => {
	it('says the rule it breaks and what it is about, which the editor selects', () => {
		const map = createMap({ width: 32, depth: 32 })
		const dragon = object('dragon', 5, 5)
		const lost = object('soldier', 40, 5)
		map.objects.push(dragon, lost)
		map.regions.push({ id: 7, name: 'far', shape: { kind: 'rect', x: 50, z: 50, width: 4, depth: 4 } })
		const problems = checkMap(map, registry)
		expect(problems.find((problem) => problem.rule === 'unknown-type')?.about).toEqual({ object: dragon.id })
		expect(problems.find((problem) => problem.rule === 'off-map')?.about).toEqual({ object: lost.id })
		expect(problems.find((problem) => problem.rule === 'region-off-map')?.about).toEqual({ region: 7 })
		// every check of the editor's says which it is
		expect(problems.every((problem) => typeof problem.rule === 'string')).toBe(true)
	})

	it('is silenced by its rule, for a map (kept in its file) or for every map of a game', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.objects.push(object('dragon', 5, 5), object('soldier', 40, 5))
		map.silence = ['unknown-type']
		const rules = checkMap(map, registry).map((problem) => problem.rule)
		expect(rules).not.toContain('unknown-type')
		expect(rules).toContain('off-map')
		expect(parseMap(JSON.parse(mapText(map))).silence).toEqual(['unknown-type'])
		const quiet: Rules = { ...fixture, editor: { silence: ['off-map'] } }
		const left = checkMap(map, createRegistry(quiet)).map((problem) => problem.rule)
		expect(left).not.toContain('off-map')
		expect(left).not.toContain('unknown-type')
	})

	it('of a game’s own check is the game’s rule, unless it names its own', () => {
		const game: Rules = {
			...fixture,
			editor: {
				check: () => [{ message: 'No gate' }, { message: 'Too few mines', rule: 'td.mines' }]
			}
		}
		const map = createMap({ width: 32, depth: 32 })
		expect(checkMap(map, createRegistry(game)).map((problem) => problem.rule)).toEqual(['game', 'td.mines'])
		map.silence = ['td.mines']
		expect(checkMap(map, createRegistry(game)).map((problem) => problem.rule)).toEqual(['game'])
	})

	it('find the styles of grass painted that are nothing, hide nobody, or burn with no fire', () => {
		const grass = defineCellLayer({
			id: 'grass',
			name: 'Grass',
			values: [
				{ value: 1, name: 'Meadow', foliage: { flammable: 0.5 } },
				{ value: 2, name: 'Moss', foliage: { conceals: true, concealsTaller: false, height: 0.2 } },
				{ value: 3, name: 'Reeds', foliage: { conceals: true, concealsTaller: false, height: 3 } }
			]
		})
		const map = createMap({ width: 32, depth: 32 })
		map.cells = { grass: new Uint8Array(32 * 32) }
		for (const [cell, value] of [
			[40, 1],
			[41, 2],
			[42, 3],
			[43, 7],
			[44, 7]
		])
			map.cells.grass[cell] = value
		const rules = (game: Rules) => checkMap(map, createRegistry(game)).filter((problem) => problem.rule?.startsWith('foliage') || problem.rule === 'unknown-foliage-style')
		// no pack: a style no one has, and grass that burns with no fire
		const none = rules({ ...fixture, cellLayers: [grass] })
		expect(none.map((problem) => problem.rule)).toEqual(['foliage-no-fire', 'unknown-foliage-style'])
		expect(none[1]).toMatchObject({ at: { x: 11.5, z: 1.5 } })
		expect(none[1].error).toBeUndefined()
		expect(none[1].message).toMatch(/2 cells of Grass are painted with 7/)
		// the pack without fire: moss hides nobody (the soldier stands 1 tall), reeds hide
		const noFire = rules({ ...fixture, cellLayers: [grass], packs: [...fixture.packs!, foliagePack({ layer: 'grass', fire: false })] })
		expect(noFire.map((problem) => [problem.rule, problem.message.split(' ')[0]])).toEqual([
			['foliage-no-fire', 'Meadow'],
			['foliage-hides-nobody', 'Moss'],
			['unknown-foliage-style', '2']
		])
		// with fire, and the map's own definitions naming 7: all is well but moss
		map.definitions = { cellLayers: { grass: { values: { 7: { name: 'Dry', foliage: { flammable: 1 } } } } } }
		const fire = rules({ ...fixture, cellLayers: [grass], packs: [...fixture.packs!, foliagePack({ layer: 'grass' })] })
		expect(fire.map((problem) => problem.rule)).toEqual(['foliage-hides-nobody'])
	})
})
