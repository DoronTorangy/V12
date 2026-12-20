/**
 * The brush's Clear scenery and grass box: on the Brush panel and the bar over the scene for the brushes that draw on
 * the ground, unticked at first, its tick the editor's setting (kept between sessions), not the brush's or the map's
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { KeptStorage } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import { EditorChanges } from '#editor/editor/changes'
import { brushClears, MapEditor } from '#editor/editor/MapEditor'
import type { PanelClient } from '#editor/editor/panels'
import { DEFAULT_PREFS, type EditorPrefs, keepPrefs, readPrefs } from '#editor/editor/prefs'
import type { EditorTool } from '#editor/editor/tools/types'
import { BrushPanel } from '#editor/ui/BrushPanel.tsx'
import { editedGame } from './game'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
	localStorage.clear()
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
const storage = new KeptStorage('brush-clears')

/** The Brush panel over an editor whose settings are kept in this browser, as the editor's are */
function panel(picked: EditorTool) {
	const doc = new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(editedGame()))
	const changes = new EditorChanges()
	const tool = { picked, brush: { radius: 3, strength: 4, tile: 1, scatter: '', looks: [], variance: 0 } }
	const client = {
		changes,
		doc,
		tool,
		prefs: readPrefs(storage),
		get map() {
			return doc.map
		},
		tiles: [],
		keys: { key: () => '' },
		setPrefs(change: Partial<EditorPrefs>) {
			client.prefs = { ...client.prefs, ...change }
			keepPrefs(client.prefs, storage)
			changes.mark('prefs')
		}
	}
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <BrushPanel client={client as unknown as PanelClient} />, {}))
	const box = () => host.querySelector<HTMLElement>('[data-brush-clears]')
	const ticked = () => !!box()?.querySelector('[data-state="checked"], [aria-checked="true"], :checked')
	return { client, host, box, ticked, changes, tool }
}

describe('the Clear scenery and grass box', () => {
	it('is on the Brush panel of the brushes that draw on the ground, unticked at first; ticked, the editor’s settings keep it', async () => {
		const { box, ticked, client } = panel({ kind: 'brush', brush: 'paint' })
		expect(box()).not.toBeNull()
		expect(box()!.textContent).toContain('Clear scenery and grass')
		expect(box()!.getAttribute('data-tip')).toContain('trees and doodads')
		expect(ticked()).toBe(false)
		expect(client.prefs.clearUnderBrush).toBe(false)
		box()!.querySelector<HTMLElement>('[role="checkbox"], input[type="checkbox"], button')!.click()
		await settle()
		expect(client.prefs.clearUnderBrush).toBe(true)
		expect(ticked()).toBe(true)
		// kept in this browser: the editor opened again has it ticked
		expect(readPrefs(storage).clearUnderBrush).toBe(true)
		expect({ ...DEFAULT_PREFS, ...readPrefs(storage) }.clearUnderBrush).toBe(true)
	})

	it('is not there for the brushes that do not draw under a footprint: erase, fill, flood (and scatter, `brushClears`)', async () => {
		expect(brushClears('scatter')).toBe(false)
		for (const brush of ['erase', 'fill', 'flood'] as const) {
			const { box } = panel({ kind: 'brush', brush })
			expect(box(), brush).toBeNull()
			document.body.replaceChildren()
		}
		for (const brush of ['raise', 'smooth', 'cliffUp', 'deepWater', 'cells', 'pathing'] as const) {
			const { box } = panel({ kind: 'brush', brush })
			expect(box(), brush).not.toBeNull()
			document.body.replaceChildren()
		}
	})
})
