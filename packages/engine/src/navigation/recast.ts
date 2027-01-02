import {
	type BoxObstacle,
	Crowd,
	type CrowdAgent,
	DebugDrawerUtils,
	importTileCache,
	type NavMesh,
	NavMeshQuery,
	type Obstacle,
	Raw,
	type TileCache,
	TileCacheMeshProcess
} from '@recast-navigation/core'
import { createDefaultTileCacheMeshProcess } from '@recast-navigation/generators'
import {
	addTileLayer,
	columnTileCache,
	groundMeshProcess,
	groundTileLayers,
	layerOf,
	setAreaCosts,
	type TileCut,
	tileGridOf,
	tileKey
} from './groundAreas'
import {
	buildNavigationData,
	buildNavigationNow,
	initRecast,
	inTurn,
	type NavigationBuild,
	type NavigationBuildConfig,
	type NavigationBuilds,
	type NavigationSpeeds,
	navigationData
} from './builds'
import { cos, hypot, sin } from '#engine/exactMath'
import { dist, distToSegment, type Rect, type Vec2 } from '#engine/math'
import { type Terrain, walkedCell, WATER_DEEP } from '#engine/terrain'
import type { AgentMirrors, AgentMotion, AgentParams, AgentSave, AgentState, CellArea, NavDebugGeometry, Navigation } from './navigation'

/**
 * The options a Recast navigation is made with: who builds it, the agents' size and slope limits, and the room for agents, obstacles and path steps
 *
 * @beta
 */
export interface RecastNavigationOptions {
	/** Who builds it and where what was built is kept: this thread and the process's memory when left out */
	builds?: NavigationBuilds
	/** Navmesh is eroded by this radius, so it has to cover the largest unit */
	agentRadius?: number
	/** Steepest slope units can walk, in degrees */
	maxSlope?: number
	/**
	 * How many agents the crowd makes room for at first: 512 when left out. It is not a limit: a crowd that is full makes
	 * room for twice as many, and the agents go on as they were. A game that knows it brings thousands says so, to save
	 * those moves
	 */
	maxAgents?: number
	/**
	 * How many obstacles (buildings, shut gates) there is room for: past it, placing one is refused. From the map's
	 * size when left out: half its cells, at least 8192, at most 65535
	 */
	maxObstacles?: number
	/**
	 * How many steps a path search takes before it gives up with the best it found: a long path on a large map needs
	 * more. From the map's size when left out: a quarter of its cells, at least 4096, at most 65535
	 */
	maxNodes?: number
	/**
	 * Navigations cut for units of these sizes, each unit on the one for the biggest size it is not smaller than: a
	 * big unit keeps from walls as far as it needs, where all keep 0.5 when left out. Each size is a navigation of its
	 * own, with its own crowd, and the units of the other sizes stand in that crowd as mirrors, so they keep apart as on
	 * one navigation (see `SizedNavigation`)
	 */
	radii?: number[]
	/** How big a cell is, in world units; the engine's own when left out */
	cellSize?: number
	/**
	 * What it is a navigation of: the ground, walked on, or the deep water, sailed on (`Terrain.buildWaterMesh`), at
	 * the height of its surface. The ground when left out
	 */
	surface?: 'ground' | 'water'
	/**
	 * How agents steer around each other (Detour's obstacle avoidance): a level (`AVOIDANCE_LEVELS`: how carefully a
	 * crowd samples the velocities it might go at, `'medium'` being Detour's own), or the parts of `AvoidanceParams`
	 * to change, Detour's own for the rest. `'medium'` when left out. `'low'` crosses and gathers crowds as well
	 * in the measured cases for about a quarter less of a tick with a thousand walking, but it plays out other games
	 * differently (six of the example's tuned AI tests), so it is a game's choice
	 *
	 * @beta
	 */
	avoidance?: AvoidanceLevel | Partial<AvoidanceParams>
	/**
	 * How hard agents push each other apart as they walk near each other (within eight radii), 0 for not at all:
	 * Detour's separation weight. 0.5 when left out: at Detour's 1.5, a unit walking past standing ones is pushed off
	 * its line and loses a tenth of its speed to it
	 */
	separation?: number
	/**
	 * How a walking agent minds the walls, the edges of the ground it may walk (cliffs, buildings, trees). `'soft'` when
	 * left out: an agent steers among velocities (Detour's obstacle avoidance) only while another agent, walking or
	 * standing, is within its reach (eight of its radii), and otherwise follows its path, still pushed apart from those near it
	 * (`separation`); where it does steer, a wall ahead weighs less (`SOFT_WALLS`). It keeps its speed between trees and
	 * round corners. `'detour'` is Detour's own: every walking agent steers every tick, by `DEFAULT_AVOIDANCE`, and one
	 * in a gap or hugging a corner, on ground cut its radius from every wall, goes slower or sideways for it
	 *
	 * @beta
	 */
	walls?: 'soft' | 'detour'
	/**
	 * How fast one on foot goes over the ground at a point, as a multiplier (`groundSpeedOfCell`): what a path weighs,
	 * so that a way around slow ground wins where it is quicker (EN2). Asked as the ground is cut, and again for the tiles
	 * a slowing layer changed on (`groundChanged`). Every cell 1 when left out; never asked of the water
	 */
	speedAt?: (x: number, z: number) => number
}

/**
 * How agents steer around each other: Detour's obstacle avoidance parameters, which weigh the velocities an agent
 * samples each tick. The one that costs least wins: going the speed it wants (`weightDesVel`), going as it went
 * (`weightCurVel`), passing on its preferred side (`weightSide`), and how soon it would hit something
 * (`weightToi`, within `horizTime` seconds). `velBias` is how far the samples stray from the velocity it wants, 0..1
 *
 * @beta
 */
export interface AvoidanceParams {
	/** How far the velocity samples may stray from the velocity the agent wants, 0..1 */
	velBias: number
	/** How much a sample is penalised for differing from the speed the agent wants */
	weightDesVel: number
	/** How much a sample is penalised for differing from the velocity the agent has */
	weightCurVel: number
	/** How much a sample is penalised for not passing on the preferred side */
	weightSide: number
	/** How much a sample is penalised for hitting something soon */
	weightToi: number
	/** How many seconds ahead a sample is checked for hitting something */
	horizTime: number
	/** Samples a side in the grid sampling, odd. Only the adaptive sampling is used by the engine, which goes by the three below */
	gridSize: number
	/** How many divisions the adaptive sampling's pattern has */
	adaptiveDivs: number
	/** How many rings of samples the adaptive sampling has */
	adaptiveRings: number
	/** How many times the adaptive sampling is refined around the best sample */
	adaptiveDepth: number
}

/**
 * The engine's avoidance (`RecastNavigationOptions.avoidance`): Detour's own numbers, which `AVOIDANCE_LEVELS` change the sampling of
 *
 * @internal
 */
export const DEFAULT_AVOIDANCE: Readonly<AvoidanceParams> = Object.freeze({
	velBias: 0.4,
	weightDesVel: 2,
	weightCurVel: 0.75,
	weightSide: 0.75,
	weightToi: 2.5,
	horizTime: 2.5,
	gridSize: 33,
	adaptiveDivs: 7,
	adaptiveRings: 2,
	adaptiveDepth: 5
})

/**
 * What `walls: 'soft'` changes of `DEFAULT_AVOIDANCE`, under the level and a game's own numbers: what is ahead counts
 * within 1.5 s (Detour's 2.5) and weighs 1.5 (2.5), and going the speed it wants weighs 3 (2), so that a slower
 * velocity that would touch a wall a little later no longer wins
 *
 * @beta
 */
export const SOFT_WALLS: Readonly<Partial<AvoidanceParams>> = Object.freeze({ horizTime: 1.5, weightToi: 1.5, weightDesVel: 3 })

/**
 * How carefully a crowd steers: `'low'` samples fewer velocities, a cost a tick that grows with the crowd, `'high'` more
 *
 * @beta
 */
export type AvoidanceLevel = 'low' | 'medium' | 'high'

/**
 * What each `AvoidanceLevel` changes of `DEFAULT_AVOIDANCE`: the sampling (`adaptiveDivs`, `adaptiveRings` and
 * `adaptiveDepth`, which what an agent costs a tick goes by)
 *
 * @beta
 */
export const AVOIDANCE_LEVELS: Readonly<Record<AvoidanceLevel, Readonly<Partial<AvoidanceParams>>>> = Object.freeze({
	low: Object.freeze({ adaptiveDivs: 5, adaptiveRings: 1, adaptiveDepth: 3 }),
	medium: Object.freeze({}),
	high: Object.freeze({ adaptiveDivs: 7, adaptiveRings: 3, adaptiveDepth: 7 })
})

const ANTICIPATE_TURNS = 1
const OBSTACLE_AVOIDANCE = 2
const SEPARATION = 4
const OPTIMIZE_VIS = 8
const OPTIMIZE_TOPO = 16

const DEFAULT_FLAGS = ANTICIPATE_TURNS | OBSTACLE_AVOIDANCE | SEPARATION | OPTIMIZE_VIS | OPTIMIZE_TOPO
const GHOST_FLAGS = ANTICIPATE_TURNS | OPTIMIZE_VIS | OPTIMIZE_TOPO
/**
 * An agent with nowhere to go: no velocity sampled among its neighbours, which for one that wants to stand still comes to
 * standing still all the same (a crowd of idle units: EN1, the same hashes). It is pushed as any agent is
 */
const RESTING_FLAGS = ANTICIPATE_TURNS | SEPARATION | OPTIMIZE_VIS | OPTIMIZE_TOPO
/** What an agent's target is while its path is still being looked for: requesting, waiting for the queue, waiting for the path */
const PLANNING = new Set([3, 4, 5])
/** How fast an agent with no speed left comes to a halt, in ground units per second squared */
const BRAKING = 60
/**
 * Detour's states of an agent. An invalid one is left out of every step of the crowd (no path checked, no neighbours
 * looked for, no velocity sampled, not moved, not pushed) but stays in the grid the others look for neighbours in: it
 * is what an anchored agent is, asleep where it stands, while everyone else still goes around it
 */
const INVALID = 0
const WALKING = 1

interface AgentEntry {
	agent: CrowdAgent
	radius: number
	anchored: boolean
	anchorX: number
	anchorZ: number
	ghost: boolean
	/**
	 * It walks through everyone and everyone through it (`setPhasing`): on a crowd of its own (`phasers`), with nobody
	 * else in it, so it is neither anyone's neighbour nor has any
	 */
	phasing?: boolean
	/** Where it was last sent, snapped: kept for a save, which cannot read it back from the crowd */
	target: Vec2 | null
	/** The flags it steers by now: with obstacle avoidance or without, as its neighbours are (`walls: 'soft'`) */
	flags: number
	/** The way planned to a target too far for the crowd to find at once, which it is led along (`lead`) */
	way?: Way
	/** It goes round others at its full speed (`setNimble`) */
	nimble?: boolean
	/** Nimble, and turned aside for somebody just now: the next two corners of its own way, which the crowd does not know meanwhile */
	veers?: [cx: number, cz: number, nx: number, nz: number]
}

/** How many seconds ahead a nimble agent looks for who will be in its way, and how much room it leaves them, in cells */
const VEER_AHEAD = 1.1
const VEER_ROOM = 0.04
/**
 * The ways aside it weighs, in radians off its own: straight on first, then further and further to either hand, up to 70
 * degrees. Turning further it would pace along a row that leaves no gap: a way back and round is `movement.goesAround`'s
 */
