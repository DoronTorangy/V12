/**
 * The gates of the scenery (`MapDoodad.gate`, the rules' `setGate`): one whose model has the clip `open` turns its
 * leaves with it (`lite/scenery/swing.ts`), holds them, and shuts by `shut` or `open` backwards; one with none goes down
 * into the ground. Open as the map says from the first frame; its shadow goes with what moves while it does, and what
 * is kept of the shadows is drawn again at both ends alone; a pick finds the leaves where they stand; shut, it is drawn
 * as any other doodad
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch, type TestGeometry } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openGlb, parseGlb } from '#client/lite/scenery/gltf'
import { SceneryView } from '#client/lite/scenery/SceneryView'
import { openShape, swingOf } from '#client/lite/scenery/swing'
import { SceneryModels } from '#client/lite/scenery/models'
import { PickIndex } from '#client/lite/picking/PickIndex'
import { SceneryPicks } from '#client/lite/world/picks'

const QUARTER = [0, Math.SQRT1_2, 0, Math.SQRT1_2]
const NONE = [0, 0, 0, 1]

/**
 * A gate as a binary glTF: a beam that stands still over a way four cells wide, and one leaf two cells wide hung at
 * x -2 (+2 once mirrored into the world), which each clip turns about its hinge from one turn to another
 */
function gate(clips: { name: string; seconds: number; from?: number[]; to?: number[]; still?: boolean }[]): Uint8Array {
	const parts: (Float32Array | Uint16Array)[] = []
	const accessors: object[] = []
	const add = (data: Float32Array | Uint16Array, type: string, size: number) => {
		parts.push(data)
		return (
			accessors.push({ bufferView: parts.length - 1, componentType: data instanceof Uint16Array ? 5123 : 5126, count: data.length / size, type }) - 1
		)
	}
	const box = (min: number[], max: number[]) => {
		const corners = Array.from({ length: 8 }, (_, i) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]])
		return {
			POSITION: add(new Float32Array(corners.flat()), 'VEC3', 3),
			NORMAL: add(new Float32Array(corners.flatMap((corner) => corner.map((value, k) => (value === max[k] ? 1 : -1) / Math.sqrt(3)))), 'VEC3', 3)
		}
	}
	const indices = add(
		new Uint16Array([0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]),
		'SCALAR',
		1
	)
	const meshes = [box([-2.5, 3, -0.5], [2.5, 4, 0.5]), box([0, 0, -0.1], [2, 3, 0.1])].map((attributes) => ({
		primitives: [{ attributes, indices, material: 0 }]
	}))
	const animations = clips.map(({ name, seconds, from = NONE, to = QUARTER, still }) => ({
		name,
		samplers: [
			{ input: add(new Float32Array([0, seconds]), 'SCALAR', 1), output: add(new Float32Array([...from, ...(still ? from : to)]), 'VEC4', 4) }
		],
		channels: [{ sampler: 0, target: { node: 1, path: 'rotation' } }]
	}))
	let length = 0
	const bufferViews = parts.map((part) => {
		const view = { buffer: 0, byteOffset: length, byteLength: part.byteLength }
		length += Math.ceil(part.byteLength / 4) * 4
		return view
	})
	const json = {
		asset: { version: '2.0' },
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: [
			{ name: 'gate', mesh: 0, children: [1] },
			{ name: 'leaf', mesh: 1, translation: [-2, 0, 0] }
		],
		meshes,
		materials: [{ name: 'wood', pbrMetallicRoughness: { baseColorFactor: [0.5, 0.4, 0.3, 1] } }],
		accessors,
		bufferViews,
		buffers: [{ byteLength: length }],
		...(animations.length && { animations })
	}
	const text = new TextEncoder().encode(JSON.stringify(json).padEnd(Math.ceil(JSON.stringify(json).length / 4) * 4, ' '))
	const file = new Uint8Array(28 + text.length + length)
	const view = new DataView(file.buffer)
	;[0x46546c67, 2, file.length, text.length, 0x4e4f534a].forEach((value, i) => view.setUint32(i * 4, value, true))
	file.set(text, 20)
	view.setUint32(20 + text.length, length, true)
	view.setUint32(24 + text.length, 0x004e4942, true)
	parts.forEach((part, i) => file.set(new Uint8Array(part.buffer), 28 + text.length + bufferViews[i].byteOffset))
	return file
}

