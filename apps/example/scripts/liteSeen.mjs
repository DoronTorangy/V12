// What the old tests' gaps closed on lite look like on the screen, on both of the client's renderers side by side
// (Babylon left), each at the same moment after the same call: items on the ground (chests and models), a felled tree
// tipping over, the hit feel (footmen swinging at footmen: their streaks, the struck flashing), a mine run out (its
// pieces flying, then lying), a unit whose death is `debris`, an illusion drawn as
// what it looks like (`likeness`) and one of its own type, a shot with its own model, a float in the world, a glow
// round a unit, the sandbox's torches lit at night (scenery's lights), its tinted twisted trees. Melee from one seed at
// 11:00 and the Dev sandbox, driven by the world's own calls (`spawn`, `kill(…, 'depleted')`, `items`). Each path's
// page proven by the modules it fetched (`@babylonjs/core`: some on Babylon, none on lite). Says each step, every
// error of the page and of the card.
//   node scripts/liteSeen.mjs [--port 3010] [--only items,tree] [--out ../../temp/lite/gaps]
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { babylonModules, BROWSER, openPage, openScene, realErrors } from './liteOpen.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PORT = arg('port', process.env.PORT ?? '3000')
const SEED = Number(arg('seed', 4242))
const ONLY = arg('only', '')
const REPO = resolve(here, '../../..')
const OUT = resolve(here, arg('out', '../../../temp/lite/gaps'))
mkdirSync(OUT, { recursive: true })

/**
 * The steps, by scene. `run` runs in the page with `{ game, world, me, near, engine, wait }` and gives back the point of
 * the world to crop round (`at`, with `y` over the ground) and anything to say; `shots` are the moments after it (ms)
 * pictured, frozen; `crop` the crop's size in css pixels
 */
