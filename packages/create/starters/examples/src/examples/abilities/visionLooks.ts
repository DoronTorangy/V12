/** How the vision example looks, and its card: a button for each, and what the player sees of the enemies */
import { readout } from '../../shell/look'
import { character, hold, person, sharedLooks } from '../common/looks'
import { ENEMY } from '../common/units'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'
import { walkAgain } from './control'
import { vision } from './vision'

/** Where each is aimed, where the nearest enemy is not it */
const aims: Record<string, { at?: string; point?: { x: number; z: number } }> = {
	abilitiesFarSight: { point: { x: 26, z: 37 } },
	abilitiesMark: { at: 'sentry' }
}

export const visionLooks: FamilyLooks = {
	units: {
		abilitiesSeer: { ...sharedLooks.mage, model: character('mage', 0.72, { hold: [hold('wand'), hold('spellbook_open', 'l')] }) },
		abilitiesAssassin: { height: 1.8, model: character('rogue_hooded', 0.72, { hold: [hold('dagger'), hold('dagger', 'l')] }), shapes: person(1.8) },
		abilitiesSentry: sharedLooks.archer
	},
	abilities: {
		abilitiesFarSight: look([0.5, 0.8, 1], 'mark', { options: { column: true, fill: true } }),
		abilitiesDust: look([1, 0.9, 0.6], 'sonar'),
		abilitiesThrill: look([1, 0.4, 0.3], 'sonar'),
		abilitiesMark: look([1, 0.3, 0.2], 'burst'),
		abilitiesWindWalk: look([0.8, 0.9, 1], undefined, { aura: 'glow', options: { shape: 'dust' } }),
		abilitiesHunted: look([1, 0.3, 0.2], undefined, { aura: 'glow', options: { shape: 'ring', at: 'head' } }),
		abilitiesGhostwater: look([0.4, 0.6, 1], undefined, { aura: 'glow', options: { shape: 'fall' } }),
		abilitiesOracle: look([1, 0.85, 0.3], undefined, { aura: 'glow', options: { shape: 'ring' } })
	},
	examples: {
		'abilities-vision': {
			ready: (client) => {
				readyOn(client, 'abilitiesSeer', { minX: 15, minZ: 5, maxX: 33, maxZ: 40 })
				client.session.send(walkAgain.make({}))
			},
			controls: [
				...vision.abilities.map((ability) => castButton(ability, aims[ability.id])),
				resetButton('abilities-vision'),
				readout('Enemies you see', (client) => {
					const seen = client.session.snapshot().entities.filter((each) => each.owner === ENEMY && each.visible && each.health > 0)
					return seen.length
						? seen.map((each) => (each.type === 'abilitiesTarget' ? 'ranger' : each.type.replace('abilities', '').toLowerCase())).join(', ')
						: 'none'
				})
			]
		}
	}
}
