import type { ErrorSite, WorldFailure } from './errors'
import { sideKnowledge } from './navigation/sidePaths'
import { COPY_OF, type DataKind, redefinitions, restoreRedefinitions } from './gameData'
import type { AbilityDef } from './defs'
import { footprintOf } from './defs'
import type { SavedRefs } from './components'
import { type AbilityState, type BuffInstance, Entity, type EntityId, moving, type Order } from './entity'
import type { FogSave } from './fog'
import type { GroundItem } from './items'
import type { AgentSave } from './navigation/navigation'
import { effectRef, type EffectRef, resolveEffect } from './effectRefs'
import { plain as plainData } from './plain'
import type { PlayerInit, Purse } from './player'
import type { Registry } from './registry'
import { coreTimers, runningSequences } from './sequences'
import { savedGround, type SavedGround } from './ground'
import { waitingTimers } from './timers'
import type { Delayed, Missile, Projectile, Reveal, World, WorldInternals, Zone } from './world'

/**
 * A world saved: everything it takes to carry on with a game later, somewhere else, or from the same moment more
 * than once. Plain data, and with `encodeSave` text: what is in the world points to definitions by id, and to
 * other entities by id.
 *
 * What is not in it:
 * - the game module (`WorldSave.game` names it), which `loadWorld` is given again;
 * - navigation, which is built again from the terrain and the structures, with the agents put back where they were;
 * - systems added while the game ran (`World.addSystem`), like a computer player: whoever loads adds them again,
 *   and what they keep in themselves (`System.save`) goes back into them as they are added;
 * - state a game module keeps outside the world, like in a `WeakMap` keyed by it. Keep it in components instead
 *   (`World.state`, `Player.state`, `Entity.get`), which are in here.
 *
 * Two numbers say how old a save is, and they are not the same thing. `format` is the engine's: the shape of the save
 * itself, which the engine brings up to date by itself. `version` is the game's: what the game keeps in a save (its
 * unit types, its components), which the game brings up to date (`Rules.saves`). A save is read through both
 * (`updateSave`), the engine's first
 *
 * @beta
 */
export interface WorldSave {
	/** The shape of the save itself (`SAVE_FORMAT`): the engine's to change, and to bring an older one up to */
	format: typeof SAVE_FORMAT
	/** Id of the game module the world was made with */
	game: string
	/** The version of what the game keeps in a save (`Rules.saves.version`): 1 for a game that says none */
	version: number
	/**
	 * Which rules it was made with exactly, mods and code included (see `gameHash`): whether it can be loaded as it is.
	 * What a game does about a save of other rules is its own to say (`Rules.saves.onMismatch`)
	 */
	hash: string
	/** Ticks per second the world was running at */
	tickRate: number
	/** The tick number the world was at when saved */
	tick: number
	/** The winning team, or null while the game has none */
	winner: number | null
	/** The parts of the game switched off for having thrown (`world.disabled`): off again in the world loaded. None when left out */
	disabled?: ErrorSite[]
	/** Why the game ended on an error (`world.failure`), for a save taken of one that did */
	failure?: WorldFailure
	/** The state of the world's random generator (`Rng.save`), so the loaded game draws the same numbers */
	rng: number
	/** The world's own counters and bookkeeping that are not entities (`WorldInternals`) */
	internals: WorldInternals
	/** The cheats switched on in the world (`World.cheats`) */
	cheats: World['cheats']
	/** The entity each object of the map became, by the object's id (`World.fromMap`): as `[object, entity]`. None when left out */
	fromMap?: [number, EntityId][]
	/** The ground: all of it, or the map the world was made from and what changed of it since (S36, format 3) */
	terrain: SavedGround
	/** Each player's state: resources, supply, upgrades and the state of modules */
	players: PlayerSave[]
	/** What the fog of war keeps of what was seen */
	fog: FogSave
	/** Where walkable space was at: movement looks for a new path when it changes */
	navVersion: number
	/** Everything in the world, in the order it was put there */
	entities: EntitySave[]
	/** Entities that left the world but are still pointed at, like the caster of something that has yet to land */
	detached: EntitySave[]
	/** Ids of the entities that act, in the order they are gone through: who goes first can decide what happens */
	/** The entities that act (`World.units`), by id */
	units: EntityId[]
	/** Scenery each team sees, by team */
	sceneryInSight: Record<number, EntityId[]>
	/** Projectiles in flight */
	projectiles: Projectile[]
	/** Missiles in flight */
	missiles: MissileSave[]
	/** What missiles sent together have passed through, which they share */
	missileHits: EntityId[][]
	/** Things scheduled to happen later (`World.after`), with the time left to each */
	delayed: DelayedSave[]
	/** Zones that act on what stands in them for a time */
	zones: ZoneSave[]
	/** Patches of ground revealed to a team for a time */
	reveals: Reveal[]
	/** Items lying on the ground */
	items: GroundItem[]
	/** State of game modules and mods for the whole game, by component id (see `World.state`) */
	state: Record<string, unknown>
	/** What systems keep in themselves (`System.save`), by their name */
	systems?: Record<string, unknown>
}

