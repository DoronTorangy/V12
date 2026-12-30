/**
 * How the units on the renderer (`lite/units`) die, what they play as they swing, cast and work, and how a building
 * goes up: their looks and timings, what plays in what order, the marks told and the matrices of a fall pinned where
 * they were checked against the old client's (snapshots), and the view itself on a renderer that draws nothing, with
 * the engine's fixture game
 */
import { LocalSession, underConstruction } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import type { EntityView, StateChanges } from '#client/client/GameState'
import { GameState } from '#client/client/GameState'
import type { CastLook, DeathEvent, ModelDef } from '#client/client/looks'
import { act, type Acting, attack, casting } from '#client/lite/units/actions'
import { Animator } from '#client/lite/units/Animator'
import { ClipTurns, nextClip } from '#client/lite/units/attackLooks'
import { bakeClips, bakedNames, BakedAnimator } from '#client/lite/units/bake'
import { risesPosed, risingOf, scrubbedFrame, stageAt, StageModels, stageNodes } from '#client/lite/units/construction'
import {
	beginDeath,
	bodyGoes,
	cancelledLook,
	collapseOf,
	CORPSE_TIME,
	DEATH_TIME,
	deathLookOf,
	type Dead,
	SINK_TIME,
	stepDeath
} from '#client/lite/units/deaths'
import { clipsOnto, parseSkinnedGlb } from '#client/lite/units/gltfSkin'
import type { Placement, UnitVisual } from '#client/lite/units/looks'
import { placementInto, toppledInto } from '#client/lite/units/place'
import { type ClipPlayer, maskBonesOf, maskOf, Skeleton } from '#client/lite/units/skeleton'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { art, keptRenderer } from './liteUnitsStage'

const knight = parseSkinnedGlb(art('characters/models/characters/knight.glb'))
const { rig } = knight
const clips = new Map(clipsOnto(art('characters/models/characters/rig_medium_clips.glb'), rig).map((clip) => [clip.name, clip]))

const placed = (): Placement => ({ x: 4, y: 1, z: 6, yaw: 0.7, pitch: 0, roll: 0, sx: 1, sy: 1, sz: 1 })
const entityOf = (fields: Partial<EntityView> = {}): EntityView => ({ id: 7, isUnit: true, scale: 1, def: { radius: 0.5 }, ...fields }) as EntityView
const death = (fields: Partial<DeathEvent> = {}): DeathEvent => ({ type: 'death', id: 7, attack: true, ...fields })

describe('how a death looks, as the client works it out', () => {
	const looks: Pick<UnitVisual, 'death' | 'onDeath' | 'shatter' | 'debris'>[] = [
		{},
		{ death: 'none' },
		{ death: 'keep' },
		{ death: 'shatter' },
		{ shatter: 9 },
		{ death: { clip: 'Death_B', corpse: { lie: 1, fade: 2 }, how: { burnt: { clip: 'Death_C_Skeletons', corpse: { lie: 0.5 } } } } },
		{ death: { collapse: 'topple' }, onDeath: (_entity, event) => (event.crit ? { collapse: { look: 'sink', time: 3 } } : undefined) },
		{ death: { collapse: { look: 'crumble', time: 1.8, pieces: 12 } }, onDeath: () => 'fall' }
	]
	const events = [death(), death({ how: 'burnt' }), death({ crit: true }), death({ reason: 'cancelled' })]

	it('resolves the look from the type, its code, the game and the death’s how', () => {
		const game = (_entity: EntityView, event: DeathEvent) => (event.how === 'burnt' ? ({ fx: 'fire' } as const) : undefined)
		for (const look of looks)
			for (const event of events)
				for (const decides of [undefined, game]) {
					const ours = deathLookOf(look, entityOf(), event, decides)
					expect({ look: ours, collapse: collapseOf(ours) }).toMatchSnapshot()
				}
	})

	it('folds a construction called off into the ground, sinks it, or dies its look', () => {
		const visual = { death: { collapse: 'topple' as const } }
		expect(cancelledLook(undefined, visual, entityOf(), death({ reason: 'cancelled' }))).toBeUndefined()
		expect(cancelledLook({}, visual, entityOf(), death())).toBeUndefined()
		expect(cancelledLook({}, visual, entityOf(), death({ reason: 'cancelled' }))).toEqual({ collapse: { look: 'sink', time: 0.6 } })
		expect(cancelledLook({ look: 'sink', sound: 'thud' }, visual, entityOf(), death({ reason: 'cancelled' }))).toEqual({
			sound: 'thud',
			collapse: 'sink'
		})
		expect(cancelledLook({ look: 'none' }, visual, entityOf(), death({ reason: 'cancelled' }))).toEqual({ none: true })
	})
})

