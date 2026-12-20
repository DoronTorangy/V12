/**
 * A tooltip on every control (master plan OC3): each of the editor's own panels opened from its rail at the default
 * layout, the Inspector with a unit selected, and the tool bar of each tool; every button, field, select, tab and box
 * in them has a tip (`data-tip` on it or round it, as the tooltips find it). Fold titles are headings and need none
 */
import type { Page } from '@playwright/test'
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any

/** The controls under a root with no tip, said by what they are and say */
const untipped = (page: Page, selector: string) =>
	page.evaluate((selector) => {
		const root = document.querySelector(selector)
		if (!root) return [`(nothing at ${selector})`]
		const controls = root.querySelectorAll(
			'button, input:not([type=hidden]), select, textarea, [role=checkbox], [role=slider], [role=combobox], [role=radio], [role=switch], [role=tab]'
		)
		const out: string[] = []
		for (const control of controls) {
			if (control.closest('[hidden], [aria-hidden=true]') || !control.getClientRects().length) continue
			if (control.matches('[data-scope=collapsible][data-part=trigger]')) continue
			const tip = control.closest('[data-tip]')
			if (tip && root.contains(tip) && tip !== root) continue
			const said = control.getAttribute('aria-label') || control.textContent?.trim().slice(0, 30) || control.getAttribute('placeholder') || ''
			out.push(`${control.tagName.toLowerCase()}${control.getAttribute('role') ? `[${control.getAttribute('role')}]` : ''}: ${said}`)
		}
		return out
	}, selector)

test('every control of the editor’s panels and tools has a tooltip', async ({ page }) => {
	test.setTimeout(180_000)
	await openEditor(page)
	const missing: Record<string, string[]> = {}
	const ids = await page.evaluate(() => [...document.querySelectorAll('[data-rail-panel]')].map((rail) => rail.getAttribute('data-rail-panel')!))
	expect(ids.length).toBeGreaterThan(10)
	for (const id of ids) {
		await page.locator(`[data-rail-panel="${id}"]`).click()
		await passed(page, { frames: 3 })
		const found = await untipped(page, `[data-panel-root="${id}"]`)
		if (found.length) missing[id] = found
		await page.locator(`[data-rail-panel="${id}"]`).click()
	}
	// the Inspector of a unit
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.edit((map: Anything) => map.objects.place('footman', 1, { x: 30, z: 30 }))
		editor.selection.replace({ objects: [editor.map.objects.at(-1)!.id] })
		editor.dock!.open('inspector')
	})
	await passed(page, { frames: 3 })
	const inspector = await untipped(page, '[data-panel-root="inspector"]')
	if (inspector.length) missing['inspector, a unit'] = inspector
	// the tool bar of each tool
	const tools = await page.evaluate(() => [...document.querySelectorAll('[data-tool]')].map((tool) => tool.getAttribute('data-tool')!))
	for (const tool of tools) {
		await page.locator(`[data-tool="${tool}"]`).first().click()
		await passed(page, { frames: 2 })
		const found = await untipped(page, '[data-tool-options]')
		if (found.length && !found[0].startsWith('(nothing')) missing[`tool ${tool}`] = found
	}
	expect(missing).toEqual({})
})
