// Every style of the abilities on both of the client's renderers, side by side (Babylon left): a random map of melee
// from one seed at 11:00, a priest and a footman of the player's in the open by the town hall, the game held (its pace
// 0), and for each style what an ability of it draws, told to the client as the game tells it (a cast, a windup, a
// strike: the snapshot's events handed to what draws them; what flies put among the missiles; a buff on a unit), the
// client frozen a moment after and the place cropped. The looks are melee's where it has one of the style (Dispel
// Magic's sparks, the sonar, the siphon's rope, the tornado), else one made for the picture. Lamps' balls and the
// minimap's blight are not here (`lite.mjs`). Says each step and every error of the page and of the card.
//   node scripts/liteStyles.mjs [--port 3000] [--seed 4242] [--out ../../temp/lite/example]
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
const OUT = resolve(here, arg('out', '../../../temp/lite/example'))
mkdirSync(OUT, { recursive: true })

/** The looks made for the picture, beside melee's own (`GameView.fx.abilities.looks`, the same object on both paths) */
const LOOKS = {
	_ring: { color: [1, 0.8, 0.3], style: 'ring' },
	_smash: { color: [0.9, 0.55, 0.25], style: 'smash' },
	_slam: { color: [0.75, 0.65, 0.45], style: 'slam', options: { dust: 40 } },
	_mark: { color: [0.6, 0.75, 1], style: 'mark', options: { lasts: 3, radius: 3, fill: true, sparks: 30, falls: 8, column: true } },
	_arrow: { color: [0.9, 0.95, 0.7], style: 'missile', options: { shape: 'arrow', size: 1.6 } },
	_hawk: { color: [0.85, 0.7, 0.45], style: 'missile', options: { shape: 'hawk', size: 1.4 } },
	_rock: { color: [0.65, 0.55, 0.45], style: 'missile', options: { shape: 'rock', size: 1.4 } },
	_ball: { color: [1, 0.55, 0.2], style: 'missile', options: { shape: 'ball', size: 1.4 } },
	_barrage: { color: [1, 0.5, 0.2], style: 'barrage', options: { hits: [0.7, 1.6], power: [1, 2], scatter: 0.4, burns: 3 } },
	// (buffs of melee's, their looks made for the picture: a buff the rules do not know stops the game's frame)
	lastStand: { color: [1, 0.85, 0.4], aura: 'glow', options: { shape: 'ring' } },
	echoShield: { color: [0.5, 1, 0.6], aura: 'glow', options: { shape: 'rise', streaks: true } }
}

/**
 * The steps: what is told the client, how long after it is frozen, the crop's size (css pixels) round the spot. Each
 * `say` runs in the page with `{ game, tell, P, F, at, missiles, buffs }`
 */
