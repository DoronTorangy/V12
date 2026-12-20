/**
 * `npm create @v12-engine` (S60): the project it makes, and that the template asks for what the library is built with.
 * That the project installs, runs, type-checks, builds and passes its test is the install test's (`npm run install-test`)
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
// @ts-expect-error: a module of plain JavaScript, as it is published
import { createProject, kept, OPTIONS, packageName, putTogether, starters, titleOf, titleProblem } from '../index.mjs'
import { packageFiles, usedFiles } from '../../client/plugin/assetsPackage'
// @ts-expect-error: a script of plain JavaScript
import { testGameDrift } from '../../../scripts/install-test/testGame.mjs'
import { starterDrift } from '../../../scripts/syncStarter.mjs'

const read = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
const made: string[] = []
const folder = () => {
	const where = mkdtempSync(join(tmpdir(), 'v12-create-'))
	made.push(where)
	return where
}
afterEach(() => made.splice(0).forEach((where) => rmSync(where, { recursive: true, force: true })))

describe('npm create @v12-engine', () => {
	it('writes a title with a replacement pattern in it as it is', async () => {
		const where = join(folder(), 'amp')
		const project = await createProject(where, { title: 'Tom $& Jerry $1 $$', tests: false })
		expect(readFileSync(join(where, 'README.md'), 'utf8')).toContain('Tom $& Jerry $1 $$')
		expect(project.title).toBe('Tom $& Jerry $1 $$')
	})

	it('makes a project named after its folder, with the library at its own version', async () => {
		const where = join(folder(), 'Orc Wars')
		const { name, starter } = await createProject(where)
		expect(name).toBe('orc-wars')
		// the starter the command line makes when nothing says which
		expect(starter).toBe('empty')
		const project = JSON.parse(readFileSync(join(where, 'package.json'), 'utf8'))
		expect(project.name).toBe('orc-wars')
		const { version } = read('../package.json')
		expect(project.dependencies['@v12-engine/engine']).toBe(`^${version}`)
		expect(project.dependencies['@v12-engine/client']).toBe(`^${version}`)
		for (const file of [
			'.gitignore',
			'README.md',
			'index.html',
			'vite.config.ts',
			'server.ts',
			'src/rules.ts',
			'src/game.ts',
			'src/view.ts',
			'src/editor.ts',
			'tests/rules.test.ts'
		])
			expect(existsSync(join(where, file)), file).toBe(true)
		// the empty starter is its game's rules, the game with its look given, and the look: no maps or tiles beside them
		for (const file of ['src/maps.ts', 'src/tiles.ts']) expect(existsSync(join(where, file)), file).toBe(false)
		expect(existsSync(join(where, '_gitignore'))).toBe(false)
	})

	it('reads the library as it is written for a project inside its repository (--source)', async () => {
		const where = join(folder(), 'apps', 'orc-wars')
		const { source } = await createProject(where, { source: true })
		expect(source).toBe(true)
		const root = relative(where, fileURLToPath(new URL('../../..', import.meta.url)))
			.split(sep)
			.join('/')
		const tsconfig = JSON.parse(readFileSync(join(where, 'tsconfig.json'), 'utf8'))
		expect(tsconfig.extends).toBe(`${root}/tsconfig.base.json`)
		const vite = readFileSync(join(where, 'vite.config.ts'), 'utf8')
		// the packages read as they are written, as every config of the repository says it (`config/vite.ts`)
		expect(vite).toContain(`import { sourceLibrary } from '${root}/config/vite.ts'`)
		expect(vite).toContain('...sourceLibrary()')
		expect(vite).toContain(`'${root}/packages/editor/plugin/editorFiles.ts'`)
		expect(vite).not.toContain('@if')
		const project = JSON.parse(readFileSync(join(where, 'package.json'), 'utf8'))
		expect(project.scripts.server).toBe('tsx --conditions=@v12-engine/source server.ts')
		for (const name of ['vite-plugin-solid', '@tailwindcss/vite', 'tailwindcss']) expect(project.devDependencies[name]).toBeDefined()
		// without the option, a project reads the packages as installed ones do
		const plain = join(folder(), 'plain')
		await createProject(plain)
		expect(JSON.parse(readFileSync(join(plain, 'tsconfig.json'), 'utf8')).extends).toBeUndefined()
		expect(readFileSync(join(plain, 'vite.config.ts'), 'utf8')).not.toContain('sourceLibrary')
		// and with no editor, no server and no tests, the source project's config still holds together
		const bare = join(folder(), 'apps', 'bare')
		await createProject(bare, { source: true, editor: false, server: 'none', tests: false })
		const bareVite = readFileSync(join(bare, 'vite.config.ts'), 'utf8')
		expect(bareVite).not.toContain('editorFiles')
		expect(bareVite).not.toContain('vitest')
		expect(JSON.parse(readFileSync(join(bare, 'package.json'), 'utf8')).scripts.server).toBeUndefined()
	})

	it('writes the dependencies it is given over the template’s', async () => {
		const where = folder()
		await createProject(where, { dependencies: { '@v12-engine/engine': 'file:./engine.tgz' } })
		expect(JSON.parse(readFileSync(join(where, 'package.json'), 'utf8')).dependencies['@v12-engine/engine']).toBe('file:./engine.tgz')
	})

	it('makes nothing in a folder that has something in it', async () => {
		const where = folder()
		writeFileSync(join(where, 'mine.txt'), 'mine')
		await expect(createProject(where)).rejects.toThrow(/not empty/)
		expect(existsSync(join(where, 'package.json'))).toBe(false)
	})

	it('names a project as npm lets one be named', () => {
		expect(packageName('/games/My Game!')).toBe('my-game')
		expect(packageName('/games/.hidden')).toBe('hidden')
		expect(packageName('/games/___')).toBe('my-game')
	})

	it('names a game as its folder is written, and refuses a name it cannot write into the code', () => {
		expect(titleOf('/games/orc-wars')).toBe('Orc wars')
		expect(titleOf('/games/Orc Wars')).toBe('Orc Wars')
		expect(titleOf("/games/bob's")).toBe('My game')
		expect(titleProblem('Orc Wars')).toBeUndefined()
		for (const name of ['', '"Quoted"', 'a\\b', '<b>', 'x'.repeat(61)]) expect(titleProblem(name), name).toBeTruthy()
	})

	it('makes nothing from a starter there is not', async () => {
		const where = join(folder(), 'chess')
		await expect(createProject(where, { starter: 'chess' })).rejects.toThrow(/no starter "chess"/)
		expect(existsSync(where)).toBe(false)
	})

	it('asks for what the client is built with: the same Solid, Vite, TypeScript and Vitest', async () => {
		const where = folder()
		await createProject(where)
		const project = JSON.parse(readFileSync(join(where, 'package.json'), 'utf8'))
		const client = read('../../client/package.json')
		const root = read('../../../package.json')
		for (const [name, range] of Object.entries(client.peerDependencies as Record<string, string>)) {
			if (name === '@v12-engine/engine') continue
			expect(project.dependencies[name] ?? project.devDependencies[name], name).toBe(name === 'vite' ? root.devDependencies.vite : range)
		}
		for (const name of ['vitest', '@types/node']) expect(project.devDependencies[name], name).toBe(client.devDependencies[name])
		expect(project.devDependencies.typescript, 'typescript').toBe(root.devDependencies.typescript)
	})

	it("has no Babylon but the renderer's lite in the workspace, and one version of that: the apps', the packages', the layers' and the create template's", () => {
		const manifests = [
			...readdirSync(new URL('../../../apps/', import.meta.url)).map((name) => `../../../apps/${name}/package.json`),
			...readdirSync(new URL('../../../packages/', import.meta.url)).map((name) => `../../../packages/${name}/package.json`),
			...readdirSync(new URL('../layers/', import.meta.url)).map((name) => `../layers/${name}/package.json`),
			'../base/package.json'
		].filter((file) => existsSync(new URL(file, import.meta.url)))
		// as text: a layer's package.json carries its @if markers, which are not JSON until the project is made
		const others: string[] = []
		const liteRanges = new Set<string>()
		for (const file of manifests)
			for (const [, name, range] of readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/"(@babylonjs\/[\w-]+)":\s*"([^"]+)"/g))
				if (name === '@babylonjs/lite') liteRanges.add(range)
				else others.push(`${file}: ${name} ${range}`)
		// Babylon.js itself is gone: the renderer of our own (`@v12-engine/render`) draws everything
		expect(others, 'a Babylon package other than lite').toEqual([])
		// `@babylonjs/lite` is a package of its own, versioned apart from Babylon's (1.x): one version of it in the
		// workspace, the renderer's (`@v12-engine/render`), pinned exactly, as its API moves between patches
		const render = read('../../render/package.json')
		const lite = render.dependencies['@babylonjs/lite']
		expect(lite, "the renderer's @babylonjs/lite, an exact version").toMatch(/^\d+\.\d+\.\d+$/)
		expect([...liteRanges], "an @babylonjs/lite other than the renderer's").toEqual([lite])
	})
})

describe("the repository's test game (apps/test-game)", () => {
	it("is what the starter makes, file for file: made again by the install test's --write when not", async () => {
		const drift = await testGameDrift()
		// when this fails: npm run install-test -- --write apps/test-game, then npm install
		expect(drift).toEqual({ missing: [], extra: [], changed: [] })
	})
})

describe("the repository's asset gallery (apps/gallery)", () => {
	it("is what the starter makes but the files that make it the gallery: made again by the install test's --write when not", async () => {
		const drift = await testGameDrift(fileURLToPath(new URL('../../../apps/gallery', import.meta.url)))
		// when this fails: npm run install-test -- --write apps/gallery, then npm install
		expect(drift).toEqual({ missing: [], extra: [], changed: [] })
	})
})

describe("the repository's desktop app (apps/desktop)", () => {
	it("is what the campaign starter makes but its shell and the lines that hand the game to it: made again by the install test's --write when not", async () => {
		const drift = await testGameDrift(fileURLToPath(new URL('../../../apps/desktop', import.meta.url)))
		// when this fails: npm run install-test -- --write apps/desktop, then npm install
		expect(drift).toEqual({ missing: [], extra: [], changed: [] })
	})
})

describe("the repository's examples (apps/examples)", () => {
	it("is what the examples starter makes, file for file: made again by the install test's --write when not", async () => {
		const drift = await testGameDrift(fileURLToPath(new URL('../../../apps/examples', import.meta.url)))
		// when this fails: npm run install-test -- --write apps/examples, then npm install
		expect(drift).toEqual({ missing: [], extra: [], changed: [] })
	})
})

describe("the melee starter's game (starters/melee/src/melee)", () => {
	it("is the example's melee, file for file, but the few files that are the project's own", async () => {
		// when this fails: node scripts/syncStarter.mjs (the example is the source)
		expect(await starterDrift()).toEqual({ missing: [], extra: [], changed: [] })
	})
})

describe('a project put together from layers', () => {
	const on = (options: Partial<Record<string, boolean>> = {}) => {
		const all: Record<string, boolean> = Object.fromEntries(OPTIONS.map((option: string) => [option, options[option] ?? true]))
		// a server of one game at a time where there is a server and it is not of rooms, as createProject has it
		if (options.single === undefined) all.single = all.server && !all.rooms
		return all
	}

	it('keeps what an @if keeps, and leaves the marker lines out', () => {
		const text = [
			'a',
			'// @if editor',
			'b',
			'// @end',
			'<!-- @if !editor -->',
			'c',
			'<!-- @end -->',
			'// @if editor|server',
			'd',
			'// @end',
			'e'
		].join('\n')
		expect(kept(text, { editor: true, server: false })).toBe('a\nb\nd\ne')
		expect(kept(text, { editor: false, server: false })).toBe('a\nc\ne')
		expect(kept(text, { editor: false, server: true })).toBe('a\nc\nd\ne')
	})

	it('reads # lines as markers too, for a .gitignore', () => {
		expect(kept(['dist', '# @if ratings', 'ratings.json', '# @end'].join('\n'), { ratings: false })).toBe('dist')
	})

	it('leaves the README tables whole with every option on and off: no blank line between two rows', async () => {
		for (const { name } of starters) {
			for (const options of [
				on(),
				...OPTIONS.map((option: string) => on({ [option]: false })),
				on(Object.fromEntries(OPTIONS.map((option: string) => [option, false])))
			]) {
				const readme = (await putTogether(name, options)).get('README.md')
				expect(readme, name).toBeTypeOf('string')
				expect(readme as string, `${name} ${JSON.stringify(options)}`).not.toMatch(/^\|.*\n\n\|/m)
			}
		}
	}, 60_000)

	it('keeps no ratings where there is no server', async () => {
		const where = folder()
		const project = await createProject(where, { server: 'none', ratings: true })
		expect(project.ratings).toBe(false)
		expect(readFileSync(join(where, '.gitignore'), 'utf8')).not.toContain('ratings')
	})

	it('nests @if, and refuses one it cannot read', () => {
		expect(kept(['// @if a', '// @if b', 'x', '// @end', 'y', '// @end'].join('\n'), { a: true, b: false })).toBe('y')
		expect(() => kept('// @if chess\nx\n// @end', { editor: true }, 'main.ts')).toThrow(/main.ts:1: @if chess/)
		expect(() => kept('// @if editor\nx', { editor: true }, 'main.ts')).toThrow(/no @end/)
		expect(() => kept('x\n// @end', { editor: true }, 'main.ts')).toThrow(/main.ts:2: an @end with no @if/)
	})

	it('reads every file of every starter with every option on and off, with nothing left of a marker', async () => {
		for (const { name } of starters) {
			for (const options of [
				on(),
				...OPTIONS.map((option: string) => on({ [option]: false })),
				on(Object.fromEntries(OPTIONS.map((option: string) => [option, false])))
			]) {
				const files = await putTogether(name, options)
				for (const [path, content] of files) if (typeof content === 'string') expect(content, `${name} ${path}`).not.toMatch(/@(if|end)\b/)
			}
		}
	}, 60_000)

	it('makes every page of appScenes, an @if for each option and none inside another', async () => {
		for (const page of ['../base/src/main.ts', '../starters/campaign/src/main.ts']) {
			const text = readFileSync(new URL(page, import.meta.url), 'utf8')
			expect(text, page).toContain('appScenes({')
			let open = 0
			for (const line of text.split('\n')) {
				if (/^\s*\/\/\s*@if\b/.test(line)) expect(++open, `${page}: ${line}`).toBe(1)
				if (/^\s*\/\/\s*@end\b/.test(line)) open--
			}
		}
		// the navigations built in a worker of the page's, as its ground's textures are (LD3)
		for (const starter of ['empty', 'campaign']) {
			const made = await putTogether(starter, on({ rooms: false }))
			expect(made.get('src/navigation.worker.ts'), starter).toContain('serveNavigationBuilds()')
			expect(made.get('src/main.ts'), starter).toContain('groundWorker, navigationWorker')
		}
		// what a server of one game, of rooms or none gives the page
		const single = await putTogether('empty', on({ rooms: false }))
		expect(single.get('src/main.ts')).toContain('server: true,')
		expect(single.get('src/main.ts')).toContain('editor,')
		const rooms = await putTogether('empty', on({ rooms: true }))
		expect(rooms.get('src/main.ts')).toContain('server: { rooms: true },')
		expect(rooms.get('src/main.ts')).not.toContain('server: true,')
		const none = await putTogether('empty', on({ server: false, rooms: false, editor: false }))
		expect(none.get('src/main.ts')).not.toMatch(/server:|editor/)
		expect(none.has('src/editor.ts')).toBe(false)
	})

	it('leaves out what an option off adds, its files, its scripts and what they need', async () => {
		const where = folder()
		await createProject(where, { editor: false, server: 'none', tests: false, assets: false })
		for (const file of ['server.ts', 'src/editor.ts', 'vite.config.ts', 'tests']) expect(existsSync(join(where, file)), file).toBe(false)
		const project = JSON.parse(readFileSync(join(where, 'package.json'), 'utf8'))
		expect(project.dependencies['@v12-engine/assets']).toBeUndefined()
		expect(Object.keys(project.scripts)).toEqual(['dev', 'build', 'preview', 'typecheck'])
		// the `v12` command reads maps with the editor's package: with no editor, no command
		expect(project.devDependencies['@v12-engine/create']).toBeUndefined()
		expect(project.devDependencies.tsx).toBeUndefined()
		expect(project.devDependencies.vitest).toBeUndefined()
		const main = readFileSync(join(where, 'src/main.ts'), 'utf8')
		expect(main).not.toMatch(/editor|server|URLSearchParams/)
		const readme = readFileSync(join(where, 'README.md'), 'utf8')
		expect(readme).not.toMatch(/npm run server|npm test|src\/editor/)
	})

	it('gives `npm run map` to a project with the editor, whose package the command reads maps with, and to none without', async () => {
		const withEditor = JSON.parse((await putTogether('empty', on())).get('package.json'))
		expect(withEditor.scripts.map).toBe('v12 map')
		expect(withEditor.devDependencies['@v12-engine/create']).toBeTruthy()
		const without = JSON.parse((await putTogether('empty', on({ editor: false }))).get('package.json'))
		expect(without.scripts.map).toBeUndefined()
		expect(without.devDependencies['@v12-engine/create']).toBeUndefined()
	})

	it('makes the empty starter a field in code, and speaks of the editor only with it', async () => {
		const withEditor = await putTogether('empty', on({ rooms: false }))
		expect(withEditor.has('src/maps/field.vgmap.json')).toBe(false)
		expect(withEditor.get('src/rules.ts')).toMatch(/Save writes it into `src\/maps\/field.vgmap.json`/)
		const without = await putTogether('empty', on({ editor: false, rooms: false }))
		expect(without.get('src/rules.ts')).not.toMatch(/\?editor|parseMap|vgmap|mapsFrom/)
		expect(without.get('README.md')).not.toMatch(/\?editor/)
		expect(without.get('README.md')).toMatch(/`createMap` in `src\/rules.ts`/)
	})

	it('takes the shared art with its plugin, in a config of its own or with the editor’s, or leaves it out', async () => {
		const both = await putTogether('empty', on({ rooms: false, source: false }))
		expect(both.get('vite.config.ts')).toContain("import { assetsPackage } from '@v12-engine/client/vite'")
		expect(both.get('vite.config.ts')).toContain("import { editorFiles } from '@v12-engine/editor/vite'")
		// (line endings apart: a checkout on Windows has the template with CRLF)
		expect((both.get('vite.config.ts') as string).replaceAll('\r\n', '\n')).toMatch(
			/plugins: \[\n(\t\t\/\/.*\n)*\t\tassetsPackage\(\),\n(\t\t\/\/.*\n)*\t\teditorFiles\(\{\n\t\t\tgameFolder: \(\) => 'src',\n(\t\t\t\/\/.*\n)*\t\t\tscaffold: \['src'\],\n(\t\t\t\/\/.*\n)*\t\t\trun: \[\n(\t\t\t\t(\/\/.*|'[\w:]+',)\n)*\t\t\t\]\n\t\t\}\),\n\t\]/
		)
		expect(JSON.parse(both.get('package.json')).dependencies['@v12-engine/assets']).toBeDefined()
		const art = await putTogether('empty', on({ editor: false, rooms: false, source: false }))
		expect(art.get('vite.config.ts')).toContain('assetsPackage(),')
		expect(art.get('vite.config.ts')).not.toContain('editorFiles')
		const editor = await putTogether('empty', on({ assets: false, rooms: false, source: false }))
		expect(editor.get('vite.config.ts')).not.toContain('assetsPackage')
		expect(editor.has('layers/assets/package.json')).toBe(false)
		expect(JSON.parse(editor.get('package.json')).dependencies['@v12-engine/assets']).toBeUndefined()
		const where = join(folder(), 'apps', 'art')
		await createProject(where, { source: true })
		const source = readFileSync(join(where, 'vite.config.ts'), 'utf8')
		expect(source).toMatch(/import \{ assetsPackage \} from '.*packages\/client\/plugin\/assetsPackage\.ts'/)
		expect(source).toContain('assetsPackage(),')
		expect(JSON.parse(readFileSync(join(where, 'package.json'), 'utf8')).dependencies['@v12-engine/assets']).toBe(
			`^${read('../package.json').version}`
		)
	})

	it('makes the empty starter with the engine’s tiles to paint, drawn with the client’s looks, and a road', async () => {
		const art = await putTogether('empty', on({ rooms: false, source: false }))
		expect(art.get('src/rules.ts')).toContain('const tiles = [...presetTiles]')
		expect(art.get('src/rules.ts')).toMatch(/^\ttiles,$/m)
		// the client's looks of the engine's tiles laid in by presetView, the road's over them
		expect(art.get('src/view.ts')).toContain('const look: GameView<Unit> = presetView({')
		expect(art.get('src/view.ts')).toContain("tiles: { road: { color: [0.55, 0.52, 0.47], pattern: 'gravel' } }")
		expect(art.get('src/rules.ts')).toContain("map.tileset.indexOf('road') + 1")
		// the shared art's trees and rocks in its generator, with it
		expect(art.get('src/rules.ts')).toContain("'forest/common_tree_1.glb'")
		const plain = await putTogether('empty', on({ assets: false, rooms: false, source: false }))
		expect(plain.get('src/view.ts')).toContain('presetView({')
		expect(plain.get('src/view.ts')).not.toContain('@v12-engine/assets')
		expect(plain.get('src/rules.ts')).not.toContain('forest/')
	})

	it('makes the campaign with its missions’ maps, its prefab, its cinematics and the files it plays with', async () => {
		const files = await putTogether('campaign', on({ rooms: false }))
		for (const path of [
			'src/campaign/index.ts',
			'src/campaign/missions/homecoming.ts',
			'src/campaign/missions/siege.ts',
			'src/campaign/missions/warlord.ts',
			'src/campaign/scenes.ts',
			'src/campaign/cinematics/intro.json',
			'src/campaign/prefabs/watchpost.prefab.json',
			'src/campaign/kills.ts',
			'src/campaign/view/waveLane.ts',
			'src/campaign/view/waveRing.ts',
			'src/maps/homestead.vgmap.json',
			'src/maps/homestead.names.ts',
			'src/maps/fort.vgmap.json',
			'src/maps/pass.vgmap.json',
			'src/campaign-editor.ts',
			'src/waves-panel.ts',
			'public/games/campaign/assets.json'
		])
			expect(files.has(path), path).toBe(true)
		// what @v12-engine/assets has, the project takes from it
		expect(files.has('public/models/characters/knight.glb')).toBe(false)
		expect(JSON.parse(files.get('package.json')).dependencies['@v12-engine/assets']).toBeDefined()
		expect(files.has('files.txt')).toBe(false)
		// its own page: the campaign's menu and missions among the scenes, and the start screen's Campaign button
		expect(files.get('src/main.ts')).toContain('theLongRoad.scenes')
		expect(files.get('src/main.ts')).toContain("{ label: 'Campaign', scene: theLongRoad.menu }")
		expect(files.get('src/campaign/maps.ts')).not.toContain('import.meta.glob<')
		expect(files.get('src/main.ts')).toContain('server: true,')
		const bare = await putTogether('campaign', on({ editor: false, server: false, rooms: false, tests: false }))
		expect(bare.get('src/main.ts')).not.toMatch(/editor|server|URLSearchParams/)
		expect(bare.has('src/campaign-editor.ts')).toBe(true)
	})

	it('makes a campaign whose build has every file of the shared art its page asks for', async () => {
		const where = join(folder(), 'campaign')
		await createProject(where, { starter: 'campaign' })
		const manifest = fileURLToPath(new URL('../../assets/manifest.json', import.meta.url))
		const { files, names } = await packageFiles(where, { manifest })
		const used = new Set((await usedFiles(where, files, names)).map((file: { path: string }) => file.path))
		const asked = readFileSync(new URL('../starters/campaign/files.txt', import.meta.url), 'utf8')
			.split('\n')
			.map((line) => line.trim())
			.filter((line) => line && !line.startsWith('#'))
		const shared = asked.filter((path) => files.some((file: { path: string }) => file.path === path))
		expect(shared.length).toBeGreaterThan(20)
		for (const path of shared) expect(used.has(path), path).toBe(true)
	})

	it('makes melee: the game whole, the Bay its one map, the shared art its models, the project’s own id', async () => {
		const files = await putTogether('melee', on({ rooms: false }))
		for (const path of [
			'src/melee/index.ts',
			'src/melee/units.ts',
			'src/melee/undead.ts',
			'src/melee/generator.ts',
			'src/melee/view/index.ts',
			'src/maps/bay.vgmap.json',
			'src/maps/bay.names.ts',
			'src/maps.ts',
			'src/game.ts',
			'src/editor.ts',
			'server.ts',
			'tests/rules.test.ts'
		])
			expect(files.has(path), path).toBe(true)
		// one map, and none of the example's: what it has besides is the generator's
		expect([...files.keys()].filter((path) => path.endsWith('.vgmap.json'))).toEqual(['src/maps/bay.vgmap.json'])
		expect(files.has('public/models/characters/knight.glb')).toBe(false)
		expect(JSON.parse(files.get('package.json')).dependencies['@v12-engine/assets']).toBeDefined()
		expect(files.has('files.txt')).toBe(false)
		// the project's id and name, in the rules and the map: no word of the example's game left
		expect(files.get('src/melee/index.ts')).toContain("id: 'my-game'")
		expect(JSON.parse(files.get('src/maps/bay.vgmap.json')).game).toBe('my-game')
		// (the example's dev scene, its "sandbox": the desktop shell's Chromium `sandbox: true` is another word)
		expect([...files.values()].some((text) => /apps\/example|sandbox(?!: true)/.test(text))).toBe(false)
		const bare = await putTogether('melee', on({ editor: false, server: false, rooms: false, tests: false }))
		expect(bare.has('src/editor.ts')).toBe(false)
		expect(bare.has('tests/rules.test.ts')).toBe(false)
	})

	it('makes melee whose build has every file of the shared art its page asks for', async () => {
		const where = join(folder(), 'melee')
		await createProject(where, { starter: 'melee' })
		const manifest = fileURLToPath(new URL('../../assets/manifest.json', import.meta.url))
		const { files, names } = await packageFiles(where, { manifest })
		const used = new Set((await usedFiles(where, files, names)).map((file: { path: string }) => file.path))
		const asked = readFileSync(new URL('../starters/melee/files.txt', import.meta.url), 'utf8')
			.split('\n')
			.map((line) => line.trim())
			.filter((line) => line && !line.startsWith('#'))
		const shared = asked.filter((path) => files.some((file: { path: string }) => file.path === path))
		expect(shared.length).toBe(asked.length)
		for (const path of shared) expect(used.has(path), path).toBe(true)
	})

	it('makes no melee without the shared art it plays with', async () => {
		const where = join(folder(), 'game')
		await expect(createProject(where, { starter: 'melee', assets: false })).rejects.toThrow(/plays with the shared art/)
		expect(existsSync(where)).toBe(false)
	})

	it('makes a desktop app of the page with the desktop option, an Electron shell and its scripts, and none without', async () => {
		const where = join(folder(), 'Orc Wars')
		const made = await createProject(where, { desktop: true, editor: false, server: 'none', tests: false, assets: false })
		expect(made.desktop).toBe(true)
		const project = JSON.parse(readFileSync(join(where, 'package.json'), 'utf8'))
		// the shell opens the dev server on its port, and no other (`electron/dev.mjs`)
		expect(project.scripts).toEqual({
			dev: 'vite --port 3100 --strictPort',
			build: 'vite build',
			preview: 'vite preview',
			typecheck: 'tsc --noEmit',
			app: 'node electron/dev.mjs',
			'app:editor': 'node electron/dev.mjs --attach',
			package: 'node electron/package.mjs'
		})
		expect(readFileSync(join(where, 'electron/dev.mjs'), 'utf8')).toContain('const PORT = 3100')
		expect(project.main).toBe('electron/main.mjs')
		// Electron at one version, fetched as it is first asked for (its package has no install step)
		expect(project.devDependencies.electron).toMatch(/^\d+\.\d+\.\d+$/)
		for (const file of [
			'electron/main.mjs',
			'electron/app.mjs',
			'electron/preload.cjs',
			'electron/config.mjs',
			'electron/files.mjs',
			'electron/serve.mjs',
			'electron/updates.mjs',
			'electron/tools.mjs',
			'electron/dev.mjs',
			'electron/package.mjs',
			'electron/presentation.m',
			'electron/icons/icon.icns',
			'electron/icons/icon.png'
		])
			expect(existsSync(join(where, file)), file).toBe(true)
		// the game's name on the app, the project's in its identifier
		const config = readFileSync(join(where, 'electron/config.mjs'), 'utf8')
		expect(config).toContain("export const NAME = 'Orc Wars'")
		expect(config).toContain("export const IDENTIFIER = 'com.example.orc-wars'")
		// a config of the page even with nothing else that needs one: the shell's Chromium, and the app made left unwatched
		const vite = readFileSync(join(where, 'vite.config.ts'), 'utf8')
		expect(vite).toContain("ignored: ['**/out/**']")
		expect(vite).toContain("target: 'esnext'")
		expect(vite).not.toContain('editorFiles')
		expect(readFileSync(join(where, '.gitignore'), 'utf8')).toMatch(/^out$/m)
		expect(readFileSync(join(where, '.gitignore'), 'utf8')).toMatch(/^electron\/presentation\.node$/m)
		expect(readFileSync(join(where, 'README.md'), 'utf8')).toContain('`npm run app`')
		// the package manager's words in the shell's messages too
		const pnpm = join(folder(), 'p')
		await createProject(pnpm, { desktop: true, packageManager: 'pnpm' })
		expect(readFileSync(join(pnpm, 'electron/dev.mjs'), 'utf8')).toContain('(pnpm dev)')
		// and none without
		const without = await putTogether('empty', on({ desktop: false }))
		expect([...without.keys()].some((path) => path.startsWith('electron/'))).toBe(false)
		expect(without.get('_gitignore')).not.toContain('electron')
		expect(without.get('README.md')).not.toContain('npm run app')
		expect(without.get('vite.config.ts')).not.toContain('out/')
		expect(JSON.parse(without.get('package.json')).scripts.app).toBeUndefined()
		expect(JSON.parse(without.get('package.json')).main).toBeUndefined()
		expect(JSON.parse(without.get('package.json')).scripts.dev).toBe('vite')
	})

	it('makes the desktop app whole: what the page may ask and the main process answers, full screen with no frame, the updater on placeholders, the page wired to it', async () => {
		const where = join(folder(), 'Orc Wars')
		await createProject(where, { desktop: true, editor: false, server: 'none', tests: true, assets: false })
		const text = (path: string) => readFileSync(join(where, path), 'utf8')
		const app = text('electron/app.mjs')
		const preload = text('electron/preload.cjs')
		// every channel the preload script asks is one the main process answers, and every one it answers checks who asks
		const asked = new Set([...preload.matchAll(/ipcRenderer\.(?:invoke|send)\('(v12:[\w-]+)'/g)].map(([, channel]) => channel))
		const answered = new Set([...app.matchAll(/ipcMain\.(?:handle|on)\(\s*'(v12:[\w-]+)'/g)].map(([, channel]) => channel))
		expect([...asked].sort()).toEqual([...answered].sort())
		expect(app.match(/ipcMain\.handle\(/g)!.length).toBe(app.match(/allowed\(/g)!.length)
		// the page's bridge, nothing of Node's or Electron's: isolated, sandboxed
		expect(app).toContain('contextIsolation: true, sandbox: true, nodeIntegration: false')
		// over the screen with no Space, the Dock and the menu bar hidden by the addon
		expect(app).toContain("fullscreenable: process.platform !== 'darwin'")
		expect(app).toContain('win.setSimpleFullScreen(on)')
		expect(app).toContain('0x2 | 0x8')
		// placeholders and no key: an address under .invalid, which is never asked
		expect(text('electron/config.mjs')).toMatch(/UPDATES = 'https:\/\/updates\.invalid\//)
		expect(readFileSync(new URL('../../../docs/scenes/desktop.md', import.meta.url), 'utf8')).toContain('UPDATES')
		// the page handed to it: the app started with its stores, Exit on the start menu, the view with Windowed, Quit and the folders
		expect(text('src/main.ts')).toContain('...shell.options')
		expect(text('src/main.ts')).toContain('buttons: [exitButton(shell)]')
		expect(text('src/game.ts')).toContain('desktopView(view)')
		expect(text('src/main.ts')).toContain('saves: {}')
		expect(text('src/desktop.ts')).toContain("id: 'windowed'")
		expect(existsSync(join(where, 'tests/shell.test.ts'))).toBe(true)
		expect(existsSync(join(where, 'tests/main.test.ts'))).toBe(true)
		// Electron named in the one file of the page, and that one only through the bridge
		expect(text('src/desktop.ts')).not.toMatch(/from 'electron'|v12Shell|ipcRenderer/)
		expect(text('src/shell.ts')).not.toMatch(/from 'electron'/)
		// no test of the shell in a project with no tests, and nothing of it without the option
		const bare = join(folder(), 'bare')
		await createProject(bare, { desktop: true, tests: false })
		expect(existsSync(join(bare, 'tests/shell.test.ts'))).toBe(false)
		expect(existsSync(join(bare, 'tests/main.test.ts'))).toBe(false)
		expect(JSON.parse(readFileSync(join(bare, 'package.json'), 'utf8')).devDependencies['happy-dom']).toBeDefined()
		const without = await putTogether('empty', on({ desktop: false }))
		expect(without.has('src/shell.ts')).toBe(false)
		expect(without.get('src/main.ts')).not.toContain('shell')
		expect(without.get('src/game.ts')).not.toContain('desktopView')
	})

	for (const starter of ['empty', 'melee', 'campaign', 'examples'])
		it(`gives ${starter}'s view and start menu to the desktop layer with the option, and is as it was without`, async () => {
			const made = await putTogether(starter, on({ desktop: true }))
			const main = made.get('src/main.ts') as string
			expect(main).toContain('shell.started(app)')
			expect(main).toContain('exitButton(shell)')
			const code = [...made]
				.filter(([path]) => /^src\/.*game\.ts$|scenes\.ts$/.test(path))
				.map(([, text]) => text)
				.join('\n')
			expect(code).toContain('desktopView(')
			const plain = await putTogether(starter, on({ desktop: false }))
			expect(plain.get('src/main.ts')).not.toContain('desktop')
			expect([...plain.values()].filter((text) => typeof text === 'string').some((text) => text.includes('desktopView'))).toBe(false)
		})

	it('makes a --desktop project that typechecks against the library, with no editor, server or tests', async () => {
		// in the package's git-ignored folder, as `scripts/typecheckStarters.mjs` does: `source` reads the workspace's packages
		const where = fileURLToPath(new URL('../.rendered-desktop/bare', import.meta.url))
		rmSync(where, { recursive: true, force: true })
		try {
			await createProject(where, { desktop: true, source: true, editor: false, server: 'none', tests: false, assets: false })
			const run = spawnSync('npx', ['tsc', '--noEmit', '-p', where], { encoding: 'utf8', shell: process.platform === 'win32' })
			expect(run.status, run.stdout + run.stderr).toBe(0)
		} finally {
			rmSync(where, { recursive: true, force: true })
		}
	}, 180_000)

	it('makes nothing for a server there is not', async () => {
		const where = join(folder(), 'game')
		await expect(createProject(where, { server: 'mmo' })).rejects.toThrow(/no server "mmo"/)
		expect(existsSync(where)).toBe(false)
	})
})
