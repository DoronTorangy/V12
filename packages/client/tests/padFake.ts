import { PAD_BUTTONS, type PadButton } from '#client/client/pad/device'
import type { Pads } from '#client/client/pad/reader'

/** A controller that is not there: what the browser would say of one (`navigator.getGamepads`), pushed and pulled by a test */
export function fakePad(pads: Pads, id = 'Xbox Wireless Controller (Vendor: 045e)') {
	const buttons = PAD_BUTTONS.map(() => ({ pressed: false, touched: false, value: 0 }))
	const axes = [0, 0, 0, 0]
	const shaken: object[] = []
	const pad = {
		...{ id, index: 0, connected: true, mapping: 'standard', buttons, axes },
		vibrationActuator: { playEffect: (_: string, how: object) => (shaken.push(how), Promise.resolve('complete')) }
	}
	let there: unknown[] = [pad, null, null, null]
	let at = 1000
	Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => there })
	const tell = (type: string) => window.dispatchEvent(new Event(type))
	tell('gamepadconnected')
	const set = (button: PadButton, value: number) =>
		Object.assign(buttons[PAD_BUTTONS.indexOf(button)], { value, pressed: value > (button === 'LT' || button === 'RT' ? 0.1 : 0.5) })
	const frame = (ms = 16) => pads.poll((at += ms))
	return {
		shaken,
		frame,
		set,
		down: (button: PadButton) => (set(button, 1), frame()),
		up: (button: PadButton) => (set(button, 0), frame()),
		tap: (button: PadButton) => (set(button, 1), frame(), set(button, 0), frame()),
		stick: (x: number, y: number, right = false) => (axes.splice(right ? 2 : 0, 2, x, y), frame()),
		leave: () => ((there = [null, null, null, null]), tell('gamepaddisconnected')),
		gone: () => {
			there = []
			tell('gamepaddisconnected')
			Reflect.deleteProperty(navigator, 'getGamepads')
		}
	}
}
