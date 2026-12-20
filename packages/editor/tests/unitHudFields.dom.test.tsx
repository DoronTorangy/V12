/**
 * The Unit HUD panel's widget fields (ED3): a text's and a badge's words offer what they may say of the unit,
 * `{level}` and `{name}`, each added to the words by its chip
 */
import { afterEach, describe, expect, it } from 'vitest'
import { render } from '@v12-engine/client/kit'
import { WidgetFields } from '#editor/ui/UnitHudWidgetFields.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

function fieldsOf(widget: Parameters<typeof WidgetFields>[0]['widget']) {
	const set: [string, unknown][] = []
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <WidgetFields widget={widget} set={(key, value) => void set.push([key, value])} />, {}))
	return { host, set }
}

describe('a widget’s fields', () => {
	it('offers {level} and {name} beside a text’s words, each added to them', () => {
		const { host, set } = fieldsOf({ text: 'Lv ' })
		const chips = [...host.querySelectorAll<HTMLElement>('[data-unit-hud-token]')].map((chip) => chip.dataset.unitHudToken)
		expect(chips).toEqual(['{level}', '{name}'])
		host.querySelector<HTMLElement>('[data-unit-hud-token="{level}"]')!.click()
		expect(set).toEqual([['text', 'Lv {level}']])
	})

	it('offers them beside a badge’s too', () => {
		const { host, set } = fieldsOf({ badge: '' })
		host.querySelector<HTMLElement>('[data-unit-hud-token="{level}"]')!.click()
		expect(set).toEqual([['badge', '{level}']])
	})
})
