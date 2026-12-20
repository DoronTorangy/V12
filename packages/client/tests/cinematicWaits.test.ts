/**
 * Waiting and triggers (cinematic plan D2): a def's wait for Enter stands its clock still until Enter comes (another
 * key does not), then it goes on; a script waits for a unit's death; a wait on a cue the rules never send gives up
 * after its timeout, counted while the clock stands; a parallel wait does not stand anything still and is heard when
 * over; a race lets go of the steps that lost; a wait on a condition; a seek past a wait does not wait
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { type CinematicPose, Cut, type CutInput, readCinematic } from '@v12-engine/client'
import type { SessionEvent } from '@v12-engine/engine'
import type { Stage } from '#client/client/cinematic'

/** A stage whose input and events the test sends, the camera a pose of plain data */
function staged() {
	let pose: CinematicPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
	const inputs = new Set<(input: CutInput) => void>()
	const events = new Set<(event: SessionEvent) => void>()
	const alive = new Set([1, 2])
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => pose, setPose: (next: CinematicPose) => void (pose = next), shake: () => {} },
		where: (id: number) => (alive.has(id) ? { x: id, z: 0 } : undefined),
		named: (name: string) => ({ hero: 1, gate: 2 })[name],
		playClip: () => false,
		onInput: (listener: (input: CutInput) => void) => (inputs.add(listener), () => inputs.delete(listener)),
		onEvent: (listener: (event: SessionEvent) => void) => (events.add(listener), () => events.delete(listener))
	} as Stage
	const cut = new Cut(stage)
	const frames = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		for (let i = 0; i < 5; i++) await Promise.resolve()
	}
	const key = (code: string) => {
		for (const listener of [...inputs]) listener({ kind: 'key', code, key: code })
	}
	const event = (sent: SessionEvent) => {
		for (const listener of [...events]) listener(sent)
	}
	return { cut, frames, key, event, inputs, alive, pose: () => pose }
}

const camera = (x: number, at: number) => ({ at, value: { x, z: 0, distance: 20, yaw: 0, pitch: 0.8 } })

describe('a def that waits', () => {
	it('stands still on a wait for Enter until it comes, another key not, then goes on', async () => {
		const { cut, frames, key, pose } = staged()
		const def = readCinematic({
			id: 'wait',
			lanes: [
				{ id: 'camera', kind: 'camera', items: [camera(0, 0), camera(30, 3)] },
				{ id: 'control', kind: 'control', items: [{ at: 1, wait: 'key', key: 'Enter', hook: 'pressed' }] }
			]
		})
		const heard: unknown[] = []
		cut.on('pressed', (_, event) => void heard.push(event.params?.came))
		let over = false
		void cut.play(def).then(() => (over = true))
		await frames(3)
		// the clock stood on the wait: the camera a third of the way
		expect(cut.clock.time).toBeCloseTo(1, 1)
		expect(pose().x).toBeCloseTo(10, 0)
		key('Space')
		await frames(0.5)
		expect(cut.clock.time).toBeCloseTo(1, 1)
		key('Enter')
		await frames(2.2)
		expect(heard).toEqual([true])
		expect(over).toBe(true)
		expect(pose().x).toBeCloseTo(30)
	})

	it('gives up on a cue the rules never send after its timeout, counted while the clock stands', async () => {
		const { cut, frames } = staged()
		const def = readCinematic({
			id: 'cue',
			lanes: [{ id: 'control', kind: 'control', items: [{ at: 0.5, wait: 'cue', cue: 'gateOpen', timeout: 2 }] }],
			length: 1
		})
		const waited: unknown[] = []
		cut.on('lane:control:waited', (_, event) => void waited.push(event.params?.came))
		let over = false
		void cut.play(def).then(() => (over = true))
		await frames(2)
		expect(over).toBe(false)
		// paused: the timeout waits too
		cut.clock.pause()
		await frames(2)
		expect(over).toBe(false)
		cut.clock.resume()
		await frames(1.2)
		expect(waited).toEqual([false])
		expect(over).toBe(true)
	})

	it('a parallel wait stands nothing still, and is heard when over; a seek past a wait does not wait', async () => {
		const { cut, frames, key } = staged()
		const def = readCinematic({
			id: 'parallel',
			lanes: [
				{
					id: 'control',
					kind: 'control',
					items: [
						{ at: 0.2, wait: 'click', parallel: true, hook: 'clicked' },
						{ at: 0.5, wait: 'key' }
					]
				}
			],
			length: 2
		})
		const heard: string[] = []
		cut.on('clicked', () => void heard.push('clicked'))
		void cut.play(def).catch(() => {})
		await frames(0.4)
		expect(cut.clock.time).toBeGreaterThan(0.35)
		cut.seek(1)
		await frames(0.5)
		expect(cut.clock.time).toBeGreaterThan(1.4)
		key('KeyA')
		expect(heard).toEqual([])
	})

	it('reads its waits, and says what one lacks', () => {
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'control', items: [{ at: 0, wait: 'nap' }] }] })).toThrow(/wait is one of/)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'control', items: [{ at: 0, wait: 'cue' }] }] })).toThrow(/cue/)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'control', items: [{ at: 0, wait: 'event' }] }] })).toThrow(/event/)
	})
})

describe('a script that waits', () => {
	it('waits for a unit’s death, not another’s', async () => {
		const { cut, frames, event } = staged()
		let over = false
		void cut.untilEvent('death', { unit: 'hero' }).then(() => (over = true))
		event({ type: 'death', id: 2, attack: true })
		await frames(0.1)
		expect(over).toBe(false)
		event({ type: 'death', id: 1, attack: true })
		await frames(0.1)
		expect(over).toBe(true)
	})

	it('races steps and lets go of the losers; waits for all; waits on a condition', async () => {
		const { cut, frames, key, inputs, alive } = staged()
		let raced = false
		void cut.race([cut.untilKey('KeyE'), cut.wait(0.5)]).then(() => (raced = true))
		expect(inputs.size).toBe(1)
		await frames(0.6)
		expect(raced).toBe(true)
		// the key's wait that lost hears no more
		expect(inputs.size).toBe(0)
		let all = false
		void cut.all([cut.untilKey(), cut.wait(0.2)]).then(() => (all = true))
		await frames(0.3)
		expect(all).toBe(false)
		key('KeyQ')
		await frames(0.1)
		expect(all).toBe(true)
		let gone = false
		void cut.untilWhen({ ref: 'gate', alive: false }).then(() => (gone = true))
		await frames(0.2)
		expect(gone).toBe(false)
		alive.delete(2)
		await frames(0.1)
		expect(gone).toBe(true)
		// a skip ends what waits
		const waiting = cut.untilClick().catch((error: Error) => error.message)
		cut.skip()
		expect(await waiting).toMatch(/skipped/)
	})
})