const VEERS: readonly number[] = [0, ...Array.from({ length: 7 }, (_, i) => ((i + 1) * Math.PI) / 18).flatMap((turn) => [turn, -turn])]
/** What touching somebody at once weighs against half a turn, and what changing its mind weighs against the same */
const VEER_TOUCH = 3
const VEER_KEEP = 0.45

/** A planned way: its corners, the first where it was planned from */
interface Way {
	corners: readonly Vec2[]
	/** The corner it heads for */
	at: number
	/** Where on the way the crowd was sent: a stretch ahead */
	stretch: Vec2
	/** What the walkable space was when it was planned (`version`) */
	version: number
}

/**
 * How soon one that goes so fast, so way, touches any of those round it (`round`), as a part of `within` seconds: 1 where
 * it touches nobody by then. Against somebody already, it is how far off them it goes that says
 */
function touches(round: readonly number[], vx: number, vz: number, within: number): number {
	let soonest = 1
	for (let i = 0; i < round.length; i += 5) {
		const ox = round[i]
		const oz = round[i + 1]
		const room = round[i + 4]
		const rx = vx - round[i + 2]
		const rz = vz - round[i + 3]
		const closing = ox * rx + oz * rz
		if (closing <= 0) continue
		const far = ox * ox + oz * oz
		const pace = rx * rx + rz * rz
		if (far <= room * room) {
			soonest = Math.min(soonest, 1 - closing / Math.sqrt(far * pace || 1))
			continue
		}
		const under = closing * closing - pace * (far - room * room)
		if (under <= 0) continue
		soonest = Math.min(soonest, (closing - Math.sqrt(under)) / pace / within)
	}
	return soonest
}

/** How long a way is, along its corners */
const lengthOf = (corners: readonly Vec2[]) => corners.reduce((length, corner, i) => (i ? length + dist(corners[i - 1], corner) : 0), 0)

/** How far along its way an agent is sent at a time, in cells: near enough for the crowd to find its path there at once */
const STRETCH = 12
/** How many ways are planned in one update at most: the rest wait for the next, on their way to where the crowd thinks best */
const WAYS_AN_UPDATE = 4
/** Agents setting out from the same square this many cells wide to the same one share a way */
const SHARED_WAY = 4
/** How many ways are kept to be shared */
const WAYS_KEPT = 64

/**
 * Where the mirror of an agent that phases is kept (`setMirrorPhasing`): far from anyone, so that it is nobody's
 * neighbour, and still in its place among the crowd's agents
 */
const PARKED = -100000

/** An agent of another crowd (`AgentMirrors`): asleep in this one, where only `moveMirror` moves it */
interface Mirror extends AgentEntry {
	y: number
	vx: number
	vz: number
}

/** Each cell's speed on the ground, as a build is told it: none where every cell is 1 (the ground cut as it always was) */
function speedsOf(terrain: Terrain, speedAt: (x: number, z: number) => number): NavigationSpeeds | undefined {
	const { width, depth } = terrain
	const values = new Float32Array(width * depth)
	let slow = false
	for (let z = 0; z < depth; z++) {
		for (let x = 0; x < width; x++) {
			const speed = speedAt(x + 0.5, z + 0.5)
			values[z * width + x] = speed
			if (speed !== 1) slow = true
		}
	}
	return slow ? { width, depth, values } : undefined
}

/** The least of one coordinate (0 x, 2 z) of the vertices a mesh's triangles use: where its tiles start, as Recast's bounds do */
function minOf(positions: Float32Array, indices: Uint32Array, axis: number): number {
	let least = Infinity
	for (let i = 0; i < indices.length; i++) least = Math.min(least, positions[indices[i] * 3 + axis])
	return least
}

/** A limit from the map's size, never less than it was before the map's size counted, never past what Detour counts to */
const limitFor = (wanted: number, least: number) => Math.min(Math.max(Math.ceil(wanted), least), 65535)

/** How many requests the tile cache queues, and how many tiles it makes again from one batch of them, at most (Detour's) */
const MAX_REQUESTS = 64
/** Half of Detour's 64: a column of the tile grid may hold more than one layer, and each is a tile of its own */
const MAX_HELD_COLUMNS = 32

/** What a navigation is cut from: which cells are gone on, how high each corner of the cells is, and how fast each is walked */
interface CutFrom {
	walked: (ix: number, iz: number) => boolean
	heights: Float32Array
	speedAt?: (x: number, z: number) => number
}

/** The bounds of all that is gone on, and a cell that reaches each: the least x, y and z, then the greatest */
interface GroundBounds {
	min: number[]
	max: number[]
	by: number[]
}

/** These bounds, wider by one cell where it reaches past them */
function reachTo(bounds: GroundBounds, { width, vertsX }: Terrain, heights: Float32Array, ix: number, iz: number): boolean {
	const { min, max, by } = bounds
	const cell = iz * width + ix
	let wider = false
	const least = (axis: number, value: number) => {
		if (value >= min[axis]) return
		min[axis] = value
		by[axis] = cell
		wider = true
	}
	const most = (axis: number, value: number) => {
		if (value <= max[axis]) return
		max[axis] = value
		by[axis + 3] = cell
		wider = true
	}
	least(0, ix)
	most(0, ix + 1)
	least(2, iz)
	most(2, iz + 1)
	const a = iz * vertsX + ix
	for (let k = 0; k < 4; k++) {
		const height = heights[a + (k & 1) + (k >> 1) * vertsX]
		least(1, height)
		most(1, height)
	}
	return wider
}

/**
 * The bounds of all that is gone on, as `tileGridOf` reads them off the whole mesh, without making it: what tells
 * whether a part may be cut again alone. Undefined where nothing is gone on
 */
function boundsOf(terrain: Terrain, { walked, heights }: CutFrom): GroundBounds | undefined {
	const bounds: GroundBounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], by: [-1, -1, -1, -1, -1, -1] }
	for (let iz = 0; iz < terrain.depth; iz++) for (let ix = 0; ix < terrain.width; ix++) if (walked(ix, iz)) reachTo(bounds, terrain, heights, ix, iz)
	return bounds.min[0] === Infinity ? undefined : bounds
}

/**
 * Whether the bounds are what they were after these parts of the ground changed, by those parts and the cells that reached
 * the bounds alone, however big the map. No where it takes a look at all of it to know (`boundsOf`)
 */
function boundsStand(terrain: Terrain, { walked, heights }: CutFrom, was: GroundBounds, areas: readonly CellArea[]): boolean {
	const { width, depth, vertsX } = terrain
	const now: GroundBounds = { min: [...was.min], max: [...was.max], by: [...was.by] }
	for (const area of areas) {
		// (a vertex moved changes the cells round it, whose slope may shut or open them)
		const [x1, z1] = [Math.min(width, Math.ceil(area.x + area.width) + 2), Math.min(depth, Math.ceil(area.z + area.depth) + 2)]
		for (let iz = Math.max(0, Math.floor(area.z) - 2); iz < z1; iz++)
			for (let ix = Math.max(0, Math.floor(area.x) - 2); ix < x1; ix++) if (walked(ix, iz) && reachTo(now, terrain, heights, ix, iz)) return false
	}
	return was.by.every((cell, i) => {
		const ix = cell % width
		const iz = (cell - ix) / width
		if (!walked(ix, iz)) return false
		if (i % 3 !== 1) return true
		const a = iz * vertsX + ix
		const corners = [heights[a], heights[a + 1], heights[a + vertsX], heights[a + vertsX + 1]]
		return i === 1 ? Math.min(...corners) === was.min[1] : Math.max(...corners) === was.max[1]
	})
}

/** The cells a tile of the grid is made of (its key): those under it and its border, and one more, as `[x0, z0, x1, z1]`, the last ones in it */
function cellsOfTile(
	{ width, depth }: Terrain,
	key: number,
	grid: { bbMin: readonly number[]; tileSize: number; border: number }
): [number, number, number, number] {
	const reach = grid.border + 1
	const [x, z] = [grid.bbMin[0] + Math.floor(key / 65536) * grid.tileSize, grid.bbMin[2] + (key % 65536) * grid.tileSize]
	return [
		Math.max(0, Math.floor(x - reach)),
		Math.max(0, Math.floor(z - reach)),
		Math.min(width - 1, Math.ceil(x + grid.tileSize + reach)),
		Math.min(depth - 1, Math.ceil(z + grid.tileSize + reach))
	]
}

const speedBits = new Float64Array(1)
const speedWords = new Uint32Array(speedBits.buffer)

/**
 * All that a tile is made of as one number: which of its cells are gone on, how high they lie, how fast they are. The same
 * number, the same tile: it is not cut again (`settleGround`)
 */
function sumOfTile(
	terrain: Terrain,
	{ walked, heights, speedAt }: CutFrom,
	key: number,
	grid: { bbMin: readonly number[]; tileSize: number; border: number }
): number {
	const [x0, z0, x1, z1] = cellsOfTile(terrain, key, grid)
	const { vertsX } = terrain
	// the cells under the tile itself: past them a speed only counts as gone through or not (a tile keeps none of its border's)
	const [left, near] = [grid.bbMin[0] + Math.floor(key / 65536) * grid.tileSize, grid.bbMin[2] + (key % 65536) * grid.tileSize]
	const [right, far] = [left + grid.tileSize, near + grid.tileSize]
	const bits = new Uint32Array(heights.buffer, heights.byteOffset, heights.length)
	let one = 0x9e3779b9
	let two = 0x41c6ce57
	const take = (word: number) => {
		one = Math.imul(one ^ word, 0x9e3779b1)
		one ^= one >>> 15
		two = Math.imul(two ^ word, 0x5f356495)
		two ^= two >>> 13
	}
	for (let iz = z0; iz <= z1; iz++)
		for (let ix = x0; ix <= x1; ix++) {
			if (!walked(ix, iz)) {
				take(1)
				continue
			}
			const a = iz * vertsX + ix
			take(bits[a])
			take(bits[a + 1])
			take(bits[a + vertsX])
			take(bits[a + vertsX + 1])
			if (!speedAt) continue
			const speed = speedAt(ix + 0.5, iz + 0.5)
			if (speed >= 0 && (ix + 1 <= left || ix >= right || iz + 1 <= near || iz >= far)) continue
			speedBits[0] = speed
			take(speedWords[0])
			take(speedWords[1])
		}
	return (two >>> 11) * 4294967296 + (one >>> 0)
}

/** The grid the ground is cut on now, what reaches its bounds and what each of its tiles is made of: nothing where nothing is gone on */
interface GroundLaid {
	grid: ReturnType<typeof tileGridOf>
	bounds: GroundBounds
	sums: Map<number, number>
}

function laidOf(terrain: Terrain, of: CutFrom, build: NavigationBuild): GroundLaid | undefined {
	const bounds = build.indices.length ? boundsOf(terrain, of) : undefined
	if (!bounds) return undefined
	const grid = tileGridOf(build)
	const sums = new Map<number, number>()
	for (let tx = 0; tx < grid.tileWidth; tx++)
		for (let ty = 0; ty < grid.tileHeight; ty++) sums.set(tileKey(tx, ty), sumOfTile(terrain, of, tileKey(tx, ty), grid))
	return { grid, bounds, sums }
}

/**
 * The walkable ground about some tiles (their keys), as `Terrain.buildMesh(true)` and `speedsOf` give it whole (or the
 * water, as `Terrain.buildWaterMesh` does): the
 * triangles of the cells within a tile's border (and a cell more) of each, in the whole mesh's order, and the speed of
 * the cell a point is in, so that each of those tiles is made from it as from the whole (`groundTileLayers` takes a
 * tile's triangles by where they reach). As much as those tiles need, however big the map
 */
