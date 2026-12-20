/**
 * A village to stage scenes in: a field with houses round a bonfire, a well, a market, carts and hay, a dirt road in
 * from the south and woods round the edge. Scenery only (`MapDoodad`): the rules never see it. The cinematics and the
 * dialogue examples play here, each with its own name for the map (`world.map.name`), which their rules check to know
 * the example is theirs
 */
import { exactMath, type GameMap, type MapDoodad } from '@v12-engine/engine'
import { exampleField } from '../define'

/** The middle of the village: the bonfire */
export const SQUARE = { x: 24, z: 26 }
/** Where the road comes in, at the south edge */
export const ROAD_END = { x: 24, z: 4 }

/** A few houses, the well, the market and what lies about, round the square: [model, x, z, facing] */
const BUILDINGS: [string, number, number, number][] = [
	['village/bonfire.glb', SQUARE.x, SQUARE.z, 0],
	['village/fantasy_house.glb', 15, 33, 2.4],
	['village/fantasy_house_2.glb', 33, 34, -2.4],
	['village/fantasy_inn.glb', 14, 21, 1.6],
	['village/fantasy_house_3.glb', 34, 20, -1.6],
	['village/well.glb', 29.5, 28.5, 0],
	['village/market_stand.glb', 19.5, 27, 1.2],
	['village/cart.glb', 28.5, 22, 0.4],
	['village/hay.glb', 31, 25.5, 0],
	['village/barrel.glb', 20, 31, 0],
	['village/crate.glb', 21, 30.2, 0.5],
	['village/bench.glb', 25.5, 29.5, 0],
	['village/fence.glb', 21, 14, 0],
	['village/fence.glb', 27, 14, 0],
	['village/bell_tower.glb', 24, 40, Math.PI],
	// the old stones north of the fire, in a ring
	...[0, 1, 2, 3, 4, 5].map((i): [string, number, number, number] => [
		'village/rocks.glb',
		24 + exactMath.cos(i * 1.047) * 2.6,
		33 + exactMath.sin(i * 1.047) * 2.6,
		i * 1.3
	])
]

/** The woods round the edge: trees in a ring, a little off from even, the same on every map made */
function woods(): MapDoodad[] {
	const trees: MapDoodad[] = []
	const models = ['trees/oak_1.glb', 'trees/oak_2.glb', 'trees/columnar_1.glb', 'trees/columnar_3.glb']
	for (let i = 0; i < 44; i++) {
		const angle = (i / 44) * Math.PI * 2
		// a gap where the road comes in
		if (Math.abs(angle - Math.PI * 1.5) < 0.22) continue
		const away = 19 + ((i * 7) % 5)
		const x = 24 + exactMath.cos(angle) * away
		const z = 24 + exactMath.sin(angle) * away
		const size = 0.9 + ((i * 13) % 7) / 14
		trees.push({ id: 100 + i, model: models[i % models.length], x, z, yaw: i * 1.7, scale: [size, size, size] })
	}
	return trees
}

/** The village, called `name` (what the example's rules know it by), with `players` players */
export function villageMap(name: string, players = 2): GameMap {
	const map = exampleField({ name, players })
	const dirt = map.tileset.indexOf('dirt') + 1
	const darkGrass = map.tileset.indexOf('darkGrass') + 1
	// the road in from the south, and the trodden square round the bonfire
	for (let z = 0; z < map.depth; z++)
		for (let x = 0; x < map.width; x++) {
			const square = exactMath.hypot(x + 0.5 - SQUARE.x, z + 0.5 - SQUARE.z)
			const road = Math.abs(x + 0.5 - 24) < 1.6 && z < SQUARE.z
			if (square < 5.5 || road) map.tiles[z * map.width + x] = dirt
			else if (square > 17) map.tiles[z * map.width + x] = darkGrass
		}
	map.doodads = [...BUILDINGS.map(([model, x, z, yaw], i): MapDoodad => ({ id: i + 1, model, x, z, yaw, scale: [1, 1, 1] })), ...woods()]
	// the road as a line the cinematics can run the camera along (`cut.rail('road')`)
	map.paths = [
		{
			id: 1,
			name: 'road',
			width: 3,
			points: [
				{ x: 24, z: 2 },
				{ x: 24, z: 14 },
				{ x: 20, z: 22 },
				{ x: 24, z: 31 },
				{ x: 30, z: 27 }
			]
		}
	]
	return map
}
