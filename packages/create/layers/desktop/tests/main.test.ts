// @if tests
/** What the main process does with the page's words: the disk's, the scheme's and the updater's parts, which need no Electron to run */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript for the main process, with no types of its own
import { fileNameOf, logFiles, recordFiles } from '../electron/files.mjs'
// @ts-expect-error plain JavaScript for the main process, with no types of its own
import { answer, contentPolicy } from '../electron/serve.mjs'
// @ts-expect-error plain JavaScript for the main process, with no types of its own
import { feedOf, updatesOf } from '../electron/updates.mjs'
// @ts-expect-error plain JavaScript for the main process, with no types of its own
import { UPDATES } from '../electron/config.mjs'
import { EventEmitter } from 'node:events'

/** A folder of the system's for one test, inside one for the file, which goes when the file's tests are done */
const under = mkdtempSync(join(tmpdir(), 'v12-electron-test-'))
const folder = () => mkdtempSync(join(under, 'case-'))
afterAll(() => rmSync(under, { recursive: true, force: true }))

describe('records', () => {
	it('keeps a record whole and leaves no partial file', async () => {
		const base = folder()
		const records = recordFiles(base)
		await records.write('saves', 'one', '{"id":"one"}')
		expect(await records.read('saves', 'one')).toBe('{"id":"one"}')
		expect(await records.list('saves')).toEqual(['{"id":"one"}'])
		expect(readdirSync(join(base, 'saves'))).toEqual(['one.json'])
		await records.remove('saves', 'one')
		expect(await records.read('saves', 'one')).toBeUndefined()
	})

	it('says nothing of a folder not made yet', async () => {
		expect(await recordFiles(folder()).list('saves')).toEqual([])
	})

	it("keeps a record of any id inside its folder, and refuses a folder that is not the app's", async () => {
		const base = folder()
		const records = recordFiles(base)
		// a checkpoint's id, and ids that would leave the folder were they a path
		const ids = ['checkpoint:desktop:campaign-mission:{"mission":"homecoming"}', '../../x', 'a/b', '..', '.hidden', 'x'.repeat(400)]
		for (const id of ids) await records.write('saves', id, JSON.stringify({ id }))
		for (const id of ids) expect(await records.read('saves', id)).toBe(JSON.stringify({ id }))
		const names = readdirSync(join(base, 'saves'))
		expect(names).toHaveLength(ids.length)
		for (const name of names) expect(name).toMatch(/^~[\w-]+\.json$/)
		expect(readdirSync(base)).toEqual(['saves'])
		expect(fileNameOf('a-save.1')).toBe('a-save.1')
		await expect(records.write('saves', '', '{}')).rejects.toThrow('not the id')
		await expect(records.write('../..', 'x', '{}')).rejects.toThrow('not a folder')
		await expect(records.list('anything')).rejects.toThrow('not a folder')
	})
})

describe('the log', () => {
	it('appends to its two files and to no other', async () => {
		const base = folder()
		const log = logFiles(base)
		expect(await log.size('errors.log')).toBe(0)
		await log.append('errors.log', 'a line\n')
		expect(await log.size('errors.log')).toBe(7)
		await log.rename('errors.log', 'errors.old.log')
		expect(readFileSync(join(base, 'errors.old.log'), 'utf8')).toBe('a line\n')
		await expect(log.append('../x', 'y')).rejects.toThrow('not a file of the log')
		await expect(log.rename('errors.log', '../x')).rejects.toThrow('not a file of the log')
	})
})

