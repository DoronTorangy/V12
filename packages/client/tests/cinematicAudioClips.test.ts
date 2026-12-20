/**
 * The audio lane's sounds as clips (CN50), on a stage whose sounds are written down (a fake `CutSound` each): a sound of
 * a stretch is handed to code as it begins (`clip.handle`), faded in and out over its `in` and `out`, eased to its `to`,
 * and stopped at its end; one as long as its file (`whole`) over as it plays out; a seek into one starts it part way
 * into its file, a seek out of it stops it; one heard once rings out at a seek; the cinematic's pause pauses it; a
 * line's hold lets it play on; `cut.audio`'s sounds are handed back, and its loops stopped as the cinematic is over;
 * what the lane reads. One on a unit follows it every frame while it plays; one eased to another rate is where that puts
 * it in its file (CN52)
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { Cut, type CutSound, readCinematic, type SoundPlay } from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'

/** A sound written down: what it was asked, where it is, and over when told */
class Heard {
	asked: string[] = []
	duration = 0
	currentTime: number
	playing = true
	faded = 1
	panned = 0
	cut: Record<string, number> = {}
	speed = 1
	ended: Promise<void>
	started = Promise.resolve(true)
	end!: () => void
	constructor(
		readonly name: string,
		readonly play: SoundPlay
	) {
		this.currentTime = play.start ?? 0
		this.ended = new Promise((resolve) => (this.end = resolve))
	}
	stop(fade?: number) {
		this.asked.push(`stop ${fade ?? 0}`)
		this.playing = false
		this.end()
	}
	pause() {
		if (this.playing) this.asked.push('pause')
		this.playing = false
	}
	resume() {
		if (!this.playing) this.asked.push('resume')
		this.playing = true
	}
	seek(seconds: number) {
		this.asked.push(`seek ${seconds.toFixed(2)}`)
		this.currentTime = seconds
	}
	fade(level: number) {
		this.faded = level
	}
	rate(rate: number) {
		this.speed = rate
	}
	pan(pan: number) {
		this.panned = pan
	}
	lowpass(hz: number) {
		this.cut.lowpass = hz
	}
	highpass(hz: number) {
		this.cut.highpass = hz
	}
	spots: { x: number; z: number }[] = []
	at(spot: { x: number; z: number }) {
		this.spots.push({ ...spot })
	}
	volume() {}
	insert() {
		return () => {}
	}
	context = { currentTime: 0 }
}

function staged() {
	const heard: Heard[] = []
	/** Where the units are, by entity: `scout` is 7 */
	const units = new Map<number, { x: number; z: number }>()
	let now = 0
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: (id: number) => units.get(id),
		named: (name: string) => (name === 'scout' ? 7 : undefined),
		playClip: () => false,
		audio: {
			music: () => {},
			musicNow: () => [],
			musicVolume: () => {},
			play: (name: string, play: SoundPlay) => {
				const sound = new Heard(name, play)
				sound.context = {
					get currentTime() {
						return now
					}
				}
				heard.push(sound)
				return sound as unknown as CutSound
			},
			scale: () => {}
		}
	} as Stage
	const cut = new Cut(stage)
	/** The cinematic's frames, and the sounds' own time with them (each playing goes on as the clock does) */
	const frames = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			now += 1 / 60
			for (const sound of heard) if (sound.playing) sound.currentTime += (1 / 60) * sound.speed
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { cut, heard, frames, units }
}

const def = (items: Record<string, unknown>[], length = 6) => readCinematic({ id: 'x', length, lanes: [{ id: 'audio', kind: 'audio', items }] })

