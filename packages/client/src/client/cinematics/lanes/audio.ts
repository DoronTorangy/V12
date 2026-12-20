import {
	type Clip,
	type Cut,
	type CutSound,
	defineLane,
	groupFields,
	type LaneRun,
	type SoundShape,
	type Stop,
	type Vec2
} from '#client/client/cinematics/api'
import { bool, clamp, isObject, number, oneOf, point, text } from '@v12-engine/engine'

/**
 * The audio lane (cinematic plan D1): a clip at a moment sets the music (`music`: a track or several, faded in over
 * `crossfade` seconds, at `volume`; `null` for none), plays a `stinger` (a short piece of music), a `sound` (at a spot
 * or on a unit: `on`), a `voice`, or sets a bus's volume over the player's (`bus` and `level`, eased over
 * `crossfade`) for its `for` seconds. The music and the volumes come back when the cinematic is over
 *
 * A sound, a stinger or a voice is a clip as a video's is (CN50): held while it plays (`CutSound`, code's through the
 * clip's `handle`), faded in and out over `in` and `out` along its `ease`, `start` seconds into its file, at `rate`,
 * to a side (`pan`), looped, through a filter (`lowpass`, `highpass`), a room (`reverb`) or an echo (`echo`), its
 * volume, side, rate and filters eased to `to`'s over the clip. The cinematic's clock leads: paused it is paused, at the
 * cinematic's rate it goes at it, nudged back where it drifts; a line that holds the clock lets it play on, and the
 * clip's own time with it. One of a stretch (`for`, or as long as its file: `whole`) is stopped at its end (its `out`
 * fade over by then), at a seek out of it, a skip and the cinematic's end, and a seek into it starts it there, part
 * way into its file. One with neither plays as its moment is reached, not on a seek past or into it, and rings out
 * when it is ended early; its clip is over as it is. Music seeked into is set at once; a music clip with `for` and
 * `out` lets its music go at its end, faded out over `out`
 */

/**
 * What of a sound an audio clip eases to over its stretch (`AudioClip.to`)
 *
 * @beta
 */
export interface AudioTo {
	/** The sound's volume it eases to, 0..1 */
	volume?: number
	/** The side it eases to, -1 (left) to 1 (right) */
	pan?: number
	/** How fast it plays at the clip's end (CN52): where it is in its file follows, the clip as long as its file too */
	rate?: number
	/** The low-pass cutoff in Hz it eases to */
	lowpass?: number
	/** The high-pass cutoff in Hz it eases to */
	highpass?: number
}

/**
 * A clip of the audio lane: sets the music, plays a stinger, sound or voice, or sets a bus's volume, for its stretch
 *
 * @beta
 */
export interface AudioClip extends Clip, Omit<SoundShape, 'volume'> {
	/** The track or tracks to set as the music; `null` for none */
	music?: string | string[] | null
	/** Seconds the music takes to come in as the one before goes; also the seconds a bus's volume takes to ease to `level` */
	crossfade?: number
	/** The music's volume, 0..1 */
	volume?: number
	/** The name of a short piece of music to play */
	stinger?: string
	/** The name of a sound to play */
	sound?: string
	/** The name of a voice line to play */
	voice?: string
	/** Where the sound is heard from: a unit by its name, or a spot in cells */
	on?: string | Vec2
	/** The bus whose volume the clip sets, together with `level` */
	bus?: 'music' | 'effects' | 'voice' | 'ambience' | 'interface'
	/** How loud the bus is, as a fraction of the player's volume for it (1); required with `bus` */
	level?: number
	/** Seconds it fades out over before its end (a sound's; a music's at a `for`'s end) */
	out?: number
	/** What it eases to over the clip, along its `ease` */
	to?: AudioTo
}

