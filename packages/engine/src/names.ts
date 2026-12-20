import type { GameData } from './gameData'
import { defineComponent } from './components'
import type { EntityId } from './entity'
import type { MapCamera, MapDoodad, MapEnvironment, MapForce, MapItemTable, MapPath, MapPlayer, MapPoint, MapRegion } from './map'
import { type MapFieldDef, type MapThing, mapThings } from './mapFields'
import { Path, type Spot } from './paths'

/**
 * Entities by the names they were given: on a map, where the editor names what the rules have to find (`MapObject.name`),
 * or in code (`SpawnOptions.name`, `world.setName`). The rules ask for "the gate", never for a number or a spot on
 * the map. Kept in the world, so that a save has them
 */
export const names = defineComponent<Record<string, EntityId>>({ id: 'core.names', default: () => ({}) })

/**
 * What the map a world was made from says that is not an entity, as it is kept in the world: plain data, for a save
 *
 * @beta
 */
export interface MapInfo {
	/** The map's name (`GameMap.name`) */
	name: string
	/** What the game kept with the map (`GameMap.data`), plain data the engine never looks inside */
	data: Record<string, unknown>
	/** The map's named points, as `world.map.point(name)` finds them */
	points: MapPoint[]
	/** The map's named paths, as `world.map.path(name)` finds them */
	paths: MapPath[]
	/** What the map looks like, for the screens (`GameSession.environment`) */
	environment?: MapEnvironment
	/** Its scenery, for the screens (`GameSession.doodads`) */
	doodads?: MapDoodad[]
	/** Its regions, for the screens (`GameSession.regions`): what mist in places lies over by name. The rules know them as areas */
	regions?: MapRegion[]
	/** Its views saved under names, for the screens (`GameSession.cameras`) */
	cameras?: MapCamera[]
	/** Who plays each player, and the game's own fields of each (with what they are when not set) */
	players?: MapPlayerInfo[]
	/** Its teams, named, and what they share */
	forces?: MapForce[]
	/** What things placed on it drop when they die (`MapObject.drops`) */
	itemTables?: MapItemTable[]
	/** The map's own definitions (`GameMap.definitions`): what a load of the world lays over the game again */
	definitions?: GameData
}

/**
 * What the map says of a player beyond what the world has of them: who plays them, and the game's own fields
 *
 * @beta
 */
export interface MapPlayerInfo {
	/** The player's id */
	id: number
	/** Who plays the player: a person, the computer or nobody; the game's to say when left out */
	controller?: MapPlayer['controller']
	/** The game's own fields for the player (`MapPlayer.data`), with the defaults of those not set */
	data: Record<string, unknown>
}

export const mapInfo = defineComponent<MapInfo>({ id: 'core.map', default: () => ({ name: '', data: {}, points: [], paths: [] }) })

/**
 * What the map a world was made from says that is not an entity (`World.map`): its name, what the game kept with it,
 * and its points and paths by name. A game can say which names there are: `world.map.path<RoadPaths>('road')`
 *
 * @beta
 */
export class WorldMap {
	constructor(private readonly info: MapInfo) {}

	/** The name of the map. Empty for a world made without one */
	get name(): string {
		return this.info.name
	}

	/** What the game kept with the map (`GameMap.data`): a difficulty, the waves of this level */
	get data(): Record<string, unknown> {
		return this.info.data
	}

	/**
	 * The things of a kind of the game's own that were put on the map (`MapThing`): a tower defense's ground kept clear,
	 * a MOBA's lanes. None for a kind the map has nothing of. With `fields`, each thing's own (`data`) has what was not
	 * set at its default: `world.map.things('td.clearings', clearingFields)`
	 */
	things(kind: string, fields: readonly Pick<MapFieldDef, 'id' | 'default'>[] = []): MapThing[] {
		const things = mapThings(this.info, kind)
		if (!fields.length) return things
		return things.map((thing) => {
			const data = { ...thing.data }
			for (const field of fields) if (data[field.id] === undefined && field.default !== undefined) data[field.id] = field.default
			return { ...thing, data }
		})
	}

	/** Whether the map has a point or a path of this name */
	has(name: string): boolean {
		return this.points.some((point) => point.name === name) || this.paths.some((path) => path.name === name)
	}

	/** A point of the map. Throws for one it does not have: a name in the code that is not on the map is a mistake */
	point<Name extends string = string>(name: Name): Spot {
		const point = this.points.find((point) => point.name === name)
		if (!point) throw new Error(`The map${this.named} has no point "${name}"`)
		return { x: point.x, z: point.z, facing: point.facing }
	}

	/** A path of the map, to ask how long it is, where along it, what is on it. Throws for one it does not have */
	path<Name extends string = string>(name: Name): Path {
		const path = this.paths.find((path) => path.name === name)
		if (!path) throw new Error(`The map${this.named} has no path "${name}"`)
		return new Path(path.points, path.width)
	}

	/** What the map looks like, for the screens: its water. Nothing for a world made without a map */
	get environment(): MapEnvironment | undefined {
		return this.info.environment
	}

	/** The regions of the map, for the screens: what mist in places lies over by name. The rules know them as areas */
	get regions(): readonly MapRegion[] {
		return this.info.regions ?? []
	}

	/** The scenery of the map, for the screens: the rules never see it, but where it blocks, which the terrain has */
	get doodads(): readonly MapDoodad[] {
		return this.info.doodads ?? []
	}

	/** What the map says of a player: who plays them (a person, the computer, nobody) and the game's own fields */
	player(id: number): MapPlayerInfo | undefined {
		return this.info.players?.find((player) => player.id === id)
	}

	/** An item table of the map, by name: what something placed on it drops when it dies */
	itemTable(name: string): MapItemTable | undefined {
		return this.info.itemTables?.find((table) => table.name === name)
	}

	/** The teams of the map, named, and what their players share */
	get forces(): readonly MapForce[] {
		return this.info.forces ?? []
	}

	/** The views of the map saved under names, for the screens */
	get cameras(): readonly MapCamera[] {
		return this.info.cameras ?? []
	}

	/** The points of the map, as it has them. None in a world saved before maps had points */
	get points(): readonly MapPoint[] {
		return this.info.points ?? []
	}

	/** The paths of the map, as it has them */
	get paths(): readonly MapPath[] {
		return this.info.paths ?? []
	}

	private get named(): string {
		return this.info.name ? ` "${this.info.name}"` : ''
	}
}
