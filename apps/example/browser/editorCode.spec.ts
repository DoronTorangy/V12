/**
 * The Code panel (EDF6): the real game's files read through the dev server, one shown read only at a definition, and
 * a path out of the game's folder refused by the real server
 */
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

test('the Code panel shows the game’s files and a definition read only, and the server refuses a path outside', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	const opened: string[] = []
	await page.route('**/__open-in-editor*', (route) => {
		opened.push(new URL(route.request().url()).searchParams.get('file')!)
		return route.fulfill({ status: 200, body: '' })
	})
	await openEditor(page)
	await rail(page, 'code').click()
	await expect.poll(() => stateOf(page, 'code')).toBe('open')
	const panel = page.locator('[data-code-panel]')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.code.files().length)).toBeGreaterThan(3)

	// the files with what is defined in them
	const where = await page.evaluate(() => {
		const code = window.__v12.editor.code
		const file = code.files().find((each) => each.definitions.some((definition) => definition.kind === 'id'))!
		return { path: file.path, name: file.definitions.find((definition) => definition.kind === 'id')!.name }
	})
	await panel.locator('[data-code-search]').fill(where.name)
	await expect(panel.locator(`[data-code-file="${where.path}"]`)).toBeVisible()
	await panel.locator(`[data-code-file="${where.path}"] [data-code-definition]`).first().click()
	await expect(panel.locator('[data-code-text]')).toContainText(where.name)
	await expect(panel.locator('[data-code-mark]')).toBeVisible()
	await expect(panel.locator('[data-code-view] textarea, [data-code-view] input')).toHaveCount(0)
	await page.mouse.move(900, 500)
	await page.waitForTimeout(300)
	await page.screenshot({ path: '../../docs/screenshots/edf6/code-panel.png' })

	// in the code editor, at the game's folder
	await panel.locator('[data-code-open]').click()
	await expect
		.poll(() => opened)
		.toContainEqual(expect.stringMatching(new RegExp(`src/games/melee/${where.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:\\d+$`)))

	// the real server: a path outside the game's folder is refused, never read
	const refused = await page.evaluate(async () => {
		const get = (path: string) => fetch(`/__editor/code?game=melee&path=${encodeURIComponent(path)}`).then((r) => r.status)
		return [await get('../../../../package.json'), await get('/etc/hosts'), await get('maps/../../../../package.json')]
	})
	expect(refused).toEqual([400, 400, 400])
	expect(errors).toEqual([])
})

// where the example lists New with code's folder for this game: it is made here, and taken away again whatever happens
const STUBS = 'src/games/melee/code'

test('New with code writes a stub through the real server, opens it, makes the unit, and never writes over it', async ({ page }) => {
	const opened: string[] = []
	await page.route('**/__open-in-editor*', (route) => {
		opened.push(new URL(route.request().url()).searchParams.get('file')!)
		return route.fulfill({ status: 200, body: '' })
	})
	try {
		await openEditor(page)
		await rail(page, 'code').click()
		const panel = page.locator('[data-code-panel]')
		await panel.locator('[data-code-new]').click()
		await panel.locator('[data-code-new-id]').fill('cg2-archer')
		await panel.locator('[data-code-new-name]').fill('Cg2 Archer')
		await page.screenshot({ path: '../../docs/screenshots/cg2/new-with-code.png' })
		await panel.locator('[data-code-new-make]').click()
		await expect.poll(() => opened).toContainEqual(expect.stringMatching(new RegExp(`^${STUBS}/cg2-archer\\.ts:\\d+$`)))
		const written = readFileSync(`${STUBS}/cg2-archer.ts`, 'utf8')
		expect(written).toContain("id: 'cg2-archer'")
		expect(written).toContain('name: "Cg2 Archer"')
		await expect(panel.locator('[data-code-new-form]')).toHaveCount(0)
		await expect(panel.locator('[data-code-path]')).toHaveText('code/cg2-archer.ts')
		await expect(panel.locator('[data-code-text]')).toContainText('cg2ArcherUnit')
		// the data side, at once
		expect(await page.evaluate(() => window.__v12.editor.data.value('units', 'cg2-archer', 'name'))).toBe('Cg2 Archer')
		await page.screenshot({ path: '../../docs/screenshots/cg2/written.png' })

		// a second one of that name: refused, the file as it was
		await panel.locator('[data-code-new]').click()
		await panel.locator('[data-code-new-id]').fill('cg2-archer')
		await panel.locator('[data-code-new-make]').click()
		await expect(panel.locator('[data-code-new-why]')).toContainText('already')
		expect(readFileSync(`${STUBS}/cg2-archer.ts`, 'utf8')).toBe(written)

		// the real server: a folder off the list, and no text
		const answers = await page.evaluate(async () => {
			const post = (stub: unknown) => fetch('/__editor/scaffold?game=melee', { method: 'POST', body: JSON.stringify(stub) }).then((r) => r.status)
			return [await post({ kind: 'unit', id: 'cg2-out', folder: 'src/games' }), await post({ kind: 'unit', id: '../cg2-out' })]
		})
		expect(answers).toEqual([403, 400])
		expect(existsSync('src/games/cg2-out.ts')).toBe(false)
	} finally {
		rmSync(STUBS, { recursive: true, force: true })
	}
})
