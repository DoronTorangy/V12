import {
	adoptTileset,
	playTileset,
	type CellRect,
	type GameMap,
	type MapDoodad,
	type MapPath,
	type MapPlayer,
	type MapRule,
	mapTerrain,
	blockByDoodads,
	type Registry,
	Rng,
	type Terrain,
	updateMapTerrain
} from '@v12-engine/engine'
import { MapHistory, type Operation, type OperationHow, type OwnStep, patchesOf } from '#editor/editor/history'
import type { MapKind, Symmetry } from './types'
import { MapCollections } from './collections'
import { union, pathChangeArea } from './helpers'

/**
 * How far past the highest id an editing session starts its new ones, at most: two sessions on two branches number
 * from two places a million apart at most, and only meet if they start within as many as they made of each other
 */
export const ID_SPREAD = 1_000_000

/**
 * The kinds of what is made on a map that are numbered from the map's own ids (`IdSource`)
 *
 * @beta
 */
export type IdKind = 'objects' | 'camps' | 'regions' | 'points' | 'paths' | 'doodads' | 'cameras'

/**
 * The ids of what is made on a map, kind by kind: each starts past the highest the map has (`ID_SPREAD` past it at
 * most), and goes up by one with each that is made
 *
 * @beta
 */
export class IdSource {
	private readonly nextOf: Record<IdKind, number>

	constructor(map: GameMap, spread: number, rng: Rng) {
		const after = (items: readonly { id: number }[]) => items.reduce((max, item) => Math.max(max, item.id), 0) + 1 + (spread && rng.int(0, spread))
		// (in this order: a seeded editor numbers the same way every time)
		this.nextOf = {
			objects: after(map.objects),
			camps: after(map.camps),
			regions: after(map.regions),
			points: after(map.points),
			paths: after(map.paths),
			doodads: after(map.doodads),
			cameras: after(map.cameras)
		}
	}

	/** The id the next one of a kind will have, not taken */
	peek(kind: IdKind): number {
		return this.nextOf[kind]
	}

	/** An id for one of a kind, taken */
	next(kind: IdKind): number {
		return this.nextOf[kind]++
	}
}

/**
 * How a map's document is made (`MapDocument`, `MapEditorOptions`)
 *
 * @beta
 */
export interface MapDocumentOptions {
	/** Where the brushes that scatter take their chances from: a seed of the clock's when left out */
	seed?: number
	/**
	 * How what is made here is numbered: from a place past the highest id picked at random (`apart`, so that two
	 * people's branches of a map merge), or just after it (`inRow`: a script that makes maps the same every time)
	 */
	ids?: 'apart' | 'inRow'
	/** The kinds of thing of the game's own (`kinds`) */
	kinds?: readonly MapKind[]
	/**
	 * The checks of the map besides the engine's (`checkMap`'s `more`): what the map looks like (the client's
	 * `LOOK_RULES`), and a game view's own (`GameView.world.mapRules`). None when left out
	 */
	rules?: readonly MapRule[]
}

/**
 * The map being edited and what every part of the editor shares: its terrain, kept in line with the layers, the
 * history every change is a step of, the ids of what is made, and what follows a change (what is drawn again, what
 * is worked out again). Made alone for a script or a test (`new MapDocument(map, registry)`); the map editor's areas
 * each take it (`GroundArea`, `ObjectsArea`...), and `MapEditor` is it with its areas
 *
 * @beta
 */
export class MapDocument {
	/** The map open: another in its place once one is opened (`open`) */
	private current: GameMap
	/** The terrain the map's ground and cells are worked out into, for whatever draws it */
	readonly terrain: Terrain
	/** Goes up with every change, for whoever shows the map */
	version = 0
	/** Goes up when the ground changed, not only what stands on it */
	terrainVersion = 0
	/**
	 * Goes up when anything but the ground or the scenery changed: the objects, the camps, the markers, the looks (OD1). A
	 * stroke of a brush on the ground or a drag of doodads leaves it, so what is drawn of the objects is not made again
	 */
	objectsVersion = 0
	/** Goes up when the scenery changed (`changed('doodads')`): with `objectsVersion`, what lists the map's things reads (the Outliner) */
	doodadsVersion = 0

