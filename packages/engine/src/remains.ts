import { defineComponent } from './components'
import type { GamePack } from './packs/pack'
import type { ResourceId, UnitTypeDef } from './defs'
import type { Entity, PlayerId } from './entity'
import { defineEngineEvent } from './events'
import { defineHook } from './hooks'
import { MAP_NEUTRAL } from './map'
import { earn } from './player'
import type { System } from './registry'
import type { World } from './world'
import { deposit } from './entity'

/*
 * Remains that are things, an opt-in pack (master plan OH4): a building that falls leaves rubble that blocks the way
 * (a resource with its footprint) until workers clear it, gathering it as a resource (stone, or what the game says);
 * a unit that falls can drop a pile of a resource, picked up by the first unit of a player's that walks over it. What
 * the screen shows of a death (`remains` of the view: a crater, scorch) stays the view's; these are of the world.
 */

/**
 * What rubble or a pile is to be, as a game says it for a death: the unit type it is, and how much of its resource it
 * holds (the type's `resource.amount` when left out)
 *
 * @beta
 */
export interface RemainsSpec {
	/** The unit type of the rubble or pile left behind, a resource-bearing type */
	type: string
	/** How much of the resource it holds; the type's `resource.amount` when left out */
	amount?: number
}

/**
 * What the remains of a game are made of (`remainsPack`)
 *
 * @beta
 */
export interface RemainsOptions {
	/**
	 * The rubble a fallen building leaves, put down where it stood once it is gone: a type (a resource with a footprint,
	 * see `rubbleType`), worked out for the death, or `null` for none. None when left out
	 */
	rubble?: string | ((world: World, dead: Entity) => RemainsSpec | string | null | undefined)
	/**
	 * The pile a fallen unit drops: a type (a resource with no footprint, see `pileType`) and how much, or `null` for
	 * none. None when left out
	 */
	piles?: (world: World, dead: Entity, killer: Entity | undefined) => RemainsSpec | null | undefined
	/** How near a unit comes to a pile to pick it up, in cells: 0.8 when left out */
	reach?: number
	/** Who may pick a pile up: any unit of a player's that is not a structure, when left out */
	picksUp?: (world: World, unit: Entity, pile: Entity) => boolean
}

/**
 * What a pile holds: the resource and how much. Told to everyone, for its look and its tooltip
 *
 * @beta
 */
export const pileOf = defineComponent<{ kind: ResourceId; amount: number }>({ id: 'core.pile', replicate: 'everyone' })

/** The piles there are and the rubble to put down once the building it is of is gone, kept with the world */
export const remains = defineComponent<{ piles: number[]; rubble: Record<number, { type: string; amount?: number; x: number; z: number }> }>({ id: 'core.remains', default: () => ({ piles: [], rubble: {} }) })

/**
 * A pile was picked up: by whom (a unit's id and its owner), what and how much
 *
 * @beta
 */
export const pileTaken = defineEngineEvent<{ pile: number; by: number; player: PlayerId; kind: ResourceId; amount: number }>({ id: 'core.pileTaken', replicate: 'everyone' })

/** The player the map's neutral things are of: rubble and piles are */
function neutralOf(world: World): PlayerId {
	for (const player of world.players.values()) if (player.neutral) return player.id
	return MAP_NEUTRAL
}

/** Spawns remains of a type, holding so much of their resource */
function putDown(world: World, spec: RemainsSpec, x: number, z: number): Entity | undefined {
	if (!world.registry.units.has(spec.type)) return undefined
	const entity = world.spawn(spec.type, neutralOf(world), { x, z })
	if (spec.amount !== undefined && entity.get(deposit)) entity.get(deposit)!.amount = spec.amount
	return entity
}

/**
 * A type of rubble, to put in the game's units: a resource that blocks its footprint, gathered (cleared) as `kind`
 * by the game's workers, with no look of its own (the game's looks give it one)
 *
 * @beta
 */
export function rubbleType(def: {
	id: string
	name?: string
	footprint: { w: number; d: number }
	kind: ResourceId
	amount?: number
	slots?: number
}): UnitTypeDef {
	return {
		id: def.id,
		name: def.name ?? 'Rubble',
		kind: 'resource',
		radius: Math.max(def.footprint.w, def.footprint.d) / 2,
		footprint: def.footprint,
		stats: { health: 1 },
		sight: 0,
		resource: { id: def.kind, amount: def.amount ?? 100, slots: def.slots ?? 3 }
	} as UnitTypeDef
}

