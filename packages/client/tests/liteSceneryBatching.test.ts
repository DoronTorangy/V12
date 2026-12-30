/**
 * The lite twin of part of `doodadBatching.test.ts`: the scenery on the renderer of our own (`lite/scenery`), its
 * models read from the shared art's files, drawn by the test renderer (`@v12-engine/render/testing`). A doodad put
 * down is drawn as a copy until it has been still a while, then merged with the rest of its chunk (what stands with
 * the map when its model comes is merged at once, where the old view waited for it too); behind the loading screen all of
 * it is merged at once; one that changes is a copy again at once and merged again where it is once still; what the
 * game says no to is never merged; a chunk is drawn in parts, one a run of its triangles with its box.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type SceneryModelLook, type SceneryOptions, type SceneryProps, SceneryView } from '#client/lite/scenery/SceneryView'

let time = 0
beforeEach(() => {
	time = 0
	vi.spyOn(performance, 'now').mockImplementation(() => time * 1000)
	// the models' files from the disk, by their path under the shared art (`items/sword.glb`: its group is its first folder)
	const globals = globalThis as Record<string, unknown>
	globals.fetch = async (url: string) => {
		const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${url.slice(0, url.indexOf('/'))}/models/${url}`, import.meta.url)))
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

function world(options: Partial<SceneryOptions> = {}) {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [8, 20, -8], target: [8, 0, 8] })
	const view = new SceneryView(renderer, { heightAt: () => 0 }, { assets: { modelUrl: (src) => src, levelsOf: () => undefined }, ...options })
	/** The models read, and a frame: the view's, then the renderer's */
	const settled = async () => {
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		frame()
	}
	const frame = () => {
		view.frame()
		renderer.frame()
	}
	return { renderer, view, settled, frame }
}

let ids = 0
const doodad = (model: string, x: number, z: number, more: Partial<MapDoodad> = {}): MapDoodad => ({
	id: ++ids,
	model,
	x,
	z,
	yaw: 0,
	scale: [1, 1, 1],
	...more
})

describe('the scenery merged by chunks (doodadBatching.test.ts: DoodadView batching)', () => {
	it('draws a doodad as a copy until it has been still a while, then merged with the rest of its chunk', async () => {
		const { view, settled, frame, renderer } = world()
		const a = doodad('items/sword.glb', 1, 1)
		const b = doodad('items/glove.glb', 5, 3)
		// (what stands with the map when its model comes is merged at once: the old view waited for every one)
		view.set([a, b])
		await settled()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['chunk', 'chunk'])
		// one put down after, of a model there: a copy until it has been still a while
		const c = doodad('items/sword.glb', 3, 2)
		view.add(c)
		frame()
		expect(view.drawnAs(c.id)).toBe('copies')
		expect(view.stats).toMatchObject({ doodads: 3, copies: 1, merged: 2 })
		time = 2.5
		frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id), view.drawnAs(c.id)]).toEqual(['chunk', 'chunk', 'chunk'])
		expect(view.stats).toMatchObject({ doodads: 3, merged: 3, chunks: 1, copies: 0 })
		// merged: a geometry of the world (one copy, the identity), drawn by the parts in view
		const merged = renderer.live((batch) => !!batch.options.parts && batch.count > 0)
		expect(merged.length).toBeGreaterThan(0)
		expect(Array.from(merged[0].matrices.subarray(0, 16))).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
		expect(merged.some((batch) => batch.seenCount > 0)).toBe(true)
	})

	it('merges everything at once behind the loading screen (prepare), once its models have loaded', async () => {
		const { view, renderer } = world()
		const a = doodad('items/sword.glb', 1, 1)
		const b = doodad('items/glove.glb', 5, 3)
		view.set([a, b])
		await view.prepare()
		renderer.frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['chunk', 'chunk'])
		expect(view.stats).toMatchObject({ chunks: 1, copies: 0 })
		// no copy of a model is drawn by itself
		expect(renderer.copies((batch) => !batch.options.parts)).toBe(0)
	})

	it('lays a chunk merged out in parts, each a run of its triangles with its box', async () => {
		const { view, renderer } = world()
		view.set([doodad('items/sword.glb', 1, 1), doodad('items/sword.glb', 12, 1), doodad('items/sword.glb', 1, 12)])
		await view.prepare()
		renderer.frame()
		const [merged] = renderer.live((batch) => !!batch.options.parts && batch.count > 0)
		const { starts, boxes } = merged.options.parts!
		expect(starts.length - 1).toBeGreaterThan(1)
		expect(boxes.length).toBe((starts.length - 1) * 6)
		expect(starts[starts.length - 1]).toBe(merged.geometry.indexCount)
	})

	it('draws what changes as a copy at once, and merges it again where it is once still', async () => {
		const { view, settled, frame } = world()
		const a = doodad('items/sword.glb', 1, 1)
		view.set([a])
		await view.prepare()
		expect(view.drawnAs(a.id)).toBe('chunk')
		view.add({ ...a, x: 3 })
		await settled()
		expect(view.drawnAs(a.id)).toBe('copies')
		time = 5
		frame()
		expect(view.drawnAs(a.id)).toBe('chunk')
	})

	it('merges nothing the game says no to', async () => {
		const { view, settled, frame } = world({ scenery: () => ({ batch: false }) })
		const a = doodad('items/sword.glb', 1, 1)
		view.set([a])
		await settled()
		time = 5
		frame()
		expect(view.drawnAs(a.id)).toBe('copies')
		await view.prepare()
		expect(view.drawnAs(a.id)).toBe('copies')
	})
})

