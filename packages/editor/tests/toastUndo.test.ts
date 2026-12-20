/**
 * A toast with an Undo on it (campaign plan EQ17): `editor.toast(text, { undo: true })` puts a button on the page's
 * toast that undoes the step it told of, while that step is still the last; one done or undone since is said, and
 * not undone. Without a step to undo there is no button
 */
import { describe, expect, it, vi } from 'vitest'
import { EditorClient } from '#editor/editor/EditorClient'

/** As much of the editor as its toast reaches: the history's place, the page's toast, undo */
function editorOver(position: number, canUndo = true) {
	const shown: { text: string; options: { action?: { label: string; run: () => void }; seconds?: number; tone?: string } }[] = []
	const editor = {
		said: [] as string[],
		say(text: string) {
			this.said.push(text)
		},
		doc: { history: { position }, canUndo },
		shell: { toast: (text: string, options: (typeof shown)[number]['options']) => shown.push({ text, options }) },
		undo: vi.fn(),
		undoFromToast: (EditorClient.prototype as unknown as Record<string, unknown>).undoFromToast
	}
	const toast = (text: string, options?: Parameters<EditorClient['toast']>[1]) => EditorClient.prototype.toast.call(editor as never, text, options)
	return { editor, shown, toast }
}

describe('a toast with an Undo', () => {
	it('undoes the step it told of while it is the last, and is said in the status line too', () => {
		const { editor, shown, toast } = editorOver(5)
		toast('Deleted 3 units', { undo: true })
		expect(editor.said).toEqual(['Deleted 3 units'])
		expect(shown).toHaveLength(1)
		expect(shown[0]!.options.action?.label).toBe('Undo')
		// kept a little longer than a toast is, to be reached
		expect(shown[0]!.options.seconds).toBe(8)
		shown[0]!.options.action!.run()
		expect(editor.undo).toHaveBeenCalledTimes(1)
	})

	it('does not undo another step: one done since is said instead', () => {
		const { editor, shown, toast } = editorOver(5)
		toast('Replaced 2 footmen with knights', { undo: true, tone: 'success' })
		expect(shown[0]!.options.tone).toBe('success')
		editor.doc.history.position = 6
		shown[0]!.options.action!.run()
		expect(editor.undo).not.toHaveBeenCalled()
		expect(editor.said.at(-1)).toMatch(/done since/)
	})

	it('has no button without a step to undo, nor without being asked', () => {
		const nothing = editorOver(0, false)
		nothing.toast('Deleted', { undo: true })
		expect(nothing.shown[0]!.options.action).toBeUndefined()
		const plain = editorOver(5)
		plain.toast('Imported 3 files')
		expect(plain.shown[0]!.options).toEqual({})
	})
})
