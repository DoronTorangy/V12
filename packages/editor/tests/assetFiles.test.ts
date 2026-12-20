/**
 * The dev server's part of the asset browser: what a game's folder and the shared ones hold, files taken in where
 * their kind goes with `assets.json` written again, sounds as takes, models made smaller, and what uses an asset
 */
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answerAssets, compressPlan, kindOf, manifestOf, pictureEncoder } from '../plugin/assetFiles'

// (counts the threads made: the work of a model is not done on the dev server's own)
const threads = vi.hoisted(() => ({ made: 0 }))
vi.mock('node:worker_threads', async (original) => {
	const real = await original<typeof import('node:worker_threads')>()
	return {
		...real,
		Worker: class extends real.Worker {
			constructor(...args: ConstructorParameters<typeof real.Worker>) {
				super(...args)
				threads.made++
			}
		}
	}
})

let root: string
const bytes = (text: string) => new TextEncoder().encode(text)
const game = join('public', 'games', 'test')
const manifest = async () => JSON.parse(await readFile(join(root, game, 'assets.json'), 'utf8'))

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'vg-assets-'))
	await mkdir(join(root, game), { recursive: true })
	await mkdir(join(root, 'public/models/units'), { recursive: true })
	await writeFile(join(root, 'public/models/units/knight.glb'), 'shared')
	await mkdir(join(root, 'src/games/test'), { recursive: true })
	await writeFile(join(root, 'src/games/test/view.ts'), "export const sound = 'hit'\nconst model = { src: 'units/lich.glb' }\n")
})
afterEach(() => rm(root, { recursive: true, force: true }))

/** A model with one triangle, twice the same */
async function model(): Promise<Uint8Array> {
	const document = new Document()
	const buffer = document.createBuffer()
	const position = () =>
		document
			.createAccessor()
			.setType('VEC3')
			.setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]))
			.setBuffer(buffer)
	const scene = document.createScene()
	for (let i = 0; i < 2; i++) {
		const primitive = document.createPrimitive().setAttribute('POSITION', position())
		scene.addChild(document.createNode().setMesh(document.createMesh().addPrimitive(primitive)))
	}
	return new NodeIO().writeBinary(document)
}

describe('the kinds of asset', () => {
	it('are told by the folder they are in and the file they are', () => {
		expect(kindOf('models/units/lich.glb')).toBe('model')
		expect(kindOf('models/animations/walk.anim.glb')).toBe('animation')
		expect(kindOf('sounds/hit_2.mp3')).toBe('sound')
		expect(kindOf('sounds/music/theme.mp3')).toBe('music')
		expect(kindOf('textures/grass.png')).toBe('texture')
		expect(kindOf('models/lich.fbx')).toBeUndefined()
		expect(kindOf('sounds/deep/hit.mp3')).toBeUndefined()
	})

	it('make the manifest, keeping what it said that is not a list of files', () => {
		const files = ['sounds/hit_1.mp3', 'sounds/hit_2.mp3', 'sounds/chime.mp3', 'sounds/music/theme.mp3', 'models/a.glb', 'textures/t.png'].map(
			(path) => ({ path, kind: kindOf(path)!, size: 1, modified: 1 })
		)
		expect(manifestOf(files, { note: 'mine', icons: ['gone.png'] })).toEqual({
			note: 'mine',
			sounds: { hit: 2, chime: 1 },
			models: ['a.glb'],
			music: ['theme'],
			textures: ['t.png']
		})
	})

	it("put a model's lighter levels with it, not as models of their own", () => {
		const files = ['models/trees/oak.glb', 'models/trees/oak.lod1.glb', 'models/trees/oak.lod2.glb', 'models/rock.glb'].map((path) => ({
			path,
			kind: kindOf(path)!,
			size: 1,
			modified: 1
		}))
		expect(manifestOf(files)).toEqual({ models: ['trees/oak.glb', 'rock.glb'], levels: { 'trees/oak.glb': 2 } })
	})
})

