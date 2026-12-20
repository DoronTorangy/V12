import { defineEffect, effectTargets } from './abilities/effects'
import { defineComponent } from './components'
import type { StatChange } from './defs'
import type { Entity } from './entity'
import { grantXp, heroOf, maxLevelOf } from './hero'
import type { GamePack } from './packs/pack'
import { invalidateStats, refreshVitals, type StatField } from './stats'
import type { World } from './world'

/*
 * Tomes, an opt-in pack (review RV95): what a unit gains for good, a point of strength a book, kept with it and in a
 * save, and the `tome` effect that gives it (an item's ability, used from the inventory or as it is picked up with the
 * runes pack). A hero's experience and levels from a book are the heroes' own (`grantXp`)
 */

/**
 * The tomes pack's id
 *
 * @beta
 */
export const TOMES = 'core.tomes'

/**
 * What a unit gained for good (`gainStats`): the stats added and the parts, everything it gained added up, and how many
 * times it gained
 *
 * @beta
 */
export interface GainedStats {
	/** What was added to each stat */
	stats: Record<string, number>
	/** The parts each stat was made bigger or smaller by */
	percent: Record<string, number>
	/** How many times it gained: what tells the stats to be added up again */
	times: number
}

/**
 * What a unit gained for good from tomes or the game's own rules (`gainStats`): saved with it
 *
 * @beta
 */
export const gainedStats = defineComponent<GainedStats>({ id: 'core.gainedStats' })

/**
 * Gives a unit stats for good, as a tome does: added to what it gained before, kept with it in a save, its health and
 * mana raised with them. For the tomes pack's `tome` effect and a game's own rules (a shrine that makes a unit
 * stronger); it works in a game with the tomes pack (`tomesPack`), which adds what was gained to the stats
 *
 * @beta
 */
export function gainStats(world: World, entity: Entity, change: StatChange): void {
	const had = entity.get(gainedStats)
	const next: GainedStats = { stats: { ...had?.stats }, percent: { ...had?.percent }, times: (had?.times ?? 0) + 1 }
	for (const key in change.stats) next.stats[key] = (next.stats[key] ?? 0) + change.stats[key]!
	for (const key in change.percent) next.percent[key] = (next.percent[key] ?? 0) + change.percent[key]!
	entity.set(gainedStats, next)
	invalidateStats(world, entity)
	refreshVitals(world, entity)
}

/** A tome read: what it gives for good, the experience and the levels it gives a hero */
const tomeEffect = defineEffect({ type: 'tome', run: (context, effect) => {
		const { world } = context
		for (const entity of effectTargets(context, effect, 'allies')) {
			if (effect.gain) gainStats(world, entity, effect.gain)
			if (effect.xp) grantXp(world, entity, effect.xp)
			for (let i = 0; i < (effect.levels ?? 0); i++) {
				const hero = heroOf(entity)
				if (!hero || hero.level >= maxLevelOf(world, entity)) break
				grantXp(world, entity, world.settings.heroes.xpForLevel(hero.level + 1) - hero.xp)
			}
		}
	}, fields: [
			{ path: 'xp', kind: 'integer', min: 0, hint: 'Experience a hero gains' },
			{ path: 'levels', kind: 'integer', min: 0, hint: 'Levels a hero gains' }
		] })

/** What was gained, added to the stats: worked out again each time something is gained */
const gained: StatField = {
	id: 'tomes',
	stamp: (entity) => entity.get(gainedStats)?.times ?? 0,
	add(_world, entity, sum) {
		const had = entity.get(gainedStats)
		if (had) sum.add(had)
	}
}

/**
 * Tomes, as in classic RTS games: the `tome` effect (`EffectTypes.tome`) gives what it reaches stats for good (`gain`: a
 * point of a stat of the game's own), a hero experience (`xp`) and levels (`levels`). A tome is an item whose
 * ability has the effect, with a charge, used from the inventory, or as it is picked up with the runes pack
 * (`runesPack`). What a unit gained is kept with it and in a save (`gainedStats`), and a game gives it from its own
 * rules with `gainStats`
 *
 * @beta
 */
export function tomesPack(): GamePack {
	return { id: TOMES, components: [gainedStats], effects: [tomeEffect], statFields: [gained] }
}
