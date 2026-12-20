/**
 * Paths that know only what a side has seen (determinism plan F2, `Rules.paths: 'seen'`). The world's navigation
 * has every building in it, as it must: nobody walks through a wall. But a route planned on it goes around buildings
 * nobody on the side has seen, and the way a unit goes in the dark says they are there. So each side has a navigation
 * of its own, of the ground and the buildings it knows, to plan its routes on; its units walk them a stretch at a time
 * on the world's (`systems/movement.ts`), a stretch no longer than they can see.
 *
 * What a side knows: what is the map's (the neutral's and the creeps', trees and mines among them), its own and its
 * allies', as they are put down and gone; another side's once a cell of it was in sight, and that one gone once its
 * place is in sight again. The first is the world's to say again at any time; the second is the simulation's, kept in
 * the world (`sideKnowledge`), so a save has it and a load makes the navigations again from both
 */
import { entityDied, entityRemoved, entitySpawned } from '#engine/engineEvents'
import { defineComponent } from '#engine/components'
import type { Entity, PlayerId } from '#engine/entity'
import type { Rect, Vec2 } from '#engine/math'
import type { System } from '#engine/registry'
import type { Terrain } from '#engine/terrain'
import type { World } from '#engine/world'
import { allOrFreed } from './builds'
import { RecastNavigation, type RecastNavigationOptions } from './recast'
import type { CellArea } from './navigation'

/**
 * A building a side learned of by sight, where it saw it: its id and its rectangle
 *
 * @beta
 */
export type KnownBuilding = [id: number, x: number, z: number, hw: number, hd: number]

/**
 * What each side learned of other sides' buildings by sight, by team: the simulation's (so a save keeps it), not a
 * screen's (`teamMemory` is the screens')
 *
 * @internal
 */
export const sideKnowledge = defineComponent<Record<number, KnownBuilding[]>>({ id: 'core.sideKnowledge', default: () => ({}) })

/** One side's navigation, and what is in it */
interface Side {
	navigation: RecastNavigation
	/** Every building in its navigation */
	known: Map<number, Rect>
	/** Those of them it learned of by sight: another side's, which it forgets only once it sees they are gone */
	seen: Map<number, Rect>
	/** One more each time what the side knows changes: routes planned before are planned again */
	version: number
	/** Learned or forgotten since its navigation was last brought up to date */
	dirty: boolean
}

/**
 * The navigations of the sides, to plan routes on
 *
 * @beta
 */
export class SidePaths {
	private stop?: () => void

	private constructor(private readonly sides: Map<number, Side>) {}

	/** A navigation for each team, of the terrain alone, cut for `options` (the world's smallest unit) */
	static async create(terrain: Terrain, teams: readonly number[], options: RecastNavigationOptions = {}): Promise<SidePaths> {
		const sides = new Map<number, Side>()
		// asked side by side: the same ground, built once (`navigationData`) and read for each
		const navigations = await allOrFreed(teams.map(() => () => RecastNavigation.create(terrain, options)))
		teams.forEach((team, i) => {
			const navigation = navigations[i]
			// asked of only once settled (`route`): what is learned and forgotten meanwhile is made into tiles together,
			// a wooded tile once, not once a tree (RV42)
			navigation.holdObstacles(true)
			sides.set(team, { navigation, known: new Map(), seen: new Map(), version: 0, dirty: false })
		})
		return new SidePaths(sides)
	}

	/**
	 * Listens to the world for what every side knows as it happens: the map's, and each side's own and its allies'
	 * buildings, put down and gone. Given what the world has now, in its order, first: what a load starts from
	 */
	attach(world: World): void {
		this.stop?.()
		for (const entity of world.entities.values()) this.put(world, entity)
		const offs = [
			world.events.on(entitySpawned, (entity) => this.put(world, entity)),
			world.events.on(entityDied, ({ entity }) => this.gone(entity)),
			world.events.on(entityRemoved, (entity) => this.gone(entity))
		]
		this.stop = () => offs.forEach((off) => off())
	}

	/** Whether a team knows a building of `owner`'s without seeing it: the map's, its own, its allies' */
	private always(world: World, team: number, owner: PlayerId): boolean {
		const player = world.players.get(owner)
		if (!player) return false
		if (player.neutral || player.creeps || player.team === team) return true
		for (const other of world.players.values()) if (other.team === team) return world.areAllies(other.id, owner)
		return false
	}

	/** A building put down: what every side knows of it at once */
	private put(world: World, entity: Entity): void {
		if (!entity.isStructure || !entity.alive || !entity.cell) return
		for (const team of this.sides.keys()) if (this.always(world, team, entity.owner)) this.learn(team, entity.id, entity.rect)
	}

	/** A building gone: forgotten at once where it was known without being seen */
	private gone(entity: Entity): void {
		if (!entity.isStructure) return
		for (const [team, side] of this.sides) if (side.known.has(entity.id) && !side.seen.has(entity.id)) this.forget(team, entity.id)
	}

	/** Whether a team plans with what it knows */
	has(team: number): boolean {
		return this.sides.has(team)
	}

	/** One more each time what a team knows changes */
	version(team: number): number {
		return this.sides.get(team)?.version ?? 0
	}

	/** Whether the team knows the building by its id */
	knows(team: number, id: number): boolean {
		return !!this.sides.get(team)?.known.has(id)
	}

