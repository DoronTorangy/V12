/**
 * Cinematic tracks: the camera keyed at moments, lines and clips put at theirs, made on the editor's timeline, kept in
 * a game's `tracks.json` and played in a cinematic by `cut.track`
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it, vi } from 'vitest'
import { type CameraPose, type CinematicTrack, Cut, poseAt, readTracks } from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'

const pose = (x: number): CameraPose => ({ x, z: 0, distance: 20, yaw: 0, pitch: 0.8 })
const track: CinematicTrack = {
	length: 4,
	camera: [
		{ at: 0, view: pose(0) },
		{ at: 2, view: 'over-the-gate' },
		{ at: 4, view: pose(40) }
	],
	lines: [{ at: 1, speaker: 'td.commander', text: 'Here they come.', seconds: 1 }],
	clips: [{ at: 3, unit: 'hero', clip: 'attack' }]
}
const views = (name: string) => (name === 'over-the-gate' ? pose(10) : undefined)

describe('a track', () => {
	it('has the camera between its keys, straight, a named view among them', () => {
		expect(poseAt(track, 0, views)?.x).toBe(0)
		expect(poseAt(track, 1, views)?.x).toBeCloseTo(5)
		expect(poseAt(track, 2, views)?.x).toBeCloseTo(10)
		expect(poseAt(track, 3, views)?.x).toBeCloseTo(25)
		expect(poseAt(track, 9, views)?.x).toBe(40)
		// a view the map does not have is passed over
		expect(poseAt(track, 1, () => undefined)?.x).toBeCloseTo(10)
	})

	it('is read from a tracks.json, and what is wrong is said', () => {
		expect(readTracks({ intro: track }).intro).toEqual(track)
		expect(Object.keys(readTracks({ intro: track, outro: track }))).toEqual(['intro', 'outro'])
		expect(() => readTracks({ intro: { ...track, length: 'long' } })).toThrow('intro.length is a number')
		expect(() => readTracks([])).toThrow()
	})

	it('plays in a cinematic: the camera along it, the lines and clips at their moments, and settles when over', async () => {
		let at = pose(0)
		const said: string[] = []
		const clips: [number, string][] = []
		const cut = new Cut({
			...nullCinematicStage(),
			camera: { pose: () => at, setPose: (next: CameraPose) => (at = next), shake: () => {} },
			view: views,
			track: (name: string) => (name === 'intro' ? track : undefined),
			where: () => undefined,
			playClip: (id: number, clip: string) => (clips.push([id, clip]), true),
			say: (speaker: string, text: string) => (said.push(`${speaker}: ${text}`), () => said.push('gone'))
		} as Stage)
		let over = false
		void cut.track('intro', { hero: 7 }).then(() => (over = true))
		const run = async (seconds: number) => {
			for (let t = 0; t < seconds; t += 1 / 60) cut.frame(1 / 60)
			await Promise.resolve()
		}
		await run(1.05)
		expect(at.x).toBeCloseTo(5, 0)
		expect(said).toEqual(['td.commander: Here they come.'])
		await run(1)
		expect(said).toEqual(['td.commander: Here they come.', 'gone'])
		await run(1)
		expect(clips).toEqual([[7, 'attack']])
		await run(1.1)
		expect(over).toBe(true)
		expect(at.x).toBe(40)
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		await cut.track('no-such-track')
		expect(warn).toHaveBeenCalled()
	})
})
