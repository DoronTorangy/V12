import type { Rect, Vec2 } from '#engine/math'

export interface AgentParams {
	radius: number
	speed: number
	/** Moves through the air, where only other flyers are in the way */
	flying?: boolean
	/** Goes on deep water only, where only other boats are in the way */
	naval?: boolean
}

export interface AgentState {
	x: number
	z: number
	vx: number
	vz: number
	/** Next corner of the path, where the agent is heading right now. The destination itself when nothing is in the way */
	cx: number
	cz: number
	/** The corner after that, where it heads next: the destination itself when the next corner is the last, or there is none */
	nx: number
	nz: number
}

/**
 * An agent as it is right now, for a save: where it is, how fast it goes, where to, and how it behaves
 *
 * @beta
 */
export interface AgentSave {
	/** Where the agent is on the map's x axis, in cells */
	x: number
	/** Where the agent is on the map's z axis, in cells */
	z: number
	/** Its velocity along x, in cells per second */
	vx: number
	/** Its velocity along z, in cells per second */
	vz: number
	/** Its radius, in cells */
	radius: number
	/** How fast it goes, in cells per second */
	speed: number
	/** How fast it gets up to speed, where that is not what follows from the speed */
	acceleration?: number
	/** Whether it flies, over what blocks the ground */
	flying?: boolean
	/** Whether it sails, on deep water instead of the ground */
	naval?: boolean
	/** Where it was sent, snapped to where it can go. Null when it was not */
	target: Vec2 | null
	/** Whether it holds its ground, so that others walk around it */
	anchored: boolean
	/** Where an anchored agent holds its ground */
	anchor?: Vec2
	/** Whether it ignores other agents */
	ghost: boolean
	/** Whether it walks through every other agent and they through it (`Navigation.setPhasing`) */
	phasing?: boolean
	/** Whether it goes round others at its full speed (`Navigation.setNimble`) */
	nimble?: boolean
}

/**
 * A mesh of the navigation, for drawing: `triangles` and `lines` of it
 *
 * @beta
 */
export interface NavDebugGeometry {
	/** xyz triples, 3 vertices per triangle */
	triangles: Float32Array
	/** xyz triples, 2 vertices per line */
	lines: Float32Array
}

/**
 * A part of the ground, in cells: the first cell, and how many across and down (what `World.reshapeGround` changed,
 * as its `TerrainPatch` says)
 *
 * @beta
 */
export interface CellArea {
	/** The first cell on the x axis */
	x: number
	/** The first cell on the z axis */
	z: number
	/** How many cells across */
	width: number
	/** How many cells down */
	depth: number
}

/**
 * Pathfinding and local avoidance. The simulation only talks to this interface,
 * so the backing implementation can be replaced without touching game logic.
 *
 * @beta
 */
export interface Navigation {
	/** Bumped whenever walkable space changes (obstacles added or removed) */
	readonly version: number

	/** Puts an agent in the crowd by its id (the entity's), at a position and with its radius, speed and the like */
	addAgent(id: number, position: Vec2, params: AgentParams): void
	/** Takes the agent out of the crowd */
	removeAgent(id: number): void
	/** Whether an agent by this id is in the crowd */
	hasAgent(id: number): boolean
	/** Path towards `target`. The target is snapped to walkable space; returns false when nothing walkable is near it. */
	setDestination(id: number, target: Vec2): boolean
	/** Forgets where the agent was sent; it stops where it is */
	clearDestination(id: number): void
	/** Moves the agent to the position at once, without a walk */
	teleport(id: number, position: Vec2): void
	/** Anchored agents hold their ground: others have to walk around them instead of shoving them away. */
	setAnchored(id: number, anchored: boolean): void
	/** Ghost agents ignore other agents (used by workers hauling resources). */
	setGhost(id: number, ghost: boolean): void
	/**
	 * An agent that phases walks through every other agent and every other through it: neither steers round nor pushes
	 * the other (`BuffDef.phasing`). What blocks the ground (walls, cliffs, obstacles) still stops it. A navigation
	 * without it has the agent a ghost instead (`setGhost`), which others may still push aside
	 */
	setPhasing?(id: number, phasing: boolean): void
	/**
	 * A nimble agent goes round the others at its full speed: it turns aside early for who will be in its way, as they go
	 * and not as they stand, does not slow down for who will not, and slides along who it touches. Only boxed in does it
	 * stop. It walks through nobody. A navigation without it steers the agent as any other
	 */
	setNimble?(id: number, nimble: boolean): void
	/** Changes how fast the agent goes, in cells per second */
	setSpeed(id: number, speed: number): void
	/** Writes the agent's position, velocity and next corners into `out`; returns false when there is no such agent */
	readAgent(id: number, out: AgentState): boolean
	/** What a save needs of an agent, or undefined when there is none of that id */
	saveAgent(id: number): AgentSave | undefined
	/**
	 * Puts an agent back as it was saved. As close as it gets: the path it follows is looked for again,
	 * so what it does next can differ a little from what the agent that was saved would have done
	 */
	restoreAgent(id: number, save: AgentSave): void
	/**
	 * Puts the agents back as loading a save puts them (determinism D2): those given and no others, in that order, each
	 * as `restoreAgent` puts it, on a crowd made anew. A save does this to the world it is taken of, so the game that
	 * was saved and the game loaded from it go on from the same crowd, to the last bit
	 */
	reseat(agents: readonly (readonly [id: number, save: AgentSave])[]): void
	/** After a load: brings walkable space up to date with the obstacles put back, and takes on the version it had */
	settle(version: number): void

