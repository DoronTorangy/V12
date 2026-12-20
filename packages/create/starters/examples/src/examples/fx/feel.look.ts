/**
 * The feel of a hit, on the client's side: the view's `feel` (`FeelLook`), written out whole so each piece can be
 * read and changed: the flash of the struck, its flinch, the hit-stop, the swing's streak, and the shake and words of a
 * critical strike and a kill. Each piece `false` turns it off; `feel: false` all of it. The player's own settings turn
 * the hit-stop (`client.hitStop`) and the shake down. The card's Flash and Shake play the same by hand (`kit.flash`,
 * `kit.shake`)
 */
import type { FeelLook, UnitLook } from '@v12-engine/client'
import { presetFloats } from '@v12-engine/client/common'
import { button, type ExampleLook, slider, toggle } from '../../shell/look'
import { character, hold, person, TWO_HANDED } from '../common/looks'
import { UNIT } from '../common/units'
import { BRUTE, BRUTE_AT, strike } from './feel'
import { fight } from './fight'
import { aim, idsOf, where } from './stage'

/** The brute: the knight, bigger, a two-handed sword leaving a warm streak */
export const bruteLook: UnitLook = {
	height: 2.3,
	model: character('knight', 0.95, { hold: [hold('sword_2handed')], animations: { attack: 'Melee_2H_Attack_Chop' } }),
	attacks: [{ ...TWO_HANDED, trail: { color: [1, 0.78, 0.4], width: 0.3, seconds: 0.24, alpha: 0.85 } }],
	shapes: person(2.3, [0.6, 0.6, 0.65])
}

/** The feel, every piece of it: a little more than the client's own, so it reads */
const FEEL: FeelLook = {
	// the struck goes white a moment, warm and longer on a critical strike
	flash: { color: [1, 1, 1], time: 0.12, strength: 0.45, crit: { color: [1, 0.75, 0.4], time: 0.2, strength: 0.85 } },
	// a flinch clip where it stands, a nudge away where it is busy; a heavy hit is 8% of its health or more
	reaction: { clip: 'Hit_A', nudge: 0.18, heavy: 0.08, crits: true },
	// seconds both pause: a critical strike, a kill, a heavy hit
	hitStop: { crit: 0.09, kill: 0.13, heavy: 0.03 },
	// the streak behind every melee swing, where an attack's look says none of its own
	trails: { color: [1, 1, 1], width: 0.14, seconds: 0.18, melee: true },
	// the view shaken, and words over the struck
	crit: { shake: 0.25, float: 'Crit!', who: 'all' },
	kill: { shake: 0.4, who: 'all' }
}

export const feelLook: ExampleLook = {
	view: (view) => ({ ...view, feel: FEEL, hud: { ...view.hud, floats: { ...presetFloats(['damage', 'crit']), ...view.hud?.floats } } }),
	controls: [
		button('Strike', (client) => client.session.send(strike.make({ kind: 'hit' })), 'The brute strikes the dummy once: a flash and a flinch'),
		button(
			'Critical strike',
			(client) => client.session.send(strike.make({ kind: 'crit' })),
			'A critical strike: a warmer flash, a short pause, a shake and words'
		),
		button(
			'Killing blow',
			(client) => client.session.send(strike.make({ kind: 'kill' })),
			'A footman brought and cut down: the longest pause, the hardest shake'
		),
		toggle(
			'Keep swinging',
			false,
			(client, on) => client.session.send(fight.make({ on })),
			'The brute attacks the dummy over and over: watch the streak behind each swing'
		),
		slider(
			'Hit-stop',
			{ min: 0, max: 1, step: 0.05, value: 1 },
			(client, value) => (client.hitStop = value),
			"The player's setting for the pause on heavy blows: at 0 there is none, at 1 the whole of what the game asks"
		),
		button(
			'Flash',
			(client) => {
				for (const id of idsOf(client, UNIT.dummy)) client.renderer.kit.flash(id, [0.4, 0.8, 1], 0.3)
			},
			'Flashes the dummies blue by hand (kit.flash)'
		),
		button(
			'Shake',
			(client) => {
				const [brute] = idsOf(client, BRUTE)
				const at = (brute !== undefined && where(client, brute)) || BRUTE_AT
				client.renderer.kit.shake(at.x, at.z, 0.8)
			},
			'Shakes the view by hand (kit.shake): less the farther it is'
		)
	],
	ready: (client) => {
		aim(client, { x: BRUTE_AT.x, z: BRUTE_AT.z + 1 }, 15, 0.7)
		client.hitStop = 1
	}
}
