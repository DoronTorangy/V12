/**
 * An effect from parts, on the client's side: `customFx.blast`, a timeline of parts (`FxPart`) each starting `at`
 * seconds in and lasting `for`, every field a value or a function of the knobs (`params`). Particles burst and stream;
 * a sub-emitter throws sparks off each spark as it dies; a light and a shake grow with `size`; a scorch is laid; another
 * effect (smoke) plays as a part. A ready-made effect is changed by its knobs alone with `fx.extend`
 */
import type { FxDef, FxHandle, GameClientApi } from '@v12-engine/client'
import { fx } from '@v12-engine/client/common'
import { button, type ExampleLook, select, slider, toggle } from '../../shell/look'
import { aim } from '../fx/stage'
import { BLAST_AT } from './parts'

/** The blast: everything in it reads `size`, `color` (its heart) and `tint` (its edge) */
const blast: FxDef = {
	params: { size: 1, color: '#fff0b0', tint: '#ff5a14' },
	knobs: {
		size: { min: 0.3, max: 3, step: 0.1, about: 'How big the blast is' },
		color: { about: 'Its heart' },
		tint: { about: 'Its edge, its sparks' }
	},
	parts: [
		// a white flash: a few big soft dots, gone in a blink
		{
			particles: {
				bursts: [{ at: 0, count: 6 }],
				lifetime: 0.15,
				size: (p) => [4 * Number(p.size), 6 * Number(p.size)],
				color: '#ffffff',
				texture: 'flare'
			}
		},
		// the fireball: puffs flung out and slowing, from the heart's colour to the edge's to smoke
		{
			particles: {
				bursts: [{ at: 0, count: 40 }],
				shape: { type: 'sphere', radius: 0.3 },
				speed: (p) => [2 * Number(p.size), 5 * Number(p.size)],
				drag: 0.9,
				lifetime: [0.5, 0.9],
				size: (p) => [
					[0, 1.2 * Number(p.size)],
					[1, 2.8 * Number(p.size)]
				],
				color: (p) => [
					[0, String(p.color)],
					[0.35, String(p.tint)],
					[1, '#2a201a']
				],
				texture: 'puff',
				rotation: [-1, 1]
			}
		},
		// sparks thrown high, falling, each throwing a few small ones as it dies (`sub`)
		{
			particles: {
				bursts: [{ at: 0, count: 50 }],
				shape: 'hemisphere',
				spread: 1,
				speed: (p) => [6 * Number(p.size), 12 * Number(p.size)],
				gravity: 9,
				lifetime: [0.6, 1.2],
				size: [0.25, 0.05],
				color: (p) => [String(p.color), String(p.tint)],
				texture: 'spark',
				billboard: 'stretched',
				stretch: 3,
				sub: [
					{
						on: 'death',
						particles: {
							bursts: [{ at: 0, count: 4 }],
							shape: 'sphere',
							speed: [1, 3],
							lifetime: 0.3,
							size: [0.12, 0],
							color: (p) => String(p.tint),
							texture: 'dot'
						}
					}
				]
			}
		},
		// a ring of dust thrown out along the ground
		{
			at: 0.05,
			particles: {
				bursts: [{ at: 0, count: 30 }],
				shape: { type: 'ring', radius: 0.4 },
				speed: (p) => [4 * Number(p.size), 6 * Number(p.size)],
				drag: 0.95,
				lifetime: [0.8, 1.4],
				size: [0.8, 2],
				color: '#9a8466',
				texture: 'puff',
				blend: 'alpha',
				lit: true
			}
		},
		// the light, as bright as the blast is big, fading; the view shaken; the ground scorched for half a minute
		{ light: { color: (p) => String(p.tint), intensity: (p) => 5 * Number(p.size), range: (p) => 9 * Number(p.size), fade: 0.7 } },
		{ shake: (p) => ({ strength: 0.35 * Number(p.size), time: 0.35 }) },
		{ at: 0.1, decal: { size: (p) => 3.2 * Number(p.size), time: 30, color: '#140d08' } },
		// smoke rising after, another effect of its own played as a part for 5 seconds
		{ at: 0.25, for: 5, fx: 'customFx.smoke', params: (p) => ({ size: p.size }) }
	]
}

/** The smoke after: one emitter, made with `fx.particles` */
const smoke: FxDef = fx.particles(
	{
		rate: (p) => 18 * Number(p.size),
		over: { rate: [1, 0] },
		shape: { type: 'sphere', radius: 0.6 },
		speed: [0.6, 1.4],
		direction: [0, 1, 0],
		lifetime: [2.5, 4],
		size: (p) => [
			[0, 0.8 * Number(p.size)],
			[1, 3 * Number(p.size)]
		],
		color: ['#4a4440', '#2a2826'],
		alpha: [0.6, 0],
		texture: 'puff',
		blend: 'alpha',
		wind: 1,
		lit: true
	},
	{ params: { size: 1 } }
)

/** The effects of this example, taken into the game's view: the blast, its smoke, and a fire made frost */
export const partsFx: Record<string, FxDef> = {
	'customFx.blast': blast,
	'customFx.smoke': smoke,
	// the ready-made fire with knobs of its own: blue flames, a cold light, no smoke
	'customFx.frostFire': fx.extend('fire', { color: '#c8f4ff', tint: '#2a7fff', smoke: false, light: 2 })
}

/** The colours the card offers, as the blast's heart and edge */
const COLORS: Record<string, { color: string; tint: string }> = {
	Fire: { color: '#fff0b0', tint: '#ff5a14' },
	Frost: { color: '#f0ffff', tint: '#38a8ff' },
	Venom: { color: '#f4ffb0', tint: '#58d020' },
	Arcane: { color: '#ffe0ff', tint: '#a040ff' }
}

const chosen = { size: 1, colors: 'Fire' }
let frostFire: FxHandle | undefined

/** Plays the blast where it goes off, with the card's knobs */
const play = (client: GameClientApi) => client.fx.play('customFx.blast', { at: BLAST_AT, params: { size: chosen.size, ...COLORS[chosen.colors] } })

export const partsLook: ExampleLook = {
	controls: [
		button('Blast', (client) => play(client), 'Plays the blast again, at the size and colour chosen'),
		slider(
			'Size',
			{ min: 0.3, max: 3, step: 0.1, value: chosen.size },
			(_client, size) => (chosen.size = size),
			'How big the next blast is, its light and shake too (the knob `size`, read by every part): press Blast to see it'
		),
		select(
			'Colour',
			Object.keys(COLORS),
			chosen.colors,
			(client, name) => {
				chosen.colors = name
				play(client)
			},
			'The blast’s colours, its heart and its edge: choosing plays it'
		),
		toggle(
			'Frost fire',
			true,
			(client, on) => {
				frostFire?.stop({ mode: 'fade', fade: 0.6 })
				frostFire = on ? client.fx.play('customFx.frostFire', { at: { x: BLAST_AT.x - 6, z: BLAST_AT.z + 2 } }) : undefined
			},
			'The blue fire to the left: the ready-made fire made frost by its knobs alone (`fx.extend`)'
		)
	],
	ready: (client) => {
		chosen.size = 1
		chosen.colors = 'Fire'
		aim(client, { x: BLAST_AT.x - 2, z: BLAST_AT.z + 0.5 }, 18, 0.6)
		frostFire = client.fx.play('customFx.frostFire', { at: { x: BLAST_AT.x - 6, z: BLAST_AT.z + 2 } })
		const first = window.setTimeout(() => play(client), 400)
		return () => {
			window.clearTimeout(first)
			frostFire?.stop({ mode: 'at-once' })
			frostFire = undefined
		}
	}
}
