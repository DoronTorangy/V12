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
 * each, UVs) or flat (each face its own corners, no picture, as low-poly packs are)
 */
async function hill(file, n, { flat = false } = {}) {
	const document = new Document()
	const buffer = document.createBuffer()
	const height = (x, z) => Math.sin(x * 0.4) * Math.cos(z * 0.3) * 0.5
	const positions = []
	const uvs = []
	const indices = []
	for (let z = 0; z <= n; z++)
		for (let x = 0; x <= n; x++) {
			positions.push(x / n, height(x, z), z / n)
			uvs.push(x / n, z / n)
		}
	for (let z = 0; z < n; z++)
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
