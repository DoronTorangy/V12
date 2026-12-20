/** How the triggers example looks, and its card: what the blademaster casts, weaklings to kill, and readouts */
import { button, readout } from '../../shell/look'
import { character, hold, person, sharedLooks, TWO_HANDED } from '../common/looks'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'
import { sendWeaklings, triggers } from './triggers'

/** A buff's look on its carrier: sparks of `shape` in its colour (`glow`) */
const glow = (color: [number, number, number], shape: string, more: Record<string, unknown> = {}) =>
	look(color, undefined, { aura: 'glow', options: { shape, ...more } })

export const triggersLooks: FamilyLooks = {
	units: {
		abilitiesBlademaster: {
			height: 1.9,
			model: character('barbarian', 0.75, { hold: [hold('sword_2handed')] }),
			attacks: [TWO_HANDED],
			shapes: person(1.9)
		},
		abilitiesWarden: { ...sharedLooks.footman, model: character('knight', 0.75, { hold: [hold('sword_1handed'), hold('shield_spikes', 'l')] }) },
		abilitiesBerserker: {
			height: 2.3,
			model: character('barbarian', 0.95, { hold: [hold('axe_2handed')] }),
			attacks: [TWO_HANDED],
			shapes: person(2.3)
		},
		abilitiesWeakling: { height: 1.5, model: character('skeleton_minion', 0.6), shapes: person(1.5) }
	},
	abilities: {
		abilitiesWindSlash: look([0.75, 0.9, 1], 'slam'),
		abilitiesQuickStrike: look([1, 0.9, 0.4], 'burst'),
		abilitiesSiphoning: glow([0.4, 0.8, 1], 'about', { streaks: true }),
		abilitiesSouls: look([0.5, 1, 0.8], undefined, { counter: true, aura: 'glow', options: { shape: 'rise', rate: 4 } }),
		abilitiesFlurry: look([1, 0.85, 0.3], undefined, { counter: { max: 5 } }),
		abilitiesChilled: glow([0.6, 0.85, 1], 'fall'),
		abilitiesWardShield: glow([0.45, 0.6, 1], 'shell'),
		abilitiesReborn: glow([1, 0.9, 0.5], 'column')
	},
	examples: {
		'abilities-triggers': {
			ready: (client) => readyOn(client, 'abilitiesBlademaster', { minX: 16, minZ: 16, maxX: 33, maxZ: 27 }),
			controls: [
				...triggers.abilities.map((ability) => castButton(ability)),
				button('Send weaklings', (client) => client.session.send(sendWeaklings.make({})), 'Three weaklings to kill, a soul each'),
				resetButton('abilities-triggers'),
				readout('Souls', (client) => {
					const blademaster = client.session.snapshot().entities.find((each) => each.type === 'abilitiesBlademaster')
					return String(blademaster?.stacks?.abilitiesSouls ?? 0)
				})
			]
		}
	}
}
