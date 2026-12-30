/**
 * Cinematics (item 52): a script of camera moves, following, clips and lines, timed by the screen's timers, and
 * skipped all at once
 */
import { describe, expect, it } from 'vitest'
import { LocalSession, playCinematic } from '@v12-engine/engine'
import { between, Cut, Skipped, type Stage, nullCinematicStage } from '#client/client/cinematic'
import type { CameraPose } from '#client/client/RtsCamera'
import { ENEMY, PLAYER, testWorld } from './helpers'

/** A stage of plain data: a camera that is a pose, entities that are points, clips that end when told, lines in a list */
function stage() {
	let pose: CameraPose = { x: 0, z: 0, distance: 30, yaw: 0, pitch: 1 }
	const entities = new Map<number, { x: number; z: number }>()
	const clips = new Map<number, (how?: 'done' | 'stopped') => void>()
	const stopped: number[] = []
	const lines: string[] = []
	const shown: string[] = []
	const fake: Stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ ...pose }), setPose: (to) => (pose = { ...to }), shake: () => {} },
		where: (id) => entities.get(id),
		playClip: (id, _clip, options) => {
			if (!entities.has(id)) return false
			clips.set(id, (how = 'done') => {
				clips.delete(id)
				options?.onEnd?.(how)
			})
			return true
		},
		stopClip: (id) => {
			stopped.push(id)
			clips.get(id)?.('stopped')
		},
		view: (name) => (name === 'gate' ? { x: 50, z: 60, distance: 25, yaw: 0.5, pitch: 0.9 } : undefined),
		say: (speaker, text) => {
			const line = `${speaker}: ${text}`
			lines.push(line)
			shown.push(line)
			return () => shown.splice(shown.indexOf(line), 1)
		}
	}
	/** Lets the screen's time go by, a frame at a time, the way the client does: the cut's clock and timers with it */
	const run = async (seconds: number, cut: Cut) => {
		for (let t = 0; t < seconds; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { fake, pose: () => pose, entities, clips, stopped, lines, shown, run }
}

describe('a cut', () => {
	it('moves the camera to a key over its seconds, along a curve, leaving what the key does not say', async () => {
		const { fake, pose, run } = stage()
		const cut = new Cut(fake)
		let done = false
		void cut.camera({ at: { x: 10, z: 20 }, distance: 20 }, 1).then(() => (done = true))
		await run(0.5, cut)
		expect(done).toBe(false)
		expect(pose().x).toBeGreaterThan(0)
		expect(pose().x).toBeLessThan(10)
		await run(0.6, cut)
		expect(done).toBe(true)
		expect(pose()).toEqual({ x: 10, z: 20, distance: 20, yaw: 0, pitch: 1 })

		await cut.camera({ yaw: 1 })
		expect(pose().yaw).toBe(1)
	})

	it('goes to a view of the map saved under a name, and stays where it is for a name the map does not have', async () => {
		const { fake, pose, run } = stage()
		const cut = new Cut(fake)
		void cut.camera('gate', 1)
		await run(1.1, cut)
		expect(pose()).toEqual({ x: 50, z: 60, distance: 25, yaw: 0.5, pitch: 0.9 })
		await cut.camera('nowhere')
		expect(pose()).toEqual({ x: 50, z: 60, distance: 25, yaw: 0.5, pitch: 0.9 })
	})

	it('follows an entity as it moves, until it is gone', async () => {
		const { fake, pose, entities, run } = stage()
		const cut = new Cut(fake)
		entities.set(7, { x: 40, z: 0 })
		cut.follow(7, { distance: 12 })
		await run(2, cut)
		expect(pose().x).toBeCloseTo(40, 0)
		expect(pose().distance).toBeCloseTo(12, 0)
		entities.set(7, { x: 40, z: 30 })
		await run(2, cut)
		expect(pose().z).toBeCloseTo(30, 0)
		entities.delete(7)
		await run(0.5, cut)
		expect(pose().z).toBeCloseTo(30, 0)
	})

	it('plays clips to their end, and goes on at once from one an entity does not have', async () => {
		const { fake, entities, clips } = stage()
		const cut = new Cut(fake)
		entities.set(3, { x: 0, z: 0 })
		let ended = false
		const clip = cut.clip(3, 'Cheer').then(() => (ended = true))
		await Promise.resolve()
		expect(ended).toBe(false)
		clips.get(3)!()
		await clip
		expect(ended).toBe(true)
		await cut.clip(99, 'Cheer')
	})

	it('stops a clip: `cut.stopClip` settles what waits for it, `.stop()` stops it and waits no more', async () => {
		const { fake, entities, clips, stopped } = stage()
		const cut = new Cut(fake)
		entities.set(3, { x: 0, z: 0 })
		let ended = false
		const dance = cut.clip(3, 'Dance', { loop: true }).then(() => (ended = true))
		await Promise.resolve()
		expect(ended).toBe(false)
		cut.stopClip(3)
		await dance
		expect(ended).toBe(true)
		expect(stopped).toEqual([3])

		const cheer = cut.clip(3, 'Cheer')
		cheer.stop()
		expect(stopped).toEqual([3, 3])
		expect(clips.has(3)).toBe(false)
		await expect(cheer).rejects.toBeInstanceOf(Skipped)
	})

	it('stops the clips it waits for as it is skipped, and not one that already ended', async () => {
		const { fake, entities, clips, stopped } = stage()
		const cut = new Cut(fake)
		entities.set(3, { x: 0, z: 0 })
		entities.set(4, { x: 0, z: 0 })
		const one = cut.clip(3, 'Cheer')
		const other = cut.clip(4, 'Cheer')
		clips.get(4)!()
		await other
		cut.skip()
		await expect(one).rejects.toBeInstanceOf(Skipped)
		expect(stopped).toEqual([3])
	})

	it('says a line for its seconds, or until it is clicked, and waits and checks', async () => {
		const { fake, shown, run } = stage()
		const cut = new Cut(fake)
		let said = false
		void cut.say('td.commander', 'Hold.', 1).then(() => (said = true))
		expect(shown).toEqual(['td.commander: Hold.'])
		await run(1.1, cut)
		expect(said).toBe(true)
		expect(shown).toEqual([])

		const long = cut.say('td.commander', 'A long line that would take a while to read, word after word.')
		cut.nextLine()
		await long
		expect(shown).toEqual([])

		let ready = false
		let checked = false
		void cut.until(() => ready).then(() => (checked = true))
		await run(0.2, cut)
		expect(checked).toBe(false)
		ready = true
		await run(0.1, cut)
		expect(checked).toBe(true)
	})

	it('is skipped all at once: what it waits for throws, and what comes after does too', async () => {
		const { fake, shown, run } = stage()
		const cut = new Cut(fake)
		const script = (async () => {
			await cut.camera({ at: { x: 50, z: 0 } }, 5)
			await cut.say('td.commander', 'Never said.')
		})()
		await run(0.5, cut)
		cut.skip()
		await expect(script).rejects.toBeInstanceOf(Skipped)
		expect(shown).toEqual([])
		await expect(cut.wait(1)).rejects.toBeInstanceOf(Skipped)
	})

	it('turns the camera the short way round', () => {
		const from = { x: 0, z: 0, distance: 1, yaw: 3, pitch: 1 }
		const to = { ...from, yaw: -3 }
		// from 3 to -3 the short way is up through pi, not down through 0
		expect(between(from, to, 0.5).yaw).toBeCloseTo(Math.PI, 5)
	})
})

describe('cinematics the rules play', () => {
	it('go to the screens of the players they are for, with whether the game waits and may be skipped', async () => {
		const world = await testWorld()
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		// (before the first tick they would wait for it)
		world.step()
		playCinematic(world, 'intro', { hold: true })
		playCinematic(world, 'theirs', { to: ENEMY, skippable: false })
		const cues = (session: LocalSession) => session.snapshot().events.filter((event) => event.type === 'cinematic')
		expect(cues(mine)).toEqual([{ type: 'cinematic', cinematic: 'intro', hold: true, skippable: true }])
		expect(cues(theirs)).toEqual([
			{ type: 'cinematic', cinematic: 'intro', hold: true, skippable: true },
			{ type: 'cinematic', cinematic: 'theirs', hold: false, skippable: false }
		])
	})
})