/**
 * The format saves are written in now: a save of another is refused. The engine keeps no steps up from an older one
 * while it and its games are made (a game's own versions have `SaveRules.migrate`)
 *
 * @beta
 */
export const SAVE_FORMAT = 5

interface PlayerSave {
	init: PlayerInit
	resources: Purse
	supplyUsed: number
	supplyCap: number
	/** The game's other pools (`RuleSettings.supply.pools`): left out of a save made before there were any */
	supplies?: Record<string, { used: number; cap: number }>
	established: boolean
	defeated: boolean
	upgrades: [string, number][]
	upgradesVersion: number
	researching: string[]
	/** State of game modules and mods for the player, by component id */
	state: Record<string, unknown>
}

/**
 * An entity: its type, and every field it has, as plain data. `agent` is how it moves, when it does
 *
 * @beta
 */
export type EntitySave = { id: EntityId; type: string; owner: number; agent?: AgentSave } & Record<string, unknown>

type MissileSave = Omit<Missile, 'hit' | 'effect'> & { hit: number; effect: EffectRef }
type DelayedSave = Omit<Delayed, 'caster' | 'ability' | 'effects'> & { caster: EntityId; ability: string; effects: EffectRef }
type ZoneSave = Omit<Zone, 'caster' | 'ability' | 'effect'> & { caster: EntityId; ability: string; effect: EffectRef }

/**
 * What a save keeps of an entity besides its id, type and owner, field by field: nothing else is written, and a save
 * that has anything else is refused. A field the engine adds is either here or among those it works out again
 * (`ENTITY_DERIVED`): a test holds every field of an entity to one of the two
 *
 * @internal
 */
export const ENTITY_SAVE = [
	'alive',
	'hidden',
	'scenery',
	'pos',
	'prevPos',
	'facing',
	'prevFacing',
	'scale',
	'look',
	'likeness',
	'velocity',
	'health',
	'seenBy',
	'hurtAt',
	'expires',
	'lifetime',
	'unseenIn',
	'orders',
	'maxHealth',
	'mana',
	'maxMana',
	'asleep',
	'reviving',
	'abilities',
	'buffs',
	'on',
	'cell',
	'components'
] as const satisfies readonly (keyof Entity)[]

/**
 * An entity's fields that are worked out again from the rest, or the engine's bookkeeping: never saved as they are.
 * Its components' values and their order (`slots`, `held`) are saved by id, as `components`, and filed again as it is
 * loaded
 *
 * @internal
 */
export const ENTITY_DERIVED = [
	'id',
	'def',
	'owner',
	'statsCache',
	'told',
	'buffFlags',
	'buffFlagsOf',
	'spatialStamp',
	'index',
	'slots',
	'held'
] as const satisfies readonly (keyof Entity)[]

const SAVED_FIELDS = new Set<string>(ENTITY_SAVE)

// ---- Saving

/**
 * How a world is saved (`saveWorld`)
 *
 * @beta
 */
export interface SaveWorldOptions {
	/**
	 * Whether the world's crowd is put back from what the save keeps of it, as loading the save puts it (determinism
	 * D2): the game saved and a game loaded from the save then go on exactly the same. A save keeps where each agent is
	 * and where it goes, not the crowd's own working (the order it moves its agents in, the paths it is part way
	 * along), which cannot be put back as it was. Yes when left out; `false` for a look at the state that leaves the
	 * world as it was (`worldState`, `worldHash`)
	 *
	 * @beta
	 */
	reseat?: boolean
}

/**
 * Saves a world, between two ticks. Throws, saying where, when something in it is not plain data
 *
 * @public
 */
