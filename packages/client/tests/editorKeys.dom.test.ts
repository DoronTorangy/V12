/**
 * Shortcuts wherever the focus is (S21): the map editor's keys (Ctrl+Z, Ctrl+S, Del) are its own anywhere in its
 * element, a button of the Inspector clicked last among it, as Unity's are; not typed into one of its fields (where
 * undo is the field's), and not pressed with the focus on something else of the page
 */
import { afterEach, describe, expect, it } from 'vitest'
import { keyIsForEditor } from '#client/client/keys'

afterEach(() => document.body.replaceChildren())

/** The editor's element: its scene, and a panel beside it with a button and a field; and something else of the page */
function page() {
	const editor = document.createElement('main')
	editor.dataset.vg = ''
	const scene = document.createElement('div')
	const canvas = document.createElement('canvas')
	scene.append(canvas)
	const panel = document.createElement('section')
	const button = document.createElement('button')
	const field = document.createElement('input')
	panel.append(button, field)
	editor.append(scene, panel)
	const elsewhere = document.createElement('button')
	document.body.append(editor, elsewhere)
	return { canvas, button, field, elsewhere }
}

/** Ctrl+S pressed with the focus on an element */
function ctrlS(on: Element): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { code: 'KeyS', ctrlKey: true, bubbles: true })
	on.dispatchEvent(event)
	return event
}

describe('the map editor’s keys', () => {
	it('are its own anywhere in it: in the scene, on a button of a panel, with the focus nowhere', () => {
		const { canvas, button } = page()
		expect(keyIsForEditor(ctrlS(canvas), canvas)).toBe(true)
		expect(keyIsForEditor(ctrlS(button), canvas)).toBe(true)
		expect(keyIsForEditor(ctrlS(document.body), canvas)).toBe(true)
	})

	it('are not its own typed into a field, nor with the focus elsewhere of the page', () => {
		const { canvas, field, elsewhere } = page()
		expect(keyIsForEditor(ctrlS(field), canvas)).toBe(false)
		expect(keyIsForEditor(ctrlS(elsewhere), canvas)).toBe(false)
	})
})
