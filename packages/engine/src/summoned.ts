import { defineComponent } from './components'
import type { EntityId } from './entity'
import type { Entity } from './entity'
import type { World } from './world'

/**
 * Whom a summon goes for, besides what it would find itself (`Summoned.aggro`)
 *
 * @beta
 */
export type SummonAggro = 'nearest' | 'mastersAttacker' | 'none'

/**
 * On a unit a spell brought: who brought it (`by`, its master). Dispelling hurts what carries it. A `summon` effect
 * gives it the rest: whether it walks with its master when it has nothing to do, whom it goes for, and whether it dies
 * with its master (`diesWithMaster`; a `raiseDead` unit has only `by`, and outlives the one that raised it)
 *
 * @beta
 */
export interface Summoned {
	/** The master: who cast the spell */
	by: EntityId
	/** Walks with its master, within 2 cells, when it has no target (an idle summon) */
	follow?: boolean
	/**
	 * Whom it takes up: `nearest` what any idle unit finds; `mastersAttacker` also whoever hits its master, at once and
	 * ahead of what is nearer; `none` leaves it to the game's `targetScore` and orders
	 */
	aggro?: SummonAggro
	/** Dies when its master does */
	diesWithMaster?: boolean
	/** The game's time, in seconds, it was brought at */
	at?: number
	/** The last who hit its master (`aggro: 'mastersAttacker'`), and until when (game seconds) it counts for more */
	foe?: EntityId
	/** Until when (game seconds) the last who hit the master counts for more */
	foeUntil?: number
}

/**
 * On a unit a spell brought: see `Summoned`. Filed in the world's index, so that `summonsOf` goes through summons and
 * nothing else
 *
 * @beta
 */
export const summoned = defineComponent<Summoned>({ id: 'core.summoned', replicate: 'everyone',
	index: true,
	// what the screen reads of it; who the master was hit by is the simulation's
	snapshot: ({ by, follow, aggro, diesWithMaster, at }) => ({ by, follow, aggro, diesWithMaster, at }),
	same: (a, b) => a.by === b.by && a.follow === b.follow && a.aggro === b.aggro && a.diesWithMaster === b.diesWithMaster && a.at === b.at })

/**
 * The living units a spell brought for `master` (the `summon` effect's, and `raiseDead`'s), in the order of their ids
 *
 * @beta
 */
export function summonsOf(world: World, master: Entity | EntityId): Entity[] {
	const id = typeof master === 'number' ? master : master.id
	const found: Entity[] = []
	for (const entity of world.index.with(summoned)) if (entity.alive && entity.get(summoned)!.by === id) found.push(entity)
	return found.sort((a, b) => a.id - b.id)
}

/** How long the master's last attacker counts for more with its summons, in seconds of the game */
export const FOE_MEMORY = 6
/** What the master's attacker is worth more to a summon, in `targetScore` points (a unit of threat is worth 1000) */
export const FOE_BONUS = 5000
