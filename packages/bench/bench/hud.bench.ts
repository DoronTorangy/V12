/**
 * What it costs to put together what the HUD shows (`PlayerController.sync`, ten times a second) and the command
 * card on its own, on the dev sandbox with a fight going on: for a group, a hero alone and a building.
 *
 * Reports milliseconds and bytes allocated per call, calls with a garbage collection in between left out. Run with
 * `npm run bench`.
 */
import { it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { GameState } from '../../client/src/client/GameState'
import type { PlayerController } from '../../client/src/client/PlayerController'
import { Hands } from '../../client/src/client/hands/hands'
import { createUi } from '../../client/src/client/ui'
import { meleeView } from 'example/src/games/melee/view'
import { fight, PLAYER } from './fight'

const STEP = 0.1

/** Time and bytes of one call of `run`, averaged */
class Meter {
	private time = 0
	private bytes = 0
	private calls = 0
	private counted = 0

	measure(run: () => void): void {
		const heapBefore = process.memoryUsage().heapUsed
		const start = performance.now()
		run()
		this.time += performance.now() - start
		this.calls++
		const grew = process.memoryUsage().heapUsed - heapBefore
		if (grew < 0) return
		this.bytes += grew
		this.counted++
	}

	toString(): string {
		return `${(this.time / this.calls).toFixed(4)} ms ${(this.bytes / this.counted / 1024).toFixed(1)} KB`
	}
}

/** Plays `seconds` in steps of 100 ms, and after each puts the HUD together, and the card on its own */
function measure(session: LocalSession, state: GameState, controller: PlayerController, seconds: number) {
	const sync = new Meter()
	const card = new Meter()
	for (let i = 0; i < seconds / STEP; i++) {
		for (const snapshot of session.update(STEP)) state.apply(snapshot)
		controller.prune()
		sync.measure(() => controller.sync())
		card.measure(() => controller.card())
	}
	return `sync ${sync}, card ${card}`
}

it('hud', async () => {
	setDebugChecks(false)
	const results: string[] = []
	for (let round = 0; round < 3; round++) {
		const world = await fight()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const controller = new Hands(session, state, createUi(), meleeView)
		measure(session, state, controller, 10)

		const mine = [...state.entities.values()].filter((entity) => state.isMine(entity))
		controller.select(
			mine
				.filter((entity) => entity.isUnit && !entity.def.hero)
				.slice(0, 12)
				.map((entity) => entity.id)
		)
		const group = measure(session, state, controller, 20)
		controller.select([mine.find((entity) => entity.def.hero)!.id])
		const hero = measure(session, state, controller, 20)
		// the one that makes the most: the longest card
		const made = (entity: (typeof mine)[number]) => (entity.def.trains?.length ?? 0) + (entity.def.researches?.length ?? 0)
		controller.select([mine.reduce((most, entity) => (made(entity) > made(most) ? entity : most)).id])
		const building = measure(session, state, controller, 20)
		results.push(`group: ${group}\nhero: ${hero}\nbuilding: ${building}`)
	}
	console.log(`HUD per call:\n${results.join('\n\n')}`)
}, 600000)
