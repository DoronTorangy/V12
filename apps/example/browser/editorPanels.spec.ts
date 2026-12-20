/**
 * A panel of a game's own, as the editor's are (editor-panels A): said once (`EditorPanelDef`), drawn by a component
 * given its handle, which says whether it can be seen, how big it is, what its icon has on it and what it is called,
 * and takes away what it started when it closes
 */
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

interface Handle {
	shown(): boolean
	size(): { width: number; height: number }
	setBadge(badge?: unknown): void
	setTitle(title?: string): void
	onShown(listener: (shown: boolean) => void): () => void
	onClose(listener: () => void): () => void
	readonly closed: boolean
}
declare const window: Window & {
	seen?: { shown: boolean[]; drawn: number; closed: number; handle?: Handle }
}

test('a panel of its own: its handle follows it as it opens, goes behind, floats and closes', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		const seen: NonNullable<typeof window.seen> = { shown: [], drawn: 0, closed: 0 }
		window.seen = seen
		const add = window.__v12.editor.dock!.add as unknown as (panel: object) => () => void
		add({
			id: 'test.waves',
			name: 'Waves',
			side: 'right',
			header: { mount: (element: HTMLElement) => void element.append(Object.assign(document.createElement('button'), { textContent: 'Refresh' })) },
			// a component, given the editor and its handle: what it draws is the game's
			component({ panel }: { panel: Handle }) {
				seen.handle = panel
				seen.drawn++
				panel.onShown((shown) => seen.shown.push(shown))
				panel.onClose(() => seen.closed++)
				panel.setBadge(3)
				const words = document.createElement('p')
				words.textContent = 'Wave 1 of 3'
				words.dataset.testWaves = ''
				return words
			}
		})
	})
	const shown = () => page.evaluate(() => window.seen!.handle!.shown())

	// closed: on its rail, nothing drawn, no handle
	await expect(rail(page, 'test.waves')).toBeVisible()
	expect(await page.evaluate(() => window.__v12.editor.dock!.panel('test.waves'))).toBeUndefined()

	await rail(page, 'test.waves').click()
	await expect(page.locator('[data-test-waves]')).toHaveText('Wave 1 of 3')
	await expect.poll(() => shown()).toBe(true)
	// (once it has slid in)
	await expect.poll(() => page.evaluate(() => window.seen!.handle!.size().width)).toBeGreaterThan(200)
	// the badge it set is on its icon; the button of its own in its title bar
	await expect(page.locator('[data-panel-badge="test.waves"]')).toHaveText('3')
	await expect(page.locator('[data-panel-header="test.waves"]').getByRole('button', { name: 'Refresh' })).toBeVisible()

	// another of its rail opened: a tab beside it, in front of it
	await rail(page, 'inspector').click()
	await expect.poll(() => stateOf(page, 'test.waves')).toBe('behind')
	await expect.poll(() => shown()).toBe(false)

	// floating on its own: seen again
	await page.evaluate(() => window.__v12.editor.dock!.float('test.waves'))
	await expect.poll(() => stateOf(page, 'test.waves')).toBe('floating')
	await expect.poll(() => shown()).toBe(true)

	// drawn once, however it moves: what it shows stays as it was
	expect(await page.evaluate(() => [window.seen!.drawn, window.seen!.closed])).toEqual([1, 0])
	// what it calls itself is on its tab and its icon
	await page.evaluate(() => window.seen!.handle!.setTitle('Waves (3)'))
	await expect(rail(page, 'test.waves')).toHaveAttribute('aria-label', 'Waves (3)')

	await page.evaluate(() => window.__v12.editor.dock!.close('test.waves'))
	await expect.poll(() => stateOf(page, 'test.waves')).toBe('closed')
	const closed = await page.evaluate(() => ({ ...window.seen!, handle: undefined }))
	expect(closed).toMatchObject({ drawn: 1, closed: 1 })
	expect(await page.evaluate(() => window.seen!.handle!.closed)).toBe(true)
	expect(await page.evaluate(() => window.seen!.shown)).toEqual([true, false, true, false])
	// closed, its icon is back to what it was said to be called, with no badge
	await expect(rail(page, 'test.waves')).toHaveAttribute('aria-label', 'Waves')
	await expect(page.locator('[data-panel-badge="test.waves"]')).toHaveCount(0)
})

test('the badge of a panel shut: worked out from the editor, the Problems’ count among them', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		const add = window.__v12.editor.dock!.add as unknown as (panel: object) => () => void
		add({ id: 'test.count', name: 'Count', side: 'left', badge: () => ({ value: 7, tone: 'danger' }), mount: () => {} })
	})
	await expect(page.locator('[data-panel-badge="test.count"]')).toHaveText('7')
	await expect(page.locator('[data-panel-badge="test.count"]')).toHaveClass(/bg-danger/)
})

