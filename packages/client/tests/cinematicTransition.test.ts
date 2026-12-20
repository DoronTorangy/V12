/**
 * Transitions between shots (cinematic plan B3), the cut's side: `cut.transition` begins one on the stage's pass with
 * its def's defaults under the call's options, moves it from 0 to 1 over its seconds on the cut's clock (along its
 * ease, held by a pause), and ends it; a skip ends it at once; a shot names one; a camera key's transition plays as the
 * key is reached and not on a seek; a game's own is registered beside the client's, or in one's place; one not known
 * is said and over at once; a unit an iris opens on is found as it plays; a live one is told the seconds gone and its old
 * shot (the camera as it was, or as a key's was moving on)
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it, vi } from 'vitest'
import { type CinematicPose, Cut, readCinematic, TRANSITION_SECONDS, type TransitionDef, TransitionRegistry } from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'
import type { Vec2 } from '@v12-engine/engine'

/** A stage whose transition pass writes down what it is told */
function staged() {
	let pose: CinematicPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
	const told: string[] = []
	const progress: number[] = []
	const seconds: number[] = []
	let at: (() => Vec2 | undefined) | undefined
	let options: Record<string, unknown> = {}
	const transitions = new TransitionRegistry()
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => pose, setPose: (next: CinematicPose) => void (pose = next), shake: () => {} },
		where: (id: number) => (id === 7 ? { x: 3, z: 4 } : undefined),
		named: (name: string) => (name === 'hero' ? 7 : undefined),
		playClip: () => false,
		transitions,
		transition: {
			begin: (def: TransitionDef, played: Record<string, unknown>, where?: () => Vec2 | undefined) => {
				told.push(`begin ${def.id}`)
				options = played
				at = where
			},
			set: (t: number, elapsed?: number) => {
				progress.push(t)
				if (elapsed !== undefined) seconds.push(elapsed)
			},
			end: () => told.push('end')
		}
	} as Stage
	const cut = new Cut(stage)
	const frames = (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) cut.frame(1 / 60)
	}
	return { cut, told, progress, seconds, frames, transitions, pose: () => pose, options: () => options, at: () => at?.() }
}

describe('a transition at a cut', () => {
	it('begins, goes from 0 to 1 over its seconds on the cut’s clock, and ends', async () => {
		const { cut, told, progress, frames, options } = staged()
		let over = false
		const done = cut.transition('fade', { seconds: 1 }).then(() => (over = true))
		expect(told).toEqual(['begin fade'])
		// the def's colour, under the call's seconds
		expect(options()).toMatchObject({ color: 'black', seconds: 1 })
		frames(0.5)
		expect(progress[progress.length - 1]).toBeCloseTo(0.5, 1)
		cut.clock.pause()
		frames(1)
		expect(over).toBe(false)
		cut.clock.resume()
		frames(0.6)
		await done
		expect(progress[progress.length - 1]).toBe(1)
		expect(told).toEqual(['begin fade', 'end'])
		expect(TRANSITION_SECONDS).toBe(0.6)
	})

	it('a skip lets go of it at once', async () => {
		const { cut, told, frames } = staged()
		const played = cut.transition('dissolve').catch((error: Error) => error.message)
		frames(0.2)
		cut.skip()
		expect(await played).toMatch(/skipped/)
		expect(told).toEqual(['begin dissolve', 'end'])
	})

	it('a shot names one, and an iris finds its unit where it is', () => {
		const { cut, told, pose, at } = staged()
		void cut.shot({ at: { x: 50, z: 50 } }, { transition: { id: 'iris', at: { unit: 'hero' }, seconds: 0.4 } }).catch(() => {})
		expect(told).toEqual(['begin iris'])
		expect(pose().x).toBe(50)
		expect(at()).toEqual({ x: 3, z: 4 })
	})

	it('a game’s own beside the client’s, or in one’s place; one not known is said and over', async () => {
		const { cut, told, transitions } = staged()
		transitions.add({ id: 'td.shards', maskWGSL: 'return step(1.0 - t, fract(uv.x * 8.0));' })
		transitions.add({ id: 'fade', builtIn: 'fade', defaults: { color: '#ff0000', seconds: 2 } })
		expect(transitions.list().map((def) => def.id)).toContain('td.shards')
		void cut.transition('td.shards').catch(() => {})
		const warn = vi.spyOn(cut.log, 'warn').mockImplementation(() => {})
		await cut.transition('nope')
		expect(warn).toHaveBeenCalled()
		expect(told).toEqual(['begin td.shards'])
		expect(transitions.get('fade')?.defaults?.color).toBe('#ff0000')
	})

	it('a camera key’s transition plays as the key is reached, not on a seek', () => {
		const { cut, told, frames } = staged()
		const def = readCinematic({
			id: 'cuts',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }, hold: true },
						{ at: 1, value: { x: 40, z: 0, distance: 20, yaw: 0, pitch: 0.8 }, transition: { id: 'wipe', angle: 1 } },
						{ at: 3, value: { x: 80, z: 0, distance: 20, yaw: 0, pitch: 0.8 }, transition: 'dissolve' }
					]
				}
			]
		})
		void cut.play(def).catch(() => {})
		frames(1.1)
		expect(told).toEqual(['begin wipe'])
		cut.seek(3.5)
		expect(told.filter((each) => each.startsWith('begin'))).toEqual(['begin wipe'])
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'camera', items: [{ at: 0, value: { view: 'a' }, transition: 3 }] }] })).toThrow(
			/transition/
		)
	})

	it('a live one is told the seconds gone, and its old shot: the camera as it was, or as a key’s was moving on', () => {
		const { cut, seconds, frames, options } = staged()
		void cut.transition('dissolve', { source: 'live', seconds: 1, ease: 'inOutQuad' }).catch(() => {})
		expect(options().old).toMatchObject({ x: 0, z: 0 })
		frames(0.5)
		expect(seconds[seconds.length - 1]).toBeCloseTo(0.5, 1)
		cut.skip()
		const lane = staged()
		const def = readCinematic({
			id: 'moving',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 } },
						{ at: 1, value: { x: 10, z: 0, distance: 20, yaw: 0, pitch: 0.8 }, hold: true },
						{ at: 2, value: { x: 50, z: 0, distance: 20, yaw: 0, pitch: 0.8 }, transition: { id: 'dissolve', source: 'live' } }
					]
				}
			]
		})
		void lane.cut.play(def).catch(() => {})
		lane.frames(2.05)
		const old = lane.options().old as (seconds: number) => CinematicPose
		// held at 10 before the cut: it stays there
		expect(old(0).x).toBeCloseTo(10, 1)
		expect(old(1).x).toBeCloseTo(10, 1)
	})
})