describe('a death frame by frame', () => {
	const corpses = new Set<number>()

	/** Moved by the frames until it is gone: its matrix and share each frame (a few of them pinned), and how long it took */
	const sideBySide = (
		visual: UnitVisual,
		entity: EntityView,
		body: 'unit' | 'building' | undefined,
		event: DeathEvent,
		dts: () => number,
		yaw = 0.7
	) => {
		const look = deathLookOf(visual, entity, event)
		const ours: Dead = { entity, visual, place: { ...placed(), yaw } }
		ours.dying = beginDeath(ours, look, !!body, event)
		const matrix = new Float32Array(16)
		const seen: number[][] = []
		let seconds = 0
		let frames = 0
		for (;;) {
			const dt = dts()
			seconds += dt
			frames++
			ours.dying!.time += dt
			const here = stepDeath(ours, dt, corpses.has(entity.id))
			if (ours.dying!.topple) toppledInto(matrix, 0, ours.place, ours.dying!.topple.x, ours.dying!.topple.z, ours.dying!.topple.angle)
			else placementInto(matrix, 0, ours.place)
			if (frames % 20 === 1) seen.push([...matrix, ours.dying!.share ?? 1].map((value) => Math.round(value * 1e4) / 1e4))
			if (!here || frames > 5000) break
		}
		expect(seen).toMatchSnapshot()
		return { seconds, frames, ours }
	}
	const steady = () => 1 / 60
	const uneven = () => {
		let i = 0
		return () => [0.016, 0.034, 0.008, 0.05][i++ % 4]
	}

	it('what has no model shrinks to two fifths and sinks, in 0.35 of a second', () => {
		const visual = { height: 1.8, shapes: [] } as UnitVisual
		const { seconds, ours } = sideBySide(visual, entityOf({ scale: 1.2 }), undefined, death(), steady)
		expect(seconds).toBeGreaterThanOrEqual(DEATH_TIME)
		expect(seconds).toBeLessThan(DEATH_TIME + 1 / 60 + 1e-9)
		expect(ours.place.sx).toBeCloseTo(0.4 * 1.2, 5)
		sideBySide(visual, entityOf(), undefined, death(), uneven())
	})

	it('a unit with a model lies until 2.5 seconds after it died, then sinks over 1.5: by its look’s own times where it has them', () => {
		const visual = { height: 2, shapes: [] } as UnitVisual
		const fallen = sideBySide(visual, entityOf(), 'unit', death(), steady)
		expect(fallen.seconds).toBeGreaterThanOrEqual(CORPSE_TIME + SINK_TIME)
		expect(fallen.seconds).toBeLessThan(CORPSE_TIME + SINK_TIME + 2 / 60)
		// it sank by its height, from where it lay
		expect(fallen.ours.place.y).toBeCloseTo(1 - 2, 1)
		const own = { ...visual, death: { corpse: { lie: 1, sink: 0.5 } } } as UnitVisual
		expect(sideBySide(own, entityOf(), 'unit', death(), uneven()).seconds).toBeCloseTo(1.5, 1)
		const fades = { ...visual, death: { corpse: { lie: 0.5, fade: 1 } } } as UnitVisual
		const faded = sideBySide(fades, entityOf(), 'unit', death(), steady)
		expect(faded.seconds).toBeCloseTo(1.5, 1)
		// (it faded where it lay)
		expect(faded.ours.place.y).toBe(1)
	})

	it('brings what flew down to the ground, faster as it goes, and lets it lie there', () => {
		const visual = { height: 1.8 } as UnitVisual
		const ours: Dead = { entity: entityOf(), visual, place: placed(), altitude: 2 }
		ours.place.y = 3
		ours.dying = beginDeath(ours, {}, true, {} as never)
		const heights: number[] = []
		for (let i = 0; i < 90; i++) {
			ours.dying!.time += 1 / 60
			stepDeath(ours, 1 / 60, true)
			heights.push(ours.place.y)
		}
		expect(heights[10]).toBeGreaterThan(2.8)
		expect(heights[30]).toBeLessThan(2.2)
		expect(heights.at(-1)).toBeCloseTo(1, 5)
		expect(heights.every((y, i) => !i || y <= heights[i - 1])).toBe(true)
	})

	it('lies for as long as the game keeps its corpse', () => {
		const visual = { height: 2, shapes: [] } as UnitVisual
		corpses.add(7)
		const ours: Dead = { entity: entityOf(), visual, place: placed() }
		ours.dying = beginDeath(ours, {}, true, death())
		for (let i = 0; i < 600; i++) {
			ours.dying!.time += 1 / 60
			expect(stepDeath(ours, 1 / 60, true)).toBe(true)
			// (its bones wait for it to go)
			expect(bodyGoes(ours.dying!, true)).toBe(false)
		}
		expect(ours.place.y).toBe(1)
		expect(ours.dying!.time).toBe(CORPSE_TIME)
		expect(bodyGoes(ours.dying!, false)).toBe(true)
		corpses.clear()
		for (let i = 0; i < 89; i++) {
			ours.dying!.time += 1 / 60
			expect(stepDeath(ours, 1 / 60, false)).toBe(true)
		}
		ours.dying!.time += 2 / 60
		expect(stepDeath(ours, 2 / 60, false)).toBe(false)
	})

	it('a building with a model sinks in one piece over its collapse’s time, or topples away from what killed it and sinks', () => {
		const building = entityOf({ isUnit: false } as Partial<EntityView>)
		const visual = { height: 3, shapes: [] } as UnitVisual
		expect(sideBySide(visual, building, 'building', death(), steady).seconds).toBeCloseTo(1.2, 1)
		const slow = { ...visual, death: { collapse: { look: 'sink' as const, time: 2.4 } } } as UnitVisual
		expect(sideBySide(slow, building, 'building', death(), uneven()).seconds).toBeCloseTo(2.4, 1)
		const topples = { ...visual, death: { collapse: 'topple' as const } } as UnitVisual
		const over = sideBySide(topples, building, 'building', death({ from: { x: 0, z: 0 } }), steady, 0)
		expect(over.ours.dying!.topple!.angle).toBeCloseTo(Math.PI / 2, 5)
		// away from what killed it
		expect(over.ours.dying!.topple!.x).toBeCloseTo(4 / Math.hypot(4, 6), 6)
		sideBySide(topples, building, 'building', death(), uneven(), 0)
		// what crumbles or explodes sinks: there is no physics
		const crumbles = { ...visual, death: { collapse: { look: 'crumble' as const, time: 1.8 } } } as UnitVisual
		expect(sideBySide(crumbles, building, 'building', death(), steady).seconds).toBeCloseTo(1.8, 1)
	})

	it('topples: the tip round the line across the way it falls, after the way it faces', () => {
		const place = { ...placed(), sx: 1.3, sy: 0.9, sz: 1.3 }
		const ours = new Float32Array(16)
		toppledInto(ours, 0, place, 0.6, -0.8, 0.9)
		// still where it stands, its size as it was; its up leant 0.9 away, towards the way it falls
		expect([ours[12], ours[13], ours[14]]).toEqual([place.x, place.y, place.z].map((value) => Math.fround(value)))
		expect(Math.hypot(ours[4], ours[5], ours[6])).toBeCloseTo(0.9, 5)
		expect(ours[5] / 0.9).toBeCloseTo(Math.cos(0.9), 5)
		expect(ours[4] / 0.9).toBeCloseTo(0.6 * Math.sin(0.9), 5)
		expect(ours[6] / 0.9).toBeCloseTo(-0.8 * Math.sin(0.9), 5)
		expect([...ours].map((value) => Math.round(value * 1e4) / 1e4)).toMatchSnapshot()
	})

	it('is gone at once where its look says none, and kept where it says keep', () => {
		const ours: Dead = { entity: entityOf(), visual: { height: 1, shapes: [] } as UnitVisual, place: placed() }
		expect(beginDeath(ours, { none: true }, true, death())).toBeUndefined()
		expect(beginDeath(ours, { keep: true }, true, death())).toMatchObject({ kept: true })
	})
})