test('a panel only while the map is played is not on its rail while it is edited', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		const add = window.__v12.editor.dock!.add as unknown as (panel: object) => () => void
		add({ id: 'test.live', name: 'Live', when: 'play', mount: () => {} })
		add({ id: 'test.edit', name: 'Edit', when: 'edit', mount: () => {} })
	})
	await expect(rail(page, 'test.edit')).toBeVisible()
	await expect(rail(page, 'test.live')).toHaveCount(0)
	await page.evaluate(() => window.__v12.editor.dock!.open('test.live'))
	expect(await stateOf(page, 'test.live')).toBe('closed')
})

test('editor.panels: added and opened in code, drawn by the dock, and taken away', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		const panels = (window.__v12?.editor as unknown as { panels: { add(panel: object): () => void; open(id: string): void } }).panels
		;(window as unknown as { takeAway: () => void }).takeAway = panels.add({
			id: 'test.code',
			name: 'From code',
			mount: (element: HTMLElement) => void (element.textContent = 'drawn')
		})
		panels.open('test.code')
	})
	await expect.poll(() => stateOf(page, 'test.code')).toBe('open')
	await expect(page.locator('[data-rail-panel="test.code"]')).toBeVisible()
	await page.evaluate(() => (window as unknown as { takeAway: () => void }).takeAway())
	await expect(page.locator('[data-rail-panel="test.code"]')).toHaveCount(0)
	expect(await stateOf(page, 'test.code')).toBe('closed')
})

test('every panel has a key of its own to say, a line of Window that says it, and is found as “Open …”', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		const panels = (window.__v12?.editor as unknown as { panels: { add(panel: object): () => void } }).panels
		panels.add({
			id: 'test.keyed',
			name: 'Keyed',
			icon: 'hierarchy',
			key: 'Shift+F7',
			mount: (element: HTMLElement) => void (element.textContent = 'keyed')
		})
	})
	// its key opens it, and closes it again, as its icon does
	await page.locator('canvas').first().hover()
	await page.keyboard.press('Shift+F7')
	await expect.poll(() => stateOf(page, 'test.keyed')).toBe('open')
	await expect(rail(page, 'test.keyed')).toHaveAttribute('data-tip-key', /F7/)
	await page.keyboard.press('Shift+F7')
	await expect.poll(() => stateOf(page, 'test.keyed')).toBe('closed')

	// Window: the line is the panel's action, with its key beside it
	await page.locator('[data-menu=window]').click()
	const line = page.getByRole('menuitem', { name: /^Keyed/ })
	await expect(line).toContainText('Keyed')
	await expect(line).toContainText('F7')
	await line.click()
	await expect.poll(() => stateOf(page, 'test.keyed')).toBe('open')

	// the palette: "Open Keyed", once, with the panel's icon (an editor's own panel's too)
	await page.keyboard.press('Control+KeyK')
	const palette = page.locator('[data-search-palette]')
	await palette.getByRole('combobox').fill('>open keyed')
	await expect(palette.locator('[data-part=item]', { hasText: 'Open or close Keyed' })).toHaveCount(0)
	await expect(palette.locator('[data-part=item]').first()).toContainText('Open Keyed')
	await expect(palette.locator('[data-part=item]').first().locator('svg')).toHaveCount(1)
	await page.keyboard.press('Escape')

	// put on another key by the one who uses the editor, as any action
	await page.evaluate(() =>
		(window.__v12?.editor as unknown as { keys: { bind(id: string, keys: string[]): void } }).keys.bind('toggle-test.keyed', ['Shift+F8'])
	)
	await page.locator('canvas').first().hover()
	await page.keyboard.press('Shift+F8')
	await expect.poll(() => stateOf(page, 'test.keyed')).toBe('closed')
})

