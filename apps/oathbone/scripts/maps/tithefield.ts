/**
 * The Tithefield (`design/red-centuries/plan.md`, 3) as it is played on: what `src/centuries/maps/tithefield.ts` lays out, made a place. Two lands that
 * meet at a river:
 *
 *	the sworn's      south-west: meadows in the sun, round green trees, flowers on the banks, a camp of carts and lanterns
 *	the forsworn's   north-east: the same land dead, violet and grey, bare trees, a king's house in ruins with cold lanterns
 *	the river        from corner to corner, clear and shallow, and a bowl at each side of the crossing: one full of a sea beast's ribs, one of a
 *	                 buried king's stones. That is where the Oathbones wake
 *
 * Who can walk where is the layout's alone. What one walks on is flat, light and nearly empty, so that whoever fights there is what is seen; what
 * nobody walks on rises from it in a slope and is deep in colour and planted. Nothing here blocks the way: what is solid stands on the banks (`stands`
 * finds it a place there), and what stands south of where people fight is low, or it would hide them. Places are written as the played part has them: 0
 * to 128 each way, z up the screen
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import type { GroundTile } from '../../src/centuries/ground'
import {
	DENS,
	LANES,
	MARGIN,
	PITS,
	RIVER as RIVER_LAID,
	RIVER_LEVEL,
	ROCKS,
	SIZE,
	tithefield,
	TRADER_PLACES,
	upright,
	walkedAt
} from '../../src/centuries/maps/tithefield'
import { weather } from '../../src/centuries/maps/weather'
import { GRASS as TALL, tiles } from '../../src/centuries/tiles'
import {
	alive,
	both,
	distanceToLine,
	doodad,
	type DoodadOptions,
	eachCell,
	eachVertex,
	ease,
	effect,
	type Field,
	finish,
	GRASS,
	grow,
	light,
	not,
	patches,
	type Plant,
	rough,
	STYLE
} from './lib'
import { roomOf } from './lib/keep'

type Rgb = [number, number, number]
const WHOLE = SIZE + MARGIN * 2
const at = (x: number, z: number): Vec2 => ({ x: x + MARGIN, z: z + MARGIN })

// ---- the layout, as fields

const layout = tithefield()
const cellAt = (x: number, z: number) => Math.min(WHOLE - 1, Math.max(0, Math.floor(z))) * WHOLE + Math.min(WHOLE - 1, Math.max(0, Math.floor(x)))
const openCell = (cell: number) => !layout.pathing![cell]
const isOpen = (x: number, z: number) => openCell(cellAt(x, z))
const walked: Field = (x, z) => (isOpen(x, z) ? 1 : 0)
const banks = not(walked)
const tall = (x: number, z: number) => layout.cells![TALL][cellAt(x, z)]
/** How far into a bank a place is, in cells, by the same outline the layout is cut with: less than 0 on walked ground. Kept at the corners of cells */
const depths = (() => {
	const row = WHOLE + 1
	const all = new Float32Array(row * row)
	for (let z = 0; z <= WHOLE; z++) for (let x = 0; x <= WHOLE; x++) all[z * row + x] = -walkedAt(x, z)
	return all
})()
const into = (x: number, z: number): number => {
	const [cx, cz] = [Math.min(Math.max(x, 0), WHOLE - 0.001), Math.min(Math.max(z, 0), WHOLE - 0.001)]
	const [x0, z0] = [Math.floor(cx), Math.floor(cz)]
	const [tx, tz, row] = [cx - x0, cz - z0, WHOLE + 1]
	const near = depths[z0 * row + x0] * (1 - tx) + depths[z0 * row + x0 + 1] * tx
	const next = depths[(z0 + 1) * row + x0] * (1 - tx) + depths[(z0 + 1) * row + x0 + 1] * tx
	return near * (1 - tz) + next * tz
}
// ---- what kind of rock a place is: the islands in the field, the two homes' walls, the land beyond the field

/** How far out of the field a place is, in cells, whatever the islands are: more than 0 is beyond its wall */
const EDGE = { round: 20, inset: 4.4 }
const beyond: Field = (x, z) => {
	const [cx, cz] = [x, z].map((each) => Math.max(Math.abs(each - WHOLE / 2) - (SIZE / 2 - EDGE.inset - EDGE.round), 0))
	return Math.hypot(cx, cz) - EDGE.round
}
const WALL = { x: 6, z: 6, radius: 42, wide: 1.5 }
const WALLS = [at(WALL.x, WALL.z), at(SIZE - WALL.x, SIZE - WALL.z)]
/** How far a place is from the middle of a home's round wall */
const fromWall: Field = (x, z) => Math.min(...WALLS.map((one) => Math.abs(Math.hypot(x - one.x, z - one.z) - WALL.radius)))
const inHome: Field = (x, z) => WALL.radius - Math.min(...WALLS.map((one) => Math.hypot(x - one.x, z - one.z)))
/** How high the land rises where nobody walks, by how far into it: an island is a low soft back for its rocks, and the land beyond goes up in hills */
function rise(x: number, z: number): number {
	const far = into(x, z)
	if (far < -0.4) return 0
	const out = beyond(x, z)
	if (out > 0.4) return 0.5 * ease(-0.3, 1.2, far) + 2.6 * ease(4, 12, out)
	return fromWall(x, z) < 2.2 ? 0.3 * ease(-0.3, 0.8, far) : 1.15 * ease(-0.4, 1.5, far)
}

/** How many cells up the screen it is to walked ground: what stands there hides so much */
const before = (() => {
	const up = new Float32Array(WHOLE * WHOLE)
	for (let x = 0; x < WHOLE; x++) {
		let count = 40
		for (let z = WHOLE - 1; z >= 0; z--) {
			count = openCell(z * WHOLE + x) ? 0 : count + 1
			up[z * WHOLE + x] = count
		}
	}
	return (x: number, z: number) => Math.min(up[cellAt(x, z)], up[cellAt(x - 1, z)], up[cellAt(x + 1, z)])
})()
/** How high a thing may stand at a place without hiding more than the first step of the ground behind it */
const mayStand = (x: number, z: number) => 1.7 + before(x, z) * 1.48 - rise(x, z)
/** How far outside the played part */
const outside = (x: number, z: number) => Math.max(MARGIN - x, MARGIN - z, x - MARGIN - SIZE, z - MARGIN - SIZE, 0)

