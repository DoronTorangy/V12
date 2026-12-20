/**
 * The rest of the lite twin of `crowdDrawnBox.test.ts` (`liteCrowd` has the bake's boxes and a copy's where it
 * stands): the box a baked copy is drawn in (`lite/units/bodies.ts` `UnitBodies.box`), from its frame's box of joints
 * in the bake. Where it stands and with a margin (`BODY_MARGIN` times its scale); turned as the copy is; both frames'
 * boxes while it blends from one into the other; both rows' while it is between two of them; none with no bake.
 */
import { describe, expect, it } from 'vitest'
import { showInto } from '#client/lite/units/bake'
import { BODY_MARGIN, type ModelBody, UnitBodies } from '#client/lite/units/bodies'

/** Two frames of a walk: the hand straight up over the foot, then the arm turned a quarter, the hand out to the side */
const JOINTS = new Float32Array([0, 0, 0, 0, 2, 0, -1, 0, 0, 0, 1, 0])

/** A baked copy of a model at a scale, standing at (10, 0, 20), turned half round or not */
function copy(scale = 1) {
	const body = {
		kind: 'crowd',
		def: { src: 'walker.glb', scale },
		model: { baked: { frames: { joints: JOINTS } } },
		matrix: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 20, 1]),
		settings: new Float32Array(4)
	} as unknown as ModelBody
	const turn = (half: boolean) =>
		body.matrix.set(half ? [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 10, 0, 20, 1] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 20, 1])
	const box = () => {
		const out = new Float32Array(6)
		return UnitBodies.prototype.box.call(undefined, body, out) ? Array.from(out) : undefined
	}
	return { body, turn, box, margin: BODY_MARGIN * scale }
}

describe('the box a baked copy is drawn in (crowdDrawnBox.test.ts)', () => {
	it('is its row’s box where it stands, with a margin, turned as it is', () => {
		const { body, turn, box, margin } = copy()
		showInto(body.settings, 0, 1)
		expect(box()).toEqual([9 - margin, -margin, 20 - margin, 10 + margin, 1 + margin, 20 + margin].map((value) => expect.closeTo(value, 5)))
		// turned half round: the hand out to the other side
		turn(true)
		const turned = box()!
		expect(turned[0]).toBeCloseTo(10 - margin, 5)
		expect(turned[3]).toBeCloseTo(11 + margin, 5)
	})

	it('holds both frames while it blends from one into the other, and both rows between two of them', () => {
		const { body, turn, box, margin } = copy()
		turn(true)
		// blending from the first frame (the hand up) into the last: both
		showInto(body.settings, 0, 1, 0, 0.5)
		const blended = box()!
		expect(blended[4]).toBeCloseTo(2 + margin, 5)
		expect(blended[3]).toBeCloseTo(11 + margin, 5)
		// between the two rows: both rows' boxes
		turn(false)
		showInto(body.settings, 0, 0.5)
		const between = box()!
		expect(between[0]).toBeCloseTo(9 - margin, 5)
		expect(between[4]).toBeCloseTo(2 + margin, 5)
	})

	it('is wider by a margin as large as the model, and none where there is no bake', () => {
		const big = copy(2)
		showInto(big.body.settings, 0, 1)
		expect(big.box()![1]).toBeCloseTo(-big.margin, 5)
		const none = copy()
		;(none.body as unknown as { model: object }).model = {}
		expect(none.box()).toBeUndefined()
	})
})
