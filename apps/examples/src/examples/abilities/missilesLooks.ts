/** How the missiles example looks, and its card: a button for each missile (`./missiles.ts`) */
import { sharedLooks } from '../common/looks'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'
import { missiles } from './missiles'

/** A missile's look: the missile style, flying as `shape` (an arrow, a rock, a bird of light or a ball of fire) */
const flying = (color: [number, number, number], shape: 'arrow' | 'rock' | 'hawk' | 'ball', more = {}) =>
	look(color, 'missile', { options: { shape }, ...more })

export const missilesLooks: FamilyLooks = {
	units: {
		abilitiesArcher: sharedLooks.mage,
		abilitiesStrafer: sharedLooks.footman
	},
	abilities: {
		abilitiesStormBolt: flying([0.6, 0.8, 1], 'rock'),
		abilitiesShockwave: flying([1, 0.75, 0.35], 'hawk'),
		abilitiesLightBinding: flying([1, 0.95, 0.6], 'hawk'),
		abilitiesRocket: flying([1, 0.45, 0.15], 'ball'),
		abilitiesGrenade: flying([0.7, 0.6, 0.5], 'rock'),
		abilitiesChainLightning: flying([0.55, 0.75, 1], 'hawk', { link: 'chain' }),
		abilitiesVolley: flying([0.85, 0.75, 0.55], 'arrow'),
		abilitiesOrb: flying([0.9, 0.45, 1], 'ball'),
		abilitiesFoxFire: flying([0.4, 0.7, 1], 'hawk'),
		// the halves a colour of their own (`look: 'halves'` on the split's missile)
		abilitiesFission: flying([0.6, 0.35, 1], 'ball', { effects: { halves: { color: [1, 0.6, 0.15] } } }),
		abilitiesHook: flying([0.75, 0.75, 0.8], 'rock'),
		abilitiesBoltStun: look([1, 1, 0.6], undefined, { aura: 'glow', options: { shape: 'ring', at: 'head' } }),
		abilitiesBound: look([1, 0.95, 0.6], undefined, { aura: 'glow', options: { shape: 'column' } })
	},
	examples: {
		'abilities-missiles': {
			ready: (client) => readyOn(client, 'abilitiesArcher', { minX: 16, minZ: 13, maxX: 32, maxZ: 30 }),
			controls: [...missiles.abilities.map((ability) => castButton(ability)), resetButton('abilities-missiles')]
		}
	}
}