const STEPS = [
	{
		name: 'items',
		scene: 'melee',
		crop: [520, 360],
		shots: [2500],
		run: async ({ game, world, near }) => {
			const at = near(7, -2)
			game.camera.setPose({ x: at.x, z: at.z, distance: 16, yaw: 0, pitch: 0.85 })
			const looks = Object.keys(game.view.units.items.looks)
			// (one item of melee's with no look: a chest of the client's gold)
			const plain = world.registry.items.keys().find((id) => !looks.includes(id))
			const ids = [...looks, plain].filter(Boolean)
			ids.forEach((item, i) => {
				const spot = world.nav.closestPoint({ x: at.x - 3 + (i % 4) * 2, z: at.z - 1 + Math.floor(i / 4) * 2 }, 6)
				world.items.push({ id: 990000 + i, item, charges: 1, x: spot.x, z: spot.z })
			})
			return { at, said: ids }
		}
	},
	{
		name: 'tree',
		scene: 'melee',
		crop: [520, 420],
		shots: [300, 1600],
		run: async ({ game, world, near, wait }) => {
			const from = near(0, 0)
			const tree = [...game.state.entities.values()]
				.filter((each) => each.def.fellable)
				.sort((a, b) => Math.hypot(a.pos.x - from.x, a.pos.z - from.z) - Math.hypot(b.pos.x - from.x, b.pos.z - from.z))[0]
			game.camera.setPose({ x: tree.pos.x, z: tree.pos.z, distance: 18, yaw: 0, pitch: 0.8 })
			await wait(2500)
			world.kill(world.get(tree.id), undefined, false, 'depleted')
			return { at: { x: tree.pos.x, z: tree.pos.z, y: 1.5 }, said: `${tree.def.id} #${tree.id}` }
		}
	},
	{
		// trees as entities at a picture's level (`draw: 'impostor'`): a grove of the nearest tree's type set down anew
		// with its look's levels saying a picture from 25 on, seen from farther (the client's `PictureCards`, lite's `EntityCards`)
		name: 'cards',
		scene: 'melee',
		crop: [760, 460],
		shots: [5000],
		run: async ({ game, world, near, looksOf }) => {
			const from = near(-8, 0)
			const tree = [...game.state.entities.values()]
				.filter((each) => each.def.fellable)
				.sort((a, b) => Math.hypot(a.pos.x - from.x, a.pos.z - from.z) - Math.hypot(b.pos.x - from.x, b.pos.z - from.z))[0]
			// (on its models: a variant's look on lite is made once of its type's, its models shared)
			for (const look of looksOf(tree.def.id)) for (const model of [look.model, ...Object.values(look.looks ?? {})].filter(Boolean)) model.detail = [{}, { draw: 'impostor', from: 25 }]
			const at = { x: tree.pos.x, z: tree.pos.z + 6 }
			let set = 0
			for (let i = 0; i < 9; i++) {
				const spot = world.nav.closestPoint({ x: at.x - 4 + (i % 3) * 4, z: at.z - 4 + Math.floor(i / 3) * 4 }, 3)
				if (spot && world.spawn(tree.def.id, tree.owner, spot)) set++
			}
			game.camera.setPose({ x: at.x, z: at.z, distance: 48, yaw: 0, pitch: 0.75 })
			return { at: { ...at, y: 2 }, said: `${set} of ${tree.def.id}` }
		}
	},
	// the debug views, each as the debug panel shows it (`client.debugTools.view`: the client's `DebugView`, lite's
	// `LiteDebugViews`), over the player's base from a little way off
	...['navmesh', 'detail', 'pick', 'fog'].map((kind) => ({
		name: `debug-${kind}`,
		scene: 'melee',
		crop: [1000, 620],
		shots: [2500],
		run: new Function(
			'context',
			`return (async ({ game, near }) => {
				const at = near(4, 0)
				game.camera.setPose({ x: at.x, z: at.z, distance: 34, yaw: 0, pitch: 0.8 })
				await game.debugTools.view.show('${kind}')
				// (a view's canvas over the world raised over the page's own, for the still)
				await new Promise((done) => setTimeout(done, 300))
				const over = document.querySelector('canvas[data-debug-view]')
				if (over) over.style.zIndex = '5'
				return { at: { ...at, y: 0 }, said: game.debugTools.view.shown }
			})(context)`
		)
	})),
	{
		name: 'mine',
		scene: 'melee',
		crop: [620, 460],
		shots: [300, 800, 2500],
		run: async ({ game, world, near, wait }) => {
			const from = near(0, 0)
			const mine = [...game.state.entities.values()]
				.filter((each) => each.def.id === 'goldmine')
				.sort((a, b) => Math.hypot(a.pos.x - from.x, a.pos.z - from.z) - Math.hypot(b.pos.x - from.x, b.pos.z - from.z))[0]
			game.camera.setPose({ x: mine.pos.x, z: mine.pos.z, distance: 22, yaw: 0, pitch: 0.8 })
			await wait(2500)
			world.kill(world.get(mine.id), undefined, false, 'depleted')
			return { at: { x: mine.pos.x, z: mine.pos.z, y: 1 }, said: `goldmine #${mine.id}` }
		}
	},
	{
		name: 'debris',
		scene: 'melee',
		crop: [520, 400],
		shots: [300, 2000],
		run: async ({ game, world, me, near, wait, looksOf }) => {
			// a footman whose look breaks it into pieces of what it is made of (no unit of melee's dies so)
			const debris = [
				{ shape: 'box', size: [0.35, 0.35, 0.35], color: [0.55, 0.55, 0.6], count: 6 },
				{ shape: 'sphere', size: [0.25, 0.25, 0.25], color: [0.85, 0.65, 0.5], count: 4 },
				{ shape: 'cylinder', size: [0.08, 0.9, 0.08], color: [0.4, 0.3, 0.2], count: 2 }
			]
			for (const look of looksOf('footman')) look.debris = debris
			const footman = world.spawn('footman', me, near(7, 2))
			const at = { ...footman.pos }
			game.camera.setPose({ x: at.x, z: at.z, distance: 14, yaw: 0, pitch: 0.85 })
			await wait(2500)
			world.kill(footman)
			return { at: { ...at, y: 0.6 }, said: `footman #${footman.id}` }
		}
	},
	{
		name: 'feel',
		scene: 'melee',
		crop: [760, 460],
		shots: [2600, 2680, 2760, 2840],
		run: async ({ game, world, me, near, looksOf }) => {
			// footmen at the foe's footmen, swinging (the feel's streaks behind the swings, the struck flashing, a heavy
			// blow's flinch or nudge, a crit's pause and shake): a sixth of their health a blow, never dying
			const foe = [...game.state.players.keys()].find((id) => id !== me && id !== 0)
			// (the streaks gold and wide, to be seen in a still: the feel's own are the swinger's colour, 0.12 wide)
			for (const look of looksOf('footman')) look.attacks = [{ ...look.attacks?.[0], trail: { color: [1, 0.8, 0.2], width: 0.3, alpha: 0.9 } }]
			const at = world.nav.closestPoint(near(7, 3), 8)
			for (let i = 0; i < 3; i++) {
				const mine = world.spawn('footman', me, { x: at.x - 1, z: at.z - 3 + i * 3 }, { facing: Math.PI / 2 })
				const theirs = world.spawn('footman', foe, { x: at.x + 1, z: at.z - 3 + i * 3 }, { facing: -Math.PI / 2 })
				for (const each of [mine, theirs]) each.health = each.maxHealth = 72
				setInterval(() => (mine.health = theirs.health = 72), 200)
			}
			game.camera.setPose({ x: at.x, z: at.z, distance: 13, yaw: 0, pitch: 0.95 })
			return { at: { ...at, y: 1 }, said: '3 footmen at 3 of the foe’s' }
		}
	},
	{
		name: 'likeness',
		scene: 'melee',
		crop: [1100, 460],
		shots: [2500],
		run: async ({ game, world, me, near, engine }) => {
			const at = world.nav.closestPoint(near(7, -2), 8)
			const knight = world.spawn('ogre', me, { x: at.x - 3, z: at.z })
			// an illusion of an ogre that is a footman (drawn as the ogre it looks like), and one of a footman as it is
			const like = world.spawn('footman', me, { x: at.x, z: at.z }, { looksLike: knight })
			like.set(engine.illusion, { of: knight.id, dealt: 1 / 3, taken: 2 })
			const plain = world.spawn('footman', me, { x: at.x + 3, z: at.z })
			const own = world.spawn('footman', me, { x: at.x + 6, z: at.z })
			own.set(engine.illusion, { of: plain.id, dealt: 1 / 3, taken: 2 })
			for (const each of [knight, like, plain, own]) each.facing = Math.PI
			game.camera.setPose({ x: at.x + 1.5, z: at.z, distance: 18, yaw: 0, pitch: 0.85 })
			return { at: { x: at.x + 1.5, z: at.z, y: 1 }, said: 'ogre, footman like the ogre (illusion), footman, footman illusion' }
		}
	},
	{
		name: 'shot-model',
		scene: 'melee',
		crop: [700, 460],
		shots: [0, 100],
		run: async ({ game, world, me, near, wait, looksOf }) => {
			// riflemen shooting arrows of the gear's model (apps/examples' fx scene's ranger) at a foe
			for (const look of looksOf('rifleman')) look.shot = { model: 'gear/arrow_bow.glb', size: 2.4, arc: 0.18 }
			const foe = [...game.state.players.keys()].find((id) => id !== me && id !== 0)
			const at = world.nav.closestPoint(near(6, 6), 8)
			for (let i = 0; i < 3; i++) world.spawn('rifleman', me, { x: at.x - 4, z: at.z - 1.5 + i * 1.5 }, { facing: Math.PI / 2 })
			const target = world.spawn('ogre', foe, { x: at.x + 3, z: at.z })
			target.health = target.maxHealth = 100000
			game.camera.setPose({ x: at.x, z: at.z + 2, distance: 16, yaw: 0, pitch: 0.75 })
			await wait(2500)
			// (a moment with shots in the air)
			for (let tries = 0; tries < 200 && game.state.projectiles.size < 2; tries++) await wait(10)
			return { at: { ...at, y: 1 }, said: `${game.state.projectiles.size} shots` }
		}
	},
	{
		name: 'float-world',
		scene: 'melee',
		crop: [1000, 560],
		shots: [1200],
		run: async ({ game, world, me, near, wait }) => {
			const unit = world.spawn('footman', me, near(7, -2))
			const at = { ...unit.pos }
			game.camera.setPose({ x: at.x, z: at.z, distance: 12, yaw: 0, pitch: 0.8 })
			// (the unit in the client's state first: a float on one it does not know of is not put up)
			await wait(1500)
			game.floats.show({ text: 'In the world', render: 'world', seconds: 30, motion: [], fade: 'none', style: { color: '#ffd23c', size: 30, stroke: { color: '#1c1206', width: 3 } } }, { on: unit.id })
			game.floats.show({ text: '+25', render: 'world', seconds: 30, motion: [], fade: 'none', style: { color: '#7dff6a', size: 22 } }, { x: at.x + 2.5, z: at.z })
			return { at: { ...at, y: 1.2 }, said: `footman #${unit.id}` }
		}
	},
	{
		name: 'glow',
		scene: 'melee',
		crop: [420, 360],
		shots: [1500],
		run: async ({ game, world, me, near }) => {
			const unit = world.spawn('sorceress', me, near(7, 0))
			const at = { ...unit.pos }
			game.camera.setPose({ x: at.x, z: at.z, distance: 12, yaw: 0, pitch: 0.8 })
			await new Promise((done) => setTimeout(done, 1200))
			game.outline(unit.id, { style: 'glow', color: [0.3, 1, 0.5], width: 3 })
			return { at: { ...at, y: 1 }, said: `sorceress #${unit.id}` }
		}
	},
	{
		name: 'torches-night',
		scene: 'sandbox',
		crop: [900, 560],
		shots: [3500],
		run: async ({ game }) => {
			// the dungeon pack's torches stand on the sandbox's path (`GameView.ground.scenery['dungeon/torch.glb'].lights`)
			game.session.world.clock.setHour(23)
			game.camera.setPose({ x: 59, z: 59, distance: 16, yaw: 0, pitch: 0.9 })
			return { at: { x: 59, z: 59, y: 0 }, hour: 23 }
		}
	},
	{
		name: 'tinted',
		scene: 'sandbox',
		crop: [900, 560],
		shots: [3500],
		run: async ({ game }) => {
			// the twisted trees the map tints ([0.75, 0.8, 0.7]) by the ones it does not
			game.session.world.clock.setHour(11)
			game.camera.setPose({ x: 138, z: 113, distance: 34, yaw: 0, pitch: 1.15 })
			return { at: { x: 138, z: 113, y: 1 }, hour: 11 }
		}
	},
	{
		// grass on fire (the client's `FoliageFireView`, lite's FoliageView with the effects, lamps and sounds): the
		// sandbox's meadow set alight at a spot by the rules' own `ignite`, at dusk so the lights along the front show;
		// pictures as it spreads (flames a square of cells, smoke and embers over regions, the burning edge glowing)
		name: 'grass-fire',
		scene: 'sandbox',
		crop: [1100, 760],
		shots: [1200, 4000],
		run: async ({ game, foliage }) => {
			game.session.world.clock.setHour(18)
			// (the fog of war lifted: a fire the player does not see plays nothing) the meadow, as the panel goes there
			game.debugTools.toggles.find((toggle) => toggle.id === 'fog')?.set(false)
			game.debugTools.actions.find((action) => action.id === 'go-meadow')?.run()
			await new Promise((done) => setTimeout(done, 1500))
			const at = { ...game.camera.focus }
			// (by the debug command the editor's Play here sends, `debug.foliage`)
			game.session.send(foliage.foliageCommand.make({ act: 'ignite', layer: 'grass', point: at, radius: 3 }))
			game.camera.setPose({ ...at, distance: 20, yaw: 0, pitch: 1.1 })
			return { at: { ...at, y: 0 }, hour: 18 }
		}
	},
	{
		// the levels of detail said at run time (`client.detail`: the client's `WorldDetail` on lite too): nothing past 36
		// cells, footmen in a row going away from the camera, the farthest selected (at full, whatever its distance)
		name: 'detail-levels',
		scene: 'melee',
		crop: [1300, 760],
		shots: [3000],
		run: async ({ game, world, me, near, wait }) => {
			const at = world.nav.closestPoint(near(6, 0), 8)
			const ids = []
			for (let i = 0; i < 8; i++) {
				const spot = world.nav.closestPoint({ x: at.x, z: at.z + i * 6 }, 4)
				const unit = spot && world.spawn('footman', me, spot)
				if (unit) ids.push(unit.id)
			}
			game.camera.setPose({ x: at.x, z: at.z + 12, distance: 24, yaw: 0, pitch: 0.6 })
			await wait(1500)
			game.detail.look = { levels: [{}, { draw: 'none', from: 36 }] }
			game.detail.relevel()
			game.controller.select([ids.at(-1)])
			await wait(1000)
			return { at: { x: at.x, z: at.z + 12, y: 0 }, said: { levels: game.detail.stats.levels.unit, selected: game.detail.levelOf({ entity: ids.at(-1) }) } }
		}
	},
	{
		// every type baked by default (the client's FH4): riflemen 48 cells off whose look says nothing of `baked`,
		// copies of their baked clips on both (lite: the units' bodies; Babylon: its crowds' copies)
		name: 'baked-default',
		scene: 'sandbox',
		crop: [1300, 760],
		shots: [3000],
		run: async ({ game, world, me, wait }) => {
			game.debugTools.toggles.find((toggle) => toggle.id === 'ai')?.set(false)
			const at = game.camera.focus
			const spot = { x: at.x + 30, z: at.z + 30 }
			for (let i = 0; i < 12; i++) world.spawn('rifleman', me, { x: spot.x + (i % 4) * 1.5, z: spot.z + Math.floor(i / 4) * 1.5 })
			game.camera.setPose({ x: spot.x - 20, z: spot.z - 20, distance: 40, yaw: 0, pitch: 0.8 })
			await wait(2500)
			const bodies = game.world?.units?.stats?.bodies
			const crowds = new Set()
			let copies = 0
			for (const mesh of game.renderer?.kit?.scene?.meshes ?? []) {
				const crowd = mesh.metadata?.crowd
				if (crowd && !crowds.has(crowd) && /ranger/.test(crowd.baked.model.src)) (crowds.add(crowd), (copies += mesh.thinInstanceCount))
			}
			return { at: { ...spot, y: 0 }, said: bodies ? { skeletons: bodies.skeletons, copies: bodies.copies } : { rangerCopies: copies } }
		}
	},
	// the sun's shadows' depth bias (`cascadeBias`) over everything that casts and receives: acne (stripes and stipple on
	// what lights itself) and peter-panning (a shadow come away from its caster's foot), near and far, at an afternoon
	// sun (long shadows show a foot left bare): melee's base (its hall, its peasants, a footman and the trees by the
	// mine) and the sandbox's twisted trees and grass
	...[
		['melee', 'near', 12, 0.7],
		['melee', 'far', 60, 0.85],
		['sandbox', 'near', 12, 0.7],
		['sandbox', 'far', 60, 0.85]
	].map(([scene, zoom, distance, pitch]) => ({
		name: `shadow-bias-${scene}-${zoom}`,
		file: `shadow-bias-${scene}-${zoom}`,
		scene,
		crop: zoom === 'near' ? [1100, 700] : [1400, 900],
		shots: [3500],
		run: new Function(
			'context',
			`return (async ({ game, world, me, near }) => {
				game.session.world.clock.setHour(16)
				let at
				if ('${scene}' === 'melee') {
					const from = near(5, 0)
					const tree = [...game.state.entities.values()].filter((each) => each.def.fellable)
						.sort((a, b) => Math.hypot(a.pos.x - from.x, a.pos.z - from.z) - Math.hypot(b.pos.x - from.x, b.pos.z - from.z))[0]
					// a footman two cells from the tree, toward the base
					const [dx, dz] = [from.x - tree.pos.x, from.z - tree.pos.z]
					const length = Math.hypot(dx, dz) || 1
					const spot = world.nav.closestPoint({ x: tree.pos.x + (dx / length) * 2, z: tree.pos.z + (dz / length) * 2 }, 6)
					world.spawn('footman', me, spot, { facing: 0.6 })
					at = { x: (spot.x + tree.pos.x) / 2, z: (spot.z + tree.pos.z) / 2 }
				} else {
					at = world.nav.closestPoint({ x: 124, z: 120 }, 8)
					world.spawn('footman', me, at, { facing: 0.6 })
				}
				game.camera.setPose({ x: at.x, z: at.z, distance: ${distance}, yaw: 0.5, pitch: ${pitch} })
				return { at: { ...at, y: 0 }, hour: 16 }
			})(context)`
		)
	})),
].filter((step) => !ONLY || ONLY.split(',').includes(step.name))