/** The model the knight's units are drawn with in these tests: its swing on its upper body, its blow two fifths in */
const KNIGHT: ModelDef = {
	src: 'characters/knight.glb',
	scale: 0.7,
	clips: { Melee_1H_Attack_Chop: { mask: 'upper', marks: [{ name: 'hit', at: 0.4 }] }, Running_A: { marks: [{ name: 'foot', at: 0.25 }] } },
	casts: { quiet: '' },
	castTimes: { leap: 0.9 }
}

/** Our animator on our players, of the knight's clips on its rig */
function animators(model: ModelDef = KNIGHT) {
	const skeleton = new Skeleton(rig)
	const players = new Map<string, ClipPlayer>()
	const ours = new Animator(model, {
		names: [...clips.keys()],
		make: (name) => {
			const clip = clips.get(name)
			if (!clip) return undefined
			if (!players.has(name)) players.set(name, skeleton.player(clip))
			return players.get(name)
		},
		bones: maskBonesOf(rig),
		mask: (kept) => maskOf(rig, kept)
	})
	const marks = { ours: [] as string[] }
	let time = 0
	ours.onMark = (mark, clip) => marks.ours.push(`${mark} ${clip} ${time.toFixed(2)}`)
	/** What each plays now: every clip started, whether it runs, how fast, on which part, in what order */
	const playing = () => ({
		ours: [...players.values()]
			.filter((player) => player.isStarted)
			.map(
				(player) =>
					`${player.name} ${player.isPlaying ? 'plays' : 'held'} x${player.speedRatio.toFixed(3)} ${player.mask ? 'part' : 'whole'} order ${player.playOrder} ${player.loopAnimation ? 'loop' : 'once'}`
			)
			.sort()
	})
	const frame = (dt = 1 / 60) => {
		time += dt
		ours.update(dt)
		skeleton.update(dt)
	}
	return { ours, skeleton, playing, frame, marks, players }
}

/** A unit as its actions read it, of the fixture's soldier's shape: its attack's timing as the simulation gives it */
function acting(model: ModelDef | undefined, fields: Partial<UnitVisual> = {}, timing = { swing: 0.3, period: 1.35, recovery: 0.4 }): Acting {
	return {
		entity: {
			id: 3,
			def: { attacks: [{}, { projectileSpeed: 20, onTheMove: true }], stats: { moveSpeed: 3 } },
			state: { buffs: [] as string[] },
			attackTiming: () => timing
		} as unknown as EntityView,
		visual: { height: 1.8, shapes: [], ...fields } as UnitVisual,
		model,
		lunge: 0
	}
}

