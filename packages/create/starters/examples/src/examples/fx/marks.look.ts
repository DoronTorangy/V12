/**
 * Outlines, rings and pings, on the client's side. The view says how the selected (`units.select`), what the pointer is
 * over (`units.hover`) and what a spell is aimed at (`units.target`) are outlined, and the pings the team may send
 * (`pings.kinds`). In code: `client.outline(id, look)` puts an outline of its own on a unit until its handle takes it
 * off; `client.ping` and `kit.ring` draw rings on the ground; `client.pings.send` pings for the team, `client.minimapPing`
 * on the minimap alone
 */
import type { GameClientApi, OutlineHandle, OutlineLook } from '@v12-engine/client'
import { presetPings } from '@v12-engine/client/common'
import { button, type ExampleLook, select } from '../../shell/look'
import { BRUTE } from './feel'
import { IDLE_SKELETON, MARKS_AT } from './marks'
import { aim, idsOf, where } from './stage'

/** The outlines the card puts on the nearer skeleton, by name */
const OUTLINES: Record<string, OutlineLook | undefined> = {
	None: undefined,
	'A red line': { color: [1, 0.25, 0.2], width: 3 },
	'A soft glow': { color: [0.4, 0.85, 1], width: 4, style: 'glow' },
	'A pulsing glow': { color: [1, 0.8, 0.3], width: 5, style: 'glow', pulse: 1.2 },
	'Seen through walls': { color: [0.7, 0.4, 1], width: 3, throughWalls: true, pulse: true }
}

let outline: OutlineHandle | undefined

/** Puts the chosen outline on the nearer skeleton, the last one off */
function mark(client: GameClientApi, name: string): void {
	outline?.remove()
	outline = undefined
	const look = OUTLINES[name]
	const [skeleton] = idsOf(client, IDLE_SKELETON)
	if (look && skeleton !== undefined) outline = client.outline(skeleton, look)
}

/** A spot near the middle, a little to one side at random */
const near = () => ({ x: MARKS_AT.x + (Math.random() - 0.5) * 8, z: MARKS_AT.z + (Math.random() - 0.5) * 6 })

export const marksLook: ExampleLook = {
	view: (view) => ({
		...view,
		units: {
			...view.units,
			// the selected in green, what the pointer is over in gold, what a spell is aimed at in red
			select: { color: [0.45, 1, 0.55], width: 2.5 },
			hover: { color: [1, 0.85, 0.35], width: 2 },
			target: { color: [1, 0.3, 0.25], width: 3, pulse: true }
		},
		pings: { ...view.pings, kinds: presetPings() }
	}),
	controls: [
		select(
			'Outline the skeleton',
			Object.keys(OUTLINES),
			'A pulsing glow',
			(client, name) => mark(client, name),
			'An outline drawn round the skeleton on the left, in the look chosen (`client.outline`)'
		),
		button(
			'Ring on the ground',
			(client) => {
				const at = near()
				client.ping(at.x, at.z, [0.4, 0.9, 1])
			},
			'The ring a move order leaves on the ground, at a spot near the middle (`client.ping`)'
		),
		button(
			'Ring going out',
			(client) => {
				const [brute] = idsOf(client, BRUTE)
				const at = (brute !== undefined && where(client, brute)) || MARKS_AT
				client.renderer.kit.ring(at.x, at.z, [1, 0.75, 0.3], 0.5, 5)
			},
			'A ring round the brute that grows and fades (`kit.ring`)'
		),
		button(
			'Danger ping',
			(client) => void client.pings.send('danger', near()),
			'A danger ping for the team near the middle: a mark, a sound and a line in the chat'
		),
		button(
			'On my way',
			(client) => void client.pings.send('onMyWay', near()),
			'Another kind of ping for the team, near the middle: its own mark and words'
		),
		button(
			'Minimap ping',
			(client) => client.minimapPing(MARKS_AT.x, MARKS_AT.z, '#ff4a3a', 4),
			'A red ping on the minimap alone, in the corner of the screen'
		)
	],
	ready: (client) => {
		aim(client, { x: MARKS_AT.x, z: MARKS_AT.z + 1 }, 19, 0.8)
		const [brute] = idsOf(client, BRUTE)
		if (brute !== undefined) client.controller.select([brute])
		mark(client, 'A pulsing glow')
		return () => {
			outline?.remove()
			outline = undefined
		}
	}
}
