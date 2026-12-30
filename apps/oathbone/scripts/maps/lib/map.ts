/** A map made fresh, and the things the rules read put on it by name: starts, points, regions, paths, cameras, units, lights, effects */
import {
	type AreaShape,
	createMap,
	createRegistry,
	type GameMap,
	MAP_NEUTRAL,
	type MapEnvironment,
	type MapObject,
	type PlayerId,
	type Vec2
} from '@v12-engine/engine'
import type { MapFx, MapLightSource } from '@v12-engine/client'
import { ENEMY, PLAYER } from '../../../src/ids'
import { rules } from '../../../src/game/rules'
import { type LandTile, tiles } from '../../../src/game/tiles'

let made: ReturnType<typeof createRegistry> | undefined
/** What the rules have, read at the first ask: a map that places types of its mission's own imports the mission, which registers them */
export const registry = () => (made ??= createRegistry(rules.toRules()))

/** The tiles in the order a map's paint counts them: 0 is none, 1 the first */
const TILESET = tiles.map((tile) => tile.id)
export const tileIndex = (tile: LandTile): number => TILESET.indexOf(tile) + 1

export interface Seat {
	id: PlayerId
	name: string
	team: number
	color: [number, number, number]
	controller?: 'person' | 'computer' | 'nobody'
	start: Vec2
	resources?: Record<string, number>
}

export interface Fresh {
	id: string
	name: string
	description?: string
	/** The part play happens in, in cells */
	played: { width: number; depth: number }
	/** The land shown round it that nobody walks on: what hides where the map stops. 30 when left out */
	margin?: number
	/** What it is painted with to start */
	tile: LandTile
	/** The ground's height to start: 4 when left out, which leaves room for a sea below */
	height?: number
	environment: MapEnvironment
	seats?: Seat[]
}

/**
 * A flat map of one tile. Its places are counted from the corner of the whole map, its margin too: the played part is
 * from `margin` to `margin + played` (`map.bounds`). On the play camera's screen x goes right and z goes up
 */
export function fresh(options: Fresh): GameMap {
	const margin = options.margin ?? 30
	const { width, depth } = options.played
	const map = createMap({
		width: width + margin * 2,
		depth: depth + margin * 2,
		game: 'oathbone',
		name: options.name,
		tileset: TILESET,
		players: 2,
		height: options.height ?? 4
	})
	const middle = { x: margin + width / 2, z: margin + depth / 2 }
	const seats: Seat[] = options.seats ?? [
		{ id: PLAYER, name: 'Player', team: 1, color: [0.2, 0.45, 0.9], controller: 'person', start: middle },
		{ id: ENEMY, name: 'Enemy', team: 2, color: [0.85, 0.2, 0.15], controller: 'nobody', start: { x: middle.x + 8, z: middle.z } }
	]
	map.description = options.description ?? ''
	map.tiles.fill(tileIndex(options.tile))
	map.players = seats.map((seat) => ({ ...seat }))
	map.bounds = { x: margin, z: margin, width, depth }
	map.environment = structuredClone(options.environment)
	return map
}

/** Whether a place is in the played part */
export function played(map: GameMap, x: number, z: number, within = 0): boolean {
	const { x: x0, z: z0, width, depth } = map.bounds!
	return x >= x0 + within && z >= z0 + within && x < x0 + width - within && z < z0 + depth - within
}

/** The middle of the played part */
export const middleOf = (map: GameMap): Vec2 => ({ x: map.bounds!.x + map.bounds!.width / 2, z: map.bounds!.z + map.bounds!.depth / 2 })

const counters = new WeakMap<GameMap, number>()
/** The next id of a map's things: one count for them all */
export function nextId(map: GameMap): number {
	const id = (counters.get(map) ?? 0) + 1
	counters.set(map, id)
	return id
}

/** To a hundredth of a cell: what can be seen, and a map's file a third the size */
export const round = (value: number, places = 2): number => Math.round(value * 10 ** places) / 10 ** places

// ---- what the rules read by name

export function point(map: GameMap, name: string, at: Vec2, facing = 0): Vec2 {
	map.points.push({ id: nextId(map), name, x: round(at.x), z: round(at.z), facing: round(facing, 3) })
	return at
}

