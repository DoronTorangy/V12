/**
 * The lite twin of `outlines.test.ts`: the lines around units and buildings on the renderer of our own
 * (`lite/units/outlines.ts`, `UnitOutlines`), its styles the test renderer's (`renderer.outlines`), drawn on a unit by
 * the units' view (`UnitsView.outline`, here what it was told). A line put on by a handle and taken off; a style for
 * every way asked, kept once made, the latest ask on a thing showing; the pointer's one line, moved and taken off;
 * what is selected outlined as the view says, each frame; an entity gone forgotten, and the styles given back with
 * the renderer; a glow a style of its own that glows (the renderer's `OutlineLook.glow`); a doodad and an item outlined
 * by the views that draw them (the scenery lifting the doodad onto a copy of its own, the items' chest or model marked).
 */
import type { Outline } from '@v12-engine/render'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { EntityView } from '#client/client/GameState'
import { UnitOutlines } from '#client/lite/units/outlines'
import { GroundItemsView } from '#client/lite/units/items'
import { SceneryView } from '#client/lite/scenery/SceneryView'

function stage() {
	const renderer = createTestRenderer()
	/** What each entity is drawn with now, as the units' view was told */
	const drawn = new Map<number, Outline>()
	const told: string[] = []
	const outlines = new UnitOutlines(renderer, {
		outline(id, style) {
			told.push(`${id}:${style ? style.colour.join(',') : 'none'}`)
			if (style) drawn.set(id, style)
			else drawn.delete(id)
		}
	})
	/** The styles of the renderer's in use */
	const styles = () => renderer.outlines
	return { renderer, outlines, drawn, told, styles }
}

