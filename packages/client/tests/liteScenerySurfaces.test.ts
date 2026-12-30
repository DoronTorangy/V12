/**
 * What the scenery is made of, seen from close (`lite/scenery/surfaces.ts`): what a file says of it, a picture made into
 * a layer, that only what says so in a game that has pictures is drawn by the kind that lays them over, that a chunk
 * keeps where each thing lies on them, and that a game that names none draws as it did
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseGlb } from '#client/lite/scenery/gltf'
import { SceneryModels } from '#client/lite/scenery/models'
import { mergeSources, placeDoodad } from '#client/lite/scenery/place'
import { SURFACE_SIZE, Surfaces, surfacesOf, surfaceTexels } from '#client/lite/scenery/surfaces'
import { parseSkinnedGlb } from '#client/lite/units/gltfSkin'
import { UnitModels } from '#client/lite/units/models'
import { PART_SHADOWS } from '#client/lite/units/parts'
import { PoseRows } from '#client/lite/units/pose'
import { UNIT_MODEL, UNIT_MODEL_SURFACED } from '#client/lite/units/shaders'

/** A painted triangle, its corners on the surfaces the file names; `material`'s extras as given */
function triangle(options: { surfaces?: readonly string[]; laid?: readonly number[]; extras?: unknown } = {}): ArrayBuffer {
	const views: { buffer: number; byteOffset: number; byteLength: number }[] = []
	const accessors: { bufferView: number; componentType: number; count: number; type: string }[] = []
	const parts: Uint8Array[] = []
	let at = 0
	const put = (array: Float32Array | Int16Array | Uint16Array | Uint8Array): number => {
		const bytes = new Uint8Array(Math.ceil(array.byteLength / 4) * 4)
		bytes.set(new Uint8Array(array.buffer, array.byteOffset, array.byteLength))
		views.push({ buffer: 0, byteOffset: at, byteLength: array.byteLength })
		parts.push(bytes)
		at += bytes.length
		return views.length - 1
	}
	const accessor = (array: Float32Array | Int16Array | Uint16Array, componentType: number, type: string, count: number): number => {
		accessors.push({ bufferView: put(array), componentType, count, type })
		return accessors.length - 1
	}
	const attributes: Record<string, number> = {
		POSITION: accessor(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 5126, 'VEC3', 3),
		NORMAL: accessor(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 5126, 'VEC3', 3),
		TEXCOORD_0: accessor(new Float32Array([0, 0, 1, 0, 0, 1]), 5126, 'VEC2', 3)
	}
	if (options.laid) attributes._SURFACE = accessor(new Int16Array(options.laid), 5122, 'VEC4', 3)
	const indices = accessor(new Uint16Array([0, 1, 2]), 5123, 'SCALAR', 3)
	const json = {
		asset: { version: '2.0', ...(options.surfaces && { extras: { surfaces: { names: options.surfaces, per: 1024 } } }) },
		scenes: [{ nodes: [0] }],
		nodes: [{ mesh: 0 }],
		meshes: [{ primitives: [{ attributes, indices, material: 0 }] }],
		materials: [{ name: 'paint', pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, extras: options.extras }],
		textures: [{ source: 0 }],
		images: [{ bufferView: put(new Uint8Array([1, 2, 3, 4])), mimeType: 'image/png' }],
		accessors,
		bufferViews: views,
		buffers: [{ byteLength: at }]
	}
	const text = Buffer.from(JSON.stringify(json))
	const said = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
	const head = Buffer.alloc(20)
	head.write('glTF')
	head.writeUInt32LE(2, 4)
	head.writeUInt32LE(28 + said.length + at, 8)
	head.writeUInt32LE(said.length, 12)
	head.write('JSON', 16)
	const bin = Buffer.alloc(8)
	bin.writeUInt32LE(at, 0)
	bin.write('BIN\0', 4)
	return Uint8Array.from(Buffer.concat([head, said, bin, ...parts])).buffer
}

/** Two corners of the first surface, a width and a half across; the third corner half a width down */
const LAID = [0, 0, 0, 0, 1536, 0, 0, 0, 0, 512, 0, 0]
const LOOK = { oak: { picture: 'oak.webp', depth: 0.02 } }
const assets = { modelUrl: (src: string) => src, textureUrl: (path: string) => `textures/${path}`, levelsOf: () => undefined }

