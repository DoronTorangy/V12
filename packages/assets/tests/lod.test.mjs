/**
 * The lighter levels of models (`scripts/lod.mjs`): a level a part of the triangles, beside its model, its materials kept
 * by name and its pictures left out; a flat-shaded model simplified and shaded flat again; a skinned one keeping its one
 * skin and its joints, its clips left out; what is too small, or saves too little, made no level of; and the manifest
 * putting them with their model
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { afterEach, describe, expect, it } from 'vitest'
import { PACKAGE, readGlb, readGroups } from '../scripts/lib.mjs'
import { levelFile, models, SMALLEST, trianglesOf, writeLevels } from '../scripts/lod.mjs'

const made = []
const scratch = () => {
	const where = mkdtempSync(join(tmpdir(), 'v12-lod-'))
	made.push(where)
	return where
}
afterEach(() => made.splice(0).forEach((where) => rmSync(where, { recursive: true, force: true })))
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)

/**
 * A hill of `n` by `n` quads, wavy so its simplification has something to keep: smooth (shared corners, one normal
 * each, UVs), flat (each face its own corners, no picture, as low-poly packs are) or in pieces (each quad its own corners
 * and its own piece of the picture, as a wall of bricks is); one that `shines` gives light
 */
async function hill(file, n, { flat = false, pieces = false, shines = false } = {}) {
	const document = new Document()
	const buffer = document.createBuffer()
	const height = (x, z) => Math.sin(x * 0.4) * Math.cos(z * 0.3) * 0.5
	const positions = []
	const uvs = []
	const indices = []
	if (pieces)
		for (let z = 0; z < n; z++)
			for (let x = 0; x < n; x++) {
				const a = positions.length / 3
				for (const [i, j] of [
					[0, 0],
					[1, 0],
					[0, 1],
					[1, 1]
				]) {
					positions.push((x + i) / n, height(x + i, z + j), (z + j) / n)
					uvs.push((x + i * 0.8) / n, (z + j * 0.8) / n)
				}
				indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
			}
	for (let z = 0; !pieces && z <= n; z++)
		for (let x = 0; x <= n; x++) {
			positions.push(x / n, height(x, z), z / n)
			uvs.push(x / n, z / n)
		}
	for (let z = 0; !pieces && z < n; z++)
		for (let x = 0; x < n; x++) {
			const a = z * (n + 1) + x
			indices.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2)
		}
	let position = new Float32Array(positions)
	let index = new Uint32Array(indices)
	let normal
	if (flat) {
		// each face its own corners and its own normal
		const corners = []
		const normals = []
		for (let i = 0; i < index.length; i += 3) {
			const [a, b, c] = [index[i], index[i + 1], index[i + 2]].map((k) => position.slice(k * 3, k * 3 + 3))
			const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
			const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
			const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
			const length = Math.hypot(...cross)
			for (const corner of [a, b, c]) {
				corners.push(...corner)
				normals.push(...cross.map((value) => value / length))
			}
		}
		position = new Float32Array(corners)
		normal = new Float32Array(normals)
		index = new Uint32Array(position.length / 3).map((_, i) => i)
	} else normal = new Float32Array(position.length).map((_, i) => (i % 3 === 1 ? 1 : 0))
	const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer)
	const primitive = document
		.createPrimitive()
		.setAttribute('POSITION', accessor('VEC3', position))
		.setAttribute('NORMAL', accessor('VEC3', normal))
		.setIndices(accessor('SCALAR', index))
		.setMaterial(document.createMaterial('Grass').setBaseColorFactor([0.2, 0.6, 0.2, 1]))
	if (shines) primitive.getMaterial().setEmissiveFactor([0.3, 0.3, 0.3])
	if (!flat) {
		primitive.setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(uvs)))
		const picture = document
			.createTexture('grass')
			.setImage(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]))
			.setMimeType('image/png')
		primitive.getMaterial().setBaseColorTexture(picture)
	}
	document.createScene().addChild(document.createNode('hill').setMesh(document.createMesh('hill').addPrimitive(primitive)))
	await io.write(file, document)
	return file
}

