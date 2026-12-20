/**
 * The tile painter's Recent row (AU2): the tiles painted with last, the latest first, as swatches; one clicked picks it
 * to paint with, and the row follows as another is painted with
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createOverlays, OverlayPlaceContext, render } from '@v12-engine/client/kit'
import type { KeptStorage } from '@v12-engine/client'
import { createMap } from '@v12-engine/engine'
import { EditorChanges } from '#editor/editor/changes'
import { EditorRecentTiles } from '#editor/editor/parts/recent'
import type { PanelClient } from '#editor/editor/panels'
import { Swatches } from '#editor/ui/TerrainPanel.tsx'

afterEach(() => document.body.replaceChildren())

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function storage(): KeptStorage {
	const kept = new Map<string, string>()
	return {
		read: (name: string) => kept.get(name) ?? null,
		keep: (name: string, value: string | null) => (value === null ? kept.delete(name) : kept.set(name, value))
	} as unknown as KeptStorage
}

describe('the Recent row of tiles', () => {
	it('shows the tiles painted with last, the latest first, and picks one to paint with', async () => {
		const map = createMap({ width: 8, depth: 8, tileset: ['grass', 'dirt', 'sand'] })
		const changes = new EditorChanges()
		const picked: unknown[] = []
		const client = {
			game: 'recent-row',
			map,
			runtime: { storage: storage() },
			changes,
			project: { has: () => false },
			tool: { picked: { kind: 'select' }, brush: { tile: 1 } },
			tiles: ['grass', 'dirt', 'sand'].map((id, i) => ({ index: i + 1, id, name: id, color: [0.5, 0.5, 0.5] })),
			setTool: (tool: unknown) => picked.push(tool)
		} as unknown as PanelClient & { recentTiles: EditorRecentTiles }
		;(client as { recentTiles: EditorRecentTiles }).recentTiles = new EditorRecentTiles(client as never)
		const host = document.createElement('div')
		document.body.append(host)
		const stop = render(
			host,
			() => (
				<OverlayPlaceContext.Provider value={{ overlays: createOverlays() }}>
					<Swatches client={client} recent />
				</OverlayPlaceContext.Provider>
			),
			{}
		)
		const names = () => [...host.querySelectorAll('[data-recent-tiles] button')].map((button) => button.getAttribute('aria-label'))
		expect(names()).toEqual([])
		client.recentTiles.used(3)
		client.recentTiles.used(2)
		await settle()
		expect(names()).toEqual(['dirt', 'sand'])
		;(host.querySelector('[aria-label=sand]') as HTMLButtonElement).click()
		expect(client.tool.brush.tile).toBe(3)
		expect(picked).toEqual([{ kind: 'brush', brush: 'paint' }])
		stop()
	})
})