function serve(files: Record<string, ArrayBuffer>, missing: readonly string[] = []): string[] {
	const asked: string[] = []
	vi.stubGlobal('fetch', async (url: string) => {
		asked.push(url)
		return {
			ok: !missing.includes(url),
			status: missing.includes(url) ? 404 : 200,
			arrayBuffer: async () => files[url],
			blob: async () => new Blob()
		}
	})
	vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }))
	vi.stubGlobal(
		'OffscreenCanvas',
		class {
			getContext() {
				return { drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(SURFACE_SIZE * SURFACE_SIZE * 8).fill(90) }) }
			}
		}
	)
	return asked
}
afterEach(() => vi.unstubAllGlobals())

describe('what a file says it is made of', () => {
	it('is read where it is whole, and nothing where it is not', () => {
		expect(surfacesOf({ surfaces: { names: ['oak'], per: 1024 } })).toEqual({ names: ['oak'], per: 1024 })
		expect(surfacesOf({ surfaces: { names: ['oak'] } })).toEqual({ names: ['oak'], per: 1 })
		for (const extras of [undefined, {}, { surfaces: {} }, { surfaces: { names: [1] } }, { surfaces: { names: ['oak'], per: 0 } }])
			expect(surfacesOf(extras)).toBeUndefined()
	})

	it('is in widths of its picture, a corner at a time; a file that names none carries none', () => {
		const file = parseGlb(triangle({ surfaces: ['oak'], laid: LAID }))
		expect(file.surfaces).toEqual(['oak'])
		expect(Array.from(file.pieces[0].surfaces!)).toEqual([0, 0, 0, 1.5, 0, 0, 0, 0.5, 0])
		expect(parseGlb(triangle({ laid: LAID })).pieces[0].surfaces).toBeUndefined()
	})
})

describe('a picture made into a layer', () => {
	it('is how much lighter or warmer than its mean each place is, and which way it leans', () => {
		// four across and down: its left half dark, its right half light; its height a step up in the middle
		const size = 4
		const pixels = new Uint8Array(size * size * 8)
		for (let y = 0; y < size; y++)
			for (let x = 0; x < size; x++) {
				pixels.fill(x < 2 ? 50 : 150, (y * 8 + x) * 4, (y * 8 + x) * 4 + 3)
				pixels.fill(x < 2 ? 0 : 255, (y * 8 + 4 + x) * 4, (y * 8 + 4 + x) * 4 + 3)
			}
		const at = (x: number, texels: Uint8Array) => Array.from(texels.subarray(x * 4, x * 4 + 4))
		const deep = surfaceTexels(pixels, size, 0.1)
		expect(at(0, deep)[0]).toBe(64)
		expect(at(3, deep)[0]).toBe(192)
		// (up to the right at the step, down again where it wraps round)
		expect(at(1, deep)[1]).toBeGreaterThan(128)
		expect(at(3, deep)[1]).toBeLessThan(128)
		expect(at(1, deep).slice(2)).toEqual([128, 128])
		expect(at(0, surfaceTexels(pixels, size, 0, 0))).toEqual([128, 128, 128, 128])
	})
})

