/**
 * The lints' own tests: a rule is only worth something if it can fail. Each lint tells what breaks it from what is
 * allowed, on sources written here (`npm run lint` runs these after the lints)
 */
import { describe, expect, it } from 'vitest'
import { BABYLON_MODULE, babylonImports } from './babylon.mjs'
import { cyclesOf, loadedImports, reachedFrom, unlisted } from './cycles.mjs'
import { CHANCE, CLOCK, GAMES_STATE, inexactLines, MODULE_STATE, moduleState } from './determinism.mjs'
import {
	clientCrosses,
	clientEntries,
	consoleReaches,
	editorCrosses,
	importsBarrel,
	loadedBy,
	NAMES_TWICE,
	namesGiven,
	REACHING_TESTS,
	shippedFiles,
	staticImports,
	testsReaching
} from './entries.mjs'
import { checkImports, checkLazyView, checkMeleeSource, checkPanelSource, corePackImports, gameRoots, layerOf, mayReach, mayUse, SUMS_AGAIN } from './layers.mjs'
import { CLIENT, EDITOR, ENGINE, EXAMPLE, files, gamesRules, importsOf, INEXACT, STARTERS, withoutComments } from './shared.mjs'
import { createdControls, madeAtImport, nativeControls, unsearchedSelects, writtenWords } from './ui.mjs'

describe('the shared reading', () => {
	it('finds every module a source names, by import, re-export or import()', () => {
		expect(importsOf(`import { a } from '../client/ui'\nimport './x.css'`)).toEqual(['../client/ui', './x.css'])
		expect(importsOf(`import type { A } from '../editor/a'\nexport { b } from "../editor/b"\nconst c = import('../editor/c')`)).toEqual([
			'../editor/a',
			'../editor/b',
			'../editor/c'
		])
	})

	it('reads the code without its comments', () => {
		expect(withoutComments('const t = Date.now() // fine here')).toMatch(/Date\.now/)
		expect(withoutComments('// Date.now is in a comment\n/* performance.now() too */ const a = 1')).not.toMatch(/Date\.now|performance\.now/)
	})

	it('walks the packages, and knows the games’ rules from how they look', () => {
		expect(files(ENGINE).length).toBeGreaterThan(100)
		const rules = gamesRules()
		expect(rules).toContain(`${EXAMPLE}/games/lanes/index.ts`)
		expect(rules).toContain(`${STARTERS}/melee/src/game.ts`)
		expect(rules).toContain(`${STARTERS}/melee/src/melee/game.ts`)
		expect(rules.some((file) => file.includes('/view/'))).toBe(false)
		expect(rules).not.toContain(`${STARTERS}/campaign/src/main.ts`)
		expect(rules).not.toContain(`${STARTERS}/campaign/src/campaign/scenes.ts`)
		expect(rules).not.toContain(`${EXAMPLE}/games/melee/game.ts`)
	})
})