function groundPart(
	terrain: Terrain,
	config: NavigationBuildConfig,
	{ walked, heights, speedAt }: CutFrom,
	keys: readonly number[],
	grid: { bbMin: readonly number[]; tileSize: number; border: number }
): { build: NavigationBuild; speedOf?: (x: number, z: number) => number } {
	const { width, vertsX } = terrain
	const near: number[] = []
	for (const key of keys) {
		const [x0, z0, x1, z1] = cellsOfTile(terrain, key, grid)
		for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) near.push(iz * width + ix)
	}
	// in the whole mesh's order, row by row, each cell once: as a tile cut alone from the whole is given them
	near.sort((a, b) => a - b)
	const speeds = new Map<number, number>()
	const vertices = new Map<number, number>()
	const positions: number[] = []
	const indices: number[] = []
	const vertex = (v: number) => {
		let at = vertices.get(v)
		if (at === undefined) {
			at = vertices.size
			vertices.set(v, at)
			positions.push(v % vertsX, heights[v], Math.floor(v / vertsX))
		}
		return at
	}
	for (let i = 0; i < near.length; i++) {
		const cell = near[i]
		if (cell === near[i - 1]) continue
		const ix = cell % width
		const iz = (cell - ix) / width
		if (!walked(ix, iz)) continue
		if (speedAt) speeds.set(cell, speedAt(ix + 0.5, iz + 0.5))
		const a = iz * vertsX + ix
		const [va, vb, vc, vd] = [vertex(a), vertex(a + 1), vertex(a + vertsX), vertex(a + vertsX + 1)]
		indices.push(va, vc, vb, vb, vc, vd)
	}
	return {
		build: { positions: Float32Array.from(positions), indices: Uint32Array.from(indices), config },
		...(speedAt && { speedOf: (x: number, z: number) => speeds.get(Math.floor(z) * width + Math.floor(x)) ?? 1 })
	}
}

/**
 * The tiles of a navigation made again alone since its ground was last cut whole (`RecastNavigation.groundChanged`,
 * `reshape` of a part): the compressed layers of each column of the grid, by its key (`tileKey`). The whole's tile
 * cache keeps its own layers there (Recast cannot take a tile out of one), of the ground as it was: the navmesh's tiles
 * of such a column are made from these instead, through a tile cache of the column alone with the obstacles on it
 * (`buildColumn`)
 */
type Overridden = Map<number, Uint8Array[]>

/**
 * More than this share of the tiles reshaped at once is cut whole, and nothing kept apart after. Only a reshape: a
 * slowing layer painted is never cut whole (`groundChanged`), its tiles alone being quicker
 */
const MOST_TILES = 0.5

/** Where the tiles are: their size and where the first starts, in ground units */
interface TileGrid {
	size: number
	originX: number
	originZ: number
}

/** The slot of the crowd's obstacle avoidance parameters every agent uses */
const AVOIDANCE_SLOT = 3

/**
 * A crowd on the navmesh with room for `maxAgents` agents, of any radius up to twice the one it was cut for, steering
 * as `avoidance` says
 */
function crowdOf(navMesh: NavMesh, maxAgents: number, agentRadius: number, avoidance: Readonly<AvoidanceParams>, weighs: boolean): Crowd {
	const crowd = new Crowd(navMesh, { maxAgents, maxAgentRadius: Math.max(agentRadius * 2, 1) })
	crowd.navMeshQuery.defaultQueryHalfExtents = { x: 2, y: 6, z: 2 }
	// the paths its agents plan pay for slow ground as the navigation's own searches do
	if (weighs) setAreaCosts(crowd.getFilter(0))
	const params = new Raw.Module.dtObstacleAvoidanceParams()
	params.velBias = avoidance.velBias
	params.weightDesVel = avoidance.weightDesVel
	params.weightCurVel = avoidance.weightCurVel
	params.weightSide = avoidance.weightSide
	params.weightToi = avoidance.weightToi
	params.horizTime = avoidance.horizTime
	params.gridSize = avoidance.gridSize
	params.adaptiveDivs = avoidance.adaptiveDivs
	params.adaptiveRings = avoidance.adaptiveRings
	params.adaptiveDepth = avoidance.adaptiveDepth
	crowd.raw.setObstacleAvoidanceParams(AVOIDANCE_SLOT, params)
	Raw.destroy(params)
	return crowd
}

/**
 * What the ground's changes asked of a navigation and it has not done yet (`RecastNavigation.groundChanged`, `reshape`):
 * done together at the first thing asked of it after them, or as the tick ends (`settleGround`)
 */
interface GroundAsked {
	/** How many asks: the version goes up by as many, as it would have one by one */
	asks: number
	/** A whole cut asked: of no part, or of a part reaching most of the tiles. Nothing else is then needed */
	whole: boolean
	/** The tiles a part of the ground reshaped reaches (`reshape`): cut again from the whole ground as it is now */
	reshaped: Set<number>
	/** And those parts, in cells: whether the bounds of the whole are what they were is read off them (`boundsStand`) */
	areas: CellArea[]
	/** The tiles a slowing layer changed on (`groundChanged`): cut again from the ground about them alone, where nothing is reshaped */
	painted: Set<number>
}

export class RecastNavigation implements Navigation, AgentMirrors {
	/** One more each time walkable space changes (`version`) */
	private changes = 0
	/** What the ground's changes asked and is not done yet: none, mostly */
	private asked: GroundAsked | undefined

	private agents = new Map<number, AgentEntry>()
	private mirrors = new Map<number, Mirror>()
	/**
	 * The crowd of the agents that walk through others (`setPhasing`), on the same navmesh, made as the first comes:
	 * Detour has no way to keep an agent out of the others' neighbours, so it walks where there are none. Walls,
	 * cliffs and obstacles are the navmesh's, and stop it as they stop anyone
	 */
	private phasers: Crowd | undefined
	/** How many agents the crowd of those that phase has room for now */
	private phasersRoom = 0
	private obstacles = new Map<number, Obstacle>()
	/** The room the crowd was first made with: a crowd made anew (`reseat`) starts there, as a loaded world's does */
	private firstMaxAgents = 0
	private obstaclesDirty = false
	/** Obstacles are put down many at once (`holdObstacles`): their requests wait in the tile cache to be made into tiles together */
	private holding = false
	/** Requests waiting while held, and the columns of the tile grid they touch (x * 65536 + z) */
	private held = 0
	private readonly heldColumns = new Set<number>()
	/** The agents sent somewhere since, or led along a way: seen to as an update ends (`leadAll`) */
	private readonly led = new Set<number>()
	/** Ways planned while the walkable space was as it is, by where from and where to (`SHARED_WAY`) */
	private readonly ways = new Map<string, readonly Vec2[]>()
	private waysVersion = 0
	/** Points handed to the module, which copies them in: one, and a second for a path's end */
	private readonly scratch = { x: 0, y: 0, z: 0 }
	private readonly scratchEnd = { x: 0, y: 0, z: 0 }
	/** How far `closestPoint` looks, set for each ask */
	private readonly closestQuery = { halfExtents: { x: 0, y: 8, z: 0 } }
	/** What `steer` works in each tick, kept: the agents that count, where they are, and a grid of them */
	private readonly near: AgentEntry[] = []
	private nearX = new Float64Array(0)
	private nearZ = new Float64Array(0)
	private nearNext = new Int32Array(0)
	private readonly nearHeads = new Map<number, number>()
	private readonly nearIds: number[] = []
	/** Whether anyone was ever nimble here (`setNimble`): without one there is nobody to steer but where walls are soft */
	private nimbles = false
	/** Who a nimble agent goes round this tick (`veer`): where each is from it, how it goes and how near it may come, five numbers each */
	private readonly round: number[] = []
	/** The tiles made again alone since the ground was last cut whole (`groundChanged`, `reshape` of a part) */
	private overridden: Overridden | undefined
	/**
	 * The obstacles about each column of the grid (`columnsOf`), by their keys, in the order they were put down: what a
	 * column made alone is made with. Kept while tiles are made alone, made from `obstacles` as the first is
	 */
	private byColumn: Map<number, Set<number>> | undefined
	/** The grid the whole was cut on (`tileGridOf`): a part is made again alone only where the ground is cut on the same */
	private get grid(): ReturnType<typeof tileGridOf> | undefined {
		return this.laid?.grid
	}
	/** That grid, with what each tile was made of when it was last cut */
	private laid: GroundLaid | undefined
	/** Columns of the grid obstacles were put down or taken up on, while tiles are made alone: made again from theirs */
	private readonly requested = new Set<number>()

	private constructor(
		private readonly terrain: Terrain,
		private navMesh: NavMesh,
		private tileCache: TileCache,
		private crowd: Crowd,
		private query: NavMeshQuery,
		private readonly agentRadius: number,
		/** How many agents the crowd has room for now: twice as many each time it is full */
		private maxAgents: number,
		/** How many obstacles the tile cache was made with room for */
		private readonly maxObstacles: number,
		/** How many steps a path search takes at most */
		private readonly maxNodes: number,
		/** What Recast's import made besides the navmesh and the tile cache, which the tile cache uses as long as it lives */
		private owned: readonly unknown[],
		/** How its agents steer around each other, and how hard they push apart (`RecastNavigationOptions`) */
		readonly avoidance: Readonly<AvoidanceParams>,
		readonly separation: number,
		/** How its agents mind the walls (`RecastNavigationOptions.walls`) */
		readonly walls: 'soft' | 'detour',
		/** Where its tiles are: to make again those a slowing layer changed on, and to know which an obstacle touches */
		private tiles: TileGrid,
		/** The height of what it is a navigation of, at a point: the ground, or the water's surface */
		private readonly heightAt: (x: number, z: number) => number = (x, z) => terrain.heightAt(x, z),
		/** What a path weighs (`speedAt`), and how the ground was cut (`config`): to cut a part of it again (`groundChanged`) */
		private readonly ground?: { speedAt: (x: number, z: number) => number; config: NavigationBuildConfig },
		/** The same for any part of it, reshaped too, and of the water (`settleGround`) */
		private readonly from?: { of: CutFrom; config: NavigationBuildConfig },
		/** What it is cut from, the ground as it is now, the way it was first cut: to cut it again (`reshape`) */
		private readonly cut?: () => { build: NavigationBuild; tiles: TileGrid }
	) {
		this.firstMaxAgents = maxAgents
	}

	static async create(terrain: Terrain, options: RecastNavigationOptions = {}): Promise<RecastNavigation> {
		// built in a worker: asked side by side, each read here as it comes. Built on this thread, one after another, each
		// read before the next is built: Recast's WebAssembly broke (memory out of bounds, a tile cache that would not be
		// let go of) where one navigation was built between another's build and its reading (a world's ground's and its
		// water's, asked at once)
		const builder = options.builds?.builder
		if (builder && builder !== buildNavigationData) return RecastNavigation.made(terrain, options)
		return inTurn(() => RecastNavigation.made(terrain, options))
	}

