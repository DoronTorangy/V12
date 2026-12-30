/**
 * How loud each kind of sound is: the player's volumes, by bus, and the music and ambience turned down while
 * someone speaks. Plain numbers, so that it can be worked out and tested without a browser: `SoundPlayer` puts it
 * on the gains of Web Audio
 */
import { clamp } from '@v12-engine/engine'

/**
 * What a sound is, for how loud it plays: each has its own volume. The five the client has, or a game's own
 * (`AppMixer.bus`, `MixerOptions.buses`)
 *
 * @beta
 */
export type Bus = 'music' | 'effects' | 'voice' | 'ambience' | 'interface' | (string & {})

/**
 * The client's own five buses, in the order the volume settings list them
 *
 * @internal
 */
export const BUSES: readonly Bus[] = ['music', 'effects', 'voice', 'ambience', 'interface']

/**
 * What the player sets: a volume for everything, one for each bus, and all of it off
 *
 * @internal
 */
export interface MixSettings {
	/** The volume for everything, 0..1 */
	master: number
	/** The volume of each bus, 0..1 */
	buses: Record<Bus, number>
	/** Whether all sound is off */
	muted: boolean
}

/**
 * As loud as the game always was before the buses: music low under everything else
 *
 * @internal
 */
export const DEFAULT_MIX: MixSettings = {
	master: 1,
	buses: { music: 0.35, effects: 0.8, voice: 0.8, ambience: 0.5, interface: 0.8 },
	muted: false
}

/** What music and ambience are turned down to, of their volume, while someone speaks */
export const DUCKED = 0.35

/** A level in 0..1, full for what is no number */
const toLevel = (value: number) => (Number.isFinite(value) ? clamp(value, 0, 1) : 1)

/**
 * The player's volume settings and the lines being said: the volume each sound plays at, and what goes down while someone speaks
 *
 * @internal
 */
export class AudioMix {
	private settings: MixSettings
	/** Lines being said right now */
	private speaking = 0
	/** What the buses that duck go down to, of their volume, while someone speaks (`duckTo`) */
	private ducked = DUCKED
	/** Which buses go down while someone speaks */
	private readonly ducks = new Set<Bus>(['music', 'ambience'])

	constructor(saved?: string | null) {
		this.settings = AudioMix.parse(saved)
	}

	/** Settings as they were kept, with what is missing or broken in them at the default */
	static parse(saved: string | null | undefined): MixSettings {
		const settings: MixSettings = { master: DEFAULT_MIX.master, buses: { ...DEFAULT_MIX.buses }, muted: false }
		if (!saved) return settings
		try {
			const read = JSON.parse(saved) as Partial<MixSettings>
			if (typeof read.master === 'number') settings.master = toLevel(read.master)
			// (a game's own too: what the player set one to stands from before it is declared)
			for (const [bus, level] of Object.entries(read.buses ?? {})) if (typeof level === 'number') settings.buses[bus] = toLevel(level)
			settings.muted = read.muted === true
		} catch {
			// kept wrong: the defaults then
		}
		return settings
	}

	/** To keep, for the next game */
	serialize(): string {
		return JSON.stringify(this.settings)
	}

	/** The volume for everything, 0..1 */
	get master(): number {
		return this.settings.master
	}

	/** Whether all sound is off */
	get muted(): boolean {
		return this.settings.muted
	}

	/** The volume of a bus, 0..1; 1 for a bus with none */
	level(bus: Bus): number {
		return this.settings.buses[bus] ?? 1
	}

	/** Every bus there is a volume of: the client's, then a game's own */
	get buses(): Bus[] {
		return Object.keys(this.settings.buses)
	}

	/** A game's own bus: at `level` unless the player set it already; whether it goes down while someone speaks */
	declare(bus: Bus, level: number, ducks: boolean): void {
		this.settings.buses[bus] ??= toLevel(level)
		if (ducks) this.ducks.add(bus)
		else this.ducks.delete(bus)
	}

	/** What the buses that duck go down to, of their volume, while someone speaks */
	duckTo(level: number): void {
		this.ducked = toLevel(level)
	}

	/** Whether this bus goes down while someone speaks */
	ducksUnderVoice(bus: Bus): boolean {
		return this.ducks.has(bus)
	}

	/** Sets the volume for everything, clamped to 0..1 */
	setMaster(level: number): void {
		this.settings.master = toLevel(level)
	}

	/** Sets a bus's volume, clamped to 0..1 */
	setLevel(bus: Bus, level: number): void {
		this.settings.buses[bus] = toLevel(level)
	}

	/** Turns all sound off or on */
	setMuted(muted: boolean): void {
		this.settings.muted = muted
	}

	/** Someone started saying a line, or finished one */
	speak(started: boolean): void {
		this.speaking = Math.max(0, this.speaking + (started ? 1 : -1))
	}

	/** How many lines are being said now, set where they are others from now on: the sound played into a film, and back */
	spoken(count = this.speaking): number {
		return (this.speaking = count)
	}

	/** Whether a line of speech is being said now */
	get isSpeaking(): boolean {
		return this.speaking > 0
	}

	/** How loud everything is: nothing while muted */
	masterGain(): number {
		return this.settings.muted ? 0 : this.settings.master
	}

	/** How loud a bus is right now: its volume, and lower for music and ambience while someone speaks */
	gain(bus: Bus): number {
		const level = this.level(bus)
		return this.speaking > 0 && this.ducks.has(bus) ? level * this.ducked : level
	}
}
