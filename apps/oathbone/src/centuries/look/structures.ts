/**
 * How what stands on the field looks: towers, gatehouses, cores, the trader, and the things of the objectives. The models are
 * `public/models/centuries`, made by `art/centuries`. What both sides have is told apart by its outline and its light, warm gold or cold blue,
 * whatever the colours of the teams are: those are on cloth alone
 */
import type { EntityView, FxDef, ModelDef, ShotDef, UnitLook } from '@v12-engine/client'
import { builders, effects, flames, type HallFacts, motes, steam } from 'folk/view'
import { type Side, SIDES } from '../numbers'
import { CORE, CORE_TOWER, GATEHOUSE, SHOP, TOWER } from '../units'

type Rgb = [number, number, number]
const GOLD: Rgb = [1, 0.66, 0.28]
const PALE: Rgb = [0.42, 0.7, 1]
const SEA: Rgb = [0.4, 0.95, 0.8]
const RED: Rgb = [1, 0.3, 0.14]

const sideOf = (owner: number): Side => (owner === SIDES.forsworn.keeper ? 'forsworn' : 'sworn')

/**
 * What stands has a clip, so the client takes it for somebody and lights it as the heroes are (`units.standOut`), which bleaches stone and
 * glass: painted this much darker here, with hardly an edge of light
 */
const STILL = { color: [0.56, 0.56, 0.56] as Rgb, rim: { color: [0.72, 0.84, 1] as Rgb, strength: 0.12, width: 0.2 } }

