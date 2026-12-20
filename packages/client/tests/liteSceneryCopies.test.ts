/**
 * The lite twin of `copyArrays.test.ts`: the scenery's copies written in place (`lite/scenery`, on the test renderer).
 * A doodad drawn as a copy that moves, is added or taken away changes its copy alone: every copy of the model stands
 * where a doodad of it does, one each, and the batches are the ones there were (nothing made anew).
 *
 * Obsolete on lite: the copies kept by chunk of the map (`SceneryBatchLook.copyChunk`: a mesh of copies for each chunk,
 * one made for a chunk a copy moves into, one taken away with its last copy): the lite scenery's copies of a model are
 * one batch a piece of it for the whole map, each copy culled by its own sphere by the renderer.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SceneryView } from '#client/lite/scenery/SceneryView'

let time = 0
beforeEach(() => {
	time = 0
	vi.spyOn(performance, 'now').mockImplementation(() => time * 1000)
	const globals = globalThis as Record<string, unknown>
	globals.fetch = async (url: string) => {
		const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${url.slice(0, url.indexOf('/'))}/models/${url}`, import.meta.url)))
		return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
	}
	globals.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
})
afterEach(() => vi.restoreAllMocks())

function world() {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [8, 20, -8], target: [8, 0, 8] })
	const view = new SceneryView(renderer, { heightAt: () => 0 }, { assets: { modelUrl: (src) => src, levelsOf: () => undefined } })
	// every doodad a copy: the arrays of copies are what this is of
	view.batching = { enabled: false }
	const frame = () => {
		view.frame()
		renderer.frame()
	}
	const settled = async () => {
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		frame()
	}
	/** The batches of copies of the model's pieces drawn in the view */
	const copyBatches = () => renderer.live((batch) => !batch.options.parts && batch.options.seen !== false && batch.count > 0)
	return { renderer, view, frame, settled, copyBatches }
}

let ids = 0
const sword = (x: number, z: number): MapDoodad => ({ id: ++ids, model: 'items/sword.glb', x, z, yaw: 0, scale: [1, 1, 1] })

/** Every batch of copies: as many copies as doodads, each where one of them stands, none twice */
function expectLaidOut(batches: TestBatch[], all: readonly MapDoodad[]) {
	expect(batches.length).toBeGreaterThan(0)
	for (const batch of batches) {
		expect(batch.count).toBe(all.length)
		const places = Array.from(
			{ length: batch.count },
			(_, i) => `${batch.matrices[i * 16 + 12].toFixed(3)},${batch.matrices[i * 16 + 14].toFixed(3)}`
		)
		expect(new Set(places).size).toBe(all.length)
		expect([...places].sort()).toEqual(all.map((each) => `${each.x.toFixed(3)},${each.z.toFixed(3)}`).sort())
	}
}

describe('the scenery’s copies written in place (copyArrays.test.ts)', () => {
	it('moves, adds and removes a copy in the batches there are, every copy where its doodad stands', async () => {
		const { view, settled, frame, copyBatches } = world()
		const swords = Array.from({ length: 20 }, (_, i) => sword(i % 4, Math.floor(i / 4)))
		view.set(swords)
		await settled()
		expect(view.stats).toMatchObject({ copies: 20 })
		let all = [...swords]
		expectLaidOut(copyBatches(), all)
		const batches = copyBatches()
		// moved
		const moved = { ...swords[3], x: 2.5, z: 2.5 }
		view.add(moved)
		all = all.map((each) => (each.id === moved.id ? moved : each))
		time = 0.1
		frame()
		expectLaidOut(copyBatches(), all)
		// taken away: the last copy into its place
		view.remove(swords[0].id)
		all = all.filter((each) => each.id !== swords[0].id)
		time = 0.2
		frame()
		expectLaidOut(copyBatches(), all)
		// one more
		const more = sword(3.5, 3.5)
		view.add(more)
		all = [...all, more]
		time = 0.3
		frame()
		expectLaidOut(copyBatches(), all)
		expect(view.stats.copies).toBe(20)
		// the same batches all along: nothing made anew
		expect(copyBatches()).toEqual(batches)
	})

	it('keeps every copy where its doodad stands through many comings and goings', async () => {
		const { view, settled, frame, copyBatches } = world()
		let all = Array.from({ length: 8 }, (_, i) => sword(i, 0))
		view.set(all)
		await settled()
		// a hundred more, some taken away as they come, some moved
		for (let i = 0; i < 100; i++) {
			const one = sword(i % 10, 2 + Math.floor(i / 10))
			view.add(one)
			all.push(one)
			if (i % 7 === 0) {
				view.remove(all[0].id)
				all = all.slice(1)
			}
			if (i % 5 === 0) {
				const at = all.length >> 1
				const moved = { ...all[at], x: all[at].x + 0.5 }
				view.add(moved)
				all[at] = moved
			}
			time += 0.05
			frame()
		}
		expect(view.stats.copies).toBe(all.length)
		expectLaidOut(copyBatches(), all)
	})
})
