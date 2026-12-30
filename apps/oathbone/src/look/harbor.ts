/** How what stands and swims in Lantern Harbor alone looks (`game/missions/harbor/types.ts`): the great lamp dark and lit, the sea wall, the rafts */
import type { DamagedStage, FxDef, ModelDef, UnitLook } from '@v12-engine/client'
import { looks, setDownLooks, townLooks } from 'folk/view'
import type { Work } from '../game/missions/harbor/types'

type Three = [number, number, number]
const GOLD: Three = [1, 0.82, 0.5]

/** One of the ready-made effects, so far from the feet of what it is on */
const at = (offset: Three, fx: string): FxDef => ({ loop: true, parts: [{ offset, fx }] })

// ---- the great lamp

/** How much bigger than its file the tower is, and how high its lamp is then */
const TOWER = 1.5
const TOP = 19
const BEAM = { long: 46, wide: 9, turns: 0.42 }

/** One of the two beams that go round: narrow at the glass, wide and faint over the sea */
const beam = (turn: number, wide: number, alpha: number): NonNullable<FxDef['parts']>[number] => ({
	offset: [0, TOP, 0],
	band: {
		shape: 'along',
		texture: 'soft',
		from: 1.2,
		to: BEAM.long,
		width: [
			[0, wide],
			[1, wide]
		],
		rise: -9,
		ends: [0.04, 0.75],
		facing: 'camera',
		turn,
		spin: BEAM.turns,
		color: '#ffe2a6',
		far: '#ffcf86',
		alpha,
		blend: 'add'
	}
})

/** What it does as long as it burns: the glass, a halo round it, two beams, and moths of light over the town */
const burns: FxDef = {
	priority: 2,
	range: 200,
	loop: true,
	parts: [
		beam(0, BEAM.wide, 0.34),
		beam(0, BEAM.wide * 0.4, 0.5),
		beam(Math.PI, BEAM.wide, 0.34),
		beam(Math.PI, BEAM.wide * 0.4, 0.5),
		{
			offset: [0, TOP, 0],
			particles: {
				texture: 'soft',
				shape: { type: 'point' },
				rate: 2,
				lifetime: [1.4, 2],
				speed: 0,
				size: [[0, 9, 11]],
				color: '#ffd48a',
				alpha: [
					[0, 0],
					[0.4, 0.4],
					[1, 0]
				],
				blend: 'add',
				prewarm: 2
			}
		}
	]
}
/** The tower's stone coming down */
const falls: FxDef = {
	parts: [
		{ fx: 'rubble-fall', params: { size: 2.4 } },
		{ at: 0.2, fx: 'explosion', params: { size: 2.6 } }
	]
}

const tower = (lit: boolean): ModelDef => {
	const glass: Three = lit ? [1, 0.86, 0.56] : [0.24, 0.27, 0.32]
	const shine: Three = lit ? [1, 0.8, 0.44] : [0, 0, 0]
	return {
		src: 'harrowfell/lighthouse.glb',
		scale: TOWER,
		turn: Math.PI,
		glow: lit ? 2.6 : false,
		material: { lit: { color: glass, emissive: shine }, lamp: { color: glass, emissive: shine } },
		...(lit && {
			lights: [
				{ offset: [0, TOP / TOWER, 0], color: GOLD, intensity: 4, range: 48 },
				{ offset: [4, 4, -4], color: GOLD, intensity: 1.6, range: 18 }
			]
		})
	}
}
const LIT: DamagedStage = { id: 'burns', below: 2, fx: burns }
const HURT: DamagedStage[] = [
	{ id: 'smoke', below: 0.6, fx: at([2, 6, -4], 'smoke') },
	{ id: 'fire', below: 0.35, fx: at([-2, 1.4, -5], 'fire') }
]

// ---- what is on the water

