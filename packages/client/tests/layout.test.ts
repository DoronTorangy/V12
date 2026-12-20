/**
 * The HUD's layout: sections moved, scaled, folded and locked, within what the game allows, kept between games, and
 * snapped to the screen's edges and each other while they are dragged
 */
import { describe, expect, it } from 'vitest'
import { HudLayout, snap } from '#client/client/layout'

/** A stand-in for the browser's storage */
function storage() {
	const kept = new Map<string, string>()
	globalThis.localStorage = {
		getItem: (key: string) => kept.get(key) ?? null,
		setItem: (key: string, value: string) => void kept.set(key, value),
		removeItem: (key: string) => void kept.delete(key),
		clear: () => kept.clear(),
		key: () => null,
		length: 0
	} as Storage
	return kept
}

describe('the layout of the HUD', () => {
	it('snaps a box being dragged to the edges of the screen and to the other boxes, and leaves it alone elsewhere', () => {
		const view = { width: 1000, height: 800 }
		const box = { left: 100, top: 100, right: 200, bottom: 150 }
		// near the left edge: kept 10 in
		expect(snap(box, -84, 0, [], view)).toEqual({ dx: -90, dy: 0 })
		// nothing near: as dragged
		expect(snap(box, 300, 200, [], view)).toEqual({ dx: 300, dy: 200 })
		// its right edge to another's left edge, or next to it with a little gap
		const other = { left: 400, top: 300, right: 500, bottom: 400 }
		expect(snap(box, 199, 200, [other], view)).toEqual({ dx: 200, dy: 200 })
		expect(snap(box, 193, 200, [other], view)).toEqual({ dx: 195, dy: 200 })
		// its bottom to the bottom of the screen
		expect(snap(box, 0, 645, [], view)).toEqual({ dx: 0, dy: 640 })
	})

	it('moves, scales, folds and locks a section, kept for the next game of the same kind', () => {
		const kept = storage()
		const layout = new HudLayout('hud-layout:test')
		const changed: (string | undefined)[] = []
		layout.onChange((id) => changed.push(id))
		layout.moveBy('minimap', 40, -20)
		layout.set('card', { scale: 5 })
		layout.collapse('chat')
		expect(layout.get('minimap')).toMatchObject({ dx: 40, dy: -20, scale: 1, collapsed: false })
		// within what a section can be scaled to
		expect(layout.get('card').scale).toBe(2)
		expect(layout.get('chat').collapsed).toBe(true)
		expect(changed).toEqual(['minimap', 'card', 'chat'])

		layout.lock('minimap')
		layout.moveBy('minimap', 100, 100)
		expect(layout.get('minimap').dx).toBe(40)

		// the next game of the same kind
		expect(JSON.parse(kept.get('hud-layout:test')!).minimap.dx).toBe(40)
		const next = new HudLayout('hud-layout:test')
		expect(next.get('minimap')).toMatchObject({ dx: 40, locked: true })
		next.reset('minimap')
		expect(next.get('minimap').dx).toBe(0)
		next.reset()
		expect(next.all()).toEqual({})
	})

	it('keeps a drag for the next game only once it is let go of', () => {
		const kept = storage()
		const layout = new HudLayout('hud-layout:drag')
		layout.set('minimap', { dx: 10 }, { keep: false })
		expect(kept.has('hud-layout:drag')).toBe(false)
		layout.keep()
		expect(JSON.parse(kept.get('hud-layout:drag')!).minimap.dx).toBe(10)
	})

	it('is the game’s to set: what may move, and where it starts, by id or in code', () => {
		storage()
		const byId = new HudLayout(undefined, { minimap: { movable: false, dx: 5 }, card: { scalable: false, collapsible: false } })
		expect(byId.get('minimap').dx).toBe(5)
		byId.moveBy('minimap', 50, 0)
		expect(byId.get('minimap').dx).toBe(5)
		byId.set('card', { scale: 1.5, collapsed: true })
		expect(byId.get('card')).toMatchObject({ scale: 1, collapsed: false })

		// everything locked where it starts, worked out in code
		const inCode = new HudLayout(undefined, (id) => (id === 'debug' ? undefined : { locked: true }))
		expect(inCode.get('chat').locked).toBe(true)
		expect(inCode.get('debug').locked).toBe(false)
	})

	it('has a layout mode, and gives its whole layout as data and takes one', () => {
		storage()
		const layout = new HudLayout(undefined)
		const heard: (string | undefined)[] = []
		layout.onChange((id) => heard.push(id))
		// what is told of a change reads it as it is
		layout.onChange(() => heard.push(String(layout.editing())))
		layout.edit(true)
		expect(layout.editing()).toBe(true)
		expect(heard).toEqual([undefined, 'true'])
		layout.edit()
		expect(layout.editing()).toBe(false)

		layout.fromJSON({ minimap: { dx: 12, collapsed: true } })
		expect(layout.get('minimap')).toMatchObject({ dx: 12, dy: 0, collapsed: true })
		expect(layout.toJSON().minimap.dx).toBe(12)
	})
})
