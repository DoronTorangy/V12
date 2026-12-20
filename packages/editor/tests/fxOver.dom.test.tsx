/**
 * The Effects panel's emitter over its part's time (E2E plan FX1): what is shown picked, keyed from flat, a key put at the
 * playhead, a curve or a colour edited from the part's start to its end, what is not its own shown only, and a part with no
 * end given seconds first
 */
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import type { FxPart } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import type { OverChannel } from '#editor/editor/fxCurves'
import { FxOver } from '#editor/ui/FxOver.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

function open(part: FxPart, more: { editable?: boolean; length?: number; time?: number } = {}) {
	const told: { channel: OverChannel; value: unknown; merge?: boolean }[] = []
	const lives: number[] = []
	const [channel, setChannel] = createSignal<OverChannel>('rate')
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(
		render(
			host,
			() => (
				<FxOver
					part={part}
					params={{}}
					length={more.length ?? 4}
					time={more.time ?? 1}
					editable={more.editable ?? true}
					channel={channel()}
					onChannel={setChannel}
					onSet={(which, value, merge) => void told.push({ channel: which, value, merge })}
					onLife={(seconds) => void lives.push(seconds)}
				/>
			),
			{}
		)
	)
	const button = (name: string) => host.querySelector<HTMLElement>(`[data-fx-over-${name}]`)!
	return { host, told, lives, button, setChannel }
}

describe('an emitter over its part’s time, in the panel', () => {
	it('is keyed from flat, each of what goes over it picked', () => {
		const { host, told, button } = open({ for: 2, particles: { rate: 5 } })
		expect(host.querySelector('[data-fx-curve]')).toBeNull()
		button('start').click()
		expect(told.at(-1)).toEqual({ channel: 'rate', value: [1, 1], merge: undefined })
		host.querySelector<HTMLElement>('[data-fx-over-channel="color"]')!.click()
		button('start').click()
		expect(told.at(-1)!.channel).toBe('color')
		expect(told.at(-1)!.value).toEqual(['#ffffff', '#ffffff'])
	})

	it('edits its curve from the part’s start to its end, a key at the playhead, and is unkeyed', () => {
		const { host, told, button } = open({ at: 1, for: 2, particles: { rate: 5, over: { rate: [1, 0] } } }, { time: 2 })
		expect(host.querySelector('[data-fx-curve="rate"]')).not.toBeNull()
		// the rate goes by one number a key
		expect(host.querySelector('[data-fx-curve-max]')).toBeNull()
		expect(host.querySelector('[aria-label="When, 0 its start to 1 its end"]')).not.toBeNull()
		button('key-here').click()
		expect(told.at(-1)!.value).toEqual([
			[0, 1],
			[0.5, 0.5],
			[1, 0]
		])
		button('remove').click()
		expect(told.at(-1)).toEqual({ channel: 'rate', value: undefined, merge: undefined })
	})

	it('has size and speed keyed with a random between, and a colour as stops', () => {
		const { host, setChannel } = open({ for: 2, particles: { rate: 5, over: { size: [1, 2], color: ['#ffffff', '#000000'] } } })
		setChannel('size')
		expect(host.querySelector('[data-fx-curve-max]')).not.toBeNull()
		setChannel('color')
		expect(host.querySelector('[data-fx-gradient="color"]')).not.toBeNull()
	})

	it('puts no key where the playhead is off the part', () => {
		const { button } = open({ at: 1, for: 1, particles: { rate: 5, over: { rate: [1, 0] } } }, { time: 3 })
		expect((button('key-here') as HTMLButtonElement).disabled).toBe(true)
	})

	it('of a part with no end, asks for seconds first', () => {
		const { host, lives, button } = open({ particles: { rate: 5 } }, { length: Infinity })
		expect(host.querySelector('[data-fx-over-start]')).toBeNull()
		button('life').click()
		expect(lives).toEqual([2])
	})

	it('of parts not its own, changes nothing', () => {
		const { host } = open({ for: 2, particles: { rate: 5, over: { rate: [1, 0] } } }, { editable: false })
		expect(host.querySelector('[data-fx-curve]')).toBeNull()
		expect(host.textContent).toContain('duplicate it')
		expect(host.querySelector('[data-fx-over-channel="rate"]')).not.toBeNull()
	})
})
