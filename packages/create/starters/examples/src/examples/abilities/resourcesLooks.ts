/** How the resources example looks, and its card: a button for each, and the pools read out */
import { readout } from '../../shell/look'
import { character, hold, person } from '../common/looks'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'
import { resources } from './resources'

export const resourcesLooks: FamilyLooks = {
	units: {
		abilitiesStriker: {
			height: 1.8,
			model: character('rogue', 0.72, { hold: [hold('crossbow_1handed')], animations: { attack: 'Ranged_1H_Shoot' } }),
			shot: { color: [0.9, 0.85, 0.7], size: 0.18 },
			shapes: person(1.8)
		}
	},
	abilities: {
		abilitiesFivePoint: look([1, 0.9, 0.3], 'burst'),
		abilitiesBloodlust: look([0.9, 0.15, 0.1], 'burst'),
		abilitiesFlameBurst: look([1, 0.45, 0.1], 'smash'),
		abilitiesBloodRite: look([0.7, 0.05, 0.1], 'burst'),
		abilitiesRiftwalk: look([0.7, 0.4, 1], 'burst'),
		abilitiesManaBurn: look([0.3, 0.4, 1], 'tether'),
		abilitiesDangerZone: look([1, 0.5, 0.1], undefined, { aura: 'glow', options: { shape: 'rise' } }),
		abilitiesOverheat: look([1, 0.2, 0.05], undefined, { aura: 'glow', options: { shape: 'column', streaks: true } }),
		abilitiesRiftwalkStacks: look([0.7, 0.4, 1], undefined, { counter: { max: 4 } }),
		abilitiesBloodTithe: look([0.8, 0.05, 0.1], undefined, { aura: 'glow', options: { shape: 'fall', solid: true } })
	},
	examples: {
		'abilities-resources': {
			ready: (client) => readyOn(client, 'abilitiesStriker', { minX: 18, minZ: 14, maxX: 30, maxZ: 27 }),
			controls: [
				...resources.abilities.map((ability) => castButton(ability, ability.id === 'abilitiesManaBurn' ? { at: 'enemy1' } : {})),
				resetButton('abilities-resources'),
				readout('Health · mana', (client) => {
					const striker = client.session.snapshot().entities.find((each) => each.type === 'abilitiesStriker')
					return striker ? `${Math.round(striker.health)} · ${Math.round(striker.mana ?? 0)}` : '—'
				})
			]
		}
	}
}
