/**
 * The Model view's Attack tab, worked out (items-and-spells plan, phase 9): the swing at an attack speed as the
 * simulation times it, the clip fitted to it as the client plays it, a marker dragged back into a damage point and a
 * recovery, From the clip, the looks written a field at a time, and a shot's arc
 */
import { describe, expect, it } from 'vitest'
import type { ModelDef } from '@v12-engine/client'
import {
	damagePointAt,
	recoveryAt,
	shotAt,
	swingPlan,
	timelineLength,
	timingFromClip,
	withAttackLook,
	withCastLook
} from '#editor/editor/attackModel'

const model = { src: 'knight.glb', clips: { Chop: { marks: [{ name: 'hit', at: 0.25 }] } } } as unknown as ModelDef

describe('the Attack tab’s swing', () => {
	it('is the simulation’s at the type’s speed, and shorter at a faster one', () => {
		expect(swingPlan({ damagePoint: 0.5, recovery: 0.3, base: 1, speed: 1 })).toEqual({ period: 1, swing: 0.5, recovery: 0.3 })
		const fast = swingPlan({ damagePoint: 0.5, recovery: 0.3, base: 1, speed: 2 })!
		expect(fast.period).toBe(0.5)
		expect(fast.swing).toBe(0.25)
		expect(fast.recovery).toBeCloseTo(0.15)
		expect(swingPlan({ damagePoint: 0.5, base: 1, speed: 0 })).toBeUndefined()
	})

	it('fits the clip’s blow to the swing’s, or plays it at its own pace', () => {
		const plan = swingPlan({ damagePoint: 0.5, recovery: 0.5, base: 1, speed: 1, length: 2, hitAt: 0.25 })!
		expect(plan.clip?.toHit).toBeCloseTo(0.5)
		expect(plan.clip?.end).toBeCloseTo(1)
		expect(plan.clip?.clamped).toBe(false)
		const fixed = swingPlan({ damagePoint: 0.5, base: 1, speed: 1, length: 2, hitAt: 0.25, lookSpeed: 'fixed' })!
		expect(fixed.clip).toEqual({ toHit: 0.5, end: 2, clamped: false, fixed: true })
		expect(timelineLength(fixed)).toBe(2)
		// a clip far too long to fit: held within the limits, and said
		expect(swingPlan({ damagePoint: 0.1, base: 1, speed: 1, length: 20, hitAt: 0.5 })!.clip?.clamped).toBe(true)
	})

	it('turns a marker dragged at a speed back into the data’s numbers', () => {
		const plan = swingPlan({ damagePoint: 0.5, recovery: 0.3, base: 1, speed: 2 })!
		// the blow dragged to 0.3 s seen twice as fast: 0.6 s at the type's own speed
		expect(damagePointAt(0.3, 1, 2)).toBe(0.6)
		expect(recoveryAt(0.45, plan, 1, 2)).toBe(0.4)
		expect(recoveryAt(0.1, plan, 1, 2)).toBe(0)
		expect(damagePointAt(0, 1, 1)).toBe(0.01)
	})

	it('takes the blow from the clip’s hit mark', () => {
		expect(timingFromClip(model, 'Chop', 2)).toEqual({ damagePoint: 0.5, recovery: 1.5 })
		expect(timingFromClip(model, 'Chop', 2, 2)).toEqual({ damagePoint: 0.25, recovery: 0.75 })
		// a clip with no mark: two fifths in
		expect(timingFromClip(model, 'Other', 1).damagePoint).toBe(0.4)
	})
})

describe('the Attack tab’s looks', () => {
	it('change one attack a field at a time, its shot field by field, and take out what says nothing', () => {
		const one = withAttackLook(undefined, 1, { clip: ['Shoot', 'Shoot_2'], shot: { size: 0.4 } })
		expect(one).toEqual([{}, { clip: ['Shoot', 'Shoot_2'], shot: { size: 0.4 } }])
		const two = withAttackLook(one, 1, { shot: { color: [1, 0, 0] }, sound: 'twang' })
		expect(two?.[1]).toEqual({ clip: ['Shoot', 'Shoot_2'], shot: { size: 0.4, color: [1, 0, 0] }, sound: 'twang' })
		expect(withAttackLook(two, 1, { shot: null, sound: undefined })?.[1]).toEqual({ clip: ['Shoot', 'Shoot_2'] })
		expect(withAttackLook(two, 1, { clip: undefined, shot: null, sound: undefined })).toBeUndefined()
	})

	it('change one ability’s cast, and take it out when it says nothing', () => {
		const casts = withCastLook(undefined, 'fireball', { clip: 'Cast', sound: 'whoosh' })
		expect(casts).toEqual({ fireball: { clip: 'Cast', sound: 'whoosh' } })
		expect(withCastLook(casts, 'fireball', { clip: undefined, sound: undefined })).toBeUndefined()
	})

	it('flies a shot on an arc, highest halfway', () => {
		const from = { x: 0, y: 1, z: 0 }
		const to = { x: 4, y: 1, z: 0 }
		expect(shotAt(from, to, 0, 0.5)).toEqual({ x: 2, y: 1, z: 0 })
		expect(shotAt(from, to, 0.25, 0.5).y).toBe(2)
		expect(shotAt(from, to, 0.25, 1)).toEqual(to)
	})
})
