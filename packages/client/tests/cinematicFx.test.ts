/**
 * The effects lane as the editor's preview plays it: a clip seeked into plays (a scrub, ▶ from the playhead), a pause
 * holds what it played, and one that lasts (`for`) plays for all of it, again as it ends by itself sooner
 */
import { fake } from '#client/api/testing'
import { nullCinematicStage, type Stage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { Cut, readCinematic } from '@v12-engine/client'

/** An effect of `length` seconds, played on a stage of plain data: what was done to it is written down */
function staged(length: number) {
	const did: string[] = []
	const playing: { end: () => void; held: boolean }[] = []
	let count = 0
	const stage = fake<Stage>({
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		named: () => undefined,
		where: () => undefined,
		fx: (name: string) => {
			const n = ++count
			did.push(`play ${name} ${n}`)
			let end!: () => void
			const done = new Promise<void>((resolve) => (end = resolve))
			const effect = { end, held: false }
			playing.push(effect)
			return {
				length,
				done,
				hold: (held: boolean) => (effect.held = held),
				stop: (options?: { mode?: string }) => (did.push(`stop ${n}${options?.mode ? ` ${options.mode}` : ''}`), end())
			}
		}
	})
	const cut = new Cut(stage)
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { cut, run, did, playing }
}

const def = (item: Record<string, unknown>) =>
	readCinematic({ id: 'x', length: 5, lanes: [{ id: 'f', kind: 'fx', items: [{ at: 1, fx: 'fire', where: { x: 0, z: 0 }, ...item }] }] })

describe('the effects lane', () => {
	it('plays a clip seeked into, from its start: a scrub over it, or play from the playhead', async () => {
		const { cut, run, did } = staged(Infinity)
		void cut.play(def({ for: 2 }))
		cut.seek(2)
		await run(1 / 60)
		expect(did).toEqual(['play fire 1'])
		// seeked again inside it: the one before stopped, played anew
		cut.seek(2.5)
		await run(1 / 60)
		expect(did).toEqual(['play fire 1', 'stop 1', 'play fire 2'])
		// seeked past it: stopped, nothing played
		cut.seek(4)
		await run(1 / 60)
		expect(did).toEqual(['play fire 1', 'stop 1', 'play fire 2', 'stop 2'])
	})

	it('leaves out one that ends by itself (no `for`) seeked into after it is over', async () => {
		const { cut, run, did } = staged(0.5)
		void cut.play(def({}))
		cut.seek(1.2)
		await run(1 / 60)
		expect(did).toEqual(['play fire 1'])
		cut.seek(2)
		await run(1 / 60)
		expect(did.slice(1)).toEqual(['stop 1', 'play fire 2', 'stop 2 at-once'])
	})

	it('holds what it played while the cinematic is paused, and lets it go as it plays again; a scrub leaves none behind', async () => {
		const { cut, run, playing, did } = staged(Infinity)
		void cut.play(def({ for: 2 }))
		cut.clock.pause()
		cut.seek(1.5)
		await run(1 / 60)
		expect(playing.at(-1)?.held).toBe(true)
		// scrubbed on while paused: the one before is gone at once, nothing of it left standing
		cut.seek(1.8)
		await run(1 / 60)
		expect(did).toEqual(['play fire 1', 'stop 1 at-once', 'play fire 2'])
		cut.clock.resume()
		expect(playing.at(-1)?.held).toBe(false)
		cut.clock.pause()
		expect(playing.at(-1)?.held).toBe(true)
	})

	it('plays one that lasts for all of its `for`: again as it ends sooner, stopped as the item ends', async () => {
		const { cut, run, did, playing } = staged(0.5)
		void cut.play(def({ for: 2 }))
		await run(1.1)
		expect(did).toEqual(['play fire 1'])
		// it ended by itself, a second and a half before the item does
		playing[0].end()
		await run(1 / 60)
		expect(did).toEqual(['play fire 1', 'play fire 2'])
		await run(2)
		expect(did).toEqual(['play fire 1', 'play fire 2', 'stop 2'])
	})
})