test('a panel’s file of the game: a change until Ctrl+S saves it with the map, then in the game’s folder', async ({ page }) => {
	const { readFile, rm } = await import('node:fs/promises')
	const file = new URL('../src/games/melee/panel-test/waves.json', import.meta.url)
	await rm(file, { force: true })
	try {
		await openEditor(page)
		type Files = {
			write(path: string, data: unknown, options?: object): Promise<void>
			read(path: string): Promise<string | undefined>
			unsaved(): string[]
		}
		await page.evaluate(() => (window.__v12?.editor as unknown as { files: Files }).files.write('panel-test/waves.json', { waves: 3 }))
		// not saved: the dot by the map's name
		await expect(page.locator('[data-tip="Not saved"]')).toBeVisible()
		expect(await page.evaluate(() => (window.__v12?.editor as unknown as { files: Files }).files.unsaved())).toEqual(['panel-test/waves.json'])

		await page.locator('canvas').first().hover()
		await page.keyboard.press('Control+KeyS')
		await expect.poll(() => readFile(file, 'utf8').catch(() => '')).toBe('{\n\t"waves": 3\n}\n')
		await expect(page.locator('[data-tip="Not saved"]')).toHaveCount(0)
		// and read back from the project
		expect(await page.evaluate(() => (window.__v12?.editor as unknown as { files: Files }).files.read('panel-test/waves.json'))).toContain(
			'"waves": 3'
		)
		// out of the game's folder: refused
		expect(
			await page.evaluate(() =>
				(window.__v12?.editor as unknown as { files: Files }).files.write('../escape.json', {}).then(
					() => 'written',
					(error: Error) => error.message
				)
			)
		).toMatch(/not a file of the game/)
	} finally {
		await rm(new URL('../src/games/melee/panel-test', import.meta.url), { recursive: true, force: true })
	}
})

test('editor.bus: the editor says what changed (the tool, the map’s parts, a step undone, a panel opened), and a panel’s listeners go with it', async ({
	page
}) => {
	await openEditor(page)
	const heard = await page.evaluate(async () => {
		const editor = window.__v12?.editor as unknown as {
			bus: { on(name: string, listener: (data: unknown) => void): () => void }
			panels: { add(panel: object): () => void; open(id: string): void; close(id: string): void }
			setTool(tool: object): void
			edit(action: (editor: { info: { setData(key: string, value: unknown): void } }) => void): void
			undo(): void
		}
		const heard: string[] = []
		editor.bus.on('tool', (tool) => heard.push(`tool ${(tool as { kind: string }).kind}`))
		editor.bus.on('map.changed', (change) => {
			const { how, parts } = change as { how: string; parts: Set<string> }
			heard.push(`map ${how} ${[...parts].join(',')}`)
		})
		editor.bus.on('undo', (operation) => heard.push(`undo ${(operation as { name: string }).name}`))
		editor.bus.on('panel.opened', (event) => heard.push(`opened ${(event as { id: string }).id}`))
		editor.bus.on('panel.closed', (event) => heard.push(`closed ${(event as { id: string }).id}`))
		editor.panels.add({
			id: 'test.bus',
			name: 'Bus',
			mount: (_element: HTMLElement, _editor: unknown, panel: { on(name: string, listener: (data: unknown) => void): () => void }) => {
				// what the panel registers goes with it
				panel.on('tool', (tool) => heard.push(`panel saw ${(tool as { kind: string }).kind}`))
			}
		})
		editor.panels.open('test.bus')
		editor.setTool({ kind: 'brush', brush: 'paint' })
		editor.edit((map) => map.info.setData('towers', 3))
		editor.undo()
		editor.panels.close('test.bus')
		await new Promise((resolve) => setTimeout(resolve, 400))
		editor.setTool({ kind: 'select' })
		return heard
	})
	expect(heard).toEqual([
		'opened test.bus',
		'tool brush',
		'panel saw brush',
		'map done fields',
		'map undone fields',
		"undo Change the map's towers",
		'closed test.bus',
		'tool select'
	])
})

