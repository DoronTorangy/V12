/**
 * The lite twin of `staticBatch.test.ts`: the copies of a solid in a batch of the renderer (`lite/units/copies.ts`,
 * what a tree or a mine is drawn in as any part of a unit is: `parts.ts`), each carrying its own colour (a tree
 * charring) and its share of a fade (how much of it is there) beside its matrix (`PART_FLOATS`: the colour, the
 * share, a colour laid over it). What a copy carries is its own: kept with it as another copy goes (the last moved into
 * the place let go of), and as the batch fills and is made again twice as long; the renderer is told only what changed.
 *
 * Obsolete on lite: the box of the batch round its copies as they stand now (`StaticBatch`, Babylon's bounding info of a
 * thin-instanced mesh, not always drawn): the renderer culls each copy by its own sphere, worked out as the batch is
 * touched (`culling.ts`, the test renderer's `TestBatch.seen`).
 */
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { Copies } from '#client/lite/units/copies'
import { PART_FLOATS, UNIT_PARTS } from '#client/lite/units/shaders'
import { solid } from '#client/lite/units/solids'

function made(capacity = 4) {
	const renderer = createTestRenderer()
	const material = (renderer as unknown as { kindMaterial(kind: unknown, options: unknown): never }).kindMaterial(UNIT_PARTS, { flags: '' })
	const box = solid('box')
	const copies = new Copies(renderer, renderer.geometry({ positions: box.positions, normals: box.normals, indices: box.indices }), material, capacity)
	/** A copy where it stands, in a colour and share of its own */
	const put = (x: number, colour: [number, number, number] = [1, 1, 1], share = 1) => {
		const handle = copies.add()
		const place = copies.place(handle)
		copies.matrices.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1], place * 16)
		copies.extra.set([...colour, share, 0, 0, 0, 0], place * PART_FLOATS)
		return handle
	}
	/** What a copy carries now, by its handle: where it stands, its colour and its share */
	const of = (handle: number) => {
		const place = copies.place(handle)
		const extra = copies.extra.subarray(place * PART_FLOATS, place * PART_FLOATS + 4)
		return { x: copies.matrices[place * 16 + 12], carried: Array.from(extra, (value) => Math.round(value * 100) / 100) }
	}
	const live = () => renderer.live() as TestBatch[]
	return { renderer, copies, put, of, live }
}

describe('what the copies of a batch carry (staticBatch.test.ts)', () => {
	it('carries each copy’s colour and share, white and whole till set, moved with it as another goes', () => {
		const { copies, put, of } = made()
		const a = put(1)
		const plain = put(3)
		const charred = put(2, [0.2, 0.15, 0.1], 0.5)
		copies.flush()
		expect([of(a), of(plain), of(charred)]).toEqual([
			{ x: 1, carried: [1, 1, 1, 1] },
			{ x: 3, carried: [1, 1, 1, 1] },
			{ x: 2, carried: [0.2, 0.15, 0.1, 0.5] }
		])
		// the first let go of: the last (the charred one) moves into its place, with what it carries
		copies.remove(a)
		copies.flush()
		expect(copies.place(charred)).toBe(0)
		expect([of(charred), of(plain)]).toEqual([
			{ x: 2, carried: [0.2, 0.15, 0.1, 0.5] },
			{ x: 3, carried: [1, 1, 1, 1] }
		])
		// its share set past whole (a fade's overshoot), its own alone
		copies.extra[copies.place(charred) * PART_FLOATS + 3] = 1.25
		copies.carriedChanged()
		copies.flush()
		expect(of(charred).carried[3]).toBe(1.25)
		expect(of(plain).carried[3]).toBe(1)
	})

	it('keeps what each carries as the batch fills and is made again twice as long', () => {
		const { copies, put, of, live } = made(4)
		const charred = put(0, [0.2, 0.15, 0.1], 1.25)
		const first = live()[0]
		const rest = Array.from({ length: 100 }, (_, i) => put(10 + i))
		copies.flush()
		expect(copies.grown).toBeGreaterThan(0)
		// the batch made again, the first let go of
		expect(first.disposed).toBe(true)
		expect(live()).toHaveLength(1)
		expect(live()[0].count).toBe(101)
		expect(of(charred)).toEqual({ x: 0, carried: [0.2, 0.15, 0.1, 1.25] })
		expect(rest.every((handle, i) => of(handle).x === 10 + i && of(handle).carried.join() === '1,1,1,1')).toBe(true)
	})

	it('tells the renderer only what changed: what copies carry sent as it is, the copies touched where they came or went', () => {
		const { copies, put, live } = made()
		put(1)
		put(2, [0.5, 0.5, 0.5])
		copies.flush()
		const batch = live()[0]
		const touched = batch.touched
		copies.carriedChanged()
		copies.flush()
		expect([batch.touched, batch.extraTouched]).toEqual([touched, 1])
		put(3)
		copies.flush()
		expect(batch.touched).toBe(touched + 1)
	})
})
