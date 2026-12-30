/**
 * `@v12-engine/assets` for a game (`assetsPackage`): its files served where a game's shared ones are while it is
 * developed, behind the project's own; what the game uses copied into a build; the editor listing them with whose
 * they are
 */
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { build, createServer, type ViteDevServer } from 'vite'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { answerAssets } from '../plugin/assetFiles'
import { assetsPackage, packageFiles, usedFiles } from '@v12-engine/client/vite'

/**
 * A package laid out as @v12-engine/assets is (its manifest, its index, its groups' files), made here: the plugin is
 * tested on art of every kind, whatever the real package holds
 */
async function fakePackage(): Promise<string> {
	const folder = await mkdtemp(join(tmpdir(), 'v12-assets-package-'))
	const credit = (author: string) => [{ files: ['**'], author, licence: 'CC0-1.0' }]
	const groups: Record<
		string,
		{ name: string; credits: { author: string; licence: string }[]; files: Record<string, string>; sounds?: Record<string, number> }
	> = {
		characters: {
			name: 'Characters',
			credits: credit('Kay Lousberg'),
			files: {
				'models/units/knight.glb': 'knight',
				'models/units/mage.glb': 'mage',
				'models/units/rogue.glb': 'rogue',
				'models/units/barbarian.glb': 'barbarian',
				'models/units/rig_clips.glb': 'clips'
			}
		},
		buildings: {
			name: 'Buildings',
			credits: credit('Kay Lousberg'),
			files: { 'models/buildings/castle.glb': 'castle', 'models/buildings/tower_catapult.glb': 'tower' }
		},
		nature: {
			name: 'Nature',
			credits: credit('Kay Lousberg'),
			files: { 'models/nature/tree_single_a.glb': 'tree', 'models/nature/rock_single_a.glb': 'rock', 'models/nature/rock_single_b.glb': 'rock b' }
		},
		ground: { name: 'Ground', credits: credit('V12'), files: { 'textures/ground/grass.png': 'grass' } },
		fx: { name: 'Effects', credits: credit('Kenney'), files: { 'textures/fx/smoke.png': 'smoke', 'textures/fx/flame.png': 'flame' } },
		sounds: {
			name: 'Sounds',
			credits: credit('Kenney'),
			files: {
				...Object.fromEntries([1, 2, 3, 4, 5, 6].map((take) => [`sounds/chop_${take}.mp3`, `chop ${take}`])),
				...Object.fromEntries([1, 2, 3, 4, 5].map((take) => [`sounds/clash_${take}.mp3`, `clash ${take}`])),
				'sounds/level_up.mp3': 'level up'
			},
			sounds: { chop: 6, clash: 5, level_up: 1 }
		},
		music: { name: 'Music', credits: credit('cynicmusic'), files: { 'sounds/music/town.mp3': 'town', 'sounds/music/battle.mp3': 'battle' } }
	}
	const kindOf = (path: string) =>
		path.startsWith('models/') ? 'model' : path.startsWith('sounds/music/') ? 'music' : path.startsWith('sounds/') ? 'sound' : 'texture'
	const written: Record<string, unknown> = {}
	for (const [id, group] of Object.entries(groups)) {
		for (const [path, text] of Object.entries(group.files)) {
			await mkdir(dirname(join(folder, 'groups', id, path)), { recursive: true })
			await writeFile(join(folder, 'groups', id, path), text)
		}
		written[id] = {
			name: group.name,
			credits: group.credits,
			files: Object.fromEntries(Object.entries(group.files).map(([path, text]) => [path, { kind: kindOf(path), bytes: text.length, credit: 0 }])),
			...(group.sounds && { sounds: group.sounds })
		}
	}
	// the knight's lighter level (`npm run lod`): put with it, not a file of its own
	await writeFile(join(folder, 'groups/characters/models/units/knight.lod1.glb'), 'knight far')
	;(written.characters as { files: Record<string, object> }).files['models/units/knight.glb'] = {
		kind: 'model',
		bytes: 6,
		credit: 0,
		levels: [{ file: 'models/units/knight.lod1.glb', bytes: 10, ratio: 0.4, triangles: 100 }],
		// its clips in its rig's file, which no game names
		clips: ['models/units/rig_clips.glb']
	}
	await writeFile(join(folder, 'manifest.json'), JSON.stringify({ version: 1, groups: written }))
	await writeFile(
		join(folder, 'index.js'),
		"export const characters = { models: { knight: 'units/knight.glb', mage: 'units/mage.glb', rogue: 'units/rogue.glb', barbarian: 'units/barbarian.glb' } }\n" +
			"export const nature = { models: { treeSingleA: 'nature/tree_single_a.glb', rockSingleA: 'nature/rock_single_a.glb', rockSingleB: 'nature/rock_single_b.glb' } }\n"
	)
	return folder
}

