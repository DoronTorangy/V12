/**
 * The two camps whose strength one takes along: the Lamp Hermit's is blue, the Gate-Eater's red. One colour each, everywhere: the ring on the ground where
 * they live, the light under them, what a hero wears who killed them, and their mark on the small map
 */
import type { MinimapLayer, ModelDef, UnitLook } from '@v12-engine/client'
import { looks } from 'folk/view'
import { DENS, MARGIN, SIZE, TRADER_PLACES } from '../maps/tithefield'
import { type Effects, type Spells, wears } from './fx/style'

type Rgb = [number, number, number]
type Parts = NonNullable<Effects[string]['parts']>

/** A ring that turns on the ground, a wide soft light in it, and sparks that go up: `radius` cells out, `strong` from 0 to 1 */
const ring = (color: string, light: string, radius: number, strong: number, rate: number): Parts => [
	{ band: { texture: 'soft', ground: true, from: 0, to: radius * 1.25, color, alpha: 0.5 * strong, fadeIn: 0.3, fade: 0.4 } },
	{
		band: {
			texture: 'ring',
			ground: true,
			from: radius * 0.86,
			to: radius,
			color: light,
			alpha: strong,
			fadeIn: 0.3,
			fade: 0.4
		}
	},
	{
		band: {
			texture: 'streak',
			ground: true,
			from: radius * 0.66,
			to: radius * 0.8,
			repeat: [6, 1],
			spin: 0.5,
			color,
			alpha: 0.9 * strong,
			fadeIn: 0.3,
			fade: 0.4
		}
	},
	{
		particles: {
			texture: 'soft',
			shape: { type: 'ring', radius: radius * 0.85 },
			direction: [0, 1, 0],
			rate,
			lifetime: [0.9, 1.7],
			speed: [0.5, 1.2],
			size: [
				[0, 0.1],
				[0.3, 0.16, 0.24],
				[1, 0]
			],
			color: light,
			alpha: [
				[0, 0],
				[0.25, 1],
				[1, 0]
			],
			blend: 'add'
		}
	}
]
const BLUE = ['#1f6dff', '#7ab8ff'] as const
const RED = ['#ff0e24', '#ff4a50'] as const

export const effects: Effects = {
	// where they live, whoever is at home (`scripts/maps/tithefield.ts` puts it there)
	'den:lamplight': { loop: true, parts: ring(...BLUE, 3.4, 0.55, 3) },
	'den:marrow': { loop: true, parts: ring(...RED, 3.4, 0.55, 3) },
	'gift:lamplight': { loop: true, parts: ring(...BLUE, 1.5, 0.8, 5) },
	'gift:marrow': { loop: true, parts: ring(...RED, 1.5, 0.8, 5) }
}
export const spells: Spells = {
	'rc.lamplight': wears(BLUE[0], 'gift:lamplight'),
	'rc.marrow': wears(RED[0], 'gift:marrow')
}

/** One of the folk's, larger, and standing in its own light */
function strong(type: 'lampkeeper' | 'goreram', larger: number, [color, light]: readonly [string, string], lamp: Rgb): UnitLook {
	const look = looks[type] as UnitLook
	const model = look.model as ModelDef
	return {
		...look,
		height: look.height * larger,
		model: {
			...model,
			scale: (model.scale ?? 1) * larger,
			lights: [...(model.lights ?? []), { offset: [0, 1.6, 0], color: lamp, range: 7, intensity: 1 }]
		},
		damaged: [
			...(Array.isArray(look.damaged) ? look.damaged : []),
			{ id: 'gift', below: 2, fx: { loop: true, parts: ring(color, light, 2.1, 1, 8) } }
		]
	} as UnitLook
}
/** What wakes in a pit: twice as large as its like in an army, for it has a whole bowl to fill. What it hits stays as the rules say */
const guardians = Object.fromEntries(
	(['harborshell', 'kilnback', 'stormroc', 'gloomstag'] as const).map((type) => {
		const look = looks[type] as UnitLook
		const model = look.model as ModelDef
		return [type, { ...look, height: look.height * 1.9, model: { ...model, scale: (model.scale ?? 1) * 1.9 } } as UnitLook]
	})
)
export const strongOnes: Record<string, UnitLook> = {
	...guardians,
	lampkeeper: strong('lampkeeper', 1.55, BLUE, [0.3, 0.6, 1]),
	goreram: strong('goreram', 1.4, RED, [1, 0.3, 0.14])
}

/** Their marks on the small map, under whoever walks there and under the dot that says a camp is at home: a disc in their colour, seen all round it */
export const densLayer: MinimapLayer = {
	id: 'rc.dens',
	at: 'units',
	draw(context, { toMap, client }) {
		if (client.session.terrain.width !== SIZE + MARGIN * 2) return
		for (const { kind, x, z } of DENS) {
			const at = toMap(x, z)
			context.fillStyle = kind === 'lampHermit' ? '#3f8dff' : '#ff4a2c'
			context.strokeStyle = 'rgb(0 0 0 / 0.65)'
			context.lineWidth = 1.5
			context.beginPath()
			context.arc(at.x, at.y, 7, 0, Math.PI * 2)
			context.fill()
			context.stroke()
		}
		// a trader's: a coin, smaller
		for (const { x, z } of TRADER_PLACES) {
			const at = toMap(x, z)
			context.fillStyle = '#e8bc4a'
			context.strokeStyle = '#3a2408'
			context.lineWidth = 1.5
			context.beginPath()
			context.arc(at.x, at.y, 4.5, 0, Math.PI * 2)
			context.fill()
			context.stroke()
			context.fillStyle = '#3a2408'
			context.fillRect(at.x - 1.3, at.y - 1.3, 2.6, 2.6)
		}
	}
}
