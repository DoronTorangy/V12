/**
 * Blood and what it leaves, on the client's side: the view's `units.blood` (`BloodLook`: its colour, how many drops,
 * the pools and how long they stay) and `bloodFor`, which decides it hit by hit: a death bursts (`blood-burst`), and a
 * skeleton sheds bone dust rather than blood. The marks dry away over their `seconds`; the player's `decals` setting
 * (`client.decalsAmount`) says how much lies on the ground and how long
 */
import type { BloodLook, UnitLook } from '@v12-engine/client'
import { button, type ExampleLook, slider, toggle } from '../../shell/look'
import { character, hold, ONE_HANDED, person } from '../common/looks'
import { clash, lineUpAgain, SKELETON } from './blood'
import { aim } from './stage'

/** The skeleton: the shared art's warrior, an axe in hand */
export const skeletonLook: UnitLook = {
	height: 1.8,
	model: character('skeleton_warrior', 0.7, { hold: [hold('axe_1handed')] }),
	attacks: [ONE_HANDED],
	shapes: person(1.8, [0.85, 0.82, 0.72])
}

/** Every blow's blood: dark red drops, a pool where one falls, staying 40 seconds */
const BLOOD: BloodLook = { color: [0.5, 0.02, 0.03], amount: 20, pool: 1.3, seconds: 40 }

export const bloodLook: ExampleLook = {
	view: (view) => ({
		...view,
		units: {
			...view.units,
			blood: BLOOD,
			bloodFor: (entity, event) => {
				// bones bleed dust; the rest bleed, and burst as they die
				if (entity.def.id === SKELETON) return { color: [0.82, 0.78, 0.66], amount: 10, pool: 0, spray: 'dust' }
				return event.kind === 'death' ? { ...BLOOD, amount: 70, pool: 1.8, spray: 'blood-burst' } : undefined
			}
		}
	}),
	controls: [
		button(
			'Fight',
			(client) => client.session.send(clash.make({})),
			'Both sides go at each other: footmen bleed and leave pools, the skeletons shed bone dust'
		),
		button(
			'Line them up again',
			(client) => client.session.send(lineUpAgain.make({})),
			'Takes everyone away and lines them up again: the stains on the ground stay, drying'
		),
		toggle('Blood', true, (client, on) => (client.blood = on), 'Off: the same blows land with no drops, no pools and no bursts'),
		slider(
			'Marks on the ground',
			{ min: 0, max: 1, step: 0.05, value: 1 },
			(client, value) => (client.decalsAmount = value),
			"The player's setting for marks on the ground: at 0 no pools are left, higher keeps more and longer"
		)
	],
	ready: (client) => {
		aim(client, { x: 24, z: 24 }, 18, 0.72)
		client.blood = true
		client.decalsAmount = 1
		client.session.send(clash.make({}))
	}
}
