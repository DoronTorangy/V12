/**
 * The campaign starter as a player sees it (master plan SE5, OG5): the starter made as `npm create
 * @v12-engine` makes it, inside the repository (`source`: the library read as it is written), served by its own dev
 * server. A tower of the outpost kills a raider, Aldric casts Judgement on a brute, and nothing goes wrong; the frames
 * kept under `__screenshots__`. (The kills pinned over a tower, the holy fire and the earth a brute's axe throws up were
 * the starter's Babylon labels, fire and rubble, gone with Babylon: 6fa728743)
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, passed, test } from './fixture'

/** The game as these tests ask it: anything it has by name */
type Anything = any

const ROOT = join(import.meta.dirname, '..', '..', '..')
const PROJECT = join(ROOT, 'apps', 'campaign-check')
// beside the suite's dev server (`PW_PORT`): another tree's run of this spec has a port of its own
const PORT = process.env.PW_PORT ? Number(process.env.PW_PORT) + 1 : 3200
const SHOTS = join(import.meta.dirname, '__screenshots__')

let server: ChildProcess | undefined

test.beforeAll(async () => {
	test.setTimeout(180_000)
	await rm(PROJECT, { recursive: true, force: true })
	const { createProject } = await import(pathToFileURL(join(ROOT, 'packages', 'create', 'index.mjs')).href)
	await createProject(PROJECT, { starter: 'campaign', source: true, server: 'none', tests: false })
	server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: PROJECT, stdio: 'ignore' })
	for (let i = 0; i < 60; i++) {
		if (
			await fetch(`http://localhost:${PORT}/`).then(
				(response) => response.ok,
				() => false
			)
		)
			return
		await new Promise((resolve) => setTimeout(resolve, 1000))
	}
	throw new Error('the starter’s dev server did not start')
})

test.afterAll(async () => {
	server?.kill()
	await rm(PROJECT, { recursive: true, force: true })
})

// at twice the pixels, for the frames kept: WebGPU in software as the other specs are (`webgpu.ts`, the config's)
test.use({ deviceScaleFactor: 2, viewport: { width: 1200, height: 800 } })
// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

test('the campaign starter: a tower’s kill, Judgement cast on a brute, nothing goes wrong', async ({ page }) => {
	test.setTimeout(600_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text())
	})
	// the first visit to a dev server that has not seen the starter bundles what it needs and reloads: tried again
	for (let attempt = 0; ; attempt++) {
		try {
			await page.goto(`http://localhost:${PORT}/`)
			await page.getByRole('button', { name: 'Free play' }).first().click({ timeout: 60_000 })
			await page.waitForFunction(() => window.__v12?.game?.session?.world?.tick > 30, undefined, { timeout: 180_000 })
			break
		} catch (error) {
			if (attempt >= 2) throw error
		}
	}
	const shot = (name: string) => page.screenshot({ path: join(SHOTS, `campaign-${name}.png`) })

	// not the siege: the Next wave button is not on the HUD at all (shown disabled before)
	await expect(page.getByRole('button', { name: 'Next wave' })).toHaveCount(0)

	// a tower of the outpost kills one of the Red Hand
	const tower = await page.evaluate(() => {
		const { game } = window.__v12
		const world = game.session.world
		const tower = [...world.entities.values()].find((entity: Anything) => entity.def.id === 'tower' && entity.owner === game.session.playerId)
		const raider = world.spawn('raider', 2, { x: tower!.pos.x + 2, z: tower!.pos.z + 2 })
		world.kill(raider, tower)
		game.camera.lookAt(tower!.pos)
		return tower!.id
	})
	expect(tower).toBeGreaterThan(0)
	await passed(page, { ticks: 5 })
	await shot('kills')

	// Aldric strikes a brute with Judgement, the brute's axe comes down
	const hero = await page.evaluate(() => {
		const { game } = window.__v12
		const world = game.session.world
		const hero = [...world.entities.values()].find((entity: Anything) => entity.def.id === 'knight' && entity.owner === game.session.playerId)
		const brute = world.spawn('brute', 2, { x: hero!.pos.x + 3, z: hero!.pos.z })
		// learned, with the mana for it: as a hero of a few levels has
		hero!.abilities.find((ability: Anything) => ability.id === 'judgement')!.level = 1
		hero!.mana = 200
		game.camera.lookAt(hero!.pos)
		game.session.send({ type: 'order', entities: [hero!.id], order: { type: 'cast', ability: 'judgement', target: brute.id } })
		return hero!.id
	})
	await passed(page, { ticks: 14 })
	await shot('judgement')
	// cast: its mana spent
	expect(await page.evaluate((id) => (window.__v12.game.session.world.entities.get(id) as Anything).mana, hero)).toBeLessThan(200)
	await passed(page, { ticks: 60 })
	await shot('brute')
	expect(errors).toEqual([])
})