	private static async made(terrain: Terrain, options: RecastNavigationOptions): Promise<RecastNavigation> {
		await initRecast()

		const cells = terrain.width * terrain.depth
		const {
			agentRadius = 0.5,
			maxSlope = 38,
			maxAgents = 512,
			// as many as there are cells: a map can be wooded all over (a tree a cell), and a refused one blocks nothing
			maxObstacles = limitFor(cells, 8192),
			maxNodes = limitFor(cells / 4, 4096),
			cellSize = 0.25,
			surface = 'ground',
			separation = 0.5,
			walls = 'soft'
		} = options
		const avoidance: Readonly<AvoidanceParams> = Object.freeze({
			...DEFAULT_AVOIDANCE,
			...(walls === 'soft' && SOFT_WALLS),
			...AVOIDANCE_LEVELS[typeof options.avoidance === 'string' ? options.avoidance : 'medium'],
			...(typeof options.avoidance === 'object' && options.avoidance)
		})
		const cellHeight = 0.2
		const water = surface === 'water'
		const config: NavigationBuildConfig = {
			cs: cellSize,
			ch: cellHeight,
			tileSize: 48,
			walkableSlopeAngle: maxSlope,
			walkableHeight: Math.ceil(2 / cellHeight),
			walkableClimb: Math.ceil(0.6 / cellHeight),
			walkableRadius: Math.ceil(agentRadius / cellSize),
			maxSimplificationError: 1.1,
			mergeRegionArea: 20,
			maxVertsPerPoly: 6,
			detailSampleDist: 4,
			detailSampleMaxError: 0.5,
			expectedLayersPerTile: 1,
			maxObstacles
		}
		// slow ground, weighed by paths (EN2): the water is sailed at one speed
		const speedAt = water ? undefined : options.speedAt
		// (the heights are the terrain's own, written to in place as it is reshaped)
		const from: CutFrom = water
			? {
					walked: (ix, iz) => terrain.water[iz * terrain.width + ix] === WATER_DEEP && terrain.inPlay(ix, iz),
					heights: terrain.waterHeights
				}
			: { walked: (ix, iz) => walkedCell(terrain, ix, iz), heights: terrain.heights, speedAt }
		// what it is cut from, the ground as it is: now, and again as it is reshaped
		const cut = () => {
			const { positions, indices } = water ? terrain.buildWaterMesh() : terrain.buildMesh(true)
			const speeds = speedAt && speedsOf(terrain, speedAt)
			return {
				build: { positions, indices, config, ...(speeds && { speeds }) },
				tiles: { size: config.tileSize * cellSize, originX: minOf(positions, indices, 0), originZ: minOf(positions, indices, 2) }
			}
		}
		const first = cut()
		const laid = laidOf(terrain, from, first.build)
		// built here or in a worker, or kept from a build of the same ground before (S37): read from what was built
		// either way, so the two are the same navigation
		const data = await navigationData(first.build, options.builds)
		// what makes a tile again when an obstacle comes or goes: as the build made it, each polygon's area the speed
		// under it as the ground is now
		const process = speedAt ? groundMeshProcess(speedAt) : createDefaultTileCacheMeshProcess()
		const { navMesh, tileCache, allocator, compressor } = importTileCache(data, process)
		const query = new NavMeshQuery(navMesh, { maxNodes })
		query.defaultQueryHalfExtents = { x: 2, y: 6, z: 2 }
		if (speedAt) setAreaCosts(query.defaultFilter)
		const crowd = crowdOf(navMesh, maxAgents, agentRadius, avoidance, !!speedAt)
		const navigation = new RecastNavigation(
			terrain,
			navMesh,
			tileCache,
			crowd,
			query,
			agentRadius,
			maxAgents,
			maxObstacles,
			maxNodes,
			[process, allocator, compressor],
			avoidance,
			separation,
			walls,
			first.tiles,
			water ? (x, z) => terrain.waterHeightAt(x, z) : undefined,
			speedAt && { speedAt, config },
			{ of: from, config },
			cut
		)
		// the grid it is cut on, for a part reshaped to be cut again alone on it
		navigation.laid = laid
		return navigation
	}

	/** One more each time walkable space changes: what the ground's changes asked of it done first (`settleGround`) */
	get version(): number {
		if (this.asked) this.settleGround()
		return this.changes
	}