const lanes = Object.fromEntries(Object.entries(LANES).map(([name, line]) => [name, line.map(upright)])) as Record<keyof typeof LANES, Vec2[]>
const fromLane =
	(name: keyof typeof LANES): Field =>
	(x, z) =>
		distanceToLine(lanes[name], { x, z })
const [salt, gallows, ash] = [fromLane('salt'), fromLane('gallows'), fromLane('ash')]
const roads: Field = (x, z) => Math.min(salt(x, z), gallows(x, z), ash(x, z))
const HOMES = { sworn: at(21, 21), forsworn: at(SIZE - 21, SIZE - 21) }
const fromHome = (x: number, z: number, side: keyof typeof HOMES) => Math.hypot(x - HOMES[side].x, z - HOMES[side].z)
const [UPPER, LOWER] = PITS.map(upright)
const fromPit = (x: number, z: number) => Math.min(Math.hypot(x - UPPER.x, z - UPPER.z), Math.hypot(x - LOWER.x, z - LOWER.z))
const RIVER = RIVER_LAID.map(upright)
const fromRiver: Field = (x, z) => distanceToLine(RIVER, { x, z })
/** Which land a place is in: less than 0 the sworn's, more the forsworn's, in cells from where they meet. It wanders a little */
const meets = rough(11, 14, 2)
const over: Field = (x, z) => (x + z - WHOLE) / Math.SQRT2 + (meets(x, z) - 0.5) * 5
const ours: Field = (x, z) => (over(x, z) < 0 ? 1 : 0)
const theirs = not(ours)
const camps = new Map(layout.camps.map(({ name, x, z }) => [name!, { x, z }]))

// ---- what stands

