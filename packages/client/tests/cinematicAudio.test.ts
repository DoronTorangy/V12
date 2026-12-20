/**
 * The audio lane (cinematic plan D1), on a stage whose sound is written down (a fake `SoundPlayer`): a music clip
 * crossfades in over 2 s and the map's music returns when the cinematic is over; a stinger at a marker plays once as
 * it is reached, and not on a seek past or into it; a sound on a unit is heard where it is; a bus's volume for a
 * stretch, back after; `cut.audio` in code; what the lane reads
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { Cut, readCinematic } from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'

function staged() {
	let music = ['map-theme']
	const told: string[] = []
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: (id: number) => (id === 3 ? { x: 7, z: 8 } : undefined),
		named: (name: string) => (name === 'drummer' ? 3 : undefined),
		playClip: () => false,
		audio: {
			music: (tracks: string[], options: { crossfade?: number; volume?: number }) => {
				music = tracks
				told.push(`music ${tracks.join(',') || 'none'} over ${options.crossfade ?? 0}${options.volume !== undefined ? ` at ${options.volume}` : ''}`)
			},
			musicNow: () => music,
			musicVolume: (level: number, seconds: number) => void told.push(`music volume ${level} over ${seconds}`),
			play: (name: string, play: { at?: { x: number; z: number }; volume?: number; bus?: string }) =>
				void told.push(`${play.bus} ${name}${play.at ? ` at ${play.at.x},${play.at.z}` : ''}`),
			scale: (bus: string, level: number, seconds: number) => void told.push(`${bus} ${level} over ${seconds}`)
		}
	} as Stage
	const cut = new Cut(stage)
	const frames = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
	}
	return { cut, frames, told, music: () => music }
}

const def = readCinematic({
	id: 'battle',
	markers: [{ at: 1, name: 'drums' }],
	lanes: [
		{
			id: 'audio',
			kind: 'audio',
			items: [
				{ at: 0, music: 'battle', crossfade: 2 },
				{ at: 1, stinger: 'horn' },
				{ at: 1.5, sound: 'drum', on: 'drummer' },
				{ at: 2, for: 1, bus: 'ambience', level: 0.2, crossfade: 0.5 }
			]
		}
	],
	length: 4
})

describe('the audio lane', () => {
	it('crossfades its music in over 2 s, plays the stinger and the sound as they come, keys a bus, and gives the map’s music back', async () => {
		const { cut, frames, told, music } = staged()
		void cut.play(def).catch(() => {})
		expect(told).toEqual(['music battle over 2'])
		await frames(1.6)
		expect(told).toEqual(['music battle over 2', 'music horn', 'effects drum at 7,8'])
		await frames(1)
		expect(told[3]).toBe('ambience 0.2 over 0.5')
		await frames(1)
		expect(told[4]).toBe('ambience 1 over 0.5')
		expect(music()).toEqual(['battle'])
		cut.skip()
		// the map's music crossfades back
		expect(music()).toEqual(['map-theme'])
		expect(told[told.length - 1]).toBe('music map-theme over 1')
	})

	it('plays a stinger once as its marker is reached, not on a seek past or into it; music seeked into is set at once', async () => {
		const { cut, frames, told } = staged()
		void cut.play(def).catch(() => {})
		cut.seek(1.2)
		await frames(0.1)
		expect(told.filter((each) => each.includes('horn'))).toEqual([])
		expect(told.filter((each) => each.startsWith('music battle'))).toEqual(['music battle over 2', 'music battle over 0'])
		cut.seek(0.5)
		await frames(0.6)
		expect(told.filter((each) => each.includes('horn'))).toEqual(['music horn'])
	})

	it('reads what it is, and says what is wrong', () => {
		expect(readCinematic({ id: 'x', lanes: [{ id: 'a', kind: 'audio', items: [{ at: 0, music: null }] }] }).lanes[0].items[0]).toMatchObject({
			music: null
		})
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'a', kind: 'audio', items: [{ at: 0 }] }] })).toThrow(/music, a stinger/)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'a', kind: 'audio', items: [{ at: 0, bus: 'music' }] }] })).toThrow(/level/)
	})
})

describe('cut.audio', () => {
	it('sets the music, its volume, a voice, a bus; and puts the music and the bus back', () => {
		const { cut, told, music } = staged()
		cut.audio.music(['a', 'b'], { crossfade: 3, volume: 0.6 })
		cut.audio.musicVolume(0.2, 2)
		cut.audio.voice('commander.go')
		cut.audio.volume('effects', 0.3, 1)
		expect(music()).toEqual(['a', 'b'])
		cut.audio.reset(2)
		expect(music()).toEqual(['map-theme'])
		expect(told).toEqual([
			'music a,b over 3 at 0.6',
			'music volume 0.2 over 2',
			'voice commander.go',
			'effects 0.3 over 1',
			'music map-theme over 2',
			'effects 1 over 2'
		])
	})
})
