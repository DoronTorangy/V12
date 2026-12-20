/**
 * The contract of grass and bushes in the rules: the state layer's name and values, a style read from the layer's
 * values over the pack's own, a layer's values said as data (a `data.json`, a map's definitions) checked and laid over
 * the code's
 */
import { describe, expect, it } from 'vitest'
import {
	type CellLayerDef,
	concealmentPack,
	dataCellLayersProblem,
	defineCellLayer,
	FOLIAGE,
	FOLIAGE_STATE,
	foliageLayerOfState,
	foliageLayers,
	foliagePack,
	foliageStateLayer,
	foliageStateOf,
	foliageStyle,
	foliageStyleProblem,
	type GameData,
	layCellLayerData,
	regrow,
	ruin
} from '@v12-engine/engine'

const grass: CellLayerDef = defineCellLayer({
	id: 'grass',
	name: 'Grass',
	values: [
		{ value: 1, name: 'Meadow', foliage: { flammable: 0.6, regrows: 90 } },
		{ value: 2, name: 'Tall grass', foliage: { conceals: true, flammable: 1, burns: 8 } }
	]
})

describe('the state of grass', () => {
	it('is kept in a layer named after the layer, whole where nothing happened', () => {
		expect(foliageStateLayer('grass')).toBe('grass.state')
		expect(foliageLayerOfState('grass.state')).toBe('grass')
		expect(foliageLayerOfState('grass')).toBeUndefined()
		expect(foliageLayerOfState('.state')).toBeUndefined()
		expect(FOLIAGE_STATE.whole).toBe(0)
		expect(new Set(Object.values(FOLIAGE_STATE)).size).toBe(Object.keys(FOLIAGE_STATE).length)
		for (const [name, value] of Object.entries(FOLIAGE_STATE)) expect(foliageStateOf(value)).toBe(name)
		expect(foliageStateOf(200)).toBe('whole')
	})
})

describe('a style of grass', () => {
	it('is what its value says over what the pack says of its layer', () => {
		const options = { layer: 'grass', style: { burns: 6, speed: 0.9 }, also: [{ layer: 'reeds', style: { conceals: true } }] }
		expect(foliageLayers({ ...options, fire: { damage: 8 } })).toEqual([
			{ layer: 'grass', style: { burns: 6, speed: 0.9 } },
			{ layer: 'reeds', style: { conceals: true } }
		])
		const game = { cellLayers: [grass], packs: [{ id: FOLIAGE, options }] }
		expect(foliageStyle(game, 'grass', 2)).toEqual({ burns: 8, speed: 0.9, conceals: true, flammable: 1 })
		// a value the layer does not list is the layer's own; no grass is no style
		expect(foliageStyle(game, 'grass', 9)).toEqual({ burns: 6, speed: 0.9 })
		expect(foliageStyle(game, 'reeds', 1)).toEqual({ conceals: true })
		expect(foliageStyle(game, 'grass', 0)).toBeUndefined()
		// without the pack, what the values say alone: what a screen reads how long a cell burns from
		expect(foliageStyle({ cellLayers: [grass] }, 'grass', 2)?.burns).toBe(8)
	})

	it('is checked where it is said as data', () => {
		expect(foliageStyleProblem({ conceals: true, flammable: 0.5, burns: 4, regrows: false, trample: 'crush' }, 'style')).toBeUndefined()
		expect(foliageStyleProblem({ flammable: 2 }, 'style')).toMatch(/style\.flammable/)
		expect(foliageStyleProblem({ regrows: true }, 'style')).toMatch(/style\.regrows/)
		expect(foliageStyleProblem({ trample: 'bend' }, 'style')).toMatch(/style\.trample/)
		expect(foliageStyleProblem({ colour: 'green' }, 'style')).toMatch(/style\.colour is nothing a style of grass says/)
		expect(foliageStyleProblem([], 'style')).toMatch(/no style/)
	})
})

describe('a layer’s values as data', () => {
	const said: NonNullable<GameData['cellLayers']> = {
		grass: { values: { 2: { foliage: { burns: 3 } }, 3: { name: 'Dry field', color: [0.8, 0.7, 0.3], foliage: { flammable: 1 } }, 4: {}, 1: false } },
		swamp: { values: { 1: { name: 'Mud' } } }
	}

	it('are laid over the code’s by their number: a field over a field, one of its own added, one taken out', () => {
		expect(dataCellLayersProblem(said)).toBeUndefined()
		const [laid] = layCellLayerData([grass], said)
		expect(laid.values).toEqual([
			{ value: 2, name: 'Tall grass', foliage: { conceals: true, flammable: 1, burns: 3 } },
			{ value: 3, name: 'Dry field', color: [0.8, 0.7, 0.3], foliage: { flammable: 1 } },
			{ value: 4, name: 'Style 4' }
		])
		// the code's is not changed, and a layer nothing is said of is itself
		expect(grass.values).toHaveLength(2)
		expect(layCellLayerData([grass], {})[0]).toBe(grass)
		// a layer of one value, named after it, has that value under what is said
		const bush = defineCellLayer({ id: 'bush', name: 'Bushes' })
		expect(layCellLayerData([bush], { bush: { values: { 2: { name: 'Hedge' } } } })[0].values).toEqual([
			{ value: 1, name: 'Bushes' },
			{ value: 2, name: 'Hedge' }
		])
	})

	it('are refused where they are wrong, and why', () => {
		expect(dataCellLayersProblem([])).toMatch(/no object by layer/)
		expect(dataCellLayersProblem({ grass: { speed: 2 } })).toMatch(/cellLayers\.grass\.speed/)
		expect(dataCellLayersProblem({ grass: { values: { 0: {} } } })).toMatch(/1 to 255/)
		expect(dataCellLayersProblem({ grass: { values: { 256: {} } } })).toMatch(/1 to 255/)
		expect(dataCellLayersProblem({ grass: { values: { 3: { name: '' } } } })).toMatch(/values\.3\.name/)
		expect(dataCellLayersProblem({ grass: { values: { 3: { color: [2, 0, 0] } } } })).toMatch(/values\.3\.color/)
		expect(dataCellLayersProblem({ grass: { values: { 3: { foliage: { burns: -1 } } } } })).toMatch(/values\.3\.foliage\.burns/)
		expect(dataCellLayersProblem({ grass: { values: { 3: { look: {} } } } })).toMatch(/values\.3\.look is nothing a value says/)
	})
})

describe('what is built of the contract', () => {
	it('is all of it: the pack, and the options it hides by', () => {
		// ruin and regrow (GR12) are built: a world without the pack is told so (foliageRuin.test.ts)
		expect(typeof ruin).toBe('function')
		expect(typeof regrow).toBe('function')
		expect(foliagePack({ layer: 'grass' }).id).toBe(FOLIAGE)
		expect(concealmentPack({ layer: 'grass', conceals: () => true, follows: ['grass.state'] }).id).toBe('concealment')
		expect(concealmentPack({ layer: 'bush' }).id).toBe('concealment')
	})
})
