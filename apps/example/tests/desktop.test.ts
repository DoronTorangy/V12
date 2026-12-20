/**
 * The desktop example (S59, campaign plan SH2, `apps/desktop`): the campaign starter in an Electron shell (FS5). The
 * shell runs only in Electron (`npm run app` there, `npm run package`, the install test's `empty-desktop`), which no test
 * here starts: what is checked is that the page, the preload script and the main process agree, where a mismatch is only
 * found once the app is started (a channel nobody answers, a page the shell does not find, an icon that is not there)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const DESKTOP = join(import.meta.dirname, '../../desktop')
const read = (path: string) => readFileSync(join(DESKTOP, path), 'utf8')
const manifest = JSON.parse(read('package.json'))
const scripts = manifest.scripts as Record<string, string>
const app = read('electron/app.mjs')
const preload = read('electron/preload.cjs')
/** The page's own files, those of the starter's folders among them, by their path in the app */
const pageFiles = () =>
	readdirSync(join(DESKTOP, 'src'), { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && /\.(ts|json)$/.test(entry.name))
		.map((entry) => relative(DESKTOP, join(entry.parentPath, entry.name)).split('\\').join('/'))

describe('the desktop example', () => {
	it('has a shell that shows the page being developed, and packs the page that is built', () => {
		// the dev server the shell opens is the one its script starts, on the same port
		expect(scripts.dev).toContain(`--port ${/const PORT = (\d+)/.exec(read('electron/dev.mjs'))![1]} --strictPort`)
		// Electron's main process is the package's `main`, and what it packs is where Vite builds to (`dist`, Vite's own default)
		expect(manifest.main).toBe('electron/main.mjs')
		expect(app).toContain("join(here, '..', 'dist')")
		expect(read('electron/package.mjs')).toContain("join(project, 'dist')")
		expect(read('vite.config.ts')).not.toMatch(/outDir/)
		// every file the main process imports is one the package puts in the app
		const runs = /const RUNS = \[([^\]]+)\]/.exec(read('electron/package.mjs'))![1]
		for (const file of [
			'main.mjs',
			'app.mjs',
			...[...app.matchAll(/from '\.\/([\w.]+)'/g)].map(([, file]) => file),
			'preload.cjs',
			'presentation.node'
		])
			expect(runs, file).toContain(`'${file}'`)
	})

	it('starts over the whole screen with no frame and no Space, the bars hidden, which the Windowed setting changes', () => {
		expect(app).toMatch(/over: startsOver = true/)
		expect(app).toContain("fullscreenable: process.platform !== 'darwin'")
		expect(app).toContain('win.setSimpleFullScreen(on)')
		expect(app).toContain('export const HIDE_BARS = 0x2 | 0x8')
		expect(read('src/desktop.ts')).toContain("id: 'windowed'")
		expect(read('src/desktop.ts')).toContain('fullscreenHost: gameFullscreen')
	})

	it('answers each thing the page may ask, from the page alone, and the page asks only through the bridge', () => {
		const asked = new Set([...preload.matchAll(/ipcRenderer\.(?:invoke|send)\('(v12:[\w-]+)'/g)].map(([, channel]) => channel))
		const answered = new Set([...app.matchAll(/ipcMain\.(?:handle|on)\(\s*'(v12:[\w-]+)'/g)].map(([, channel]) => channel))
		expect([...asked].sort()).toEqual([...answered].sort())
		// each question checked to be the page's own
		expect(app.match(/ipcMain\.handle\(/g)!.length).toBe(app.match(/allowed\(/g)!.length)
		expect(app).toContain('contextIsolation: true, sandbox: true, nodeIntegration: false')
		// the bridge the preload script makes is the one the page's types say
		const shell = read('src/shell.ts')
		const bridge = /export interface ShellBridge \{([\s\S]*?)\n\}/.exec(shell)![1]
		const declared = [...bridge.matchAll(/^\t(\w+)[(:]/gm)].map(([, name]) => name).sort()
		const exposed = [...preload.matchAll(/^\t(\w+): /gm)].map(([, name]) => name).sort()
		expect(exposed).toEqual(declared)
		// and Electron is named in no file of the page: the game and its launch are a page's
		for (const file of pageFiles()) expect(read(file), file).not.toMatch(/from 'electron'|ipcRenderer/)
		for (const file of pageFiles()) if (file !== 'src/shell.ts') expect(read(file), file).not.toMatch(/v12Shell/)
	})

	it("has the updater on a placeholder, with no key of its own: Electron's autoUpdater on static files", () => {
		const config = read('electron/config.mjs')
		const address = /export const UPDATES = '([^']+)'/.exec(config)![1]
		expect(new URL(address).hostname.endsWith('.invalid')).toBe(true)
		expect(app).toContain('updatesOf(autoUpdater, feedOf(UPDATES), app.isPackaged)')
		// asked only by a release built to have one
		expect(read('src/desktop.ts')).toContain("import.meta.env.VITE_DESKTOP_UPDATES !== 'on'")
		// and no key or certificate anywhere in the app
		for (const file of readdirSync(join(DESKTOP, 'electron'), { recursive: true }) as string[]) expect(file).not.toMatch(/\.(key|p12|pfx|pem)$/)
	})

	it('serves its page under its own policy, which its own tests hold to its origin', () => {
		// (the policy itself is the layer's test's: `tests/main.test.ts`; this app reaches no other's code by a path)
		expect(app).toContain('const policy = contentPolicy(connect)')
		expect(app).toContain("protocol.handle('app', (request) => answer(dist, request, policy))")
		expect(read('tests/main.test.ts')).toContain("expect(directives['default-src']).toEqual([\"'self'\"])")
	})

	it('has the icons its window and its bundle name, and Electron at one version', () => {
		for (const icon of ['electron/icons/icon.png', 'electron/icons/icon.icns']) expect(existsSync(join(DESKTOP, icon)), icon).toBe(true)
		expect(manifest.devDependencies.electron).toMatch(/^\d+\.\d+\.\d+$/)
		// fetched as it is first asked for, not by the install: no install script brings it
		expect(Object.keys(manifest.scripts)).not.toContain('postinstall')
	})

	it("asks no network for anything: the typefaces are the client's, and its page names no other site", () => {
		expect(read('src/main.ts')).toContain("import '@v12-engine/client/fonts.css'")
		// (an SVG's namespace is a name, not an address)
		for (const file of ['index.html', ...pageFiles()]) expect(read(file).replaceAll('http://www.w3.org/', ''), file).not.toMatch(/https?:\/\//)
	})
})