describe('a sound of the audio lane', () => {
	it('is handed to code as it begins, faded in and out, eased to its end’s, and stopped at its end', async () => {
		const { cut, heard, frames } = staged()
		const handles: unknown[] = []
		const ends: string[] = []
		cut.on('item:rain:start', (_, { clip }) => void handles.push(clip?.handle))
		cut.on('item:rain:end', (_, { why }) => void ends.push(why!))
		void cut.play(def([{ at: 0, for: 2, id: 'rain', sound: 'rain', in: 0.5, out: 0.5, lowpass: 400, to: { pan: 1, lowpass: 1600 } }])).catch(() => {})
		await frames(0.02)
		expect(handles).toEqual([heard[0]])
		expect(heard[0]!.play).toMatchObject({ bus: 'effects', lowpass: 400, start: 0 })
		expect(heard[0]!.faded).toBeLessThan(0.1)
		await frames(0.7)
		expect(heard[0]!.faded).toBeCloseTo(1)
		// half way: half way to its end's side, and an octave of the two up
		await frames(0.3)
		expect(heard[0]!.panned).toBeCloseTo(0.5, 1)
		expect(heard[0]!.cut.lowpass).toBeGreaterThan(700)
		expect(heard[0]!.cut.lowpass).toBeLessThan(900)
		await frames(0.85)
		expect(heard[0]!.faded).toBeLessThan(0.3)
		await frames(0.2)
		expect(heard[0]!.asked).toContain('stop 0.05')
		expect(ends).toEqual(['done'])
	})

	it('lasts as long as its file where it says so (whole), and is over as it plays out', async () => {
		const { cut, heard, frames } = staged()
		const ends: string[] = []
		cut.on('lane:audio:end', (_, { why }) => void ends.push(why!))
		void cut.play(def([{ at: 0, for: 1, whole: true, voice: 'speech' }])).catch(() => {})
		await frames(1.5)
		expect(ends).toEqual([])
		expect(cut.running({ lane: 'audio' })).toHaveLength(1)
		heard[0]!.end()
		await frames(0.05)
		expect(ends).toEqual(['ended'])
		expect(heard[0]!.play.bus).toBe('voice')
	})

	it('starts part way into its file at a seek into it, and stops at a seek out of it', async () => {
		const { cut, heard, frames } = staged()
		void cut.play(def([{ at: 1, for: 3, sound: 'bed', start: 2, rate: 2 }])).catch(() => {})
		cut.seek(2)
		await frames(0.02)
		expect(heard).toHaveLength(1)
		// 2 s into the file, and 1 s into the clip at twice the speed
		expect(heard[0]!.play.start).toBe(4)
		cut.seek(5)
		await frames(0.02)
		expect(heard[0]!.asked).toContain('stop 0.05')
	})

	it('puts back a sound that wanders from where the clock says, plays it on through a hold, and pauses with the cinematic', async () => {
		const { cut, heard, frames } = staged()
		void cut.play(def([{ at: 0, for: 4, sound: 'bed' }])).catch(() => {})
		await frames(0.1)
		const sound = heard[0]!
		sound.duration = 10
		sound.currentTime = 2
		await frames(0.02)
		expect(sound.asked.find((each) => each.startsWith('seek'))).toBe('seek 0.12')
		cut.clock.pause()
		expect(sound.asked).toContain('pause')
		cut.clock.resume()
		await frames(0.02)
		expect(sound.asked).toContain('resume')
		// held: it goes on, and is not put back after
		const release = cut.clock.hold()
		await frames(0.5)
		release()
		const seeks = sound.asked.filter((each) => each.startsWith('seek')).length
		await frames(0.2)
		expect(sound.asked.filter((each) => each.startsWith('seek')).length).toBe(seeks)
	})

	it('heard once: plays as its moment comes, not at a seek into it, and rings out at a seek; over as it plays out', async () => {
		const { cut, heard, frames } = staged()
		const ends: string[] = []
		cut.on('clip:end', (_, { why }) => void ends.push(why!))
		void cut.play(def([{ at: 0.5, stinger: 'horn' }])).catch(() => {})
		await frames(0.6)
		expect(heard).toHaveLength(1)
		heard[0]!.end()
		await frames(0.02)
		expect(ends).toEqual(['ended'])
		cut.seek(0.4)
		await frames(0.2)
		expect(heard).toHaveLength(2)
		cut.seek(3)
		await frames(0.02)
		expect(heard[1]!.asked).toEqual([])
		cut.seek(0.6)
		await frames(0.1)
		expect(heard).toHaveLength(2)
	})

	it('follows the unit it is on every frame while it plays, and no more once it is over', async () => {
		const { cut, heard, frames, units } = staged()
		units.set(7, { x: 3, z: 4 })
		void cut.play(def([{ at: 0, for: 1, sound: 'steps', on: 'scout' }])).catch(() => {})
		await frames(0.05)
		expect(heard[0]!.play.at).toEqual({ x: 3, z: 4 })
		units.set(7, { x: 10, z: 4 })
		await frames(0.05)
		expect(heard[0]!.spots.at(-1)).toEqual({ x: 10, z: 4 })
		// gone: where it last was
		units.delete(7)
		await frames(0.05)
		expect(heard[0]!.spots.at(-1)).toEqual({ x: 10, z: 4 })
		await frames(1)
		expect(heard[0]!.playing).toBe(false)
		const told = heard[0]!.spots.length
		units.set(7, { x: 20, z: 4 })
		await frames(0.1)
		expect(heard[0]!.spots).toHaveLength(told)
	})

	it('eases its rate to its end’s, and is where that puts it in its file: no seek, and a seek into it lands there', async () => {
		const { cut, heard, frames } = staged()
		void cut.play(def([{ at: 0, for: 2, sound: 'bed', rate: 1, to: { rate: 2 } }])).catch(() => {})
		await frames(0.02)
		heard[0]!.duration = 10
		await frames(0.98)
		expect(heard[0]!.speed).toBeCloseTo(1.5, 1)
		await frames(0.9)
		expect(heard[0]!.speed).toBeGreaterThan(1.9)
		// the sum of its rate: 3 s of the file in 2 s
		expect(heard[0]!.currentTime).toBeGreaterThan(2.8)
		expect(heard[0]!.asked.filter((each) => each.startsWith('seek'))).toEqual([])
		// a seek half way in: 1.25 s into the file (1 s at a rate from 1 to 1.5), at 1.5
		const { cut: other, heard: others, frames: otherFrames } = staged()
		void other.play(def([{ at: 0, for: 2, sound: 'bed', rate: 1, to: { rate: 2 } }])).catch(() => {})
		other.seek(1)
		await otherFrames(0.01)
		expect(others.at(-1)!.play.start).toBeCloseTo(1.25)
		expect(others.at(-1)!.play.rate).toBeCloseTo(1.5)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'a', kind: 'audio', items: [{ at: 0, sound: 's', to: { rate: 0 } }] }] })).toThrow(/to.rate/)
	})

	it('reads its shape, and says what is wrong', () => {
		const item = readCinematic({
			id: 'x',
			lanes: [{ id: 'a', kind: 'audio', items: [{ at: 0, sound: 's', in: 1, out: 2, loop: true, reverb: 0.4, echo: 0.3, to: { volume: 0 } }] }]
		}).lanes[0]!.items[0]
		expect(item).toMatchObject({ in: 1, out: 2, loop: true, reverb: 0.4, echo: 0.3, to: { volume: 0 } })
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'a', kind: 'audio', items: [{ at: 0, sound: 's', rate: 0 }] }] })).toThrow(/rate/)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'a', kind: 'audio', items: [{ at: 0, sound: 's', to: 3 }] }] })).toThrow(/to is/)
	})
})

