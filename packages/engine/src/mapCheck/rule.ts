/*
 * A check of a map (design review E8b): what `checkMap` runs, one after the other, the engine's (`MAP_RULES`) and those
 * given beside them (the client's of a map's looks, a game's own)
 */
import type { GameMap } from '../map'
import type { MapProblem } from '../mapFields'
import type { Vec2 } from '../math'
import type { Registry } from '../registry'
import type { Terrain } from '../terrain'

/**
 * What a check of a map is handed besides the map and the game: the terrain the map makes (made once, as the first
 * check asks), and whether a point is on the map
 *
 * @beta
 */
export interface MapCheckContext {
	/** The terrain the map makes */
	readonly terrain: Terrain
	/** Whether a point is on the map: within its width and depth, edges included */
	onMap(point: Vec2): boolean
}

/**
 * A check of a map (`checkMap`): what it says is wrong (`say`), each problem with the rule it breaks (`MapProblem.rule`),
 * which a map or a game silences. `id` names the check: the engine's by what they look at (`objects`, `walking`), a
 * game's its own
 *
 * @beta
 */
export interface MapRule {
	/** What names the check (`objects`, `walking`, a game's own): each problem it says names the rule it breaks */
	id: string
	/** Says what is wrong with the map (`say`, a problem at a time), the game's registry and the context to go by */
	check(map: GameMap, registry: Registry, say: (problem: MapProblem) => void, context: MapCheckContext): void
}
