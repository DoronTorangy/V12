/**
 * The lite twin of `sceneDetail.test.ts`' scenery levels by more than distance, their files loaded ahead and let go,
 * and the levels made in the page (`lite/scenery` `SceneryView`, on the test renderer; my-game's fir and its `lod1`
 * file, read from the disk). A doodad's level applies by its distance, by how many pixels tall it is on the screen
 * (`under`), by the regions the camera is over (`region`) and by code (`when`, given the client's context), as the
 * client's picker has it (`pickLevelIn`). A level's file is fetched before it is wanted (within half again its
 * distance, or as the camera comes over its region), one said to be loaded by code only when code asks (`load`); what
 * nothing has drawn from for a minute is let go of over the game's budget and fetched again when wanted
 * (`stats.files`, `released`). Where the game says so (`simplify`), a model with no lighter file is drawn from a level
 * simplified here (`#lod@`), the same vertices and fewer triangles; not where it does not.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DetailContext } from '#client/client/WorldDetail'
import { pickLevelIn } from '#client/lite/scenery/levels'
import { type SceneryDetailSense, type SceneryOptions, SceneryView } from '#client/lite/scenery/SceneryView'

const FIR = 'nature/fir_medium_1.glb'
const LOD1 = 'nature/fir_medium_1.lod1.glb'

let time = 0
let fetched: string[] = []
beforeEach(() => {
	time = 0
	fetched = []
	vi.spyOn(performance, 'now').mockImplementation(() => time * 1000)
	const globals = globalThis as Record<string, unknown>
	globals.fetch = async (url: string) => {
		fetched.push(url)
		const bytes = readFileSync(fileURLToPath(new URL(`../../../apps/my-game/public/models/${url}`, import.meta.url)))
		return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
	}
	globals.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
	globals.ImageData ??= class {
		constructor(
			readonly data: Uint8ClampedArray,
			readonly width: number,
			readonly height: number
		) {}
	}
})
afterEach(() => vi.restoreAllMocks())

function world(game: NonNullable<SceneryOptions['detail']>['game'], made: { src: string; ratio?: number }[] | undefined = [{ src: LOD1, ratio: 0.4 }]) {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [0, 10, 0], target: [0, 0, 40] })
	const view = new SceneryView(
		renderer,
		{ heightAt: () => 0 },
		{
			assets: { modelUrl: (src) => src, levelsOf: (src) => (src === FIR ? made : undefined) },
			detail: { game },
			log: { warn: () => undefined, info: () => undefined, error: () => undefined } as never
		}
	)
	view.batching = { enabled: false }
	const frame = () => {
		view.frame()
		renderer.frame()
	}
	const settled = async () => {
		for (let i = 0; i < 30; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		time += 0.5
		frame()
	}
	/** The triangles of the copies' geometries drawn in the view */
	const drawn = () =>
		renderer
			.live((each: TestBatch) => !each.options.parts && each.count > 0 && each.options.seen !== false)
			.map((batch) => batch.geometry.indexCount / 3)
			.sort((a, b) => a - b)
	const move = (z: number) => Object.assign(renderer.camera, { position: [0, 10, z] })
	return { renderer, view, frame, settled, drawn, move }
}

const fir = (id: number, z: number): MapDoodad => ({ id, model: FIR, x: 0, z, yaw: 0, scale: [1, 1, 1] })
const levelOf = (view: SceneryView) => view.stats.levels.findIndex((count) => count > 0)

describe('the scenery’s levels by more than distance (sceneDetail.test.ts)', () => {
	const context = (more: Partial<DetailContext>): DetailContext => ({
		target: { kind: 'scenery', model: FIR, x: 0, y: 0, z: 0, height: 4 },
		distance: 10,
		pixels: 200,
		zoom: 20,
		regions: [],
		selected: false,
		hovered: false,
		important: false,
		scale: 1,
		hour: 12,
		...more
	})

	it('picks the last level that applies by distance, by pixels, by region and in code, as the client’s picker', () => {
		const levels = [{}, { from: 40 }, { under: 30 }, { region: 'north' }, { region: '!south', from: 1000 }, { when: (c: DetailContext) => c.hour > 20 }]
		expect(pickLevelIn(levels, 0, context({}))).toBe(4)
		expect(pickLevelIn(levels, 0, context({ regions: ['south'] }))).toBe(0)
		expect(pickLevelIn(levels, 0, context({ regions: ['south'], distance: 50 }))).toBe(1)
		expect(pickLevelIn(levels, 0, context({ regions: ['south'], pixels: 20 }))).toBe(2)
		expect(pickLevelIn(levels, 0, context({ regions: ['north', 'south'] }))).toBe(3)
		expect(pickLevelIn(levels, 0, context({ regions: ['south'], hour: 22 }))).toBe(5)
		// held: a level it is at holds until a fifth nearer, and a fifth bigger on the screen
		expect(pickLevelIn([{}, { from: 40 }], 1, context({ regions: ['south'], distance: 35 }))).toBe(1)
		expect(pickLevelIn([{}, { under: 30 }], 1, context({ pixels: 35 }))).toBe(1)
		expect(pickLevelIn([{}, { under: 30 }], 0, context({ pixels: 35 }))).toBe(0)
	})

	it('draws a doodad at its level by the regions the camera is over, its pixels on the screen, and code given the doodad', async () => {
		let sense: SceneryDetailSense = { regions: [], screen: 720 }
		const said: string[] = []
		const { view, settled } = world({
			models: {
				[FIR]: [
					{},
					{ ratio: 0.4, region: 'north' },
					{ ratio: 0.4, under: 10 },
					{
						draw: 'none',
						when: (c: DetailContext) => {
							said.push(`${c.target.kind} ${c.target.doodad?.id} ${Math.round(c.distance)}`)
							return c.hour > 20
						}
					}
				] as never
			}
		})
		view.sense = () => sense
		view.set([fir(1, 30)])
		await settled()
		await settled()
		expect(levelOf(view)).toBe(0)
		expect(said[0]).toBe('scenery 1 31')
		sense = { regions: ['north'], screen: 720 }
		view.relevel()
		await settled()
		expect(levelOf(view)).toBe(1)
		// a small screen: under ten pixels tall
		sense = { regions: [], screen: 20 }
		view.relevel()
		await settled()
		expect(levelOf(view)).toBe(2)
		sense = { regions: [], screen: 720, hour: 22 }
		view.relevel()
		await settled()
		expect(levelOf(view)).toBe(3)
		expect(view.stats.hidden).toBe(1)
	})
})

