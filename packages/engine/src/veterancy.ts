import { defineComponent } from './components'
import type { GamePack } from './packs/pack'
import type { StatChange } from './defs'
import type { Entity } from './entity'
import { defineEngineEvent } from './events'
import { heroState, xpWorth } from './hero'
import { defineHook } from './hooks'
import { invalidateStats } from './stats'
import type { World } from './world'

/*
 * Veterancy, an opt-in pack (master plan OH1): units that are not heroes earn experience from what they kill, reach
 * ranks at thresholds, and each rank adds to their stats. A game turns it on with the pack `veterancyPack(options)` in its `packs`; what
 * a unit has is a component (`veterancy`), saved and told to everyone, and a rank reached is an event (`rankedUp`) for
 * the screen. What it looks like (a chevron on the plate) is the game's: the client reads the component
 */

/**
 * A rank of veterancy: the experience it starts at, its name, and what it adds to a unit's stats (in place of the rank
 * before's: each says all a unit of that rank has)
 *
 * @beta
 */
export interface VeterancyRank {
	/** The rank's name */
	name: string
	/** The experience a unit starts the rank at */
	xp: number
	/** What the rank adds to the unit's stats, in place of the rank before's */
	stats?: StatChange
}

/**
 * What a unit has of veterancy: its experience and the rank it reached (0 for none yet)
 *
 * @beta
 */
export interface VeterancyState {
	/** Experience the unit has gained */
	xp: number
	/** Index of the rank reached, 0 for none yet */
	rank: number
}

/**
 * Ranks as many games have them: three, at 50, 150 and 300 experience, 10%, 20% and 30% more damage and health
 *
 * @beta
 */
export const VETERANCY_RANKS: readonly VeterancyRank[] = [
	{ name: 'Veteran', xp: 50, stats: { percent: { attackDamage: 0.1, health: 0.1 } } },
	{ name: 'Elite', xp: 150, stats: { percent: { attackDamage: 0.2, health: 0.2 } } },
	{ name: 'Heroic', xp: 300, stats: { percent: { attackDamage: 0.3, health: 0.3 } } }
]

/**
 * What veterancy is made of (`veterancyPack`)
 *
 * @beta
 */
export interface VeterancyOptions {
	/** The ranks, from the lowest: `VETERANCY_RANKS` when left out */
	ranks?: readonly VeterancyRank[]
	/** Who earns it: units of a player's that are not heroes and not structures, when left out */
	earns?: (world: World, entity: Entity) => boolean
	/** What a kill is worth to the killer: what it is worth to heroes (`xpWorth`), when left out. 0 for nothing */
	worth?: (world: World, dead: Entity, killer: Entity) => number
}

/**
 * What a unit has of veterancy, told to everyone (a rank shows on its plate): none for one that has earned nothing
 *
 * @beta
 */
export const veterancy = defineComponent<VeterancyState>({ id: 'core.veterancy', replicate: 'everyone' })

/**
 * A unit reached a rank: told to everyone, for a sound or a word on the screen
 *
 * @beta
 */
export const rankedUp = defineEngineEvent<{ entity: number; rank: number; name: string }>({ id: 'core.rankedUp', replicate: 'everyone' })

/**
 * The rank a unit has reached, as a definition, or none: of the game's ranks (`VeterancyOptions.ranks`)
 *
 * @beta
 */
export function rankOf(entity: Entity, ranks: readonly VeterancyRank[] = VETERANCY_RANKS): VeterancyRank | undefined {
	const rank = entity.get(veterancy)?.rank ?? 0
	return rank > 0 ? ranks[rank - 1] : undefined
}

/**
 * Gives a unit experience, as a kill does: its rank goes up where it reaches the next ones' thresholds, its stats
 * with it, and `rankedUp` is told for each. Gives back the rank it is at. For a game's own rules (a unit that trains
 * at a camp), and what `veterancyPack` does on a kill
 *
 * @beta
 */
export function grantVeterancy(world: World, entity: Entity, xp: number, ranks: readonly VeterancyRank[] = VETERANCY_RANKS): number {
	const now = entity.get(veterancy) ?? { xp: 0, rank: 0 }
	const next: VeterancyState = { xp: now.xp + Math.max(0, xp), rank: now.rank }
	while (next.rank < ranks.length && next.xp >= ranks[next.rank].xp) {
		next.rank++
		world.events.emit(rankedUp, { entity: entity.id, rank: next.rank, name: ranks[next.rank - 1].name })
	}
	entity.set(veterancy, next)
	if (next.rank !== now.rank) invalidateStats(world, entity)
	return next.rank
}

/**
 * Veterancy for a game's units (`VeterancyOptions`): the killer of an enemy earns what it was worth, ranks come at
 * their thresholds, each rank's stats are added (the `stats` hook). The game is the same otherwise
 *
 * @beta
 */
export function veterancyPack(options: VeterancyOptions = {}): GamePack {
	const ranks = options.ranks ?? VETERANCY_RANKS
	const earns = options.earns ?? ((_world: World, entity: Entity) => !entity.has(heroState) && !entity.isStructure && entity.alive)
	const deathHook = defineHook({
		hook: 'death',
		id: 'core.veterancy.death',
		run(world, event) {
			const { entity: dead, killer } = event
			if (!killer || !world.areEnemies(killer.owner, dead.owner) || !earns(world, killer)) return
			const worth = options.worth ? options.worth(world, dead, killer) : xpWorth(world, dead)
			if (worth > 0) grantVeterancy(world, killer, worth, ranks)
		}
	})
	const statsHook = defineHook({
		hook: 'stats',
		id: 'core.veterancy.stats',
		run(_world, event) {
			const rank = rankOf(event.entity, ranks)
			if (rank?.stats) event.add(rank.stats)
		}
	})
	return {
		id: 'veterancy',
		options,
		components: [veterancy],
		events: [rankedUp],
		hooks: [deathHook, statsHook]
	}
}