/** In the page: the step run, with the helpers it is given */
const runStep = (page, step, base) =>
	page.evaluate(
		async ({ run, base, repo }) => {
			const game = window.game
			const world = game.session.world
			const me = game.session.playerId
			const wait = (ms) => new Promise((done) => setTimeout(done, ms))
			const near = (forward, side) => ({ x: base.x + base.ax * forward - base.az * side, z: base.z + base.az * forward + base.ax * side })
			// the engine's module as the page has it, served from the source (its components: an illusion)
			const engine = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/summons.ts`)
			// (the grass's debug command: \`foliageCommand\`)
			const foliage = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/foliageDebug.ts`)
			// a type's look on both paths: Babylon's (`GameView.units.looks`) and the renderer's (`GameView.lite.visuals`)
			const looksOf = (type) => [game.view.units.looks[type], game.view.lite?.visuals?.[type]].filter(Boolean)
			// eslint-disable-next-line no-new-func
			return new Function('context', `return (${run})(context)`)({ game, world, me, near, engine, foliage, wait, looksOf })
		},
		{ run: step.run.toString(), base, repo: REPO }
	)

/** In the page: where the player's hall is and which way is out from its mine, for the steps' places */
const baseOf = (page) =>
	page.evaluate(() => {
		const game = window.game
		const me = game.session.playerId
		const entities = [...game.state.entities.values()]
		const hall = entities.find((each) => each.owner === me && ['townhall', 'gravehold'].includes(each.def.id))
		const mine = entities
			.filter((each) => each.def.id === 'goldmine')
			.sort((a, b) => Math.hypot(a.pos.x - hall.pos.x, a.pos.z - hall.pos.z) - Math.hypot(b.pos.x - hall.pos.x, b.pos.z - hall.pos.z))[0]
		const [dx, dz] = [hall.pos.x - mine.pos.x, hall.pos.z - mine.pos.z]
		const length = Math.hypot(dx, dz) || 1
		return { x: hall.pos.x, z: hall.pos.z, ax: dx / length, az: dz / length }
	})