describe('what a unit plays as it swings, casts and works', () => {
	/** A second of walking at a speed, the loop asked every frame as the units' view asks it; what plays, a line a change */
	const walk = (stage: ReturnType<typeof animators>, speed: number, frames: number, told?: string[]) => {
		for (let i = 0; i < frames; i++) {
			stage.ours.keep(speed > 0 ? 'walk' : 'idle', speed)
			stage.frame()
			if (!told) continue
			const now = stage.playing().ours.join('; ')
			if (told[told.length - 1] !== now) told.push(now)
		}
	}

	it('stands, walks, swings while it walks (its legs walking on), swings standing, casts, works, falls and gets up, dies: the same clips, at the same speeds, in the same order', () => {
		const stage = animators()
		const unit = { ours: acting(KNIGHT) }
		const told: string[] = []
		const walkTold = (on: ReturnType<typeof animators>, speed: number, frames: number) => walk(on, speed, frames, told)
		walkTold(stage, 0, 30)
		walkTold(stage, 3.85, 45)
		// a swing with the weapon that shoots as it walks: on the upper body, the walk going on under it
		expect(attack(unit.ours, stage.ours, undefined, 1)).toBeUndefined()
		walkTold(stage, 3.85, 20)
		const during = stage.playing().ours
		expect(during.some((line) => line.startsWith('Running_A plays') && line.includes('loop'))).toBe(true)
		expect(during.some((line) => line.startsWith('Melee_1H_Attack_Chop plays') && line.includes('part order 1 once'))).toBe(true)
		expect(stage.ours.swinging).toBe(true)
		walkTold(stage, 3.85, 70)
		expect(stage.ours.swinging).toBe(false)
		// a swing with the weapon that does not: cut short by the walk
		attack(unit.ours, stage.ours, undefined, 0)
		expect(stage.ours.swinging).toBe(true)
		walkTold(stage, 3.85, 3)
		expect(stage.ours.swinging).toMatchSnapshot()
		// standing, a swing whole; then a cast with a windup, the cast going off (not played again), work
		walkTold(stage, 0, 20)
		attack(unit.ours, stage.ours, undefined, 0)
		walkTold(stage, 0, 90)
		casting(unit.ours, stage.ours, 'bolt', 0.8, 1, 1000)
		walkTold(stage, 0, 48)
		casting(unit.ours, stage.ours, 'bolt', undefined, 1, 1800)
		walkTold(stage, 0, 40)
		casting(unit.ours, stage.ours, 'bolt', undefined, 1, 9000)
		walkTold(stage, 0, 60)
		act(unit.ours, stage.ours, 'work')
		walkTold(stage, 0, 60)
		stage.ours.fall()
		walkTold(stage, 0, 80)
		stage.ours.rise(1.1)
		walkTold(stage, 0, 90)
		stage.ours.play('death')
		walkTold(stage, 0, 120)
		// every mark reached, each at its moment: the blow of each swing, the feet of the walk; and what played, in order
		expect(stage.marks.ours).toMatchSnapshot()
		expect(told).toMatchSnapshot()
		expect(stage.marks.ours.filter((line) => line.startsWith('hit ')).length).toBeGreaterThanOrEqual(2)
	})

	it('lands the blow where the simulation’s damage point puts it: the swing’s windup before the clip’s hit, its recovery after', () => {
		for (const timing of [
			{ swing: 0.3, period: 1.35, recovery: 0.4 },
			{ swing: 0.6, period: 2, recovery: 0.9 },
			{ swing: 0.15, period: 0.7, recovery: 0.2 }
		]) {
			const stage = animators()
			const record = acting(KNIGHT, {}, timing)
			walk(stage, 0, 10)
			attack(record, stage.ours, undefined, 0)
			expect(record.blow).toBe(true)
			expect(stage.ours.pendingMarks().hit).toBeCloseTo(timing.swing, 5)
			let hitAt = -1
			stage.ours.onMark = (mark) => {
				if (mark === 'hit') hitAt = frames
			}
			let frames = 0
			for (; frames < 200 && stage.ours.swinging; frames++) stage.frame()
			// (told in the frame the windup is over; the swing over once its recovery is)
			expect(Math.abs((hitAt + 1) / 60 - timing.swing)).toBeLessThan(1.5 / 60)
			expect(Math.abs(frames / 60 - (timing.swing + timing.recovery))).toBeLessThan(2.5 / 60)
			// the clip at its hit mark as the blow lands: two fifths in
			const clip = clips.get('Melee_1H_Attack_Chop')!
			const probe = animators()
			attack(acting(KNIGHT, {}, timing), probe.ours, undefined, 0)
			for (let i = 0; i <= hitAt; i++) probe.frame()
			const at = (probe.players.get('Melee_1H_Attack_Chop')!.masterFrame - clip.from) / (clip.to - clip.from)
			expect(Math.abs(at - 0.4)).toBeLessThan(0.06)
		}
	})

	it('chooses the clip of the weapon’s look: several in turn, never the last again, as a buff changes them, the game’s code over all', () => {
		const look: Partial<UnitVisual> = {
			attacks: [
				{
					clip: ['Melee_1H_Attack_Chop', 'Melee_1H_Attack_Stab', 'Melee_1H_Attack_Slice_Diagonal'],
					speed: 1.2,
					whileBuff: { rage: { clip: 'Melee_2H_Attack_Chop' } }
				},
				{ clip: 'Ranged_Bow_Release', order: 'random' }
			]
		}
		const stage = animators()
		const record = acting(KNIGHT, look)
		const played: (string | undefined)[] = []
		for (let i = 0; i < 4; i++) played.push(attack(record, stage.ours, undefined, 0))
		expect(played).toEqual(['Melee_1H_Attack_Chop', 'Melee_1H_Attack_Stab', 'Melee_1H_Attack_Slice_Diagonal', 'Melee_1H_Attack_Chop'])
		expect(attack(record, stage.ours, undefined, 1)).toBe('Ranged_Bow_Release')
		// (what shoots has no blow of its own to tell: heard when its shot arrives)
		expect(record.blow).toBe(false)
		expect(record.weapon).toBe(1)
		;(record.entity.state as { buffs: string[] }).buffs = ['rage']
		expect(attack(record, stage.ours, undefined, 0)).toBe('Melee_2H_Attack_Chop')
		expect(stage.players.get('Melee_2H_Attack_Chop')!.isStarted).toBe(true)
		const coded = acting(KNIGHT, { ...look, attackClip: (_entity, target) => (target ? 'Melee_Block' : undefined) })
		expect(attack(coded, stage.ours, { id: 9 } as EntityView, 0)).toBe('Melee_Block')
		expect(attack(coded, stage.ours, undefined, 0)).toBe('Melee_1H_Attack_Chop')
		// the turns themselves, as the client's
		expect([0, 1, 2].map((last) => nextClip(3, 'turn', last))).toEqual([1, 2, 0])
		for (const random of [0, 0.3, 0.6, 0.99]) expect(nextClip(3, 'random', 1, random)).not.toBe(1)
		const turns = new ClipTurns()
		expect([turns.pick('a', ['x', 'y']), turns.pick('a', ['x', 'y']), turns.pick('b', ['x', 'y'])]).toEqual(['x', 'y', 'x'])
		// with no model it lunges, but not what shoots
		const parts = acting(undefined)
		attack(parts, undefined, undefined, 0)
		expect(parts.lunge).toBe(1)
		parts.lunge = 0
		attack(parts, undefined, undefined, 1)
		expect(parts.lunge).toBe(0)
	})

	it('casts by the game’s code, the model’s clip for the ability, the unit’s look over the ability’s: over the model’s time for it, else fitted to the windup', () => {
		const general = { clip: ['Ranged_Magic_Spellcasting', 'Use_Item'], speed: 1.5 }
		const stage = animators()
		const record = acting(KNIGHT, {
			casts: { bolt: { clip: 'Ranged_Magic_Shoot' } },
			castClip: (_entity, ability) => (ability === 'coded' ? 'Interact' : undefined)
		})
		// no gesture
		expect(casting(record, stage.ours, 'quiet', 0.5, 1, 0)).toBe('')
		expect(stage.ours.acting).toBe(false)
		// the unit's own over the ability's; begun with a windup, not played again as it goes off within it
		expect(casting(record, stage.ours, 'bolt', 0.8, 1, 0, general)).toBe('Ranged_Magic_Shoot')
		expect(record.cast).toEqual({ ability: 'bolt', until: 1300 })
		expect(casting(record, stage.ours, 'bolt', undefined, 1, 900, general)).toBeUndefined()
		expect(record.cast).toBeUndefined()
		// the ability's, taking turns
		expect(casting(record, stage.ours, 'storm', undefined, 1, 0, general)).toBe('Ranged_Magic_Spellcasting')
		expect(casting(record, stage.ours, 'storm', undefined, 1, 0, general)).toBe('Use_Item')
		expect(casting(record, stage.ours, 'coded', undefined, 2, 0, general)).toBe('Interact')
		// over the model's time for it: the clip's length over 0.9 of a second
		expect(casting(record, stage.ours, 'leap', 2, 1, 0, { clip: 'Jump_Full_Short' })).toBe('Jump_Full_Short')
		const leap = stage.players.get('Jump_Full_Short')!
		expect(leap.speedRatio).toBeCloseTo(Math.min(Math.max(stage.ours.seconds('Jump_Full_Short')! / 0.9, 0.5), 3), 5)
		// with no clip said: the model's channel while it winds up, its cast as it goes off
		const plain = acting(KNIGHT)
		const fresh = animators()
		casting(plain, fresh.ours, 'bolt', 1.2, 1, 0)
		expect(fresh.players.get('Ranged_Magic_Spellcasting_Long')!.isStarted).toBe(true)
		casting(plain, fresh.ours, 'other', undefined, 1, 5000)
		expect(fresh.players.get('Ranged_Magic_Shoot')!.isStarted).toBe(true)
	})

	it('a baked copy tells the same marks at the same moments as a skeleton', () => {
		const baked = bakeClips(rig, clips, bakedNames(KNIGHT))!
		const copy = new BakedAnimator(baked, () => {}, KNIGHT)
		const stage = animators()
		const told: string[] = []
		let time = 0
		copy.onMark = (mark, clip) => told.push(`${mark} ${clip} ${time.toFixed(2)}`)
		const record = acting(KNIGHT)
		for (let i = 0; i < 200; i++) {
			if (i === 10 || i === 110) {
				attack(record, copy, undefined, 0)
				attack(acting(KNIGHT), stage.ours, undefined, 0)
			}
			copy.keep('idle')
			stage.ours.keep('idle')
			time += 1 / 60
			copy.update(1 / 60)
			stage.frame()
		}
		expect(told).toEqual(stage.marks.ours)
		expect(told.length).toBe(2)
	})
})

