/** A computer's seat in a match: asked to think every few ticks, each at another tick of them, and kept from fighting by itself in between */
import { type Entity, fighting, LocalSession, type PlayerId, type World } from '@v12-engine/engine'
import type { AiOptions, BrainDef, ComputerPlayer, ComputerSystem, ComputerTiming } from '@v12-engine/engine/ai'
import { heroOfPlayer } from '../match'
import { SIDE_IDS, SIDES } from '../numbers'
import { type Kept, Mind } from './mind'
import { sightOf } from './sight'
import { skillOf } from './skill'

/** How much of each think goes into the averaged time */
const SMOOTHING = 0.05

/** Seats a computer at a player of either side: it plays by the same commands a player gives, and knows what that player's side sees */
function seat(world: World, player: PlayerId, options: AiOptions): ComputerSystem {
	const side = SIDE_IDS.find((id) => (SIDES[id].seats as readonly number[]).includes(player)) ?? 'sworn'
	const skill = skillOf(options.difficulty)
	const mind = new Mind(world, player, sightOf(world, side), skill)
	const timing: ComputerTiming = { last: 0, average: 0, longest: 0 }
	const computer: ComputerPlayer = {
		think: () => mind.think(),
		paused: false,
		inspect: () => ({ doing: mind.doing, odds: mind.odds, ganks: mind.gank?.phase })
	}
	let session: LocalSession | undefined
	let hero: Entity | undefined
	return {
		name: `ai-${player}`,
		computer,
		player,
		// (only what asks for one has one made: a seat of its own costs as much as the whole brain)
		get session() {
			return (session ??= new LocalSession(world, player, { forComputer: true }))
		},
		update() {
			if (computer.paused) return
			// a hero with nothing to do picks fights of its own, and spoils its last hits: not one that somebody thinks for
			hero ??= heroOfPlayer(world, player)
			const combat = hero?.orders.length === 0 ? hero.get(fighting) : undefined
			if (combat) combat.passive = true
			if ((world.tick + player * 3) % skill.every !== 0) return
			const start = performance.now()
			mind.think()
			const took = performance.now() - start
			timing.last = took
			timing.average += (took - timing.average) * (timing.average ? SMOOTHING : 1)
			timing.longest = Math.max(timing.longest, took)
		},
		timing: () => ({ ...timing }),
		dispose() {
			const combat = hero?.get(fighting)
			if (combat) combat.passive = false
			session?.dispose()
		},
		save: () => ({ ...mind.save(), paused: computer.paused }),
		restore(_world, data) {
			const { paused, ...kept } = data as Kept & { paused: boolean }
			mind.restore(kept)
			computer.paused = paused
		}
	}
}

export const brain: BrainDef = { id: 'rc.brain', modules: [], seat }
