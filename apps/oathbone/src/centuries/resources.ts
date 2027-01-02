/**
 * What the heroes pay their abilities with. Most have mana; who has not is given it by nothing, and an item's mana is worth nothing to them (`trades.ts`).
 * The bar, the plates and the gallery all ask here what a hero has (`resourceOf`)
 */
import { type Entity, type PoolDef, poolOf, type UnitTypeDef } from '@v12-engine/engine'

export const ENERGY = 'energy'
/** So much at the most, whatever the level and the items, and so much back a second */
const energy: PoolDef = { name: 'Energy', color: '#e3c53a', max: 200, regen: 10 }
export const energyPool = { [ENERGY]: energy }

/** What fighting builds up: from so much on the next ability spends that and hurts more, and out of fights it is soon gone */
export const BUILT = { most: 100, spends: 50, harder: 1.25, blow: 10, hurt: { hero: 5, other: 2 }, decay: 8, idle: 5 } as const
export const builtPool = (id: string, name: string, color: string, buff: string): Record<string, PoolDef> => ({
	[id]: {
		name,
		color,
		max: BUILT.most,
		start: 0,
		decay: BUILT.decay,
		idle: BUILT.idle,
		thresholds: [{ at: BUILT.spends, buff, kept: true }]
	}
})

export type Scheme = 'mana' | 'energy' | 'built' | 'shells' | 'none'
export interface Resource {
	scheme: Scheme
	name: string
	color: string
	/** The pool it is, where it is one */
	pool?: string
	/** It in a few words */
	says: string
}

export const MANA_COLOR = '#3f8fd0'
const MANA: Resource = { scheme: 'mana', name: 'Mana', color: MANA_COLOR, says: 'Mana' }
const NONE: Resource = { scheme: 'none', name: 'No mana', color: '#6d6252', says: 'None: only cooldowns' }
const SHELLS: Resource = { scheme: 'shells', name: 'Shells', color: '#f2c65c', says: 'Shells, and no mana' }

const known = new WeakMap<UnitTypeDef, Resource>()
function found({ pools = {}, stats, hero }: UnitTypeDef): Resource {
	const [pool] = Object.keys(pools)
	if (pool) {
		const { name = pool, color = MANA.color } = pools[pool]
		return pool === ENERGY
			? { scheme: 'energy', name, color, pool, says: `Energy: ${energy.max}, and ${energy.regen} back a second` }
			: { scheme: 'built', name, color, pool, says: `${name}: fighting builds it up` }
	}
	if (stats.mana) return MANA
	return hero?.meter ? SHELLS : NONE
}
export function resourceOf(def: UnitTypeDef): Resource {
	let resource = known.get(def)
	if (!resource) known.set(def, (resource = found(def)))
	return resource
}

/** How much of it a hero has, 0 to 1. Nothing for who has none */
export function partLeft(hero: Entity): number | undefined {
	const { scheme, pool } = resourceOf(hero.def)
	if (pool) return poolOf(hero, pool) / hero.def.pools![pool].max
	return scheme === 'mana' && hero.maxMana > 0 ? hero.mana / hero.maxMana : undefined
}