test('the start screen fetches none of the game until Free play opens it (CL1)', async ({ page }) => {
	// every request the page makes: the dev server serves each module by its path. Not the page's resource timings, whose
	// buffer (250) is full of the start screen's modules before the game's are asked for
	const asked: string[] = []
	page.on('request', (request) => void asked.push(request.url()))
	const fetched = async () => asked
	await page.goto(`http://localhost:${PORT}/`)
	await expect(page.getByRole('button', { name: 'Free play' })).toBeVisible({ timeout: 60_000 })
	// none of the renderer's (`@babylonjs/lite`), nor the client's game, nor the campaign's look, is asked for yet (bug
	// 27: the client's scenes fetch the client as they open, the campaign its view)
	expect((await fetched()).filter((name) => /@babylonjs|GameClient|\/campaign\/view\//.test(name))).toEqual([])
	await page.getByRole('button', { name: 'Free play' }).click()
	await page.waitForFunction(() => !!window.__v12?.game, undefined, { timeout: 180_000 })
	expect((await fetched()).some((name) => name.includes('@babylonjs'))).toBe(true)
	expect((await fetched()).some((name) => name.includes('GameClient'))).toBe(true)
	await passed(page, { frames: 3 })
})

test('the campaign’s menu: its missions by chapter, the one being played open, the fort’s locked (campaign plan CP2)', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto(`http://localhost:${PORT}/`)
	await page.getByRole('button', { name: 'Campaign', exact: true }).click()
	const menu = page.locator('[data-scene="campaign"]')
	await expect(menu).toBeVisible({ timeout: 60_000 })
	await expect(menu.locator('[data-chapter]')).toHaveCount(2)
	await expect(menu.locator('[data-chapter="road"]')).toContainText('I. The Way Home')
	await expect(menu.locator('[data-chapter="road"] [data-mission="homecoming"]')).toBeVisible()
	// the fort's chapter is folded until one of its missions is reached: opened, its missions are locked
	await menu.locator('[data-chapter="fort"]').getByText('II. The Fort').click()
	await expect(menu.locator('[data-mission="siege"] button')).toBeDisabled()
	await expect(menu.locator('[data-mission="siege"]')).toContainText('locked')
	await page.screenshot({ path: join(SHOTS, 'campaign-menu.png') })
	expect(errors).toEqual([])
})

test('between the campaign’s missions: a briefing, the mission, its debrief with a rating, the next one’s briefing (campaign plan CP4)', async ({
	page
}) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto(`http://localhost:${PORT}/`)
	await page.evaluate(() => localStorage.clear())
	await page.getByRole('button', { name: 'Campaign', exact: true }).click()
	await page
		.locator('[data-scene="campaign"]')
		.getByRole('button', { name: /Begin with/ })
		.click()

	// the briefing: its words and what it asks
	const briefing = page.locator('[data-scene="briefing"]')
	await expect(briefing).toBeVisible({ timeout: 60_000 })
	await expect(briefing).toContainText('Homecoming')
	await expect(briefing.locator('[data-briefing-objectives]')).toContainText('Burn the camp of the Red Hand')
	await briefing.locator('[data-briefing-begin]').click()

	// the mission, won at once
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 240_000 })
	await page.evaluate(() => {
		const game = (window as any).__v12.game
		const world = game.session.world
		const team = world.player(game.session.playerId).team
		world.winner = team
		world.events.emit({ id: 'gameOver' }, { winner: team })
	})
	await page.getByRole('button', { name: 'Debrief' }).click()

	// the debrief: its words, the time, a rating of three for so quick a win; on to the siege's briefing
	const debrief = page.locator('[data-scene="debrief"]')
	await expect(debrief).toBeVisible({ timeout: 30_000 })
	await expect(debrief.locator('[data-debrief-text]')).toContainText('The camp burns')
	await expect(debrief.locator('[data-debrief-rating]')).toHaveAttribute('data-debrief-rating', '3')
	await expect(debrief.locator('[data-debrief-next]')).toHaveText('Next: The Siege')
	await page.screenshot({ path: join(SHOTS, 'campaign-debrief.png') })
	await page.keyboard.press('Enter')
	await expect(page.locator('[data-scene="briefing"]')).toContainText('The Siege')
	await expect(page.locator('[data-briefing-objectives]')).toContainText('Hold the fort')
	// Escape: back to the campaign, the first mission won
	await page.keyboard.press('Escape')
	await expect(page.locator('[data-scene="campaign"] [data-mission="homecoming"]')).not.toContainText('not won yet')
	expect(errors).toEqual([])
})

test('the campaign’s menu is its campaign.json: a chapter renamed and a mission’s words changed in the file show there (campaign plan EQ8)', async ({
	page
}) => {
	const { readFile, writeFile } = await import('node:fs/promises')
	const file = join(PROJECT, 'src', 'campaign', 'campaign.json')
	const before = await readFile(file, 'utf8')
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	try {
		const changed = JSON.parse(before) as { chapters: { name: string }[]; missions: { description?: string }[] }
		changed.chapters[0]!.name = 'I. The Long Way Home'
		changed.missions[0]!.description = 'Home through the woods, as the file says'
		await writeFile(file, `${JSON.stringify(changed, null, '\t')}\n`)
		await page.goto(`http://localhost:${PORT}/`)
		await page.getByRole('button', { name: 'Campaign', exact: true }).click()
		const menu = page.locator('[data-scene="campaign"]')
		await expect(menu).toBeVisible({ timeout: 60_000 })
		await expect(menu.locator('[data-chapter="road"]')).toContainText('I. The Long Way Home', { timeout: 30_000 })
		await expect(page.getByText('Home through the woods, as the file says').first()).toBeVisible()
		expect(errors).toEqual([])
	} finally {
		await writeFile(file, before)
	}
})