const STEPS = [
	{ name: 'ring', wait: 250, crop: [360, 280], say: ({ tell, P, at }) => tell([{ type: 'cast', id: P, ability: '_ring', x: at.x, z: at.z, radius: 2.5 }]) },
	{ name: 'burst', wait: 350, crop: [420, 360], say: ({ tell, P, at }) => tell([{ type: 'cast', id: P, ability: 'dispelMagic', x: at.x, z: at.z, radius: 3 }]) },
	{ name: 'sonar', wait: 450, crop: [620, 420], say: ({ tell, P, at }) => tell([{ type: 'cast', id: P, ability: 'scatterSeersDust', x: at.x, z: at.z, radius: 8 }]) },
	{ name: 'tether', wait: 450, crop: [420, 320], say: ({ tell, P, F, at }) => tell([{ type: 'cast', id: P, ability: 'siphon', x: at.x, z: at.z, target: F }]) },
	{ name: 'smash', wait: 200, crop: [420, 340], say: ({ tell, P, at }) => tell([{ type: 'cast', id: P, ability: '_smash', x: at.x, z: at.z, radius: 3 }]) },
	{ name: 'slam', wait: 250, crop: [420, 340], say: ({ tell, P, at }) => tell([{ type: 'cast', id: P, ability: '_slam', x: at.x, z: at.z, radius: 3 }]) },
	{ name: 'mark', wait: 1200, crop: [420, 420], say: ({ tell, P, at }) => tell([{ type: 'cast', id: P, ability: '_mark', x: at.x, z: at.z, radius: 3 }]) },
	{
		name: 'mark-pillar',
		wait: 250,
		crop: [420, 520],
		say: ({ tell, P, at }) => tell([{ type: 'strike', id: P, ability: '_mark', x: at.x, z: at.z, radius: 2.5 }])
	},
	{
		name: 'tornado',
		wait: 800,
		crop: [380, 360],
		say: ({ tell, P, at }) => tell([{ type: 'windup', id: P, ability: 'tornado', level: 1, x: at.x, z: at.z, duration: 1.2 }])
	},
	{
		name: 'missile',
		wait: 500,
		crop: [560, 360],
		say: ({ missiles, P, at }) =>
			['_arrow', '_hawk', '_rock', '_ball'].forEach((ability, i) =>
				missiles({ ability, source: P, x: at.x - 3 + i * 2, z: at.z, radius: 0.5, heading: Math.PI / 2, progress: 0.5 })
			)
	},
	{
		name: 'glow',
		wait: 900,
		crop: [420, 320],
		say: ({ buffs, P, F }) => {
			buffs(F, ['hallowed'])
			buffs(P, ['lastStand', 'echoShield'])
		}
	},
	{
		name: 'barrage',
		wait: 1000,
		crop: [520, 520],
		say: async ({ tell, P, at }) => {
			tell([{ type: 'cast', id: P, ability: '_barrage', x: at.x, z: at.z, radius: 3 }])
			await new Promise((done) => setTimeout(done, 700))
			tell([{ type: 'strike', id: P, ability: '_barrage', x: at.x, z: at.z, radius: 3 }])
		}
	}
]

/** In the page: the looks added, a priest and a footman put down in the open, the camera on them, the game held */
async function setUp(page, looks) {
	return page.evaluate((looks) => {
		const game = window.game
		Object.assign(game.view.fx.abilities.looks, looks)
		const world = game.session.world
		const me = game.session.playerId
		const entities = () => [...game.state.entities.values()]
		const hall = entities().find((each) => each.owner === me && ['townhall', 'gravehold'].includes(each.def.id))
		const mine = entities()
			.filter((each) => each.def.id === 'goldmine')
			.sort((a, b) => Math.hypot(a.pos.x - hall.pos.x, a.pos.z - hall.pos.z) - Math.hypot(b.pos.x - hall.pos.x, b.pos.z - hall.pos.z))[0]
		const [dx, dz] = [hall.pos.x - mine.pos.x, hall.pos.z - mine.pos.z]
		const length = Math.hypot(dx, dz) || 1
		const [ax, az] = [dx / length, dz / length]
		const place = (forward, side) => ({ x: hall.pos.x + ax * forward - az * side, z: hall.pos.z + az * forward + ax * side })
		const P = world.spawn('priest', me, place(7, -2))?.id
		const F = world.spawn('footman', me, place(7, 2.5))?.id
		const at = place(9, 0)
		game.camera.lookAt(at)
		return { P, F, at }
	}, looks)
}

/** In the page: a step told the client, on either path */
const tellStep = (page, step, ids) =>
	page.evaluate(
		async ({ say, ids }) => {
			const game = window.game
			window.__told ??= { missiles: [], buffs: [] }
			const told = window.__told
			const tell = (events) => {
				const changes = { added: [], removed: [], changed: [], landed: [], events }
				// (the lite client's renderers of its own, or Babylon's entity renderer: what a snapshot's changes go to)
				if (game.features) game.features.sync(changes)
				else game.renderer.sync(changes)
			}
			const missiles = (missile) => {
				const id = 9000 + told.missiles.length
				game.state.missiles.set(id, { id, level: 1, prevX: missile.x, prevZ: missile.z, prevArc: 0, seen: game.state.tick, ...missile })
				told.missiles.push(id)
			}
			const buffs = (id, list) => {
				const entity = game.state.get(id)
				if (!entity) return
				told.buffs.push([id, entity.state.buffs])
				entity.state.buffs = [...(entity.state.buffs ?? []), ...list]
			}
			// eslint-disable-next-line no-new-func
			await new Function('context', `return (${say})(context)`)({ game, tell, missiles, buffs, ...ids })
		},
		{ say: step.say.toString(), ids }
	)

