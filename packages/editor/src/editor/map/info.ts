import type { GameData } from '@v12-engine/engine'
import {
	footprintOf,
	type GameMap,
	type MapCamp,
	type MapForce,
	type MapItemTable,
	type MapRandomGroup,
	type MapProblem,
	type MapObject,
	checkMap,
	plainData
} from '@v12-engine/engine'
import type { MapDocument } from './document'

/**
 * What the map says of itself and the game says of it: its name, forces, random groups, item tables, data and problems
 *
 * @beta
 */
export class InfoArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument) {}

	/** The random groups of the map, all of them (`MapRandomGroup`): what placed things can be drawn from when the game starts */
	setRandomGroups(groups: MapRandomGroup[], name = 'Change the random groups'): void {
		this.doc.run(name, () => {
			this.doc.history.field('randomGroups')
			if (groups.length) this.doc.map.randomGroups = structuredClone(groups)
			else delete this.doc.map.randomGroups
			this.doc.changed()
		})
	}

	/** The item tables of the map, all of them (`MapItemTable`): what things drop when they die */
	setItemTables(tables: MapItemTable[], name = 'Change the item tables'): void {
		this.doc.run(name, () => {
			this.doc.history.field('itemTables')
			if (tables.length) this.doc.map.itemTables = structuredClone(tables)
			else delete this.doc.map.itemTables
			this.doc.changed()
		})
	}

	/**
	 * The map's own definitions (campaign plan RC8, `GameMap.definitions`), a `data.json` of the map: what the Data
	 * panel keeps here in its scope "This map". None takes them away
	 */
	setDefinitions(definitions: GameData | undefined, name = 'Change the map’s definitions'): void {
		this.doc.run(name, () => {
			this.doc.history.field('definitions')
			if (definitions && Object.keys(definitions).length) this.doc.map.definitions = structuredClone(definitions)
			else delete this.doc.map.definitions
			this.doc.changed()
		})
	}

	/** Names a team and says what its players share (`MapForce`), or takes that away with nothing */
	setForce(team: number, force: Omit<MapForce, 'team'> | undefined): void {
		this.doc.run(force ? `Name team ${team} ${force.name}` : `Take the name of team ${team} away`, () => {
			this.doc.history.field('forces')
			const forces = (this.doc.map.forces ?? []).filter((other) => other.team !== team)
			if (force) forces.push({ team, ...structuredClone(force) })
			forces.sort((a, b) => a.team - b.team)
			if (forces.length) this.doc.map.forces = forces
			else delete this.doc.map.forces
			this.doc.changed()
		})
	}

	/** The map's own properties: who made it, who it is for, whether it starts explored, the loading screen, its picture, the races it offers */
	setMapInfo(
		change: Partial<Pick<GameMap, 'author' | 'meantFor' | 'explored' | 'loading' | 'preview' | 'silence' | 'races'>>,
		name = 'Change the map'
	) {
		this.doc.run(name, () => {
			for (const [key, value] of Object.entries(change) as [keyof typeof change, unknown][]) {
				this.doc.history.field(key)
				// (a map that says it does not start explored says so over the game: `false` is kept)
				if (value === undefined || value === '' || (value === false && key !== 'explored') || (Array.isArray(value) && !value.length))
					delete this.doc.map[key]
				else Object.assign(this.doc.map, { [key]: value })
			}
			this.doc.changed()
		})
	}

	/**
	 * How high a level of cliff is (`GameMap.cliffHeight`, 3 on a new map): every cliff of the map rises or sinks with
	 * it, and the ground is worked out again. Throws when it is not a number above 0
	 */
	setCliffHeight(height: number): void {
		if (!Number.isFinite(height) || height <= 0) throw new RangeError(`A level of cliff is a number above 0 high, not ${height}`)
		if (height === this.doc.map.cliffHeight) return
		this.doc.run('Change the height of a cliff', () => {
			this.doc.history.field('cliffHeight')
			this.doc.map.cliffHeight = height
			this.doc.groundChanged()
		})
	}

	// ---- what the game says of the map

	/** The unit types the scatter brush can put down (`MapEditorDef.scatter`): resources one cell big when the game does not say */
	scatterTypes(): string[] {
		const scatter = this.doc.registry.module?.editor?.scatter
		if (scatter) return (typeof scatter === 'function' ? scatter(this.doc.registry) : scatter).filter((type) => this.doc.registry.units.has(type))
		return this.doc.registry.units
			.all()
			.filter((def) => def.kind === 'resource' && footprintOf(def).w === 1 && footprintOf(def).d === 1)
			.map((def) => def.id)
	}

	/** Whether the game has creep camps to place (`MapEditorDef.camps`): when it has a unit with a bounty, unless it says */
	get hasCamps(): boolean {
		return this.doc.registry.module?.editor?.camps ?? this.doc.registry.units.all().some((def) => def.kind === 'unit' && !!def.bounty)
	}

	/** What is wrong with the map, as the game sees it (`MapEditorDef.check`). Nothing, for a game that does not say */
	/** What is wrong with the map (`checkMap`): the editor's checks, then the game's */
	problems(): MapProblem[] {
		return checkMap(this.doc.map, this.doc.registry, this.doc.rules)
	}

	// ---- what the reader does not know

	/**
	 * What is on the map that the game has no type for: a unit that was renamed in the code, a map made with a mod
	 * that is not on. It stays in the file, and no world is given it. `types` are the names, objects and camps what holds them
	 */
	strangers(): { types: string[]; objects: MapObject[]; camps: MapCamp[] } {
		const types = new Set<string>()
		const strange = (type: string) => !this.doc.registry.units.has(type) && !!types.add(type)
		const objects = this.doc.map.objects.filter((object) => strange(object.type))
		// every unit of a camp is looked at: `some` would stop at the first
		const camps = this.doc.map.camps.filter((camp) => camp.units.filter(strange).length > 0)
		return { types: [...types].sort(), objects, camps }
	}

	// ---- the map as a whole

	/**
	 * Keeps something with the map for the game's rules to read (`GameMap.data`), or takes it out with `undefined`.
	 * Throws when it is not plain data, saying where
	 */
	setData(key: string, value: unknown): void {
		const checked = value === undefined ? undefined : plainData(value, `data.${key}`, 'Map', 'keep numbers, text, lists and plain objects with a map')
		this.doc.run(`Change the map's ${key}`, () => {
			this.doc.history.data(key)
			if (checked === undefined) delete this.doc.map.data[key]
			else this.doc.map.data[key] = checked
			this.doc.changed()
		})
	}

	/** Name and description */
	describe(change: { name?: string; description?: string }): void {
		this.doc.run(change.name !== undefined ? 'Rename the map' : 'Describe the map', () => {
			if (change.name !== undefined) {
				this.doc.history.field('name')
				this.doc.map.name = change.name
			}
			if (change.description !== undefined) {
				this.doc.history.field('description')
				this.doc.map.description = change.description
			}
			this.doc.changed()
		})
	}
}
