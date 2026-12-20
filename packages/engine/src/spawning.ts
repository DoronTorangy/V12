import { constructionStarted, entitySpawned } from '#engine/engineEvents'
import { dashing } from './dashing'
import { footprintOf, isScenery } from './defs'
import { deposit, Entity, fighting, moving, type PlayerId } from './entity'
import type { Vec2 } from './math'
import { agentParamsOf } from './navigation/agentParams'
import { resourceAt } from './orders/build'
import { clearOrders } from './orders/queue'
import { constructionSite } from './systems/construction'
import { halt, setGhost } from './systems/movement'
import type { SpawnOptions, World } from './world'
/**
 * How entities come into the world and are moved about in it, as the world's own part (`World.spawn`, `place`,
 * `setOwner`, `setHidden`, `setLifetime`): what a type is given as it is made, its place on the ground, the grid and the
 * ways, whose it is, whether it is inside something, how long it lasts. The world's methods are this.world part's
 */
export class Spawning {
	constructor(private readonly world: World) {}

	spawn(typeId: string, owner: PlayerId, position: Vec2, options: SpawnOptions = {}): Entity {
		const def = this.world.registry.unit(typeId)
		this.world.player(owner)
		let pos = position
		let cell: { x: number; z: number } | undefined
		if (def.kind !== 'unit') {
			const fp = footprintOf(def)
			cell = this.world.grid.cellFor(position.x, position.z, fp.w, fp.d)
			pos = { x: cell.x + fp.w / 2, z: cell.z + fp.d / 2 }
		} else {
			pos = this.world.layerOf(def).closestPoint(position, 8) ?? position
		}

		const entity = new Entity(this.world.newEntityId(), def, owner, pos)
		entity.facing = entity.prevFacing = options.facing ?? 0
		const like = options.looksLike
		entity.scale = options.scale ?? like?.scale ?? 1
		entity.look = options.look ?? like?.look
		if (like) entity.likeness = like.likeness ? { ...like.likeness } : { type: like.def.id, owner: like.owner }
		entity.cell = cell
		entity.expireIn(options.lifetime ?? def.lifetime ?? null)
		entity.lifetime = entity.expires ?? 0
		if (def.invisible) entity.unseenIn = def.invisible.after ?? 0
		if (def.uses) entity.health = entity.maxHealth = def.uses

		if (def.kind === 'unit') {
			const speed = def.stats.moveSpeed
			if (speed) {
				entity.set(moving, {
					speed,
					status: 'idle',
					goal: { x: pos.x, z: pos.z },
					goalEntity: 0,
					range: 0,
					groupId: 0,
					navGoal: { x: pos.x, z: pos.z },
					navVersion: 0,
					corner: { x: pos.x, z: pos.z },
					bestDistance: 0,
					stalledTime: 0,
					anchored: false,
					ghost: false,
					finalFacing: null
				})
				this.world.nav.addAgent(entity.id, pos, agentParamsOf(entity, speed))
			}
		} else {
			const fp = footprintOf(def)
			this.world.grid.occupy(cell!.x, cell!.z, fp.w, fp.d, entity.id)
			// on a resource (a cursed mine on a gold mine): the two know of each other
			const under = resourceAt(this.world, def, pos)
			if (under) {
				under.get(deposit)!.under = entity.id
				entity.on = under.id
			}
			// placing is refused before the room runs out (`placementProblem`); what is put down by a script past it stands,
			// and does not block: said, never thrown in the middle of a tick
			// (said once: a map past the room would say it for each of thousands of trees, and stall the page that shows it)
			if (!this.world.nav.addObstacle(entity.id, entity.rect) && !this.world.obstaclesRefused++)
				this.world.log.warn(
					'navigation',
					`There is no room for another obstacle: ${def.id} does not block the way, nor what is put down after it while there is none`,
					{
						entity: entity.id
					}
				)
			if (def.resource) entity.set(deposit, { amount: def.resource.amount, occupants: 0 })
			if (options.underConstruction) {
				const site = typeof options.underConstruction === 'object' ? options.underConstruction : {}
				entity.set(constructionSite, {
					progress: 0,
					buildTime: site.buildTime ?? def.buildTime ?? 1,
					builders: 0,
					...(site.paid && { paid: site.paid })
				})
				entity.health = Math.max(1, Math.round(entity.maxHealth * this.world.settings.production.constructionHealth))
			}
		}
		entity.mana = Math.min(def.initialMana ?? entity.maxMana, entity.maxMana)
		for (const id of def.abilities ?? []) {
			entity.addAbility({ id, level: 1, cooldown: 0, autocast: this.world.registry.ability(id).autocast ?? false })
		}
		if (def.attacks?.length)
			entity.set(fighting, { cooldown: 0, swing: 0, swingTarget: 0, autoTarget: 0, lastAttacker: 0, guard: null, passive: false })
		// what each part of the game gives it as it is made, by its type: a queue, slots, a hold (`Component.onSpawn`)
		for (const part of this.world.registry.spawning) part.onSpawn!(entity, this.world)

		// what a pack gives it of its own: a hero's level, a shop's wares (`heroesPack`)
		if (this.world.hooks.has('made')) this.world.hooks.run('made', entity)
		// what the caller says it starts with: over what its parts and packs gave
		for (const [id, value] of Object.entries(options.data ?? {})) {
			const component = this.world.registry.component(id)
			if (!component) throw new Error(`Cannot spawn ${typeId} with "${id}": the game has no component of that id`)
			entity.set(component, value)
		}

		this.world.entities.set(entity.id, entity)
		this.world.index.add(entity)
		if (entity.isStructure) this.world.spatial.insertStatic(entity)
		entity.setScenery(isScenery(def) && this.world.player(owner).neutral && !entity.has(constructionSite) && entity.expires === null)
		if (!entity.scenery) this.world.units.set(entity.id, entity)
		// scenery that appears where a team is looking is in sight right away, not at the next fog update
		else {
			for (const [team, inSight] of this.world.sceneryInSight) if (this.world.isVisibleTo(entity, team)) inSight.add(entity)
		}
		// what the owner's research does besides stats (`UpgradeDef.apply`)
		for (const [id, level] of this.world.player(owner).upgrades) this.world.registry.upgrade(id).apply?.(this.world, entity, level)
		// before the hooks, which may want to know who it is
		if (options.name) this.world.setName(entity, options.name)
		this.world.hooks.run('spawn', entity)
		this.world.events.emit(entitySpawned, entity)
		if (entity.has(constructionSite)) this.world.events.emit(constructionStarted, entity)
		return entity
	}

