/**
 * Which way a shot points as it flies (`lite/projectiles/flight.ts`): along its way from the frame it leaves, its nose up
 * as it climbs its arc and down as it falls, to every side, at a flyer above and somebody below; and how one that spins
 * (`ShotDef.spin`) turns over about its own axes, over the way it goes
 */
import { describe, expect, it } from 'vitest'
import { flyShot, launchShot, type ShotFlight } from '#client/lite/projectiles/flight'
import { composeInto, turnInto } from '#client/lite/units/place'

const flat = () => 0
const FROM = { x: 20, z: 20 }

/** A shot from FROM at somebody `dx`, `dz` off and `up` high: every part of its way it is asked at */
function flown(dx: number, dz: number, options: { up?: number; arc?: number; lobbed?: boolean; point?: { x: number; y: number; z: number } } = {}) {
	const { up = 0, arc, lobbed, point } = options
	const to = { x: FROM.x + dx, z: FROM.z + dz }
	const flight = launchShot(FROM.x, FROM.z, flat, { tall: 2, point, facing: 9 }, arc)
	const seen: ShotFlight[] = []
	for (let part = 0; part <= 1.0001; part += 0.05) {
		const x = FROM.x + dx * part
		const z = FROM.z + dz * part
		flyShot(flight, x, z, flat, lobbed ? { from: FROM, to } : undefined, lobbed ? undefined : { x: to.x, y: up, z: to.z, tall: 2 })
		seen.push({ ...flight })
	}
	return seen
}

describe('the way a shot points', () => {
	it('is the way it goes from its first frame, to every side, straight at whom it is after', () => {
		for (let side = 0; side < 8; side++) {
			const way = (side * Math.PI) / 4
			for (const shot of flown(Math.sin(way) * 8, Math.cos(way) * 8)) {
				expect(Math.cos(shot.yaw - way)).toBeCloseTo(1, 6)
				// from the hands of a man of two to the middle of another: a little down
				expect(shot.pitch).toBeCloseTo(Math.atan2(0.2, 8), 6)
			}
		}
	})

	it('is up as it climbs its arc and down as it falls, level at the top, lobbed or after somebody', () => {
		for (const lobbed of [true, false]) {
			const way = flown(10, 0, { arc: 0.3, lobbed })
			expect(way[0].pitch).toBeLessThan(-0.5)
			expect(Math.abs(way[10].pitch)).toBeLessThan(0.15)
			expect(way.at(-1)!.pitch).toBeGreaterThan(0.5)
			for (let i = 1; i < way.length; i++) expect(way[i].pitch).toBeGreaterThan(way[i - 1].pitch)
		}
	})

	it('is the slope of the way it is drawn along, at a flyer above as well', () => {
		const way = flown(6, 6, { up: 5, arc: 0.1 })
		expect(way[0].pitch).toBeLessThan(-0.4)
		for (let i = 1; i < way.length; i++) {
			const [a, b] = [way[i - 1], way[i]]
			const slope = -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))
			expect(slope).toBeCloseTo((a.pitch + b.pitch) / 2, 2)
		}
		// to the middle of its body
		expect(way.at(-1)!.y).toBeCloseTo(6, 5)
	})

	it('leaves from its launch point, never backwards where that is past whom it is for', () => {
		const muzzle = { x: 21.2, y: 1.6, z: 20 }
		const [first] = flown(8, 0, { point: muzzle })
		expect([first.x, first.y, first.z]).toEqual([21.2, 1.6, 20])
		for (const shot of flown(1, 0, { point: muzzle })) expect(Math.sin(shot.yaw)).toBeCloseTo(1, 6)
	})

	it('goes on to where whom it was after was last seen', () => {
		const flight = launchShot(20, 20, flat, { tall: 2 })
		flyShot(flight, 21, 20, flat, undefined, { x: 28, y: 0, z: 20, tall: 2 })
		flyShot(flight, 24, 20, flat)
		expect(flight.aim).toEqual({ x: 28, y: 1, z: 20 })
		expect(flight.yaw).toBeCloseTo(Math.PI / 2, 6)
	})
})

describe('a shot that spins', () => {
	it('is turned about its own axes, before the way it goes', () => {
		const matrix = new Float32Array(16)
		// going along x, level; a quarter tumbled: its nose straight down, its side still across its way
		composeInto(matrix, 0, 5, 1, 5, Math.PI / 2, 0, 0, 2, 2, 2)
		turnInto(matrix, 0, 0, Math.PI / 2, 0)
		const near = (from: number, want: number[]) => want.forEach((value, i) => expect(matrix[from + i]).toBeCloseTo(value, 5))
		near(0, [0, 0, -2])
		near(8, [0, -2, 0])
		near(12, [5, 1, 5])
	})
})
