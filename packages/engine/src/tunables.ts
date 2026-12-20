import { defineComponent } from './components'
import { defineDebugCommand } from './debugCommands'
import { defineEngineEvent } from './events'
import { number, string } from './fields'

/**
 * A number of a game's rules to be tuned while it plays: the seconds between waves, how much a kill pays. Read in the
 * rules with `world.tunable(id)`, and changed while the game runs from the editor's play mode (`debug.tune`), in the
 * world itself, so that a save and a screen over a wire have the same. Given in `Rules.tunables`
 *
 * @beta
 */
export interface TunableDef {
	/** Shared by every game: give it a prefix of the game's */
	id: string
	/** What the tuning panel calls it */
	name?: string
	/** The value the tunable starts with */
	default: number
	/** The lowest value the tuning panel offers */
	min: number
	/** The highest value the tuning panel offers */
	max: number
	/** What the slider steps by. A hundredth of the way from min to max when left out */
	step?: number
}

/**
 * Typed help for writing a tunable: returns the definition as given
 *
 * @beta
 */
export const defineTunable = (def: TunableDef): TunableDef => def

/**
 * The tunables of a game with what a file says over their defaults: the values kept from the tuning panel, in the
 * game's `tuning.json` (`{ "td.betweenWaves": 12 }`). Code can still set any of them as it likes
 *
 * @beta
 */
export function layTuning(defs: readonly TunableDef[], file: Readonly<Record<string, unknown>> = {}): TunableDef[] {
	return defs.map((def) => {
		const value = file[def.id]
		return typeof value === 'number' && Number.isFinite(value) ? { ...def, default: Math.min(Math.max(value, def.min), def.max) } : def
	})
}

/**
 * The values the tunables of a world were set to, where they are not their defaults: kept with the world and in its save
 *
 * @internal
 */
export const tunings = defineComponent<Record<string, number>>({ id: 'core.tunings', default: () => ({}) })

/**
 * A tunable changed while the game runs: for what has to be worked out again from it
 *
 * @beta
 */
export const tunableChanged = defineEngineEvent<{ id: string; value: number }>({ id: 'core.tunableChanged' })

/**
 * Sets a tunable while the game runs: for players allowed the debug tools
 *
 * @beta
 */
export const tuneCommand = defineDebugCommand('debug.tune', { id: string, value: number }, (world, _player, command) => {
	world.setTunable(command.id, command.value)
})
