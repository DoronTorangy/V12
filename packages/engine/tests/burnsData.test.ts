/**
 * How a unit type burns (`UnitTypeDef.burns`) in the Data panel: its fields offered in a game with the burning pack
 * and not in one without, nothing offered for what never burns, and a field set over `burns: true` making it burn so
 */
import { burningPack, editableFields, layValues, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'

const tree = { id: 'pine', name: 'Pine', kind: 'resource', radius: 0.5, stats: { health: 50 }, sight: 0, fellable: true, burns: true } as unknown as UnitTypeDef
const stone: UnitTypeDef = { ...tree, id: 'stone', burns: false }
const FIELDS = ['burns.seconds', 'burns.leaves', 'burns.wood', 'burns.how']
const paths = (game: Pick<Rules, 'editable' | 'packs' | 'units'>, def: UnitTypeDef) => editableFields(game, 'units', def).map((field) => field.path)

describe('how a unit type burns, in the Data panel', () => {
	it('is offered in a game with the burning pack, for what may burn, and not without the pack', () => {
		const game = { editable: 'all' as const, units: [tree, stone], packs: [burningPack()] }
		expect(paths(game, tree)).toEqual(expect.arrayContaining(FIELDS))
		expect(paths(game, stone).filter((path) => path.startsWith('burns.'))).toEqual([])
		expect(paths({ editable: 'all', units: [tree] }, tree).filter((path) => path.startsWith('burns.'))).toEqual([])
		const seconds = editableFields(game, 'units', tree).find((field) => field.path === 'burns.seconds')
		expect(seconds).toMatchObject({ kind: 'number', min: 0 })
		expect(seconds?.hint).toMatch(/20 when left out/)
	})

	it('set over burns: true, burns as it says', () => {
		expect(layValues(tree, { burns: { seconds: 8, leaves: 'nothing' } }).burns).toEqual({ seconds: 8, leaves: 'nothing' })
	})
})
