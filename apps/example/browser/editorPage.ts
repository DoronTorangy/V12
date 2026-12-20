import type { Page } from '@playwright/test'

/** Opens an editor of the example from its list of scenes, and waits for it and its dock */
export async function openEditor(page: Page, scene = 'Map editor'): Promise<void> {
	await page.goto('/')
	await page
		.getByRole('button', { name: new RegExp(`^${scene}(?!,)`) })
		.first()
		.click()
	await page.waitForFunction(() => window.__v12?.editor?.dock !== undefined, undefined, { timeout: 120_000 })
	await page.locator('[data-tool-strip]').waitFor()
}

/** Where a panel is: closed, open, behind another, over the scene, floating */
export const stateOf = (page: Page, id: string): Promise<string> => page.evaluate((panel) => window.__v12.editor.dock!.stateOf(panel), id)

/** How many things are on the map */
export const objects = (page: Page): Promise<number> => page.evaluate(() => window.__v12.editor.map.objects.length)

/** The rail icon of a panel */
export const rail = (page: Page, id: string) => page.locator(`[data-rail-panel="${id}"]`)

/** The middle of the scene, and a place in its upper half that nothing floats over */
export async function sceneAt(page: Page): Promise<{ x: number; y: number }> {
	const box = (await page.locator('canvas').first().boundingBox())!
	return { x: box.x + box.width / 2, y: box.y + box.height * 0.4 }
}
