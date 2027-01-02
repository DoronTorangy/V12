import type { Rect, Vec2 } from '#engine/math'
import type { AgentMirrors, AgentMotion, AgentParams, AgentSave, AgentState, CellArea, NavDebugGeometry, Navigation } from './navigation'

/**
 * The ground cut for units of several sizes (S38): a navigation for each, an agent on the one for the biggest size it
 * is not smaller than, so a big unit keeps from walls as far as it needs and a small one still fits through a gap.
 * What is not about an agent (obstacles, where one can stand, a path asked for) goes to each, or to the smallest.
 * Each size has its own crowd (Detour's crowd walks one navmesh), and each agent also stands as a mirror in the crowds
 * of the others (`AgentMirrors`), so that units of different sizes steer round, push and are pushed by each other as
 * on one navigation. The crowds step from the smallest up, each told where the last left its units: the small unit
 * gives way to the big one, and what is left of an overlap is the big one's, so it is not made good twice
 *
 * @internal
 */
export class SizedNavigation implements Navigation {
	private readonly sizeOf = new Map<number, number>()
	/** The ids on each size, for telling the others where they went */
	private readonly members: Set<number>[]
	private readonly motion: AgentMotion = { x: 0, y: 0, z: 0, vx: 0, vz: 0 }

	/**
	 * `sizes` from the smallest up, each with the radius it was cut for, and the radius of the biggest unit it takes
	 * (`upTo`) where that is not the next size's own
	 */
	constructor(
		/** The per-size navigations from the smallest up, each with the radius it was cut for and the radius of the biggest unit it takes (`upTo`) */
		readonly sizes: readonly { radius: number; upTo?: number; navigation: Navigation & AgentMirrors }[]
	) {
		if (!sizes.length) throw new Error('Navigation: no sizes to cut the ground for')
		this.members = sizes.map(() => new Set())
	}

	/** The walkable-space version of the smallest size's navigation, bumped when obstacles are added or removed */
	get version(): number {
		return this.sizes[0].navigation.version
	}

	/**
	 * The size an agent of a radius goes on: the first that takes it (`upTo`), or the biggest it is not smaller than,
	 * the smallest for one smaller than all
	 */
	sizeFor(radius: number): number {
		if (this.sizes.every((size) => size.upTo !== undefined)) {
			const taken = this.sizes.findIndex((size) => radius <= size.upTo!)
			return taken < 0 ? this.sizes.length - 1 : taken
		}
		let chosen = 0
		this.sizes.forEach((size, i) => {
			if (radius >= size.radius) chosen = i
		})
		return chosen
	}

	private of(id: number): Navigation {
		return this.sizes[this.sizeOf.get(id) ?? 0].navigation
	}

	/** Puts an agent on the size its `params.radius` picks, and adds a mirror of it to every other size's crowd */
	addAgent(id: number, position: Vec2, params: AgentParams): void {
		this.removeAgent(id)
		this.enrol(id, params.radius)
		this.of(id).addAgent(id, position, params)
		this.addMirrors(id, params.radius, false)
	}

	private enrol(id: number, radius: number): void {
		const size = this.sizeFor(radius)
		this.sizeOf.set(id, size)
		this.members[size].add(id)
	}

	/** An agent's mirror put in the crowd of every other size: out of everyone's way there while it phases */
	private addMirrors(id: number, radius: number, ghost: boolean, phasing = false): void {
		const own = this.sizeOf.get(id)!
		if (!this.sizes[own].navigation.readMotion(id, this.motion)) return
		this.sizes.forEach(({ navigation }, i) => {
			if (i === own) return
			navigation.addMirror(id, this.motion, radius, ghost)
			if (phasing) navigation.setMirrorPhasing?.(id, true)
		})
	}

	/** Every other size told where an agent is now */
	private tellOthers(id: number, own: number): void {
		if (!this.sizes[own].navigation.readMotion(id, this.motion)) return
		for (let i = 0; i < this.sizes.length; i++) if (i !== own) this.sizes[i].navigation.moveMirror(id, this.motion)
	}