export function region(map: GameMap, name: string, shape: AreaShape): AreaShape {
	map.regions.push({ id: nextId(map), name, shape })
	return shape
}

export const circle = (x: number, z: number, radius: number): AreaShape => ({ kind: 'circle', x, z, radius })
export const rect = (x: number, z: number, width: number, depth: number): AreaShape => ({ kind: 'rect', x, z, width, depth })

/** A path by name: a road of the mission's, or the rail a cinematic's camera or a patrol goes along */
export function path(map: GameMap, name: string, points: readonly Vec2[], width = 2): void {
	map.paths.push({ id: nextId(map), name, width, points: points.map((at) => ({ x: round(at.x), z: round(at.z) })) })
}

/** A camera by name: what it looks at, from how far, turned and tilted in radians (pitch near 0 is eye level) */
export function camera(map: GameMap, name: string, pose: { x: number; z: number; distance: number; yaw: number; pitch: number }): void {
	map.cameras.push({ id: nextId(map), name, ...pose })
}

/** Units and buildings: a building's middle put where its cells fall on the map's */
export function place(
	map: GameMap,
	type: string,
	owner: PlayerId,
	at: Vec2,
	options: Partial<Omit<MapObject, 'id' | 'type' | 'owner' | 'x' | 'z'>> = {}
): MapObject {
	const footprint = registry().unit(type).footprint
	const snap = (value: number, side: number) => (side % 2 ? Math.floor(value) + 0.5 : Math.round(value))
	const object: MapObject = {
		id: nextId(map),
		type,
		owner,
		x: footprint ? snap(at.x, footprint.w) : round(at.x),
		z: footprint ? snap(at.z, footprint.d) : round(at.z),
		facing: 0,
		scale: 1,
		...options
	}
	map.objects.push(object)
	return object
}

/** Nobody's: a goldvein, a markstone, the Meetstone */
export const neutral = (map: GameMap, type: string, at: Vec2, name?: string): MapObject => place(map, type, MAP_NEUTRAL, at, name ? { name } : {})

// ---- what is only seen

export interface DoodadOptions {
	/** How large, as made: 1 when left out */
	scale?: number
	yaw?: number
	/** Leant over, in radians */
	pitch?: number
	roll?: number
	/** Over the ground (minus: sunk into it), in cells */
	y?: number
	/** How far round its middle nothing walks: walked through when left out */
	blocks?: number
	/** Its colours multiplied */
	tint?: [number, number, number]
	light?: NonNullable<GameMap['doodads'][number]['light']>
	animation?: string
	name?: string
}

/** Scenery: a model by its path in `models/` (with or without `.glb`) */
export function doodad(map: GameMap, model: string, at: Vec2, options: DoodadOptions = {}): void {
	const { scale = 1, yaw = 0, pitch, roll, y, blocks, tint, ...rest } = options
	const size = round(scale, 3)
	map.doodads.push({
		id: nextId(map),
		model: model.endsWith('.glb') ? model : `${model}.glb`,
		x: round(at.x),
		z: round(at.z),
		yaw: round(yaw, 3),
		scale: [size, size, size],
		...(pitch && { pitch: round(pitch, 3) }),
		...(roll && { roll: round(roll, 3) }),
		...(y && { y: round(y) }),
		...(tint && { tint: tint.map((each) => round(each)) as [number, number, number] }),
		// past the bounds nothing walks anyway
		...(blocks && played(map, at.x, at.z, -2) && { radius: round(blocks), blocks: 'walk' as const }),
		...rest
	})
}

/** A light that stands on the map: on at night unless it says `when` */
export function light(map: GameMap, at: Vec2, options: Partial<Omit<MapLightSource, 'id' | 'x' | 'z'>> = {}): void {
	const environment = (map.environment ??= {})
	;(environment.lights ??= []).push({ id: nextId(map), x: round(at.x), z: round(at.z), ...options })
}

/** An effect that plays on the map as long as the map does, by its name in the view's `fx.defs` */
export function effect(map: GameMap, fx: string, at: Vec2, options: Partial<Omit<MapFx, 'id' | 'fx' | 'x' | 'z'>> = {}): void {
	const environment = (map.environment ??= {})
	;(environment.fx ??= []).push({ id: nextId(map), fx, x: round(at.x), z: round(at.z), ...options })
}
