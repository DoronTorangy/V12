/**
 * Pictures out of the films, each played live in its own scene (`src/cinematics/scenes.ts`).
 *
 *	node scripts/film-stills.mjs                                                 the wall's pictures (`public/images/films`), all of `STILLS`
 *	node scripts/film-stills.mjs <out folder> <film>@<second>[,<second>…] …      others to choose from: `causeway-wall@12,20`, `opening@40`
 *
 * 1280 across, the black bars cut off. The game's dev server has to run: http://localhost:3527
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

/** The second of each film that its picture on the wall is of */
const STILLS = {
	opening: 46,
	duel: 14,
	'causeway-wall': 14,
	'causeway-door': 14,
	'causeway-wheel': 8,
	'wood-nine': 14,
	'wood-turn': 20,
	'wood-smoke': 8,
	'stones-armies': 22,
	'stones-silence': 30,
	'stones-kell': 75,
	'gallowmere-offer': 36,
	'gallowmere-chapel': 18,
	'gallowmere-furnaces': 20
}
const [folder, ...asked] = process.argv.slice(2)
const out = folder ?? join(import.meta.dirname, '../public/images/films')
const films = folder ? asked : Object.entries(STILLS).map(([film, second]) => `${film}@${second}`)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--mute-audio'] })

/** The picture between a film's black bars (2.39 to 1) */
const PICTURE = { x: 0, y: 92, width: 1280, height: 536 }

async function take(film) {
	const [name, seconds] = film.split('@')
	const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
	const page = await context.newPage()
	page.on('pageerror', (error) => console.log(name, 'PAGE', error.message.slice(0, 200)))
	page.on('console', (message) => message.type() === 'error' && console.log(name, message.text().slice(0, 200)))
	await page.routeWebSocket(/./, () => {})
	await page.addInitScript(() => (window.filmMade = (film) => (window.filmNow ??= film)))
	const times = seconds.split(',').map(Number)
	const scene = name === 'opening' || name === 'duel' ? name : `film-${name}`
	await page.goto(`http://localhost:3527/?${scene}&t=${Math.max(0, times[0] - 1.5)}`)
	// (the picture alone: no words, no way to skip)
	await page.addStyleTag({ content: 'body * { visibility: hidden !important } .film-picture { visibility: visible !important }' })
	await page.waitForSelector('canvas', { state: 'attached' })
	await page.evaluate(() => document.querySelector('canvas').classList.add('film-picture'))
	for (const second of times) {
		// (behind the curtain the film is run through once to have all of it ready: its clock says nothing before that has lifted)
		await page.waitForFunction(
			(second) => {
				const curtain = document.querySelector('[data-curtain]')
				return window.filmNow?.time >= second && !document.querySelector('.sm-load') && (!curtain || getComputedStyle(curtain).opacity === '0')
			},
			second,
			{ timeout: 45_000, polling: 'raf' }
		)
		await page.screenshot({ path: join(out, folder ? `${name}@${second}.jpg` : `${name}.jpg`), type: 'jpeg', quality: 84, clip: PICTURE })
	}
	await context.close()
}

const waiting = [...films]
const hand = async () => {
	for (let film = waiting.shift(); film; film = waiting.shift()) await take(film).catch((error) => console.log(film, error.message.split('\n')[0]))
}
// (two at a time: more, and each is too slow to be one picture)
await Promise.all([hand(), hand()])
await browser.close()
