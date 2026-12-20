/** How the damage and heal example looks, and its card: a button for each ability (`./damage.ts`) */
import { readout } from '../../shell/look'
import { sharedLooks } from '../common/looks'
import { damage } from './damage'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'

export const damageLooks: FamilyLooks = {
	units: {
		abilitiesHealer: sharedLooks.mage,
		abilitiesTarget: sharedLooks.footman,
		abilitiesWounded: sharedLooks.footman
	},
	abilities: {
		abilitiesFireBolt: look([1, 0.45, 0.1], 'burst'),
		abilitiesShockBlast: look([0.55, 0.75, 1], 'smash'),
		abilitiesExecute: look([0.85, 0.1, 0.1], 'burst'),
		abilitiesHolyLight: look([1, 0.9, 0.45], 'burst'),
		abilitiesDrain: look([0.6, 0.1, 0.5], 'tether'),
		abilitiesMend: look([0.45, 1, 0.55], 'sonar'),
		abilitiesDecay: look([0.4, 0.75, 0.2], 'mark'),
		abilitiesLuckyStrike: look([1, 0.8, 0.2], 'burst')
	},
	examples: {
		'abilities-damage': {
			ready: (client) => readyOn(client, 'abilitiesHealer'),
			controls: [
				...damage.abilities.map((ability) => castButton(ability)),
				resetButton('abilities-damage'),
				readout('Wounded ally', (client) => {
					const ally = client.session.snapshot().entities.find((each) => each.type === 'abilitiesWounded')
					return ally ? `${Math.round(ally.health)} health` : '—'
				})
			]
		}
	}
}
