/**
 * Which effect of an ability something is, for the screen (E2E-PLAN AB19): a missile, a strike, a zone, a rush, by
 * its place in the ability (`effectIndex`, `effectAt`), for the look of that effect (`AbilityLook.effects`)
 */
import { type AbilityDef, type EffectDef, loweredListOf, writtenEffect } from '#engine/defs'

/** An ability's effects as written, first to last and each before those it holds (depth first), and each list's owner */
interface Walked {
	effects: EffectDef[]
	index: Map<EffectDef, number>
	owners: Map<readonly EffectDef[], EffectDef>
}

const walked = new WeakMap<AbilityDef, Walked>()

/** Whether a value is a list of effects: objects with a `type` */
const isEffects = (value: unknown): value is EffectDef[] =>
	Array.isArray(value) &&
	value.length > 0 &&
	value.every((each) => typeof each === 'object' && each !== null && typeof (each as EffectDef).type === 'string')

function walk(ability: AbilityDef): Walked {
	let found = walked.get(ability)
	if (found) return found
	found = { effects: [], index: new Map(), owners: new Map() }
	const into = (list: readonly EffectDef[], owner: EffectDef | undefined) => {
		if (owner) found!.owners.set(list, owner)
		for (const effect of list) {
			if (!found!.index.has(effect)) {
				found!.index.set(effect, found!.effects.length)
				found!.effects.push(effect)
			}
			// every list it holds, whatever its field: `effects`, `onEnd`, `onWall`, `split`, `otherwise`, a pack's own
			for (const value of Object.values(effect)) if (isEffects(value)) into(value, effect)
		}
	}
	into(ability.effects ?? [], undefined)
	walked.set(ability, found)
	return found
}

/**
 * Where an effect is in its ability, as the screen is told it (`MissileState.effect`, the strike's `effect`,
 * `AreaState.effect`): its place counting every effect of the ability first to last, each before those it holds (the
 * first of `effects` is 0, the first it holds 1…). One a chain made (`EffectCommon.when`) counts as the one written.
 * Undefined for one that is not in the ability (made up in code)
 *
 * @beta
 */
export function effectIndex(ability: AbilityDef, effect: EffectDef): number | undefined {
	return walk(ability).index.get(writtenEffect(effect))
}

/**
 * The effect at a place in its ability (`effectIndex`): what a screen reads its type and its `look` from
 *
 * @beta
 */
export function effectAt(ability: AbilityDef, index: number): EffectDef | undefined {
	return walk(ability).effects[index]
}

/**
 * The effect a list of effects is of in its ability (a missile's `effects`, a zone's `onEnd`, a delay's `effects`):
 * what a strike of that list is told as. Undefined for the ability's own list, or one not in it
 *
 * @beta
 */
export function effectOfList(ability: AbilityDef, list: readonly EffectDef[] | undefined): EffectDef | undefined {
	if (!list) return undefined
	return loweredListOf(list) ?? walk(ability).owners.get(list)
}