describe('the layers', () => {
	it('keep a game’s view behind its loader (AP4): a static import of the client or a view, or a fetch outside `.view(`, is said', () => {
		expect(checkLazyView("import { createGame } from '@v12-engine/engine'\nexport const game = createGame({ id: 'g', name: 'G' })\ngame.view(() => import('./view'))\n")).toEqual([])
		expect(
			checkLazyView("import { createGame } from '@v12-engine/engine'\n// import { view } from './view'\ngame.view(() => Promise.all([import('./view'), import('./desktop')]).then(([a, b]) => b.desktopView(a.view)))\n")
		).toEqual([])
		expect(checkLazyView("import { view } from './view'\ngame.view(view)\n")).toHaveLength(1)
		expect(checkLazyView("import { TILE_LOOKS } from '@v12-engine/client'\n")).toHaveLength(1)
		expect(checkLazyView("import './desktop'\n")).toHaveLength(1)
		expect(checkLazyView("const view = () => import('./view')\ngame.view(view)\n")).toHaveLength(1)
		// the starters' games and the example's are among what it reads
		expect(gameRoots()).toEqual(expect.arrayContaining([`${STARTERS}/empty/src/game.ts`, `${STARTERS}/campaign/src/campaign/game.ts`, `${EXAMPLE}/games/melee/game.ts`]))
	})

	it('know a wrong import when they see one', () => {
		expect(mayReach('engine', 'client')).toBe(false)
		expect(mayReach('game:melee', 'view:melee')).toBe(false)
		expect(mayReach('view:melee', 'game:other')).toBe(false)
		expect(mayReach('client', 'app')).toBe(false)
		expect(mayReach('example', 'client')).toBe(false)
		expect(mayUse('game:melee', '@v12-engine/client')).toBe(false)
		expect(mayUse('game:melee', '@v12-engine/client/kit')).toBe(false)
		expect(mayUse('game:melee', '@v12-engine/engine/server')).toBe(false)
		expect(mayUse('view:melee', '@v12-engine/client/kit')).toBe(true)
		expect(mayUse('engine', '@v12-engine/engine')).toBe(false)
		expect(mayUse('app', '@v12-engine/client')).toBe(false)
		expect(layerOf(`${EXAMPLE}/games/melee/view/models.ts`)).toBe('view:melee')
		expect(layerOf(`${EXAMPLE}/games/melee/game.ts`)).toBe('view:melee')
		expect(layerOf(`${EXAMPLE}/games/melee/units.ts`)).toBe('game:melee')
		expect(layerOf(`${EXAMPLE}/scenes/dev.ts`)).toBe('example')
		expect(layerOf(`${ENGINE}/server/gameServer.ts`)).toBe('engine')
		expect(layerOf(`${CLIENT}/ui/hud/Hud.tsx`)).toBe('app')
	})

	it('say so of a file that breaks them, a starter’s rules too', () => {
		expect(checkImports(`${ENGINE}/x.ts`, "import { GameClient } from '@v12-engine/client'")).toEqual([`${ENGINE}/x.ts (engine) uses @v12-engine/client`])
		expect(checkImports(`${ENGINE}/x.ts`, "import '#client/client/GameClient'")).toEqual([
			`${ENGINE}/x.ts (engine) imports #client/client/GameClient (client)`
		])
		const starter = `${STARTERS}/melee/src/rules.ts`
		expect(checkImports(starter, "import { Scene } from '@babylonjs/core'", 'game:starter')).toEqual([
			`${starter} (game:starter) imports @babylonjs/core, which needs a screen`
		])
		expect(checkImports(starter, "import { createWorld } from '@v12-engine/engine'", 'game:starter')).toEqual([])
	})

	it('know the small sums written again', () => {
		expect('const lerp = (a, b, t) => a + (b - a) * t').toMatch(SUMS_AGAIN)
		expect('import { lerp } from "@v12-engine/engine"').not.toMatch(SUMS_AGAIN)
	})

	it('know an import of the melee brain the kit does not give', () => {
		const spot = (source) => checkMeleeSource(`${ENGINE}/ai/melee/test.ts`, source)
		expect(spot("import { defineGoal } from '../goals'")).toEqual([])
		expect(spot("import { distSq } from '../../math'")).toEqual([])
		expect(spot("import { considerationsLine } from '../report'")).toEqual(['../report: considerationsLine'])
		expect(spot("import { canPlaceStructure } from '../../placement'")).toEqual(['../../placement: canPlaceStructure'])
		expect(spot("import { Grid } from '../view'")).toEqual(['../view: Grid'])
	})

	it('know an import of the editor’s insides from its API', () => {
		expect(checkPanelSource('test', `${EDITOR}/ui/PanelError.tsx`)).toEqual([])
		const spot = (source) => checkPanelSource('test', `${EDITOR}/ui/Test.tsx`, source)
		expect(spot("import { MapEditor } from '../editor/MapEditor'")).toEqual([])
		expect(spot("import { type EditorPanelProps } from '../editor/panels'")).toEqual([])
		expect(spot("import { Button } from '@v12-engine/client/kit'\nimport { createSignal } from 'solid-js'")).toEqual([])
		expect(spot("import { GameClient } from '@v12-engine/client'")).toEqual([])
		expect(spot("import { panelName } from '../editor/panels'")).toEqual(['../editor/panels: panelName'])
		expect(spot("import { inPanelEvent } from '../editor/panels'")).toEqual(['../editor/panels: inPanelEvent'])
		expect(spot("import * as everything from '../editor/panels'")).toEqual(['../editor/panels: * as everything'])
		expect(spot("import { thing } from 'some-package'")).toEqual(['some-package'])
		// what the client gives everyone, yes; what it gives the editor alone, only what the editor gives on to a game too
		expect(spot("import { isNone } from '@v12-engine/client'")).toEqual([])
		expect(spot("import { releaseScene } from '@v12-engine/client/internal'")).toEqual(['@v12-engine/client/internal: releaseScene'])
	})
})

