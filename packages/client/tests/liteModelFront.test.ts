/**
 * The rest of the lite twin of `modelFront.test.ts` (`litePreviews` has the camera of a picture on +Z): which way a
 * model faces and which way is up on the renderer of our own. A KayKit knight read by the units' reader
 * (`lite/units/gltfSkin.ts`, its parts by name) faces +Z: its visor on the +Z side of its cape. A file made Z-up is
 * stood upright where a unit is drawn of it (`ModelDef.up`: `UnitBodies.body`, the matrix a unit's model is placed
 * under, a quarter turn back about x), one that says nothing left as it is. Which way a file is up is the client's
 * own reading (`modelAnatomy`, no Babylon): by its bounds, through its nodes' turns, as its maker says; looks.json
 * keeps a model's up axis and refuses another (the client's reader, which lite reads with).
 *
 * Obsolete on lite: the rows of a picture turned over (`topRowFirst`: Babylon's `readPixels` gives the bottom row
 * first, as GL does): the renderer's copy of a picture comes top row first (WebGPU's), unpacked as it is
 * (`unpackRows`, `litePreviews`).
 */
import { LocalSession } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { ModelDef } from '#client/client/looks'
import { readLooksEntry } from '#client/client/looksFile'
import { modelAnatomy, upAxisOf } from '#client/client/modelAnatomy'
import { parseSkinnedGlb } from '#client/lite/units/gltfSkin'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { art, keptRenderer } from './liteUnitsStage'

/** A GLB of one box `size` across (x, y, z), its node turned or not, with the file's own say on `asset` */
function box(size: [number, number, number], options: { rotation?: number[]; extras?: object } = {}): Uint8Array {
	const [x, y, z] = size.map((each) => each / 2)
	const corners = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => [i * x, j * y, k * z])))
	const positions = new Float32Array(corners.flat())
	const indices = new Uint16Array([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5])
	const json = {
		asset: { version: '2.0', ...(options.extras && { extras: options.extras }) },
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: [{ name: 'box', mesh: 0, ...(options.rotation && { rotation: options.rotation }) }],
		meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
		accessors: [
			{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-x, -y, -z], max: [x, y, z] },
			{ bufferView: 1, componentType: 5123, count: indices.length, type: 'SCALAR' }
		],
		bufferViews: [
			{ buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
			{ buffer: 0, byteOffset: positions.byteLength, byteLength: indices.byteLength }
		],
		buffers: [{ byteLength: positions.byteLength + indices.byteLength }]
	}
	const bin = new Uint8Array(positions.byteLength + indices.byteLength)
	bin.set(new Uint8Array(positions.buffer), 0)
	bin.set(new Uint8Array(indices.buffer), positions.byteLength)
	const pad = (bytes: Uint8Array, fill: number) => {
		const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill)
		out.set(bytes)
		return out
	}
	const text = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20)
	const body = pad(bin, 0)
	const file = new Uint8Array(12 + 8 + text.length + 8 + body.length)
	const view = new DataView(file.buffer)
	view.setUint32(0, 0x46546c67, true)
	view.setUint32(4, 2, true)
	view.setUint32(8, file.length, true)
	view.setUint32(12, text.length, true)
	view.setUint32(16, 0x4e4f534a, true)
	file.set(text, 20)
	view.setUint32(20 + text.length, body.length, true)
	view.setUint32(24 + text.length, 0x004e4942, true)
	file.set(body, 28 + text.length)
	return file
}

const jsonOf = (file: Uint8Array) => JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + new DataView(file.buffer).getUint32(12, true))))

describe('which way a model faces on lite (modelFront.test.ts)', () => {
	it('a KayKit knight faces +Z: its visor is on the +Z side of its cape', () => {
		const knight = parseSkinnedGlb(art('characters/models/characters/knight.glb'), { merge: false })
		const middleZ = (part: string) => {
			const pieces = knight.pieces.filter((piece) => piece.part === part)
			expect(pieces.length).toBeGreaterThan(0)
			let sum = 0
			let count = 0
			for (const piece of pieces)
				for (let i = 2; i < piece.positions.length; i += 3) {
					sum += piece.positions[i]
					count++
				}
			return sum / count
		}
		expect(middleZ('Knight_HelmetVisor')).toBeGreaterThan(middleZ('Knight_Cape') + 0.3)
	})
})

describe('which way is up on lite (modelFront.test.ts)', () => {
	it('tells a tall file from a Z-up one by its bounds, through its nodes’ turns, and as its maker says', () => {
		expect(upAxisOf(jsonOf(box([1, 3, 1])))).toBe('y')
		expect(upAxisOf(jsonOf(box([1, 1, 3])))).toBe('z')
		expect(modelAnatomy(box([1, 1, 3]).buffer as ArrayBuffer).up).toBe('z')
		expect(modelAnatomy(box([1, 3, 1]).buffer as ArrayBuffer).up).toBe('y')
		const half = Math.SQRT1_2
		expect(upAxisOf(jsonOf(box([1, 1, 3], { rotation: [-half, 0, 0, half] })))).toBe('y')
		expect(upAxisOf(jsonOf(box([1, 3, 1], { rotation: [-half, 0, 0, half] })))).toBe('z')
		expect(upAxisOf(jsonOf(box([1, 3, 1], { extras: { up: 'Z' } })))).toBe('z')
		expect(upAxisOf(jsonOf(box([1, 1, 3], { extras: { upAxis: '+Y' } })))).toBe('y')
	})

	it('stands a Z-up model upright where a unit is drawn of it, and leaves one that says nothing as it is', async () => {
		const KNIGHT: ModelDef = { src: 'characters/knight.glb', scale: 1 }
		const looks: Record<string, UnitVisual> = {}
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const view = new UnitsView(keptRenderer().renderer, {
			ground: session.terrain,
			state,
			visualOf: (entity) => looks[entity.id],
			assets: { modelUrl: (src) => src },
			aspect: () => 1.5,
			baked: false
		})
		const lying = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const upright = world.spawn('soldier', PLAYER, { x: 24, z: 20 })
		looks[lying.id] = { height: 1.8, shapes: [], model: KNIGHT }
		looks[upright.id] = { height: 1.8, shapes: [], model: { ...KNIGHT, up: 'z' } }
		const tick = (dt = 1 / 20) => {
			for (const taken of session.update(dt)) view.sync(state.apply(taken))
			view.frame(session.alpha, dt)
		}
		tick()
		await view.prepare([KNIGHT, { ...KNIGHT, up: 'z' }])
		tick()
		const local = (id: number) => (view as unknown as { records: Map<number, { body: { local: Float32Array } }> }).records.get(id)!.body.local
		/** Where the model's own +Z (a Z-up file's top) goes under it */
		const top = (m: Float32Array) => [m[8], m[9], m[10]].map((value) => Math.round(value * 1000) / 1000 + 0)
		expect(top(local(lying.id))).toEqual([0, 0, 1])
		// the file's top is the unit's top, not its bottom
		expect(top(local(upright.id))).toEqual([0, 1, 0])
	})
})

describe('looks.json (modelFront.test.ts)', () => {
	it('keeps a model up axis, and refuses another', () => {
		expect(readLooksEntry({ height: 1, model: { src: 'a.glb', scale: 1, up: 'z' } }).model?.up).toBe('z')
		expect(readLooksEntry({ height: 1, model: { src: 'a.glb', scale: 1 } }).model?.up).toBeUndefined()
		expect(() => readLooksEntry({ height: 1, model: { src: 'a.glb', scale: 1, up: 'x' } })).toThrow(/up/)
	})
})
