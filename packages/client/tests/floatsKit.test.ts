/**
 * The floating text's kit (indicators-plan F1): a def read for one float, the keys it merges by, the count from one
 * number to the next by whole numbers, and the pose its motions add up to at a time
 */
import { describe, expect, it } from 'vitest'
import {
	byAmount,
	countRate,
	countShown,
	countTo,
	EaseRegistry,
	type EntityView,
	type FloatClock,
	type FloatDef,
	type FloatInput,
	mergedAmount,
	mergeKey,
	floatPoseAt,
	readFloat
} from '@v12-engine/client'

const eases = new EaseRegistry()
const of = (ease?: Parameters<EaseRegistry['of']>[0]) => eases.of(ease)
const entity = (id: number) => ({ id }) as EntityView
const hit = (amount: number, more: Partial<FloatInput> = {}): FloatInput => ({ kind: 'damage', amount, entity: entity(7), source: 3, ...more })
/** The clock of a float `age` seconds into a life of `seconds`, last merged into `sinceUpdate` seconds ago */
const clock = (age: number, seconds = 1, sinceUpdate = age, merges = 0): FloatClock => ({ t: age / seconds, age, sinceUpdate, seconds, merges })

describe('a def read for one float', () => {
	it('says the amount, rounded, where it says nothing, and reads its functions', () => {
		expect(readFloat({}, hit(41.6))).toMatchObject({ text: '42', value: 42, size: 17, color: '#ffffff', seconds: 1.4 })
		const def: FloatDef = {
			text: ({ amount }) => `-${amount}`,
			style: { size: ({ amount }) => (amount! > 100 ? 20 : 12), color: '#f33', icon: 'icons/sword.png' },
			seconds: 2
		}
		expect(readFloat(def, hit(50))).toMatchObject({ text: '-50', size: 12, color: '#f33', icon: 'icons/sword.png', seconds: 2 })
		expect(readFloat(def, hit(150)).size).toBe(20)
		// words with no number
		expect(readFloat({ text: 'miss' }, { kind: 'miss' })).toMatchObject({ text: 'miss', value: undefined })
	})
})

describe('merging', () => {
	it('keys by the entity, the entity and the kind, who did it, or the game’s own; none without a merge', () => {
		expect(mergeKey({}, hit(1))).toBeUndefined()
		expect(mergeKey({ merge: {} }, hit(1))).toBe('e7')
		expect(mergeKey({ merge: { key: 'entity+kind' } }, hit(1))).toBe('e7:damage')
		expect(mergeKey({ merge: { key: 'source' } }, hit(1))).toBe('s3:damage')
		expect(mergeKey({ merge: { key: ({ amount }) => (amount! > 10 ? 'big' : undefined) } }, hit(20))).toBe('big')
		// nothing to key it by: its own float
		expect(mergeKey({ merge: {} }, { kind: 'miss' })).toBeUndefined()
		expect(mergeKey({ merge: { key: 'source' } }, hit(1, { source: undefined }))).toBeUndefined()
	})

	it('adds the amounts, counts the hits, or keeps the largest', () => {
		expect(mergedAmount(undefined, 50, 2, 5)).toBe(55)
		expect(mergedAmount('count', 50, 3, 5)).toBe(3)
		expect(mergedAmount('max', 50, 2, 80)).toBe(80)
		expect(mergedAmount('max', 50, 2, 5)).toBe(50)
	})
})

describe('counting from one number to the next', () => {
	/** Every number shown counting from `from` to `to` over `seconds`, a frame of 60 Hz at a time */
	const shownFrom = (from: number, to: number, seconds?: number | false) => {
		const rate = countRate(from, to, seconds)
		const shown = [from]
		let counted = from
		for (let frame = 0; frame < 600 && counted !== to; frame++) {
			counted = countTo(counted, to, rate, 1 / 60)
			const now = countShown(counted, to)
			if (now !== shown[shown.length - 1]) shown.push(now)
		}
		return { shown, counted }
	}

	it('shows every whole number on the way, the last the new one (50 → 55)', () => {
		expect(shownFrom(50, 55).shown).toEqual([50, 51, 52, 53, 54, 55])
		expect(shownFrom(55, 50).shown).toEqual([55, 54, 53, 52, 51, 50])
	})

	it('gets there in the seconds it was given, whatever the jump', () => {
		const rate = countRate(50, 500, 0.25)
		let counted = 50
		let frames = 0
		while (counted !== 500) {
			counted = countTo(counted, 500, rate, 1 / 60)
			frames++
		}
		expect(frames).toBeGreaterThanOrEqual(14)
		expect(frames).toBeLessThanOrEqual(16)
	})

	it('shows the new one at once when told not to count', () => {
		expect(shownFrom(50, 55, false).shown).toEqual([50, 55])
	})
})