describe('the packs', () => {
	it('find a core file that imports a pack, and let the core name the shape of one', () => {
		// the index exports the heroes pack: what any other core file doing so would be told
		const found = corePackImports([`${ENGINE}/index.ts`, `${ENGINE}/game.ts`, `${ENGINE}/packs/heroes/index.ts`], new Set())
		expect(found.map((each) => each.file)).toContain(`${ENGINE}/index.ts`)
		expect(found.some((each) => each.spec === './packs/pack')).toBe(false)
		expect(found.filter((each) => each.file !== `${ENGINE}/index.ts`)).toEqual([])
		expect(corePackImports()).toEqual([])
	})
})

describe('determinism', () => {
	it('knows Math’s inexact maths, chance and the clock', () => {
		expect(INEXACT.test('const d = Math.hypot(x, z)')).toBe(true)
		expect(INEXACT.test('const d = hypot(x, z) * 2')).toBe(false)
		expect(INEXACT.test('const p = x ** 2')).toBe(true)
		expect(inexactLines('const a = 1\n// Math.sin(x) in a comment\nconst b = Math.sin(x)')).toEqual(['3: const b = Math.sin(x)'])
		expect('Math.random()').toMatch(CHANCE)
		expect('performance.now()').toMatch(CLOCK)
		expect('const at = new Date(seed)').toMatch(CLOCK)
		expect('Date.parse(text)').toMatch(CLOCK)
		expect('const d = Date()').not.toMatch(CLOCK)
		expect('const updated = new DateRange()').not.toMatch(CLOCK)
	})
})

describe('the cycles', () => {
	it('follow what loads: values and re-exports, not types nor a later import()', () => {
		const source = [
			"import { a, type B } from './a'",
			"import type { C } from './c'",
			"import { type D, type E } from './d'",
			"export { f } from './f'",
			"export type { G } from './g'",
			"import './h'",
			"const later = () => import('./i')",
			"// import { j } from './j'"
		].join('\n')
		expect(loadedImports(source)).toEqual(['./a', './f', './h'])
	})

	it('find each knot of files that load each other, and say a new one and one gone', () => {
		const graph = new Map([
			['p/a.ts', new Set(['p/b.ts'])],
			['p/b.ts', new Set(['p/a.ts', 'p/c.ts'])],
			['p/c.ts', new Set()],
			['p/d.ts', new Set(['p/e.ts'])],
			['p/e.ts', new Set(['p/f.ts'])],
			['p/f.ts', new Set(['p/d.ts'])]
		])
		const cycles = cyclesOf(graph)
		expect(cycles).toEqual([
			['p/a.ts', 'p/b.ts'],
			['p/d.ts', 'p/e.ts', 'p/f.ts']
		])
		expect(unlisted('p', cycles, [['a.ts', 'b.ts']])).toEqual(['p: a cycle of 3: d.ts, e.ts, f.ts'])
		expect(
			unlisted(
				'p',
				[cycles[1]],
				[
					['a.ts', 'b.ts'],
					['d.ts', 'e.ts', 'f.ts']
				]
			)
		).toEqual(['p: the listed cycle a.ts, b.ts is not there as listed any more: CYCLES says so'])
	})
})

describe('the names the packages give', () => {
	it('read each package’s from its reports, and know the ones given twice from before the rule (X15)', () => {
		const given = namesGiven()
		expect(given.get('GameView')).toEqual(new Set(['client']))
		expect(given.get('World')).toEqual(new Set(['engine']))
		// the client's that were the engine's words for other things, renamed
		expect(given.get('FxDef')).toEqual(new Set(['client']))
		expect(given.get('EffectDef')).toEqual(new Set(['engine']))
		for (const name of NAMES_TWICE) expect(given.get(name)?.size, name).toBe(2)
	})
})

describe('what an entry loads', () => {
	it('follows what loads to the end, and nothing that does not', () => {
		const graph = new Map([
			['p/index.ts', new Set(['p/a.ts'])],
			['p/a.ts', new Set(['p/b.ts'])],
			['p/b.ts', new Set()],
			['p/ai/brain.ts', new Set(['p/b.ts'])]
		])
		expect([...reachedFrom('p/index.ts', 'p', graph)].sort()).toEqual(['p/a.ts', 'p/b.ts', 'p/index.ts'])
	})
})

