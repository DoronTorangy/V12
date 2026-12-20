/**
 * Effects landing: each of a list run by its handler (`registry.effect`), and the word to everyone that they did; and a
 * buff's own effects (`onApply`, `onTick`, `onEnd`) in the name of who put it there. What the effects (`effects.ts`)
 * and the buffs (`buffs.ts`) both do, each of them importing this and not the other: an effect puts a buff on, and a
 * buff runs effects
 */
import { abilityImpact } from '#engine/engineEvents'
import { type AbilityDef, declaredAt, type EffectDef, lowerChain } from '#engine/defs'
import type { BuffInstance, Entity } from '#engine/entity'
import type { World } from '#engine/world'
import type { EffectContext } from './effects'
import type { Vec2 } from '#engine/math'
import { replicateEvent } from '../replication'
import { fromProxies } from '../proxies'
import { byChance } from './chance'
import { effectIndex, effectOfList } from './effectIndex'

/**
 * Where the effects of a context go off from: its `origin` (an entity's place, or the place given), or the caster's
 *
 * @beta
 */
export function effectOrigin(context: Pick<EffectContext, 'caster' | 'origin'>): Vec2 {
	const { origin, caster } = context
	if (!origin) return caster.pos
	return 'pos' in origin ? (origin as Entity).pos : origin
}

/** The widest of what a list of effects covers, for whoever draws it */
const reach = (effects: readonly EffectDef[] | undefined, level: number) =>
	(effects ?? []).reduce((max, effect) => Math.max(max, declaredAt(effect.radius, level)), 0)

/**
 * Runs each effect of a list by its handler (`registry.effect`), as the list runs (`lowerChain`): what waits for a
 * moment (`EffectCommon.when`) put into what it waits on, what happens by `chance` when the draw says. Every list of effects the engine runs comes through here.
 * A game's own effect with effects of its own runs them with this (`runEffects`), as the engine's do
 */
export function run(context: EffectContext, effects: readonly EffectDef[] | undefined): void {
	if (!effects) return
	for (const effect of lowerChain(effects)) {
		// one that happens by chance, drawn once as its list runs (an `if` draws its own, for each it asks of)
		if (effect.chance !== undefined && effect.type !== 'if' && !byChance(context, effect.chance, context.target)) continue
		// from units of the caster's (AB17): once from each it picks
		if (effect.origin) fromProxies(context, effect, (from) => runOne(from, effect))
		else runOne(context, effect)
	}
}

/** One effect run by its handler, and whom it reached told (`effectLanded`) where a game listens */
function runOne(context: EffectContext, effect: EffectDef): void {
	const { world } = context
	if (!world.hooks.has('effectLanded')) {
		world.registry.effect(effect.type)(context, effect)
		return
	}
	// whom its handler reaches (`effectTargets`), each told once it is done
	const frame: Entity[] = []
	reaching.push(frame)
	try {
		world.registry.effect(effect.type)(context, effect)
	} finally {
		reaching.pop()
	}
	const { caster, ability, level, origin, point } = context
	for (const target of frame) world.hooks.run('effectLanded', { caster, ability, level, effect, target, origin, point })
}

/** Who the effects being run reach, one list for each running while `effectLanded` has handlers: the innermost last */
const reaching: Entity[][] = []

/** What `effectTargets` gave the effect being run, to be told once its handler is done (`effectLanded`) */
export function reached(targets: readonly Entity[]): void {
	const frame = reaching[reaching.length - 1]
	if (frame) for (const target of targets) frame.push(target)
}

/**
 * What something an ability set off does where it arrives, and the word to everyone that it did (the strike every
 * screen that sees it hears, `abilityImpact`). From the context's `origin`, where it has one
 */
export function land(context: EffectContext, effects: readonly EffectDef[] | undefined, impact?: string): void {
	const { world, caster, ability, level, target, point, origin } = context
	const now = effects && lowerChain(effects)
	run(context, now)
	const from = origin && effectOrigin(context)
	const by = effectOfList(ability, effects)
	world.events.emit(abilityImpact, {
		caster,
		ability,
		level,
		target,
		point,
		radius: reach(now, level),
		impact,
		...(from && { from: { x: from.x, z: from.z } }),
		...(by && { effect: by })
	})
}

/**
 * Runs a list of effects as the engine runs every list (`EffectDef[]`): each by its handler, in the order of its
 * chain (`EffectCommon.when` lowered into what it waits on). What a game's own effect does with the effects it holds
 * (`defineEffect({ type: 'orb', run: (context, effect) => runEffects(context, effect.effects) })`), and a hook or a
 * system with a context it puts together (`EffectContext`: the caster whose they are, the ability, the place, an
 * `origin` they go off from). Nothing is told: `landEffects` is for where something arrives
 *
 * @beta
 */
export const runEffects: (context: EffectContext, effects: readonly EffectDef[] | undefined) => void = run

/**
 * Runs a list of effects where something arrived (`runEffects`), and tells everyone who sees it that it struck there
 * (`abilityImpact`, the `strike` a screen's spell styles draw): what a game's own missile, wave or ball does where it
 * hits. `impact`: the name the strike goes by, when not the ability's (`EffectFields.impact`)
 *
 * @beta
 */
export const landEffects: (context: EffectContext, effects: readonly EffectDef[] | undefined, impact?: string) => void = land

/**
 * Effects of a buff on its carrier (`onApply`, `onTick`), in the name of who put it there, while they live: from the
 * ability it came from, or from the buff itself for one put on otherwise
 */
export function buffEffects(world: World, carrier: Entity, instance: BuffInstance, effects: EffectDef[]): void {
	const source = world.get(instance.source)
	if (!source?.alive) return
	const def = world.registry.buff(instance.id)
	const ability =
		instance.ability && world.registry.abilities.has(instance.ability)
			? world.registry.ability(instance.ability)
			: ({ id: instance.id, name: def.name, target: 'unit' } as AbilityDef)
	const point = { x: carrier.pos.x, z: carrier.pos.z }
	land({ world, caster: source, ability, level: instance.level, target: carrier, point, stacks: instance.stacks ?? 0 }, effects)
}

/**
 * What a buff that ran out leaves behind: its `onEnd`, in the name of who put it there
 *
 * @beta
 */
export function buffEnded(world: World, carrier: Entity, instance: BuffInstance): void {
	const def = world.registry.buff(instance.id)
	const source = world.get(instance.source)
	if (!def.onEnd || !source?.alive || !instance.ability || !world.registry.abilities.has(instance.ability)) return
	const ability = world.registry.ability(instance.ability)
	const point = { x: carrier.pos.x, z: carrier.pos.z }
	land({ world, caster: source, ability, level: instance.level, target: carrier, point, stacks: instance.stacks ?? 0 }, def.onEnd)
}

/** Where a spell lands, to those who see the caster or the spot */
export const toldStrike = replicateEvent(abilityImpact, 'strike', ({ caster, ability, level, target, point, radius, impact, from, effect }, view) => {
	if (!view.knows(caster) && !view.sees(point.x, point.z)) return undefined
	const index = effect && effectIndex(ability, effect)
	return {
		type: 'strike',
		id: view.knows(caster) ? caster.id : undefined,
		ability: ability.id,
		level,
		x: point.x,
		z: point.z,
		target: target && view.knows(target) ? target.id : undefined,
		radius: radius || undefined,
		impact,
		...(from && { from: { x: from.x, z: from.z } }),
		...(index !== undefined && { effect: index })
	}
})