describe('outlines on things (outlines.test.ts)', () => {
	it('puts a line on an entity by a handle, takes it off, and lets the thing go after', () => {
		const { outlines, drawn, told } = stage()
		const handle = outlines.outline(1, { color: [1, 0, 0] })
		expect(drawn.get(1)?.colour).toEqual([1, 0, 0])
		expect(outlines.outlined(1)).toBe(true)
		handle.remove()
		expect(handle.removed).toBe(true)
		expect(outlines.outlined(1)).toBe(false)
		expect(drawn.has(1)).toBe(false)
		expect(told).toEqual(['1:1,0,0', '1:none'])
		// (off already: nothing more)
		handle.remove()
		expect(told).toEqual(['1:1,0,0', '1:none'])
	})

	it("draws a hidden unit's shape in its colour, any outline asked for on it in its place, until it is hidden no more", () => {
		const { outlines, drawn } = stage()
		outlines.shapes(new Set([1, 2]), 0.6, (id) => (id === 1 ? [0, 0, 1] : [1, 0, 0]))
		expect(drawn.get(1)).toMatchObject({ colour: [0, 0, 1], width: 0.6, behind: true })
		const gold = outlines.outline(1, { color: [1, 0.85, 0.4] })
		expect(drawn.get(1)).toMatchObject({ colour: [1, 0.85, 0.4], behind: false })
		gold.remove()
		expect(drawn.get(1)?.behind).toBe(true)
		outlines.shapes(new Set([2]), 0.6, () => [1, 0, 0])
		expect([drawn.has(1), drawn.get(2)?.colour]).toEqual([false, [1, 0, 0]])
	})

	it('draws who stands beside a hidden unit with no strength, and as a shape once hidden too', () => {
		const { outlines, drawn } = stage()
		const blue = (): [number, number, number] => [0, 0, 1]
		outlines.shapes(new Set([1]), 0.6, blue, new Set([2]))
		expect([drawn.get(1)?.width, drawn.get(2)?.width]).toEqual([0.6, 0])
		outlines.shapes(new Set([2]), 0.6, blue, new Set([1]))
		expect([drawn.get(1)?.width, drawn.get(2)?.width]).toEqual([0, 0.6])
		outlines.shapes(new Set(), 0.6, blue)
		expect(drawn.size).toBe(0)
	})

	it('draws every way asked for by a style of its own, kept once made, and the latest ask on a thing shows', () => {
		const { outlines, drawn, renderer } = stage()
		const made: unknown[] = []
		const style = renderer.outlines.style.bind(renderer.outlines)
		renderer.outlines.style = (look) => (made.push(look), style(look))
		const red = outlines.outline(1, { color: [1, 0, 0] })
		const gold = outlines.outline(1, { color: [1, 0.85, 0.4], pulse: true })
		expect(made).toHaveLength(2)
		// the gold one, asked last, shows; the red one waits
		expect(drawn.get(1)?.colour).toEqual([1, 0.85, 0.4])
		gold.remove()
		expect(drawn.get(1)?.colour).toEqual([1, 0, 0])
		// the same way again: the same style
		outlines.outline(2, { color: [1, 0, 0] })
		expect(made).toHaveLength(2)
		expect(drawn.get(2)).toBe(drawn.get(1))
		red.remove()
		expect(drawn.has(1)).toBe(false)
		expect(drawn.has(2)).toBe(true)
		// the handle can change how it draws: another style
		const green = outlines.outline(3, { color: [0, 1, 0] })
		green.set({ color: [0, 0, 1] })
		expect(made).toHaveLength(4)
		expect(drawn.get(3)?.colour).toEqual([0, 0, 1])
		// a pulse breathes from half its width to all of it
		const widths = new Set<number>()
		outlines.outline(4, { color: [1, 0.85, 0.4], pulse: true })
		for (let i = 0; i < 40; i++) {
			outlines.frame(0.05)
			widths.add(Math.round(drawn.get(4)!.width * 100))
		}
		expect(Math.min(...widths)).toBeGreaterThanOrEqual(100)
		expect(Math.max(...widths)).toBeLessThanOrEqual(200)
		expect(widths.size).toBeGreaterThan(5)
	})

	it('outlines what the pointer is over, one at a time, and no more than it must', () => {
		const { outlines, told } = stage()
		outlines.hover(1, { width: 2 })
		outlines.hover(1, { width: 2 })
		expect(told).toHaveLength(1)
		outlines.hover(2, { width: 2 })
		expect(outlines.outlined(2)).toBe(true)
		outlines.frame(0.1)
		expect(outlines.outlined(1)).toBe(false)
		expect(told.map((each) => each.split(':')[0])).toEqual(['1', '2', '1'])
		outlines.hover(undefined, undefined)
		outlines.frame(0.1)
		expect(outlines.outlined(2)).toBe(false)
	})

	it("lets the pointer's line come and go in a tenth of a second, faint on what is only passed over, two styles for all", () => {
		const { outlines, drawn } = stage()
		const styles = new Set<Outline>()
		outlines.hover(1, { width: 2 })
		expect(drawn.get(1)?.width).toBe(0)
		outlines.frame(0.05)
		expect(drawn.get(1)?.width).toBeCloseTo(1, 5)
		outlines.frame(0.05)
		expect(drawn.get(1)?.width).toBeCloseTo(2, 5)
		outlines.hover(2, { width: 2, color: [1, 0, 0] })
		outlines.frame(0.025)
		expect(drawn.get(1)?.width).toBeCloseTo(1.5, 5)
		expect(drawn.get(2)).toMatchObject({ width: expect.closeTo(0.5, 5), colour: [1, 0, 0] })
		// (over a crowd in a hurry: never more than two of them, the last one coming)
		for (let id = 3; id < 20; id++) {
			outlines.hover(id, { width: 2 })
			outlines.frame(0.01)
			expect(drawn.size).toBeLessThanOrEqual(2)
			expect(drawn.has(id)).toBe(true)
			for (const style of drawn.values()) styles.add(style)
		}
		// back on the one it just left: it comes again from where it was
		outlines.hover(18, { width: 2 })
		outlines.frame(0.1)
		expect([...drawn.keys()]).toEqual([18])
		expect(styles.size).toBe(2)
	})

	it('outlines what is selected as the view says, each frame, and lets go of what no longer is', () => {
		const { outlines } = stage()
		const selected = new Set([1, 2])
		const entity = (id: number) => ({ id }) as unknown as EntityView
		const look = (each: EntityView) => (each.id === 2 ? false : ({ color: [0, 1, 0] } as const))
		outlines.frame(1 / 60, selected, look as never, entity)
		expect(outlines.outlined(1)).toBe(true)
		expect(outlines.outlined(2)).toBe(false)
		selected.delete(1)
		outlines.frame(1 / 60, selected, look as never, entity)
		expect(outlines.outlined(1)).toBe(false)
	})

	it('forgets an entity gone, its handles removed, and lets go of its styles with the renderer', () => {
		const { outlines, drawn, renderer } = stage()
		const handle = outlines.outline(1)
		outlines.outline(2, { color: [0, 1, 0] })
		outlines.forget(1)
		expect(handle.removed).toBe(true)
		expect(drawn.has(1)).toBe(false)
		const style = drawn.get(2)!
		expect(style.at).toBeGreaterThanOrEqual(0)
		outlines.dispose()
		expect(style.at).toBe(-1)
		// every style given back: as many as the renderer has, to be made again
		const again = Array.from({ length: 4 }, (_, i) => renderer.outlines.style({ colour: [i / 4, 0, 0] }))
		expect(again.every((each) => each.at >= 0)).toBe(true)
	})

	it('draws a line seen through what hides it where the look says, and one hidden by it where it does not', () => {
		const { outlines, drawn } = stage()
		outlines.outline(1, { throughWalls: true })
		outlines.outline(2, {})
		expect(drawn.get(1)?.through).toBe(true)
		expect(drawn.get(2)?.through).toBe(false)
	})

	it('draws a look’s glow (style: glow) as a glow: a style of its own that glows out from the silhouette, not a line', () => {
		const { outlines, drawn } = stage()
		outlines.outline(1, { style: 'glow', color: [0.2, 1, 0.4], width: 3 })
		outlines.outline(2, { color: [0.2, 1, 0.4], width: 3 })
		const glow = drawn.get(1)!
		expect([glow.glow, glow.colour, glow.width]).toEqual([true, [0.2, 1, 0.4], 3])
		expect(drawn.get(2)!.glow).toBe(false)
		expect(drawn.get(2)).not.toBe(glow)
	})

	it('outlines a doodad and an item by the views that draw them, and gives each back', () => {
		const renderer = createTestRenderer()
		const told: string[] = []
		const view = (kind: string) => ({
			outline: (id: number, style?: Outline) => void told.push(`${kind} ${id}:${style ? (style.glow ? 'glow' : 'line') : 'none'}`)
		})
		const outlines = new UnitOutlines(renderer, view('unit'), { doodads: () => view('doodad'), items: () => view('item') })
		const doodad = outlines.outline({ doodad: 5 })
		const item = outlines.outline({ item: 7 }, { style: 'glow' })
		// (an entity of the same number is another thing)
		outlines.outline(5)
		expect(outlines.outlined({ doodad: 5 })).toBe(true)
		doodad.remove()
		item.remove()
		expect(told).toEqual(['doodad 5:line', 'item 7:glow', 'unit 5:line', 'doodad 5:none', 'item 7:none'])
	})

	it('marks a doodad’s copy, lifted out of its chunk while it is, and an item’s chest, on the renderer', async () => {
		const renderer = createTestRenderer()
		const style = renderer.outlines.style({ colour: [1, 0, 0] })
		// an item's chest: its copy marked as one thing by its id, and no longer
		const items = new GroundItemsView({
			state: { items: [{ id: 7, item: 'gem', x: 1, z: 1 }] } as never,
			terrain: { heightAt: () => 0 },
			renderer,
			itemLook: () => undefined
		})
		items.frame()
		items.outline(7, style)
		const marked = () => renderer.live(() => true).flatMap((batch) => [...batch.outlined.values()].map((mark) => mark.thing))
		expect(marked()).toEqual([7])
		items.outline(7, undefined)
		expect(marked()).toEqual([])
		// a doodad: a copy of its own while it is outlined (its model never loads here: it waits for it)
		const scenery = new SceneryView(
			renderer,
			{ heightAt: () => 0 },
			{ assets: { modelUrl: () => 'none.glb', levelsOf: () => undefined }, log: { warn() {}, info() {} } as never }
		)
		scenery.add({ id: 5, model: 'props/none.glb', x: 2, z: 2, yaw: 0, scale: [1, 1, 1] })
		expect(scenery.lift(5)).toBe(false)
		scenery.outline(5, style)
		scenery.outline(5, undefined)
		scenery.dispose()
	})
})
