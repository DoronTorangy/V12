import type { Rect, Vec2 } from '#engine/math'
import type { AgentParams, AgentSave, AgentState, CellArea, NavDebugGeometry, Navigation } from './navigation'
import { hypot } from '#engine/exactMath'

interface Flyer {
	id: number
	x: number
	z: number
	vx: number
	vz: number
	radius: number
	speed: number
	target: Vec2 | null
	anchored: boolean
	ghost: boolean
	/** It phases (`setPhasing`): pushes nobody and is pushed by nobody, as a ghost */
	phasing?: boolean
}

/** How hard flyers that overlap push each other apart, in units per second per unit of overlap */
const SEPARATION = 6
/** Seconds a flyer takes to get up to speed or to turn around */
const INERTIA = 0.15
/** A cell's key is its column times this, plus its row: room for a map's cells however small they are */
const CELL_ROW = 1 << 20

/**
 * Where flyers move. There is nothing in the way up there but other flyers and the edge of the map,
 * so they go straight to where they are sent and only keep from flying inside one another.
 */
export class AirNavigation implements Navigation {
	readonly version = 0
	private readonly flyers = new Map<number, Flyer>()

	constructor(
		private readonly width: number,
		private readonly depth: number
	) {}

	private inside(point: Vec2): Vec2 {
		return { x: Math.min(Math.max(point.x, 0.5), this.width - 0.5), z: Math.min(Math.max(point.z, 0.5), this.depth - 0.5) }
	}

	addAgent(id: number, position: Vec2, params: AgentParams): void {
		const { x, z } = this.inside(position)
		this.flyers.set(id, { id, x, z, vx: 0, vz: 0, radius: params.radius, speed: params.speed, target: null, anchored: false, ghost: false })
	}

	removeAgent(id: number): void {
		this.flyers.delete(id)
	}

	saveAgent(id: number): AgentSave | undefined {
		const flyer = this.flyers.get(id)
		if (!flyer) return undefined
		const { x, z, vx, vz, radius, speed, target, anchored, ghost, phasing } = flyer
		return { x, z, vx, vz, radius, speed, flying: true, target: target && { x: target.x, z: target.z }, anchored, ghost, ...(phasing && { phasing }) }
	}

	reseat(agents: readonly (readonly [id: number, save: AgentSave])[]): void {
		// flyers are gone through in the order they came: the save's, as a world loaded from it has them
		this.flyers.clear()
		for (const [id, save] of agents) this.restoreAgent(id, save)
	}

	// up here nothing is worked out ahead, so a flyer comes back exactly as it was
	restoreAgent(id: number, save: AgentSave): void {
		const { x, z, vx, vz, radius, speed, target, anchored, ghost, phasing } = save
		this.flyers.set(id, {
			id,
			x,
			z,
			vx,
			vz,
			radius,
			speed,
			target: target && { x: target.x, z: target.z },
			anchored,
			ghost,
			...(phasing && { phasing })
		})
	}

	settle(): void {}

	hasAgent(id: number): boolean {
		return this.flyers.has(id)
	}

	setDestination(id: number, target: Vec2): boolean {
		const flyer = this.flyers.get(id)
		if (!flyer) return false
		flyer.target = this.inside(target)
		flyer.anchored = false
		return true
	}

	clearDestination(id: number): void {
		const flyer = this.flyers.get(id)
		if (flyer) flyer.target = null
	}

	teleport(id: number, position: Vec2): void {
		const flyer = this.flyers.get(id)
		if (!flyer) return
		const { x, z } = this.inside(position)
		flyer.x = x
		flyer.z = z
	}

	setAnchored(id: number, anchored: boolean): void {
		const flyer = this.flyers.get(id)
		if (!flyer) return
		flyer.anchored = anchored
		if (anchored) flyer.target = null
	}

	setGhost(id: number, ghost: boolean): void {
		const flyer = this.flyers.get(id)
		if (flyer) flyer.ghost = ghost
	}

	setPhasing(id: number, phasing: boolean): void {
		const flyer = this.flyers.get(id)
		if (!flyer) return
		if (phasing) flyer.phasing = true
		else delete flyer.phasing
	}

	setSpeed(id: number, speed: number): void {
		const flyer = this.flyers.get(id)
		if (flyer) flyer.speed = speed
	}

	readAgent(id: number, out: AgentState): boolean {
		const flyer = this.flyers.get(id)
		if (!flyer) return false
		out.x = flyer.x
		out.z = flyer.z
		out.vx = flyer.vx
		out.vz = flyer.vz
		// nothing to go around up here
		out.cx = out.nx = flyer.target?.x ?? flyer.x
		out.cz = out.nz = flyer.target?.z ?? flyer.z
		return true
	}