/**
 * A type of pile, to put in the game's units: something lying on the ground that blocks nothing, is fought by nobody,
 * and is handed (`pileOf`: its kind and how much) to who walks over it. `kind` and `amount` are what it holds when the
 * death that drops it says nothing else
 *
 * @beta
 */
export function pileType(def: {
	id: string
	name?: string
	kind: ResourceId
	amount?: number
}): UnitTypeDef & { pile: { kind: ResourceId; amount: number } } {
	return {
		id: def.id,
		name: def.name ?? 'Pile',
		kind: 'unit',
		radius: 0.2,
		stats: { health: 1, moveSpeed: 0 },
		sight: 0,
		invulnerable: true,
		ignored: true,
		pile: { kind: def.kind, amount: def.amount ?? 10 }
	} as UnitTypeDef & { pile: { kind: ResourceId; amount: number } }
}

/**
 * Remains that are things for a game (`RemainsOptions`): rubble where buildings fell, piles where units did. The game
 * is the same otherwise; its units list the types (`rubbleType`, `pileType`, or its own)
 *
 * @beta
 */
export function remainsPack(options: RemainsOptions = {}): GamePack {
	const reach = options.reach ?? 0.8
	const picksUp = options.picksUp ?? ((_world: World, unit: Entity) => !unit.isStructure && !unit.isResource && unit.alive && !unit.get(pileOf))

	const deathHook = defineHook({
		hook: 'death',
		id: 'core.remains.death',
		run(world, event) {
			const { entity: dead, killer } = event
			const state = world.state(remains)
			if (dead.isStructure && options.rubble) {
				const said = typeof options.rubble === 'function' ? options.rubble(world, dead) : options.rubble
				const spec = typeof said === 'string' ? { type: said } : said
				// put down once the building is gone: its cells are its own until then
				if (spec) state.rubble[dead.id] = { ...spec, x: dead.pos.x, z: dead.pos.z }
			} else if (!dead.isStructure && !dead.isResource && options.piles) {
				const spec = options.piles(world, dead, killer)
				const pile = spec && putDown(world, spec, dead.pos.x, dead.pos.z)
				if (!pile) return
				// what it holds: what the death says, else its type's (`pileType`)
				const kept = (pile.def as { pile?: { kind: ResourceId; amount: number } }).pile
				const kind = kept?.kind ?? world.registry.resources[0]?.id ?? 'gold'
				pile.set(pileOf, { kind, amount: spec.amount ?? kept?.amount ?? 10 })
				state.piles.push(pile.id)
			}
		}
	})
	const removeHook = defineHook({
		hook: 'remove',
		id: 'core.remains.remove',
		run(world, entity) {
			const state = world.state(remains)
			const rubble = state.rubble[entity.id]
			if (!rubble) return
			delete state.rubble[entity.id]
			putDown(world, rubble, rubble.x, rubble.z)
		}
	})
	const near: Entity[] = []
	const pickUp: System = {
		name: 'core.remains.piles',
		update(world: World) {
			const state = world.state(remains)
			if (!state.piles.length) return
			state.piles = state.piles.filter((id) => {
				const pile = world.get(id)
				const holds = pile?.get(pileOf)
				if (!pile?.alive || !holds) return false
				for (const unit of [...world.spatial.query(pile.pos.x, pile.pos.z, reach, near)]) {
					if (world.player(unit.owner).neutral || !picksUp(world, unit, pile)) continue
					const dx = unit.pos.x - pile.pos.x
					const dz = unit.pos.z - pile.pos.z
					const within = reach + unit.def.radius
					if (dx * dx + dz * dz > within * within) continue
					const { kind, amount } = holds
					earn(world.player(unit.owner).resources, kind, amount)
					world.events.emit(pileTaken, { pile: pile.id, by: unit.id, player: unit.owner, kind, amount })
					world.kill(pile, unit, false, 'taken')
					return false
				}
				return true
			})
		}
	}
	return {
		id: 'remains',
		options,
		components: [remains, pileOf],
		events: [pileTaken],
		hooks: [deathHook, removeHook],
		systems: [pickUp]
	}
}
