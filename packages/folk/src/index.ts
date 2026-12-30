/**
 * The five races as the rules know them: who they are (`roster.ts`), what makes each race itself (`races.ts`), what its heroes
 * alone can do (`heroes.ts`), what they build and find out (`buildings/`). A game takes them with `folkRules`; how they look is `folk/view`
 */
import { abilityChangesPack, capturePack, groundObjectsPack, heroesPack, movesPack, type UnitTypeDef, visionPack } from '@v12-engine/engine'
import { brains, folkAi } from './ai/index'
import {
	buildingAbilities,
	buildingBuffs,
	buildingComponents,
	buildingEffects,
	buildingHooks,
	buildings,
	buildingSystems,
	startingBase,
	trained,
	upgrades
} from './buildings/index'
import { campHooks, campWorth } from './camps'
import { deadBuffs, deadPack, leavesBody } from './dead/unburied'
import { dreadAbilities, dreadBuffs, dreadEffects, dreadHeroAbilities, dreadHooks } from './dreadmarrow'
import { effectTypes, heroAbilities as othersHeroAbilities, heroBuffs, heroHooks, setDown } from './heroes'
import { keyed } from './keys'
import { growing } from './levels'
import { abilities as othersAbilities, buffs, hooks, system } from './races'
import { playerStatesPack } from './playerStates'
import { type Race, RACES, townsfolk, units } from './roster'

export * from './roster'
export * from './buildings/index'
export { brainIdOf, difficulties } from './ai/index'
export { UNSEEN } from './heroes'
export { heroesComeWhole, season } from './levels'
export { RULE } from './races'
export { DREAD } from './dreadmarrow'
export { type FolkState, setState, stateOf } from './playerStates'
export {
	bodiesLie,
	bodiesNear,
	DEAD,
	type Field,
	gripOf,
	isUnburied,
	onDeadGround,
	raise,
	raiseField,
	raiseNear,
	type Raising,
	setGrip,
	takeBody,
	unburied,
	unburiedRose,
	withers
} from './dead/unburied'

/** What the units can do, of every race, and what the heroes can */
export const abilities = [...othersAbilities, ...dreadAbilities]
export const heroAbilities = [...othersHeroAbilities, ...dreadHeroAbilities]

/** One of the folk as every game has them: what it is worth to who fells it, and the body it leaves */
const mortal = (unit: UnitTypeDef): UnitTypeDef => ({ ...campWorth(unit), corpse: leavesBody })

/** What a game's rules need of theirs, to be laid beside its own */
export const folkRules = {
	// (vision: who sees the unseen finds the Mothveil. The rest is for the heroes: rushes and throws, walls and kegs, whose somebody is; the markstones; that heroes grow, fall and come back; that the dead get up; and what a mission says has become of a player's people)
	packs: () => [visionPack(), movesPack(), groundObjectsPack(), abilityChangesPack(), capturePack(), heroesPack(), deadPack(), playerStatesPack()],
	races: Object.entries(RACES).map(([id, { name, strength, constraint }]) => ({
		id,
		name,
		description: `${strength}. ${constraint}.`,
		startingBase: startingBase(id as Race)
	})),
	/** What their units cost */
	resources: [
		{ id: 'gold', name: 'Gold', start: 600 },
		{ id: 'lumber', name: 'Lumber', start: 200 }
	],
	effects: [...effectTypes, ...dreadEffects, ...buildingEffects],
	abilities: [...keyed([...abilities, ...heroAbilities]), ...buildingAbilities],
	buffs: [...buffs, ...heroBuffs, ...deadBuffs, ...dreadBuffs, ...buildingBuffs],
	hooks: [...hooks, ...heroHooks, ...dreadHooks, ...buildingHooks, ...campHooks],
	withoutHooks: ['bounty'],
	/** Who plays them when nobody does, and how hard */
	brains,
	ai: folkAi,
	systems: [system, ...buildingSystems],
	upgrades,
	components: buildingComponents,
	/** Every unit, hero, thing a hero sets down, building, and who lives there and does not fight */
	units: [
		...units.map((unit) => mortal(unit.tags?.includes('hero') ? growing(trained(unit)) : trained(unit))),
		...setDown,
		...buildings,
		...townsfolk
	]
}
