/**
 * The director (cinematic plan A2, `client.cinematics`): plays a cinematic of the view's, a def or a script on a cut
 * of its own, makes way for it as its options say and puts things back, hands out what to pause, seek and stop it by,
 * says how it ended, keeps a queue, is held by the pause menu, and loads ahead
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it, vi } from 'vitest'
import { type CameraPose, type Cinematic, type CinematicHost, CinematicPlayer, type HudWidget, readCinematic } from '@v12-engine/client'
import { Logger } from '@v12-engine/engine'
import type { CinematicInfo } from '#client/client/ui'

const pose = (x: number): CameraPose => ({ x, z: 0, distance: 20, yaw: 0, pitch: 0.8 })

/** A host of plain data: what the director asked of it is written down */
function host() {
	let at = pose(0)
	const calls: string[] = []
	const frames: (CinematicInfo | null)[] = []
	const hidden: (readonly HudWidget[] | undefined)[] = []
	let menu = false
	const log = new Logger({ level: 'error' })
	const errors = vi.spyOn(log, 'error').mockImplementation(() => {})
	const def = readCinematic({
		id: 'td.data',
		lanes: [
			{
				id: 'camera',
				kind: 'camera',
				items: [
					{ at: 0, value: pose(0) },
					{ at: 4, value: pose(40) }
				]
			},
			{ id: 'dialog', kind: 'dialog', items: [{ at: 1, for: 1, speaker: 'td.commander', text: 'Hold.' }] }
		],
		play: { back: true }
	})
	const script: Cinematic = async (cut) => {
		await cut.camera({ at: { x: 10, z: 0 } }, 1)
		await cut.wait(1)
	}
	const fake: CinematicHost = {
		stage: {
			...nullCinematicStage(),
			camera: { pose: () => at, setPose: (next) => (at = next), shake: () => {} },
			where: () => undefined,
			playClip: () => true,
			say: () => () => {}
		},
		log,
		entry: (id) => ({ 'td.data': def, 'td.script': script, 'td.both': { def, play: script, hold: true }, 'td.bad': {} })[id],
		hold: () => (calls.push('hold'), () => calls.push('release')),
		lockInput: () => (calls.push('lock'), () => calls.push('unlock')),
		hideHud: (kept) => (calls.push('hide'), hidden.push(kept), () => calls.push('show')),
		frame: (info) => frames.push(info),
		camera: {
			pose: () => at,
			setPose: (next) => (calls.push(`back to ${next.x}`), (at = next)),
			easeTo: (next) => calls.push(`ease to ${next.x}`)
		},
		held: () => menu,
		preload: () => (calls.push('preload'), Promise.resolve())
	}
	const player = new CinematicPlayer(fake)
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			player.frame(1 / 60)
			await Promise.resolve()
		}
		await Promise.resolve()
		await Promise.resolve()
	}
	return { player, run, calls, frames, hidden, errors, def, script, x: () => at.x, menu: (open: boolean) => (menu = open) }
}

