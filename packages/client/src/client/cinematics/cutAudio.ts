import type { Vec2 } from '@v12-engine/engine'
import type { Cut } from '#client/client/cinematic'
import type { Bus } from '#client/client/mix'
import type { CutMediaSound, CutMusic, CutSound, SoundPlay, SoundShape } from '#client/client/playedSound'

/*
 * Sound in a cinematic (cinematic plan D1): music faded in over the map's and back after, stingers (a short piece of
 * music at a moment, on the music bus), sounds at a spot or on a unit, a voice, and the volume of a bus eased for a
 * stretch over the player's own (never kept with their settings). The stage plays it (`Stage.audio`, the client's
 * sounds); the cut puts the music and the volumes back when the cinematic is over. Music ducks under a voice as it
 * always does. Every sound played gives code its handle (`CutSound`, CN50): stopped, faded, filtered, its Web Audio nodes
 */

/**
 * What the stage's sound is to a cinematic: music set and its tracks now, its own volume, a sound played (shaped as
 * `SoundPlay` says, and held while it plays: what code reaches of it, where the stage gives one), a bus's volume over
 * the player's, the music as code reaches it, a video heard through it
 *
 * @beta
 */
export interface StageAudio {
	/** Sets the music to the tracks given, with the crossfade seconds and volume from the options */
	music(tracks: string[], options: { crossfade?: number; volume?: number }): void
	/** Returns the tracks of the music playing now */
	musicNow(): string[]
	/** Sets the music's volume to `level` over `seconds` */
	musicVolume(level: number, seconds: number): void
	/** Plays a sound by name as `options` shape it; returns its handle where the stage gives one */
	play(name: string, options: SoundPlay): CutSound | undefined | void
	/** Sets a bus's volume over the player's to `level`, reached in `seconds` */
	scale(bus: Bus, level: number, seconds: number): void
	/** The music playing, its element and nodes: none for none, or where the stage does not say */
	playingMusic?(): CutMusic | undefined
	/**
	 * A `<video>` of the page heard through the stage's sound, on `bus` (CN52): what a clip of the video lane is heard
	 * through, the same for an element each time. None where the stage does not (the element's own volume, then)
	 */
	media?(element: HTMLMediaElement, bus: Bus): CutMediaSound | undefined
	/**
	 * How long a sound is, in seconds, once it is loaded (the cinematic's voices are, before it plays): nothing where
	 * the stage does not know (campaign plan CI2)
	 */
	seconds?(name: string): number | undefined
}

/**
 * How a sound of a script is played: where (a spot, a unit by its name or entity), and its shape (`SoundShape`)
 *
 * @beta
 */
export interface CutSoundOptions extends SoundShape {
	/** Where the sound is heard from: a spot in cells, a unit by its name on the map, or an entity id */
	at?: Vec2 | string | number
}

/**
 * Sound as a script drives it (`cut.audio`): see the top of this file
 *
 * @beta
 */
export class CutAudio {
	/** The map's music before the cinematic changed it: what comes back */
	private before: string[] | undefined
	private readonly scaled = new Set<Bus>()
	/** The sounds played that loop: stopped when the cinematic is over */
	private readonly looping = new Set<CutSound>()

	constructor(private readonly cut: Cut) {}

	/**
	 * Music: tracks played one after the other, faded in over `crossfade` seconds (1) as the music before fades out;
	 * null for none. Gives back the music as code reaches it (`musicNow`)
	 */
	music(tracks: string | string[] | null, options: { crossfade?: number; volume?: number } = {}): CutMusic | undefined {
		const audio = this.cut.stage.audio
		if (!audio) return undefined
		this.before ??= audio.musicNow()
		audio.music(tracks === null ? [] : [tracks].flat(), { crossfade: options.crossfade ?? 1, volume: options.volume })
		return this.musicNow()
	}

	/** The music playing, as code reaches it: its `<audio>` element, its volume's node, the context. None for none */
	musicNow(): CutMusic | undefined {
		return this.cut.stage.audio?.playingMusic?.()
	}

	/** The music's own volume (0 to 1), eased over `seconds` */
	musicVolume(level: number, seconds = 1): void {
		this.cut.stage.audio?.musicVolume(level, seconds)
	}

	/**
	 * A short piece of music at this moment, over the music playing (on the music bus): at a volume, or shaped. Gives
	 * back what code reaches of it while it plays (none where nothing is heard: no file, the page not clicked yet)
	 */
	stinger(name: string, options: number | SoundShape = 1): CutSound | undefined {
		return this.played(name, { ...(typeof options === 'number' ? { volume: options } : options), bus: 'music' })
	}

	/**
	 * A sound of the game's: at a spot or on a unit (heard from where the camera is), or as it is; shaped as `options`
	 * say. One on a unit follows it (CN52): put where it is every frame for as long as it plays (`CutSound.at`), where it
	 * last was once it is gone
	 */
	sound(name: string, options: CutSoundOptions = {}): CutSound | undefined {
		const unit =
			options.at === undefined || typeof options.at === 'object'
				? undefined
				: typeof options.at === 'number'
					? options.at
					: (this.cut.entity(options.at) ?? -1)
		const at = unit === undefined ? (options.at as Vec2 | undefined) : this.cut.where(unit)
		const sound = this.played(name, { ...options, at, bus: 'effects' })
		if (sound && unit !== undefined && at) {
			const { screenTimers } = this.cut
			const frames = screenTimers.every(0, () => {
				const where = this.cut.where(unit)
				if (where) sound.at(where)
			})
			void sound.ended.then(() => screenTimers.cancel(frames))
		}
		return sound
	}

	/** A voice: a recording of the game's, on the voice bus (the music and the ambience duck under it) */
	voice(name: string, options: number | SoundShape = 1): CutSound | undefined {
		return this.played(name, { ...(typeof options === 'number' ? { volume: options } : options), bus: 'voice' })
	}

	/** A sound played by the stage, and its handle kept where it loops: stopped when the cinematic is over */
	private played(name: string, play: SoundPlay): CutSound | undefined {
		const { at, ...rest } = play
		const sound = this.cut.stage.audio?.play(name, { ...rest, ...(at && { at }), volume: play.volume ?? 1 }) ?? undefined
		if (sound && play.loop) {
			this.looping.add(sound)
			void sound.ended.then(() => this.looping.delete(sound))
		}
		return sound
	}

	/** A bus at `level` of the player's volume for it (1 as they set it), eased over `seconds` */
	volume(bus: Bus, level: number, seconds = 1): void {
		this.cut.stage.audio?.scale(bus, level, seconds)
		if (level === 1) this.scaled.delete(bus)
		else this.scaled.add(bus)
	}

	/** The music and the volumes as they were, over `seconds`: when the cinematic is over */
	reset(seconds = 1): void {
		const audio = this.cut.stage.audio
		if (!audio) return
		if (this.before) audio.music(this.before, { crossfade: seconds })
		for (const bus of this.scaled) audio.scale(bus, 1, seconds)
		for (const sound of this.looping) sound.stop(seconds)
		this.looping.clear()
		this.before = undefined
		this.scaled.clear()
	}
}
