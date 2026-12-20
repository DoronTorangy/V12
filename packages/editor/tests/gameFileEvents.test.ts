/**
 * The dev server tells the page that a file changed (its socket), and the page asks after the files it watches then:
 * not every second and a half
 */
import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { announceFileChanges, ASSET_FILES_EVENT, assetEventsScript, assetFileOf, GAME_FILES_EVENT } from '../plugin/gameFileEvents.ts'

const pushed = vi.hoisted(() => ({ listener: undefined as (() => void) | undefined, available: true }))
vi.mock('#editor/editor/projectEvents', () => ({
	onProjectFilesChanged: (listener: () => void) => {
		if (!pushed.available) return undefined
		pushed.listener = listener
		return () => (pushed.listener = undefined)
	}
}))
const { projectFiles } = await import('#editor/editor/gameFiles')

describe('the dev server announces changed files', () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => vi.useRealTimers())

	it('sends one event for the files of a save, and none for what is not the project’s', () => {
		const watcher = new EventEmitter()
		const sent: unknown[] = []
		announceFileChanges({ watcher, ws: { send: (payload) => sent.push(payload) } }, '/project')
		watcher.emit('change', '/project/src/games/td/waves.json')
		watcher.emit('add', '/project/src/games/td/more.json')
		watcher.emit('change', '/project/node_modules/x/index.js')
		watcher.emit('change', '/elsewhere/file.json')
		expect(sent).toEqual([])
		vi.advanceTimersByTime(100)
		expect(sent).toEqual([{ type: 'custom', event: GAME_FILES_EVENT, data: { file: 'src/games/td/more.json' } }])
		watcher.emit('unlink', '/project/.git/HEAD')
		vi.advanceTimersByTime(100)
		expect(sent).toHaveLength(1)
	})

	it('says the file a whole write puts in place, not the one it was written to on the way (RV39)', () => {
		const watcher = new EventEmitter()
		const sent: unknown[] = []
		announceFileChanges({ watcher, ws: { send: (payload) => sent.push(payload) } }, '/project')
		watcher.emit('change', '/project/src/games/td/waves.json')
		watcher.emit('unlink', '/project/src/games/td/.waves.json.0123456789ab.writing')
		vi.advanceTimersByTime(100)
		expect(sent).toEqual([{ type: 'custom', event: GAME_FILES_EVENT, data: { file: 'src/games/td/waves.json' } }])
	})
})

describe('the dev server announces models and textures saved (MF3)', () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => vi.useRealTimers())

	it('names a model or texture by its path in its folder, the game’s own or the shared one', () => {
		expect(assetFileOf('public/models/units/hero.glb')).toEqual({ kind: 'models', path: 'units/hero.glb' })
		expect(assetFileOf('apps/example/public/melee/models/barracks.GLB')).toEqual({ kind: 'models', path: 'barracks.GLB' })
		expect(assetFileOf('apps/example/public/melee/textures/ground/grass.png')).toEqual({ kind: 'textures', path: 'ground/grass.png' })
		expect(assetFileOf('apps/desktop/public/games/campaign/models/units/golem.glb')).toEqual({ kind: 'models', path: 'units/golem.glb' })
		expect(assetFileOf('public/textures/rock.jpg')).toEqual({ kind: 'textures', path: 'rock.jpg' })
		expect(assetFileOf('public/models/pack.bin')).toBeUndefined()
		expect(assetFileOf('public/sounds/hit.mp3')).toBeUndefined()
		expect(assetFileOf('src/games/melee/models.ts')).toBeUndefined()
		expect(assetFileOf('src/models/hero.glb')).toBeUndefined()
	})

	it('puts a call to the client in every page, on the event the plugin sends', () => {
		const script = assetEventsScript()
		// fetched as a save comes: a static import is the whole client on every page's first load
		expect(script).toContain(`import("@v12-engine/client")`)
		expect(script).not.toMatch(/^\s*import\s*[{*\w]/m)
		expect(script).toContain(`import.meta.hot?.on("${ASSET_FILES_EVENT}"`)
		expect(assetEventsScript('./client.ts')).toContain(`import("./client.ts")`)
	})

	it('sends one event for the models and textures of a save, besides the file event, and none for a model taken away', () => {
		const watcher = new EventEmitter()
		const sent: { event: string; data: unknown }[] = []
		announceFileChanges({ watcher, ws: { send: (payload) => sent.push({ event: payload.event, data: payload.data }) } }, '/project')
		watcher.emit('change', '/project/public/melee/models/hero.glb')
		watcher.emit('add', '/project/public/melee/models/pine.glb')
		watcher.emit('change', '/project/public/textures/grass.png')
		watcher.emit('change', '/project/public/melee/models/hero.glb')
		watcher.emit('unlink', '/project/public/melee/models/old.glb')
		vi.advanceTimersByTime(100)
		expect(sent.map((one) => one.event)).toEqual([GAME_FILES_EVENT, ASSET_FILES_EVENT])
		expect(sent[1].data).toEqual({ models: ['hero.glb', 'pine.glb'], textures: ['grass.png'] })
		// the next save is its own event, and a save of a file that is not an asset sends none
		watcher.emit('change', '/project/src/games/melee/waves.json')
		vi.advanceTimersByTime(100)
		expect(sent.map((one) => one.event)).toEqual([GAME_FILES_EVENT, ASSET_FILES_EVENT, GAME_FILES_EVENT])
		watcher.emit('unlink', '/project/public/models/gone.glb')
		vi.advanceTimersByTime(100)
		expect(sent).toHaveLength(4)
	})
})

describe('a file watched in the project', () => {
	let version = 'a'
	beforeEach(() => {
		vi.useFakeTimers()
		vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
		vi.stubGlobal('document', { hidden: false })
		vi.stubGlobal('location', { href: 'http://localhost/' })
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify({ version, text: version }), { status: 200 }))
		)
		pushed.available = true
	})
	afterEach(() => {
		vi.useRealTimers()
		vi.unstubAllGlobals()
	})

	it('is asked after when the server says a file changed, and not on a timer', async () => {
		const files = projectFiles('td')
		await files.read('waves.json')
		const heard = vi.fn()
		const stop = files.watch!('waves.json', heard)
		await vi.advanceTimersByTimeAsync(0)
		const asked = vi.mocked(fetch).mock.calls.length
		await vi.advanceTimersByTimeAsync(10_000)
		expect(fetch).toHaveBeenCalledTimes(asked)
		version = 'b'
		pushed.listener!()
		await vi.advanceTimersByTimeAsync(0)
		expect(heard).toHaveBeenCalledTimes(1)
		stop()
		expect(pushed.listener).toBeUndefined()
	})

	it('asks every so often where the server cannot say', async () => {
		pushed.available = false
		const files = projectFiles('td')
		await files.read('waves.json')
		const heard = vi.fn()
		const stop = files.watch!('waves.json', heard)
		await vi.advanceTimersByTimeAsync(0)
		version = 'c'
		await vi.advanceTimersByTimeAsync(1600)
		expect(heard).toHaveBeenCalledTimes(1)
		stop()
	})
})