/** The halls' maker of looks says `folk/…` for where things lie: these lie beside them, in a folder of their own */
const mine = (path: string) => path.replace(/^folk\//, 'centuries/')
function ours(look: UnitLook, side: Side = 'sworn'): UnitLook {
	const model = look.model as ModelDef
	const relief = model.material!['*']
	const { remains, ...death } = look.death as Exclude<UnitLook['death'], string | undefined> & { remains?: { model: string } }
	return {
		...look,
		model: {
			...model,
			src: mine(model.src),
			// (a deep colour: the night's own light and the lamp's come on top of it)
			glow: { day: 0.07 * 250, night: 0.55 * 250, color: side === 'sworn' ? [0.95, 0.72, 0] : [0.1, 0.42, 1] },
			material: { ...model.material, '*': { ...relief, ...STILL, normalTexture: mine(relief.normalTexture as string) } }
		},
		death: { ...death, ...(remains && { remains: { ...remains, model: mine(remains.model), time: 900 } }) } as UnitLook['death'],
		// (dark while it loads, and it never turns to whom it shoots at)
		shapes: [{ shape: 'box', size: [1, 1, 1], offset: [0, 0.5, 0], color: [0.1, 0.1, 0.1] }],
		aim: { stands: 0 }
	}
}

const MAKERS = {
	sworn: builders({
		dust: '#8d7c66',
		chips: '#8a7458',
		rising: GOLD,
		lamp: GOLD,
		worn: true,
		glow: { day: 0.07, night: 0.55 },
		rubble: 'sworn_rubble'
	}),
	forsworn: builders({
		dust: '#7c8594',
		chips: '#9aa4b2',
		rising: PALE,
		lamp: PALE,
		worn: true,
		glow: { day: 0.07, night: 0.55 },
		rubble: 'forsworn_rubble'
	})
}

/** The dust one comes down in: thick at once, for a whole tower goes to pieces behind it, and slow to settle */
const dustfall = (wide: number, high: number, color: string): FxDef => ({
	parts: [
		{
			particles: {
				texture: 'puff',
				shape: { type: 'box', size: [wide * 0.6, high * 0.8, wide * 0.6] },
				direction: [0, 0.4, 0],
				spread: 1,
				bursts: [{ at: 0, count: 34 }],
				lifetime: [0.9, 2.4],
				speed: [0.5, 2.4],
				size: [
					[0, 0.5 * wide, 0.8 * wide],
					[1, 1 * wide, 1.5 * wide]
				],
				color,
				alpha: [
					[0, 0.75],
					[0.3, 0.55],
					[1, 0]
				],
				angle: [0, 6.28],
				blend: 'alpha',
				wind: 0.3,
				lit: true
			}
		}
	]
})
/** Dark smoke off one that is hurt, seen from as far as the field is played */
const smoulder = (size: number): FxDef => ({
	priority: -1,
	range: 60,
	parts: [
		{
			particles: {
				texture: 'puff',
				shape: { type: 'sphere', radius: 0.25 * size },
				direction: [0, 1, 0],
				rate: 7,
				lifetime: [1.8, 3],
				speed: [0.8, 1.5],
				size: [
					[0, 0.5 * size, 0.7 * size],
					[1, 1.7 * size, 2.3 * size]
				],
				color: '#8a8178',
				alpha: [
					[0, 0],
					[0.15, 0.75],
					[1, 0]
				],
				angle: [0, 6.28],
				blend: 'alpha',
				wind: 0.8,
				noise: 0.25,
				prewarm: 1
			}
		}
	]
})

/** Fire on one that will not stand much longer */
const ablaze = (size: number): FxDef => ({ priority: -1, range: 60, parts: [flames(size), ...motes('#ffae3a', 0.3 * size, 8, 1.2).parts!] })

/** The Forsworn's fire: the folk's pale one, given their blue */
const cold = (size: number, rate = 5): FxDef => ({
	priority: -1,
	range: 60,
	detail: { full: 30, far: 60, least: 0.4 },
	parts: [
		flames(
			size,
			[
				[0.75, 1.0, 1.35, 1],
				[0.3, 0.6, 1.2, 1],
				[0.08, 0.2, 0.6, 1]
			],
			'palefire',
			rate
		),
		...motes('#7fb8ff', 0.3 * size, 6, 0.9).parts!
	]
})
/** What rises off the Sworn's lanterns */
const warm = (size: number): FxDef => motes('#ffb648', 0.45 * size, 7, 1.1)

const dustOf = { sworn: '#a08a6e', forsworn: '#8c96a6' }
const glowOf = { sworn: GOLD, forsworn: PALE }

/** One thing of both sides: the facts of each, and what is one for both */
function both(height: number, cells: number, of: Record<Side, [id: string, facts: Partial<HallFacts>]>, more: Partial<UnitLook> = {}): UnitLook {
	const made = Object.fromEntries(
		Object.entries(of).map(([side, [id, facts]]) => [
			side,
			ours(MAKERS[side as Side](id, { height, cells, burns: ['fire1', 'fire2'], ...facts }), side as Side)
		])
	) as Record<Side, UnitLook>
	const look = ({ owner }: EntityView) => made[sideOf(owner)]
	return {
		...made.sworn,
		looks: { sworn: made.sworn.model!, forsworn: made.forsworn.model! },
		mix: ['sworn'],
		modelFor: (entity) => look(entity).model,
		damaged: (entity, health) => {
			const { damaged } = look(entity)
			const stages = typeof damaged === 'function' ? damaged(entity, health) : damaged
			// (the halls' smoke is thin, and lost on a land as dark as this)
			return stages?.map((stage) => ({
				...stage,
				...(stage.id === 'smoke' && { fx: smoulder(0.5 + cells / 3) }),
				...(stage.id === 'fire' && { fx: ablaze(1.2 + cells * 0.6) })
			}))
		},
		onDeath: (entity) => {
			const dust = dustOf[sideOf(entity.owner)]
			return {
				...(look(entity).death as object),
				fx: [
					{ fx: dustfall(cells * 1.2, height, dust), offset: [0, height * 0.4, 0] },
					{ fx: dustfall(cells * 1.6, 1, dust), delay: 0.5, offset: [0, 0.5, 0] }
				],
				collapse: { look: 'crumble', time: 1, pieces: 18 + cells * 8 }
			}
		},
		...more
	}
}

const shot = (fx: keyof typeof effects, impact: keyof typeof effects): ShotDef => ({
	size: 0.5,
	arc: 0.05,
	from: 'launch',
	fx: { fx: effects[fx], scale: 1.9 },
	impact: { fx: effects[impact], scale: 1.5 }
})
const SHOTS: Record<Side, ShotDef> = { sworn: shot('orb-amber', 'hit-amber'), forsworn: shot('orb-cold', 'hit-cold') }
const shoots: Partial<UnitLook> = {
	attacks: [{ clip: 'Attack', from: 'launch' }],
	shotFor: ({ owner }) => SHOTS[sideOf(owner)]
}
const lamp = (side: Side, at: string, range: number, intensity = 0.55) => ({
	at,
	color: glowOf[side],
	intensity: side === 'forsworn' ? intensity * 0.45 : intensity,
	range
})

/** A core does not just fall: its light goes out over the whole base */
const bursts = (color: string, dust: string) => [
	{ fx: dustfall(5, 6, dust), offset: [0, 3, 0] as Rgb },
	{
		fx: { parts: [...dustfall(3, 4, color).parts!, { light: { color, intensity: 5, range: 26, fade: 1.6 } }] } satisfies FxDef,
		offset: [0, 4, 0] as Rgb
	},
	{ fx: motes(color, 2.4, 60, 2.2), offset: [0, 2, 0] as Rgb },
	{ fx: dustfall(7, 2, dust), delay: 0.6, offset: [0, 1, 0] as Rgb }
]
const core = both(7.6, 4, {
	sworn: [
		'sworn_core',
		{
			lamps: [lamp('sworn', 'light1', 16, 0.8), lamp('sworn', 'light2', 7)],
			gives: [
				{ fx: warm(2.4), at: 'ember1' },
				{ fx: warm(1), at: 'ember2' }
			]
		}
	],
	forsworn: [
		'forsworn_core',
		{ lamps: [lamp('forsworn', 'light1', 16, 0.8), lamp('forsworn', 'light2', 7)], gives: [{ fx: cold(3, 6), at: 'ember1' }] }
	]
})

/** A thing that only stands there, or hangs in the air */
function thing(
	id: string,
	height: number,
	more: Partial<UnitLook> & { gives?: FxDef; lamp?: [Rgb, number, number?]; glow?: number; still?: boolean; turn?: number; scale?: number } = {}
): UnitLook {
	const { gives, lamp: lit, glow = 0.6, still, turn = 0, scale = 1, ...rest } = more
	return {
		height,
		blood: false,
		model: {
			src: `centuries/${id}.glb`,
			scale,
			turn: Math.PI + turn,
			glow: { day: glow * 30, night: glow * 150 },
			material: { '*': { ...STILL, normalTexture: `centuries/${id}_relief.webp` }, gloss: { specular: [0.42, 0.45, 0.46] } },
			clips: { Idle_A: { scatter: true } },
			...(lit && { lights: [{ at: 'light1', color: lit[0], range: lit[1], intensity: lit[2] ?? 0.6 }] })
		},
		...(gives && { damaged: [{ id: 'gives', below: 2, fx: gives, at: 'ember1' }] }),
		shapes: [],
		...(!still && { aim: { stands: 0 } }),
		...rest
	}
}

/** A wind one can see: pale streaks that run up, and dust in them */
const HEADWIND: FxDef = {
	parts: [
		{
			particles: {
				texture: 'soft',
				shape: { type: 'box', size: [0.5, 0.2, 0.9] },
				direction: [0, 1, 0],
				spread: 0.1,
				rate: 26,
				lifetime: [0.35, 0.7],
				speed: [3, 5.2],
				size: [
					[0, 0.1],
					[0.4, 0.2, 0.32],
					[1, 0.05]
				],
				color: '#dff4ff',
				alpha: [
					[0, 0],
					[0.25, 1],
					[1, 0]
				],
				billboard: 'stretched',
				noise: 0.5
			}
		},
		{
			particles: {
				texture: 'puff',
				shape: { type: 'box', size: [0.4, 0.1, 0.9] },
				direction: [0, 1, 0],
				rate: 12,
				lifetime: [0.5, 0.9],
				speed: [1.2, 2.6],
				size: [
					[0, 0.4, 0.6],
					[1, 1, 1.5]
				],
				color: '#c9dce6',
				alpha: [
					[0, 0],
					[0.3, 0.55],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-3, 3],
				blend: 'alpha',
				lit: true
			}
		}
	]
}
/** The three arches stand in a row along the river, which runs from corner to corner */
const ACROSS = Math.PI / 4
/** What stands in the door once it is open: it goes in, not out */
const OPEN_DOOR: FxDef = {
	range: 70,
	parts: [
		...steam('#7a1a10', 1.3, 8).parts!,
		...motes('#ff6a3a', 1, 22, 1.5).parts!,
		flames(
			1.1,
			[
				[1.3, 0.5, 0.3, 1],
				[1.1, 0.25, 0.12, 1],
				[0.4, 0.05, 0.04, 1]
			],
			'palefire',
			5
		)
	]
}

export const structures: Record<string, UnitLook> = {
	[TOWER]: both(
		7,
		2,
		{
			sworn: ['sworn_tower1', { lamps: [lamp('sworn', 'light1', 9)], gives: [{ fx: warm(1), at: 'ember1' }] }],
			forsworn: ['forsworn_tower1', { lamps: [lamp('forsworn', 'light1', 9)], gives: [{ fx: cold(1.5), at: 'ember1' }] }]
		},
		shoots
	),
	[CORE_TOWER]: both(
		7.2,
		2,
		{
			sworn: ['sworn_tower2', { lamps: [lamp('sworn', 'light1', 10)], gives: [{ fx: warm(1.2), at: 'ember1' }] }],
			forsworn: ['forsworn_tower2', { lamps: [lamp('forsworn', 'light1', 10)], gives: [{ fx: cold(1.8), at: 'ember1' }] }]
		},
		shoots
	),
	[GATEHOUSE]: both(5, 3, {
		sworn: ['sworn_gate', { lamps: [lamp('sworn', 'light1', 8), lamp('sworn', 'light2', 8)], gives: [{ fx: warm(0.8), at: ['ember1', 'ember2'] }] }],
		forsworn: ['forsworn_gate', { lamps: [lamp('forsworn', 'light1', 9), lamp('forsworn', 'light2', 5)], gives: [{ fx: cold(1.6), at: 'ember1' }] }]
	}),
	[CORE]: {
		...core,
		onDeath: (entity, death) => {
			const sworn = sideOf(entity.owner) === 'sworn'
			return {
				...(core.onDeath!(entity, death) as object),
				fx: bursts(sworn ? '#ffb648' : '#7fb8ff', dustOf[sworn ? 'sworn' : 'forsworn']),
				collapse: { look: 'explode', pieces: 60 }
			}
		}
	},
	[SHOP]: {
		...ours(MAKERS.sworn('shop', { height: 3.4, cells: 2, lamps: [lamp('sworn', 'light1', 6)], gives: [{ fx: warm(0.5), at: 'ember1' }] })),
		onDeath: undefined
	},
	'rc.shard': thing('staple_shard', 1.1, { gives: motes('#ff8a3a', 0.25, 4, 0.6), still: true }),
	'rc.deadtree': thing('dead_tree', 3.2, { gives: motes('#a8d84a', 0.5, 3, 0.7), vary: { scale: 0.15, lean: 0.05 } }),
	'rc.burrtrap': thing('burr_trap', 0.6),
	'rc.candle': thing('watch_candle_1', 1.1, { gives: motes('#ffc46a', 0.12, 3, 0.6), lamp: [GOLD, 4.5] }),
	'rc.candle.far': thing('watch_candle_2', 1.5, { gives: motes('#8affe0', 0.16, 4, 0.7), lamp: [SEA, 6] }),
	'rc.lantern': thing('harbour_lantern', 2.7, { gives: warm(0.7), lamp: [GOLD, 9, 0.9] }),
	'rc.lamp': thing('dusk_lamp', 1.6, { gives: motes('#a8ffe0', 0.5, 8), lamp: [SEA, 8, 0.9], glow: 0.8 }),
	'rc.mast': thing('iron_mast', 5, { gives: motes('#a8ccff', 0.35, 6, 0.9), lamp: [PALE, 6, 0.8] }),
	'rc.wreck': { ...thing('wreck', 1.1), model: { src: 'harrowfell/rowboat_broken.glb', scale: 0.95, fileColours: true } },
	'rc.bone': thing('oathbone', 2.3, { gives: { ...motes('#ffe08a', 0.6, 16, 1.4), range: 90 }, lamp: [GOLD, 9, 1], glow: 0.9 }),
	'rc.arch': thing('last_door_broken', 4, { turn: ACROSS }),
	'rc.arch.lit': thing('last_door_lit', 5.4, {
		// (it stands about what is left of the broken one; shut, it is gone at once)
		scale: 1.05,
		death: {
			none: true,
			fx: [
				{ fx: dustfall(2, 3, '#7a1a10'), offset: [0, 1.5, 0] },
				{ fx: motes('#ff6a3a', 1.4, 40, 1.8), offset: [0, 1.5, 0] }
			]
		},
		turn: ACROSS,
		gives: OPEN_DOOR,
		lamp: [RED, 13, 1.4],
		glow: 0.8
	}),
	'rc.altar': thing('altar', 1.9, { gives: motes('#ffc46a', 0.9, 7), lamp: [GOLD, 6] }),
	'rc.windwall': { height: 2, blood: false, shapes: [], damaged: [{ id: 'wind', below: 2, fx: HEADWIND }] }
}

/** Their painted pictures, by type, for the plate of whatever the player looks at (`art/centuries/icons.py`); `<type>.forsworn` is the other side's */
const painted = (name: string) => `images/icons/centuries/${name}.webp`
export const structurePictures: Record<string, string> = {
	[TOWER]: painted('sworn_tower1'),
	[`${TOWER}.forsworn`]: painted('forsworn_tower1'),
	[CORE_TOWER]: painted('sworn_tower2'),
	[`${CORE_TOWER}.forsworn`]: painted('forsworn_tower2'),
	[GATEHOUSE]: painted('sworn_gate'),
	[`${GATEHOUSE}.forsworn`]: painted('forsworn_gate'),
	[CORE]: painted('sworn_core'),
	[`${CORE}.forsworn`]: painted('forsworn_core'),
	[SHOP]: painted('shop'),
	'rc.shard': painted('staple_shard'),
	'rc.deadtree': painted('dead_tree'),
	'rc.burrtrap': painted('burr_trap'),
	'rc.candle': painted('watch_candle_1'),
	'rc.candle.far': painted('watch_candle_2'),
	'rc.lantern': painted('harbour_lantern'),
	'rc.lamp': painted('dusk_lamp'),
	'rc.mast': painted('iron_mast'),
	'rc.wreck': painted('wreck'),
	'rc.bone': painted('oathbone'),
	'rc.arch': painted('last_door_broken'),
	'rc.arch.lit': painted('last_door_lit'),
	'rc.altar': painted('altar')
}
/** The picture of one that stands there: a tower's is its own side's */
export const pictureOf = (type: string, owner: number): string | undefined => structurePictures[`${type}.${sideOf(owner)}`] ?? structurePictures[type]
