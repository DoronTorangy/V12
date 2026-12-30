/**
 * How the Windhollow's buildings look: a camp of hide and canvas in the wind. All but the hall come down onto a wain and go up again somewhere
 * else (`../buildings/packing`): a whirl of dust stands round them while they do, for the one to be gone and the other there as it settles
 */
import type { EntityView, FxDef, ModelDef, ParticleDef, UnitLook } from '@v12-engine/client'
import type { EffectName } from '../effects'
import { cloud, motes, steam } from './effects'
import { builders, type HallFacts } from './look'

const DUST = '#dcc79c'
const windhollow = builders({ dust: DUST, chips: '#d9a45c', rising: [1, 0.78, 0.36], lamp: [1, 0.74, 0.4], glow: { day: 0.14, night: 0.9 } })

const PUFF = {
	texture: 'puff',
	blend: 'alpha',
	angle: [0, 6.28],
	lit: false
} as const satisfies ParticleDef

/** Dust and torn grass going round and up, `cells` across, until the cast is over; what is in the air then hides the change */
const whirl = (cells: number): FxDef => ({
	parts: [
		{
			particles: {
				...PUFF,
				shape: { type: 'cylinder', radius: cells * 0.5, height: cells * 0.5 },
				rate: 30 + cells * 16,
				lifetime: [0.9, 1.6],
				speed: [0.3, 0.9],
				size: [
					[0, cells * 0.2, cells * 0.3],
					[1, cells * 0.5, cells * 0.75]
				],
				color: DUST,
				alpha: [
					[0, 0],
					[0.15, 0.85],
					[0.6, 0.6],
					[1, 0]
				],
				rotation: [-1.4, -0.4],
				noise: 0.5,
				wind: 0.5
			}
		},
		{
			particles: {
				...PUFF,
				texture: 'fx/smoke.png',
				fallback: 'puff',
				flipbook: { columns: 4, rows: 2, fps: 0, random: true },
				shape: { type: 'cylinder', radius: cells * 0.5, height: cells * 0.5 },
				rate: 10 + cells * 8,
				lifetime: [0.9, 1.6],
				speed: [0.3, 0.9],
				size: [
					[0, cells * 0.2, cells * 0.3],
					[1, cells * 0.5, cells * 0.75]
				],
				color: '#fff0cc',
				alpha: [
					[0, 0],
					[0.15, 0.6],
					[0.6, 0.4],
					[1, 0]
				],
				rotation: [-1.4, -0.4],
				noise: 0.5,
				wind: 0.5
			}
		},
		{
			particles: {
				texture: 'square',
				shape: { type: 'cylinder', radius: cells * 0.5, height: cells * 0.3 },
				rate: 10 + cells * 5,
				lifetime: [0.8, 1.5],
				speed: [1.2, 2.6],
				size: [
					[0, 0.05, 0.1],
					[1, 0.03]
				],
				color: '#c9a043',
				alpha: [
					[0, 1],
					[0.8, 1],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-9, 9],
				noise: { strength: 2.2, scale: 0.8 },
				gravity: 1,
				blend: 'alpha',
				lit: true
			}
		}
	]
})

/** What its wheels throw up behind it */
const TRAIL: FxDef = {
	priority: -1,
	range: 40,
	parts: [
		{
			particles: {
				...PUFF,
				shape: { type: 'box', size: [1.4, 0.05, 0.3] },
				rate: 18,
				lifetime: [0.7, 1.2],
				speed: [0.2, 0.5],
				size: [
					[0, 0.2, 0.3],
					[1, 0.7, 1]
				],
				color: DUST,
				alpha: [
					[0, 0],
					[0.2, 0.8],
					[1, 0]
				],
				wind: 0.5
			}
		}
	]
}

/** Sparks off the grindstone */
const SPARKS: FxDef = {
	priority: -1,
	range: 40,
	parts: [
		{
			particles: {
				texture: 'soft',
				shape: { type: 'cone', radius: 0.03, angle: 0.5 },
				direction: [-1, 0.55, 0],
				rate: 34,
				lifetime: [0.25, 0.5],
				speed: [1.8, 3.4],
				size: [
					[0, 0.035, 0.06],
					[1, 0.015]
				],
				color: '#ffc46a',
				alpha: [
					[0, 1],
					[1, 0]
				],
				gravity: 7,
				billboard: 'stretched'
			}
		}
	]
}

/** Thin streaks of wind and a feather's worth of light, blown from the wheel over the camp */
const BREEZE: FxDef = {
	priority: -1,
	range: 40,
	parts: [
		{
			particles: {
				texture: 'soft',
				shape: { type: 'sphere', radius: 1.3 },
				direction: [1, 0.05, 0.1],
				spread: 0.12,
				rate: 5,
				lifetime: [1.1, 1.8],
				speed: [2.6, 4],
				size: [
					[0, 0.02],
					[0.4, 0.05, 0.08],
					[1, 0.02]
				],
				color: '#eaf6ff',
				alpha: [
					[0, 0],
					[0.3, 0.5],
					[1, 0]
				],
				billboard: 'stretched',
				noise: 0.4,
				prewarm: 1.5
			}
		}
	]
}

const stands = ({ pos, prevPos }: EntityView) => Math.hypot(pos.x - prevPos.x, pos.z - prevPos.z) < 0.005
/** Coming down or going up: the only thing a building of theirs is ever told to do, and the only thing a wain does without going anywhere */
const changing = (entity: EntityView) => (entity.state.own ? entity.state.own.order === 'cast' : !!entity.state.busy) && stands(entity)

