/**
 * The rest of the lite twin of `picking.test.ts` (the rest: `litePicking`, `liteWorld`'s `SceneryPicks`): a doodad of
 * the lite scenery (`lite/scenery`, on the test renderer) picked by ray through the pick index (`lite/world/picks.ts`)
 * far off, and taken out onto a copy of its own (`lift`), by its own model's triangles where it stands, whatever the
 * scenery draws it as (the index is fed the doodads and their models, not what is drawn).
 *
 * Obsolete on lite: a picture's card made pickable (Babylon's pick of the impostor's thin-instanced plane, its upper
 * part where the crown is): the lite pick index never reads what is drawn, a doodad is its model's triangles at its
 * place at any level (a picture, a lighter level), so a card has nothing to add.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'
import { PickIndex } from '#client/lite/picking/index'
import { SceneryView } from '#client/lite/scenery/SceneryView'
import { SceneryPicks } from '#client/lite/world/picks'

beforeEach(() => {
	const globals = globalThis as Record<string, unknown>
	globals.fetch = async (url: string) => {
		const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${url.slice(0, url.indexOf('/'))}/models/${url}`, import.meta.url)))
		return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
	}
	globals.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
})

const down = (x: number, z: number) => ({ origin: { x, y: 50, z }, direction: { x: 0, y: -1, z: 0 } })

describe('a doodad picked whichever way it is drawn (picking.test.ts)', () => {
	it('far off and taken out onto a copy of its own, by its model’s triangles where it stands', async () => {
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [0, 40, -30], target: [0, 0, 0] })
		const view = new SceneryView(renderer, { heightAt: () => 0 }, { assets: { modelUrl: (src) => src, levelsOf: () => undefined } })
		const glove = (id: number, x: number, z: number): MapDoodad => ({ id, model: 'items/glove.glb', x, z, yaw: 0, scale: [1, 1, 1] })
		const far = glove(1, 0, 150)
		const near = glove(2, 10, 0)
		view.set([far, near])
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		view.frame()
		renderer.frame()
		const index = new PickIndex()
		const picks = new SceneryPicks(index, view, { heightAt: () => 0 })
		picks.sync()
		expect(picks.stats).toEqual({ placed: 2, waiting: 0 })
		expect(index.rayHit(down(0, 150))).toMatchObject({ kind: 'doodad', id: far.id })
		// lifted onto a copy of its own for code: picked as before
		expect(view.lift(near.id)).toBe(true)
		view.frame()
		picks.sync()
		expect(index.rayHit(down(10, 0))).toMatchObject({ kind: 'doodad', id: near.id })
		// and beside it, the ground: nothing
		expect(index.rayHit(down(20, 0))).toBeUndefined()
		picks.dispose()
		view.dispose()
	})
})