	/** Takes an agent out of its own size's crowd and its mirror out of every other size's; does nothing for an unknown id */
	removeAgent(id: number): void {
		const own = this.sizeOf.get(id)
		if (own === undefined) return
		this.sizes.forEach(({ navigation }, i) => {
			if (i === own) navigation.removeAgent(id)
			else navigation.removeMirror(id)
		})
		this.members[own].delete(id)
		this.sizeOf.delete(id)
	}

	/** Whether an agent of this id is enrolled on a size and present in that size's navigation */
	hasAgent(id: number): boolean {
		return this.sizeOf.has(id) && this.of(id).hasAgent(id)
	}

	/** Asks the agent's own size for a path towards `target`; false when nothing walkable is near it */
	setDestination(id: number, target: Vec2): boolean {
		return this.of(id).setDestination(id, target)
	}

	/** Stops the agent's walk on its own size's navigation */
	clearDestination(id: number): void {
		this.of(id).clearDestination(id)
	}

	/** Moves the agent to `position` on its own size and tells the other sizes' mirrors where it now is */
	teleport(id: number, position: Vec2): void {
		this.of(id).teleport(id, position)
		const own = this.sizeOf.get(id)
		if (own !== undefined) this.tellOthers(id, own)
	}

	/** Sets whether the agent holds its ground on its own size, and updates its mirrors in the other sizes */
	setAnchored(id: number, anchored: boolean): void {
		this.of(id).setAnchored(id, anchored)
		const own = this.sizeOf.get(id)
		if (own !== undefined) this.tellOthers(id, own)
	}

	/** Sets whether the agent ignores other agents, on its own size and on its mirrors in the other sizes */
	setGhost(id: number, ghost: boolean): void {
		this.of(id).setGhost(id, ghost)
		const own = this.sizeOf.get(id)
		this.sizes.forEach(({ navigation }, i) => {
			if (i !== own) navigation.setMirrorGhost(id, ghost)
		})
	}

	/** Has the agent walk through every other on its own size, and its mirrors out of everyone's way on the others */
	setPhasing(id: number, phasing: boolean): void {
		const own = this.sizeOf.get(id)
		if (own === undefined) return
		const navigation = this.of(id)
		if (navigation.setPhasing) navigation.setPhasing(id, phasing)
		else navigation.setGhost(id, phasing)
		this.sizes.forEach((size, i) => {
			if (i !== own) size.navigation.setMirrorPhasing?.(id, phasing)
		})
	}

	/** Has the agent go round others at its full speed, or as any other, on its own size's navigation */
	setNimble(id: number, nimble: boolean): void {
		this.of(id).setNimble?.(id, nimble)
	}

	/** Sets the agent's top speed on its own size's navigation */
	setSpeed(id: number, speed: number): void {
		this.of(id).setSpeed(id, speed)
	}

	/** Reads the agent's state from its own size into `out`; false when the agent is unknown */
	readAgent(id: number, out: AgentState): boolean {
		return this.sizeOf.has(id) && this.of(id).readAgent(id, out)
	}

	/** What a save needs of the agent from its own size, or undefined when there is none of that id */
	saveAgent(id: number): AgentSave | undefined {
		return this.sizeOf.has(id) ? this.of(id).saveAgent(id) : undefined
	}

	/** Puts an agent back from its save on the size its saved radius picks, with its mirrors in the other sizes */
	restoreAgent(id: number, save: AgentSave): void {
		// its size is in its radius, which the save has
		this.removeAgent(id)
		this.enrol(id, save.radius)
		this.of(id).restoreAgent(id, save)
		this.addMirrors(id, save.radius, save.ghost, !!save.phasing)
	}

