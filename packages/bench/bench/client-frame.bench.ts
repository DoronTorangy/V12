/**
 * What the client does every frame besides drawing, on the dev sandbox with a fight going on: take in the
 * snapshots, keep the selection, collect the nameplates (the bars) and the floating words, and every 100 ms rebuild what the HUD
 * shows. Babylon's part (the renderers, the scene) needs a browser and is not in here; the 📊 window shows that.
 *
 * Reports milliseconds per frame, and bytes allocated per frame: the heap measured before and after each frame,
 * frames with a garbage collection in between left out. Run with `npm run bench`.
 */
import { it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { FloatingText } from '../../client/src/client/game/floatingText'
import { UnitHudLayer } from '../../client/src/client/game/unitHud'
import { GameState } from '../../client/src/client/GameState'
import type { PlayerController } from '../../client/src/client/PlayerController'
import { Hands } from '../../client/src/client/hands/hands'
import { createUi } from '../../client/src/client/ui'
import { meleeView } from 'example/src/games/melee/view'
import { fight, PLAYER } from './fight'
import { record } from './record'

const FRAME = 1 / 60
/** The screen the stand-in camera has, and how many of its pixels a cell of the map is */
const SCREEN = { width: 1600, height: 900 }
const PIXELS = 24
const UI_INTERVAL = 0.1

/** Runs the client's frames for `seconds` of play with what is selected, and measures them */
function measure(session: LocalSession, state: GameState, controller: PlayerController, seconds: number) {
	const plates = new UnitHudLayer(state, session.terrain, () => 2, {
		game: meleeView.units.hud?.def,
		ofType: (entity) => meleeView.units.looks[entity.def.id]?.unitHud,
		bars: meleeView.units.hud?.bars
	})
	const floating = new FloatingText(state, session.terrain)
	// a stand-in for the camera (RV49): a screen of SCREEN pixels, PIXELS to a cell, over the player's army as it goes,
	// so that what is off it is off it, as on a page, not every unit of the map on the screen at once
	const centre = { x: 0, z: 0 }
	const follow = () => {
		let x = 0
		let z = 0
		let count = 0
		for (const entity of state.entities.values())
			if (state.isMine(entity) && entity.isUnit) {
				x += entity.pos.x
				z += entity.pos.z
				count++
			}
		if (count) ((centre.x = x / count), (centre.z = z / count))
	}
	const projectTo = (x: number, _y: number, z: number, out: { x: number; y: number }) => {
		out.x = SCREEN.width / 2 + (x - centre.x) * PIXELS
		out.y = SCREEN.height / 2 + (z - centre.z) * PIXELS
		return true
	}
	let uiTimer = 0
	let time = 0
	let allocated = 0
	let counted = 0
	const frames = Math.round(seconds / FRAME)
	for (let i = 0; i < frames; i++) {
		// the simulation's part, not measured
		const snapshots = session.update(FRAME)
		follow()
		const heapBefore = process.memoryUsage().heapUsed
		const start = performance.now()

		for (const snapshot of snapshots) {
			const changes = state.apply(snapshot)
			for (const event of changes.events) floating.add(event)
		}
		controller.prune()
		session.camps()
		plates.collect(session.alpha, controller.selected, undefined, false, projectTo)
		floating.update(FRAME, projectTo)
		uiTimer += FRAME
		if (uiTimer >= UI_INTERVAL) {
			uiTimer = 0
			controller.sync()
		}

		time += performance.now() - start
		const grew = process.memoryUsage().heapUsed - heapBefore
		// a garbage collection in between makes it shrink: that frame says nothing
		if (grew >= 0) {
			allocated += grew
			counted++
		}
	}
	return { ms: time / frames, bytes: allocated / counted }
}

it('client frame', async () => {
	setDebugChecks(false)
	const results: string[] = []
	const groups: number[] = []
	const heroes: number[] = []
	for (let round = 0; round < 3; round++) {
		const world = await fight()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const controller = new Hands(session, state, createUi(), meleeView)
		// into the fight first
		measure(session, state, controller, 10)

		// a group selected: the selection panel and the card of the group
		const army = [...state.entities.values()].filter((entity) => state.isMine(entity) && entity.isUnit && !entity.def.hero).slice(0, 12)
		controller.select(army.map((entity) => entity.id))
		const group = measure(session, state, controller, 20)
		// a hero alone: its panel, abilities, inventory and stats
		const hero = [...state.entities.values()].find((entity) => state.isMine(entity) && entity.def.hero)!
		controller.select([hero.id])
		const alone = measure(session, state, controller, 20)
		groups.push(group.ms)
		heroes.push(alone.ms)
		results.push(
			`group ${group.ms.toFixed(4)} ms ${(group.bytes / 1024).toFixed(1)} KB | hero ${alone.ms.toFixed(4)} ms ${(alone.bytes / 1024).toFixed(1)} KB`
		)
	}
	// the middle of the rounds, for the baseline
	const middle = (each: number[]) => each.sort((a, b) => a - b)[Math.floor(each.length / 2)]
	record('client frame, group', middle(groups), 'ms')
	record('client frame, hero', middle(heroes), 'ms')
	console.log(`CLIENT per frame:\n${results.join('\n')}`)
}, 600000)