let disk: Record<string, Uint8Array> = {}
beforeEach(() => {
	disk = {
		'swings.glb': gate([{ name: 'open', seconds: 2 }]),
		'both.glb': gate([
			{ name: 'open', seconds: 2 },
			{ name: 'close', seconds: 1, from: QUARTER, to: NONE }
		]),
		'none.glb': gate([])
	}
	vi.stubGlobal('fetch', async (url: string) => ({
		ok: !!disk[url],
		status: disk[url] ? 200 : 404,
		arrayBuffer: async () => disk[url].slice().buffer
	}))
})
afterEach(() => vi.unstubAllGlobals())

const shapeOf = (batch: TestBatch) => batch.geometry as TestGeometry
const assets = { modelUrl: (src: string) => src, levelsOf: () => undefined }
const wait = async () => {
	for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

function world(model: string, more: Partial<MapDoodad> = {}, options: Partial<ConstructorParameters<typeof SceneryView>[2]> = {}) {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [10, 20, -10], target: [10, 0, 10] })
	const view = new SceneryView(renderer, { heightAt: () => 1 }, { assets, ...options })
	view.set([{ id: 1, model, x: 10, z: 10, yaw: 0, scale: [1, 1, 1], name: 'way', gate: true, radius: 2, ...more }])
	const live = (casts: boolean) => renderer.live((batch) => batch.count > 0 && !!batch.options.castsShadows === casts)
	return {
		renderer,
		view,
		live,
		/** Frames of a twentieth of a second */
		play(seconds: number) {
			for (let i = 0; i < Math.round(seconds * 20); i++) {
				view.frame(0.05)
				renderer.frame()
			}
		},
		/** How far the leaf's free edge is from where the beam stands, along the way through it, in the view or the shadows */
		swung(casts = false) {
			let far = 0
			for (const batch of live(casts)) {
				const { positions } = shapeOf(batch).data
				const m = batch.matrices
				for (let i = 0; i < positions.length; i += 3)
					far = Math.max(far, Math.abs(m[2] * positions[i] + m[6] * positions[i + 1] + m[10] * positions[i + 2] + m[14] - 10))
			}
			return far
		},
		height: () => Math.max(...live(false).map((batch) => batch.matrices[13]))
	}
}

describe('the clip a gate opens by', () => {
	it('moves the parts its nodes hold, from where they stand as made; the rest stands still', () => {
		const opened = openGlb(disk['swings.glb'].slice().buffer)
		const swing = swingOf(opened)!
		expect([swing.parts, swing.partOf(0), swing.partOf(1), swing.shuts, swing.seconds('open')]).toEqual([1, 0, 1, false, 2])
		expect(parseGlb(opened).pieces).toHaveLength(1)
		expect(
			parseGlb(opened, swing.partOf)
				.pieces.map((piece) => piece.part ?? 0)
				.sort()
		).toEqual([0, 1])
		const matrix = new Float32Array(16)
		swing.pose('open', 0, matrix)
		Array.from(matrix).forEach((value, i) => expect(value).toBeCloseTo(i % 5 === 0 ? 1 : 0, 5))
		// wide open: the hinge (at x 2, mirrored) where it was, the free edge a leaf's width along the way through
		swing.pose('open', 1, matrix)
		const at = (x: number, z: number) => [matrix[0] * x + matrix[8] * z + matrix[12], matrix[2] * x + matrix[10] * z + matrix[14]]
		expect(at(2, 0)[0]).toBeCloseTo(2, 5)
		expect(at(2, 0)[1]).toBeCloseTo(0, 5)
		expect(at(0, 0)[0]).toBeCloseTo(2, 5)
		expect(Math.abs(at(0, 0)[1])).toBeCloseTo(2, 5)
	})

	it('is none where the file has none by the name, or one that moves nothing', () => {
		for (const clips of [[], [{ name: 'idle', seconds: 1 }], [{ name: 'open', seconds: 1, still: true }]])
			expect(swingOf(openGlb(gate(clips).buffer as ArrayBuffer))).toBeUndefined()
	})

	it('gives the gate as it stands wide open to what is tried by numbers', async () => {
		const models = new SceneryModels(createTestRenderer(), assets)
		const shape = openShape(await models.load('swings.glb#open'))
		expect(shape.max[2] - shape.min[2]).toBeGreaterThan(2)
		models.dispose()
	})
})