const folder = await fakePackage()
afterAll(() => rm(folder, { recursive: true, force: true }))
const manifest = join(folder, 'manifest.json')
const packaged = JSON.parse(await readFile(manifest, 'utf8')) as { groups: Record<string, { files: Record<string, { bytes: number }> }> }
let root: string
let server: ViteDevServer | undefined

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'v12-assets-plugin-'))
	await mkdir(join(root, 'src'), { recursive: true })
	await mkdir(join(root, 'public/sounds'), { recursive: true })
})
afterEach(async () => {
	await server?.close()
	server = undefined
	await rm(root, { recursive: true, force: true })
})

describe('the files of the package a game takes', () => {
	it('are its groups, or those it names, each with its group, whose it is and the name the index gives it', async () => {
		const all = await packageFiles(root, { manifest })
		expect(all.found).toBe(true)
		const knight = all.files.find((file) => file.path === 'models/units/knight.glb')!
		expect(knight).toMatchObject({ group: 'characters', kind: 'model', credit: expect.stringContaining('CC0-1.0') })
		expect(existsSync(knight.file)).toBe(true)
		expect(all.names.get('models/units/knight.glb')).toEqual(['characters.models.knight'])
		// its level with it, not a file of its own
		expect(knight.levels).toEqual([expect.objectContaining({ path: 'models/units/knight.lod1.glb', ratio: 0.4, bytes: 10 })])
		expect(all.files.some((file) => file.path.includes('.lod'))).toBe(false)
		expect(all.sounds.chop).toBe(6)
		const some = await packageFiles(root, { manifest, groups: ['nature'] })
		expect(new Set(some.files.map((file) => file.group))).toEqual(new Set(['nature']))
		expect(some.sounds).toEqual({})
	})

	it('are none where the package is not installed, and a group it does not have is an error', async () => {
		expect((await packageFiles(root)).found).toBe(false)
		await expect(packageFiles(root, { manifest, groups: ['dragons'] })).rejects.toThrow(/no group "dragons"/)
	})

	it('used are those the code and maps name, by path or by the index, and every sound', async () => {
		await writeFile(
			join(root, 'src/view.ts'),
			"import { characters } from '@v12-engine/assets'\nconst a = characters.models.knight\nconst b = { src: 'buildings/castle.glb' }\n" +
				"const building = (name: string) => ({ src: `buildings/${name}.glb` })\nconst c = building('tower_catapult')\n// a mage, an image, or 'rogue' in a comment\n/** characters.models.barbarian */\n"
		)
		await mkdir(join(root, 'src/maps'), { recursive: true })
		await writeFile(join(root, 'src/maps/field.vgmap.json'), '{"doodads":[{"model":"nature/rock_single_a.glb"}]}')
		const { files, names } = await packageFiles(root, { manifest })
		const used = new Set((await usedFiles(root, files, names)).map((file) => file.path))
		expect(used.has('models/units/knight.glb')).toBe(true)
		// the file its clips are in, with it
		expect(used.has('models/units/rig_clips.glb')).toBe(true)
		expect(used.has('models/buildings/castle.glb')).toBe(true)
		expect(used.has('models/nature/rock_single_a.glb')).toBe(true)
		// a path made from a name: the name in quotes
		expect(used.has('models/buildings/tower_catapult.glb')).toBe(true)
		// a word that is a file's name, not in quotes
		expect(used.has('models/units/mage.glb')).toBe(false)
		// what a comment says
		expect(used.has('models/units/rogue.glb')).toBe(false)
		expect(used.has('models/units/barbarian.glb')).toBe(false)
		expect(used.has('models/nature/rock_single_b.glb')).toBe(false)
		expect(used.has('sounds/chop_1.mp3')).toBe(true)
		// a track, only where it is named: a map's music
		expect(used.has('sounds/music/town.mp3')).toBe(false)
		await writeFile(join(root, 'src/maps/town.vgmap.json'), '{"environment":{"music":["town"]}}')
		const again = new Set((await usedFiles(root, files, names)).map((file) => file.path))
		expect(again.has('sounds/music/town.mp3')).toBe(true)
		expect(again.has('sounds/music/battle.mp3')).toBe(false)
		// a game with effects: every picture of the effects' group, which the client's presets name
		expect(again.has('textures/fx/smoke.png')).toBe(false)
		await writeFile(join(root, 'src/view.ts'), "export const view = { fx: presetFx(['fire']) }")
		const effects = new Set((await usedFiles(root, files, names)).map((file) => file.path))
		expect(effects.has('textures/fx/smoke.png')).toBe(true)
		expect(effects.has('textures/fx/flame.png')).toBe(true)
	})

	it('used are those a template makes the path of, numbered or by name (the examples’ dead trees, missing from a build)', async () => {
		await writeFile(
			join(root, 'src/view.ts'),
			'const rocks = [1, 2].map((n) => ({ src: `nature/rock_single_${n}.glb` }))\n' +
				'const any = (folder: string, name: string) => `${folder}/${name}.glb`\n' +
				'const unit = (name: string) => `units/${name}.glb`\n'
		)
		const { files, names } = await packageFiles(root, { manifest })
		const used = new Set((await usedFiles(root, files, names)).map((file) => file.path))
		expect(used.has('models/nature/rock_single_a.glb')).toBe(true)
		expect(used.has('models/nature/rock_single_b.glb')).toBe(true)
		// its own text says which: the tree is not a rock
		expect(used.has('models/nature/tree_single_a.glb')).toBe(false)
		// a template that says a folder alone, or nothing, says nothing of which files: not every model in it
		expect(used.has('models/units/mage.glb')).toBe(false)
	})
})

