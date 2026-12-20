/**
 * The Effects panel's timeline (AU2): a part's bar dragged to move it, its end to lengthen it, told once let go; a press
 * that does not move picks it; the arrows move it and, with Alt, lengthen it; nothing dragged of parts not its own
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { FxPart } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import { FxTimeline } from '#editor/ui/FxTimeline.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const pointer = (type: string, x: number) => {
	const Made = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
	return new Made(type, { clientX: x, clientY: 0, bubbles: true, cancelable: true })
}

function open(editable = true, made?: FxPart[], marks?: Record<string, number>, scrubbed?: { to: number; live?: boolean }[]) {
	const parts: FxPart[] = made ?? [{ sound: 'boom' }, { at: 1, for: 1, shake: { strength: 1, time: 3 } }]
	const told: { index: number; timing: { at?: number; for?: number }; merge?: boolean }[] = []
	const picked: number[] = []
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(
		render(
			host,
			() => (
				<FxTimeline
					parts={parts}
					params={{}}
					span={4}
					length={4}
					time={0}
					marks={marks}
					resolve={() => undefined}
					picked={undefined}
					onPick={(index) => void picked.push(index)}
					onScrub={(to, live) => void scrubbed?.push({ to, live })}
					editable={editable}
					onTiming={(index, timing, merge) => void told.push({ index, timing, merge })}
				/>
			),
			{}
		)
	)
	// a lane 100 pixels wide: 4 seconds, 0.04 a pixel
	for (const lane of host.querySelectorAll<HTMLElement>('[data-fx-lane]'))
		lane.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 16, right: 100, bottom: 16, x: 0, y: 0, toJSON: () => ({}) })
	return { host, told, picked }
}

describe('the Effects panel’s timeline', () => {
	it('scrubs to where an arrow key put the slider, though it moved and was let go in one frame', async () => {
		const scrubbed: { to: number; live?: boolean }[] = []
		const { host } = open(true, undefined, undefined, scrubbed)
		const thumb = host.querySelector<HTMLElement>('[data-fx-scrub] [data-part=thumb]')!
		thumb.focus()
		thumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
		await new Promise((done) => setTimeout(done, 50))
		expect(scrubbed.filter((each) => !each.live).at(-1)).toEqual({ to: 0.05, live: undefined })
	})

	it('moves a part as its bar is dragged and lengthens it by its end, told once let go', () => {
		const { host, told, picked } = open()
		const bar = host.querySelector<HTMLElement>('[data-fx-bar="1"]')!
		bar.dispatchEvent(pointer('pointerdown', 40))
		window.dispatchEvent(pointer('pointermove', 65))
		expect(told).toEqual([])
		// drawn where it is dragged to as it is
		expect(bar.style.left).toBe('50%')
		window.dispatchEvent(pointer('pointerup', 65))
		expect(told.at(-1)).toEqual({ index: 1, timing: { at: 2 }, merge: undefined })
		host.querySelector<HTMLElement>('[data-fx-bar-end="1"]')!.dispatchEvent(pointer('pointerdown', 50))
		window.dispatchEvent(pointer('pointermove', 75))
		window.dispatchEvent(pointer('pointerup', 75))
		expect(told.at(-1)).toEqual({ index: 1, timing: { for: 2 }, merge: undefined })
		expect(picked).toEqual([])
	})

	it('picks a part pressed without a drag, and moves and lengthens one focused by the arrows', () => {
		const { host, told, picked } = open()
		const bar = host.querySelector<HTMLElement>('[data-fx-bar="1"]')!
		bar.dispatchEvent(pointer('pointerdown', 40))
		window.dispatchEvent(pointer('pointerup', 41))
		expect(picked).toEqual([1])
		const lane = host.querySelector<HTMLElement>('[data-fx-lane="1"]')!
		lane.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
		expect(told.at(-1)).toEqual({ index: 1, timing: { at: 1.05 }, merge: true })
		lane.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, shiftKey: true, bubbles: true }))
		expect(told.at(-1)).toEqual({ index: 1, timing: { for: 0.5 }, merge: true })
	})

	it('drags nothing of parts not its own: a click picks', () => {
		const { host, told, picked } = open(false)
		expect(host.querySelector('[data-fx-bar-end]')).toBeNull()
		const bar = host.querySelector<HTMLElement>('[data-fx-bar="1"]')!
		bar.dispatchEvent(pointer('pointerdown', 40))
		window.dispatchEvent(pointer('pointermove', 65))
		window.dispatchEvent(pointer('pointerup', 65))
		bar.click()
		expect(told).toEqual([])
		expect(picked).toEqual([1])
	})

	describe('the keys on a part’s bar (FX1)', () => {
		function keyed(editable = true) {
			const parts: FxPart[] = [{ at: 1, for: 2, particles: { rate: 10, over: { rate: [1, 0], size: [2, 2] } } }, { light: {} }]
			const told: { index: number; channel: string; value: unknown }[] = []
			const keys: { index: number; channel: string; key: number }[] = []
			const picked: number[] = []
			const host = document.createElement('div')
			document.body.append(host)
			undo.push(
				render(
					host,
					() => (
						<FxTimeline
							parts={parts}
							params={{}}
							span={4}
							length={4}
							time={0}
							resolve={() => undefined}
							picked={0}
							onPick={(index) => void picked.push(index)}
							onScrub={() => {}}
							editable={editable}
							onTiming={() => {}}
							channel='rate'
							onKey={(index, channel, key) => void keys.push({ index, channel, key })}
							onOver={(index, channel, value) => void told.push({ index, channel, value })}
						/>
					),
					{}
				)
			)
			for (const lane of host.querySelectorAll<HTMLElement>('[data-fx-lane]'))
				lane.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 16, right: 100, bottom: 16, x: 0, y: 0, toJSON: () => ({}) })
			return { host, told, keys, picked }
		}
		const key = (host: HTMLElement, name: string) => host.querySelector<HTMLElement>(`[data-fx-key="${name}"]`)!

		it('are where they are in its time, those of what is shown grabbed and the rest seen', () => {
			const { host } = keyed()
			// from 1 s for 2 s, of 4 s
			expect(key(host, 'rate:0').style.left).toBe('25%')
			expect(key(host, 'rate:1').style.left).toBe('75%')
			expect(key(host, 'size:1').className).toContain('pointer-events-none')
			expect(key(host, 'rate:1').className).not.toContain('pointer-events-none')
		})

		it('are dragged along it and told once let go, and picked by a press', () => {
			const { host, told, keys } = keyed()
			const last = key(host, 'rate:1')
			last.dispatchEvent(pointer('pointerdown', 75))
			window.dispatchEvent(pointer('pointermove', 50))
			expect(told).toEqual([])
			expect(last.style.left).toBe('50%')
			window.dispatchEvent(pointer('pointerup', 50))
			expect(told).toEqual([
				{
					index: 0,
					channel: 'rate',
					value: [
						[0, 1],
						[0.5, 0]
					]
				}
			])
			key(host, 'rate:0').dispatchEvent(pointer('pointerdown', 25))
			window.dispatchEvent(pointer('pointerup', 25))
			expect(keys.at(-1)).toEqual({ index: 0, channel: 'rate', key: 0 })
			expect(told).toHaveLength(1)
		})

		it('are added by a double-click on the part picked, and not on another, or of what is not its own', () => {
			const { host, told, keys } = keyed()
			const lane = host.querySelector<HTMLElement>('[data-fx-lane="0"]')!
			lane.dispatchEvent(new MouseEvent('dblclick', { clientX: 50, bubbles: true }))
			expect(told.at(-1)).toEqual({
				index: 0,
				channel: 'rate',
				value: [
					[0, 1],
					[0.5, 0.5],
					[1, 0]
				]
			})
			expect(keys.at(-1)).toEqual({ index: 0, channel: 'rate', key: 1 })
			host.querySelector('[data-fx-lane="1"]')!.dispatchEvent(new MouseEvent('dblclick', { clientX: 50, bubbles: true }))
			expect(told).toHaveLength(1)
			const fixed = keyed(false)
			fixed.host.querySelector('[data-fx-lane="0"]')!.dispatchEvent(new MouseEvent('dblclick', { clientX: 50, bubbles: true }))
			expect(fixed.told).toEqual([])
			expect(key(fixed.host, 'rate:1').className).toContain('pointer-events-none')
		})

		it('are not drawn on a part that goes on with no end', () => {
			const parts: FxPart[] = [{ particles: { rate: 10, over: { rate: [1, 0] } } }]
			const host = document.createElement('div')
			document.body.append(host)
			undo.push(
				render(
					host,
					() => (
						<FxTimeline
							parts={parts}
							params={{}}
							span={4}
							length={Infinity}
							time={0}
							resolve={() => undefined}
							picked={0}
							onPick={() => {}}
							onScrub={() => {}}
						/>
					),
					{}
				)
			)
			expect(host.querySelector('[data-fx-key]')).toBeNull()
		})
	})
})

describe('a part that waits for a mark of a clip (FX2)', () => {
	const parts: FxPart[] = [{ sound: 'boom' }, { mark: 'hit', at: 0.5, for: 1, shake: { strength: 1, time: 3 } }]
	it('is drawn from the mark and its at after it, and moved by its at after the mark', () => {
		const { host, told } = open(true, parts, { hit: 1 })
		const bar = host.querySelector<HTMLElement>('[data-fx-bar="1"]')!
		// the mark at 1 s, the bar 0.5 s after it: 1.5 s of 4
		expect(bar.style.left).toBe('37.5%')
		bar.dispatchEvent(pointer('pointerdown', 40))
		window.dispatchEvent(pointer('pointermove', 65))
		window.dispatchEvent(pointer('pointerup', 65))
		// moved a second on: at 2.5 s, 1.5 s after the mark
		expect(told.at(-1)).toEqual({ index: 1, timing: { at: 1.5 }, merge: undefined })
		// never before the mark
		bar.dispatchEvent(pointer('pointerdown', 40))
		window.dispatchEvent(pointer('pointermove', 0))
		window.dispatchEvent(pointer('pointerup', 0))
		expect(told.at(-1)!.timing.at).toBe(0)
	})

	it('is drawn from its at alone where the unit has no such mark', () => {
		const { host } = open(true, parts, {})
		expect(host.querySelector<HTMLElement>('[data-fx-bar="1"]')!.style.left).toBe('12.5%')
	})
})