test('what a panel offers (provide, api, when) and a value two panels share, kept for the next time', async ({ page }) => {
	await openEditor(page)
	const result = await page.evaluate(async () => {
		type Panel = { provide(api: object): void; api: unknown; on(name: string, listener: (data: unknown) => void): () => void }
		type Shared = { (): unknown; get(): unknown; set(value: unknown): void; subscribe(listener: (value: unknown) => void): () => void }
		const editor = window.__v12?.editor as unknown as {
			panels: {
				add(panel: object): () => void
				open(id: string): void
				close(id: string): void
				api(id: string): unknown
				when(id: string, options?: { open?: boolean }): Promise<{ id: string; api: unknown }>
			}
			shared(key: string, initial: unknown, options?: { keep?: boolean }): Shared
		}
		const heard: string[] = []
		// the waves panel offers pick; the preview panel follows the picked wave, shared
		const wave = editor.shared('test.wave', 0, { keep: true })
		editor.panels.add({
			id: 'test.waves',
			name: 'Waves',
			mount: (element: HTMLElement, _editor: unknown, panel: Panel) => {
				element.textContent = 'waves'
				panel.provide({ pick: (n: number) => wave.set(n) })
			}
		})
		editor.panels.add({
			id: 'test.preview',
			name: 'Preview',
			mount: (element: HTMLElement, _editor: unknown, panel: Panel) => {
				const show = (value: unknown) => (element.textContent = `wave ${value}`)
				show(wave.get())
				panel.on('panel.closed', () => {})
				const stop = wave.subscribe(show)
				return stop
			}
		})
		// waits for the waves panel, opening it
		const waves = await editor.panels.when('test.waves', { open: true })
		heard.push(`when ${waves.id} ${typeof (waves.api as { pick: unknown }).pick}`)
		editor.panels.open('test.preview')
		await editor.panels.when('test.preview')
		;(editor.panels.api('test.waves') as { pick(n: number): void }).pick(7)
		heard.push(
			`preview says ${document.querySelector('[data-panel-id="test.preview"]')?.textContent ?? document.body.textContent?.match(/wave \d+/)?.[0]}`
		)
		editor.panels.close('test.waves')
		heard.push(`api after close ${editor.panels.api('test.waves')}`)
		await new Promise((resolve) => setTimeout(resolve, 400))
		// kept under the app's prefix (its runtime's `KeptStorage`), per game
		const game = (window.__v12?.editor as unknown as { game: string }).game
		const keptKey = Object.keys(localStorage).find((key) => key.endsWith(`:editor-shared:${game}`))
		heard.push(`kept ${keptKey ? localStorage.getItem(keptKey) : null}`)
		return heard
	})
	expect(result[0]).toBe('when test.waves function')
	expect(result[1]).toMatch(/preview says .*wave 7/)
	expect(result[2]).toBe('api after close undefined')
	expect(result[3]).toMatch(/"test\.wave":7/)
})

test('a panel’s search field: / and Ctrl+F put the keyboard in it while the panel has it, words filter the list, Escape clears', async ({ page }) => {
	await openEditor(page)
	await rail(page, 'hierarchy').click()
	const field = page.locator('[data-outliner-search]')
	await expect(field).toBeVisible()
	// the keyboard in the panel, not in a field: / is the search's
	await page.locator('[data-panel-root="hierarchy"]').focus()
	await page.keyboard.press('/')
	await expect(field).toBeFocused()
	await expect(field).toHaveValue('')
	await page.keyboard.type('zzzz-nothing')
	await expect(page.locator('[data-search-clear]').first()).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(field).toHaveValue('')
	await expect(field).toBeFocused()
	// Escape again: the keyboard back to the panel; Ctrl+F from there: in the field again
	await page.keyboard.press('Escape')
	await expect(field).not.toBeFocused()
	await page.keyboard.press('ControlOrMeta+f')
	await expect(field).toBeFocused()
})

test('a panel’s content in the search of everything: found by its prefix with the panel’s name beside it, picked, the panel opens and is told', async ({
	page
}) => {
	await openEditor(page)
	await page.evaluate(() => {
		const editor = window.__v12?.editor as unknown as { panels: { add(panel: object): () => void } }
		;(window as unknown as { revealed: string[] }).revealed = []
		editor.panels.add({
			id: 'test.waves',
			name: 'Waves',
			prefix: 'w',
			mount: (element: HTMLElement, _editor: unknown, panel: { onReveal(listener: (id: string) => void): () => void }) => {
				element.textContent = 'the waves'
				panel.onReveal((id) => (window as unknown as { revealed: string[] }).revealed.push(id))
			},
			search: () => [
				{ id: 'wave:1', label: 'The first wave', words: 'footmen' },
				{ id: 'wave:7', label: 'The boss wave', words: 'dragon' }
			]
		})
	})
	expect(await stateOf(page, 'test.waves')).toBe('closed')
	await page.keyboard.press('ControlOrMeta+k')
	const palette = page.locator('[data-search-palette]')
	await expect(palette).toBeVisible()
	await palette.locator('input').fill('w dragon')
	const item = palette.locator('[data-scope=combobox][data-part=item]').filter({ hasText: 'The boss wave' })
	await expect(item).toHaveCount(1)
	await expect(item.locator('[data-entry-kind]')).toHaveText('Waves')
	await item.click()
	await expect.poll(() => stateOf(page, 'test.waves')).toBe('open')
	await expect.poll(() => page.evaluate(() => (window as unknown as { revealed: string[] }).revealed)).toEqual(['wave:7'])
	// the panel's folds of the editor's own: found as they were (Look's Sky and mist is Look's content)
	await page.keyboard.press('ControlOrMeta+k')
	await palette.locator('input').fill('fog')
	await expect(palette.locator('[data-scope=combobox][data-part=item]').filter({ hasText: 'Sky and mist' }).locator('[data-entry-kind]')).toHaveText(
		'Look'
	)
	await page.keyboard.press('Escape')
})
