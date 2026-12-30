/**
 * The field the five races are weighed on (`scripts/games.ts`), and a small map to try them against each other: two starts, three veins of
 * gold a side, woods to cut and to go round, and camps between. The one half is the other turned about
 */
import { createMap, type GameMap, MAP_NEUTRAL, presetTiles } from '@v12-engine/engine'

const SIZE = 128
/** Rectangles of trees of one half: x, z, across, down */
const WOODS = [
	[20, 111, 16, 5],
	[8, 82, 5, 14],
	[40, 90, 5, 9],
	[42, 72, 8, 5],
	[6, 54, 6, 8],
	[70, 112, 9, 5],
	[52, 58, 5, 5]
] as const
const VEINS = [
	[16, 103],
	[17, 68],
	[56, 108]
] as const
const CAMPS: { x: number; z: number; units: string[] }[] = [
	{ x: 25, z: 66, units: ['gloomstitch', 'gloomstitch', 'duskneedle'] },
	{ x: 58, z: 99, units: ['shardrunner', 'shardrunner', 'slagbarrel', 'slagbarrel'] },
	{ x: 40, z: 50, units: ['reefpiker', 'shoalguard', 'pearlseer'] },
	{ x: 80, z: 92, units: ['kilnback', 'embermaw', 'emberwright'] }
]

export function field(): GameMap {
	const map = createMap({ width: SIZE, depth: SIZE, name: 'The field', tileset: presetTiles.map((tile) => tile.id), players: 2, height: 1 })
	const turned = (x: number, z: number) => ({ x: SIZE - x, z: SIZE - z })
	const start = { x: 26, z: 100 }
	map.players[0].start = start
	map.players[1].start = turned(start.x, start.z)
	let id = 1
	const put = (type: string, x: number, z: number) => map.objects.push({ id: id++, type, owner: MAP_NEUTRAL, x, z, facing: 0, scale: 1 })
	for (const half of [(x: number, z: number) => ({ x, z }), turned]) {
		for (const [x, z] of VEINS) put('goldvein', half(x, z).x, half(x, z).z)
		for (const [x, z, across, down] of WOODS)
			for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) put('tree', half(x + i + 0.5, z + j + 0.5).x, half(x + i + 0.5, z + j + 0.5).z)
		for (const { x, z, units } of CAMPS) map.camps.push({ id: id++, ...half(x, z), units })
	}
	return map
}
