/**
 * The plain attacks of the support's five: the two who strike by hand leave what their weapon is made of along its real way through the air
 * (`trails`, measured from the clips), the other three let something of their own fly. Their effects are beside the hero's others
 */
import type { ModelDef, PointDef, UnitLook } from '@v12-engine/client'
import type { Blow } from './blows'
import { type Plain, shooting } from './bottomShots'

const all = (hero: string): Blow => ({
	swings: [],
	trails: [`${hero}:trail-1`, `${hero}:trail-2`, `${hero}:trail-3`],
	hits: `${hero}:blow-hits`,
	hitsHard: `${hero}:blow-hits-hard`
})
export const supportBlows: Record<string, Blow> = { palewing: all('palewing'), glazemother: all('glazemother') }

/** What the third blow is struck with where that is in the other hand: the rim of Oma's plate */
const OTHER: Record<string, PointDef | undefined> = { glazemother: { at: 'handslot.l', offset: [0, 0.3, 0] } }
const pointed = (model: ModelDef, id: string): ModelDef => (OTHER[id] ? { ...model, points: { ...model.points, other: OTHER[id] } } : model)

/** As the middle's: `<hero>:shot`, `-heavy`, `-hits`, `-hits-heavy` and `-leaves` */
const shot = (hero: string, usual: Plain['usual'] = {}, heavy: Plain['heavy'] = {}): Plain => ({
	usual: { arc: 0.03, ...usual, fx: `${hero}:shot`, impact: `${hero}:shot-hits` },
	heavy: { ...heavy, fx: `${hero}:shot-heavy`, impact: `${hero}:shot-hits-heavy` },
	launch: `${hero}:shot-leaves`
})
const PLAIN: Record<string, Plain> = {
	// (a drop of his light, that sinks as it goes)
	deepcaller: shot('deepcaller', { arc: 0.1 }, { arc: 0.16 }),
	// (a beat is not thrown: it goes straight through the air)
	drumcaller: shot('drumcaller', { arc: 0 }),
	liarmouth: shot('liarmouth', { arc: 0.06 }, { arc: 0 })
}

/** Each look as this mode has it, by the unit's id: itself where there is nothing to say of it */
export function supportLook(id: string, look: UnitLook): UnitLook {
	if (PLAIN[id]) return shooting(look, PLAIN[id])
	if (!supportBlows[id]) return look
	return {
		...look,
		...(look.model && { model: pointed(look.model, id) }),
		attacks: (look.attacks ?? [{}]).map((attack) => ({ ...attack, trail: false as const, impact: false as const }))
	}
}
