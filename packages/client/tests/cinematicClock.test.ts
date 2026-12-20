/**
 * The cut's clock (cinematic plan A2): everything in a cinematic goes by it, so pausing it holds the camera and the
 * lines, seeking it puts a def's lanes where they are at that time, and its rate is slow motion of the cinematic
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { type CameraPose, type Cinematic, Cut, CutClock, readCinematic } from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'

const pose = (x: number): CameraPose => ({ x, z: 0, distance: 20, yaw: 0, pitch: 0.8 })

/** A stage of plain data, and a cut on it: the camera a pose, lines in a list, clips in a list with where they started */
function staged() {
	let at = pose(0)
	const shown: string[] = []
	const said: string[] = []
	const clips: { id: number; clip: string; from?: number }[] = []
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => at, setPose: (next: CameraPose) => (at = next), shake: () => {} },
		named: (name: string) => (name === 'hero' ? 7 : undefined),
		where: () => undefined,
		playClip: (id: number, clip: string, options?: { from?: number }) => (clips.push({ id, clip, from: options?.from }), true),
		say: (_speaker: string, text: string) => {
			said.push(text)
			shown.push(text)
			return () => shown.splice(shown.indexOf(text), 1)
		}
	} as Stage
	const cut = new Cut(stage)
	/** Frames of the screen, a 60th of a second each */
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { cut, run, x: () => at.x, shown, said, clips }
}

/** Four seconds: the camera straight from 0 to 40, a line at 2.5 for 2 (cut off by the end), a clip at 3.5 */
const def = readCinematic({
	id: 'x',
	length: 4,
	lanes: [
		{
			id: 'camera',
			kind: 'camera',
			items: [
				{ at: 0, value: pose(0) },
				{ at: 4, value: pose(40) }
			]
		},
		{ id: 'dialog', kind: 'dialog', items: [{ at: 2.5, for: 2, speaker: 's', text: 'a line' }] },
		{ id: 'units', kind: 'units', items: [{ at: 3.5, unit: 'hero', clip: 'cheer' }] }
	]
})

describe('the cut on its clock', () => {
	it('pauses at a second, seeks to another, slows to half, and everything is where the def says at each moment', async () => {
		const { cut, run, x, shown, clips } = staged()
		let over = false
		void cut.play(def).then(() => (over = true))
		await run(1)
		expect(x()).toBeCloseTo(10, 0)
		expect(cut.time).toBeCloseTo(1, 5)

		// paused: frames go by, nothing moves
		cut.clock.pause()
		await run(1)
		expect(x()).toBeCloseTo(10, 0)
		expect(cut.time).toBeCloseTo(1, 5)
		cut.clock.resume()

		// seeked to 3.0: the camera is there at once, and the line that began at 2.5 shows with what is left of it
		cut.seek(3)
		expect(cut.time).toBe(3)
		expect(x()).toBeCloseTo(30, 5)
		expect(shown).toEqual(['a line'])
		await run(1 / 60)
		expect(clips).toEqual([])

		// at half rate: a second of the screen is half a second of the cinematic; the clip at 3.5 plays at its moment
		cut.clock.setRate(0.5)
		await run(1)
		expect(cut.time).toBeCloseTo(3.5, 1)
		expect(x()).toBeCloseTo(35, 0)
		expect(clips).toEqual([{ id: 7, clip: 'cheer', from: undefined }])
		expect(shown).toEqual(['a line'])
		// the line's 2 seconds end at 4.5, past the def's end at 4: the cut's end takes it away
		await run(1.05)
		expect(over).toBe(true)
		expect(x()).toBe(40)
		expect(shown).toEqual([])
	})

	it('seeks backwards: what played is played again from there, a clip from part way in', async () => {
		const { cut, run, shown, said, clips } = staged()
		void cut.play(def)
		await run(3.9)
		expect(said).toEqual(['a line'])
		expect(clips).toHaveLength(1)
		cut.seek(2)
		expect(shown).toEqual([])
		await run(0.6)
		expect(said).toEqual(['a line', 'a line'])
		// seeked into the clip's own time: it plays from so far in (a clip of a length, or every one without)
		cut.seek(3.7)
		await run(1 / 60)
		expect(clips[1]).toEqual({ id: 7, clip: 'cheer', from: expect.closeTo(0.2, 5) })
	})

	it("holds a script's own steps with the clock too, as they are the cut's timers", async () => {
		const { cut, run, x } = staged()
		let waited = false
		const script: Cinematic = async (cut) => {
			await cut.camera({ at: { x: 10, z: 0 } }, 1)
			await cut.wait(1)
			waited = true
		}
		void script(cut)
		await run(0.5)
		expect(x()).toBeGreaterThan(0)
		expect(x()).toBeLessThan(10)
		cut.clock.pause()
		const held = x()
		await run(2)
		expect(x()).toBe(held)
		expect(waited).toBe(false)
		cut.clock.resume()
		await run(1.6)
		expect(waited).toBe(true)
	})

	it('loops a stretch: reaching its end is a seek to its start', () => {
		const clock = new CutClock()
		const seeks: [number, number][] = []
		clock.onSeek((to, from) => seeks.push([to, from]))
		clock.loop = { from: 1, to: 3 }
		clock.advance(2.5)
		expect(clock.time).toBe(2.5)
		clock.advance(1)
		expect(clock.time).toBeCloseTo(1.5, 5)
		expect(seeks).toEqual([[expect.closeTo(1.5, 5), 3.5]])
		// a rate of 0 holds as a pause does; a rate below 0 is 0
		clock.setRate(0)
		expect(clock.advance(1)).toBe(0)
		clock.setRate(-2)
		expect(clock.rate).toBe(0)
	})

	it('tells what listens of pauses and rates, once per change', () => {
		const clock = new CutClock()
		const heard: string[] = []
		const off = clock.onPause((paused) => heard.push(paused ? 'paused' : 'resumed'))
		clock.onRate((rate) => heard.push(`rate ${rate}`))
		clock.pause()
		clock.pause()
		clock.setRate(0.5)
		clock.setRate(0.5)
		clock.resume()
		off()
		clock.pause()
		expect(heard).toEqual(['paused', 'rate 0.5', 'resumed'])
	})
})