describe('taking files in', () => {
	it('writes them where their kind goes, and the manifest with them', async () => {
		const put = await answerAssets(root, 'PUT', 'asset?folder=games/test&path=textures/grass.png', { body: bytes('png') })
		expect(put.status).toBe(200)
		expect(await manifest()).toEqual({ textures: ['grass.png'] })
		const list = await answerAssets(root, 'GET', 'assets?folder=games/test')
		const { own, shared } = list.body as { own: { path: string }[]; shared: { path: string; kind: string }[] }
		expect(own.map((file) => file.path)).toEqual(['textures/grass.png'])
		expect(shared).toEqual([expect.objectContaining({ path: 'models/units/knight.glb', kind: 'model' })])
	})

	it('makes a sound by a name there is one more take of it', async () => {
		await answerAssets(root, 'PUT', 'asset?folder=games/test&path=sounds/hit.mp3', { body: bytes('1') })
		const second = await answerAssets(root, 'PUT', 'asset?folder=games/test&path=sounds/hit.mp3', { body: bytes('2') })
		expect(second.body).toMatchObject({ path: 'sounds/hit_2.mp3' })
		expect((await readdir(join(root, game, 'sounds'))).sort()).toEqual(['hit_1.mp3', 'hit_2.mp3'])
		expect(await readFile(join(root, game, 'sounds/hit_1.mp3'), 'utf8')).toBe('1')
		expect((await manifest()).sounds).toEqual({ hit: 2 })
	})

	it('makes a model smaller on the way in, and takes no model that is not one', async () => {
		const file = await model()
		const put = await answerAssets(root, 'PUT', 'asset?folder=games/test&path=models/units/lich.glb', { body: file })
		expect(put.status).toBe(200)
		const { size, before } = put.body as { size: number; before: number }
		expect(size).toBeLessThan(before)
		expect(threads.made).toBe(1)
		const bad = await answerAssets(root, 'PUT', 'asset?folder=games/test&path=models/bad.glb', { body: bytes('not a model') })
		expect(bad.status).toBe(400)
	})

	it('writes nothing outside the game, or of a kind the game does not read', async () => {
		for (const request of [
			'asset?folder=games/test&path=../../evil.png',
			'asset?folder=games/test&path=textures/../../evil.png',
			'asset?folder=../src&path=textures/a.png',
			'asset?folder=games/test&path=models/lich.fbx',
			'asset?folder=games/test&path=script.js'
		]) {
			expect((await answerAssets(root, 'PUT', request, { body: bytes('x') })).status, request).toBe(400)
		}
		expect(await readdir(join(root, game))).toEqual([])
	})
})

describe('renaming and deleting', () => {
	it('says what uses an asset, and keeps the manifest right', async () => {
		await answerAssets(root, 'PUT', 'asset?folder=games/test&path=sounds/hit.mp3', { body: bytes('1') })
		const uses = await answerAssets(root, 'GET', 'uses?folder=games/test&path=sounds/hit.mp3')
		expect(uses.body).toEqual({ uses: ['src/games/test/view.ts'] })
		const renamed = await answerAssets(root, 'POST', 'rename?folder=games/test&path=sounds/hit.mp3&to=sounds/smash.mp3')
		expect(renamed.body).toMatchObject({ path: 'sounds/smash.mp3', uses: ['src/games/test/view.ts'] })
		expect((await manifest()).sounds).toEqual({ smash: 1 })
		const gone = await answerAssets(root, 'DELETE', 'asset?folder=games/test&path=sounds/smash.mp3')
		expect(gone.status).toBe(200)
		expect(await manifest()).toEqual({})
		expect((await answerAssets(root, 'DELETE', 'asset?folder=games/test&path=sounds/smash.mp3')).status).toBe(404)
		// and no empty folder is left behind
		expect(await readdir(join(root, game))).toEqual(['assets.json'])
	})

	it("says what uses a shared model, one of the project's or of a pack's, with no game's folder", async () => {
		expect(await answerAssets(root, 'GET', 'uses?path=models/units/lich.glb')).toEqual({ status: 200, body: { uses: ['src/games/test/view.ts'] } })
		expect((await answerAssets(root, 'GET', 'uses?path=models/units/knight.glb')).body).toEqual({ uses: [] })
		expect((await answerAssets(root, 'GET', 'uses?path=../../evil.glb')).status).toBe(400)
	})
})