export function saveWorld(world: World, options: SaveWorldOptions = {}): WorldSave {
	const detached = new Map<EntityId, Entity>()
	const ref = (entity: Entity) => {
		if (world.entities.get(entity.id) !== entity) detached.set(entity.id, entity)
		return entity.id
	}
	const hitGroups = new Map<Set<EntityId>, number>()
	const missileHits: EntityId[][] = []
	const { terrain } = world

	const save: WorldSave = {
		format: SAVE_FORMAT,
		game: world.registry.game,
		version: world.registry.saveVersion,
		hash: world.registry.hash,
		tickRate: world.tickRate,
		tick: world.tick,
		winner: world.winner,
		...(world.disabled.size > 0 && { disabled: [...world.disabled.values()] }),
		...(world.failure && { failure: structuredClone(world.failure) }),
		rng: world.rng.save(),
		internals: plain(world.internals(), 'commands') as WorldInternals,
		cheats: { ...world.cheats },
		...(world.fromMap.size > 0 && { fromMap: [...world.fromMap] }),
		terrain: savedGround(terrain, world.ground, world.registry.module?.maps, world.registry.module ?? {}),
		players: [...world.players.values()].map((player) => ({
			init: {
				id: player.id,
				name: player.name,
				team: player.team,
				color: [...player.color],
				neutral: player.neutral,
				creeps: player.creeps,
				...(player.race !== undefined && { race: player.race })
			},
			resources: { ...player.resources },
			supplyUsed: player.supplyUsed,
			supplyCap: player.supplyCap,
			...(Object.keys(player.supplies).length > 0 && { supplies: structuredClone(player.supplies) }),
			established: player.established,
			defeated: player.defeated,
			upgrades: [...player.upgrades],
			upgradesVersion: player.upgradesVersion,
			researching: [...player.researching],
			state: savedStates(world, player.states.values, `state of player ${player.id}`)
		})),
		fog: world.fog.save(),
		navVersion: world.nav.version,
		entities: [...world.entities.values()].map((entity) => saveEntity(world, entity)),
		detached: [],
		units: [...world.units.keys()],
		sceneryInSight: Object.fromEntries([...world.sceneryInSight].map(([team, inSight]) => [team, [...inSight].map((entity) => entity.id)])),
		projectiles: plain(world.projectiles, 'projectiles') as Projectile[],
		missiles: world.missiles.map((missile) => {
			let group = hitGroups.get(missile.hit)
			if (group === undefined) {
				hitGroups.set(missile.hit, (group = missileHits.length))
				missileHits.push([...missile.hit])
			}
			const { hit: _, effect, ...rest } = missile
			return {
				...(plain(rest, `missile ${missile.id}`) as Omit<Missile, 'hit' | 'effect'>),
				hit: group,
				effect: effectRef(world.registry, missile.ability, effect)
			}
		}),
		missileHits,
		delayed: world.delayed.map((delayed) => {
			const { caster, ability, effects, ...rest } = delayed
			return {
				...(plain(rest, 'delayed') as Omit<Delayed, 'caster' | 'ability' | 'effects'>),
				caster: ref(caster),
				ability: ability.id,
				effects: effectRef(world.registry, ability.id, effects)
			}
		}),
		zones: world.zones.map((zone) => {
			const { caster, ability, effect, ...rest } = zone
			return {
				...(plain(rest, `zone ${zone.id}`) as Omit<Zone, 'caster' | 'ability' | 'effect'>),
				caster: ref(caster),
				ability: ability.id,
				effect: effectRef(world.registry, ability.id, effect)
			}
		}),
		reveals: plain(world.reveals, 'reveals') as Reveal[],
		items: plain(world.items, 'items') as GroundItem[],
		state: savedStates(world, world.states.values, 'state')
	}
	const systems: Record<string, unknown> = {}
	for (const system of world.systems) if (system.save) systems[system.name] = plain(system.save(world), `system ${system.name}`)
	if (Object.keys(systems).length) save.systems = systems
	save.detached = [...detached.values()].map((entity) => saveEntity(world, entity))
	if (options.reseat !== false) {
		// the crowd as a world loaded from this save will have it: these agents and no others, in this order, put back on
		// the ground with every structure in it (as a load puts them: an obstacle still waiting to be cut out would have
		// a target on a tile's edge snap to the other tile), settled
		world.nav.settle(save.navVersion)
		world.nav.reseat(save.entities.flatMap((saved) => (saved.agent ? [[saved.id, saved.agent] as const] : [])))
		world.nav.settle(save.navVersion)
		world.saved()
	}
	return save
}

