/**
 * Several maps open, pinned as tabs (RV104): each kept with its history, its file and its save state while another is
 * open, and taken up again as it was. Over a stand-in of the editor that opens maps as `EditorMapFiles` does: telling
 * the tabs first that the open one is left
 */
import { describe, expect, it } from 'vitest'
import { createMap, type GameMap } from '@v12-engine/engine'
import { EditorMapTabs, type TabsHost } from '#editor/editor/parts/tabs'

function editor() {
	const opened: string[] = []
	let position = 0
	const host = {
		map: createMap({ width: 8, depth: 8 }),
		mapId: 'a',
		file: undefined as string | undefined,
		pack: {},
		doc: { history: { position: 0 } },
		prefabEditing: undefined,
		playing: () => false,
		changes: { mark: () => {} },
		say: () => {},
		mapFiles: {
			dirty: false,
			mark: () => ({ savedAt: 0, seen: position, unrecorded: false, fresh: 'f' }),
			restore: (mark: { seen: number }) => void opened.push(`restored at ${mark.seen}`),
			open(map: GameMap, id: string | undefined, _file?: string, _pack?: unknown, history?: { position: number }) {
				tabs.leaving()
				host.map = map
				host.mapId = id as string
				host.doc = { history: history ?? { position: 0 } }
				opened.push(`${map.name}${history ? ' with its history' : ''}`)
				return true
			}
		}
	}
	const tabs = new EditorMapTabs(host as unknown as TabsHost)
	return { host, tabs, opened, step: () => (host.doc.history.position = ++position) }
}

describe('maps pinned as tabs', () => {
	it('keep the map left with its history and its changes, and open it again as it was', () => {
		const { host, tabs, opened, step } = editor()
		host.map.name = 'North'
		tabs.pin()
		tabs.pin()
		expect(tabs.list).toEqual([{ name: 'North', open: true, unsaved: false }])
		expect(tabs.keepsOpen).toBe(true)
		// a step on it, then another map opened in its place: kept, changes and all
		step()
		const south = createMap({ width: 8, depth: 8 })
		south.name = 'South'
		host.mapFiles.open(south, 'b')
		expect(tabs.keepsOpen).toBe(false)
		expect(tabs.list).toEqual([{ name: 'North', open: false, unsaved: true }])
		tabs.pin()
		// back to the first, with the history it had
		expect(tabs.switchTo(0).ok).toBe(true)
		expect(host.map.name).toBe('North')
		expect(host.doc.history.position).toBe(1)
		expect(opened).toEqual(['South', 'North with its history', 'restored at 1'])
		// and to the second as it was left
		expect(tabs.switchTo(1).ok).toBe(true)
		expect(host.map.name).toBe('South')
		// the open one let go of: it stays open
		tabs.unpin(1)
		expect(host.map.name).toBe('South')
		expect(tabs.list.map((tab) => tab.name)).toEqual(['North'])
	})

	it('open none while a game is played on the map, or a prefab is on its stage', () => {
		const { host, tabs } = editor()
		tabs.pin()
		host.mapFiles.open(createMap({ width: 8, depth: 8 }), 'b')
		host.playing = () => true
		expect(tabs.switchTo(0)).toMatchObject({ ok: false, why: /Stop the game/ })
		host.playing = () => false
		;(host as { prefabEditing: unknown }).prefabEditing = { name: 'camp' }
		expect(tabs.switchTo(0)).toMatchObject({ ok: false, why: /prefab/ })
		expect(tabs.switchTo(5).ok).toBe(false)
	})
})