describe('the scenery’s levels’ files (sceneDetail.test.ts)', () => {
	it('loads a level before it is wanted, and lets go of what nothing draws over the budget, then again when wanted', async () => {
		const { view, settled, drawn, move } = world({ models: { [FIR]: [{}, { ratio: 0.4, from: 40 }] }, budgetMB: 0.001 })
		// at 30 cells: not at its level yet, but within half again its distance: fetched
		view.set([fir(1, 30)])
		await settled()
		await settled()
		expect(levelOf(view)).toBe(0)
		expect(fetched).toContain(LOD1)
		expect(view.stats.files.loaded).toBe(1)
		expect(view.stats.files.bytes).toBeGreaterThan(1000)
		const [full] = drawn()
		// drawn from it, far: kept, over the budget as it is
		move(-20)
		await settled()
		expect(levelOf(view)).toBe(1)
		expect(drawn()[0]).toBeLessThan(full)
		time += 120
		await settled()
		await settled()
		expect(view.released).toEqual([])
		// near again and a minute later: let go of
		move(20)
		await settled()
		time += 120
		await settled()
		await settled()
		expect(view.released).toEqual([LOD1])
		expect(view.stats.files).toMatchObject({ loaded: 0, bytes: 0 })
		// far again: fetched again, and drawn from it
		fetched = []
		move(-20)
		await settled()
		await settled()
		await settled()
		expect(fetched).toEqual([LOD1])
		expect(levelOf(view)).toBe(1)
		expect(drawn()[0]).toBeLessThan(full)
	})

	it('keeps a level’s file another model is drawn by, whatever the budget: its triangles are not gone under it', async () => {
		const { view, settled, drawn, move } = world({ models: { [FIR]: [{}, { ratio: 0.4, from: 40 }] }, budgetMB: 0.001 })
		// the lighter file a doodad's own model too
		view.set([fir(1, 30), { ...fir(2, 30), model: LOD1 }])
		await settled()
		await settled()
		move(20)
		time += 120
		await settled()
		await settled()
		expect(view.released).toEqual([])
		// (another of it: its batches made again, on triangles that are there)
		for (let id = 3; id < 14; id++) view.add({ ...fir(id, 30), model: LOD1 })
		await settled()
		expect(drawn()).toHaveLength(2)
	})

	it('loads a level said to be loaded by code only when code asks', async () => {
		const { view, settled } = world({ models: { [FIR]: [{}, { ratio: 0.4, from: 40, load: 'never' }] } })
		view.set([fir(1, 100)])
		await settled()
		await settled()
		expect(fetched).not.toContain(LOD1)
		expect(levelOf(view)).toBe(1)
		expect(view.stats.files.loaded).toBe(0)
		await view.load(FIR)
		await settled()
		expect(fetched).toContain(LOD1)
		expect(view.stats.files.loaded).toBe(1)
	})

	it('loads a level as the camera comes over its region, long before it is wanted', async () => {
		let regions: string[] = []
		const { view, settled } = world({ models: { [FIR]: [{}, { ratio: 0.4, from: 400, load: { region: 'north' } }] } })
		view.sense = () => ({ regions, screen: 720 })
		view.set([fir(1, 10)])
		await settled()
		await settled()
		expect(fetched).not.toContain(LOD1)
		regions = ['north']
		view.relevel()
		await settled()
		await settled()
		expect(fetched).toContain(LOD1)
		expect(levelOf(view)).toBe(0)
	})
})

describe('levels made in the page (sceneDetail.test.ts)', () => {
	it('draw a model with no file made of it from a level simplified here, where the game says so', async () => {
		const { view, settled, drawn } = world({ models: { [FIR]: [{}, { ratio: 0.3, from: 40 }] }, simplify: true }, [])
		view.set([fir(1, 50), fir(2, 5)])
		const made = `${FIR}#lod@0.3`
		await expect
			.poll(
				async () => {
					await settled()
					return view.madeInPage(made)
				},
				{ timeout: 5000 }
			)
			.toBeGreaterThan(0)
		await settled()
		expect(fetched).not.toContain(LOD1)
		// the far one from the level made here, the near one at full: far fewer triangles
		const [lighter, full] = drawn()
		expect(lighter).toBe(view.madeInPage(made))
		expect(lighter).toBeLessThan(full * 0.35)
		expect(view.stats.levels).toEqual([1, 1])
	})

	it('are not made where the game does not say so: drawn at full', async () => {
		const { view, settled, drawn } = world({ models: { [FIR]: [{}, { ratio: 0.3, from: 40 }] } }, [])
		view.set([fir(1, 50)])
		await settled()
		await settled()
		expect(view.madeInPage(`${FIR}#lod@0.3`)).toBeUndefined()
		expect(drawn()).toHaveLength(1)
	})
})
