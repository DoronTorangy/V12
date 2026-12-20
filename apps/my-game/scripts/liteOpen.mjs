// What the scripts that play a mission on both of the client's renderers share (`lite.mjs`, `liteMeasure.mjs`): the
// browser as they open it, and the mission reached as a player reaches it
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const campaign = JSON.parse(readFileSync(resolve(here, '../src/campaign.json'), 'utf8'))
/** The owner's display, in CSS pixels: drawn at a pixel ratio of 2 */
export const [W, H] = [1512, 982]
export const BROWSER = {
	headless: false,
	args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--enable-webgpu-developer-features']
}

/** The mission opened as a player opens it, the campaign's earlier missions done; resolves once the game ticks */
export async function openMission(page, lite, MISSION = 'b2-moot', PORT = '3100') {
	const query = ''
	const ids = campaign.missions.map((mission) => mission.id)
	await page.goto(`http://localhost:${PORT}/`)
	await page.evaluate(
		({ campaign, at, before }) => {
			const done = Object.fromEntries(before.map((mission) => [mission, { seconds: 600, best: 600, finished: Date.now() }]))
			const progress = { format: 1, campaign, at, difficulty: 'warden', done, heroes: [], data: {} }
			for (const prefix of ['v12', 'my-game', 'warden']) localStorage.setItem(`${prefix}:campaign:${campaign}`, JSON.stringify(progress))
		},
		{ campaign: campaign.id, at: MISSION, before: ids.slice(0, ids.indexOf(MISSION)) }
	)
	await page.goto(`http://localhost:${PORT}/?warden${query}`)
	await page.waitForTimeout(4000)
	const chapter = campaign.chapters.find((each) => each.missions.includes(MISSION))
	if (chapter) await page.getByRole('tab', { name: chapter.name }).dispatchEvent('click')
	await page.waitForTimeout(300)
	await page.locator(`[data-mission="${MISSION}"]`).dispatchEvent('click')
	await page.getByText('Play', { exact: true }).first().dispatchEvent('click')
	await page.waitForTimeout(1500)
	await page.getByText('Begin', { exact: true }).first().dispatchEvent('click')
	// the mission's opening cinematic skipped where one plays (Babylon's path; the other answers the rules at once)
	// (clear four times running: a cinematic starts a tick or two after the game does, and the mission plays two at its start)
	for (let tries = 0, clear = 0; tries < 90 && clear < 4; tries++) {
		await page.waitForTimeout(1500)
		const state = await page.evaluate(() => {
			const game = window.game
			const cut = !!game?.inCinematic
			return { tick: game?.state?.tick ?? -1, cut, menu: !!game?.menu?.open?.() }
		})
		// (a cinematic skipped by the client's own call: the key, pressed while a cut's screen is up on the renderer's
		// path, was seen to leave the game for the campaign's menu)
		if (process.env.LITE_SAY) console.log(JSON.stringify(state))
		if (state.menu) await page.keyboard.press('Escape')
		else if (state.cut) await page.evaluate(() => window.game?.skipCinematic?.())
		clear = state.tick > 0 && !state.menu && !state.cut ? clear + 1 : 0
	}
	await page.waitForFunction(() => window.game?.state?.tick > 0 && !window.game.inCinematic, undefined, { timeout: 120_000 })
}

/**
 * In the page: every one of the game's own renderers given something to draw, by the rules' own calls on the world
 * the page runs (the systems' modules are the page's own, fetched by their addresses), about where the camera looks
 */
export const stageAll = async () => {
	const game = window.game
	const world = game.session.world
	const me = game.session.playerId
	const system = (name) => import(/* @vite-ignore */ `/src/game/systems/${name}.ts`)
	const [{ beaconLit }, fire, alarm, iron, line, tide] = await Promise.all([system('herd'), system('fire'), system('alarm'), system('iron'), system('line'), system('tide')])
	game.debugTools.toggles.find((toggle) => toggle.id === 'fog')?.set(false)
	const focus = { ...game.camera.focus }
	const at = (dx, dz) => ({ x: Math.round(focus.x + dx) + 0.5, z: Math.round(focus.z + dz) + 0.5 })
	const made = {}
	const each = (what, run) => {
		try {
			made[what] = run() ?? true
		} catch (error) {
			made[what] = `threw: ${String(error.message).slice(0, 120)}`
		}
	}
	each('hearth', () => world.spawn('hearth', me, at(-8, 4)).id)
	each('beacon', () => {
		const beacon = world.spawn('beacon', me, at(8, 6))
		beacon.set(beaconLit, true)
		return beacon.id
	})
	each('fire', () => fire.ignite(world, world.spawn('granary', me, at(0, 8)), 3))
	each('cone', () => {
		const walker = world.spawn([...game.state.entities.values()].find((entity) => entity.isUnit && entity.owner === me).def.id, me, at(-4, -4))
		alarm.giveCone(walker)
		return walker.id
	})
	each('alarm', () => world.events.emit(alarm.alarmLevel, { level: 60 }))
	each('iron', () => world.events.emit(iron.ironLaid, { x: focus.x + 6, z: focus.z - 5, radius: 3 }))
	each('line', () => world.events.emit(line.lineDrawn, { points: [{ x: focus.x - 12, z: focus.z - 9 }, { x: focus.x, z: focus.z - 8 }, { x: focus.x + 12, z: focus.z - 10 }] }))
	each('tide', () => {
		world.events.emit(tide.tidePreview, { player: me, shapes: [{ kind: 'circle', x: focus.x - 9, z: focus.z - 3, radius: 2.5 }], seconds: 600, how: 'read' })
		world.events.emit(tide.tidePreview, { player: me, shapes: [{ kind: 'rect', x: focus.x + 11, z: focus.z, width: 4, depth: 3 }], seconds: 600, how: 'survey' })
	})
	game.camera.setPose({ x: focus.x, z: focus.z, distance: 30, yaw: 0, pitch: 0.95 })
	await new Promise((done) => setTimeout(done, 3000))
	const have = {}
	for (const entity of game.state.entities.values()) for (const key of Object.keys(entity.state.components ?? {})) if (key.startsWith('warden.')) have[key] = (have[key] ?? 0) + 1
	return { made, have, kit: game.kitDraw?.stats, failed: [...(game.guard?.failed ?? [])], bar: !!document.querySelector('div[style*="linear-gradient(90deg"]') }
}
