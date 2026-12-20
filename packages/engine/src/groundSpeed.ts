import type { CellLayerDef } from './cellLayers'
import type { Entity } from './entity'
import { foliageStyle } from './foliage'
import type { Registry } from './registry'
import type { Terrain } from './terrain'
import type { World } from './world'

/*
 * Ground that slows (master plan FI5): a tile's `speed` and a layer of cells' `speed` multiply how fast a unit on
 * foot goes over the cell it stands on, read each tick by the engine's `moveSpeed` rule (`RuleSettings.movement.moveSpeed`, which
 * a game's own replaces, keeping the last word). A layer's values may each have a speed of their own: a style of grass
 * (`FoliageStyleDef.speed`). What flies or sails is not slowed. Nothing is kept: the speed is the map's paint and the
 * game's definitions, the same on every machine
 */

/** The speeds of a game's ground: of each tile, and of each value of the layers of cells that slow or speed */
interface GroundSpeeds {
	/** By the tile's index in the paint (0 is no tile) */
	tiles: Float32Array
	/**
	 * The layers of cells with a speed other than 1 somewhere, or a value nobody on foot goes through, each with the
	 * speed of its values (0 is none: 1), as the game says it (a double: a layer's `speed` multiplied as it is, as it
	 * always was), and which values stop one on foot (`FoliageStyleDef.walkable`: none where none does)
	 */
	layers: { id: string; speeds: Float64Array; stops?: Uint8Array }[]
	/** The layers these were worked out of: others (a game's values changed while it plays) work them out again */
	cellLayers: readonly CellLayerDef[]
}

/** The speeds of a world's game's ground, worked out once a registry and again when its layers of cells are others */
const TILE_SPEEDS = new WeakMap<object, GroundSpeeds>()

function speedsOf(registry: Registry): GroundSpeeds {
	let speeds = TILE_SPEEDS.get(registry)
	if (speeds && speeds.cellLayers === registry.cellLayers) return speeds
	const tiles = speeds?.tiles ?? new Float32Array(registry.tiles.length + 1).fill(1)
	if (!speeds)
		registry.tiles.forEach((tile, index) => {
			tiles[index + 1] = tile.speed !== undefined && tile.speed >= 0 ? tile.speed : 1
		})
	speeds = { tiles, layers: cellLayerSpeeds(registry), cellLayers: registry.cellLayers }
	TILE_SPEEDS.set(registry, speeds)
	return speeds
}

/** The speed of each value of each layer of cells of a game that has one other than 1: the value's style's, else the layer's */
function cellLayerSpeeds(registry: Registry): GroundSpeeds['layers'] {
	const game = { cellLayers: registry.cellLayers, packs: registry.assembly?.rules.packs }
	const layers: GroundSpeeds['layers'] = []
	for (const def of registry.cellLayers) {
		const ofLayer = def.speed !== undefined && def.speed >= 0 ? def.speed : 1
		const speeds = new Float64Array(256).fill(1)
		let stops: Uint8Array | undefined
		let any = false
		for (let value = 1; value < 256; value++) {
			const style = foliageStyle(game, def.id, value)
			const own = style?.speed
			speeds[value] = own !== undefined && own >= 0 ? own : ofLayer
			if (speeds[value] !== 1) any = true
			if (style?.walkable === false) (stops ??= new Uint8Array(256))[value] = 1
		}
		if (any || stops) layers.push({ id: def.id, speeds, ...(stops && { stops }) })
	}
	return layers
}

/**
 * How fast one on foot goes over a cell of the map, as a multiplier: the tile's `speed` times the speed of every
 * layer of cells that is not 0 there (its value's style's, `FoliageStyleDef.speed`, else the layer's `speed`); 1
 * where nothing says. Off the map, 1
 *
 * @beta
 */
export function groundSpeedOfCell(world: World, x: number, z: number): number {
	return groundSpeedOn(world.registry, world.terrain, x, z)
}

/** `groundSpeedOfCell` of a game's ground before there is a world of it: what its navigation is cut with */
export function groundSpeedOn(registry: Registry, terrain: Terrain, x: number, z: number): number {
	const column = Math.floor(x)
	const row = Math.floor(z)
	if (column < 0 || row < 0 || column >= terrain.width || row >= terrain.depth) return 1
	const cell = row * terrain.width + column
	const { tiles, layers } = speedsOf(registry)
	let speed = tiles[terrain.tiles[cell]] ?? 1
	for (const { id, speeds } of layers) {
		const value = terrain.cells[id]?.[cell]
		if (value) speed *= speeds[value]
	}
	return speed
}

/**
 * `groundSpeedOn` as the navigation is cut with it: -1 where a value of a layer stops one on foot
 * (`FoliageStyleDef.walkable: false`, a thicket), which the ways go round as they go round a wall (`groundAreas.ts`)
 */
export function navigationSpeedOn(registry: Registry, terrain: Terrain, x: number, z: number): number {
	const column = Math.floor(x)
	const row = Math.floor(z)
	if (column < 0 || row < 0 || column >= terrain.width || row >= terrain.depth) return 1
	const cell = row * terrain.width + column
	for (const { id, stops } of speedsOf(registry).layers) if (stops?.[terrain.cells[id]?.[cell] ?? 0]) return -1
	return groundSpeedOn(registry, terrain, x, z)
}

/**
 * How fast a unit goes where it stands, as a multiplier of its speed: the ground's for one on foot
 * (`groundSpeedOfCell`), 1 for what flies or sails
 *
 * @beta
 */
export function groundSpeedAt(world: World, entity: Entity): number {
	if (entity.flying || entity.def.naval) return 1
	return groundSpeedOfCell(world, entity.pos.x, entity.pos.z)
}

/** Whether any of a game's ground slows or speeds one on foot: a tile, or a layer of cells or a value of one, with a speed of its own, or a value that stops one */
export function hasGroundSpeeds(registry: Registry): boolean {
	return registry.tiles.some((tile) => tile.speed !== undefined && tile.speed >= 0 && tile.speed !== 1) || speedsOf(registry).layers.length > 0
}

/**
 * Whether a layer of cells of a game slows, speeds or stops one on foot somewhere: one whose changes in play the ways
 * weigh again. Of the game's layers as they are now (a style changed while it plays, `debug.cellStyles`, counts). Not a
 * state layer of grass (`foliageStateLayer`), which no game lists: what happens to grass does not cut the ways again
 */
export function slowsOnFoot(registry: Registry, layer: string): boolean {
	for (const each of speedsOf(registry).layers) if (each.id === layer) return true
	return false
}

/**
 * Whether a value of a layer of cells of a game stops one on foot (`FoliageStyleDef.walkable: false`, a thicket): a change
 * of it may make cells walkable or not, which the ways keep their distance from beyond the cells' own tile
 */
export function stopsOnFoot(registry: Registry, layer: string): boolean {
	for (const each of speedsOf(registry).layers) if (each.id === layer) return !!each.stops
	return false
}