/** In the page: what a step put in the state taken out again */
const untell = (page) =>
	page.evaluate(() => {
		const game = window.game
		const told = window.__told
		if (!told) return
		for (const id of told.missiles) game.state.missiles.delete(id)
		for (const [id, buffs] of told.buffs) {
			const entity = game.state.get(id)
			if (entity) entity.state.buffs = buffs
		}
		window.__told = { missiles: [], buffs: [] }
	})

async function play(browser, lite) {
	const name = lite ? 'lite' : 'babylon'
	const { page, errors } = await openPage(browser)
	console.log(`\n== ${name} ==`)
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
	const ids = await setUp(page, LOOKS)
	await page.waitForTimeout(5000)
	await page.evaluate(() => {
		window.game.session.world.clock.setHour(11)
		const pace = window.game.session.can.pace
		if (pace) pace.speed = 0
	})
	await page.waitForTimeout(1500)
	const where = await page.evaluate(({ at }) => window.game.project(at.x, window.game.session.terrain.heightAt(at.x, at.z) + 1, at.z), ids)
	const pictures = {}
	for (const step of STEPS) {
		try {
			await tellStep(page, step, ids)
			await page.waitForTimeout(step.wait)
			await page.evaluate(() => (window.__thaw = window.game.freeze()))
			await page.waitForTimeout(200)
			pictures[step.name] = await page.screenshot({ type: 'png', scale: 'device' })
			console.log(`  pass  ${step.name}`)
		} catch (error) {
			console.log(`  FAIL  ${step.name}: ${String(error.message ?? error).slice(0, 300)}`)
		}
		await page.evaluate(() => window.__thaw?.())
		await untell(page)
		// (what it drew is over before the next)
		await page.waitForTimeout(3500)
	}
	const said = errors.filter((each) => !/AudioContext|audio device/i.test(each))
	console.log(said.length ? `  errors:\n      ${[...new Set(said)].slice(0, 8).join('\n      ')}` : '  no error of the page or of the card')
	await page.context().close()
	return { pictures, where, errors: said }
}

const browser = await chromium.launch(BROWSER)
const [babylon, lite] = [await play(browser, false), await play(browser, true)]
await browser.close()
const DPR = 2
for (const step of STEPS) {
	if (!babylon.pictures[step.name] || !lite.pictures[step.name]) continue
	const [w, h] = step.crop.map((each) => each * DPR)
	const box = (p) => ({
		left: Math.max(0, Math.round(p.x * DPR - w / 2)),
		top: Math.max(0, Math.round(p.y * DPR - h * 0.6)),
		width: w,
		height: h
	})
	const parts = await Promise.all([
		sharp(babylon.pictures[step.name]).extract(box(babylon.where)).toBuffer(),
		sharp(lite.pictures[step.name]).extract(box(lite.where)).toBuffer()
	])
	const file = `${OUT}/styles-${step.name}.jpg`
	const joined = await sharp({ create: { width: w * 2 + 16, height: h, channels: 3, background: '#000' } })
		.composite(parts.map((input, k) => ({ input, left: k * (w + 16), top: 0 })))
		.png()
		.toBuffer()
	await sharp(joined)
		.resize({ width: Math.min(w * 2 + 16, 1600) })
		.jpeg({ quality: 85 })
		.toFile(file)
	console.log(`  ${file}`)
}
const failed = babylon.errors.length + lite.errors.length
process.exitCode = failed ? 1 : 0
