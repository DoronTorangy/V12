/**
 * A cinematic of a game made into a video from the command line (`v12 film …` in a project): the game's page is opened in
 * Chrome, out of sight, at the video's size, and makes it frame by frame (`client.cinematics.recordTo`); the file is
 * written here as it comes.
 *
 *   film <page> [cinematic]     the page's own film with no cinematic named (a `cinematicScene`), from its first frame to its end;
 *                               else the game is opened there, what it opens with is skipped, and that cinematic is played in it
 *
 *   --out film.mp4              where it goes: `<cinematic>.mp4` when left out
 *   --size 1920x1080            pixels across and down
 *   --fps 60                    pictures a second
 *   --from 40 --until 80        only these seconds of it: what comes before is played and not kept
 *   --quality high              best | high | small, or how coarse the encoder may be (18, less is finer), or how many megabits a second (60M)
 *   --param name=value          what the cinematic is handed, as often as there are params
 *   --no-sound  --no-captions   without its sound, without the lines said
 *   --limit 15                  the most minutes of it, for one that never ends
 *   --show                      the browser in a window, to watch it work
 *   --browser chrome            the browser playwright opens: `chrome`, `msedge`, or `chromium` for its own (which has no AAC: the sound is Opus then)
 *
 * It needs playwright in the project (`npm install -D playwright`) and a graphics card. A page is a whole address, or one of
 * the project's own (`/?opening`), whose dev server is started for it where the caller can (`FilmCommandOptions.serve`)
 */
import { open } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'

/** What the command needs of playwright's `chromium`: the editor does not depend on it */
interface Launcher {
	launch(options: object): Promise<{ newPage(options: object): Promise<Page>; close(): Promise<void> }>
}
interface Page {
	on(event: string, heard: (what: any) => void): void
	exposeBinding(name: string, run: (source: unknown, ...args: any[]) => unknown): Promise<void>
	addInitScript<T>(script: (given: T) => void, given: T): Promise<void>
	routeWebSocket(url: RegExp, handler: () => void): Promise<void>
	goto(address: string, options: object): Promise<unknown>
}

/**
 * What the film command works with (`filmCommand`)
 *
 * @beta
 */
export interface FilmCommandOptions {
	/** Playwright's `chromium`, which opens the browser */
	chromium: unknown
	/** Starts the project's own server for a page given without an address: where it is, and what stops it */
	serve?: () => Promise<{ address: string; close(): Promise<void> }>
	/** Says a line; the console when left out */
	say?: (line: string) => void
}

/** A video as it was asked for on the command line: what of it is the page's to know */
interface Asked {
	cinematic?: string
	options: Record<string, unknown>
}

const USAGE = `v12 film <page> [cinematic] --out film.mp4 [--size 1920x1080] [--fps 60] [--from s] [--until s] [--quality best|high|small|18|60M]
         [--param name=value] [--no-sound] [--no-captions] [--limit minutes] [--show] [--browser chrome]
  <page>: an address (http://localhost:5173/?intro) or a page of this project (/?intro). With no cinematic named: the film it plays by itself`

/** Seconds a page may say nothing before it is given up on: it says how far it is twice a second once the film runs */
const SILENCE = 240

/**
 * The film command: `args` as they were typed. Gives the exit code
 *
 * @beta
 */
export async function filmCommand(args: string[], options: FilmCommandOptions): Promise<number> {
	const say = options.say ?? console.log
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		allowNegative: true,
		options: {
			out: { type: 'string' },
			size: { type: 'string', default: '1920x1080' },
			fps: { type: 'string', default: '60' },
			from: { type: 'string' },
			until: { type: 'string' },
			quality: { type: 'string', default: 'high' },
			param: { type: 'string', multiple: true, default: [] },
			sound: { type: 'boolean', default: true },
			captions: { type: 'boolean', default: true },
			limit: { type: 'string' },
			show: { type: 'boolean', default: false },
			browser: { type: 'string', default: 'chrome' },
			help: { type: 'boolean', default: false }
		}
	})
	const [where, cinematic] = positionals
	if (values.help || !where || where === 'help') {
		say(USAGE)
		return values.help || where ? 0 : 1
	}
	const [width, height] = sizeOf(values.size)
	const params = paramsOf(values.param)
	const asked: Asked = {
		...(cinematic && { cinematic }),
		options: {
			width,
			height,
			fps: numberOf('fps', values.fps),
			quality: qualityOf(values.quality),
			sound: values.sound,
			captions: values.captions,
			...(values.from !== undefined && { from: numberOf('from', values.from) }),
			...(values.until !== undefined && { until: numberOf('until', values.until) }),
			...(values.limit !== undefined && { limit: numberOf('limit', values.limit) }),
			...(params && { play: { params } })
		}
	}
	const own = !/^https?:/.test(where)
	if (own && !options.serve) throw new Error(`${where} is no address (http://…)`)
	const out = resolve(values.out ?? `${(cinematic ?? 'film').replace(/[^\w.-]+/g, '-')}.mp4`)
	const server = own ? await options.serve!() : undefined
	try {
		const address = server ? new URL(where, server.address).href : where
		return await film(options.chromium as Launcher, address, asked, out, { say, show: values.show, channel: values.browser })
	} finally {
		await server?.close()
	}
}

