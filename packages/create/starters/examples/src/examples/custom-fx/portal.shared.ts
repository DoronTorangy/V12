/**
 * What the portals' example is on the client's side (`./portal.look.ts` draws it): its effects, given the gate made
 * in code (`make`), and its card. No renderer's code here
 */
import type { FxContext, FxDef, FxInstance } from '@v12-engine/client'
import { button, type ExampleLook } from '../../shell/look'
import { aim } from '../fx/stage'
import { PORTALS, stepThrough } from './portal'

/** The effects of this example, taken into the game's view */
export const portalEffects = (gate: (context: FxContext) => FxInstance): Record<string, FxDef> => ({
	'customFx.gate': {
		params: { inner: '#e6d4ff', outer: '#7a3cff' },
		parts: [
			{ make: gate },
			// motes drawn in from all round toward the middle of the swirl
			{
				offset: [0, 1.7, 0],
				particles: {
					rate: 50,
					shape: { type: 'sphere', radius: 2.6, rim: true },
					speed: [-2.6, -1.8],
					lifetime: 1,
					size: [0.05, 0.2],
					color: (p) => [String(p.outer), String(p.inner)],
					alpha: [0, 1],
					texture: 'flare'
				}
			},
			{ offset: [0, 1.7, 0.6], light: { color: (p) => String(p.outer), intensity: 2.2, range: 9, flicker: 0.1 } }
		]
	},
	'customFx.warp': {
		parts: [
			{
				particles: {
					bursts: [{ at: 0, count: 40 }],
					shape: { type: 'cylinder', radius: 0.5, height: 2 },
					direction: [0, 1, 0],
					speed: [2, 6],
					lifetime: [0.4, 0.8],
					size: [0.3, 0],
					color: ['#ffffff', '#b07aff'],
					texture: 'spark',
					billboard: 'stretched',
					stretch: 3
				}
			},
			{ particles: { bursts: [{ at: 0, count: 3 }], lifetime: 0.25, size: [3, 5], color: '#d8c0ff', texture: 'flare', order: 1 }, offset: [0, 1, 0] },
			{ fx: 'shockwave', params: { size: 0.5, color: '#c8a8ff', dust: false } },
			{ light: { color: '#b07aff', intensity: 4, range: 8, fade: 0.5 } }
		]
	}
})

export const portalLook: ExampleLook = {
	controls: [
		button(
			'Send one through',
			(client) => client.session.send(stepThrough.make({})),
			'A footman steps into one gate and out of the other: a flash at both ends'
		),
		button(
			'Send them all',
			(client) => {
				for (let i = 0; i < 4; i++) window.setTimeout(() => client.session.send(stepThrough.make({})), i * 400)
			},
			'Four footmen through, one after another'
		)
	],
	ready: (client) => {
		// the gates laid on the map as its own effects, the second a warmer one
		client.setEnvironment({
			fx: [
				{ id: 1, name: 'gate 1', fx: 'customFx.gate', ...PORTALS[0] },
				{ id: 2, name: 'gate 2', fx: 'customFx.gate', ...PORTALS[1], params: { inner: '#fff0c8', outer: '#ff7a1a' } }
			]
		})
		aim(client, { x: (PORTALS[0].x + PORTALS[1].x) / 2, z: PORTALS[0].z - 1 }, 25, 0.45)
	}
}