function saveEntity(world: World, entity: Entity): EntitySave {
	const where = `${entity.def.id}#${entity.id}`
	const save: EntitySave = { id: entity.id, type: entity.def.id, owner: entity.owner }
	for (const key of ENTITY_SAVE) {
		const value = entity[key]
		if (value === undefined) continue
		if (key === 'components') save.components = savedComponents(world, entity, where)
		else save[key] = plain(value, `${where}.${key}`)
	}
	const agent = entity.alive && !entity.hidden && entity.get(moving) ? world.nav.saveAgent(entity.id) : undefined
	if (agent) save.agent = agent
	return save
}

/** An entity's components as a save keeps them: each as its component says (`Component.save`), or as it is */
function savedComponents(world: World, entity: Entity, where: string): Record<string, unknown> {
	const saved: Record<string, unknown> = {}
	for (const held of entity.heldComponents()) {
		const { id } = held
		const value = entity.get(held)
		const component = world.registry.component(id)
		saved[id] = component?.save
			? plain(component.save(value as never, world), `${where}.components.${id}`)
			: plain(value, `${where}.components.${id}`)
	}
	return saved
}

/**
 * A world's or a player's state as a save keeps it: each component as it says (`Component.save`), or as it is. The
 * same hook as an entity's components, so that state kept in a form for the game as it runs (bytes, a `Map`) is
 * written as plain data here and made again by `load` (`loadedStates`)
 */
function savedStates(world: World, values: Record<string, unknown>, where: string): Record<string, unknown> {
	const saved: Record<string, unknown> = {}
	for (const id in values) {
		const component = world.registry.component(id)
		saved[id] = component?.save ? component.save(values[id] as never, world) : values[id]
	}
	return plain(saved, where) as Record<string, unknown>
}

/** A world's or a player's state from a save's copy of it: each component as its `load` makes it again (`savedStates`), in place */
function loadedStates(registry: Registry, saved: Record<string, unknown>): Record<string, unknown> {
	for (const id in saved) {
		const component = registry.component(id)
		if (component?.load) saved[id] = component.load(saved[id], registry)
	}
	return saved
}

/**
 * A copy of plain data: numbers, text, true and false, lists, and objects of those. Throws for anything else, saying
 * where, since it would not come back the same from a save: a `Map`, a `Set`, an entity, a function
 */
const plain = (value: unknown, where: string): unknown => plainData(value, where, 'Save', 'keep ids and plain objects in game state')

// ---- Loading

/** The players of a save, as a world is made with them */
export const savedPlayers = (save: WorldSave): PlayerInit[] => save.players.map((player) => ({ ...player.init, resources: { ...player.resources } }))

/**
 * Fills a world just made from the game module and the terrain and players of the save with the rest of it. The save
 * is one of the format and the version read now: an older one goes through `updateSave` first, as `loadWorld` does
 */
