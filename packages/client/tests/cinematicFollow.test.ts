/**
 * Following and framing (cinematic plan B2): a follow with a deadzone stands still while the unit shuffles within it
 * and moves once it leaves; a lead aims ahead of a runner; a lag of 0 is at once; `keep: 'free'` turns behind the way
 * it goes; a group is fitted whole at any spread (`fit`, and a follow with `fit`); a focus pushes in; `lookAt` keeps
 * the camera turned to a unit; the hand's wander is the same for the same seed and none of it piles up; the camera
 * lane's clips (follow, handheld, shake) play from a def, the keys standing aside while a follow lasts and a seek into
 * one putting the camera there at once
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { type CinematicPose, Cut, fitDistance, handheldAt, readCinematic } from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'
import type { Vec2 } from '@v12-engine/engine'

/** A stage whose entities stand where the test puts them, the camera a pose of plain data */
function staged(start: CinematicPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }) {
	let pose = start
	const where = new Map<number, Vec2>()
	const shakes: number[] = []
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => pose, setPose: (next: CinematicPose) => void (pose = next), shake: (strength: number) => shakes.push(strength) },
		where: (id: number) => where.get(id),
		named: (name: string) => ({ hero: 1, foe: 2 })[name],
		playClip: () => false
	} as Stage
	const cut = new Cut(stage)
	const frames = (seconds: number, move?: (t: number) => void) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			move?.(t)
			cut.frame(1 / 60)
		}
	}
	return { cut, where, pose: () => pose, shakes, frames }
}

describe('following', () => {
	it('stands still while the unit shuffles inside its deadzone, and follows once it leaves', () => {
		const { cut, where, pose, frames } = staged()
		where.set(1, { x: 0, z: 0 })
		cut.follow(1, { deadzone: 3, lag: 0 })
		frames(2, (t) => where.set(1, { x: Math.sin(t * 9) * 2, z: Math.cos(t * 7) * 2 }))
		expect(pose().x).toBeCloseTo(0, 6)
		expect(pose().z).toBeCloseTo(0, 6)
		where.set(1, { x: 10, z: 0 })
		frames(0.1)
		// it moves only as far as keeps the unit on the ring
		expect(pose().x).toBeCloseTo(7, 3)
	})

	it('leads a runner: it aims where the unit is going', () => {
		const { cut, where, pose, frames } = staged()
		where.set(1, { x: 0, z: 0 })
		cut.follow('hero', { lead: 1, lag: 0 })
		// 5 units a second along x
		frames(2, (t) => where.set(1, { x: t * 5, z: 0 }))
		const unit = where.get(1)!.x
		expect(pose().x - unit).toBeGreaterThan(4)
		expect(pose().x - unit).toBeLessThan(6)
	})

	it('catches up by its lag, and with keep free swings round behind the way it goes', () => {
		const slow = staged()
		slow.where.set(1, { x: 20, z: 0 })
		slow.cut.follow(1, { lag: 1 })
		slow.frames(0.25)
		const fast = staged()
		fast.where.set(1, { x: 20, z: 0 })
		fast.cut.follow(1, { lag: 0.1 })
		fast.frames(0.25)
		expect(slow.pose().x).toBeLessThan(fast.pose().x)
		expect(fast.pose().x).toBeCloseTo(20, 0)
		const free = staged()
		free.where.set(1, { x: 0, z: 0 })
		free.cut.follow(1, { keep: 'free', lag: 0 })
		free.frames(1, (t) => free.where.set(1, { x: t * 4, z: 0 }))
		expect(free.pose().yaw).toBeCloseTo(Math.PI / 2, 2)
	})

	it('lets go of what is gone, and a shot ends the follow', () => {
		const { cut, where, pose, frames } = staged()
		where.set(1, { x: 5, z: 5 })
		cut.follow(1, { lag: 0 })
		frames(0.1)
		where.delete(1)
		frames(0.1)
		where.set(1, { x: 40, z: 40 })
		frames(0.5)
		expect(pose().x).toBeCloseTo(5)
		cut.follow(1, { lag: 0 })
		void cut.camera({ at: { x: -10, z: 0 } }).catch(() => {})
		frames(0.5)
		expect(pose().x).toBeCloseTo(-10)
	})
})

