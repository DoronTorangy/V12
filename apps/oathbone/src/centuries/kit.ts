/** What the heroes' abilities are written with: an ability by how it is aimed, and who is near */
import { type AbilityDef, applyBuff, type Entity, edgeDistance, heroState, type World } from '@v12-engine/engine'

type Written = Partial<AbilityDef> & Pick<AbilityDef, 'id' | 'name' | 'description' | 'effects'>

/** Basics have four ranks: what an ability does at each */
export type Ranks = [number, number, number, number]
/** The ultimate has three, learnt at levels 5, 10 and 15 */
export type GreatRanks = [number, number, number]

const basic = { maxLevel: 4, levelStep: 2 } satisfies Partial<AbilityDef>

/** One flown or struck along the aim */
export const along = (def: Written): AbilityDef => ({ target: 'direction', castTime: 0.25, ...basic, ...def })
/** One at a spot of the ground */
export const spot = (def: Written): AbilityDef => ({ target: 'point', castTime: 0.25, ...basic, ...def })
/** One around whoever casts it, or on them */
export const self = (def: Written): AbilityDef => ({ target: 'none', castTime: 0.25, ...basic, ...def })
/** One at an enemy that is picked */
export const foe = (def: Written): AbilityDef => ({
	target: 'unit',
	targets: { enemies: true, kinds: ['unit'] },
	castTime: 0.25,
	...basic,
	...def
})
/** What a hero is always */
export const innate = (def: Written): AbilityDef => ({ target: 'passive', maxLevel: 1, ...def })
/** What a hero is known by */
export const great = (def: AbilityDef): AbilityDef => ({
	...def,
	manaCost: def.manaCost ?? 100,
	cooldown: def.cooldown ?? [90, 75, 60],
	ultimate: true,
	requiresLevel: 5,
	levelStep: 5,
	maxLevel: 3
})

/** Heroes alive within reach of a place, of one side or the other as `of` is to them */
export function heroesNear(world: World, of: Entity, reach: number, whose: 'allies' | 'enemies'): Entity[] {
	return world.spatial
		.query(of.pos.x, of.pos.z, reach, [])
		.filter(
			(one) =>
				one !== of &&
				one.alive &&
				one.has(heroState) &&
				(whose === 'allies' ? world.areAllies(of.owner, one.owner) : world.areEnemies(of.owner, one.owner)) &&
				edgeDistance(of, one) <= reach
		)
}

/** Puts a buff that piles up on a hero so many deep, whatever it had of it */
export function pile(world: World, hero: Entity, buff: string, count: number): void {
	const instance = applyBuff(world, hero, buff, undefined, hero)
	if (instance) instance.stacks = Math.min(count, world.registry.buff(buff).maxStacks ?? count)
}
