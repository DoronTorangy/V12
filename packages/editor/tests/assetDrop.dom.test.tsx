/**
 * A file of the Assets panel dropped on a field that takes one (ED10): the drag says the file's kind beside its path,
 * which a field reads while the file is over it; a field takes a file of a kind it accepts (outlined meanwhile) and
 * keeps of it what it keeps (a model by its path in `models/`, a sound by its name), and nothing of another kind
 */
import { afterEach, describe, expect, it } from 'vitest'
import { render } from '@v12-engine/client/kit'
import { assetFieldValue, assetKindDragType, draggedAssetKind, droppedAsset } from '#editor/editor/assets/drop'
import { ASSET_DRAG_TYPE } from '#editor/editor/assets/panel'
import { assetDrop } from '#editor/ui/assetDrop'
import { TextRow } from '#editor/ui/rows.tsx'

afterEach(() => document.body.replaceChildren())

/** What a card of the Assets panel puts on its drag (`AssetsGrid`): its path, and its kind beside it */
function draggedFrom(path: string, kind: string) {
	const data: Record<string, string> = { [ASSET_DRAG_TYPE]: path, [`${ASSET_DRAG_TYPE}-${kind}`]: path, 'text/plain': path }
	return { types: Object.keys(data), getData: (type: string) => data[type] ?? '', dropEffect: 'none' }
}

/** A drag event on an element, carrying what was dragged; says whether the element took it */
function drag(element: Element, type: 'dragover' | 'drop' | 'dragleave', transfer: object) {
	const event = new Event(type, { bubbles: true, cancelable: true })
	Object.defineProperty(event, 'dataTransfer', { value: transfer })
	element.dispatchEvent(event)
	return event.defaultPrevented
}

describe('what a dragged file says of itself', () => {
	it('is its kind, read before its path, and its path as the field keeps it', () => {
		expect(assetKindDragType('model')).toBe(`${ASSET_DRAG_TYPE}-model`)
		expect(draggedAssetKind(draggedFrom('models/trees/oak.glb', 'model').types)).toBe('model')
		expect(draggedAssetKind(['Files'])).toBeUndefined()
		expect(droppedAsset(draggedFrom('models/trees/oak.glb', 'model'), ['model'])).toEqual({ path: 'models/trees/oak.glb', kind: 'model' })
		expect(droppedAsset(draggedFrom('models/trees/oak.glb', 'model'), ['texture'])).toBeUndefined()
		expect(droppedAsset({ types: ['Files'], getData: () => '' }, ['model'])).toBeUndefined()
		expect(assetFieldValue('models/trees/oak.glb')).toBe('trees/oak.glb')
		expect(assetFieldValue('textures/ground/mud.png')).toBe('ground/mud.png')
		expect(assetFieldValue('icons/sword.svg')).toBe('sword.svg')
		expect(assetFieldValue('sounds/hit_2.mp3')).toBe('hit')
		expect(assetFieldValue('sounds/chime.mp3')).toBe('chime')
		expect(assetFieldValue('sounds/music/theme.mp3')).toBe('theme')
	})
})

describe('a field that takes a file', () => {
	it('takes one of a kind it accepts, outlined while it is over it, and hands on what it keeps of it', () => {
		const got: [string, string][] = []
		const target = document.body.appendChild(document.createElement('div'))
		render(target, () => <div data-row {...assetDrop(['model'], (value, path) => got.push([value, path]))} />, {})
		const row = target.querySelector('[data-row]')!
		expect(row.getAttribute('data-asset-drop')).toBe('model')
		const oak = draggedFrom('models/trees/oak.glb', 'model')
		expect(drag(row, 'dragover', oak)).toBe(true)
		expect(oak.dropEffect).toBe('copy')
		expect(row.hasAttribute('data-dropping')).toBe(true)
		drag(row, 'dragleave', oak)
		expect(row.hasAttribute('data-dropping')).toBe(false)
		drag(row, 'dragover', oak)
		expect(drag(row, 'drop', oak)).toBe(true)
		expect(row.hasAttribute('data-dropping')).toBe(false)
		expect(got).toEqual([['trees/oak.glb', 'models/trees/oak.glb']])
	})

	it('is no place for a file of another kind, nor for files from outside the page', () => {
		const got: string[] = []
		const target = document.body.appendChild(document.createElement('div'))
		render(target, () => <div data-row {...assetDrop(['model'], (value) => got.push(value))} />, {})
		const row = target.querySelector('[data-row]')!
		const sound = draggedFrom('sounds/hit_1.mp3', 'sound')
		expect(drag(row, 'dragover', sound)).toBe(false)
		expect(row.hasAttribute('data-dropping')).toBe(false)
		expect(drag(row, 'drop', sound)).toBe(false)
		const outside = { types: ['Files'], getData: () => '', dropEffect: 'none' }
		expect(drag(row, 'dragover', outside)).toBe(false)
		expect(drag(row, 'drop', outside)).toBe(false)
		expect(got).toEqual([])
	})

	it('is a line of words that names a file, when it says what it accepts: a sound by its name', () => {
		const changed: (string | undefined)[] = []
		const target = document.body.appendChild(document.createElement('div'))
		render(target, TextRow, { label: 'Sound', value: '', accepts: ['sound'], onChange: (value) => changed.push(value) })
		const row = target.querySelector('[data-asset-drop]')!
		expect(row.getAttribute('data-asset-drop')).toBe('sound')
		expect(drag(row, 'dragover', draggedFrom('models/rock.glb', 'model'))).toBe(false)
		expect(drag(row, 'drop', draggedFrom('sounds/rustle_2.mp3', 'sound'))).toBe(true)
		expect(changed).toEqual(['rustle'])
		// one that names no file takes none
		document.body.replaceChildren()
		const plain = document.body.appendChild(document.createElement('div'))
		render(plain, TextRow, { label: 'Name', value: '', onChange: () => undefined })
		expect(plain.querySelector('[data-asset-drop]')).toBeNull()
	})
})
