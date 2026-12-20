import { layerOf } from '#engine/abilities/buffs'
import { exposure, detection } from '../entity'
import { constructionSite } from './construction'
import type { Entity } from '#engine/entity'
import { statsOf } from '#engine/stats'
import type { System } from '#engine/registry'
import type { World } from '#engine/world'
import { snapshotField } from '../replication'
import { tellCellsInSight } from '#engine/cellLayers'

/**
 * Seconds an attacker stays in sight of the team it hit, wherever it stands
 *
 * @internal
 */
export const EXPOSED_FOR = 2

/**
 * Lets a team see the entity for a while, for having attacked it: from the dark, from high ground, from anywhere
 *
 * @beta
 */
export function expose(entity: Entity, team: number): void {
	let seconds = entity.get(exposure)
	if (!seconds) entity.set(exposure, (seconds = new Map()))
	seconds.set(team, EXPOSED_FOR)
}

/**
 * The level an entity looks out from. From the air, nothing is above
 *
 * @internal
 */
export const viewLevel = (world: World, entity: Entity): number =>
	layerOf(world, entity) === 'air' ? Infinity : world.terrain.levelAt(entity.pos.x, entity.pos.z)

/**
 * The circles lit during an update, four numbers each: team, x, z, radius. Kept between updates so nothing is allocated:
 * written over from the start and cut to the update's at its end, as emptying it would let go of its room
 */
const lit: number[] = []
const found: Entity[] = []

/**
 * Works out what every team sees, every few ticks: clears the `visible` grids and lights a circle around
 * everything that looks around (units and buildings by their sight, reveal spells, scouting missiles,
 * invisible units that were found, attackers that gave themselves away).
 */
export const fogSystem: System = {
	name: 'fog',
	phase: 'cleanup',
	// every few ticks is often enough for the eye
	every: 3,
	update(world, dt) {
		const { fog } = world
		let circles = 0
		const circle = (team: number, x: number, z: number, radius: number) => {
			lit[circles++] = team
			lit[circles++] = x
			lit[circles++] = z
			lit[circles++] = radius
		}
		const light = (team: number, x: number, z: number, radius: number, level?: number) => {
			fog.reveal(team, x, z, radius, level)
			circle(team, x, z, radius)
			// and the teams it shares what it sees with
			for (const other of world.sides.visionOf(team)) {
				// a team that only gets sight shared with it (one from a save, with nobody on it yet) gets fog of its own
				fog.addTeam(other)
				fog.reveal(other, x, z, radius, level)
				circle(other, x, z, radius)
			}
		}

		fog.beginUpdate()
		for (const entity of world.units.values()) {
			if (!entity.alive || entity.hidden) continue
			const owner = world.player(entity.owner)
			if (owner.neutral) continue
			// construction sites barely see past their own walls
			const { sight: full } = statsOf(world, entity)
			const sight = entity.isStructure && entity.has(constructionSite) ? Math.min(full, entity.def.radius + 2) : full
			light(owner.team, entity.pos.x, entity.pos.z, sight, viewLevel(world, entity))
		}
		for (const reveal of world.reveals) light(reveal.team, reveal.x, reveal.z, reveal.radius)
		// what an ability sent out to look around
		for (const missile of world.missiles) {
			if (missile.effect.sight) light(world.player(missile.owner).team, missile.x, missile.z, missile.effect.sight)
		}
		for (const entity of world.index.with(detection)) {
			// what was found is seen where it stands, in the dark too
			if (!entity.alive) continue
			for (const team of entity.get(detection)!.keys()) light(team, entity.pos.x, entity.pos.z, entity.def.radius + 1)
		}
		for (const entity of world.index.with(exposure)) {
			const seconds = entity.get(exposure)!
			for (const [team, remaining] of seconds) {
				const left = remaining - dt
				if (left > 0 && entity.alive && !entity.hidden) light(team, entity.pos.x, entity.pos.z, entity.def.radius + 1)
				if (left > 0) seconds.set(team, left)
				else seconds.delete(team)
			}
			if (seconds.size === 0) entity.remove(exposure)
		}
		fog.endUpdate()
		lit.length = circles

		// Which structures each team sees now, and has ever seen (so they can still be pointed at once out of sight).
		// Nothing can be in sight outside the circles that were just lit, so only those are looked at: the cost follows
		// how much is looking around, not how many trees the map has
		for (const inSight of world.sceneryInSight.values()) inSight.clear()
		for (let i = 0; i < lit.length; i += 4) {
			const team = lit[i]
			const bit = fog.teamBit(team)
			let inSight = world.sceneryInSight.get(team)
			if (!inSight) world.sceneryInSight.set(team, (inSight = new Set()))
			// structures alone: in a battle each circle holds hundreds of units, none of them looked for here
			for (const entity of world.spatial.queryStatic(lit[i + 1], lit[i + 2], lit[i + 3], found)) {
				if (entity.scenery) {
					if (inSight.has(entity) || !world.isVisibleTo(entity, team)) continue
					inSight.add(entity)
					entity.seenBy |= bit
				} else if (!(entity.seenBy & bit) && world.isVisibleTo(entity, team)) entity.seenBy |= bit
			}
		}
		// the cells the rules changed out of a team's sight, told as they come into it (RV7)
		tellCellsInSight(world)
	}
}

/**
 * What the player is told of the spots revealed (`Snapshot.reveals`): their team's own, and another's only where they see:
 * where an enemy's spell looks is the enemy's to know. A quiet one shows what it shows, and is nothing to draw; none to a computer
 */
export const revealsPart = snapshotField('reveals', (view) =>
	view.forComputer
		? []
		: view.world.reveals
				.filter((reveal) => !reveal.quiet && (reveal.team === view.team || view.sees(reveal.x, reveal.z)))
				.map(({ id, x, z, radius, left, team }) => ({ id, x, z, radius, left, ours: team === view.team }))
)