const MODELS = ['../../public/models', ...['trees', 'forest', 'wilds'].map((group) => `../../../../packages/assets/groups/${group}/models`)].map(
	(folder) => join(import.meta.dirname, folder)
)
/** How large a model is, across, deep and high, read from its file */
const sizes = new Map<string, number[]>()
function sizeOf(model: string): number[] {
	const known = sizes.get(model)
	if (known) return known
	const file = MODELS.map((folder) => join(folder, `${model}.glb`)).find((each) => existsSync(each))
	if (!file) throw new Error(`there is no model ${model}`)
	const bytes = readFileSync(file)
	const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as {
		accessors: { min?: number[]; max?: number[]; normalized?: boolean; componentType: number }[]
		meshes: { primitives: { attributes: { POSITION: number } }[] }[]
		nodes: { mesh?: number; scale?: number[] }[]
	}
	const size = [0, 0, 0]
	for (const { mesh, scale = [1, 1, 1] } of json.nodes) {
		if (mesh === undefined) continue
		for (const { attributes } of json.meshes[mesh].primitives) {
			const { min = [0, 0, 0], max = [0, 0, 0], normalized, componentType } = json.accessors[attributes.POSITION]
			const unit = !normalized ? 1 : { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[componentType]!
			for (const i of [0, 1, 2]) size[i] = Math.max(size[i], ((max[i] - min[i]) / unit) * scale[i])
		}
	}
	const out = [size[0], size[2], size[1]]
	sizes.set(model, out)
	return out
}

const missing: string[] = []
interface Stand extends DoodadOptions {
	/** How far it may be moved to where there is room for it: 5 cells when left out */
	within?: number
	/** Thin enough that it hides nobody, however high: a post, a banner */
	thin?: boolean
	/** It may hang over walked ground by so many cells: a rib over a pit */
	over?: number
}
const toRadians = Math.PI / 180

/**
 * A solid thing by hand: its model in `harrowfell/`, place in the played part, which way it looks in degrees (180 at the play camera). It is moved to the
 * nearest place where all of it stands on a bank, in nobody's way and with nobody hidden behind it. Gives back where that is
 */
function stands(map: GameMap, name: string, x: number, z: number, yaw = 180, options: Stand = {}): Vec2 | undefined {
	const { within = 5, thin, over: hangs = 0.3, ...rest } = options
	const model = name.includes('/') ? name : `harrowfell/${name}`
	const [wide, deep, high] = sizeOf(model).map((each) => each * (rest.scale ?? 1))
	const turn = yaw * toRadians
	const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
	const room = roomOf(map)
	const reach = Math.max(0.3, Math.min(wide, deep) * 0.42)
	const fits = (px: number, pz: number) => {
		for (let across = -1; across <= 1; across += 0.25)
			for (let along = -1; along <= 1; along += 0.25) {
				const [dx, dz] = [across * Math.max(0, wide / 2 - hangs), along * Math.max(0, deep / 2 - hangs)]
				const [cx, cz] = [px + dx * cos + dz * sin, pz - dx * sin + dz * cos]
				if (isOpen(cx, cz)) return false
				if (!thin && mayStand(cx, cz) < high * 0.8) return false
			}
		return room.fits(px, pz, reach)
	}
	const middle = at(x, z)
	for (let away = 0; away <= within; away += 0.5)
		for (let k = 0; k < Math.max(1, away * 8); k++) {
			const angle = (k / Math.max(1, away * 8)) * Math.PI * 2
			const spot = { x: middle.x + Math.cos(angle) * away, z: middle.z + Math.sin(angle) * away }
			if (!fits(spot.x, spot.z)) continue
			doodad(map, model, spot, { yaw: turn, ...rest })
			for (let share = -1; share <= 1; share += 0.5)
				room.take(spot.x + cos * share * Math.max(0, wide / 2 - reach), spot.z - sin * share * Math.max(0, wide / 2 - reach), reach)
			return spot
		}
	missing.push(`${name} at ${x}, ${z}`)
	return undefined
}
type Standing = [name: string, x: number, z: number, yaw?: number, options?: Stand]
const all = (map: GameMap, ...things: Standing[]) => things.map((thing) => stands(map, ...thing))

const WARM = { height: 2.6, color: [1, 0.7, 0.36] as Rgb, range: 11, intensity: 2.2, flicker: 0.1, when: 'night' as const }

export default function dressedTithefield(): GameMap {
	const map = tithefield()
	map.description = 'Three roads, a river, and two lands that will not have each other'
	map.environment = structuredClone(weather)

	shape(map)
	paintLand(map)

	pits(map)
	walls(map)
	islands(map)
	lairs(map)
	bridges(map)
	roadsides(map)
	beyondWalls(map)

	plant(map)
	life(map)

	return settle(map)
}

// ---- the land's shape

/**
 * How deep the river is at a place, less than 0 where it is dry: wide, from corner to corner and on out of the field, with a ford where a road crosses
 * it. The bowls are full of it, and hardly over one's feet
 */
const winds = rough(81, 10, 2)
/** The lesser of two, rounded where they meet: the water has no corner */
const least = (a: number, b: number) => Math.min(a, b) - Math.max(3 - Math.abs(a - b), 0) ** 2 / 12
const most = (a: number, b: number) => -least(-a, -b)
const wet: Field = (x, z) => {
	const along = (x - z) / Math.SQRT2
	const aside = (x + z - WHOLE) / Math.SQRT2 + Math.sin(along * 0.17) * 1.5 + Math.sin(along * 0.41 + 1) * 0.5
	const wide = 5.1 + (winds(x, z) - 0.5) * 4.6 + 5 * ease(0, 12, beyond(x, z))
	const shore = most(wide - Math.abs(aside), 8.4 - fromPit(x, z))
	// (a road goes through it by a ford, where it hardly covers one's feet)
	const ford = ease(3.5, 8, Math.min(roads(x, z), fromPit(x, z) < 9 ? 9 : 99)) * 0.76 + 0.24
	return shore < 0 ? Math.max(shore, -2) * 0.16 : ease(0, 2.8, shore) * (0.42 - 0.16 * ease(9, 7, fromPit(x, z))) * ford
}
/** The two plank bridges, between the long lanes and the bowls: what their boards lie on stands out of the water, and is walked like all the rest */
const BRIDGES = [at(31.5, 113), at(SIZE - 31.5, SIZE - 113)]
/** How far along its bridge a place is, and how far aside of it: a bridge goes straight over, from one land to the other */
const onBridge = (x: number, z: number) => {
	const { x: bx, z: bz } = BRIDGES.find((one) => Math.hypot(one.x - x, one.z - z) < 10) ?? { x: -99, z: -99 }
	return { along: (x - bx + z - bz) / Math.SQRT2, aside: Math.abs(x - bx - z + bz) / Math.SQRT2 }
}
/** Where the water comes down beyond the west wall: the middle of each lip. It falls toward whoever plays, from a cliff of its own */
const FALLS = [
	{ ...at(-9, 63), width: 3.6, drop: 5 },
	{ ...at(-9.5, 103), width: 4, drop: 5.5 }
]
const FALLING = 2.5
/** How far before the lip of its nearest fall a place is, and how far aside of it */
function fromFall(x: number, z: number): { ahead: number; aside: number; drop: number } {
	const fall = FALLS.reduce((near, each) => (Math.hypot(each.x - x, each.z - z) < Math.hypot(near.x - x, near.z - z) ? each : near))
	const [dx, dz] = [x - fall.x, z - fall.z]
	return { ahead: dx * Math.sin(FALLING) + dz * Math.cos(FALLING), aside: Math.abs(dx * Math.cos(FALLING) - dz * Math.sin(FALLING)), drop: fall.drop }
}
const byFall = (x: number, z: number) => x < MARGIN && fromFall(x, z).aside < 6 && Math.abs(fromFall(x, z).ahead) < 6
function shape(map: GameMap): void {
	const swells = rough(7, 19, 2)
	const lumps = rough(23, 6, 2)
	const hills = rough(19, 26, 3)
	eachVertex(map, (index, x, z) => {
		const out = beyond(x, z)
		// (low in the south, where the camera stands over them)
		const grows = 0.3 + 0.7 * ease(MARGIN - 10, MARGIN + 50, z)
		const swell = (swells(x, z) - 0.5) * 0.5
		// (beyond the field it is wider, and its line goes on)
		const aside = Math.abs(x + z - WHOLE) / Math.SQRT2
		const near = Math.max(ease(14, 11.5, aside) * ease(1, 4, out), ease(9.5, 7, aside), ease(11, 9.2, fromPit(x, z)))
		let height = swell + (RIVER_LEVEL - wet(x, z) - swell) * near
		// (out of the field the river runs on between its hills)
		const gorge = ease(12, 20, aside)
		const beyondIt = out > -2 ? gorge : 1
		height += rise(x, z) * beyondIt + ((lumps(x, z) - 0.35) * 1.3 * ease(4, 9, out) + hills(x, z) * 11 * ease(8, 34, out) * grows) * beyondIt
		const { along, aside: off } = onBridge(x, z)
		if (Math.abs(along) < 9) height += (-0.16 - height) * ease(1.7, 0.9, off) * ease(8, 6.2, Math.abs(along))
		if (x < MARGIN && out > 2) {
			const { ahead, aside, drop } = fromFall(x, z)
			const there = ease(7, 4, aside) * ease(9, 5, Math.abs(ahead)) * ease(2, 4, out)
			height += (1.4 + drop * ease(0.5, -0.7, ahead) - height) * there
		}
		map.ground[index] = height
	})
}

// ---- what it is painted with

const tileOf = (id: GroundTile) => 1 + tiles.findIndex((tile) => tile.id === id)
const SLOW = new Set(tiles.flatMap((tile, i) => ('speed' in tile ? [i + 1] : [])))

/**
 * How far a place is from the nearest path: each camp and trader has one to its two nearest and to the nearest road, the way somebody would walk it who keeps
 * clear of the rocks, and where one is worn already the next one joins it. Laid on the sworn's half; the other has the same ones turned
 */
const fromPath = (() => {
	const reach = 4
	const rock = new Float32Array(WHOLE * WHOLE).fill(reach)
	eachCell(layout, (cell, x, z) => {
		if (!openCell(cell)) return void (rock[cell] = 0)
		for (let dz = -reach; dz <= reach; dz++)
			for (let dx = -reach; dx <= reach; dx++) if (!isOpen(x + dx, z + dz)) rock[cell] = Math.min(rock[cell], Math.hypot(dx, dz))
	})
	const worn = new Uint8Array(WHOLE * WHOLE)
	const ways: Vec2[][] = []
	const lay = (from: Vec2, done: (x: number, z: number) => boolean) => {
		const cost = new Float32Array(WHOLE * WHOLE).fill(Infinity)
		const back = new Int32Array(WHOLE * WHOLE).fill(-1)
		const open: number[][] = [[cellAt(from.x, from.z)]]
		cost[open[0][0]] = 0
		for (let step = 0; step < open.length; step++)
			for (const cell of open[step] ?? []) {
				if (Math.floor(cost[cell] * 4) < step) continue
				const [x, z] = [cell % WHOLE, Math.floor(cell / WHOLE)]
				if (done(x + 0.5, z + 0.5)) {
					const way: Vec2[] = []
					for (let at = cell; at >= 0; at = back[at]) {
						way.push({ x: (at % WHOLE) + 0.5, z: Math.floor(at / WHOLE) + 0.5 })
						worn[at] = 1
					}
					// (the steps of the cells worn round)
					return void ways.push(
						way.map((_, i) => {
							const near = way.slice(Math.max(i - 4, 0), i + 5)
							return { x: near.reduce((sum, one) => sum + one.x, 0) / near.length, z: near.reduce((sum, one) => sum + one.z, 0) / near.length }
						})
					)
				}
				for (let dz = -1; dz <= 1; dz++)
					for (let dx = -1; dx <= 1; dx++) {
						const next = cell + dz * WHOLE + dx
						if (next === cell || !openCell(next)) continue
						const pace = worn[next] ? 0.42 : 1 + (reach - rock[next]) ** 2 * 0.5 + (wet(x, z) > 0 ? 6 : 0)
						const sum = cost[cell] + Math.hypot(dx, dz) * pace
						if (sum >= cost[next] - 0.01) continue
						cost[next] = sum
						back[next] = cell
						;(open[Math.floor(sum * 4)] ??= []).push(next)
					}
			}
	}
	const ends = BRIDGES.map((one) => ({ x: one.x - 4.5, z: one.z - 4.5 }))
	const places = [...camps.values(), ...TRADER_PLACES, ...ends].filter(({ x, z }) => over(x, z) < -6 && wet(x, z) < 0)
	for (const place of places) lay(place, (x, z) => roads(x, z) < 2.5)
	for (const place of places) lay(place, (x, z) => Math.min(salt(x, z), ash(x, z)) < 2.5)
	for (const place of places) {
		const near = places
			.filter((one) => one !== place)
			.sort((a, b) => Math.hypot(a.x - place.x, a.z - place.z) - Math.hypot(b.x - place.x, b.z - place.z))
		for (const other of near.slice(0, 2)) lay(place, (x, z) => Math.hypot(x - other.x, z - other.z) < 1)
	}
	const all = ways.flat()
	const out = new Float32Array(WHOLE * WHOLE).fill(9)
	eachCell(layout, (cell, x, z) => {
		const [px, pz] = over(x, z) < 0 ? [x, z] : [WHOLE - x, WHOLE - z]
		for (const one of all) out[cell] = Math.min(out[cell], Math.hypot(one.x - px, one.z - pz))
	})
	return (x: number, z: number) => out[cellAt(x, z)]
})()

function paintLand(map: GameMap): void {
	const frays = rough(33, 4, 2)
	const spots = rough(61, 9, 2)
	const flags = rough(67, 2.2, 2)
	eachCell(map, (cell, x, z) => {
		// (the two lands run into each other, in tongues)
		const mine = over(x, z) + (spots(x, z) - 0.5) * 14 + (frays(x, z) - 0.5) * 5 < 0
		const paint = (sworn: GroundTile, forsworn: GroundTile) => (map.tiles[cell] = tileOf(mine ? sworn : forsworn))
		const fray = (frays(x, z) - 0.5) * 2.4
		const pit = fromPit(x, z)
		const out = beyond(x, z)
		// (where the jungle slows, its own floor goes on under the water's edge)
		if (wet(x, z) > 0.06 && openCell(cell) && SLOW.has(layout.tiles[cell])) return paint('rc.trail', 'rc.ashtrail')
		if (wet(x, z) > 0.06 && (openCell(cell) || out > -2))
			return void (map.tiles[cell] = tileOf(pit < 7.4 + fray * 0.4 ? (x < WHOLE / 2 ? 'rc.wreckbed' : 'rc.kingbed') : 'rc.water'))
		if (!openCell(cell)) {
			if (out > 0.4 && byFall(x, z))
				return void (map.tiles[cell] = tileOf(fromFall(x, z).ahead > 0.6 && fromFall(x, z).aside < 3.4 ? 'rc.water' : 'rc.rim'))
			if (out > 0.4) return mine || spots(x, z) < 0.66 || out < 3 ? paint('rc.bank', 'rc.husk') : paint('rc.bank', 'rc.lava')
			if (fromWall(x, z) < 2.2) return paint('rc.yard', 'rc.coldyard')
			return pit < 14 ? void (map.tiles[cell] = tileOf('rc.rim')) : paint('rc.bank', spots(x, z) > 0.58 ? 'rc.lava' : 'rc.husk')
		}
		const road = roads(x, z)
		// (the jungle alone slows, and the layout says where it is)
		if (SLOW.has(layout.tiles[cell])) {
			const camp = Math.min(...[...camps.values(), ...TRADER_PLACES].map((one) => Math.hypot(x - one.x, z - one.z)))
			if (fromPath(x, z) + fray * 0.5 < 1.25 || camp + fray < 3.6) return paint('rc.trail', 'rc.ashtrail')
			return paint('rc.glade', 'rc.blight')
		}
		if (wet(x, z) > -0.16 + fray * 0.04) return void (map.tiles[cell] = tileOf(spots(x, z) > 0.6 ? 'rc.stones' : 'rc.bed'))
		const home = inHome(x, z)
		if (home > -1.6) {
			// (its stones are laid by `look/paving.ts`) grass has come up where nobody goes
			if (home > 3 && road > 4 && fromHome(x, z, mine ? 'sworn' : 'forsworn') > 9 && spots(x, z) + flags(x, z) * 0.4 > 1.02)
				return paint('rc.meadow', 'rc.dust')
			return paint('rc.flags', 'rc.coldflags')
		}
		// a lane is grass, worn down its middle, with what is left of its paving
		if (road + fray * 0.7 < 2.6) return flags(x, z) + road * 0.05 < 0.43 ? paint('rc.track', 'rc.ashtrack') : paint('rc.road', 'rc.ashroad')
		if (fromPath(x, z) + fray * 0.5 < 1.5 && road > 2) return paint('rc.road', 'rc.ashroad')
		return paint('rc.meadow', 'rc.dust')
	})
}

// ---- places

/** The models of the two lands: what stands in for one until it is there (`public/models/centuries`), so large as it is */
const has = (name: string) => MODELS.some((folder) => existsSync(join(folder, `${name}.glb`)))
interface Piece {
	model: string
	scale: number
	tint?: Rgb
}
const piece = (name: string, ...others: Piece[]): Piece[] => {
	const own = [1, 2, 3].map((n) => `centuries/${name}_${n}`).filter(has)
	if (own.length) return own.map((model) => ({ model, scale: 1 }))
	return has(`centuries/${name}`) ? [{ model: `centuries/${name}`, scale: 1 }] : others
}
const boulders = (tint: Rgb, scale = 2): Piece[] => [1, 2, 3].map((n) => ({ model: `forest/rock_medium_${n}`, scale, tint }))
const OF = {
	sworn: {
		rock: piece('green_rock', ...boulders([1.05, 1.14, 0.96])),
		end: piece('green_rock_end', ...boulders([1.05, 1.14, 0.96], 1.6)),
		wall: piece('green_wall', { model: 'harrowfell/ruin_wall', scale: 0.84, tint: [0.8, 0.84, 0.76] }),
		pillar: piece('green_pillar', { model: 'harrowfell/ruin_column_broken', scale: 0.8, tint: [0.84, 0.88, 0.8] }),
		crystal: piece('blue_crystals', { model: 'harrowfell/glow_plant_1', scale: 1, tint: [0.5, 0.8, 1.3] }),
		lantern: piece('lantern_stone', { model: 'harrowfell/lamp_post', scale: 0.8 })
	},
	forsworn: {
		rock: piece('black_rock', ...boulders([0.95, 0.9, 1.05])),
		end: piece('black_rock_end', ...boulders([0.95, 0.9, 1.05], 1.6)),
		wall: piece('black_wall', { model: 'harrowfell/ruin_wall', scale: 0.84, tint: [0.44, 0.42, 0.48] }),
		pillar: piece('black_pillar', { model: 'harrowfell/ruin_column_broken', scale: 0.8, tint: [0.44, 0.42, 0.48] }),
		crystal: piece('red_crystals', { model: 'harrowfell/glow_plant_1', scale: 1, tint: [1.3, 0.3, 0.5] }),
		lantern: piece('ember_stone', { model: 'harrowfell/brazier', scale: 0.8 })
	}
}
const RED = { height: 1.8, color: [1, 0.36, 0.16] as Rgb, range: 8, intensity: 1.5, flicker: 0.12, when: 'always' as const }

const dice = (() => {
	let state = 20270102
	return () => (state = Math.imul(state ^ (state >>> 15), 1 | state) + 0x6d2b79f5) >>> 0 && ((state >>> 0) % 10007) / 10007
})()
const among = <T>(list: readonly T[]): T => list[Math.floor(dice() * list.length) % list.length]
/** A piece put down just so, its length along `yaw` */
function put(map: GameMap, { model, scale, tint }: Piece, spot: Vec2, yaw: number, by = 1, options: DoodadOptions = {}): void {
	doodad(map, model, spot, { yaw, ...(tint && { tint }), ...options, scale: scale * by })
}
/** Places along a line, so far apart, each with the way the line runs there */
function steps(line: readonly Vec2[], every: number): (Vec2 & { way: number })[] {
	const out: (Vec2 & { way: number })[] = []
	let left = 0
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1], line[i]]
		const length = Math.hypot(b.x - a.x, b.z - a.z)
		const way = Math.atan2(-(b.z - a.z), b.x - a.x)
		for (; left <= length; left += every) out.push({ x: a.x + ((b.x - a.x) * left) / length, z: a.z + ((b.z - a.z) * left) / length, way })
		left -= length
	}
	return out
}

