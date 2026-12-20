/**
 * Spell styles, on the client's side: a look for each spell (`AbilityLook`), keyed by the ability's id, naming the style
 * that draws it and its colour, and the style's own options. Buffs have looks too: `aura` is the style drawn on their
 * carrier for as long as it carries them, `counter` a pip a stack, `until` the buff a tether lasts as long as. The
 * styles are the client's own, always there
 */
import type { AbilityLooks, UnitLook } from '@v12-engine/client'
import { button, type ExampleLook, select } from '../../shell/look'
import { character, hold, person } from '../common/looks'
import { aura, CASTER_AT, cast, GLOWS, glowBuff, MARK_AT, SPELLS } from './spells'
import { aim } from './stage'

const GOLD: [number, number, number] = [1, 0.82, 0.35]
const ARCANE: [number, number, number] = [0.7, 0.45, 1]
const FROST: [number, number, number] = [0.55, 0.85, 1]

/** Each spell's look, by its id: the style that draws it, its colour, and what the style is told besides */
export const spellLooks: AbilityLooks = {
	fxRing: { color: FROST, style: 'ring' },
	fxBurst: { color: [0.45, 1, 0.55], style: 'burst', options: { count: 70, rise: 2.5, ring: 2 } },
	fxSlam: { color: [0.85, 0.7, 0.45], style: 'slam' },
	fxSmash: { color: [1, 0.55, 0.2], style: 'smash' },
	fxSonar: { color: [0.5, 1, 0.8], style: 'sonar' },
	// a star falls from 14 cells up onto the ring, sparks rising from it as it waits
	fxStar: { color: GOLD, style: 'mark', options: { falls: 14, sparks: 30, fill: true, lasts: 1.2 } },
	// a field for the zone's life; its ground drawn too (`ground`)
	fxField: { color: ARCANE, style: 'mark', options: { lasts: 4, sparks: 40, fill: true } },
	// rockets from the sky, one for each `after`, the last a great blast
	fxBarrage: { color: [1, 0.45, 0.15], style: 'barrage', options: { hits: [1, 1.5, 2, 2.6], power: [1, 1, 1, 2], scatter: 0.6 } },
	fxArrow: { color: [0.9, 0.85, 0.7], style: 'missile', options: { shape: 'arrow', trail: 30 } },
	fxHawk: { color: [0.6, 0.85, 1], style: 'missile', options: { shape: 'hawk', trail: 60 } },
	fxRock: { color: [0.6, 0.5, 0.4], style: 'missile', options: { shape: 'rock', arc: 2 } },
	fxOrb: { color: ARCANE, style: 'missile', options: { shape: 'ball', size: 1.5, trail: 80 } },
	fxTornado: { color: [0.8, 0.88, 0.95], style: 'tornado' },
	// a rope for as long as the target is bound
	fxTether: { color: [0.95, 0.3, 0.35], style: 'tether', until: 'fxBound' },
	// the buffs: a pip a stack over the bleeding one, a glow of each shape on the caster
	fxBleeding: { color: [0.9, 0.1, 0.12], counter: { max: 5 }, aura: 'glow', options: { shape: 'fall' } },
	fxBound: { color: [0.95, 0.3, 0.35] },
	...Object.fromEntries(
		GLOWS.map((shape) => [
			glowBuff(shape),
			{ color: shape === 'dust' ? ([0.7, 0.6, 0.45] as const) : GOLD, aura: 'glow', options: { shape, streaks: shape === 'rise' } }
		])
	)
}

/** The caster's look: the mage, a staff in hand */
export const casterLook: UnitLook = {
	height: 1.8,
	model: character('mage', 0.75, { hold: [hold('staff')] }),
	shapes: person(1.8, ARCANE)
}

/** The card's names of the spells, and the spell each casts */
const NAMES = Object.fromEntries(SPELLS.map((each) => [each.name, each.id]))
/** The spell the card has chosen */
let chosen = 'fxStar'

export const spellsLook: ExampleLook = {
	controls: [
		select(
			'Spell',
			Object.keys(NAMES),
			'Falling star',
			(client, name) => {
				chosen = NAMES[name] ?? chosen
				client.session.send(cast.make({ ability: chosen }))
			},
			'A spell, cast at once at the middle dummy: each its own look'
		),
		button('Cast', (client) => client.session.send(cast.make({ ability: chosen })), 'Casts the spell at the middle dummy again'),
		select(
			'Wear an aura',
			['none', ...GLOWS],
			'none',
			(client, shape) => client.session.send(aura.make({ shape })),
			"A buff on the caster, drawn round it in one of the `glow` style's shapes"
		)
	],
	ready: (client) => {
		aim(client, { x: (CASTER_AT.x + MARK_AT.x) / 2, z: (CASTER_AT.z + MARK_AT.z) / 2 + 1 }, 19, 0.8)
		client.session.send(aura.make({ shape: 'rise' }))
		chosen = 'fxStar'
		client.session.send(cast.make({ ability: chosen }))
	}
}
