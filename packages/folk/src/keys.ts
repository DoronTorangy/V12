/** The keys of what the races' units can do: the same three under the same fingers for everybody, the great one of a hero always on R */
import type { AbilityDef } from '@v12-engine/engine'
import { FIGHTERS } from './roster'

const HERO = ['Q', 'W', 'R']
const UNIT = ['Q', 'W', 'E']

/** Abilities with a key each, by the place they have in the list of whoever has them; what one does not press has none */
export function keyed(abilities: AbilityDef[]): AbilityDef[] {
	const pressed = new Set(abilities.filter(({ target }) => target !== 'passive').map(({ id }) => id))
	const keys = new Map<string, string>()
	for (const { role, abilities: own = [] } of Object.values(FIGHTERS)) {
		const theirs = role === 'hero' ? own : own.filter((id) => pressed.has(id))
		theirs.forEach((id, i) => keys.set(id, (role === 'hero' ? HERO : UNIT)[i]))
	}
	return abilities.map((ability) => (pressed.has(ability.id) && keys.has(ability.id) ? { hotkey: keys.get(ability.id), ...ability } : ability))
}