	update(dt: number): void {
		const flyers = [...this.flyers.values()]
		const blend = Math.min(dt / INERTIA, 1)
		const cells = this.cellsOf(flyers)
		const near: number[] = []
		for (let i = 0; i < flyers.length; i++) {
			const flyer = flyers[i]
			let wantX = 0
			let wantZ = 0
			if (flyer.target && !flyer.anchored) {
				const dx = flyer.target.x - flyer.x
				const dz = flyer.target.z - flyer.z
				const distance = hypot(dx, dz)
				if (distance > 1e-4) {
					// no faster than it takes to get there in this tick
					const speed = Math.min(flyer.speed, distance / dt)
					wantX = (dx / distance) * speed
					wantZ = (dz / distance) * speed
				}
			}
			if (!flyer.anchored && !flyer.ghost && !flyer.phasing) {
				// those in the cells about it, in the order they came, as going through them all adds them up (RV42)
				near.length = 0
				const cx = Math.floor(flyer.x / cells.size)
				const cz = Math.floor(flyer.z / cells.size)
				for (let x = cx - 1; x <= cx + 1; x++) {
					for (let z = cz - 1; z <= cz + 1; z++) {
						const cell = cells.of.get(x * CELL_ROW + z)
						if (cell) for (const j of cell) near.push(j)
					}
				}
				near.sort((a, b) => a - b)
				for (const j of near) {
					const other = flyers[j]
					if (other === flyer) continue
					const dx = flyer.x - other.x
					const dz = flyer.z - other.z
					const reach = flyer.radius + other.radius
					const distance = hypot(dx, dz)
					if (distance >= reach) continue
					const push = (reach - distance) * SEPARATION
					// right on top of each other: apart along a line that is the same every time
					const nx = distance > 1e-4 ? dx / distance : flyer.id < other.id ? 1 : -1
					const nz = distance > 1e-4 ? dz / distance : 0
					wantX += nx * push
					wantZ += nz * push
				}
			}
			flyer.vx += (wantX - flyer.vx) * blend
			flyer.vz += (wantZ - flyer.vz) * blend
		}
		for (const flyer of flyers) {
			if (flyer.anchored) {
				flyer.vx = flyer.vz = 0
				continue
			}
			const { x, z } = this.inside({ x: flyer.x + flyer.vx * dt, z: flyer.z + flyer.vz * dt })
			flyer.x = x
			flyer.z = z
		}
	}

	/**
	 * The flyers that push (all but ghosts), by cells twice the widest one's radius across: two that overlap are in the
	 * same cell or next to each other, so each looks at its own cell and the eight about it, not at every flyer
	 */
	private cellsOf(flyers: readonly Flyer[]): { size: number; of: Map<number, number[]> } {
		let widest = 0
		for (const flyer of flyers) if (!flyer.ghost && !flyer.phasing) widest = Math.max(widest, flyer.radius)
		// a hair more, so that rounding never puts two that touch two cells apart
		const size = widest * 2 * 1.001 + 1e-6
		const of = new Map<number, number[]>()
		for (let i = 0; i < flyers.length; i++) {
			const flyer = flyers[i]
			if (flyer.ghost || flyer.phasing) continue
			const key = Math.floor(flyer.x / size) * CELL_ROW + Math.floor(flyer.z / size)
			const cell = of.get(key)
			if (cell) cell.push(i)
			else of.set(key, [i])
		}
		return { size, of }
	}

	addObstacle(_key: number, _rect: Rect): boolean {
		return true
	}

	obstacleRoom(): number {
		return Infinity
	}

	removeObstacle(_key: number): void {}

	closestPoint(point: Vec2): Vec2 {
		return this.inside(point)
	}

	findPath(from: Vec2, to: Vec2): Vec2[] {
		return [this.inside(from), this.inside(to)]
	}

	debugGeometry(): NavDebugGeometry {
		return { triangles: new Float32Array(0), lines: new Float32Array(0) }
	}

	dispose(): void {
		this.flyers.clear()
	}
}

/** How far from the water a boat sent onto land still finds the water nearest where it was sent */
const NAVAL_REACH = 40

/**
 * The ground, the air and the water as one: agents are told apart when they are added and find their own layer from
 * then on. Everything that is not about an agent, like obstacles and looking for walkable ground, is about the ground.
 * Boats go on the ground where the map has no water to go on (`water` is left out)
 */
export class LayeredNavigation implements Navigation {
	private readonly flying = new Set<number>()
	private readonly naval = new Set<number>()

	constructor(
		readonly ground: Navigation,
		readonly air: Navigation,
		readonly water?: Navigation
	) {}

	get version(): number {
		return this.ground.version
	}

	private of(id: number): Navigation {
		return this.flying.has(id) ? this.air : this.naval.has(id) && this.water ? this.water : this.ground
	}

	/** The layer of a kind of agent: for finding where one can be put */
	layer(kind: { flying?: boolean; naval?: boolean }): Navigation {
		return kind.flying ? this.air : kind.naval && this.water ? this.water : this.ground
	}

