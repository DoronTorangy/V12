/**
 * The time of day of a world (`world.clock`): the hour, whether it is night, turned forward to an hour or stopped at one.
 * The world's clock of ticks is the world's (`world.time`); this is the day's, which a map and a script move
 */
import { hourOf, isNight } from './defs'
import type { World } from './world'
import { snapshotField } from './replication'

/**
 * The time of day of a world: what its day (`Rules.day`) and the time played make of it, turned forward or stopped
 * by a map or a script. Kept in a save (`WorldInternals.clockShift`, `stillHour`)
 *
 * @beta
 */
export class Clock {
	/** Seconds the time of day is ahead of the time played */
	shift = 0
	/** The hour, when the clock does not move (`stop`) */
	still: number | undefined = undefined
	/** Whether it was night, and when that was worked out: asked many times a tick, worked out once */
	private readonly seen: { day: unknown; time: number; shift: number; still: number | undefined; night: boolean } = {
		day: undefined,
		time: Number.NaN,
		shift: 0,
		still: undefined,
		night: false
	}

	constructor(private readonly world: World) {}

	/** Hour of the day, 0..24. Noon in a game without days */
	get hour(): number {
		if (this.still !== undefined && this.world.registry.day) return this.still
		return hourOf(this.world.registry.day, this.world.time + this.shift)
	}

	/** Turns the clock forward to an hour, for a map that wants to start at night or a debug tool */
	setHour(hour: number): void {
		const { day } = this.world.registry
		if (this.still !== undefined) this.still = hour
		else if (day) this.shift += (((((hour - this.hour) % 24) + 24) % 24) / 24) * day.length
	}

	/** Stops the clock at the hour it is, for a map that is always night; `false` lets it go on from there */
	stop(still = true): void {
		const { day } = this.world.registry
		if (still) this.still ??= this.hour
		else if (this.still !== undefined) {
			const hour = this.still
			this.still = undefined
			if (day) this.setHour(hour)
		}
	}

	/** Whether the clock stands still (`stop`) */
	get stopped(): boolean {
		return this.still !== undefined
	}

	/**
	 * Whether the sun is down. Asked for every unit's sight and stats, many times a tick: kept for the moment it was
	 * worked out at (the day, the time, the clock's shift, an hour that stands still), so it is worked out once a tick
	 */
	get night(): boolean {
		const { seen } = this
		const { day } = this.world.registry
		const { time } = this.world
		if (seen.time === time && seen.shift === this.shift && seen.still === this.still && seen.day === day) return seen.night
		seen.day = day
		seen.time = time
		seen.shift = this.shift
		seen.still = this.still
		seen.night = isNight(day, this.hour)
		return seen.night
	}
}

/** The hour of the day, in a game with one (`Snapshot.hour`) */
export const hourPart = snapshotField('hour', ({ world }) => (world.registry.day ? world.hour : undefined), true)