	/** The steps of the map open, undone and done again: what every change of the map is made in (`run`, `begin`) */
	private mapHistory: MapHistory
	/** Who hears of each operation (`onOperation`): told by the history of every map opened */
	private readonly listeners = new Set<(operation: Operation, how: OperationHow) => void>()
	/** What of the ground was worked out again since it was last drawn, see `takeGroundChange` */
	private drawn: CellRect | 'all' | null = 'all'
	/** What lets go of a change going on of its own (a brush's stroke) when the change is cancelled or undone */
	private readonly letGo = new Set<() => void>()
	/** What forgets what an area worked out of the map before when another is opened in its place (`open`) */
	private readonly opened = new Set<() => void>()
	/** The ids of what is made here, kind by kind: made again for a map opened in this one's place (`open`) */
	ids: IdSource
	/** Where the brushes that scatter take their chances from: a seed of the clock's, or the one given (`seed`) */
	rng: Rng
	/** The brushes that scatter scatter the same way again from here, for the same strokes */
	seed(seed: number): void {
		this.rng = new Rng(seed)
	}
	/** What is done again mirrored or turned, to keep the map fair (see `Symmetry`) */
	symmetry: Symmetry = 'none'
	/**
	 * The kinds of thing of the game's own there are on its maps (`MapKind`): what things are named among, copied and
	 * counted with. The editor's client says them (`EditorKinds`), or whoever makes a `MapEditor` without one
	 */
	kinds: readonly MapKind[] = []
	/** The checks of the map besides the engine's (`MapDocumentOptions.rules`) */
	readonly rules: readonly MapRule[]
	/**
	 * Every kind of thing on the map as a collection (`MapCollection`): the editor's own, and the game's (`kinds`) as
	 * they are now. What touches everything on the map goes over it
	 */
	readonly collections: MapCollections
	/** How far past the highest id the ids of what is made here start, at most (see `ID_SPREAD`): none, for ids in a row */
	readonly idSpread: number
	/** Goes up when what blocks the cells may be other than it was: what is worked out of it is made again (`ObjectsArea`) */
	blockingVersion = 0

	/**
	 * Tiles the map is painted with that the game does not have, by name: kept in the map after the game's, drawn as
	 * not known, and plain ground in a world made from it
	 */
	readonly strangeTiles: string[]

	/** @param terrain one of the same size to reuse, so that whatever draws it can stay */
	constructor(
		map: GameMap,
		/** The registry of the game's definitions the map is checked and edited against */
		readonly registry: Registry,
		terrain?: Terrain,
		options: MapDocumentOptions = {}
	) {
		this.rng = new Rng(options.seed ?? Date.now() % 1e9)
		this.current = map
		// in the game's terms before anything is shown or kept of it
		// the game's tiles first, then the map's own (which are no strangers, though the game has none of them)
		this.strangeTiles = adoptTileset(map, playTileset(registry.tileIds, map.environment))
		this.adoptPlayers()
		this.mapHistory = this.historyOf(map)
		this.terrain = terrain ?? mapTerrain(map)
		if (terrain) updateMapTerrain(map, terrain)
		// the ids of what is made here start somewhere past the highest there is, not just after it: two people who each
		// add to the same map on their branches number from apart, and their files merge (S26). In order after that
		const spread = options.ids === 'inRow' ? 0 : ID_SPREAD - 1
		this.idSpread = spread
		this.kinds = options.kinds ?? []
		this.rules = options.rules ?? []
		this.collections = new MapCollections(registry, () => this.kinds)
		this.ids = new IdSource(map, spread, this.rng)
	}

	/** The map open, as it is: changed in place by every edit, another once one is opened (`open`) */
	get map(): GameMap {
		return this.current
	}

	/** The steps of the map open, undone and done again: what every change of the map is made in (`run`, `begin`) */
	get history(): MapHistory {
		return this.mapHistory
	}

	/** A history of a map, its steps told to whoever hears of them here */
	private historyOf(map: GameMap): MapHistory {
		const history = new MapHistory(map)
		history.watch((operation, how) => {
			for (const listener of [...this.listeners]) listener(operation, how)
		})
		return history
	}

	// ---- the players the game decides, from the moment the map is opened

	/** The players of every map of the game, when the game decides who they are (`MapEditorDef.players`) */
	get fixedPlayers(): MapPlayer[] | undefined {
		const players = this.registry.module?.editor?.players
		return typeof players === 'function' ? players(this.map) : players
	}