async function film(
	chromium: Launcher,
	address: string,
	asked: Asked,
	out: string,
	{ say, show, channel }: { say: (line: string) => void; show: boolean; channel: string }
): Promise<number> {
	const { width, height, fps } = asked.options as { width: number; height: number; fps: number }
	const file = await open(out, 'w')
	const browser = await chromium
		.launch({
			...(channel !== 'chromium' && { channel }),
			headless: !show,
			args: [
				...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
				'--ignore-gpu-blocklist',
				'--enable-gpu',
				'--enable-unsafe-webgpu',
				'--enable-features=WebGPU',
				'--mute-audio',
				// (a window behind another is drawn all the same)
				'--disable-backgrounding-occluded-windows',
				'--disable-renderer-backgrounding'
			]
		})
		.catch(async (error: unknown) => {
			await file.close()
			throw error
		})
	const began = Date.now()
	const tty = process.stdout.isTTY
	let silent: ReturnType<typeof setTimeout> | undefined
	try {
		const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
		let size = 0
		const made = await new Promise<{ seconds: number; frames: number; sound?: string; took: number }>((done, failed) => {
			const heard = () => {
				clearTimeout(silent)
				silent = setTimeout(() => failed(new Error(`${address} has said nothing for ${SILENCE} seconds: does it play a cinematic?`)), SILENCE * 1000)
			}
			let shown = 0
			const write = async (_: unknown, piece: string, at: number) => {
				heard()
				// (from the start again: what was written was its getting ready)
				if (at === 0) await file.truncate((size = 0))
				const bytes = Buffer.from(piece, 'base64')
				await file.write(bytes, 0, bytes.length, at)
				size = Math.max(size, at + bytes.length)
			}
			const news = (
				_: unknown,
				told: { progress?: { seconds: number; of?: number; frames: number; bytes: number }; made?: any; failed?: string }
			) => {
				heard()
				if (told.made) return done(told.made)
				if (told.failed) return failed(new Error(told.failed))
				const now = Date.now()
				// (a line written over itself in a terminal, one every ten seconds in a log)
				if (!told.progress || now - shown < (tty ? 400 : 10_000)) return
				shown = now
				const line = progressLine(told.progress, (now - began) / 1000)
				if (tty) process.stdout.write(`\r\x1b[K${line}`)
				else say(line)
			}
			const start = async () => {
				heard()
				page.on('pageerror', (error: Error) => say(`${tty ? '\n' : ''}the page: ${error.message}`))
				// (the window closed by hand, or the command told to stop: playwright closes its browser then)
				page.on('close', () => failed(new Error('The browser was closed before the video was done')))
				page.on('crash', () => failed(new Error('The page crashed: a smaller --size takes less memory')))
				// a dev server that reloads its page as a file is saved would lose the film: its page does not hear it
				await page.routeWebSocket(/[?&]token=/, () => {})
				await page.exposeBinding('v12FilmWrite', write)
				await page.exposeBinding('v12FilmSay', news)
				await page.addInitScript((given) => {
					// (the page's own frame, not one laid in it)
					if (window.top !== window) return
					const own = window as any
					own.v12Film = { ...given, write: own.v12FilmWrite, say: own.v12FilmSay }
				}, asked)
				await page.goto(address, { waitUntil: 'commit', timeout: 120_000 })
			}
			start().catch(failed)
		})
		if (tty) process.stdout.write('\r\x1b[K')
		const took = (Date.now() - began) / 1000
		say(
			`${out}: ${made.seconds.toFixed(2)} s, ${made.frames} pictures of ${width}x${height} at ${fps} a second, ${made.sound ? `${made.sound.toUpperCase()} sound` : 'no sound'}, ` +
				`${(size / 1e6).toFixed(1)} MB, in ${clockTime(took)} (${(made.took / made.seconds).toFixed(1)} times as long as it lasts)`
		)
		return 0
	} finally {
		clearTimeout(silent)
		await browser.close().catch(() => undefined)
		await file.close()
	}
}

/** How far a film is, in a line */
function progressLine({ seconds, of, frames, bytes }: { seconds: number; of?: number; frames: number; bytes: number }, passed: number): string {
	const share = of ? ` (${Math.min(Math.round((seconds / of) * 100), 100)}%)` : ''
	return `${clockTime(seconds)}${of ? ` of ${clockTime(of)}` : ''}${share}, ${frames} pictures, ${(bytes / 1e6).toFixed(0)} MB, ${clockTime(passed)} so far`
}

const clockTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

function numberOf(name: string, value: string): number {
	const number = Number(value)
	if (!value.trim() || !Number.isFinite(number) || number < 0) throw new Error(`--${name} is a number, not "${value}"`)
	return number
}

function sizeOf(value: string): [number, number] {
	const [, width, height] = /^(\d+)x(\d+)$/.exec(value) ?? []
	if (!width) throw new Error(`--size is pixels across and down (1920x1080), not "${value}"`)
	return [Number(width), Number(height)]
}

/** `best`, `high`, `small`; `18`, the encoder's quantizer; `60M`, megabits a second */
function qualityOf(value: string): string | { quantizer: number } | { megabits: number } {
	if (['best', 'high', 'small'].includes(value)) return value
	const [, number, bits] = /^(\d+(?:\.\d+)?)(M?)$/.exec(value) ?? []
	if (!number) throw new Error(`--quality is best, high, small, a quantizer (18) or megabits a second (60M), not "${value}"`)
	return bits ? { megabits: Number(number) } : { quantizer: Number(number) }
}

/** `name=value`: a number, true and false, JSON as what they are, the rest as text */
function paramsOf(given: readonly string[]): Record<string, unknown> | undefined {
	if (!given.length) return undefined
	return Object.fromEntries(
		given.map((each) => {
			const [, name, value] = /^([^=]+)=(.*)$/s.exec(each) ?? []
			if (!name) throw new Error(`--param is name=value, not "${each}"`)
			try {
				return [name, JSON.parse(value)]
			} catch {
				return [name, value]
			}
		})
	)
}
