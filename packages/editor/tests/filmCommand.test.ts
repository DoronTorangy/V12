/**
 * `v12 film` (`cli/filmCommand.ts`) with a stand-in for the browser: what is asked reaches the page, and what the page
 * sends is the file
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { filmCommand } from '#editor/cli/filmCommand'

let where: string
beforeEach(() => (where = mkdtempSync(join(tmpdir(), 'v12-film-'))))
afterEach(() => rmSync(where, { recursive: true, force: true }))

type Binding = (source: unknown, ...args: unknown[]) => Promise<unknown>
/** A browser whose page does `play` once it is opened, with the command's own bindings */
function browser(play: (write: (text: string, at: number) => Promise<unknown>, say: (news: object) => unknown) => Promise<void>) {
	const bindings: Record<string, Binding> = {}
	const seen = { launched: {} as Record<string, any>, page: {}, address: '', asked: {} as any, closed: false, close: () => {} }
	const page = {
		on: (event: string, heard: () => void) => void (event === 'close' && (seen.close = heard)),
		routeWebSocket: async () => {},
		exposeBinding: async (name: string, run: Binding) => void (bindings[name] = run),
		addInitScript: async (_: unknown, given: unknown) => void (seen.asked = given),
		goto: async (address: string) => {
			seen.address = address
			void play(
				(text, at) => bindings.v12FilmWrite({}, Buffer.from(text).toString('base64'), at),
				(news) => bindings.v12FilmSay({}, news)
			)
		}
	}
	const chromium = {
		launch: async (options: object) => {
			seen.launched = options
			return { newPage: async (asked: object) => ((seen.page = asked), page), close: async () => void (seen.closed = true) }
		}
	}
	return { chromium, seen }
}
const made = { seconds: 2, frames: 60, bytes: 6, sound: 'aac', took: 4 }

describe('v12 film', () => {
	it('hands the page what is asked, at the size of the video', async () => {
		const { chromium, seen } = browser(async (_, say) => void say({ made }))
		const out = join(where, 'a.mp4')
		const args =
			'http://localhost:1/?play drowned.kings --size 1280x720 --fps 30 --from 4 --until 6.5 --quality 60M --param t=95 --param who=anna --no-captions'
		expect(await filmCommand([...args.split(' '), '--out', out], { chromium, say: () => {} })).toBe(0)
		expect(seen.address).toBe('http://localhost:1/?play')
		expect(seen.page).toEqual({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
		expect(seen.asked).toEqual({
			cinematic: 'drowned.kings',
			options: {
				width: 1280,
				height: 720,
				fps: 30,
				quality: { megabits: 60 },
				sound: true,
				captions: false,
				from: 4,
				until: 6.5,
				play: { params: { t: 95, who: 'anna' } }
			}
		})
		expect(seen.launched).toMatchObject({ channel: 'chrome', headless: true })
	})

	it('writes the file where each piece goes, and from its start again where the film begins later', async () => {
		const { chromium, seen } = browser(async (write, say) => {
			await write('getting ready, and longer than the film', 0)
			await write('film__', 0)
			await write(' it is', 6)
			await write('--', 4)
			void say({ made })
		})
		const out = join(where, 'a.mp4')
		const say = vi.fn()
		await filmCommand(['http://localhost:1/?intro', '--out', out], { chromium, say })
		expect(readFileSync(out, 'utf8')).toBe('film-- it is')
		expect(say.mock.lastCall![0]).toContain('2.00 s, 60 pictures of 1920x1080 at 60 a second, AAC sound')
		expect(seen.closed).toBe(true)
	})

	it('says why no film was made, and closes the browser', async () => {
		const { chromium, seen } = browser(async (_, say) => void say({ failed: 'This browser has no WebGPU' }))
		await expect(filmCommand(['http://localhost:1/', '--out', join(where, 'a.mp4')], { chromium, say: () => {} })).rejects.toThrow('no WebGPU')
		expect(seen.closed).toBe(true)
	})

	it('ends as its browser is closed, and does not wait for a page that is gone', async () => {
		const { chromium, seen } = browser(async () => seen.close())
		await expect(filmCommand(['http://localhost:1/', '--out', join(where, 'a.mp4')], { chromium, say: () => {} })).rejects.toThrow('closed')
	})

	it('serves a page of the project’s own, and stops that after', async () => {
		const { chromium, seen } = browser(async (_, say) => void say({ made }))
		const close = vi.fn(async () => {})
		const serve = async () => ({ address: 'http://localhost:5173/', close })
		await filmCommand(['/?intro', '--out', join(where, 'a.mp4')], { chromium, serve, say: () => {} })
		expect(seen.address).toBe('http://localhost:5173/?intro')
		expect(close).toHaveBeenCalledOnce()
	})

	it.each([
		[['--size', 'big'], '--size'],
		[['--fps', 'many'], '--fps'],
		[['--quality', 'fine'], '--quality'],
		[['--param', 'alone'], '--param']
	])('refuses %s before a browser is opened', async (flags, said) => {
		const { chromium, seen } = browser(async () => {})
		await expect(filmCommand(['http://localhost:1/', ...flags], { chromium, say: () => {} })).rejects.toThrow(said)
		expect(seen.launched).toEqual({})
	})
})
