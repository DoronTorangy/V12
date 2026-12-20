/**
 * The id of the one thing selected, in the Inspector (RV104): shown as the map keeps it, and copied by its button
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IdField } from '#editor/ui/rows.tsx'
import { render } from '@v12-engine/client/kit'

afterEach(() => {
	document.body.replaceChildren()
	vi.unstubAllGlobals()
})

describe('the id of a thing', () => {
	it('is shown, and copied as text by its button', async () => {
		const copied: string[] = []
		vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: async (text: string) => void copied.push(text) } })
		const target = document.body.appendChild(document.createElement('div'))
		render(target, IdField, { id: 4012 })
		const row = target.querySelector('[data-thing-id]')!
		expect(row.textContent).toContain('Id')
		expect(row.textContent).toContain('4012')
		target.querySelector<HTMLButtonElement>('[data-copy-id]')!.click()
		await vi.waitFor(() => expect(copied).toEqual(['4012']))
	})
})
