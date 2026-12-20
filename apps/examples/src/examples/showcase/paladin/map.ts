/**
 * The Paladin's arena, made in code: a misty glade in a forest, a road winding north up a hill to a walled city with a
 * keep, a temple and houses inside, forest every way out to the map's edge and mountains beyond it. The glade's grass
 * hides, burns and grows back (the nature examples' layer), the trees round it burn (theirs too), the rest is scenery
 * the screen alone draws. Lit as dusk (`./sky.ts`), torches along the road and at the gate, fires at the glade's rim
 */
import { exactMath, type GameMap, type MapEnvironment } from '@v12-engine/engine'
import { exampleField } from '../../define'
import { STYLE } from '../../nature/grass'
import { type At, blob, distanceToLine, grow, mow, noise, paint, place, scatter, sculpt, seeded, smooth } from '../../nature/land'
import { DUSK } from './sky'

const { cos, hypot, sin } = exactMath

/** The map: 144 cells a side */
export const SIZE = 144
/** The glade the fight is in, and how far its flat ground reaches */
export const ARENA: At = { x: 72, z: 46 }
const ARENA_FLAT = 20
/** Where each side begins: the party at the glade's south end, the Paladin at its north, before the road */
export const PARTY_START: At = { x: ARENA.x, z: ARENA.z - 8 }
export const PALADIN_START: At = { x: ARENA.x, z: ARENA.z + 6 }
/** The city on its hill: its middle, the hilltop's height, the walls' ring */
export const CITY: At = { x: 72, z: 114 }
const HILL = { top: 9, flat: 25, foot: 46 }
const WALL_RADIUS = 21
/** The road from the glade up to the city's gate, in the south of its walls */
const ROAD: At[] = [
	{ x: 72, z: 62 },
	{ x: 66, z: 72 },
	{ x: 77, z: 82 },
	{ x: 71, z: 88 },
	{ x: CITY.x, z: CITY.z - WALL_RADIUS }
]
/** The ring of trees round the glade that burn: from its flat ground out so far */
const BURNING_WOOD = { from: ARENA_FLAT + 1, to: ARENA_FLAT + 7 }

const away = (a: At, x: number, z: number) => hypot(x - a.x, z - a.z)

/** The ground's height: the glade flat, the forest rolling, the hill rising to the city's flat top */
function height(x: number, z: number): number {
	const hill = HILL.top * smooth(HILL.foot, HILL.flat, away(CITY, x, z))
	const rolling = (noise(x, z, 14, 3) - 0.5) * 1.8 + (noise(x, z, 5, 9) - 0.5) * 0.5
	// none of it on the glade nor on the hilltop: both flat
	const rough = smooth(ARENA_FLAT, ARENA_FLAT + 8, away(ARENA, x, z)) * smooth(HILL.flat - 2, HILL.flat + 6, away(CITY, x, z))
	return 1 + hill + rolling * rough
}

/** Whether a point is on the road, or by it */
const onRoad = (x: number, z: number, margin = 0) => distanceToLine(ROAD, x, z) < 2 + margin

/** Whether a point is inside the city's walls */
const inCity = (x: number, z: number, margin = 0) => away(CITY, x, z) < WALL_RADIUS + margin