const BUSES = ['music', 'effects', 'voice', 'ambience', 'interface'] as const
const SHAPE = ['crossfade', 'volume', 'level', 'in', 'out', 'rate', 'pan', 'start', 'lowpass', 'highpass', 'reverb', 'echo'] as const
const TO = ['volume', 'pan', 'rate', 'lowpass', 'highpass'] as const
/** Seconds a sound may be from where the clock puts it before it is put back */
const DRIFT = 0.12
/** Seconds a sound ended early fades out over: no click */
const CUT = 0.05
/** What an open filter is, to ease from or to: the top and the bottom of what is heard */
const OPEN = { lowpass: 20000, highpass: 10 }

/** Steps of the sum of an ease, for where in its file a sound eased to another rate is (`along`) */
const STEPS = 32

/**
 * How a clip's rate goes over it (CN52): from its `rate` to its `to.rate` along its `ease`. `along(t, span)` is where in
 * its file it is `t` seconds into a clip `span` long (the sum of its rate so far), `mean` its rate on average over the
 * whole (what makes a clip as long as its file)
 */
function rates(clip: AudioClip, ease: (k: number) => number) {
	const from = clip.rate && clip.rate > 0 ? clip.rate : 1
	const to = clip.to?.rate && clip.to.rate > 0 ? clip.to.rate : from
	const start = clip.start ?? 0
	/** The sum of the ease from 0 to `k` (trapezoids) */
	const sum = (k: number) => {
		let total = 0
		let last = ease(0)
		for (let i = 1; i <= STEPS; i++) {
			const next = ease((k * i) / STEPS)
			total += (last + next) / 2
			last = next
		}
		return (total * k) / STEPS
	}
	return {
		from,
		to,
		at: (k: number) => from + (to - from) * ease(clamp(k, 0, 1)),
		mean: to === from ? from : from + (to - from) * sum(1),
		along: (t: number, span: number | undefined) => {
			if (to === from || !span) return start + t * from
			const k = clamp(t / span, 0, 1)
			return start + span * (from * k + (to - from) * sum(k)) + Math.max(t - span, 0) * to
		}
	}
}

/** Plays a sound of a clip in time with the cinematic: see the top of this file. What it gives back ends it */
function follow(cut: Cut, clip: AudioClip, sound: CutSound, from: number, stretch: boolean): Stop {
	const { clock } = cut
	const ease = cut.eases.of(clip.ease)
	const rated = rates(clip, ease)
	const start = clip.start ?? 0
	const begun = clock.time - from
	/** Seconds the sound played on while a line held the clock: its own time ahead of the clock's */
	let ahead = 0
	let last: number | undefined
	let ended = false
	const drawn: Record<string, number> = {}
	const set = (key: string, value: number, apply: (value: number) => void) => {
		if (drawn[key] !== undefined && Math.abs(drawn[key] - value) < 1e-4) return
		drawn[key] = value
		apply(value)
	}
	const elapsed = () => Math.max(clock.time - begun, 0) + ahead
	/** How long the clip is heard: its `for`, else its file's length at its rate (once that is known) */
	const length = () => (!clip.whole && clip.for !== undefined ? clip.for : sound.duration ? (sound.duration - start) / rated.mean : undefined)
	const sync = () => {
		if (ended) return
		const now = sound.context.currentTime
		if (clock.paused) {
			last = undefined
			return sound.pause()
		}
		sound.resume()
		if (clock.held && last !== undefined) ahead += (now - last) * clock.rate
		last = now
		const t = elapsed()
		const span = length()
		const speed = (span ? rated.at(t / span) : rated.from) * clock.rate
		if (speed > 0) sound.rate(speed)
		// where the clock puts it in its file, it is put back to where it wanders (not while held: it plays on)
		const duration = sound.duration
		if (duration && !clock.held) {
			let want = rated.along(t, span)
			if (clip.loop) want %= duration
			if (want < duration) {
				let off = Math.abs(sound.currentTime - want)
				if (clip.loop) off = Math.min(off, duration - off)
				if (off > DRIFT * Math.max(speed, 1)) sound.seek(want)
			}
		}
		// its fades and what it eases to
		const fadeIn = clip.in ? clamp(t / clip.in, 0, 1) : 1
		const fadeOut = clip.out && span !== undefined ? clamp((span - t) / clip.out, 0, 1) : 1
		const k = span ? ease(clamp(t / span, 0, 1)) : 0
		const to = clip.to ?? {}
		const volume = to.volume !== undefined ? (clip.volume ?? 1) + (to.volume - (clip.volume ?? 1)) * k : 1
		set('fade', ease(Math.min(fadeIn, fadeOut)) * volume, (value) => sound.fade(value))
		if (to.pan !== undefined) set('pan', (clip.pan ?? 0) + (to.pan - (clip.pan ?? 0)) * k, (value) => sound.pan(value))
		for (const filter of ['lowpass', 'highpass'] as const) {
			const end = to[filter]
			if (end === undefined) continue
			// a cut eased as it is heard: by octaves, not Hz
			const was = clip[filter] ?? OPEN[filter]
			set(filter, was * (end / was) ** k, (value) => sound[filter](value))
		}
	}
	const frames = cut.screenTimers.every(0, sync)
	const unpause = clock.onPause(sync)
	sync()
	return () => {
		if (ended) return
		ended = true
		cut.screenTimers.cancel(frames)
		unpause()
		// one heard once rings out, unless it was paused; one of a stretch goes, its `out` faded already
		if (stretch || !sound.playing) sound.stop(CUT)
	}
}

