/**
 * The look of one effect of an ability (`AbilityLook.effects`), with no Babylon behind it: the client's `effectLook`
 * (`client/spells/index.ts`, which imports every style). The entry found by the effect's `look` name, its place in
 * the ability, or its type, over the ability's look; the ability's look where there is none. Held to the client's by
 * a test
 */
import { effectAt, type Registry } from '@v12-engine/engine'
import type { AbilityLook } from '#client/client/looks'

const merged = new WeakMap<AbilityLook, Map<string, AbilityLook>>()

export function effectLookOf(look: AbilityLook, registry: Registry | undefined, ability: string, effect: number | undefined): AbilityLook {
	const entries = look.effects
	if (!entries || effect === undefined || !registry?.abilities.has(ability)) return look
	const def = effectAt(registry.ability(ability), effect)
	const key = [def?.look, String(effect), def?.type].find((each) => each !== undefined && Object.hasOwn(entries, each))
	if (key === undefined) return look
	let made = merged.get(look)
	if (!made) merged.set(look, (made = new Map()))
	let one = made.get(key)
	if (!one) made.set(key, (one = { ...look, ...entries[key], effects: undefined }))
	return one
}
