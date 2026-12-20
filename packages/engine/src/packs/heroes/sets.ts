import type { CallingDef } from '#engine/callings'
import { defaultCallings } from '#engine/callings'
import type { AbilityDef, BuffDef } from '#engine/defs'
import type { Rules } from '#engine/game'
import { HEROES, type HeroesPack } from '#engine/hero'
import { heroesPack } from './index'
import { defaultHeroSpellBuffs, defaultHeroSpells } from './spells'

/*
 * The heroes' defaults as sets a game chooses from (all of them, all but some, with some, changed, none), as the
 * items' set is chosen: the shape the engine's set chooser takes (`DefaultSet`, `useDefaults`), said here as plain data
 * so that this file names nothing of the chooser's
 */

/**
 * The hero spells as a set to choose from: the abilities (`defaultHeroSpells`), with the buffs they use beside them
 * (`defaultHeroSpellBuffs`). A new one each time it is asked
 *
 * @beta
 */
export function defaultHeroSpellSet(): { id: 'heroSpells'; name: string; kind: 'abilities'; defs: AbilityDef[]; uses: { buffs: BuffDef[] } } {
	return { id: 'heroSpells', name: 'Hero spells', kind: 'abilities', defs: defaultHeroSpells(), uses: { buffs: defaultHeroSpellBuffs() } }
}

/**
 * The callings as a set to choose from (`defaultCallings`): what is chosen is laid on the rules as the heroes pack's
 * (`heroesPack({ callings })`), in place of whatever was laid before; a heroes pack is put in where the game has none.
 * A new one each time it is asked
 *
 * @beta
 */
export function defaultCallingSet(): { id: 'callings'; name: string; kind: 'callings'; defs: CallingDef[]; lay(rules: Rules, defs: readonly CallingDef[]): Rules } {
	return {
		id: 'callings',
		name: 'Callings',
		kind: 'callings',
		defs: defaultCallings(),
		lay(rules, defs) {
			const callings = [...defs]
			const packs = rules.packs ?? []
			const had = packs.some((pack) => pack.id === HEROES)
			return {
				...rules,
				packs: had
					? packs.map((pack) => (pack.id === HEROES ? heroesPack({ ...(pack as HeroesPack).options, callings }) : pack))
					: [...packs, heroesPack({ callings })]
			}
		}
	}
}