describe('a gate the rules open', () => {
	it('turns its leaf as its clip goes, holds it, and goes back as it shuts', async () => {
		const { view, play, swung, live } = world('swings.glb')
		await wait()
		play(0.1)
		expect(swung()).toBeCloseTo(0.5, 5)
		const shut = live(false)
		view.openGate('way', true)
		play(1)
		// (half of a quarter turn: a leaf's width times its sine)
		expect(swung()).toBeGreaterThan(1.3)
		expect(swung()).toBeLessThan(1.6)
		play(1.1)
		expect(swung()).toBeCloseTo(2, 1)
		play(3)
		expect(swung()).toBeCloseTo(2, 1)
		view.openGate('way', false)
		play(1)
		expect(swung()).toBeLessThan(1.6)
		play(1.1)
		// shut: the batch it was drawn by before, and that alone
		expect(swung()).toBeCloseTo(0.5, 5)
		expect(live(false)).toEqual(shut)
		view.dispose()
	})

	it('is turned round where it is when it is shut on its way', async () => {
		const { view, play, swung } = world('both.glb')
		await wait()
		play(0.1)
		view.openGate('way', true)
		play(1)
		const half = swung()
		view.openGate('way', false)
		play(0.05)
		expect(Math.abs(swung() - half)).toBeLessThan(0.15)
		play(1.1)
		expect(swung()).toBeCloseTo(0.5, 5)
		view.dispose()
	})

	it('shuts by a clip of its own where the file has one, in the time that takes', async () => {
		const { view, play, swung } = world('both.glb', { open: true })
		await wait()
		play(0.1)
		expect(swung()).toBeCloseTo(2, 1)
		view.openGate('way', false)
		play(0.5)
		expect(swung()).toBeGreaterThan(1.3)
		play(0.55)
		expect(swung()).toBeCloseTo(0.5, 5)
		view.dispose()
	})

	it('casts its shadow with what moves while it does, and with what stands still at both ends', async () => {
		const { view, play, swung, live } = world('swings.glb')
		await wait()
		play(0.1)
		const moving = () => live(true).map((batch) => !!batch.options.moving)
		expect(moving()).toEqual([false])
		view.openGate('way', true)
		play(1)
		expect(moving()).toEqual([true, true])
		expect(swung(true)).toBeCloseTo(swung(), 5)
		play(1.2)
		expect(moving()).toEqual([false, false])
		expect(swung(true)).toBeCloseTo(2, 1)
		// open and still: nothing is told of it any more
		const told = live(true).map((batch) => batch.touched)
		play(1)
		expect(live(true).map((batch) => batch.touched)).toEqual(told)
		view.dispose()
	})

	it('stands open at once where the map or the save has it open', async () => {
		const { view, play, swung } = world('swings.glb', { open: true })
		await view.prepare()
		play(0.05)
		expect(swung()).toBeCloseTo(2, 1)
		view.dispose()
		// and where the rules opened it before anything was drawn
		const late = world('swings.glb')
		late.view.openGate('way', true)
		await late.view.prepare()
		late.play(0.05)
		expect(late.swung()).toBeCloseTo(2, 1)
		late.view.dispose()
	})

	it('goes down into the ground where its model has no such clip, and comes up again', async () => {
		const { view, play, height, live } = world('none.glb')
		await wait()
		play(0.1)
		expect(height()).toBeCloseTo(1)
		view.openGate('way', true)
		play(0.75)
		expect(height()).toBeLessThan(0)
		expect(height()).toBeGreaterThan(-2)
		expect(live(true).every((batch) => batch.options.moving)).toBe(true)
		play(1)
		// 95 % of its four cells
		expect(height()).toBeCloseTo(1 - 3.8)
		expect(live(true).every((batch) => !batch.options.moving)).toBe(true)
		view.openGate('way', false)
		play(1.6)
		expect(height()).toBeCloseTo(1)
		view.dispose()
	})

	it('is never drawn as the picture of it shut', async () => {
		const { view, play, swung } = world('swings.glb', { open: true }, { detail: { map: { levels: [{}, { from: 5, draw: 'impostor' }] } } })
		await wait()
		play(0.5)
		expect(view.stats.pictures).toBe(0)
		expect(swung()).toBeCloseTo(2, 1)
		view.dispose()
	})

	it('is another’s business by another name, and nothing to a doodad that is no gate', async () => {
		const { view, play, swung } = world('swings.glb')
		view.add({ id: 2, model: 'swings.glb', x: 30, z: 10, yaw: 0, scale: [1, 1, 1], name: 'arch' })
		await wait()
		play(0.1)
		const { version } = view
		view.openGate('arch', true)
		view.openGate('nowhere', true)
		play(1)
		expect(view.version).toBe(version)
		expect(swung()).toBeCloseTo(0.5, 5)
		view.dispose()
	})

	it('keeps each gate’s leaves its own as others come and go', async () => {
		const { view, play, live } = world('swings.glb', { open: true })
		for (let id = 2; id < 14; id++)
			view.add({ id, model: 'swings.glb', x: 10 + id * 6, z: 10, yaw: 0, scale: [1, 1, 1], name: `way ${id}`, gate: true, open: id !== 5, radius: 2 })
		await wait()
		play(0.1)
		view.remove(1)
		play(0.1)
		// every leaf stands with its beam: the hinge two cells to the side of the gate's middle
		const [beam, leaf] = [...live(false)]
			.filter((batch) => batch.count === 11)
			.sort((a, b) => shapeOf(b).data.positions[4] - shapeOf(a).data.positions[4])
		for (let i = 0; i < 11; i++) {
			const m = leaf.matrices.subarray(i * 16)
			expect(m[0] * 2 + m[12]).toBeCloseTo(beam.matrices[i * 16 + 12] + 2, 4)
		}
		view.dispose()
	})
})