/** Its fuse, spitting, and the wake behind it */
const wake: FxDef = {
	parts: [
		{
			offset: [0, 0.05, 0],
			particles: {
				texture: 'soft',
				shape: { type: 'box', size: [1.6, 0.05, 1.6] },
				rate: 9,
				lifetime: [1, 1.8],
				speed: [0.05, 0.25],
				size: [
					[0, 0.3, 0.6],
					[1, 1.1, 1.7]
				],
				color: '#f2fbff',
				alpha: [
					[0, 0],
					[0.15, 0.55],
					[1, 0]
				],
				blend: 'alpha',
				lit: true
			}
		}
	]
}
const raft = (scale: number, fuse: boolean): UnitLook => ({
	height: 2.6 * scale,
	model: {
		src: 'harrowfell/powder_raft.glb',
		scale,
		clips: { rock: { scatter: true } },
		...(!fuse && { hide: ['fuse'] }),
		lights: [{ at: 'lamp', color: [1, 0.55, 0.25], intensity: 1.7, range: 8, flicker: 0.3 }]
	},
	loop: () => 'rock',
	damaged: [{ id: 'wake', below: 2, fx: wake }, ...(fuse ? [{ id: 'fuse', below: 2, fx: 'fuse-burns', at: 'fuse' }] : [])],
	death: { fx: [{ fx: 'splash' }], collapse: { look: 'sink' } },
	blood: false,
	shapes: [{ shape: 'box', size: [2.4, 0.8, 2.2], offset: [0, 0.4, 0], color: [0.42, 0.26, 0.2] }]
})

// ---- the people

/** What they are at where they stand: a clip of theirs */
const AT_WORK: Record<Work, string> = { mending: 'Hammering', splitting: 'Chop', cheering: 'Cheer' }

export const harborLooks: Record<string, UnitLook> = {
	greatlamp: {
		height: 25,
		model: tower(false),
		looks: { dark: tower(false), lit: tower(true) },
		mix: ['dark'],
		damaged: (entity) => (entity.look === 'lit' ? [...HURT, LIT] : HURT),
		death: { fx: [{ fx: falls }], collapse: { look: 'crumble', pieces: 60 } },
		blood: false,
		shapes: [{ shape: 'cylinder', size: [6, 20, 6], offset: [0, 10, 0], color: [0.86, 0.84, 0.78] }]
	},
	seawall: {
		height: 4.4,
		model: { src: 'harrowfell/harbor_wall.glb', scale: 1, turn: Math.PI },
		looks: {
			whole: { src: 'harrowfell/harbor_wall.glb', scale: 1, turn: Math.PI },
			broken: { src: 'harrowfell/harbor_wall_broken.glb', scale: 1, turn: Math.PI }
		},
		mix: ['whole'],
		damaged: [{ id: 'smoke', below: 0.7, fx: at([0, 2, 0], 'smoke') }],
		death: { fx: [{ fx: 'rubble-fall' }], collapse: { look: 'crumble', pieces: 40 } },
		blood: false,
		shapes: [{ shape: 'box', size: [6, 3.6, 1.8], offset: [0, 1.8, 0], color: [0.8, 0.77, 0.7] }]
	},
	powderraft: raft(1, true),
	landingraft: raft(1.15, false),
	seaarm: { ...looks.krakenarm, height: looks.krakenarm.height * 1.7, model: { ...looks.krakenarm.model!, scale: 1.7 } },
	campkeg: { ...setDownLooks.powderkeg, damaged: undefined },
	powderstore: {
		height: 6,
		model: { src: 'harrowfell/powder_store.glb', scale: 1, turn: Math.PI },
		damaged: [
			{ id: 'smoke', below: 0.6, fx: at([0, 3, 0], 'smoke') },
			{ id: 'fire', below: 0.3, fx: at([1, 1, -1.5], 'fire') }
		],
		death: { collapse: { look: 'explode', pieces: 60 }, strength: 2, pieces: { fx: 'smoke', share: 0.2 } },
		blood: false,
		shapes: [{ shape: 'box', size: [4.4, 3.6, 4.4], offset: [0, 1.8, 0], color: [0.5, 0.26, 0.2] }]
	},
	townsman: {
		...looks.netmender,
		loop: (entity, { walking }) => (walking ? undefined : AT_WORK[entity.look as Work])
	},
	harborfisher: townLooks.salt_villager_1,
	harborgran: townLooks.salt_villager_2,
	harborboy: townLooks.salt_villager_3
}
