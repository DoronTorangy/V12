/**
 * A key a panel took (EDF3): an action held, the view's scrolling, does not hear a key whose press a list or a grid
 * already prevented; it hears the same key pressed where nothing took it, and the other actions are not stopped
 */
import { Actions } from '@v12-engine/client'
import { afterEach, describe, expect, it } from 'vitest'
import { EditorInput, type InputHost } from '#editor/editor/parts/input'

describe('the keys a panel took', () => {
	const off: (() => void)[] = []
	afterEach(() => {
		for (const each of off.splice(0)) each()
		document.body.innerHTML = ''
	})

	function setUp() {
		document.body.innerHTML = '<div data-vg><canvas></canvas><div tabindex="0" id="grid"></div></div>'
		const ran: string[] = []
		const keys = new Actions<unknown>([
			{ id: 'camera.left', label: 'Scroll left', group: 'camera', default: ['ArrowLeft'], held: true },
			{ id: 'edit.undo', label: 'Undo', group: 'edit', default: ['KeyZ'], run: () => void ran.push('undo') }
		])
		const host = {
			canvas: document.querySelector('canvas')!,
			keys,
			plays: { paused: false },
			camera: { flying: false },
			active: {},
			tool: { picked: { kind: 'select' } },
			endNudge: () => {},
			listen: (target: EventTarget, type: string, run: EventListener, options?: AddEventListenerOptions) => {
				target.addEventListener(type, run, options)
				off.push(() => target.removeEventListener(type, run, options))
			}
		} as unknown as InputHost
		new EditorInput(host).attach()
		const grid = document.getElementById('grid')!
		const press = (code: string) => grid.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }))
		const release = (code: string) => grid.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true }))
		return { grid, keys, ran, press, release }
	}

	it('holds the view on an arrow nothing took', () => {
		const { keys, press, release } = setUp()
		press('ArrowLeft')
		expect(keys.held('camera.left')).toBe(true)
		release('ArrowLeft')
		expect(keys.held('camera.left')).toBe(false)
	})

	it('does not on one a panel took, repeating or not, and an action not held still hears what was prevented', () => {
		const { grid, keys, ran, press } = setUp()
		grid.addEventListener('keydown', (event) => event.preventDefault())
		press('ArrowLeft')
		expect(keys.held('camera.left')).toBe(false)
		grid.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', key: 'ArrowLeft', repeat: true, bubbles: true, cancelable: true }))
		expect(keys.held('camera.left')).toBe(false)
		press('KeyZ')
		expect(ran).toEqual(['undo'])
	})
})