describe('while a game is developed', () => {
	const serve = async () => {
		server = await createServer({ root, configFile: false, logLevel: 'silent', plugins: [assetsPackage({ manifest })], server: { port: 0 } })
		await server.listen()
		const address = server.httpServer!.address() as { port: number }
		return (path: string) => fetch(`http://localhost:${address.port}${path}`)
	}

	it('serves the package where a game finds its shared files, the project’s own first', async () => {
		await mkdir(join(root, 'public/models/units'), { recursive: true })
		await writeFile(join(root, 'public/models/units/mage.glb'), 'mine')
		const get = await serve()
		const knight = await get('/models/units/knight.glb')
		expect(knight.status).toBe(200)
		expect(knight.headers.get('content-type')).toBe('model/gltf-binary')
		expect((await knight.arrayBuffer()).byteLength).toBe(packaged.groups.characters.files['models/units/knight.glb'].bytes)
		expect(await (await get('/models/units/mage.glb')).text()).toBe('mine')
		expect((await get('/textures/ground/grass.png')).headers.get('content-type')).toBe('image/png')
		expect((await get('/sounds/chop_1.mp3')).status).toBe(200)
		expect((await get('/models/units/dragon.glb')).status).toBe(404)
	})

	it('serves the package once it is there, when the server started with none (an install linking it)', async () => {
		const away = `${manifest}.away`
		await writeFile(away, await readFile(manifest))
		await rm(manifest)
		try {
			const get = await serve()
			expect((await get('/models/units/knight.glb')).headers.get('content-type')).not.toBe('model/gltf-binary')
			await writeFile(manifest, await readFile(away))
			const knight = await get('/models/units/knight.glb')
			expect(knight.status).toBe(200)
			expect(knight.headers.get('content-type')).toBe('model/gltf-binary')
		} finally {
			if (!existsSync(manifest)) await writeFile(manifest, await readFile(away))
			await rm(away, { force: true })
		}
	})

	it('serves what the package has now: a file added, its manifest written again, with no new server', async () => {
		const get = await serve()
		expect((await get('/models/units/lich.glb')).status).toBe(404)
		await writeFile(join(folder, 'groups/characters/models/units/lich.glb'), 'lich')
		const written = JSON.parse(await readFile(manifest, 'utf8'))
		written.groups.characters.files['models/units/lich.glb'] = { kind: 'model', bytes: 4, credit: 0 }
		await writeFile(manifest, JSON.stringify(written))
		await expect.poll(async () => (await get('/models/units/lich.glb')).status, { timeout: 5000 }).toBe(200)
		expect(await (await get('/models/units/lich.glb')).text()).toBe('lich')
	})

	it('serves the levels of models, and says what they are: the package’s and the project’s own', async () => {
		// a level of the project's own, which says what it keeps in its file
		const json = Buffer.from(JSON.stringify({ asset: { version: '2.0', extras: { lod: { ratio: 0.25 } } } }).padEnd(64, ' '))
		const header = Buffer.alloc(20)
		header.writeUInt32LE(0x46546c67, 0)
		header.writeUInt32LE(2, 4)
		header.writeUInt32LE(20 + json.length, 8)
		header.writeUInt32LE(json.length, 12)
		header.writeUInt32LE(0x4e4f534a, 16)
		await mkdir(join(root, 'public/models/units'), { recursive: true })
		await writeFile(join(root, 'public/models/units/mage.lod1.glb'), Buffer.concat([header, json]))
		const get = await serve()
		expect(await (await get('/models/units/knight.lod1.glb')).text()).toBe('knight far')
		expect(await (await get('/models/levels.json')).json()).toEqual({
			'units/knight.glb': [{ src: 'units/knight.lod1.glb', ratio: 0.4 }],
			'units/mage.glb': [{ src: 'units/mage.lod1.glb', ratio: 0.25 }]
		})
	})

	it('says how many takes each sound has: the project’s and the package’s together, the project’s where both say', async () => {
		await writeFile(join(root, 'public/sounds/sounds.json'), JSON.stringify({ chop: 1, chime: 2 }))
		const get = await serve()
		const sounds = await (await get('/sounds/sounds.json')).json()
		expect(sounds).toMatchObject({ chop: 1, chime: 2, clash: 5, level_up: 1 })
	})
})

