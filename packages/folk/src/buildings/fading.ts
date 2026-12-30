/** Mothveil's Blind Lantern: what of theirs stands round it, enemies see only from close by, or while it fights */
import { type AbilityDef, type BuffDef, applyBuff, type SystemDef, type UnitTypeDef } from '@v12-engine/engine'
import { BASE_RULE } from './rule'

const { reach, seen } = BASE_RULE.blindlantern

export const defs: Record<string, Partial<UnitTypeDef>> = {
	blindlantern: { abilities: ['veillight'] }
}

export const abilities: AbilityDef[] = [
	{
		id: 'veillight',
		name: 'Veil Light',
		description: `Its own buildings within ${reach} fade: enemies see them from within ${seen}, or while they fight`,
		target: 'passive',
		effects: []
	}
]

export const buffs: BuffDef[] = [
	{ id: 'faded', name: 'Faded', description: `Enemies see it only from within ${seen}`, duration: 1.2, stacking: 'refresh', camouflage: seen }
]

export const system: SystemDef = {
	name: 'folk.fading',
	phase: 'resolve',
	every: 15,
	over: (entity) => entity.def.id === 'blindlantern',
	each(world, lantern) {
		if (!lantern.alive || !lantern.operational) return
		for (const other of world.query({ near: lantern, radius: reach, owner: lantern.owner, kinds: ['building'] }))
			// (a light cannot hide itself)
			if (other.def.id !== lantern.def.id) applyBuff(world, other, 'faded')
	}
}