	/**
	 * The ground it is a navigation of was reshaped (`World.reshapeGround`): cut again from the ground as it is now, on
	 * this thread, as it was cut first (its options, its slow ground); what is in the way put down again where it was, in
	 * the order it was, and every agent moved over as it stood, as a crowd that grows is. Every machine cuts it the same.
	 *
	 * Told the part that changed (`area`, in cells), only the tiles it reaches are cut again (`retile`), where the
	 * ground is still cut on the same grid and that is under half of the tiles: the rest of the navmesh, what is in the
	 * way and every agent stay as they are, and an agent whose way went over a tile cut again finds it again, as when a
	 * building goes up on it.
	 *
	 * Not at once: at the first thing asked of it after, or as the tick ends (`settleGround`), with what the other
	 * changes of the ground asked before then (a slowing layer painted on the same part, `groundChanged`), each tile once.
	 * Nothing asked of it sees the ground as it was. True where it has a ground to cut again; one that cannot be cut as it
	 * is now (no water left) is left as it was when the time comes
	 */
	reshape(area?: CellArea): boolean {
		if (!this.cut) return false
		const asked = this.ask()
		const grid = this.grid
		if (!area || !grid || asked.whole) {
			asked.whole = true
			return true
		}
		// the tiles the part reaches: its cells grown by two (a vertex moved changes the cells round it, and the climb and
		// the slope look a little further) and by a tile's border
		asked.areas.push(area)
		const reach = 2 + grid.border
		const column = (x: number, origin: number, count: number) => Math.min(count - 1, Math.max(0, Math.floor((x - origin) / grid.tileSize)))
		const tx0 = column(area.x - reach, grid.bbMin[0], grid.tileWidth)
		const tx1 = column(area.x + area.width + reach, grid.bbMin[0], grid.tileWidth)
		const ty0 = column(area.z - reach, grid.bbMin[2], grid.tileHeight)
		const ty1 = column(area.z + area.depth + reach, grid.bbMin[2], grid.tileHeight)
		if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > grid.tileWidth * grid.tileHeight * MOST_TILES) asked.whole = true
		else for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) asked.reshaped.add(tileKey(tx, ty))
		return true
	}

	/** What the ground's changes ask of it, one more ask */
	private ask(): GroundAsked {
		const asked = (this.asked ??= { asks: 0, whole: false, reshaped: new Set(), areas: [], painted: new Set() })
		asked.asks++
		return asked
	}

	/**
	 * Does what the ground's changes asked of it and it has not done yet (`reshape`, `groundChanged`), all together: a
	 * tile reached by several once, from the ground as it is now. Each ask was weighed as it came (cut whole, or its
	 * tiles), so that what comes out is what doing them one by one makes, tile for tile: the tiles a reshaped part reaches
	 * and those a layer was painted on, each made of the ground about it alone (`groundPart`), which is what a cut of the
	 * whole has there as long as the whole's bounds are the same (`sameBounds`). The version goes up once for each ask, as it
	 * would have. Asked before anything else is asked of it, and by the world as each tick ends
	 */
	settleGround(): void {
		const asked = this.asked
		if (!asked) return
		// let go of first: what is done below asks things of the navigation itself
		this.asked = undefined
		const { laid, from } = this
		if (!asked.whole && laid && from) {
			const { grid } = laid
			// in order, so that every machine makes them the same way
			let keys = [...new Set([...asked.reshaped, ...asked.painted])].sort((a, b) => a - b)
			if (!asked.reshaped.size || this.sameBounds(from.of, asked.areas)) {
				// (the tile a change was near, not in, is what it was)
				keys = keys.filter((key) => {
					const sum = sumOfTile(this.terrain, from.of, key, grid)
					if (laid.sums.get(key) === sum) return false
					laid.sums.set(key, sum)
					return true
				})
				if (!keys.length) {
					this.changes += asked.asks
					return
				}
				const { build, speedOf } = groundPart(this.terrain, from.config, from.of, keys, grid)
				if (this.retile(build, keys, grid.cut, speedOf)) {
					this.changes += asked.asks
					return
				}
			}
		}
		if (this.cutWhole()) this.changes += asked.asks
	}

	/** Cut again whole, of the ground as it is now, what is in the way and every agent put back as they were: false where it cannot be */
	private cutWhole(): boolean {
		if (!this.cut) return false
		this.drain()
		const { build, tiles } = this.cut()
		let made: ReturnType<typeof importTileCache>
		try {
			made = importTileCache(buildNavigationNow(build), this.owned[0] as Parameters<typeof importTileCache>[1])
		} catch {
			return false
		}
		const boxes = [...this.obstacles].flatMap(([key, obstacle]) =>
			obstacle.type === 'box'
				? [
						[
							key,
							{
								x: obstacle.position.x,
								z: obstacle.position.z,
								hw: obstacle.halfExtents.x - this.agentRadius,
								hd: obstacle.halfExtents.z - this.agentRadius
							}
						] as const
					]
				: []
		)
		const agents = [...this.agents.keys()].map((id) => [id, this.saveAgent(id)!] as const)
		// cut whole: nothing kept apart
		this.dropOverridden()
		this.laid = this.from && laidOf(this.terrain, this.from.of, build)
		const old = [this.crowd, this.query, this.tileCache, this.navMesh]
		this.navMesh = made.navMesh
		this.tileCache = made.tileCache
		this.owned = [this.owned[0], made.allocator, made.compressor]
		this.tiles = tiles
		this.query = new NavMeshQuery(made.navMesh, { maxNodes: this.maxNodes })
		this.query.defaultQueryHalfExtents = { x: 2, y: 6, z: 2 }
		if (this.ground) setAreaCosts(this.query.defaultFilter)
		this.crowd = crowdOf(made.navMesh, this.maxAgents, this.agentRadius, this.avoidance, !!this.ground)
		this.obstacles.clear()
		this.agents.clear()
		// those that phase walk the old navmesh too: their crowd let go of before it, and made anew on the new one as the
		// first comes back
		this.phasers?.destroy()
		this.phasers = undefined
		for (const each of old) each.destroy()
		// put down together, a tile made once however many are on it, as a world being made puts them down
		this.holding = false
		this.held = 0
		this.heldColumns.clear()
		this.obstaclesDirty = false
		this.holdObstacles(true)
		for (const [key, rect] of boxes) this.addObstacle(key, rect)
		this.holdObstacles(false)
		for (const [id, save] of agents) this.restoreAgent(id, save)
		this.remakeMirrors()
		return true
	}

	/**
	 * A slowing layer of cells changed on these cells (`World.setCells`): the tiles they are in are cut again alone from
	 * the ground as it is now (`retile`), its triangles marked with their cells' speeds as a whole
	 * cut marks them, so that the polygons part where the speed does now and the navmesh is the one a world made or
	 * loaded now cuts whole, tile for tile and area for area: a game saved after it plays out the same loaded. Only the
	 * ground about those tiles is read (`groundPart`). Where the change may have made cells walkable or not
	 * (`walkability`, a thicket), the tiles whose border reaches them too: the ground kept from them by the agents' radius
	 * reaches over the tile's edge. Never cut whole, however many tiles: cutting them alone is quicker, even all of them
	 * (half the time of a whole cut on a 128 x 128 map, which also puts every obstacle and agent back). Not at once: with
	 * what the other changes of the ground asked, before the next thing asked of it or as the tick ends (`settleGround`)
	 */
	groundChanged(cells: readonly number[], walkability = false): void {
		if (!this.ground || !cells.length) return
		// a ground with no tiles yet may have some once a reshape asked before is done: that first, as it would have been
		if (!this.grid && this.asked) this.settleGround()
		const grid = this.grid
		if (!grid) return
		const { width } = this.terrain
		const column = (x: number, origin: number, count: number) => Math.min(count - 1, Math.max(0, Math.floor((x - origin) / grid.tileSize)))
		// the tiles the cells are in: a cell's speed is only an area of its ground's spans, which a tile's layers keep of
		// its own cells and none of its border's (what is walked, and so the layers' shape, is not the speed's). Where it is
		// what is walked, every tile whose border (what it is rasterised with) the cell is in
		const reach = walkability ? grid.border : 0
		const tiles = new Set<number>()
		for (const cell of cells) {
			const x = cell % width
			const z = (cell - x) / width
			if (!reach) {
				tiles.add(tileKey(column(x + 0.5, grid.bbMin[0], grid.tileWidth), column(z + 0.5, grid.bbMin[2], grid.tileHeight)))
				continue
			}
			const tx1 = column(x + 1 + reach, grid.bbMin[0], grid.tileWidth)
			const ty1 = column(z + 1 + reach, grid.bbMin[2], grid.tileHeight)
			for (let tx = column(x - reach, grid.bbMin[0], grid.tileWidth); tx <= tx1; tx++) {
				for (let ty = column(z - reach, grid.bbMin[2], grid.tileHeight); ty <= ty1; ty++) tiles.add(tileKey(tx, ty))
			}
		}
		const asked = this.ask()
		if (asked.whole) return
		for (const key of tiles) asked.painted.add(key)
	}

	/** The navmesh's tiles of a column of the grid made again: from its layers made alone where it is one of them */
	private buildTilesAt(key: number): void {
		const layers = this.overridden?.get(key)
		if (layers) this.buildColumn(key, layers)
		else this.tileCache.buildNavMeshTilesAt(Math.floor(key / 65536), key % 65536, this.navMesh)
	}

	/** Takes every layer of a column out of the navmesh */
	private removeTilesAt(tx: number, ty: number): void {
		for (let layer = 0; layer < 32; layer++) {
			const ref = this.navMesh.getTileRefAt(tx, ty, layer)
			if (ref) this.navMesh.removeTile(ref)
		}
	}

	/** Whether the ground is still cut on the grid it was: only then is a part of it, reshaped, what the whole cut again would have there */
	private sameBounds(of: CutFrom, areas: readonly CellArea[]): boolean {
		const { laid } = this
		if (!laid) return false
		const was = laid.bounds
		if (boundsStand(this.terrain, of, was, areas)) return true
		const now = boundsOf(this.terrain, of)
		if (!now || !now.min.every((value, i) => value === was.min[i]) || !now.max.every((value, i) => value === was.max[i])) return false
		laid.bounds = now
		return true
	}

	/**
	 * Cuts these columns of the grid again alone (their keys, in order), each from the build as a whole cut of it would
	 * make it (`groundTileLayers`; `speedOf` where the build is a part of the ground), and keeps their layers apart from
	 * the whole's tile cache (`overridden`, which Recast cannot take a tile out of): the navmesh's tiles there made again
	 * from them with the obstacles on them, in order (`buildColumn`). Only what these columns need is done, however many
	 * were made alone before. False, with nothing changed, where they could not be made: it is cut whole
	 */
	private retile(build: NavigationBuild, keys: readonly number[], cut: TileCut, speedOf?: (x: number, z: number) => number): boolean {
		const made = groundTileLayers(build, keys, cut, speedOf)
		if (!made) return false
		// what was asked of the whole's tile cache is in its tiles first
		this.drain()
		for (let i = 0; this.obstaclesDirty; i++) {
			if (i > 100000) throw new Error('Navigation: the obstacles never settled')
			this.obstaclesDirty = !this.updateTiles()
		}
		if (!this.overridden) {
			this.overridden = new Map()
			// the obstacles about each column, from now on followed as they come and go
			this.byColumn = new Map()
			for (const [key, obstacle] of this.obstacles) if (obstacle.type === 'box') this.indexObstacle(key, obstacle, true)
		}
		for (const key of keys) {
			this.overridden.set(key, made.get(key)!)
			this.buildColumn(key, made.get(key)!)
		}
		return true
	}

	/**
	 * The navmesh's tiles of a column made alone (`retile`) made again from its layers, as the whole's tile cache makes a
	 * tile: through a tile cache of that column alone, in the whole's allocator and compressor, with every obstacle about
	 * it put down on it (Detour carves an obstacle into the tiles it touches as it is put down, so the layers go in
	 * first), a batch at a time as Detour queues them. Every layer of the column taken out of the navmesh first: the
	 * ground as it is now may have fewer than it had. Every layer is made again, each once: those an obstacle touches by
	 * Detour as it puts it down, the rest after (an obstacle `columnsOf` puts about a column may touch none of it)
	 */
	private buildColumn(key: number, layers: readonly Uint8Array[]): void {
		const tx = Math.floor(key / 65536)
		const ty = key % 65536
		this.removeTilesAt(tx, ty)
		if (!layers.length) return
		const near = [...(this.byColumn?.get(key) ?? [])]
		const tileCache = columnTileCache(
			this.grid!.cut,
			this.owned[0] as TileCacheMeshProcess,
			{ tiles: layers.length, obstacles: Math.max(1, near.length) },
			this.owned[1] as InstanceType<typeof Raw.RecastLinearAllocator>,
			this.owned[2] as InstanceType<typeof Raw.RecastFastLZCompressor>
		)
		if (!tileCache) throw new Error(`Navigation: a tile cache for the tiles at ${tx}, ${ty} could not be made`)
		const copies: { destroy(): void }[] = []
		try {
			for (const bytes of layers) {
				const data = addTileLayer(tileCache, bytes)
				if (!data) throw new Error(`Navigation: the tiles at ${tx}, ${ty} could not be made again`)
				copies.push(data)
			}
			if (!near.length) {
				tileCache.buildNavMeshTilesAt(tx, ty, this.navMesh)
				return
			}
			const settle = () => {
				for (let i = 0; !tileCache.update(this.navMesh).upToDate; i++) {
					if (i > 100000) throw new Error('Navigation: the obstacles never settled')
				}
			}
			let queued = 0
			for (const each of near) {
				// only boxes are kept by column
				const obstacle = this.obstacles.get(each) as BoxObstacle
				if (queued === MAX_REQUESTS) {
					settle()
					queued = 0
				}
				tileCache.addBoxObstacle(obstacle.position, obstacle.halfExtents, obstacle.angle)
				queued++
			}
			// Detour makes the tiles an obstacle touches as it judges it, which is less than `columnsOf` says may be: the
			// obstacle's own bounds (1.41 of its half side) against the columns they fall in, and then against the layers'
			// ground (their walkable cells and heights), so one about a column may touch none of it. A layer left out is
			// made here, whatever the obstacles about it: with those Detour carves into it (the ones it judged touch it),
			// as the whole's tile cache makes it
			settle()
			if (layers.some((bytes) => !this.navMesh.getTileRefAt(tx, ty, layerOf(bytes)))) tileCache.buildNavMeshTilesAt(tx, ty, this.navMesh)
		} finally {
			tileCache.destroy()
			for (const each of copies) each.destroy()
		}
	}

	/** An obstacle put in the columns it is about (`byColumn`), or taken out of them */
	private indexObstacle(key: number, obstacle: Obstacle, add: boolean): void {
		const byColumn = this.byColumn
		if (!byColumn || obstacle.type !== 'box') return
		const { position, halfExtents } = obstacle
		for (const column of this.columnsOf(position.x, position.z, halfExtents.x, halfExtents.z)) {
			let keys = byColumn.get(column)
			if (add) {
				if (!keys) byColumn.set(column, (keys = new Set()))
				keys.add(key)
			} else {
				keys?.delete(key)
				if (keys?.size === 0) byColumn.delete(column)
			}
		}
	}

	/** The tiles made alone let go of: the whole's tile cache is the navmesh's again */
	private dropOverridden(): void {
		this.overridden = undefined
		this.byColumn = undefined
		this.requested.clear()
	}

	/**
	 * A step of the whole's tile cache's work on what was put down or taken up. Once it is done, the columns made alone
	 * that it made again from its own layers, or that an obstacle came to or went from (`requested`), are made again from
	 * theirs. Whether the whole's is done
	 */
	private updateTiles(): boolean {
		const upToDate = this.tileCache.update(this.navMesh).upToDate
		const overridden = this.overridden
		if (!overridden) return upToDate
		if (upToDate && this.requested.size) {
			const columns = [...this.requested].filter((key) => overridden.has(key)).sort((a, b) => a - b)
			this.requested.clear()
			for (const key of columns) this.buildTilesAt(key)
		}
		return upToDate
	}

	/** The limits it was made with, from the map's size or the options: obstacles, and the steps of a path search */
	get limits(): { maxObstacles: number; maxNodes: number } {
		return { maxObstacles: this.maxObstacles, maxNodes: this.maxNodes }
	}

	/** How many agents the crowd has room for before it has to make more */
	get capacity(): number {
		return this.maxAgents
	}

	/**
	 * Makes room for twice as many agents. A crowd (Detour's) is made for a number of agents and cannot grow, so a new
	 * one is made and every agent moved over as it is: where it is, how fast it goes, where to
	 */
	private grow(): void {
		// those that phase walk on a crowd of their own, which stays as it is: kept in their place among the others
		const entries = [...this.agents]
		const saves = entries.map(([id, entry]) => [id, entry.phasing ? entry : this.saveAgent(id)!] as const)
		const old = this.crowd
		this.maxAgents *= 2
		this.crowd = crowdOf(this.navMesh, this.maxAgents, this.agentRadius, this.avoidance, !!this.ground)
		this.agents.clear()
		for (const [id, kept] of saves) {
			if ('agent' in kept) this.agents.set(id, kept)
			else this.restoreAgent(id, kept)
		}
		this.remakeMirrors()
		old.destroy()
	}

	/** Makes room for twice as many agents that phase, as `grow` does for the others: their crowd made anew */
	private growPhasers(): void {
		const saves = [...this.agents].map(([id, entry]) => [id, entry.phasing ? this.saveAgent(id)! : entry] as const)
		const old = this.phasers!
		this.phasersRoom *= 2
		this.phasers = crowdOf(this.navMesh, this.phasersRoom, this.agentRadius, this.avoidance, !!this.ground)
		this.agents.clear()
		for (const [id, kept] of saves) {
			if ('agent' in kept) this.agents.set(id, kept)
			else this.restoreAgent(id, kept)
		}
		old.destroy()
	}

	/** The crowd an agent walks on: the one of those that phase, or everyone's */
	private crowdFor(entry: AgentEntry): Crowd {
		return entry.phasing ? this.phasers! : this.crowd
	}

	private toVec3(p: Vec2, into = this.scratch) {
		into.x = p.x
		into.y = this.heightAt(p.x, p.z)
		into.z = p.z
		return into
	}

	addAgent(id: number, position: Vec2, params: AgentParams): void {
		if (this.asked) this.settleGround()
		this.place(id, position, params, false)
	}

	/** An agent put on the crowd, or on the crowd of those that phase (`setPhasing`) */
	private place(id: number, position: Vec2, params: AgentParams, phasing: boolean): void {
		if (this.agents.has(id)) this.removeAgent(id)
		const start = this.closestPoint(position, 8) ?? position
		const agentParams = {
			radius: params.radius,
			height: 2,
			maxSpeed: params.speed,
			maxAcceleration: params.speed * 10,
			collisionQueryRange: params.radius * 8,
			pathOptimizationRange: params.radius * 30,
			separationWeight: this.separation,
			updateFlags: phasing ? GHOST_FLAGS : RESTING_FLAGS,
			obstacleAvoidanceType: AVOIDANCE_SLOT
		}
		if (phasing) agentParams.collisionQueryRange = 0.01
		const agent = phasing ? this.seatPhasing(start, agentParams) : this.seat(start, agentParams)
		this.agents.set(id, {
			agent,
			radius: params.radius,
			anchored: false,
			anchorX: start.x,
			anchorZ: start.z,
			ghost: false,
			...(phasing && { phasing: true }),
			target: null,
			flags: phasing ? GHOST_FLAGS : RESTING_FLAGS
		})
	}

	/** An agent put on the crowd of those that phase: made as the first comes, and made bigger as it fills, as `seat` does */
	private seatPhasing(at: Vec2, params: Parameters<Crowd['addAgent']>[1]): CrowdAgent {
		if (!this.phasers) {
			this.phasersRoom = Math.min(this.firstMaxAgents, 64)
			this.phasers = crowdOf(this.navMesh, this.phasersRoom, this.agentRadius, this.avoidance, !!this.ground)
		}
		const agent = this.phasers.addAgent(this.toVec3(at), params)
		if (agent.agentIndex >= 0) return agent
		this.growPhasers()
		const again = this.phasers.addAgent(this.toVec3(at), params)
		if (again.agentIndex < 0) throw new Error(`Navigation: the crowd of those that phase has room for ${this.phasersRoom} agents and takes no more`)
		return again
	}

	/**
	 * An agent walks through every other and every other through it (`BuffDef.phasing`), or no longer does: moved over to
	 * the crowd of those that phase, or back, as it stands (where, how fast, where to)
	 */
	setPhasing(id: number, phasing: boolean): void {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry || !!entry.phasing === phasing) return
		const save = this.saveAgent(id)!
		this.restoreAgent(id, { ...save, phasing: phasing || undefined })
	}

	/** An agent put on the crowd. A full crowd says so with an index of -1, and an agent like that never moves: room is made, and it goes in again */
	private seat(at: Vec2, params: Parameters<Crowd['addAgent']>[1]): CrowdAgent {
		const agent = this.crowd.addAgent(this.toVec3(at), params)
		if (agent.agentIndex >= 0) return agent
		this.grow()
		const again = this.crowd.addAgent(this.toVec3(at), params)
		if (again.agentIndex < 0) throw new Error(`Navigation: the crowd has room for ${this.maxAgents} agents and takes no more`)
		return again
	}

	removeAgent(id: number): void {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry) return
		this.crowdFor(entry).removeAgent(entry.agent)
		this.agents.delete(id)
	}

	readMotion(id: number, out: AgentMotion): boolean {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry) return false
		const { raw } = entry.agent
		out.x = raw.get_npos(0)
		out.y = raw.get_npos(1)
		out.z = raw.get_npos(2)
		out.vx = raw.get_vel(0)
		out.vz = raw.get_vel(2)
		return true
	}

	addMirror(id: number, motion: AgentMotion, radius: number, ghost: boolean): void {
		if (this.asked) this.settleGround()
		this.removeMirror(id)
		const mirror = this.mirrorAt({ x: motion.x, z: motion.z }, radius, ghost)
		this.mirrors.set(id, mirror)
		this.moveMirrorTo(mirror, motion)
	}

	/** Asleep from the first (Detour's `INVALID`, as an anchored agent is): of the crowd's step it is only ever a neighbour */
	private mirrorAt(at: Vec2, radius: number, ghost: boolean): Mirror {
		const agent = this.seat(at, {
			radius,
			height: 2,
			maxSpeed: 0,
			maxAcceleration: 0,
			collisionQueryRange: 0.01,
			pathOptimizationRange: 0.01,
			separationWeight: 0,
			updateFlags: 0,
			obstacleAvoidanceType: AVOIDANCE_SLOT
		})
		agent.raw.state = INVALID
		return {
			agent,
			radius,
			anchored: true,
			anchorX: Number.NaN,
			anchorZ: Number.NaN,
			ghost,
			target: null,
			flags: 0,
			y: Number.NaN,
			vx: Number.NaN,
			vz: Number.NaN
		}
	}

	moveMirror(id: number, motion: AgentMotion): void {
		if (this.asked) this.settleGround()
		const mirror = this.mirrors.get(id)
		if (mirror) this.moveMirrorTo(mirror, motion)
	}

	/** Written only where it changed, each number a call into WebAssembly: one standing still costs nothing */
	private moveMirrorTo(mirror: Mirror, { x, y, z, vx, vz }: AgentMotion): void {
		const { raw } = mirror.agent
		if (x !== mirror.anchorX || y !== mirror.y || z !== mirror.anchorZ) {
			mirror.anchorX = x
			mirror.y = y
			mirror.anchorZ = z
			// one that phases is kept where it is parked, and put back where it is once it no longer does
			if (!mirror.phasing) {
				raw.set_npos(0, x)
				raw.set_npos(1, y)
				raw.set_npos(2, z)
			}
		}
		if (vx !== mirror.vx || vz !== mirror.vz) {
			mirror.vx = vx
			mirror.vz = vz
			raw.set_vel(0, vx)
			raw.set_vel(2, vz)
			raw.set_dvel(0, vx)
			raw.set_dvel(2, vz)
		}
	}

	setMirrorGhost(id: number, ghost: boolean): void {
		if (this.asked) this.settleGround()
		const mirror = this.mirrors.get(id)
		if (mirror) mirror.ghost = ghost
	}

	setMirrorPhasing(id: number, phasing: boolean): void {
		if (this.asked) this.settleGround()
		const mirror = this.mirrors.get(id)
		if (!mirror || !!mirror.phasing === phasing) return
		if (phasing) mirror.phasing = true
		else delete mirror.phasing
		const { raw } = mirror.agent
		raw.set_npos(0, phasing ? PARKED : mirror.anchorX)
		raw.set_npos(1, mirror.y)
		raw.set_npos(2, phasing ? PARKED : mirror.anchorZ)
	}

	removeMirror(id: number): void {
		if (this.asked) this.settleGround()
		const mirror = this.mirrors.get(id)
		if (!mirror) return
		this.crowd.removeAgent(mirror.agent)
		this.mirrors.delete(id)
	}

	/** The mirrors put on a crowd made anew, after its agents and in the order they were, as they stood */
	private remakeMirrors(): void {
		const mirrors = [...this.mirrors]
		this.mirrors.clear()
		for (const [id, { anchorX: x, y, anchorZ: z, vx, vz, radius, ghost, phasing }] of mirrors) {
			const mirror = this.mirrorAt({ x, z }, radius, ghost)
			this.mirrors.set(id, mirror)
			this.moveMirrorTo(mirror, { x, y, z, vx, vz })
			if (phasing) this.setMirrorPhasing(id, true)
		}
	}

	hasAgent(id: number): boolean {
		return this.agents.has(id)
	}

	setDestination(id: number, target: Vec2): boolean {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry) return false
		const snapped = this.closestPoint(target, 6)
		if (!snapped) return false
		this.wake(entry)
		if (!entry.target && !entry.ghost && !entry.phasing) this.setFlags(entry, DEFAULT_FLAGS)
		entry.target = snapped
		delete entry.way
		delete entry.veers
		this.led.add(id)
		return entry.agent.requestMoveTarget(this.toVec3(snapped))
	}

	/**
	 * Leads the agents with far to go. The crowd (Detour's) finds a near target at once, but a far one in a queue all
	 * agents share, a few steps a tick, and has them walk to the nearest point it knows of meanwhile: into the bend of
	 * a bay, against the wall they are to go round. A crowd sent off together turned round there half a minute later,
	 * and one sent again and again never did. So an agent whose path is not found at once has its whole way planned
	 * here, and is sent along it a stretch at a time
	 */
	private leadAll(searches: number): void {
		let left = searches
		for (const id of this.led) {
			const entry = this.agents.get(id)
			if (!entry?.target) {
				this.led.delete(id)
				continue
			}
			const { way } = entry
			if (!way) {
				if (!PLANNING.has(entry.agent.raw.targetState)) this.led.delete(id)
				else if (left > 0) left -= this.plan(id, entry, entry.target)
				continue
			}
			const x = entry.agent.raw.get_npos(0)
			const z = entry.agent.raw.get_npos(2)
			if (dist({ x, z }, way.stretch) > STRETCH / 2) continue
			// what was built or felled since may have changed the way
			if (way.version === this.changes) this.lead(id, entry, way, { x, z }, entry.target)
			else if (left > 0) left -= this.plan(id, entry, entry.target)
		}
	}

	/** Plans an agent's way to its target and sends it off along it. How many paths were looked for: none for a way another planned */
	private plan(id: number, entry: AgentEntry, target: Vec2): number {
		const at = { x: entry.agent.raw.get_npos(0), z: entry.agent.raw.get_npos(2) }
		if (this.waysVersion !== this.changes || this.ways.size >= WAYS_KEPT) this.ways.clear()
		this.waysVersion = this.changes
		const key = [at.x, at.z, target.x, target.z].map((v) => Math.floor(v / SHARED_WAY)).join()
		const known = this.ways.get(key)
		const corners = known ?? this.findPath(at, target)
		if (corners) this.ways.set(key, corners)
		// a way no longer than a stretch, or none (a target nobody can get to), is the crowd's to find
		if (!corners || lengthOf(corners) <= STRETCH) {
			this.led.delete(id)
			return known ? 0 : 1
		}
		entry.way = { corners, at: 1, stretch: at, version: this.changes }
		this.lead(id, entry, entry.way, at, target)
		return known ? 0 : 1
	}

	/** Sends an agent a stretch further along its way, or to its target once that is within a stretch */
	private lead(id: number, entry: AgentEntry, way: Way, from: Vec2, target: Vec2): void {
		const { corners } = way
		// the leg it is on: the one nearest it, of those within a stretch, so that it never skips to where the way comes back
		let nearest = Infinity
		let length = 0
		let last = from
		for (let i = way.at; i < corners.length && length < STRETCH; i++) {
			const off = distToSegment(from, corners[i - 1], corners[i])
			if (off < nearest) {
				nearest = off
				way.at = i
			}
			length += dist(last, corners[i])
			last = corners[i]
		}
		let left = STRETCH
		last = from
		for (let i = way.at; i < corners.length; i++) {
			const leg = dist(last, corners[i])
			if (leg > left) {
				const part = left / leg
				way.stretch = { x: last.x + (corners[i].x - last.x) * part, z: last.z + (corners[i].z - last.z) * part }
				entry.agent.requestMoveTarget(this.toVec3(way.stretch))
				return
			}
			left -= leg
			last = corners[i]
		}
		// the rest it finds itself; or, where the way planned ended short of it, has planned from here
		delete entry.way
		this.led.add(id)
		entry.agent.requestMoveTarget(this.toVec3(target))
	}

	clearDestination(id: number): void {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry) return
		if (entry.target && !entry.ghost && !entry.phasing) this.setFlags(entry, RESTING_FLAGS)
		entry.target = null
		delete entry.way
		delete entry.veers
		entry.agent.resetMoveTarget()
	}

	teleport(id: number, position: Vec2): void {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry) return
		const snapped = this.closestPoint(position, 8) ?? position
		delete entry.way
		this.led.delete(id)
		entry.agent.teleport(this.toVec3(snapped))
		entry.anchorX = snapped.x
		entry.anchorZ = snapped.z
		// a teleport wakes the agent in Detour's eyes: an anchored one goes on sleeping where it was put
		if (entry.anchored) entry.agent.raw.state = INVALID
	}

	setAnchored(id: number, anchored: boolean): void {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry || entry.anchored === anchored) return
		if (!anchored) {
			this.wake(entry)
			return
		}
		const { agent } = entry
		const { raw } = agent
		entry.anchored = true
		entry.anchorX = raw.get_npos(0)
		entry.anchorZ = raw.get_npos(2)
		if (entry.target && !entry.ghost && !entry.phasing) this.setFlags(entry, RESTING_FLAGS)
		entry.target = null
		delete entry.way
		delete entry.veers
		agent.resetMoveTarget()
		// it stops dead: the velocity others steer around, and the one read back, are both nothing
		for (let i = 0; i < 3; i++) raw.set_vel(i, 0)
		raw.state = INVALID
	}

	/** Lets an anchored agent go: walking again, from where it stood. Detour checks the ground under it on its next step */
	private wake(entry: AgentEntry): void {
		if (!entry.anchored) return
		entry.anchored = false
		entry.agent.raw.state = WALKING
	}

	setGhost(id: number, ghost: boolean): void {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry || entry.ghost === ghost) return
		entry.ghost = ghost
		// one that phases has nobody near it either way
		if (entry.phasing) return
		entry.flags = ghost ? GHOST_FLAGS : entry.target ? DEFAULT_FLAGS : RESTING_FLAGS
		entry.agent.updateParameters({
			updateFlags: entry.flags,
			// with no neighbours in range, a ghost is neither steered nor pushed by anyone
			collisionQueryRange: ghost ? 0.01 : entry.radius * 8
		})
	}

	setNimble(id: number, nimble: boolean): void {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry || !!entry.nimble === nimble) return
		if (nimble) entry.nimble = this.nimbles = true
		else {
			delete entry.nimble
			this.straighten(id, entry)
			if (!entry.ghost && !entry.phasing) this.setFlags(entry, entry.target ? DEFAULT_FLAGS : RESTING_FLAGS)
		}
	}

	/** Back on its own way after turning aside for somebody: sent to its target again */
	private straighten(id: number, entry: AgentEntry): void {
		if (!entry.veers) return
		delete entry.veers
		if (!entry.target) return
		this.led.add(id)
		entry.agent.requestMoveTarget(this.toVec3(entry.target))
	}

	setSpeed(id: number, speed: number): void {
		if (this.asked) this.settleGround()
		// what is held in place has to be able to brake: with nothing to change its pace by, it would glide on as it was
		this.agents.get(id)?.agent.updateParameters({ maxSpeed: speed, maxAcceleration: Math.max(speed * 10, BRAKING) })
	}

	saveAgent(id: number): AgentSave | undefined {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry) return undefined
		const { agent, radius, target, anchored, ghost } = entry
		const p = agent.position()
		const v = agent.velocity()
		return {
			x: p.x,
			z: p.z,
			vx: v.x,
			vz: v.z,
			radius,
			speed: agent.maxSpeed,
			acceleration: agent.maxAcceleration,
			target: target && { x: target.x, z: target.z },
			anchored,
			anchor: anchored ? { x: entry.anchorX, z: entry.anchorZ } : undefined,
			ghost,
			...(entry.phasing && { phasing: true }),
			...(entry.nimble && { nimble: true })
		}
	}

	reseat(agents: readonly (readonly [id: number, save: AgentSave])[]): void {
		if (this.asked) this.settleGround()
		// a crowd as a world just loaded has: the room it starts with, nobody in it, then each agent as the save has it
		const old = this.crowd
		this.maxAgents = this.firstMaxAgents
		this.crowd = crowdOf(this.navMesh, this.maxAgents, this.agentRadius, this.avoidance, !!this.ground)
		this.agents.clear()
		this.led.clear()
		this.ways.clear()
		// (the mirrors come back from their own navigations' seats: `SizedNavigation.reseat`)
		this.mirrors.clear()
		old.destroy()
		// and those that phase on a crowd of theirs made anew as the first comes back, as a loaded world's is
		this.phasers?.destroy()
		this.phasers = undefined
		for (const [id, save] of agents) this.restoreAgent(id, save)
	}

	restoreAgent(id: number, save: AgentSave): void {
		if (this.asked) this.settleGround()
		// made the way any agent is, then given back what it had: on the crowd of those that phase, where it does
		this.place(id, { x: save.x, z: save.z }, { radius: save.radius, speed: save.speed }, !!save.phasing)
		const entry = this.agents.get(id)!
		const { agent } = entry
		// it is added on the nearest walkable spot: put it where it was, to the last bit. An anchored one goes where it
		// holds its ground: that is where it stood, but for a hair in a save from before anchored agents slept
		const at = save.anchored ? (save.anchor ?? save) : save
		agent.teleport({ x: at.x, y: this.heightAt(at.x, at.z), z: at.z })
		entry.anchorX = at.x
		entry.anchorZ = at.z
		if (save.acceleration !== undefined) agent.updateParameters({ maxAcceleration: save.acceleration })
		this.setGhost(id, save.ghost)
		if (save.nimble) entry.nimble = this.nimbles = true
		if (save.target) this.setDestination(id, save.target)
		if (save.anchored) {
			this.setAnchored(id, true)
			return
		}
		// the crowd keeps velocity as three numbers: x, y and z
		agent.raw.set_vel(0, save.vx)
		agent.raw.set_vel(2, save.vz)
	}

	settle(version: number): void {
		this.drain()
		for (let i = 0; this.obstaclesDirty; i++) {
			if (i > 100000) throw new Error('Navigation: the obstacles never settled')
			this.obstaclesDirty = !this.updateTiles()
		}
		this.changes = version
		// an agent that was given somewhere to go heads straight there until its path has been looked for, which the
		// crowd does a few at a time: look for all of them now, with no time going by, so nothing moves meanwhile
		for (let i = 0; i < 1000 && [...this.agents.values()].some(({ agent }) => PLANNING.has(agent.raw.targetState)); i++) {
			this.crowd.update(0)
			this.phasers?.update(0)
			this.leadAll(Infinity)
		}
	}

	readAgent(id: number, out: AgentState): boolean {
		if (this.asked) this.settleGround()
		const entry = this.agents.get(id)
		if (!entry) return false
		// an anchored agent is asleep where it was anchored, and is answered from here: nothing of it is read from the crowd
		if (entry.anchored) {
			out.x = entry.anchorX
			out.z = entry.anchorZ
			out.vx = 0
			out.vz = 0
			out.cx = out.nx = entry.anchorX
			out.cz = out.nz = entry.anchorZ
			return true
		}
		// each read is a call into WebAssembly: only what is used, on the ground (x and z, never the height)
		const raw = entry.agent.raw
		out.x = raw.get_npos(0)
		out.z = raw.get_npos(2)
		out.vx = raw.get_vel(0)
		out.vz = raw.get_vel(2)
		if (entry.veers) {
			;[out.cx, out.cz, out.nx, out.nz] = entry.veers
			return true
		}
		// the corridor has no corners once the agent is nearly there
		const corners = raw.ncorners
		if (corners > 0) {
			out.cx = raw.get_cornerVerts(0)
			out.cz = raw.get_cornerVerts(2)
		} else {
			out.cx = raw.get_targetPos(0)
			out.cz = raw.get_targetPos(2)
		}
		if (corners > 1) {
			out.nx = raw.get_cornerVerts(3)
			out.nz = raw.get_cornerVerts(5)
		} else {
			out.nx = out.cx
			out.nz = out.cz
		}
		return true
	}

	update(dt: number): void {
		this.drain()
		if (this.obstaclesDirty) {
			for (let i = 0; i < 32; i++) {
				if (this.updateTiles()) {
					this.obstaclesDirty = false
					break
				}
			}
			this.changes++
		}

		if (this.walls === 'soft' || this.nimbles) this.steer()
		// anchored agents are asleep (INVALID), so Detour, which resolves overlaps symmetrically, does not move them: an
		// agent that walks into one is pushed off by half the overlap each pass, as ever, and the one that stands its
		// ground is not moved at all
		this.crowd.update(dt)
		// those that phase, after: on their own, where nobody is in their way and they in nobody's
		this.phasers?.update(dt)
		this.leadAll(WAYS_AN_UPDATE)
	}

	/** The flags an agent steers by, set on the crowd only where they change: one call into WebAssembly */
	private setFlags(entry: AgentEntry, flags: number): void {
		if (entry.flags === flags) return
		entry.flags = flags
		entry.agent.raw.params.updateFlags = flags
	}

	/**
	 * `walls: 'soft'`: an agent walking somewhere steers among velocities (obstacle avoidance) only while another agent
	 * (walking or standing, anchored too, not a ghost) is within its reach, its collision query range (eight of its
	 * radii); otherwise it follows its path, pushed apart from those near it (separation) but never slowed by a wall it
	 * touches. Read from where every agent is as the tick starts, in a grid of cells as large as the longest reach, so
	 * that a game loaded from a save steers as the game it was saved from (Detour's own lists of neighbours are of the
	 * tick before, and a crowd made anew has none). Whatever the walls, those that are nimble go their own way (`veer`)
	 */
	private steer(): void {
		// written over and cut to length, not emptied and pushed onto: emptied, an array gives up its room
		const near = this.near
		const ids = this.nearIds
		let count = 0
		let walking = 0
		let cell = 0
		for (const [id, entry] of this.agents) {
			if (entry.ghost || entry.phasing) {
				if (entry.veers) this.straighten(id, entry)
				continue
			}
			ids[count] = id
			near[count++] = entry
			if (entry.target && !entry.anchored) {
				walking++
				cell = Math.max(cell, entry.radius * 8)
			}
		}
		// and those of the other sizes, read as anchored ones are: from where they are kept
		if (walking > 0) for (const mirror of this.mirrors.values()) if (!mirror.ghost) near[count++] = mirror
		near.length = count
		if (walking === 0) return
		if (this.nearX.length < count) {
			this.nearX = new Float64Array(count * 2)
			this.nearZ = new Float64Array(count * 2)
			this.nearNext = new Int32Array(count * 2)
		}
		const xs = this.nearX
		const zs = this.nearZ
		const next = this.nearNext
		const heads = this.nearHeads
		heads.clear()
		for (let i = 0; i < count; i++) {
			const entry = near[i]
			if (entry.anchored) {
				xs[i] = entry.anchorX
				zs[i] = entry.anchorZ
			} else {
				xs[i] = entry.agent.raw.get_npos(0)
				zs[i] = entry.agent.raw.get_npos(2)
			}
			const key = Math.floor(xs[i] / cell) * 65536 + Math.floor(zs[i] / cell)
			next[i] = heads.get(key) ?? -1
			heads.set(key, i)
		}
		for (let i = 0; i < count; i++) {
			const entry = near[i]
			if (!entry.target || entry.anchored) continue
			if (entry.nimble) {
				this.veer(ids[i], entry, i, cell)
				continue
			}
			if (this.walls !== 'soft') continue
			const reach = entry.radius * 8
			const cx = Math.floor(xs[i] / cell)
			const cz = Math.floor(zs[i] / cell)
			let steers = false
			for (let dx = -1; dx <= 1 && !steers; dx++) {
				for (let dz = -1; dz <= 1 && !steers; dz++) {
					for (let j = heads.get((cx + dx) * 65536 + cz + dz) ?? -1; j >= 0; j = next[j]) {
						if (j === i) continue
						const ox = xs[j] - xs[i]
						const oz = zs[j] - zs[i]
						if (ox * ox + oz * oz < reach * reach) {
							steers = true
							break
						}
					}
				}
			}
			this.setFlags(entry, steers ? DEFAULT_FLAGS : RESTING_FLAGS)
		}
	}

	/**
	 * A nimble agent's way for this tick (`setNimble`), which is not the crowd's to choose: on along its own path while
	 * nobody will be in it within `VEER_AHEAD`; otherwise at its full speed the way that turns least off it, and least
	 * off how it goes now, of those nobody is in, or is in latest. Worked out from where everyone is and how they go, so
	 * that a game loaded from a save goes as the one it was saved from
	 */
	private veer(id: number, entry: AgentEntry, i: number, cell: number): void {
		this.setFlags(entry, GHOST_FLAGS)
		const { near, nearX: xs, nearZ: zs, nearNext: next, nearHeads: heads, round } = this
		const { raw } = entry.agent
		const x = xs[i]
		const z = zs[i]
		const target = entry.target!
		const speed = entry.agent.maxSpeed
		const reach = Math.min(entry.radius * 8, cell)
		const left = hypot(target.x - x, target.z - z)
		round.length = 0
		const cx = Math.floor(x / cell)
		const cz = Math.floor(z / cell)
		if (speed > 0)
			for (let dx = -1; dx <= 1; dx++)
				for (let dz = -1; dz <= 1; dz++)
					for (let j = heads.get((cx + dx) * 65536 + cz + dz) ?? -1; j >= 0; j = next[j]) {
						if (j === i) continue
						const other = near[j]
						const ox = xs[j] - x
						const oz = zs[j] - z
						const room = entry.radius + other.radius + VEER_ROOM
						const far = hypot(ox, oz)
						// (who stands where it is going is who it goes to)
						if (far - room > reach || far - room > left || hypot(xs[j] - target.x, zs[j] - target.z) < room) continue
						const mirror = other as unknown as Mirror
						const walks = !('vx' in other)
						const vx = walks ? (other.anchored ? 0 : other.agent.raw.get_vel(0)) : mirror.vx
						const vz = walks ? (other.anchored ? 0 : other.agent.raw.get_vel(2)) : mirror.vz
						round.push(ox, oz, vx, vz, room)
					}
		if (!round.length) return this.straighten(id, entry)
		// its own way from here: the crowd knows none while it is turned aside
		const path = this.findPath({ x, z }, target)
		let at = 1
		while (path && at < path.length - 1 && hypot(path[at].x - x, path[at].z - z) < 0.3) at++
		const corner = path?.[at] ?? target
		const length = hypot(corner.x - x, corner.z - z)
		if (length < 0.05) return this.straighten(id, entry)
		const ax = (corner.x - x) / length
		const az = (corner.z - z) / length
		const within = Math.min(VEER_AHEAD, left / speed)
		if (touches(round, ax * speed, az * speed, within) >= 1) return this.straighten(id, entry)
		const vx = raw.get_vel(0)
		const vz = raw.get_vel(2)
		const going = hypot(vx, vz)
		const ways = VEERS.map((turn) => {
			const s = sin(turn)
			const c = cos(turn)
			const hx = ax * c - az * s
			const hz = az * c + ax * s
			const soon = touches(round, hx * speed, hz * speed, within)
			const same = going > speed * 0.2 ? (hx * vx + hz * vz) / going : 1
			return { hx, hz, soon, cost: Math.abs(turn) / Math.PI + (1 - soon) * VEER_TOUCH + ((1 - same) / 2) * VEER_KEEP }
		}).sort((a, b) => a.cost - b.cost)
		const open = (ahead: number) => (way: { hx: number; hz: number }) => {
			const point = { x: x + way.hx * ahead, z: z + way.hz * ahead }
			const ground = this.closestPoint(point, 0.5)
			return !!ground && dist(ground, point) < 0.05
		}
		const way = ways.find(open(Math.min(0.9, length)))
		// (walls to every hand: along its own way, which the crowd finds between them)
		if (!way) return this.straighten(id, entry)
		// boxed in, it does not push its way through: it stops against them, as near as it gets
		const pace = speed * Math.min(Math.max((way.soon * within) / 0.12, 0.08), 1)
		const on = path?.[at + 1] ?? corner
		entry.veers = [corner.x, corner.z, on.x, on.z]
		delete entry.way
		entry.agent.requestMoveVelocity({ x: way.hx * pace, y: 0, z: way.hz * pace })
	}

	addObstacle(key: number, rect: Rect): boolean {
		if (this.asked) this.settleGround()
		this.removeObstacle(key)
		if (this.obstacles.size >= this.maxObstacles) return false
		const y = this.terrain.heightAt(rect.x, rect.z)
		// obstacles carve their exact shape, so grow them by the agent radius like the rest of the navmesh
		const half = { x: rect.hw + this.agentRadius, y: 4, z: rect.hd + this.agentRadius }
		this.makeRoom(rect.x, rect.z, half.x, half.z)
		const result = this.tileCache.addBoxObstacle({ x: rect.x, y, z: rect.z }, half, 0)
		// out of room, or of requests queued: not in the way, and said by the false, never thrown in the middle of a tick
		if (!result.success) return false
		this.obstacles.set(key, result.obstacle)
		// the columns made alone it is about are made again from their layers, with it, once the whole's is done
		if (this.overridden) {
			this.indexObstacle(key, result.obstacle, true)
			for (const column of this.columnsOf(rect.x, rect.z, half.x, half.z)) this.requested.add(column)
		}
		this.flushObstacles()
		return true
	}

	/**
	 * Holds obstacles back (true) or lets them go (false): while held, a request to put one down or take one up waits in
	 * the tile cache, and they are made into tiles together when let go or at the first thing asked of the navigation
	 * before that, each tile once however many obstacles are on it. The same tiles come of it as of making them one by
	 * one: a wooded tile is made once, not once a tree (RV42). The version goes up for each obstacle all the same
	 */
	holdObstacles(hold: boolean): void {
		if (this.asked) this.settleGround()
		if (this.holding === hold) return
		this.holding = hold
		if (!hold) return this.drain()
		// a batch starts from a tile cache with nothing queued: what was asked before is made first, and the next update
		// still says the ground changed, as it would have
		if (this.obstaclesDirty) {
			this.held = 1
			this.drain()
			this.obstaclesDirty = true
		}
	}

	/**
	 * Makes room for one more held request, of an obstacle at (x, z) of these half sizes: the ones held are made into
	 * tiles first when the tile cache would take no more of them (Detour queues 64), or when their tiles together would
	 * be more than it makes again from one batch (64, past which it leaves the rest as they were)
	 */
	private makeRoom(x: number, z: number, hw: number, hd: number): void {
		if (!this.holding) return
		const columns = this.columnsOf(x, z, hw, hd)
		let more = 0
		for (const column of columns) if (!this.heldColumns.has(column)) more++
		if (this.held + 1 > MAX_REQUESTS || this.heldColumns.size + more > MAX_HELD_COLUMNS) this.drain()
		for (const column of columns) this.heldColumns.add(column)
	}

	/**
	 * The columns of the tile grid an obstacle touches, or more: Detour takes a box obstacle's bounds as a square 1.41 times
	 * its longer half side about its middle, here 1.5 times, so that rounding never leaves one out. More, then, and not
	 * Detour's own test (which also weighs each layer's walkable cells and heights): what is done with a column here holds
	 * for one the obstacle does not touch (`buildColumn` makes every layer of it however that falls out)
	 */
	private columnsOf(x: number, z: number, hw: number, hd: number): number[] {
		const { size, originX, originZ } = this.tiles
		const reach = 1.5 * Math.max(hw, hd)
		const x0 = Math.floor((x - reach - originX) / size)
		const x1 = Math.floor((x + reach - originX) / size)
		const z0 = Math.floor((z - reach - originZ) / size)
		const z1 = Math.floor((z + reach - originZ) / size)
		const columns: number[] = []
		for (let tx = x0; tx <= x1; tx++) for (let tz = z0; tz <= z1; tz++) columns.push(tx * 65536 + tz)
		return columns
	}

	/** Every held request made into tiles: the tile cache up to date */
	private drain(): void {
		// what the ground's changes asked first, as it would have been done before anything after them
		if (this.asked) this.settleGround()
		if (!this.held) return
		this.held = 0
		this.heldColumns.clear()
		for (let i = 0; !this.updateTiles(); i++) {
			if (i > 100000) throw new Error('Navigation: the obstacles never settled')
		}
		this.obstaclesDirty = false
	}

	obstacleRoom(): number {
		return this.maxObstacles - this.obstacles.size
	}

	removeObstacle(key: number): void {
		if (this.asked) this.settleGround()
		const obstacle = this.obstacles.get(key)
		if (!obstacle) return
		if (this.holding && obstacle.type === 'box') {
			const { position, halfExtents } = obstacle
			this.makeRoom(position.x, position.z, halfExtents.x, halfExtents.z)
		}
		this.tileCache.removeObstacle(obstacle)
		this.obstacles.delete(key)
		// the columns made alone it was about are made again from their layers, without it, once the whole's is done
		if (this.overridden && obstacle.type === 'box') {
			this.indexObstacle(key, obstacle, false)
			const { position, halfExtents } = obstacle
			for (const column of this.columnsOf(position.x, position.z, halfExtents.x, halfExtents.z)) this.requested.add(column)
		}
		this.flushObstacles()
	}

	/**
	 * The tile cache only queues a limited number of requests, so process them as they come: but while they are held
	 * (`holdObstacles`), when they wait to be made into tiles together
	 */
	private flushObstacles(): void {
		if (this.holding) this.held++
		else this.obstaclesDirty = !this.updateTiles()
		this.changes++
	}

	closestPoint(point: Vec2, searchRadius = 4): Vec2 | null {
		this.drain()
		const query = this.closestQuery
		query.halfExtents.x = searchRadius
		query.halfExtents.z = searchRadius
		// (looked for far off, it may lie far below as well: from the top of the mountains round a map)
		query.halfExtents.y = Math.max(8, searchRadius)
		const result = this.query.findClosestPoint(this.toVec3(point), query)
		if (!result.success || result.polyRef === 0) return null
		return { x: result.point.x, z: result.point.z }
	}

	findPath(from: Vec2, to: Vec2): Vec2[] | null {
		this.drain()
		const result = this.query.computePath(this.toVec3(from), this.toVec3(to, this.scratchEnd))
		if (!result.success || result.path.length === 0) return null
		return result.path.map((p) => ({ x: p.x, z: p.z }))
	}

	debugGeometry(): NavDebugGeometry {
		this.drain()
		const drawer = new DebugDrawerUtils()
		const primitives = drawer.drawNavMesh(this.navMesh)
		const triangles: number[] = []
		const lines: number[] = []
		for (const primitive of primitives) {
			const target = primitive.type === 'tris' ? triangles : primitive.type === 'lines' ? lines : null
			if (!target) continue
			for (const v of primitive.vertices) target.push(v[0], v[1], v[2])
		}
		drawer.dispose()
		return { triangles: new Float32Array(triangles), lines: new Float32Array(lines) }
	}

	dispose(): void {
		this.asked = undefined
		this.dropOverridden()
		this.crowd.destroy()
		this.phasers?.destroy()
		this.query.destroy()
		this.tileCache.destroy()
		this.navMesh.destroy()
		// what the tile cache made its tiles with: the module keeps every one of its objects until it is destroyed, and
		// the process with its slow ground (`speedAt`), the world's registry and through it the world that ended
		for (const each of this.owned) {
			const raw = each instanceof TileCacheMeshProcess ? each.raw : each
			if (raw) Raw.destroy(raw)
		}
		this.owned = []
		this.agents.clear()
		this.mirrors.clear()
		this.obstacles.clear()
	}
}
