/**
 * The abilities examples on the rules' side: a family of the engine's abilities each (`./family.ts`), every one cast
 * from a button of the card by the command of `./kit.ts`. Their packs, abilities, buffs and units are registered here
 */
import type { Game } from '@v12-engine/engine'
import type { ExampleCategory } from '../define'
import { areas } from './areas'
import { buffsFamily } from './buffs'
import { changing } from './changing'
import { control } from './control'
import { damage } from './damage'
import { type Family, registerFamily } from './family'
import { abilityPacks, kitRules } from './kit'
import { missiles } from './missiles'
import { moves } from './moves'
import { recasts } from './recasts'
import { resources } from './resources'
import { summons } from './summons'
import { triggers } from './triggers'
import { vision } from './vision'

/** The families, in the list's order */
export const families: Family[] = [damage, missiles, areas, control, buffsFamily, moves, summons, triggers, recasts, resources, vision, changing]

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		abilityPacks(game)
		kitRules(game)
		for (const family of families) registerFamily(game, family)
	},
	examples: families.map((family) => family.example)
}