/** A look with the whirl of dust round it while it changes, and dust behind it while it goes */
function inDust(look: UnitLook, cells: number): UnitLook {
	const { damaged } = look
	const dust = { id: 'whirl', below: 2, fx: whirl(cells) }
	const trail = { id: 'trail', below: 2, fx: TRAIL, at: 'dust1' }
	return {
		...look,
		damaged: (entity, health) => {
			const stages = (typeof damaged === 'function' ? damaged(entity, health) : damaged) ?? []
			if (!stands(entity)) return [...stages, trail]
			return changing(entity) ? [...stages, dust] : stages
		}
	}
}

/** What its model says besides, over what the maker of looks gave it */
const modelled = (look: UnitLook, more: Partial<ModelDef>): UnitLook => ({ ...look, model: { ...(look.model as ModelDef), ...more } })

/** One that packs up and walks: comes down with its `Pack` clip in a whirl of dust */
function pitched(id: string, facts: HallFacts): UnitLook {
	const look = windhollow(id, { ...facts, more: { ...facts.more, casts: { packup: { clip: 'Pack' } } } })
	// (a clip is timed about its `hit`: down as the cast is over, the tower's bolt gone as its blow is dealt)
	const clips = {
		Idle_A: { scatter: true },
		Pack: { marks: [{ name: 'hit', at: 1 }] },
		...(facts.attack && { Attack: { marks: [{ name: 'hit', at: 0.21 }] } })
	}
	return inDust(modelled(look, { clips }), facts.cells)
}

/** How far round each mast has come, in radians, from looking at the player to looking at its foe */
const HEARTH = steam('#d9d2c6', 0.8, 3)

export const WINDHOLLOW: Record<string, UnitLook> = {
	hidehall: windhollow('hidehall', {
		height: 5.3,
		cells: 4,
		lamps: ['light1', 'light2'],
		gives: [{ fx: HEARTH, at: 'fire1' }],
		smokes: ['smoke1', 'fire3'],
		burns: ['fire2', 'fire3']
	}),
	stormhall: windhollow('stormhall', {
		height: 7.3,
		cells: 4,
		lamps: ['light1', 'light2', 'light3'],
		gives: [{ fx: HEARTH, at: 'fire1' }],
		smokes: ['smoke2', 'fire3'],
		burns: ['fire2', 'fire3', 'smoke2']
	}),
	thunderseat: windhollow('thunderseat', {
		height: 9.7,
		cells: 4,
		lamps: ['light1', 'light2', 'light3'],
		gives: [{ fx: HEARTH, at: 'fire1' }],
		smokes: ['smoke2', 'fire4', 'fire3'],
		burns: ['fire2', 'fire4', 'fire3']
	}),
	carrioncart: pitched('carrioncart', { height: 3.3, cells: 2, gives: [{ fx: motes('#e8c860', 0.8, 2, 0.7), at: 'smoke1' }] }),
	bloodingring: pitched('bloodingring', { height: 3.6, cells: 3, works: true, smokes: ['smoke1', 'smoke2'], burns: ['fire1', 'fire2'] }),
	skyburial: pitched('skyburial', {
		height: 5.7,
		cells: 3,
		lamps: [{ at: 'light1', color: [0.5, 0.8, 1], intensity: 1.6, range: 8 }],
		gives: [{ fx: motes('#a8e4ff', 0.6, 7), at: 'storm1' }],
		burns: ['fire1', 'fire2']
	}),
	bonecarver: pitched('bonecarver', {
		height: 5.2,
		cells: 3,
		works: true,
		gives: [{ fx: SPARKS, at: 'spark1', while: 'working' }],
		burns: ['fire1', 'fire2']
	}),
	skindrum: pitched('skindrum', {
		height: 4.8,
		cells: 3,
		works: true,
		lamps: ['light1', 'light2'],
		gives: [{ fx: motes('#ffe2a0', 0.9, 8), at: 'beat1', while: 'working' }],
		burns: ['fire1', 'fire2']
	}),
	vultureroost: pitched('vultureroost', { height: 6.3, cells: 3, burns: ['fire1', 'fire2', 'fire3'] }),
	breakingpen: pitched('breakingpen', { height: 3, cells: 3, lamps: ['light1'], smokes: ['smoke1', 'smoke2'], burns: ['fire1', 'fire2'] }),
	impaler: pitched('impaler', {
		height: 5.6,
		cells: 2,
		attack: {
			clip: 'Attack',
			from: 'launch',
			shot: {
				model: 'folk/bolt_shot.glb',
				size: 1.9,
				arc: 0.03,
				spin: { roll: 1 },
				from: 'launch',
				fx: 'streak-storm' satisfies EffectName,
				impact: 'blast-bolt' satisfies EffectName
			},
			launch: 'twang-steel' satisfies EffectName
		},
		aims: { joint: 'bow', pitch: 0.45 }
	}),
	howlingmast: pitched('howlingmast', { height: 5.9, cells: 2, gives: [{ fx: BREEZE, at: 'wind1' }] }),
	/** What they are on the move. It goes up again in the same dust it came down in */
	packwain: inDust(
		modelled(
			windhollow('packwain', {
				height: 3.3,
				cells: 2,
				lamps: ['light1'],
				more: {
					construction: undefined,
					death: { fx: [{ fx: cloud(2, DUST) }], collapse: { look: 'crumble', pieces: 24 } }
				}
			}),
			// (it goes the way it faces, so its front is not turned back to the player; its wheels go round once in a
			// `Walking_A` of 1.2 seconds: 2.76 cells)
			{ turn: 0, animations: { walk: 'Walking_A' }, stride: 2.3 }
		),
		3
	)
}
