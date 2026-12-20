import { entityDied } from '#engine/engineEvents'
import type { AbilityDef } from '#engine/defs'
import type { GamePack } from '#engine/packs/pack'
import type { Entity, PlayerId } from '#engine/entity'
import { HEROES, heroOf, heroState, respawning, reviveHero } from '#engine/hero'
import { defineListener } from '#engine/events'
import type { Vec2 } from '#engine/math'
import { homeOf } from '#engine/home'
import { defineTimer } from '#engine/timers'
import type { World } from '#engine/world'

/*
 * Heroes that come back by themselves (features-plan F1), as in a MOBA, and the home they come back to and are
 * recalled to (F2)
 */

/**
 * What a game's heroes do once fallen (`respawnPack`)
 *
 * @beta
 */
export interface RespawnOptions {
	/** Seconds a fallen hero waits to come back: 4 and 2 more a level when left out (6 at level 1, 24 at level 10) */
	time?: (world: World, hero: Entity) => number
	/** Where it comes back: its side's home (`homeOf`) when left out, where it fell when there is none */
	at?: (world: World, hero: Entity) => Vec2 | undefined
	/** Which heroes come back by themselves: all of them when left out */
	heroes?: (world: World, hero: Entity) => boolean
}

/**
 * A game whose heroes come back by themselves after a while, at their side's home (see `RespawnOptions`): a saved timer
 * each, shown on the HUD as a revive is, and waited for by the computer player in place of reviving at an altar.
 * Revived at an altar in the meantime, it is back then, and the timer comes to nothing. For a game with the heroes pack
 * on (`heroesPack()`): one without it is refused
 *
 * @beta
 */
export function respawnPack(options: RespawnOptions = {}): GamePack {
	const time = options.time ?? ((_world: World, hero: Entity) => 4 + 2 * (heroOf(hero)?.level ?? 1))
	const comeBack = defineTimer<{ hero: number; player: PlayerId; since?: number }>({ id: 'respawn', run: (world, data) => {
		// a fallen hero waits out of the world: among its player's heroes
		const hero = world.get(data.hero) ?? [...world.index.with(heroState, data.player)].find((each) => each.id === data.hero)
		// the wait of this death, not of one before it the hero came back from at an altar
		const waiting = hero?.get(respawning)
		if (!hero || !waiting || (data.since !== undefined && waiting.since !== data.since)) return
		hero.remove(respawning)
		// revived at an altar in the meantime: back already
		if (hero.alive || !hero.has(heroState)) return
		const at = options.at?.(world, hero) ?? homeOf(world, hero.owner, hero.pos) ?? hero.pos
		reviveHero(world, hero, at)
	} })
	const fell = defineListener({
		id: 'respawn.fell',
		event: entityDied,
		run(world, { entity }) {
			if (!entity.has(heroState) || (options.heroes && !options.heroes(world, entity))) return
			const wait = Math.max(0, time(world, entity))
			entity.set(respawning, { since: world.time, wait })
			world.timers.after(wait, comeBack, { hero: entity.id, player: entity.owner, since: world.time })
		}
	})
	return {
		id: 'respawn',
		options,
		// heroes are the heroes pack's: a game with this has that on too, or is refused
		requires: [HEROES],
		components: [respawning],
		timers: [comeBack],
		listeners: [fell]
	}
}

/**
 * Recall (features-plan F2): a hero stands and channels for a few seconds, then is at its side's home (`homeOf`),
 * however far; hurt in the meantime, or told to do something else, and it stays where it is. An ability to give heroes
 * (`UnitTypeDef.abilities`), made of the engine's parts: a channel (`AbilityDef.channel`) that `breaksOnDamage`, and the
 * `teleport` effect when it is `finished`. Its id, name, how long it takes, its cooldown and key are the game's to say
 *
 * @beta
 */
export function recallAbility(options: { id?: string; name?: string; duration?: number; cooldown?: number; hotkey?: string } = {}): AbilityDef {
	const duration = options.duration ?? 6
	return {
		id: options.id ?? 'recall',
		name: options.name ?? 'Recall',
		description: `After ${duration} seconds standing still, unhurt, the hero is back home.`,
		hotkey: options.hotkey ?? 'B',
		target: 'none',
		cooldown: options.cooldown ?? 20,
		maxLevel: 1,
		effects: [],
		channel: { duration, breaksOnDamage: true, finished: [{ type: 'teleport', to: 'home' }] }
	}
}
