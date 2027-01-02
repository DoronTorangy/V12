/** The plain blows of the top's five, and the looks of what they set down (`<hero>:blow…`: beside the hero's other effects) */
import type { UnitLook } from '@v12-engine/client'
import type { Blow } from './blows'

const all = (hero: string, more: Partial<Blow> = {}): Blow => ({
	swings: [`${hero}:blow`, `${hero}:blow-back`],
	swingsHard: `${hero}:blow-hard`,
	hits: `${hero}:blow-hits`,
	hitsHard: `${hero}:blow-hits-hard`,
	...more
})
export const topBlows: Record<string, Blow> = {
	tidesworn: all('tidesworn'),
	// (the less health he has the wider: as the rules have it)
	aldrec: all('aldrec', { grows: ({ state }) => 1 + 0.45 * (1 - Math.min(1, state.health / Math.max(1, state.maxHealth ?? state.health))) }),
	// (with the very point of it)
	reefpiker: all('reefpiker', { when: (_source, target) => !!target.state.buffs?.includes('rc.pricked') }),
	// (too heavy to be seen only as it lands: what it leaves on its way begins with the swing)
	glazewarden: all('glazewarden', { swings: [], trails: ['glazewarden:trail-1', 'glazewarden:trail-2', 'glazewarden:trail-3'] }),
	// (the third goes through armor: what counted to it is gone by then)
	veildancer: all('veildancer', { when: ({ state }) => !state.buffs?.includes('rc.curtain') })
}

/** What the five set down */
const SET_DOWN: Record<string, Partial<UnitLook>> = {
	'rc.coral': {
		height: 1.3,
		blood: false,
		shapes: [],
		damaged: [{ below: 2, fx: 'reefpiker:coral' }],
		death: { none: true, fx: 'reefpiker:coral-falls' }
	},
	'rc.anchor': {
		height: 2.4,
		blood: false,
		shapes: [],
		model: { src: 'folk/fx_anchor.glb', scale: 1.25 },
		damaged: [{ below: 2, fx: 'tidesworn:stuck' }],
		death: { none: true, fx: 'tidesworn:comes-loose' }
	}
}

/** Each look as this mode has it, by the unit's id: itself where there is nothing to say of it */
export function topLook(id: string, look: UnitLook): UnitLook {
	if (SET_DOWN[id]) return { ...look, ...SET_DOWN[id] }
	// (what their blows leave is played by `happens.ts`, which knows the way they came)
	return topBlows[id] ? { ...look, attacks: (look.attacks ?? [{}]).map((attack) => ({ ...attack, impact: false as const })) } : look
}