export function restoreWorld(world: World, save: WorldSave): void {
	if (save.format !== SAVE_FORMAT) throw new SaveError(`Save: format ${save.format} is not one this game reads`, 'notASave')
	if (save.tickRate !== world.tickRate) throw new Error(`Save: made at ${save.tickRate} ticks a second, the world runs at ${world.tickRate}`)
	const { registry } = world
	world.tick = save.tick
	world.winner = save.winner
	world.rng.restore(save.rng)
	world.restoreInternals(save.internals)
	// what the definitions were changed to while it ran, before anything is made of them
	restoreRedefinitions(registry, save.state[redefinitions.id])
	Object.assign(world.cheats, save.cheats)
	for (const [object, entity] of save.fromMap ?? []) world.fromMap.set(object, entity)

	for (const saved of save.players) {
		const player = world.player(saved.init.id)
		Object.assign(player.resources, saved.resources)
		player.supplyUsed = saved.supplyUsed
		player.supplyCap = saved.supplyCap
		if (saved.supplies) player.supplies = structuredClone(saved.supplies)
		player.established = saved.established
		player.defeated = saved.defeated
		for (const [upgrade, level] of saved.upgrades) player.setUpgrade(upgrade, level)
		player.upgradesVersion = saved.upgradesVersion
		for (const upgrade of saved.researching) player.researching.add(upgrade)
		Object.assign(player.states.values, loadedStates(registry, structuredClone(saved.state)))
	}
	world.fog.restore(save.fog)

	const detached = new Map(save.detached.map((saved) => [saved.id, loadEntity(registry, saved)]))
	// every structure's obstacle made into the ground's tiles together: a wooded tile once, not once a tree (RV42)
	world.nav.holdObstacles?.(true)
	for (const saved of save.entities) {
		const entity = loadEntity(registry, saved)
		world.entities.set(entity.id, entity)
		world.index.add(entity)
		// what is on the ground takes up its cells, and is in the way of who walks
		if (entity.isStructure && entity.alive) {
			world.spatial.insertStatic(entity)
			if (entity.cell) {
				// (a gate standing open is in nobody's way: left out of the ways, as it was when the save was taken)
				const fp = footprintOf(entity.def)
				world.grid.occupy(entity.cell.x, entity.cell.z, fp.w, fp.d, entity.id)
				if (!registry.standsOpen(entity) && !world.nav.addObstacle(entity.id, entity.rect))
					world.log.warn('navigation', `There is no room for another obstacle: ${entity.def.id} does not block the way`, { entity: entity.id })
			}
		}
	}
	world.nav.holdObstacles?.(false)
	world.restoreDead(save.internals.dead ?? [])
	// agents last, on walkable space with every structure in it, cut out first: where an agent and its target are
	// snapped to is the same as for the game the save was taken of
	world.nav.settle(save.navVersion)
	for (const saved of save.entities) if (saved.agent) world.nav.restoreAgent(saved.id, saved.agent)
	world.nav.settle(save.navVersion)
	for (const id of save.units) world.units.set(id, world.entities.get(id) ?? fail(`unit ${id} is not in the save`))
	for (const [team, ids] of Object.entries(save.sceneryInSight)) {
		world.sceneryInSight.set(Number(team), new Set(ids.map((id) => world.entities.get(id) ?? fail(`scenery ${id} is not in the save`))))
	}

	const entity = (id: EntityId) => world.entities.get(id) ?? detached.get(id) ?? fail(`entity ${id} is not in the save`)
	const ability = (id: string): AbilityDef => registry.ability(id)
	world.projectiles.push(...(structuredClone(save.projectiles) as Projectile[]))
	const hits = save.missileHits.map((ids) => new Set(ids))
	for (const missile of save.missiles) {
		world.missiles.push({ ...structuredClone(missile), hit: hits[missile.hit], effect: resolveEffect(registry, missile.ability, missile.effect) })
	}
	for (const delayed of save.delayed) {
		const { caster, ability: id, effects, ...rest } = structuredClone(delayed)
		world.delayed.push({ ...rest, caster: entity(caster), ability: ability(id), effects: resolveEffect(registry, id, effects) })
	}
	for (const zone of save.zones) {
		const { caster, ability: id, effect, ...rest } = structuredClone(zone)
		world.zones.push({ ...rest, caster: entity(caster), ability: ability(id), effect: resolveEffect(registry, id, effect) })
	}
	world.reveals.push(...(structuredClone(save.reveals) as Reveal[]))
	Object.assign(world.states.values, loadedStates(registry, structuredClone(save.state)))
	// what each side knows of the buildings in its way, into the navigations it plans on (`Rules.paths: 'seen'`):
	// the world's as it is now, and what each had learned by sight
	world.sidePaths?.restore(world, world.states.has(sideKnowledge) ? world.state(sideKnowledge) : {})
	world.items.push(...(structuredClone(save.items) as GroundItem[]))
	// what systems kept, last: what they look up (an entity by its id, the world's state) is back by now. Into those
	// there are, and those still to be added
	world.restoreSystems(save.systems ?? {})
	if (save.disabled) world.disable(save.disabled)
	if (save.failure) world.failure = structuredClone(save.failure)
}

function loadEntity(registry: Registry, saved: EntitySave): Entity {
	const { id, type, owner, agent: _, pos, ...fields } = structuredClone(saved)
	const entity = new Entity(id, registry.unit(type), owner, pos as Entity['pos'])
	for (const key of Object.keys(fields))
		if (!SAVED_FIELDS.has(key)) fail(`${type}#${id} has "${key}", which is not a field of an entity a save keeps`)
	for (const [key, value] of Object.entries(fields)) {
		if (key === 'components') {
			for (const [componentId, value] of Object.entries(fields.components as Record<string, unknown>)) {
				// one the game has, by `missingIn`'s check before any entity is made
				const component = registry.component(componentId)!
				entity.set(component, component.load ? component.load(value, registry) : value)
			}
		} else entity.restore(key, value)
	}
	return entity
}

function fail(what: string): never {
	throw new Error(`Save: ${what}`)
}

// ---- A save made before: by an older engine, by the game before a patch

/**
 * How a game's saves outlive its patches (`Rules.saves`). Any change to a game's rules changes which rules they
 * are exactly (`registry.hash`), and most changes are nothing to a save: a number tuned, a bug fixed. A game that
 * declares this loads such a save as it is. A change a save cannot be read through (a unit type renamed, a component
 * of another shape) takes a new `version`, and a step that brings the saves made before up to it
 *
 * @beta
 */