describe('a build', () => {
	const built = async (options: Parameters<typeof assetsPackage>[0] = {}) => {
		await writeFile(join(root, 'index.html'), '<script type="module" src="/src/main.ts"></script>')
		await writeFile(join(root, 'src/main.ts'), "export const knight = { src: 'units/knight.glb' }\nexport const grass = 'ground/grass.png'\n")
		const outDir = join(root, 'dist')
		await build({ root, configFile: false, logLevel: 'silent', plugins: [assetsPackage({ manifest, ...options })], build: { outDir } })
		const all: string[] = []
		const walk = async (under: string) => {
			for (const entry of await readdir(join(outDir, under), { withFileTypes: true }))
				if (entry.isDirectory()) await walk(join(under, entry.name))
				else all.push(join(under, entry.name).split('\\').join('/'))
		}
		await walk('')
		return { outDir, files: new Set(all) }
	}

	it('copies what the game uses and every sound, and nothing else of the package', async () => {
		const { outDir, files } = await built()
		expect(files.has('models/units/knight.glb')).toBe(true)
		expect(files.has('textures/ground/grass.png')).toBe(true)
		expect(files.has('models/units/mage.glb')).toBe(false)
		expect(files.has('models/nature/tree_single_a.glb')).toBe(false)
		expect(files.has('sounds/chop_1.mp3')).toBe(true)
		expect(files.has('sounds/music/town.mp3')).toBe(false)
		expect(JSON.parse(await readFile(join(outDir, 'sounds/sounds.json'), 'utf8')).chop).toBe(6)
		// a model's levels with it, and what they are
		expect(files.has('models/units/knight.lod1.glb')).toBe(true)
		expect(JSON.parse(await readFile(join(outDir, 'models/levels.json'), 'utf8'))).toEqual({
			'units/knight.glb': [{ src: 'units/knight.lod1.glb', ratio: 0.4 }]
		})
	})

	it('copies every file of its groups, or what a function picks, as the game says', async () => {
		const all = await built({ copy: 'all', groups: ['nature'] })
		expect(all.files.has('models/nature/tree_single_a.glb')).toBe(true)
		expect(all.files.has('models/units/knight.glb')).toBe(false)
		await rm(join(root, 'dist'), { recursive: true })
		const picked = await built({ copy: (file) => file.path.endsWith('rock_single_a.glb') })
		expect(picked.files.has('models/nature/rock_single_a.glb')).toBe(true)
		expect(picked.files.has('models/units/knight.glb')).toBe(false)
	})

	it('keeps the project’s own file where it has one at the same path', async () => {
		await mkdir(join(root, 'public/models/units'), { recursive: true })
		await writeFile(join(root, 'public/models/units/knight.glb'), 'mine')
		await writeFile(join(root, 'public/sounds/sounds.json'), JSON.stringify({ chop: 1, chime: 2 }))
		const { outDir } = await built()
		expect(await readFile(join(outDir, 'models/units/knight.glb'), 'utf8')).toBe('mine')
		expect(JSON.parse(await readFile(join(outDir, 'sounds/sounds.json'), 'utf8'))).toMatchObject({ chop: 1, chime: 2, clash: 5 })
	})
})