describe('a building going up', () => {
	const look = {
		clip: 'birth',
		stages: [
			{ at: 0, hide: ['roof'] },
			{ at: 0.4, model: 'rts/frame.glb', show: ['walls'] },
			{ at: 0.8, show: ['roof'], model: { src: 'rts/done.glb', scale: 2 } }
		],
		upgrade: { motion: 'fade' as const }
	}

	it('is at the last stage its progress has reached, for every progress', () => {
		for (let progress = 0; progress <= 1.0001; progress += 0.05)
			expect(stageAt(look, progress)).toBe(progress < 0.4 - 1e-9 ? 0 : progress < 0.8 - 1e-9 ? 1 : 2)
		expect(stageAt({}, 0.5)).toBe(-1)
		expect(stageAt({ stages: [{ at: 0.2 }] }, 0.1)).toBe(-1)
	})

	it('goes by its construction, then by its upgrade where its look has one for that', () => {
		expect(risingOf({ construction: 0.3, upgrade: undefined }, look)).toMatchObject({ progress: 0.3, upgrade: false })
		expect(risingOf({ construction: undefined, upgrade: { to: 'keep', progress: 0.6 } }, look)).toEqual({
			look: look.upgrade,
			progress: 0.6,
			upgrade: true
		})
		expect(risingOf({ construction: undefined, upgrade: { to: 'keep', progress: 0.6 } }, { motion: 'rise' })).toBeUndefined()
		expect(risingOf({ construction: undefined, upgrade: undefined }, look)).toBeUndefined()
		expect(risingOf({ construction: 0.5, upgrade: undefined }, undefined)).toBeUndefined()
	})

	it('shows the nodes its stages have shown by now, hides what they hid and what a later one will show', () => {
		expect([...stageNodes(look, -1)]).toEqual([
			['walls', false],
			['roof', false]
		])
		expect([...stageNodes(look, 0)]).toEqual([
			['roof', false],
			['walls', false]
		])
		expect([...stageNodes(look, 1)]).toEqual([
			['roof', false],
			['walls', true]
		])
		expect([...stageNodes(look, 2)]).toEqual([
			['roof', true],
			['walls', true]
		])
	})

	it('is drawn with its stage’s model: a path at the type’s size, one for every path; and needs its bones for a clip or its nodes', () => {
		const models = new StageModels()
		const own = { src: 'rts/hall.glb', scale: 3, turn: 1 }
		const at = (progress: number) => models.modelOf(risingOf({ construction: progress, upgrade: undefined }, look), own)
		expect(at(0.1)).toBeUndefined()
		expect(at(0.5)).toEqual({ src: 'rts/frame.glb', scale: 3, turn: 1 })
		expect(at(0.6)).toBe(at(0.5))
		expect(at(0.9)).toBe(look.stages[2].model)
		expect(risesPosed(risingOf({ construction: 0.5, upgrade: undefined }, look))).toBe(true)
		expect(risesPosed(risingOf({ construction: 0.5, upgrade: undefined }, { motion: 'reveal', stages: [{ at: 0, fx: 'dust' }] }))).toBe(false)
		expect(risesPosed(undefined)).toBe(false)
	})

	it('holds its clip along with its progress, never at its very end', () => {
		expect(scrubbedFrame(10, 110, 0)).toBe(10)
		expect(scrubbedFrame(10, 110, 0.5)).toBe(60)
		expect(scrubbedFrame(10, 110, 1)).toBeCloseTo(109.9, 5)
	})

	it('a skeleton leaves out what is bound to a node not drawn, and all under it, and holds a clip at a frame', () => {
		const skeleton = new Skeleton(rig)
		const row = new Float32Array(rig.joints.length * 16)
		skeleton.show(new Map([['upperarm.l', false]]))
		skeleton.palette(row, 0)
		const under = (node: number): boolean => node >= 0 && (rig.names[node] === 'upperarm.l' || under(rig.parents[node]))
		let hidden = 0
		rig.joints.forEach((node, joint) => {
			const zero = row.subarray(joint * 16, joint * 16 + 16).every((value) => value === 0)
			expect(zero).toBe(under(node))
			if (zero) hidden++
		})
		expect(hidden).toBeGreaterThan(1)
		skeleton.show(undefined)
		skeleton.palette(row, 0)
		expect(row.some((value, i) => i % 16 === 15 && value !== 1)).toBe(false)
		// a clip held at a frame: gone to it at once, and not moved on by time
		const clip = clips.get('Death_A')!
		const player = skeleton.player(clip)
		player.start(false, 1)
		player.pause()
		player.goToFrame(scrubbedFrame(clip.from, clip.to, 0.5))
		const posed = skeleton.pose.slice()
		skeleton.update(0.5)
		expect(skeleton.pose).toEqual(posed)
		expect(posed).not.toEqual(rig.rest)
	})
})

