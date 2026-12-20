/**
 * A row of the Look panel follows its definition when one is made anew for the same setting (master plan SA5): the
 * area's settings are, on every change, and a row that read its definition once showed the first label and range for good
 */
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import type { SettingDef } from '@v12-engine/client'
import type { SettingsLike } from '@v12-engine/client'
import { LookRows } from '#editor/ui/LookRows.tsx'
import { render } from '@v12-engine/client/kit'

afterEach(() => document.body.replaceChildren())

const store = { get: () => 5, set: () => undefined, reset: () => undefined, list: () => [] } as unknown as SettingsLike

describe('a Look row', () => {
	it('shows the definition it is given now, not the first it was given', async () => {
		const [defs, setDefs] = createSignal<readonly SettingDef[]>([
			{ id: 'rain', label: 'Rain', kind: 'number', min: 0, max: 1, default: 0, section: 'view' } as SettingDef
		])
		const target = document.body.appendChild(document.createElement('div'))
		render(target, LookRows, {
			store,
			get defs() {
				return defs()
			}
		})
		const row = () => target.querySelector('[data-setting="rain"]')!
		expect(row().textContent).toContain('Rain')
		setDefs([{ id: 'rain', label: 'Heavy rain', kind: 'number', min: 0, max: 8, default: 0, section: 'view' } as SettingDef])
		await new Promise((resolve) => setTimeout(resolve, 0))
		// the same row (its scroll and focus kept) with the new words
		expect(target.querySelectorAll('[data-setting="rain"]')).toHaveLength(1)
		expect(row().textContent).toContain('Heavy rain')
		expect(row().textContent).not.toMatch(/Rain(?!.*Heavy)/)
	})
})
