/**
 * The editor's plugin, with a project layout of its own (L29): where the games, the files served as they are, the
 * code and the scenarios are is said in its options, where it knew `src/games/<game>` and `public` and nothing else
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as engine from '@v12-engine/engine'
import { createMap, mapText } from '@v12-engine/engine'
import { answerAssets } from '../plugin/assetFiles'
import { answer, definitionOf, HOT_ACCEPT, hotExtension, layoutOf, type MapFiles } from '../plugin/editorFiles'

const files = engine as unknown as MapFiles
let root = ''
beforeEach(async () => (root = await mkdtemp(join(tmpdir(), 'vg-layout-'))))
afterEach(() => rm(root, { recursive: true, force: true }))

/** Paths as the tests write them, with / on any system */
const slash = <T>(value: T): T => JSON.parse(JSON.stringify(value).replaceAll('\\\\', '/')) as T
const bytes = (text: string) => new TextEncoder().encode(text)
const field = () => mapText(createMap({ name: 'Field', width: 16, depth: 16, game: 'mine' }))

describe('a project’s layout', () => {
	it('is this repository’s when nothing is said', () => {
		const layout = layoutOf('/project')
		expect(slash(layout.gameFolder('td'))).toBe('/project/src/games/td')
		expect(slash([layout.public, layout.code, layout.scenarios])).toEqual(['/project/public', '/project/src', '/project/tests/scenarios'])
		expect(slash(layout.sources)).toEqual(['/project/src/games'])
		// one worked out is taken as it is
		expect(layoutOf(layout)).toBe(layout)
	})

	it('is as the options say: other folders, or a folder for each game in code', () => {
		const layout = layoutOf('/project', { games: 'games', public: 'static', code: 'lib', scenarios: 'spec/scenarios', sources: ['lib'] })
		expect(slash(layout.gameFolder('td'))).toBe('/project/games/td')
		expect(slash([layout.public, layout.code, layout.scenarios, layout.sources])).toEqual([
			'/project/static',
			'/project/lib',
			'/project/spec/scenarios',
			['/project/lib']
		])
		// a project that is one game, and another game where the rest are
		const single = layoutOf('/project', { gameFolder: (id) => (id === 'mine' ? 'src/game' : undefined) })
		expect(slash(single.gameFolder('mine'))).toBe('/project/src/game')
		expect(slash(single.gameFolder('other'))).toBe('/project/src/games/other')
	})
})

describe('the plugin, in a project laid out its own way', () => {
	it('writes and reads a game’s maps in the folder the layout gives it, and says where that is', async () => {
		const layout = layoutOf(root, { gameFolder: () => 'src/game' })
		await mkdir(join(root, 'src/game'), { recursive: true })
		expect(await answer(files, layout, 'GET', 'folder?game=mine')).toEqual({ status: 200, body: { folder: 'src/game' } })
		const put = await answer(files, layout, 'PUT', 'map?game=mine&name=field', field())
		expect(put.status).toBe(200)
		expect(await readFile(join(root, 'src/game/maps/field.vgmap.json'), 'utf8')).toContain('"name": "Field"')
		const list = await answer(files, layout, 'GET', 'maps?game=mine')
		expect((list.body as { maps: { name: string }[] }).maps.map((map) => map.name)).toEqual(['field'])
	})

	it('says where a game would be when it is not there', async () => {
		const answered = await answer(files, layoutOf(root, { games: 'games' }), 'GET', 'maps?game=mine')
		expect(answered.status).toBe(404)
		expect((answered.body as { error: string }).error).toContain('its folder would be games/mine')
	})

	it('finds where something is defined in the game’s folder, then in the folders it was told of', async () => {
		await mkdir(join(root, 'src/game'), { recursive: true })
		await mkdir(join(root, 'lib/shared'), { recursive: true })
		await writeFile(join(root, 'src/game/units.ts'), "export const knight = {\n\tid: 'knight'\n}\n")
		await writeFile(join(root, 'lib/shared/buffs.ts'), "export const slow = { id: 'slow' }\n")
		const layout = layoutOf(root, { gameFolder: () => 'src/game', sources: ['lib'] })
		expect(await definitionOf(layout, 'mine', 'knight')).toEqual({ file: 'src/game/units.ts', line: 2 })
		expect(await definitionOf(layout, 'mine', 'slow')).toEqual({ file: 'lib/shared/buffs.ts', line: 1 })
	})

	it('keeps a game’s assets under the folder files are served from, and looks for their uses in the code', async () => {
		const layout = layoutOf(root, { public: 'static', code: 'lib' })
		await mkdir(join(root, 'static/games/mine'), { recursive: true })
		await mkdir(join(root, 'lib'), { recursive: true })
		await writeFile(join(root, 'lib/view.ts'), "export const ground = { texture: 'grass.png' }\n")
		const put = await answerAssets(layout, 'PUT', 'asset?folder=games/mine&path=textures/grass.png', { body: bytes('png') })
		expect(put.status).toBe(200)
		expect(await readFile(join(root, 'static/games/mine/textures/grass.png'), 'utf8')).toBe('png')
		const uses = await answerAssets(layout, 'GET', 'uses?folder=games/mine&path=textures/grass.png')
		expect((uses.body as { uses: string[] }).uses).toEqual(['lib/view.ts'])
	})
})

describe('a module that defines an extension of the editor (hot reload)', () => {
	it('is made to take its new versions itself, a project’s own and not a package’s', () => {
		const code = "import { defineEditorExtension } from '@v12-engine/editor'\nexport const waves = defineEditorExtension({ id: 'td.waves' })"
		expect(hotExtension(code, '/game/src/td-editor.ts')).toBe(true)
		// what it is given hands its new versions to the page's editors, through the package: no global of the page's
		expect(HOT_ACCEPT).toContain("from '@v12-engine/editor/scene'")
		expect(HOT_ACCEPT).toContain('import.meta.hot.accept((next) => __v12HotExtensions(next))')
		expect(hotExtension(`${code}\n${HOT_ACCEPT}`, '/game/src/td-editor.ts')).toBe(false)
		expect(hotExtension(code, '/game/node_modules/td-pack/index.js')).toBe(false)
		expect(hotExtension(code, '/game/src/maps/road.vgmap.json')).toBe(false)
		expect(hotExtension(`${code}\nif (import.meta.hot) import.meta.hot.accept()`, '/game/src/td-editor.ts')).toBe(false)
		// named only (a comment, the library's own re-export): nothing
		expect(hotExtension("export { defineEditorExtension } from './extensions'", '/client/src/api/editor.ts')).toBe(false)
	})
})
