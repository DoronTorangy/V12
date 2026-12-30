/**
 * The twin of `hitFeel.test.ts` on the renderer of our own (`lite/units/feel.ts`, `LiteUnitFeel`, which `UnitsView`
 * tells the snapshot's events): a heavy hit flinches the struck that does nothing else (on its upper body) or nudges
 * one that swings; the attacker and the struck pause on a crit and longer on a kill, times the player's setting; a crit
 * and a kill shake, sound and float for whom they are said to; the game's hook first; an attack's own impact, launch
 * and crit clip; a streak behind a melee swing about its blow, on the effects' trails (`SwingStreaks`), a way along the
 * hand toward the blade's tip where the look says (`offset`: `pointOn`'s offset along the node's own axes). The flash is
 * `liteHitFlash.test.ts`'s.
 */
import { describe, expect, it } from 'vitest'
import type { SessionEvent } from '@v12-engine/engine'
import { fake } from '#client/api/testing'
import { type FeelHit, type FeelLook, resolveFeel } from '#client/client/feel'
import type { EntityView, GameState, StateChanges } from '#client/client/GameState'
import type { FxPlay, FxTrail } from '#client/client/fx/types'
import type { UnitLook } from '#client/client/looks'
import type { FxTrails } from '#client/lite/fx/trails'
import { LiteUnitFeel } from '#client/lite/units/feel'
import type { UnitRecord } from '#client/lite/units/UnitsView'

const PLAYER = 1

/** An animator's spy: what it was told */
function animatorSpy(acting = false) {
	const told = { holds: [] as number[], clips: [] as { clip: string; mask?: unknown }[], finished: [] as string[] }
	return {
		told,
		animator: {
			hold: (seconds: number) => void told.holds.push(seconds),
			get holding() {
				return false
			},
			acting,
			find: (clip: string) => (clip === 'Hit_A' ? {} : undefined),
			flinch: (clip: string, whole?: boolean) => !acting && clip === 'Hit_A' && (told.clips.push({ clip, mask: whole ? null : 'upper' }), true),
			pendingMarks: () => ({ hit: 0.2 })
		}
	}
}