describe('the categories of a game’s folder', () => {
	const put = (categories: unknown) =>
		answerAssets(root, 'PUT', 'categories?folder=games/test', {
			body: bytes(typeof categories === 'string' ? categories : JSON.stringify(categories))
		})

	it('are written into its assets.json beside what it lists, and kept when a file comes in', async () => {
		const answer = await put({ 'my-weapons': { name: 'My weapons', files: ['models/blades/*'] } })
		expect(answer.status).toBe(200)
		expect((await manifest()).categories).toEqual({ 'my-weapons': { name: 'My weapons', files: ['models/blades/*'] } })
		await answerAssets(root, 'PUT', 'asset?folder=games/test&path=models/my-weapons/axe.glb', { body: await model() })
		expect(await manifest()).toMatchObject({ models: ['my-weapons/axe.glb'], categories: { 'my-weapons': { name: 'My weapons' } } })
		// none left: no categories at all
		await put({})
		expect((await manifest()).categories).toBeUndefined()
	})

	it('are kept with tags saved at the same moment: one change of assets.json after the other (RV39)', async () => {
		await Promise.all([
			put({ 'my-weapons': { name: 'My weapons', files: ['models/blades/*'] } }),
			answerAssets(root, 'PUT', 'tags?folder=games/test', { body: bytes(JSON.stringify({ 'models/lich.glb': ['undead'] })) })
		])
		expect(await manifest()).toMatchObject({ categories: { 'my-weapons': { name: 'My weapons' } }, tags: { 'models/lich.glb': ['undead'] } })
	})

	it('refuse what assets.json could not keep', async () => {
		expect((await put({ 'My Weapons': {} })).status).toBe(400)
		expect((await put({ swords: { files: 'models/*' } })).status).toBe(400)
		expect((await put([])).status).toBe(400)
		expect((await put('{ not json')).status).toBe(400)
		expect((await answerAssets(root, 'PUT', 'categories', { body: bytes('{}') })).status).toBe(400)
	})
})

describe('a glTF', () => {
	it('is kept whole, one file with its buffer inside it; one naming files beside it is refused, as are its levels', async () => {
		const io = new NodeIO()
		const document = new Document()
		const buffer = document.createBuffer()
		const position = document
			.createAccessor()
			.setType('VEC3')
			.setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]))
			.setBuffer(buffer)
		document
			.createScene()
			.addChild(document.createNode('tri').setMesh(document.createMesh().addPrimitive(document.createPrimitive().setAttribute('POSITION', position))))
		const { json, resources } = await io.writeJSON(document, { basename: 'tri' })
		// naming tri.bin beside it: refused
		const apart = await answerAssets(root, 'PUT', 'asset?folder=games/test&path=models/tri.gltf', { body: bytes(JSON.stringify(json)) })
		expect(apart.status).toBe(400)
		expect(JSON.stringify(apart.body)).toMatch(/naming files beside it \(tri\.bin\)/)
		// whole: kept a glTF, its buffer inside it
		const whole = {
			...json,
			buffers: [{ ...json.buffers![0], uri: `data:application/octet-stream;base64,${Buffer.from(resources['tri.bin']).toString('base64')}` }]
		}
		const put = await answerAssets(root, 'PUT', 'asset?folder=games/test&path=models/tri.gltf', { body: bytes(JSON.stringify(whole)) })
		expect(put.status).toBe(200)
		const kept = JSON.parse(await readFile(join(root, game, 'models/tri.gltf'), 'utf8')) as { buffers: { uri: string }[]; nodes: { name: string }[] }
		expect(kept.buffers[0].uri).toMatch(/^data:application\/octet-stream;base64,/)
		expect(kept.nodes[0].name).toBe('tri')
		expect((await manifest()).models).toEqual(['tri.gltf'])
		// levels are made of a GLB
		const levels = await answerAssets(root, 'POST', 'levels?folder=games/test&path=models/tri.gltf')
		expect(levels.status).toBe(400)
		expect(JSON.stringify(levels.body)).toMatch(/GLB/)
	})
})

