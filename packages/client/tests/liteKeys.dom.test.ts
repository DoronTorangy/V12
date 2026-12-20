/**
 * The lite twin of `keys.dom.test.ts`, its camera: keys belong to the game's element (L14) on the RTS camera of the
 * renderer of our own (`lite/camera`' `RtsCamera`): not moved by arrows typed into a text area or pressed in the page
 * around the game; its keys and button actions, its own, a tool's, or the game's where the client gave them; edge
 * scrolling by the edges of the game's view on the page. Whose a key is (`isTyping`, `keyIsFor`, `isBrowserKey`) is
 * the client's `keys.ts`, on no renderer
 */
import { afterEach, describe, expect, it } from 'vitest'
import { Actions, withGameActions } from '#client/client/actions'
import { CAMERA_ACTIONS } from '#client/client/gameActions'
import { RtsCamera } from '#client/lite/camera/index'
import { flatTerrain } from './helpers'

afterEach(() => document.body.replaceChildren())

const element = (tag: string, parent: Element = document.body, set: Record<string, unknown> = {}): HTMLElement => {
	const made = Object.assign(document.createElement(tag), set)
	parent.append(made)
	return made
}

describe('the camera (keys.dom.test.ts, lite)', () => {
	it('is not moved by arrows typed into a text area, or pressed in the page around the game', () => {
		const game = element('main')
		const canvas = element('canvas', game) as HTMLCanvasElement
		const camera = new RtsCamera(canvas, flatTerrain(), {})
		camera.lookAt({ x: 24, z: 24 })
		const start = { ...camera.focus }
		const arrow = (target: Element) => {
			const event = new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true, cancelable: true })
			target.dispatchEvent(event)
			return event.defaultPrevented
		}
		expect(arrow(element('textarea', game))).toBe(false)
		expect(arrow(element('input', document.body))).toBe(false)
		expect(arrow(element('button', document.body))).toBe(false)
		camera.update(1)
		expect(camera.focus).toEqual(start)
		expect(arrow(document.body)).toBe(true)
		camera.dispose()
	})
})

describe('the camera’s keys and button (keys.dom.test.ts: S9, lite)', () => {
	const make = (actions?: ConstructorParameters<typeof RtsCamera>[3]) => {
		const canvas = element('canvas', element('main')) as HTMLCanvasElement
		const camera = new RtsCamera(canvas, flatTerrain(), {}, actions)
		camera.lookAt({ x: 24, z: 24 })
		const key = (type: string, code: string, init: KeyboardEventInit = {}) => {
			const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init })
			document.body.dispatchEvent(event)
			return event.defaultPrevented
		}
		return { camera, canvas, key, end: () => camera.dispose() }
	}

	it('are actions, by where the key is: its own, as a tool gives them, with nothing given', () => {
		const { camera, key, end } = make()
		expect(key('keydown', 'ArrowRight')).toBe(true)
		camera.update(0.5)
		expect(camera.focus.x).toBeGreaterThan(24)
		key('keyup', 'ArrowRight')
		const at = camera.focus.x
		camera.update(0.5)
		expect(camera.focus.x).toBe(at)
		// Q turns the view, held
		expect(key('keydown', 'KeyQ')).toBe(true)
		camera.update(0.5)
		expect(camera.yaw).not.toBe(0)
		end()
		// a tool with other keys for it: the map editor's handles have Q and E, so the view turns with Alt
		const tool = make(
			withGameActions(CAMERA_ACTIONS, {
				change: { 'camera.turnLeft': { default: ['Alt+KeyQ'] }, 'camera.turnRight': { default: ['Alt+KeyE'] } }
			})
		)
		expect(tool.key('keydown', 'KeyQ')).toBe(false)
		expect(tool.key('keydown', 'KeyQ', { altKey: true })).toBe(true)
		tool.end()
	})

	it('are the game’s where the client gave them: it hears the keyboard, the player’s keys move the view', () => {
		const actions = new Actions(CAMERA_ACTIONS)
		const { camera, canvas, key, end } = make(actions)
		// the camera does not listen for them: the game does, and feeds its actions
		expect(key('keydown', 'ArrowRight')).toBe(false)
		camera.update(0.5)
		expect(camera.focus.x).toBe(24)
		actions.bind('camera.right', ['KeyD'])
		actions.keyDown(new KeyboardEvent('keydown', { code: 'KeyD' }))
		camera.update(0.5)
		expect(camera.focus.x).toBeGreaterThan(24)
		actions.release()

		// the button that drags the map is the player's too
		canvas.setPointerCapture = () => {}
		canvas.hasPointerCapture = () => false
		Object.defineProperty(canvas, 'clientHeight', { value: 300 })
		const drag = (button: number) => {
			const before = { ...camera.focus }
			canvas.dispatchEvent(new PointerEvent('pointerdown', { button, clientX: 100, clientY: 100 }))
			// (with the button held, as a browser says: a move with none ends a drag)
			canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 60, clientY: 100, buttons: button === 1 ? 4 : button === 2 ? 2 : 1 }))
			canvas.dispatchEvent(new PointerEvent('pointerup', { button }))
			return camera.focus.x !== before.x
		}
		expect(drag(2)).toBe(false)
		expect(drag(1)).toBe(true)
		actions.bind('camera.drag', ['MouseRight'])
		expect(drag(1)).toBe(false)
		expect(drag(2)).toBe(true)
		end()
	})
})

describe('edge scrolling (keys.dom.test.ts: L18, lite)', () => {
	it('is by the edges of the game’s view on the page, not the window’s, under the pointer on the view itself', () => {
		const game = element('main')
		const canvas = element('canvas', game) as HTMLCanvasElement
		// the game is a part of the page: 400 by 300, 100 pixels in from the left and the top
		canvas.getBoundingClientRect = () => DOMRect.fromRect({ x: 100, y: 100, width: 400, height: 300 })
		const camera = new RtsCamera(canvas, flatTerrain(), {})
		camera.edgePan = true
		// a panel floating over the view's left edge
		const panel = element('aside', game)
		/** Whether the view moved, with the pointer at a point of the page, over what is there */
		const at = (x: number, y: number, over: Element = document.body) => {
			camera.lookAt({ x: 24, z: 24 })
			over.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true }))
			camera.update(0.5)
			return camera.focus.x !== 24 || camera.focus.z !== 24
		}
		// the window's edge, over the page around the game
		expect(at(2, 250)).toBe(false)
		// the view's own edge
		expect(at(103, 250, canvas)).toBe(true)
		// the same edge, under what floats over it
		expect(at(103, 250, panel)).toBe(false)
		// the middle of the view
		expect(at(300, 250, canvas)).toBe(false)
		// an editor's view: its edges inside the page do not scroll it
		camera.insideEdges = false
		expect(at(103, 250, canvas)).toBe(false)
		camera.dispose()
	})
})