describe('what the engine keeps in a module', () => {
	it('finds a let, and a map, a set or a list made empty, but not a constant or what is read only', () => {
		const source = [
			'let count = 0',
			'export let shared: number | undefined',
			'const seen = new Map<number, Set<string>>()',
			'const listeners = new Set<(game: Game) => void>()',
			'const scratch: Entity[] = []',
			"const KEYS = new Set(['a', 'b'])",
			'const none: ReadonlySet<Entity> = new Set()',
			'const NOTHING: readonly number[] = []',
			'const byWorld = new WeakMap<World, number>()',
			'// let commented = 1',
			'function f() {',
			'\tlet inside = 0',
			'}'
		].join('\n')
		// (a WeakMap is kept too: by world it is worked out again, by anything else it is the code's: each said why)
		expect(moduleState(source)).toEqual(['count', 'shared', 'seen', 'listeners', 'scratch', 'byWorld'])
	})

	it('says why of each thing it lets the engine keep', () => {
		for (const names of [...Object.values(MODULE_STATE), ...Object.values(GAMES_STATE)])
			for (const why of Object.values(names)) expect(why.length).toBeGreaterThan(5)
	})
})

describe('the browser specs', () => {
	it("tells a reach through the console's globals from one through the test handles", () => {
		expect(consoleReaches('page.evaluate(() => window.editor.undo())')).toHaveLength(1)
		expect(consoleReaches('page.evaluate(() => window.game?.session)')).toHaveLength(1)
		expect(consoleReaches('const s = (window as unknown as { fxStage: Stage }).fxStage')).toHaveLength(1)
		expect(consoleReaches('const { game, editor } = window')).toHaveLength(1)
		expect(consoleReaches('page.evaluate(() => window.__v12.editor.undo())')).toEqual([])
		expect(consoleReaches('const { editor } = window.__v12')).toEqual([])
		expect(consoleReaches('window.seen = []; window.editorial = 1 // window.editor')).toEqual([])
	})
})

describe("the entries and the editor's boundary", () => {
	it('reads the files of both packages', () => {
		const client = shippedFiles('client')
		expect(client.length).toBeGreaterThan(100)
		expect(client).toContain('packages/client/src/app/Scene.tsx')
		expect(client).toContain('packages/client/plugin/assetsPackage.ts')
		const editor = shippedFiles('editor')
		expect(editor).toContain('packages/editor/src/editor/MapEditor.ts')
		expect(editor).toContain('packages/editor/plugin/editorFiles.ts')
	})

	it("finds a package's file importing its own barrel, and not a module of it nor another package's (E13)", () => {
		const file = 'packages/engine/src/server/mode.ts'
		expect(importsBarrel(file, '#engine/index')).toBe(true)
		expect(importsBarrel(file, '../index')).toBe(true)
		expect(importsBarrel(file, '..')).toBe(true)
		expect(importsBarrel('packages/engine/src/world.ts', './index')).toBe(true)
		expect(importsBarrel(file, '#engine/game')).toBe(false)
		expect(importsBarrel(file, '../ai/index')).toBe(false)
		expect(importsBarrel(file, './index')).toBe(false)
		expect(importsBarrel('packages/client/src/app/x.ts', '@v12-engine/engine')).toBe(false)
		expect(importsBarrel('packages/client/src/app/x.ts', '#client/index')).toBe(true)
	})

	it('finds an import of the editor in the client where there is one', () => {
		const file = 'packages/client/src/app/x.ts'
		expect(clientCrosses(file, '@v12-engine/editor')).toBe(true)
		expect(clientCrosses(file, '@v12-engine/editor/vite')).toBe(true)
		expect(clientCrosses(file, 'dockview-core')).toBe(true)
		expect(clientCrosses(file, '@gltf-transform/core')).toBe(true)
		expect(clientCrosses(file, '../../../editor/src/index')).toBe(true)
		expect(clientCrosses(file, '../client/maps/storage')).toBe(false)
		expect(clientCrosses(file, '@v12-engine/engine')).toBe(false)
	})

	it('finds a reach of the editor into the client other than by an entry', () => {
		const file = 'packages/editor/src/editor/x.ts'
		const entries = clientEntries()
		expect(entries).toContain('@v12-engine/client')
		expect(entries).toContain('@v12-engine/client/internal')
		expect(editorCrosses(file, '../../../client/src/client/GameClient', entries)).toBe(true)
		expect(editorCrosses(file, '@v12-engine/client/src/client/GameClient', entries)).toBe(true)
		// an entry the client no longer has (the editor's own, before it was a package)
		expect(editorCrosses(file, '@v12-engine/client/editor', entries)).toBe(true)
		expect(editorCrosses(file, '@v12-engine/client/internal', entries)).toBe(false)
		expect(editorCrosses(file, '@v12-engine/client', entries)).toBe(false)
		expect(editorCrosses(file, '../ui/Dock', entries)).toBe(false)
		expect(editorCrosses(file, '@v12-engine/engine', entries)).toBe(false)
	})

	it("finds a test that reaches another package's source by a path, and not one that stays in its own or reads the repository's scripts", () => {
		expect(testsReaching(['apps/example/tests/helpers.ts'])).toEqual([
			{ file: 'apps/example/tests/helpers.ts', name: '../../../packages/client/src/client/messages' }
		])
		expect(testsReaching(['packages/create/tests/create.test.ts']).map((each) => each.name)).toEqual(['../../client/plugin/assetsPackage'])
		expect(testsReaching(['packages/engine/tests/fixture.test.ts', 'packages/editor/tests/mapMerge.test.ts'])).toEqual([])
		expect(REACHING_TESTS.length).toBeLessThanOrEqual(15)
	})

	it('knows what importing an entry loads: the client and launch, and a component where the kit or an app is', () => {
		expect(staticImports("import type { A } from './a'\nimport { type B } from './b'\nimport { c } from './c'")).toEqual(['./c'])
		const loaded = loadedBy(`${CLIENT}/api/client.ts`)
		expect(loaded).toContain(`${CLIENT}/lite/client/LiteGameClient.ts`)
		expect(loaded).toContain(`${CLIENT}/ui/launch.ts`)
		expect(loadedBy(`${CLIENT}/ui/kit/index.ts`).some((file) => file.endsWith('.tsx'))).toBe(true)
		expect(loadedBy(`${CLIENT}/app/index.ts`)).toContain(`${CLIENT}/ui/GameMount.tsx`)
	})
})