	/**
	 * Makes the players of the map the game's, when the game decides who they are: theirs, with the starts and races
	 * the map gave them. Not a step of the history: it is what the map is in this game, from the moment it is opened
	 */
	private adoptPlayers(): void {
		const fixed = this.fixedPlayers
		if (!fixed) return
		this.map.players = fixed.map((player) => {
			// where they start and the race they play are the map's to say
			const own = this.map.players.find((other) => other.id === player.id)
			const start = own?.start ?? player.start
			const race = own?.race ?? player.race
			return { ...structuredClone(player), ...(start && { start: { ...start } }), ...(race !== undefined && { race }) }
		})
	}

	// ---- history

	/** How many steps the history keeps (200 when nobody says): the oldest go first */
	get historyLimit(): number {
		return this.history.limit
	}

	set historyLimit(steps: number) {
		this.history.limit = Math.max(1, Math.round(steps))
		this.history.trim()
	}

	/** About how many bytes of the map's the history keeps (64 MB when nobody says): past it, the oldest steps go first */
	get historyBytes(): number {
		return this.history.maxBytes
	}

	set historyBytes(bytes: number) {
		this.history.maxBytes = Math.max(0, bytes)
		this.history.trim()
	}

	/**
	 * Makes one operation of everything `change` does to the map, under one name: deleting objects and camps together,
	 * copying a selection. When nothing is different in the end, the history is left as it was. If `change` throws,
	 * the map is put back
	 */
	run<T>(name: string, change: () => T): T {
		this.history.begin(name)
		try {
			const result = change()
			this.history.commit()
			return result
		} catch (error) {
			this.cancel()
			throw error
		}
	}

