import { createRoot, createEffect } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'
import { EditorClient } from '#editor/editor/EditorClient'
import { type EditorShell, FoldAnchors, headlessShell, ShellState } from '#editor/editor/shell'

describe('ShellState', () => {
	it('opens one dialog at a time, with what it is for', () => {
		const state = new ShellState()
		expect(state.dialog).toBeUndefined()
		state.open('settings')
		expect(state.dialog).toBe('settings')
		state.open('prefab-name', { purpose: 'duplicate', name: 'camp' })
		expect(state.dialog).toBe('prefab-name')
		expect(state.prefabNaming).toEqual({ purpose: 'duplicate', name: 'camp' })
		state.close()
		expect(state.dialog).toBeUndefined()
		// what it was opened with stays while the dialog lingers shut
		expect(state.prefabNaming?.name).toBe('camp')
	})

	it('is followed by what reads it', () => {
		const state = new ShellState()
		const seen: string[] = []
		const dispose = createRoot((off) => {
			createEffect(() => seen.push(`${state.dialog ?? '-'} ${state.paletteOpen} ${state.shortcutsShown} ${state.tourShown} ${state.tuningOpen}`))
			return off
		})
		state.open('open')
		state.paletteOpen = true
		state.shortcutsShown = true
		state.tourShown = true
		state.tuningOpen = true
		state.close()
		dispose()
		expect(seen[0]).toBe('- false false false false')
		expect(seen.at(-1)).toBe('- true true true true')
		expect(seen).toContain('open false false false false')
	})
})

describe('headlessShell', () => {
	it('opens its dialogs in the state, asks nobody and plays nothing', async () => {
		const state = new ShellState()
		const shell = headlessShell(state)
		shell.openDialog('replace', { ref: { type: 'footman' }, where: 'selection' })
		expect(state.dialog).toBe('replace')
		expect(state.replacing).toEqual({ ref: { type: 'footman' }, where: 'selection' })
		expect(await shell.confirmDiscard()).toBe(true)
		expect(await shell.resolveConflict('map.json')).toBeUndefined()
		expect(shell.playHere).toBeUndefined()
		expect(shell.stop).toBeUndefined()
		expect(shell.leave).toBeUndefined()
	})
})

describe('toggleFullScreen', () => {
	/** As much of an editor as filling the screen asks of it: the page's shell, and the status line */
	const editor = (element?: () => HTMLElement | undefined) => {
		const said: string[] = []
		const shell = { ...headlessShell(new ShellState()), ...(element && { element }) } satisfies EditorShell
		return { editor: { shell, say: (text: string) => said.push(text) }, said }
	}
	const fill = (on: { shell: EditorShell; say: (text: string) => void }) =>
		EditorClient.prototype.toggleFullScreen.call(on as unknown as EditorClient)

	it('fills the screen with the element the page says the editor is in, the whole page where it says none', async () => {
		const page = document.createElement('main')
		const asked: string[] = []
		page.requestFullscreen = vi.fn(async () => void asked.push('page'))
		document.documentElement.requestFullscreen = vi.fn(async () => void asked.push('document'))
		fill(editor(() => page).editor)
		fill(editor().editor)
		await Promise.resolve()
		expect(asked).toEqual(['page', 'document'])
	})

	it('says why when the browser will not', async () => {
		const page = document.createElement('main')
		page.requestFullscreen = vi.fn(async () => {
			throw new Error('not now')
		})
		const { editor: on, said } = editor(() => page)
		fill(on)
		await vi.waitFor(() => expect(said).toEqual(['The browser would not fill the screen: not now']))
	})
})

describe('FoldAnchors', () => {
	const fold = () => {
		const element = document.createElement('div')
		element.scrollIntoView = vi.fn()
		const opened = vi.fn()
		return { element, opened, anchor: { element, open: opened } }
	}

	it('shows a fold that is drawn: opened, scrolled to and marked for a moment', () => {
		vi.useFakeTimers()
		const anchors = new FoldAnchors()
		const one = fold()
		anchors.add('Glow', one.anchor)
		anchors.reveal('Glow')
		expect(one.opened).toHaveBeenCalledOnce()
		expect(one.element.scrollIntoView).toHaveBeenCalledOnce()
		expect(one.element.dataset.found).toBe('')
		vi.advanceTimersByTime(1500)
		expect(one.element.dataset.found).toBeUndefined()
		vi.useRealTimers()
	})

	it('waits for a fold whose panel is not drawn yet, and gives up after a while', () => {
		vi.useFakeTimers()
		const anchors = new FoldAnchors()
		anchors.reveal('Glow')
		const late = fold()
		anchors.add('Glow', late.anchor)
		expect(late.opened).toHaveBeenCalledOnce()
		anchors.reveal('Mist')
		vi.advanceTimersByTime(FoldAnchors.WAIT + 1)
		const after = fold()
		anchors.add('Mist', after.anchor)
		expect(after.opened).not.toHaveBeenCalled()
		vi.useRealTimers()
	})

	it('forgets a fold that is gone', () => {
		const anchors = new FoldAnchors()
		const gone = fold()
		anchors.add('Glow', gone.anchor)()
		anchors.reveal('Glow')
		expect(gone.opened).not.toHaveBeenCalled()
		anchors.forget()
	})
})
