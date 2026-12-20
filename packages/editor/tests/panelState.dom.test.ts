/**
 * A panel's own state (editor-panels E2): kept in this browser per game and per panel, written a moment after it
 * changes, there again when the panel opens next
 */
import { pageRuntime } from '@v12-engine/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EditorClient } from '#editor/editor/EditorClient'
import { EditorBus } from '#editor/editor/bus'
import { EditorPanels, PanelHandle } from '#editor/editor/panels'
import { pageStorage } from '@v12-engine/client'

const bus = new EditorBus()
const editor = {
	game: 'td',
	runtime: pageRuntime,
	changes: { mark: () => {} },
	bus,
	panels: new EditorPanels([], () => {}, bus)
} as unknown as EditorClient
const dock = { focus: () => {}, close: () => {}, retitle: () => {} }
const open = (id: string) => new PanelHandle({ id }, editor, dock)

afterEach(() => vi.useRealTimers())

describe('panel.state', () => {
	it('is what it was set to, written a moment after, and there again in the panel opened next', () => {
		vi.useFakeTimers()
		const panel = open('td.waves')
		const picked = panel.state('picked', 0)
		expect(picked()).toBe(0)
		picked.set(3)
		picked.set((was) => was + 1)
		expect(picked.get()).toBe(4)
		expect(pageStorage.read('editor-panel:td:td.waves')).toBeNull()
		vi.advanceTimersByTime(400)
		expect(JSON.parse(pageStorage.read('editor-panel:td:td.waves')!)).toEqual({ picked: 4 })

		// closed with a change waiting: written as it closes
		panel.state('tab', 'units').set('towers')
		panel.dispose()
		expect(JSON.parse(pageStorage.read('editor-panel:td:td.waves')!)).toEqual({ picked: 4, tab: 'towers' })

		const again = open('td.waves')
		expect(again.state('picked', 0)()).toBe(4)
		// another panel's are its own
		expect(open('td.preview').state('picked', 0)()).toBe(0)
	})
})
