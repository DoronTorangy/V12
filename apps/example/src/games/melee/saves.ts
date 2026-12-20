import type { SaveRules, UnitTypeDef, WorldSave } from '@v12-engine/engine'
import { galeHunter, gravelord, oathbreaker, rimeWitch, stormcaller } from './heroes'

/*
 * How melee's saves outlive its patches (`Rules.saves`): the version of what it keeps in a save, and the step
 * from each version to the next, for a save made before a patch that changed what a save holds. Declared, a save made
 * before a change of the rules loads all the same (without it, only a save of the very same rules does).
 */

/**
 * The heroes melee had before its eight (items-and-spells plan, phase 4), and who takes each one's place in a save of
 * then: what each learned, in its order, as the new one's abilities in theirs
 */
const HEROES_BEFORE: Record<string, { now: UnitTypeDef; learned: string[] }> = {
	paladin: { now: oathbreaker, learned: ['holyLight', 'stomp', 'devotionAura', 'blessedSprint', 'avatar'] },
	archmage: { now: stormcaller, learned: ['flameStrike', 'frostBolt', 'clarityAura', 'cataclysm'] },
	testiro: { now: galeHunter, learned: ['tornado', 'groundSmash', 'lasso'] },
	deathKnight: { now: gravelord, learned: ['deathCoil', 'unholyAura', 'darkCharge', 'animateDead'] },
	lich: { now: rimeWitch, learned: ['frostNova', 'frostArmor', 'darkAura', 'deathAndDecay'] }
}

type SavedAbility = { id: string; level: number; cooldown: number; autocast: boolean }

/**
 * Version 1 to 2: a hero of before is the one that took its place (`HEROES_BEFORE`), with the points it had put into
 * its abilities in the new one's, in their order, its two hero spells, and its innate at the first level; the cooldowns
 * start over. What else it had of the old kit (a buff, a summon) goes as the ability it came of is not there
 */
function heroesOfNow(save: WorldSave): void {
	for (const entity of save.entities as { type: string; abilities?: SavedAbility[] }[]) {
		const before = HEROES_BEFORE[entity.type]
		if (!before) continue
		const { hero } = before.now
		const had = new Map((entity.abilities ?? []).map((ability) => [ability.id, ability.level]))
		const level = (index: number) => had.get(before.learned[index]) ?? 0
		entity.type = before.now.id
		entity.abilities = [
			...hero!.learns.map((id, i) => ({ id, level: level(i), cooldown: 0, autocast: false })),
			...(hero!.spells ?? []).map((id) => ({ id, level: 1, cooldown: 0, autocast: false })),
			...(hero!.innate ? [{ id: hero!.innate, level: 1, cooldown: 0, autocast: false }] : [])
		]
	}
}

export const meleeSaves: SaveRules = {
	version: 2,
	migrate: { 1: heroesOfNow }
}
