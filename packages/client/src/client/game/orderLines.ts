import type { Vec2 } from '@v12-engine/engine'
import type { RouteLine } from '#client/client/debug/PathDebug'
import type { EntityView, GameState } from '#client/client/GameState'

/** The gold the orders queued are drawn in where the game says no colour (`WaypointsLook.color`) */
export const WAYPOINTS_COLOR = '#ffd24d'

/**
 * The lines of the orders queued for what is selected (RV87, `MarksLook.waypoints`): for each of the player's units
 * that has orders waiting, from where it is drawn now to where it goes, then from each place to the next, a flag at
 * each. None for a unit with nothing queued, or not the player's to command
 *
 * @internal
 */
export function orderLines(state: GameState, selection: readonly number[], alpha: number, color: string): RouteLine[] {
	const lines: RouteLine[] = []
	for (const id of selection) {
		const unit: EntityView | undefined = state.get(id)
		const waypoints = unit?.own?.waypoints
		if (!unit || unit.hidden || !waypoints?.length || !state.mayCommand(unit)) continue
		let from: Vec2 = unit.at(alpha)
		const goal = unit.own?.goal
		if (goal) {
			lines.push({ points: [from, goal], color, destination: true })
			from = goal
		}
		for (const point of waypoints) {
			lines.push({ points: [from, point], color, destination: true })
			from = point
		}
	}
	return lines
}
