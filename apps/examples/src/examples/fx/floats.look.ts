/**
 * Floating combat text, on the client's side. The view's `hud.floats` says what each kind of event floats: the
 * ready-made ones (`presetFloats`), one changed (crits bigger and gold), and one of the game's own (`fxCombo`). The
 * card puts words up in code with `client.floats.show(def, { on, amount })`: a kind's def, words alone, or a def made
 * there, and a handle to count a number up as a channel ticks (`handle.update`)
 */
import type { FloatDef, FloatSet, GameClientApi } from '@v12-engine/client'
import { presetFloats } from '@v12-engine/client/common'
import { button, type ExampleLook, toggle } from '../../shell/look'
import { UNIT } from '../common/units'
import { BRUTE } from './feel'
import { fight } from './fight'
import { FLOATS_AT } from './floats'
import { aim, idsOf } from './stage'

/** Every ready-made kind, a critical strike bigger and golden, and a combo of the game's own that bounces */
const FLOATS: FloatSet = {
	...presetFloats(),
	crit: { ...presetFloats(['crit']).crit, style: { color: '#ffcf3a', size: 28, stroke: { color: '#5a1a00', width: 4 } } },
	fxCombo: {
		text: 'Combo ×{amount}',
		style: { color: '#ff8aff', size: 20, background: { color: 'rgba(30, 0, 30, 0.75)', padding: 5, radius: 6 } },
		motion: [{ bounce: { height: 0.7, times: 2, seconds: 0.8 } }, { pop: { from: 0.4, seconds: 0.25, ease: 'outBack' } }],
		seconds: 1.6
	}
}

/** A kind's def as the view has it now */
const kind = (client: GameClientApi, name: string): FloatDef | undefined => {
	const rule = client.floats.def(name)
	return rule && typeof rule === 'object' ? rule : undefined
}

/** Floats a kind over a unit, as the client floats it for an event of its kind */
function float(client: GameClientApi, name: string, on: 'brute' | 'dummy', amount?: number, params?: Record<string, unknown>): void {
	const [id] = idsOf(client, on === 'brute' ? BRUTE : UNIT.dummy)
	const def = kind(client, name)
	if (id === undefined || !def) return
	client.floats.show(def, { kind: name, on: id, ...(amount !== undefined && { amount }), ...(params && { params }) })
}

const random = (least: number, most: number) => Math.round(least + Math.random() * (most - least))

let combo = 0

export const floatsLook: ExampleLook = {
	view: (view) => ({ ...view, hud: { ...view.hud, floats: FLOATS } }),
	controls: [
		button(
			'Damage',
			(client) => float(client, 'damage', 'dummy', random(20, 60)),
			'A damage number over the dummy: press fast and hits within 0.8 s merge into one number that counts up'
		),
		button(
			'Critical strike',
			(client) => float(client, 'crit', 'dummy', random(150, 320)),
			'A critical strike over the dummy: this game made it bigger and gold'
		),
		button('Miss', (client) => float(client, 'miss', 'dummy'), 'The word a dodged blow floats over the dummy'),
		button('Heal', (client) => float(client, 'heal', 'brute', random(40, 120)), 'A green heal number over the brute'),
		button(
			'Heal over time',
			(client) => {
				// one number told more as the channel ticks, counted up, then let go
				const [brute] = idsOf(client, BRUTE)
				if (brute === undefined) return
				const channel = client.floats.show({ ...kind(client, 'heal'), merge: { window: 2, countUp: 0.3 } }, { kind: 'heal', on: brute, amount: 15 })
				let total = 15
				let ticks = 0
				const tick = window.setInterval(() => {
					total += 15
					channel?.update(total)
					if (++ticks >= 7) {
						window.clearInterval(tick)
						channel?.end()
					}
				}, 300)
			},
			'A heal that ticks for two seconds: one number over the brute counts up as it goes, rather than eight numbers (FloatHandle.update)'
		),
		button('Experience', (client) => float(client, 'xp', 'brute', random(20, 90)), 'The experience a kill brings, over the brute'),
		button('Mana', (client) => float(client, 'mana', 'brute', -random(30, 80)), 'Mana lost, in blue, over the brute'),
		button('Gold', (client) => float(client, 'bounty', 'dummy', random(5, 40)), 'The gold a kill pays, over the dummy'),
		button('Level up', (client) => float(client, 'levelUp', 'brute', random(2, 10)), 'The level-up banner over the brute'),
		button(
			'Combo (your own)',
			(client) => float(client, 'fxCombo', 'brute', ++combo),
			'A float this game made itself, by its id: it bounces, and counts up each press'
		),
		button(
			'Words',
			(client) => {
				const [brute] = idsOf(client, BRUTE)
				if (brute !== undefined) client.floats.show(['Rally!', 'For the king!', 'Hold the line!'][random(0, 2)]!, { on: brute })
			},
			"Plain words over the brute, in the overlay's plain look"
		),
		toggle(
			'The brute fights',
			false,
			(client, on) => client.session.send(fight.make({ on })),
			'The brute attacks the dummy for real: every hit floats its damage by itself'
		)
	],
	ready: (client) => {
		combo = 0
		aim(client, { x: FLOATS_AT.x + 0.8, z: FLOATS_AT.z + 1.5 }, 18, 0.8)
	}
}