describe('the editor', () => {
	it('lists the package’s files with the shared ones, with their group and credit, the project’s own first', async () => {
		await mkdir(join(root, 'public/models/units'), { recursive: true })
		await writeFile(join(root, 'public/models/units/knight.glb'), 'mine')
		const { files } = await packageFiles(root, { manifest })
		const list = async () =>
			files.map((file) => ({ path: file.path, kind: file.kind, size: file.bytes, modified: 0, group: file.group, credit: file.credit }))
		const answer = await answerAssets(root, 'GET', 'assets', { packaged: list })
		const shared = (answer.body as { shared: { path: string; group?: string; credit?: string }[] }).shared
		const knights = shared.filter((file) => file.path === 'models/units/knight.glb')
		expect(knights).toHaveLength(1)
		expect(knights[0].group).toBeUndefined()
		expect(shared.find((file) => file.path === 'models/nature/tree_single_a.glb')).toMatchObject({
			group: 'nature',
			credit: expect.stringContaining('Kay Lousberg')
		})
	})
})

describe('the folders several games share', () => {
	const inFolder = async (under: string, files: Record<string, string>) => {
		for (const [path, text] of Object.entries(files)) {
			await mkdir(dirname(join(root, under, path)), { recursive: true })
			await writeFile(join(root, under, path), text)
		}
	}
	// the first folder's file where two have it, the project's before them, the package's after
	const shared = async () => {
		await inFolder('public', { 'models/units/chief.glb': 'the game’s' })
		await inFolder('ours', {
			'models/units/chief.glb': 'ours',
			'models/units/scout.glb': 'ours',
			'models/units/knight.glb': 'ours',
			'sounds/sounds.json': JSON.stringify({ horn: 2 })
		})
		await inFolder('older', {
			'models/units/scout.glb': 'older',
			'models/units/giant.glb': 'older',
			'sounds/sounds.json': JSON.stringify({ horn: 1, drum: 3 })
		})
		return assetsPackage({ manifest, shared: ['ours', 'older'] })
	}
	const expected = {
		'models/units/chief.glb': 'the game’s',
		'models/units/scout.glb': 'ours',
		'models/units/giant.glb': 'older',
		'models/units/knight.glb': 'ours'
	}

	it('are served behind the project’s own and before the package', async () => {
		server = await createServer({ root, configFile: false, logLevel: 'silent', plugins: [await shared()], server: { port: 0 } })
		await server.listen()
		const { port } = server.httpServer!.address() as { port: number }
		const get = async (path: string) => (await fetch(`http://localhost:${port}/${path}`)).text()
		for (const [path, text] of Object.entries(expected)) expect(await get(path), path).toBe(text)
		expect(JSON.parse(await get('sounds/sounds.json'))).toMatchObject({ horn: 2, drum: 3, chop: 6 })
	})

	it('are copied into a build whole, as they are served', async () => {
		await writeFile(join(root, 'index.html'), '<script type="module" src="/src/main.ts"></script>')
		await writeFile(join(root, 'src/main.ts'), "export const knight = 'units/knight.glb'\n")
		const outDir = join(root, 'dist')
		await build({ root, configFile: false, logLevel: 'silent', plugins: [await shared()], build: { outDir } })
		for (const [path, text] of Object.entries(expected)) expect(await readFile(join(outDir, path), 'utf8'), path).toBe(text)
		expect(JSON.parse(await readFile(join(outDir, 'sounds/sounds.json'), 'utf8'))).toMatchObject({ horn: 2, drum: 3, chop: 6 })
	})
})