/** The two bowls, ringed by tall stones: who wakes there is not seen until the dawn, but nobody takes them for a pond */
function pits(map: GameMap): void {
	const ringed = ROCKS.slice(-2)
	const stone = piece('pit_stone', ...[1, 2, 3, 4].map((n) => ({ model: `harrowfell/ring_stone_${n}`, scale: 0.5, tint: [0.78, 0.8, 0.78] as Rgb })))
	for (const [i, { line }] of ringed.entries()) {
		const middle = PITS.map(upright)[i]
		const places = steps(line.map(upright), 2.35)
		for (const [n, spot] of places.entries()) {
			const south = spot.z < middle.z - 4
			const toward = Math.atan2(middle.x - spot.x, middle.z - spot.z)
			put(map, among(stone), spot, toward, (south ? 0.62 : 0.95) + dice() * 0.12 - (n === 0 || n === places.length - 1 ? 0.15 : 0))
		}
	}
	light(map, UPPER, { height: 2.4, color: [0.3, 1, 0.86], range: 11, intensity: 0.3, when: 'always' })
	light(map, LOWER, { height: 2.4, color: [0.74, 0.42, 1], range: 11, intensity: 0.4, when: 'always' })
}

/** The low wall round the whole field and round each home: pieces end to end, a pillar where they meet, and a light on every few */
function walls(map: GameMap): void {
	const run = (line: Vec2[], there: (spot: Vec2) => boolean, lit: number) => {
		const places = steps(line, 4)
		for (const [i, spot] of places.entries()) {
			const middle = { x: spot.x + Math.cos(spot.way) * 2, z: spot.z - Math.sin(spot.way) * 2 }
			const side = OF[over(spot.x, spot.z) < 0 ? 'sworn' : 'forsworn']
			const [here, next] = [there(spot), there({ x: spot.x + Math.cos(spot.way) * 4, z: spot.z - Math.sin(spot.way) * 4 })]
			if (here && next) put(map, among(side.wall), middle, spot.way)
			if (!here) continue
			put(map, among(side.pillar), spot, spot.way)
			if (i % lit === 0) light(map, spot, over(spot.x, spot.z) < 0 ? { ...WARM, height: 2.4, range: 8, intensity: 1.5 } : { ...RED, when: 'night' })
		}
	}
	const round: Vec2[] = []
	const [half, radius] = [SIZE / 2 - EDGE.inset - EDGE.round, EDGE.round + 1.3]
	for (const [cx, cz, from] of [
		[-half, half, 270],
		[half, half, 0],
		[half, -half, 90],
		[-half, -half, 180]
	] as const)
		for (let turn = 0; turn <= 90; turn += 7.5) {
			const angle = (from + turn) * toRadians
			round.push({ x: WHOLE / 2 + cx + Math.sin(angle) * radius, z: WHOLE / 2 + cz + Math.cos(angle) * radius })
		}
	run([...round, round[0]], (spot) => wet(spot.x, spot.z) < -0.25, 5)
	for (const middle of WALLS) {
		const line: Vec2[] = []
		for (let turn = 0; turn <= 360; turn += 2)
			line.push({ x: middle.x + Math.sin(turn * toRadians) * WALL.radius, z: middle.z + Math.cos(turn * toRadians) * WALL.radius })
		run(line, (spot) => beyond(spot.x, spot.z) < 0 && into(spot.x, spot.z) > 0.5, 2)
	}
}

