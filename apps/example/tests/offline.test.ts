/**
 * The example's page with no network (S59): the service worker a build is given (`scripts/offline.ts`, and the
 * worker itself, `scripts/offline.worker.js`), run here as a browser runs it, with a network and caches made for
 * the test
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildFiles, versionOf, workerSource } from '../scripts/offline'

const ORIGIN = 'https://game.test'
const SCOPE = `${ORIGIN}/play/`

/** What a browser keeps for a site: caches by name, each of answers by address */
class Caches {
	readonly all = new Map<string, Map<string, Response>>()
	keys = async () => [...this.all.keys()]
	delete = async (name: string) => this.all.delete(name)
	open = async (name: string) => {
		if (!this.all.has(name)) this.all.set(name, new Map())
		const kept = this.all.get(name)!
		return {
			match: async (address: string) => kept.get(address)?.clone(),
			put: async (address: string, response: Response) => void kept.set(address, response)
		}
	}
}

/** A site: its files by path, what was asked of it, and whether it can be reached */
class Network {
	asked: string[] = []
	down = false
	constructor(public files: Record<string, string>) {}
	fetch = async (asked: string | Request) => {
		const address = typeof asked === 'string' ? asked : asked.url
		this.asked.push(address)
		if (this.down) throw new TypeError('Failed to fetch')
		const path = address.slice(SCOPE.length)
		return path in this.files ? new Response(this.files[path]) : new Response('not found', { status: 404 })
	}
}

/** A worker of a build, started as a browser starts one: what it listens to, to tell it what a browser would */
function startWorker(files: Record<string, string>, caches: Caches, network: Network) {
	const hashes = Object.fromEntries(Object.entries(files).map(([path, text]) => [path, `hash of ${text}`]))
	const heard = new Map<string, (event: any) => void>()
	const self = {
		registration: { scope: SCOPE },
		clients: { claimed: false, claim: async () => void (self.clients.claimed = true) },
		skipped: false,
		skipWaiting: async () => void (self.skipped = true),
		addEventListener: (name: string, listener: (event: any) => void) => void heard.set(name, listener)
	}
	new Function('self', 'caches', 'fetch', workerSource(hashes))(self, caches, network.fetch)
	/** An event the worker is given time for (`waitUntil`) */
	const lasting = async (name: string) => {
		let work: Promise<unknown> = Promise.resolve()
		heard.get(name)!({ waitUntil: (promise: Promise<unknown>) => (work = promise) })
		await work
	}
	return {
		self,
		version: versionOf(hashes),
		install: () => lasting('install'),
		activate: () => lasting('activate'),
		/** What the worker answers a request with: nothing, where it leaves it to the browser */
		ask(address: string, init?: RequestInit): Promise<Response> | undefined {
			let answer: Promise<Response> | undefined
			heard.get('fetch')!({ request: new Request(address, init), respondWith: (response: Promise<Response>) => (answer = response) })
			return answer
		},
		tell: (data: unknown) => heard.get('message')!({ data })
	}
}

const BUILD = {
	'index.html': '<game>',
	'launch.html': '<launch>',
	'assets/app-1.js': 'code',
	'models/knight.glb': 'a knight',
	'sounds/theme.mp3': '0123456789'
}

