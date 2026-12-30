/** Loose things of a film (`kit/tumble.ts`): kicked, they roll and lie still again; they are always over the ground, and the same every time */
import { describe, expect, it } from 'vitest'
import { type LooseKind, type LooseThing, type Tumble, tumble } from '../src/cinematics/kit/tumble'

const KINDS: LooseKind[] = ['skull', 'cranium', 'bone', 'helmet']
const LEVEL = () => 0
/** Hollows and rises, as on the hill */
const ROLLS = (x: number, z: number) => Math.sin(x * 0.7) * 0.16 + Math.cos(z * 0.9) * 0.12 + x * 0.05

const many = (count: number): LooseThing[] =>
	Array.from({ length: count }, (_, i) => ({
		kind: KINDS[i % 4],
		at: { x: (i % 8) * 0.9 - 3.2 + (i % 3) * 0.2, z: Math.floor(i / 8) * 0.9 - 3.2 },
		size: 1.6
	}))
const run = (tumbled: Partial<Tumble>) =>
	tumble({ things: [{ kind: 'skull', at: { x: 0, z: 0 }, size: 1.6 }], ground: LEVEL, from: 0, until: 8, ...tumbled })
/** A foot that comes along x through a place, a second after the beginning, at so many metres a second */
const foot = (z: number, speed: number) => (world: number) => (world > 0.5 && world < 1.5 ? { x: (world - 1) * speed, z, r: 0.16 } : undefined)

describe('loose things', () => {
	it('lie still from the first second when nothing touches them', () => {
		const things = many(24)
		const { pose, knocks } = run({ things, ground: ROLLS, until: 20 })
		things.forEach((_, i) => {
			const [first, last] = [pose(i, 0), pose(i, 20)]
			expect(Math.hypot(first[0] - last[0], first[2] - last[2])).toBeLessThan(0.06)
		})
		expect(knocks.filter(({ at }) => at > 1)).toEqual([])
	})

	it.each(KINDS)('a %s that is kicked goes away and comes to rest', (kind) => {
		const { pose, knocks } = run({ things: [{ kind, at: { x: 0, z: 0 }, size: 1.6, turned: 0.4 }], pushers: [foot(0, 4)] })
		const [before, after, end] = [pose(0, 0.6), pose(0, 5), pose(0, 8)]
		expect(after[0] - before[0]).toBeGreaterThan(0.5)
		expect(after[0] - before[0]).toBeLessThan(8)
		expect(end).toEqual(after)
		expect(knocks.some(({ at, speed }) => at < 1.2 && speed > 1)).toBe(true)
	})

	it('a skull that is kicked rolls: it turns as it goes', () => {
		const { pose } = run({ pushers: [foot(0, 3)] })
		const turnedBy = [...Array(40).keys()].reduce((sum, i) => {
			const [a, b] = [pose(0, 1 + i * 0.05), pose(0, 1.05 + i * 0.05)]
			return sum + 2 * Math.acos(Math.min(1, Math.abs(a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6])))
		}, 0)
		expect(turnedBy).toBeGreaterThan(1.5)
	})

	it('never sink in the ground nor fly off, whatever goes among them', () => {
		const things = many(60)
		const { pose } = run({
			things,
			ground: ROLLS,
			until: 24,
			pushers: [
				foot(0, 6),
				(world) =>
					world < 18
						? { x: Math.sin(world) * 2.5, z: Math.cos(world * 0.7) * 2.5, r: 0.17, h: 0.12 + 0.2 * Math.max(0, Math.sin(world * 5)) }
						: undefined,
				// a body thrown down among them, that slides
				(world) =>
					world > 8
						? {
								x: -2 + Math.min(world - 8, 1) * 3,
								z: 1,
								r: 0.42,
								h: Math.max(2 - (world - 8) * 6, 0.3),
								to: { x: -3.6 + Math.min(world - 8, 1) * 3, z: 1.4, h: 0.3 }
							}
						: undefined
			],
			bursts: [{ at: 14, place: { x: 0, z: 0 }, force: 6, radius: 4 }]
		})
		for (let world = 0; world <= 24; world += 0.05)
			things.forEach(({ at }, i) => {
				const [x, y, z] = pose(i, world)
				expect(y - ROLLS(x, z)).toBeGreaterThan(0.005)
				expect(y - ROLLS(x, z)).toBeLessThan(2.5)
				expect(Math.hypot(x - at.x, z - at.z)).toBeLessThan(14)
			})
		things.forEach((_, i) => expect(pose(i, 24)).toEqual(pose(i, 23)))
	})

	it('a burst throws what is near and leaves what is far', () => {
		const things: LooseThing[] = [0.6, 6].map((x) => ({ kind: 'skull', at: { x, z: 0 }, size: 1.6 }))
		const { pose } = run({ things, bursts: [{ at: 2, place: { x: 0, z: 0 }, force: 5, radius: 3 }] })
		expect(pose(0, 2.2)[1]).toBeGreaterThan(pose(0, 1.9)[1] + 0.1)
		expect(pose(0, 6)[0]).toBeGreaterThan(1.2)
		expect(pose(1, 6)).toEqual(pose(1, 1))
	})

	it('are where they were when the same is asked twice', () => {
		const asked = { things: many(30), ground: ROLLS, pushers: [foot(0, 5)], bursts: [{ at: 3, place: { x: 1, z: 1 }, force: 5, radius: 4 }] }
		const [one, two] = [run(asked), run(asked)]
		for (const world of [0, 1, 1.37, 3.2, 8]) for (let i = 0; i < 30; i++) expect(one.pose(i, world)).toEqual(two.pose(i, world))
	})

	it('sixty of them, over a film of 170 seconds with ten feet among them, are worked out in under two seconds', () => {
		const feet = Array.from({ length: 10 }, (_, i) => (world: number) => ({
			x: Math.sin(world * 0.8 + i) * 3,
			z: Math.cos(world * 0.6 + i * 2) * 3,
			r: 0.17
		}))
		const began = performance.now()
		run({ things: many(60), ground: ROLLS, until: 170, pushers: feet })
		expect(performance.now() - began).toBeLessThan(2000)
	})
})
