import type { Component } from './components'
import type { Entity, PlayerId } from './entity'
import type { World } from './world'

const none: ReadonlySet<Entity> = new Set()

/** Entities in the order of their ids, with the highest id filed: what comes next goes at the end when it is higher */
class ById extends Set<Entity> {
	last = 0
}

/**
 * Entities filed by what they are asked for by: whose they are, which have a component (and, for a component that
 * asks, whose they are too: `Component.index`). Answers questions like "the heroes of player 2"
 * or "every shop" without going through every entity of the world, most of which are trees. Kept up to date by the
 * world as entities come and go, and by the entities as they get or lose a component.
 *
 * Every set keeps entities in the order of their ids, the order they came into the world and the one a walk through
 * `World.entities` gives, however and whenever each was filed: one that changed owner or type, or was given a component
 * late, takes its place among the others, as it has in a world loaded from a save. Code that picks the first of equals
 * gets the same one either way. A set an entity is filed into out of its place is made again: a walk through it under
 * way goes on through the one it had
 */
export class EntityIndex {
	/**
	 * `componentOf`: a component of the world's game by its id, an error for one it does not list (`registry.used`);
	 * `worldOf`: the world it is the index of, which its entities reach through it (`Entity.order`)
	 */
	constructor(
		private readonly componentOf: (id: string) => Component<unknown, unknown> | undefined,
		private readonly worldOf: () => World
	) {}

	/** The world it is the index of */
	world(): World {
		return this.worldOf()
	}

	private readonly owned = new Map<PlayerId, ById>()
	private readonly components = new Map<string, ById>()
	/** By component id, then by owner: for the components that ask (`index: 'owner'`) */
	private readonly byOwner = new Map<string, Map<PlayerId, ById>>()
	/** By component id, what has it in the order of the entities' ids (`ordered`): made again once it changes */
	private readonly inOrder = new Map<string, readonly Entity[]>()

	/** Everything the player owns, dead heroes waiting to be brought back included */
	ownedBy(player: PlayerId): ReadonlySet<Entity> {
		return this.owned.get(player) ?? none
	}

	/**
	 * Everything that has the component; with a player, what the player owns of it, for a component filed by owner
	 * (`Component.index: 'owner'`; throws for one that is not)
	 */
	with(key: Component<unknown, unknown>, owner?: PlayerId): ReadonlySet<Entity> {
		if (owner === undefined) return this.components.get(key.id) ?? none
		const owners = this.byOwner.get(key.id)
		if (!owners) {
			if (key.index === 'owner') return none
			throw new Error(`Index: "${key.id}" is not filed by owner: define it with index: 'owner' to ask for a player's`)
		}
		return owners.get(owner) ?? none
	}

	/**
	 * Everything that has the component, in the order of the entities' ids: the order a walk through `World.units`
	 * meets them in. What a system that runs over a component goes through (`System.over`), so a game plays the same
	 * as one that looks at every actor. A list of its own, kept until what has the component changes: what is given it
	 * or loses it while the list is gone through is in the next one
	 */
	ordered(key: Component<unknown, unknown>): readonly Entity[] {
		let list = this.inOrder.get(key.id)
		if (!list) {
			const set = this.components.get(key.id)
			list = set ? [...set] : []
			this.inOrder.set(key.id, list)
		}
		return list
	}

	add(entity: Entity): void {
		file(this.owned, entity.owner, entity)
		for (const component of entity.heldComponents()) this.fileComponent(entity, component.id)
		entity.index = this
	}

	remove(entity: Entity): void {
		this.owned.get(entity.owner)?.delete(entity)
		for (const component of entity.heldComponents()) this.dropComponent(entity, component.id)
		entity.index = null
	}

	/** An entity in the index was given a component, or had it taken away. Told by the entity */
	/** Whether the component with this id asks to be filed by owner */
	private byOwnerOf(id: string): boolean {
		return this.componentOf(id)?.index === 'owner'
	}

	componentChanged(entity: Entity, id: string, has: boolean): void {
		if (has) this.fileComponent(entity, id)
		else this.dropComponent(entity, id)
	}

	private fileComponent(entity: Entity, id: string): void {
		file(this.components, id, entity)
		this.inOrder.delete(id)
		if (this.byOwnerOf(id)) {
			let owners = this.byOwner.get(id)
			if (!owners) this.byOwner.set(id, (owners = new Map()))
			file(owners, entity.owner, entity)
		}
	}

	private dropComponent(entity: Entity, id: string): void {
		if (this.components.get(id)?.delete(entity)) this.inOrder.delete(id)
		this.byOwner.get(id)?.get(entity.owner)?.delete(entity)
	}

	/** Throws when the index does not say what the entities are. See `debugChecks` */
	check(entities: Iterable<Entity>): void {
		let count = 0
		for (const entity of entities) {
			count++
			const what = `${entity.def.id}#${entity.id}`
			if (!this.ownedBy(entity.owner).has(entity)) throw new Error(`Index: ${what} is not filed under its owner ${entity.owner}`)
			for (const { id } of entity.heldComponents()) {
				if (!this.components.get(id)?.has(entity)) throw new Error(`Index: ${what} is not filed under its component ${id}`)
				if (this.byOwnerOf(id) && !this.byOwner.get(id)?.get(entity.owner)?.has(entity))
					throw new Error(`Index: ${what} is not filed under its owner for its component ${id}`)
			}
		}
		let filed = 0
		for (const set of this.owned.values()) filed += set.size
		if (filed !== count) throw new Error(`Index: ${filed} entities filed by owner, the world has ${count}`)
		for (const [id, set] of this.components) {
			for (const entity of set)
				if (!entity.heldComponents().some((held) => held.id === id))
					throw new Error(`Index: ${entity.def.id}#${entity.id} is filed under ${id}, which it has not`)
		}
	}

	clear(): void {
		this.owned.clear()
		this.components.clear()
		this.byOwner.clear()
		this.inOrder.clear()
	}
}

function file<K>(map: Map<K, ById>, key: K, entity: Entity): void {
	let set = map.get(key)
	if (!set) map.set(key, (set = new ById()))
	if (entity.id > set.last) {
		set.add(entity)
		set.last = entity.id
		return
	}
	if (set.has(entity)) return
	// out of its place: the set made again with it among the others
	const again = new ById()
	for (const each of set) {
		if (each.id > entity.id) again.add(entity)
		again.add(each)
	}
	again.add(entity)
	again.last = set.last
	map.set(key, again)
}