export const audioLane = defineLane<AudioClip>({
	kind: 'audio',
	name: 'Audio',
	length: (clip) => clip.for,
	read(item, what) {
		const clip: AudioClip = { ...item }
		if (item.music !== undefined && item.music !== null) {
			clip.music = Array.isArray(item.music) ? item.music.map((track, i) => text(track, `${what}.music[${i}]`)) : text(item.music, `${what}.music`)
		}
		for (const key of ['stinger', 'sound', 'voice'] as const) if (item[key] !== undefined) clip[key] = text(item[key], `${what}.${key}`)
		for (const key of SHAPE) if (item[key] !== undefined) clip[key] = number(item[key], `${what}.${key}`)
		if (item.loop !== undefined) clip.loop = bool(item.loop, `${what}.loop`)
		if (item.to !== undefined) {
			if (!isObject(item.to)) throw new Error(`${what}.to is what it eases to: { volume, pan, rate, lowpass, highpass }`)
			const to: AudioTo = {}
			for (const key of TO) if (item.to[key] !== undefined) to[key] = number(item.to[key], `${what}.to.${key}`)
			clip.to = to
		}
		if (item.bus !== undefined) clip.bus = oneOf(...BUSES)(item.bus, `${what}.bus`)
		if (item.on !== undefined) clip.on = typeof item.on === 'string' ? item.on : point(item.on, `${what}.on`)
		const does = ['music', 'stinger', 'sound', 'voice', 'bus'].filter((key) => key in item)
		if (!does.length) throw new Error(`${what} is music, a stinger, a sound, a voice, or a bus's level`)
		if (clip.bus && clip.level === undefined) throw new Error(`${what}.level: how loud the ${clip.bus} bus is, of the player's volume (1)`)
		if (clip.rate !== undefined && clip.rate <= 0) throw new Error(`${what}.rate is how fast it plays: more than 0`)
		if (clip.to?.rate !== undefined && clip.to.rate <= 0) throw new Error(`${what}.to.rate is how fast it plays at its end: more than 0`)
		return clip
	},
	run(cut, clip, from) {
		const { audio } = cut
		const stops: Stop[] = []
		const ended: Promise<void>[] = []
		let handle: unknown
		if ('music' in clip) {
			handle = audio.music(clip.music ?? null, { crossfade: from > 0 ? 0 : (clip.crossfade ?? clip.in ?? 1), volume: clip.volume })
			const out = clip.out
			if (out !== undefined && clip.for !== undefined) stops.push(() => audio.music(null, { crossfade: out }))
		}
		// a sound of a stretch is played from where a seek lands in it; one heard once as its moment comes, not on a seek
		const stretch = !!clip.whole || clip.for !== undefined
		if (from === 0 || stretch) {
			const rated = rates(clip, cut.eases.of(clip.ease))
			// (one as long as its file, seeked into, is put where it should be once its file says how long it is)
			const span = !clip.whole ? clip.for : undefined
			const shape: SoundShape = {
				volume: clip.to?.volume !== undefined ? 1 : (clip.volume ?? 1),
				rate: span ? rated.at(from / span) : rated.from,
				...(clip.pan !== undefined && { pan: clip.pan }),
				start: rated.along(from, span),
				...(clip.loop && { loop: true }),
				...(clip.lowpass !== undefined && { lowpass: clip.lowpass }),
				...(clip.highpass !== undefined && { highpass: clip.highpass }),
				...(clip.reverb !== undefined && { reverb: clip.reverb }),
				...(clip.echo !== undefined && { echo: clip.echo })
			}
			const played = [
				clip.sound && audio.sound(clip.sound, { ...shape, ...(clip.on !== undefined && { at: clip.on }) }),
				clip.voice && audio.voice(clip.voice, shape),
				clip.stinger && audio.stinger(clip.stinger, shape)
			]
			for (const sound of played) {
				if (!sound) continue
				handle ??= sound
				ended.push(sound.ended)
				stops.push(follow(cut, clip, sound, from, stretch))
			}
		}
		if (clip.bus && clip.level !== undefined) {
			const bus = clip.bus
			audio.volume(bus, clip.level, from > 0 ? 0 : (clip.crossfade ?? 1))
			if (clip.for !== undefined) stops.push(() => audio.volume(bus, 1, clip.crossfade ?? 1))
		}
		const playing = ended.length > 0
		// nothing of it to end: over as it began, unless it lasts a stretch all the same (a sound not heard: a muted page)
		if (!stops.length && handle === undefined && !(stretch && clip.for !== undefined) && !(clip.whole && !playing)) return
		const run: LaneRun = {
			stop: () => {
				for (const stop of stops) stop()
			},
			...(handle !== undefined && { handle }),
			// what it plays played out: a clip of no `for`, or as long as its file, is over then
			...((playing || clip.whole) && { ended: Promise.all(ended).then(() => undefined) })
		}
		return run
	},
	editor: {
		// the music, and a bus's volume, one at a time; sounds, stingers and voices on top of each other
		slot: (item) => (item.music !== undefined ? 'music' : item.bus !== undefined ? `bus:${item.bus}` : null),
		hint: 'Music faded in over the map’s, stingers, sounds at a place or on a unit, voices, and a bus’s volume for a stretch; the map’s music and the volumes come back after. A sound faded in and out, filtered, in a room or an echo, eased over its clip',
		color: '#6cd6b8',
		icon: 'sound',
		fields: groupFields(
			[
				// (a new clip is a sound with none named yet: it plays nothing until it is given one)
				{ key: 'sound', kind: 'sound', label: 'Sound' },
				{ key: 'music', kind: 'music', label: 'Music', optional: true },
				{ key: 'crossfade', kind: 'seconds', label: 'Crossfade', optional: true },
				{ key: 'stinger', kind: 'sound', label: 'Stinger', optional: true },
				{ key: 'voice', kind: 'sound', label: 'Voice', optional: true },

				{ key: 'on', kind: 'unit', label: 'On', optional: true },
				{ key: 'volume', kind: 'number', label: 'Volume', step: 0.05, min: 0, optional: true },
				{ key: 'in', kind: 'seconds', label: 'Fade in', optional: true, when: heard },
				{
					key: 'out',
					kind: 'seconds',
					label: 'Fade out',
					hint: 'Over before its end',
					optional: true,
					when: (item) => heard(item) || item.music !== undefined
				},
				{ key: 'ease', kind: 'ease', label: 'Ease', hint: 'Of its fades, and of what it eases to', optional: true, when: heard },
				{ key: 'start', kind: 'seconds', label: 'Start', hint: 'Seconds into the file it begins at', optional: true, when: heard },
				{
					key: 'rate',
					kind: 'number',
					label: 'Rate',
					hint: 'How fast it plays, and so how high (1; 2 an octave up)',
					step: 0.05,
					min: 0.05,
					optional: true,
					when: heard
				},
				{ key: 'loop', kind: 'toggle', label: 'Loop', hint: 'Over and over, for its For', optional: true, when: heard },
				{ key: 'pan', kind: 'number', label: 'Pan', hint: 'To a side: -1 left, 1 right', step: 0.1, min: -1, max: 1, optional: true, when: heard },
				{
					key: 'lowpass',
					kind: 'number',
					label: 'Low-pass',
					hint: 'Hz above which it is cut: muffled at 600, a radio at 3500',
					step: 100,
					min: 20,
					max: 20000,
					optional: true,
					when: heard
				},
				{
					key: 'highpass',
					kind: 'number',
					label: 'High-pass',
					hint: 'Hz below which it is cut: thin, a radio, at 400',
					step: 50,
					min: 10,
					max: 20000,
					optional: true,
					when: heard
				},
				{
					key: 'reverb',
					kind: 'number',
					label: 'Reverb',
					hint: 'How much of a room is heard with it, 0 to 1: a hall at 0.4',
					step: 0.05,
					min: 0,
					max: 1,
					optional: true,
					when: heard
				},
				{ key: 'echo', kind: 'seconds', label: 'Echo', hint: 'Seconds between it and its echo: a canyon at 0.3', optional: true, when: heard },
				{ key: 'to.volume', kind: 'number', label: 'End volume', hint: 'Eased to over the clip', step: 0.05, min: 0, optional: true, when: heard },
				{ key: 'to.pan', kind: 'number', label: 'End pan', step: 0.1, min: -1, max: 1, optional: true, when: heard },
				{
					key: 'to.rate',
					kind: 'number',
					label: 'End rate',
					hint: 'How fast it plays at its end: slowed down, sped up over the clip',
					step: 0.05,
					min: 0.05,
					optional: true,
					when: heard
				},
				{ key: 'to.lowpass', kind: 'number', label: 'End low-pass', step: 100, min: 20, max: 20000, optional: true, when: heard },
				{ key: 'to.highpass', kind: 'number', label: 'End high-pass', step: 50, min: 10, max: 20000, optional: true, when: heard }
			],
			{
				Fades: ['in', 'out'],
				Playback: ['start', 'rate'],
				Filters: ['lowpass', 'highpass'],
				Space: ['reverb', 'echo'],
				'At its end': ['to.volume', 'to.pan', 'to.rate', 'to.lowpass', 'to.highpass']
			}
		),
		// the track (the first of several), else what is heard once: drawn as its waveform on the clip
		media: (clip) => {
			const track = [clip.music ?? []].flat()[0]
			if (track) return { kind: 'music', name: track }
			const sound = clip.stinger ?? clip.sound ?? clip.voice
			return sound ? { kind: 'sound', name: sound, ...(clip.start && { from: clip.start }) } : undefined
		},
		label: (clip) =>
			clip.music !== undefined
				? `♪ ${clip.music === null ? 'none' : [clip.music].flat().join(', ')}`
				: (clip.stinger ?? clip.sound ?? clip.voice ?? `${clip.bus} ${clip.level}`)
	}
})

/** Whether an item plays a sound, a voice or a stinger: what has the fields of one */
function heard(item: AudioClip): boolean {
	return item.music === undefined && item.bus === undefined
}
