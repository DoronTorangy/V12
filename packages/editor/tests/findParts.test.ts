/**
 * Finding a part of a model by its name (master plan SB2): what has the words, and what it hangs from so that it can be
 * reached, with the parts that hold others opened down to it
 */
import { describe, expect, it } from 'vitest'
import { findParts, type PartNode } from '#editor/editor/modelParts'

const tree: PartNode[] = [
	{
		id: 'root',
		label: 'Armature',
		children: [
			{ id: 'body', label: 'Body', children: [{ id: 'body.skin', label: 'Skin' }] },
			{
				id: 'sword',
				label: 'Sword',
				children: [
					{ id: 'sword.blade', label: 'Blade' },
					{ id: 'sword.hilt', label: 'Hilt' }
				]
			}
		]
	},
	{ id: 'shadow', label: 'Shadow' }
]

describe('finding parts', () => {
	it('gives every part with nothing typed', () => {
		expect(findParts(tree, '  ')).toEqual({ parts: tree, open: [] })
	})

	it('keeps what is found with the parts it hangs from, open down to it, and drops the rest', () => {
		const found = findParts(tree, 'blade')
		expect(found.parts.map((part) => part.id)).toEqual(['root'])
		expect(found.parts[0].children!.map((part) => part.id)).toEqual(['sword'])
		expect(found.parts[0].children![0].children!.map((part) => part.id)).toEqual(['sword.blade'])
		expect(found.open).toEqual(['sword', 'root'])
		// the tree it was given is as it was
		expect(tree[0].children).toHaveLength(2)
	})

	it('keeps all that a part whose own name has the words holds', () => {
		const found = findParts(tree, 'sword')
		expect(found.parts[0].children![0].children!.map((part) => part.id)).toEqual(['sword.blade', 'sword.hilt'])
		expect(findParts(tree, 'nothing like it').parts).toEqual([])
	})
})
