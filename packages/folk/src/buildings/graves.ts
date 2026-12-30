/** The Dreadmarrow's Grave Furnace: burns the dead to keep the dead warm. Round it nobody rots (`dead/unburied.ts` asks where they stand), and its own mend */
import type { AbilityDef, BuffDef, UnitTypeDef } from '@v12-engine/engine'
import { DEAD } from '../dead/rule'

export const defs: Record<string, Partial<UnitTypeDef>> = {
	gravefurnace: { abilities: ['gravewarmth'] }
}

export const abilities: AbilityDef[] = [
	{
		id: 'gravewarmth',
		name: 'Grave Warmth',
		description: `No Unburied within ${DEAD.ground.furnace} rots, and its own near mend for 5 a second`,
		target: 'passive',
		effects: [{ type: 'aura', buff: 'gravewarm', radius: DEAD.ground.furnace }]
	}
]

export const buffs: BuffDef[] = [{ id: 'gravewarm', name: 'Grave Warmth', onTick: { every: 1, effects: [{ type: 'heal', amount: 5 }] } }]