/** A swordsman (1) and a soldier (2), drawn with skeletons of their own, with this feel */
function fight(feel?: FeelLook | false, options: { visual?: Partial<UnitLook>; acting?: boolean; hero?: boolean; far?: boolean } = {}) {
	const entities = new Map<number, EntityView>()
	const records = new Map<number, UnitRecord>()
	const spies = new Map<number, ReturnType<typeof animatorSpy>>()
	const make = (id: number, x: number, owner: number, visual: Partial<UnitLook> = {}) => {
		const entity = fake<EntityView>({
			id,
			owner,
			pos: { x, z: 0 },
			maxHealth: 100,
			isUnit: true,
			def: fake<EntityView['def']>({ attacks: [{ damagePoint: 0.3 }], ...(options.hero && id === 1 && { hero: {} as never }) }),
			state: fake<EntityView['state']>({ buffs: [] }),
			attackTiming: () => ({ swing: 0.3, period: 1, recovery: 0.4 })
		})
		const spy = animatorSpy(options.acting)
		spies.set(id, spy)
		const record = fake<UnitRecord>({
			entity,
			visual: { height: 2, shapes: [], ...visual } as never,
			place: { x, y: 0, z: 0 } as UnitRecord['place'],
			visible: true,
			body: fake<NonNullable<UnitRecord['body']>>({ kind: 'skeleton', animator: spy.animator as never })
		})
		entities.set(id, entity)
		records.set(id, record)
		return record
	}
	const swordsman = make(1, 0, PLAYER, options.visual)
	const soldier = make(2, 1, 2)
	const told = {
		shakes: [] as number[],
		sounds: [] as string[],
		effects: [] as { fx: unknown; options: FxPlay }[],
		floats: [] as unknown[],
		flashes: [] as number[],
		finished: [] as string[],
		streaks: [] as { def: FxTrail; at: { x: number; y: number; z: number } }[],
		stopped: 0,
		ended: 0
	}
	const trails = fake<FxTrails>({
		start: (def: FxTrail, _params: unknown, _scale: number, at: { x: number; y: number; z: number }) => {
			told.streaks.push({ def, at: { ...at } })
			return { update() {}, stop: () => void told.stopped++, dispose: () => void told.ended++ } as never
		}
	})
	const state = fake<GameState>({
		entities,
		playerId: PLAYER,
		projectiles: new Map(),
		player: (id: number) => ({ color: id === PLAYER ? [0.2, 0.4, 1] : [1, 0, 0] }) as never
	})
	const host = {
		hitStop: 1,
		shake: (_x: number, _z: number, strength: number) => void told.shakes.push(strength),
		sound: (name: string) => void told.sounds.push(name),
		float: (def: unknown) => void told.floats.push(def),
		fx: (fx: unknown, options: FxPlay) => void told.effects.push({ fx, options }),
		trails: () => trails,
		kit: () => 'the kit'
	}
	const unitFeel = new LiteUnitFeel(
		resolveFeel(feel),
		{
			state,
			record: (id) => records.get(id),
			flash: (_record, _colour, strength) => void told.flashes.push(strength),
			finishWith: (record, clip) => void told.finished.push(`${record.entity.id}:${clip}`),
			// (a way off the hand, along its own axes: its y here)
			point: (id: number, _name: string, _out?: unknown, offset?: readonly number[]) =>
				records.get(id)?.visible ? { x: records.get(id)!.place.x, y: 1 + (offset?.[1] ?? 0), z: 0 } : undefined,
			eye: () => (options.far ? [0, 60, -60] : [0, 10, -10])
		},
		{ ...host, hitStop: () => host.hitStop }
	)
	const tell = (...events: SessionEvent[]) => unitFeel.sync(fake<StateChanges>({ added: [], removed: [], changed: [], landed: [], events }))
	const hit = (amount: number, crit = false): SessionEvent => ({ type: 'damage', id: 2, amount, damageType: 'physical', source: 1, attack: true, crit })
	return { host, swordsman, soldier, spies, told, unitFeel, tell, hit, state }
}

const kill = { type: 'death', id: 2, killer: 1 } as SessionEvent

describe('hit reactions (hitFeel.test.ts)', () => {
	it('a heavy hit flinches the struck that does nothing else, on its upper body', () => {
		const { spies, tell, hit } = fight()
		tell(hit(5))
		expect(spies.get(2)!.told.clips).toEqual([])
		tell(hit(20))
		expect(spies.get(2)!.told.clips).toEqual([{ clip: 'Hit_A', mask: 'upper' }])
	})

	it('one that swings is nudged away from the blow instead: its swing goes on', () => {
		const { soldier, spies, tell, hit } = fight(undefined, { acting: true })
		tell(hit(1, true))
		expect(spies.get(2)!.told.clips).toEqual([])
		expect(soldier.nudge).toEqual({ x: 0.12, z: 0, time: 0 })
	})

	it('with the whole of its body where the game says so, and no more than once in so many seconds', () => {
		const { spies, tell, hit, unitFeel } = fight({ reaction: { whole: true, every: 0.5, heavy: 0 } })
		tell(hit(1))
		tell(hit(1))
		expect(spies.get(2)!.told.clips).toEqual([{ clip: 'Hit_A', mask: null }])
		unitFeel.frame(0.6)
		tell(hit(1))
		expect(spies.get(2)!.told.clips).toHaveLength(2)
	})

	it('none for a hit that is not heavy, or where the game says none', () => {
		const light = fight()
		light.tell(light.hit(2))
		expect(light.soldier.nudge).toBeUndefined()
		const off = fight({ reaction: false })
		off.tell(off.hit(50, true))
		expect(off.spies.get(2)!.told.clips).toEqual([])
		expect(off.soldier.nudge).toBeUndefined()
	})
})

