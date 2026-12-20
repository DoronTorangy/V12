/** How the areas example looks, and its card: a button for each shape (`./areas.ts`) */
import { sharedLooks } from '../common/looks'
import { areas } from './areas'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'

export const areasLooks: FamilyLooks = {
	units: { abilitiesShaper: sharedLooks.mage },
	abilities: {
		abilitiesBreath: look([1, 0.45, 0.1], 'burst'),
		abilitiesDecimate: look([0.85, 0.15, 0.1], 'slam'),
		abilitiesCross: look([0.3, 0.8, 0.75], 'smash'),
		abilitiesCrescent: look([0.75, 0.85, 1], 'slam'),
		// the fall a mark, then the zone burning for its life
		abilitiesFlameStrike: look([1, 0.5, 0.1], 'mark', { options: { column: true, burst: 30 } }),
		abilitiesFireWall: look([1, 0.35, 0.05], 'ring'),
		abilitiesEventHorizon: look([0.6, 0.3, 1], 'ring'),
		abilitiesMeteor: look([1, 0.55, 0.2], 'mark', { options: { lasts: 1.2, falls: 18, fill: true, burst: 40, sparks: 20 } }),
		abilitiesHailstorm: look([0.7, 0.9, 1], 'barrage'),
		abilitiesDeathRay: look([1, 0.3, 0.3], 'missile', { options: { shape: 'hawk' } }),
		abilitiesFlamespitter: look([1, 0.5, 0.1], 'ring'),
		abilitiesHorizonStun: look([0.6, 0.3, 1], undefined, { aura: 'glow', options: { shape: 'ring', at: 'head' } })
	},
	examples: {
		'abilities-areas': {
			ready: (client) => readyOn(client, 'abilitiesShaper'),
			controls: [...areas.abilities.map((ability) => castButton(ability)), resetButton('abilities-areas')]
		}
	}
}