/** Which way a piece on a line looks: to the camera, where the line lets it, or else into the ring, as its front is its better side */
function facing(way: number, spot: Vec2, middle: Vec2): number {
	if (Math.abs(Math.cos(way)) > 0.35) return Math.cos(way) < 0 ? way : way + Math.PI
	return Math.sin(way) * (middle.x - spot.x) > 0 ? way : way + Math.PI
}

/** The islands: rock set along their curves, what grows over it, and a light at their ends. What is left between is planted (`plant`) */
function islands(map: GameMap): void {
	const room = roomOf(map)
	for (const [n, { line, wide }] of ROCKS.slice(0, -2).entries()) {
		const places = steps(line.map(upright), 3)
		const middle = { x: places.reduce((sum, { x }) => sum + x, 0) / places.length, z: places.reduce((sum, { z }) => sum + z, 0) / places.length }
		for (const [i, spot] of places.entries()) {
			const mine = over(spot.x, spot.z) < 0
			const side = OF[mine ? 'sworn' : 'forsworn']
			const end = i === 0 || i === places.length - 1
			// (toward the middle of the ring, so that what grows has its outer side)
			const away = Math.hypot(middle.x - spot.x, middle.z - spot.z) || 1
			const inward = { x: ((middle.x - spot.x) / away) * 0.35, z: ((middle.z - spot.z) / away) * 0.35 }
			const by = (wide / 1.7) * (0.74 + dice() * 0.2) * (end ? 0.85 : 1)
			put(
				map,
				among(end ? side.end : side.rock),
				{ x: spot.x + inward.x, z: spot.z + inward.z },
				facing(spot.way, spot, middle) + (dice() - 0.5) * 0.3,
				by,
				{ y: -0.25 }
			)
			room.take(spot.x + inward.x, spot.z + inward.z, 0.95)
			// what grows on it, out of its joints and over its back: a wooded rock, and no ring of stones
			const next = places[i + 1]
			if (next) {
				const joint = { x: (spot.x + next.x) / 2, z: (spot.z + next.z) / 2 + 0.3 }
				const tree = among(mine ? PINES : BARE)
				for (const aside of mine ? [-0.6, 0.55] : [0])
					if (dice() < (mine ? 0.8 : 0.55))
						put(
							map,
							{ model: tree.model, scale: 1, tint: tree.tint as Rgb },
							{ x: joint.x + Math.sin(spot.way) * aside, z: joint.z + Math.cos(spot.way) * aside },
							dice() * 6.28,
							(mine ? 0.42 : 0.5) + dice() * 0.22,
							{ y: 0.3 }
						)
			}
			for (let k = 0; k < (mine ? 5 : 3); k++) {
				const bush = mine ? `wilds/bush_${1 + Math.floor(dice() * 3)}` : `harrowfell/thorn_bush_${1 + Math.floor(dice() * 2)}`
				const aside = (k % 2 ? 1 : -1) * (0.5 + dice() * 1.1)
				const along = (dice() - 0.5) * 2.4
				const there = {
					x: spot.x + Math.cos(spot.way) * along + Math.sin(spot.way) * aside,
					z: spot.z - Math.sin(spot.way) * along + Math.cos(spot.way) * aside
				}
				if (into(there.x, there.z) > 0.05)
					put(
						map,
						{ model: bush, scale: 1, tint: mine ? [0.6, 0.8, 0.5] : [0.9, 0.7, 0.9] },
						there,
						dice() * 6.28,
						(mine ? 0.9 : 0.6) + dice() * 0.4,
						{ y: 0.5 * ease(1.5, 0.6, Math.abs(aside)) }
					)
			}
			if (!end || (places.length > 4 && i > 0 && n % 2)) continue
			const post = stands(map, among(side.lantern).model, spot.x - MARGIN, spot.z - MARGIN, 180, {
				thin: true,
				within: 2.5,
				over: 0.5,
				scale: among(side.lantern).scale,
				tint: side.lantern[0].tint
			})
			if (post && n % 2 === 0) light(map, post, mine ? { ...WARM, range: 8, intensity: 1.6 } : { ...RED, when: 'night' })
		}
	}
}