describe('hit-stop (hitFeel.test.ts)', () => {
	it('holds the attacker and the struck on a crit, longer on a kill', () => {
		const { spies, tell, hit } = fight()
		tell(hit(1))
		expect(spies.get(1)!.told.holds).toEqual([])
		tell(hit(10, true))
		expect(spies.get(1)!.told.holds).toEqual([0.07])
		expect(spies.get(2)!.told.holds).toEqual([0.07])
		tell(hit(10), kill)
		expect(spies.get(1)!.told.holds).toEqual([0.07, 0.09])
	})

	it('as long as the player’s setting has it: half, or none', () => {
		const { host, spies, tell, hit } = fight()
		host.hitStop = 0.5
		tell(hit(1, true))
		expect(spies.get(1)!.told.holds).toEqual([0.035])
		host.hitStop = 0
		tell(hit(1, true))
		expect(spies.get(1)!.told.holds).toEqual([0.035])
	})
})

describe('crit and kill emphasis (hitFeel.test.ts)', () => {
	it('a crit shakes the view and sounds its layer, with words where the game says', () => {
		const { told, tell, hit } = fight({ crit: { sound: 'crit-layer', float: 'Crushing!' } })
		tell(hit(1, true))
		expect(told.shakes).toEqual([0.15])
		expect(told.sounds).toEqual(['crit-layer'])
		expect(told.floats).toEqual(['Crushing!'])
	})

	it('a kill, by default where a hero struck or died', () => {
		const plain = fight({ kill: { sound: 'kill' } })
		plain.tell(plain.hit(10), kill)
		expect(plain.told.sounds).toEqual([])
		const hero = fight({ kill: { sound: 'kill' } }, { hero: true })
		hero.tell(hero.hit(10), kill)
		expect(hero.told.sounds).toEqual(['kill'])
		expect(hero.told.shakes).toEqual([0.2])
		const mine = fight({ kill: { sound: 'kill', who: 'mine' } })
		mine.tell(mine.hit(10), kill)
		expect(mine.told.sounds).toEqual(['kill'])
	})
})

describe('the game’s own feel (hitFeel.test.ts)', () => {
	it('is told every hit and kill first, and done with it says the client does none of its own', () => {
		const heard: FeelHit[] = []
		const { spies, told, tell, hit } = fight({ on: (each) => (heard.push(each), true) })
		tell(hit(30, true), kill)
		expect(heard).toHaveLength(1)
		expect(heard[0]).toMatchObject({ kind: 'kill', crit: true, heavy: true, attack: true, weapon: 0, amount: 30, kit: 'the kit' })
		expect(heard[0].source?.id).toBe(1)
		expect(told.flashes).toEqual([])
		expect(spies.get(1)!.told.holds).toEqual([])
		expect(told.shakes).toEqual([])
	})

	it('all of it off with false', () => {
		const { spies, told, tell, hit } = fight(false)
		tell(hit(30, true))
		expect(told.flashes).toEqual([])
		expect(spies.get(1)!.told.holds).toEqual([])
		expect(told.shakes).toEqual([])
	})

	it('flashes the struck, stronger on a crit', () => {
		const { told, tell, hit } = fight()
		tell(hit(1))
		tell(hit(1, true))
		expect(told.flashes).toEqual([0.35, 0.7])
	})
})

