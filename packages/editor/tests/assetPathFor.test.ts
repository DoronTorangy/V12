/**
 * Where a file dropped on the editor goes in a game's folder (`assetPathFor`): a plain name of its own, of letters,
 * numbers, dashes and dots, with its kind's ending kept. A name in another script than the Latin one (a Russian or a
 * Japanese map maker's `дерево.glb`, `木.png`) was made a dash, and the dash taken off: `models/glb`, a file with no
 * ending that no model, sound or picture is, and every such file the same one
 */
import { describe, expect, it } from 'vitest'
import { kindOfPath } from '#editor/editor/assets/index'
import { assetPathFor } from '#editor/editor/project'

describe('the path a dropped file is given', () => {
	it('is the plain name as it was, for a name of plain letters', () => {
		expect(assetPathFor('Tree.glb')).toBe('models/tree.glb')
		expect(assetPathFor('My Tree (2).glb')).toBe('models/my-tree-2-.glb')
		expect(assetPathFor('hit.mp3')).toBe('sounds/hit.mp3')
		expect(assetPathFor('Walk.anim.glb')).toBe('models/animations/walk.anim.glb')
		expect(assetPathFor('grass.PNG')).toBe('textures/grass.png')
		expect(assetPathFor('notes.txt')).toBeUndefined()
	})

	it('keeps the ending of a name in another script, the file of the kind it was, and two such names apart', () => {
		const tree = assetPathFor('дерево.glb')!
		const rock = assetPathFor('камень.glb')!
		expect(tree).toMatch(/^models\/[a-z0-9_-]+\.glb$/)
		expect(rock).toMatch(/^models\/[a-z0-9_-]+\.glb$/)
		expect(tree).not.toBe(rock)
		expect(kindOfPath(tree)).toBe('model')
		expect(assetPathFor('木.png')).toMatch(/^textures\/[a-z0-9_-]+\.png$/)
		const sound = assetPathFor('удар.mp3')!
		expect(sound).toMatch(/^sounds\/[a-z0-9_-]+\.mp3$/)
		expect(kindOfPath(sound)).toBe('sound')
		expect(assetPathFor('ходьба.anim.glb')).toMatch(/^models\/animations\/[a-z0-9_-]+\.anim\.glb$/)
		// the same name is the same path each time: dropped again, it is the same file
		expect(assetPathFor('дерево.glb')).toBe(tree)
	})

	it('keeps names that differ only in what is not plain apart, and a letter with an accent as its letter', () => {
		expect(assetPathFor('дерево 1.glb')).not.toBe(assetPathFor('камень 1.glb'))
		expect(assetPathFor('Café.glb')).toBe('models/cafe.glb')
	})
})
