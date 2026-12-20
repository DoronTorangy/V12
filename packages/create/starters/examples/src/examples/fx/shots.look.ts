/**
 * Missiles and impacts, on the client's side: each shooter's look with its `shot` (`ShotDef`). A shot is a ball in a
 * colour, a model (`model`), or an effect carried as it flies (`fx`), with sparks behind it (`trail`), an arc, and an
 * effect where it lands (`impact`). Every effect named is a ready-made one (`presetFx`), tuned by its knobs
 */
import type { UnitLook } from '@v12-engine/client'
import { button, type ExampleLook, select } from '../../shell/look'
import { character, hold, person } from '../common/looks'
import { SHOOTERS, shoot, SHOOTER_Z, DUMMY_Z } from './shots'
import { aim } from './stage'

/** Each shooter's look: who it is, and what it shoots */
export const shooterLooks: Record<(typeof SHOOTERS)[number], UnitLook> = {
	// an arrow, the gear's own model, on a low arc, with a few sparks where it strikes
	fxBowman: {
		height: 1.7,
		model: character('ranger', 0.68, { hold: [hold('bow')], animations: { attack: 'Ranged_Bow_Release' } }),
		shot: { model: 'gear/arrow_bow.glb', size: 0.9, arc: 0.18, impact: { fx: 'spark-burst', params: { count: 10, size: 0.5 } } },
		shapes: person(1.7)
	},
	// the ready-made fireball carried as it flies, in the place of a ball; a small explosion where it lands
	fxFireMage: {
		height: 1.8,
		model: character('mage', 0.72, { hold: [hold('staff')], animations: { attack: 'Ranged_Magic_Shoot' } }),
		shot: { fx: { fx: 'fireball', params: { size: 0.55 } }, impact: { fx: 'explosion', params: { size: 0.6, shake: 0.12, light: 3 } } },
		shapes: person(1.8, [0.8, 0.25, 0.1])
	},
	// a pale ball with a trail of sparks, the burst of cold where it lands
	fxFrostMage: {
		height: 1.8,
		model: character('mage', 0.72, { hold: [hold('wand')], animations: { attack: 'Spell_Simple_Shoot' } }),
		shot: {
			color: [0.6, 0.9, 1],
			size: 0.35,
			trail: { color: [0.7, 0.95, 1], tint: [1, 1, 1], count: 60 },
			impact: { fx: 'frost', params: { size: 0.7 } }
		},
		shapes: person(1.8, [0.4, 0.7, 1])
	},
	// a quick spark, and lightning called down on what it strikes
	fxStormMage: {
		height: 1.8,
		model: character('mage', 0.72, { hold: [hold('staff')], animations: { attack: 'Ranged_Magic_Shoot' } }),
		shot: {
			color: [0.75, 0.85, 1],
			size: 0.22,
			trail: { color: [0.6, 0.75, 1], tint: [1, 1, 1], count: 90 },
			impact: { fx: 'lightning', params: { size: 0.8, shake: 0.12 } }
		},
		shapes: person(1.8, [0.5, 0.5, 0.9])
	},
	// a bomb lobbed high, trailing smoke, a ring blown over the ground where it lands
	fxBombardier: {
		height: 1.8,
		model: character('barbarian', 0.72, { animations: { attack: 'Ranged_1H_Shoot' } }),
		shot: {
			model: 'gear/smokebomb.glb',
			size: 0.6,
			arc: 0.55,
			fx: { fx: 'smoke-trail', params: { size: 0.5, rate: 40 } },
			impact: { fx: 'impact-ring', params: { size: 0.7, shake: 0.15 } }
		},
		shapes: person(1.8, [0.5, 0.4, 0.3])
	}
}

/** What the card's choice of shooter names, and the id `fx.shoot` is told */
const WHO: Record<string, string> = {
	'All of them': 'all',
	'Bowman: an arrow': 'fxBowman',
	'Fire mage: a fireball': 'fxFireMage',
	'Frost mage: a frost bolt': 'fxFrostMage',
	'Storm mage: lightning': 'fxStormMage',
	'Bombardier: a bomb': 'fxBombardier'
}

export const shotsLook: ExampleLook = {
	controls: [
		select(
			'Who shoots',
			Object.keys(WHO),
			'All of them',
			(client, choice) => client.session.send(shoot.make({ who: WHO[choice] ?? 'all' })),
			'Which shooter fires at its dummy, over and over: each missile has its own trail and impact'
		),
		button('Hold fire', (client) => client.session.send(shoot.make({ who: 'none' })), 'Every shooter stops; choose one above to start again')
	],
	ready: (client) => {
		aim(client, { x: 24, z: (SHOOTER_Z + DUMMY_Z) / 2 }, 31, 0.68)
		client.session.send(shoot.make({ who: 'all' }))
	}
}
