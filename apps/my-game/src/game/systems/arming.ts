import { type AbilityDef, defineComponent, defineEffect, type EffectType, type Entity, type GamePack, morph, type World } from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * Arming (`book-one.md` §5, `campaign.md` I.5): the Aldaren have no army in Book I, only farmers. A Kinsman arms as a
 * Warden in a few seconds (`arm`: the engine's `morph`, his hurt and his experience kept) and loses his work while he is
 * one; he puts the iron down again (`disarm`) and is what he was, a Kinsman or a Kinswoman. Tomas's Rally arms every
 * Kinsman in his sight at once (`heroes.ts`, through `arm`)
 */

/** What a Warden was before he armed, by type: what he goes back to */
export const armedFrom = defineComponent<string>({ id: 'warden.armedFrom' })

/** Who arms: the Kinsmen and Kinswomen */
const ARMS = new Set<string>([UNIT.kinsman, UNIT.kinswoman])

/** Arms a Kinsman or a Kinswoman as a Warden, at once: false for anyone else */
export function arm(world: World, entity: Entity): boolean {
	if (!entity.alive || !ARMS.has(entity.def.id)) return false
	const was = entity.def.id
	morph(world, entity, UNIT.warden)
	entity.set(armedFrom, was)
	return true
}

/** Puts a Warden's iron down: he is what he was before he armed (a Kinsman when nothing says) */
export function disarm(world: World, entity: Entity): boolean {
	if (!entity.alive || entity.def.id !== UNIT.warden) return false
	const to = entity.get(armedFrom) ?? UNIT.kinsman
	entity.remove(armedFrom)
	morph(world, entity, to)
	return true
}

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.arm': object
		'warden.disarm': object
	}
}

export const armingAbilities: AbilityDef[] = [
	{
		id: 'arm',
		name: 'Arm',
		description: 'Takes up the iron: a Warden in a moment, who does no work while armed',
		hotkey: 'A',
		target: 'none',
		castTime: 2.5,
		cooldown: 2,
		effects: [{ type: 'warden.arm' }]
	},
	{
		id: 'disarm',
		name: 'Put the iron down',
		description: 'A farmer again, back to work',
		hotkey: 'D',
		target: 'none',
		castTime: 2,
		cooldown: 2,
		effects: [{ type: 'warden.disarm' }]
	}
]

export const armingEffects: EffectType[] = [
	defineEffect({ type: 'warden.arm', run: ({ world, caster }) => void arm(world, caster) }),
	defineEffect({ type: 'warden.disarm', run: ({ world, caster }) => void disarm(world, caster) })
]

/** Arming, as a pack of the rules */
export function withArming(): GamePack {
	return { id: 'warden.arming', components: [armedFrom] }
}
