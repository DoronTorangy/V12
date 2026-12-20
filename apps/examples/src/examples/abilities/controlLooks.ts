/** How the crowd control example looks, and its card: a button for each hold, and one to send the footmen walking */
import { button } from '../../shell/look'
import { character, hold, person, sharedLooks, TWO_HANDED } from '../common/looks'
import { control, walkAgain } from './control'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'

/** A buff's look on its carrier: sparks of `shape` in its colour (`glow`) */
const glow = (color: [number, number, number], shape: string, more: Record<string, unknown> = {}) =>
	look(color, undefined, { aura: 'glow', options: { shape, ...more } })

/** The abilities cast on the brute rather than on the nearest footman */
const onBrute = new Set(['abilitiesDisarm', 'abilitiesTaunt'])
/** The abilities cast on a footman, where the brute is as near */
const onFootman = new Set([
	'abilitiesHex',
	'abilitiesThunderBolt',
	'abilitiesEntangle',
	'abilitiesKnockDown',
	'abilitiesCharm',
	'abilitiesSleep',
	'abilitiesNetherGrasp'
])

export const controlLooks: FamilyLooks = {
	units: {
		abilitiesBinder: sharedLooks.mage,
		abilitiesBrute: { height: 2.3, model: character('barbarian', 0.95, { hold: [hold('axe_2handed')] }), attacks: [TWO_HANDED], shapes: person(2.3) },
		// the shared art has no animals: a sheep of parts, a woolly body and a dark head
		abilitiesSheep: {
			height: 0.9,
			shapes: [
				{ shape: 'sphere', size: [0.9, 0.7, 1.1], offset: [0, 0.6, 0], color: [0.95, 0.95, 0.9] },
				{ shape: 'sphere', size: [0.4, 0.4, 0.45], offset: [0, 0.85, 0.55], color: [0.15, 0.15, 0.15] }
			]
		}
	},
	abilities: {
		abilitiesThunderBolt: look([1, 0.95, 0.5], 'burst'),
		abilitiesEntangle: look([0.35, 0.8, 0.25], 'burst'),
		abilitiesSilence: look([0.6, 0.4, 1], 'sonar'),
		abilitiesKnockUp: look([0.8, 0.7, 0.5], 'smash'),
		abilitiesTerrify: look([0.55, 0.15, 0.7], 'sonar'),
		abilitiesHex: look([0.4, 1, 0.4], 'burst'),
		abilitiesFrostNova: look([0.6, 0.85, 1], 'slam'),
		abilitiesUnbind: look([1, 1, 1], 'sonar'),
		abilitiesPurge: look([0.5, 1, 0.9], 'sonar'),
		abilitiesStunned: glow([1, 0.95, 0.5], 'ring', { at: 'head' }),
		abilitiesRooted: glow([0.35, 0.8, 0.25], 'column'),
		abilitiesSilenced: glow([0.6, 0.4, 1], 'ring', { at: 'head' }),
		abilitiesDisarmed: glow([0.8, 0.8, 0.8], 'ring', { at: 'head' }),
		abilitiesAsleep: glow([0.5, 0.6, 1], 'rise'),
		// the hexed footman drawn as a sheep
		abilitiesHexed: look([0.4, 1, 0.4], undefined, { drawnAs: 'abilitiesSheep' }),
		abilitiesSuppressed: glow([0.5, 0.1, 0.6], 'shell'),
		abilitiesFrost: glow([0.6, 0.85, 1], 'fall'),
		// the mark over a feared, charmed or taunted unit, in its colour
		abilitiesFeared: look([0.55, 0.15, 0.7], undefined, { marker: true }),
		abilitiesCharmed: look([1, 0.45, 0.75], undefined, { marker: true }),
		abilitiesTaunted: look([1, 0.3, 0.2], undefined, { marker: true })
	},
	examples: {
		'abilities-control': {
			ready: (client) => {
				readyOn(client, 'abilitiesBinder', { minX: 17, minZ: 14, maxX: 33, maxZ: 31 })
				// the footmen set walking, once the game runs
				client.session.send(walkAgain.make({}))
			},
			controls: [
				...control.abilities.map((ability) =>
					castButton(ability, onBrute.has(ability.id) ? { at: 'brute' } : onFootman.has(ability.id) ? { at: 'enemy2' } : {})
				),
				button('Walk again', (client) => client.session.send(walkAgain.make({})), 'Sends the footmen up and down their lines again'),
				resetButton('abilities-control')
			]
		}
	}
}