/** A fence of `n` planks: boxes with hard edges, each side its own corners, its own normal and its own piece of the picture */
async function planks(file, n) {
	const document = new Document()
	const buffer = document.createBuffer()
	const [positions, normals, uvs, indices] = [[], [], [], []]
	const size = [0.15, 1, 0.05]
	for (let plank = 0; plank < n; plank++)
		for (let axis = 0; axis < 3; axis++)
			for (const side of [-1, 1]) {
				const [u, v] = side > 0 ? [(axis + 1) % 3, (axis + 2) % 3] : [(axis + 2) % 3, (axis + 1) % 3]
				const first = positions.length / 3
				for (const [i, j] of [
					[-1, -1],
					[1, -1],
					[1, 1],
					[-1, 1]
				]) {
					const at = [plank * 0.4, 0, 0]
					at[axis] += side * size[axis]
					at[u] += i * size[u]
					at[v] += j * size[v]
					positions.push(...at)
					normals.push(...[0, 1, 2].map((k) => (k === axis ? side : 0)))
					uvs.push((axis * 2 + (side > 0 ? 1 : 0) + (i + 1) * 0.4) / 6, (j + 1) / 2)
				}
				indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
			}
	const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer)
	const picture = document
		.createTexture('planks')
		.setImage(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]))
		.setMimeType('image/png')
	const primitive = document
		.createPrimitive()
		.setAttribute('POSITION', accessor('VEC3', new Float32Array(positions)))
		.setAttribute('NORMAL', accessor('VEC3', new Float32Array(normals)))
		.setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(uvs)))
		.setIndices(accessor('SCALAR', new Uint32Array(indices)))
		.setMaterial(document.createMaterial('Wood').setBaseColorTexture(picture))
	document.createScene().addChild(document.createNode('fence').setMesh(document.createMesh('fence').addPrimitive(primitive)))
	await io.write(file, document)
	return file
}