describe('framing', () => {
	it('fits two units at any spread: both within the lens at the distance it takes', async () => {
		for (const apart of [2, 30, 400]) {
			const { center, distance } = fitDistance(
				[
					{ x: 0, z: 0 },
					{ x: apart, z: 0 }
				],
				{ padding: 4, fov: 34 }
			)
			expect(center.x).toBeCloseTo(apart / 2)
			// what the lens takes in at that distance, each side of the middle
			const half = distance * Math.tan((17 * Math.PI) / 180)
			expect(half).toBeGreaterThanOrEqual(apart / 2 + 4 - 1e-9)
			expect(distance).toBeGreaterThanOrEqual(8)
		}
		const { cut, where, pose, frames } = staged()
		where.set(1, { x: 0, z: 0 })
		where.set(2, { x: 100, z: 0 })
		const done = cut.fit(['hero', 'foe'], { seconds: 0.5 })
		frames(0.6)
		await done
		expect(pose().x).toBeCloseTo(50)
		expect(pose().distance * Math.tan((17 * Math.PI) / 180)).toBeGreaterThan(50)
		// a group kept framed as it spreads
		cut.follow(['hero', 'foe'], { fit: true, lag: 0 })
		where.set(2, { x: 300, z: 0 })
		frames(0.1)
		expect(pose().x).toBeCloseTo(150)
		expect(pose().distance * Math.tan((17 * Math.PI) / 180)).toBeGreaterThan(150)
	})

	it('pushes in on a unit, and keeps looking at one whatever the shots do', async () => {
		const { cut, where, pose, frames } = staged()
		where.set(1, { x: 30, z: 10 })
		const pushed = cut.focus('hero', { distance: 9, seconds: 0.5 })
		frames(0.6)
		await pushed
		expect(pose()).toMatchObject({ x: 30, z: 10, distance: 9 })
		cut.lookAt('foe')
		where.set(2, { x: 60, z: 60 })
		void cut.camera({ at: { x: 0, z: 0 } }, 0.5)
		frames(0.3)
		expect(pose().lookAt).toMatchObject({ x: 60, z: 60 })
		cut.lookAt(null)
	})
})

describe('handheld', () => {
	it('wanders the same for the same seed, otherwise for another, and does not pile up', () => {
		const a = handheldAt(3.3, { seed: 7, amount: 1 })
		expect(handheldAt(3.3, { seed: 7, amount: 1 })).toEqual(a)
		expect(handheldAt(3.3, { seed: 8, amount: 1 })).not.toEqual(a)
		expect(Math.abs(a.x)).toBeLessThanOrEqual(1)
		const run = (seed: number) => {
			const { cut, pose, frames } = staged()
			cut.seed = seed
			cut.handheld({ amount: 0.5 })
			const seen: number[] = []
			for (let i = 0; i < 6; i++) {
				frames(1)
				seen.push(pose().x)
			}
			return seen
		}
		const one = run(3)
		expect(run(3)).toEqual(one)
		// a camera standing still wanders around where it stands, not away
		for (const x of one) expect(Math.abs(x)).toBeLessThanOrEqual(0.5 + 1e-9)
	})
})

describe('the camera lane’s clips', () => {
	const def = readCinematic({
		id: 'follow',
		lanes: [
			{
				id: 'camera',
				kind: 'camera',
				items: [
					{ at: 0, value: { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 } },
					{ at: 1, for: 2, follow: 'hero', distance: 12, lag: 0 },
					{ at: 1, shake: 0.7 },
					{ at: 4, value: { x: -50, z: 0, distance: 20, yaw: 0, pitch: 0.8 } }
				]
			}
		]
	})

	it('reads a follow, a handheld and a shake, and wants how long a follow lasts', () => {
		expect(def.lanes[0].items).toHaveLength(4)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'camera', items: [{ at: 0, follow: 'hero' }] }] })).toThrow(/for/)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'camera', items: [{ at: 0, for: 1 }] }] })).toThrow(/follow/)
	})

	it('follows while the clip lasts, the keys standing aside; shakes at its start; a seek into it is there at once', () => {
		const { cut, where, pose, shakes, frames } = staged()
		where.set(1, { x: 30, z: 0 })
		void cut.play(def).catch(() => {})
		frames(0.5)
		// on the way between the keys
		expect(pose().x).toBeLessThan(0)
		frames(1)
		expect(pose()).toMatchObject({ x: 30, distance: 12 })
		expect(shakes).toEqual([0.7])
		where.set(1, { x: 35, z: 0 })
		frames(1)
		expect(pose().x).toBeCloseTo(35)
		// after it, the keys again
		frames(1.2)
		expect(pose().x).toBeLessThan(0)
		// a seek into the follow: over the unit at once, no shake again
		cut.seek(2)
		cut.frame(0)
		expect(pose().x).toBeCloseTo(35)
		expect(shakes).toEqual([0.7])
	})
})