describe('the page with no network', () => {
	it('keeps every file of the build as it is installed, and answers from them when the network is gone', async () => {
		const caches = new Caches()
		const network = new Network(BUILD)
		const worker = startWorker(BUILD, caches, network)
		await worker.install()
		await worker.activate()
		expect(network.asked.sort()).toEqual(
			Object.keys(BUILD)
				.map((path) => SCOPE + path)
				.sort()
		)
		expect(worker.self.clients.claimed).toBe(true)

		network.down = true
		network.asked = []
		expect(await (await worker.ask(`${SCOPE}models/knight.glb`))!.text()).toBe('a knight')
		// the app's page is where it is served from, whatever is asked after `?`
		expect(await (await worker.ask(SCOPE))!.text()).toBe('<game>')
		expect(await (await worker.ask(`${SCOPE}?scene=dev`))!.text()).toBe('<game>')
		expect(await (await worker.ask(`${SCOPE}launch.html`))!.text()).toBe('<launch>')
		expect(network.asked).toEqual([])
	})

	it('leaves alone what is not a file of the build: a game server, another site, anything sent', () => {
		const worker = startWorker(BUILD, new Caches(), new Network(BUILD))
		expect(worker.ask(`${SCOPE}api/maps`)).toBeUndefined()
		expect(worker.ask(`${ORIGIN}/elsewhere/index.html`)).toBeUndefined()
		expect(worker.ask('https://other.test/play/index.html')).toBeUndefined()
		expect(worker.ask(`${SCOPE}index.html`, { method: 'POST', body: 'x' })).toBeUndefined()
	})

	it('is not installed with a file missing: a game with no network must have all of it', async () => {
		const network = new Network({ ...BUILD })
		delete network.files['models/knight.glb']
		await expect(startWorker(BUILD, new Caches(), network).install()).rejects.toThrow(/knight\.glb answered 404/)
	})

	it('a new build asks only for what changed, takes the rest from the one before, and throws that one away', async () => {
		const caches = new Caches()
		const first = startWorker(BUILD, caches, new Network(BUILD))
		await first.install()
		await first.activate()

		const changed = { ...BUILD, 'assets/app-1.js': 'new code', 'models/archer.glb': 'an archer' }
		const network = new Network(changed)
		const second = startWorker(changed, caches, network)
		expect(second.version).not.toBe(first.version)
		await second.install()
		expect(network.asked.sort()).toEqual([`${SCOPE}assets/app-1.js`, `${SCOPE}models/archer.glb`])
		// both kept until the new one is the page's: the old pages are still answered by the old files
		expect((await caches.keys()).sort()).toEqual([`game-${first.version}`, `game-${second.version}`].sort())
		await second.activate()
		expect(await caches.keys()).toEqual([`game-${second.version}`])

		network.down = true
		expect(await (await second.ask(`${SCOPE}assets/app-1.js`))!.text()).toBe('new code')
		expect(await (await second.ask(`${SCOPE}models/knight.glb`))!.text()).toBe('a knight')
	})

	it('waits for the old pages to be closed, unless a page says to take it now', () => {
		const worker = startWorker(BUILD, new Caches(), new Network(BUILD))
		expect(worker.self.skipped).toBe(false)
		worker.tell('something else')
		expect(worker.self.skipped).toBe(false)
		worker.tell('update')
		expect(worker.self.skipped).toBe(true)
	})

	it('gives a part of a file to whoever asks for one, as music played from a file does', async () => {
		const worker = startWorker(BUILD, new Caches(), new Network(BUILD))
		await worker.install()
		const part = async (range: string) => {
			const answer = (await worker.ask(`${SCOPE}sounds/theme.mp3`, { headers: { Range: range } }))!
			return [answer.status, answer.headers.get('Content-Range'), await answer.text()]
		}
		expect(await part('bytes=2-5')).toEqual([206, 'bytes 2-5/10', '2345'])
		expect(await part('bytes=7-')).toEqual([206, 'bytes 7-9/10', '789'])
		expect(await part('bytes=-3')).toEqual([206, 'bytes 7-9/10', '789'])
		expect(await part('bytes=4-99')).toEqual([206, 'bytes 4-9/10', '456789'])
		expect((await part('bytes=20-30'))[0]).toBe(416)
	})
})

describe('the list of a build', () => {
	let folder = ''
	afterEach(() => rmSync(folder, { recursive: true, force: true }))

	it('is every file of it by what is in it, the worker itself and what a system leaves behind apart', () => {
		folder = mkdtempSync(join(tmpdir(), 'offline-'))
		mkdirSync(join(folder, 'assets'))
		mkdirSync(join(folder, 'models'))
		for (const [path, text] of Object.entries({
			'index.html': 'a',
			'assets/app.js': 'b',
			'assets/app.js.map': 'c',
			'models/knight.glb': 'd',
			'models/.DS_Store': 'e',
			'sw.js': 'f'
		}))
			writeFileSync(join(folder, path), text)
		const files = buildFiles(folder)
		expect(Object.keys(files)).toEqual(['assets/app.js', 'index.html', 'models/knight.glb'])
		// the same files are the same version, and one changed is another
		expect(versionOf(buildFiles(folder))).toBe(versionOf(files))
		writeFileSync(join(folder, 'models/knight.glb'), 'another knight')
		const after = buildFiles(folder)
		expect(after['index.html']).toBe(files['index.html'])
		expect(after['models/knight.glb']).not.toBe(files['models/knight.glb'])
		expect(versionOf(after)).not.toBe(versionOf(files))
		// and a game says what it does not keep
		expect(Object.keys(buildFiles(folder, { leaveOut: (path) => path.startsWith('models/') }))).toEqual(['assets/app.js', 'index.html'])
	})
})
