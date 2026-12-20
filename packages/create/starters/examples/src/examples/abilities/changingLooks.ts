/** How the changing abilities example looks, and its card: what changes the card, and what the changes give */
import { button } from '../../shell/look'
import { character, hold, person, sharedLooks, TWO_HANDED } from '../common/looks'
import { changing, upgrade } from './changing'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'

/** What the changes put on the card, cast by name: each is refused while the caster does not have it */
const given = ['abilitiesHolyNova', 'abilitiesWildfireAwakened', 'abilitiesCataclysm', 'abilitiesChaosBolt', 'abilitiesPounce']

export const changingLooks: FamilyLooks = {
	units: {
		abilitiesShifter: sharedLooks.mage,
		abilitiesDemonForm: {
			height: 2.6,
			model: character('barbarian', 1.1, { hold: [hold('axe_2handed')] }),
			attacks: [TWO_HANDED],
			shapes: person(2.6, [0.5, 0.05, 0.1])
		},
		// the shared art has no animals: a cougar of parts, a long body and a head
		abilitiesCougar: {
			height: 1,
			shapes: [
				{ shape: 'sphere', size: [0.7, 0.6, 1.4], offset: [0, 0.6, 0], color: [0.75, 0.55, 0.3] },
				{ shape: 'sphere', size: [0.45, 0.45, 0.5], offset: [0, 0.85, 0.75], color: [0.7, 0.5, 0.28] }
			]
		},
		abilitiesWarlock: { ...sharedLooks.mage, model: character('skeleton_mage', 0.72, { hold: [hold('staff')] }) }
	},
	abilities: {
		abilitiesGift: look([1, 0.95, 0.6], 'burst'),
		abilitiesAwaken: look([1, 0.5, 0.1], 'burst'),
		abilitiesWildfire: look([1, 0.5, 0.1], 'smash'),
		abilitiesWildfireAwakened: look([1, 0.3, 0.05], 'smash'),
		abilitiesHijack: look([0.4, 0.8, 1], 'tether'),
		abilitiesTakeOver: look([1, 0.4, 0.8], 'tether'),
		abilitiesSiphon: look([0.5, 0.3, 1], 'burst'),
		abilitiesSiphonAugmented: look([0.3, 1, 0.8], 'burst'),
		abilitiesMetamorphosis: look([0.6, 0.05, 0.1], 'tornado'),
		abilitiesAspect: look([0.9, 0.7, 0.3], 'burst'),
		abilitiesHolyNova: look([1, 0.95, 0.6], 'slam'),
		abilitiesCataclysm: look([1, 0.35, 0.1], 'mark', { options: { lasts: 0.8, falls: 16, burst: 40 } }),
		abilitiesChaosBolt: look([0.5, 1, 0.3], 'missile', { options: { shape: 'ball' } }),
		abilitiesPounce: look([0.9, 0.7, 0.3], 'slam'),
		abilitiesSiphoned: look([0.3, 1, 0.8], undefined, { aura: 'glow', options: { shape: 'fall' } })
	},
	examples: {
		'abilities-changing': {
			ready: (client) => readyOn(client, 'abilitiesShifter'),
			controls: [
				...changing.abilities.map((ability) => castButton(ability, ability.id === 'abilitiesHijack' ? { at: 'warlock' } : {})),
				button('Upgrade Siphon Power', (client) => client.session.send(upgrade.make({})), 'Makes Siphon Power into Siphon Power+ for good'),
				...given.map((id) => {
					const ability = changing.more!.find((each) => each.id === id)!
					return castButton(ability, { label: `${ability.name} (given)` })
				}),
				resetButton('abilities-changing')
			]
		}
	}
}
