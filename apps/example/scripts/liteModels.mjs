// The packs' models on both of the client's renderers at one frozen moment, side by side: a random map of melee from
// one seed at 11:00, a farm, a few units of the player's beside the town hall and the gold mine, the game held (its
// pace 0) and the client frozen, then a picture of the base, crops of the farm, the mine, the sorceress (the wizard's
// hat), the footmen and a footman's portrait, each beside the other path's (Babylon left), and the mean colour of each
// one's material (a box at its middle, only the pixels of that material's colour: the roof's red, the hat's purple,
// the helmets' grey), 0..255 per channel as the picture has it, and how far the lite's is off Babylon's in %.
//   node scripts/liteModels.mjs [--port 3000] [--seed 4242] [--out ../../temp/lite/example] [--tag models]
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { BROWSER, openPage } from './liteOpen.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PORT = arg('port', process.env.PORT ?? '3000')
const SEED = Number(arg('seed', 4242))
const TAG = arg('tag', 'models')
const OUT = resolve(here, arg('out', '../../../temp/lite/example'))
mkdirSync(OUT, { recursive: true })

/** In the page: the scene set and held, and where each thing compared is on the screen (css pixels) */
async function setUp(page) {
	return page.evaluate(async () => {
		const game = window.game
		const world = game.session.world
		const me = game.session.playerId
		const entities = () => [...game.state.entities.values()]
		const hall = entities().find((each) => each.owner === me && ['townhall', 'gravehold'].includes(each.def.id))
		const mine = entities()
			.filter((each) => each.def.id === 'goldmine')
			.sort((a, b) => Math.hypot(a.pos.x - hall.pos.x, a.pos.z - hall.pos.z) - Math.hypot(b.pos.x - hall.pos.x, b.pos.z - hall.pos.z))[0]
		// along the line from the mine past the hall, a little to its side: in the open, both buildings near
		const [dx, dz] = [hall.pos.x - mine.pos.x, hall.pos.z - mine.pos.z]
		const length = Math.hypot(dx, dz) || 1
		const [ax, az] = [dx / length, dz / length]
		const at = (forward, side) => ({ x: hall.pos.x + ax * forward - az * side, z: hall.pos.z + az * forward + ax * side })
		const put = (type, p) => world.spawn(type, me, p)?.id
		const farm = put('farm', at(2, 7))
		const units = {
			footman: [put('footman', at(6, -1)), put('footman', at(6, 0.4)), put('footman', at(7.4, -0.3))],
			sorceress: put('sorceress', at(6, 2)),
			rifleman: put('rifleman', at(6, -2.6)),
			priest: put('priest', at(7.4, 1.4))
		}
		game.camera.lookAt(at(1, 0))
		return { hall: hall.id, mine: mine.id, farm, units }
	})
}

async function hold(page) {
	await page.evaluate(() => {
		const game = window.game
		const pace = game.session.can.pace
		if (pace) pace.speed = 0
		window.__thaw = game.freeze()
	})
}

/** Where things are on the screen, css pixels: a point a height over each */
const where = (page, ids) =>
	page.evaluate((ids) => {
		const game = window.game
		const point = (id, over) => {
			const entity = game.state.get(id)
			if (!entity) return undefined
			const y = game.session.terrain.heightAt(entity.pos.x, entity.pos.z) + over
			return game.project(entity.pos.x, y, entity.pos.z)
		}
		return {
			farm: point(ids.farm, 1.2),
			mine: point(ids.mine, 1.4),
			hall: point(ids.hall, 2),
			sorceress: point(ids.units.sorceress, 1.2),
			footman: point(ids.units.footman[0], 0.9),
			footman2: point(ids.units.footman[1], 0.9),
			rifleman: point(ids.units.rifleman, 0.9),
			priest: point(ids.units.priest, 0.9)
		}
	}, ids)