/** What is seen over the field's wall: great rocks in a wood on the one side, black spikes and fires on the other */
function beyondWalls(map: GameMap): void {
	const room = roomOf(map)
	for (let i = 0; i < 420; i++) {
		const spot = { x: dice() * WHOLE, z: dice() * WHOLE }
		const out = beyond(spot.x, spot.z)
		if (out < 6 || out > 27 || byFall(spot.x, spot.z) || wet(spot.x, spot.z) > -0.3) continue
		const mine = over(spot.x, spot.z) < 0
		const south = spot.z < MARGIN
		const size = (1.3 + dice() * 1.4) * (south ? 0.6 : 1) * ease(3, 12, out)
		if (size < 0.5 || !room.fits(spot.x, spot.z, size * 2.1)) continue
		room.take(spot.x, spot.z, size * 1.9)
		put(map, among(OF[mine ? 'sworn' : 'forsworn'].rock), spot, dice() * 6.28, size * (mine ? 1.5 : 1.35), {
			y: -0.6,
			...(!mine && { tint: [0.5, 0.46, 0.56] })
		})
	}
	// water falls from the good side's cliffs, toward whoever plays
	map.environment!.waterfalls = FALLS.map((fall, id) => ({ id: id + 1, facing: FALLING, ...fall }))
	for (const { x, z, width } of FALLS)
		for (const [aside, ahead, by, y] of [
			[width / 2 + 1.7, 0.1, 1.15, 1],
			[-width / 2 - 1.7, 0.1, 1.2, 1],
			[width / 2 + 3, 1.6, 0.9, 1],
			[-width / 2 - 3.2, 1.8, 0.9, 1],
			[1.6, 3.6, 0.4, 1.2],
			[-1.9, 3.1, 0.45, 1.2]
		])
			put(
				map,
				among(OF.sworn.rock),
				{ x: x + aside * Math.cos(FALLING) + ahead * Math.sin(FALLING), z: z - aside * Math.sin(FALLING) + ahead * Math.cos(FALLING) },
				FALLING,
				by * 1.5,
				{ y }
			)
	// what grows out of the ground there, large, in each land's colour
	for (const [x, z, by] of [
		[-6, 30, 2.6],
		[-7, 84, 2.2],
		[-6, 118, 2.8],
		[40, -6, 1.6],
		[100, -6, 1.6],
		[151, 104, 2.6],
		[150, 76, 2.2],
		[151, 134, 3],
		[134, 152, 3],
		[104, 151, 2.6],
		[66, 151, 2.4],
		[150, 48, 2]
	])
		put(map, among(OF[over(at(x, z).x, at(x, z).z) < 0 ? 'sworn' : 'forsworn'].crystal), at(x, z), dice() * 6.28, by)
	const spikes = piece('thorn_spikes', { model: 'harrowfell/spikes', scale: 1 })
	for (let i = 0; i < 90; i++) {
		const spot = { x: dice() * WHOLE, z: dice() * WHOLE }
		const out = beyond(spot.x, spot.z)
		if (out < 2.6 || out > 15 || over(spot.x, spot.z) < 4 || wet(spot.x, spot.z) > -0.3 || !room.fits(spot.x, spot.z, 1.2)) continue
		room.take(spot.x, spot.z, 1.2)
		put(map, among(spikes), spot, dice() * 6.28, 0.9 + ease(3, 12, out) * 1.6)
	}
	for (const [x, z] of [
		[150, 118],
		[118, 150],
		[149, 141],
		[139, 151],
		[96, 149],
		[150, 92]
	])
		light(map, at(x, z), { ...RED, range: 13, intensity: 2.2, height: 1.5 })
}

