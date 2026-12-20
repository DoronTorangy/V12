/**
 * The Effects panel's curve and gradient editors (AU2): keys dragged and told once let go, moved by the arrows as one
 * step of the history, added and taken away; a stop of a gradient dragged, its colour's opacity kept
 */
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import type { FxCurve, Gradient } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import { CurveEditor, GradientEditor } from '#editor/ui/FxCurves.tsx'
import { PartBox } from '#editor/ui/FxParts.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

/** A box of the page 100 pixels wide and high, at the top left: where a drag over it is worked out from */
function sized(element: Element) {
	;(element as HTMLElement).getBoundingClientRect = () => ({
		left: 0,
		top: 0,
		width: 100,
		height: 100,
		right: 100,
		bottom: 100,
		x: 0,
		y: 0,
		toJSON: () => ({})
	})
}

const pointer = (type: string, x: number, y: number) => {
	const Made = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
	return new Made(type, { clientX: x, clientY: y, bubbles: true, cancelable: true })
}

function open<T>(initial: T, editor: (value: () => T, onSet: (value: T, merge?: boolean) => void) => ReturnType<typeof CurveEditor>) {
	const [value, setValue] = createSignal(initial)
	const told: { value: T; merge?: boolean }[] = []
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(
		render(
			host,
			() =>
				editor(value, (next, merge) => {
					told.push({ value: next, merge })
					setValue(() => next)
				}),
			{}
		)
	)
	return { host, told, value }
}

describe('the curve editor', () => {
	it('drags a key, told once let go, kept between the keys beside it', () => {
		const { host, told, value } = open<FxCurve>([0, 2], (value, onSet) => <CurveEditor name='size' value={value()} onSet={onSet} />)
		const keys = host.querySelectorAll<HTMLElement>('[data-fx-curve-key]')
		expect(keys.length).toBe(2)
		sized(keys[0].parentElement!)
		keys[1].dispatchEvent(pointer('pointerdown', 100, 20))
		// drawn from 0 to 2.5: the middle is 1.25; past the first key's place it stays after it
		window.dispatchEvent(pointer('pointermove', 50, 50))
		expect(told).toEqual([])
		window.dispatchEvent(pointer('pointerup', 50, 50))
		expect(value()).toEqual([
			[0, 0],
			[0.5, 1.25]
		])
		expect(told.length).toBe(1)
	})

	it('moves the key focused by the arrows as one step, adds one in the widest gap, takes one away', () => {
		const { host, told, value } = open<FxCurve>([0, 2], (value, onSet) => <CurveEditor name='size' value={value()} onSet={onSet} />)
		const second = host.querySelectorAll<HTMLElement>('[data-fx-curve-key]')[1]
		second.focus()
		second.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
		expect(value()).toEqual([0, 2.05])
		expect(told.at(-1)?.merge).toBe(true)
		second.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true }))
		expect(value()).toEqual([
			[0, 0],
			[0.9, 2.05]
		])
		host.querySelector<HTMLElement>('[data-fx-curve-add]')!.click()
		expect(host.querySelectorAll('[data-fx-curve-key]').length).toBe(3)
		expect((value() as unknown as number[][])[1][0]).toBe(0.45)
		host.querySelector<HTMLElement>('[data-fx-curve-remove]')!.click()
		expect(host.querySelectorAll('[data-fx-curve-key]').length).toBe(2)
		host.querySelectorAll<HTMLElement>('[data-fx-curve-key]')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
		expect(value()).toEqual(2.05)
		// the last key stays
		expect(host.querySelector<HTMLButtonElement>('[data-fx-curve-remove]')!.disabled).toBe(true)
	})
})

describe('the gradient editor', () => {
	it('paints its stops, drags one along and moves one by the arrows', () => {
		const { host, value } = open<Gradient>(['#ff8030', '#30303000'], (value, onSet) => <GradientEditor name='color' value={value()} onSet={onSet} />)
		const stops = host.querySelectorAll<HTMLElement>('[data-fx-gradient-stop]')
		expect(stops.length).toBe(2)
		expect(stops[1].getAttribute('aria-label')).toContain('#30303000')
		sized(stops[0].parentElement!)
		stops[0].dispatchEvent(pointer('pointerdown', 0, 10))
		window.dispatchEvent(pointer('pointermove', 30, 10))
		window.dispatchEvent(pointer('pointerup', 30, 10))
		expect(value()).toEqual([
			[0.3, '#ff8030'],
			[1, '#30303000']
		])
		const first = host.querySelectorAll<HTMLElement>('[data-fx-gradient-stop]')[0]
		first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true }))
		expect((value() as unknown as [number, string][])[0][0]).toBe(0.2)
	})

	it('adds a stop of the colour it is there, and a random to another colour', () => {
		const { host, value } = open<Gradient>(['#000000', '#ffffff'], (value, onSet) => <GradientEditor name='color' value={value()} onSet={onSet} />)
		host.querySelector<HTMLElement>('[data-fx-gradient-add]')!.click()
		expect(value()).toEqual([
			[0, '#000000'],
			[0.5, '#808080'],
			[1, '#ffffff']
		])
		host.querySelector<HTMLElement>('[data-fx-gradient-random]')!.click()
		expect((value() as unknown as unknown[][])[1]).toEqual([0.5, '#808080', '#808080'])
	})
})

describe('a part of particles', () => {
	it('shows its curves and its colour over a life as editors, and makes one number a curve', () => {
		const set: { path: readonly string[]; value: unknown }[] = []
		const host = document.createElement('div')
		document.body.append(host)
		undo.push(
			render(
				host,
				() => (
					<PartBox
						part={{ particles: { size: [0.2, 1], color: ['#ffffff', '#00000000'], alpha: 0.5, rate: 10 } }}
						index={0}
						open
						editable
						onOpen={() => {}}
						onSet={(path, value) => void set.push({ path, value })}
						onUnset={() => {}}
						onRemove={() => {}}
					/>
				),
				{}
			)
		)
		expect(host.querySelector('[data-fx-curve="size"]')).not.toBeNull()
		expect(host.querySelector('[data-fx-gradient="color"]')).not.toBeNull()
		// a number that may go over a life, and one that may not
		expect(host.querySelector('[data-fx-over-life="rate"]')).toBeNull()
		host.querySelector<HTMLElement>('[data-fx-over-life="alpha"]')!.click()
		expect(set).toEqual([{ path: ['particles', 'alpha'], value: [0.5, 0.5] }])
	})
})
