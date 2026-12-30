/** How what stands in the moth wood alone looks (`game/missions/mothwood/things.ts`) */
import type { FxDef, ModelDef, UnitLook } from '@v12-engine/client'
import { hallLooks } from 'folk/view'

type Rgb = [number, number, number]
const GREEN: Rgb = [0.42, 1, 0.72]
const TEAL: Rgb = [0.45, 0.92, 1]
const ROSE: Rgb = [1, 0.4, 0.6]

/** Bits of silk and light as something of theirs comes apart */
const comesApart = (color: string, size: number): FxDef => ({
	parts: [
		{
			offset: [0, size, 0],
			particles: {
				texture: 'soft',
				shape: { type: 'sphere', radius: size * 0.6 },
				bursts: [{ at: 0, count: 26 }],
				lifetime: [0.6, 1.5],
				speed: [0.6, 2.2],
				size: [
					[0, 0.16 * size],
					[1, 0]
				],
				color,
				gravity: -1.2,
				noise: 0.5
			}
		}
	]
})

/** A lamp on its post: whose it is, is the colour of its light */
const lamp = (light: Rgb): UnitLook => ({
	height: 3.4,
	model: {
		src: 'harrowfell/lamp_post.glb',
		scale: 1,
		turn: Math.PI,
		material: { lit: { color: light, emissive: light } },
		clips: { swing: { scatter: true } },
		lights: [{ offset: [0.55, 2.7, 0], color: light, intensity: 1.7, range: 9, flicker: 0.12 }]
	},
	loop: () => 'swing',
	death: { fx: [{ fx: comesApart('#ff9fc0', 1), offset: [0.5, 1.9, 0] }], collapse: { look: 'sink' } },
	blood: false,
	shapes: [{ shape: 'box', size: [0.2, 3, 0.2], offset: [0, 1.5, 0], color: [0.23, 0.18, 0.29] }]
})

/** The moon-lamp, dark or lit (`court.ts` says when); the light it throws grows with what it is given (`moon-shine`) */
const moonlamp = (lit: Rgb): ModelDef => ({
	src: 'harrowfell/lamp_post.glb',
	scale: 1.7,
	material: { lit: { color: lit, emissive: lit } },
	clips: { swing: { scatter: true } }
})

const { palepalace } = hallLooks

export const mothwoodLooks: Record<string, UnitLook> = {
	// (the great lamp at its top lights the court, too)
	palepalace: {
		...palepalace,
		model: {
			...palepalace.model!,
			lights: [...(palepalace.model!.lights ?? []), { at: 'lamp', color: [1, 0.95, 0.84], intensity: 2.2, range: 18, flicker: 0.1 }]
		}
	},
	nightlamp: lamp(ROSE),
	heldlamp: {
		height: 3,
		model: { src: 'folk/silk_cocoon.glb', scale: 1.5, lights: [{ offset: [0, 1.4, 0], color: TEAL, intensity: 1.2, range: 6, flicker: 0.25 }] },
		death: { fx: [{ fx: comesApart('#c9fff0', 1.6) }], collapse: { look: 'crumble', pieces: 18 } },
		blood: false,
		shapes: [{ shape: 'sphere', size: [1.6, 2.6, 1.6], offset: [0, 1.3, 0], color: [0.81, 0.9, 0.92] }]
	},
	webwall: {
		height: 2.6,
		model: { src: 'harrowfell/web.glb', scale: 1.15 },
		death: { fx: [{ fx: comesApart('#e9e2ff', 1.6) }], collapse: { look: 'sink' } },
		blood: false,
		shapes: [{ shape: 'box', size: [3, 2.4, 0.2], offset: [0, 1.2, 0], color: [0.85, 0.82, 0.94] }]
	},
	moonlamp: {
		height: 5,
		looks: { dark: moonlamp([0.03, 0.05, 0.06]), lit: moonlamp(GREEN) },
		mix: ['dark'],
		death: { fx: [{ fx: comesApart('#e8ffe0', 2) }], collapse: { look: 'crumble', pieces: 24 } },
		blood: false,
		shapes: [{ shape: 'cylinder', size: [1.4, 4.5, 1.4], offset: [0, 2.25, 0], color: [0.75, 0.91, 0.86] }]
	}
}

/** The moon-lamp's lantern, from the foot of its post */
const LANTERN = [-0.9, 4.5, 0] as const
type Tinted = Record<string, string | number | boolean>
const color = (p: Tinted) => String(p.color)

/** What the wood's films play by name */
export const mothwoodEffects = {
	/** A lamp's light by itself, for as long as it burns: a core, a halo that breathes, and what it throws on things (`shine`) */
	'lamp-glow': {
		loop: true,
		params: { color: '#7dffc4', shine: 1.6 },
		parts: [
			{
				particles: {
					texture: 'soft',
					rate: 6,
					lifetime: [0.9, 1.3],
					speed: 0,
					size: [
						[0, 0.9],
						[0.5, 1.25],
						[1, 0.9]
					],
					color,
					alpha: [
						[0, 0],
						[0.4, 0.4],
						[1, 0]
					],
					prewarm: 1
				}
			},
			{
				particles: {
					texture: 'soft',
					rate: 9,
					lifetime: [0.4, 0.6],
					speed: 0,
					size: 0.34,
					color: '#ffffff',
					alpha: [
						[0, 0],
						[0.4, 0.6],
						[1, 0]
					],
					prewarm: 1
				}
			},
			{ light: { color, intensity: (p: Tinted) => Number(p.shine), range: 9, fade: 0.35 } }
		]
	},
	/** The moon-lamp's light for one breath, one after another without a gap: `much` of it, 0..1 */
	'moon-shine': {
		params: { much: 0.2 },
		parts: [
			{
				particles: {
					texture: 'soft',
					bursts: [{ at: 0, count: 1 }],
					lifetime: 3,
					speed: 0,
					size: (p: Tinted) => 2.2 + 6 * Number(p.much),
					color: '#a8ffd2',
					alpha: [
						[0, 0],
						[0.5, 0.5],
						[1, 0]
					]
				},
				offset: LANTERN
			},
			{
				particles: {
					texture: 'soft',
					shape: { type: 'sphere', radius: 0.4 },
					rate: (p: Tinted) => 3 + 12 * Number(p.much),
					lifetime: [1.6, 2.8],
					speed: [0.3, 0.9],
					direction: [0, 1, 0],
					size: [
						[0, 0.16],
						[1, 0]
					],
					color: '#eafff2',
					noise: 0.7
				},
				for: 1.5,
				offset: LANTERN
			},
			{
				light: {
					color: '#8dffc6',
					intensity: (p: Tinted) => 0.5 + 0.9 * Number(p.much),
					range: (p: Tinted) => 9 + 9 * Number(p.much),
					fadeIn: 1.5,
					fade: 1.5
				},
				for: 1.5,
				offset: LANTERN
			}
		]
	},
	/** It goes out: a wisp, and a few sparks of its colour */
	'lamp-out': {
		params: { color: '#7dffc4' },
		parts: [
			{
				particles: {
					texture: 'soft',
					shape: { type: 'sphere', radius: 0.15 },
					bursts: [{ at: 0, count: 14 }],
					lifetime: [0.5, 1.4],
					speed: [0.2, 1],
					size: [
						[0, 0.14],
						[1, 0]
					],
					color,
					alpha: [
						[0, 1],
						[1, 0]
					],
					noise: 0.6
				}
			}
		]
	}
} satisfies Record<string, FxDef>