/** The city: its walls in a ring with towers, the gate facing the road, the keep, the temple, houses in rings */
function city(map: GameMap): void {
	// the walls: a piece for every so many degrees, turned along the ring, a tower in every third, the gate in the south
	const pieces = 14
	for (let i = 0; i < pieces; i++) {
		const angle = (i / pieces) * Math.PI * 2
		const at = { x: CITY.x + sin(angle) * WALL_RADIUS, z: CITY.z + cos(angle) * WALL_RADIUS }
		const yaw = angle + Math.PI / 2
		const gate = i === pieces / 2
		const model = gate ? 'rts/castle_gate.glb' : i % 3 === 0 ? 'rts/stone_wall_towers.glb' : 'rts/stone_wall.glb'
		place(map, model, at, { yaw, scale: 2.4 })
	}
	// the keep in the middle, the temple and a bell tower beside it, stone towers on the inside of the walls
	place(map, 'rts/castle_fortress.glb', { x: CITY.x, z: CITY.z + 4 }, { yaw: Math.PI, scale: 2.4 })
	place(map, 'rts/temple.glb', { x: CITY.x - 11, z: CITY.z + 1 }, { yaw: Math.PI / 2, scale: 1.3 })
	place(map, 'village/bell_tower.glb', { x: CITY.x + 11, z: CITY.z + 2 }, { yaw: -Math.PI / 2, scale: 1.4 })
	for (const [dx, dz] of [
		[-15, 12],
		[15, 12],
		[-16, -8],
		[16, -8]
	])
		place(map, 'rts/stone_tower.glb', { x: CITY.x + dx, z: CITY.z + dz }, { scale: 1.6 })
	// houses in two rings, off the way from the gate to the keep
	const houses = ['rts/houses.glb', 'rts/houses_2.glb', 'rts/house.glb', 'rts/house_3.glb', 'rts/house_5.glb', 'village/fantasy_house.glb']
	const random = seeded(31)
	for (const [ring, count] of [
		[8, 9],
		[15, 15]
	]) {
		for (let i = 0; i < count; i++) {
			const angle = (i / count) * Math.PI * 2 + ring * 0.1
			const at = { x: CITY.x + sin(angle) * ring, z: CITY.z + cos(angle) * ring }
			// the street up from the gate to the keep stays open
			if (Math.abs(at.x - CITY.x) < 4 && at.z < CITY.z) continue
			if (away({ x: CITY.x, z: CITY.z + 4 }, at.x, at.z) < 9) continue
			place(map, houses[Math.floor(random() * houses.length)]!, at, { yaw: angle + Math.PI, scale: 1.5 + random() * 0.4 })
		}
	}
}

/** Torches up the road and at the gate, fires at the glade's rim: lights and flames, on always */
function lights(map: GameMap): void {
	const torches: At[] = []
	for (let i = 1; i < ROAD.length; i++) {
		const a = ROAD[i - 1]!
		const b = ROAD[i]!
		const across = { x: -(b.z - a.z), z: b.x - a.x }
		const length = hypot(across.x, across.z) || 1
		torches.push({ x: (a.x + b.x) / 2 + (across.x / length) * 3, z: (a.z + b.z) / 2 + (across.z / length) * 3 })
	}
	torches.push({ x: CITY.x - 5, z: CITY.z - WALL_RADIUS - 2 }, { x: CITY.x + 5, z: CITY.z - WALL_RADIUS - 2 })
	const fires: At[] = [0.6, 2.2, 3.8, 5.4].map((angle) => ({
		x: ARENA.x + sin(angle) * (ARENA_FLAT - 2),
		z: ARENA.z + cos(angle) * (ARENA_FLAT - 2)
	}))
	for (const at of torches) place(map, 'dungeon-kit/torch.glb', at, { scale: 1.4 })
	for (const at of fires) place(map, 'village/bonfire.glb', at, { scale: 2 })
	const environment: MapEnvironment = {
		...map.environment,
		...DUSK,
		lights: [
			...torches.map((at, i) => ({
				id: i + 1,
				name: `torch ${i + 1}`,
				...at,
				height: 2,
				color: [1, 0.66, 0.36] as [number, number, number],
				intensity: 1.6,
				range: 9,
				flicker: 0.12,
				halo: 0.35,
				when: 'always' as const
			})),
			...fires.map((at, i) => ({
				id: 100 + i,
				name: `fire ${i + 1}`,
				...at,
				height: 1,
				color: [1, 0.55, 0.25] as [number, number, number],
				intensity: 2.4,
				range: 12,
				flicker: { amount: 0.3, speed: 1.4 },
				when: 'always' as const
			}))
		],
		fx: [
			...torches.map((at, i) => ({ id: i + 1, name: `torch ${i + 1}`, fx: 'torch', ...at, height: 1.85, scale: 0.9 })),
			...fires.map((at, i) => ({ id: 100 + i, name: `fire ${i + 1}`, fx: 'campfire', ...at, scale: 1.6 }))
		]
	}
	map.environment = environment
}