describe('the director', () => {
	it('plays a script to its end: makes way as the options say, and puts things back after', async () => {
		const { player, run, calls, frames, script, x } = host()
		const playing = player.play(script, { hold: true })
		expect(player.current).toBe(playing)
		expect(calls).toEqual(['hold', 'lock', 'hide'])
		expect(frames).toEqual([{ letterbox: true, skippable: true }])
		await run(2.1)
		expect(await playing.done).toBe('ended')
		expect(x()).toBe(10)
		expect(player.current).toBeNull()
		expect(calls.slice(3)).toEqual(['unlock', 'show', 'ease to 0', 'release'])
		expect(frames[1]).toBeNull()
	})

	it('says when the one playing has made the picture its own: the camera taken from where the game had it', async () => {
		const { player, run, script } = host()
		expect(player.shown).toBe(false)
		const playing = player.play(script)
		// it plays, and the game's own view is still what is drawn
		expect(player.shown).toBe(false)
		await run(0.5)
		expect(player.shown).toBe(true)
		await run(1.6)
		await playing.done
		expect(player.shown).toBe(false)
	})

	it("plays one of the view's by id, the way the view says, with the caller's word over it", async () => {
		const { player, run, calls, frames, x } = host()
		// the data says `back`; the caller says a letterbox of 2.39
		const playing = player.play('td.data', { letterbox: 2.39 })
		expect(playing.id).toBe('td.data')
		expect(frames[0]).toEqual({ letterbox: 2.39, skippable: true })
		await run(4.1)
		expect(await playing.done).toBe('ended')
		expect(x()).toBe(0)
		expect(calls).toContain('back to 0')
		// both: the entry's `hold`
		const both = player.play('td.both')
		expect(calls.filter((call) => call === 'hold')).toHaveLength(1)
		both.stop()
		expect(await both.done).toBe('stopped')
	})

	it('is over at once, saying so, for one the view has not or that is neither data nor a script', async () => {
		const { player, errors } = host()
		expect(await player.play('td.none').done).toBe('stopped')
		expect(await player.play('td.bad').done).toBe('stopped')
		expect(errors).toHaveBeenCalledTimes(2)
		expect(player.current).toBeNull()
	})

	it('skips, stops and replaces, each its own outcome; the player is back where the first began', async () => {
		const { player, run, calls, script, x } = host()
		const first = player.play(script)
		await run(0.5)
		const second = player.play(script, { back: true })
		expect(await first.done).toBe('replaced')
		expect(player.current).toBe(second)
		// the first's way made is undone, the second's is kept: the frame stays on
		await run(0.1)
		expect(calls.filter((call) => call === 'show')).toHaveLength(1)
		expect(calls.filter((call) => call === 'ease to 0')).toHaveLength(0)
		second.stop('skipped')
		expect(await second.done).toBe('skipped')
		// back to where the first began, not where the second did
		expect(x()).toBe(0)
		expect(calls).toContain('back to 0')
		const third = player.play(script)
		third.stop()
		expect(await third.done).toBe('stopped')
	})

	it('pauses, resumes, seeks and slows the one playing', async () => {
		const { player, run, x } = host()
		const playing = player.play('td.data')
		await run(1)
		expect(x()).toBeCloseTo(10, 0)
		playing.pause()
		expect(playing.paused).toBe(true)
		await run(1)
		expect(x()).toBeCloseTo(10, 0)
		playing.resume()
		playing.seek(3)
		expect(x()).toBeCloseTo(30, 5)
		playing.rate(0.5)
		await run(1)
		expect(x()).toBeCloseTo(35, 0)
		expect(playing.clock.rate).toBe(0.5)
	})

	it('is held while the pause menu is open, and goes on when it closes', async () => {
		const { player, run, menu, x } = host()
		player.play('td.data')
		await run(1)
		menu(true)
		await run(2)
		expect(x()).toBeCloseTo(10, 0)
		menu(false)
		await run(1)
		expect(x()).toBeCloseTo(20, 0)
	})

	it('starts part way in and at a rate, as the options say', async () => {
		const { player, run, x } = host()
		const playing = player.play('td.data', { startAt: 2, rate: 2 })
		expect(x()).toBeCloseTo(20, 5)
		expect(playing.clock.time).toBe(2)
		await run(0.5)
		expect(x()).toBeCloseTo(30, 0)
	})

	it('keeps the hands held without hiding the HUD, or hides the HUD but for parts', async () => {
		const { player, calls, hidden, script } = host()
		const a = player.play(script, { holdInput: true })
		expect(calls).toEqual(['lock'])
		a.stop()
		await a.done
		const b = player.play(script, { hud: ['minimap', 'objectives'] })
		expect(hidden).toEqual([['minimap', 'objectives']])
		b.stop()
		await b.done
	})

	it('queues: waits its turn, takes the place, or is not played at all', async () => {
		const { player, run, script } = host()
		const first = player.play(script)
		const waiting = player.queue(script)
		expect(player.queued).toEqual([undefined])
		const ignored = await player.queue('td.data', { interrupt: 'ignore' })
		expect(await ignored.done).toBe('ignored')
		expect(player.current).toBe(first)
		await run(2.1)
		expect(await first.done).toBe('ended')
		const second = await waiting
		expect(player.current).toBe(second)
		expect(player.queued).toEqual([])
		const replacing = await player.queue('td.data', { interrupt: 'replace' })
		expect(await second.done).toBe('replaced')
		expect(player.current).toBe(replacing)
		// nothing playing: a queued one plays at once
		player.stopAll()
		expect(await replacing.done).toBe('stopped')
		const alone = await player.queue(script)
		expect(player.current).toBe(alone)
		alone.stop()
	})

	it('tells what listens of starts, ends, pauses and seeks; loads ahead what a cinematic names', async () => {
		const { player, calls, script, def } = host()
		const heard: (string | null)[] = []
		const off = player.onChange((playing) => heard.push(playing ? (playing.paused ? 'paused' : 'playing') : null))
		const playing = player.play(script)
		playing.pause()
		playing.resume()
		playing.stop()
		await playing.done
		expect(heard).toEqual(['playing', 'paused', 'playing', null])
		off()
		await player.preload('td.data')
		await player.preload(def)
		await player.preload('td.script')
		expect(calls.filter((call) => call === 'preload')).toHaveLength(2)
	})
})