describe("a model's levels", () => {
	it('are made where the tools of @v12-engine/assets are, said where they are not, and taken away', async () => {
		await answerAssets(root, 'PUT', 'asset?folder=games/test&path=models/rock.glb', { body: await model() })
		// a project without @v12-engine/assets: what to install, said
		const made = await answerAssets(root, 'POST', 'levels?folder=games/test&path=models/rock.glb')
		expect(made.status).toBe(501)
		expect(JSON.stringify(made.body)).toMatch(/npm install -D @v12-engine\/assets/)
		// levels made before (by npm run lod): listed with the model, then taken away with it staying
		await writeFile(join(root, game, 'models/rock.lod1.glb'), 'far')
		await writeFile(join(root, game, 'models/rock.lod2.glb'), 'farther')
		await answerAssets(root, 'PUT', 'categories?folder=games/test', { body: bytes('{}') })
		expect((await manifest()).levels).toEqual({ 'rock.glb': 2 })
		const removed = await answerAssets(root, 'DELETE', 'levels?folder=games/test&path=models/rock.glb')
		expect(removed.status).toBe(200)
		expect(await readdir(join(root, game, 'models'))).toEqual(['rock.glb'])
		expect((await manifest()).levels).toBeUndefined()
		expect((await manifest()).models).toEqual(['rock.glb'])
	})

	it('of a shared model are made into the project’s own public/models, from its file there or the package’s, and taken away', async () => {
		// what makes them, as @v12-engine/assets's script would: a level beside `as`, named by it
		const asked: { file: string; as?: string }[] = []
		const maker = async () => ({
			async writeLevels(file: string, options: { ratios?: number[]; as?: string } = {}) {
				asked.push({ file, as: options.as })
				const level = (options.as ?? file).replace(/\.glb$/, '.lod1.glb')
				await mkdir(join(level, '..'), { recursive: true })
				await writeFile(level, 'lighter')
				return { full: 2, levels: [{ file: level, triangles: 1 }] }
			}
		})
		const none = async () => undefined
		// the package's knight: its file where the package is, its level into public/models
		await mkdir(join(root, 'package/models/characters'), { recursive: true })
		await writeFile(join(root, 'package/models/characters/knight.glb'), 'packaged')
		const packaged = async () => [
			{
				path: 'models/characters/knight.glb',
				kind: 'model' as const,
				size: 8,
				modified: 0,
				group: 'characters',
				file: join(root, 'package/models/characters/knight.glb')
			}
		]
		const made = await answerAssets(root, 'POST', 'levels?path=models/characters/knight.glb', { packaged, maker })
		expect(made.status).toBe(200)
		expect(made.body).toEqual({ full: 2, levels: [{ path: 'models/characters/knight.lod1.glb', triangles: 1 }] })
		expect(asked).toEqual([{ file: join(root, 'package/models/characters/knight.glb'), as: join(root, 'public/models/characters/knight.glb') }])
		expect(await readFile(join(root, 'public/models/characters/knight.lod1.glb'), 'utf8')).toBe('lighter')
		// the project's own shared knight: from its own file
		const own = await answerAssets(root, 'POST', 'levels?path=models/units/knight.glb', { packaged, maker })
		expect(own.status).toBe(200)
		expect(asked[1]).toEqual({ file: join(root, 'public/models/units/knight.glb'), as: join(root, 'public/models/units/knight.glb') })
		// the package's files are listed without where they are on the disk
		const listed = (await answerAssets(root, 'GET', 'assets', { packaged })).body as { shared: { path: string; file?: string }[] }
		expect(listed.shared.find((file) => file.path === 'models/characters/knight.glb')).not.toHaveProperty('file')
		// no such shared model, not a model, no tools
		expect((await answerAssets(root, 'POST', 'levels?path=models/characters/orc.glb', { packaged, maker })).status).toBe(404)
		expect((await answerAssets(root, 'POST', 'levels?path=sounds/hit.mp3', { packaged, maker })).status).toBe(400)
		expect((await answerAssets(root, 'POST', 'levels?path=models/units/knight.glb', { packaged, maker: none })).status).toBe(501)
		// taken away: the level gone, and the folder it alone was in
		const removed = await answerAssets(root, 'DELETE', 'levels?path=models/characters/knight.glb', { packaged, maker })
		expect(removed.status).toBe(200)
		expect(await readdir(join(root, 'public/models'))).toEqual(['units'])
		expect(await readdir(join(root, 'public/models/units'))).toEqual(['knight.glb', 'knight.lod1.glb'])
	})
})