	/** Puts the given agents back as a load does, each size anew in the save's order, then all the mirrors in that order */
	reseat(agents: readonly (readonly [id: number, save: AgentSave])[]): void {
		// each size anew, with its agents in the save's order: its size is in its radius, which the save has
		this.sizeOf.clear()
		for (const members of this.members) members.clear()
		for (const [id, save] of agents) this.enrol(id, save.radius)
		this.sizes.forEach((size, i) => size.navigation.reseat(agents.filter(([id]) => this.sizeOf.get(id) === i)))
		// and then the mirrors, in the same order, each as its own navigation has just put it
		for (const [id, save] of agents) this.addMirrors(id, save.radius, save.ghost, !!save.phasing)
	}

	/** After a load: settles every size's navigation at `version`, then tells each size where the others' agents are */
	settle(version: number): void {
		for (const size of this.sizes) size.navigation.settle(version)
		this.tellAll()
	}

	private tellAll(): void {
		for (const [id, own] of this.sizeOf) this.tellOthers(id, own)
	}

	/** Slow ground weighed again on each size's navigation, where a slowing layer changed */
	groundChanged(cells: readonly number[], walkability?: boolean): void {
		for (const size of this.sizes) size.navigation.groundChanged?.(cells, walkability)
	}

	/** Each size's navigation cut again of the ground as it is now */
	reshape(area?: CellArea): boolean {
		let any = false
		for (const size of this.sizes) any = !!size.navigation.reshape?.(area) || any
		return any
	}

	/** What the ground's changes asked of each size's navigation done now */
	settleGround(): void {
		for (const size of this.sizes) size.navigation.settleGround?.()
	}

	/** Steps each size's crowd from the smallest up, telling the other sizes where its agents went after each step */
	update(dt: number): void {
		for (let i = 0; i < this.sizes.length; i++) {
			this.sizes[i].navigation.update(dt)
			if (this.sizes.length > 1) for (const id of this.members[i]) this.tellOthers(id, i)
		}
	}

	/** Adds the obstacle to every size; false, with the sizes already done taken back, when any size has no room for it */
	addObstacle(key: number, rect: Rect): boolean {
		// in the way of every size, or of none: refused by one is taken back from those it went into
		const added: Navigation[] = []
		for (const { navigation } of this.sizes) {
			if (!navigation.addObstacle(key, rect)) {
				for (const done of added) done.removeObstacle(key)
				return false
			}
			added.push(navigation)
		}
		return true
	}

	/** Removes the obstacle `key` from every size's navigation */
	removeObstacle(key: number): void {
		for (const size of this.sizes) size.navigation.removeObstacle(key)
	}

	/** Holds back (true) or applies (false) obstacle changes on every size that supports it */
	holdObstacles(hold: boolean): void {
		for (const size of this.sizes) size.navigation.holdObstacles?.(hold)
	}

	/** How many more obstacles fit: the smallest room among the sizes */
	obstacleRoom(): number {
		return Math.min(...this.sizes.map((size) => size.navigation.obstacleRoom()))
	}

	/** Whether two agents are both enrolled; true for any two since different sizes see each other as mirrors */
	sameCrowd(a: number, b: number): boolean {
		// the one crowd, or each in the other's as a mirror: all the same to who is in whose way
		return this.sizeOf.has(a) && this.sizeOf.has(b)
	}

	/** The closest walkable point to `point` on the smallest size, or null when none is within `searchRadius` */
	closestPoint(point: Vec2, searchRadius?: number): Vec2 | null {
		return this.sizes[0].navigation.closestPoint(point, searchRadius)
	}

	/** A path from `from` to `to` on the smallest size's navigation, or null when there is none */
	findPath(from: Vec2, to: Vec2): Vec2[] | null {
		return this.sizes[0].navigation.findPath(from, to)
	}

	/** The smallest size's navigation geometry for the debug overlay */
	debugGeometry(): NavDebugGeometry {
		return this.sizes[0].navigation.debugGeometry()
	}

	/** Disposes every size's navigation and forgets which agents are on which size */
	dispose(): void {
		for (const size of this.sizes) size.navigation.dispose()
		this.sizeOf.clear()
		for (const members of this.members) members.clear()
	}
}
