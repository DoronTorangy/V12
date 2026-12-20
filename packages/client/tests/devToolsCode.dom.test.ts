/**
 * The console's places in a stack open the project's code only where the app's runtime says how (`openCode`: the map
 * editor sets it where its dev server's plugin is there; `RuntimeOptions.openCode`): without it a place is words, not
 * a link, and the client asks no dev server for anything
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createLogRing } from '@v12-engine/engine'
import { testHudClient } from '#client/api/testing'
import { ClientRuntime } from '#client/client/runtime'
import { ConsoleWindow } from '#client/ui/debug/DevTools.tsx'
import { render } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

/** A console over a log that has an error with a place of the project's code in its stack */
function consoleWithError(runtime = new ClientRuntime()): HTMLElement {
	const logs = createLogRing()
	const error = { message: 'it broke', stack: 'Error: it broke\n    at tick (http://localhost:5173/src/game/rules.ts:42:7)' }
	logs.sink({ time: 0, level: 'error', category: 'game', message: 'the rules threw', fields: { error } })
	const page = document.createElement('div')
	document.body.append(page)
	undo.push(render(page, ConsoleWindow, { client: testHudClient({ logs, runtime }), onClose: () => {} }))
	page.querySelector<HTMLElement>('[data-log-line="error"]')?.click()
	return page
}

describe('the console’s way to the code', () => {
	it('shows a place of a stack as words where nothing opens code', () => {
		const page = consoleWithError()
		expect(page.querySelector('[data-log-picked]')).not.toBeNull()
		expect(page.querySelector('[data-log-picked] button[data-tip="Open it in the code editor"]')).toBeNull()
		expect(page.querySelector('[data-log-picked]')?.textContent).toContain('rules.ts:42')
	})

	it('makes it a link that opens the file at its line once the hook is set', () => {
		const opened: [string, number | undefined][] = []
		const runtime = new ClientRuntime()
		const page = consoleWithError(runtime)
		// set after it is drawn, as the editor does once its dev server answers: the console follows
		runtime.openCode = (file, line) => void opened.push([file, line])
		const link = page.querySelector<HTMLButtonElement>('[data-log-picked] button[data-tip="Open it in the code editor"]')
		expect(link).not.toBeNull()
		link!.click()
		expect(opened).toEqual([['src/game/rules.ts', 42]])
	})
})
