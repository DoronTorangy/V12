/**
 * One ability of a hero of The Red Centuries through its life, as the player sees it: a strip of pictures from the playing camera, in slow motion.
 *
 *   node scripts/fx.mjs <hero> <ability|all|stand> <folder> [seconds after the order, by commas]
 *
 * Opens a lone match on the running dev server, everybody at the sixth level or as said, every ability learnt, nothing with a cooldown or a cost. An
 * enemy stands before the hero (FAR=3 cells), another beside it, a friend behind. What the page logs as an error is printed, and how many bands,
 * particles and lights it added at the most.
 *
 *   AT=0.1,0.3,…   the moments                     WEAR=rc.slowed,rc.marked   puts states on the enemy instead of casting anything
 *   BY=enemy       the enemy casts it at the hero  AIM=1                      shows the ability being aimed
 *   SIZE=1000x700  how much round the hero         PRE=ability,ability        casts these first
 *   ZOOM=22        the camera's distance (31)      TWICE=0.4                  casts it again after so long
 *   (the ability "attack" is the hero's plain attack, one blow after another)
 *   SHOW=st:stunned,rc:crit   effects by name, each on the enemy in a picture of its own, all on one sheet (one moment: 0.5; SIZE is 400x300 then)
 *   RUN='<js>'     run in the page before it, with `world`, `me`, `foe`, `friend`
 */
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '')

