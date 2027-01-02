/** The plain blows of the jungle's five, and the looks of what they set down (`<hero>:blow…`: beside the hero's other effects) */
import type { UnitLook } from '@v12-engine/client'
import type { Blow } from './blows'

const all = (hero: string, more: Partial<Blow> = {}): Blow => ({
	swings: [`${hero}:blow`, `${hero}:blow-back`],
	swingsHard: `${hero}:blow-hard`,
	hits: `${hero}:blow-hits`,
	hitsHard: `${hero}:blow-hits-hard`,
	...more
})
export const jungleBlows: Record<string, Blow> = {
	herdfather: all('herdfather'),
	cinderhart: all('cinderhart'),
	silkreaver: all('silkreaver'),
	thornmantle: all('thornmantle'),
	motherrend: all('motherrend')
}

/** Each look as this mode has it, by the unit's id: itself where there is nothing to say of it. What their blows leave is played by `happens.ts` */
export const jungleLook = (id: string, look: UnitLook): UnitLook =>
	jungleBlows[id] ? { ...look, attacks: (look.attacks ?? [{}]).map((attack) => ({ ...attack, impact: false as const })) } : look