async function play(browser, lite) {
	const name = lite ? 'lite' : 'babylon'
	const { page, errors } = await openPage(browser)
	await page.goto(`http://localhost:${PORT}/`)
	await page
		.getByRole('button', { name: /^Melee, a random map/ })
		.first()
		.click()
	await page.locator('label', { hasText: 'Seed' }).locator('input').fill(String(SEED))
	await page.keyboard.press('Tab')
	await page.waitForTimeout(1500)
	await page.getByRole('button', { name: 'Play', exact: true }).click()
	await page.waitForFunction(() => window.game && window.game.state.tick > 30, undefined, { timeout: 180_000 })
	await page.evaluate(() => window.game.session.world.clock.setHour(11))
	const ids = await setUp(page)
	await page.waitForTimeout(6000)
	await page.evaluate(() => window.game.session.world.clock.setHour(11))
	await page.waitForTimeout(500)
	await hold(page)
	await page.waitForTimeout(1500)
	const points = await where(page, ids)
	const full = await page.screenshot({ type: 'png', scale: 'device' })
	// a footman's portrait, live
	await page.evaluate((id) => window.game.controller.select([id]), ids.units.footman[0])
	await page
		.waitForFunction(() => document.querySelector('canvas[data-portrait]')?.dataset.drawn !== undefined, undefined, { timeout: 20_000 })
		.catch(() => {})
	await page.waitForTimeout(2500)
	const box = await page
		.locator('canvas[data-portrait]')
		.first()
		.boundingBox()
		.catch(() => null)
	const portrait = box ? await page.screenshot({ type: 'png', scale: 'device', clip: box }) : undefined
	await page.context().close()
	return { name, full, points, portrait, errors }
}

/** The mean colour of a box of a picture (device pixels), 0..255 per channel, of the pixels `keep` says are the material looked at */
async function mean(png, left, top, size, keep = () => true) {
	const { data, info } = await sharp(png)
		.extract({ left: Math.round(left), top: Math.round(top), width: size, height: size })
		.raw()
		.toBuffer({ resolveWithObject: true })
	const sum = [0, 0, 0]
	let count = 0
	for (let i = 0; i < data.length; i += info.channels) {
		if (!keep(data[i], data[i + 1], data[i + 2])) continue
		count++
		for (let c = 0; c < 3; c++) sum[c] += data[i + c]
	}
	return { colour: sum.map((each) => each / Math.max(count, 1)), count }
}

/** Where the farm's red roof is, css pixels: the middle of the pixels of its red in the lower part of the picture (a spawned farm stands where it fits) */
async function roof(png) {
	const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
	let [x, y, n] = [0, 0, 0]
	for (let i = 0; i < data.length; i += info.channels) {
		const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
		const p = i / info.channels
		// (below the units, which wear red too)
		if (r > 150 && g < 90 && b < 80 && p / info.width > info.height * 0.6) {
			x += p % info.width
			y += Math.floor(p / info.width)
			n++
		}
	}
	return n ? { x: x / n / 2, y: y / n / 2 } : undefined
}

/** The two paths' crops of one place side by side, Babylon left */
async function sideBySide(file, pictures) {
	const parts = await Promise.all(pictures.map((each) => sharp(each.png).extract(each.box).toBuffer()))
	const { width, height } = pictures[0].box
	await sharp({ create: { width: width * 2 + 8, height, channels: 3, background: '#000' } })
		.composite(parts.map((input, k) => ({ input, left: k * (width + 8), top: 0 })))
		.jpeg({ quality: 88 })
		.toFile(file)
}