/** Boards over the river, two lengths to a bridge */
function bridges(map: GameMap): void {
	const [boards] = piece('plank_bridge', { model: 'harrowfell/plank_bridge', scale: 1 })
	if (!has(boards.model)) return
	for (const { x, z } of BRIDGES)
		for (const end of [-1, 1]) put(map, boards, { x: x + (end * 2.98) / Math.SQRT2, z: z + (end * 2.98) / Math.SQRT2 }, -Math.PI / 4, 1, { y: -0.05 })
}

/** The camps: what shines in them, in the colour of their land. The two whose strength one can take have a ring of it on the ground */
function lairs(map: GameMap): void {
	for (const place of [...camps.entries()].filter(([name]) => !name.startsWith('river')).map(([, at]) => at)) {
		const mine = over(place.x, place.z) < 0
		for (const turn of [dice() * 360, dice() * 360, dice() * 360]) {
			const spot = { x: place.x + Math.sin(turn * toRadians) * 5.4, z: place.z + Math.cos(turn * toRadians) * 5.4 }
			if (into(spot.x, spot.z) < 0.2) continue
			put(map, among(OF[mine ? 'sworn' : 'forsworn'].crystal), spot, dice() * 6.28, 0.8 + dice() * 0.3)
		}
	}
	for (const side of ['sworn', 'forsworn']) {
		light(map, camps.get(`${side}.lampHermit`)!, { height: 1.8, color: [0.22, 0.56, 1], range: 7, intensity: 0.8, flicker: 0.08, when: 'always' })
		light(map, camps.get(`${side}.gateEater`)!, { height: 1.8, color: [1, 0.24, 0.12], range: 7, intensity: 0.8, flicker: 0.14, when: 'always' })
	}
	for (const place of TRADER_PLACES) light(map, place, { ...WARM, range: 9, intensity: 1.2, when: 'always' })
}

/** What lies and stands about the field's edge, seen from the lanes */
function roadsides(map: GameMap): void {
	all(
		map,
		['storm_tent_1', -5, 30, 110],
		['cart_baggage', -5, 56, 100],
		['hay_2', -6, 70, 40],
		['farmhouse_3', -12, 84, 70],
		['farmhouse_1', 62, -14, 180],
		['hay_2', 50, -5, 60],
		['storm_tent_2', 34, -6, 10],
		['ruin_arch', 84, 151, 180],
		['buried_king', 153, 153, 225],
		['gallow_hall_ruin', 122, 158, 180],
		['gallow_tower_2_ruin', 158, 124, 220],
		['gallow_chapel_ruin', 70, 158, 180]
	)
}

// ---- what grows

const kinds = (model: string, numbers: number[], plant: Omit<Plant, 'model'>): Plant[] => numbers.map((n) => ({ model: `${model}_${n}`, ...plant }))
const sized = (plants: Plant[], [least, most]: readonly [number, number]): Plant[] =>
	plants.map((plant) => ({ ...plant, scale: [least * (plant.scale?.[0] ?? 1), most * (plant.scale?.[1] ?? 1)] }))
/** The forsworn's: bare, grey as bone, and one in four an old one with nothing left but its limbs */
const BARE: Plant[] = [
	...kinds('moth/bare_tree', [1, 2, 3, 4], { room: 1, tint: [0.58, 0.66, 0.78], weight: 1, steepest: 2, scale: [1.1, 1.1] }),
	...kinds('harrowfell/tree_old_dead', [1, 2], { room: 1.5, tint: [0.74, 0.76, 0.88], weight: 0.7, steepest: 2, scale: [0.62, 0.62] })
]

const PINES: Plant[] = (
	[
		[[0.62, 0.8, 0.62], 1],
		[[0.5, 0.7, 0.6], 1]
	] as [Rgb, number][]
).flatMap(([tint, weight]) => kinds('wilds/fir', [1, 2, 3, 4], { room: 0.85, tint, weight, steepest: 3, sunk: 0.3 }))

