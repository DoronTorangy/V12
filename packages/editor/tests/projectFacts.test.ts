/**
 * What the plugin says of a project (EDF4): its package.json, Node, a desktop app, its servers and layers, what its code
 * imports and where it starts its app; and what each of a game's maps is, read from its file and kept until it changes
 */
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { answer, definitionOf, type MapFiles } from '../plugin/editorFiles'

let repo = ''
let root = ''
beforeEach(async () => {
	repo = await mkdtemp(join(tmpdir(), 'vg-project-'))
	root = join(repo, 'apps/game')
	await mkdir(join(root, 'src/games/td/maps'), { recursive: true })
})
afterEach(() => rm(repo, { recursive: true, force: true }))

const ask = (method: string, request: string) => answer({} as MapFiles, root, method, request)
const write = async (file: string, text: string) => {
	await mkdir(join(file, '..'), { recursive: true })
	await writeFile(file, text)
}

describe('GET project', () => {
	it('says what the project is, from its files, each with where it is', async () => {
		await write(join(repo, 'package.json'), JSON.stringify({ workspaces: ['apps/*'] }, null, '\t'))
		await write(join(repo, '.nvmrc'), '24.1\n')
		await write(
			join(root, 'package.json'),
			JSON.stringify(
				{
					name: 'my-game',
					version: '1.2.3',
					scripts: { dev: 'vite', server: 'tsx server.ts', test: 'vitest run' },
					dependencies: { '@v12-engine/client': '^0.1.0', '@v12-engine/assets': '^0.1.0', other: '1' },
					devDependencies: { '@v12-engine/editor': '^0.1.0' }
				},
				null,
				'\t'
			)
		)
		await write(join(repo, 'node_modules/@v12-engine/client/package.json'), '{"version":"0.1.7"}')
		await write(join(root, 'electron/main.mjs'), '')
		await write(join(root, 'server.ts'), "import { GameRooms } from '@v12-engine/engine/server'\nnew GameRooms({})\n")
		await write(
			join(root, 'src/main.ts'),
			"// startApp is called below\nimport { startApp } from '@v12-engine/client/app'\nimport { other } from '@v12-engine/client/app'\nconst lazy = () => import('@v12-engine/editor')\nstartApp({})\n"
		)
		await write(join(root, 'src/games/td/rules.ts'), "import { x } from '@v12-engine/client/app'\n")

		const { status, body } = await ask('GET', 'project')
		expect(status).toBe(200)
		expect(body).toMatchObject({
			file: 'package.json',
			name: 'my-game',
			version: '1.2.3',
			desktop: 'electron',
			node: { running: process.version, wanted: '24.1', file: '../../.nvmrc' },
			workspaces: { patterns: ['apps/*'], file: '../../package.json' },
			layers: ['editor', 'server', 'rooms', 'tests', 'assets', 'desktop'],
			app: { file: 'src/main.ts', line: 5 }
		})
		const facts = body as {
			scripts: { name: string; line?: number }[]
			library: { name: string; wanted: string; installed?: string }[]
			servers: unknown[]
			entries: { entry: string; files: number; file: string; line: number }[]
		}
		expect(facts.scripts.map((script) => script.name)).toEqual(['dev', 'server', 'test'])
		expect(facts.scripts[0].line).toBeGreaterThan(1)
		expect(facts.library).toEqual([
			expect.objectContaining({ name: '@v12-engine/assets', wanted: '^0.1.0' }),
			expect.objectContaining({ name: '@v12-engine/client', wanted: '^0.1.0', installed: '0.1.7' }),
			expect.objectContaining({ name: '@v12-engine/editor', wanted: '^0.1.0' })
		])
		// the script names the file that starts one: one line for the two
		expect(facts.servers).toEqual([{ script: 'server', command: 'tsx server.ts', file: 'server.ts' }])
		expect(facts.entries).toEqual([
			{ entry: '@v12-engine/client/app', files: 2, file: 'src/games/td/rules.ts', line: 1 },
			{ entry: '@v12-engine/editor', files: 1, file: 'src/main.ts', line: 4 },
			{ entry: '@v12-engine/engine/server', files: 1, file: 'server.ts', line: 1 }
		])
	})

	it('says little of a project with little, and only answers GET; no game is asked for', async () => {
		const { status, body } = await ask('GET', 'project')
		expect(status).toBe(200)
		expect(body).toEqual({
			scripts: [],
			library: [],
			node: expect.objectContaining({ running: process.version }),
			servers: [],
			layers: [],
			entries: []
		})
		expect((await ask('PUT', 'project')).status).toBe(405)
	})

	it('finds a scene’s id in the project’s code after the games’ (the app’s scenes)', async () => {
		await write(join(root, 'src/main.ts'), "const home = menuScene({ id: 'home' })\n")
		expect(await definitionOf(root, 'td', 'home')).toEqual({ file: 'src/main.ts', line: 1 })
	})
})

describe('GET map-facts', () => {
	const maps = () => join(root, 'src/games/td/maps')
	const asked = async () => (await ask('GET', 'map-facts?game=td')).body as { maps: Record<string, unknown>[] }

	it('says each map’s name, size, players and picture, and what is wrong with one that does not read', async () => {
		await write(
			join(maps(), 'road.vgmap.json'),
			JSON.stringify({ name: 'The road', width: 64, depth: 32, players: [{}, {}], preview: 'data:image/jpeg;base64,AA' })
		)
		await write(join(maps(), 'broken.vgmap.json'), '{ not a map')
		await write(join(maps(), 'road.names.ts'), 'export {}')
		const list = (await asked()).maps
		expect(list.map((map) => map.name).sort()).toEqual(['broken', 'road'])
		expect(list.find((map) => map.name === 'road')).toMatchObject({
			title: 'The road',
			width: 64,
			depth: 32,
			players: 2,
			preview: 'data:image/jpeg;base64,AA',
			version: expect.any(String)
		})
		expect(list.find((map) => map.name === 'broken')?.error).toBeTypeOf('string')
	})

	it('reads a map again once its file changed, with a new version', async () => {
		const file = join(maps(), 'road.vgmap.json')
		await write(file, JSON.stringify({ name: 'One', width: 8, depth: 8, players: [] }))
		const first = (await asked()).maps[0]
		await write(file, JSON.stringify({ name: 'Two', width: 16, depth: 8, players: [{}] }))
		await utimes(file, new Date(), new Date(Date.now() + 5000))
		const second = (await asked()).maps[0]
		expect(second).toMatchObject({ title: 'Two', width: 16, players: 1 })
		expect(second.version).not.toBe(first.version)
	})

	it('is of a game that is there', async () => {
		expect((await ask('GET', 'map-facts?game=nothing')).status).toBe(404)
		expect((await asked()).maps).toEqual([])
	})
})
