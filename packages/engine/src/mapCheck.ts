/*
 * The checks of a map before it is played (design review E8b): the engine's (`MAP_RULES`, one file each in
 * `mapCheck/rules`), those given beside them (the client's of a map's looks, a game's view's own), then the game's own
 * (`MapEditorDef.check`), less what the map and the game silence
 */
import { type GameMap, mapTerrain } from './map'
import type { MapProblem } from './mapFields'
import type { Vec2 } from './math'
import type { Registry } from './registry'
import type { Terrain } from './terrain'
import type { MapCheckContext, MapRule } from './mapCheck/rule'
import { playerRules } from './mapCheck/rules/players'
import { objectRules } from './mapCheck/rules/objects'
import { randomRules } from './mapCheck/rules/random'
import { nameRules } from './mapCheck/rules/names'
import { regionRules } from './mapCheck/rules/regions'
import { pathRules } from './mapCheck/rules/paths'
import { walkingRules } from './mapCheck/rules/walking'
import { raceRules } from './mapCheck/rules/races'
import { targetRules } from './mapCheck/rules/targets'
import { foliageRules } from './mapCheck/rules/foliage'

export { mapCells } from './mapCheck/cells'
export type { MapCheckContext, MapRule } from './mapCheck/rule'

/**
 * The engine's checks of a map, in the order they run: players, what is placed, random groups, names, regions, paths,
 * walking, races, the fields that name things, the styles of grass painted
 *
 * @beta
 */
export const MAP_RULES: readonly MapRule[] = [
	playerRules,
	objectRules,
	randomRules,
	nameRules,
	regionRules,
	pathRules,
	walkingRules,
	raceRules,
	targetRules,
	foliageRules
]

/**
 * What is wrong with a map, before it is played: what the game does not have, names used twice or named and not
 * there, what stands off the map or in deep water, starts that cannot reach each other on foot, mines nobody can walk
 * to, regions outside the map (`MAP_RULES`); then the checks given (`more`: the client's of what the map looks like,
 * a game view's own, as the editor runs them); then the game's own (`MapEditorDef.check`). Errors keep it from being
 * played; the rest are warnings. Runs without the editor, for a test that goes over every map of a project
 *
 * @public
 */
export function checkMap(map: GameMap, registry: Registry, more: readonly MapRule[] = []): MapProblem[] {
	const problems: MapProblem[] = []
	const { width, depth } = map
	let terrain: Terrain | undefined
	const context: MapCheckContext = {
		get terrain() {
			return (terrain ??= mapTerrain(map))
		},
		onMap: (p: Vec2) => p.x >= 0 && p.z >= 0 && p.x <= width && p.z <= depth
	}
	const say = (problem: MapProblem) => void problems.push(problem)
	for (const rule of [...MAP_RULES, ...more]) rule.check(map, registry, say, context)
	// the game's own, each said to be the game's where it names no rule of its own; then what the map and the game silence
	const own = (registry.assembly?.check?.(map, registry) ?? []).map((problem) => ({ rule: 'game', ...problem }))
	const silenced = new Set([...(registry.module?.editor?.silence ?? []), ...(map.silence ?? [])])
	return [...problems, ...own].filter((problem) => !problem.rule || !silenced.has(problem.rule))
}