/** The units' view on a renderer that draws nothing, over a world of the fixture game */
async function stage(looks: Record<string, UnitVisual>, options: Partial<ConstructorParameters<typeof UnitsView>[1]> = {}) {
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const kept = keptRenderer()
	const view = new UnitsView(kept.renderer, {
		ground: session.terrain,
		state,
		visualOf: (entity) => looks[entity.def.id],
		assets: { modelUrl: (src) => src },
		aspect: () => 1.5,
		baked: false,
		...options
	})
	const none: StateChanges = { added: [], removed: [], changed: [], events: [] } as unknown as StateChanges
	/** The world stepped and what it said taken in, then a frame drawn */
	const tick = (dt = 1 / 20) => {
		for (const taken of session.update(dt)) view.sync(state.apply(taken))
		view.frame(session.alpha, dt)
	}
	const frames = (seconds: number, dt = 1 / 60) => {
		for (let t = 0; t < seconds - 1e-9; t += dt) view.frame(1, dt)
	}
	const stats = () =>
		view.stats as {
			units: number
			dying: number
			rows: number
			parts: { copies: number }
			models?: { copies: number }
			bodies?: { skeletons: number; copies: number }
		}
	return { world, session, state, view, kept, none, tick, frames, stats }
}

const PARTS: UnitVisual = {
	height: 1.8,
	shapes: [
		{ shape: 'cylinder', size: [0.5, 1.2, 0.5], offset: [0, 0.6, 0], color: 'team' },
		{ shape: 'sphere', size: [0.4, 0.4, 0.4], offset: [0, 1.5, 0], color: [0.9, 0.8, 0.7] }
	]
}

describe('the units’ view: what dies leaves its batches and its rows', () => {
	it('a unit of parts shrinks away in 0.35 of a second, and nothing of it is left in a slot', async () => {
		const { world, view, state, session, tick, frames, stats, kept } = await stage({ soldier: PARTS })
		const units = [0, 1, 2].map((i) => world.spawn('soldier', PLAYER, { x: 20 + i * 2, z: 20 }))
		tick()
		expect(stats().parts.copies).toBe(6)
		world.kill(units[1])
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		expect(stats()).toMatchObject({ units: 2, dying: 1 })
		// still drawn as it shrinks
		frames(0.3)
		expect(stats().parts.copies).toBe(6)
		expect(kept.copies()).toBe(6)
		frames(0.1)
		expect(stats()).toMatchObject({ units: 2, dying: 0 })
		expect(stats().parts.copies).toBe(4)
		expect(kept.copies()).toBe(4)
		// the others as they were: the last copy moved into the place let go of
		expect(view.drawn(units[0].id)?.visible).toBe(true)
		expect(view.drawn(units[2].id)?.visible).toBe(true)
		expect(view.drawn(units[1].id)).toBeUndefined()
	})

	it('a unit with a model plays its death clip, lies, sinks and is gone 4 seconds on: its row and its copies let go of', async () => {
		const { world, view, state, session, tick, frames, stats, kept } = await stage({ soldier: { ...PARTS, model: KNIGHT } })
		const units = [0, 1].map((i) => world.spawn('soldier', PLAYER, { x: 22 + i * 2, z: 22 }))
		tick()
		await view.prepare([KNIGHT])
		tick()
		expect(stats()).toMatchObject({ rows: 2, models: { copies: 2 }, parts: { copies: 0 } })
		const before = view.drawn(units[0].id)!.y
		world.kill(units[0])
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		expect(stats()).toMatchObject({ units: 1, dying: 1 })
		const body = (view as unknown as { dying: { body: { animator: Animator; skeleton: Skeleton }; place: Placement }[] }).dying[0]
		expect(body.body.animator.state()).toMatchObject({ dead: true, now: { clip: 'Death_A' } })
		// lying where it fell, in the last frame of its clip: for as long as the game keeps its corpse
		frames(6)
		expect(body.place.y).toBeCloseTo(before, 6)
		expect(stats()).toMatchObject({ rows: 2, models: { copies: 2 } })
		state.corpses.clear()
		frames(1)
		expect(body.place.y).toBeLessThan(before - 0.5)
		frames(0.6)
		expect(stats()).toMatchObject({ units: 1, dying: 0, rows: 1, models: { copies: 1 } })
		expect(kept.copies()).toBe(1)
	})

	it('plays the effects and the sound of its death, each at its moment, where a flyer’s body is by then', async () => {
		const played: { fx: unknown; at: { x: number; y: number; z: number }; rotation?: number }[] = []
		const heard: string[] = []
		const looks: Record<string, UnitVisual> = {
			soldier: {
				...PARTS,
				model: KNIGHT,
				altitude: 2,
				death: { sound: 'fall', fx: ['burst', { fx: 'thud', delay: 0.8, offset: [0, 0.5, 0], params: { size: 2 } }] }
			}
		}
		const { world, view, state, session, tick, frames } = await stage(looks, {
			feelHost: { fx: (fx, given) => void played.push({ fx, ...given } as never), sound: (name) => void heard.push(name) }
		})
		const unit = world.spawn('soldier', PLAYER, { x: 22, z: 22 })
		tick()
		await view.prepare([KNIGHT])
		tick()
		const { y } = view.drawn(unit.id)!
		world.kill(unit)
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		const own = () => played.filter(({ fx }) => fx === 'burst' || fx === 'thud')
		expect(heard).toEqual(['fall'])
		expect(own().map(({ fx }) => fx)).toEqual(['burst'])
		expect(own()[0].at.y).toBeCloseTo(y, 1)
		frames(0.7)
		expect(own()).toHaveLength(1)
		frames(0.2)
		expect(own()[1]).toMatchObject({ fx: 'thud', params: { size: 2 } })
		expect(own()[1].at.y).toBeCloseTo(y - 2 + 0.5, 1)
	})

	it('leaves what its look says as its body goes, where it lay, for its time', async () => {
		const laid: { src: string; at: number[]; gone?: boolean }[] = []
		const looks: Record<string, UnitVisual> = {
			soldier: {
				...PARTS,
				model: KNIGHT,
				death: { corpse: { lie: 0.5, fade: 0.25 }, remains: { model: 'bones.glb', time: 1, fade: 0.5, scale: 2 } }
			},
			archer: { ...PARTS, death: { remains: { model: 'ash.glb', time: 1, fade: 0 } } }
		}
		const { world, view, state, session, tick, frames } = await stage(looks, {
			remains: {
				add: (src) => {
					const one: (typeof laid)[number] = { src, at: [] }
					laid.push(one)
					return { set: (...at) => void (one.at = at.slice(0, 6) as number[]), remove: () => void (one.gone = true) }
				},
				flush: () => {},
				dispose: () => {}
			}
		})
		const soldier = world.spawn('soldier', PLAYER, { x: 22, z: 22 })
		const archer = world.spawn('archer', PLAYER, { x: 26, z: 22 })
		tick()
		await view.prepare([KNIGHT])
		tick()
		for (const unit of [soldier, archer]) world.kill(unit)
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		state.corpses.clear()
		// what has no body to lie there: at once
		expect(laid.map(({ src }) => src)).toEqual(['ash.glb'])
		frames(0.6)
		expect(laid.map(({ src }) => src)).toEqual(['ash.glb', 'bones.glb'])
		const [x, y, z, , , scale] = laid[1].at
		expect([x, z]).toEqual([22, 22])
		expect(scale).toBeCloseTo(2 * KNIGHT.scale)
		frames(1.2)
		expect(laid[0].gone).toBe(true)
		// sinking
		expect(laid[1].gone).toBeUndefined()
		expect(laid[1].at[1]).toBeLessThan(y)
		frames(0.6)
		expect(laid[1].gone).toBe(true)
		// who gets up again takes them along
		const risen = world.spawn('soldier', PLAYER, { x: 22, z: 26 })
		tick()
		world.kill(risen)
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		state.corpses.clear()
		frames(0.6)
		expect(laid.map(({ gone }) => gone)).toEqual([true, true, undefined])
		view.letGo(risen.id)
		expect(laid[2].gone).toBe(true)
	})

	it('dies its look’s own death: its clip, kept until the game lets go, gone at once', async () => {
		const looks: Record<string, UnitVisual> = {
			soldier: { ...PARTS, model: KNIGHT, death: { clip: 'Death_B', corpse: { lie: 0.5, sink: 0.25 } } },
			archer: { ...PARTS, death: 'keep' },
			creep: { ...PARTS, death: 'none' }
		}
		const { world, view, state, session, tick, frames, stats } = await stage(looks)
		const soldier = world.spawn('soldier', PLAYER, { x: 22, z: 22 })
		const archer = world.spawn('archer', PLAYER, { x: 24, z: 22 })
		const creep = world.spawn('creep', PLAYER, { x: 26, z: 22 })
		tick()
		await view.prepare([KNIGHT])
		tick()
		for (const unit of [soldier, archer, creep]) world.kill(unit)
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		// the one gone at once is gone; the two others on their way
		expect(stats()).toMatchObject({ units: 0, dying: 2 })
		state.corpses.clear()
		const dying = (view as unknown as { dying: { entity: EntityView; body?: { animator: Animator } }[] }).dying
		expect(dying.find((each) => each.entity.id === soldier.id)!.body!.animator.state().now?.clip).toBe('Death_B')
		frames(0.8)
		expect(stats()).toMatchObject({ dying: 1, rows: 0 })
		// kept as it was, its parts where they stood, until let go of
		frames(5)
		expect(stats()).toMatchObject({ dying: 1, parts: { copies: 2 } })
		view.letGo(archer.id)
		expect(stats()).toMatchObject({ dying: 0, parts: { copies: 0 } })
	})
})

