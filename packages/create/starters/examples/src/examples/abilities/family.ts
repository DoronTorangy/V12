/**
 * A family of abilities, as an example shows it: the abilities, the buffs and units they use, and the example that
 * casts them. Each family's file gives one; `./index.ts` registers them all
 */
import type { AbilityDef, BuffDef, CommandDef, Game, UnitTypeDef } from '@v12-engine/engine'
import type { ExampleDef } from '../define'
import { starts } from './kit'

export interface Family {
	/** The example that shows them */
	example: ExampleDef
	/** The abilities, in the order the card's buttons cast them */
	abilities: AbilityDef[]
	/** Abilities used but not cast from a button: what a trap or a barrel sets off, a passive of another's */
	more?: AbilityDef[]
	buffs?: BuffDef[]
	units: UnitTypeDef[]
	/** Commands of its own its card sends */
	commands?: CommandDef<any>[]
}

/** Registers a family's definitions on the game, and its start for the reset command */
export function registerFamily(game: Game<any>, family: Family): void {
	for (const unit of family.units) game.unit(unit)
	for (const ability of [...family.abilities, ...(family.more ?? [])]) game.ability(ability)
	for (const buff of family.buffs ?? []) game.buff(buff)
	for (const command of family.commands ?? []) game.command(command)
	if (family.example.start) starts[family.example.id] = family.example.start as (world: Parameters<(typeof starts)[string]>[0]) => void
}
