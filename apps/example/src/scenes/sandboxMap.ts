import type { GameMap } from '@v12-engine/engine'
import { checkMeleeMap, type Seat, seatsOf } from '#example/games/melee/maps'

export type { Seat } from '#example/games/melee/maps'
export { seatsOf } from '#example/games/melee/maps'

/** The id the map that was last loaded into the sandbox from a file is kept under in the browser */
export const SANDBOX_MAP = 'sandbox'

/**
 * Whether the sandbox can be played on a map: as melee says (`checkMeleeMap`), whose rules the sandbox plays.
 * Without a town hall for the player that is an `error`; with nobody on another team to play against it is a
 * `warning`, and the player is seated alone
 */
export function checkSandboxMap(map: GameMap): { seats: Seat[]; error?: string; warning?: string } {
	const seats = seatsOf(map)
	const problems = checkMeleeMap(map)
	const error = problems.find((problem) => problem.error)
	if (error) return { seats, error: error.message }
	const rival = seats.find((seat) => seat.player.team !== seats[0].player.team)
	if (rival) return { seats: [seats[0], rival] }
	return { seats: [seats[0]], warning: problems[0]?.message }
}
