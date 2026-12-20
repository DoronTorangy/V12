/**
 * An effect of an ability as a save keeps it (`EffectRef`): where it is in the definition of the ability, found again
 * as a save is loaded, or a copy of one made up on the spot. What saves of missiles, zones and dashes are made with
 */
import type { EffectDef } from './defs'
import { plain } from './plain'
import type { Registry } from './registry'

/** An effect of an ability: where it is in the definition of the ability, or a copy for one made up on the spot */
export type EffectRef = { path: (string | number)[] } | { value: unknown }

/** Where an effect is in the definition of an ability, found by identity; a copy of it when it is not in there */
export function effectRef(registry: Registry, ability: string, effect: EffectDef | EffectDef[]): EffectRef {
	const path = registry.abilities.has(ability) ? find(registry.ability(ability), effect, []) : undefined
	return path ? { path } : { value: plain(effect, `effect of ${ability}`, 'Save', 'keep ids and plain objects in game state') }
}

function find(within: unknown, wanted: unknown, path: (string | number)[]): (string | number)[] | undefined {
	if (within === wanted) return path
	if (typeof within !== 'object' || within === null) return undefined
	for (const [key, value] of Object.entries(within)) {
		if (typeof value !== 'object' || value === null) continue
		const found = find(value, wanted, [...path, Array.isArray(within) ? Number(key) : key])
		if (found) return found
	}
	return undefined
}

/** The effect a save kept (`effectRef`): found in the ability again, or the copy */
export function resolveEffect(registry: Registry, ability: string, ref: EffectRef): never {
	if ('value' in ref) return structuredClone(ref.value) as never
	let at: unknown = registry.ability(ability)
	for (const key of ref.path) at = (at as Record<string | number, unknown>)?.[key]
	if (at === undefined) throw new Error(`Save: an effect of "${ability}" is not where it was. Was the ability changed since?`)
	return at as never
}