export interface SaveRules {
	/**
	 * The version of what the game keeps in a save: a whole number from 1, and 1 when left out. One more with every
	 * patch that saves made before have to be changed for, together with the step that changes them (`migrate`). A save
	 * says which it is of (`WorldSave.version`); one of a version newer than the game's is refused
	 */
	version?: number
	/**
	 * What brings an older save up to date. A step for each version, by the version it starts from (`{ 3: … }` makes a
	 * save of version 3 one of version 4), run one after the other; or one function for all of it, told the version the
	 * save is of and the one it is to be of. A save of a version with no step after it is refused, saying so: a version
	 * with nothing to change has the step `(save) => save`
	 */
	migrate?: Record<number, SaveMigration> | ((save: WorldSave, from: number, to: number) => WorldSave | void)
	/**
	 * What becomes of a save of the game's version made with other rules, its code, its numbers or its mods having
	 * changed since: `load` it as it is, `refuse` it, or a function that says which, given the save and the hash of the
	 * rules now. `load` when left out
	 */
	onMismatch?: 'load' | 'refuse' | ((save: WorldSave, hash: string) => 'load' | 'refuse')
}

/**
 * A step of a game's own, from one version of its saves to the next. The save is plain data in the engine's format
 * of now (the engine's own steps run first), and a copy: the step changes it in place, or gives another
 *
 * @beta
 */
export type SaveMigration = (save: WorldSave) => WorldSave | void

/**
 * Why a save is not loaded:
 * - `notASave`: it is not a save, or says nothing readable of its format or its version
 * - `game`: it is another game's
 * - `newer`: it was made by a newer version of the game, or of the engine, than this one
 * - `noWay`: it is of an older version of the game's saves, and the game has no step from there (`SaveRules.migrate`)
 * - `rules`: it was made with other rules, and the game does not load those (`SaveRules.onMismatch`)
 * - `missing`: it has in it what the game no longer has (`SaveError.missing`)
 * - `ground`: its ground is a map of the game as it was, which the game no longer has as it was (S36)
 *
 * @beta
 */
export type SaveRefusal = 'notASave' | 'game' | 'newer' | 'noWay' | 'rules' | 'missing' | 'ground'

/**
 * What a save has in it that the game does not have, by kind: their ids
 *
 * @beta
 */
export type SaveMissing = Partial<Record<'unit' | 'ability' | 'buff' | 'item' | 'upgrade' | 'order' | 'component' | 'timer' | 'sequence', string[]>>

/**
 * A save that is not loaded, and why: for a list of saves to say, in words of its own
 *
 * @beta
 */
export class SaveError extends Error {
	constructor(
		message: string,
		/** Why the save was refused, as a `SaveRefusal` */
		readonly reason: SaveRefusal,
		/** For `missing`: what the save has that the game does not */
		readonly missing?: SaveMissing
	) {
		super(message)
		this.name = 'SaveError'
	}
}

/**
 * What of a save says whether a game reads it, the rest of it apart: kept beside a save, for a list of them to ask with
 *
 * @beta
 */
export interface SaveHeader {
	/** The save's format (`SAVE_FORMAT`) when it was written */
	format: number
	/** The id of the game module the save was made with */
	game: string
	/** 1 when left out, as in a save from before games had versions of their saves */
	version?: number
	/** The hash of the rules the save was made with, as `WorldSave.hash` */
	hash: string
}

/**
 * The header of a save
 *
 * @beta
 */
export const saveHeader = (save: SaveHeader): SaveHeader => ({ format: save.format, game: save.game, version: save.version ?? 1, hash: save.hash })

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1

/** What a game does about a save of its version made with other rules: what it says, else it loads when it declares `saves` at all */
const mismatchPolicy = (registry: Registry) => registry.module?.saves?.onMismatch ?? (registry.module?.saves ? 'load' : 'refuse')

function otherRules(header: SaveHeader, registry: Registry): SaveError {
	return new SaveError(
		`Save: made with another version of "${registry.game}" (${header.hash}, this is ${registry.hash}). Its rules or its mods changed since` +
			(registry.module?.saves ? '' : ': a game that declares Rules.saves loads it all the same'),
		'rules'
	)
}