describe('npm run lod', () => {
	it('writes a level a part of the triangles beside its model, its material by name and no picture', async () => {
		const file = await hill(join(scratch(), 'hill.glb'), 30)
		const { full, levels } = await writeLevels(file)
		expect(full).toBe(1800)
		expect(levels.map((level) => level.file)).toEqual([levelFile(file, 1), levelFile(file, 2)])
		expect(levels[0].triangles).toBeLessThanOrEqual(full * 0.45)
		expect(levels[1].triangles).toBeLessThan(levels[0].triangles)
		const level = await io.read(levels[0].file)
		expect(
			level
				.getRoot()
				.listMaterials()
				.map((material) => material.getName())
		).toEqual(['Grass'])
		expect(level.getRoot().listTextures()).toEqual([])
		expect(level.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('TEXCOORD_0')).toBeTruthy()
		// what it keeps, written in it, and read back so
		expect(readGlb(new Uint8Array(readFileSync(levels[0].file))).ratio).toBe(0.4)
		// the models are found, their levels not
		expect(models([join(file, '..')])).toEqual([file])
	})

	it('keeps what else a model says of its corners as it says it: whole numbers of its own, as small as they were', async () => {
		const file = await hill(join(scratch(), 'thatched.glb'), 30)
		const document = await io.read(file)
		const [primitive] = document.getRoot().listMeshes()[0].listPrimitives()
		const count = primitive.getAttribute('POSITION').getCount()
		const said = Int16Array.from({ length: count * 4 }, (_, i) => (i % 4 === 3 ? 0 : i % 4 === 2 ? 2 : (i >> 2) * 7))
		primitive.setAttribute('_SURFACE', document.createAccessor().setType('VEC4').setArray(said).setBuffer(document.getRoot().listBuffers()[0]))
		await io.write(file, document)
		const { levels } = await writeLevels(file)
		const kept = (await io.read(levels[0].file)).getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('_SURFACE')
		expect(kept.getArray()).toBeInstanceOf(Int16Array)
		const corners = new Set(Array.from({ length: count }, (_, i) => said.subarray(i * 4, i * 4 + 4).join()))
		for (let i = 0; i < kept.getCount(); i++) expect(corners).toContain(kept.getElement(i, []).join())
	})

	it('simplifies a model shaded flat by where its corners are, and shades it flat again', async () => {
		const file = await hill(join(scratch(), 'rock.glb'), 30, { flat: true })
		const { levels } = await writeLevels(file)
		expect(levels).toHaveLength(2)
		expect(levels[0].triangles).toBeLessThanOrEqual(1800 * 0.45)
		const primitive = (await io.read(levels[0].file)).getRoot().listMeshes()[0].listPrimitives()[0]
		// indexed still, each corner its own, each face's normal its own: flat
		expect(primitive.getIndices()).toBeTruthy()
		expect(primitive.getAttribute('POSITION').getCount()).toBe(primitive.getIndices().getCount())
	})

	it('simplifies across the seams of a model in many pieces, which hold it back', async () => {
		const file = await hill(join(scratch(), 'bricks.glb'), 30, { pieces: true })
		const { full, levels } = await writeLevels(file)
		expect(full).toBe(1800)
		expect(levels).toHaveLength(2)
		expect(levels[0].triangles).toBeLessThanOrEqual(full * 0.45)
		expect(levels[1].triangles).toBeLessThanOrEqual(full * 0.2)
		// only the corners it draws are written
		const primitive = (await io.read(levels[1].file)).getRoot().listMeshes()[0].listPrimitives()[0]
		expect(primitive.getAttribute('POSITION').getCount()).toBeLessThanOrEqual(primitive.getIndices().getCount())
	})

	it('turns no corner away from its face where it joins a hard edge: a plank is not drawn black', async () => {
		const file = await planks(join(scratch(), 'fence.glb'), 60)
		const { levels } = await writeLevels(file, { ratios: [0.4] })
		const primitive = (await io.read(levels[0].file)).getRoot().listMeshes()[0].listPrimitives()[0]
		const [places, normals, corners] = [primitive.getAttribute('POSITION'), primitive.getAttribute('NORMAL'), primitive.getIndices().getArray()]
		let away = 0
		for (let i = 0; i < corners.length; i += 3) {
			const [a, b, c] = [0, 1, 2].map((k) => places.getElement(corners[i + k], []))
			const [u, v] = [b, c].map((to) => to.map((value, k) => value - a[k]))
			const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
			const size = Math.hypot(...face)
			for (let k = 0; size > 1e-9 && k < 3; k++) {
				const normal = normals.getElement(corners[i + k], [])
				if ((normal[0] * face[0] + normal[1] * face[1] + normal[2] * face[2]) / size < 0.2) away++
			}
		}
		expect(away).toBe(0)
	})

	it('never joins a part that shines across its seams: its lit windows keep their own piece of the picture', async () => {
		const folder = scratch()
		// all its seams hold it back, so there is nothing to save: no level, rather than one with its lights smeared
		const lamps = await hill(join(folder, 'lamps.glb'), 30, { pieces: true, shines: true })
		expect((await writeLevels(lamps)).levels).toEqual([])
		// one with no seams in it is simplified as any other
		const lamp = await hill(join(folder, 'lamp.glb'), 30, { shines: true })
		expect((await writeLevels(lamp)).levels[0].triangles).toBeLessThanOrEqual(1800 * 0.45)
	})

	it('keeps a character its one skin and its joints, and leaves its clips out', async () => {
		const folder = scratch()
		const file = join(folder, 'knight.glb')
		cpSync(join(PACKAGE, 'groups/characters/models/characters/knight.glb'), file)
		const { levels } = await writeLevels(file, { ratios: [0.4] })
		const level = (await io.read(levels[0].file)).getRoot()
		expect(level.listSkins()).toHaveLength(1)
		expect(level.listSkins()[0].listJoints().length).toBeGreaterThan(10)
		expect(level.listAnimations()).toEqual([])
		expect(trianglesOf(await io.read(levels[0].file))).toBeLessThan(trianglesOf(await io.read(file)) * 0.5)
	})

	it('thins the face of a character less than its body', async () => {
		const file = join(scratch(), 'knight.glb')
		cpSync(join(PACKAGE, 'groups/characters/models/characters/knight.glb'), file)
		const { levels } = await writeLevels(file, { ratios: [0.4] })
		/** The part of a model's triangles that go with its head */
		const onHead = async (path) => {
			const root = (await io.read(path)).getRoot()
			const joints = root.listSkins()[0].listJoints()
			const parts = root.listMeshes().flatMap((mesh) => mesh.listPrimitives())
			const faces = parts.flatMap((part) => {
				const indices = part.getIndices().getArray()
				const [bones, weights] = [part.getAttribute('JOINTS_0'), part.getAttribute('WEIGHTS_0')]
				return Array.from({ length: indices.length / 3 }, (_, i) => {
					const weight = weights.getElement(indices[i * 3], [])
					return /head/i.test(joints[bones.getElement(indices[i * 3], [])[weight.indexOf(Math.max(...weight))]].getName())
				})
			})
			return faces.filter(Boolean).length / faces.length
		}
		expect(await onHead(levels[0].file)).toBeGreaterThan((await onHead(file)) * 1.1)
	})

	it('makes no level of what is too small, and none that saves too little; and takes away levels made before', async () => {
		const folder = scratch()
		const small = await hill(join(folder, 'pebble.glb'), 8)
		expect(1 * 8 * 8 * 2).toBeLessThan(SMALLEST)
		expect((await writeLevels(small)).levels).toEqual([])
		// a level 3 of an earlier run, with ratios of two levels now
		const file = await hill(join(folder, 'hill.glb'), 30)
		writeFileSync(levelFile(file, 3), 'old')
		await writeLevels(file)
		expect(existsSync(levelFile(file, 3))).toBe(false)
	})

	it('writes the levels beside another path, named by it, where one is said (a shared model’s into a project)', async () => {
		const folder = scratch()
		mkdirSync(join(folder, 'package'), { recursive: true })
		const file = await hill(join(folder, 'package', 'hill.glb'), 30)
		const as = join(folder, 'public', 'models', 'hill.glb')
		writeFileSync(levelFile(file, 1), 'old')
		const { levels } = await writeLevels(file, { as })
		expect(levels.map((level) => level.file)).toEqual([levelFile(as, 1), levelFile(as, 2)])
		expect(existsSync(levelFile(as, 1))).toBe(true)
		// the model's own folder is left as it was
		expect(readFileSync(levelFile(file, 1), 'utf8')).toBe('old')
		expect(existsSync(levelFile(file, 2))).toBe(false)
	})

	it('puts the levels with their model in the manifest, and one with no model is a problem', async () => {
		const root = scratch()
		const folder = join(root, 'groups', 'hills', 'models', 'hills')
		mkdirSync(folder, { recursive: true })
		await writeLevels(await hill(join(folder, 'hill.glb'), 30))
		writeFileSync(
			join(root, 'groups', 'hills', 'group.json'),
			JSON.stringify({ name: 'Hills', credits: [{ files: ['**'], author: 'Me', licence: 'CC0-1.0' }] })
		)
		const { groups, problems } = await readGroups(root)
		expect(problems).toEqual([])
		expect(Object.keys(groups.hills.files)).toEqual(['models/hills/hill.glb'])
		expect(groups.hills.files['models/hills/hill.glb'].levels.map((level) => [level.file, level.ratio])).toEqual([
			['models/hills/hill.lod1.glb', 0.4],
			['models/hills/hill.lod2.glb', 0.15]
		])
		rmSync(join(folder, 'hill.glb'))
		expect((await readGroups(root)).problems.join('\n')).toMatch(/a level of models\/hills\/hill\.glb, which is not there/)
	})
})
