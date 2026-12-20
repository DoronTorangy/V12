/** How the recasts example looks, and its card: a button for each, and one to let go of the drawn bow */
import { character, hold, person } from '../common/looks'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, releaseButton, resetButton } from './lookKit'
import { recasts } from './recasts'

export const recastsLooks: FamilyLooks = {
	units: {
		abilitiesRanger: {
			height: 1.7,
			model: character('ranger', 0.7, { hold: [hold('bow')], animations: { attack: 'Ranged_2H_Shoot' } }),
			shot: { color: [0.85, 0.75, 0.55], size: 0.2 },
			shapes: person(1.7)
		}
	},
	abilities: {
		abilitiesSpiritRush: look([0.9, 0.45, 1], 'burst'),
		abilitiesSonicWave: look([1, 0.75, 0.3], 'missile', { options: { shape: 'hawk' } }),
		abilitiesRoll: look([0.8, 0.8, 0.8]),
		abilitiesPointBlank: look([1, 0.6, 0.2], 'burst'),
		abilitiesReady: look([0.5, 1, 0.6], 'sonar'),
		abilitiesPiercingArrow: look([0.4, 1, 0.5], 'missile', { options: { shape: 'arrow' } }),
		abilitiesDisintegrate: look([1, 0.3, 0.9], 'ring'),
		abilitiesWarSong: look([1, 0.9, 0.5], 'sonar'),
		abilitiesLifeDrain: look([0.7, 0.1, 0.3], 'tether'),
		abilitiesTrackingMark: look([1, 0.75, 0.3], undefined, { aura: 'glow', options: { shape: 'ring', at: 'head' } }),
		abilitiesFocus: look([1, 0.6, 0.2], undefined, { counter: { max: 4 } }),
		abilitiesDrawing: look([0.4, 1, 0.5], undefined, { aura: 'glow', options: { shape: 'about' } })
	},
	examples: {
		'abilities-recasts': {
			ready: (client) => readyOn(client, 'abilitiesRanger'),
			controls: [
				...recasts.abilities.flatMap((ability) =>
					ability.hold ? [castButton(ability, { label: `${ability.name}: hold` }), releaseButton()] : [castButton(ability)]
				),
				resetButton('abilities-recasts')
			]
		}
	}
}
