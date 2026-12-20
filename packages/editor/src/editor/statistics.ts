import { BUILD_REACH, BuildGrid, footprintOf, type GameMap, MAP_CREEPS, mapCells, mapTerrain, type PlayerId, type Registry, supplyGivenOf, supplyOf } from '@v12-engine/engine'
import { named } from './map/collections'
import type { Named } from './map/types'

/*
 * What is on a map, counted (campaign plan EQ7): each player's units and buildings and the supply they take and give,
 * the resources in reach of each start, how much of the ground is walked and built on. What the Statistics panel
 * shows, each count with the things it counts so that a click selects them.
 */

/**
 * Things of the map counted, and which they are: what a click on the count selects
 *
 * @beta
 */
export interface CountedThings {
	/** How many things there are */
	count: number
	/** The things counted, named: what a click on the count selects */
	things: Named[]
}

/**
 * What one player has on the map (`mapStatistics`)
 *
 * @beta
 */
export interface PlayerStatistics {
	/** The player's id on the map */
	player: PlayerId
	/** The player's name as the map has it */
	name: string
	/** Its units: what moves (`kind: 'unit'`) */
	units: CountedThings
	/** Its buildings: what stands (every kind that is not a unit nor a resource) */
	buildings: CountedThings
	/** The supply its units take (`UnitTypeDef.supply`), and what its buildings give (`supplyGiven`) */
	supply: { used: number; provided: number }
	/**
	 * At its start (`MapPlayer.start`), within `BUILD_REACH`: the mines (resources of two cells or more) and what they
	 * hold, and the trees (the smaller ones). None for a player with no start
	 */
	start?: { mines: CountedThings; amount: number; trees: CountedThings }
}

/**
 * What is on a map, counted (`mapStatistics`)
 *
 * @beta
 */
export interface MapStatistics {
	/** The map's players in its order, then whoever else owns something (neutral, the creeps) */
	players: PlayerStatistics[]
	/** The cells in play: what the shares are of */
	cells: number
	/** Cells something on foot can stand on, slopes too steep left out: as the walking overlay shows them */
	pathable: number
	/** Cells a building can go on, what is built left out: as the building overlay shows them */
	buildable: number
}

/** What a player who is no map player is called: as the Hierarchy says it */
const otherName = (id: PlayerId) => (id === MAP_CREEPS ? 'Creeps' : id === 0 ? 'Neutral' : `Player ${id}`)

const counted = (): CountedThings => ({ count: 0, things: [] })

function add(to: CountedThings, id: number) {
	to.count++
	to.things.push(named('objects', id))
}

/**
 * A map counted: each player's units, buildings and supply, the resources at each start, the shares of the ground
 * walked and built on. Objects of a type the game has not are not counted
 *
 * @beta
 */
export function mapStatistics(map: GameMap, registry: Registry): MapStatistics {
	const byPlayer = new Map<PlayerId, PlayerStatistics>()
	const of = (id: PlayerId, name: string) => {
		let stats = byPlayer.get(id)
		if (!stats) byPlayer.set(id, (stats = { player: id, name, units: counted(), buildings: counted(), supply: { used: 0, provided: 0 } }))
		return stats
	}
	for (const player of map.players) of(player.id, player.name)
	const mines: { id: number; x: number; z: number; amount: number }[] = []
	const trees: { id: number; x: number; z: number }[] = []
	for (const object of map.objects) {
		if (!registry.units.has(object.type)) continue
		const def = registry.unit(object.type)
		if (def.kind === 'resource') {
			if (footprintOf(def).w >= 2) mines.push({ id: object.id, x: object.x, z: object.z, amount: object.amount ?? def.resource?.amount ?? 0 })
			else trees.push(object)
			continue
		}
		const stats = of(object.owner, otherName(object.owner))
		if (def.kind === 'unit') {
			add(stats.units, object.id)
			stats.supply.used += supplyOf(def)
		} else {
			add(stats.buildings, object.id)
			stats.supply.provided += supplyGivenOf(def)
		}
	}
	for (const player of map.players) {
		const at = player.start
		if (!at) continue
		const near = (thing: { x: number; z: number }) => Math.hypot(thing.x - at.x, thing.z - at.z) <= BUILD_REACH
		const start = { mines: counted(), amount: 0, trees: counted() }
		for (const mine of mines.filter(near)) {
			add(start.mines, mine.id)
			start.amount += mine.amount
		}
		for (const tree of trees.filter(near)) add(start.trees, tree.id)
		byPlayer.get(player.id)!.start = start
	}
	// the ground, walked once: in play, open to what walks (steep left out), free to build on
	const terrain = mapTerrain(map)
	const grid = new BuildGrid(terrain)
	const { open, built } = mapCells(map, registry, terrain, true)
	let cells = 0
	let pathable = 0
	let buildable = 0
	for (let z = 0; z < map.depth; z++) {
		for (let x = 0; x < map.width; x++) {
			if (!terrain.inPlay(x, z)) continue
			const c = z * map.width + x
			cells++
			if (open[c]) pathable++
			if (grid.isBuildable(x, z) && !built[c]) buildable++
		}
	}
	// the map's players first, as they were put in first
	return { players: [...byPlayer.values()], cells, pathable, buildable }
}