/** Why a save is refused that its header alone says: another game's, newer than this reads, or with no way up from its version */
function headerProblem(header: SaveHeader, registry: Registry): SaveError | undefined {
	const { format } = header
	const version = header.version ?? 1
	if (!isCount(format)) return new SaveError(`Save: format ${String(format)} is not one this game reads`, 'notASave')
	if (!isCount(version)) return new SaveError(`Save: version ${String(version)} is not one this game reads`, 'notASave')
	if (header.game !== registry.game) return new SaveError(`Save: made with the game "${header.game}", not "${registry.game}"`, 'game')
	if (format > SAVE_FORMAT) {
		return new SaveError(
			`Save: format ${format} is newer than this game reads (${SAVE_FORMAT}): it was saved by a newer version of the game`,
			'newer'
		)
	}
	// the engine keeps no way up from a format of its own before this one: the engine and its games change shape freely
	if (format < SAVE_FORMAT) return new SaveError(`Save: format ${format} is older than this game reads (${SAVE_FORMAT})`, 'noWay')
	const to = registry.saveVersion
	if (version > to) {
		return new SaveError(
			`Save: version ${version} of the saves of "${registry.game}" is newer than this game reads (${to}): it was saved by a newer version of the game`,
			'newer'
		)
	}
	const migrate = registry.module?.saves?.migrate
	if (typeof migrate === 'function') return undefined
	for (let from = version; from < to; from++) {
		if (!migrate?.[from]) {
			return new SaveError(
				`Save: version ${version} of the saves of "${registry.game}", and the game has no way from ${from} to ${from + 1} (Rules.saves.migrate)`,
				'noWay'
			)
		}
	}
	return undefined
}

/**
 * Whether a game loads a save, as far as the save's header says (`saveHeader`): nothing, or why not. For a list of
 * saves, which has no need to read each of them whole. What only the whole save says (something in it the game no
 * longer has, a game that decides save by save) is found as it is loaded (`updateSave`, `loadWorld`)
 *
 * @beta
 */
export function saveProblem(header: SaveHeader, registry: Registry): SaveError | undefined {
	const refused = headerProblem(header, registry)
	if (refused) return refused
	const sameVersion = (header.version ?? 1) === registry.saveVersion
	if (sameVersion && header.hash !== registry.hash && mismatchPolicy(registry) === 'refuse') return otherRules(header, registry)
	return undefined
}

/**
 * A save as the game reads it now, whatever it was saved by: brought up from an older version by the game's (`Rules.saves.migrate`), each one version at a time. `loadWorld` runs
 * it; a tool that keeps saves up to date runs it by itself. The save handed in is not changed. Throws a `SaveError`,
 * which says why, for one that cannot be read: another game's, newer than this game, of a version the game has no
 * step from, made with other rules by a game that refuses those (`anyVersion` loads it all the same), or with
 * something in it the game no longer has, all of which the error names
 *
 * @beta
 */
export function updateSave(data: unknown, registry: Registry, options: { anyVersion?: boolean } = {}): WorldSave {
	if (typeof data !== 'object' || data === null) throw new SaveError('Save: not a save', 'notASave')
	const header = data as SaveHeader
	const refused = headerProblem(header, registry)
	if (refused) throw refused
	const from = header.version ?? 1
	const to = registry.saveVersion
	let save = data as WorldSave
	if (from < to) {
		// a copy: the steps change what they are given, and the save handed in is its owner's
		save = structuredClone(data) as WorldSave
		const migrate = registry.module?.saves?.migrate
		if (typeof migrate === 'function') {
			if (from < to) save = migrate(save, from, to) ?? save
		} else {
			for (let version = from; version < to; version++) save = migrate![version](save) ?? save
		}
	}
	// the same version, other rules: whether that is a save to load is the game's to say
	if (from === to && header.hash !== registry.hash && !options.anyVersion) {
		const policy = mismatchPolicy(registry)
		if ((typeof policy === 'function' ? policy(save, registry.hash) : policy) === 'refuse') throw otherRules(header, registry)
	}
	const missing = missingIn(save, registry)
	if (missing) {
		const said = Object.entries(missing).map(([kind, ids]) => `the ${KINDS[kind as keyof SaveMissing]} ${ids.map((id) => `"${id}"`).join(', ')}`)
		throw new SaveError(
			`Save: it has what "${registry.game}" does not have: ${said.join('; ')}. A step of the game's (Rules.saves.migrate) says what becomes of them`,
			'missing',
			missing
		)
	}
	// the game's own now: its format, its version, its rules
	return { ...save, format: SAVE_FORMAT, version: to, hash: registry.hash }
}

