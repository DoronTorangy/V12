/**
 * The names of the library (L30): what one imports by what one is doing. A game's rules from `@v12-engine/engine`, its view
 * and `launch` from `@v12-engine/client`, and apart from those: the computer player's kit, a server, what tests are written
 * with (a world's, and a cinematic's), the map editor, the interface kit, the views a tool draws a world with, an app of scenes, and the dev server's plugin
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as client from '@v12-engine/client'
import * as app from '@v12-engine/client/app'
import * as editor from '@v12-engine/editor'
import * as kit from '@v12-engine/client/kit'
import * as hud from '@v12-engine/client/hud'
import * as debug from '@v12-engine/client/debug'
import * as parts from '@v12-engine/client/lite-views'
import * as testing from '@v12-engine/client/testing'
import * as looksFile from '@v12-engine/client/looks-file'
import * as vite from '@v12-engine/client/vite'
import * as editorVite from '@v12-engine/editor/vite'
import * as engine from '@v12-engine/engine'
import * as ai from '@v12-engine/engine/ai'
import * as server from '@v12-engine/engine/server'
import { fixtureGame, flatTerrain, order, run, TEST_PLAYERS, testWorld } from '@v12-engine/engine/testing'

describe('the names of the library', () => {
	it('are what each package gives under its own name (`exports`), and nothing else is reached', () => {
		const given = (folder: string) => {
			const { name, exports } = JSON.parse(readFileSync(join(import.meta.dirname, '../../..', folder, 'package.json'), 'utf8'))
			return Object.keys(exports).map((path: string) => (path === '.' ? name : `${name}${path.slice(1)}`))
		}
		expect(given('packages/engine').sort()).toEqual([
			'@v12-engine/engine',
			'@v12-engine/engine/ai',
			'@v12-engine/engine/debug',
			// the pack of content's schema (campaign plan RC6), a file of data
			'@v12-engine/engine/schemas/pack.schema.json',
			'@v12-engine/engine/server',
			'@v12-engine/engine/testing'
		])
		expect(given('packages/client').sort()).toEqual([
			'@v12-engine/client',
			'@v12-engine/client/app',
			'@v12-engine/client/campaign-worker',
			// what the client's parts share, and the renderer's views: names a tool or a package of its own builds with
			'@v12-engine/client/common',
			'@v12-engine/client/debug',
			'@v12-engine/client/fonts.css',
			'@v12-engine/client/ground',
			'@v12-engine/client/hud',
			'@v12-engine/client/internal',
			'@v12-engine/client/internal-common',
			'@v12-engine/client/kit',
			// the main entry under the name it had while two renderers stood (`/lite`), kept for the games that import it
			'@v12-engine/client/lite',
			'@v12-engine/client/lite-views',
			'@v12-engine/client/looks-file',
			'@v12-engine/client/styles.css',
			'@v12-engine/client/tailwind.css',
			'@v12-engine/client/testing',
			'@v12-engine/client/vite'
		])
		// the map editor, a package of its own: a game without it installs none of it
		expect(given('packages/editor').sort()).toEqual([
			'@v12-engine/editor',
			// the `v12 film` command, which the vite plugin's server and the command line share
			'@v12-engine/editor/film-command',
			// the editor's stage on the renderer, fetched as it opens
			'@v12-engine/editor/lite',
			'@v12-engine/editor/map-command',
			// the editor as a scene of an app, alone: little named, the rest fetched as it opens
			'@v12-engine/editor/scene',
			'@v12-engine/editor/styles.css',
			'@v12-engine/editor/testing',
			'@v12-engine/editor/vite'
		])
		// each as it is written, for this repository, and as it is built, for whoever installs it: scripts/lint/entries.mjs
	})

	it('each have what one comes to them for', () => {
		expect(typeof engine.createWorld).toBe('function')
		expect(typeof client.launch).toBe('function')
		expect(typeof engine.createGame).toBe('function')
		expect(typeof client.loadGame).toBe('function')
		expect(typeof server.startServer).toBe('function')
		expect(typeof ai.defineBrain).toBe('function')
		expect(typeof editor.openEditor).toBe('function')
		expect(typeof app.startApp).toBe('function')
		expect(typeof kit.useOverlays).toBe('function')
		expect(typeof kit.Button).toBe('function')
		expect(typeof vite.assetsPackage).toBe('function')
		expect(typeof editorVite.editorFiles).toBe('function')
		expect(typeof parts.createLiteWorldView).toBe('function')
		// what a game's tests play its cinematics with
		expect(typeof testing.stepCinematic).toBe('function')
		expect(typeof testing.testStage).toBe('function')
		// the HUD's parts, each a component of the client alone (S18)
		for (const name of [
			'Hud',
			'CommandCard',
			'Minimap',
			'SelectionPanel',
			'Resources',
			'OutcomeWidget',
			'Saves',
			'HeroPanel',
			'ShopWindow',
			'PauseMenuScreen'
		])
			expect(typeof (hud as Record<string, unknown>)[name], name).toBe('function')
	})

	it('keep apart what a game needs every day from what a tool is made of', () => {
		// a game's view is written with these
		for (const name of ['createLiteClient', 'liteView', 'presetView', 'viewListener', 'isGameEvent']) expect(client).toHaveProperty(name)
		// what the editor writes of how units look is an entry of its own
		expect(looksFile).toHaveProperty('layLooks')
		// a tool that draws a world its own way is made of these
		for (const name of ['FogField', 'RtsCamera', 'ModelPreviews', 'LiteCellLayers', 'FxView']) {
			expect(parts).toHaveProperty(name)
			expect(client).not.toHaveProperty(name)
		}
		// what shows a game, with its HUD, is loaded when one is launched: by name, it is an app's part
		expect(client).not.toHaveProperty('GameMount')
		expect(app).toHaveProperty('GameMount')
		expect(client).not.toHaveProperty('ErrorScreen')
		expect(app).toHaveProperty('ErrorScreen')
		// the debug tools are an entry of their own, which the HUD fetches the first time one is drawn (U14)
		for (const name of ['DebugPanel', 'Entities', 'Inspector', 'LogConsole', 'PerfList', 'StatsWindow']) {
			expect(debug).toHaveProperty(name)
			expect(hud).not.toHaveProperty(name)
		}
		// the editor and the server are not in what a game ships with
		expect(client).not.toHaveProperty('openEditor')
		expect(client).not.toHaveProperty('EditorClient')
		expect(engine).not.toHaveProperty('startServer')
	})
})

describe('what a game’s tests are written with', () => {
	it('makes a small world of any game, steps it, and gives its units orders', async () => {
		// a unit that walks is all it needs: the engine's fixture game, not melee (RP1)
		const world = await testWorld(fixtureGame())
		expect([...world.players.keys()]).toEqual(TEST_PLAYERS.map((player) => player.id))
		const unit = world.spawn('soldier', 1, { x: 10, z: 10 })
		order(world, [unit], { type: 'move', point: { x: 30, z: 10 } })
		const took = run(world, 20, () => unit.pos.x > 29)
		expect(took).toBeLessThan(20)
		expect(unit.pos.x).toBeGreaterThan(29)
		world.dispose()
	})

	it('as the test says: another game, other ground, other players', async () => {
		const world = await testWorld(
			{ ...fixtureGame(), id: 'other' },
			{
				terrain: flatTerrain(32),
				seed: 3,
				players: [
					{ id: 1, name: 'Defender', team: 1, color: [0, 0, 1] },
					{ id: 2, name: 'Invaders', team: 2, color: [1, 0, 0] }
				]
			}
		)
		expect(world.terrain.width).toBe(32)
		expect(world.registry.game).toBe('other')
		expect(world.players.size).toBe(2)
		world.dispose()
	})
})