describe('the interface', () => {
	it('knows a picker over a registry list that cannot be searched', () => {
		expect(unsearchedSelects('<Select value={x} options={units.map((u) => ({ value: u.id, label: u.name }))} />')).toHaveLength(1)
		expect(unsearchedSelects('<Select searchable value={x} options={units.map((u) => ({ value: u.id, label: u.name }))} />')).toEqual([])
		expect(unsearchedSelects("<Select value={x} options={['low', 'high']} />")).toEqual([])
	})

	it('knows a scene, a lobby or overlays made as a module is imported (C8)', () => {
		expect(madeAtImport('export const onlineScene = defineOnlineScene()')).toEqual(['1: export const onlineScene = defineOnlineScene()'])
		expect(madeAtImport('const a = 1\nexport const pageOverlays: Overlays = createOverlays()')).toHaveLength(1)
		// what makes one when called, and what is no instance, are not
		expect(madeAtImport('export function onlineScene() {}\nexport const look = cva()\nexport const defaults = { createdAt: 0 }')).toEqual([])
	})

	it('knows a native control drawn past the kit (U7)', () => {
		expect(nativeControls("<div>\n\t<button class='x' onClick={go}>Go</button>\n\t<label>\n\t\t<input type='file' />")).toEqual([2, 3, 4])
		expect(nativeControls('<details>\n<textarea />\n<select>')).toEqual([1, 2, 3])
		// the kit's, a word in a comment, and what only starts the same are not
		expect(nativeControls("<Button variant='face'>Go</Button>\n// a <button> of the kit's\n<Label>\n<buttonish />\n<TextField />")).toEqual([])
	})

	it('knows English written out in the interface, from words that are keys and from code (campaign plan LO1)', () => {
		expect(
			writtenWords(
				"<div>\n\t<Button onClick={go}>Go on</Button>\n\t<span title='Hello there'>{x}</span>\n<Text>\n\t\tPut them all\n\t\tback\n</Text>"
			)
		).toEqual(['2: Go on', '5: Put them all back', '3: title=Hello there'])
		// words that are keys, an arrow and a comparison, types, a key of the keyboard and a comment are not
		expect(
			writtenWords(
				"<span>{words.text('ui.go')}</span>\nconst f = (a) => a > max && b < min\nconst m: Record<string, Accessor<number>> = {}\n<Kbd>Alt</Kbd>\n// <b>Hello there</b>\n<i title={words.text('ui.x')} />"
			)
		).toEqual([])
	})

	it('knows a native control made by hand past the kit (U7)', () => {
		expect(createdControls('const a = 1\nconst b = document.createElement(\'button\')\nconst c = el.createElement("input")')).toEqual([2, 3])
		expect(createdControls('const s = createElement(`select`)\ncreateElement( "textarea" )')).toEqual([1, 2])
		// a div, a comment, and a name that only starts the same are not
		expect(createdControls("const d = document.createElement('div')\n// createElement('button')\ncreateElement('buttons')")).toEqual([])
	})
})