describe('the rest of DoodadView batching (doodadBatching.test.ts: the scenery’s own rules)', () => {
	it('puts a doodad’s tint over its model: a copy that carries it, and merged with what is tinted alike, a mesh a tint', async () => {
		const { view, settled, frame, renderer } = world()
		view.add(doodad('items/sword.glb', 3, 3))
		await settled()
		const tinted = doodad('items/sword.glb', 1, 1, { tint: [1, 0.5, 0.5] })
		view.add(tinted)
		frame()
		const [copy] = renderer.live((each) => !each.options.parts && each.count > 0 && each.options.seen !== false)
		expect(Array.from(copy.extra!.subarray(0, 3))).toEqual([1, 0.5, 0.5])
		// merged once still: the chunk's meshes, one for the tint and one for the plain
		view.add(doodad('items/sword.glb', 5, 5, { tint: [1, 0.5, 0.5] }))
		await settled()
		time = 5
		frame()
		expect(view.drawnAs(tinted.id)).toBe('chunk')
		const merged = renderer.live((each) => !!each.options.parts && each.options.seen !== false)
		const tints = merged.map((batch) => Array.from(batch.extra!.subarray(0, 3)).join(',')).sort()
		expect(new Set(tints)).toEqual(new Set(['1,0.5,0.5', '1,1,1']))
		expect(merged.length).toBe(2 * new Set(merged.map((batch) => batch.material)).size)
	})

	it('keeps a model with many doodads as copies', async () => {
		const { view, settled } = world()
		const swords = Array.from({ length: 16 }, (_, i) => doodad('items/sword.glb', i, 0))
		const glove = doodad('items/glove.glb', 3, 3)
		view.set([...swords, glove])
		await settled()
		time = 3
		view.frame()
		expect(view.stats).toMatchObject({ merged: 1, copies: 16 })
		expect(swords.every((each) => view.drawnAs(each.id) === 'copies')).toBe(true)
		expect(view.drawnAs(glove.id)).toBe('chunk')
	})

	it('merges a model of many doodads where the game says it is merged', async () => {
		const { view, settled, renderer } = world({ scenery: (model) => (model === 'items/glove.glb' ? { batch: true } : undefined) })
		const gloves = Array.from({ length: 20 }, (_, i) => doodad('items/glove.glb', i, 0))
		const swords = Array.from({ length: 16 }, (_, i) => doodad('items/sword.glb', i, 5))
		view.set([...gloves, ...swords])
		await settled()
		time = 3
		view.frame()
		expect(view.stats).toMatchObject({ merged: 20, copies: 16, chunks: 1 })
		expect(gloves.every((each) => view.drawnAs(each.id) === 'chunk')).toBe(true)
		// the copies: one batch a piece of the model, every sword a copy in it
		expect(renderer.copies((batch) => !batch.options.parts && batch.options.seen !== false)).toBeGreaterThanOrEqual(16)
	})

	it('merges nothing a model or a doodad says no to', async () => {
		const { view, settled } = world({ scenery: (model) => (model === 'items/glove.glb' ? { batch: false } : undefined) })
		const kept = doodad('items/sword.glb', 1, 1, { batch: false })
		const statue = doodad('items/glove.glb', 2, 2)
		const plain = doodad('items/sword.glb', 4, 4)
		view.set([kept, statue, plain])
		await settled()
		time = 3
		view.frame()
		expect([kept, statue, plain].map((each) => view.drawnAs(each.id))).toEqual(['copies', 'copies', 'chunk'])
	})

	it('merges small things apart from big ones, for the shadows; together where small things cast at any distance', async () => {
		const casters = (renderer: ReturnType<typeof world>['renderer']) =>
			renderer.live((batch) => !!batch.options.parts && batch.options.seen === false)
		const split = world({ shadows: { small: 2 } })
		split.view.set([doodad('items/sword.glb', 1, 1), doodad('items/sword.glb', 10, 10, { scale: [8, 8, 8] })])
		await split.settled()
		const kept = casters(split.renderer)
		// the small one's shadow stops far from the eye, the big one's does not
		expect(kept.filter((batch) => batch.options.smallCasts).length).toBeGreaterThan(0)
		expect(kept.filter((batch) => !batch.options.smallCasts).length).toBeGreaterThan(0)
		const whole = world({ shadows: { small: 0 } })
		whole.view.set([doodad('items/sword.glb', 1, 1), doodad('items/sword.glb', 10, 10, { scale: [8, 8, 8] })])
		await whole.settled()
		expect(casters(whole.renderer).filter((batch) => batch.options.smallCasts)).toHaveLength(0)
		expect(casters(whole.renderer).length).toBeLessThan(kept.length)
	})

	it('merges chunks as each frame’s budget allows, the nearest first', async () => {
		// each look at the clock 1.5 ms on, of a budget of 2: two chunks a frame
		let clock = 0
		vi.spyOn(performance, 'now').mockImplementation(() => time * 1000 + (clock += 1.5))
		const { view, renderer } = world()
		const doodads = Array.from({ length: 5 }, (_, i) => doodad('items/sword.glb', 4 + i * 40, 4))
		view.set(doodads)
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		const merged = () => doodads.filter((each) => view.drawnAs(each.id) === 'chunk').length
		view.frame()
		renderer.frame()
		expect(merged()).toBeGreaterThan(0)
		expect(merged()).toBeLessThan(5)
		// the nearest the eye first
		expect(view.drawnAs(doodads[0].id)).toBe('chunk')
		for (let frame = 0; frame < 10; frame++) view.frame()
		expect(merged()).toBe(5)
		expect(view.stats.chunks).toBe(5)
	})

	it('merges a chunk that changes meanwhile again as it is, with all of its doodads', async () => {
		const { view, settled, frame } = world()
		const a = doodad('items/sword.glb', 1, 1)
		const b = doodad('items/glove.glb', 3, 3)
		view.set([a, b])
		await settled()
		const c = doodad('items/sword.glb', 2, 5)
		view.add(c)
		frame()
		time = 6
		for (let i = 0; i < 5; i++) frame()
		expect([a, b, c].map((each) => view.drawnAs(each.id))).toEqual(['chunk', 'chunk', 'chunk'])
		expect(view.stats.chunks).toBe(1)
	})

	it('stands what is on ground that changed on it again, there only', async () => {
		const ground = { height: 0 }
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [8, 20, -8], target: [8, 0, 8] })
		const view = new SceneryView(
			renderer,
			{ heightAt: (x) => (x < 15 ? ground.height : 0) },
			{ assets: { modelUrl: (src) => src, levelsOf: () => undefined } }
		)
		const near = doodad('items/sword.glb', 10, 10)
		const far = doodad('items/glove.glb', 40, 40)
		view.set([near, far])
		await view.prepare()
		const merged = () => renderer.live((batch) => !!batch.options.parts && batch.options.seen !== false)
		const before = merged()
		ground.height = 3
		view.groundChanged({ x: 8, z: 8, width: 4, depth: 4 })
		view.frame()
		// what stands there a copy while the ground changes (raised with it), merged again once it is still
		expect([view.drawnAs(near.id), view.drawnAs(far.id)]).toEqual(['copies', 'chunk'])
		time = 3
		view.frame()
		const after = merged()
		// the far chunk's batches are the very same; the near one's made again, higher
		expect(after.filter((batch) => before.includes(batch))).toHaveLength(1)
		const raised = after.find((batch) => !before.includes(batch))!
		const positions = (raised.geometry as unknown as { data: { positions: Float32Array } }).data.positions
		let low = Infinity
		for (let i = 1; i < positions.length; i += 3) low = Math.min(low, positions[i])
		expect(low).toBeGreaterThan(2)
		expect([view.drawnAs(near.id), view.drawnAs(far.id)]).toEqual(['chunk', 'chunk'])
	})

	it('merges a model again once it has fewer doodads than a forest, and keeps it as copies once it has as many', async () => {
		const { view, settled, frame } = world()
		const swords = Array.from({ length: 15 }, (_, i) => doodad('items/sword.glb', i, 0))
		view.set(swords)
		await settled()
		expect(swords.every((each) => view.drawnAs(each.id) === 'chunk')).toBe(true)
		// the sixteenth: a forest, every one of them a copy
		const more = doodad('items/sword.glb', 20, 0)
		view.add(more)
		frame()
		expect([...swords, more].every((each) => view.drawnAs(each.id) === 'copies')).toBe(true)
		// one gone: merged again (copies until their chunks are)
		view.remove(more.id)
		time = 5
		for (let i = 0; i < 3; i++) frame()
		expect(swords.every((each) => view.drawnAs(each.id) === 'chunk')).toBe(true)
	})

	it('follows the game’s batching changed at run time: a model’s batch said again, code’s `batches`, batching off, another chunk size', async () => {
		const said: Record<string, boolean | undefined> = {}
		const { view, settled, frame } = world({ scenery: (model) => ({ batch: said[model] }) })
		const a = doodad('items/sword.glb', 1, 1)
		const b = doodad('items/glove.glb', 40, 1)
		view.set([a, b])
		await settled()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['chunk', 'chunk'])
		// the model's say changed, the view asked again
		said['items/sword.glb'] = false
		view.recheck()
		frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['copies', 'chunk'])
		said['items/sword.glb'] = undefined
		// the code's say: the glove a copy
		view.batches = (each) => (each.model === 'items/glove.glb' ? false : undefined)
		for (let i = 0; i < 3; i++) frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['chunk', 'copies'])
		view.batches = undefined
		for (let i = 0; i < 3; i++) frame()
		expect(view.stats.chunks).toBe(2)
		// chunks of 64: one chunk for both
		view.batching = { chunk: 64 }
		for (let i = 0; i < 3; i++) frame()
		expect(view.batching.chunk).toBe(64)
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['chunk', 'chunk'])
		expect(view.stats.chunks).toBe(1)
		// batching off: every one a copy
		view.batching = { enabled: false }
		frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['copies', 'copies'])
		expect(view.stats.chunks).toBe(0)
	})

	it('draws what stands on ground that changes as copies until it is still', async () => {
		const { view, frame } = world()
		const a = doodad('items/sword.glb', 1, 1)
		view.set([a])
		await view.prepare()
		// strokes of a brush, a second apart: a copy all along
		for (let stroke = 0; stroke < 4; stroke++) {
			time += 1
			view.groundChanged({ x: 0, z: 0, width: 4, depth: 4 })
			frame()
			expect(view.drawnAs(a.id)).toBe('copies')
		}
		time += 3
		frame()
		expect(view.drawnAs(a.id)).toBe('chunk')
	})

	it('takes a doodad out onto a copy of its own for code and lets it go (lift, letGo)', async () => {
		const { view, settled, frame } = world()
		const a = doodad('items/sword.glb', 1, 1)
		const b = doodad('items/glove.glb', 3, 3)
		view.set([a, b])
		await settled()
		expect(view.lift(a.id)).toBe(true)
		frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['copies', 'chunk'])
		// never merged while lifted
		time = 10
		frame()
		expect(view.drawnAs(a.id)).toBe('copies')
		view.letGo(a.id)
		time = 13
		frame()
		expect(view.drawnAs(a.id)).toBe('chunk')
		expect(view.lift(999)).toBe(false)
	})
	it('outlines a doodad on a copy of its own, marked as one thing by its id wherever its copy moves, and gives it back', async () => {
		const { view, settled, frame, renderer } = world()
		const a = doodad('items/sword.glb', 1, 1)
		const b = doodad('items/sword.glb', 2, 2)
		view.set([a, b])
		await settled()
		const style = renderer.outlines.style({ colour: [1, 0, 0] })
		view.outline(a.id, style)
		frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['copies', 'chunk'])
		const marks = () =>
			renderer
				.live((batch) => !batch.options.parts && batch.options.seen !== false)
				.flatMap((batch) => [...batch.outlined.entries()].map(([copy, mark]) => [copy, mark.thing]))
		expect(marks().length).toBeGreaterThan(0)
		expect(marks().every(([, thing]) => thing === a.id)).toBe(true)
		// another lifted beside it, then the first's copy leaves: the mark goes with the copy that moves into its place
		view.lift(b.id)
		frame()
		view.outline(a.id, undefined)
		frame()
		expect(marks()).toEqual([])
		time = 5
		frame()
		expect(view.drawnAs(a.id)).toBe('chunk')
	})
	it('keeps a lifted doodad lifted, and its outline, when it is set again (moved, tinted: add)', async () => {
		const { view, settled, frame, renderer } = world()
		const a = doodad('items/sword.glb', 1, 1)
		const b = doodad('items/sword.glb', 2, 2)
		view.set([a, b])
		await settled()
		const style = renderer.outlines.style({ colour: [1, 0, 0] })
		view.outline(a.id, style)
		view.lift(b.id)
		frame()
		const marks = () =>
			renderer
				.live((batch) => !batch.options.parts && batch.options.seen !== false)
				.flatMap((batch) => [...batch.outlined.values()].map((mark) => mark.thing))
		expect(marks().length).toBeGreaterThan(0)
		// both set again where they stand no more, one tinted: still copies of their own, never merged
		view.add({ ...a, x: 1.5 })
		view.add({ ...b, tint: [1, 0.5, 0.5] } as never)
		time = 10
		frame()
		frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['copies', 'copies'])
		// the outline's copy kept: marked as the one thing it is
		expect(marks().length).toBeGreaterThan(0)
		expect(marks().every((thing) => thing === a.id)).toBe(true)
		// let go: merged once still
		view.outline(a.id, undefined)
		view.letGo(b.id)
		time = 13
		frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['chunk', 'chunk'])
		expect(marks()).toEqual([])
	})
	it('draws a doodad in the way of a unit seen through faded, out of its chunk, and with the holes cut through it (seeThrough)', async () => {
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [8, 20, -8], target: [8, 0, 8] })
		const holes = renderer.uniforms(new Float32Array(4))
		const view = new SceneryView(
			renderer,
			{ heightAt: () => 0 },
			{ assets: { modelUrl: (src) => src, levelsOf: () => undefined }, holes: holes.resource }
		)
		const frame = () => {
			view.frame()
			renderer.frame()
		}
		const a = doodad('items/sword.glb', 1, 1)
		const b = doodad('items/glove.glb', 3, 3)
		view.set([a, b])
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		frame()
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['chunk', 'chunk'])
		/** The copies of the fading batches drawn, by the share each carries */
		const faded = () =>
			renderer
				.live((batch) => !batch.options.parts && batch.count > 0 && batch.material.flags.includes('fade'))
				.flatMap((batch) => Array.from({ length: batch.count }, (_, copy) => batch.extra![copy * 4 + 3]))
		view.seeThrough(a.id, 0.4)
		frame()
		// a copy of its own in its model's fading batch, the rest of its chunk merged still
		expect([view.drawnAs(a.id), view.drawnAs(b.id)]).toEqual(['copies', 'chunk'])
		expect(faded().map((share) => Math.round(share * 10) / 10)).toEqual(expect.arrayContaining([0.4]))
		expect(faded().every((share) => Math.abs(share - 0.4) < 1e-6)).toBe(true)
		// eased on: the same copy, its share alone written
		view.seeThrough(a.id, 0.3)
		frame()
		expect(faded().every((share) => Math.abs(share - 0.3) < 1e-6)).toBe(true)
		// never merged while it is seen through
		time = 10
		frame()
		expect(view.drawnAs(a.id)).toBe('copies')
		// nothing of it left: no copy in the view at all (a lamp of it would glow on), and there again as more of it is seen
		view.seeThrough(a.id, 0)
		frame()
		expect(faded()).toEqual([])
		view.seeThrough(a.id, 0.3)
		frame()
		expect(faded().length).toBeGreaterThan(0)
		expect(faded().every((share) => Math.abs(share - 0.3) < 1e-6)).toBe(true)
		// the cutout's: whole, the holes cut through it by its fading batch's `hole` variant, which binds them
		view.seeThrough(a.id, 1, true)
		frame()
		expect(faded().every((share) => share === 1)).toBe(true)
		const holed = renderer.live((batch) => batch.count > 0 && batch.material.flags.includes('hole'))
		expect(holed.length).toBeGreaterThan(0)
		expect(holed.every((batch) => batch.material.resources.seeHoles === holes.resource)).toBe(true)
		// whole again: its plain batch, merged once still
		view.seeThrough(a.id, 1)
		frame()
		expect(faded()).toEqual([])
		time = 13
		frame()
		expect(view.drawnAs(a.id)).toBe('chunk')
	})

	/** Props as the units' view makes them, each with what was played on it */
	const propsOf = () => {
		const made: {
			model: string
			at: { x: number; z: number }
			how: object
			played: string[]
			held: number
			removed: boolean
			onEnd?: (how: string) => void
		}[] = []
		const props: SceneryProps = {
			prop: async (model, at, how) => {
				const prop = {
					model: model.src,
					at,
					how,
					played: [] as string[],
					held: 0,
					removed: false,
					onEnd: undefined as ((how: string) => void) | undefined
				}
				made.push(prop)
				return {
					clips: ['Chest_Open', 'Chest_Opened'],
					play: (clip, loop, options) => {
						if (!['Chest_Open', 'Chest_Opened'].includes(clip)) return false
						prop.played.push(`${clip}${loop ? ' loop' : ''}${options?.from === Infinity ? ' at its end' : ''}`)
						prop.onEnd = options?.onEnd
						return true
					},
					hold: () => void prop.held++,
					remove: () => void (prop.removed = true)
				}
			}
		}
		return { made, props }
	}

	it('plays a clip on a doodad on a model of its own, holds it where code stops it, and lets it go (play, stop, settle)', async () => {
		const { view, settled, frame, renderer } = world()
		const { made, props } = propsOf()
		view.props = props
		const chest = doodad('items/sword.glb', 4, 4, { yaw: 1, scale: [2, 2, 2] })
		view.set([chest, doodad('items/glove.glb', 2, 2)])
		await settled()
		expect(view.drawnAs(chest.id)).toBe('chunk')
		let ended = false
		expect(view.play(chest.id, 'Chest_Open', { loop: false, onEnd: () => (ended = true) })).toBe(true)
		await settled()
		// a model of its own on a skeleton (the units' prop), where the doodad stands, turned and sized: no copy, no chunk
		expect(view.drawnAs(chest.id)).toBe('own')
		expect(made.map(({ model, at, how }) => ({ model, at, how }))).toEqual([
			{ model: 'items/sword.glb', at: { x: 4, z: 4 }, how: { facing: 1, scale: 2 } }
		])
		expect(view.playing(chest.id)).toBe('Chest_Open')
		expect(made[0].played).toEqual(['Chest_Open'])
		expect(view.clipsOf('items/sword.glb')).toEqual(['Chest_Open', 'Chest_Opened'])
		expect(view.play(chest.id, 'Chest_Spin')).toBe(false)
		// played to its end: told, and held at its last frame, on its own, however still
		made[0].onEnd!('ended')
		expect(ended).toBe(true)
		expect(made[0].played).toEqual(['Chest_Open', 'Chest_Open loop at its end'])
		expect(made[0].held).toBe(1)
		view.stop(chest.id)
		expect(made[0].held).toBe(2)
		expect(view.playing(chest.id)).toBeUndefined()
		time = 10
		frame()
		expect(view.drawnAs(chest.id)).toBe('own')
		expect(renderer.live((batch) => !batch.options.parts && batch.count > 0).length).toBe(0)
		// let go: its model taken away, drawn as the rest, merged once still
		view.settle(chest.id)
		expect(made[0].removed).toBe(true)
		frame()
		expect(view.drawnAs(chest.id)).toBe('copies')
		time = 13
		frame()
		expect(view.drawnAs(chest.id)).toBe('chunk')
		// in the way: what draws it on its skeleton is told how much of it is left, also where that is made only after
		const thinned: unknown[] = []
		view.props = { prop: async (...asked) => ({ ...(await props.prop(...asked))!, id: -7 }), seeThrough: (...told) => void thinned.push(told) }
		view.play(chest.id, 'Chest_Open')
		view.seeThrough(chest.id, 0)
		await settled()
		view.seeThrough(chest.id, 1)
		expect(thinned).toEqual([
			[-7, 0, false],
			[-7, 1, false]
		])
		view.settle(chest.id)
		// nothing draws props: nothing plays
		view.props = undefined
		expect(view.play(chest.id, 'Chest_Open')).toBe(false)
	})

	it('plays what a doodad or its model declares by itself, and draws it merged once it no longer does', async () => {
		const scenery: Record<string, SceneryModelLook> = { 'items/sword.glb': { animation: 'Chest_Opened' } }
		const { view, settled } = world({ scenery: (model) => scenery[model] })
		const { made, props } = propsOf()
		view.props = props
		const declared = doodad('items/sword.glb', 4, 4)
		const own = doodad('items/sword.glb', 8, 4, { animation: 'Chest_Open' } as never)
		view.set([declared, own])
		await settled()
		expect([view.playing(declared.id), view.playing(own.id)]).toEqual(['Chest_Opened', 'Chest_Open'])
		expect([view.drawnAs(declared.id), view.drawnAs(own.id)]).toEqual(['own', 'own'])
		expect(made.map((prop) => prop.played)).toEqual([['Chest_Opened loop'], ['Chest_Open loop']])
		// code lets it go: what is declared plays on
		view.settle(own.id)
		expect(view.playing(own.id)).toBe('Chest_Open')
		// its own taken away: its model's then
		view.add({ ...own, animation: undefined } as never)
		await settled()
		expect(view.playing(own.id)).toBe('Chest_Opened')
		delete scenery['items/sword.glb']
		view.add({ ...declared, x: 5 })
		view.add({ ...own, animation: undefined, x: 9 } as never)
		await settled()
		expect([view.drawnAs(declared.id), view.drawnAs(own.id)]).toEqual(['copies', 'copies'])
		expect(made.every((prop) => prop.removed)).toBe(true)
		time = 6
		await settled()
		expect([view.drawnAs(declared.id), view.drawnAs(own.id)]).toEqual(['chunk', 'chunk'])
	})

	it('says nothing of a model that loads after the view was let go', async () => {
		const warned: unknown[] = []
		const log = {
			warn: (...said: unknown[]) => void warned.push(said),
			info: () => undefined,
			error: () => undefined,
			debug: () => undefined
		} as never
		const { view } = world({ log, assets: { modelUrl: () => 'items/none.glb', levelsOf: () => undefined } })
		view.set([doodad('items/sword.glb', 1, 1)])
		view.dispose()
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		expect(warned).toEqual([])
	})

	it('draws what stands with the map as copies till its chunk is merged, the nearest first', async () => {
		let clock = 0
		vi.spyOn(performance, 'now').mockImplementation(() => time * 1000 + (clock += 1.5))
		const { view, renderer } = world()
		const doodads = Array.from({ length: 5 }, (_, i) => doodad('items/sword.glb', 4 + i * 40, 4))
		view.set(doodads)
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		view.frame()
		renderer.frame()
		// some merged this frame, the rest drawn as copies meanwhile: none of them is nothing
		const drawn = doodads.map((each) => view.drawnAs(each.id))
		expect(drawn).toContain('chunk')
		expect(drawn).toContain('copies')
		expect(drawn.every((each) => each !== undefined)).toBe(true)
		expect(view.stats.hidden).toBe(0)
	})
	it.todo('keeps what glows as copies, by its model’s emissive pieces (no model of the shared art glows to try it on)')
})
