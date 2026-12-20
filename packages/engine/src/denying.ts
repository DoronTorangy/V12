import { defineComponent } from './components'
import type { GamePack } from './packs/pack'
import { distSq } from './math'
import type { Entity, PlayerId } from './entity'
import { grantXp, heroOf, heroState, maxLevelOf, xpWorth } from './hero'
import { defineHook, type HookDef } from './hooks'
import { attackReaches } from './systems/combat'
import type { World } from './world'

/**
 * Denying, as in a MOBA (features-plan E): a player may tell their units to attack one of their own side's, which
 * they never do by themselves, once it is low enough on health that the other side would soon have it: the last hit
 * on it is theirs, not the enemy's. Hooks for `Rules.hooks`:
 *
 *     hooks: [...denying({ below: 0.5 })]
 *
 * Only an attack a player orders (`CanAttack.ordered`): units never pick their own side to attack, nor fight back at it
 *
 * @beta
 */
export interface DenyOptions {
	/** How low on health, of its most, one of one's own side has to be to be attacked: below half when left out */
	below?: number
	/**
	 * What of one's own side may be attacked, past `below`: units, not heroes nor structures, when left out. A game's own,
	 * to let towers be denied, or only creeps
	 */
	denies?: (world: World, attacker: Entity, target: Entity) => boolean
	/** The id of the hook, to replace or leave out: `deny` when left out */
	id?: string
}

/** Units, not heroes nor structures: what the engine lets be denied */
const units = (_world: World, _attacker: Entity, target: Entity) => target.isUnit && !target.def.hero

/**
 * Whether an attack on one's own side is a deny the rules allow (`DenyOptions`): told to, low enough, of what may be
 *
 * @beta
 */
export function mayDeny(world: World, attacker: Entity, target: Entity, options: DenyOptions = {}): boolean {
	if (world.areEnemies(attacker.owner, target.owner)) return false
	if (target.health >= target.maxHealth * (options.below ?? 0.5)) return false
	return attackReaches(world, attacker, target) && (options.denies ?? units)(world, attacker, target)
}

/**
 * The hooks of denying (see `DenyOptions`)
 *
 * @beta
 */
export function denying(options: DenyOptions = {}): HookDef[] {
	return [
		defineHook({
			hook: 'canAttack',
			id: options.id ?? 'deny',
			run(world, event) {
				if (!event.cancelled || !event.ordered) return
				if (mayDeny(world, event.attacker, event.target, options)) event.cancelled = false
			}
		})
	]
}

// ---- last hits and denies (features-plan E2)

/**
 * What a game counts of last hits and denies (`lastHitsPack`)
 *
 * @beta
 */
export interface LastHitOptions {
	/** The rule of denying (`denying`), or `false` for a game that only counts last hits: the engine's when left out */
	deny?: DenyOptions | false
	/**
	 * The part of a unit's experience the enemy heroes near it still get when it is denied, shared as for a kill: a half
	 * when left out (none for a kill by the enemy would be no deny at all; all of it, no point in denying)
	 */
	experience?: number
	/** Which deaths count, as last hits or denies: units, not heroes nor structures, when left out */
	counts?: (world: World, dead: Entity) => boolean
}

/** Every player's last hits and denies, by player id: saved with the game */
export const counted = defineComponent<Record<string, { lastHits: number; denies: number }>>({ id: 'lastHits', default: () => ({}) })

/**
 * A player's last hits (enemy units they gave the killing blow to) and denies (their own side's), as counted
 * (`lastHitsPack`)
 *
 * @beta
 */
export function lastHitsOf(world: World, player: PlayerId): { lastHits: number; denies: number } {
	const all = world.state(counted)
	return all[player] ?? { lastHits: 0, denies: 0 }
}

/** What the engine counts: units, not heroes nor structures */
const countsUnits = (_world: World, dead: Entity) => dead.isUnit && !dead.def.hero

/**
 * A game where last hits and denies count, as in a MOBA: each player's are counted (`lastHitsOf`, saved), a unit
 * denied gives no bounty (as one killed by its own side never does) and only a part of its experience to the enemy
 * heroes near it, and its death says so to the screen (`how: 'denied'`, which the client shows over it). With the rule
 * of denying (`denying`) unless told otherwise
 *
 * @beta
 */
export function lastHitsPack(options: LastHitOptions = {}): GamePack {
	const counts = options.counts ?? countsUnits
	const part = options.experience ?? 0.5
	const count = defineHook({
		hook: 'death',
		id: 'lastHits',
		run(world, event) {
			const { entity, killer } = event
			if (!killer || killer === entity || !counts(world, entity)) return
			const all = world.state(counted)
			const player = killer.owner
			const mine = (all[player] ??= { lastHits: 0, denies: 0 })
			if (world.areEnemies(player, entity.owner)) {
				mine.lastHits++
				return
			}
			if (!world.areAllies(player, entity.owner)) return
			mine.denies++
			event.how ??= 'denied'
			// the enemy's heroes near it get a part of what it was worth
			const worth = xpWorth(world, entity) * part
			if (worth <= 0) return
			const range = world.settings.heroes.xpRange
			const heroes: Entity[] = []
			// the heroes alone, as the index files them (in the order of their ids, as a walk through every entity met them)
			for (const hero of world.index.with(heroState)) {
				const state = heroOf(hero)
				if (!state || !hero.alive || !world.areEnemies(hero.owner, entity.owner)) continue
				if (state.level >= maxLevelOf(world, hero)) continue
				if (distSq(hero.pos, entity.pos) <= range * range) heroes.push(hero)
			}
			for (const hero of heroes) grantXp(world, hero, worth / heroes.length, entity)
		}
	})
	return {
		id: 'lastHits',
		options,
		components: [counted],
		hooks: [...(options.deny === false ? [] : denying(options.deny)), count]
	}
}
