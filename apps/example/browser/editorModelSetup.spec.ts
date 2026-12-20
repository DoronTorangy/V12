/**
 * Set up as a unit shows the attack's timing against its clip (GF6): opened on the model a unit type looks like, the
 * type's windup, recovery and period as bars under the attack's Hit at, with the clip and its blow; Set damage point
 * from the clip keeps the damage point in data.json as the Data panel does (answered here, so nothing is written), and
 * Fit the clip to the attack moves Hit at to where the windup ends
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test.use({ viewport: { width: 1400, height: 1000 } })

test('Set up as a unit draws the attack’s timing and sets the damage point from the clip, or the clip to the attack', async ({ page }) => {
	const kept: { url: string; body: unknown }[] = []
	await page.route('**/__editor/data?**', async (route) => {
		if (route.request().method() !== 'PUT') return route.fallback()
		const body = JSON.parse(route.request().postData() ?? '{}')
		kept.push({ url: route.request().url(), body })
		await route.fulfill({ json: { file: 'src/games/melee/data.json', values: body } })
	})
	await openEditor(page)
	// the footman's model, with a recovery to show
	const src = await page.evaluate(() => {
		const editor = window.__v12.editor
		const footman = editor.registry.unit('footman')
		footman.attacks![0] = { ...footman.attacks![0], recovery: 0.1 }
		return editor.view.units.looks.footman.model!.src
	})
	await page.evaluate((file) => window.__v12.editor.openAssets(`models/${file}`), src)
	const panel = page.locator('[data-assets-panel]')
	await panel.getByRole('button', { name: 'Set up as a unit…' }).click()
	const setup = page.locator('[data-model-setup]')
	await expect(setup).toBeVisible()

	// the bars, as the footman attacks
	await setup.locator('[data-setup-fold="timing"]').locator('button').first().click()
	const bars = setup.locator('[data-setup-attack-bars]')
	await bars.scrollIntoViewIfNeeded()
	await expect(bars).toBeVisible()
	const timing = await page.evaluate(() => {
		const footman = window.__v12.editor.registry.unit('footman')
		const speed = footman.stats.attackSpeed!
		return { swing: Math.min(footman.attacks![0].damagePoint, 1 / speed), period: 1 / speed }
	})
	await expect(bars).toContainText(`${timing.swing.toFixed(2)} s`)
	await expect(bars).toContainText(`${timing.period.toFixed(2)} s`)
	await expect(bars.locator('[data-setup-bar="recovery"]')).toBeVisible()
	for (const part of ['clip', 'hit', 'windup', 'period']) await expect(bars.locator(`[data-setup-bar="${part}"]`)).toHaveCount(1)
	// the clip known: the buttons on
	const fromClip = setup.locator('[data-setup-damage-point]')
	await expect(fromClip).toBeEnabled()
	await setup.screenshot({ path: 'test-results/setup-attack-timing.png' })

	// the damage point where the clip lands its blow, kept in data.json
	const clipText = (await bars.locator('[data-setup-bar="clip"]').locator('xpath=../..').innerText()).match(/([\d.]+) s/)![1]
	const hitText = (await setup.getByText(/^Hit at \d+%$/).innerText()).match(/(\d+)%/)![1]
	await fromClip.click()
	await expect.poll(() => kept.length).toBe(1)
	expect(kept[0].url).toContain('kind=units&id=footman')
	const point = (kept[0].body as { attacks: Record<string, { damagePoint: number }> }).attacks[0].damagePoint
	expect(point).toBeCloseTo((Number(clipText) * Number(hitText)) / 100, 1)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.registry.unit('footman').attacks![0].damagePoint)).toBeCloseTo(point, 3)
	await expect(bars).toContainText(`${point.toFixed(2)} s`)

	// the clip fitted to the attack: its blow where the windup ends
	await page.evaluate(() => {
		const footman = window.__v12.editor.registry.unit('footman')
		footman.attacks![0] = { ...footman.attacks![0], damagePoint: 0.3 }
	})
	await setup.locator('[data-setup-fit-clip]').click()
	const fitted = Math.min(Math.round((0.3 / Number(clipText)) * 100), 100)
	await expect(setup.getByText(/^Hit at \d+%$/)).toHaveText(new RegExp(`^Hit at (${fitted - 1}|${fitted}|${fitted + 1})%$`))
})