function plant(map: GameMap): void {
	const thick = patches(91, 8, 0.72, 0.3)
	const island: Field = (x, z) => (beyond(x, z) < 0.4 && fromWall(x, z) > 2.2 && fromPit(x, z) > 13.4 && into(x, z) > 0.25 ? 1 : 0)
	const around: Field = (x, z) => (beyond(x, z) > 2.6 && beyond(x, z) < 30 && wet(x, z) < -0.25 && !byFall(x, z) ? 1 : 0)
	// on the islands: small firs and bushes in what their rocks leave free
	grow(map, both(island, ours), sized(PINES, [0.4, 0.58]), { density: 0.5, clumps: 0.1, size: 5, seed: 20 })
	grow(map, both(island, theirs), sized(BARE, [0.42, 0.6]), { density: 0.5, clumps: 0.1, size: 5, seed: 21 })
	// round the field: a wood that is higher the farther it is, but for the south, where the camera stands
	for (const [i, [from, scale, density]] of (
		[
			[9, [1, 1.5], 0.26],
			[5, [0.75, 1.05], 0.3],
			[2.6, [0.5, 0.7], 0.2]
		] as const
	).entries()) {
		const there = both(around, thick, (x, z) => (beyond(x, z) > from && (z > MARGIN + 10 || i > 0) ? 1 : 0))
		grow(map, both(ours, there), sized(PINES, scale), {
			density,
			clumps: 0.15,
			size: 7,
			seed: 24 + i
		})
		grow(map, both(theirs, there), sized(BARE, scale), { density: density * 0.6, clumps: 0.3, size: 7, seed: 30 + i })
	}

	// the feet of the rocks: bushes and thorns in groups, never so high that they hide who walks behind
	const rim: Field = both(banks, (x, z) => ease(0, 0.3, into(x, z)) * (beyond(x, z) < 4 && fromWall(x, z) > 2.2 ? 1 : 0))
	const bushes: Plant[] = [
		...kinds('wilds/bush', [1, 2, 3], { scale: [0.7, 1.2], room: 0.4, tint: [0.56, 0.7, 0.5], weight: 2, steepest: 3 }),
		...kinds('wilds/fern', [1, 2], { scale: [0.9, 1.4], room: 0.3, tint: [0.7, 0.9, 0.6], weight: 1.5, steepest: 3 }),
		{ model: 'wilds/bush_flowers', scale: [0.7, 1.1], room: 0.4, tint: [0.7, 0.72, 0.7], weight: 0.6, steepest: 3 }
	]
	const thorns: Plant[] = [
		...kinds('harrowfell/thorn_bush', [1, 2], { scale: [0.45, 0.75], room: 0.5, tint: [0.7, 0.6, 0.72], weight: 1.4, steepest: 3 }),
		...kinds('moth/bush', [1, 2, 3], { scale: [0.6, 1], room: 0.4, tint: [1, 0.72, 0.9], weight: 0.8, steepest: 3 })
	]
	grow(map, both(rim, ours), bushes, { density: 0.4, clumps: 0.5, size: 5, seed: 52 })
	grow(map, both(rim, theirs), thorns, { density: 0.26, clumps: 0.5, size: 5, seed: 53 })
	// reeds at the water's edge
	const edge: Field = (x, z) =>
		wet(x, z) > -0.1 && wet(x, z) < 0.12 && !tall(x, z) && roads(x, z) > 6 && fromPit(x, z) > 9.5 && beyond(x, z) < 6 ? 1 : 0
	grow(map, both(edge, patches(97, 5, 0.45)), kinds('wilds/reeds', [1, 2], { scale: [0.55, 0.85], room: 0.3, tint: [0.7, 0.85, 0.6] }), {
		density: 0.3,
		clumps: 0.4,
		size: 4,
		seed: 57
	})

	// stones where the water washes, flat to the eye from above
	const shore: Field = both(
		walked,
		not(tall),
		(x, z) => (wet(x, z) > 0 ? 0 : 1),
		(x, z) => (fromRiver(x, z) < 8 && roads(x, z) > 5 && fromPit(x, z) > 9 ? 1 : 0)
	)
	grow(map, shore, kinds('forest/pebble_round', [1, 2, 3, 4], { scale: [1.4, 3], tint: [0.8, 0.82, 0.84] }), {
		density: 0.12,
		clumps: 0.7,
		size: 4,
		seed: 56
	})

	// short grass on the banks' feet, where the walked ground ends: it is what makes their edge soft. Flowers in it on the one side alone
	const values = (map.cells![GRASS] = new Uint8Array(WHOLE * WHOLE))
	const blooms = patches(95, 6, 0.4)
	eachCell(map, (cell, x, z) => {
		const far = into(x, z)
		if (
			(wet(x, z) > -0.1 && far < 0.4) ||
			tall(x, z) ||
			far < -0.7 ||
			far > 6 ||
			beyond(x, z) > 7 ||
			fromWall(x, z) < 2.4 ||
			fromPit(x, z) < 13 ||
			over(x, z) > 0
		)
			return
		values[cell] = blooms(x, z) > 0.5 ? STYLE.flowers : STYLE.meadow
	})
}

// ---- what moves

function life(map: GameMap): void {
	const inner: Field = (x, z) => (outside(x, z) ? 0 : 1)
	alive(
		map,
		both(banks, inner, ours, (x, z) => ease(2, 4, into(x, z))),
		'falling-leaves-green',
		{ every: 15, most: 6 }
	)
	alive(map, both(banks, inner, ours), 'fireflies', { every: 13, most: 10, when: 'night' })
	alive(
		map,
		both(inner, theirs, (x, z) => (fromRiver(x, z) > 9 ? 1 : 0)),
		'ash-fall',
		{ every: 21, most: 6 }
	)
	alive(map, both(banks, inner, theirs), 'ground-mist', { every: 17, most: 8, params: { opacity: 0.16 } })
	for (const [x, z] of [
		[152, 132],
		[130, 153]
	] as const)
		effect(map, 'smoke', at(x, z))
}

// ---- the last of it

/** Nothing of what was added may change who walks where, how fast, or who hides */
function settle(map: GameMap): GameMap {
	finish(map)
	// (the campaign's trees stop a look; here only the banks do)
	delete map.cells!.cover
	const wrong = new Map<string, number>()
	const count = (what: string) => wrong.set(what, (wrong.get(what) ?? 0) + 1)
	eachCell(map, (cell) => {
		if (map.levels[cell]) count('a wall')
		if (map.pathing![cell] !== layout.pathing![cell]) count('another way is shut')
		if (map.cells![TALL][cell] !== layout.cells![TALL][cell]) count('the tall grass is elsewhere')
		if (map.water[cell]) count('water of the rules')
		if (openCell(cell) && SLOW.has(map.tiles[cell]) !== SLOW.has(layout.tiles[cell])) count('one goes at another pace')
	})
	// (rings of the mode's own (`look/gifts.ts`), which the library's list does not know: put there after its checks)
	for (const { kind, x, z } of DENS) effect(map, kind === 'lampHermit' ? 'den:lamplight' : 'den:marrow', { x, z })
	for (const one of map.doodads) if (one.blocks) count(`${one.model} blocks the way`)
	if (wrong.size) throw new Error(`The Tithefield is not as it is laid out: ${[...wrong].map(([what, times]) => `${what} (${times})`).join(', ')}`)
	if (missing.length) console.log(`no room for ${missing.length}: ${missing.join('; ')}`)
	return map
}
