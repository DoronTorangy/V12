/**
 * Part of the lite twin of the example's `glow.spec.ts` (with the client's `liteGlowLook` for the glow drawn, the
 * editor's `liteDrawing` for the graphics' glow and `modelSetupModel.dom.test.ts` for the Set up dialog's glow, none of
 * them on Babylon): the Look panel's Glow as the editor has it over either renderer. Found by another word for it
 * (`bloom`) in the search of everything, opening the Look panel at its fold; its Spread a step of the map's look
 * (`MapEnvironment.glow.spread`), what is as by default left out, none left none (what the world's glow on lite reads as
 * an environment part, `LiteGlow`). And the Set up dialog's glow (`ModelSetupGlow`, the dialog's own, its model
 * `modelSetupModel.dom.test.ts`'): none, and the rows of how much go; on again with less by day; its colour as made
 * until one is given.
 */
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import { render } from '@v12-engine/client/kit'
import type { MapEnvironment } from '@v12-engine/engine'
import type { EditorClient } from '#editor/editor/EditorClient'
import { GLOW_SETTINGS } from '#editor/editor/lookSettings'
import { searchEntries, settingEntriesOf } from '#editor/editor/search'
import { ModelSetupGlow } from '#editor/ui/ModelSetupLooks.tsx'

afterEach(() => document.body.replaceChildren())

describe('the map’s glow in the Look panel (glow.spec.ts)', () => {
	it('is found by another word for it, and opens the Look panel at its fold', () => {
		const opened: string[] = []
		const editor = { showSetting: (panel: string, fold: string) => opened.push(`${panel}/${fold}`) } as unknown as EditorClient
		const look = settingEntriesOf('look')(editor) as unknown as Parameters<typeof searchEntries>[0]
		const [found] = searchEntries(look, 'bloom').filter((entry) => entry.label === 'Glow')
		expect(found).toBeDefined()
		found.run(editor)
		expect(opened).toEqual(['look/Glow'])
	})

	it('writes its spread a step of the map’s look, the game’s as it was once taken back', () => {
		const spread = GLOW_SETTINGS.find((setting) => setting.def.id === 'glowSpread')!
		const none: MapEnvironment = {}
		expect(spread.read(none)).toBe(1)
		// a step of the slider (0.05) from the game's
		const changed = spread.write(none, 1.05)
		expect(changed).toEqual({ glow: { spread: 1.05 } })
		expect(spread.read({ ...none, ...changed } as MapEnvironment)).toBe(1.05)
		// back to the game's: nothing said of it, none left none
		expect(spread.write({ glow: { spread: 1.05 } } as MapEnvironment, 1)).toEqual({ glow: undefined })
		expect(spread.write({ glow: { spread: 1.05, strength: 2 } } as MapEnvironment, 1)).toEqual({ glow: { strength: 2 } })
	})
})

describe('a model’s glow in the Set up dialog (glow.spec.ts)', () => {
	it('is on or not, by day and at night, in a colour: the rows of how much only while it glows', async () => {
		type Glow = { on: boolean; day: number; night: number; color?: [number, number, number] }
		const [glow, setGlowNow] = createSignal<Glow>({ on: true, day: 1, night: 1 })
		const said: Partial<Glow>[] = []
		const model = { glow, setGlow: (change: Partial<Glow>) => (said.push(change), setGlowNow({ ...glow(), ...change })) }
		const target = document.createElement('div')
		document.body.append(target)
		render(target, ModelSetupGlow as never, { model })
		const part = target.querySelector('[data-model-glow]')!
		expect(part.textContent).toContain('By day')
		// none: the checkbox, and the rows go
		;(part.querySelector('[role=checkbox], input[type=checkbox], button') as HTMLElement).click()
		await Promise.resolve()
		expect(said.at(-1)).toEqual({ on: false })
		expect(part.textContent).not.toContain('By day')
		// on again: as made until a colour is given
		;(part.querySelector('[role=checkbox], input[type=checkbox], button') as HTMLElement).click()
		await Promise.resolve()
		expect(part.textContent).toContain('By day')
		const asMade = [...part.querySelectorAll('button')].find((button) => button.textContent?.includes('As made'))!
		expect(asMade.disabled).toBe(true)
		setGlowNow({ ...glow(), color: [1, 0, 0] })
		await Promise.resolve()
		expect(asMade.disabled).toBe(false)
	})
})
