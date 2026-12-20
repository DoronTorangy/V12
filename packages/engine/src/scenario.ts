import { createWorldFromMap, type Rules, loadWorld } from './game'
import { type GameMap, type MapFile, parseMap, serializeMap } from './map'
import { decodeSave, encodeSave, saveWorld, type WorldSave } from './save'
import type { Registry } from './registry'
import type { World } from './world'

/**
 * A situation for a test to start from, set up in the editor: a map made for it, or a world saved at the moment that
 * matters (in the editor's play mode). Kept in the tests' scenarios (`<scenarios>/<game>/<name>.scenario.json`: `tests/scenarios` unless the project says otherwise), or in a game's folder,
 * and loaded with what was named in the editor found by name. It says which format it was saved with, and is brought
 * up to date like a map (`readScenario`): one that no longer loads fails its test with what is wrong
 *
 * @beta
 */
export type ScenarioFile = {
	format: number
	name: string
	/** The game it is of, by the id of its module */
	game: string
	/** What it is for, to read in a list */
	description?: string
} & ({ kind: 'map'; map: MapFile } | { kind: 'save'; save: string })

/**
 * The format scenarios are written in now
 *
 * @beta
 */
export const SCENARIO_FORMAT = 1

/**
 * A scenario file as it is now, checked. Throws on what is wrong with it
 *
 * @beta
 */
export function readScenario(data: unknown): ScenarioFile {
	if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('A scenario is an object')
	const file = data as Partial<ScenarioFile> & Record<string, unknown>
	if (typeof file.format !== 'number' || file.format > SCENARIO_FORMAT)
		throw new Error(`A scenario of format ${file.format}, which this engine does not know`)
	if (typeof file.name !== 'string' || !file.name) throw new Error('A scenario has a name')
	if (typeof file.game !== 'string' || !file.game) throw new Error(`The scenario ${file.name} does not say which game it is of`)
	if (file.kind === 'map') {
		// what a map file is is the map's to say: read now, so that a broken one says what is wrong at once
		parseMap(file.map)
	} else if (file.kind === 'save') {
		if (typeof file.save !== 'string') throw new Error(`The scenario ${file.name} has no save in it`)
	} else throw new Error(`The scenario ${file.name} is neither a map nor a save`)
	return { ...(file as ScenarioFile), format: SCENARIO_FORMAT }
}

/**
 * A map made for a test, as a scenario
 *
 * @beta
 */
export function scenarioOfMap(map: GameMap, name: string, game: string, description?: string): ScenarioFile {
	return { format: SCENARIO_FORMAT, name, game, ...(description && { description }), kind: 'map', map: serializeMap(map) }
}

/**
 * A world at the moment that matters, as a scenario
 *
 * @beta
 */
export function scenarioOfWorld(world: World, name: string, description?: string): ScenarioFile {
	return {
		format: SCENARIO_FORMAT,
		name,
		game: world.registry.game,
		...(description && { description }),
		kind: 'save',
		save: encodeSave(portableSave(world.registry, saveWorld(world)))
	}
}

/** Only what is the game's: what an app keeps of its own in the world (`Component.portable` false) left out */
function portableSave(registry: Registry, save: WorldSave): WorldSave {
	const keep = (values: Record<string, unknown> | undefined) =>
		values && Object.fromEntries(Object.entries(values).filter(([id]) => registry.component(id)?.portable !== false))
	return {
		...save,
		state: keep(save.state)!,
		players: save.players.map((player) => ({ ...player, state: keep(player.state)! })),
		entities: save.entities.map((entity) =>
			entity.components ? { ...entity, components: keep(entity.components as Record<string, unknown>) } : entity
		),
		detached: save.detached.map((entity) =>
			entity.components ? { ...entity, components: keep(entity.components as Record<string, unknown>) } : entity
		)
	}
}

/**
 * The world of a scenario, with the game's module: a map made into a world as a game would make it (with the seed 1,
 * so that it is the same every time), or a saved world loaded as it was
 *
 * @beta
 */
export async function scenarioWorld(scenario: ScenarioFile, game: Rules): Promise<World> {
	if (scenario.game !== game.id) throw new Error(`The scenario ${scenario.name} is of the game "${scenario.game}", not "${game.id}"`)
	if (scenario.kind === 'map') return createWorldFromMap({ map: parseMap(scenario.map), rules: game, seed: 1 })
	return loadWorld(decodeSave(scenario.save), { rules: game })
}
