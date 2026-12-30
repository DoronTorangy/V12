/**
 * How what stands in the uncharted wood alone looks (`game/missions/wood/things.ts`): the great trees, whole and burnt, the lamps in the
 * branches, the wagons of timber; and the small effects of the chapter's films
 */
import type { FxDef, ModelDef, UnitLook } from '@v12-engine/client'
import { looks, townLooks } from 'folk/view'
import { greatLook } from './greatLook'

type Rgb = [number, number, number]
const LAMP: Rgb = [1, 0.74, 0.42]
/** How much larger than the wood's other giants they stand */
const GREAT = 1.75

const KINDS = [1, 2, 3] as const
const great = (kind: number, more: Partial<ModelDef> = {}): ModelDef => ({
	src: `harrowfell/great_old_${kind}.glb`,
	scale: GREAT,
	fileColours: true,
	...more
})

/** Whoever sits by a fire in the snow: the clip is their `look`, as the map gives it */
const sits = (look: UnitLook, id: string): UnitLook => ({
	...look,
	// (how one sits in the snow is among the clips made for films)
	model: { ...(look.model as ModelDef), hold: undefined, clipsFile: `folk/${id}.acting.glb` },
	loop: (entity) => entity.look,
	// (a copy drawn far off has not got those clips: it would stand)
	baked: false
})

export const woodLooks: Record<string, UnitLook> = {
	coldhand: sits(looks.ashraker, 'ashraker'),
	coldmother: sits(townLooks.kiln_mother, 'kiln_mother'),
	coldchild: sits(townLooks.kiln_child_2, 'kiln_child_2'),
	woodmother: townLooks.wood_mother,
	woodelder: townLooks.wood_elder,
	woodchild: townLooks.wood_child_1,
	woodsmall: townLooks.wood_child_2,
	greattree: {
		height: 24,
		looks: Object.fromEntries(
			KINDS.flatMap((kind) => [
				[greatLook(kind, 'whole'), great(kind)],
				[greatLook(kind, 'burnt'), great(kind, { tint: [0.13, 0.115, 0.11] })]
			])
		),
		mix: [greatLook(1, 'whole')],
		blood: false,
		shapes: [{ shape: 'cylinder', size: [2.4, 16, 2.4], offset: [0, 8, 0], color: [0.23, 0.18, 0.26] }]
	},
	logwagon: {
		height: 3,
		model: { src: 'harrowfell/timber_wagon.glb', turn: -Math.PI / 2, scale: 1, fileColours: true, stride: 2.7 },
		loop: (_, { walking }) => (walking ? 'roll' : undefined),
		blood: false,
		shapes: [{ shape: 'box', size: [1.7, 1.6, 4.4], offset: [0, 1.4, 0], color: [0.35, 0.28, 0.34] }]
	},
	hanginglamp: {
		height: 3.4,
		model: {
			src: 'harrowfell/lamp_post.glb',
			scale: 1.05,
			turn: Math.PI,
			material: { lit: { color: LAMP, emissive: LAMP } },
			clips: { swing: { scatter: true } },
			lights: [{ offset: [0.55, 2.7, 0], color: LAMP, intensity: 1.8, range: 10, flicker: 0.12 }]
		},
		loop: () => 'swing',
		death: { fx: [{ fx: 'lamp-out', offset: [0.5, 2.6, 0], params: { color: '#ffd27f' } }], collapse: { look: 'sink' } },
		blood: false,
		shapes: [{ shape: 'box', size: [0.2, 3, 0.2], offset: [0, 1.5, 0], color: [0.23, 0.18, 0.29] }]
	}
}

/** Something warm in cold air: a little white that comes and is gone */
const steam = (about: string, size: number, rate: number, lasts: number, rises: number): FxDef => ({
	about,
	tags: ['breath', 'steam', 'cold'],
	parts: [
		{
			for: lasts,
			particles: {
				texture: 'smoke',
				shape: { type: 'sphere', radius: size * 0.2 },
				rate,
				lifetime: [0.9, 1.6],
				speed: [rises * 0.6, rises],
				direction: [0.1, 1, 0.1],
				size: [
					[0, size * 0.4],
					[1, size * 1.6]
				],
				color: '#c9d2dd',
				alpha: [
					[0, 0],
					[0.25, 0.26],
					[1, 0]
				]
			}
		}
	]
})
export const woodEffects = {
	'cold-breath': steam('One breath in the cold', 0.22, 14, 0.45, 0.22),
	'bowl-steam': steam('Steam over something that is still hot', 0.3, 7, 60, 0.4)
} satisfies Record<string, FxDef>