describe('an attack’s own looks where it strikes (hitFeel.test.ts)', () => {
	it('its impact on what it struck, its launch where it swung from, its crit clip on a crit', () => {
		const { told, tell, hit } = fight(undefined, { visual: { attacks: [{ impact: 'sparks', launch: { fx: 'glow', scale: 2 }, crit: 'Spin' }] } })
		tell(hit(1, true))
		expect(told.effects.map((each) => [each.fx, each.options.on])).toEqual([
			['sparks', 2],
			['glow', 1]
		])
		expect(told.effects[0].options).toMatchObject({ offset: [0, 1, 0], follow: false })
		expect(told.effects[1].options.scale).toBe(2)
		expect(told.finished).toEqual(['1:Spin'])
	})

	it('a shot that leaves with a critical strike: its shooter’s swing goes on as its crit clip, once', () => {
		const { told, state, unitFeel } = fight(undefined, { visual: { attacks: [{ crit: 'Spin' }] } })
		;(state.projectiles as Map<number, unknown>).set(9, { id: 9, source: 1, crit: true })
		const none = fake<StateChanges>({ added: [], removed: [], changed: [], landed: [], events: [] })
		unitFeel.sync(none)
		unitFeel.sync(none)
		expect(told.finished).toEqual(['1:Spin'])
	})
})

describe('weapon trails (hitFeel.test.ts)', () => {
	it('a streak a way along the hand toward the blade’s tip, where the look says (offset)', () => {
		const { told, unitFeel, tell } = fight(undefined, { visual: { attacks: [{ trail: { offset: [0, 0.8, 0] } }] } })
		tell({ type: 'attack', id: 1, target: 2 })
		unitFeel.frame(0.11)
		expect(told.streaks).toHaveLength(1)
		expect(told.streaks[0].at.y).toBeCloseTo(1.8)
	})

	it('a streak behind a melee swing about its blow, gone after', () => {
		const { told, unitFeel, tell } = fight(undefined, { visual: { attacks: [{ trail: { color: [1, 0.5, 0], width: 0.2 } }] } })
		tell({ type: 'attack', id: 1, target: 2 })
		// not yet: the swing's windup (its blow 0.2 s on: begun 0.1 s before it)
		unitFeel.frame(0.01)
		expect(told.streaks).toHaveLength(0)
		unitFeel.frame(0.1)
		expect(told.streaks).toHaveLength(1)
		expect(told.streaks[0].def).toMatchObject({ color: [1, 0.5, 0, 0.7], time: 0.16 })
		expect(unitFeel.streaking).toBe(1)
		// over once the swing is past its blow
		for (let i = 0; i < 30; i++) unitFeel.frame(0.02)
		expect(told.stopped).toBe(1)
		expect(told.ended).toBe(1)
		expect(unitFeel.streaking).toBe(0)
	})

	it('in the swinger’s player’s colour, lightened, where neither the weapon nor the game says one', () => {
		const { told, unitFeel, tell } = fight()
		tell({ type: 'attack', id: 1, target: 2 })
		unitFeel.frame(0.15)
		const [r, g, b, a] = told.streaks[0].def.color as unknown as number[]
		expect([r, g, b].map((each) => Math.round(each * 100) / 100)).toEqual([0.4, 0.55, 1])
		expect(a).toBe(0.7)
	})

	it('none where the weapon says none, the game draws none, it shoots, or it is far from the camera', () => {
		const own = fight(undefined, { visual: { attacks: [{ trail: false }] } })
		own.tell({ type: 'attack', id: 1, target: 2 })
		own.unitFeel.frame(0.15)
		expect(own.told.streaks).toHaveLength(0)
		const off = fight({ trails: false })
		off.tell({ type: 'attack', id: 1, target: 2 })
		off.unitFeel.frame(0.15)
		expect(off.told.streaks).toHaveLength(0)
		const far = fight(undefined, { far: true })
		far.tell({ type: 'attack', id: 1, target: 2 })
		far.unitFeel.frame(0.15)
		expect(far.told.streaks).toHaveLength(0)
		const archer = fight()
		;(archer.swordsman.entity.def.attacks![0] as { projectileSpeed?: number }).projectileSpeed = 20
		archer.tell({ type: 'attack', id: 1, target: 2 })
		archer.unitFeel.frame(0.15)
		expect(archer.told.streaks).toHaveLength(0)
	})
})
