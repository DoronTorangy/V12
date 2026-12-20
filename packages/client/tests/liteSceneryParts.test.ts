/**
 * The lite twin of `mergeParts.test.ts`: a model of parts that carry different kinds of data (colours and a skeleton's
 * weights on one, no normals on another) read as one piece of its material (`lite/scenery/gltf.ts` `parseGlb`), as a
 * doodad or a building is drawn: every part's vertices in it, the normals worked out for the part that has none, the
 * weights left out (scenery stands still). The old view made the parts alike for Babylon's merge (`alike`); the lite
 * reader lays every part out the one way to begin with. The colours of a part's vertices (`COLOR_0`) are read, white
 * for a part with none (as `alike` made them), and a plain look is drawn in its material's colour times them (six
 * files of the shared art have them: dungeon/horse_statue, village/blacksmith and their levels).
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseGlb } from '#client/lite/scenery/gltf'
import { SceneryModels } from '#client/lite/scenery/models'

/** A binary glTF of one material and one mesh of these primitives, every accessor floats but the indices */
function glb(primitives: { attributes: Record<string, { data: Float32Array; type: string }>; indices: Uint16Array }[]): ArrayBuffer {
	const chunks: Uint8Array[] = []
	let length = 0
	const bufferViews: object[] = []
	const accessors: object[] = []
	const add = (bytes: Uint8Array, accessor: object) => {
		bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength })
		accessors.push({ bufferView: bufferViews.length - 1, ...accessor })
		chunks.push(bytes)
		length += bytes.byteLength
		const pad = (4 - (length % 4)) % 4
		if (pad) {
			chunks.push(new Uint8Array(pad))
			length += pad
		}
		return accessors.length - 1
	}
	const size: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
	const meshPrimitives = primitives.map((primitive) => {
		const attributes: Record<string, number> = {}
		for (const [name, { data, type }] of Object.entries(primitive.attributes)) {
			const extra = name === 'POSITION' ? { min: [-1, -1, -1], max: [1, 1, 1] } : {}
			attributes[name] = add(new Uint8Array(data.buffer), { componentType: 5126, count: data.length / size[type], type, ...extra })
		}
		const indices = add(new Uint8Array(primitive.indices.buffer), { componentType: 5123, count: primitive.indices.length, type: 'SCALAR' })
		return { attributes, indices, material: 0 }
	})
	const json = {
		asset: { version: '2.0' },
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: [{ mesh: 0 }],
		meshes: [{ primitives: meshPrimitives }],
		materials: [{ name: 'stone', pbrMetallicRoughness: { baseColorFactor: [0.5, 0.5, 0.5, 1] } }],
		buffers: [{ byteLength: length }],
		bufferViews,
		accessors
	}
	let text = new TextEncoder().encode(JSON.stringify(json))
	if (text.length % 4) text = new Uint8Array([...text, ...new Array(4 - (text.length % 4)).fill(0x20)])
	const binary = new Uint8Array(length)
	let at = 0
	for (const chunk of chunks) {
		binary.set(chunk, at)
		at += chunk.byteLength
	}
	const out = new DataView(new ArrayBuffer(12 + 8 + text.length + 8 + length))
	out.setUint32(0, 0x46546c67, true)
	out.setUint32(4, 2, true)
	out.setUint32(8, out.byteLength, true)
	out.setUint32(12, text.length, true)
	out.setUint32(16, 0x4e4f534a, true)
	new Uint8Array(out.buffer).set(text, 20)
	out.setUint32(20 + text.length, length, true)
	out.setUint32(24 + text.length, 0x004e4942, true)
	new Uint8Array(out.buffer).set(binary, 28 + text.length)
	return out.buffer
}

/** A square of two triangles flat on the ground, at a height */
const square = (y: number) => new Float32Array([0, y, 0, 1, y, 0, 1, y, 1, 0, y, 1])
const QUAD = new Uint16Array([0, 2, 1, 0, 3, 2])

