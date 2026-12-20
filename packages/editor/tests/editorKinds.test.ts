/**
 * Kinds of thing of a game's own, as the editor has them (S33e), as far as it is data: the list a game declares and
 * adds to in code, what a thing is called and how far it reaches, and the key that picks a kind's tool, an action as
 * the rest are
 */
import { describe, expect, it } from 'vitest'
import { kindAction } from '#editor/editor/actions'
import { EditorKinds, type MapKindDef, thingLabel, thingReach } from '#editor/editor/kinds'
import { kindPlural, sameTarget } from '#editor/editor/MapEditor'

const clearing: MapKindDef = {
	id: 'td.clearings',
	name: 'Clearing',
	key: 'KeyK',
	fields: [{ id: 'radius', name: 'Reach', kind: 'number', default: 3 }],
	reach: 'radius'
}

describe('the kinds of thing of a game’s own', () => {
	it('are added and taken away, the editor told each time; one of the same id takes its place', () => {
		const told: string[] = []
		const kinds = new EditorKinds((kind, there) => told.push(`${kind.id} ${there ? 'there' : 'gone'}`))
		const takeOut = kinds.add(clearing)
		kinds.add({ id: 'lanes', name: 'Lane' })
		kinds.add({ ...clearing, name: 'Glade' })
		expect(kinds.list().map((kind) => kind.name)).toEqual(['Glade', 'Lane'])
		expect(kinds.get('lanes')?.name).toBe('Lane')
		// what took its place is not taken out by what the first gave back
		takeOut()
		expect(kinds.list()).toHaveLength(2)
		kinds.remove('lanes')
		kinds.remove('nothing')
		expect(told).toEqual(['td.clearings there', 'lanes there', 'td.clearings there', 'lanes gone'])
	})

	it('say what a thing is called, what several are, and how far one reaches', () => {
		expect(thingLabel(clearing, { id: 4, x: 0, z: 0 })).toBe('Clearing 4')
		expect(thingLabel(clearing, { id: 4, x: 0, z: 0, name: 'glade' })).toBe('glade')
		expect(thingLabel({ ...clearing, label: (thing) => `#${thing.id}` }, { id: 4, x: 0, z: 0, name: 'glade' })).toBe('#4')
		expect(kindPlural(clearing)).toBe('Clearings')
		expect(kindPlural({ id: 'geese', name: 'Goose', plural: 'Geese' })).toBe('Geese')
		// its reach: what its field says, the field's default without, a number of the kind's own, or none
		expect(thingReach(clearing, { id: 1, x: 0, z: 0, data: { radius: 6 } })).toBe(6)
		expect(thingReach(clearing, { id: 1, x: 0, z: 0 })).toBe(3)
		expect(thingReach({ ...clearing, reach: 2 }, { id: 1, x: 0, z: 0 })).toBe(2)
		expect(thingReach({ id: 'lanes', name: 'Lane' }, { id: 1, x: 0, z: 0 })).toBeUndefined()
	})

	it('have a key that picks their tool, as an action with the tools’ own', () => {
		const action = kindAction(clearing)
		expect(action).toMatchObject({ id: 'tool.thing.td.clearings', label: 'Clearing', group: 'Tools', default: ['KeyK'] })
		const picked: unknown[] = []
		const editor = { active: { busy: false }, setTool: (tool: unknown) => picked.push(tool) }
		expect(action.run?.(editor as never, { id: action.id, down: true, shift: false })).toBe(true)
		expect(picked).toEqual([{ kind: 'thing', thing: 'td.clearings' }])
		// in the middle of something, the key waits
		expect(action.run?.({ ...editor, active: { busy: true } } as never, { id: action.id, down: true, shift: false })).toBe(false)
		expect(kindAction({ id: 'lanes', name: 'Lane' }).default).toEqual([])
	})

	it('are told apart from everything else on the map by kind and id', () => {
		expect(sameTarget({ thing: 1, kind: 'a' }, { kind: 'a', thing: 1 })).toBe(true)
		expect(sameTarget({ thing: 1, kind: 'a' }, { thing: 1, kind: 'b' })).toBe(false)
		expect(sameTarget({ thing: 1, kind: 'a' }, { point: 1 })).toBe(false)
		expect(sameTarget({ point: 1 }, { point: 1 })).toBe(true)
		expect(sameTarget({ point: 1 }, { path: 1 })).toBe(false)
	})
})