describe('Babylon gone', () => {
	it('knows a module of Babylon’s from Lite’s, in an import of any kind, and leaves a comment be', () => {
		expect(babylonImports("import { Scene } from '@babylonjs/core/scene.js'")).toEqual(['@babylonjs/core/scene.js'])
		expect(babylonImports("const gui = await import('@babylonjs/gui')\nimport '@babylonjs/loaders/glTF/index.js'")).toEqual([
			'@babylonjs/gui',
			'@babylonjs/loaders/glTF/index.js'
		])
		expect(babylonImports("import { Engine } from '@babylonjs/lite'\nimport { x } from '@babylonjs/lite/lib/x.js'")).toEqual([])
		expect(babylonImports("// import { Scene } from '@babylonjs/core'\nconst a = 1")).toEqual([])
		expect(BABYLON_MODULE.test('@babylonjs/havok')).toBe(true)
		expect(BABYLON_MODULE.test('@babylonjs/lite')).toBe(false)
	})
})

describe('the lite lint', async () => {
	const { BABYLON, babylonReached, resolveImport, staticGraph } = await import('./graph.mjs')
	const { hotAcceptFrom, liteReaches } = await import('./lite.mjs')

	it('follows imports across the packages by their entries, and stops at what is no file of them', () => {
		expect(resolveImport('packages/editor/src/x.ts', '@v12-engine/client/common')).toEqual({ file: 'packages/client/src/api/common.ts' })
		expect(resolveImport('packages/editor/src/x.ts', '#editor/editor/history')).toEqual({ file: 'packages/editor/src/editor/history.ts' })
		expect(resolveImport('packages/editor/src/x.ts', '@babylonjs/core/scene.js')).toEqual({ name: '@babylonjs/core/scene.js' })
		expect(resolveImport('packages/editor/src/x.ts', './nothing-here.css')).toBeUndefined()
		expect(BABYLON.test('@babylonjs/gui/2D/controls/control.js')).toBe(true)
		expect(BABYLON.test('@babylonjs/havok')).toBe(true)
		expect(BABYLON.test('@babylonjs/lite')).toBe(false)
	})

	it('finds no Babylon where an entry loads none, and walks what it loads', () => {
		expect(babylonReached('packages/client/src/api/client.ts')).toEqual([])
		expect(babylonReached('packages/client/src/api/common.ts')).toEqual([])
		expect(staticGraph('packages/client/src/api/client.ts').from.size).toBeGreaterThan(10)
	})

	it('says each file that brings Babylon in, once, by its shortest way', () => {
		const reached = () => [
			{ name: '@babylonjs/core/scene.js', by: 'b.ts', way: ['a.ts', 'b.ts'] },
			{ name: '@babylonjs/core/Maths/math.js', by: 'b.ts', way: ['a.ts', 'b.ts'] },
			{ name: '@babylonjs/gui/x.js', by: 'c.ts', way: ['a.ts', 'c.ts'] }
		]
		expect(liteReaches(['a.ts'], reached)).toEqual(['a.ts: a.ts → b.ts imports @babylonjs/core/scene.js', 'a.ts: a.ts → c.ts imports @babylonjs/gui/x.js'])
		expect(liteReaches(['a.ts'], () => [])).toEqual([])
	})

	it("reads where the dev server's plugin has a module of extensions import from", () => {
		expect(hotAcceptFrom(`export const HOT_ACCEPT =\n\t"import { hotExtensions as h } from '@v12-engine/editor'\\nif"`)).toBe('packages/editor/src/index.ts')
		expect(hotAcceptFrom()).toBe('packages/editor/src/scene.ts')
	})
})