describe('the parts of a scenery model (mergeParts.test.ts)', () => {
	it('carrying different kinds of data are read as one piece of their material, every vertex of both', () => {
		const plain = { attributes: { POSITION: { data: square(0), type: 'VEC3' } }, indices: QUAD }
		const coloured = {
			attributes: {
				POSITION: { data: square(1), type: 'VEC3' },
				NORMAL: { data: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), type: 'VEC3' },
				COLOR_0: { data: new Float32Array(16).fill(0.5), type: 'VEC4' },
				JOINTS_0: { data: new Float32Array(16), type: 'VEC4' },
				WEIGHTS_0: { data: new Float32Array(16).fill(0.25), type: 'VEC4' }
			},
			indices: QUAD
		}
		const model = parseGlb(glb([plain, coloured]))
		expect(model.pieces).toHaveLength(1)
		const [piece] = model.pieces
		expect(piece.positions.length / 3).toBe(8)
		expect(piece.indices.length).toBe(12)
		expect(model.triangles).toBe(4)
		// both parts' vertices laid out the one way: positions and normals for each, the second's after the first's
		expect(piece.normals.length).toBe(piece.positions.length)
		expect(Array.from(piece.indices.subarray(6))).toEqual(Array.from(QUAD, (index) => index + 4))
		// the part with no normals given its own: its flat square faces straight up (or down), unit long
		for (let i = 0; i < 4; i++) {
			const [x, y, z] = piece.normals.subarray(i * 3, i * 3 + 3)
			expect(Math.abs(y)).toBeCloseTo(1, 5)
			expect(Math.hypot(x, z)).toBeCloseTo(0, 5)
		}
		// nothing of a skeleton carried: scenery stands still
		expect(Object.keys(piece).every((key) => ['indices', 'material', 'normals', 'positions', 'uvs', 'colours'].includes(key))).toBe(true)
	})

	it('reads the colours of the vertices (COLOR_0), white for a part with none', () => {
		const plain = { attributes: { POSITION: { data: square(0), type: 'VEC3' } }, indices: QUAD }
		const coloured = { attributes: { POSITION: { data: square(1), type: 'VEC3' }, COLOR_0: { data: new Float32Array(16).fill(0.5), type: 'VEC4' } }, indices: QUAD }
		const [piece] = parseGlb(glb([plain, coloured])).pieces
		expect(Array.from(piece.colours!)).toEqual([...new Array(12).fill(1), ...new Array(12).fill(0.5)])
		// (RGB alike; none at all, none read)
		const rgb = { attributes: { POSITION: { data: square(1), type: 'VEC3' }, COLOR_0: { data: new Float32Array(12).fill(0.25), type: 'VEC3' } }, indices: QUAD }
		expect(Array.from(parseGlb(glb([rgb])).pieces[0].colours!)).toEqual(new Array(12).fill(0.25))
		expect(parseGlb(glb([plain])).pieces[0].colours).toBeUndefined()
	})
})

describe('a plain look drawn with the colours of its vertices', () => {
	afterEach(() => vi.unstubAllGlobals())

	it('draws its material’s colour times each vertex’s, merged as its other colours are', async () => {
		const coloured = { attributes: { POSITION: { data: square(1), type: 'VEC3' }, COLOR_0: { data: new Float32Array(16).fill(0.5), type: 'VEC4' } }, indices: QUAD }
		const file = glb([{ attributes: { POSITION: { data: square(0), type: 'VEC3' } }, indices: QUAD }, coloured])
		vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => file }))
		const models = new SceneryModels(createTestRenderer() as never, { modelUrl: (src) => src, levelsOf: () => undefined })
		const model = await models.load('statue.glb')
		const [piece] = model.pieces
		expect(piece.look.plain).toBe(true)
		// the stone's 0.5 alone, then times the vertices' 0.5
		expect(Array.from(piece.colours!.subarray(0, 3))).toEqual([0.5, 0.5, 0.5])
		expect(Array.from(piece.colours!.subarray(12, 15))).toEqual([0.25, 0.25, 0.25])
		models.dispose()
	})

	it('reads them in the shared art that has them', () => {
		const assets = join(dirname(fileURLToPath(import.meta.url)), '../../assets/groups')
		for (const path of ['dungeon/models/dungeon/horse_statue.glb', 'village/models/village/blacksmith.lod2.glb']) {
			const bytes = readFileSync(join(assets, path))
			const model = parseGlb(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
			const tinted = model.pieces.filter((each) => each.colours)
			expect(tinted.length).toBeGreaterThan(0)
			for (const each of tinted) {
				expect(each.colours!.length).toBe(each.positions.length)
				expect(each.colours!.every((value) => value >= 0 && value <= 1)).toBe(true)
			}
		}
	})
})