describe("the page's files", () => {
	const root = () => {
		const base = folder()
		mkdirSync(join(base, 'assets'))
		writeFileSync(join(base, 'index.html'), '<html>')
		writeFileSync(join(base, 'assets/a.wasm'), 'abcdefghij')
		return base
	}
	const get = (path: string, headers = {}) => new Request(`http://game${path}`, { headers })

	it('answers the page with its policy, and WebAssembly as what it is', async () => {
		const base = root()
		const index = await answer(base, get('/'), 'the policy')
		expect(await index.text()).toBe('<html>')
		expect(index.headers.get('content-security-policy')).toBe('the policy')
		expect((await answer(base, get('/assets/a.wasm'), '')).headers.get('content-type')).toBe('application/wasm')
	})

	it('gives a part of a file where a part is asked', async () => {
		const part = await answer(root(), get('/assets/a.wasm', { range: 'bytes=2-4' }), '')
		expect(part.status).toBe(206)
		expect(await part.text()).toBe('cde')
		expect(part.headers.get('content-range')).toBe('bytes 2-4/10')
		const last = await answer(root(), get('/assets/a.wasm', { range: 'bytes=-3' }), '')
		expect(await last.text()).toBe('hij')
		expect((await answer(root(), get('/assets/a.wasm', { range: 'bytes=50-' }), '')).status).toBe(416)
	})

	it('answers nothing outside its folder, however it is written', async () => {
		const base = root()
		writeFileSync(join(base, '..', 'v12-outside.txt'), 'secret')
		// (a URL's own dots are gone by the time it is read: `%2e%2e` and an encoded slash are what could still get out)
		for (const path of ['/../v12-outside.txt', '/%2e%2e/v12-outside.txt', '/assets/..%2f..%2fv12-outside.txt', '/nothing.js'])
			expect((await answer(base, get(path), '')).status).toBe(404)
	})

	it('says a policy of its own origin, WebAssembly and nothing else, with the addresses it is given', () => {
		const directives: Record<string, string[]> = Object.fromEntries(
			(contentPolicy() as string).split(';').map((part) => {
				const [name, ...sources] = part.trim().split(/\s+/)
				return [name, sources]
			})
		)
		expect(directives['default-src']).toEqual(["'self'"])
		// the ground's worker and the textures and sounds made in the page
		for (const name of ['worker-src', 'img-src', 'media-src']) expect(directives[name], name).toEqual(expect.arrayContaining(["'self'", 'blob:']))
		// WebAssembly: the navigation, Havok's physics
		expect(directives['script-src']).toEqual(["'self'", "'wasm-unsafe-eval'"])
		// and no other site, but those it is given
		for (const sources of Object.values(directives)) for (const source of sources) expect(source).not.toMatch(/^https?:/)
		expect(contentPolicy(['http://127.0.0.1:1'])).toContain("connect-src 'self' blob: data: http://127.0.0.1:1")
	})
})

describe('updates', () => {
	it('asks nothing while the address is the placeholder, and nothing on a system Squirrel does not update', () => {
		expect(new URL(UPDATES).hostname.endsWith('.invalid')).toBe(true)
		expect(feedOf(UPDATES, 'darwin', 'arm64')).toBeUndefined()
		expect(feedOf('not an address', 'darwin', 'arm64')).toBeUndefined()
		expect(feedOf('https://example.com/game', 'linux', 'x64')).toBeUndefined()
	})

	it("reads the static files laid out by system and processor, as Electron's docs lay them", () => {
		expect(feedOf('https://example.com/game/', 'darwin', 'arm64')).toEqual({
			url: 'https://example.com/game/darwin/arm64/RELEASES.json',
			serverType: 'json'
		})
		expect(feedOf('https://example.com/game', 'win32', 'x64')).toEqual({ url: 'https://example.com/game/win32/x64' })
	})

	/** Electron's `autoUpdater`, pretended: what it is asked, and what it says when told to */
	const pretendUpdater = (says: (updater: EventEmitter) => void) => {
		const updater = Object.assign(new EventEmitter(), {
			asked: [] as unknown[],
			setFeedURL(feed: unknown) {
				updater.asked.push(['feed', feed])
			},
			checkForUpdates() {
				updater.asked.push(['check'])
				setTimeout(() => says(updater))
			},
			quitAndInstall() {
				updater.asked.push(['install'])
			}
		})
		return updater
	}
	const feed = { url: 'https://example.com/game/darwin/arm64/RELEASES.json', serverType: 'json' }

	it('gives a version once it is downloaded, nothing when there is none, and throws what fails', async () => {
		const found = pretendUpdater((updater) => updater.emit('update-downloaded', {}, 'What is new', '1.2.0'))
		const updates = updatesOf(found, feed, true)
		expect(await updates.check()).toEqual({ version: '1.2.0', notes: 'What is new' })
		updates.install()
		expect(found.asked).toEqual([['feed', feed], ['check'], ['install']])
		expect(found.listenerCount('error')).toBe(0)
		expect(
			await updatesOf(
				pretendUpdater((updater) => updater.emit('update-not-available')),
				feed,
				true
			).check()
		).toBeUndefined()
		await expect(
			updatesOf(
				pretendUpdater((updater) => updater.emit('error', new Error('no network'))),
				feed,
				true
			).check()
		).rejects.toThrow('no network')
	})

	it('asks nothing of an app run from the project, or with no feed', async () => {
		const updater = pretendUpdater(() => undefined)
		expect(await updatesOf(updater, feed, false).check()).toBeUndefined()
		expect(await updatesOf(updater, undefined, true).check()).toBeUndefined()
		expect(updater.asked).toEqual([])
	})
})
// @end