const KINDS: Record<keyof SaveMissing, string> = {
	unit: 'unit types',
	ability: 'abilities',
	buff: 'buffs',
	item: 'items',
	upgrade: 'upgrades',
	order: 'orders',
	component: 'components',
	timer: 'timers',
	sequence: 'sequences'
}

/**
 * What a save names that the game does not have: found before a world is made of it, and said all at once, where
 * each would otherwise throw by itself at the moment the game came to it, some of them minutes into the game loaded
 */
function missingIn(save: WorldSave, registry: Registry): SaveMissing | undefined {
	const missing: SaveMissing = {}
	const check = (kind: keyof SaveMissing, has: (id: string) => boolean) => (id: unknown) => {
		if (typeof id === 'string' && !has(id) && !missing[kind]?.includes(id)) (missing[kind] ??= []).push(id)
	}
	// copies made while it ran (`copyOf`, see `world.redefine`) are made again as it is loaded: the game has those then
	const kept = (save.state[redefinitions.id] ?? {}) as Record<string, Record<string, Record<string, unknown>> | undefined>
	const defined = (kind: DataKind) => (id: string) => registry.kinds[kind].has(id) || typeof kept[kind]?.[id]?.[COPY_OF] === 'string'
	const unit = check('unit', defined('units'))
	const ability = check('ability', defined('abilities'))
	const buff = check('buff', defined('buffs'))
	const item = check('item', defined('items'))
	const upgrade = check('upgrade', defined('upgrades'))
	const order = check('order', (id) => registry.orders.has(id))
	// one the game lists, or the engine's own
	const component = check('component', (id) => registry.component(id) !== undefined)
	// each component's own say of what it names (`Component.refs`)
	const named: Record<keyof SavedRefs, (id: unknown) => void> = { units: unit, abilities: ability, buffs: buff, items: item, upgrades: upgrade }
	const components = (values: unknown) => {
		for (const [id, value] of Object.entries((values as Record<string, unknown> | undefined) ?? {})) {
			component(id)
			const refs = registry.component(id)?.refs?.(value)
			if (refs) for (const kind of Object.keys(refs) as (keyof SavedRefs)[]) refs[kind]?.forEach(named[kind])
		}
	}
	// an effect made up on the spot is kept whole; one of an ability is found in it again, so the ability has to be there
	const placed = (effect: EffectRef | undefined) => !!effect && 'path' in effect

	components(save.state)
	for (const player of save.players) {
		components(player.state)
		for (const [id] of player.upgrades) upgrade(id)
		for (const id of player.researching) upgrade(id)
	}
	for (const entity of [...save.entities, ...save.detached]) {
		unit(entity.type)
		components(entity.components)
		for (const state of (entity.abilities as AbilityState[] | undefined) ?? []) ability(state.id)
		for (const instance of (entity.buffs as BuffInstance[] | undefined) ?? []) buff(instance.id)
		for (const given of (entity.orders as Order[] | undefined) ?? []) {
			order(given.type)
			unit(given.init?.unitType)
		}
	}
	for (const missile of save.missiles) if (placed(missile.effect)) ability(missile.ability)
	for (const delayed of save.delayed) ability(delayed.ability)
	for (const zone of save.zones) ability(zone.ability)
	for (const dropped of save.items) item(dropped.item)
	const game = registry.module
	if (game) {
		const timers = new Set([...coreTimers, ...(registry.assembly?.timers ?? game.timers ?? [])].map((def) => def.id))
		const sequences = new Set((game.sequences ?? []).map((def) => def.id))
		waitingTimers(save.state).forEach(check('timer', (id) => timers.has(id)))
		runningSequences(save.state).forEach(check('sequence', (id) => sequences.has(id)))
	}
	return Object.keys(missing).length > 0 ? missing : undefined
}

// ---- As text

/**
 * A save as text. JSON, but for numbers JSON has no words for, which game state has: buffs that last forever
 * (`Infinity`), something never hurt (`-Infinity`)
 *
 * @beta
 */
export function encodeSave(save: WorldSave): string {
	return JSON.stringify(save, (_key, value) => (typeof value === 'number' && !Number.isFinite(value) ? { $number: String(value) } : value))
}

/**
 * Reads a save back from text written by `encodeSave`, turning the stored non-finite numbers into numbers again
 *
 * @beta
 */
export function decodeSave(text: string): WorldSave {
	return JSON.parse(text, (_key, value) =>
		value && typeof value === 'object' && Object.keys(value).length === 1 && typeof value.$number === 'string' ? Number(value.$number) : value
	) as WorldSave
}