/** The forest and its stones: scenery everywhere off the glade, the road and the city, thinner up the hill */
function forest(map: GameMap): void {
	const open = (x: number, z: number) => away(ARENA, x, z) < BURNING_WOOD.to + 1 || onRoad(x, z, 2) || inCity(x, z, 3)
	const trees = [
		'forest/pine_1.glb',
		'forest/pine_2.glb',
		'forest/pine_3.glb',
		'trees/pine_3.glb',
		'trees/pine_5.glb',
		'forest/common_tree_1.glb',
		'forest/common_tree_3.glb',
		'trees/oak_2.glb'
	]
	const random = seeded(7)
	const woods = scatter(map, (x, z) => !open(x, z) && noise(x, z, 9, 5) > (away(CITY, x, z) < HILL.foot ? 0.55 : 0.3), 2.1, 21, 2600)
	for (const at of woods) place(map, trees[Math.floor(random() * trees.length)]!, at, { yaw: random() * Math.PI * 2, scale: 1.1 + random() * 0.6 })
	// stones: boulders at the glade's rim, rocks through the woods
	const rocks = ['forest/rock_medium_1.glb', 'forest/rock_medium_2.glb', 'forest/rock_medium_3.glb', 'rts/rocks.glb']
	for (const at of scatter(map, (x, z) => !open(x, z) && noise(x, z, 6, 13) > 0.72, 3, 22, 220))
		place(map, rocks[Math.floor(random() * rocks.length)]!, at, { yaw: random() * Math.PI * 2, scale: 1 + random() * 1.4 })
	for (let i = 0; i < 9; i++) {
		const angle = i * 0.73 + 0.3
		const at = { x: ARENA.x + sin(angle) * (ARENA_FLAT - 0.5), z: ARENA.z + cos(angle) * (ARENA_FLAT - 0.5) }
		if (!onRoad(at.x, at.z, 3) && Math.abs(at.x - ARENA.x) + (ARENA.z - at.z) > 6)
			place(map, rocks[i % rocks.length]!, at, { yaw: angle, scale: 1.8, blocks: true })
	}
	// mountains past the woods, round the north
	for (const [x, z, scale, yaw] of [
		[12, 132, 6, 0.4],
		[132, 134, 6.5, 2.2],
		[4, 90, 5, 1],
		[140, 86, 5.5, 3]
	] as const)
		place(map, 'rts/mountains.glb', { x, z }, { yaw, scale })
}

/** The glade's grass: meadow, tall grass at its rim, dry patches the fire runs through, flowers */
function grass(map: GameMap): void {
	const glade = blob(ARENA, ARENA_FLAT + 3, 2, 4)
	grow(map, STYLE.meadow, (x, z) => glade(x, z) || (away(ARENA, x, z) < BURNING_WOOD.to + 6 && noise(x, z, 7, 2) > 0.35))
	grow(map, STYLE.tallGrass, (x, z) => away(ARENA, x, z) > ARENA_FLAT - 5 && away(ARENA, x, z) < BURNING_WOOD.to && noise(x, z, 5, 6) > 0.5)
	grow(map, STYLE.dryGrass, (x, z) => glade(x, z) && noise(x, z, 6, 11) > 0.68)
	grow(map, STYLE.flowers, (x, z) => glade(x, z) && noise(x, z, 3, 8) > 0.78)
	mow(map, (x, z) => onRoad(x, z) || away(ARENA, x, z) < 3)
}

/** The arena's map: the file's comment */
export function paladinMap(): GameMap {
	const map = exampleField({ name: 'The Oathbound', size: SIZE, players: 2 })
	sculpt(map, height)
	paint(map, 'darkGrass', (x, z) => away(ARENA, x, z) > ARENA_FLAT + 4 && !inCity(x, z))
	paint(map, 'dirt', blob(ARENA, 5, 2, 3))
	paint(map, 'road', (x, z) => onRoad(x, z) || inCity(x, z, -2))
	paint(map, 'rock', (x, z) => !inCity(x, z, 1) && away(CITY, x, z) < HILL.foot && away(CITY, x, z) > HILL.flat && noise(x, z, 4, 17) > 0.62)
	grass(map)
	city(map)
	forest(map)
	lights(map)
	map.players.forEach((player, index) => (player.start = index === 0 ? PARTY_START : PALADIN_START))
	return map
}

/** The trees round the glade that burn (the nature examples' trees, put down as the fight starts): a ring of wood, gaps for the road and the way in */
export const burningWood = (map: GameMap): At[] =>
	scatter(
		map,
		(x, z) => {
			const out = away(ARENA, x, z)
			return out > BURNING_WOOD.from && out < BURNING_WOOD.to && !onRoad(x, z, 2) && !(z < ARENA.z && Math.abs(x - ARENA.x) < 4)
		},
		1.8,
		41,
		260
	)

/** Where the road meets the glade: what the camera starts looking past, to the city */
export const ROAD_FOOT = ROAD[0]!
