/**
 * How a race is played, as data: its openings, whom it wants in its army, what it finds out and in what order. One file a race
 * (`brinehold.ts` and the others) fills this in; what is done with it is the same for all (`steward.ts`, `general.ts`)
 */
import type { EntityState, UnitTypeDef } from '@v12-engine/engine'
import type { Brain } from '@v12-engine/engine/ai'
import type { Folk } from '../roster'

/** One way of beginning a game: what comes when. The rest of the game follows from what the enemy is seen to do */
export interface Opening {
	id: string
	/** How likely it is beside the race's others */
	weight: number
	/** Places that train the first soldiers, before the hall's second tier */
	troops: number
	/** Supply in use at which the second hall goes up, and the hall turns into its second and third tier */
	expandAt: number
	secondTierAt: number
	thirdTierAt: number
	/** Supply of soldiers its first attack goes out with: none goes before it has them */
	strikeWith: number
	/** A tower at home from the start */
	tower?: true
}

/** What is known of the enemy's army: the part of it that flies, casts, is large, shoots, breaks walls, each 0 to 1 */
export interface Seen {
	flying: number
	magic: number
	large: number
	shooting: number
	siege: number
	/** Anything at all */
	any: boolean
}

/** The army wanted: a share for each unit, whatever they come to together */
export type Mix = Partial<Record<Folk, number>>

export interface RacePlan {
	openings: Opening[]
	/** The army it wants against what it has seen: what the hall cannot train yet is left out by itself */
	mix(seen: Seen, ai: Brain): Mix
	/** What it finds out, in order: each as soon as it may */
	studies: string[]
	/** Its heroes in the order it calls them, with what each learns first: the other after it, turn about, and the great one as soon as it may */
	heroes: { type: Folk; first: string }[]
	/** How many go for the enemy's workers while the armies are elsewhere: none for a race too slow for it */
	raiders: number
	/** The share of its health at which one leaves the fight: slow ones are better left to it */
	leavesAt: number | false
}

/** What an army as counted by type is made of */
export function seenIn(ai: Brain): Seen {
	const count = { flying: 0, magic: 0, large: 0, shooting: 0, siege: 0 }
	let all = 0
	for (const [type, { most, last }] of Object.entries(ai.knowledge.enemy.typesSeen())) {
		const def: UnitTypeDef | undefined = ai.registry.units.has(type) ? ai.registry.unit(type) : undefined
		if (def?.kind !== 'unit' || !def.attacks?.length || def.harvester) continue
		// (what was not seen for long counts for less: they may have moved on to something else)
		const worth = most * Number(def.supply ?? 1) * (ai.knowledge.since(last) > 240 ? 0.4 : 1)
		all += worth
		const tags = def.tags ?? []
		if (def.flying) count.flying += worth
		if (tags.includes('caster') || def.attacks.some((attack) => attack.damageType === 'magic')) count.magic += worth
		if (tags.includes('large') || tags.includes('giant')) count.large += worth
		if (tags.includes('shooter')) count.shooting += worth
		if (tags.includes('siege')) count.siege += worth
	}
	const part = (of: number) => (all ? of / all : 0)
	return {
		flying: part(count.flying),
		magic: part(count.magic),
		large: part(count.large),
		shooting: part(count.shooting),
		siege: part(count.siege),
		any: all > 0
	}
}

/** Whether one got up again (`dead/unburied.ts`): it fights, but not for long */
export const isRisen = (one: EntityState): boolean => one.buffs?.includes('unburied') ?? false