	/**
	 * Told of each operation as it changes the map: made (`done`), taken back (`undone`), done again (`redone`), or a
	 * change being made put back as it was (`cancelled`), after the map is as the operation leaves it. What the
	 * editor's `map.changed` is made of. Gives back what stops it
	 */
	onOperation(listener: (operation: Operation, how: OperationHow) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/**
	 * A step of the game's own (`OwnStep`): done now, part of the operation being made where one is, or an operation
	 * by itself; undone and redone with the map's (see `EditorHistory.step`)
	 */
	step(step: OwnStep): void {
		this.history.step(step)
		this.changed()
	}

	/** Whether an operation is being made: begun (`begin`) and not yet committed or cancelled */
	get changing(): boolean {
		return this.history.open
	}

	/** Begins an operation that is made over time, like a drag: whatever changes until `commit` or `cancel` is part of it */
	begin(name: string): void {
		this.history.begin(name)
	}

	/** Ends the operation begun: it is one step of the history. `name` says what it was, when that is only known now */
	commit(name?: string): Operation | null {
		return this.history.commit(name)
	}

	/**
	 * Says what lets go of a change of an area's own going on (a brush's stroke) when the change is cancelled or undone.
	 * Gives back what stops it
	 */
	whenLetGo(hook: () => void): () => void {
		this.letGo.add(hook)
		return () => this.letGo.delete(hook)
	}

	/**
	 * Says what forgets what an area worked out of the map (ids it numbers from, a cache) when another map is opened in
	 * its place (`open`). Gives back what stops it
	 */
	whenOpened(hook: () => void): () => void {
		this.opened.add(hook)
		return () => this.opened.delete(hook)
	}

	/**
	 * Opens another map in this one's place: the editor, its areas and the very terrain stay (whatever holds on to them,
	 * what draws the terrain, keep them), the map is the one given, in the game's terms as one opened is (the one before
	 * is left as it was, for whoever kept it). The history starts again (its length and who hears of it as they were), the
	 * ids are numbered from the other map's, what a change going on had is let go of and what the areas worked out of the
	 * map before is forgotten. Not a step of the history. A `history` given (the one this map had, kept when another
	 * was opened over it) is taken up in the place of a new one, its steps as they were
	 */
	open(map: GameMap, history?: MapHistory): void {
		for (const hook of this.letGo) hook()
		const { limit, maxBytes } = this.history
		this.current = map
		this.strangeTiles.splice(0, this.strangeTiles.length, ...adoptTileset(map, playTileset(this.registry.tileIds, map.environment)))
		this.adoptPlayers()
		this.mapHistory = history ?? this.historyOf(map)
		this.mapHistory.limit = limit
		this.mapHistory.maxBytes = maxBytes
		this.ids = new IdSource(map, this.idSpread, this.rng)
		for (const hook of this.opened) hook()
		// the very terrain stays, made anew in place for the map
		this.wholeChanged()
	}

	/** Puts the map back to what it was when the operation began, which leaves no trace in the history */
	cancel(): void {
		for (const hook of this.letGo) hook()
		this.shown(this.history.cancel())
	}

	/** Whether the history has an operation to take back */
	get canUndo(): boolean {
		return this.history.canUndo
	}

	/** Whether the history has an operation to do again */
	get canRedo(): boolean {
		return this.history.canRedo
	}

	/** What there is to undo and to do again, by name, the nearest first */
	get steps(): { undo: string[]; redo: string[] } {
		return this.history.names
	}

	/** Takes back the last operation, or the one being made. Returns it, or nothing when there was none */
	undo(): Operation | null {
		for (const hook of this.letGo) hook()
		return this.shown(this.history.undo())
	}

	/** Does again the last operation taken back; gives it back, or `null` when there was none */
	redo(): Operation | null {
		return this.shown(this.history.redo())
	}

	/** After the history changed the map: everything that is worked out from it follows */
	private shown(operation: Operation | null): Operation | null {
		if (!operation) return null
		if (operation.whole) {
			this.wholeChanged()
			return operation
		}
		// what doodads block is the terrain's to know, and a bridge raises the ground
		const doodads = patchesOf<MapDoodad>(operation, 'doodads')
		if (doodads.some((patch) => patch.before?.bridge || patch.after?.bridge)) this.groundChanged()
		else if (doodads.length) blockByDoodads(this.map, this.terrain)
		// the part of the map play happens in is the terrain's to know
		if (operation.values.some((change) => change.key === 'map:bounds')) this.terrain.bounds = this.map.bounds && { ...this.map.bounds }
		// and how high a cliff is, all of the ground
		if (operation.values.some((change) => change.key === 'map:cliffHeight')) this.groundChanged()
		// a path that paints or carves is part of the ground too
		const painted = patchesOf<MapPath>(operation, 'paths').filter((patch) => pathChangeArea(patch.before, patch.after))
		if (!operation.layers.length && !painted.length) {
			this.changed()
			return operation
		}
		// the ground the operation changed, and where the paths that paint were and are
		let area: CellRect | undefined = operation.area
		for (const patch of painted) area = union(area, pathChangeArea(patch.before, patch.after)!)
		this.groundChanged(area)
		// and what stands on it, where the operation changed more than the ground (a prefab, the erase brush, a path)
		if (operation.values.length || operation.steps?.length || Object.keys(operation.items).length) this.changed()
		return operation
	}

	/**
	 * After the map changed. `doodads` where only the scenery did: the objects and where they block are as they were, and
	 * what is drawn of them is not made again (OD1: a drag of doodads made a snapshot of 14k trees at each step).
	 * `blocking-kept` where objects changed but none that blocks cells (units moved)
	 */
	changed(only?: 'doodads' | 'blocking-kept'): void {
		this.version++
		if (only === 'doodads') {
			this.doodadsVersion++
			return
		}
		this.objectsVersion++
		// (units moved: what blocks the cells is where it was)
		if (only !== 'blocking-kept') this.blockingVersion++
	}

	/** After all of the map changed, its size too: the terrain is made anew, in place, and all of it drawn again */
	wholeChanged(): void {
		this.terrain.replace(mapTerrain(this.map))
		this.drawn = 'all'
		this.terrainVersion++
		this.changed()
	}

	/**
	 * After the layers changed: the terrain is worked out again where they did (the whole map when it is not said),
	 * and what it worked out is kept for whoever draws it (`takeGroundChange`). `area` is in cells
	 */
	groundChanged(area?: CellRect): void {
		const touched = updateMapTerrain(this.map, this.terrain, area)
		this.drawn = this.drawn === 'all' || !area ? 'all' : union(this.drawn ?? undefined, touched)
		this.terrainVersion++
		// (the ground alone: the objects, and where they block, are as they were)
		this.version++
	}

	/**
	 * What of the ground was worked out again since this was last asked, in cells, for whoever draws it: a patch of
	 * it, the whole of it (`all`), or nothing
	 */
	takeGroundChange(): CellRect | 'all' | null {
		const drawn = this.drawn
		this.drawn = null
		return drawn
	}
}