describe('a gate under the pointer', () => {
	it('is its leaves where they stand once it opens: the way through is free', async () => {
		const { view, play } = world('swings.glb')
		const index = new PickIndex()
		const picks = new SceneryPicks(index, view, { heightAt: () => 1 })
		await wait()
		play(0.1)
		picks.sync()
		/** Straight along the way through the gate, at the leaf's height, half a leaf to the side */
		const through = { origin: { x: 11, y: 2.5, z: -5 }, direction: { x: 0, y: 0, z: 1 } }
		expect(index.rayHit(through)).toMatchObject({ kind: 'doodad', id: 1 })
		view.openGate('way', true)
		picks.sync()
		expect(index.rayHit(through)).toBeUndefined()
		// the beam over it stands where it stood
		expect(index.rayHit({ ...through, origin: { ...through.origin, y: 4.5 } })).toMatchObject({ kind: 'doodad', id: 1 })
		view.openGate('way', false)
		picks.sync()
		expect(index.rayHit(through)).toMatchObject({ kind: 'doodad', id: 1 })
		picks.dispose()
		view.dispose()
	})
})

describe('a gate’s model saved while it stands open', () => {
	it('is drawn open from the new file, the old one’s triangles let go of', async () => {
		const { renderer, view, play, swung, live } = world('swings.glb', { open: true })
		await wait()
		play(0.1)
		const before = live(false)
		disk['swings.glb'] = gate([{ name: 'open', seconds: 1 }])
		await view.reload(['swings.glb'])
		await wait()
		play(0.1)
		expect(swung()).toBeCloseTo(2, 1)
		expect(before.every((batch) => batch.disposed && shapeOf(batch).disposed)).toBe(true)
		expect(renderer.live().every((batch) => !shapeOf(batch).disposed)).toBe(true)
		view.dispose()
	})
})