const [hero, which = 'all', folder = '.', times] = process.argv.slice(2)
const { env } = process
const moments = (times ?? env.AT ?? '0.15,0.35,0.55,0.85,1.3,2.2').split(',').map(Number)
const show = env.SHOW?.split(',')
const [width, height] = (env.SIZE ?? (show ? '400x300' : '1000x700')).split('x').map(Number)
const SCREEN = { width: 1600, height: 900 }
const browser = await chromium.launch({
	channel: env.CHANNEL ?? 'chrome',
	headless: true,
	args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio']
})
try {
	const page = await browser.newPage({ viewport: SCREEN })
	page.on('pageerror', (error) => console.log('page error:', error.message))
	page.on('console', (message) => message.type() === 'error' && console.log('console:', message.text().slice(0, 300)))
	await page.routeWebSocket(/./, () => {})
	await page.goto(`${env.URL ?? 'http://localhost:3500/centuries.html'}?hero=${hero}&alone&against=${env.AGAINST ?? 'glazewarden'}`)
	await page.waitForFunction(() => window.game?.state?.tick > 0, undefined, { timeout: 90_000 })
	if (!env.HUD)
		await page.evaluate(() => {
			// (everything beside the picture, and what is laid over it later)
			for (let at = document.querySelector('canvas'); at && at !== document.body; at = at.parentElement)
				for (const beside of at.parentElement.children) if (beside !== at) beside.style.opacity = 0
		})
	await page.waitForTimeout(2000)
	const abilities = await page.evaluate(
		async ({ root, far, run, level, zoom }) => {
			const { game } = window
			const { world } = game.session
			Object.assign(world.cheats, { noCooldowns: true, noManaCosts: true })
			const all = [...world.entities.values()].filter((one) => one.def.hero)
			const mine = game.state.playerId
			const teamOf = (one) => world.player(one.owner)?.team
			const me = all.find((one) => one.owner === mine)
			const foes = all.filter((one) => teamOf(one) !== teamOf(me))
			const friend = all.find((one) => one !== me && teamOf(one) === teamOf(me))
			const send = (command) => game.session.send(command)
			const many = [me, foes[0], foes[1], friend].filter(Boolean)
			send({ type: 'debug.setLevel', entities: many.map(({ id }) => id), level })
			const core = [...world.entities.values()].filter((one) => one.def.id === 'rc.core').find((one) => teamOf(one) === teamOf(me))
			const { width: w, depth: h } = game.session.terrain
			const [cx, cz] = [w / 2, h / 2]
			const spot = { x: cx + (core.pos.x - cx) * 0.2, z: cz + (core.pos.z - cz) * 0.2 }
			const put = (one, x, z) => one && send({ type: 'debug.teleport', entities: [one.id], point: { x: spot.x + x, z: spot.z + z } })
			Object.assign(window, { fxTry: { root, me, foe: foes[0], foe2: foes[1], friend, put, spot, far } })
			// (and whoever walks by meanwhile)
			window.fxTry.clear = () => {
				for (const one of [...world.entities.values()])
					if (!one.def.hero && one.def.stats?.moveSpeed > 0 && Math.hypot(one.pos.x - spot.x, one.pos.z - spot.z) < 45)
						world.kill(one, undefined, false, 'expired')
			}
			await new Promise((done) => setTimeout(done, 300))
			for (const one of many)
				for (const ability of one.abilities) ability.level = Math.max(ability.level, world.registry.ability(ability.id).maxLevel ?? 1)
			put(me, 0, 0)
			put(foes[0], far, 0)
			put(foes[1], far + 1, 2.4)
			put(friend, -3.2, -2.2)
			// (nobody hits anybody by themselves, and no tower looks on)
			const { applyBuff, removeBuff } = await import('/@id/@v12-engine/engine')
			for (const one of many) {
				applyBuff(world, one, 'rc.lamped')
				for (const buff of ['rc.outward', 'rc.eased']) removeBuff(world, one, buff)
			}
			send({ type: 'debug.kill', entities: [...world.entities.values()].filter((one) => one.def.id === 'rc.tower').map(({ id }) => id) })
			if (run) await new Function('world', 'me', 'foe', 'friend', 'game', run)(world, me, foes[0], friend, game)
			game.camera.setPose({ x: spot.x + far / 2, z: spot.z, distance: zoom, yaw: 0, pitch: (56 * Math.PI) / 180 })
			await new Promise((done) => setTimeout(done, 1500))
			return { mine: me.def.hero.learns, foe: foes[0]?.def.hero.learns, who: many.map((one) => `${one.def.id} ${one.id}`) }
		},
		{ root, far: Number(env.FAR ?? 3), run: env.RUN, level: Number(env.LEVEL ?? 16), zoom: Number(env.ZOOM ?? 31) }
	)
	if (env.TELL) console.log(JSON.stringify(abilities))
	// from here on the page's clock is in our hands, as in a film: it goes on by `go(seconds)` alone, a sixtieth at a time
	await page.evaluate(async () => {
		const { PageClock } = await import('/@fs' + window.fxTry.root + '/packages/client/src/client/film/pageClock.ts')
		const clock = new PageClock()
		clock.install()
		await clock.realFrame()
		let passed = 0
		window.go = async (seconds) => {
			for (let left = Math.round(seconds * 60); left > 0; left--) {
				await clock.step((passed += 1000 / 60))
				await clock.realFrame()
			}
		}
	})
	const stats = () => page.evaluate(() => window.game.fx.stats())
	const clip = { x: (SCREEN.width - width) / 2, y: (SCREEN.height - height) / 2, width, height }
	const own = (env.BY === 'enemy' ? abilities.foe : abilities.mine).filter((id) => id !== 'recall')
	if (show) {
		const shots = []
		const at = Number((env.AT ?? '0.5').split(',')[0])
		for (const name of show) {
			const told = await page.evaluate(
				async ({ name, at }) => {
					const { game, fxTry, go } = window
					fxTry.clear()
					// (as large as whoever it is on: what a state does by itself)
					const tall = game.view.units.looks[fxTry.foe.def.id]?.height ?? 2.2
					const scale = Math.max(0.8, Math.min(1.6, tall / 2.2))
					fxTry.shown = game.fx.play(name, { on: fxTry.foe.id, rotation: Math.PI / 2, scale, params: { time: 1 } })
					await go(at)
					return { tall, particles: fxTry.shown.particles }
				},
				{ name, at }
			)
			if (env.TELL) console.log(name, told)
			// (the enemy stands right of the middle by half of how far they are apart: about 27 pixels a cell)
			const x = clip.x + (Number(env.FAR ?? 3) / 2) * 26
			shots.push((await page.screenshot({ clip: { ...clip, x, y: clip.y - 20 }, type: 'jpeg', quality: 92 })).toString('base64'))
			await page.evaluate(() => window.fxTry.shown.stop({ mode: 'at-once', clear: true }))
		}
		await strip(browser, shots, show, `${folder}/shown.jpg`)
		console.log(`${folder}/shown.jpg`)
	}
	for (const ability of show ? [] : env.WEAR ? ['wears'] : which === 'all' ? own : which.split(',')) {
		const still = await stats()
		const shots = []
		await page.evaluate(
			async ({ ability, by, wear, pre, aim }) => {
				const { game, fxTry } = window
				const { world } = game.session
				const { me, foe, foe2, friend, put, far } = fxTry
				const wait = (ms) => window.go(ms / 1000)
				fxTry.clear()
				for (const one of [me, foe, foe2, friend]) if (one) one.health = one.maxHealth
				put(me, 0, 0)
				put(foe, far, 0)
				put(foe2, far + 1, 2.4)
				put(friend, -3.2, -2.2)
				for (const one of [me, foe, foe2, friend]) if (one) game.session.send({ type: 'hold', entities: [one.id] })
				await wait(900)
				const from = by === 'enemy' ? foe : me
				const to = by === 'enemy' ? me : foe
				const cast = (ability) => {
					const def = world.registry.ability(ability)
					// (pressed again it may be aimed another way: at the other enemy, farther off)
					const second = from.abilities.find((one) => one.id === ability)?.recast && def.recast?.target
					const kind = second || def.target
					const affects = JSON.stringify(def.affects ?? def.allowed ?? '')
					const { targets } = def
					// (one for whoever is on the caster's side is cast on the friend)
					const ours = targets ? targets.allies && !targets.enemies : !affects.includes('enem') && /all|friend/.test(affects)
					const target = ours ? (friend ?? me) : to
					return world.issue({
						player: from.owner,
						type: 'cast',
						entities: [from.id],
						ability,
						...(kind === 'unit' && { target: second && !ours ? foe2.id : target.id }),
						...((kind === 'point' || kind === 'direction' || kind.startsWith('rc.')) && {
							point: second ? { x: foe2.pos.x, z: foe2.pos.z } : { x: to.pos.x, z: to.pos.z }
						}),
						// (one drawn on the ground: from short of them, on through them; pressed again, at the other one)
						...(kind === 'vector' && {
							point: from.abilities.find((one) => one.id === ability)?.recast
								? { x: foe2.pos.x, z: foe2.pos.z }
								: { x: (from.pos.x + to.pos.x) / 2, z: (from.pos.z + to.pos.z) / 2 },
							to: { x: to.pos.x, z: to.pos.z }
						})
					})
				}
				fxTry.cast = cast
				for (const id of pre) {
					cast(id)
					await wait(700)
				}
				if (aim) {
					game.controller.hover(ability)
					return
				}
				if (wear.length) {
					const { applyBuff } = await import('/@id/@v12-engine/engine')
					for (const id of wear) applyBuff(world, foe, id, 8, me)
				} else if (ability === 'attack') {
					const { removeBuff } = await import('/@id/@v12-engine/engine')
					removeBuff(world, from, 'rc.lamped')
					game.session.send({ type: 'attack', entities: [from.id], target: to.id })
					world.issue({ type: 'order', player: from.owner, entities: [from.id], order: { type: 'attack', target: to.id } })
				} else if (ability !== 'stand') cast(ability)
			},
			{ ability, by: env.BY, wear: env.WEAR?.split(',') ?? [], pre: env.PRE?.split(',') ?? [], aim: !!env.AIM }
		)
		if (env.AIM) await page.mouse.move(SCREEN.width / 2 + (Number(env.FAR ?? 3) / 2) * 27, SCREEN.height / 2, { steps: 3 })
		const most = {}
		let again = env.TWICE ? Number(env.TWICE) : undefined
		let before = 0
		for (const at of moments) {
			if (again !== undefined && at > again) {
				await page.evaluate((seconds) => window.go(seconds), again - before)
				await page.evaluate((ability) => window.fxTry.cast(ability), ability)
				before = again
				again = undefined
			}
			await page.evaluate((seconds) => window.go(seconds), at - before)
			before = at
			shots.push((await page.screenshot({ clip, type: 'jpeg', quality: 92 })).toString('base64'))
			for (const [key, value] of Object.entries(await stats())) most[key] = Math.max(most[key] ?? 0, value - (still[key] ?? 0))
		}
		const file = `${folder}/${hero}-${env.WEAR ? env.WEAR.split(',')[0] : ability}${env.BY ? '-enemy' : ''}${env.AIM ? '-aim' : ''}.jpg`
		await strip(
			browser,
			shots,
			moments.map((at) => `${at} s`),
			file
		)
		console.log(file, JSON.stringify(most))
		await page.evaluate((seconds) => window.go(seconds), Number(env.REST ?? 0.6))
	}
} finally {
	await browser.close()
}

/** The pictures side by side, three in a row, each with its moment on it */
async function strip(browser, shots, moments, file) {
	const page = await browser.newPage({ viewport: { width: 1800, height: 600 } })
	const pictures = shots
		.map((data, i) => `<figure><img src="data:image/jpeg;base64,${data}"><figcaption>${moments[i]}</figcaption></figure>`)
		.join('')
	await page.setContent(
		`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${shots.length > 6 ? 5 : 3},1fr);gap:3px}figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:8px;top:5px;font:600 17px sans-serif;color:#fff;text-shadow:0 0 4px #000}</style>${pictures}`
	)
	await page.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 88 })
	await page.close()
}