async function openMelee(page, lite) {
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
	// (the fog of war lifted: what dies out of sight stays in the player's state as last seen)
	await page.evaluate(() => {
		window.game.session.world.clock.setHour(11)
		window.game.debugTools.toggles.find((toggle) => toggle.id === 'fog')?.set(false)
	})
	await page.waitForTimeout(5000)
}

/** One step on one path, in a page of its own: its pictures, where its point is on the screen, the page's errors and modules */
async function take(browser, step, lite) {
	const { page, errors, modules } = await openPage(browser)
	const pictures = []
	let where
	let said
	try {
		if (step.scene === 'melee') await openMelee(page, lite)
		else {
			await openScene(page, lite, { scene: 'Dev sandbox', port: PORT })
			await page.waitForTimeout(6000)
		}
		const base = step.scene === 'melee' ? await baseOf(page) : { x: 0, z: 0, ax: 1, az: 0 }
		const told = await runStep(page, step, base)
		said = told.said
		let last = 0
		for (const after of step.shots) {
			await page.waitForTimeout(after - last)
			last = after
			// (the hour again where the step set one: both clocks at the same sun)
			if (told.hour !== undefined) await page.evaluate((hour) => window.game.session.world.clock.setHour(hour), told.hour)
			await page.evaluate(() => (window.__thaw = window.game.freeze()))
			await page.waitForTimeout(150)
			where = await page.evaluate(({ x, z, y = 0 }) => window.game.project(x, window.game.session.terrain.heightAt(x, z) + y, z), told.at)
			pictures.push(await page.screenshot({ type: 'png', scale: 'device' }))
			await page.evaluate(() => window.__thaw?.())
		}
	} catch (error) {
		errors.push(`the step: ${String(error.message ?? error).slice(0, 300)}`)
	}
	const core = babylonModules(modules).core
	await page.context().close()
	// (Babylon's old error on the sandbox, its 17 sampled textures, and what follows it: realErrors, Babylon's path alone)
	const known = /AudioContext|audio device|Invalid (BindGroupLayout|PipelineLayout|RenderPipeline)/i
	return { pictures, where, said, core, errors: realErrors(errors, lite).filter((each) => !known.test(each)) }
}

