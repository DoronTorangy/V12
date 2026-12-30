/**
 * The lite twin of `fxTrail.test.ts`: a trail behind a part of an effect on the renderer (`lite/fx/trails.ts`, played
 * by `FxView` over the test renderer). Its way is kept by seconds, not frames: as long at 30, 60, 120 and 240 frames a
 * second, at the same places; as long as its `time` says, 60 sections a second of it; still while the effects are
 * not moved on; all of it where its part is after a long frame; a file of before read in seconds. Where the old file
 * read the middles of Babylon's `TrailMesh` rings, this reads the sections the trail writes into the frame's records
 * (`FxTrails.write`: each section's middle first).
 *
 * Obsolete on lite: a trail's material set up with Babylon's dirty walks off (`quietMaterial`, `blockDirtyMechanism`):
 * the trails are one stream of the renderer's whose colour, blend and fade are its records' (no material to mark).
 */
import { describe, expect, it } from 'vitest'
import { readFxFile } from '#client/client/fx/file'
import type { FxDef, FxTrail } from '#client/client/fx/types'
import { system } from './liteFxFixture'

type Point = [number, number, number]
/** Floats a section of a trail takes (`trails.ts` SECTION): its middle first */
const SECTION = 10

/** A trail going round a circle of 2 at a quarter turn a second, stepped `seconds` at `rate` frames a second: its sections as last written */
function stepped(rate: number, trail: FxTrail = {}, seconds = 2) {
	const { fx } = system()
	let last: Float32Array | undefined
	const write = fx.trails.write.bind(fx.trails)
	fx.trails.write = (sections, colour, alpha, flags) => {
		last = sections
		write(sections, colour, alpha, flags)
	}
	const def: FxDef = { parts: [{ orbit: { radius: 2, turns: 0.25 }, trail: { width: 0.2, soft: true, taper: false, ...trail } }] }
	fx.play(def, { at: { x: 0, z: 0 } })
	const step = (dt: number) => fx.update(dt)
	for (let frame = 0; frame < Math.round(seconds * rate); frame++) step(1 / rate)
	/** Its sections' middles, the oldest first */
	const middles = (): Point[] => {
		const out: Point[] = []
		for (let at = 0; at < last!.length; at += SECTION) out.push([last![at], last![at + 1], last![at + 2]])
		return out
	}
	return { fx, step, middles }
}

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** How far its oldest point is from its newest, along the way */
function reach(points: Point[]): number {
	let length = 0
	for (let i = 1; i < points.length; i++) length += distance(points[i - 1], points[i])
	return length
}

describe('a trail on the renderer (fxTrail.test.ts)', () => {
	it('is as long at 30, 60, 120 and 240 frames a second: seconds of its way, not frames', () => {
		// round a circle of 2 at a quarter turn a second: pi a second, half a second of it
		const lengths = [30, 60, 120, 240].map((rate) => reach(stepped(rate).middles()))
		for (const length of lengths) expect(length).toBeCloseTo(Math.PI / 2, 1)
		expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(0.05)
		// its points by time: the same places, whatever the frames
		const slow = stepped(30).middles()
		const fast = stepped(240).middles()
		expect(fast).toHaveLength(slow.length)
		for (let i = 0; i < slow.length; i++) expect(distance(slow[i], fast[i])).toBeLessThan(0.01)
	})

	it('is as long as its `time` says, 60 sections a second of it', () => {
		const { middles } = stepped(144, { time: 1.5 }, 3)
		// 90 sections of its way, and the newest where the part is now: as many as Babylon's rings
		expect(middles()).toHaveLength(92)
		expect(reach(middles())).toBeCloseTo(Math.PI * 1.5, 1)
	})

	it('stays as it is while the effects are not moved on (paused)', () => {
		const { step, middles } = stepped(60)
		const before = middles()
		for (let frame = 0; frame < 30; frame++) step(0)
		const after = middles()
		for (let i = 0; i < before.length; i++) expect(distance(before[i], after[i])).toBeLessThan(1e-6)
	})

	it('is drawn where its part is now after a long frame (a tab come back to)', () => {
		const { step, middles } = stepped(60)
		step(5)
		const points = middles()
		// a quarter turn a second, 5 seconds on from 2: all of it where the part is
		for (const point of points) expect(distance(point, points.at(-1)!)).toBeLessThan(1e-3)
	})

	it('of a file of before, in frames (`length`), is read in seconds, as long as it was at 60 frames a second', () => {
		// (the client's reader, which the lite effects are read with)
		const file = readFxFile({ streak: { parts: [{ trail: { width: 0.3, length: 45 } }, { trail: { time: 1, length: 45 } }] } })
		const [first, second] = file.streak.parts as { trail: FxTrail & { length?: number } }[]
		expect(first.trail).toEqual({ width: 0.3, time: 0.75 })
		expect(second.trail).toEqual({ time: 1 })
	})

	it('goes round in a curve where the frames show only corners, and straight on in one piece each', () => {
		const pieces = (turns: number) => {
			const { fx } = system()
			const def: FxDef = { parts: [{ orbit: { radius: 2, turns }, trail: { width: 0.2, taper: false, time: 0.2 } }] }
			const middles: number[] = []
			const trails = fx.trails as unknown as { piece(a: Float32Array, from: number, b: Float32Array, to: number, ...rest: unknown[]): void }
			fx.play(def, { at: { x: 0, z: 0 } })
			for (let frame = 0; frame < 60; frame++) fx.update(1 / 60)
			trails.piece = (a, from, b, to) => void middles.push(Math.hypot((a[from] + b[to]) / 2, (a[from + 2] + b[to + 2]) / 2))
			fx.update(1 / 60)
			return middles.filter((far) => far > 0.5)
		}
		// four turns a second: 24 degrees a frame, whose chords would come 4 cm inside the circle
		const swung = pieces(4)
		expect(swung.length).toBeGreaterThan(20)
		for (const far of swung.slice(3, -6)) expect(Math.abs(far - 2)).toBeLessThan(0.03)
		expect(pieces(0.25).length).toBeLessThan(16)
	})
})