	/** Steps the crowd by `dt` seconds: agents follow their paths and steer around each other */
	update(dt: number): void

	/**
	 * Something that blocks the way, a building or a shut gate. False when there is no room for another (see
	 * `obstacleRoom`): it is then not in the way, and never thrown over in the middle of a tick
	 */
	addObstacle(key: number, rect: Rect): boolean
	/** Takes the obstacle with this key out of the way, opening the ground it covered */
	removeObstacle(key: number): void
	/** How many more obstacles there is room for: what placing a building is refused over, before it is placed */
	obstacleRoom(): number
	/**
	 * Many obstacles are put down at once, as a load puts back every structure: while held (true), what they change of
	 * walkable space waits, and is made once (each piece of ground once, however many obstacles are on it) when let go
	 * (false) or at the first thing asked of the navigation before that. What comes out is the same as putting them
	 * down one by one; only the work is less. Nothing where a navigation has nothing to hold
	 */
	holdObstacles?(hold: boolean): void

	/**
	 * Whether two agents are in each other's way: on the same crowd, so that each steers around the other and neither
	 * walks through. Agents of different layers (ground, air, water) are not; those of different sizes where the ground
	 * is cut for several are (`SizedNavigation`). Taken as yes where a navigation does not say
	 */
	sameCrowd?(a: number, b: number): boolean

	/** Closest walkable point, or null when there is none within `searchRadius`. */
	closestPoint(point: Vec2, searchRadius?: number): Vec2 | null
	/** Finds a path between two points over walkable space, as a list of corners; null when there is none */
	findPath(from: Vec2, to: Vec2): Vec2[] | null

	/**
	 * A layer of cells that slows one on foot changed on these cells (`World.setCells`): what a path weighs there is
	 * made again (EN2), as a navigation cut now of the ground as it is would weigh it, so a world loaded from a save made
	 * after plays out the same. `walkability`: the change may have made cells walkable or not (a layer with a thicket
	 * among its values, `FoliageStyleDef.walkable`), which the ways keep their distance from beyond the cells' own part of
	 * the navigation. Nothing where a navigation weighs no ground
	 */
	groundChanged?(cells: readonly number[], walkability?: boolean): void

	/**
	 * The ground it is a navigation of was reshaped (`World.reshapeGround`): cut again from it as it is now, what is in
	 * the way and every agent kept as they were. Told the part that changed (`area`), it may cut again only what that
	 * part reaches. False where it will not be (a navigation of no ground); one that cannot be cut of the ground as it is
	 * now is left as it was. A navigation may do it, and `groundChanged`, later than asked, all together, as long as
	 * nothing asked of it before then sees the ground as it was (`settleGround`)
	 */
	reshape?(area?: CellArea): boolean

	/**
	 * Does now what the ground's changes asked of it and it has not done yet (`groundChanged`, `reshape`): the world asks
	 * it as each tick ends, so that a tick's changes of the ground are done together, once, and none is left over for
	 * after the tick (a save, a screen). Nothing where a navigation does them at once
	 */
	settleGround?(): void

	/** Gives the navigation mesh as triangles and lines, for the debug view */
	debugGeometry(): NavDebugGeometry
	/** Frees the navigation and its crowd; it is not used after */
	dispose(): void
}

/**
 * Where an agent is and how fast it goes, as one crowd tells another of it (`AgentMirrors`)
 *
 * @beta
 */
export interface AgentMotion {
	x: number
	y: number
	z: number
	vx: number
	vz: number
}

/**
 * What a navigation of one size does for `SizedNavigation`: has agents of its other sizes stand in its crowd as
 * mirrors. A mirror is steered round and pushed against as any agent is, but it never moves by itself: it is where it
 * was last told, and pushes without being pushed, as an anchored agent does
 *
 * @beta
 */
export interface AgentMirrors {
	readMotion(id: number, out: AgentMotion): boolean
	addMirror(id: number, motion: AgentMotion, radius: number, ghost: boolean): void
	moveMirror(id: number, motion: AgentMotion): void
	setMirrorGhost(id: number, ghost: boolean): void
	/** The agent of a mirror phases (`Navigation.setPhasing`): its mirror is in nobody's way meanwhile */
	setMirrorPhasing?(id: number, phasing: boolean): void
	removeMirror(id: number): void
}