describe('cut.audio’s sounds', () => {
	it('are handed back, shaped; a loop is stopped as the cinematic is over', () => {
		const { cut, heard } = staged()
		const sound = cut.audio.sound('wind', { loop: true, lowpass: 900 })
		const voice = cut.audio.voice('go', { highpass: 400 })
		expect(sound).toBe(heard[0])
		expect(heard[0]!.play).toMatchObject({ loop: true, lowpass: 900, volume: 1, bus: 'effects' })
		expect(voice).toBe(heard[1])
		expect(cut.audio.stinger('horn', 0.5)).toBe(heard[2])
		expect(heard[2]!.play).toMatchObject({ volume: 0.5, bus: 'music' })
		cut.audio.reset(2)
		expect(heard[0]!.asked).toEqual(['stop 2'])
		expect(heard[1]!.asked).toEqual([])
	})

	it('one on a unit follows it, by its name or its entity', () => {
		const { cut, heard, units } = staged()
		units.set(7, { x: 1, z: 1 })
		cut.audio.sound('engine', { at: 'scout' })
		cut.audio.sound('horn', { at: 7 })
		expect(heard[0]!.play.at).toEqual({ x: 1, z: 1 })
		units.set(7, { x: 2, z: 5 })
		cut.frame(1 / 60)
		expect(heard[0]!.spots.at(-1)).toEqual({ x: 2, z: 5 })
		expect(heard[1]!.spots.at(-1)).toEqual({ x: 2, z: 5 })
	})
})
