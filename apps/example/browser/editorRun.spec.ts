/**
 * Launch and watch (EDF5): against the real dev server and the real game. A script of the project's list started from
 * the Run panel, what it prints in the panel and the Console, stopped; the game opened in a tab, watched, closed; the
 * requests of another origin refused by the real server, from a real page of another origin
 */
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

test('the Run panel runs a script of the project and watches the game in a tab', async ({ page, context }) => {
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await rail(page, 'run').click()
	await expect.poll(() => stateOf(page, 'run')).toBe('open')
	const panel = page.locator('[data-run-panel]')
	await expect(panel.locator('[data-run-script=dev]')).toBeVisible()
	await expect(panel.locator('[data-run-script=server]')).toBeVisible()

	// a script started: the project's own `dev`, a second dev server, as package.json has it
	await panel.locator('[data-run-script=dev] [data-run-start]').click()
	try {
		await expect(panel.locator('[data-run-script=dev]')).toHaveAttribute('data-state', 'running')
		await expect(panel.locator('[data-run-script=dev] [data-run-lines]')).toContainText(/ready in|Local:/, { timeout: 60_000 })
		// in the Console too
		const logged = await page.evaluate(() =>
			window.__v12.editor.logs
				.entries()
				.some((entry: { category: string; message: string }) => entry.category === 'run' && entry.message.startsWith('dev: '))
		)
		expect(logged).toBe(true)
		await page.screenshot({ path: '../../docs/screenshots/edf5/run-panel.png' })
		// a page of another origin: the second dev server's own address, on the real server of this one
		const other = await context.newPage()
		await other.goto('http://localhost:3000/launch.html', { waitUntil: 'commit' })
		const here = new URL(page.url()).origin
		const refused = await other.evaluate(async (at) => {
			const post = await fetch(`${at}/__editor/run`, {
				method: 'POST',
				mode: 'no-cors',
				headers: { 'content-type': 'text/plain' },
				body: JSON.stringify({ script: 'server' })
			}).then(
				(answer) => answer.type,
				() => 'failed'
			)
			return post
		}, here)
		await other.close()
		// (a page cannot read the answer: what counts is that nothing started)
		expect(['opaque', 'failed']).toContain(refused)
		await expect(panel.locator('[data-run-script=server]')).toHaveAttribute('data-state', 'stopped')
		const scripts = await page.evaluate(() => fetch('/__editor/run').then((answer) => answer.json()))
		expect(scripts.scripts.find((each: { script: string }) => each.script === 'server').state).toBe('stopped')
	} finally {
		await panel.locator('[data-run-script=dev] [data-run-stop]').click()
	}
	await expect(panel.locator('[data-run-script=dev]')).toHaveAttribute('data-state', 'stopped', { timeout: 15_000 })

	// a request with something more than the name is refused by the real server
	const asked = await page.evaluate(async () => {
		const send = (body: unknown, query = '') =>
			fetch(`/__editor/run${query}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(
				(answer) => answer.status
			)
		return [await send({ script: 'dev', args: ['--port', '1'] }), await send({ script: 'dev' }, '?args=1'), await send({ script: 'build' })]
	})
	expect(asked).toEqual([400, 400, 403])

	// the game in a tab, at a scene it asks for
	const [tab] = await Promise.all([
		context.waitForEvent('page'),
		page.evaluate(() => {
			window.__v12.editor.run.openGame({ scene: 'credits' })
		})
	])
	await tab.waitForLoadState('domcontentloaded')
	const row = panel.locator('[data-run-game]')
	await expect(row).toHaveCount(1)
	await expect(row).toHaveAttribute('data-state', 'alive', { timeout: 60_000 })
	await expect.poll(() => page.evaluate(() => window.__v12.editor.run.games()[0]?.fps ?? -1), { timeout: 20_000 }).toBeGreaterThanOrEqual(0)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.run.games()[0]?.scene)).toBe('credits')
	// (the credits' own screen: `[data-credits]`, as credits.spec reads it)
	await expect(tab.locator('[data-credits]')).toBeVisible({ timeout: 60_000 })
	await page.bringToFront()
	await page.mouse.move(900, 500)
	await page.screenshot({ path: '../../docs/screenshots/edf5/run-panel-game.png' })
	const closed = tab.waitForEvent('close')
	await row.locator('[data-run-close]').click()
	await closed
	await expect(row).toHaveCount(0, { timeout: 10_000 })
	expect(errors).toEqual([])
})
