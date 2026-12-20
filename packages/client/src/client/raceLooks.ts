import type { ThemeControl } from './theme'
import type { RaceLook } from './view'

/*
 * A race's look on the player's screen (campaign plan RC5, `GameView.races`): put on as the race the player plays is
 * known, and again as it changes (a random race settled). Nothing of it reaches the simulation.
 */

/** What a race's look is put on with: the HUD's theme, and the music where the map has none of its own */
export interface RaceLookHost {
	readonly theme: Pick<ThemeControl, 'set' | 'reset'>
	/** Plays tracks in turn, crossfaded */
	music?(tracks: string[]): void
	/** The game's own music (`GameView.sounds.music`), back when a race's ends */
	readonly gameMusic?: string[]
	/** Whether the map plays music of its own, which goes over a race's */
	readonly mapMusic?: boolean
}

/**
 * The look of the race the player plays, followed: `follow` with the race as the session says it each frame, a
 * look put on only where the race changed
 *
 * @internal
 */
export class RaceLooks {
	/** The race whose look is on: `null` before the first */
	private shown: string | undefined | null = null

	constructor(
		private readonly races: Readonly<Record<string, RaceLook>>,
		private readonly host: RaceLookHost
	) {}

	/** The look of a race, where the game gives it one */
	of(race: string | undefined): RaceLook | undefined {
		return race === undefined ? undefined : this.races[race]
	}

	/** The race the player plays now: its theme on, or the game's back; its music, where the map has none */
	follow(race: string | undefined): void {
		if (race === this.shown) return
		const before = this.shown === null ? undefined : this.of(this.shown)
		this.shown = race
		const look = this.of(race)
		if (look?.theme !== undefined) this.host.theme.set(look.theme)
		else if (before?.theme !== undefined) this.host.theme.reset()
		const music = look?.music ?? (before?.music && this.host.gameMusic)
		if (music?.length && !this.host.mapMusic) this.host.music?.(music)
	}
}
