/**
 * What the editor keeps in this browser is its app's (C8, D12): its settings, its keys, the Content's favourites, a
 * panel's state and its shared values, each under its runtime's storage prefix, so that two apps of one origin (two
 * games, each with an editor) keep their own; where it once kept them page-wide
 */
import { afterEach, describe, expect, it } from 'vitest'
import { KeptStorage } from '@v12-engine/client'
import { DEFAULT_PREFS, keepPrefs, readPrefs } from '#editor/editor/prefs'
import { keepContentPrefs, readContentPrefs } from '#editor/editor/content'
import { KeptValues } from '#editor/editor/kept'
import { SharedValues } from '#editor/editor/shared'

afterEach(() => localStorage.clear())

const mine = new KeptStorage('my-game')
const theirs = new KeptStorage('their-game')

describe('what the editor keeps', () => {
	it('is kept under its app’s prefix: its settings and the Content’s', () => {
		keepPrefs({ ...DEFAULT_PREFS, historySteps: 25 }, mine)
		expect(readPrefs(mine).historySteps).toBe(25)
		expect(readPrefs(theirs).historySteps).toBe(DEFAULT_PREFS.historySteps)
		expect(localStorage.getItem('my-game:editor-prefs')).toContain('"historySteps":25')
		keepContentPrefs('td', { favourites: ['a'], recent: [], size: 84, view: 'list' }, theirs)
		expect(readContentPrefs('td', theirs).view).toBe('list')
		expect(readContentPrefs('td', mine).view).toBe('grid')
	})

	it('is one set of values for a name in an app, and another in another app', () => {
		expect(KeptValues.of('editor-panel:td:waves', mine)).toBe(KeptValues.of('editor-panel:td:waves', mine))
		expect(KeptValues.of('editor-panel:td:waves', mine)).not.toBe(KeptValues.of('editor-panel:td:waves', theirs))
		const a = new SharedValues(
			() => 'td',
			() => mine
		).shared('td.wave', 1, { keep: true })
		a.set(5)
		KeptValues.of('editor-shared:td', mine).flush()
		expect(
			new SharedValues(
				() => 'td',
				() => theirs
			).shared('td.wave', 1, { keep: true })()
		).toBe(1)
		expect(localStorage.getItem('my-game:editor-shared:td')).toContain('5')
	})
})
