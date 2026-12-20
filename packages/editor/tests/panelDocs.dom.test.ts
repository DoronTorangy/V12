/**
 * F1 (EQ14): the docs of the panel the keyboard is in, its page under the editor's docs in a tab of its own, or the
 * game's guide told the page; the guide itself outside of a panel; nothing where there is neither
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EditorClient } from '#editor/editor/EditorClient'

const DEFS: Record<string, { docs?: string }> = { sounds: { docs: 'editor#sounds' }, mine: {} }

/** As much of an editor as the docs of its panels take: where its docs are, its panels, its guide */
function editorOf(docs?: string, guide?: EditorClient['guide']) {
	const editor = Object.create(EditorClient.prototype) as EditorClient
	Object.assign(editor, { options: { docs }, panels: { get: (id: string) => DEFS[id] }, guide })
	return editor
}

/** A panel in the page, its field with the keyboard in it */
function focusIn(id: string) {
	const root = document.createElement('div')
	root.dataset.panelRoot = id
	const field = document.createElement('input')
	root.append(field)
	document.body.append(root)
	field.focus()
}

afterEach(() => {
	document.body.replaceChildren()
	vi.restoreAllMocks()
})

describe('the docs of a panel', () => {
	it('is its page under the editor’s docs, opened for the panel the keyboard is in', () => {
		const open = vi.spyOn(window, 'open').mockImplementation(() => null)
		const editor = editorOf('https://example.com/docs/')
		expect(editor.panelDocs('sounds')).toBe('https://example.com/docs/editor#sounds')
		expect(editor.panelDocs('mine')).toBeUndefined()
		focusIn('sounds')
		expect(editor.openPanelDocs()).toBe(true)
		expect(open).toHaveBeenCalledWith('https://example.com/docs/editor#sounds', '_blank', 'noopener')
	})

	it('is the game’s guide told the page where the editor has no docs, the guide alone outside of a panel', () => {
		const pages: (string | undefined)[] = []
		const editor = editorOf(undefined, (_editor, page) => void pages.push(page))
		focusIn('sounds')
		expect(editor.openPanelDocs()).toBe(true)
		document.body.replaceChildren()
		expect(editor.openPanelDocs()).toBe(true)
		expect(pages).toEqual(['editor#sounds', undefined])
		// neither docs nor a guide: nothing to open, the key is not taken
		expect(editorOf().openPanelDocs('sounds')).toBe(false)
	})
})
