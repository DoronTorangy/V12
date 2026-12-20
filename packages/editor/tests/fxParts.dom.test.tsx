/**
 * The Effects panel's parts (AU2): each duplicated, moved up and down (the first not up, the last not down), dragged by
 * its grip to another place; none of it for parts not the effect's own
 */
import { createSignal, Index } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import type { FxPart } from '@v12-engine/client'
import { createReorder, moved, render } from '@v12-engine/client/kit'
import { PartBox } from '#editor/ui/FxParts.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

function open(editable = true) {
	const [parts, setParts] = createSignal<FxPart[]>([{ sound: 'a' }, { sound: 'b' }, { sound: 'c' }])
	const did: string[] = []
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(
		render(
			host,
			() => {
				const reorder = createReorder({ onReorder: (from, to) => setParts(moved(parts(), from, to)) })
				return (
					<Index each={parts()}>
						{(part, index) => (
							<PartBox
								part={part()}
								index={index}
								open={false}
								editable={editable}
								onOpen={() => {}}
								onSet={() => {}}
								onUnset={() => {}}
								onRemove={() => {}}
								onDuplicate={() => void did.push(`duplicate ${index}`)}
								onMove={(to) => {
									did.push(`move ${index} to ${to}`)
									setParts(moved(parts(), index, to))
								}}
								count={parts().length}
								reorder={reorder}
							/>
						)}
					</Index>
				)
			},
			{}
		)
	)
	return { host, did, parts }
}

/** A drag event with a store of its own for what is dragged, as the browser's */
function dragging() {
	const data = new Map<string, string>()
	const dataTransfer = {
		get types() {
			return [...data.keys()]
		},
		setData: (type: string, value: string) => void data.set(type, value),
		getData: (type: string) => data.get(type) ?? '',
		effectAllowed: '',
		dropEffect: ''
	}
	return (type: string) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer })
}

describe('the Effects panel’s parts', () => {
	it('are duplicated and moved up and down, the first not up, the last not down', () => {
		const { host, did, parts } = open()
		const part = (index: number) => host.querySelector(`[data-fx-part="${index}"]`)!
		expect(part(0).querySelector<HTMLButtonElement>('[data-fx-part-up]')!.disabled).toBe(true)
		expect(part(2).querySelector<HTMLButtonElement>('[data-fx-part-down]')!.disabled).toBe(true)
		part(1).querySelector<HTMLElement>('[data-fx-part-duplicate]')!.click()
		part(1).querySelector<HTMLElement>('[data-fx-part-up]')!.click()
		expect(did).toEqual(['duplicate 1', 'move 1 to 0'])
		expect(parts()).toEqual([{ sound: 'b' }, { sound: 'a' }, { sound: 'c' }])
	})

	it('are dragged by their grips to another place', () => {
		const { host, parts } = open()
		const event = dragging()
		host.querySelector('[data-fx-part-grip="0"]')!.dispatchEvent(event('dragstart'))
		const last = host.querySelector('[data-fx-part="2"]')!
		last.dispatchEvent(event('dragover'))
		expect(last.getAttribute('data-reorder-over')).toBe('after')
		last.dispatchEvent(event('drop'))
		expect(parts()).toEqual([{ sound: 'b' }, { sound: 'c' }, { sound: 'a' }])
	})

	it('are neither moved nor duplicated where they are not the effect’s own', () => {
		const { host } = open(false)
		expect(host.querySelector('[data-fx-part-grip], [data-fx-part-up], [data-fx-part-duplicate]')).toBeNull()
	})
})
