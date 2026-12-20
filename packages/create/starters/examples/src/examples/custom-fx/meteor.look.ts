/**
 * A meteor, on the client's side: `customFx.meteor`, its fall and its landing in one timeline. The fall is parts on
 * a `path` (a function of the part's age: where it is, from where the effect plays), so the flames, the glowing rock,
 * the ribbon behind it and its light come down together. At `FALL` seconds the landing: ready-made effects as parts
 * (`explosion`, `impact-ring`, `burning-ground`), rocks flung that each trail smoke all their life (`sub` on `birth`),
 * a shake and a crack laid on the ground
 */
import type { FxDef, FxPath, GameClientApi } from '@v12-engine/client'
import { button, type ExampleLook, slider } from '../../shell/look'
import { aim } from '../fx/stage'
import { METEOR_AT } from './meteor'

/** Seconds it falls */
const FALL = 1.1

/** Down from high up and off to one side, faster as it comes: where it is, from where it lands */
const fall: FxPath = (age, _life, p) => {
	const t = Math.min(age / FALL, 1)
	const left = 1 - t * t
	const size = Number(p.size)
	return [-9 * left * size, 0.4 + 26 * left * size, -6 * left * size]
}

const meteor: FxDef = {
	params: { size: 1 },
	knobs: { size: { min: 0.4, max: 2.5, step: 0.1, about: 'How big the rock, and all it does' } },
	parts: [
		// the fall: a white-hot rock, flames streaming off it, a ribbon of fire, its light
		{
			for: FALL,
			path: fall,
			particles: { rate: 40, lifetime: 0.12, size: (p) => 1.6 * Number(p.size), color: ['#ffffff', '#ffd27a'], texture: 'flare', local: true }
		},
		{
			for: FALL,
			path: fall,
			particles: {
				rate: 260,
				shape: { type: 'sphere', radius: 0.4 },
				speed: [0.5, 2],
				lifetime: [0.3, 0.7],
				size: (p) => [
					[0, 1.2 * Number(p.size)],
					[1, 0.2]
				],
				color: [
					[0, '#fff0b0'],
					[0.4, '#ff7a1a'],
					[1, '#3a1a0a']
				],
				texture: 'puff'
			}
		},
		{ for: FALL, path: fall, trail: { color: '#ff8a2a', width: (p) => 0.9 * Number(p.size), time: 0.4, soft: true, blend: 'add', taper: true } },
		{ for: FALL, path: fall, light: { color: '#ffa040', intensity: 4, range: 14 } },
		// the landing
		{ at: FALL, fx: 'explosion', params: (p) => ({ size: 1.6 * Number(p.size), shake: 0 }) },
		{ at: FALL, fx: 'impact-ring', params: (p) => ({ size: 1.5 * Number(p.size), shake: 0 }) },
		{ at: FALL, shake: (p) => ({ strength: 0.9 * Number(p.size), time: 0.6 }) },
		{ at: FALL, decal: { texture: 'crack', size: (p) => 6 * Number(p.size), time: 40, color: '#1a120c' } },
		// rocks flung out on high arcs, each trailing smoke for as long as it flies
		{
			at: FALL,
			particles: {
				bursts: [{ at: 0, count: 26 }],
				shape: 'hemisphere',
				spread: 0.7,
				speed: (p) => [7 * Number(p.size), 13 * Number(p.size)],
				gravity: 16,
				lifetime: [0.8, 1.4],
				size: [0.35, 0.25],
				color: '#ff9a4a',
				texture: 'dot',
				sub: [
					{
						on: 'birth',
						particles: {
							rate: 30,
							lifetime: [0.4, 0.8],
							size: [0.3, 1],
							color: ['#5a4a40', '#2a2420'],
							alpha: [0.7, 0],
							texture: 'puff',
							blend: 'alpha'
						}
					}
				]
			}
		},
		{ at: FALL + 0.1, for: 6, fx: 'burning-ground', params: (p) => ({ radius: 1.6 * Number(p.size), scorch: false }) }
	]
}

/** The meteor of this example, taken into the game's view */
export const meteorFx: Record<string, FxDef> = { 'customFx.meteor': meteor }

let size = 1
let shower: number[] = []

/** Calls one down a little way from the middle, or (`exact`) on it */
const call = (client: GameClientApi, exact = false) =>
	client.fx.play('customFx.meteor', {
		at: exact ? METEOR_AT : { x: METEOR_AT.x + (Math.random() - 0.5) * 9, z: METEOR_AT.z + (Math.random() - 0.5) * 7 },
		params: { size: exact ? size : size * (0.5 + Math.random() * 0.6) }
	})

export const meteorLook: ExampleLook = {
	controls: [
		button('Call a meteor', (client) => call(client, true), 'One meteor falls on the middle of the field, at the size below'),
		button(
			'A shower',
			(client) => {
				shower = Array.from({ length: 7 }, (_, i) => window.setTimeout(() => call(client), i * 450 + Math.random() * 200))
			},
			'Seven meteors, one after another, at spots round the middle'
		),
		slider(
			'Size',
			{ min: 0.4, max: 2.5, step: 0.1, value: 1 },
			(_client, value) => (size = value),
			'How big the next meteor is, its blast and crack too (the knob `size`): call one to see it'
		)
	],
	ready: (client) => {
		size = 1
		aim(client, METEOR_AT, 26, 0.55)
		const first = window.setTimeout(() => call(client, true), 500)
		return () => {
			window.clearTimeout(first)
			for (const one of shower) window.clearTimeout(one)
		}
	}
}