	/** The buildings a team knows, by id */
	known(team: number): ReadonlyMap<number, Rect> {
		return this.sides.get(team)?.known ?? new Map()
	}

	/** A team knows a building from now: it is in the way of its routes. `seen` for one it learned of by sight */
	learn(team: number, id: number, rect: Rect, seen = false): void {
		const side = this.sides.get(team)
		if (!side || side.known.has(id)) return
		const kept = { x: rect.x, z: rect.z, hw: rect.hw, hd: rect.hd }
		side.known.set(id, kept)
		if (seen) side.seen.set(id, kept)
		side.navigation.addObstacle(id, rect)
		side.version++
		side.dirty = true
	}

	/** A team knows a building is gone */
	forget(team: number, id: number): void {
		const side = this.sides.get(team)
		if (!side?.known.delete(id)) return
		side.seen.delete(id)
		side.navigation.removeObstacle(id)
		side.version++
		side.dirty = true
	}

	/** Brings each navigation up to date with what was learned and forgotten: before a route is planned on it */
	settle(): void {
		for (const side of this.sides.values()) {
			if (!side.dirty) continue
			side.navigation.settle(side.navigation.version)
			side.dirty = false
		}
	}

	/** The corners of a route from one point to another, as the team knows the ground. Null where it knows no way */
	route(team: number, from: Vec2, to: Vec2): Vec2[] | null {
		const side = this.sides.get(team)
		if (!side) return null
		if (side.dirty) this.settle()
		return side.navigation.findPath(from, to)
	}

	/** What the world keeps of it (`sideKnowledge`): what each side learned by sight */
	save(): Record<number, KnownBuilding[]> {
		const saved: Record<number, KnownBuilding[]> = {}
		for (const [team, side] of this.sides) saved[team] = [...side.seen].map(([id, rect]) => [id, rect.x, rect.z, rect.hw, rect.hd])
		return saved
	}

	/** After a load: what every side knows of the world as it is (`attach`), then what each learned by sight */
	restore(world: World, saved: Record<number, KnownBuilding[]>): void {
		this.attach(world)
		for (const [team, buildings] of Object.entries(saved)) {
			for (const [id, x, z, hw, hd] of buildings) this.learn(Number(team), id, { x, z, hw, hd }, true)
		}
		this.settle()
	}

	/** Every enemy building of `team`'s, in the order they were put there: the ones it can come to know by sight */
	*strangers(world: World, team: number): Generator<Entity> {
		for (const owner of world.players.values()) {
			if (this.always(world, team, owner.id)) continue
			for (const entity of world.index.ownedBy(owner.id)) if (entity.isStructure && entity.alive && entity.cell) yield entity
		}
	}

	/** The buildings a team learned of by sight */
	seen(team: number): ReadonlyMap<number, Rect> {
		return this.sides.get(team)?.seen ?? new Map()
	}

	/** A slowing layer of cells changed on these cells: each side's navigation weighs them again, as the world's does (EN2) */
	groundChanged(cells: readonly number[], walkability?: boolean): void {
		for (const side of this.sides.values()) side.navigation.groundChanged(cells, walkability)
	}

	/** The ground was reshaped: each side's navigation cut again of it, as the world's is */
	reshape(area?: CellArea): void {
		for (const side of this.sides.values()) side.navigation.reshape?.(area)
	}

	/** What the ground's changes asked of each side's navigation done now, as the world's is as each tick ends */
	settleGround(): void {
		for (const side of this.sides.values()) side.navigation.settleGround?.()
	}

	/** Frees what the object holds, such as its subscriptions and each side's navigation */
	dispose(): void {
		this.stop?.()
		for (const side of this.sides.values()) side.navigation.dispose()
		this.sides.clear()
	}
}

/** Whether any cell of a rectangle is in a team's sight */
function inSight(world: World, team: number, rect: Rect): boolean {
	const x0 = Math.floor(rect.x - rect.hw)
	const x1 = Math.ceil(rect.x + rect.hw) - 1
	const z0 = Math.floor(rect.z - rect.hd)
	const z1 = Math.ceil(rect.z + rect.hd) - 1
	for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (world.fog.isVisible(team, x + 0.5, z + 0.5)) return true
	return false
}

/**
 * What each side learns by sight, after the fog is lit (`Rules.paths: 'seen'`): another side's buildings once a
 * cell of one is in sight, and that one gone once its place is. What it knows without seeing is the world's to tell
 * as it happens (`SidePaths.attach`). Kept in the world (`sideKnowledge`) as it changes
 */
export const sideKnowledgeSystem: System = {
	name: 'sideKnowledge',
	phase: 'cleanup',
	every: 3,
	update(world) {
		const paths = world.sidePaths
		if (!paths) return
		let changed = false
		const teams = [...new Set([...world.players.values()].map((player) => player.team))].filter((team) => paths.has(team))
		for (const team of teams) {
			for (const entity of paths.strangers(world, team)) {
				if (paths.knows(team, entity.id) || !inSight(world, team, entity.rect)) continue
				paths.learn(team, entity.id, entity.rect, true)
				changed = true
			}
			for (const [id, rect] of [...paths.seen(team)]) {
				const entity = world.entities.get(id)
				if ((entity?.alive && entity.cell) || !inSight(world, team, rect)) continue
				paths.forget(team, id)
				changed = true
			}
		}
		if (!changed) return
		paths.settle()
		world.setState(sideKnowledge, paths.save())
	}
}