const browser = await chromium.launch(BROWSER)
let failed = 0
const DPR = 2
for (const step of STEPS) {
	const babylon = await take(browser, step, false)
	const lite = await take(browser, step, true)
	const proven = babylon.core > 0 && lite.core === 0
	console.log(`\n== ${step.name} (${step.scene}): babylon ${babylon.core} modules of @babylonjs/core, lite ${lite.core}${proven ? '' : ' NOT PROVEN'}`)
	console.log(`  babylon: ${JSON.stringify(babylon.said)} at ${JSON.stringify(babylon.where)}; lite: ${JSON.stringify(lite.said)} at ${JSON.stringify(lite.where)}`)
	for (const [name, path] of [['babylon', babylon], ['lite', lite]])
		if (path.errors.length) console.log(`  ${name} errors:\n      ${[...new Set(path.errors)].slice(0, 6).join('\n      ')}`)
	if (!proven || babylon.errors.length || lite.errors.length) failed++
	const [w, h] = step.crop.map((each) => each * DPR)
	for (let k = 0; k < Math.min(babylon.pictures.length, lite.pictures.length); k++) {
		const box = (p) => ({
			left: Math.min(Math.max(0, Math.round(p.x * DPR - w / 2)), 1512 * DPR - w),
			top: Math.min(Math.max(0, Math.round(p.y * DPR - h * 0.6)), 982 * DPR - h),
			width: w,
			height: h
		})
		const parts = await Promise.all([sharp(babylon.pictures[k]).extract(box(babylon.where)).toBuffer(), sharp(lite.pictures[k]).extract(box(lite.where)).toBuffer()])
		const file = `${OUT}/${step.file ?? `seen-${step.name}`}${step.shots.length > 1 ? `-${step.shots[k]}ms` : ''}.jpg`
		const joined = await sharp({ create: { width: w * 2 + 16, height: h, channels: 3, background: '#000' } })
			.composite(parts.map((input, i) => ({ input, left: i * (w + 16), top: 0 })))
			.png()
			.toBuffer()
		await sharp(joined)
			.resize({ width: Math.min(w * 2 + 16, 1600) })
			.jpeg({ quality: 82 })
			.toFile(file)
		console.log(`  ${file}`)
	}
}
await browser.close()
process.exitCode = failed ? 1 : 0
