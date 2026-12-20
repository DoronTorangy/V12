/**
 * The lite twin of `groundItems.dom.test.ts`: items on the ground on the renderer of our own (`lite/units/items.ts`,
 * drawn with the kit's shapes on the test renderer) look as the game says, a model, a colour, a size or nothing, in
 * code before the data; and the client's own renderers are the game's to replace or take away (`GameView.replace`,
 * `GameView.lite.replace`: `lite/client/replaced.ts`).
 */
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { GameView, ItemLook } from '#client/client/view'
import { coreRenderers } from '#client/lite/client/replaced'
import type { LiteRendererFactory } from '#client/lite/kit/kit'
import { CHEST, GroundItemsView, ITEM_COLOR, type ItemModelCopy } from '#client/lite/units/items'

/** The items of the old test, and a view of them with these looks; models that come in when `ready` says */
function stage(looks: Record<string, ItemLook>, lookFor?: (item: string) => ItemLook | undefined) {
	const renderer = createTestRenderer()
	const state = {
		items: [
			{ id: 1, item: 'healingPotion', x: 10, z: 10 },
			{ id: 2, item: 'manaPotion', x: 12, z: 10 },
			{ id: 3, item: 'dagger', x: 14, z: 10 }
		]
	}
	const ready = new Set<string>()
	const placed = new Map<string, { at: number[]; removed: boolean; outlined?: unknown }>()
	const models = {
		add(src: string): ItemModelCopy | undefined {
			if (!ready.has(src)) return undefined
			const one: { at: number[]; removed: boolean; outlined?: unknown } = { at: [], removed: false }
			placed.set(src, one)
			return { set: (...at: number[]) => void (one.at = at), outline: (style) => void (one.outlined = style), remove: () => void (one.removed = true) }
		},
		flush() {}
	}
	const items = new GroundItemsView({
		state: state as never,
		terrain: { heightAt: () => 1 },
		renderer,
		itemLook: (item) => lookFor?.(item) ?? looks[item],
		models
	})
	const frame = () => {
		items.frame()
		renderer.frame()
	}
	frame()
	return { renderer, state, items, ready, placed, frame }
}

/** Each chest drawn: where it stands, its size along x, y and z, and its colour */
function chests(renderer: TestRenderer) {
	return renderer
		.live((batch) => batch.material.kind.name === 'kit shapes')
		.flatMap((batch) => {
			const floats = batch.material.kind.copyFloats(batch.material.flags)
			return Array.from({ length: batch.count }, (_, i) => {
				const m = batch.matrices.subarray(i * 16, i * 16 + 16)
				return {
					at: [m[12], m[13], m[14]].map((value) => Math.round(value * 100) / 100),
					size: [Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])],
					colour: Array.from(batch.extra!.subarray(i * floats, i * floats + 3)),
					casts: batch.material.flags.includes('casts')
				}
			})
		})
}

describe('items on the ground (groundItems.dom.test.ts)', () => {
	it('look as the game says: a colour, a size, nothing; in code before the data; a chest for the rest', () => {
		const { renderer } = stage(
			{ healingPotion: { color: [0.9, 0.2, 0.2], size: 0.5 }, manaPotion: { hidden: true }, dagger: { size: 1 } },
			(item) => (item === 'dagger' ? { size: 2 } : undefined)
		)
		const drawn = chests(renderer).sort((a, b) => a.at[0] - b.at[0])
		expect(drawn).toHaveLength(2)
		const [potion, dagger] = drawn
		expect(potion.at).toEqual([10, 1.2, 10])
		expect(potion.size[0]).toBeCloseTo(CHEST[0] * 0.5)
		expect(potion.size[1]).toBeCloseTo(CHEST[1] * 0.5)
		expect(potion.colour[0]).toBeCloseTo(0.9)
		expect(potion.casts).toBe(true)
		// the code's size over the data's, in the chest's gold
		expect(dagger.size[0]).toBeCloseTo(CHEST[0] * 2)
		expect(dagger.colour[1]).toBeCloseTo(ITEM_COLOR[1])
	})

	it('are a chest until their model is in, then the model; and go when picked up', () => {
		const { renderer, items, state, ready, placed, frame } = stage({ dagger: { model: { src: 'items/dagger.glb', scale: 0.5, turn: 1 }, size: 2 } })
		expect(items.drawnAs(3)).toBe('chest')
		ready.add('items/dagger.glb')
		frame()
		expect(items.drawnAs(3)).toBe('model')
		const model = placed.get('items/dagger.glb')!
		// at the chest's height, turned by its id and the model's turn, its scale times its size
		expect(model.at).toEqual([14, 1.2, 10, (3 % 7) * 0.9 + 1, 0, 1])
		expect(chests(renderer)).toHaveLength(2)
		state.items = state.items.filter((item) => item.id !== 3 && item.id !== 1)
		frame()
		expect(model.removed).toBe(true)
		expect(items.drawnAs(1)).toBeUndefined()
		expect(chests(renderer)).toHaveLength(1)
	})

	it('are drawn by the game in the place of the client, or not at all, as the other renderers it replaces', () => {
		const ours: LiteRendererFactory = () => ({ frame() {}, dispose() {} })
		const theirs: LiteRendererFactory = () => ({ frame() {}, dispose() {} })
		const babylons = (() => ({})) as never
		const own = { groundItems: ours, projectiles: ours }
		const warned: string[] = []
		const log = { warn: (_part: string, what: string) => void warned.push(what) }
		const replaced = (replace: GameView['replace'], lite?: Parameters<typeof coreRenderers>[1]) => coreRenderers({ replace }, lite, own, log)
		// nothing said: the client's own
		expect([...replaced(undefined)]).toEqual([
			['groundItems', ours],
			['projectiles', ours]
		])
		// the game's own for this renderer in the place of the client's, none where it says null, the game's for what lite draws none of
		expect([...replaced(undefined, { groundItems: theirs, projectiles: null, blood: theirs })]).toEqual([
			['groundItems', theirs],
			['blood', theirs]
		])
		expect([...replaced({ groundItems: null, blood: null, projectiles: null })]).toEqual([])
		// a Babylon renderer of the game's is not run here: the client's is not drawn either, and the log says so
		expect([...replaced({ groundItems: babylons })]).toEqual([['projectiles', ours]])
		expect(warned.some((what) => what.includes('GameView.replace.groundItems'))).toBe(true)
		// what the lite view says wins over the Babylon one
		expect([...replaced({ groundItems: babylons }, { groundItems: theirs })]).toEqual([
			['groundItems', theirs],
			['projectiles', ours]
		])
	})
})
