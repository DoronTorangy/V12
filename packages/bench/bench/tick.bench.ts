/**
 * What a tick of the simulation costs, on the dev sandbox with a fight going on: every system, hook, order and
 * listener of melee, the computer playing both sides. Reports milliseconds a tick, the middle of several rounds.
 * Run with `npm run bench`.
 */
import { it } from 'vitest'
import { burningPack, createWorldFromMap, LocalSession } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import type { World } from '@v12-engine/engine'
import { fight } from './fight'
import { melee } from 'example/src/games/melee'
import { benchMap, benchStart, RED } from '../src/scenario'
import { record } from './record'

/** Melee counting no score (`RuleSettings.score` left out): what counting it costs a tick */
const unscored = { ...melee, settings: { ...melee.settings, score: undefined } }

/** Melee with trees that burn (`burningPack`), nothing set alight: what the pack costs a tick while nothing burns (GR20) */
const burnable = { ...melee, packs: [...(melee.packs ?? []), burningPack({ spread: true, damage: 6 })] }

const TICKS = 1800

/**
 * Idle footmen and farms of both sides added round the map's edges until the world has so many actors: what a
 * system that looks at every actor pays for a big map, against one that looks only at what it is about (OB5)
 */
function crowd(world: World, actors: number): void {
	const { width, depth } = world.terrain
	let seed = 777
	const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
	for (let i = 0; world.units.size < actors && i < actors * 4; i++) {
		// a band along the left edge for one side, the right for the other: away from each other, the bases and the fight
		const owner = 1 + (i % 2)
		const x = (owner === 1 ? 4 : width - 20) + next() * 16
		const z = 4 + next() * (depth - 8)
		world.spawn(i % 10 === 0 ? 'farm' : 'footman', owner, { x, z })
	}
}

const measure =
	(label: string, bushes: boolean, game = melee, actors = 0) =>
	async () => {
		setDebugChecks(false)
		const rounds: number[] = []
		for (let round = 0; round < 5; round++) {
			const world = await fight({ bushes, game })
			if (actors) crowd(world, actors)
			// into the fight first
			for (let i = 0; i < 300; i++) world.step()
			const start = performance.now()
			for (let i = 0; i < TICKS; i++) world.step()
			rounds.push((performance.now() - start) / TICKS)
			world.dispose()
		}
		rounds.sort((a, b) => a - b)
		record(`${label.toLowerCase()}${actors ? `, ${actors} actors` : ''}`, rounds[2], 'ms')
		process.stdout.write(
			`${label}${actors ? ` (${actors} actors)` : ''}: ${rounds[2].toFixed(4)} ms a tick (rounds: ${rounds.map((ms) => ms.toFixed(4)).join(', ')})\n`
		)
	}

it('a tick of the simulation', measure('TICK', false), 600000)
// the same fight counting no score (the score plan): what the counting costs
it('a tick of the simulation, without the score', measure('TICK, NO SCORE', false, unscored), 600000)
// with trees that burn, none of them alight (GRASS-PLAN GR20): the same as without
it('a tick of the simulation, trees that burn', measure('TICK, BURNING PACK', false, burnable), 600000)
// with a third of the map in bushes, which hide who is in them (features-plan G2)
it('a tick of the simulation, in bushes', measure('TICK, BUSHES', true), 600000)
// a big map's worth of actors, most of them idle (OB5: systems that look only at what they are about)
it('a tick of the simulation, 1000 actors', measure('TICK', false, melee, 1000), 600000)
it('a tick of the simulation, 3000 actors', measure('TICK', false, melee, 3000), 600000)

// the bench fight at 1000 a side with its snapshot each tick (a local session's): where every unit's stats are asked
// for most, and their changes told (OB6)
it('a tick of the bench fight, 1000 a side, with its snapshot', async () => {
	setDebugChecks(false)
	const rounds: number[] = []
	for (let round = 0; round < 3; round++) {
		const world = await createWorldFromMap({ map: benchMap(), rules: melee, seed: 7 })
		benchStart(world, 1000)
		const session = new LocalSession(world, RED)
		for (let i = 0; i < 400; i++) session.update(1 / world.tickRate)
		const start = performance.now()
		for (let i = 0; i < 600; i++) session.update(1 / world.tickRate)
		rounds.push((performance.now() - start) / 600)
		world.dispose()
	}
	rounds.sort((a, b) => a - b)
	record('tick, fight 1000 a side with its snapshot', rounds[1], 'ms')
	process.stdout.write(`TICK (fight 1000, snapshot): ${rounds[1].toFixed(4)} ms a tick (rounds: ${rounds.map((ms) => ms.toFixed(4)).join(', ')})\n`)
}, 600000)
