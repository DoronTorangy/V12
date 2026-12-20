/**
 * Smaller files (S42): the compress script packs a model's meshes (meshopt) and textures (WebP), which reads back the
 * same; and a game's files are kept by the browser between visits, by address
 * and version
 */
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Document, NodeIO } from '@gltf-transform/core'
import sharp from 'sharp'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { KeptFiles } from '../../../packages/client/src/client/assets'

let folders: string[] = []

/** A model made here, as a modeller's export is: a grid of 10,000 vertices in floats, and a PNG picture on it */
async function model(): Promise<string> {
	const folder = await mkdtemp(join(tmpdir(), 'vg-model-'))
	folders.push(folder)
	const document = new Document()
	const buffer = document.createBuffer()
	const side = 100
	const positions = new Float32Array(side * side * 3)
	const uvs = new Float32Array(side * side * 2)
	const indices = new Uint32Array((side - 1) * (side - 1) * 6)
	for (let z = 0; z < side; z++)
		for (let x = 0; x < side; x++) {
			const i = z * side + x
			positions.set([x / 10, Math.sin(x / 7) * Math.cos(z / 9), z / 10], i * 3)
			uvs.set([x / side, z / side], i * 2)
		}
	let at = 0
	for (let z = 0; z < side - 1; z++)
		for (let x = 0; x < side - 1; x++) {
			const i = z * side + x
			indices.set([i, i + side, i + 1, i + 1, i + side, i + side + 1], at)
			at += 6
		}
	const picture = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#6a4' } })
		.composite([
			{
				input: Buffer.from(new Uint8Array(512 * 512 * 3).map((_, i) => (i * 37) % 251)),
				raw: { width: 512, height: 512, channels: 3 },
				blend: 'overlay'
			}
		])
		.png()
		.toBuffer()
	const texture = document.createTexture('ground').setImage(new Uint8Array(picture)).setMimeType('image/png')
	const primitive = document
		.createPrimitive()
		.setAttribute('POSITION', document.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer))
		.setAttribute('TEXCOORD_0', document.createAccessor().setType('VEC2').setArray(uvs).setBuffer(buffer))
		.setIndices(document.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer))
		.setMaterial(document.createMaterial('ground').setBaseColorTexture(texture))
	document.createScene().addChild(document.createNode('grid').setMesh(document.createMesh('grid').addPrimitive(primitive)))
	const file = join(folder, 'grid.glb')
	await writeFile(file, await new NodeIO().writeBinary(document))
	return file
}
afterEach(async () => {
	for (const folder of folders) await rm(folder, { recursive: true, force: true })
	folders = []
})

describe('the compress script', () => {
	it('packs the meshes and the textures of a model, which reads back with the same in it', async () => {
		const folder = await mkdtemp(join(tmpdir(), 'vg-compress-'))
		folders.push(folder)
		const MODEL = await model()
		const out = join(folder, 'grid.glb')
		execFileSync('node', [join(import.meta.dirname, '../scripts/compress.mjs'), MODEL, out], { stdio: 'pipe' })
		expect((await stat(out)).size).toBeLessThan((await stat(MODEL)).size / 2)
		await MeshoptDecoder.ready
		const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
		const [before, after] = await Promise.all([io.read(MODEL), io.read(out)])
		expect(
			after
				.getRoot()
				.listExtensionsUsed()
				.map((extension) => extension.extensionName)
		).toEqual(expect.arrayContaining(['EXT_meshopt_compression', 'EXT_texture_webp']))
		const vertices = (document: typeof before) =>
			document
				.getRoot()
				.listMeshes()
				.flatMap((mesh) => mesh.listPrimitives())
				.reduce((n, primitive) => n + primitive.getAttribute('POSITION')!.getCount(), 0)
		expect(vertices(after)).toBe(vertices(before))
		expect(
			after
				.getRoot()
				.listTextures()
				.map((texture) => texture.getMimeType())
		).toEqual(['image/webp'])
	})

	it('says what it needs, and what it was asked wrongly', async () => {
		const MODEL = await model()
		const run = (...args: string[]) => {
			try {
				execFileSync('node', [join(import.meta.dirname, '../scripts/compress.mjs'), ...args], { stdio: 'pipe' })
				return ''
			} catch (error) {
				return String((error as { stderr: Buffer }).stderr)
			}
		}
		expect(run(MODEL)).toMatch(/usage: npm run compress/)
		expect(run(MODEL, 'out.glb', '--meshes', 'zip')).toMatch(/--meshes is meshopt, draco or none/)
	})
})

/** The browser's Cache API, as far as files kept use it */
function fakeCaches() {
	const stores = new Map<string, Map<string, Response>>()
	const cache = (name: string) => {
		const store = stores.get(name) ?? new Map<string, Response>()
		stores.set(name, store)
		return {
			match: async (url: string) => store.get(url)?.clone(),
			put: async (url: string, response: Response) => void store.set(url, response)
		}
	}
	return {
		stores,
		api: {
			keys: async () => [...stores.keys()],
			delete: async (name: string) => stores.delete(name),
			open: async (name: string) => cache(name)
		}
	}
}

describe('files kept between visits', () => {
	it('are fetched once a version, kept by address, and let go of when the version is new', async () => {
		const { stores, api } = fakeCaches()
		const global = globalThis as { caches?: unknown }
		const before = global.caches
		global.caches = api
		try {
			const fetched: string[] = []
			const load = async (url: string) => (fetched.push(url), new Response(`data of ${url}`))
			const kept = new KeptFiles('1', load)
			expect(await (await kept.fetch('/models/a.glb')).text()).toBe('data of /models/a.glb')
			expect(await (await kept.fetch('/models/a.glb')).text()).toBe('data of /models/a.glb')
			expect(fetched).toEqual(['/models/a.glb'])
			// what is no address of the network is never kept
			await kept.fetch('blob:x')
			expect(await kept.has('blob:x')).toBe(false)
			// a new version: fetched again, and the one before let go of
			const next = new KeptFiles('2', load)
			await next.fetch('/models/a.glb')
			expect(fetched).toEqual(['/models/a.glb', 'blob:x', '/models/a.glb'])
			expect([...stores.keys()]).toEqual(['vg-files:2'])
		} finally {
			global.caches = before
		}
	})
})