describe('the units’ view: what a unit plays as the simulation says', () => {
	it('walks while it swings with a weapon that shoots on the move, by real states: the walk on its legs, the swing on its upper body', async () => {
		const looks = { soldier: { ...PARTS, model: KNIGHT, baked: false as const } }
		const { world, view, state, session, tick, none } = await stage(looks)
		const unit = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		tick()
		await view.prepare([KNIGHT])
		session.send({ type: 'order', entities: [unit.id], order: { type: 'move', point: { x: 34, z: 20 } }, queue: false })
		for (let i = 0; i < 30; i++) tick()
		const record = (
			view as unknown as { records: Map<number, { body: { animator: Animator; skeleton: Skeleton }; speed: number; blow?: boolean }> }
		).records.get(unit.id)!
		expect(record.speed).toBeGreaterThan(0.4)
		expect(record.body.animator.state().loop).toMatchObject({ kind: 'walk', clip: 'Running_A' })
		// the simulation says it swings (the event as a session tells it); it shoots on the move here
		const entity = state.entities.get(unit.id)!
		;(entity.def.attacks![0] as { onTheMove?: boolean }).onTheMove = true
		view.sync({ ...none, events: [{ type: 'attack', id: unit.id, weapon: 0 }] } as unknown as StateChanges)
		expect(record.blow).toBe(true)
		const marks: string[] = []
		;(view as unknown as { options: { onMark: (id: number, mark: string, clip: string, blow: boolean) => void } }).options.onMark = (
			_id,
			mark,
			_clip,
			blow
		) => marks.push(`${mark} ${blow}`)
		for (let i = 0; i < 4; i++) tick()
		const state2 = record.body.animator.state()
		expect(record.body.animator.swinging).toBe(true)
		expect(state2.loop).toMatchObject({ kind: 'walk' })
		expect(record.body.animator.layered).toBe(true)
		for (let i = 0; i < 30; i++) tick()
		// its blow told once, as its own
		expect(marks.filter((mark) => mark.startsWith('hit'))).toEqual(['hit true'])
		expect(record.blow).toBe(false)
		delete (entity.def.attacks![0] as { onTheMove?: boolean }).onTheMove
	})

	it('plays the effect of a cast’s look at each of its points while the caster casts, and no longer', async () => {
		const played: { fx: unknown; on?: number; point?: string; offset?: unknown; params?: unknown; stopped: boolean }[] = []
		const casts: Record<string, CastLook> = {
			bolt: { fx: 'glow', at: ['handslot.r', 'handslot.l'] },
			storm: { fx: { fx: 'clouds', params: { size: 2 } } }
		}
		const { world, view, state, session, tick, none } = await stage(
			{ soldier: { ...PARTS, height: 2 }, archer: { ...PARTS, casts: { bolt: { at: 'head' } } } },
			{
				castLookOf: (ability) => casts[ability],
				feelHost: {
					fx: (fx, given) => {
						const one = { fx, ...given, stopped: false } as (typeof played)[number]
						played.push(one)
						return { stop: () => void (one.stopped = true) }
					}
				}
			}
		)
		const [soldier, archer] = ['soldier', 'archer'].map((type, i) => world.spawn(type, PLAYER, { x: 20 + i * 2, z: 20 }))
		tick()
		const tell = (...events: object[]) => view.sync({ ...none, events } as unknown as StateChanges)
		const windup = (id: number, ability: string) => tell({ type: 'windup', id, ability, level: 1, x: 0, z: 0, duration: 0.6 })
		const going = () => played.filter(({ stopped }) => !stopped).map(({ fx, point }) => `${fx} ${point}`)
		// one in each hand, told how long, until it goes off; what goes off by itself meanwhile is not that cast
		windup(soldier.id, 'bolt')
		expect(played[0]).toMatchObject({ on: soldier.id, params: { time: 0.6 } })
		expect(going()).toEqual(['glow handslot.r', 'glow handslot.l'])
		tell({ type: 'cast', id: soldier.id, ability: 'thorns', level: 1, x: 0, z: 0 })
		expect(going()).toHaveLength(2)
		tell({ type: 'cast', id: soldier.id, ability: 'bolt', level: 1, x: 0, z: 0 })
		expect(going()).toEqual([])
		// at its middle where the look names no point; called off
		windup(soldier.id, 'storm')
		expect(played.at(-1)).toMatchObject({ fx: 'clouds', offset: [0, 1, 0], params: { time: 0.6, size: 2 } })
		tell({ type: 'castCancelled', id: soldier.id, ability: 'storm' })
		expect(going()).toEqual([])
		// a cast that goes off at once has none
		tell({ type: 'cast', id: soldier.id, ability: 'bolt', level: 1, x: 0, z: 0 })
		expect(going()).toEqual([])
		// where the unit's own look says; dead before it goes off
		windup(archer.id, 'bolt')
		expect(going()).toEqual(['glow head'])
		world.kill(archer)
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		expect(going()).toEqual([])
		// and none goes on after the view
		windup(soldier.id, 'bolt')
		view.dispose()
		expect(going()).toEqual([])
	})

	it('plays a clip of the game’s on a unit’s own skeleton, which it is given for it and keeps while the clip plays', async () => {
		const looks = { soldier: { ...PARTS, model: KNIGHT, baked: true as const } }
		const { world, view, tick, stats } = await stage(looks)
		const unit = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		tick()
		await view.prepare([KNIGHT])
		tick()
		expect(stats()).toMatchObject({ rows: 0, bodies: { copies: 1, skeletons: 0 } })
		expect(view.clipsOf(unit.id)).toContain('Idle_A')
		// (drawn as a copy, which knows only the clips baked: `Throw` is played on a skeleton of its own)
		expect(view.clipsOf(unit.id)).toContain('Throw')
		expect(view.playClip(unit.id, 'No_Such_Clip')).toBe(false)
		expect(view.playClip(unit.id, 'Throw', { loop: true })).toBe(true)
		tick()
		expect(stats()).toMatchObject({ rows: 1, bodies: { copies: 0, skeletons: 1 } })
		expect(view.stopClip(unit.id)).toBe(true)
		expect(view.playClip(9999, 'Throw')).toBe(false)
	})

	it('a building goes up through its stages: each told as it begins, its nodes shown by stage, grown, risen or revealed', async () => {
		const stages: string[] = []
		const looks: Record<string, UnitVisual> = {
			supply: {
				...PARTS,
				height: 2,
				construction: {
					motion: 'rise',
					stages: [
						{ at: 0, sound: 'laid' },
						{ at: 0.5, fx: 'dust' }
					]
				}
			},
			barracks: { ...PARTS, height: 3, construction: { motion: 'reveal', revealEdge: 0.4 } },
			tower: { ...PARTS, height: 4 }
		}
		const { world, view, tick, state } = await stage(looks, { onStage: (_id, begun) => stages.push(begun.sound ?? String(begun.fx)) })
		const made = ['supply', 'barracks', 'tower'].map((type, i) =>
			world.spawn(type, PLAYER, { x: 14 + i * 8, z: 30 }, { underConstruction: { buildTime: 4 } })
		)
		const records = (
			view as unknown as {
				records: Map<
					number,
					{
						place: Placement
						going?: { motion: string; progress: number }
						carried: { reveal?: { height: number; edge: number } }
						parts: { variant: string }
					}
				>
			}
		).records
		/** Built on, as with a builder at each, until the first is as far as `progress` (or done) */
		const build = (progress: number) => {
			for (let i = 0; i < 2000 && (state.entities.get(made[0].id)?.construction ?? 1) < progress; i++) {
				for (const each of made) {
					const site = underConstruction(each)
					if (site) site.builders = 1
				}
				tick()
			}
		}
		tick()
		build(0.1)
		expect(stages).toEqual(['laid'])
		const [supply, barracks, tower] = made.map((each) => records.get(each.id)!)
		const ground = supply.place.y
		// risen out of the ground by its height; cut off above a height behind its edge; grown from a fifth of its height
		expect(supply.going).toMatchObject({ motion: 'rise' })
		expect(supply.place.y).toBeCloseTo(0 - 2 * (1 - supply.going!.progress), 4)
		expect(barracks.parts.variant).toBe('reveal')
		expect(barracks.carried.reveal).toMatchObject({ edge: 0.4 })
		expect(barracks.carried.reveal!.height).toBeCloseTo(barracks.place.y - 0.05 + 3.1 * barracks.going!.progress, 4)
		expect(tower.place.sy).toBeGreaterThan(0.2)
		expect(tower.place.sy).toBeLessThan(0.5)
		build(0.6)
		expect(stages).toEqual(['laid', 'dust'])
		expect(supply.place.y).toBeGreaterThan(ground)
		build(1)
		for (let i = 0; i < 400 && made.some((each) => state.entities.get(each.id)?.construction !== undefined); i++) (build(1.1), tick())
		// built: whole, where it stands
		expect(supply.place.y).toBe(0)
		expect(barracks.parts.variant).toBe('')
		expect(tower.place.sy).toBe(1)
	})
})