const browser = await chromium.launch(BROWSER)
const runs = []
for (const lite of [false, true]) runs.push(await play(browser, lite))
await browser.close()
const [babylon, lite] = runs
const DPR = 2
babylon.points.farm = await roof(babylon.full)
lite.points.farm = await roof(lite.full)
/** What a sample keeps: the material looked at, by its colour on both paths alike (not the ground between) */
const red = (r, g, b) => r > 1.6 * g && r > 1.6 * b && r > 60
const purple = (r, g, b) => b > g * 1.2 && r > g && b > 50
const grey = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) < 18 && r > 40
const any = () => true
/** Crops by place, around each path's point (the same map, the same camera: the same place on both) */
const CROPS = {
	farm: { w: 260, h: 220, sample: 60, keep: red, what: 'its red roof' },
	mine: { w: 300, h: 260, sample: 60, keep: any, what: 'the rock' },
	sorceress: { w: 120, h: 150, sample: 50, keep: purple, what: 'the hat' },
	footman: { w: 200, h: 170, sample: 40, keep: grey, what: 'the helmets' },
	rifleman: { w: 120, h: 150, sample: 24, keep: any, what: 'the body' },
	priest: { w: 120, h: 150, sample: 30, keep: purple, what: 'the robe' }
}
const rows = []
const fixed = (colour) => colour.map((v) => v.toFixed(0)).join(',')
for (const [place, crop] of Object.entries(CROPS)) {
	const at = babylon.points[place]
	const there = lite.points[place]
	if (!at || !there) {
		rows.push(`${place}: not on the screen (${JSON.stringify(at)} / ${JSON.stringify(there)})`)
		continue
	}
	const box = (p) => ({
		left: Math.max(0, Math.round((p.x - crop.w / 2) * DPR)),
		top: Math.max(0, Math.round((p.y - crop.h / 2) * DPR)),
		width: crop.w * DPR,
		height: crop.h * DPR
	})
	await sideBySide(`${OUT}/${TAG}-${place}.jpg`, [
		{ png: babylon.full, box: box(at) },
		{ png: lite.full, box: box(there) }
	])
	const s = crop.sample * DPR
	const b = await mean(babylon.full, at.x * DPR - s / 2, at.y * DPR - s / 2, s, crop.keep)
	const l = await mean(lite.full, there.x * DPR - s / 2, there.y * DPR - s / 2, s, crop.keep)
	const off = b.colour.map((each, c) => (((l.colour[c] - each) / Math.max(each, 1)) * 100).toFixed(0))
	rows.push(
		`${place} (${crop.what}): babylon ${fixed(b.colour)} (${b.count} px)  lite ${fixed(l.colour)} (${l.count} px)  lite off by % ${off.join(',')}`
	)
}
if (babylon.portrait && lite.portrait) {
	const meta = await sharp(babylon.portrait).metadata()
	const box = { left: 0, top: 0, width: meta.width, height: meta.height }
	await sideBySide(`${OUT}/${TAG}-portrait.jpg`, [
		{ png: babylon.portrait, box },
		{ png: lite.portrait, box: { ...box, width: Math.min(box.width, (await sharp(lite.portrait).metadata()).width) } }
	])
	const s = Math.round(meta.width * 0.3)
	const b = (await mean(babylon.portrait, meta.width / 2 - s / 2, meta.height * 0.35 - s / 2, s)).colour
	const l = (await mean(lite.portrait, meta.width / 2 - s / 2, meta.height * 0.35 - s / 2, s)).colour
	const off = b.map((each, c) => (((l[c] - each) / Math.max(each, 1)) * 100).toFixed(0))
	rows.push(`portrait (the middle of its face): babylon ${fixed(b)}  lite ${fixed(l)}  lite off by % ${off.join(',')}`)
}
await sharp(babylon.full).resize(1512).jpeg({ quality: 80 }).toFile(`${OUT}/${TAG}-base-babylon.jpg`)
await sharp(lite.full).resize(1512).jpeg({ quality: 80 }).toFile(`${OUT}/${TAG}-base-lite.jpg`)
console.log(rows.join('\n'))
for (const run of runs) if (run.errors.length) console.log(`${run.name} errors:\n  ${[...new Set(run.errors)].slice(0, 8).join('\n  ')}`)
