/**
 * The tiles painted with last (AU2), the tile painter's quick pick: each stroke of paint or fill puts its tile first,
 * once, at most eight, by game and by the tile's id, kept across sessions (in the editor's app's storage); a map gives
 * those it has, by its own order of paint; Natural is none; the list is forgotten
 */
import { createMap } from '@v12-engine/engine'
import type { KeptStorage } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import { EditorRecentTiles, RECENT_TILES, type RecentTilesHost } from '#editor/editor/parts/recent'
import { StrokeTool } from '#editor/editor/tools/brush'
import type { ToolHost } from '#editor/editor/tools/types'

/** A browser's storage of its own, kept in a map */
function storage(): KeptStorage {
	const kept = new Map<string, string>()
	return {
		read: (name: string) => kept.get(name) ?? null,
		keep: (name: string, value: string | null) => (value === null ? kept.delete(name) : kept.set(name, value))
	} as unknown as KeptStorage
}

const TILES = ['grass', 'dirt', 'sand', 'rock', 'snow', 'mud', 'moss', 'ash', 'ice', 'lava']

function host(options: { storage?: KeptStorage; game?: string; tileset?: string[] } = {}) {
	let marks = 0
	const made = {
		game: options.game ?? 'tiles-test',
		map: createMap({ width: 8, depth: 8, tileset: options.tileset ?? TILES }),
		runtime: { storage: options.storage ?? storage() },
		changes: { mark: () => void marks++ }
	}
	return { host: made, recent: new EditorRecentTiles(made as unknown as RecentTilesHost), marks: () => marks }
}

describe('the tiles painted with last', () => {
	it('put the one painted with first, once, at most eight, and say so as they change', () => {
		const { recent, marks } = host()
		recent.used(2)
		recent.used(3)
		recent.used(2)
		expect(recent.ids()).toEqual(['dirt', 'sand'])
		expect(recent.list()).toEqual([2, 3])
		// the same again: nothing to say
		const said = marks()
		recent.used(2)
		expect(marks()).toBe(said)
		for (let tile = 1; tile <= 10; tile++) recent.used(tile)
		expect(recent.list()).toHaveLength(RECENT_TILES)
		expect(recent.list()[0]).toBe(10)
		// Natural, and a tile the map has not, are none
		recent.used(0)
		recent.used(40)
		expect(recent.list()[0]).toBe(10)
	})

	it('are kept by game and by the tile, across sessions: a map gives those it has, in its own order of paint', () => {
		const kept = storage()
		const first = host({ storage: kept })
		first.recent.used(TILES.indexOf('rock') + 1)
		first.recent.used(TILES.indexOf('sand') + 1)
		// another session, a map of the game with its tiles in another order, and without rock
		const later = host({ storage: kept, tileset: ['sand', 'grass'] })
		expect(later.recent.list()).toEqual([1])
		expect(later.recent.ids()).toEqual(['sand', 'rock'])
		// another game: its own
		expect(host({ storage: kept, game: 'other' }).recent.list()).toEqual([])
		later.recent.clear()
		expect(host({ storage: kept }).recent.ids()).toEqual([])
	})

	it('are noted by a stroke of paint or fill, not by another brush nor by the eyedropper', () => {
		const { recent, host: editor } = host()
		const tool = { picked: { kind: 'brush', brush: 'paint' }, brush: { tile: 4, radius: 1, strength: 1, looks: [], variance: 0 } }
		const stroke = new StrokeTool({
			doc: { brushes: { beginStroke: () => {}, endStroke: () => {} }, map: editor.map },
			tool,
			recentTiles: recent,
			changed: () => {},
			changes: { mark: () => {} },
			say: () => {}
		} as unknown as ToolHost)
		stroke.pointerDown({ x: 0, y: 0, ground: { x: 1, z: 1 }, shift: false })
		stroke.pointerUp()
		tool.brush.tile = 5
		tool.picked = { kind: 'brush', brush: 'fill' }
		stroke.pointerDown({ x: 0, y: 0, ground: { x: 1, z: 1 }, shift: false })
		stroke.pointerUp()
		tool.brush.tile = 6
		tool.picked = { kind: 'brush', brush: 'raise' }
		stroke.pointerDown({ x: 0, y: 0, ground: { x: 1, z: 1 }, shift: false })
		stroke.pointerUp()
		expect(recent.list()).toEqual([5, 4])
	})
})