	/**
	 * What its parts call off as an entity leaves its owner, dying or given away (`Component.onLeave`)
	 *
	 * @internal
	 */
	leave(entity: Entity): void {
		for (const part of this.world.registry.leaving) if (entity.has(part)) part.onLeave!(entity, this.world)
	}

	/**
	 * Turns scenery into an actor, for good: something gave it a reason to be looked at every tick, like a buff
	 * that has to run out. Whatever does that to an entity calls this.world; the debug checks catch what forgets to.
	 * It joins `World.units` at the end, out of id order (see `World.units`), which a save keeps as it is
	 */
	wake(entity: Entity): void {
		if (!entity.scenery) return
		entity.setScenery(false)
		this.world.units.set(entity.id, entity)
	}

	/** Puts a unit somewhere else, where it stands: the way through is not its concern. Structures stay where they were built */
	place(entity: Entity, point: Vec2): void {
		if (entity.isStructure) throw new Error(`${entity.def.id}#${entity.id} is a structure: it cannot be moved`)
		entity.moveTo(point.x, point.z)
		if (entity.get(moving) && !entity.hidden && !entity.get(dashing)?.height) this.world.nav.teleport(entity.id, point)
	}

	/**
	 * Gives an entity to another player, from now on in everything: whose it is, whom it fights, what it counts for.
	 * What it was doing is called off, and what it was making is given back to the one it belonged to
	 */
	setOwner(entity: Entity, owner: PlayerId): void {
		if (entity.owner === owner) return
		this.world.player(owner)
		clearOrders(this.world, entity)
		this.leave(entity)
		if (entity.get(fighting)) Object.assign(entity.get(fighting)!, { autoTarget: 0, lastAttacker: 0, guard: null })
		this.world.index.remove(entity)
		entity.changeOwner(owner)
		this.world.index.add(entity)
		// filed this.world tick under its old owner's: the grid's cells by owner wait for the next filing
		this.world.spatial.ownerChanged()
		// a tree that now belongs to someone counts for them: it is not scenery any more
		if (entity.scenery && !this.world.player(owner).neutral) this.wake(entity)
	}

	/**
	 * Takes a unit out of the world for a while, or puts it back: a worker inside a gold mine, a unit carried in
	 * something. While hidden it is not found, not seen and in nobody's way, and its orders wait. It comes back at
	 * `at`, or where it went in, on the nearest ground it can stand on. Structures cannot hide
	 */
	setHidden(entity: Entity, hidden: boolean, at?: Vec2): void {
		if (entity.hidden === hidden) return
		if (entity.isStructure) throw new Error(`${entity.def.id}#${entity.id} is a structure: it cannot hide`)
		const m = entity.get(moving)
		if (hidden) {
			if (m) {
				halt(this.world, entity)
				this.world.nav.removeAgent(entity.id)
			}
			this.wake(entity)
			entity.setInside(true)
			return
		}
		entity.setInside(false)
		const nav = this.world.navFor(entity)
		const point = nav.closestPoint(at ?? entity.pos, 8) ?? at ?? entity.pos
		entity.moveTo(point.x, point.z)
		entity.prevPos.x = point.x
		entity.prevPos.z = point.z
		if (!m) return
		this.world.nav.addAgent(entity.id, point, agentParamsOf(entity, m.speed))
		// the agent is new, so it lost its flags
		const { ghost } = m
		m.ghost = false
		// phasing is seen to again on the next tick (`BuffDef.phasing`)
		delete m.phased
		m.anchored = false
		m.status = 'idle'
		setGhost(this.world, entity, ghost)
	}

	/** Gives an entity a time after which it is gone by itself, like a ward, or takes it away with `null` */
	setLifetime(entity: Entity, seconds: number | null): void {
		if (seconds !== null) this.wake(entity)
		entity.expireIn(seconds)
		entity.lifetime = seconds ?? 0
	}
}