	addAgent(id: number, position: Vec2, params: AgentParams): void {
		this.removeAgent(id)
		if (params.flying) this.flying.add(id)
		else if (params.naval) this.naval.add(id)
		this.of(id).addAgent(id, position, params)
	}

	removeAgent(id: number): void {
		this.of(id).removeAgent(id)
		this.flying.delete(id)
		this.naval.delete(id)
	}

	hasAgent(id: number): boolean {
		return this.of(id).hasAgent(id)
	}

	setDestination(id: number, target: Vec2): boolean {
		const layer = this.of(id)
		// a boat sent onto land goes to the water nearest it
		if (this.naval.has(id) && layer === this.water) return layer.setDestination(id, layer.closestPoint(target, NAVAL_REACH) ?? target)
		return layer.setDestination(id, target)
	}

	clearDestination(id: number): void {
		this.of(id).clearDestination(id)
	}

	teleport(id: number, position: Vec2): void {
		this.of(id).teleport(id, position)
	}

	setAnchored(id: number, anchored: boolean): void {
		this.of(id).setAnchored(id, anchored)
	}

	setGhost(id: number, ghost: boolean): void {
		this.of(id).setGhost(id, ghost)
	}

	setPhasing(id: number, phasing: boolean): void {
		const layer = this.of(id)
		if (layer.setPhasing) layer.setPhasing(id, phasing)
		else layer.setGhost(id, phasing)
	}

	setNimble(id: number, nimble: boolean): void {
		this.of(id).setNimble?.(id, nimble)
	}

	setSpeed(id: number, speed: number): void {
		this.of(id).setSpeed(id, speed)
	}

	readAgent(id: number, out: AgentState): boolean {
		return this.of(id).readAgent(id, out)
	}

	saveAgent(id: number): AgentSave | undefined {
		const save = this.of(id).saveAgent(id)
		return save && { ...save, flying: this.flying.has(id) || undefined, naval: this.naval.has(id) || undefined }
	}

	restoreAgent(id: number, save: AgentSave): void {
		this.removeAgent(id)
		if (save.flying) this.flying.add(id)
		else if (save.naval) this.naval.add(id)
		this.of(id).restoreAgent(id, save)
	}

	reseat(agents: readonly (readonly [id: number, save: AgentSave])[]): void {
		// each layer anew, with the agents of it in the save's order; who flies and who sails as the save says
		this.flying.clear()
		this.naval.clear()
		for (const [id, save] of agents) {
			if (save.flying) this.flying.add(id)
			else if (save.naval) this.naval.add(id)
		}
		// a boat where there is no water layer goes on the ground's, as `of` puts it
		const sails = (save: AgentSave) => !save.flying && !!save.naval && !!this.water
		this.ground.reseat(agents.filter(([, save]) => !save.flying && !sails(save)))
		this.air.reseat(agents.filter(([, save]) => !!save.flying))
		this.water?.reseat(agents.filter(([, save]) => sails(save)))
	}

	settle(version: number): void {
		this.ground.settle(version)
		this.air.settle(version)
		this.water?.settle(version)
	}

	/** Slow ground is the ground's: what flies or sails goes at one speed (EN2) */
	groundChanged(cells: readonly number[], walkability?: boolean): void {
		this.ground.groundChanged?.(cells, walkability)
	}

	/** The ground's and the water's cut again of the ground as it is now: what flies goes over it all the same */
	reshape(area?: CellArea): boolean {
		const ground = !!this.ground.reshape?.(area)
		const water = !!this.water?.reshape?.(area)
		return ground || water
	}

	/** What the ground's changes asked of the ground's and the water's navigations done now */
	settleGround(): void {
		this.ground.settleGround?.()
		this.water?.settleGround?.()
	}

	update(dt: number): void {
		this.ground.update(dt)
		this.air.update(dt)
		this.water?.update(dt)
	}

	addObstacle(key: number, rect: Rect): boolean {
		return this.ground.addObstacle(key, rect)
	}

	obstacleRoom(): number {
		return this.ground.obstacleRoom()
	}

	holdObstacles(hold: boolean): void {
		this.ground.holdObstacles?.(hold)
	}

	removeObstacle(key: number): void {
		this.ground.removeObstacle(key)
	}

	sameCrowd(a: number, b: number): boolean {
		const layer = this.of(a)
		if (layer !== this.of(b)) return false
		return layer.sameCrowd?.(a, b) ?? true
	}

	closestPoint(point: Vec2, searchRadius?: number): Vec2 | null {
		return this.ground.closestPoint(point, searchRadius)
	}

	findPath(from: Vec2, to: Vec2): Vec2[] | null {
		return this.ground.findPath(from, to)
	}

	debugGeometry(): NavDebugGeometry {
		return this.ground.debugGeometry()
	}

	dispose(): void {
		this.ground.dispose()
		this.air.dispose()
		this.water?.dispose()
	}
}