describe('tags and credits in assets.json', () => {
	it('writes the tags of the game’s own files, cleaned, and lists them with the credits', async () => {
		await writeFile(join(root, game, 'models', 'lich.glb'), 'x').catch(async () => {
			await mkdir(join(root, game, 'models', 'orcs'), { recursive: true })
			await writeFile(join(root, game, 'models', 'lich.glb'), 'x')
		})
		await writeFile(join(root, game, 'models', 'orcs', 'grunt.glb'), 'x')
		await writeFile(
			join(root, game, 'assets.json'),
			JSON.stringify({ credits: { 'models/orcs/': 'An orc smith, CC-BY', 'models/lich.glb': 'A necromancer' } })
		)
		const put = await answerAssets(root, 'PUT', 'tags?folder=games/test', {
			body: bytes(JSON.stringify({ 'models/lich.glb': [' Undead', 'hero', 'undead'], 'models/orcs/grunt.glb': [] }))
		})
		expect(put.status).toBe(200)
		expect((await manifest()).tags).toEqual({ 'models/lich.glb': ['undead', 'hero'] })
		expect((await manifest()).credits).toEqual({ 'models/orcs/': 'An orc smith, CC-BY', 'models/lich.glb': 'A necromancer' })
		const listed = (await answerAssets(root, 'GET', 'assets?folder=games/test')).body as { own: { path: string; tags?: string[]; credit?: string }[] }
		const lich = listed.own.find((file) => file.path === 'models/lich.glb')!
		const grunt = listed.own.find((file) => file.path === 'models/orcs/grunt.glb')!
		expect(lich.tags).toEqual(['undead', 'hero'])
		expect(lich.credit).toBe('A necromancer')
		expect(grunt.credit).toBe('An orc smith, CC-BY')
		expect(grunt.tags).toBeUndefined()
		expect((await answerAssets(root, 'PUT', 'tags?folder=games/test', { body: bytes('[]') })).status).toBe(400)
		expect((await answerAssets(root, 'PUT', 'tags', { body: bytes('{}') })).status).toBe(400)
	})
})

describe('compressing a file of the game’s', () => {
	it('is a model made smaller as on the way in, a picture written again no larger than its kind is drawn, and not a sound or an SVG', () => {
		expect(compressPlan('models/units/lich.glb')).toEqual({ model: true })
		expect(compressPlan('models/tri.gltf')).toEqual({ model: true })
		expect(compressPlan('textures/grass.png')).toEqual({ picture: { format: 'png', most: 2048 } })
		expect(compressPlan('icons/sword.webp')).toEqual({ picture: { format: 'webp', most: 256 } })
		expect(compressPlan('images/title.JPG')).toEqual({ picture: { format: 'jpeg', most: 2048 } })
		expect(compressPlan('sounds/hit.mp3')).toHaveProperty('refused')
		expect(compressPlan('sounds/music/theme.mp3')).toHaveProperty('refused')
		expect(compressPlan('icons/sword.svg')).toHaveProperty('refused')
		expect(compressPlan('notes.txt')).toHaveProperty('refused')
	})

	it('writes a model smaller where it is, its sizes before and after said, and the manifest', async () => {
		// as it was put there by hand, not taken in: its triangle twice
		await mkdir(join(root, game, 'models'), { recursive: true })
		const raw = await model()
		await writeFile(join(root, game, 'models/rock.glb'), raw)
		const touched: string[] = []
		const done = await answerAssets(root, 'POST', 'compress?folder=games/test&path=models/rock.glb', { touched: (file) => touched.push(file) })
		expect(done.status).toBe(200)
		const { before, size, manifest: written } = done.body as { before: number; size: number; manifest?: { models: string[] } }
		expect(before).toBe(raw.length)
		expect(size).toBeLessThan(before)
		expect((await readFile(join(root, game, 'models/rock.glb'))).length).toBe(size)
		expect(written?.models).toEqual(['rock.glb'])
		expect(touched).toEqual([join(root, game, 'models/rock.glb')])
		// again: as small as it was, and nothing written
		const again = await answerAssets(root, 'POST', 'compress?folder=games/test&path=models/rock.glb', { touched: (file) => touched.push(file) })
		expect(again.body).toEqual({ path: 'models/rock.glb', before: size, size })
		expect(touched).toHaveLength(1)
	})

	it('writes a picture only where it came out smaller, with what the encoder is told', async () => {
		await mkdir(join(root, game, 'textures'), { recursive: true })
		await writeFile(join(root, game, 'textures/mud.png'), bytes('a big picture'))
		const told: unknown[] = []
		const smaller = async () => ({
			encode: async (_body: Uint8Array, plan: unknown) => {
				told.push(plan)
				return bytes('small')
			}
		})
		const done = await answerAssets(root, 'POST', 'compress?folder=games/test&path=textures/mud.png', { encoder: smaller })
		expect(done.body).toMatchObject({ path: 'textures/mud.png', before: 13, size: 5 })
		expect(told).toEqual([{ format: 'png', most: 2048 }])
		expect(await readFile(join(root, game, 'textures/mud.png'), 'utf8')).toBe('small')
		const larger = async () => ({ encode: async () => bytes('larger than it was') })
		const kept = await answerAssets(root, 'POST', 'compress?folder=games/test&path=textures/mud.png', { encoder: larger })
		expect(kept.body).toEqual({ path: 'textures/mud.png', before: 5, size: 5 })
		expect(await readFile(join(root, game, 'textures/mud.png'), 'utf8')).toBe('small')
		// no sharp in the project: what to install, said
		const none = await answerAssets(root, 'POST', 'compress?folder=games/test&path=textures/mud.png', { encoder: async () => undefined })
		expect(none.status).toBe(501)
		expect(JSON.stringify(none.body)).toMatch(/npm install -D sharp/)
	})

	it('reads a picture with sharp where it is installed: one as small as it can be is left as it was', async () => {
		expect(await pictureEncoder(root)).toBeDefined()
		// a PNG of one pixel
		const dot = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (char) =>
			char.charCodeAt(0)
		)
		await mkdir(join(root, game, 'icons'), { recursive: true })
		await writeFile(join(root, game, 'icons/dot.png'), dot)
		const done = await answerAssets(root, 'POST', 'compress?folder=games/test&path=icons/dot.png')
		expect(done.status).toBe(200)
		expect((done.body as { size: number }).size).toBeLessThanOrEqual(dot.length)
		const broken = await answerAssets(root, 'POST', 'compress?folder=games/test&path=icons/dot.png', {
			encoder: async () => ({ encode: async () => Promise.reject(new Error('unsupported image format')) })
		})
		expect(broken.status).toBe(400)
	})

	it('takes only a file of the game’s own that is there, of a kind it can make smaller', async () => {
		await mkdir(join(root, game, 'sounds'), { recursive: true })
		await writeFile(join(root, game, 'sounds/hit.mp3'), bytes('1'))
		expect((await answerAssets(root, 'POST', 'compress?folder=games/test&path=sounds/hit.mp3')).status).toBe(400)
		expect((await answerAssets(root, 'POST', 'compress?folder=games/test&path=models/none.glb')).status).toBe(404)
		expect((await answerAssets(root, 'POST', 'compress?path=models/units/knight.glb')).status).toBe(400)
		expect((await answerAssets(root, 'GET', 'compress?folder=games/test&path=models/none.glb')).status).toBe(405)
		await mkdir(join(root, game, 'models'), { recursive: true })
		await writeFile(join(root, game, 'models/bad.glb'), bytes('not a model'))
		expect((await answerAssets(root, 'POST', 'compress?folder=games/test&path=models/bad.glb')).status).toBe(400)
	})
})