describe('the pose of a float', () => {
	it('rises 1.5 and fades out when it says nothing', () => {
		const start = floatPoseAt({}, clock(0), hit(1), of)
		expect(start).toEqual({ up: 0, x: 0, y: 0, scale: 1, opacity: 1 })
		const half = floatPoseAt({}, clock(0.5), hit(1), of)
		expect(half.up).toBeCloseTo(0.75)
		expect(half.opacity).toBeCloseTo(0.75)
		expect(floatPoseAt({}, clock(1), hit(1), of).opacity).toBeCloseTo(0)
	})

	it('adds the offsets of its motions and multiplies their scales, each by its ease', () => {
		const def: FloatDef = {
			motion: [{ rise: 2, ease: 'outQuad' }, { drift: { x: -30, up: 0.5 } }, { pop: { from: 2, seconds: 0.2 } }, { scaleBy: () => 1.5 }],
			fade: 'none'
		}
		const at = (age: number) => floatPoseAt(def, clock(age), hit(1), of)
		expect(at(0).scale).toBeCloseTo(3)
		expect(at(0.1).scale).toBeCloseTo(2.25)
		expect(at(0.5)).toMatchObject({ x: -15, scale: 1.5, opacity: 1 })
		expect(at(0.5).up).toBeCloseTo(2 * 0.75 + 0.25)
	})

	it('lobs up and down on an arc, bounces lower each time, shakes less and less', () => {
		const arc = (age: number) => floatPoseAt({ motion: { arc: { x: 40, height: 1 } } }, clock(age), hit(1), of)
		expect(arc(0.5)).toMatchObject({ x: 20, up: 1 })
		expect(arc(1).up).toBeCloseTo(0)
		const bounce = (age: number) => floatPoseAt({ motion: { bounce: { height: 1, times: 2 } } }, clock(age), hit(1), of).up
		expect(bounce(0.25)).toBeCloseTo(1)
		expect(bounce(0.75)).toBeCloseTo(0.5)
		expect(bounce(0.5)).toBeCloseTo(0)
		const shake = (age: number) => Math.abs(floatPoseAt({ motion: { shake: { amount: 10, seconds: 0.4 } } }, clock(age), hit(1), of).x)
		expect(shake(0.5)).toBe(0)
		expect(shake(0.03)).toBeGreaterThan(0)
	})

	it('pulses again from a merge on, not on its first showing', () => {
		const def: FloatDef = { motion: [], fade: 'none', merge: { pulse: { pop: { from: 1.6, seconds: 0.2 } } } }
		// first shown: no pulse (the def's own motions do the first pop)
		expect(floatPoseAt(def, clock(0, 1, 0), hit(1), of).scale).toBe(1)
		// merged into 0.05 s ago, a second into its life
		expect(floatPoseAt(def, clock(1, 2, 0.05, 1), hit(1), of).scale).toBeCloseTo(1.6 - 0.6 * 0.25)
		expect(floatPoseAt(def, clock(1, 2, 0.5, 1), hit(1), of).scale).toBe(1)
		// a restarted life: the merge's pulse all the same
		expect(floatPoseAt(def, clock(0.05, 2, 0.05, 1), hit(1), of).scale).toBeCloseTo(1.6 - 0.6 * 0.25)
	})

	it('shrinks away when told, and keeps the style’s opacity', () => {
		const shrink = floatPoseAt({ fade: 'shrink', style: { opacity: 0.5 } }, clock(0.5), hit(1), of)
		expect(shrink.scale).toBeCloseTo(0.75)
		expect(shrink.opacity).toBe(0.5)
	})

	it('moves as the game says in code, with its own ease', () => {
		eases.add('half', (t) => t / 2)
		const pose = floatPoseAt(
			{ motion: [{ rise: 1, ease: 'half' }, { custom: (t) => ({ x: t * 10, opacity: 0.5 }) }], fade: 'none' },
			clock(0.5),
			hit(1),
			of
		)
		expect(pose).toMatchObject({ up: 0.25, x: 5, opacity: 0.5 })
	})

	it('is bigger for a bigger hit, by the logarithm', () => {
		const scale = byAmount(10, 1000, 2)
		expect(scale(hit(5))).toBe(1)
		expect(scale(hit(100))).toBeCloseTo(1.5)
		expect(scale(hit(5000))).toBe(2)
	})
})
