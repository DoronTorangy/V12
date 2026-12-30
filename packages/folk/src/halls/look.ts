/**
 * How a building looks, from a few facts of it. The model is `public/models/folk/<id>.glb` with its relief beside the textures, both made by
 * `art/halls` (its `kit.py` says how, and names the points these facts speak of: `smoke1`, `fire1`, `light1`, `launch`, …). The rest is the same
 * for all of a race, so a race says it once and gets a maker of looks:
 *
 *   const brinehold = builders({ dust: '#cfd8d2', chips: '#d8c7a4', rising: [0.4, 1, 0.95], lamp: [0.55, 1, 0.92] })
 *   bloodpool: brinehold('bloodpool', { height: 3, cells: 2, lamps: ['light1'], gives: [{ fx: spray(0.4), at: 'water1' }] })
 *
 * What a building gives off all the time (`gives`) goes by the looks' `damaged`, as a stage that is always on: it stops as the building falls
 */
import type { AttackLook, DamagedStage, EntityView, FxDef, ModelLightDef, UnitLook } from '@v12-engine/client'
import { chips, cloud, hurtFire, hurtSmoke } from './effects'

type Rgb = [number, number, number]

/** What is one for all the buildings of a race */
export interface RaceStyle {
	/** The dust they go up and come down in */
	dust: string
	/** What flies from under a builder's tool */
	chips: string
	/** The glowing edge they grow from the ground with */
	rising: Rgb
	/** The colour of their lamps at night */
	lamp: Rgb
	/** The owner's cloth is painted worn: a dull grey takes the colour dull, and soot and mud on it keep their own (`ModelDef.teamWorn`) */
	worn?: boolean
	/** How much what shines by itself does so, by day and at night: 1 as it is painted */
	glow?: { day: number; night: number }
	/** What is left of one for a while: models `folk/<this><cells>.glb`, one for each size (2, 3 and 4 cells across). Nothing when left out */
	rubble?: string
	/** They are not built but born: their models have a `Birth`, played along with how far one is, up in five pushes, each with dust and this colour thrown up */
	born?: string
	/** What burns on one under a quarter of its health, for its size (1: three cells across): plain fire when left out */
	fire?: (size: number) => FxDef
}

/** What it gives off: an effect at a point of its model, or at each of several */
export interface Gives {
	fx: FxDef
	at: string | readonly string[]
	/** Only while it trains or finds something out, or only while it does not */
	while?: 'working' | 'idle'
}

/** The facts of one building */
export interface HallFacts {
	/** Metres to its top: its health bar is over that */
	height: number
	/** Cells across: 4 a hall, 3 most, 2 a tower */
	cells: number
	/** The points that give light at night, or its lights as they are */
	lamps?: readonly (string | ModelLightDef)[]
	gives?: readonly Gives[]
	/** The points smoke comes from under half its health, and fire under a quarter: `smoke1` and `fire1` when left out */
	smokes?: readonly string[]
	burns?: readonly string[]
	/** It has a `Work` clip, played while it trains or finds something out */
	works?: boolean
	/** A tower's: how it shoots */
	attack?: AttackLook
	/** The joint of a tower that turns to whom it shoots at, and how far it tips up and down to them, in radians */
	aims?: { joint: string; pitch: number }
	/** Anything else of its look, over all of this */
	more?: Partial<UnitLook>
}

/** The kit paints the owner's colour into the first four cells of the picture's last row */
const TEAM: [number, number][] = [
	[0, 3],
	[1, 3],
	[2, 3],
	[3, 3]
]
/** The files say what shines at a 250th of what it is, for the picture not to be lit twice (`SHINE` of `art/halls/glb.py`) */
const SHINE = 250

const QUARTER = Math.PI / 2
/** Buildings are put up by quarter turns: one first seen turned to its foe, or to whom it casts at, stands by the nearest */
const squarely = (faced: number) => Math.round(faced / QUARTER) * QUARTER

const working = (entity: EntityView) => entity.queue.length > 0

/** The ground heaves: a wall of dust, and what is thrown up with it */
const heave = (cells: number, dust: string, thrown: string): FxDef => ({
	parts: [...(cloud(cells, dust, 0.55).parts ?? []), ...(chips(thrown, dust).parts ?? [])]
})

/** The maker of a race's looks: a building's id and its facts */
export function builders(style: RaceStyle) {
	const { day, night } = style.glow ?? { day: 0.16, night: 0.8 }
	return (id: string, facts: HallFacts): UnitLook => {
		const { height, cells, lamps = [], gives = [], smokes = ['smoke1'], burns = ['fire1'] } = facts
		const size = cells / 3
		const hurt: DamagedStage[] = [
			{ id: 'smoke', below: 0.5, fx: hurtSmoke(size), at: smokes },
			{ id: 'fire', below: 0.25, fx: (style.fire ?? hurtFire)(size), at: burns }
		]
		const given = gives.map((one, i) => ({ stage: { id: `gives${i}`, below: 2, fx: one.fx, at: one.at } satisfies DamagedStage, while: one.while }))
		return {
			height: height + 0.4,
			model: {
				src: `folk/${id}.glb`,
				scale: 1,
				// (one put up faces 0, away from the camera: turned, its front is what the player sees)
				turn: Math.PI,
				team: TEAM,
				...(style.worn && { teamWorn: 1 }),
				glow: { day: day * SHINE, night: night * SHINE },
				material: { '*': { normalTexture: `folk/${id}_relief.webp` }, gloss: { specular: [0.42, 0.45, 0.46] } },
				clips: { Idle_A: { scatter: true } },
				lights: lamps.map((lamp) => (typeof lamp === 'string' ? { at: lamp, color: style.lamp, intensity: 1.1, range: 4 + cells } : lamp))
			},
			...(facts.works && { loop: (entity) => (working(entity) ? 'Work' : undefined) }),
			damaged: (entity) => [...hurt, ...given.filter((one) => !one.while || (one.while === 'working') === working(entity)).map((one) => one.stage)],
			construction: {
				...(style.born
					? {
							motion: 'none',
							clip: 'Birth',
							stages: [0, 0.2, 0.4, 0.6, 0.8].map((push) => ({ at: push, fx: heave(cells, style.dust, style.born!) }))
						}
					: {
							motion: 'reveal',
							revealColor: style.rising,
							revealEdge: 0.22,
							stages: [{ at: 0, fx: cloud(cells, style.dust, 0.5) }]
						}),
				working: { fx: chips(style.chips, style.dust) },
				done: { fx: cloud(cells, style.dust, 0.6) },
				cancelled: { look: 'sink', fx: cloud(cells, style.dust, 0.6) },
				upgrade: { motion: 'none', working: { fx: chips(style.chips, style.dust) }, done: { fx: cloud(cells * 1.2, style.dust) } }
			},
			death: {
				fx: [{ fx: cloud(cells * 1.2, style.dust, 1.3) }, { fx: cloud(cells * 0.7, style.dust), delay: 0.25, offset: [0, height * 0.3, 0] }],
				collapse: { look: 'crumble', pieces: 18 + cells * 8 },
				...(style.rubble && { remains: { model: `folk/${style.rubble}${cells}.glb`, time: 40, fade: 4 } })
			},
			blood: false,
			...(facts.attack && { attacks: [facts.attack] }),
			aim: { ...facts.aims, stands: squarely },
			shapes: [{ shape: 'box', size: [cells * 0.8, height * 0.6, cells * 0.8], offset: [0, height * 0.3, 0], color: 'team' }],
			...facts.more
		}
	}
}