describe('a file of clips', () => {
	it('keeps a file of clips as it was written: its keys on its bones, and listed for the game to serve it (E2E plan AN1)', async () => {
		const document = new Document()
		const buffer = document.createBuffer()
		const hips = document.createNode('hips').addChild(document.createNode('toes.l'))
		document.createScene().addChild(hips)
		const sampler = document
			.createAnimationSampler()
			.setInput(
				document
					.createAccessor()
					.setType('SCALAR')
					.setArray(new Float32Array([0, 0.5, 1]))
					.setBuffer(buffer)
			)
			.setOutput(
				document
					.createAccessor()
					.setType('VEC4')
					.setArray(new Float32Array([0, 0, 0, 1, 0.7071068, 0, 0, 0.7071068, 0, 1, 0, 0]))
					.setBuffer(buffer)
			)
		document
			.createAnimation('Slash')
			.addSampler(sampler)
			.addChannel(document.createAnimationChannel().setTargetNode(hips).setTargetPath('rotation').setSampler(sampler))
		const put = await answerAssets(root, 'PUT', 'asset?folder=games/test&path=models/units/lich.clips.glb', {
			body: await new NodeIO().writeBinary(document)
		})
		expect(put.status).toBe(200)
		expect((await manifest()).models).toContain('units/lich.clips.glb')
		const kept = await new NodeIO().read(join(root, game, 'models/units/lich.clips.glb'))
		const [clip] = kept.getRoot().listAnimations()
		expect(clip.getName()).toBe('Slash')
		expect(clip.listChannels()[0].getTargetNode()?.getName()).toBe('hips')
		expect(clip.listChannels()[0].getSampler()?.getOutput()?.getCount()).toBe(3)
	})
})