describe('what is laid over with them', () => {
	it('is drawn by a kind of its own with the layers bound, once their pictures are there', async () => {
		const asked = serve({ house: triangle({ surfaces: ['slate', 'oak'], laid: LAID.map((value, i) => (i % 4 === 2 ? (i === 2 ? 0 : 1) : value)) }) })
		const models = new SceneryModels(createTestRenderer(), assets, undefined, LOOK)
		const model = await models.load('house')
		expect(asked).toContain('textures/oak.webp')
		const [piece] = model.pieces
		expect(piece.look.surfaced).toBe(true)
		// (a surface the game has no picture of is none)
		expect([piece.surfaces![2], piece.surfaces![5]]).toEqual([-1, 0])
		models.dispose()
	})

	it('is only what says so, in a game that names some, and not what sways', async () => {
		const plain = triangle()
		const laid = triangle({ surfaces: ['oak'], laid: LAID })
		const cloth = triangle({ surfaces: ['oak'], laid: LAID, extras: { sway: { much: 0.2, from: 0, to: 1 } } })
		const asked = serve({ plain, laid, cloth })
		const without = new SceneryModels(createTestRenderer(), assets)
		expect((await without.load('laid')).pieces[0].look.surfaced).toBe(false)
		expect(asked).toEqual(['laid'])
		const models = new SceneryModels(createTestRenderer(), assets, undefined, LOOK)
		for (const src of ['plain', 'cloth']) {
			const [piece] = (await models.load(src)).pieces
			expect([piece.look.surfaced, piece.surfaces]).toEqual([false, undefined])
		}
		without.dispose()
		models.dispose()
	})

	it('is drained on dead land as its stuff says, else as its model, else as everything', async () => {
		serve({ house: triangle({ surfaces: ['oak'], laid: LAID }), plain: triangle(), other: triangle() })
		const renderer = createTestRenderer()
		const made: Float32Array[] = []
		const uniforms = renderer.uniforms.bind(renderer)
		renderer.uniforms = (data) => (made.push(data), uniforms(data))
		const models = new SceneryModels(renderer, assets, undefined, LOOK, {
			of: { oak: { light: [0.5, 0.25, 0.125], much: 1 }, plain: { light: [0.25, 0.25, 0.25], much: 0.5 } }
		})
		const dyingOf = async (src: string) => {
			made.length = 0
			await models.load(src)
			return Array.from(made[0])
		}
		const house = await dyingOf('house')
		expect(house[11]).toBe(-1)
		const layer = Object.keys(LOOK).indexOf('oak')
		expect(house.slice(12 + layer * 4, 16 + layer * 4)).toEqual([0.5, 0.25, 0.125, 1])
		expect(house.at(-1)).toBe(-1)
		expect((await dyingOf('plain')).slice(8)).toEqual([0.25, 0.25, 0.25, 0.5])
		expect((await dyingOf('other')).slice(8)).toEqual([0, 0, 0, -1])
		models.dispose()
	})

	it('is drawn though a picture could not be had, and a lighter level that says nothing lies on none', async () => {
		serve({ house: triangle({ surfaces: ['oak'], laid: LAID }), light: triangle() }, ['textures/oak.webp'])
		const models = new SceneryModels(createTestRenderer(), assets, undefined, LOOK)
		const full = await models.load('house')
		const light = await models.load('light', full)
		expect(light.pieces[0].look).toBe(full.pieces[0].look)
		expect(Array.from(light.pieces[0].surfaces!)).toEqual([0, 0, -1, 0, 0, -1, 0, 0, -1])
		models.dispose()
	})

	it('is a hall of the units’ view the same: a kind of its own, one stream more, and no other than before without surfaces', async () => {
		const laid = triangle({ surfaces: ['slate', 'oak'], laid: LAID.map((value, i) => (i % 4 === 2 ? 1 : value)) })
		expect(Array.from(parseSkinnedGlb(laid, { rigid: 32 }).pieces[0].surfaces!)).toEqual([0, 0, 1, 1.5, 0, 1, 0, 0.5, 1])
		serve({ hall: laid, plain: triangle() })
		vi.stubGlobal('ImageData', class {})
		const kindOf = (set: unknown): unknown => (set as { batch: { material: { kind: unknown } } }).batch.material.kind
		const capacity = { skeletons: 1, copies: 1, shadows: PART_SHADOWS }
		const renderer = createTestRenderer()
		const surfaces = Surfaces.shared(renderer, LOOK, assets.textureUrl)!
		expect(Surfaces.shared(renderer, { ...LOOK }, assets.textureUrl)).toBe(surfaces)
		const models = new UnitModels(renderer, assets, new PoseRows(renderer), capacity, surfaces)
		const hall = await models.load({ src: 'hall', scale: 1 })
		expect(hall.pieces[0].surfaced).toBe(true)
		expect(kindOf(hall.sets(false, '')[0])).toBe(UNIT_MODEL_SURFACED)
		expect(kindOf((await models.load({ src: 'plain', scale: 1 })).sets(false, '')[0])).toBe(UNIT_MODEL)
		const without = new UnitModels(renderer, assets, new PoseRows(renderer), capacity)
		expect(kindOf((await without.load({ src: 'hall', scale: 1 })).sets(false, '')[0])).toBe(UNIT_MODEL)
		// (let go of by the last of those that draw with them)
		surfaces.dispose()
		expect(surfaces.resource).toBeDefined()
		surfaces.dispose()
		expect(surfaces.resource).toBeUndefined()
	})

	it('keeps where it lies where doodads are merged into a chunk', () => {
		const place = (id: number, x: number) => {
			const out = new Float32Array(16)
			placeDoodad({ id, model: 'house', x, z: 0, yaw: 0, scale: [1, 1, 1] } as MapDoodad, 0, 1, out)
			return out
		}
		const source = { part: 0, positions: new Float32Array(9), normals: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) }
		const merged = mergeSources([1, 2].map((id) => ({ ...source, id, place: place(id, id), surfaces: new Float32Array(9).fill(id) })))
		expect(Array.from(merged.surfaces!)).toEqual([...Array<number>(9).fill(1), ...Array<number>(9).fill(2)])
	})
})
